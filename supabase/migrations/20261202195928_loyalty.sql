-- Marketing step 3: loyalty points (add-on 'loyalty').
--   · Program per café: on/off, points per currency unit spent, welcome points.
--   · Customers earn points when their order is SERVED (on the amount paid, once per order),
--     and swap points for rewards (% / amount / free item). A reward becomes a voucher the
--     customer uses in the order sheet (one discount per order: a voucher OR a promo code).
--   · Every change of points is in platform.points_ledger (order, welcome, redeem, adjust,
--     refund); the balance is kept on platform.cafe_customers.
--   · A declined/cancelled order gives the voucher back. Customers can leave a café's program.

/* ── Balance, program, rewards, vouchers, ledger ─────────────────────────── */

alter table platform.cafe_customers
  add column points          int not null default 0 check (points >= 0),
  add column lifetime_points int not null default 0 check (lifetime_points >= 0);

create table platform.loyalty_programs (
  cafe_id         uuid primary key references public.cafes (id) on delete cascade,
  is_enabled      boolean not null default false,
  points_per_unit numeric(8,3) not null default 1 check (points_per_unit > 0 and points_per_unit <= 1000),
  welcome_points  int not null default 0 check (welcome_points between 0 and 100000),
  updated_at      timestamptz not null default now()
);

create table platform.loyalty_rewards (
  id           uuid primary key default gen_random_uuid(),
  cafe_id      uuid not null references public.cafes (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),
  i18n         jsonb not null default '{}',
  cost_points  int not null check (cost_points between 1 and 1000000),
  kind         text not null check (kind in ('percent', 'fixed', 'free_item')),
  value        numeric(12,3) not null default 0 check (value >= 0),
  max_discount numeric(12,3) check (max_discount > 0),
  item_id      uuid references public.menu_items (id) on delete set null,
  is_active    boolean not null default true,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (kind <> 'percent' or value between 1 and 100),
  check (kind <> 'fixed' or value > 0)
);
create index loyalty_rewards_cafe_idx on platform.loyalty_rewards (cafe_id, sort_order);

/** A reward the customer owns (from loyalty points, later from the lucky wheel); used once. */
create table platform.vouchers (
  id            uuid primary key default gen_random_uuid(),
  cafe_id       uuid not null references public.cafes (id) on delete cascade,
  customer_id   uuid not null references platform.customers (id) on delete cascade,
  source        text not null check (source in ('loyalty', 'wheel')),
  reward_id     uuid references platform.loyalty_rewards (id) on delete set null,
  name          text not null,
  i18n          jsonb not null default '{}',
  kind          text not null check (kind in ('percent', 'fixed', 'free_item')),
  value         numeric(12,3) not null default 0,
  max_discount  numeric(12,3),
  item_id       uuid references public.menu_items (id) on delete set null,
  points_spent  int not null default 0,
  expires_at    timestamptz,
  used_order_id uuid references public.orders (id) on delete set null,
  used_at       timestamptz,
  created_at    timestamptz not null default now()
);
create index vouchers_customer_idx on platform.vouchers (cafe_id, customer_id) where used_at is null;

