-- POS bán hàng miễn thuế: đơn hàng, dòng hàng, liên kết EPC, lịch sử thanh toán.

-- Bảng đơn hàng POS
CREATE TABLE sasco.sales_orders (
  id uuid PRIMARY KEY,
  code varchar(30) NOT NULL UNIQUE,  -- VD: SO-20261118-0001
  warehouse_id uuid NOT NULL REFERENCES sasco.warehouses(id),
  cashier_id uuid NOT NULL REFERENCES sasco.users(id),
  status varchar(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','pending_payment','paid','cancelled')),
  currency varchar(3) NOT NULL DEFAULT 'VND',
  total_amount numeric(15,0) NOT NULL DEFAULT 0,
  paid_at timestamptz,
  -- Thông tin khách (tối thiểu cần cho nghiệp vụ)
  passenger_name varchar(200),
  passport_number varchar(50),
  passport_expiry date,
  nationality varchar(100),
  date_of_birth date,
  passenger_type varchar(20) CHECK (passenger_type IN ('departure','transit','arrival')),
  -- Thông tin chuyến bay
  flight_number varchar(20),
  flight_destination varchar(100),
  -- Liên kết source event (sau khi thanh toán thành công)
  source_event_id uuid REFERENCES sasco.inventory_source_events(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id)
);
CREATE INDEX sales_orders_warehouse ON sasco.sales_orders(warehouse_id, created_at DESC);
CREATE INDEX sales_orders_cashier ON sasco.sales_orders(cashier_id, created_at DESC);
CREATE INDEX sales_orders_status ON sasco.sales_orders(status) WHERE status NOT IN ('paid','cancelled');

-- Dòng hàng
CREATE TABLE sasco.sales_order_lines (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES sasco.sales_orders(id) ON DELETE CASCADE,
  sku_id uuid NOT NULL REFERENCES sasco.skus(id),
  sku_code varchar(50) NOT NULL,  -- snapshot tại thời điểm bán
  sku_name varchar(250) NOT NULL, -- snapshot
  unit varchar(50),               -- snapshot
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(15,0) NOT NULL CHECK (unit_price > 0),  -- snapshot giá
  line_total numeric(15,0) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id)
);
CREATE INDEX sales_order_lines_order ON sasco.sales_order_lines(order_id);

-- Liên kết EPC với dòng hàng
CREATE TABLE sasco.sales_order_line_tags (
  line_id uuid NOT NULL REFERENCES sasco.sales_order_lines(id) ON DELETE CASCADE,
  tag_id uuid NOT NULL REFERENCES sasco.rfid_tags(id),
  epc varchar(50) NOT NULL,
  PRIMARY KEY (line_id, tag_id)
);
CREATE INDEX sales_order_line_tags_tag ON sasco.sales_order_line_tags(tag_id);

-- Lịch sử các lần thử thanh toán
CREATE TABLE sasco.sales_payment_attempts (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES sasco.sales_orders(id) ON DELETE CASCADE,
  method varchar(20) NOT NULL CHECK (method IN ('qr','card')),
  amount numeric(15,0) NOT NULL,
  status varchar(20) NOT NULL CHECK (status IN ('pending','success','failed','cancelled')),
  reference_code varchar(100),  -- mã tham chiếu giả lập
  failure_reason varchar(200),
  attempted_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id)
);
CREATE INDEX sales_payment_attempts_order ON sasco.sales_payment_attempts(order_id, attempted_at DESC);

-- ───────────── Tự cập nhật updated_at ─────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sales_orders', 'sales_order_lines', 'sales_payment_attempts']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON sasco.%I', t || '_touch', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON sasco.%I FOR EACH ROW EXECUTE FUNCTION sasco.touch_updated_at()', t || '_touch', t);
  END LOOP;
END $$;
