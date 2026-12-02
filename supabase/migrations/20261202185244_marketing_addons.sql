-- Marketing add-ons (Loyalty points, Lucky wheel, Promo codes), sold per café:
--   · platform.addons: the catalogue, with the monthly price set by admins (null = "Contact us");
--   · platform.cafe_addons: per café, owner REQUESTS → admins are notified → an admin activates
--     (optionally until a date), declines, or ends it later → the owner is notified;
--   · platform.cafe_has_addon(cafe, key): the gate every marketing function checks;
--   · permissions marketing.read / marketing.edit (Owner: all; Manager: both by default).
-- Billing is offline for now (the admin activates once the owner has paid).

alter type platform.event_type add value if not exists 'addon_requested';
alter type platform.event_type add value if not exists 'addon_decided';

/* ── Catalogue ───────────────────────────────────────────────────────────── */

create or replace function platform.addon_keys()
returns text[] language sql immutable set search_path = '' as $$
  select array['loyalty', 'wheel', 'promo']
$$;

create table platform.addons (
  key           text primary key check (key = any (platform.addon_keys())),
  monthly_price numeric(12,3) check (monthly_price >= 0),
  currency      text check (currency ~ '^[A-Z]{3}$'),
  is_available  boolean not null default true,
  sort_order    int not null default 0,
  updated_at    timestamptz not null default now(),
  check ((monthly_price is null) = (currency is null))
);
alter table platform.addons enable row level security;
comment on table platform.addons is
  'Marketing add-ons catalogue. RLS on, no policies: get_addon_prices / admin_* RPCs only.';
insert into platform.addons (key, sort_order)
values ('loyalty', 0), ('wheel', 1), ('promo', 2)
on conflict (key) do nothing;

/* ── Per café ────────────────────────────────────────────────────────────── */

create table platform.cafe_addons (
  id            uuid primary key default gen_random_uuid(),
  cafe_id       uuid not null references public.cafes (id) on delete cascade,
  addon         text not null references platform.addons (key),
  status        text not null check (status in ('requested', 'active', 'declined', 'ended')),
  note          text not null default '' check (char_length(note) <= 300),
  decision_note text not null default '' check (char_length(decision_note) <= 300),
  requested_by  uuid references auth.users (id) on delete set null,
  decided_by    uuid references auth.users (id) on delete set null,
  requested_at  timestamptz,
  activated_at  timestamptz,
  ends_at       timestamptz,
  decided_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
-- One open row (requested or active) per café and add-on; declined/ended rows are history.
create unique index cafe_addons_open_idx
  on platform.cafe_addons (cafe_id, addon) where status in ('requested', 'active');
create index cafe_addons_status_idx on platform.cafe_addons (status, created_at desc);
alter table platform.cafe_addons enable row level security;
comment on table platform.cafe_addons is
  'Marketing add-ons per café. RLS on, no policies: *_my_addon(s) / admin_* RPCs only.';

/** Is the add-on active for the café now (status active and not past its end date)? */
create or replace function platform.cafe_has_addon(p_cafe uuid, p_addon text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from platform.cafe_addons a
     where a.cafe_id = p_cafe and a.addon = p_addon and a.status = 'active'
       and (a.ends_at is null or a.ends_at > now()))
$$;

/** Add-ons of a café: one entry per catalogue add-on with its price and the café's state. */
create or replace function platform.cafe_addons_json(p_cafe uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'key', d.key, 'price', d.monthly_price, 'currency', d.currency,
           'available', d.is_available,
           'status', case
             when o.status = 'active' and o.ends_at is not null and o.ends_at <= now() then null
             else o.status end,
           'note', coalesce(o.note, ''),
           'requestedAt', o.requested_at, 'activatedAt', o.activated_at, 'endsAt', o.ends_at,
           'last', case when l.id is null then null else jsonb_build_object(
             'status', l.status, 'note', l.decision_note, 'at', l.decided_at) end)
         order by d.sort_order), '[]'::jsonb)
    from platform.addons d
    left join platform.cafe_addons o
      on o.cafe_id = p_cafe and o.addon = d.key and o.status in ('requested', 'active')
    left join lateral (
      select h.id, h.status, h.decision_note, h.decided_at
        from platform.cafe_addons h
       where h.cafe_id = p_cafe and h.addon = d.key and h.status in ('declined', 'ended')
       order by h.decided_at desc nulls last limit 1) l on true
