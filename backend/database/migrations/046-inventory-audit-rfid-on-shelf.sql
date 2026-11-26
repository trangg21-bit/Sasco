-- Kiểm kê tính cả RFID trong kho và trên kệ vào tồn cuối ca.
ALTER TABLE sasco.inventory_audit_tags
  DROP CONSTRAINT inventory_audit_tags_tag_status_check,
  ADD CONSTRAINT inventory_audit_tags_tag_status_check
    CHECK (tag_status IN ('created', 'in_stock', 'on_shelf', 'sold', 'lost', 'void'));

-- Lượt quét ghi trạng thái thực tế của thẻ, kể cả khi quét nhầm vị trí.
ALTER TABLE sasco.inventory_audit_scan_reads
  DROP CONSTRAINT inventory_audit_scan_reads_tag_status_check,
  DROP CONSTRAINT inventory_audit_scan_reads_check2,
  ADD CONSTRAINT inventory_audit_scan_reads_tag_status_check
    CHECK (tag_status IN ('created', 'in_stock', 'on_shelf', 'sold', 'lost', 'void')),
  ADD CONSTRAINT inventory_audit_scan_reads_valid_tag_status_check
    CHECK (classification <> 'valid' OR tag_status IN ('in_stock', 'on_shelf'));