create table platform.points_ledger (
  id          uuid primary key default gen_random_uuid(),
  cafe_id     uuid not null references public.cafes (id) on delete cascade,
  customer_id uuid not null references platform.customers (id) on delete cascade,
  delta       int not null check (delta <> 0),
  reason      text not null check (reason in ('order', 'welcome', 'redeem', 'adjust', 'refund')),
  order_id    uuid references public.orders (id) on delete set null,
  voucher_id  uuid references platform.vouchers (id) on delete set null,
  note        text not null default '' check (char_length(note) <= 200),
  by_user     uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create unique index points_ledger_order_once on platform.points_ledger (order_id) where reason = 'order';
create index points_ledger_customer_idx on platform.points_ledger (cafe_id, customer_id, created_at desc);

alter table platform.loyalty_programs enable row level security;
alter table platform.loyalty_rewards enable row level security;
alter table platform.vouchers enable row level security;
alter table platform.points_ledger enable row level security;

alter table public.orders
  add column voucher_id     uuid references platform.vouchers (id) on delete set null,
  add column discount_label text;
update public.orders set discount_label = promo_code where promo_code is not null;

/** Loyalty is on for the café (add-on active and program switched on)? */
create or replace function platform.loyalty_on(p_cafe uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select platform.cafe_has_addon(p_cafe, 'loyalty')
     and coalesce((select is_enabled from platform.loyalty_programs where cafe_id = p_cafe), false)
$$;

/** Adds (or removes) points and writes the ledger. Raises invalid_input when the balance would go below 0. */
create or replace function platform.add_points(
  p_cafe uuid, p_customer uuid, p_delta int, p_reason text,
  p_order uuid default null, p_voucher uuid default null, p_note text default '', p_by uuid default null
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p_delta, 0) = 0 then return; end if;
  update platform.cafe_customers
     set points = points + p_delta,
         lifetime_points = lifetime_points + case when p_delta > 0 and p_reason <> 'refund' then p_delta else 0 end
   where cafe_id = p_cafe and customer_id = p_customer and points + p_delta >= 0;
  if not found then raise exception 'invalid_input' using errcode = 'P0001', detail = 'points'; end if;
  insert into platform.points_ledger (cafe_id, customer_id, delta, reason, order_id, voucher_id, note, by_user)
  values (p_cafe, p_customer, p_delta, p_reason, p_order, p_voucher, coalesce(p_note, ''), p_by);
end $$;

/** Amount of a reward for a cart: % (capped), fixed, or one free item (null when the item is missing). */
create or replace function platform.reward_amount(
  p_kind text, p_value numeric, p_max numeric, p_item uuid, p_subtotal numeric, p_lines jsonb
)
returns numeric language plpgsql immutable set search_path = '' as $$
declare v numeric;
begin
  if p_kind = 'percent' then
    v := round(p_subtotal * p_value / 100, 3);
    if p_max is not null then v := least(v, p_max); end if;
  elsif p_kind = 'fixed' then
    v := p_value;
  else
    select min((l ->> 'base')::numeric) into v
      from jsonb_array_elements(coalesce(p_lines, '[]')) l
     where p_item is not null and l ->> 'itemId' = p_item::text;
    if v is null then return null; end if;
  end if;
  return least(greatest(v, 0), p_subtotal);
end $$;

/** Subtotal and lines [{itemId, base}] of a cart from the menu (preview only: unknown lines skipped). */
create or replace function platform.cart_preview(p_cafe uuid, p_items jsonb)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_line jsonb;
  v_item public.menu_items;
  v_qty int;
  v_unit numeric;
  v_sub numeric := 0;
  v_lines jsonb := '[]';
  g jsonb;
  ch jsonb;
  v_choices text[];
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 30 then
    return jsonb_build_object('subtotal', 0, 'lines', '[]'::jsonb);
  end if;
  for v_line in select * from jsonb_array_elements(p_items) loop
    begin v_qty := least(greatest((v_line ->> 'quantity')::int, 0), 20);
    exception when others then v_qty := 0; end;
    select i.* into v_item from public.menu_items i
     where i.id::text = (v_line ->> 'itemId') and i.cafe_id = p_cafe and i.price is not null;
    continue when v_item.id is null or v_qty = 0;
    v_unit := v_item.price;
    v_choices := coalesce((select array_agg(x) from jsonb_array_elements_text(
                   case when jsonb_typeof(v_line -> 'choices') = 'array' then v_line -> 'choices' else '[]' end) x), '{}');
    for g in select * from jsonb_array_elements(v_item.options) loop
      for ch in select * from jsonb_array_elements(g -> 'choices') loop
        if (ch ->> 'id') = any (v_choices) then v_unit := v_unit + (ch ->> 'price')::numeric; end if;
      end loop;
    end loop;
    v_sub := v_sub + v_unit * v_qty;
    v_lines := v_lines || jsonb_build_object('itemId', v_item.id, 'base', v_item.price);
  end loop;
  return jsonb_build_object('subtotal', v_sub, 'lines', v_lines);
end $$;

/* Promo codes: same rules, amount through reward_amount. */
create or replace function platform.promo_eval(
  p_cafe uuid, p_code text, p_customer uuid, p_subtotal numeric, p_lines jsonb, p_lock boolean
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p platform.promo_codes;
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_disc numeric;
begin
  if not platform.cafe_has_addon(p_cafe, 'promo') then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if p_lock then
    select * into p from platform.promo_codes where cafe_id = p_cafe and code = v_code for update;
  else
    select * into p from platform.promo_codes where cafe_id = p_cafe and code = v_code;
  end if;
  if p.id is null or not p.is_active then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if p.starts_at is not null and p.starts_at > now() then
    return jsonb_build_object('ok', false, 'reason', 'not_started');
  end if;
  if p.ends_at is not null and p.ends_at <= now() then
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;
  if p.max_uses is not null and p.uses >= p.max_uses then
    return jsonb_build_object('ok', false, 'reason', 'used_up');
  end if;
  if p_subtotal < p.min_subtotal then
    return jsonb_build_object('ok', false, 'reason', 'min_subtotal', 'minSubtotal', p.min_subtotal);
  end if;
  if p.max_per_customer is not null then
    if p_customer is null then return jsonb_build_object('ok', false, 'reason', 'sign_in'); end if;
    if (select count(*) from public.orders o
         where o.promo_code_id = p.id and o.customer_id = p_customer
           and o.status not in ('declined', 'cancelled')) >= p.max_per_customer then
      return jsonb_build_object('ok', false, 'reason', 'per_customer');
    end if;
  end if;
  v_disc := platform.reward_amount(p.kind, p.value, p.max_discount, p.item_id, p_subtotal, p_lines);
  if v_disc is null then
    return jsonb_build_object('ok', false, 'reason', 'item_missing', 'itemId', p.item_id);
  end if;
  return jsonb_build_object('ok', true, 'promoId', p.id, 'code', p.code, 'kind', p.kind, 'discount', v_disc);
end $$;
revoke execute on function platform.promo_eval(uuid, text, uuid, numeric, jsonb, boolean) from public, anon, authenticated;

create or replace function public.check_promo_code(p_slug text, p_code text, p_items jsonb, p_token text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.cafes; v_cart jsonb;
begin
  select * into c from public.cafes where slug = lower(btrim(coalesce(p_slug, ''))) and status = 'active';
  if c.id is null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  v_cart := platform.cart_preview(c.id, p_items);
  return platform.promo_eval(c.id, p_code, platform.customer_for(c.id, p_token),
                             (v_cart ->> 'subtotal')::numeric, v_cart -> 'lines', false)
         || jsonb_build_object('subtotal', (v_cart ->> 'subtotal')::numeric);
end $$;

/** A voucher of the signed-in customer, usable now (null otherwise). */
create or replace function platform.voucher_for(p_cafe uuid, p_customer uuid, p_voucher uuid, p_lock boolean)
returns platform.vouchers language plpgsql security definer set search_path = '' as $$
declare v platform.vouchers;
begin
  if p_lock then
    select * into v from platform.vouchers
     where id = p_voucher and cafe_id = p_cafe and customer_id = p_customer and used_at is null
       and (expires_at is null or expires_at > now()) for update;
  else
    select * into v from platform.vouchers
     where id = p_voucher and cafe_id = p_cafe and customer_id = p_customer and used_at is null
       and (expires_at is null or expires_at > now());
  end if;
  return v;
end $$;

/** Café site: discount of one of the customer's vouchers for this cart ({ok, discount} or {ok:false, reason}). */
create or replace function public.check_voucher(p_slug text, p_token text, p_voucher uuid, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.cafes; v platform.vouchers; v_cart jsonb; v_disc numeric;
begin
  select * into c from public.cafes where slug = lower(btrim(coalesce(p_slug, ''))) and status = 'active';
  if c.id is null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  v := platform.voucher_for(c.id, platform.customer_for(c.id, p_token), p_voucher, false);
  if v.id is null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  v_cart := platform.cart_preview(c.id, p_items);
  v_disc := platform.reward_amount(v.kind, v.value, v.max_discount, v.item_id,
                                   (v_cart ->> 'subtotal')::numeric, v_cart -> 'lines');
  if v_disc is null then return jsonb_build_object('ok', false, 'reason', 'item_missing', 'itemId', v.item_id); end if;
  return jsonb_build_object('ok', true, 'voucherId', v.id, 'name', v.name, 'discount', v_disc,
                            'subtotal', (v_cart ->> 'subtotal')::numeric);
end $$;

/* ── Sign-in: welcome points for new members ─────────────────────────────── */

create or replace function public.verify_customer_code(p_slug text, p_email text, p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.cafes;
  v_email text := lower(btrim(coalesce(p_email, '')));
  r platform.customer_codes;
  v_customer uuid;
  v_token text;
  v_new boolean := false;
  v_welcome int;
begin
  select * into c from public.cafes where slug = lower(btrim(coalesce(p_slug, ''))) and status = 'active';
  if c.id is null then return jsonb_build_object('ok', false); end if;
  select * into r from platform.customer_codes
   where cafe_id = c.id and email = v_email and used_at is null and expires_at > now()
   order by created_at desc limit 1 for update;
  if r.id is null then return jsonb_build_object('ok', false); end if;
  if coalesce(p_code, '') !~ '^\d{6}$' or r.code_hash <> platform.sha256_hex(r.id::text || ':' || p_code) then
    update platform.customer_codes
       set attempts = attempts + 1, used_at = case when attempts + 1 >= 5 then now() end
     where id = r.id;
    return jsonb_build_object('ok', false);
  end if;
  update platform.customer_codes set used_at = now() where id = r.id;
  insert into platform.customers (email) values (v_email)
  on conflict (email) do update set email = excluded.email
  returning id into v_customer;
  insert into platform.cafe_customers (cafe_id, customer_id) values (c.id, v_customer)
  on conflict (cafe_id, customer_id) do nothing
  returning true into v_new;
  if coalesce(v_new, false) then
    if platform.loyalty_on(c.id) then
      select welcome_points into v_welcome from platform.loyalty_programs where cafe_id = c.id;
      if coalesce(v_welcome, 0) > 0 then
        perform platform.add_points(c.id, v_customer, v_welcome, 'welcome');
      end if;
    end if;
  else
    update platform.cafe_customers set last_seen_at = now() where cafe_id = c.id and customer_id = v_customer;
  end if;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into platform.customer_sessions (token_hash, customer_id, cafe_id, expires_at)
  values (platform.sha256_hex(v_token), v_customer, c.id, now() + interval '180 days');
  return jsonb_build_object('ok', true, 'token', v_token, 'email', v_email, 'welcome', coalesce(v_welcome, 0));
end $$;

/* ── Customer: rewards, redeem, leave ────────────────────────────────────── */

/**
 * The signed-in customer's account on the café site, or null: {email, loyalty: {points, lifetime,
 * pointsPerUnit, rewards, history} | null, vouchers}.
 */
create or replace function public.get_my_rewards(p_slug text, p_token text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  c public.cafes;
  v_customer uuid;
  m platform.cafe_customers;
  lp platform.loyalty_programs;
begin
  select * into c from public.cafes where slug = lower(btrim(coalesce(p_slug, ''))) and status = 'active';
  if c.id is null then return null; end if;
  v_customer := platform.customer_for(c.id, p_token);
  if v_customer is null then return null; end if;
  select * into m from platform.cafe_customers where cafe_id = c.id and customer_id = v_customer;
  select * into lp from platform.loyalty_programs where cafe_id = c.id;
  return jsonb_build_object(
    'email', (select email from platform.customers where id = v_customer),
    'loyalty', case when platform.loyalty_on(c.id) then jsonb_build_object(
      'points', coalesce(m.points, 0), 'lifetime', coalesce(m.lifetime_points, 0),
      'pointsPerUnit', lp.points_per_unit,
      'rewards', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', r.id, 'name', r.name, 'i18n', r.i18n, 'costPoints', r.cost_points,
                 'kind', r.kind, 'value', r.value, 'maxDiscount', r.max_discount,
                 'itemName', mi.name) order by r.cost_points, r.sort_order)
          from platform.loyalty_rewards r left join public.menu_items mi on mi.id = r.item_id
         where r.cafe_id = c.id and r.is_active and (r.kind <> 'free_item' or r.item_id is not null)), '[]'),
      'history', coalesce((
        select jsonb_agg(jsonb_build_object('delta', h.delta, 'reason', h.reason, 'at', h.created_at)
                         order by h.created_at desc)
          from (select * from platform.points_ledger
                 where cafe_id = c.id and customer_id = v_customer
                 order by created_at desc limit 20) h), '[]')) end,
    'vouchers', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', v.id, 'name', v.name, 'i18n', v.i18n, 'kind', v.kind, 'value', v.value,
               'maxDiscount', v.max_discount, 'itemId', v.item_id, 'itemName', mi.name,
               'source', v.source, 'expiresAt', v.expires_at, 'createdAt', v.created_at)
             order by v.created_at desc)
        from platform.vouchers v left join public.menu_items mi on mi.id = v.item_id
       where v.cafe_id = c.id and v.customer_id = v_customer and v.used_at is null
         and (v.expires_at is null or v.expires_at > now())), '[]'));
