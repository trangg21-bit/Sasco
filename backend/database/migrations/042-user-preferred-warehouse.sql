ALTER TABLE sasco.users
  ADD COLUMN IF NOT EXISTS preferred_warehouse_id uuid REFERENCES sasco.warehouses(id) ON DELETE SET NULL;
