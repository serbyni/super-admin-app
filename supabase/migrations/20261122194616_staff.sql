-- Staff: the owner invites members by e-mail (7-day link), gives them a role and Always / On
-- shifts, can pause or remove them, and sees per-member statistics. Orders now record who
-- accepted / served / marked paid / moved them. A person may be staff in several cafés (switcher);
-- owners stay one café.

/* ── Members: pause + presence ──────────────────────────────────────────── */

alter table public.cafe_members
  add column paused_at timestamptz,
  add column paused_by uuid,
  add column last_seen_at timestamptz;

/* ── Orders: who handled them ───────────────────────────────────────────── */

alter table public.orders
  add column accepted_by uuid,
  add column served_by uuid,
  add column paid_by uuid,
  add column moved_by uuid;
create index orders_accepted_by_idx on public.orders (cafe_id, accepted_by, accepted_at) where accepted_by is not null;
create index orders_served_by_idx on public.orders (cafe_id, served_by, served_at) where served_by is not null;

/* ── Invitations ────────────────────────────────────────────────────────── */

create table public.cafe_invites (
  id            uuid primary key default gen_random_uuid(),
  cafe_id       uuid not null references public.cafes (id) on delete cascade,
  email         text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  role_id       uuid not null,
  access        text not null default 'always' check (access in ('always', 'shifts')),
  shift_ids     uuid[] not null default '{}',
  token         text not null unique,
  locale        text not null default 'fr' check (locale in ('en', 'fr', 'ar')),
  invited_by    uuid not null,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '7 days',
  email_sent_at timestamptz,
  accepted_at   timestamptz,
  accepted_by   uuid,
  revoked_at    timestamptz,
  foreign key (cafe_id, role_id) references public.cafe_roles (cafe_id, id) on delete cascade
);
create unique index cafe_invites_open_idx on public.cafe_invites (cafe_id, email)
  where accepted_at is null and revoked_at is null;
alter table public.cafe_invites enable row level security;
revoke all on public.cafe_invites from anon, authenticated;

create or replace function platform.invite_token()
returns text language sql volatile set search_path = '' as $$
  select replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
$$;

/* ── Checks: a paused member has no access ──────────────────────────────── */

create or replace function platform.can(p_cafe uuid, p_user uuid, p_perm text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select m.role = 'owner' or coalesce(r.is_locked, false) or (
      r.id is not null
      and m.paused_at is null
      and (m.access = 'always' or platform.on_shift(p_cafe, p_user))
      and exists (
        select 1 from unnest(string_to_array(p_perm, '|')) want
         where want = any (r.permissions)
            or (want like '%.read' and exists (
                  select 1 from unnest(r.permissions) have
                   where split_part(have, '.', 1) = split_part(want, '.', 1)))))
      from public.cafe_members m
      left join public.cafe_roles r on r.id = m.role_id
     where m.cafe_id = p_cafe and m.user_id = p_user), false)
$$;

