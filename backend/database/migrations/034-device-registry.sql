-- Migration 034: Quản lý danh mục thiết bị ngoại vi động (Dynamic Device Registry)

CREATE TABLE IF NOT EXISTS sasco.devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(50) NOT NULL UNIQUE CHECK (btrim(code) <> ''),
  name varchar(150) NOT NULL CHECK (btrim(name) <> ''),
  type varchar(50) NOT NULL CHECK (type IN (
    'rfid_desktop',
    'rfid_gate',
    'passport_reader',
    'barcode_scanner',
    'thermal_printer',
    'electronic_scale',
    'pos_edc',
    'network_camera',
    'other'
  )),
  connection_type varchar(30) NOT NULL CHECK (connection_type IN (
    'serial',
    'usb_hid',
    'local_agent',
    'network_ip',
    'bluetooth'
  )),
  warehouse_id uuid REFERENCES sasco.warehouses(id) ON DELETE SET NULL,
  location_name varchar(150) NOT NULL DEFAULT '',
  config jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(config) = 'object'),
  is_active boolean NOT NULL DEFAULT true,
  description varchar(500) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_devices_warehouse ON sasco.devices(warehouse_id, is_active);
CREATE INDEX IF NOT EXISTS idx_devices_type ON sasco.devices(type, is_active);

-- Seed các thiết bị chuẩn ban đầu của hệ thống
DO $$
DECLARE
  w_id uuid;
BEGIN
  SELECT id INTO w_id FROM sasco.warehouses LIMIT 1;

  INSERT INTO sasco.devices (code, name, type, connection_type, warehouse_id, location_name, config, description)
  VALUES
    (
      'DEV-RFID-01',
      'Đầu đọc RFID tại bàn (Echonix)',
      'rfid_desktop',
      'serial',
      w_id,
      'Quầy bán hàng POS',
      '{"baudRate": 115200, "driver": "echonix", "protocol": "web_serial", "autoScan": true}'::jsonb,
      'Đầu đọc UHF bàn quét mã RFID sản phẩm quẹt qua quầy thu ngân'
    ),
    (
      'DEV-GATE-01',
      'Cổng an ninh RFID (Carina Gate)',
      'rfid_gate',
      'serial',
      w_id,
      'Cửa ra vào kiểm soát',
      '{"baudRate": 9600, "driver": "carina", "protocol": "web_serial", "gateName": "Cổng chính - Cửa hàng T2"}'::jsonb,
      'Hệ thống cổng kiểm soát an ninh tự động phát hiện hàng chưa thanh toán'
    ),
    (
      'DEV-PASSPORT-01',
      'Máy đọc hộ chiếu SASCO Passport',
      'passport_reader',
      'local_agent',
      w_id,
      'Quầy thủ tục xuất cảnh',
      '{"endpoint": "http://127.0.0.1:18765", "protocol": "sasco-passport://start", "version": "2"}'::jsonb,
      'Đọc thông tin hộ chiếu và thẻ căn cước công dân qua máy quét OCR'
    ),
    (
      'DEV-SCANNER-01',
      'Máy quét mã vạch & Boarding Pass',
      'barcode_scanner',
      'usb_hid',
      w_id,
      'Quầy thu ngân',
      '{"mode": "keyboard_wedge", "cameraSupport": true, "formats": ["PDF417", "QR", "CODE128"]}'::jsonb,
      'Máy quét mã 1D/2D cầm tay và Camera quét vé máy bay PDF417'
    )
  ON CONFLICT (code) DO NOTHING;
END $$;

