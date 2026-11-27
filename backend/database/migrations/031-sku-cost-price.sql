-- Thêm cột giá nhập vào bảng SKU
ALTER TABLE sasco.skus ADD COLUMN cost_price numeric(15,0) CHECK (cost_price IS NULL OR cost_price >= 0);
COMMENT ON COLUMN sasco.skus.cost_price IS 'Giá nhập (giá vốn) VND của SKU (NULL = chưa cấu hình)';

-- Cập nhật giá nhập ban đầu cho các SKU hiện có
UPDATE sasco.skus SET cost_price = 180000 WHERE code = 'AO-THUN';
UPDATE sasco.skus SET cost_price = 200000 WHERE code = 'GIAY-CAO-GOT-NU-THOI-TRANG';
UPDATE sasco.skus SET cost_price = 220000 WHERE code = 'MC1';
UPDATE sasco.skus SET cost_price = 210000 WHERE code = 'MINH-THU-KHONG_DAU';
UPDATE sasco.skus SET cost_price = 140000 WHERE code = 'SKU-CASHEW';
UPDATE sasco.skus SET cost_price = 85000 WHERE code = 'SKU-COFFEE';
UPDATE sasco.skus SET cost_price = 180000 WHERE code = 'SKU-FERRERO';
UPDATE sasco.skus SET cost_price = 130000 WHERE code = 'SKU-MERCI';
UPDATE sasco.skus SET cost_price = 25000 WHERE code = 'SKU-XYLITOL';

