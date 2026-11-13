-- Quyền xem / quản lý sản phẩm cấp cho nhóm hệ thống (xem 003, 004, 006, 008). Chạy lại nhiều lần vẫn an toàn.
UPDATE sasco.groups
SET permissions = ARRAY(
  SELECT DISTINCT p FROM unnest(permissions || ARRAY['products.read', 'products.write']) AS p ORDER BY p
)
WHERE system;
