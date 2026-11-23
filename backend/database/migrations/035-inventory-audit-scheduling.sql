-- Schedule shifts without taking stock. Existing frozen sessions retain their lifecycle and snapshots.
ALTER TABLE sasco.inventory_audits ALTER COLUMN started_at DROP NOT NULL,
  ALTER COLUMN cutoff_at DROP NOT NULL, ALTER COLUMN opening_source DROP NOT NULL,
  ALTER COLUMN status SET DEFAULT 'scheduled', ADD COLUMN opened_at timestamptz;
ALTER TABLE sasco.inventory_audits DROP CONSTRAINT inventory_audits_status_check;
ALTER TABLE sasco.inventory_audits ADD CONSTRAINT inventory_audits_status_check
  CHECK (status IN ('scheduled','working','draft','counting','reconciling','counted','closed','cancelled'));
ALTER TABLE sasco.inventory_audits ADD CONSTRAINT inventory_audits_lifecycle_check CHECK (
  (status='scheduled' AND started_at IS NULL AND cutoff_at IS NULL AND snapshot_at IS NULL AND opening_source IS NULL AND previous_audit_id IS NULL AND opened_at IS NULL)
  OR (status='working' AND started_at IS NOT NULL AND opened_at IS NOT NULL AND cutoff_at IS NULL AND snapshot_at IS NULL AND opening_source IS NOT NULL)
  OR (status IN ('draft','counting','reconciling','counted','closed') AND started_at IS NOT NULL AND cutoff_at IS NOT NULL AND snapshot_at IS NOT NULL AND opening_source IS NOT NULL)
  OR status='cancelled');
ALTER TABLE sasco.inventory_audit_events DROP CONSTRAINT inventory_audit_events_event_type_check;
ALTER TABLE sasco.inventory_audit_events ADD CONSTRAINT inventory_audit_events_event_type_check CHECK (event_type IN
  ('created','shift_started','snapshot_taken','scan_started','scan_completed','reconciled','discrepancy_resolved',
   'adjustment_reviewed','adjustment_applied','counted','closed','cancelled','handover_confirmed'));

