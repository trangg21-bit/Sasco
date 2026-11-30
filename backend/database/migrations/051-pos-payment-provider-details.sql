ALTER TABLE sasco.sales_payment_attempts
  ADD COLUMN IF NOT EXISTS provider_bank_code varchar(60),
  ADD COLUMN IF NOT EXISTS provider_bank_name varchar(150),
  ADD COLUMN IF NOT EXISTS provider_payment_channel varchar(100),
  ADD COLUMN IF NOT EXISTS provider_account_masked varchar(80),
  ADD COLUMN IF NOT EXISTS provider_paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS provider_response jsonb;

-- Emit realtime POS updates when payment attempt rows are created or updated
-- (e.g. QR payload saved, EPAY processing status 3/5, or payment result).
CREATE OR REPLACE FUNCTION sasco.publish_pos_payment_realtime() RETURNS trigger AS $$
DECLARE
  target_order_id uuid;
  target_warehouse_id uuid;
BEGIN
  target_order_id := COALESCE(NEW.order_id, OLD.order_id);
  SELECT warehouse_id INTO target_warehouse_id FROM sasco.sales_orders WHERE id = target_order_id;
  IF target_order_id IS NOT NULL AND target_warehouse_id IS NOT NULL THEN
    PERFORM pg_notify('sasco_realtime', json_build_object(
      'topic', 'pos', 'warehouseId', target_warehouse_id, 'resourceId', target_order_id
    )::text);
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS realtime_change ON sasco.sales_payment_attempts;
CREATE TRIGGER realtime_change
  AFTER INSERT OR UPDATE OR DELETE ON sasco.sales_payment_attempts
  FOR EACH ROW EXECUTE FUNCTION sasco.publish_pos_payment_realtime();
