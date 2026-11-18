-- Migration 020: Thêm thông số cấu hình IP Camera (IP address, Port, RTSP path)
-- Phục vụ cấu hình camera theo địa chỉ IP trực tiếp

ALTER TABLE sasco.cameras ADD COLUMN IF NOT EXISTS ip_address varchar(100);
ALTER TABLE sasco.cameras ADD COLUMN IF NOT EXISTS port integer DEFAULT 554;
ALTER TABLE sasco.cameras ADD COLUMN IF NOT EXISTS rtsp_path varchar(255) DEFAULT '';
