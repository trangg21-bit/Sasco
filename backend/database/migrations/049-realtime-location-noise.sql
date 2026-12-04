-- Audit scans also update last-seen tag locations. Those reads already emit one
-- audit event per transaction; avoid one extra inventory notification per EPC.
DROP TRIGGER IF EXISTS realtime_change ON sasco.inventory_tag_locations;
