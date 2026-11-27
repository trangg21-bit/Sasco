-- Emit warehouse-scoped notifications only when the writing transaction commits.
CREATE OR REPLACE FUNCTION sasco.publish_realtime_change() RETURNS trigger AS $$
DECLARE
  entity_id uuid;
  entity_warehouse_id uuid;
  parent_id uuid;
  event_topic text;
BEGIN
  IF TG_TABLE_NAME = 'inventory_audits' THEN
    entity_id := COALESCE(NEW.id, OLD.id);
    entity_warehouse_id := COALESCE(NEW.warehouse_id, OLD.warehouse_id);
    event_topic := 'audit';
  ELSIF TG_TABLE_NAME IN ('inventory_audit_lines', 'inventory_audit_tags', 'inventory_audit_movements',
    'inventory_audit_movement_tags', 'inventory_audit_scan_runs', 'inventory_audit_scan_reads',
    'inventory_audit_discrepancies', 'inventory_audit_evidence', 'inventory_audit_adjustments', 'inventory_audit_events') THEN
    entity_id := COALESCE(NEW.audit_id, OLD.audit_id);
    SELECT warehouse_id INTO entity_warehouse_id FROM sasco.inventory_audits WHERE id = entity_id;
    event_topic := 'audit';
  ELSIF TG_TABLE_NAME = 'receipts' THEN
    entity_id := COALESCE(NEW.id, OLD.id);
    entity_warehouse_id := COALESCE(NEW.warehouse_id, OLD.warehouse_id);
    event_topic := 'receipt';
  ELSIF TG_TABLE_NAME = 'receipt_tag_reads' THEN
    entity_id := COALESCE(NEW.receipt_id, OLD.receipt_id);
    SELECT warehouse_id INTO entity_warehouse_id FROM sasco.receipts WHERE id = entity_id;
    event_topic := 'receipt';
  ELSIF TG_TABLE_NAME = 'sales_orders' THEN
    entity_id := COALESCE(NEW.id, OLD.id);
    entity_warehouse_id := COALESCE(NEW.warehouse_id, OLD.warehouse_id);
    event_topic := 'pos';
  ELSIF TG_TABLE_NAME = 'rfid_gate_alerts' THEN
    entity_id := COALESCE(NEW.id, OLD.id);
    entity_warehouse_id := COALESCE(NEW.warehouse_id, OLD.warehouse_id);
    event_topic := 'gate';
  ELSIF TG_TABLE_NAME = 'inventory_movements' THEN
    entity_id := COALESCE(NEW.id, OLD.id);
    entity_warehouse_id := COALESCE(NEW.warehouse_id, OLD.warehouse_id);
    event_topic := 'inventory';
  ELSIF TG_TABLE_NAME = 'inventory_tag_locations' THEN
    entity_id := COALESCE(NEW.tag_id, OLD.tag_id);
    entity_warehouse_id := COALESCE(NEW.warehouse_id, OLD.warehouse_id);
    event_topic := 'inventory';
  ELSIF TG_TABLE_NAME = 'label_print_items' THEN
    entity_id := COALESCE(NEW.job_id, OLD.job_id);
    parent_id := COALESCE(NEW.tag_id, OLD.tag_id);
    SELECT warehouse_id INTO entity_warehouse_id FROM sasco.rfid_tags WHERE id = parent_id;
    event_topic := 'labels';
  END IF;

  IF entity_id IS NOT NULL AND entity_warehouse_id IS NOT NULL AND event_topic IS NOT NULL THEN
    PERFORM pg_notify('sasco_realtime', json_build_object(
      'topic', event_topic, 'warehouseId', entity_warehouse_id, 'resourceId', entity_id
    )::text);
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'inventory_audits', 'inventory_audit_lines', 'inventory_audit_tags', 'inventory_audit_movements',
    'inventory_audit_movement_tags', 'inventory_audit_scan_runs', 'inventory_audit_scan_reads',
    'inventory_audit_discrepancies', 'inventory_audit_evidence', 'inventory_audit_adjustments', 'inventory_audit_events',
    'receipts', 'receipt_tag_reads', 'sales_orders', 'rfid_gate_alerts', 'inventory_movements',
    'inventory_tag_locations', 'label_print_items'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS realtime_change ON sasco.%I', table_name);
    EXECUTE format('CREATE TRIGGER realtime_change AFTER INSERT OR UPDATE OR DELETE ON sasco.%I FOR EACH ROW EXECUTE FUNCTION sasco.publish_realtime_change()', table_name);
  END LOOP;
END $$;