$$;

/* ── Permissions: marketing.read / marketing.edit ────────────────────────── */

create or replace function platform.permission_keys()
returns text[] language sql immutable set search_path = '' as $$
  select array[
    'dashboard.read',
    'orders.read', 'orders.handle', 'orders.settings',
    'menu.read', 'menu.availability', 'menu.edit',
    'tables.read', 'tables.edit', 'tables.qr',
    'website.read', 'website.edit', 'website.publish',
    'marketing.read', 'marketing.edit',
    'settings.cafe', 'settings.hours', 'settings.display', 'settings.languages',
    'staff.manage'
  ]
$$;

create or replace function platform.seed_cafe_roles(p_cafe uuid)
returns void language sql set search_path = '' as $$
  insert into public.cafe_roles (cafe_id, key, name, description, permissions, is_locked, sort_order)
  values
    (p_cafe, 'owner', 'Owner', '', platform.permission_keys(), true, 0),
    (p_cafe, 'manager', 'Manager', '',
     array['dashboard.read','orders.read','orders.handle','orders.settings','menu.read','menu.availability',
           'menu.edit','tables.read','tables.edit','tables.qr','website.read','website.edit',
           'website.publish','marketing.read','marketing.edit','settings.hours','settings.display'],
     false, 1),
    (p_cafe, 'waiter', 'Waiter', '',
     array['dashboard.read','orders.read','orders.handle','menu.read','menu.availability','tables.read'],
     false, 2)
  on conflict (cafe_id, key) do nothing
$$;

-- Existing cafés: the locked Owner role gets everything; built-in Managers get Marketing.
update public.cafe_roles set permissions = platform.permission_keys(), updated_at = now()
 where is_locked;
update public.cafe_roles
   set permissions = array(select distinct unnest(permissions || array['marketing.read','marketing.edit'])
                            order by 1),
       updated_at = now()
 where key = 'manager';

/* ── Public: prices for the pricing page ─────────────────────────────────── */

create or replace function public.get_addon_prices()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'key', key, 'price', monthly_price, 'currency', currency) order by sort_order), '[]'::jsonb)
    from platform.addons where is_available
$$;
grant execute on function public.get_addon_prices() to anon, authenticated;

/* ── Owner / team ────────────────────────────────────────────────────────── */