CREATE OR REPLACE FUNCTION sasco.guard_inventory_audit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE previous sasco.inventory_audits; run_status text;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.status IN ('closed', 'cancelled') THEN
    RAISE EXCEPTION 'Finalized audit is read only' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF TG_OP = 'INSERT' AND NEW.status <> 'scheduled' THEN
    RAISE EXCEPTION 'Audit must start as draft' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF ROW(NEW.warehouse_id,NEW.area_id,NEW.shift_id,NEW.business_date,NEW.giver_id,NEW.receiver_id)
      IS DISTINCT FROM ROW(OLD.warehouse_id,OLD.area_id,OLD.shift_id,OLD.business_date,OLD.giver_id,OLD.receiver_id) THEN
      RAISE EXCEPTION 'Scheduled scope and assignments are immutable' USING ERRCODE = '23514';
    END IF;
    IF ROW(NEW.started_at,NEW.previous_audit_id,NEW.opening_source,NEW.opened_at)
      IS DISTINCT FROM ROW(OLD.started_at,OLD.previous_audit_id,OLD.opening_source,OLD.opened_at)
      AND NOT (OLD.status='scheduled' AND NEW.status='working') THEN
      RAISE EXCEPTION 'Opening can only be captured at shift start' USING ERRCODE = '23514';
    END IF;
    IF ROW(NEW.cutoff_at,NEW.snapshot_at) IS DISTINCT FROM ROW(OLD.cutoff_at,OLD.snapshot_at)
      AND NOT (OLD.status='working' AND NEW.status='draft') THEN
      RAISE EXCEPTION 'Cutoff can only be captured at end-of-shift inventory' USING ERRCODE = '23514';
    END IF;
    IF NEW.status <> OLD.status AND NOT (
      (OLD.status = 'scheduled' AND NEW.status IN ('working','cancelled')) OR
      (OLD.status = 'working' AND NEW.status IN ('draft','cancelled')) OR
      (OLD.status = 'draft' AND NEW.status IN ('counting', 'cancelled')) OR
      (OLD.status = 'counting' AND NEW.status IN ('reconciling', 'cancelled')) OR
      (OLD.status = 'reconciling' AND NEW.status IN ('counting', 'counted', 'cancelled')) OR
      (OLD.status = 'counted' AND NEW.status IN ('reconciling', 'closed', 'cancelled'))
    ) THEN
      RAISE EXCEPTION 'Invalid audit status transition' USING ERRCODE = '23514';
    END IF;
  END IF;
  -- Serialize session creation per warehouse, including whole-warehouse vs area sessions.
  PERFORM 1 FROM sasco.warehouses WHERE id = NEW.warehouse_id FOR UPDATE;
  IF NEW.status NOT IN ('scheduled', 'closed', 'cancelled') AND EXISTS (
    SELECT 1 FROM sasco.inventory_audits a WHERE a.id <> NEW.id AND a.warehouse_id = NEW.warehouse_id
      AND a.status NOT IN ('scheduled', 'closed', 'cancelled')
      AND (a.area_id IS NULL OR NEW.area_id IS NULL OR a.area_id = NEW.area_id)
  ) THEN
    RAISE EXCEPTION 'Another active audit overlaps this scope' USING ERRCODE = '23514';
  END IF;
  IF TG_OP='INSERT' AND EXISTS (SELECT 1 FROM sasco.inventory_audits a WHERE a.warehouse_id=NEW.warehouse_id
    AND a.area_id IS NOT DISTINCT FROM NEW.area_id AND a.business_date=NEW.business_date
    AND a.shift_id=NEW.shift_id AND a.status<>'cancelled') THEN
    RAISE EXCEPTION 'Shift already scheduled for this date and scope' USING ERRCODE='23514';
  END IF;
  IF NEW.previous_audit_id IS NOT NULL THEN
    SELECT * INTO previous FROM sasco.inventory_audits WHERE id = NEW.previous_audit_id;
    IF previous.status <> 'closed' OR previous.warehouse_id <> NEW.warehouse_id
      OR previous.area_id IS DISTINCT FROM NEW.area_id OR previous.cutoff_at <> NEW.started_at THEN
      RAISE EXCEPTION 'Opening audit must be closed with the same scope and contiguous cutoff' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.status IN ('counted', 'closed') THEN
    SELECT status INTO run_status FROM sasco.inventory_audit_scan_runs
      WHERE audit_id = NEW.id AND id = NEW.selected_run_id;
    IF run_status IS DISTINCT FROM 'completed' THEN
      RAISE EXCEPTION 'A completed scan run is required' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.status = 'closed' THEN
    IF EXISTS (SELECT 1 FROM sasco.inventory_audit_lines WHERE audit_id = NEW.id
        AND (actual_quantity IS NULL OR handover_quantity IS NULL
          OR (NEW.handover_basis = 'system' AND handover_quantity <> expected_quantity)
          OR (NEW.handover_basis = 'adjusted_actual' AND handover_quantity <> actual_quantity)))
      OR EXISTS (SELECT 1 FROM sasco.inventory_audit_discrepancies WHERE audit_id = NEW.id
        AND run_id = NEW.selected_run_id AND status IN ('open', 'recount'))
      OR EXISTS (SELECT 1 FROM sasco.inventory_audit_adjustments WHERE audit_id = NEW.id AND status IN ('pending', 'approved')) THEN
      RAISE EXCEPTION 'Audit quantities, discrepancies or adjustments are not ready for handover' USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
      SELECT 1 FROM sasco.inventory_audit_lines l
      LEFT JOIN LATERAL (
        SELECT coalesce(sum(quantity_change) FILTER (WHERE bucket = 'receipt'), 0) AS receipts,
          coalesce(sum(quantity_change) FILTER (WHERE bucket = 'return'), 0) AS returns,
          -coalesce(sum(quantity_change) FILTER (WHERE bucket = 'sale'), 0) AS sold,
          -coalesce(sum(quantity_change) FILTER (WHERE bucket = 'issue'), 0) AS issues,
          coalesce(sum(quantity_change) FILTER (WHERE bucket = 'adjustment'), 0) AS adjustments
        FROM sasco.inventory_audit_movements m WHERE m.audit_id = l.audit_id AND m.sku_id = l.sku_id
      ) m ON true WHERE l.audit_id = NEW.id AND
        ROW(l.receipt_quantity,l.return_quantity,l.sold_quantity,l.issue_quantity,l.adjustment_quantity)
        IS DISTINCT FROM ROW(m.receipts,m.returns,m.sold,m.issues,m.adjustments)
    ) OR EXISTS (
      SELECT 1 FROM sasco.inventory_audit_movements m WHERE m.audit_id = NEW.id AND
        (m.effective_at < NEW.started_at OR m.effective_at >= NEW.cutoff_at OR
          abs(m.quantity_change) <> (SELECT count(*) FROM sasco.inventory_audit_movement_tags t WHERE t.movement_snapshot_id = m.id))
    ) THEN
      RAISE EXCEPTION 'Movement snapshots must match totals, cutoff and EPC details' USING ERRCODE = '23514';
    END IF;
    -- Chốt theo thực tế chỉ được thực hiện khi chênh lệch đã có bút toán điều chỉnh.
    IF EXISTS (
      SELECT 1 FROM sasco.inventory_audit_lines l WHERE l.audit_id = NEW.id AND
        l.handover_quantity <> l.expected_quantity + coalesce((
          SELECT sum(a.quantity_change) FROM sasco.inventory_audit_adjustments a
          JOIN sasco.inventory_audit_discrepancies d ON d.id = a.discrepancy_id
          WHERE a.audit_id = NEW.id AND a.status = 'applied' AND d.sku_id = l.sku_id
        ), 0)
    ) OR (NEW.handover_basis = 'system' AND EXISTS (
      SELECT 1 FROM sasco.inventory_audit_adjustments WHERE audit_id = NEW.id AND status = 'applied'
    )) THEN
      RAISE EXCEPTION 'Handover must reconcile to expected stock plus applied adjustments' USING ERRCODE = '23514';
    END IF;
    -- Kiểm tra số lượng snapshot với EPC và lượt quét đã chọn.
    IF EXISTS (
      SELECT 1 FROM sasco.inventory_audit_lines l WHERE l.audit_id = NEW.id AND (
        l.opening_quantity <> (SELECT count(*) FROM sasco.inventory_audit_tags t
          WHERE t.audit_id = NEW.id AND t.sku_id = l.sku_id AND t.snapshot_kind = 'opening') OR
        l.expected_quantity <> (SELECT count(*) FROM sasco.inventory_audit_tags t
          WHERE t.audit_id = NEW.id AND t.sku_id = l.sku_id AND t.snapshot_kind = 'expected') OR
        l.handover_quantity <> (SELECT count(*) FROM sasco.inventory_audit_tags t
          WHERE t.audit_id = NEW.id AND t.sku_id = l.sku_id AND t.snapshot_kind = 'handover') OR
        l.actual_quantity <> (SELECT count(*) FROM sasco.inventory_audit_scan_reads r
          WHERE r.audit_id = NEW.id AND r.run_id = NEW.selected_run_id
            AND r.classification = 'valid' AND r.sku_id = l.sku_id)
      )
    ) THEN
      RAISE EXCEPTION 'Snapshot quantities must match EPC details and selected scan' USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
      SELECT 1 FROM sasco.inventory_audit_scan_reads r WHERE r.run_id = NEW.selected_run_id AND r.classification = 'valid'
        AND NOT EXISTS (SELECT 1 FROM sasco.inventory_audit_lines l WHERE l.audit_id = NEW.id AND l.sku_id = r.sku_id)
    ) THEN
      RAISE EXCEPTION 'Every valid scanned SKU needs an audit line' USING ERRCODE = '23514';
    END IF;
    IF NEW.previous_audit_id IS NOT NULL AND EXISTS (
      (SELECT tag_id,sku_id,epc FROM sasco.inventory_audit_tags WHERE audit_id = NEW.id AND snapshot_kind = 'opening'
       EXCEPT SELECT tag_id,sku_id,epc FROM sasco.inventory_audit_tags WHERE audit_id = NEW.previous_audit_id AND snapshot_kind = 'handover')
      UNION ALL
      (SELECT tag_id,sku_id,epc FROM sasco.inventory_audit_tags WHERE audit_id = NEW.previous_audit_id AND snapshot_kind = 'handover'
       EXCEPT SELECT tag_id,sku_id,epc FROM sasco.inventory_audit_tags WHERE audit_id = NEW.id AND snapshot_kind = 'opening')
    ) THEN
      RAISE EXCEPTION 'Opening EPC set must equal previous handover' USING ERRCODE = '23514';
    END IF;
    -- Không bỏ lọt EPC thiếu/thừa dù tổng số SKU bằng nhau.
    IF EXISTS (
      SELECT 1 FROM sasco.inventory_audit_tags e WHERE e.audit_id = NEW.id AND e.snapshot_kind = 'expected'
        AND NOT EXISTS (SELECT 1 FROM sasco.inventory_audit_scan_reads r WHERE r.run_id = NEW.selected_run_id
          AND r.epc = e.epc AND r.classification = 'valid')
        AND NOT EXISTS (SELECT 1 FROM sasco.inventory_audit_discrepancies d WHERE d.audit_id = NEW.id
          AND d.run_id = NEW.selected_run_id AND d.epc = e.epc AND d.kind = 'missing' AND d.status IN ('resolved', 'accepted'))
    ) OR EXISTS (
      SELECT 1 FROM sasco.inventory_audit_scan_reads r WHERE r.run_id = NEW.selected_run_id AND r.classification <> 'sold'
        AND (r.classification <> 'valid' OR NOT EXISTS (SELECT 1 FROM sasco.inventory_audit_tags e
          WHERE e.audit_id = NEW.id AND e.snapshot_kind = 'expected' AND e.epc = r.epc))
        AND NOT EXISTS (SELECT 1 FROM sasco.inventory_audit_discrepancies d WHERE d.audit_id = NEW.id
          AND d.run_id = NEW.selected_run_id AND d.epc = r.epc AND d.status IN ('resolved', 'accepted'))
    ) THEN
      RAISE EXCEPTION 'Every missing or exceptional EPC needs a resolved discrepancy' USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
      SELECT 1 FROM sasco.inventory_audit_tags h WHERE h.audit_id = NEW.id AND h.snapshot_kind = 'handover'
        AND NOT EXISTS (SELECT 1 FROM sasco.inventory_audit_tags e WHERE e.audit_id = NEW.id
          AND e.snapshot_kind = 'expected' AND e.epc = h.epc)
        AND NEW.handover_basis = 'system'
    ) OR EXISTS (
      SELECT 1 FROM sasco.inventory_audit_tags h WHERE h.audit_id = NEW.id AND h.snapshot_kind = 'handover'
        AND NEW.handover_basis = 'adjusted_actual'
        AND NOT EXISTS (SELECT 1 FROM sasco.inventory_audit_scan_reads r WHERE r.run_id = NEW.selected_run_id
          AND r.epc = h.epc AND r.classification = 'valid')
    ) THEN
      RAISE EXCEPTION 'Handover EPC set must match its selected basis' USING ERRCODE = '23514';
    END IF;
    IF EXISTS (
      SELECT 1 FROM sasco.inventory_audit_adjustments a
      JOIN sasco.inventory_audit_discrepancies d ON d.id = a.discrepancy_id
      JOIN sasco.inventory_movements m ON m.id = a.movement_id
      WHERE a.audit_id = NEW.id AND a.status = 'applied' AND (
        m.warehouse_id <> NEW.warehouse_id OR m.sku_id IS DISTINCT FROM d.sku_id OR m.type <> 'adjust'
        OR m.ref_type <> 'inventory_audit' OR m.ref_id <> NEW.id
        OR d.run_id <> NEW.selected_run_id
        OR NOT ((d.kind = 'missing' AND a.quantity_change = -1) OR (d.kind = 'unexpected' AND a.quantity_change = 1))
        OR m.quantity_change <> (SELECT sum(a2.quantity_change)
          FROM sasco.inventory_audit_adjustments a2 WHERE a2.movement_id = m.id AND a2.status = 'applied')
      )
    ) THEN
      RAISE EXCEPTION 'Applied adjustments must reference matching stock ledger entries' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Stock postings and snapshot capture serialize on the warehouse. Scheduled/working shifts permit trading.
CREATE FUNCTION sasco.guard_inventory_posting_during_count() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM sasco.warehouses WHERE id=NEW.warehouse_id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM sasco.inventory_audits a WHERE a.warehouse_id=NEW.warehouse_id
    AND a.status NOT IN ('scheduled','working','closed','cancelled')
    AND NOT (NEW.ref_type='inventory_audit' AND NEW.ref_id=a.id AND a.status='reconciling')) THEN
    RAISE EXCEPTION 'Kho đang kiểm kê cuối ca; hoàn tất hoặc hủy kiểm kê trước khi thay đổi tồn.' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER inventory_movements_audit_freeze BEFORE INSERT ON sasco.inventory_movements
  FOR EACH ROW EXECUTE FUNCTION sasco.guard_inventory_posting_during_count();
COMMENT ON COLUMN sasco.inventory_audits.opened_at IS 'Thời điểm thực tế bắt đầu ca; started_at là đầu kỳ biến động, có thể là cutoff của phiên trước.';
