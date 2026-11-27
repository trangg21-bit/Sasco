-- Thêm cột giá bán vào SKU để POS đọc tại thời điểm tạo đơn.
ALTER TABLE sasco.skus ADD COLUMN price numeric(15,0) CHECK (price IS NULL OR price > 0);
COMMENT ON COLUMN sasco.skus.price IS 'Giá bán VND tại thời điểm bán (NULL = chưa cấu hình, POS từ chối bán)';
