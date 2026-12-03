-- Live status of each table for the Tables page (list badges, plan and 3D colours):
-- calling (a waiter call still open) > ordered (an order waiting to be accepted) >
-- in_progress (accepted, preparing or ready). Tables not listed are free.

create or replace function public.get_my_table_status(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_cafe uuid := platform.cafe_for(p_slug, 'orders.read');
begin
  return coalesce((
    select jsonb_object_agg(s.table_id, s.status)
      from (select o.table_id,
                   case when bool_or(exists (select 1 from public.waiter_calls w
                                              where w.order_id = o.id and w.status = 'open'))
                          then 'calling'
                        when bool_or(o.status = 'new') then 'ordered'
                        else 'in_progress' end as status
              from public.orders o
             where o.cafe_id = v_cafe and o.kind = 'table' and o.table_id is not null
               and o.status in ('new', 'accepted', 'preparing', 'ready')
             group by o.table_id) s), '{}'::jsonb);
end $$;

revoke all on function public.get_my_table_status(text) from public, anon;
grant execute on function public.get_my_table_status(text) to authenticated;