create or replace function public.get_my_access(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  m public.cafe_members;
  r public.cafe_roles;
  v_cafe uuid;
  v_owner boolean;
  v_on boolean;
  v_paused boolean;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select c.id into v_cafe from public.cafes c where c.slug = lower(btrim(coalesce(p_slug, '')));
  select * into m from public.cafe_members where cafe_id = v_cafe and user_id = uid;
  if m.user_id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into r from public.cafe_roles where id = m.role_id;
  v_owner := m.role = 'owner' or coalesce(r.is_locked, false);
  v_paused := not v_owner and m.paused_at is not null;
  v_on := v_owner or m.access = 'always' or platform.on_shift(v_cafe, uid);
  return jsonb_build_object(
    'roleId', r.id, 'roleKey', r.key, 'roleName', r.name, 'isOwner', v_owner,
    'access', m.access, 'onShift', v_on, 'paused', v_paused,
    'nextShift', case when v_on or v_paused then null else platform.next_shift(v_cafe, uid) end,
    'permissions', to_jsonb(case
      when v_owner then platform.permission_keys()
      when v_paused or not v_on or r.id is null then '{}'::text[]
      else platform.with_implied(r.permissions) end));
end $$;

/* ── Orders: record who handled them ────────────────────────────────────── */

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
end $$;

create or replace function public.set_my_order_paid(p_slug text, p_id uuid, p_paid boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'orders.handle');
begin
  update public.orders
     set is_paid = coalesce(p_paid, false),
         paid_at = case when coalesce(p_paid, false) then coalesce(paid_at, now()) end,
         paid_by = case when coalesce(p_paid, false) then coalesce(paid_by, auth.uid()) end,
         updated_at = now()
   where id = p_id and cafe_id = v_cafe;
  if not found then raise exception 'forbidden' using errcode = '42501'; end if;
end $$;

create or replace function public.move_my_order_table(p_slug text, p_id uuid, p_table_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'orders.handle'); o public.orders; t public.cafe_tables;
begin
  select * into o from public.orders where id = p_id and cafe_id = v_cafe for update;
  if o.id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if o.kind <> 'table' or o.status not in ('new','accepted','preparing','ready') then
    raise exception 'invalid_status' using errcode = 'P0001';
  end if;
  select * into t from public.cafe_tables where id = p_table_id and cafe_id = v_cafe and is_active;
  if t.id is null or t.id = o.table_id then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'table';
  end if;
  perform platform.move_order(o, t);
  update public.orders set moved_by = auth.uid() where id = o.id;
end $$;

/* ── Helpers ────────────────────────────────────────────────────────────── */

/** Display name of a user: owner account name, else the name given when joining, else e-mail. */
create or replace function platform.user_name(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    nullif(btrim((select o.full_name from platform.owner_accounts o where o.user_id = p_user)), ''),
    nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
    split_part(u.email, '@', 1))
    from auth.users u where u.id = p_user
$$;

/** Shift ids of this café only, deduplicated. */
create or replace function platform.cafe_shift_ids(p_cafe uuid, p_ids uuid[])
returns uuid[] language sql stable set search_path = '' as $$
  select coalesce(array_agg(distinct s.id), '{}')
    from public.cafe_shifts s where s.cafe_id = p_cafe and s.id = any (coalesce(p_ids, '{}'))
$$;

/** A role a member may get: of this café and not the locked Owner role. */
create or replace function platform.check_member_role(p_cafe uuid, p_role uuid)
returns void language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from public.cafe_roles where id = p_role and cafe_id = p_cafe and not is_locked) then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'role';
  end if;
end $$;

/* ── Owner: members and invitations ─────────────────────────────────────── */

create or replace function public.get_my_staff(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'staff.manage');
begin
  return jsonb_build_object(
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
               'userId', m.user_id, 'name', platform.user_name(m.user_id), 'email', u.email,
               'isOwner', m.role = 'owner', 'roleId', m.role_id, 'roleKey', r.key, 'roleName', r.name,
               'access', m.access,
               'shiftIds', coalesce((select jsonb_agg(ms.shift_id) from public.cafe_member_shifts ms
                                      where ms.cafe_id = m.cafe_id and ms.user_id = m.user_id), '[]'::jsonb),
               'onShift', m.role = 'owner' or (m.paused_at is null and (m.access = 'always' or platform.on_shift(m.cafe_id, m.user_id))),
               'paused', m.paused_at is not null, 'pausedAt', m.paused_at,
               'addedAt', m.created_at, 'lastSeenAt', m.last_seen_at)
             order by (m.role = 'owner') desc, m.created_at)
        from public.cafe_members m
        join auth.users u on u.id = m.user_id
        left join public.cafe_roles r on r.id = m.role_id
       where m.cafe_id = v_cafe), '[]'::jsonb),
    'invites', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', i.id, 'email', i.email, 'roleId', i.role_id, 'roleKey', r.key, 'roleName', r.name,
               'access', i.access, 'shiftIds', to_jsonb(i.shift_ids), 'locale', i.locale, 'token', i.token,
               'createdAt', i.created_at, 'expiresAt', i.expires_at, 'emailSentAt', i.email_sent_at,
               'expired', i.expires_at < now())
             order by i.created_at desc)
        from public.cafe_invites i
        join public.cafe_roles r on r.id = i.role_id
       where i.cafe_id = v_cafe and i.accepted_at is null and i.revoked_at is null), '[]'::jsonb));
end $$;

