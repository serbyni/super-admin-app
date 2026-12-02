-- New-order push: the amount shown is what the customer pays (total = subtotal − discount).
do $$
declare d text;
begin
  d := pg_get_functiondef('public.push_new_order_targets(text, text)'::regprocedure);
  if position($q$'subtotal', o.subtotal$q$ in d) = 0 then
    raise exception 'push_new_order_targets changed: update this migration';
  end if;
  execute replace(d, $q$'subtotal', o.subtotal$q$, $q$'subtotal', o.total$q$);
end $$;
