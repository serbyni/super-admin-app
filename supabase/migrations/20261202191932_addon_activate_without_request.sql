-- Activating an add-on without a request: the event's subject is the café owner.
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
  -- Subject: the requester, or the café owner when an admin activates without a request.
  insert into platform.events (type, subject_user_id, actor_user_id, payload)
  values ('addon_decided',
          coalesce(r.requested_by,
                   (select m.user_id from public.cafe_members m
                     where m.cafe_id = c.id and m.role = 'owner' order by m.created_at limit 1),
                   auth.uid()),
          auth.uid(), v_data)
  returning id into v_event;
  -- The café's owners (and the requester, if they are someone else).
  insert into platform.notifications (recipient_user_id, type, event_id, data)
  select distinct u, 'addon_decided'::platform.event_type, v_event, v_data
    from (select m.user_id as u from public.cafe_members m
           where m.cafe_id = c.id and m.role = 'owner'
          union select r.requested_by where r.requested_by is not null) x;
end $$;
