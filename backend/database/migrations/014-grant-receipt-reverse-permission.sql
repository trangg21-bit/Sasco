-- Quyền hủy phiếu nhập đã hoàn tất (đảo tồn kho và RFID) cấp cho nhóm hệ thống (xem 004). Chạy lại nhiều lần vẫn an toàn.
UPDATE sasco.groups
SET permissions = ARRAY(
  SELECT DISTINCT p FROM unnest(permissions || ARRAY['receipts.reverse']) AS p ORDER BY p
)
WHERE system;
