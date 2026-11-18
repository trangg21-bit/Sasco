-- Đồng bộ schema POS: lưu điểm đến chuyến bay theo dữ liệu hành khách.
ALTER TABLE sasco.sales_orders
  ADD COLUMN IF NOT EXISTS flight_destination varchar(100);
