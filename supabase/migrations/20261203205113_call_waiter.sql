-- Call a waiter: a customer with a table order still open (new → ready) calls a waiter from their
-- order page; the café's staff working now (orders.handle, on shift) get a notification + push;
-- the one who answers taps "On my way" and the customer's page shows "A waiter is coming".
-- Also: "any distance" (0) for the table-order radius, for tests.

alter type platform.event_type add value if not exists 'waiter_called';

/* ── Radius: 0 = any distance (no location check) ───────────────────────── */

alter table public.cafes drop constraint cafes_order_radius_m_check;
alter table public.cafes add constraint cafes_order_radius_m_check
  check (order_radius_m = 0 or order_radius_m between 50 and 500);

create or replace function platform.check_near(c public.cafes, p_lat double precision,
  p_lng double precision, p_accuracy double precision)
returns void language plpgsql stable set search_path = '' as $$
declare v_d double precision;
begin
  if c.order_radius_m = 0 then return; end if; -- "any distance" (tests)
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    if p_lat is null and p_lng is null and not platform.gps_required() then return; end if;
    raise exception 'location_required' using errcode = 'P0001';
  end if;
  v_d := platform.distance_m(c.latitude, c.longitude, p_lat, p_lng);
  if v_d - least(greatest(coalesce(p_accuracy, 0), 0), 100) > c.order_radius_m then
    raise exception 'too_far' using errcode = 'P0001',
      detail = jsonb_build_object('distance', round(v_d)::int, 'radius', c.order_radius_m)::text;
  end if;
end $$;

/** Owner: how far from the café a table order may be placed (50–500 m, or 0 = any distance). */
create or replace function public.set_my_order_radius(p_slug text, p_metres int)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'orders.settings', true);
begin
  if p_metres is null or not (p_metres = 0 or p_metres between 50 and 500) then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'radius';
  end if;
  update public.cafes set order_radius_m = p_metres, updated_at = now() where id = v_cafe;
end $$;

/* ── Waiter calls ────────────────────────────────────────────────────────── */

