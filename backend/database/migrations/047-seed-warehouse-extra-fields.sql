-- Bổ sung dữ liệu mẫu đầy đủ cho 2 điểm vận hành hiện có (CHMTT2 và K001).
UPDATE sasco.warehouses
SET
  address = CASE WHEN address = '' THEN 'Tầng 3, Khu vực cách ly Ga đi quốc tế T2, Cảng HKQT Tân Sơn Nhất, P.2, Q. Tân Bình, TP.HCM' ELSE address END,
  airport = CASE WHEN airport = '' THEN 'Cảng HKQT Tân Sơn Nhất (SGN)' ELSE airport END,
  terminal = CASE WHEN terminal = '' THEN 'Nhà ga T2 - Ga đi quốc tế' ELSE terminal END,
  customs_code = CASE WHEN customs_code = '' THEN '02CI012' ELSE customs_code END,
  capacity = CASE WHEN capacity = '' THEN '280 m² · Sức chứa ~6.500 sản phẩm' ELSE capacity END,
  operating_hours = CASE WHEN operating_hours = '' THEN '05:00 - 23:30 (Hằng ngày)' ELSE operating_hours END,
  manager_id = COALESCE(manager_id, (SELECT id FROM sasco.users WHERE lower(email) = 'tranthib@sasco.com.vn' LIMIT 1)),
  phone = CASE WHEN phone = '' THEN '028 3848 5678' ELSE phone END,
  email = CASE WHEN email = '' THEN 'chmt-t2@sasco.com.vn' ELSE email END,
  description = CASE WHEN description = '' THEN 'Cửa hàng miễn thuế phục vụ hành khách xuất cảnh và quá cảnh quốc tế tại Nhà ga T2.' ELSE description END
WHERE code = 'CHMTT2';

UPDATE sasco.warehouses
SET
  address = CASE WHEN address IN ('', 'Kho tổng') THEN 'Khu Hậu cần Hàng không SASCO, Đường Trường Sơn, P.2, Q. Tân Bình, TP.HCM' ELSE address END,
  airport = CASE WHEN airport = '' THEN 'Cảng HKQT Tân Sơn Nhất (SGN)' ELSE airport END,
  terminal = CASE WHEN terminal = '' THEN 'Khu Kho ngoại quan & Hậu cần TSN' ELSE terminal END,
  customs_code = CASE WHEN customs_code = '' THEN '02IK001' ELSE customs_code END,
  capacity = CASE WHEN capacity = '' THEN '1.800 m² · Sức chứa ~45.000 sản phẩm' ELSE capacity END,
  operating_hours = CASE WHEN operating_hours = '' THEN '24/7' ELSE operating_hours END,
  manager_id = COALESCE(manager_id, (SELECT id FROM sasco.users WHERE lower(email) = 'nguyenvana@sasco.com.vn' LIMIT 1)),
  phone = CASE WHEN phone = '' THEN '028 3844 8358' ELSE phone END,
  email = CASE WHEN email = '' THEN 'khotong@sasco.com.vn' ELSE email END,
  description = CASE WHEN description = '' THEN 'Kho trung tâm tiếp nhận, lưu trữ ngoại quan, gắn tem RFID và điều phối hàng hóa tới các cửa hàng miễn thuế.' ELSE description END
WHERE code = 'K001';
