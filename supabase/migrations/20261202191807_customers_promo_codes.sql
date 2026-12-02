-- Marketing step 2: customer accounts and promo codes.
--   · Customers sign in on a café's site with their e-mail + a 6-digit code (sent by the platform
--     app, never stored in clear). A session is per café (host-only cookie on the café site).
--     Customers are NOT auth.users: they never reach the owner login or onboarding.
--   · Promo codes (add-on 'promo'): % / fixed amount / one free item, with dates, minimum order,
--     total and per-customer limits (per-customer codes need a signed-in customer).
--   · Orders get customer_id, promo_code_id / promo_code (snapshot), discount and total
--     (= subtotal − discount). place_order applies the code; a declined or cancelled order gives
--     the use back.

/* ── Helpers ─────────────────────────────────────────────────────────────── */

create or replace function platform.sha256_hex(p text)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(p, 'sha256'), 'hex')
$$;

/** Has the café at least one active marketing add-on (customer sign-in is offered then)? */
create or replace function platform.cafe_has_marketing(p_cafe uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from unnest(platform.addon_keys()) k where platform.cafe_has_addon(p_cafe, k))
$$;

/* ── Customers ───────────────────────────────────────────────────────────── */

create table platform.customers (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique check (email = lower(email) and char_length(email) between 3 and 254),
  created_at timestamptz not null default now()
);

