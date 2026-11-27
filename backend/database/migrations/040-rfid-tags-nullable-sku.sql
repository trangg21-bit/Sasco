-- Cho phép tạo / khai báo thẻ RFID độc lập (thẻ trắng chưa gán SKU).
-- Thẻ sẽ được gán SKU sau qua màn hình Gán mã RFID hoặc khi nhập kho.
ALTER TABLE sasco.rfid_tags ALTER COLUMN sku_id DROP NOT NULL;