create or replace function public.invite_my_staff(
  p_slug text, p_email text, p_role_id uuid, p_access text, p_shift_ids uuid[], p_locale text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_cafe uuid := platform.cafe_for(p_slug, 'staff.manage', true);
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_shifts uuid[];
  v_id uuid;
  v_token text := platform.invite_token();
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'email';
  end if;
  perform platform.check_member_role(v_cafe, p_role_id);
  if coalesce(p_access, '') not in ('always', 'shifts') then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'access';
  end if;
  v_shifts := platform.cafe_shift_ids(v_cafe, p_shift_ids);
  if p_access = 'shifts' and cardinality(v_shifts) = 0 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'shifts';
  end if;
  if exists (select 1 from public.cafe_members m join auth.users u on u.id = m.user_id
              where m.cafe_id = v_cafe and lower(u.email) = v_email) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;
  if exists (select 1 from platform.owner_accounts o join auth.users u on u.id = o.user_id
              where lower(u.email) = v_email) then
    raise exception 'is_owner' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.cafe_invites
              where cafe_id = v_cafe and email = v_email and accepted_at is null and revoked_at is null) then
    raise exception 'already_invited' using errcode = 'P0001';
  end if;
  if (select count(*) from public.cafe_members where cafe_id = v_cafe)
     + (select count(*) from public.cafe_invites where cafe_id = v_cafe and accepted_at is null and revoked_at is null) >= 50 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'limit';
  end if;
  insert into public.cafe_invites (cafe_id, email, role_id, access, shift_ids, token, locale, invited_by)
  values (v_cafe, v_email, p_role_id, p_access, case when p_access = 'shifts' then v_shifts else '{}' end,
          v_token, case when p_locale in ('en', 'fr', 'ar') then p_locale else 'fr' end, auth.uid())
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'token', v_token);
end $$;

/** New link (the old one stops working) and 7 more days; the e-mail is sent again. */
create or replace function public.resend_my_invite(p_slug text, p_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'staff.manage', true); v_token text := platform.invite_token();
begin
  update public.cafe_invites
     set token = v_token, expires_at = now() + interval '7 days', email_sent_at = null
   where id = p_id and cafe_id = v_cafe and accepted_at is null and revoked_at is null;
  if not found then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object('id', p_id, 'token', v_token);
end $$;

create or replace function public.revoke_my_invite(p_slug text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'staff.manage', true);
begin
  update public.cafe_invites set revoked_at = now()
   where id = p_id and cafe_id = v_cafe and accepted_at is null and revoked_at is null;
  if not found then raise exception 'forbidden' using errcode = '42501'; end if;
end $$;

/** The owner's own membership can't be changed, paused or removed. */
create or replace function platform.staff_member(p_cafe uuid, p_user uuid)
returns public.cafe_members language plpgsql stable set search_path = '' as $$
declare m public.cafe_members;
begin
  select * into m from public.cafe_members where cafe_id = p_cafe and user_id = p_user;
  if m.user_id is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if m.role = 'owner' then raise exception 'invalid_state' using errcode = 'P0001'; end if;
  return m;
end $$;

create or replace function public.set_my_member(
  p_slug text, p_user_id uuid, p_role_id uuid, p_access text, p_shift_ids uuid[]
) returns void language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'staff.manage', true); v_shifts uuid[];
begin
  perform platform.staff_member(v_cafe, p_user_id);
  perform platform.check_member_role(v_cafe, p_role_id);
  if coalesce(p_access, '') not in ('always', 'shifts') then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'access';
  end if;
  v_shifts := platform.cafe_shift_ids(v_cafe, p_shift_ids);
  if p_access = 'shifts' and cardinality(v_shifts) = 0 then
    raise exception 'invalid_input' using errcode = 'P0001', detail = 'shifts';
  end if;
  update public.cafe_members set role_id = p_role_id, access = p_access
   where cafe_id = v_cafe and user_id = p_user_id;
  delete from public.cafe_member_shifts where cafe_id = v_cafe and user_id = p_user_id;
  if p_access = 'shifts' then
    insert into public.cafe_member_shifts (cafe_id, user_id, shift_id)
    select v_cafe, p_user_id, s from unnest(v_shifts) s;
  end if;
end $$;

create or replace function public.pause_my_member(p_slug text, p_user_id uuid, p_paused boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'staff.manage', true);
begin
  perform platform.staff_member(v_cafe, p_user_id);
  update public.cafe_members
     set paused_at = case when p_paused then coalesce(paused_at, now()) end,
         paused_by = case when p_paused then coalesce(paused_by, auth.uid()) end
   where cafe_id = v_cafe and user_id = p_user_id;
end $$;

/** Removes the membership (their login stays; their past orders keep their name in statistics). */
create or replace function public.remove_my_member(p_slug text, p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'staff.manage', true);
begin
  perform platform.staff_member(v_cafe, p_user_id);
  delete from platform.push_subscriptions where cafe_id = v_cafe and user_id = p_user_id;
  delete from public.cafe_members where cafe_id = v_cafe and user_id = p_user_id;
end $$;

/* ── Member statistics ──────────────────────────────────────────────────── */

/**
 * Per member who handled orders in the period (café days): accepted, served, revenue of served
 * orders, average seconds to accept, active days; plus previous-period totals. Removed members
 * still appear (name kept), flagged `removed`.
 */
