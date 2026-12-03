-- Marketing step 4: lucky wheel (add-on 'wheel').
--   · Per café: on/off, when customers may spin (after a served order, once a day, for points),
--     4–12 slices with a weight each (the chance = weight / total), prize validity in days.
--   · Prizes: % / amount / free item (a voucher, source 'wheel', valid N days), bonus loyalty
--     points, or nothing ("try again"). The draw happens HERE (server side), never in the browser.
--   · A spin needs a signed-in customer. One spin per served order (that customer's), one daily
--     spin per café day, points spins cost the configured points.

alter table platform.points_ledger drop constraint points_ledger_reason_check;
alter table platform.points_ledger add constraint points_ledger_reason_check
  check (reason in ('order', 'welcome', 'redeem', 'adjust', 'refund', 'wheel'));

create table platform.wheel_configs (
  cafe_id            uuid primary key references public.cafes (id) on delete cascade,
  is_enabled         boolean not null default false,
  after_order        boolean not null default true,
  daily              boolean not null default false,
  points_cost        int check (points_cost between 1 and 1000000),
  prize_expiry_days  int not null default 30 check (prize_expiry_days between 1 and 365),
  slices             jsonb not null default '[]',
  updated_at         timestamptz not null default now()
);
alter table platform.wheel_configs enable row level security;

create table platform.wheel_spins (
  id          uuid primary key default gen_random_uuid(),
  cafe_id     uuid not null references public.cafes (id) on delete cascade,
  customer_id uuid not null references platform.customers (id) on delete cascade,
  source      text not null check (source in ('order', 'daily', 'points')),
  order_id    uuid references public.orders (id) on delete set null,
  day         date not null,
  slice       int not null,
  prize       jsonb not null,
  voucher_id  uuid references platform.vouchers (id) on delete set null,
  points      int not null default 0,
  created_at  timestamptz not null default now()
);
create unique index wheel_spins_order_once on platform.wheel_spins (order_id) where source = 'order';
create unique index wheel_spins_daily_once on platform.wheel_spins (cafe_id, customer_id, day) where source = 'daily';
create index wheel_spins_cafe_idx on platform.wheel_spins (cafe_id, created_at desc);
alter table platform.wheel_spins enable row level security;

/** Wheel is on for the café (add-on active and switched on)? */
create or replace function platform.wheel_on(p_cafe uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select platform.cafe_has_addon(p_cafe, 'wheel')
     and coalesce((select is_enabled from platform.wheel_configs where cafe_id = p_cafe), false)
$$;

/**
 * Raises invalid_input (DETAIL = slices) unless p is 4–12 slices
 * {label 1–30, i18n, kind percent|fixed|free_item|points|nothing, value, maxDiscount, itemId,
 *  weight 0–1000} with at least one weight > 0. Free items must be items of the café.
 */
create or replace function platform.check_wheel_slices(p_cafe uuid, p jsonb)
returns void language plpgsql stable security definer set search_path = '' as $$
declare s jsonb; v_kind text; v_value numeric; v_weight int; v_total int := 0;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) not between 4 and 12 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'slices';
  end if;
  for s in select * from jsonb_array_elements(p) loop
    v_kind := s ->> 'kind';
    if char_length(btrim(coalesce(s ->> 'label', ''))) not between 1 and 30
       or v_kind is null or v_kind not in ('percent', 'fixed', 'free_item', 'points', 'nothing') then
      raise exception 'invalid_input' using errcode = 'P0001', detail = 'slices';
    end if;
    perform platform.check_i18n(coalesce(s -> 'i18n', '{}'), array['label'], array[30]);
    begin
      v_weight := (s ->> 'weight')::int;
      v_value := coalesce((s ->> 'value')::numeric, 0);
    exception when others then
      raise exception 'invalid_input' using errcode = 'P0001', detail = 'slices';
    end;
    if v_weight is null or v_weight not between 0 and 1000
       or (v_kind = 'percent' and v_value not between 1 and 100)
       or (v_kind = 'fixed' and (v_value <= 0 or v_value > 100000))
       or (v_kind = 'points' and (v_value < 1 or v_value > 100000 or v_value <> trunc(v_value)))
       or (v_kind = 'free_item' and not exists (
             select 1 from public.menu_items where id::text = s ->> 'itemId' and cafe_id = p_cafe)) then
      raise exception 'invalid_input' using errcode = 'P0001', detail = 'slices';
    end if;
    v_total := v_total + v_weight;
  end loop;
  if v_total = 0 then raise exception 'invalid_input' using errcode = 'P0001', detail = 'slices'; end if;
end $$;

/** Slices as customers see them (no weights: the odds stay the café's business). */
create or replace function platform.wheel_public_slices(p jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'label', s ->> 'label', 'i18n', coalesce(s -> 'i18n', '{}'), 'kind', s ->> 'kind')
         order by o), '[]')
    from jsonb_array_elements(p) with ordinality as x(s, o)