end $$;

/** Swaps points for a reward: a new voucher. Raises forbidden (not signed in / loyalty off) | not_enough_points. */
create or replace function public.redeem_reward(p_slug text, p_token text, p_reward uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  c public.cafes;
  v_customer uuid;
  r platform.loyalty_rewards;
  v_id uuid;
begin
  select * into c from public.cafes where slug = lower(btrim(coalesce(p_slug, ''))) and status = 'active';
  v_customer := platform.customer_for(c.id, p_token);
  if c.id is null or v_customer is null or not platform.loyalty_on(c.id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into r from platform.loyalty_rewards
   where id = p_reward and cafe_id = c.id and is_active and (kind <> 'free_item' or item_id is not null);
  if r.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  perform 1 from platform.cafe_customers where cafe_id = c.id and customer_id = v_customer for update;
  if (select points from platform.cafe_customers where cafe_id = c.id and customer_id = v_customer) < r.cost_points then
    raise exception 'not_enough_points' using errcode = 'P0001';
  end if;
  insert into platform.vouchers (cafe_id, customer_id, source, reward_id, name, i18n, kind, value,
                                 max_discount, item_id, points_spent)
  values (c.id, v_customer, 'loyalty', r.id, r.name, r.i18n, r.kind, r.value, r.max_discount, r.item_id,
          r.cost_points)
  returning id into v_id;
  perform platform.add_points(c.id, v_customer, -r.cost_points, 'redeem', null, v_id);
  return v_id;
end $$;

/** The customer leaves this café's program: points, vouchers and sessions here are deleted. */
create or replace function public.leave_cafe_program(p_slug text, p_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare c public.cafes; v_customer uuid;
begin
  select * into c from public.cafes where slug = lower(btrim(coalesce(p_slug, '')));
  v_customer := platform.customer_for(c.id, p_token);
  if v_customer is null then return; end if;
  delete from platform.vouchers where cafe_id = c.id and customer_id = v_customer and used_at is null;
  delete from platform.points_ledger where cafe_id = c.id and customer_id = v_customer;
  delete from platform.cafe_customers where cafe_id = c.id and customer_id = v_customer;
  delete from platform.customer_sessions where cafe_id = c.id and customer_id = v_customer;
end $$;

/* ── Orders: voucher, discount label, points earned ──────────────────────── */

create or replace function platform.order_json(o public.orders, p_private boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', case when p_private then o.id end,
    'number', o.number, 'kind', o.kind, 'tableLabel', o.table_label,
    'movedFromLabel', o.moved_from_label,
    'customerName', o.customer_name, 'note', o.note, 'status', o.status,
    'declineReason', o.decline_reason, 'subtotal', o.subtotal, 'currency', o.currency,
    'discount', o.discount, 'total', o.total, 'promoCode', o.promo_code,
    'discountLabel', coalesce(o.discount_label, o.promo_code),
    'pointsEarned', (select l.delta from platform.points_ledger l where l.order_id = o.id and l.reason = 'order'),
    'isPaid', o.is_paid, 'locale', o.locale,
    'createdAt', o.created_at, 'acceptedAt', o.accepted_at, 'readyAt', o.ready_at,
    'servedAt', o.served_at, 'closedAt', o.closed_at,
    'customerEmail', case when p_private then o.customer_email end,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'itemId', li.item_id, 'name', li.name, 'unitPrice', li.unit_price,
               'options', li.options, 'quantity', li.quantity, 'note', li.note,
               'lineTotal', li.line_total) order by li.position)
        from public.order_items li where li.order_id = o.id), '[]'::jsonb))