create or replace function public.get_my_staff_stats(p_slug text, p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_cafe uuid := platform.cafe_for(p_slug, 'staff.manage');
  b record;
  v_tz text;
begin
  select * into b from platform.stats_bounds(v_cafe, p_from, p_to);
  select timezone into v_tz from public.cafes where id = v_cafe;
  return jsonb_build_object(
    'members', coalesce((
      with acts as (
        select accepted_by as uid, 'accepted' as kind, accepted_at as at, created_at, subtotal
          from public.orders where cafe_id = v_cafe and accepted_by is not null and accepted_at >= b.lo and accepted_at < b.hi
        union all
        select served_by, 'served', served_at, created_at, subtotal
          from public.orders where cafe_id = v_cafe and served_by is not null and served_at >= b.lo and served_at < b.hi
      ), per as (
        select uid,
               count(*) filter (where kind = 'accepted') accepted,
               count(*) filter (where kind = 'served') served,
               coalesce(sum(subtotal) filter (where kind = 'served'), 0) revenue,
               avg(extract(epoch from at - created_at)) filter (where kind = 'accepted') accept_secs,
               count(distinct (at at time zone v_tz)::date) active_days
          from acts group by uid
      )
      select jsonb_agg(jsonb_build_object(
               'userId', p.uid, 'name', platform.user_name(p.uid),
               'roleKey', r.key, 'roleName', r.name, 'isOwner', coalesce(m.role = 'owner', false),
               'removed', m.user_id is null,
               'accepted', p.accepted, 'served', p.served, 'revenue', p.revenue,
               'avgAcceptSecs', round(p.accept_secs), 'activeDays', p.active_days)
             order by p.served desc, p.accepted desc)
        from per p
        left join public.cafe_members m on m.cafe_id = v_cafe and m.user_id = p.uid
        left join public.cafe_roles r on r.id = m.role_id), '[]'::jsonb),
    'previous', (
      select jsonb_build_object(
               'accepted', count(*) filter (where accepted_by is not null and accepted_at >= b.plo and accepted_at < b.lo),
               'served', count(*) filter (where served_by is not null and served_at >= b.plo and served_at < b.lo),
               'avgAcceptSecs', round(avg(extract(epoch from accepted_at - created_at))
                                  filter (where accepted_by is not null and accepted_at >= b.plo and accepted_at < b.lo)))
        from public.orders where cafe_id = v_cafe and created_at >= b.plo - interval '1 day' and created_at < b.lo),
    'from', p_from, 'to', p_to, 'previousFrom', b.pfrom, 'previousTo', b.pto);
end $$;

/* ── Invitation link (public) and acceptance ────────────────────────────── */

/** What the invitation page shows. Unknown token → null. */
create or replace function public.get_invite(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'cafeName', c.name, 'cafeSlug', c.slug, 'roleKey', r.key, 'roleName', r.name,
           'email', i.email, 'locale', i.locale, 'inviter', platform.user_name(i.invited_by),
           'state', case when i.accepted_at is not null then 'used'
                         when i.revoked_at is not null then 'revoked'
                         when i.expires_at < now() then 'expired'
                         when c.status <> 'active' then 'revoked'
                         else 'open' end)
    from public.cafe_invites i
    join public.cafes c on c.id = i.cafe_id
    join public.cafe_roles r on r.id = i.role_id
   where i.token = p_token and char_length(coalesce(p_token, '')) = 64
$$;

/** The signed-in user (same e-mail as the invitation) joins the café. Returns the café slug. */
create or replace function public.accept_invite(p_token text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_email text;
  i public.cafe_invites;
  v_slug text;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select * into i from public.cafe_invites where token = p_token for update;
  if i.id is null or i.accepted_at is not null or i.revoked_at is not null or i.expires_at < now() then
    raise exception 'invalid_state' using errcode = 'P0001';
  end if;
  select lower(email) into v_email from auth.users where id = uid;
  if v_email is distinct from i.email then raise exception 'email_mismatch' using errcode = 'P0001'; end if;
  if exists (select 1 from platform.owner_accounts where user_id = uid) then
    raise exception 'is_owner' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.cafe_members where cafe_id = i.cafe_id and user_id = uid) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;
  insert into public.cafe_members (cafe_id, user_id, role, role_id, access)
  values (i.cafe_id, uid, 'staff', i.role_id,
          case when i.access = 'shifts' and cardinality(platform.cafe_shift_ids(i.cafe_id, i.shift_ids)) > 0
               then 'shifts' else 'always' end);
  insert into public.cafe_member_shifts (cafe_id, user_id, shift_id)
  select i.cafe_id, uid, s from unnest(platform.cafe_shift_ids(i.cafe_id, i.shift_ids)) s
   where i.access = 'shifts';
  update public.cafe_invites set accepted_at = now(), accepted_by = uid where id = i.id;
  select slug into v_slug from public.cafes where id = i.cafe_id;
  return v_slug;
end $$;

/* ── E-mail sending (service role) ──────────────────────────────────────── */

create or replace function public.invite_for_email(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
           'id', i.id, 'email', i.email, 'token', i.token, 'locale', i.locale, 'expiresAt', i.expires_at,
           'cafeName', c.name, 'cafeSlug', c.slug, 'roleKey', r.key, 'roleName', r.name,
           'inviter', platform.user_name(i.invited_by))
    from public.cafe_invites i
    join public.cafes c on c.id = i.cafe_id
    join public.cafe_roles r on r.id = i.role_id
   where i.id = p_id and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
$$;

create or replace function public.mark_invite_sent(p_id uuid, p_token text)
returns void language sql security definer set search_path = '' as $$
  update public.cafe_invites set email_sent_at = now() where id = p_id and token = p_token
$$;

/* ── Presence and café switcher ─────────────────────────────────────────── */

create or replace function public.touch_my_presence(p_slug text)
returns void language sql security definer set search_path = '' as $$
  update public.cafe_members m set last_seen_at = now()
    from public.cafes c
   where c.id = m.cafe_id and c.slug = lower(btrim(coalesce(p_slug, ''))) and m.user_id = auth.uid()
     and (m.last_seen_at is null or m.last_seen_at < now() - interval '5 minutes')
$$;

/** The signed-in user's cafés (switcher): slug, name, brand seed, role. */
create or replace function public.get_my_cafes()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'slug', c.slug, 'name', c.name, 'seed', c.theme ->> 'seed',
           'isOwner', m.role = 'owner', 'roleKey', r.key, 'roleName', r.name, 'paused', m.paused_at is not null)
         order by (m.role = 'owner') desc, c.name), '[]'::jsonb)
    from public.cafe_members m
    join public.cafes c on c.id = m.cafe_id
    left join public.cafe_roles r on r.id = m.role_id
   where m.user_id = auth.uid()
