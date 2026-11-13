-- Sản phẩm và SKU. Một sản phẩm có các đặc tính (vd. Size: S, M; Màu: Đỏ, Xanh), mỗi tổ hợp giá trị là một SKU.
-- Mọi bảng có audit; sản phẩm và SKU xóa mềm. SKU là mốc để RFID, phiếu nhập và tồn kho tham chiếu.

CREATE TABLE IF NOT EXISTS sasco.products (
  id uuid PRIMARY KEY,
  code varchar(30) NOT NULL,
  name varchar(150) NOT NULL,
  unit varchar(30) NOT NULL,
  description varchar(500) NOT NULL DEFAULT '',
  -- [{ "name": "Size", "values": ["S", "M"] }, ...]
  attributes jsonb NOT NULL DEFAULT '[]',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES sasco.users(id),
  CHECK ((deleted_at IS NULL) = (deleted_by IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS products_code_unique ON sasco.products (lower(code)) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS sasco.skus (
  id uuid PRIMARY KEY,
  product_id uuid NOT NULL REFERENCES sasco.products(id),
  code varchar(80) NOT NULL,
  name varchar(250) NOT NULL,
  -- Tổ hợp giá trị của SKU này: { "Size": "S", "Màu": "Đỏ" }
  attributes jsonb NOT NULL DEFAULT '{}',
  barcode varchar(50),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES sasco.users(id),
  CHECK ((deleted_at IS NULL) = (deleted_by IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS skus_code_unique ON sasco.skus (lower(code)) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS skus_barcode_unique ON sasco.skus (barcode) WHERE barcode IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS skus_product ON sasco.skus (product_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['products', 'skus']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON sasco.%I', t || '_touch', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON sasco.%I FOR EACH ROW EXECUTE FUNCTION sasco.touch_updated_at()', t || '_touch', t);
  END LOOP;
END $$;

-- Nối các bảng đã có `sku_id` vào SKU. NOT VALID: chỉ kiểm tra dòng mới ghi, dữ liệu cũ (nếu có) không bị chặn.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('rfid_tags', 'rfid_tags_sku_fk'),
    ('receipt_lines', 'receipt_lines_sku_fk'),
    ('inventory_balances', 'inventory_balances_sku_fk'),
    ('inventory_movements', 'inventory_movements_sku_fk')
  ) AS v(tbl, fk)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = r.fk) THEN
      EXECUTE format('ALTER TABLE sasco.%I ADD CONSTRAINT %I FOREIGN KEY (sku_id) REFERENCES sasco.skus(id) NOT VALID', r.tbl, r.fk);
    END IF;
  END LOOP;
END $$;
