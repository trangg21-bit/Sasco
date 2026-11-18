-- Đồng bộ schema POS: thêm ngày sinh hành khách còn thiếu trên một số DB đã có sales_orders.
ALTER TABLE sasco.sales_orders
  ADD COLUMN IF NOT EXISTS date_of_birth date;
