ALTER TABLE sasco.products
  ADD COLUMN customs_code varchar(100) NOT NULL DEFAULT '';

COMMENT ON COLUMN sasco.products.customs_code IS 'Mã hải quan của sản phẩm; lưu dạng chuỗi để giữ số 0 ở đầu';
