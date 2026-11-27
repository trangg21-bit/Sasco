-- Mã đơn gồm tiền tố SO, mã kho/cửa hàng (tối đa 30 ký tự), ngày và số thứ tự.
ALTER TABLE sasco.sales_orders ALTER COLUMN code TYPE varchar(64);
