-- Migration 021: Tạo sẵn 5 camera chuẩn POC SASCO (chờ người dùng điền IP & Port sau)
-- Căn cứ yêu cầu: Tạo sẵn 5 camera, chỉ cần cấu hình IP và Port

DO $$
DECLARE
  w RECORD;
  cam_gate_id uuid;
BEGIN
  FOR w IN SELECT id, code, name FROM sasco.warehouses LOOP
    -- Xóa các camera cũ nếu có để tạo mới chuẩn 5 camera
    DELETE FROM sasco.gate_cameras WHERE warehouse_id = w.id;
    DELETE FROM sasco.cameras WHERE warehouse_id = w.id;

    -- 1. Camera Cổng chính (Lối ra / vào)
    INSERT INTO sasco.cameras (
      id, warehouse_id, code, name, location_type, location_name,
      ip_address, port, rtsp_path, stream_type, stream_url, playback_support, sort_order
    ) VALUES (
      gen_random_uuid(), w.id, 'CAM-01-' || w.code, 'Camera Cổng chính (Lối ra / vào)', 'gate', 'Cổng chính - Lối ra cửa hàng',
      NULL, 554, '', 'unconfigured', '', false, 1
    );

    -- 2. Camera Quầy thu ngân
    INSERT INTO sasco.cameras (
      id, warehouse_id, code, name, location_type, location_name,
      ip_address, port, rtsp_path, stream_type, stream_url, playback_support, sort_order
    ) VALUES (
      gen_random_uuid(), w.id, 'CAM-02-' || w.code, 'Camera Quầy thu ngân (POS)', 'cashier', 'Quầy thu ngân / POS 01',
      NULL, 554, '', 'unconfigured', '', false, 2
    );

    -- 3. Camera Quầy giao dịch
    INSERT INTO sasco.cameras (
      id, warehouse_id, code, name, location_type, location_name,
      ip_address, port, rtsp_path, stream_type, stream_url, playback_support, sort_order
    ) VALUES (
      gen_random_uuid(), w.id, 'CAM-03-' || w.code, 'Camera Quầy giao dịch', 'transaction', 'Quầy giao dịch & thanh toán',
      NULL, 554, '', 'unconfigured', '', false, 3
    );

    -- 4. Camera Kệ hàng trưng bày
    INSERT INTO sasco.cameras (
      id, warehouse_id, code, name, location_type, location_name,
      ip_address, port, rtsp_path, stream_type, stream_url, playback_support, sort_order
    ) VALUES (
      gen_random_uuid(), w.id, 'CAM-04-' || w.code, 'Camera Kệ hàng trưng bày', 'shelf', 'Khu vực kệ hàng trưng bày',
      NULL, 554, '', 'unconfigured', '', false, 4
    );

    -- 5. Camera Cổng phụ / Kho hàng
    INSERT INTO sasco.cameras (
      id, warehouse_id, code, name, location_type, location_name,
      ip_address, port, rtsp_path, stream_type, stream_url, playback_support, sort_order
    ) VALUES (
      gen_random_uuid(), w.id, 'CAM-05-' || w.code, 'Camera Cổng phụ / Kho hàng', 'gate', 'Cổng phụ / Lối kiểm soát nội bộ',
      NULL, 554, '', 'unconfigured', '', false, 5
    );

    -- Liên kết Camera Cổng chính với Cổng kiểm soát RFID
    SELECT id INTO cam_gate_id FROM sasco.cameras WHERE code = 'CAM-01-' || w.code;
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
