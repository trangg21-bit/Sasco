-- Bảng liên kết cấu hình đơn vị tính được phép theo nhóm hàng hóa
CREATE TABLE IF NOT EXISTS sasco.product_group_units (
  product_group_id uuid NOT NULL REFERENCES sasco.product_groups(id) ON DELETE CASCADE,
  unit_id uuid NOT NULL REFERENCES sasco.units(id) ON DELETE CASCADE,
  PRIMARY KEY (product_group_id, unit_id)
);

CREATE INDEX IF NOT EXISTS product_group_units_unit ON sasco.product_group_units (unit_id);

-- Cấu hình mặc định cho các nhóm hàng hóa hiện có
-- Rượu (CM): Tính chai (CHAI)
INSERT INTO sasco.product_group_units (product_group_id, unit_id)
SELECT g.id, u.id FROM sasco.product_groups g, sasco.units u
WHERE g.code = 'CM' AND u.code = 'CHAI'
ON CONFLICT DO NOTHING;

-- Bánh Kẹo & Socola (BK): Hộp (HOP), Hũ (HU)
INSERT INTO sasco.product_group_units (product_group_id, unit_id)
SELECT g.id, u.id FROM sasco.product_groups g, sasco.units u
WHERE g.code = 'BK' AND u.code IN ('HOP', 'HU')
ON CONFLICT DO NOTHING;

-- Đặc Sản Việt Nam (DS): Lon (LON), Hộp (HOP), Hũ (HU)
INSERT INTO sasco.product_group_units (product_group_id, unit_id)
SELECT g.id, u.id FROM sasco.product_groups g, sasco.units u
WHERE g.code = 'DS' AND u.code IN ('LON', 'HOP', 'HU')
ON CONFLICT DO NOTHING;
