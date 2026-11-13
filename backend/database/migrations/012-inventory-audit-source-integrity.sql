-- Migration 008 đã được app startup tự áp dụng. Mọi thay đổi tiếp theo tách riêng.
ALTER TABLE sasco.inventory_source_events ADD COLUMN payload_hash varchar(64);
-- Giữ các sự kiện cũ chưa có hash để đối soát thủ công; không suy diễn payload cũ.
ALTER TABLE sasco.inventory_source_events ADD CONSTRAINT inventory_source_events_payload_required
  CHECK (payload_hash IS NOT NULL) NOT VALID;
ALTER TABLE sasco.inventory_movement_tag_links ADD COLUMN area_id uuid REFERENCES sasco.warehouse_areas(id);
ALTER TABLE sasco.inventory_audit_events DROP CONSTRAINT inventory_audit_events_event_type_check;
ALTER TABLE sasco.inventory_audit_events ADD CONSTRAINT inventory_audit_events_event_type_check CHECK (event_type IN (
  'created','snapshot_taken','scan_started','scan_completed','reconciled','discrepancy_resolved',
  'adjustment_reviewed','adjustment_applied','counted','closed','cancelled','handover_confirmed'
));
