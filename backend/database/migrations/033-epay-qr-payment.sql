ALTER TABLE sasco.sales_payment_attempts
  ADD COLUMN IF NOT EXISTS provider varchar(30),
  ADD COLUMN IF NOT EXISTS provider_transaction_id varchar(120),
  ADD COLUMN IF NOT EXISTS provider_order_code varchar(80),
  ADD COLUMN IF NOT EXISTS payment_url text,
  ADD COLUMN IF NOT EXISTS qr_code text,
  ADD COLUMN IF NOT EXISTS qr_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS provider_status integer;

CREATE UNIQUE INDEX IF NOT EXISTS sales_payment_attempts_epay_order_code
  ON sasco.sales_payment_attempts(provider_order_code)
  WHERE provider_order_code IS NOT NULL;
