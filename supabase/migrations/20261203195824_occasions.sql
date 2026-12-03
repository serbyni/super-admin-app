-- Occasions: seasonal decorations for café websites (Ramadan, Eid al-Fitr, Eid al-Adha,
-- Christmas, Summer, Winter…).
--   · platform.occasions: name + default greeting (FR/EN/AR), date rule (Hijri or fixed),
--     notice days, priority. Concrete periods in platform.occasion_windows (Hijri dates are
--     computed by the platform app — Intl Umm al-Qura — and can be shifted by an admin).
--   · platform.occasion_assets: one file per slot (background, ambient, card, button, header,
--     banner, book, empty) in the PUBLIC storage bucket "occasions" (SVG, Lottie JSON, images).
--   · platform.cafe_occasions: a café switches an occasion period on, chooses the parts and may
--     rewrite the greeting. The café site shows it only during the period (café local date).
--   · Owners are told once per period (occasion_announcements), notice_days before it starts.

alter type platform.event_type add value if not exists 'occasion_available';

create or replace function platform.occasion_parts()
returns text[] language sql immutable set search_path = '' as $$
  select array['background', 'cards', 'buttons', 'header', 'banner', 'empty', 'book']
$$;

create or replace function platform.occasion_slots()
returns text[] language sql immutable set search_path = '' as $$
  select array['background', 'ambient', 'card', 'button', 'header', 'banner', 'book', 'empty']
$$;

/** {fr, en, ar} texts, each at most p_max characters (empty allowed unless required). */
create or replace function platform.check_tri(p jsonb, p_max int, p_required boolean)
returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object'
     and not exists (select 1 from jsonb_object_keys(p) k where k not in ('fr', 'en', 'ar'))
     and not exists (select 1 from jsonb_each(p) e
                      where jsonb_typeof(e.value) <> 'string' or char_length(e.value #>> '{}') > p_max)
     and (not p_required or char_length(btrim(coalesce(p ->> 'fr', p ->> 'en', ''))) > 0)
$$;

create table platform.occasions (
  id           uuid primary key default gen_random_uuid(),
  key          text not null unique check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
  name         jsonb not null check (platform.check_tri(name, 40, true)),
  greeting     jsonb not null default '{}' check (platform.check_tri(greeting, 60, false)),
  rule         jsonb not null,
  notice_days  int not null default 7 check (notice_days between 0 and 60),
  priority     int not null default 10 check (priority between 0 and 100),
  is_active    boolean not null default true,
  sort_order   int not null default 0,
  updated_at   timestamptz not null default now(),
  check (
    (rule ->> 'type' = 'hijri' and (rule ->> 'month')::int between 1 and 12
       and (rule ->> 'day')::int between 1 and 30 and (rule ->> 'days')::int between 1 and 60)
    or (rule ->> 'type' = 'fixed' and rule ->> 'from' ~ '^\d{2}-\d{2}$' and rule ->> 'to' ~ '^\d{2}-\d{2}$')
  )
);

create table platform.occasion_windows (
  id          uuid primary key default gen_random_uuid(),
  occasion_id uuid not null references platform.occasions (id) on delete cascade,
  starts_on   date not null,
  ends_on     date not null check (ends_on >= starts_on),
  adjusted_by uuid references auth.users (id) on delete set null,
  unique (occasion_id, starts_on)
);
create index occasion_windows_dates_idx on platform.occasion_windows (starts_on, ends_on);

create table platform.occasion_assets (
  id          uuid primary key default gen_random_uuid(),
  occasion_id uuid not null references platform.occasions (id) on delete cascade,
  slot        text not null check (slot = any (platform.occasion_slots())),
  kind        text not null check (kind in ('image', 'svg', 'lottie')),
  path        text not null check (path ~ '^[a-z0-9_]+/[A-Za-z0-9._-]{1,80}$'),
  alt         text not null default '' check (char_length(alt) <= 120),
  options     jsonb not null default '{}',
  updated_at  timestamptz not null default now(),
  unique (occasion_id, slot)
);

create table platform.cafe_occasions (
  cafe_id    uuid not null references public.cafes (id) on delete cascade,
  window_id  uuid not null references platform.occasion_windows (id) on delete cascade,
  enabled    boolean not null default false,
  parts      text[] not null default platform.occasion_parts() check (parts <@ platform.occasion_parts()),
  greeting   jsonb not null default '{}' check (platform.check_tri(greeting, 60, false)),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (cafe_id, window_id)
);

create table platform.occasion_announcements (
  window_id uuid primary key references platform.occasion_windows (id) on delete cascade,
  sent_at   timestamptz not null default now(),
  owners    int not null default 0
);

alter table platform.occasions enable row level security;
alter table platform.occasion_windows enable row level security;
alter table platform.occasion_assets enable row level security;
alter table platform.cafe_occasions enable row level security;
alter table platform.occasion_announcements enable row level security;
comment on table platform.occasions is 'Seasonal decorations. RLS on, no policies: RPCs only.';

-- Public bucket: anyone reads; only the service role writes (admin console server actions).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('occasions', 'occasions', true, 2097152,
        array['image/svg+xml', 'application/json', 'image/webp', 'image/png'])
on conflict (id) do nothing;

/** Assets of an occasion as JSON [{slot, kind, path, alt, options}]. */
create or replace function platform.occasion_assets_json(p_occasion uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slot', a.slot, 'kind', a.kind, 'path', a.path,
                                               'alt', a.alt, 'options', a.options) order by a.slot), '[]')
    from platform.occasion_assets a where a.occasion_id = p_occasion
