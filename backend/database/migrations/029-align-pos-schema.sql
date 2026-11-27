-- Align older shared POS tables with the current POS service contract.
ALTER TABLE sasco.sales_orders
  ADD COLUMN IF NOT EXISTS source_event_id uuid REFERENCES sasco.inventory_source_events(id);

ALTER TABLE sasco.sales_order_lines
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES sasco.users(id),
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES sasco.users(id);

UPDATE sasco.sales_order_lines l
SET created_by = COALESCE(l.created_by, o.cashier_id),
    updated_by = COALESCE(l.updated_by, o.cashier_id)
FROM sasco.sales_orders o
WHERE o.id = l.order_id
  AND (l.created_by IS NULL OR l.updated_by IS NULL);

ALTER TABLE sasco.sales_order_lines
  ALTER COLUMN created_by SET NOT NULL,
  ALTER COLUMN updated_by SET NOT NULL;

ALTER TABLE sasco.sales_payment_attempts
  ADD COLUMN IF NOT EXISTS method varchar(20),
  ADD COLUMN IF NOT EXISTS reference_code varchar(100),
  ADD COLUMN IF NOT EXISTS attempted_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES sasco.users(id),
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES sasco.users(id),
  ADD COLUMN IF NOT EXISTS transaction_reference varchar(100),
  ADD COLUMN IF NOT EXISTS payment_method varchar(20);

UPDATE sasco.sales_payment_attempts p
SET method = COALESCE(p.method, p.payment_method),
    reference_code = COALESCE(p.reference_code, p.transaction_reference),
    attempted_at = COALESCE(p.attempted_at, p.created_at, now()),
    created_by = COALESCE(p.created_by, o.cashier_id),
    updated_by = COALESCE(p.updated_by, o.cashier_id)
FROM sasco.sales_orders o
WHERE o.id = p.order_id;

ALTER TABLE sasco.sales_payment_attempts
  ALTER COLUMN method SET NOT NULL,
  ALTER COLUMN attempted_at SET NOT NULL,
  ALTER COLUMN created_by SET NOT NULL,
  ALTER COLUMN updated_by SET NOT NULL;

-- Older POS schema used `completed`; the current service uses `paid`.
ALTER TABLE sasco.sales_orders DROP CONSTRAINT IF EXISTS sales_orders_status_check;
ALTER TABLE sasco.sales_orders
  ADD CONSTRAINT sales_orders_status_check
  CHECK (status IN ('draft', 'pending_payment', 'paid', 'cancelled', 'completed'));
