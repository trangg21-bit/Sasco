-- Migration 019: Xóa dữ liệu mẫu tự sinh của Camera
-- Theo yêu cầu: Mặc định chưa có camera nào, người dùng thêm vào cơ sở dữ liệu mới có

DELETE FROM sasco.gate_cameras;
UPDATE sasco.rfid_gate_alerts SET camera_id = NULL;
DELETE FROM sasco.cameras;