create table platform.customer_codes (
  id         uuid primary key default gen_random_uuid(),
  cafe_id    uuid not null references public.cafes (id) on delete cascade,
  email      text not null,
  code_hash  text not null,
  attempts   int not null default 0,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index customer_codes_lookup_idx on platform.customer_codes (cafe_id, email, created_at desc);

create table platform.customer_sessions (
  token_hash   text primary key,
  customer_id  uuid not null references platform.customers (id) on delete cascade,
  cafe_id      uuid not null references public.cafes (id) on delete cascade,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null
);
create index customer_sessions_customer_idx on platform.customer_sessions (customer_id);

/** Customers of a café (joined when they first sign in there). */
create table platform.cafe_customers (
  cafe_id      uuid not null references public.cafes (id) on delete cascade,
  customer_id  uuid not null references platform.customers (id) on delete cascade,
  joined_at    timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (cafe_id, customer_id)
);

alter table platform.customers enable row level security;
alter table platform.customer_codes enable row level security;
alter table platform.customer_sessions enable row level security;
alter table platform.cafe_customers enable row level security;
comment on table platform.customers is 'Café customers (e-mail sign-in). RLS on, no policies: RPCs only.';

/** Customer of a café session token (null when missing, unknown, expired or another café). */
create or replace function platform.customer_for(p_cafe uuid, p_token text)
returns uuid language sql stable security definer set search_path = '' as $$
  select s.customer_id from platform.customer_sessions s
   where p_token ~ '^[0-9a-f]{64}$'
     and s.token_hash = platform.sha256_hex(p_token) and s.cafe_id = p_cafe and s.expires_at > now()
$$;

/**
 * Platform app only (service role): a new 6-digit sign-in code for `p_email` on the café, to be
 * e-mailed at once. Older codes stop working. Raises forbidden (no café / no marketing add-on) |
 * invalid_input (email) | too_many_requests.
 */
create or replace function public.issue_customer_code(p_slug text, p_email text, p_locale text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.cafes;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_code text;
  v_id uuid := gen_random_uuid();
begin
  select * into c from public.cafes where slug = lower(btrim(coalesce(p_slug, ''))) and status = 'active';
  if c.id is null or not platform.cafe_has_marketing(c.id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'email';
  end if;
  if (select count(*) from platform.customer_codes
       where cafe_id = c.id and email = v_email and created_at > now() - interval '15 minutes') >= 3
     or (select count(*) from platform.customer_codes
          where cafe_id = c.id and created_at > now() - interval '1 hour') >= 300 then
    raise exception 'too_many_requests' using errcode = 'P0001';
  end if;
  update platform.customer_codes set used_at = now()
   where cafe_id = c.id and email = v_email and used_at is null;
  v_code := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
  insert into platform.customer_codes (id, cafe_id, email, code_hash, expires_at)
  values (v_id, c.id, v_email, platform.sha256_hex(v_id::text || ':' || v_code), now() + interval '10 minutes');
  return jsonb_build_object(
    'code', v_code, 'email', v_email, 'cafeName', c.name, 'cafeSlug', c.slug,
    'locale', case when p_locale = any (platform.content_languages()) then p_locale else c.default_locale end);
end $$;
revoke execute on function public.issue_customer_code(text, text, text) from public, anon, authenticated;
grant execute on function public.issue_customer_code(text, text, text) to service_role;

/**
 * Checks a sign-in code (5 tries per code, 10 minutes). Returns {ok: true, token, email} with a
 * new 180-day session for this café, or {ok: false} (wrong or expired code).
 */
create or replace function public.verify_customer_code(p_slug text, p_email text, p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.cafes;
  v_email text := lower(btrim(coalesce(p_email, '')));
  r platform.customer_codes;
  v_customer uuid;
  v_token text;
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
  on conflict (cafe_id, customer_id) do update set last_seen_at = now();
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into platform.customer_sessions (token_hash, customer_id, cafe_id, expires_at)
  values (platform.sha256_hex(v_token), v_customer, c.id, now() + interval '180 days');
  return jsonb_build_object('ok', true, 'token', v_token, 'email', v_email);
end $$;

/** The signed-in customer on this café ({email}) or null. */
create or replace function public.get_customer_me(p_slug text, p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('email', cu.email)
    from public.cafes c
    join platform.customers cu on cu.id = platform.customer_for(c.id, p_token)
   where c.slug = lower(btrim(coalesce(p_slug, '')))
$$;

create or replace function public.customer_sign_out(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from platform.customer_sessions where token_hash = platform.sha256_hex(coalesce(p_token, ''))
$$;

/** What the café site offers ({promo, loyalty, wheel, signIn}). */
create or replace function public.get_public_marketing(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'promo', platform.cafe_has_addon(c.id, 'promo'),
    'loyalty', platform.cafe_has_addon(c.id, 'loyalty'),
    'wheel', platform.cafe_has_addon(c.id, 'wheel'),
    'signIn', platform.cafe_has_marketing(c.id))
    from public.cafes c
   where c.slug = lower(btrim(coalesce(p_slug, ''))) and c.status = 'active'
$$;

/* ── Promo codes ─────────────────────────────────────────────────────────── */

create table platform.promo_codes (
  id               uuid primary key default gen_random_uuid(),
  cafe_id          uuid not null references public.cafes (id) on delete cascade,
  code             text not null check (code ~ '^[A-Z0-9-]{3,20}$'),
  kind             text not null check (kind in ('percent', 'fixed', 'free_item')),
  value            numeric(12,3) not null default 0 check (value >= 0),
  max_discount     numeric(12,3) check (max_discount > 0),
  item_id          uuid references public.menu_items (id) on delete set null,
  min_subtotal     numeric(12,3) not null default 0 check (min_subtotal >= 0),
  starts_at        timestamptz,
  ends_at          timestamptz,
  max_uses         int check (max_uses > 0),
  max_per_customer int check (max_per_customer > 0),
  uses             int not null default 0 check (uses >= 0),
  is_active        boolean not null default true,
  note             text not null default '' check (char_length(note) <= 200),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (cafe_id, code),
  check (kind <> 'percent' or value between 1 and 100),
  check (kind <> 'fixed' or value > 0),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
alter table platform.promo_codes enable row level security;
comment on table platform.promo_codes is 'Promo codes per café (add-on promo). RLS on, no policies: RPCs only.';

alter table public.orders
  add column customer_id   uuid references platform.customers (id) on delete set null,
  add column promo_code_id uuid references platform.promo_codes (id) on delete set null,
  add column promo_code    text,
  add column discount      numeric(12,3) not null default 0 check (discount >= 0),
  add column total         numeric(12,3) generated always as (subtotal - discount) stored,
  add constraint orders_discount_max check (discount <= subtotal);
create index orders_promo_idx on public.orders (promo_code_id) where promo_code_id is not null;
create index orders_customer_idx on public.orders (customer_id) where customer_id is not null;

/**
 * Checks promo code `p_code` for a cart (`p_subtotal`, lines [{itemId, base}] with the item's
 * base price) and returns {ok: true, promoId, code, kind, discount} or {ok: false, reason}:
 * not_found | not_started | expired | used_up | min_subtotal (+ minSubtotal) | sign_in |
 * per_customer | item_missing (+ itemId). p_lock locks the code row (when placing the order).
 */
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
  if p.kind = 'percent' then
    v_disc := round(p_subtotal * p.value / 100, 3);
    if p.max_discount is not null then v_disc := least(v_disc, p.max_discount); end if;
  elsif p.kind = 'fixed' then
    v_disc := p.value;
  else
    select min((l ->> 'base')::numeric) into v_disc
      from jsonb_array_elements(coalesce(p_lines, '[]')) l
     where p.item_id is not null and l ->> 'itemId' = p.item_id::text;
    if v_disc is null then
      return jsonb_build_object('ok', false, 'reason', 'item_missing', 'itemId', p.item_id);
    end if;
  end if;
  return jsonb_build_object('ok', true, 'promoId', p.id, 'code', p.code, 'kind', p.kind,
                            'discount', least(greatest(v_disc, 0), p_subtotal));
end $$;

/**
 * Café site, before sending: is the code valid for this cart, and how much off? Prices come from
 * the menu (lines not found are skipped: place_order checks everything again).
 */
create or replace function public.check_promo_code(p_slug text, p_code text, p_items jsonb, p_token text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.cafes;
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
  select * into c from public.cafes where slug = lower(btrim(coalesce(p_slug, ''))) and status = 'active';
  if c.id is null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 30 then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  for v_line in select * from jsonb_array_elements(p_items) loop
    begin v_qty := least(greatest((v_line ->> 'quantity')::int, 0), 20);
    exception when others then v_qty := 0; end;
    select i.* into v_item from public.menu_items i
     where i.id::text = (v_line ->> 'itemId') and i.cafe_id = c.id and i.price is not null;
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
  return platform.promo_eval(c.id, p_code, platform.customer_for(c.id, p_token), v_sub, v_lines, false)
         || jsonb_build_object('subtotal', v_sub);
end $$;

/* ── Orders: discount, total, promo code, customer ───────────────────────── */

create or replace function platform.order_json(o public.orders, p_private boolean)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', case when p_private then o.id end,
    'number', o.number, 'kind', o.kind, 'tableLabel', o.table_label,
    'movedFromLabel', o.moved_from_label,
    'customerName', o.customer_name, 'note', o.note, 'status', o.status,
    'declineReason', o.decline_reason, 'subtotal', o.subtotal, 'currency', o.currency,
    'discount', o.discount, 'total', o.total, 'promoCode', o.promo_code,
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
                                 double precision, double precision);

/**
 * Sends a cart (every price and rule checked here). New: p_promo_code (raises promo_invalid,
 * DETAIL = the reason of promo_eval) and p_customer_token (the signed-in customer, if any).
 */
create function public.place_order(
  p_slug text, p_table_code text, p_customer_name text, p_items jsonb, p_note text, p_locale text,
  p_customer_email text default null, p_table_id uuid default null,
  p_lat double precision default null, p_lng double precision default null,
  p_accuracy double precision default null,
  p_promo_code text default null, p_customer_token text default null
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
  v_disc numeric := 0;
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

  if nullif(btrim(coalesce(p_promo_code, '')), '') is not null then
    v_promo := platform.promo_eval(
      c.id, p_promo_code, v_customer, v_sub,
      (select coalesce(jsonb_agg(jsonb_build_object('itemId', mi.id, 'base', mi.price)), '[]')
         from public.order_items li join public.menu_items mi on mi.id = li.item_id
        where li.order_id = v_order.id),
      true);
    if not (v_promo ->> 'ok')::boolean then
      raise exception 'promo_invalid' using errcode = 'P0001', detail = v_promo ->> 'reason';
    end if;
    update platform.promo_codes set uses = uses + 1, updated_at = now()
     where id = (v_promo ->> 'promoId')::uuid;
    v_disc := (v_promo ->> 'discount')::numeric;
  end if;

  update public.orders
     set subtotal = v_sub, discount = v_disc,
         promo_code_id = (v_promo ->> 'promoId')::uuid, promo_code = v_promo ->> 'code'
   where id = v_order.id;
  if v_customer is not null then
    update platform.cafe_customers set last_seen_at = now()
     where cafe_id = c.id and customer_id = v_customer;
  end if;
  return jsonb_build_object('token', v_order.token, 'number', v_order.number);
end $$;
grant execute on function public.place_order(text, text, text, jsonb, text, text, text, uuid,
  double precision, double precision, double precision, text, text) to anon, authenticated;

/** Same as before; a declined or cancelled order gives its promo code use back. */
create or replace function public.set_my_order_status(p_slug text, p_id uuid, p_status text, p_reason text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_cafe uuid := platform.cafe_for(p_slug, 'orders.handle');
  o public.orders;
  v_rank jsonb := '{"new":0,"accepted":1,"preparing":2,"ready":3,"served":4}';
  v_reason text := btrim(coalesce(p_reason, ''));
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
  if p_status in ('declined', 'cancelled') and o.promo_code_id is not null then
    update platform.promo_codes set uses = greatest(uses - 1, 0), updated_at = now()
     where id = o.promo_code_id;
  end if;
end $$;

/* ── Owner: promo codes ──────────────────────────────────────────────────── */

/** Promo codes with their results (orders, discount given), newest first; and whether the add-on is on. */
create or replace function public.get_my_promo_codes(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'marketing.read');
begin
  return jsonb_build_object(
    'active', platform.cafe_has_addon(v_cafe, 'promo'),
    'codes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'code', p.code, 'kind', p.kind, 'value', p.value,
               'maxDiscount', p.max_discount, 'itemId', p.item_id, 'itemName', mi.name,
               'minSubtotal', p.min_subtotal, 'startsAt', p.starts_at, 'endsAt', p.ends_at,
               'maxUses', p.max_uses, 'maxPerCustomer', p.max_per_customer, 'uses', p.uses,
               'isActive', p.is_active, 'note', p.note, 'createdAt', p.created_at,
               'orders', coalesce(s.orders, 0), 'discountTotal', coalesce(s.discount, 0),
               'salesTotal', coalesce(s.sales, 0))
             order by p.created_at desc)
        from platform.promo_codes p
        left join public.menu_items mi on mi.id = p.item_id
        left join lateral (
          select count(*) as orders, sum(o.discount) as discount, sum(o.total) as sales
            from public.orders o
           where o.promo_code_id = p.id and o.status not in ('declined', 'cancelled')) s on true
       where p.cafe_id = v_cafe), '[]'::jsonb));
end $$;

/**
 * Creates (p_id null) or updates a promo code. Needs the promo add-on. Raises addon_inactive |
 * invalid_input (DETAIL = field) | conflict (code already used in this café).
 */
create or replace function public.save_my_promo_code(
  p_slug text, p_id uuid, p_code text, p_kind text, p_value numeric, p_max_discount numeric,
  p_item_id uuid, p_min_subtotal numeric, p_starts_at timestamptz, p_ends_at timestamptz,
  p_max_uses int, p_max_per_customer int, p_is_active boolean, p_note text
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_cafe uuid := platform.cafe_for(p_slug, 'marketing.edit');
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_id uuid;
begin
  if not platform.cafe_has_addon(v_cafe, 'promo') then
    raise exception 'addon_inactive' using errcode = 'P0001';
  end if;
  if v_code !~ '^[A-Z0-9-]{3,20}$' then raise exception 'invalid_input' using errcode = 'P0001', detail = 'code'; end if;
  if p_kind not in ('percent', 'fixed', 'free_item') then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'kind';
  end if;
  if (p_kind = 'percent' and (p_value is null or p_value < 1 or p_value > 100))
     or (p_kind = 'fixed' and (p_value is null or p_value <= 0 or p_value > 100000)) then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'value';
  end if;
  if p_kind = 'free_item' and not exists (
       select 1 from public.menu_items where id = p_item_id and cafe_id = v_cafe) then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'item';
  end if;
  if p_max_discount is not null and (p_max_discount <= 0 or p_max_discount > 100000) then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'max_discount';
  end if;
  if coalesce(p_min_subtotal, 0) < 0 or coalesce(p_min_subtotal, 0) > 100000 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'min_subtotal';
  end if;
  if p_starts_at is not null and p_ends_at is not null and p_ends_at <= p_starts_at then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'ends_at';
  end if;
  if (p_max_uses is not null and p_max_uses not between 1 and 1000000)
     or (p_max_per_customer is not null and p_max_per_customer not between 1 and 1000) then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'limits';
  end if;
  if char_length(btrim(coalesce(p_note, ''))) > 200 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'note';
  end if;

  if p_id is null then
    insert into platform.promo_codes (cafe_id, code, kind, value, max_discount, item_id, min_subtotal,
                                      starts_at, ends_at, max_uses, max_per_customer, is_active, note)
    values (v_cafe, v_code, p_kind, case when p_kind = 'free_item' then 0 else p_value end,
            case when p_kind = 'percent' then p_max_discount end,
            case when p_kind = 'free_item' then p_item_id end, coalesce(p_min_subtotal, 0),
            p_starts_at, p_ends_at, p_max_uses, p_max_per_customer, coalesce(p_is_active, true),
            btrim(coalesce(p_note, '')))
    returning id into v_id;
  else
    update platform.promo_codes
       set code = v_code, kind = p_kind, value = case when p_kind = 'free_item' then 0 else p_value end,
           max_discount = case when p_kind = 'percent' then p_max_discount end,
           item_id = case when p_kind = 'free_item' then p_item_id end,
           min_subtotal = coalesce(p_min_subtotal, 0), starts_at = p_starts_at, ends_at = p_ends_at,
           max_uses = p_max_uses, max_per_customer = p_max_per_customer,
           is_active = coalesce(p_is_active, true), note = btrim(coalesce(p_note, '')), updated_at = now()
     where id = p_id and cafe_id = v_cafe
    returning id into v_id;
    if v_id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  end if;
  return v_id;
end $$;

/** Deletes a promo code (orders keep the code text and their discount). */
create or replace function public.delete_my_promo_code(p_slug text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'marketing.edit');
begin
  delete from platform.promo_codes where id = p_id and cafe_id = v_cafe;
  if not found then raise exception 'forbidden' using errcode = '42501'; end if;
end $$;

revoke execute on function public.get_my_promo_codes(text) from anon;
revoke execute on function public.save_my_promo_code(text, uuid, text, text, numeric, numeric, uuid, numeric,
  timestamptz, timestamptz, int, int, boolean, text) from anon;
revoke execute on function public.delete_my_promo_code(text, uuid) from anon;
-- Internal helpers: not callable through the API.
revoke execute on function platform.promo_eval(uuid, text, uuid, numeric, jsonb, boolean) from public, anon, authenticated;
