-- Thêm trạng thái 'on_shelf' (Trên kệ/Chưa bán) cho thẻ RFID
ALTER TABLE sasco.rfid_tags DROP CONSTRAINT IF EXISTS rfid_tags_status_check;
ALTER TABLE sasco.rfid_tags ADD CONSTRAINT rfid_tags_status_check
  CHECK ((status)::text = ANY ((ARRAY['created'::character varying, 'in_stock'::character varying, 'on_shelf'::character varying, 'sold'::character varying, 'lost'::character varying, 'void'::character varying])::text[]));

ALTER TABLE sasco.rfid_tags DROP CONSTRAINT IF EXISTS rfid_tags_check;
ALTER TABLE sasco.rfid_tags ADD CONSTRAINT rfid_tags_check
  CHECK (((status)::text IN ('in_stock', 'on_shelf')) = (warehouse_id IS NOT NULL));

