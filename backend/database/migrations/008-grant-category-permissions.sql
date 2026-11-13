-- Quyền xem / quản lý danh mục cấp cho nhóm hệ thống (xem 003, 004, 006). Chạy lại nhiều lần vẫn an toàn.
UPDATE sasco.groups
SET permissions = ARRAY(
  SELECT DISTINCT p FROM unnest(permissions || ARRAY['categories.read', 'categories.write']) AS p ORDER BY p
)
WHERE system;
