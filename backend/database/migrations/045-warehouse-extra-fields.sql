-- Bổ sung các trường thông tin chi tiết cho Kho / Cửa hàng (Sân bay, Nhà ga, Mã hải quan, Sức chứa, Giờ hoạt động, Người phụ trách, SĐT, Email, Mô tả).
ALTER TABLE sasco.warehouses
  ADD COLUMN IF NOT EXISTS airport varchar(150) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS terminal varchar(150) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS customs_code varchar(50) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS capacity varchar(100) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS operating_hours varchar(100) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS manager_id uuid REFERENCES sasco.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS phone varchar(30) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS email varchar(255) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS description varchar(1000) NOT NULL DEFAULT '';
