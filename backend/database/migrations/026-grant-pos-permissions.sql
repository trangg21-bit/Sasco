-- Thêm cột permissions vào groups (nếu chưa có) và cấp pos.sell cho nhóm system.
ALTER TABLE sasco.groups ADD COLUMN IF NOT EXISTS permissions text[] NOT NULL DEFAULT '{}';
-- Thêm pos.sell vào nhóm system (supervisor)
UPDATE sasco.groups
SET permissions = ARRAY(SELECT DISTINCT p FROM unnest(permissions || ARRAY['pos.sell']) p ORDER BY p)
WHERE system;