create table public.waiter_calls (
  id uuid primary key default gen_random_uuid(),
  cafe_id uuid not null references public.cafes (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  reason text not null check (reason in ('question', 'bill', 'help', 'other')),
  note text not null default '' check (char_length(note) <= 140),
  status text not null default 'open' check (status in ('open', 'accepted', 'done')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  done_at timestamptz,
  push_sent_at timestamptz
);
-- One call at a time per order.
create unique index waiter_calls_one_active on public.waiter_calls (order_id) where status <> 'done';
create index waiter_calls_cafe_status on public.waiter_calls (cafe_id, status);
alter table public.waiter_calls enable row level security;
revoke all on public.waiter_calls from anon, authenticated;

/** An accepted call is finished by itself after 10 minutes (the waiter came). */
create or replace function platform.expire_waiter_calls(p_order uuid)
returns void language sql set search_path = '' as $$
  update public.waiter_calls set status = 'done', done_at = now()
   where order_id = p_order and status = 'accepted' and accepted_at < now() - interval '10 minutes'
$$;

/** Tells the board ('orders:<cafe>') and the customer's page ('order:<token>') to refresh. */
create or replace function platform.broadcast_waiter_call(o public.orders, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(
    jsonb_build_object('id', o.id, 'number', o.number, 'status', o.status, 'isNew', false,
                       'call', p_status),
    'order', 'orders:' || o.cafe_id::text, true);
  perform realtime.send(jsonb_build_object('status', o.status, 'waiter', p_status),
    'order', 'order:' || o.token, false);
exception when others then
  raise warning 'broadcast_waiter_call failed: %', sqlerrm;
end $$;

/** The customer's current call (null when none): {status, reason, createdAt, acceptedAt}. */
create or replace function platform.current_waiter_call(p_order uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('status', w.status, 'reason', w.reason, 'createdAt', w.created_at,
                            'acceptedAt', w.accepted_at)
    from public.waiter_calls w
   where w.order_id = p_order and w.status <> 'done'
     and not (w.status = 'accepted' and w.accepted_at < now() - interval '10 minutes')
$$;

/**
 * Customer (anon, the order token is the proof): calls a waiter to their table. The order must be
 * a table order still open. One call at a time; a new call at most once a minute.
 * Notifies the café members who can handle orders now (owner, staff on shift).
 * Errors: forbidden | invalid_status | invalid_input | already_called | too_soon.
 */
create or replace function public.call_waiter(p_slug text, p_token text, p_reason text,
  p_note text default '')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.cafes; o public.orders; v_note text := btrim(coalesce(p_note, '')); v_id uuid;
begin
  select * into c from public.cafes where slug = lower(btrim(coalesce(p_slug, ''))) and status = 'active';
  select * into o from public.orders where token = p_token and cafe_id = c.id for update;
  if c.id is null or o.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if o.kind <> 'table' or o.status not in ('new','accepted','preparing','ready') then
    raise exception 'invalid_status' using errcode = 'P0001';
  end if;
  if coalesce(p_reason, '') not in ('question','bill','help','other') or char_length(v_note) > 140 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  perform platform.expire_waiter_calls(o.id);
  if exists (select 1 from public.waiter_calls where order_id = o.id and status <> 'done') then
    raise exception 'already_called' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.waiter_calls where order_id = o.id
              and created_at > now() - interval '1 minute') then
    raise exception 'too_soon' using errcode = 'P0001';
  end if;

  insert into public.waiter_calls (cafe_id, order_id, reason, note)
  values (c.id, o.id, p_reason, v_note) returning id into v_id;

  insert into platform.notifications (recipient_user_id, type, data)
  select m.user_id, 'waiter_called'::platform.event_type,
         jsonb_build_object('cafe_slug', c.slug, 'cafe_name', c.name, 'table_label', o.table_label,
                            'order_number', o.number, 'reason', p_reason, 'note', v_note,
                            'call_id', v_id)
    from public.cafe_members m
   where m.cafe_id = c.id and platform.can(c.id, m.user_id, 'orders.handle');

  perform platform.broadcast_waiter_call(o, 'open');
  return platform.current_waiter_call(o.id);
end $$;

/** Customer: their current call, or null. */
create or replace function public.get_public_waiter_call(p_slug text, p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select platform.current_waiter_call(o.id)
    from public.orders o join public.cafes c on c.id = o.cafe_id
   where o.token = p_token and c.slug = lower(btrim(coalesce(p_slug, ''))) and c.status = 'active'
$$;

/** Staff (board): open and accepted calls of orders still open, oldest first. */
create or replace function public.get_my_waiter_calls(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', w.id, 'orderId', o.id, 'orderNumber', o.number, 'tableLabel', o.table_label,
           'reason', w.reason, 'note', w.note, 'status', w.status, 'createdAt', w.created_at,
           'acceptedAt', w.accepted_at, 'acceptedByMe', w.accepted_by = auth.uid(),
           'acceptedBy', nullif(btrim(coalesce(a.full_name, u.raw_user_meta_data ->> 'full_name',
                                               split_part(u.email::text, '@', 1), '')), ''))
           order by w.created_at), '[]'::jsonb)
    from public.waiter_calls w
    join public.orders o on o.id = w.order_id and o.status in ('new','accepted','preparing','ready')
    left join auth.users u on u.id = w.accepted_by
    left join platform.owner_accounts a on a.user_id = w.accepted_by
   where w.cafe_id = platform.cafe_for(p_slug, 'orders.read')
     and w.status <> 'done'
     and not (w.status = 'accepted' and w.accepted_at < now() - interval '10 minutes')
$$;

/**
 * Staff: answers a call — 'accepted' ("On my way", only while open) or 'done'.
 * Errors: forbidden | invalid_input | invalid_status.
 */
create or replace function public.answer_waiter_call(p_slug text, p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'orders.handle'); w public.waiter_calls; o public.orders;
begin
  if coalesce(p_status, '') not in ('accepted', 'done') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  select * into w from public.waiter_calls where id = p_id and cafe_id = v_cafe for update;
  if w.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if w.status = 'done' or (p_status = 'accepted' and w.status <> 'open') then
    raise exception 'invalid_status' using errcode = 'P0001';
  end if;
  if p_status = 'accepted' then
    update public.waiter_calls set status = 'accepted', accepted_at = now(), accepted_by = auth.uid()
     where id = w.id;
  else
    update public.waiter_calls set status = 'done', done_at = now() where id = w.id;
  end if;
  select * into o from public.orders where id = w.order_id;
  perform platform.broadcast_waiter_call(o, p_status);
end $$;

/** Push to the devices of members who can handle orders now: once per call, within 2 minutes. */
create or replace function public.push_waiter_call_targets(p_slug text, p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare w public.waiter_calls; o public.orders; c public.cafes;
begin
  select wc.* into w from public.waiter_calls wc
    join public.orders ord on ord.id = wc.order_id
    join public.cafes cf on cf.id = wc.cafe_id
   where ord.token = p_token and cf.slug = lower(btrim(coalesce(p_slug, '')))
     and wc.status = 'open' and wc.push_sent_at is null
     and wc.created_at > now() - interval '2 minutes'
   for update of wc;
  if w.id is null then return null; end if;
  update public.waiter_calls set push_sent_at = now() where id = w.id;
  select * into o from public.orders where id = w.order_id;
  select * into c from public.cafes where id = w.cafe_id;
  return jsonb_build_object(
    'call', jsonb_build_object('number', o.number, 'tableLabel', o.table_label,
                               'reason', w.reason, 'note', w.note),
    'cafe', jsonb_build_object('name', c.name, 'slug', c.slug),
    'subscriptions', coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh,
                                                                   'auth', s.auth, 'locale', s.locale))
                                 from platform.push_subscriptions s
                                where s.cafe_id = w.cafe_id and s.kind = 'owner'
                                  and platform.can(w.cafe_id, s.user_id, 'orders.handle')),
                              '[]'::jsonb));
end $$;

revoke all on function platform.expire_waiter_calls(uuid) from public;
revoke all on function platform.broadcast_waiter_call(public.orders, text) from public;
revoke all on function platform.current_waiter_call(uuid) from public;
revoke all on function public.call_waiter(text, text, text, text) from public;
revoke all on function public.get_public_waiter_call(text, text) from public;
revoke all on function public.get_my_waiter_calls(text) from public, anon;
revoke all on function public.answer_waiter_call(text, uuid, text) from public, anon;
revoke all on function public.push_waiter_call_targets(text, text) from public, anon, authenticated;
grant execute on function public.call_waiter(text, text, text, text) to anon, authenticated;
grant execute on function public.get_public_waiter_call(text, text) to anon, authenticated;
grant execute on function public.get_my_waiter_calls(text) to authenticated;
grant execute on function public.answer_waiter_call(text, uuid, text) to authenticated;
grant execute on function public.push_waiter_call_targets(text, text) to service_role;