$$;

drop function public.place_order(text, text, text, jsonb, text, text, text, uuid, double precision,
                                 double precision, double precision, text, text);

/**
 * Sends a cart (every price and rule checked here). Discounts: p_promo_code (raises promo_invalid,
 * DETAIL = reason) or p_voucher_id of the signed-in customer (raises voucher_invalid) — not both.
 */
create function public.place_order(
  p_slug text, p_table_code text, p_customer_name text, p_items jsonb, p_note text, p_locale text,
  p_customer_email text default null, p_table_id uuid default null,
  p_lat double precision default null, p_lng double precision default null,
  p_accuracy double precision default null,
  p_promo_code text default null, p_customer_token text default null, p_voucher_id uuid default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.cafes;
  v_open jsonb;
  v_table_id uuid;
  v_table_label text;
  v_name text := btrim(coalesce(p_customer_name, ''));
  v_note text := btrim(coalesce(p_note, ''));
  v_email text := nullif(lower(btrim(coalesce(p_customer_email, ''))), '');
  v_locale text := coalesce(nullif(p_locale, ''), 'en');
  v_order public.orders;
  v_line jsonb;
  v_item public.menu_items;
  v_qty int;
  v_choices text[];
  v_opts jsonb;
  v_unit numeric;
  v_sub numeric := 0;
  v_pos int := 0;
  g jsonb;
  ch jsonb;
  v_picked int;
  v_today date;
  v_customer uuid;
  v_promo jsonb;
  v_voucher platform.vouchers;
  v_lines jsonb;
  v_disc numeric := 0;
  v_label text;
begin
  select * into c from public.cafes where slug = lower(btrim(coalesce(p_slug, ''))) and status = 'active'
     for update;
  if c.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  v_open := platform.cafe_open_now(c.id);
  if not c.accepting_orders or not (v_open ->> 'openNow')::boolean then
    raise exception 'ordering_closed' using errcode = 'P0001';
  end if;
  if not (v_locale = any (platform.content_languages())) then v_locale := c.default_locale; end if;
  if char_length(v_note) > 300 then raise exception 'invalid_input' using errcode = 'P0001', detail = 'note'; end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'customer_email';
  end if;
  if nullif(btrim(coalesce(p_promo_code, '')), '') is not null and p_voucher_id is not null then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'discount';
  end if;

  if p_table_id is not null then
    -- Picked from the list of tables.
    select t.id, t.label into v_table_id, v_table_label
      from public.cafe_tables t where t.id = p_table_id and t.cafe_id = c.id and t.is_active;
    if v_table_id is null then raise exception 'invalid_input' using errcode = 'P0001', detail = 'table'; end if;
  elsif coalesce(btrim(p_table_code), '') <> '' then
    select t.id, t.label into v_table_id, v_table_label
      from public.qr_codes q join public.cafe_tables t on t.id = q.table_id
     where q.code = upper(btrim(p_table_code)) and q.cafe_id = c.id and q.retired_at is null and t.is_active;
    if v_table_id is null then raise exception 'invalid_input' using errcode = 'P0001', detail = 'table'; end if;
  elsif char_length(v_name) not between 1 and 40 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'customer_name';
  end if;
  if v_table_id is not null then
    if (select count(*) from public.orders
         where table_id = v_table_id and status in ('new','accepted','preparing','ready')) >= 3 then
      raise exception 'too_many_orders' using errcode = 'P0001', detail = 'table';
    end if;
    perform platform.check_near(c, p_lat, p_lng, p_accuracy);
  end if;
  if (select count(*) from public.orders where cafe_id = c.id and created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'too_many_orders' using errcode = 'P0001', detail = 'cafe';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'items';
  end if;
  v_customer := platform.customer_for(c.id, p_customer_token);

  v_today := (now() at time zone c.timezone)::date;
  insert into public.orders (cafe_id, number, kind, table_id, table_label, customer_name, note, locale,
                             subtotal, currency, customer_email, customer_id)
  values (c.id,
          coalesce((select max(number) from public.orders
                     where cafe_id = c.id and (created_at at time zone c.timezone)::date = v_today), 0) + 1,
          case when v_table_id is null then 'takeaway' else 'table' end,
          v_table_id, v_table_label, case when v_table_id is null then v_name else '' end,
          v_note, v_locale, 0, c.currency, v_email, v_customer)
  returning * into v_order;

  for v_line in select * from jsonb_array_elements(p_items) loop
    v_pos := v_pos + 1;
    begin
      v_qty := (v_line ->> 'quantity')::int;
    exception when others then v_qty := 0;
    end;
    if v_qty is null or v_qty not between 1 and 20
       or char_length(coalesce(v_line ->> 'note', '')) > 140
       or (v_line ? 'choices' and jsonb_typeof(v_line -> 'choices') <> 'array') then
      raise exception 'invalid_input' using errcode = 'P0001', detail = 'items';
    end if;
    select i.* into v_item
      from public.menu_items i join public.menu_categories mc on mc.id = i.category_id
     where i.id::text = (v_line ->> 'itemId') and i.cafe_id = c.id
       and i.is_visible and mc.is_visible and i.price is not null;
    if v_item.id is null or not v_item.is_available then
      raise exception 'item_unavailable' using errcode = 'P0001', detail = coalesce(v_line ->> 'itemId', '');
    end if;
    v_choices := coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(v_line -> 'choices', '[]')) x), '{}');
    v_unit := v_item.price;
    v_opts := '[]';
    for g in select * from jsonb_array_elements(v_item.options) loop
      v_picked := 0;
      for ch in select * from jsonb_array_elements(g -> 'choices') loop
        if (ch ->> 'id') = any (v_choices) then
          if not (ch ->> 'isAvailable')::boolean then
            raise exception 'item_unavailable' using errcode = 'P0001', detail = v_item.id::text;
          end if;
          v_picked := v_picked + 1;
          v_unit := v_unit + (ch ->> 'price')::numeric;
          v_opts := v_opts || jsonb_build_object('group', g ->> 'name', 'choice', ch ->> 'name',
                                                 'price', (ch ->> 'price')::numeric);
        end if;
      end loop;
      if v_picked < (g ->> 'min')::int or v_picked > (g ->> 'max')::int then
        raise exception 'invalid_input' using errcode = 'P0001', detail = 'options';
      end if;
    end loop;
    if cardinality(v_choices) <> jsonb_array_length(v_opts) then
      raise exception 'invalid_input' using errcode = 'P0001', detail = 'options';
    end if;
    insert into public.order_items (order_id, item_id, name, unit_price, options, quantity, note, line_total, position)
    values (v_order.id, v_item.id, v_item.name, v_unit, v_opts, v_qty,
            btrim(coalesce(v_line ->> 'note', '')), v_unit * v_qty, v_pos);
    v_sub := v_sub + v_unit * v_qty;
  end loop;

  select coalesce(jsonb_agg(jsonb_build_object('itemId', mi.id, 'base', mi.price)), '[]') into v_lines
    from public.order_items li join public.menu_items mi on mi.id = li.item_id
   where li.order_id = v_order.id;

  if nullif(btrim(coalesce(p_promo_code, '')), '') is not null then
    v_promo := platform.promo_eval(c.id, p_promo_code, v_customer, v_sub, v_lines, true);
    if not (v_promo ->> 'ok')::boolean then
      raise exception 'promo_invalid' using errcode = 'P0001', detail = v_promo ->> 'reason';
    end if;
    update platform.promo_codes set uses = uses + 1, updated_at = now()
     where id = (v_promo ->> 'promoId')::uuid;
    v_disc := (v_promo ->> 'discount')::numeric;
    v_label := v_promo ->> 'code';
  elsif p_voucher_id is not null then
    v_voucher := platform.voucher_for(c.id, v_customer, p_voucher_id, true);
    if v_voucher.id is null then
      raise exception 'voucher_invalid' using errcode = 'P0001', detail = 'not_found';
    end if;
    v_disc := platform.reward_amount(v_voucher.kind, v_voucher.value, v_voucher.max_discount,
                                     v_voucher.item_id, v_sub, v_lines);
    if v_disc is null then
      raise exception 'voucher_invalid' using errcode = 'P0001', detail = 'item_missing';
    end if;
    update platform.vouchers set used_order_id = v_order.id, used_at = now() where id = v_voucher.id;
    v_label := v_voucher.name;
  end if;

  update public.orders
     set subtotal = v_sub, discount = v_disc,
         promo_code_id = (v_promo ->> 'promoId')::uuid, promo_code = v_promo ->> 'code',
         voucher_id = v_voucher.id, discount_label = v_label
   where id = v_order.id;
  if v_customer is not null then
    update platform.cafe_customers set last_seen_at = now()
     where cafe_id = c.id and customer_id = v_customer;
  end if;
  return jsonb_build_object('token', v_order.token, 'number', v_order.number);
