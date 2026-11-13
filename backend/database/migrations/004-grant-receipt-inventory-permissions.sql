-- Quyền mới cho phiếu nhập và tồn kho cấp cho nhóm hệ thống (xem 003). Chạy lại nhiều lần vẫn an toàn.
UPDATE sasco.groups
SET permissions = ARRAY(
  SELECT DISTINCT p FROM unnest(permissions || ARRAY['receipts.read', 'receipts.write', 'inventory.read']) AS p ORDER BY p
)
WHERE system;
