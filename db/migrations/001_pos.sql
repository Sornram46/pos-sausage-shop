begin;

create schema tao_pos;
revoke all on schema tao_pos from public;

create table tao_pos.shops (
  owner_id text primary key check (length(owner_id) > 0),
  settings jsonb not null,
  order_number integer not null default 0
);

create table tao_pos.stock (
  owner_id text not null references tao_pos.shops(owner_id) on delete cascade,
  id text not null,
  name text not null check (length(name) between 1 and 80),
  unit text not null check (length(unit) between 1 and 24),
  balance numeric(16,3) not null default 0 check (balance between 0 and 9999999999999),
  low numeric(12,3) not null check (low between 0 and 999999999),
  per_piece numeric(12,3) not null check (per_piece between 0 and 999999999),
  per_set numeric(12,3) not null check (per_set between 0 and 999999999),
  position integer generated always as identity,
  primary key (owner_id, id)
);

create table tao_pos.orders (
  owner_id text not null references tao_pos.shops(owner_id) on delete cascade,
  id uuid not null,
  number integer not null,
  created_at timestamptz not null default now(),
  lines jsonb not null,
  total bigint not null check (total between 1 and 1000000000000),
  paid bigint not null check (paid between total and 1000000000000),
  payment text not null check (payment in ('cash', 'transfer') and (payment = 'cash' or paid = total)),
  note text not null check (length(note) <= 240),
  voided_at timestamptz,
  void_reason text not null default '' check (length(void_reason) <= 240),
  usage jsonb not null,
  primary key (owner_id, id),
  unique (owner_id, number)
);

create table tao_pos.entries (
  owner_id text not null references tao_pos.shops(owner_id) on delete cascade,
  id uuid not null,
  day date not null,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('income', 'expense')),
  category text not null check (length(category) between 1 and 80),
  description text not null check (length(description) between 1 and 240),
  amount bigint not null check (amount between 1 and 1000000000000),
  primary key (owner_id, id)
);

create table tao_pos.movements (
  owner_id text not null,
  id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  item_id text not null,
  delta numeric(16,3) not null check (delta between -9999999999999 and 9999999999999 and delta <> 0),
  description text not null check (length(description) between 1 and 240),
  primary key (owner_id, id),
  foreign key (owner_id, item_id) references tao_pos.stock(owner_id, id) on delete cascade
);

create index orders_daily on tao_pos.orders(owner_id, created_at desc);
create index entries_daily on tao_pos.entries(owner_id, day, created_at desc);
create index movements_daily on tao_pos.movements(owner_id, created_at desc);
create index movements_item on tao_pos.movements(owner_id, item_id);

alter table tao_pos.shops enable row level security;
alter table tao_pos.stock enable row level security;
alter table tao_pos.orders enable row level security;
alter table tao_pos.entries enable row level security;
alter table tao_pos.movements enable row level security;

-- Only the server's database role calls these functions. The Next.js server
-- derives p_owner from the authenticated Neon Auth session.
create function tao_pos.initialize(p_owner text) returns void
language plpgsql set search_path = '' as $$
begin
  insert into tao_pos.shops(owner_id, settings) values (p_owner, '{
    "name":"เตาถ่าน", "product":"ไส้กรอกอีสาน", "unitPrice":200, "minimum":0, "cash":true, "transfer":true,
    "presets":[{"id":"set-20","name":"ชุด 20 บาท","pieces":10,"amount":2000},
    {"id":"set-30","name":"ชุด 30 บาท","pieces":15,"amount":3000},
    {"id":"set-40","name":"ชุด 40 บาท","pieces":20,"amount":4000},
    {"id":"set-50","name":"ชุด 50 บาท","pieces":25,"amount":5000},
    {"id":"set-100","name":"ชุด 100 บาท","pieces":50,"amount":10000}]
  }'::jsonb) on conflict do nothing;
  if found then
    insert into tao_pos.stock(owner_id, id, name, unit, low, per_piece, per_set) values
      (p_owner, 'sausage', 'ไส้กรอก', 'ลูก', 100, 1, 0),
      (p_owner, 'cabbage', 'ผักกาด', 'กก.', 1, 0, 0),
      (p_owner, 'chili', 'พริก', 'กก.', 0.5, 0, 0),
      (p_owner, 'ginger', 'ขิง', 'กก.', 0.5, 0, 0),
      (p_owner, 'bag', 'ถุง', 'ใบ', 30, 0, 1),
      (p_owner, 'pick', 'ไม้จิ้ม', 'อัน', 40, 0, 1),
      (p_owner, 'charcoal', 'ถ่านหิน', 'กก.', 2, 0, 0);
  end if;
end;
$$;

create function tao_pos.snapshot(p_owner text, p_day date) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_owner text := p_owner;
  v_start timestamptz := p_day::timestamp at time zone 'Asia/Bangkok';
  v_end timestamptz := (p_day + 1)::timestamp at time zone 'Asia/Bangkok';
begin
  if coalesce(v_owner, '') = '' then raise exception 'กรุณาเข้าสู่ระบบ'; end if;
  perform tao_pos.initialize(v_owner);
  return jsonb_build_object(
    'settings', (select settings from tao_pos.shops where owner_id = v_owner),
    'stock', coalesce((select jsonb_agg(to_jsonb(s) - 'owner_id' - 'position' order by s.position) from tao_pos.stock s where owner_id = v_owner), '[]'),
    'orders', coalesce((select jsonb_agg(to_jsonb(o) - 'owner_id' order by o.number desc) from tao_pos.orders o where owner_id = v_owner and created_at >= v_start and created_at < v_end), '[]'),
    'entries', coalesce((select jsonb_agg(to_jsonb(e) - 'owner_id' order by e.created_at desc) from tao_pos.entries e where owner_id = v_owner and day = p_day), '[]'),
    'movements', coalesce((select jsonb_agg(to_jsonb(m) - 'owner_id' order by m.created_at desc) from tao_pos.movements m where owner_id = v_owner and created_at >= v_start and created_at < v_end), '[]')
  );
end;
$$;

create function tao_pos.apply(p_owner text, p_command jsonb) returns void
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
          per_piece = excluded.per_piece, per_set = excluded.per_set;

    when 'adjust' then
      v_id := (p_command->>'id')::uuid;
      if exists (select 1 from tao_pos.movements where owner_id = v_owner and id = v_id) then return; end if;
      v_item := p_command->>'itemId';
      v_delta := (p_command->>'delta')::numeric;
      update tao_pos.stock set balance = balance + v_delta where owner_id = v_owner and id = v_item and balance + v_delta >= 0;
      if not found then raise exception 'จำนวนสต็อกไม่เพียงพอ'; end if;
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
      for v_stock in select * from tao_pos.stock where owner_id = v_owner loop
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

revoke all on all tables in schema tao_pos from public;
revoke execute on all functions in schema tao_pos from public;

commit;
