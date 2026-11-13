-- Danh mục: loại hàng hóa, nhóm hàng hóa (thuộc một loại), đơn vị tính. Sản phẩm tham chiếu các danh mục này.
-- Mọi bảng có audit và xóa mềm. Mã duy nhất (không phân biệt hoa thường) trong số bản ghi chưa xóa.

CREATE TABLE IF NOT EXISTS sasco.product_types (
  id uuid PRIMARY KEY,
  code varchar(30) NOT NULL,
  name varchar(150) NOT NULL,
  description varchar(500) NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES sasco.users(id),
  CHECK ((deleted_at IS NULL) = (deleted_by IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS product_types_code_unique ON sasco.product_types (lower(code)) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS sasco.product_groups (
  id uuid PRIMARY KEY,
  product_type_id uuid NOT NULL REFERENCES sasco.product_types(id),
  code varchar(30) NOT NULL,
  name varchar(150) NOT NULL,
  description varchar(500) NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES sasco.users(id),
  CHECK ((deleted_at IS NULL) = (deleted_by IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS product_groups_code_unique ON sasco.product_groups (lower(code)) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS product_groups_type ON sasco.product_groups (product_type_id);

CREATE TABLE IF NOT EXISTS sasco.units (
  id uuid PRIMARY KEY,
  code varchar(30) NOT NULL,
  name varchar(50) NOT NULL,
  symbol varchar(10),
  description varchar(500) NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  deleted_at timestamptz,
  deleted_by uuid REFERENCES sasco.users(id),
  CHECK ((deleted_at IS NULL) = (deleted_by IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS units_code_unique ON sasco.units (lower(code)) WHERE deleted_at IS NULL;

-- Sản phẩm tham chiếu danh mục. Cột để trống với sản phẩm tạo trước khi có danh mục; sản phẩm mới bắt buộc chọn (kiểm tra ở ứng dụng).
ALTER TABLE sasco.products
  ADD COLUMN IF NOT EXISTS product_type_id uuid REFERENCES sasco.product_types(id),
  ADD COLUMN IF NOT EXISTS product_group_id uuid REFERENCES sasco.product_groups(id),
  ADD COLUMN IF NOT EXISTS unit_id uuid REFERENCES sasco.units(id);
CREATE INDEX IF NOT EXISTS products_type ON sasco.products (product_type_id);
CREATE INDEX IF NOT EXISTS products_group ON sasco.products (product_group_id);
CREATE INDEX IF NOT EXISTS products_unit ON sasco.products (unit_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['product_types', 'product_groups', 'units']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON sasco.%I', t || '_touch', t);
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON sasco.%I FOR EACH ROW EXECUTE FUNCTION sasco.touch_updated_at()', t || '_touch', t);
  END LOOP;
END $$;
