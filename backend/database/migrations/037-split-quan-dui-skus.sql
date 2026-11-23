-- Migration 037: Tách SKU cho sản phẩm QUAN-DUI (Quần đùi) theo từng đặc tính (Size M 100k, Size L 110k)

-- 1. Soft delete SKU cũ gộp chung QUAN-DUI không có hậu tố biến thể
UPDATE sasco.skus
SET deleted_at = now(),
    deleted_by = (SELECT id FROM sasco.users WHERE active ORDER BY created_at LIMIT 1)
WHERE id = 'ff17be35-09e5-47b0-8ac7-0e73f94f0049'
  AND deleted_at IS NULL;

-- 2. Thêm 2 SKU biến thể riêng biệt cho Quần đùi (Size M và Size L)
INSERT INTO sasco.skus (id, product_id, code, name, attributes, cost_price, price, created_by, updated_by)
VALUES
  (
    'a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c81',
    '60037fd1-8130-41fd-b609-c2a4bffc4740',
    'QUAN-DUI-M',
    'Quần đùi - M',
    '{"SIZE": "M"}'::jsonb,
    NULL,
    100000,
    (SELECT id FROM sasco.users WHERE active ORDER BY created_at LIMIT 1),
    (SELECT id FROM sasco.users WHERE active ORDER BY created_at LIMIT 1)
  ),
  (
    'a1b2c3d4-e5f6-4a1b-8c2d-3e4f5a6b7c82',
    '60037fd1-8130-41fd-b609-c2a4bffc4740',
    'QUAN-DUI-L',
    'Quần đùi - L',
    '{"SIZE": "L"}'::jsonb,
    NULL,
    110000,
    (SELECT id FROM sasco.users WHERE active ORDER BY created_at LIMIT 1),
    (SELECT id FROM sasco.users WHERE active ORDER BY created_at LIMIT 1)
  )
ON CONFLICT (lower(code)) WHERE deleted_at IS NULL DO NOTHING;