$$;

/* ── Café site ───────────────────────────────────────────────────────────── */

/**
 * The occasion the café shows today (its local date), or null: an enabled period that has
 * started and not ended; the highest priority when several overlap.
 */
create or replace function public.get_public_occasion(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'key', o.key, 'name', o.name,
           'greeting', o.greeting || co.greeting,
           'parts', to_jsonb(co.parts),
           'endsOn', w.ends_on,
           'assets', platform.occasion_assets_json(o.id))
    from public.cafes c
    join platform.cafe_occasions co on co.cafe_id = c.id and co.enabled
    join platform.occasion_windows w on w.id = co.window_id
    join platform.occasions o on o.id = w.occasion_id and o.is_active
   where c.slug = lower(btrim(coalesce(p_slug, ''))) and c.status = 'active'
     and (now() at time zone c.timezone)::date between w.starts_on and w.ends_on
   order by o.priority desc, w.starts_on desc
   limit 1
$$;

/* ── Owner: Website › Occasion ───────────────────────────────────────────── */

/**
 * Periods the owner can set up now: from notice_days before they start until they end (café
 * local date), soonest first, with the café's choice for each.
 */
create or replace function public.get_my_occasions(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'website.read'); v_today date;
begin
  select (now() at time zone c.timezone)::date into v_today from public.cafes c where c.id = v_cafe;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'windowId', w.id, 'key', o.key, 'name', o.name, 'defaultGreeting', o.greeting,
             'startsOn', w.starts_on, 'endsOn', w.ends_on,
             'live', v_today between w.starts_on and w.ends_on,
             'enabled', coalesce(co.enabled, false),
             'parts', to_jsonb(coalesce(co.parts, platform.occasion_parts())),
             'greeting', coalesce(co.greeting, '{}'),
             'assets', platform.occasion_assets_json(o.id))
           order by w.starts_on, o.priority desc)
      from platform.occasion_windows w
      join platform.occasions o on o.id = w.occasion_id and o.is_active
      left join platform.cafe_occasions co on co.window_id = w.id and co.cafe_id = v_cafe
     where v_today between w.starts_on - o.notice_days and w.ends_on), '[]');
end $$;