$$;

/* ── Grants ─────────────────────────────────────────────────────────────── */

revoke all on function platform.invite_token() from public;
revoke all on function platform.user_name(uuid) from public;
revoke all on function platform.cafe_shift_ids(uuid, uuid[]) from public;
revoke all on function platform.check_member_role(uuid, uuid) from public;
revoke all on function platform.staff_member(uuid, uuid) from public;
revoke all on function public.get_my_staff(text) from public, anon;
revoke all on function public.invite_my_staff(text, text, uuid, text, uuid[], text) from public, anon;
revoke all on function public.resend_my_invite(text, uuid) from public, anon;
revoke all on function public.revoke_my_invite(text, uuid) from public, anon;
revoke all on function public.set_my_member(text, uuid, uuid, text, uuid[]) from public, anon;
revoke all on function public.pause_my_member(text, uuid, boolean) from public, anon;
revoke all on function public.remove_my_member(text, uuid) from public, anon;
revoke all on function public.get_my_staff_stats(text, date, date) from public, anon;
revoke all on function public.get_invite(text) from public;
revoke all on function public.accept_invite(text) from public, anon;
revoke all on function public.invite_for_email(uuid) from public, anon, authenticated;
revoke all on function public.mark_invite_sent(uuid, text) from public, anon, authenticated;
revoke all on function public.touch_my_presence(text) from public, anon;
revoke all on function public.get_my_cafes() from public, anon;

grant execute on function public.get_my_staff(text) to authenticated;
grant execute on function public.invite_my_staff(text, text, uuid, text, uuid[], text) to authenticated;
grant execute on function public.resend_my_invite(text, uuid) to authenticated;
grant execute on function public.revoke_my_invite(text, uuid) to authenticated;
grant execute on function public.set_my_member(text, uuid, uuid, text, uuid[]) to authenticated;
grant execute on function public.pause_my_member(text, uuid, boolean) to authenticated;
grant execute on function public.remove_my_member(text, uuid) to authenticated;
grant execute on function public.get_my_staff_stats(text, date, date) to authenticated;
grant execute on function public.get_invite(text) to anon, authenticated;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.invite_for_email(uuid) to service_role;
grant execute on function public.mark_invite_sent(uuid, text) to service_role;
grant execute on function public.touch_my_presence(text) to authenticated;
grant execute on function public.get_my_cafes() to authenticated;