end $$;
grant execute on function public.place_order(text, text, text, jsonb, text, text, text, uuid,
  double precision, double precision, double precision, text, text, uuid) to anon, authenticated;

/**
 * Same as before; declined/cancelled orders give their promo use and voucher back; a served
 * order of a signed-in customer earns points (on the amount paid, once).
 */
create or replace function public.set_my_order_status(p_slug text, p_id uuid, p_status text, p_reason text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_cafe uuid := platform.cafe_for(p_slug, 'orders.handle');
  o public.orders;
  v_rank jsonb := '{"new":0,"accepted":1,"preparing":2,"ready":3,"served":4}';
  v_reason text := btrim(coalesce(p_reason, ''));
  v_points int;
begin
  select * into o from public.orders where id = p_id and cafe_id = v_cafe for update;
  if o.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(v_reason) > 200 then raise exception 'invalid_input' using errcode = 'P0001', detail = 'reason'; end if;
  if not (
       (o.status = 'new' and p_status in ('accepted', 'declined', 'cancelled'))
       or (o.status in ('accepted', 'preparing', 'ready')
           and (p_status = 'cancelled'
                or (p_status in ('preparing', 'ready', 'served')
                    and (v_rank ->> p_status)::int > (v_rank ->> o.status)::int)))
     ) then
    raise exception 'invalid_status' using errcode = 'P0001';
  end if;
  update public.orders
     set status = p_status,
         decline_reason = case when p_status in ('declined','cancelled') then v_reason else decline_reason end,
         accepted_at = case when p_status in ('accepted','preparing','ready','served') then coalesce(accepted_at, now()) else accepted_at end,
         accepted_by = case when p_status in ('accepted','preparing','ready','served') and accepted_at is null then auth.uid() else accepted_by end,
         ready_at = case when p_status in ('ready','served') then coalesce(ready_at, now()) else ready_at end,
         served_at = case when p_status = 'served' then now() else served_at end,
         served_by = case when p_status = 'served' then auth.uid() else served_by end,
         closed_at = case when p_status in ('served','declined','cancelled') then now() else closed_at end,
         updated_at = now()
   where id = o.id;
  if p_status in ('declined', 'cancelled') then
    if o.promo_code_id is not null then
      update platform.promo_codes set uses = greatest(uses - 1, 0), updated_at = now()
       where id = o.promo_code_id;
    end if;
    if o.voucher_id is not null then
      update platform.vouchers set used_order_id = null, used_at = null where id = o.voucher_id;
    end if;
  end if;
  if p_status = 'served' and o.customer_id is not null and platform.loyalty_on(v_cafe)
     and exists (select 1 from platform.cafe_customers where cafe_id = v_cafe and customer_id = o.customer_id)
     and not exists (select 1 from platform.points_ledger where order_id = o.id and reason = 'order') then
    select floor(o.total * lp.points_per_unit)::int into v_points
      from platform.loyalty_programs lp where lp.cafe_id = v_cafe;
    if coalesce(v_points, 0) > 0 then
      perform platform.add_points(v_cafe, o.customer_id, v_points, 'order', o.id);
    end if;
  end if;
end $$;

/* ── Owner: program, rewards, members ────────────────────────────────────── */

create or replace function public.get_my_loyalty(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'marketing.read'); lp platform.loyalty_programs;
begin
  select * into lp from platform.loyalty_programs where cafe_id = v_cafe;
  return jsonb_build_object(
    'active', platform.cafe_has_addon(v_cafe, 'loyalty'),
    'program', jsonb_build_object('enabled', coalesce(lp.is_enabled, false),
                                  'pointsPerUnit', coalesce(lp.points_per_unit, 1),
                                  'welcomePoints', coalesce(lp.welcome_points, 0)),
    'rewards', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'name', r.name, 'i18n', r.i18n, 'costPoints', r.cost_points, 'kind', r.kind,
               'value', r.value, 'maxDiscount', r.max_discount, 'itemId', r.item_id, 'itemName', mi.name,
               'isActive', r.is_active,
               'redeemed', (select count(*) from platform.vouchers v where v.reward_id = r.id),
               'used', (select count(*) from platform.vouchers v where v.reward_id = r.id and v.used_at is not null))
             order by r.cost_points, r.sort_order)
        from platform.loyalty_rewards r left join public.menu_items mi on mi.id = r.item_id
       where r.cafe_id = v_cafe), '[]'),
    'stats', jsonb_build_object(
      'members', (select count(*) from platform.cafe_customers where cafe_id = v_cafe),
      'earned', coalesce((select sum(delta) from platform.points_ledger
                           where cafe_id = v_cafe and delta > 0 and reason in ('order', 'welcome', 'adjust')), 0),
      'redeemed', coalesce((select -sum(delta) from platform.points_ledger
                             where cafe_id = v_cafe and reason = 'redeem'), 0),
      'outstanding', coalesce((select sum(points) from platform.cafe_customers where cafe_id = v_cafe), 0),
      'vouchersUsed', (select count(*) from platform.vouchers where cafe_id = v_cafe and source = 'loyalty'
                         and used_at is not null)));
