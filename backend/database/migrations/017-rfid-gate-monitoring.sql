-- Chức năng Giám sát cổng ra RFID (KB5, KB6 POC SASCO)
-- Lưu trữ nhật ký và cảnh báo khi thẻ RFID đi qua cổng kiểm soát an ninh cửa hàng

CREATE TABLE IF NOT EXISTS sasco.rfid_gate_alerts (
  id uuid PRIMARY KEY,
  warehouse_id uuid NOT NULL REFERENCES sasco.warehouses(id),
  gate_name varchar(100) NOT NULL CHECK (btrim(gate_name) <> ''),
  epc varchar(64) NOT NULL CHECK (epc = upper(btrim(epc)) AND epc <> ''),
  tag_id uuid REFERENCES sasco.rfid_tags(id),
  sku_id uuid REFERENCES sasco.skus(id),
  status varchar(30) NOT NULL CHECK (status IN ('unpaid', 'paid', 'other_store', 'unknown', 'unverified')),
  alert_level varchar(20) NOT NULL CHECK (alert_level IN ('warning', 'info', 'normal')),
  read_count integer NOT NULL DEFAULT 1 CHECK (read_count >= 1),
  first_read_at timestamptz NOT NULL DEFAULT now(),
  last_read_at timestamptz NOT NULL DEFAULT now(),
  resolution_status varchar(20) NOT NULL DEFAULT 'open' CHECK (resolution_status IN ('open', 'acknowledged', 'resolved')),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES sasco.users(id),
  resolution_action varchar(50) CHECK (resolution_action IS NULL OR resolution_action IN ('recovered', 'paid_after', 'faulty_tag', 'near_shelf', 'suspected_loss')),
  resolution_note varchar(1000) NOT NULL DEFAULT '',
  raw_frame varchar(255),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  CHECK ((resolution_status IN ('acknowledged', 'resolved')) = (resolved_at IS NOT NULL AND resolved_by IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_rfid_gate_alerts_store_status ON sasco.rfid_gate_alerts(warehouse_id, resolution_status, last_read_at DESC);
CREATE INDEX IF NOT EXISTS idx_rfid_gate_alerts_epc ON sasco.rfid_gate_alerts(epc);
CREATE INDEX IF NOT EXISTS idx_rfid_gate_alerts_last_read ON sasco.rfid_gate_alerts(last_read_at DESC);