/** Switches a period on/off, with the parts and greeting. Raises invalid_input | invalid_status. */
create or replace function public.save_my_occasion(
  p_slug text, p_window uuid, p_enabled boolean, p_parts text[], p_greeting jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_cafe uuid := platform.cafe_for(p_slug, 'website.edit');
  v_today date;
  w platform.occasion_windows;
  o platform.occasions;
begin
  select (now() at time zone c.timezone)::date into v_today from public.cafes c where c.id = v_cafe;
  select * into w from platform.occasion_windows where id = p_window;
  select * into o from platform.occasions where id = w.occasion_id and is_active;
  if w.id is null or o.id is null or v_today not between w.starts_on - o.notice_days and w.ends_on then
    raise exception 'invalid_status' using errcode = 'P0001';
  end if;
  if p_parts is null or not (p_parts <@ platform.occasion_parts()) then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'parts';
  end if;
  if not platform.check_tri(coalesce(p_greeting, '{}'), 60, false) then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'greeting';
  end if;
  insert into platform.cafe_occasions (cafe_id, window_id, enabled, parts, greeting, updated_by)
  values (v_cafe, w.id, coalesce(p_enabled, false), p_parts, coalesce(p_greeting, '{}'), auth.uid())
  on conflict (cafe_id, window_id) do update
    set enabled = excluded.enabled, parts = excluded.parts, greeting = excluded.greeting,
        updated_by = auth.uid(), updated_at = now();
end $$;

revoke execute on function public.get_my_occasions(text) from anon;
revoke execute on function public.save_my_occasion(text, uuid, boolean, text[], jsonb) from anon;

/* ── Admin console ───────────────────────────────────────────────────────── */

create or replace function platform.is_admin_or_service()
returns boolean language sql stable security definer set search_path = '' as $$
  select platform.is_platform_admin() or coalesce(auth.role(), '') = 'service_role'
$$;

/** Occasions with their periods (last year → future) and how many cafés use each period. */
create or replace function public.admin_list_occasions()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.is_admin_or_service() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', o.id, 'key', o.key, 'name', o.name, 'greeting', o.greeting, 'rule', o.rule,
             'noticeDays', o.notice_days, 'priority', o.priority, 'isActive', o.is_active,
             'assets', platform.occasion_assets_json(o.id),
             'windows', coalesce((
               select jsonb_agg(jsonb_build_object(
                        'id', w.id, 'startsOn', w.starts_on, 'endsOn', w.ends_on,
                        'adjusted', w.adjusted_by is not null,
                        'announced', exists (select 1 from platform.occasion_announcements a
                                              where a.window_id = w.id),
                        'cafes', (select count(*) from platform.cafe_occasions co
                                   where co.window_id = w.id and co.enabled))
                      order by w.starts_on)
                 from platform.occasion_windows w
                where w.occasion_id = o.id and w.ends_on >= current_date - 365), '[]'))
           order by o.sort_order, o.key)
      from platform.occasions o), '[]');
end $$;