end $$;

/** Program settings (needs the add-on). Raises addon_inactive | invalid_input. */
create or replace function public.save_my_loyalty_program(
  p_slug text, p_enabled boolean, p_points_per_unit numeric, p_welcome_points int
)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'marketing.edit');
begin
  if not platform.cafe_has_addon(v_cafe, 'loyalty') then raise exception 'addon_inactive' using errcode = 'P0001'; end if;
  if p_points_per_unit is null or p_points_per_unit <= 0 or p_points_per_unit > 1000 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'points_per_unit';
  end if;
  if p_welcome_points is null or p_welcome_points not between 0 and 100000 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'welcome_points';
  end if;
  insert into platform.loyalty_programs (cafe_id, is_enabled, points_per_unit, welcome_points)
  values (v_cafe, coalesce(p_enabled, false), p_points_per_unit, p_welcome_points)
  on conflict (cafe_id) do update
    set is_enabled = excluded.is_enabled, points_per_unit = excluded.points_per_unit,
        welcome_points = excluded.welcome_points, updated_at = now();
end $$;

/** Creates (p_id null) or updates a reward. Raises addon_inactive | invalid_input (DETAIL = field). */
create or replace function public.save_my_loyalty_reward(
  p_slug text, p_id uuid, p_name text, p_i18n jsonb, p_cost int, p_kind text, p_value numeric,
  p_max_discount numeric, p_item_id uuid, p_is_active boolean
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'marketing.edit'); v_id uuid; v_name text := btrim(coalesce(p_name, ''));
begin
  if not platform.cafe_has_addon(v_cafe, 'loyalty') then raise exception 'addon_inactive' using errcode = 'P0001'; end if;
  if char_length(v_name) not between 1 and 60 then raise exception 'invalid_input' using errcode = 'P0001', detail = 'name'; end if;
  perform platform.check_i18n(coalesce(p_i18n, '{}'), array['name'], array[60]);
  if p_cost is null or p_cost not between 1 and 1000000 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'cost';
  end if;
  if p_kind not in ('percent', 'fixed', 'free_item') then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'kind';
  end if;
  if (p_kind = 'percent' and (p_value is null or p_value < 1 or p_value > 100))
     or (p_kind = 'fixed' and (p_value is null or p_value <= 0 or p_value > 100000)) then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'value';
  end if;
  if p_kind = 'free_item' and not exists (select 1 from public.menu_items where id = p_item_id and cafe_id = v_cafe) then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'item';
  end if;
  if p_max_discount is not null and (p_max_discount <= 0 or p_max_discount > 100000) then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'max_discount';
  end if;
  if p_id is null then
    insert into platform.loyalty_rewards (cafe_id, name, i18n, cost_points, kind, value, max_discount, item_id, is_active,
                                          sort_order)
    values (v_cafe, v_name, coalesce(p_i18n, '{}'), p_cost, p_kind,
            case when p_kind = 'free_item' then 0 else p_value end,
            case when p_kind = 'percent' then p_max_discount end,
            case when p_kind = 'free_item' then p_item_id end, coalesce(p_is_active, true),
            coalesce((select max(sort_order) + 1 from platform.loyalty_rewards where cafe_id = v_cafe), 0))
    returning id into v_id;
  else
    update platform.loyalty_rewards
       set name = v_name, i18n = coalesce(p_i18n, '{}'), cost_points = p_cost, kind = p_kind,
           value = case when p_kind = 'free_item' then 0 else p_value end,
           max_discount = case when p_kind = 'percent' then p_max_discount end,
           item_id = case when p_kind = 'free_item' then p_item_id end,
           is_active = coalesce(p_is_active, true), updated_at = now()
     where id = p_id and cafe_id = v_cafe
    returning id into v_id;
    if v_id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  end if;
  return v_id;
