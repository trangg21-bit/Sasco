-- Migration 018: Quản lý Camera giám sát & Liên kết Cổng ra RFID (POC SASCO)
-- Căn cứ: Tài liệu SASCO_POC giải pháp RFID.xlsx (Phạm vi POC C25, DS thiết bị POC dòng 23-29, KB5, KB6)

CREATE TABLE IF NOT EXISTS sasco.cameras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id uuid NOT NULL REFERENCES sasco.warehouses(id),
  code varchar(50) NOT NULL UNIQUE CHECK (btrim(code) <> ''),
  name varchar(100) NOT NULL CHECK (btrim(name) <> ''),
  location_type varchar(30) NOT NULL CHECK (location_type IN ('cashier', 'transaction', 'shelf', 'gate', 'other')),
  location_name varchar(100) NOT NULL CHECK (btrim(location_name) <> ''),
  stream_type varchar(20) NOT NULL DEFAULT 'unconfigured' CHECK (stream_type IN ('webrtc', 'hls', 'sample', 'unconfigured')),
  stream_url varchar(500) NOT NULL DEFAULT '',
  playback_support boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cameras_warehouse ON sasco.cameras(warehouse_id, is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_cameras_location ON sasco.cameras(location_type);

-- Bảng ánh xạ Camera với Cổng giám sát RFID
CREATE TABLE IF NOT EXISTS sasco.gate_cameras (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id uuid NOT NULL REFERENCES sasco.warehouses(id),
  gate_name varchar(100) NOT NULL CHECK (btrim(gate_name) <> ''),
  camera_id uuid NOT NULL REFERENCES sasco.cameras(id) ON DELETE CASCADE,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_gate_cameras UNIQUE (warehouse_id, gate_name, camera_id)
);

CREATE INDEX IF NOT EXISTS idx_gate_cameras_lookup ON sasco.gate_cameras(warehouse_id, gate_name, is_default);

-- Mở rộng bảng cảnh báo cổng để liên kết camera và mốc thời gian xem lại (playback)
ALTER TABLE sasco.rfid_gate_alerts ADD COLUMN IF NOT EXISTS camera_id uuid REFERENCES sasco.cameras(id);
ALTER TABLE sasco.rfid_gate_alerts ADD COLUMN IF NOT EXISTS playback_start_at timestamptz;
ALTER TABLE sasco.rfid_gate_alerts ADD COLUMN IF NOT EXISTS playback_end_at timestamptz;
ALTER TABLE sasco.rfid_gate_alerts ADD COLUMN IF NOT EXISTS playback_ref varchar(255);
ALTER TABLE sasco.rfid_gate_alerts ADD COLUMN IF NOT EXISTS snapshot_url varchar(500);

-- Khởi tạo sẵn 4 camera chuẩn POC SASCO cho các cửa hàng/kho hiện có
DO $$
DECLARE
  w RECORD;
  cam_gate_id uuid;
BEGIN
  FOR w IN SELECT id, code, name FROM sasco.warehouses LOOP
    -- 1. Camera Thu ngân
    INSERT INTO sasco.cameras (id, warehouse_id, code, name, location_type, location_name, stream_type, stream_url, playback_support, sort_order)
    VALUES (
      gen_random_uuid(), w.id, 'CAM-CASHIER-' || w.code, 'Camera giám sát thu ngân', 'cashier', 'Quầy thu ngân / POS', 'unconfigured', '', false, 1
    ) ON CONFLICT (code) DO NOTHING;

    -- 2. Camera Giao dịch (có ghi âm)
    INSERT INTO sasco.cameras (id, warehouse_id, code, name, location_type, location_name, stream_type, stream_url, playback_support, sort_order)
    VALUES (
      gen_random_uuid(), w.id, 'CAM-TRANS-' || w.code, 'Camera giám sát giao dịch (ghi âm)', 'transaction', 'Quầy giao dịch & thanh toán', 'unconfigured', '', false, 2
    ) ON CONFLICT (code) DO NOTHING;

    -- 3. Camera Kệ hàng
    INSERT INTO sasco.cameras (id, warehouse_id, code, name, location_type, location_name, stream_type, stream_url, playback_support, sort_order)
    VALUES (
      gen_random_uuid(), w.id, 'CAM-SHELF-' || w.code, 'Camera giám sát khu vực trưng bày / kệ hàng', 'shelf', 'Khu vực kệ hàng trưng bày', 'unconfigured', '', false, 3
    ) ON CONFLICT (code) DO NOTHING;

    -- 4. Camera Cổng vào / lối ra
    INSERT INTO sasco.cameras (id, warehouse_id, code, name, location_type, location_name, stream_type, stream_url, playback_support, sort_order)
    VALUES (
      gen_random_uuid(), w.id, 'CAM-GATE-' || w.code, 'Camera giám sát cổng vào và lối ra', 'gate', 'Cổng chính - Lối ra cửa hàng', 'unconfigured', '', false, 4
    ) ON CONFLICT (code) DO NOTHING;

    -- Lấy camera cổng vừa tạo để gắn mặc định với Cổng chính
    SELECT id INTO cam_gate_id FROM sasco.cameras WHERE code = 'CAM-GATE-' || w.code;

    IF cam_gate_id IS NOT NULL THEN
      INSERT INTO sasco.gate_cameras (warehouse_id, gate_name, camera_id, is_default)
      VALUES (w.id, 'Cổng chính - Cửa hàng T2', cam_gate_id, true)
      ON CONFLICT (warehouse_id, gate_name, camera_id) DO NOTHING;

      INSERT INTO sasco.gate_cameras (warehouse_id, gate_name, camera_id, is_default)
      VALUES (w.id, 'Cổng chính', cam_gate_id, true)
      ON CONFLICT (warehouse_id, gate_name, camera_id) DO NOTHING;
    END IF;
  END LOOP;
END $$;
