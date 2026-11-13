-- Nguồn biến động EPC phục vụ tái lập snapshot giữa các lần bàn giao.
-- Không thay đổi migration 007 đã áp dụng.
ALTER TABLE sasco.inventory_movements ADD COLUMN effective_at timestamptz;
UPDATE sasco.inventory_movements SET effective_at = created_at;
ALTER TABLE sasco.inventory_movements ALTER COLUMN effective_at SET NOT NULL;
ALTER TABLE sasco.inventory_movements ALTER COLUMN effective_at SET DEFAULT now();
CREATE INDEX inventory_movements_effective ON sasco.inventory_movements(warehouse_id, effective_at);

CREATE TABLE sasco.inventory_source_events (
  id uuid PRIMARY KEY,
  warehouse_id uuid NOT NULL REFERENCES sasco.warehouses(id),
  area_id uuid,
  source_system varchar(50) NOT NULL,
  source_id varchar(100) NOT NULL,
  bucket varchar(20) NOT NULL CHECK (bucket IN ('receipt', 'return', 'sale', 'issue')),
  document_code varchar(100) NOT NULL,
  effective_at timestamptz NOT NULL,
  counter_code varchar(100),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  UNIQUE (source_system, source_id),
  FOREIGN KEY (warehouse_id,area_id) REFERENCES sasco.warehouse_areas(warehouse_id,id)
);
CREATE TABLE sasco.inventory_movement_tag_links (
  movement_id uuid NOT NULL REFERENCES sasco.inventory_movements(id),
  tag_id uuid NOT NULL REFERENCES sasco.rfid_tags(id),
  PRIMARY KEY (movement_id, tag_id)
);
CREATE INDEX inventory_movement_tag_links_tag ON sasco.inventory_movement_tag_links(tag_id);
CREATE TRIGGER inventory_source_events_touch BEFORE UPDATE ON sasco.inventory_source_events
  FOR EACH ROW EXECUTE FUNCTION sasco.touch_updated_at();

UPDATE sasco.groups SET permissions = ARRAY(
  SELECT DISTINCT p FROM unnest(permissions || ARRAY[
    'audits.read','audits.write','audits.close','audits.approve','audits.integrate'
  ]) p ORDER BY p
) WHERE system;
