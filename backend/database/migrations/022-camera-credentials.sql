-- Migration 022: Bổ sung tài khoản xác thực Camera (Username & Password)
-- Phục vụ kết nối luồng RTSP / HTTP có bảo mật

ALTER TABLE sasco.cameras ADD COLUMN IF NOT EXISTS username varchar(100);
ALTER TABLE sasco.cameras ADD COLUMN IF NOT EXISTS password varchar(255);