$$;

/**
 * Café site: the wheel and what the signed-in customer may do now. p_order_token: an order of
 * theirs (after-order spin). {enabled, slices, rules, signedIn, can: {order, daily, points}, points}.
 */
create or replace function public.get_wheel(p_slug text, p_token text, p_order_token text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  c public.cafes;
  w platform.wheel_configs;
  v_customer uuid;
  o public.orders;
  v_points int;
begin
  select * into c from public.cafes where slug = lower(btrim(coalesce(p_slug, ''))) and status = 'active';
  if c.id is null or not platform.wheel_on(c.id) then return jsonb_build_object('enabled', false); end if;
  select * into w from platform.wheel_configs where cafe_id = c.id;
  v_customer := platform.customer_for(c.id, p_token);
  if p_order_token is not null then
    select * into o from public.orders where token = p_order_token and cafe_id = c.id;
  end if;
  select points into v_points from platform.cafe_customers where cafe_id = c.id and customer_id = v_customer;
  return jsonb_build_object(
    'enabled', true,
    'slices', platform.wheel_public_slices(w.slices),
    'rules', jsonb_build_object('afterOrder', w.after_order, 'daily', w.daily, 'pointsCost', w.points_cost,
                                'prizeDays', w.prize_expiry_days),
    'signedIn', v_customer is not null,
    'points', v_points,
    'can', jsonb_build_object(
      'order', v_customer is not null and w.after_order and o.id is not null and o.status = 'served'
               and o.customer_id = v_customer
               and not exists (select 1 from platform.wheel_spins s where s.order_id = o.id and s.source = 'order'),
      'orderServedOtherCustomer', o.id is not null and o.status = 'served' and o.customer_id is distinct from v_customer,
      'daily', v_customer is not null and w.daily
               and not exists (select 1 from platform.wheel_spins s
                                where s.cafe_id = c.id and s.customer_id = v_customer and s.source = 'daily'
                                  and s.day = (now() at time zone c.timezone)::date),
      'points', v_customer is not null and w.points_cost is not null and platform.loyalty_on(c.id)
                and coalesce(v_points, 0) >= w.points_cost));
end $$;

/**
 * Spins the wheel (source order | daily | points). Draws a slice by weight, gives the prize
 * (a voucher, points or nothing) and returns {slice, prize: {label, i18n, kind, value, …},
 * voucherId, points, expiresAt}. Raises forbidden | not_allowed (DETAIL = why) | not_enough_points.
 */
create or replace function public.spin_wheel(p_slug text, p_token text, p_source text, p_order_token text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.cafes;
  w platform.wheel_configs;
  v_customer uuid;
  o public.orders;
  v_day date;
  v_total int;
  v_draw numeric;
  v_acc int := 0;
  v_idx int := -1;
  s jsonb;
  v_i int := 0;
  v_voucher uuid;
  v_points int := 0;
  v_expires timestamptz;
begin
  select * into c from public.cafes where slug = lower(btrim(coalesce(p_slug, ''))) and status = 'active';
  v_customer := platform.customer_for(c.id, p_token);
  if c.id is null or v_customer is null or not platform.wheel_on(c.id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into w from platform.wheel_configs where cafe_id = c.id;
  -- One spin at a time per customer (serialises the checks below).
  perform 1 from platform.cafe_customers where cafe_id = c.id and customer_id = v_customer for update;
  v_day := (now() at time zone c.timezone)::date;

  if p_source = 'order' then
    select * into o from public.orders where token = p_order_token and cafe_id = c.id;
    if not w.after_order or o.id is null or o.customer_id is distinct from v_customer or o.status <> 'served' then
      raise exception 'not_allowed' using errcode = 'P0001', detail = 'order';
    end if;
    if exists (select 1 from platform.wheel_spins where order_id = o.id and source = 'order') then
      raise exception 'not_allowed' using errcode = 'P0001', detail = 'used';
    end if;
  elsif p_source = 'daily' then
    if not w.daily then raise exception 'not_allowed' using errcode = 'P0001', detail = 'daily'; end if;
    if exists (select 1 from platform.wheel_spins where cafe_id = c.id and customer_id = v_customer
                 and source = 'daily' and day = v_day) then
      raise exception 'not_allowed' using errcode = 'P0001', detail = 'used';
    end if;
  elsif p_source = 'points' then
    if w.points_cost is null or not platform.loyalty_on(c.id) then
      raise exception 'not_allowed' using errcode = 'P0001', detail = 'points';
    end if;
    if coalesce((select points from platform.cafe_customers where cafe_id = c.id and customer_id = v_customer), 0)
       < w.points_cost then
      raise exception 'not_enough_points' using errcode = 'P0001';
    end if;
  else
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'source';
  end if;

  -- Weighted draw (cryptographic randomness).
  select sum((x ->> 'weight')::int) into v_total from jsonb_array_elements(w.slices) x;
  if coalesce(v_total, 0) <= 0 then raise exception 'not_allowed' using errcode = 'P0001', detail = 'config'; end if;
  v_draw := (('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % v_total);
  for s in select * from jsonb_array_elements(w.slices) loop
    v_acc := v_acc + (s ->> 'weight')::int;
    if v_idx < 0 and v_draw < v_acc then v_idx := v_i; end if;
    v_i := v_i + 1;
  end loop;
  s := w.slices -> v_idx;

  if p_source = 'points' then
    perform platform.add_points(c.id, v_customer, -w.points_cost, 'wheel', null, null, 'spin');
  end if;
  if s ->> 'kind' in ('percent', 'fixed', 'free_item') then
    v_expires := now() + make_interval(days => w.prize_expiry_days);
    insert into platform.vouchers (cafe_id, customer_id, source, name, i18n, kind, value, max_discount, item_id,
                                   expires_at)
    values (c.id, v_customer, 'wheel', s ->> 'label', coalesce(s -> 'i18n', '{}'), s ->> 'kind',
            case when s ->> 'kind' = 'free_item' then 0 else (s ->> 'value')::numeric end,
            case when s ->> 'kind' = 'percent' then nullif(s ->> 'maxDiscount', '')::numeric end,
            case when s ->> 'kind' = 'free_item' then (s ->> 'itemId')::uuid end, v_expires)
    returning id into v_voucher;
  elsif s ->> 'kind' = 'points' then
    v_points := (s ->> 'value')::int;
    perform platform.add_points(c.id, v_customer, v_points, 'wheel', o.id, null, 'prize');
  end if;

  insert into platform.wheel_spins (cafe_id, customer_id, source, order_id, day, slice, prize, voucher_id, points)
  values (c.id, v_customer, p_source, o.id, v_day, v_idx, s, v_voucher, v_points);
  update platform.cafe_customers set last_seen_at = now() where cafe_id = c.id and customer_id = v_customer;

  return jsonb_build_object(
    'slice', v_idx,
    'prize', jsonb_build_object('label', s ->> 'label', 'i18n', coalesce(s -> 'i18n', '{}'), 'kind', s ->> 'kind',
                                'value', coalesce((s ->> 'value')::numeric, 0)),
    'voucherId', v_voucher, 'points', v_points, 'expiresAt', v_expires);
end $$;

/* ── Owner ───────────────────────────────────────────────────────────────── */

create or replace function public.get_my_wheel(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'marketing.read'); w platform.wheel_configs;
begin
  select * into w from platform.wheel_configs where cafe_id = v_cafe;
  return jsonb_build_object(
    'active', platform.cafe_has_addon(v_cafe, 'wheel'),
    'loyalty', platform.loyalty_on(v_cafe),
    'config', jsonb_build_object(
      'enabled', coalesce(w.is_enabled, false), 'afterOrder', coalesce(w.after_order, true),
      'daily', coalesce(w.daily, false), 'pointsCost', w.points_cost,
      'prizeDays', coalesce(w.prize_expiry_days, 30), 'slices', coalesce(w.slices, '[]')),
    'stats', jsonb_build_object(
      'spins', (select count(*) from platform.wheel_spins where cafe_id = v_cafe),
      'week', (select count(*) from platform.wheel_spins where cafe_id = v_cafe and created_at > now() - interval '7 days'),
      'bySource', coalesce((select jsonb_object_agg(source, n) from (
                     select source, count(*) n from platform.wheel_spins where cafe_id = v_cafe group by source) x), '{}'),
      'prizesWon', (select count(*) from platform.wheel_spins where cafe_id = v_cafe
                      and prize ->> 'kind' <> 'nothing'),
      'vouchersUsed', (select count(*) from platform.vouchers where cafe_id = v_cafe and source = 'wheel'
                         and used_at is not null),
      'discountGiven', coalesce((select sum(o.discount) from public.orders o
                                   join platform.vouchers v on v.id = o.voucher_id
                                  where o.cafe_id = v_cafe and v.source = 'wheel'
                                    and o.status not in ('declined', 'cancelled')), 0)));
end $$;

/** Saves the wheel (needs the add-on). Raises addon_inactive | invalid_input (DETAIL = field). */
create or replace function public.save_my_wheel(
  p_slug text, p_enabled boolean, p_after_order boolean, p_daily boolean, p_points_cost int,
  p_prize_days int, p_slices jsonb
)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'marketing.edit');
begin
  if not platform.cafe_has_addon(v_cafe, 'wheel') then raise exception 'addon_inactive' using errcode = 'P0001'; end if;
  if p_points_cost is not null and p_points_cost not between 1 and 1000000 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'points_cost';
  end if;
  if p_prize_days is null or p_prize_days not between 1 and 365 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'prize_days';
  end if;
  perform platform.check_wheel_slices(v_cafe, p_slices);
  if coalesce(p_enabled, false) and not (coalesce(p_after_order, false) or coalesce(p_daily, false)
                                          or p_points_cost is not null) then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'rules';
  end if;
  insert into platform.wheel_configs (cafe_id, is_enabled, after_order, daily, points_cost, prize_expiry_days, slices)
  values (v_cafe, coalesce(p_enabled, false), coalesce(p_after_order, false), coalesce(p_daily, false),
          p_points_cost, p_prize_days, p_slices)
  on conflict (cafe_id) do update
    set is_enabled = excluded.is_enabled, after_order = excluded.after_order, daily = excluded.daily,
        points_cost = excluded.points_cost, prize_expiry_days = excluded.prize_expiry_days,
        slices = excluded.slices, updated_at = now();
end $$;

/* What the café site offers: + whether the after-order wheel is on. */
create or replace function public.get_public_marketing(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'promo', platform.cafe_has_addon(c.id, 'promo'),
    'loyalty', platform.loyalty_on(c.id),
    'wheel', platform.wheel_on(c.id),
    'signIn', platform.cafe_has_marketing(c.id))
    from public.cafes c
   where c.slug = lower(btrim(coalesce(p_slug, ''))) and c.status = 'active'
$$;

/* Leaving a café's program also deletes its wheel spins. */
create or replace function public.leave_cafe_program(p_slug text, p_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.cafes; v_customer uuid;
begin
  select * into c from public.cafes where slug = lower(btrim(coalesce(p_slug, '')));
  v_customer := platform.customer_for(c.id, p_token);
  if v_customer is null then return; end if;
  delete from platform.wheel_spins where cafe_id = c.id and customer_id = v_customer;
  delete from platform.vouchers where cafe_id = c.id and customer_id = v_customer and used_at is null;
  delete from platform.points_ledger where cafe_id = c.id and customer_id = v_customer;
  delete from platform.cafe_customers where cafe_id = c.id and customer_id = v_customer;
  delete from platform.customer_sessions where cafe_id = c.id and customer_id = v_customer;
end $$;

revoke execute on function public.get_my_wheel(text) from anon;
revoke execute on function public.save_my_wheel(text, boolean, boolean, boolean, int, int, jsonb) from anon;
