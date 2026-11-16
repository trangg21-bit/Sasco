-- Tồn tối thiểu của SKU (áp cho mọi kho), dùng cho cảnh báo "sắp hết hàng" ở màn hình tổng quan. 0 = không đặt ngưỡng.
ALTER TABLE sasco.skus ADD COLUMN IF NOT EXISTS min_stock integer NOT NULL DEFAULT 0 CHECK (min_stock >= 0);
