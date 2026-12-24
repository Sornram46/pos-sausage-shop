begin;

alter table tao_pos.stock add column if not exists archived_at timestamptz;

create or replace function tao_pos.apply(p_owner text, p_command jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  v_owner text := p_owner;
  v_shop tao_pos.shops%rowtype;
  v_stock tao_pos.stock%rowtype;
  v_order tao_pos.orders%rowtype;
  v_id uuid;
  v_item text;
  v_delta numeric(16,3);
  v_data jsonb;
  v_line jsonb;
  v_preset jsonb;
  v_lines jsonb := '[]';
  v_usage jsonb := '{}';
  v_price bigint;
  v_total bigint := 0;
  v_paid bigint;
  v_payment text;
  v_pieces integer;
  v_count integer;
  v_all_pieces bigint := 0;
  v_sets bigint := 0;
  v_number integer;
  v_description text;
begin
  if coalesce(v_owner, '') = '' then raise exception 'กรุณาเข้าสู่ระบบ'; end if;
  perform tao_pos.initialize(v_owner);
  select * into strict v_shop from tao_pos.shops where owner_id = v_owner for update;

  case p_command->>'type'
    when 'settings' then
      v_data := p_command->'settings';
      if not coalesce(length(trim(v_data->>'name')) between 1 and 60
        and length(trim(v_data->>'product')) between 1 and 60
        and (v_data->>'unitPrice')::bigint between 1 and 10000000
        and (v_data->>'minimum')::bigint between 0 and 10000000
        and jsonb_typeof(v_data->'presets') = 'array' and jsonb_array_length(v_data->'presets') <= 30
        and jsonb_typeof(v_data->'cash') = 'boolean' and jsonb_typeof(v_data->'transfer') = 'boolean'
        and ((v_data->>'cash')::boolean or (v_data->>'transfer')::boolean), false) then
        raise exception 'ตรวจสอบข้อมูลตั้งค่าร้านและช่องทางชำระเงิน';
      end if;
      for v_preset in select value from jsonb_array_elements(v_data->'presets') loop
        if not coalesce(length(trim(v_preset->>'id')) between 1 and 80
          and length(trim(v_preset->>'name')) between 1 and 60
          and (v_preset->>'pieces')::integer between 1 and 100000
          and (v_preset->>'amount')::bigint between 1 and 10000000, false) then
          raise exception 'ตรวจสอบชื่อ ราคา และจำนวนของชุดสินค้า';
        end if;
      end loop;
      if (select count(distinct value->>'id') from jsonb_array_elements(v_data->'presets')) <> jsonb_array_length(v_data->'presets') then
        raise exception 'ชุดราคาซ้ำ';
      end if;
      update tao_pos.shops set settings = v_data where owner_id = v_owner;

    when 'item' then
      v_data := p_command->'item';
      insert into tao_pos.stock(owner_id, id, name, unit, low, per_piece, per_set)
        values (v_owner, v_data->>'id', trim(v_data->>'name'), trim(v_data->>'unit'),
          (v_data->>'low')::numeric, (v_data->>'per_piece')::numeric, (v_data->>'per_set')::numeric)
        on conflict (owner_id, id) do update set name = excluded.name, low = excluded.low,
          per_piece = excluded.per_piece, per_set = excluded.per_set
        where stock.archived_at is null;
      if not found then raise exception 'วัตถุดิบนี้ถูกลบแล้ว'; end if;

    when 'delete-item' then
      v_item := p_command->>'itemId';
      update tao_pos.stock set archived_at = now()
        where owner_id = v_owner and id = v_item and archived_at is null;
      if not found and not exists (select 1 from tao_pos.stock where owner_id = v_owner and id = v_item) then
        raise exception 'ไม่พบวัตถุดิบ';
      end if;

    when 'adjust' then
      v_id := (p_command->>'id')::uuid;
      if exists (select 1 from tao_pos.movements where owner_id = v_owner and id = v_id) then return; end if;
      v_item := p_command->>'itemId';
      v_delta := (p_command->>'delta')::numeric;
      update tao_pos.stock set balance = balance + v_delta
        where owner_id = v_owner and id = v_item and archived_at is null and balance + v_delta >= 0;
      if not found then
        if exists (select 1 from tao_pos.stock where owner_id = v_owner and id = v_item and archived_at is not null) then
          raise exception 'วัตถุดิบนี้ถูกลบแล้ว';
        end if;
        raise exception 'จำนวนสต็อกไม่เพียงพอ';
      end if;
      insert into tao_pos.movements(owner_id, id, item_id, delta, description)
        values (v_owner, v_id, v_item, v_delta, trim(p_command->>'description'));

    when 'entry' then
      v_data := p_command->'entry';
      insert into tao_pos.entries(owner_id, id, day, kind, category, description, amount)
        values (v_owner, (v_data->>'id')::uuid, (v_data->>'day')::date, v_data->>'kind', trim(v_data->>'category'),
          trim(v_data->>'description'), (v_data->>'amount')::bigint) on conflict (owner_id, id) do nothing;

    when 'checkout' then
      v_id := (p_command->>'id')::uuid;
      if exists (select 1 from tao_pos.orders where owner_id = v_owner and id = v_id) then return; end if;
      v_data := p_command->'lines';
      if coalesce(jsonb_array_length(v_data), 0) not between 1 and 300 then raise exception 'ตรวจสอบรายการสินค้า'; end if;
      for v_line in select value from jsonb_array_elements(v_data) loop
        v_preset := null;
        if v_line->>'preset' is not null then
          select value into v_preset from jsonb_array_elements(v_shop.settings->'presets') where value->>'id' = v_line->>'preset';
          if not found then raise exception 'ชุดราคานี้ไม่พร้อมขายแล้ว'; end if;
        end if;
        v_pieces := coalesce(v_preset->>'pieces', v_line->>'pieces')::integer;
        v_count := (v_line->>'count')::integer;
        if not coalesce(v_pieces between 1 and 100000 and v_count between 1 and 999, false) then raise exception 'จำนวนสินค้าไม่ถูกต้อง'; end if;
        v_price := coalesce((v_preset->>'amount')::bigint, v_pieces * (v_shop.settings->>'unitPrice')::bigint);
        if v_preset is null and v_price < (v_shop.settings->>'minimum')::bigint then raise exception 'ยอดต่ำกว่ายอดสั่งขั้นต่ำ'; end if;
        v_all_pieces := v_all_pieces + v_pieces * v_count;
        v_sets := v_sets + v_count;
        v_total := v_total + v_price * v_count;
        v_lines := v_lines || jsonb_build_array(jsonb_build_object('preset', v_line->>'preset', 'pieces', v_pieces,
          'count', v_count, 'name', coalesce(v_preset->>'name', 'กำหนดเอง'), 'amount', v_price));
      end loop;
      if v_total is distinct from (p_command->>'total')::bigint then raise exception 'ราคามีการเปลี่ยนแปลง กรุณาตรวจสอบออเดอร์'; end if;
      v_paid := (p_command->>'paid')::bigint;
      v_payment := p_command->>'payment';
      if not coalesce(v_payment in ('cash', 'transfer') and (v_shop.settings->>v_payment)::boolean
        and v_paid >= v_total and (v_payment = 'cash' or v_paid = v_total), false) then
        raise exception 'ตรวจสอบยอดและช่องทางชำระเงิน';
      end if;
      v_number := v_shop.order_number + 1;
      v_description := 'ขาย #' || lpad(v_number::text, greatest(4, length(v_number::text)), '0');
      for v_stock in select * from tao_pos.stock where owner_id = v_owner and archived_at is null loop
        v_delta := round(v_stock.per_piece * v_all_pieces + v_stock.per_set * v_sets, 3);
        if v_delta > v_stock.balance then raise exception 'สต็อก % ไม่เพียงพอ', v_stock.name; end if;
        if v_delta > 0 then
          update tao_pos.stock set balance = balance - v_delta where owner_id = v_owner and id = v_stock.id;
          insert into tao_pos.movements(owner_id, item_id, delta, description) values (v_owner, v_stock.id, -v_delta, v_description);
          v_usage := v_usage || jsonb_build_object(v_stock.id, v_delta);
        end if;
      end loop;
      insert into tao_pos.orders(owner_id, id, number, lines, total, paid, payment, note, usage)
        values (v_owner, v_id, v_number, v_lines, v_total, v_paid, v_payment, coalesce(p_command->>'note',''), v_usage);
      update tao_pos.shops set order_number = v_number where owner_id = v_owner;

    when 'void' then
      v_id := (p_command->>'id')::uuid;
      select * into v_order from tao_pos.orders where owner_id = v_owner and id = v_id;
      if not found then raise exception 'ไม่พบออเดอร์'; end if;
      if v_order.voided_at is not null then return; end if;
      v_description := trim(p_command->>'reason');
      if not coalesce(length(v_description) between 1 and 240, false) then raise exception 'กรุณาระบุเหตุผลที่ยกเลิก'; end if;
      update tao_pos.orders set voided_at = now(), void_reason = v_description where owner_id = v_owner and id = v_id;
      v_description := 'คืนสต็อก #' || lpad(v_order.number::text, greatest(4, length(v_order.number::text)), '0');
      for v_item, v_delta in select key, value::numeric from jsonb_each_text(v_order.usage) loop
        update tao_pos.stock set balance = balance + v_delta where owner_id = v_owner and id = v_item;
        insert into tao_pos.movements(owner_id, item_id, delta, description) values (v_owner, v_item, v_delta, v_description);
      end loop;
    else raise exception 'ไม่รู้จักคำสั่ง';
  end case;
end;
$$;

revoke execute on function tao_pos.apply(text, jsonb) from public;

commit;