end $$;

/** Deletes a reward (vouchers already given keep their copy of it). */
create or replace function public.delete_my_loyalty_reward(p_slug text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'marketing.edit');
begin
  delete from platform.loyalty_rewards where id = p_id and cafe_id = v_cafe;
  if not found then raise exception 'forbidden' using errcode = '42501'; end if;
end $$;

/** Members of the café (most recent first; optional e-mail search). */
create or replace function public.get_my_customers(p_slug text, p_search text default '', p_limit int default 100)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'marketing.read'); v_q text := lower(btrim(coalesce(p_search, '')));
begin
  return coalesce((
    select jsonb_agg(x order by (x ->> 'lastSeenAt') desc)
      from (
        select jsonb_build_object(
                 'customerId', m.customer_id, 'email', cu.email, 'points', m.points,
                 'lifetime', m.lifetime_points, 'joinedAt', m.joined_at, 'lastSeenAt', m.last_seen_at,
                 'orders', (select count(*) from public.orders o where o.cafe_id = v_cafe
                              and o.customer_id = m.customer_id and o.status not in ('declined', 'cancelled')),
                 'spent', coalesce((select sum(o.total) from public.orders o where o.cafe_id = v_cafe
                              and o.customer_id = m.customer_id and o.status = 'served'), 0)) x
          from platform.cafe_customers m join platform.customers cu on cu.id = m.customer_id
         where m.cafe_id = v_cafe and (v_q = '' or position(v_q in cu.email) > 0)
         order by m.last_seen_at desc
         limit least(greatest(coalesce(p_limit, 100), 1), 500)) s), '[]');
