begin;

alter table tao_pos.movements add column if not exists unit text;

create or replace function tao_pos.save_stock_item(p_owner text, p_item jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  v_item text := p_item->>'id';
  v_unit text := trim(p_item->>'unit');
  v_previous_unit text;
begin
  -- Reuse the item upsert and the shop lock shared with stock movements.
  perform tao_pos.apply(p_owner, jsonb_build_object('type', 'item', 'item', p_item));

  select unit into strict v_previous_unit from tao_pos.stock
    where owner_id = p_owner and id = v_item;

  if v_unit is distinct from v_previous_unit then
    -- Movements without a saved unit have used the item's current unit until now.
    update tao_pos.movements set unit = v_previous_unit
      where owner_id = p_owner and item_id = v_item and unit is null;
    update tao_pos.stock set unit = v_unit
      where owner_id = p_owner and id = v_item;
  end if;
end;
$$;

revoke execute on function tao_pos.save_stock_item(text, jsonb) from public;

commit;
