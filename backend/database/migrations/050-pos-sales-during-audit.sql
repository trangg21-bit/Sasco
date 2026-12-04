-- POS reduces live stock immediately. Other stock postings still obey the audit freeze.
CREATE OR REPLACE FUNCTION sasco.guard_inventory_posting_during_count() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM sasco.warehouses WHERE id=NEW.warehouse_id FOR UPDATE;
  IF NEW.type='issue' AND NEW.ref_type='sale' AND NEW.quantity_change<0 AND EXISTS (
    SELECT 1 FROM sasco.inventory_source_events e JOIN sasco.sales_orders o
      ON o.code=e.source_id AND o.warehouse_id=e.warehouse_id
    WHERE e.id=NEW.ref_id AND e.warehouse_id=NEW.warehouse_id
      AND e.source_system='POS_POC' AND e.bucket='sale' AND e.effective_at=NEW.effective_at
      AND o.status='pending_payment'
  ) THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM sasco.inventory_audits a WHERE a.warehouse_id=NEW.warehouse_id
    AND a.status NOT IN ('scheduled','working','closed','cancelled')
    AND NOT (NEW.ref_type='inventory_audit' AND NEW.ref_id=a.id AND a.status='reconciling')) THEN
    RAISE EXCEPTION 'Kho đang kiểm kê cuối ca; hoàn tất hoặc hủy kiểm kê trước khi thay đổi tồn.' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE VIEW sasco.inventory_audit_post_cutoff_sales AS
SELECT a.id AS audit_id, x.tag_id, x.area_id, m.effective_at, e.id AS sale_id, e.created_by
FROM sasco.inventory_audits a
JOIN sasco.inventory_movements m ON m.warehouse_id=a.warehouse_id AND m.effective_at>=a.cutoff_at
  AND m.type='issue' AND m.ref_type='sale' AND m.quantity_change<0
JOIN sasco.inventory_source_events e ON e.id=m.ref_id AND e.warehouse_id=a.warehouse_id
  AND e.source_system='POS_POC' AND e.bucket='sale'
JOIN sasco.sales_orders o ON o.source_event_id=e.id AND o.status='paid'
JOIN sasco.inventory_movement_tag_links x ON x.movement_id=m.id
  AND (a.area_id IS NULL OR a.area_id=x.area_id);

-- Reconstruct presence at cutoff with either a valid RFID read or a finalized sale
-- before the selected run finished. A sale never adds a second count for the same EPC.
CREATE VIEW sasco.inventory_audit_count_evidence AS
WITH sales AS (
  SELECT DISTINCT ON (r.id, t.tag_id)
    r.id AS run_id, t.audit_id, t.tag_id, t.sku_id, t.epc, t.tag_status,
    s.effective_at, s.sale_id, s.created_by
  FROM sasco.inventory_audit_tags t
  JOIN sasco.inventory_audit_scan_runs r ON r.audit_id=t.audit_id
  JOIN sasco.inventory_audit_post_cutoff_sales s ON s.audit_id=t.audit_id AND s.tag_id=t.tag_id
    AND (r.finished_at IS NULL OR s.effective_at<=r.finished_at)
  WHERE t.snapshot_kind='expected'
  ORDER BY r.id, t.tag_id, s.effective_at, s.sale_id
)
SELECT r.*, NULL::uuid AS sale_id FROM sasco.inventory_audit_scan_reads r
WHERE r.classification='valid' OR NOT EXISTS (
  SELECT 1 FROM sales s WHERE s.run_id=r.run_id AND s.epc=r.epc
)
UNION ALL
SELECT md5(s.run_id::text || s.tag_id::text)::uuid, s.audit_id, s.run_id, s.epc, s.tag_id, s.sku_id, 'valid', s.tag_status,
  s.effective_at, s.effective_at, 0, s.effective_at, s.created_by, s.effective_at, s.created_by, s.sale_id
FROM sales s
WHERE NOT EXISTS (
  SELECT 1 FROM sasco.inventory_audit_scan_reads r
  WHERE r.run_id=s.run_id AND r.epc=s.epc AND r.classification='valid'
);

-- Keep the handover guard's existing invariants and use the same cutoff evidence as the API.
DO $$
DECLARE
  guard_sql text := pg_get_functiondef('sasco.guard_inventory_audit()'::regprocedure);
BEGIN
  IF strpos(guard_sql, 'sasco.inventory_audit_scan_reads') = 0 THEN
    RAISE EXCEPTION 'Inventory audit guard no longer references the scan reads table';
  END IF;
  EXECUTE replace(guard_sql, 'sasco.inventory_audit_scan_reads', 'sasco.inventory_audit_count_evidence');
END;
$$;

CREATE FUNCTION sasco.notify_audits_of_pos_sale() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM pg_notify('sasco_realtime', json_build_object(
    'topic', 'audit', 'warehouseId', a.warehouse_id, 'resourceId', a.id
  )::text)
  FROM sasco.inventory_audits a
  WHERE a.warehouse_id=NEW.warehouse_id AND a.status IN ('working','draft','counting','reconciling','counted');
  RETURN NULL;
END;
$$;
CREATE TRIGGER sales_orders_notify_audits AFTER UPDATE OF status ON sasco.sales_orders
  FOR EACH ROW WHEN (NEW.status='paid' AND OLD.status<>'paid')
  EXECUTE FUNCTION sasco.notify_audits_of_pos_sale();