end $$;

/** Adds or removes points by hand (reason noted). Raises addon_inactive | invalid_input. */
create or replace function public.adjust_my_customer_points(p_slug text, p_customer uuid, p_delta int, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'marketing.edit');
begin
  if not platform.cafe_has_addon(v_cafe, 'loyalty') then raise exception 'addon_inactive' using errcode = 'P0001'; end if;
  if p_delta is null or p_delta = 0 or abs(p_delta) > 1000000 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'delta';
  end if;
  if char_length(btrim(coalesce(p_note, ''))) > 200 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'note';
  end if;
  if not exists (select 1 from platform.cafe_customers where cafe_id = v_cafe and customer_id = p_customer) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform platform.add_points(v_cafe, p_customer, p_delta, 'adjust', null, null, btrim(coalesce(p_note, '')), auth.uid());
end $$;

revoke execute on function public.get_my_loyalty(text) from anon;
revoke execute on function public.save_my_loyalty_program(text, boolean, numeric, int) from anon;
revoke execute on function public.save_my_loyalty_reward(text, uuid, text, jsonb, int, text, numeric, numeric, uuid, boolean) from anon;
revoke execute on function public.delete_my_loyalty_reward(text, uuid) from anon;
revoke execute on function public.get_my_customers(text, text, int) from anon;
revoke execute on function public.adjust_my_customer_points(text, uuid, int, text) from anon;
revoke execute on function platform.add_points(uuid, uuid, int, text, uuid, uuid, text, uuid) from public, anon, authenticated;
