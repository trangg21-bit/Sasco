CREATE TABLE sasco.label_print_jobs (
  id uuid PRIMARY KEY,
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  template jsonb NOT NULL,
  sku_id uuid NOT NULL REFERENCES sasco.skus(id),
  sku_code text NOT NULL,
  product_name text NOT NULL,
  barcode text NOT NULL,
  retail_price numeric(18,2) NOT NULL CHECK (retail_price >= 0),
  print_requested_at timestamptz
);
CREATE TABLE sasco.label_print_items (
  id uuid PRIMARY KEY,
  job_id uuid NOT NULL REFERENCES sasco.label_print_jobs(id),
  tag_id uuid NOT NULL UNIQUE REFERENCES sasco.rfid_tags(id),
  verified_at timestamptz,
  verified_by uuid REFERENCES sasco.users(id),
  replaces_id uuid REFERENCES sasco.label_print_items(id)
);
ALTER TABLE sasco.receipt_lines ADD COLUMN received_quantity integer CHECK (received_quantity >= 0);
ALTER TABLE sasco.receipts ADD COLUMN discrepancy_reason text;
CREATE TABLE sasco.receipt_tag_reads (
  receipt_id uuid NOT NULL REFERENCES sasco.receipts(id),
  tag_id uuid NOT NULL REFERENCES sasco.rfid_tags(id),
  line_id uuid NOT NULL REFERENCES sasco.receipt_lines(id),
  scanned_at timestamptz NOT NULL DEFAULT now(),
  scanned_by uuid NOT NULL REFERENCES sasco.users(id),
  reserved boolean NOT NULL DEFAULT true,
  PRIMARY KEY (receipt_id, tag_id)
);
CREATE UNIQUE INDEX receipt_tag_reads_reservation ON sasco.receipt_tag_reads(tag_id) WHERE reserved;