/** The café's add-ons (team members with marketing.read). */
create or replace function public.get_my_addons(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  return platform.cafe_addons_json(platform.cafe_for(p_slug, 'marketing.read'));
end $$;

/**
 * Asks Serbi to activate an add-on (owner only: it is a paid service); notifies the admins.
 * Raises invalid_input (addon / note) | conflict (already requested or active).
 */
create or replace function public.request_my_addon(p_slug text, p_addon text, p_note text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_cafe uuid := platform.cafe_for(p_slug, 'staff.manage', true);
  c public.cafes;
  v_note text := btrim(coalesce(p_note, ''));
  v_id uuid;
  v_event uuid;
  v_data jsonb;
begin
  if not exists (select 1 from platform.addons where key = p_addon and is_available) then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'addon';
  end if;
  if char_length(v_note) > 300 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'note';
  end if;
  -- An active row past its end date is closed first, so the café can ask again.
  update platform.cafe_addons
     set status = 'ended', decided_at = coalesce(decided_at, ends_at), updated_at = now()
   where cafe_id = v_cafe and addon = p_addon and status = 'active' and ends_at <= now();
  insert into platform.cafe_addons (cafe_id, addon, status, note, requested_by, requested_at)
  values (v_cafe, p_addon, 'requested', v_note, auth.uid(), now())
  returning id into v_id; -- already requested or active → conflict (23505)

  select * into c from public.cafes where id = v_cafe;
  v_data := jsonb_build_object('cafe_slug', c.slug, 'cafe_name', c.name, 'addon', p_addon,
                               'request_id', v_id, 'note', v_note);
  insert into platform.events (type, subject_user_id, actor_user_id, payload)
  values ('addon_requested', auth.uid(), auth.uid(), v_data)
  returning id into v_event;
  insert into platform.notifications (recipient_user_id, type, event_id, data)
  select a.user_id, 'addon_requested', v_event, v_data from platform.platform_admins a;
  return v_id;
end $$;

/** Withdraws a pending request (owner only). Raises invalid_status when nothing is pending. */
create or replace function public.cancel_my_addon_request(p_slug text, p_addon text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'staff.manage', true);
begin
  delete from platform.cafe_addons
   where cafe_id = v_cafe and addon = p_addon and status = 'requested';
  if not found then raise exception 'invalid_status' using errcode = 'P0001'; end if;
end $$;

revoke execute on function public.get_my_addons(text) from anon;
revoke execute on function public.request_my_addon(text, text, text) from anon;
revoke execute on function public.cancel_my_addon_request(text, text) from anon;

/* ── Admin ───────────────────────────────────────────────────────────────── */

/** Add-on rows by status (null = all), newest first. */
create or replace function public.admin_list_addon_requests(p_status text default 'requested')
returns table (id uuid, cafe_slug text, cafe_name text, addon text, status text, note text,
               decision_note text, owner_email text, requested_at timestamptz,
               activated_at timestamptz, ends_at timestamptz, decided_at timestamptz,
               created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    select a.id, c.slug, c.name, a.addon, a.status, a.note, a.decision_note, u.email::text,
           a.requested_at, a.activated_at, a.ends_at, a.decided_at, a.created_at
      from platform.cafe_addons a
      join public.cafes c on c.id = a.cafe_id
      left join auth.users u on u.id = a.requested_by
     where p_status is null or a.status = p_status
     order by a.created_at desc
     limit 500;
end $$;

/** Add-ons of a café for the admin café page (null when the café does not exist). */
create or replace function public.admin_get_cafe_addons(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_cafe uuid;
begin
  if not platform.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select id into v_cafe from public.cafes where slug = lower(btrim(coalesce(p_slug, '')));
  if v_cafe is null then return null; end if;
  return platform.cafe_addons_json(v_cafe);
end $$;

/**
 * activate: a pending request (or none) becomes active, until p_ends_at if given; on an active
 * add-on it changes the end date. decline: a pending request. end: an active add-on stops now.
 * Notifies the owners. Raises invalid_input | invalid_status.
 */
create or replace function public.admin_set_cafe_addon(
  p_slug text, p_addon text, p_action text, p_ends_at timestamptz default null, p_note text default ''
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  c public.cafes;
  r platform.cafe_addons;
  v_note text := btrim(coalesce(p_note, ''));
  v_status text;
  v_event uuid;
  v_data jsonb;
begin
  if not platform.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into c from public.cafes where slug = lower(btrim(coalesce(p_slug, ''))) for update;
  if c.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if not exists (select 1 from platform.addons where key = p_addon) then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'addon';
  end if;
  if p_action not in ('activate', 'decline', 'end') then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'action';
  end if;
  if char_length(v_note) > 300 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'note';
  end if;
  if p_ends_at is not null and p_ends_at <= now() then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'ends_at';
  end if;

  -- Close an active row past its end date first (it no longer counts as active).
  update platform.cafe_addons
     set status = 'ended', decided_at = coalesce(decided_at, ends_at), updated_at = now()
   where cafe_id = c.id and addon = p_addon and status = 'active' and ends_at <= now();
  select * into r from platform.cafe_addons
   where cafe_id = c.id and addon = p_addon and status in ('requested', 'active') for update;

  if p_action = 'activate' then
    if r.id is null then
      insert into platform.cafe_addons (cafe_id, addon, status, decision_note, decided_by,
                                        activated_at, ends_at, decided_at)
      values (c.id, p_addon, 'active', v_note, auth.uid(), now(), p_ends_at, now());
    elsif r.status = 'requested' then
      update platform.cafe_addons
         set status = 'active', decision_note = v_note, decided_by = auth.uid(),
             activated_at = now(), ends_at = p_ends_at, decided_at = now(), updated_at = now()
       where id = r.id;
    else -- already active: new end date only (no notification)
      update platform.cafe_addons
         set ends_at = p_ends_at, decision_note = coalesce(nullif(v_note, ''), decision_note),
             updated_at = now()
       where id = r.id;
      return;
    end if;
    v_status := 'active';
  elsif p_action = 'decline' then
    if r.id is null or r.status <> 'requested' then
      raise exception 'invalid_status' using errcode = 'P0001';
    end if;
    update platform.cafe_addons
       set status = 'declined', decision_note = v_note, decided_by = auth.uid(),
           decided_at = now(), updated_at = now()
     where id = r.id;
    v_status := 'declined';
  else
    if r.id is null or r.status <> 'active' then
      raise exception 'invalid_status' using errcode = 'P0001';
    end if;
    update platform.cafe_addons
       set status = 'ended', decision_note = v_note, decided_by = auth.uid(), ends_at = now(),
           decided_at = now(), updated_at = now()
     where id = r.id;
    v_status := 'ended';
  end if;

  v_data := jsonb_strip_nulls(jsonb_build_object(
    'cafe_slug', c.slug, 'cafe_name', c.name, 'addon', p_addon, 'status', v_status,
    'ends_at', p_ends_at, 'note', nullif(v_note, '')));
  insert into platform.events (type, subject_user_id, actor_user_id, payload)
  values ('addon_decided', r.requested_by, auth.uid(), v_data)
  returning id into v_event;
  -- The café's owners (and the requester, if they are someone else).
  insert into platform.notifications (recipient_user_id, type, event_id, data)
  select distinct u, 'addon_decided'::platform.event_type, v_event, v_data
    from (select m.user_id as u from public.cafe_members m
           where m.cafe_id = c.id and m.role = 'owner'
          union select r.requested_by where r.requested_by is not null) x;
end $$;

/** Catalogue with prices (admin settings). */
create or replace function public.admin_list_addons()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not platform.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'key', a.key, 'price', a.monthly_price, 'currency', a.currency,
            'available', a.is_available,
            'active', (select count(*) from platform.cafe_addons x
                        where x.addon = a.key and x.status = 'active'
                          and (x.ends_at is null or x.ends_at > now())),
            'requested', (select count(*) from platform.cafe_addons x
                           where x.addon = a.key and x.status = 'requested'))
          order by a.sort_order), '[]'::jsonb)
            from platform.addons a);
end $$;

/** Sets an add-on's monthly price (null price = "Contact us") and whether it is sold. */
create or replace function public.admin_set_addon(
  p_key text, p_price numeric, p_currency text, p_available boolean
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not platform.is_platform_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_price is not null and (p_price < 0 or p_price > 100000) then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'price';
  end if;
  if (p_price is null) <> (nullif(btrim(coalesce(p_currency, '')), '') is null)
     or (p_currency is not null and p_currency !~ '^[A-Z]{3}$') then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'currency';
  end if;
  update platform.addons
     set monthly_price = p_price, currency = nullif(btrim(coalesce(p_currency, '')), ''),
         is_available = coalesce(p_available, true), updated_at = now()
   where key = p_key;
  if not found then raise exception 'invalid_input' using errcode = 'P0001', detail = 'addon'; end if;
end $$;

revoke execute on function public.admin_list_addon_requests(text) from anon;
revoke execute on function public.admin_get_cafe_addons(text) from anon;
revoke execute on function public.admin_set_cafe_addon(text, text, text, timestamptz, text) from anon;
revoke execute on function public.admin_list_addons() from anon;
revoke execute on function public.admin_set_addon(text, numeric, text, boolean) from anon;
