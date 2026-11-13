-- RFID, cấu hình tem, phiếu nhập, tồn kho. Thiết kế: docs/co-so-du-lieu.md
-- Mọi bảng có audit: created_at/by, updated_at/by (+ deleted_at/by với bảng xóa mềm).
-- sku_id chưa có khóa ngoại vì bảng SKU (Toàn) chưa tồn tại: thêm FK bằng migration riêng khi có bảng đó.

CREATE OR REPLACE FUNCTION sasco.touch_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ───────────── Mẫu tem (chức năng 10) ─────────────
CREATE TABLE IF NOT EXISTS sasco.label_templates (
  id uuid PRIMARY KEY,
  code varchar(30) NOT NULL,
  name varchar(150) NOT NULL,
  description varchar(500) NOT NULL DEFAULT '',
  width_mm numeric(6,1) NOT NULL CHECK (width_mm > 0),
  height_mm numeric(6,1) NOT NULL CHECK (height_mm > 0),
  layout jsonb NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES sasco.users(id),
  CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  CHECK (NOT (is_default AND (NOT active OR deleted_at IS NOT NULL)))
);
CREATE UNIQUE INDEX IF NOT EXISTS label_templates_code_unique ON sasco.label_templates (lower(code)) WHERE deleted_at IS NULL;
-- Tối đa một mẫu mặc định
CREATE UNIQUE INDEX IF NOT EXISTS label_templates_single_default ON sasco.label_templates ((true)) WHERE is_default AND deleted_at IS NULL;

-- ───────────── Phiếu nhập (chức năng 11) ─────────────
CREATE TABLE IF NOT EXISTS sasco.receipts (
  id uuid PRIMARY KEY,
  code varchar(30) NOT NULL,
  warehouse_id uuid NOT NULL REFERENCES sasco.warehouses(id),
  supplier_name varchar(150) NOT NULL,
  receipt_date date NOT NULL,
  invoice_no varchar(50),
  note varchar(500) NOT NULL DEFAULT '',
  status varchar(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'completed', 'cancelled')),
  total_quantity integer NOT NULL DEFAULT 0 CHECK (total_quantity >= 0),
  total_amount numeric(15,0) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  completed_at timestamptz,
  completed_by uuid REFERENCES sasco.users(id),
  cancelled_at timestamptz,
  cancelled_by uuid REFERENCES sasco.users(id),
  cancel_reason varchar(500),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES sasco.users(id),
  CHECK (status <> 'completed' OR (completed_at IS NOT NULL AND completed_by IS NOT NULL)),
  CHECK (status <> 'cancelled' OR (cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL AND cancel_reason IS NOT NULL)),
  CHECK ((deleted_at IS NULL) = (deleted_by IS NULL)),
  -- Chỉ phiếu nháp được xóa mềm
  CHECK (deleted_at IS NULL OR status = 'draft')
);
CREATE UNIQUE INDEX IF NOT EXISTS receipts_code_unique ON sasco.receipts (lower(code)) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS receipts_warehouse_status ON sasco.receipts (warehouse_id, status);
CREATE INDEX IF NOT EXISTS receipts_date ON sasco.receipts (receipt_date);
CREATE INDEX IF NOT EXISTS receipts_created_by ON sasco.receipts (created_by);

CREATE TABLE IF NOT EXISTS sasco.receipt_lines (
  id uuid PRIMARY KEY,
  receipt_id uuid NOT NULL REFERENCES sasco.receipts(id) ON DELETE CASCADE,
  line_no integer NOT NULL CHECK (line_no > 0),
  sku_id uuid NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_cost numeric(15,0) CHECK (unit_cost >= 0),
  line_amount numeric(15,0) CHECK (line_amount >= 0),
  lot_no varchar(50),
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  UNIQUE (receipt_id, sku_id),
  UNIQUE (receipt_id, line_no)
);

-- Bộ đếm sinh mã chứng từ (vd PN + 2611 → PN-2611-0001)
CREATE TABLE IF NOT EXISTS sasco.document_sequences (
  prefix varchar(20) NOT NULL,
  period varchar(6) NOT NULL,
  last_number integer NOT NULL DEFAULT 0 CHECK (last_number >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  PRIMARY KEY (prefix, period)
);

-- ───────────── RFID (chức năng 9) ─────────────
CREATE TABLE IF NOT EXISTS sasco.rfid_tags (
  id uuid PRIMARY KEY,
  epc varchar(64) NOT NULL UNIQUE,
  sku_id uuid NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'in_stock', 'sold', 'lost', 'void')),
  warehouse_id uuid REFERENCES sasco.warehouses(id),
  receipt_line_id uuid REFERENCES sasco.receipt_lines(id),
  label_template_id uuid REFERENCES sasco.label_templates(id),
  stocked_at timestamptz,
  void_reason varchar(500),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  -- Chỉ RFID trong kho mới có kho hiện tại
  CHECK ((status = 'in_stock') = (warehouse_id IS NOT NULL)),
  CHECK (status <> 'void' OR void_reason IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS rfid_tags_sku ON sasco.rfid_tags (sku_id);
CREATE INDEX IF NOT EXISTS rfid_tags_warehouse_status ON sasco.rfid_tags (warehouse_id, status);
CREATE INDEX IF NOT EXISTS rfid_tags_receipt_line ON sasco.rfid_tags (receipt_line_id);
CREATE INDEX IF NOT EXISTS rfid_tags_label_template ON sasco.rfid_tags (label_template_id);

-- ───────────── Tồn kho (chức năng 12) ─────────────
CREATE TABLE IF NOT EXISTS sasco.inventory_balances (
  warehouse_id uuid NOT NULL REFERENCES sasco.warehouses(id),
  sku_id uuid NOT NULL,
  quantity integer NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  last_movement_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  PRIMARY KEY (warehouse_id, sku_id)
);

-- Chỉ thêm, không sửa/xóa. Tồn = tổng quantity_change theo (kho, SKU)
CREATE TABLE IF NOT EXISTS sasco.inventory_movements (
  id uuid PRIMARY KEY,
  warehouse_id uuid NOT NULL REFERENCES sasco.warehouses(id),
  sku_id uuid NOT NULL,
  type varchar(20) NOT NULL CHECK (type IN ('receipt', 'issue', 'transfer', 'adjust')),
  quantity_change integer NOT NULL CHECK (quantity_change <> 0),
  quantity_after integer NOT NULL CHECK (quantity_after >= 0),
  ref_type varchar(30) NOT NULL,
  ref_id uuid NOT NULL,
  note varchar(500),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id)
);
CREATE INDEX IF NOT EXISTS inventory_movements_stock ON sasco.inventory_movements (warehouse_id, sku_id, created_at);
CREATE INDEX IF NOT EXISTS inventory_movements_ref ON sasco.inventory_movements (ref_type, ref_id);

-- ───────────── Tự cập nhật updated_at ─────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['label_templates', 'receipts', 'receipt_lines', 'document_sequences', 'rfid_tags', 'inventory_balances', 'inventory_movements']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON sasco.%I', t || '_touch', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON sasco.%I FOR EACH ROW EXECUTE FUNCTION sasco.touch_updated_at()', t || '_touch', t);
  END LOOP;
END $$;