/** Creates or updates an occasion (by key). */
create or replace function public.admin_save_occasion(
  p_key text, p_name jsonb, p_greeting jsonb, p_rule jsonb, p_notice_days int, p_priority int,
  p_is_active boolean
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not platform.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into platform.occasions (key, name, greeting, rule, notice_days, priority, is_active, sort_order)
  values (p_key, p_name, coalesce(p_greeting, '{}'), p_rule, coalesce(p_notice_days, 7),
          coalesce(p_priority, 10), coalesce(p_is_active, true),
          coalesce((select max(sort_order) + 1 from platform.occasions), 0))
  on conflict (key) do update
    set name = excluded.name, greeting = excluded.greeting, rule = excluded.rule,
        notice_days = excluded.notice_days, priority = excluded.priority,
        is_active = excluded.is_active, updated_at = now()
  returning id into v_id;
  return v_id;
exception when check_violation then
  raise exception 'invalid_input' using errcode = 'P0001', detail = 'occasion';
end $$;

/**
 * Adds computed periods [{startsOn, endsOn}] that are missing (admin or the daily job). Never
 * moves a period an admin has adjusted.
 */
create or replace function public.sync_occasion_windows(p_key text, p_windows jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare v_occasion uuid; v_n int;
begin
  if not platform.is_admin_or_service() then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into v_occasion from platform.occasions where key = p_key;
  if v_occasion is null then raise exception 'invalid_input' using errcode = 'P0001', detail = 'key'; end if;
  insert into platform.occasion_windows (occasion_id, starts_on, ends_on)
  select v_occasion, (w ->> 'startsOn')::date, (w ->> 'endsOn')::date
    from jsonb_array_elements(coalesce(p_windows, '[]')) w
   where not exists (
     -- An adjusted period near this one stands in for it.
     select 1 from platform.occasion_windows x
      where x.occasion_id = v_occasion
        and abs(x.starts_on - (w ->> 'startsOn')::date) <= 5)
  on conflict (occasion_id, starts_on) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

/** Moves (p_id) or adds (p_id null) a period by hand. */
create or replace function public.admin_set_occasion_window(
  p_key text, p_id uuid, p_starts_on date, p_ends_on date
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_occasion uuid; v_id uuid;
begin
  if not platform.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into v_occasion from platform.occasions where key = p_key;
  if v_occasion is null or p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on
     or p_ends_on - p_starts_on > 120 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'dates';
  end if;
  if p_id is null then
    insert into platform.occasion_windows (occasion_id, starts_on, ends_on, adjusted_by)
    values (v_occasion, p_starts_on, p_ends_on, auth.uid())
    returning id into v_id;
  else
    update platform.occasion_windows
       set starts_on = p_starts_on, ends_on = p_ends_on, adjusted_by = auth.uid()
     where id = p_id and occasion_id = v_occasion
    returning id into v_id;
    if v_id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  end if;
  return v_id;
exception when unique_violation then
  raise exception 'conflict' using errcode = '23505';
end $$;

create or replace function public.admin_delete_occasion_window(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not platform.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from platform.occasion_windows where id = p_id;
end $$;

/** Sets the file of a slot (the file is uploaded to the "occasions" bucket first). */
create or replace function public.admin_save_occasion_asset(
  p_key text, p_slot text, p_kind text, p_path text, p_alt text, p_options jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare v_occasion uuid;
begin
  if not platform.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into v_occasion from platform.occasions where key = p_key;
  if v_occasion is null then raise exception 'invalid_input' using errcode = 'P0001', detail = 'key'; end if;
  insert into platform.occasion_assets (occasion_id, slot, kind, path, alt, options)
  values (v_occasion, p_slot, p_kind, p_path, coalesce(p_alt, ''), coalesce(p_options, '{}'))
  on conflict (occasion_id, slot) do update
    set kind = excluded.kind, path = excluded.path, alt = excluded.alt, options = excluded.options,
        updated_at = now();
exception when check_violation then
  raise exception 'invalid_input' using errcode = 'P0001', detail = 'asset';
end $$;

create or replace function public.admin_delete_occasion_asset(p_key text, p_slot text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not platform.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from platform.occasion_assets a using platform.occasions o
   where a.occasion_id = o.id and o.key = p_key and a.slot = p_slot;
end $$;

/* ── Daily job (service role) ────────────────────────────────────────────── */

/** Rules of the active occasions (the job computes the coming periods from them). */
create or replace function public.occasion_rules()
returns table (key text, rule jsonb) language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.is_admin_or_service() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query select o.key, o.rule from platform.occasions o where o.is_active;
end $$;

/**
 * Tells every active café's owners about periods whose notice starts today (or was missed and
 * the period has not ended), once per period. Returns how many notifications were created.
 */
create or replace function public.announce_occasions()
returns int language plpgsql security definer set search_path = '' as $$
declare r record; v_n int; v_total int := 0;
begin
  if not platform.is_admin_or_service() then raise exception 'forbidden' using errcode = '42501'; end if;
  for r in
    select w.id, w.starts_on, w.ends_on, o.key, o.name
      from platform.occasion_windows w join platform.occasions o on o.id = w.occasion_id and o.is_active
     where current_date between w.starts_on - o.notice_days and w.ends_on
       and not exists (select 1 from platform.occasion_announcements a where a.window_id = w.id)
  loop
    insert into platform.notifications (recipient_user_id, type, data)
    select m.user_id, 'occasion_available'::platform.event_type,
           jsonb_build_object('cafe_slug', c.slug, 'cafe_name', c.name, 'occasion', r.key,
                              'occasion_name', r.name, 'starts_on', r.starts_on, 'ends_on', r.ends_on,
                              'window_id', r.id)
      from public.cafes c join public.cafe_members m on m.cafe_id = c.id and m.role = 'owner'
     where c.status = 'active';
    get diagnostics v_n = row_count;
    insert into platform.occasion_announcements (window_id, owners) values (r.id, v_n);
    v_total := v_total + v_n;
  end loop;
  return v_total;
end $$;

revoke execute on function public.admin_list_occasions() from anon;
revoke execute on function public.admin_save_occasion(text, jsonb, jsonb, jsonb, int, int, boolean) from anon;
revoke execute on function public.sync_occasion_windows(text, jsonb) from anon;
revoke execute on function public.admin_set_occasion_window(text, uuid, date, date) from anon;
revoke execute on function public.admin_delete_occasion_window(uuid) from anon;
revoke execute on function public.admin_save_occasion_asset(text, text, text, text, text, jsonb) from anon;
revoke execute on function public.admin_delete_occasion_asset(text, text) from anon;
revoke execute on function public.occasion_rules() from anon;
revoke execute on function public.announce_occasions() from public, anon, authenticated;
grant execute on function public.announce_occasions() to service_role;

/* ── Default occasions, periods 2026–2028 and asset rows ─────────────────── */

insert into platform.occasions (key, name, greeting, rule, notice_days, priority, sort_order) values
  ('ramadan',   '{"fr":"Ramadan","en":"Ramadan","ar":"رمضان"}',
                '{"fr":"Ramadan Kareem","en":"Ramadan Kareem","ar":"رمضان كريم"}',
                '{"type":"hijri","month":9,"day":1,"days":30}', 10, 20, 0),
  ('eid_fitr',  '{"fr":"Aïd el-Fitr","en":"Eid al-Fitr","ar":"عيد الفطر"}',
                '{"fr":"Aïd Moubarak","en":"Eid Mubarak","ar":"عيد مبارك"}',
                '{"type":"hijri","month":10,"day":1,"days":3}', 7, 30, 1),
  ('eid_adha',  '{"fr":"Aïd el-Kebir","en":"Eid al-Adha","ar":"عيد الأضحى"}',
                '{"fr":"Aïd Moubarak","en":"Eid Mubarak","ar":"عيد أضحى مبارك"}',
                '{"type":"hijri","month":12,"day":10,"days":4}', 7, 30, 2),
  ('christmas', '{"fr":"Noël","en":"Christmas","ar":"عيد الميلاد"}',
                '{"fr":"Joyeux Noël","en":"Merry Christmas","ar":"عيد ميلاد مجيد"}',
                '{"type":"fixed","from":"12-15","to":"12-31"}', 10, 20, 3),
  ('summer',    '{"fr":"Été","en":"Summer","ar":"الصيف"}',
                '{"fr":"Bel été !","en":"Happy summer!","ar":"صيفًا سعيدًا"}',
                '{"type":"fixed","from":"06-21","to":"09-15"}', 7, 10, 4),
  ('winter',    '{"fr":"Hiver","en":"Winter","ar":"الشتاء"}',
                '{"fr":"Bon hiver, au chaud !","en":"Stay warm this winter","ar":"شتاءً دافئًا"}',
                '{"type":"fixed","from":"12-01","to":"02-28"}', 7, 10, 5)
on conflict (key) do nothing;

insert into platform.occasion_windows (occasion_id, starts_on, ends_on)
select o.id, v.s::date, v.e::date
  from (values
    ('ramadan', '2026-02-18', '2026-03-19'), ('ramadan', '2027-02-08', '2027-03-09'),
    ('ramadan', '2028-01-28', '2028-02-26'),
    ('eid_fitr', '2026-03-20', '2026-03-22'), ('eid_fitr', '2027-03-09', '2027-03-11'),
    ('eid_fitr', '2028-02-26', '2028-02-28'),
    ('eid_adha', '2026-05-27', '2026-05-30'), ('eid_adha', '2027-05-16', '2027-05-19'),
    ('eid_adha', '2028-05-05', '2028-05-08'),
    ('christmas', '2026-12-15', '2026-12-31'), ('christmas', '2027-12-15', '2027-12-31'),
    ('christmas', '2028-12-15', '2028-12-31'),
    ('summer', '2026-06-21', '2026-09-15'), ('summer', '2027-06-21', '2027-09-15'),
    ('summer', '2028-06-21', '2028-09-15'),
    ('winter', '2026-12-01', '2027-02-28'), ('winter', '2027-12-01', '2028-02-28'),
    ('winter', '2028-12-01', '2029-02-28')
  ) v(k, s, e)
  join platform.occasions o on o.key = v.k
on conflict (occasion_id, starts_on) do nothing;

-- One file per slot, uploaded by scripts/seed-occasions.mjs (same paths). "empty" reuses the banner.
insert into platform.occasion_assets (occasion_id, slot, kind, path, alt)
select o.id, s.slot, s.kind, o.key || '/' || s.file, ''
  from platform.occasions o
 cross join (values
   ('background', 'svg', 'background.svg'), ('ambient', 'lottie', 'ambient.json'),
   ('card', 'lottie', 'card.json'), ('button', 'svg', 'button.svg'),
   ('header', 'svg', 'header.svg'), ('banner', 'svg', 'banner.svg'),
   ('book', 'svg', 'book.svg'), ('empty', 'svg', 'banner.svg')
 ) s(slot, kind, file)
on conflict (occasion_id, slot) do nothing;
