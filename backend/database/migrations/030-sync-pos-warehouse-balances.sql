-- 029-sync-pos-warehouse-balances.sql
-- Đồng bộ số dư tồn kho inventory_balances với số lượng thẻ rfid_tags đang in_stock tại các kho hàng/cửa hàng.

INSERT INTO sasco.inventory_balances (warehouse_id, sku_id, quantity, last_movement_at, created_by, updated_by)
SELECT 
  t.warehouse_id,
  t.sku_id,
  count(*)::integer AS quantity,
  now() AS last_movement_at,
  (SELECT id FROM sasco.users WHERE active LIMIT 1) AS created_by,
  (SELECT id FROM sasco.users WHERE active LIMIT 1) AS updated_by
FROM sasco.rfid_tags t
WHERE t.status = 'in_stock'
  AND t.warehouse_id IS NOT NULL
GROUP BY t.warehouse_id, t.sku_id
ON CONFLICT (warehouse_id, sku_id) 
DO UPDATE SET 
  quantity = excluded.quantity,
  last_movement_at = excluded.last_movement_at,
  updated_by = excluded.updated_by;
