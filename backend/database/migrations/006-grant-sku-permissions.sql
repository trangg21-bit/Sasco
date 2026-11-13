-- Quyền xem / quản lý SKU cấp cho nhóm hệ thống (xem 003, 004). Chạy lại nhiều lần vẫn an toàn.
UPDATE sasco.groups
SET permissions = ARRAY(
  SELECT DISTINCT p FROM unnest(permissions || ARRAY['skus.read', 'skus.write']) AS p ORDER BY p
)
WHERE system;
