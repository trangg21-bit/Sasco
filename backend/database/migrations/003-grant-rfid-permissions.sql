-- Nhóm "Quản trị hệ thống" (system = true) không sửa được quyền trên giao diện và chỉ nhận danh mục quyền tại thời điểm
-- khởi tạo, nên quyền mới cho RFID và mẫu tem cần được cấp bằng migration. Chạy lại nhiều lần vẫn an toàn.
UPDATE sasco.groups
SET permissions = ARRAY(
  SELECT DISTINCT p FROM unnest(permissions || ARRAY['rfid.read', 'rfid.write', 'labels.read', 'labels.write']) AS p ORDER BY p
)
WHERE system;
