-- Kiểm kê và bàn giao ca. Không thay đổi lịch sử tồn/RFID hiện có.
-- SKU chưa có bảng trong checkout này: dùng uuid như migration 002.

-- Bảo đảm snapshot không gắn nhầm EPC hoặc SKU sang một tag khác.
ALTER TABLE sasco.rfid_tags ADD CONSTRAINT rfid_tags_inventory_identity UNIQUE (id, sku_id, epc);

CREATE TABLE sasco.warehouse_areas (
  id uuid PRIMARY KEY,
  warehouse_id uuid NOT NULL REFERENCES sasco.warehouses(id),
  code varchar(30) NOT NULL CHECK (btrim(code) <> ''),
  name varchar(150) NOT NULL CHECK (btrim(name) <> ''),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  UNIQUE (warehouse_id, id)
);
CREATE UNIQUE INDEX warehouse_areas_code_unique ON sasco.warehouse_areas (warehouse_id, lower(code));

-- Vị trí phục vụ chọn khu vực; tách khỏi warehouse_id trên RFID vì RFID đã bán/thiếu
-- phải xóa warehouse_id theo constraint cũ. Đây là vị trí ghi nhận gần nhất, không phải tồn.
CREATE TABLE sasco.inventory_tag_locations (
  tag_id uuid PRIMARY KEY REFERENCES sasco.rfid_tags(id),
  warehouse_id uuid NOT NULL REFERENCES sasco.warehouses(id),
  area_id uuid,
  last_seen_at timestamptz NOT NULL,
  device_code varchar(100) NOT NULL CHECK (btrim(device_code) <> ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  FOREIGN KEY (warehouse_id, area_id) REFERENCES sasco.warehouse_areas(warehouse_id, id)
);
CREATE INDEX inventory_tag_locations_area ON sasco.inventory_tag_locations (warehouse_id, area_id);

CREATE TABLE sasco.inventory_audits (
  id uuid PRIMARY KEY,
  code varchar(30) NOT NULL CHECK (btrim(code) <> ''),
  warehouse_id uuid NOT NULL REFERENCES sasco.warehouses(id),
  area_id uuid,
  shift_id uuid NOT NULL REFERENCES sasco.shifts(id),
  business_date date NOT NULL,
  started_at timestamptz NOT NULL,
  cutoff_at timestamptz NOT NULL,
  previous_audit_id uuid REFERENCES sasco.inventory_audits(id),
  opening_source varchar(20) NOT NULL CHECK (opening_source IN ('previous_handover', 'initial_snapshot')),
  status varchar(20) NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'counting', 'reconciling', 'counted', 'closed', 'cancelled')),
  selected_run_id uuid,
  snapshot_at timestamptz,
  giver_id uuid NOT NULL REFERENCES sasco.users(id),
  receiver_id uuid REFERENCES sasco.users(id),
  counted_at timestamptz,
  counted_by uuid REFERENCES sasco.users(id),
  -- system: giữ tồn sổ, mang chênh lệch sang hồ sơ; adjusted_actual: đã điều chỉnh hợp lệ.
  handover_basis varchar(20) CHECK (handover_basis IN ('system', 'adjusted_actual')),
  giver_confirmed_at timestamptz,
  receiver_confirmed_at timestamptz,
  closed_at timestamptz,
  closed_by uuid REFERENCES sasco.users(id),
  cancelled_at timestamptz,
  cancelled_by uuid REFERENCES sasco.users(id),
  cancel_reason varchar(500),
  note varchar(1000) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  UNIQUE (warehouse_id, id),
  CHECK (cutoff_at >= started_at),
  CHECK (previous_audit_id IS DISTINCT FROM id),
  CHECK ((opening_source = 'previous_handover') = (previous_audit_id IS NOT NULL)),
  CHECK ((counted_at IS NULL) = (counted_by IS NULL)),
  CHECK ((closed_at IS NULL) = (closed_by IS NULL)),
  CHECK (status NOT IN ('counted', 'closed') OR
    (counted_at IS NOT NULL AND snapshot_at IS NOT NULL AND selected_run_id IS NOT NULL)),
  CHECK ((status = 'closed') = (closed_at IS NOT NULL)),
  CHECK (status <> 'closed' OR (receiver_id IS NOT NULL AND handover_basis IS NOT NULL
    AND giver_confirmed_at IS NOT NULL AND receiver_confirmed_at IS NOT NULL)),
  CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL)),
  CHECK ((cancelled_at IS NULL) = (cancelled_by IS NULL)),
  CHECK (status <> 'cancelled' OR nullif(btrim(cancel_reason), '') IS NOT NULL),
  FOREIGN KEY (warehouse_id, area_id) REFERENCES sasco.warehouse_areas(warehouse_id, id),
  FOREIGN KEY (warehouse_id, previous_audit_id) REFERENCES sasco.inventory_audits(warehouse_id, id)
);
CREATE UNIQUE INDEX inventory_audits_code_unique ON sasco.inventory_audits(lower(code));
CREATE INDEX inventory_audits_history ON sasco.inventory_audits(warehouse_id, business_date DESC, shift_id);
CREATE INDEX inventory_audits_status ON sasco.inventory_audits(status, cutoff_at);
-- Không ngăn phiên kho và phiên khu vực bằng unique đơn giản; trigger bên dưới khóa kho để chống overlap.
CREATE UNIQUE INDEX inventory_audits_successor ON sasco.inventory_audits(previous_audit_id)
  WHERE previous_audit_id IS NOT NULL AND status <> 'cancelled';

-- Snapshot thông tin hiển thị để đổi tên SKU/danh mục sau này không đổi biên bản cũ.
CREATE TABLE sasco.inventory_audit_lines (
  id uuid PRIMARY KEY,
  audit_id uuid NOT NULL REFERENCES sasco.inventory_audits(id),
  sku_id uuid NOT NULL,
  sku_code varchar(100) NOT NULL,
  product_name varchar(250) NOT NULL,
  group_name varchar(150) NOT NULL DEFAULT '',
  unit_name varchar(50) NOT NULL,
  opening_quantity integer NOT NULL CHECK (opening_quantity >= 0),
  receipt_quantity integer NOT NULL DEFAULT 0 CHECK (receipt_quantity >= 0),
  return_quantity integer NOT NULL DEFAULT 0 CHECK (return_quantity >= 0),
  sold_quantity integer NOT NULL DEFAULT 0 CHECK (sold_quantity >= 0),
  issue_quantity integer NOT NULL DEFAULT 0 CHECK (issue_quantity >= 0),
  adjustment_quantity integer NOT NULL DEFAULT 0,
  expected_quantity integer GENERATED ALWAYS AS
    (opening_quantity + receipt_quantity + return_quantity - sold_quantity - issue_quantity + adjustment_quantity) STORED,
  actual_quantity integer CHECK (actual_quantity >= 0),
  difference_quantity integer GENERATED ALWAYS AS
    (actual_quantity - (opening_quantity + receipt_quantity + return_quantity - sold_quantity - issue_quantity + adjustment_quantity)) STORED,
  handover_quantity integer CHECK (handover_quantity >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  UNIQUE (audit_id, sku_id),
  CHECK (expected_quantity >= 0)
);

-- Danh sách EPC tại các mốc; cùng EPC có thể có mặt cả đầu ca, dự kiến và bàn giao.
CREATE TABLE sasco.inventory_audit_tags (
  id uuid PRIMARY KEY,
  audit_id uuid NOT NULL,
  sku_id uuid NOT NULL,
  tag_id uuid NOT NULL REFERENCES sasco.rfid_tags(id),
  epc varchar(64) NOT NULL CHECK (epc = upper(btrim(epc)) AND epc <> ''),
  snapshot_kind varchar(20) NOT NULL CHECK (snapshot_kind IN ('opening', 'expected', 'handover')),
  tag_status varchar(20) NOT NULL CHECK (tag_status IN ('created', 'in_stock', 'sold', 'lost', 'void')),
  last_seen_at timestamptz,
  last_seen_location varchar(250),
  last_seen_device varchar(100),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  FOREIGN KEY (audit_id, sku_id) REFERENCES sasco.inventory_audit_lines(audit_id, sku_id),
  FOREIGN KEY (tag_id, sku_id, epc) REFERENCES sasco.rfid_tags(id, sku_id, epc),
  UNIQUE (audit_id, snapshot_kind, epc),
  UNIQUE (audit_id, snapshot_kind, tag_id)
);
CREATE INDEX inventory_audit_tags_sku ON sasco.inventory_audit_tags(audit_id, snapshot_kind, sku_id);

-- Bản chụp biến động đã có hiệu lực trong [started_at, cutoff_at).
-- Một dòng tương ứng một SKU của chứng từ; EPC chi tiết nằm ở bảng con.
CREATE TABLE sasco.inventory_audit_movements (
  id uuid PRIMARY KEY,
  audit_id uuid NOT NULL,
  sku_id uuid NOT NULL,
  movement_id uuid REFERENCES sasco.inventory_movements(id),
  bucket varchar(20) NOT NULL CHECK (bucket IN ('receipt', 'return', 'sale', 'issue', 'adjustment')),
  quantity_change integer NOT NULL CHECK (quantity_change <> 0),
  effective_at timestamptz NOT NULL,
  source_system varchar(50) NOT NULL CHECK (btrim(source_system) <> ''),
  source_type varchar(30) NOT NULL CHECK (btrim(source_type) <> ''),
  source_id varchar(100) NOT NULL CHECK (btrim(source_id) <> ''),
  source_line_id varchar(100) NOT NULL CHECK (btrim(source_line_id) <> ''),
  document_code varchar(100) NOT NULL,
  operator_name varchar(150),
  counter_code varchar(100),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  UNIQUE (audit_id, id),
  UNIQUE (audit_id, id, sku_id),
  UNIQUE (audit_id, source_system, source_type, source_id, source_line_id),
  FOREIGN KEY (audit_id, sku_id) REFERENCES sasco.inventory_audit_lines(audit_id, sku_id),
  CHECK ((bucket IN ('receipt', 'return') AND quantity_change > 0)
    OR (bucket IN ('sale', 'issue') AND quantity_change < 0) OR bucket = 'adjustment')
);
CREATE INDEX inventory_audit_movements_list ON sasco.inventory_audit_movements(audit_id, bucket, effective_at);
CREATE UNIQUE INDEX inventory_audit_movements_ledger_unique ON sasco.inventory_audit_movements(audit_id, movement_id)
  WHERE movement_id IS NOT NULL;
CREATE TABLE sasco.inventory_audit_movement_tags (
  id uuid PRIMARY KEY,
  audit_id uuid NOT NULL,
  movement_snapshot_id uuid NOT NULL,
  sku_id uuid NOT NULL,
  tag_id uuid NOT NULL REFERENCES sasco.rfid_tags(id),
  epc varchar(64) NOT NULL CHECK (epc = upper(btrim(epc)) AND epc <> ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  FOREIGN KEY (audit_id, movement_snapshot_id, sku_id) REFERENCES sasco.inventory_audit_movements(audit_id, id, sku_id),
  FOREIGN KEY (tag_id, sku_id, epc) REFERENCES sasco.rfid_tags(id, sku_id, epc),
  UNIQUE (movement_snapshot_id, tag_id),
  UNIQUE (movement_snapshot_id, epc)
);

CREATE TABLE sasco.inventory_audit_scan_runs (
  id uuid PRIMARY KEY,
  audit_id uuid NOT NULL REFERENCES sasco.inventory_audits(id),
  run_no integer NOT NULL CHECK (run_no > 0),
  status varchar(20) NOT NULL DEFAULT 'scanning' CHECK (status IN ('scanning', 'paused', 'completed', 'discarded')),
  device_code varchar(100) NOT NULL CHECK (btrim(device_code) <> ''),
  started_at timestamptz NOT NULL,
  finished_at timestamptz,
  manual_count integer CHECK (manual_count >= 0),
  note varchar(500) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  UNIQUE (audit_id, id),
  UNIQUE (audit_id, run_no),
  CHECK (finished_at IS NULL OR finished_at >= started_at),
  CHECK ((status IN ('completed', 'discarded')) = (finished_at IS NOT NULL))
);
CREATE UNIQUE INDEX inventory_audit_scan_runs_active ON sasco.inventory_audit_scan_runs(audit_id)
  WHERE status IN ('scanning', 'paused');
ALTER TABLE sasco.inventory_audits ADD CONSTRAINT inventory_audits_selected_run_fk
  FOREIGN KEY (id, selected_run_id) REFERENCES sasco.inventory_audit_scan_runs(audit_id, id);

CREATE TABLE sasco.inventory_audit_scan_reads (
  id uuid PRIMARY KEY,
  audit_id uuid NOT NULL,
  run_id uuid NOT NULL,
  epc varchar(64) NOT NULL CHECK (epc = upper(btrim(epc)) AND epc <> ''),
  tag_id uuid REFERENCES sasco.rfid_tags(id),
  sku_id uuid,
  classification varchar(20) NOT NULL CHECK (classification IN
    ('valid', 'sold', 'unknown', 'wrong_location', 'invalid_status')),
  tag_status varchar(20) CHECK (tag_status IN ('created', 'in_stock', 'sold', 'lost', 'void')),
  first_read_at timestamptz NOT NULL,
  last_read_at timestamptz NOT NULL,
  read_count integer NOT NULL DEFAULT 1 CHECK (read_count > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  FOREIGN KEY (audit_id, run_id) REFERENCES sasco.inventory_audit_scan_runs(audit_id, id),
  FOREIGN KEY (tag_id, sku_id, epc) REFERENCES sasco.rfid_tags(id, sku_id, epc),
  UNIQUE (run_id, epc),
  CHECK (last_read_at >= first_read_at),
  CHECK ((classification = 'unknown' AND tag_id IS NULL AND sku_id IS NULL AND tag_status IS NULL)
    OR (classification <> 'unknown' AND tag_id IS NOT NULL AND sku_id IS NOT NULL AND tag_status IS NOT NULL)),
  CHECK (classification <> 'valid' OR tag_status = 'in_stock'),
  CHECK (classification <> 'sold' OR tag_status = 'sold')
);
CREATE INDEX inventory_audit_scan_reads_result ON sasco.inventory_audit_scan_reads(audit_id, run_id, classification, sku_id);

CREATE TABLE sasco.inventory_audit_discrepancies (
  id uuid PRIMARY KEY,
  audit_id uuid NOT NULL REFERENCES sasco.inventory_audits(id),
  run_id uuid NOT NULL,
  epc varchar(64) NOT NULL CHECK (epc = upper(btrim(epc)) AND epc <> ''),
  tag_id uuid REFERENCES sasco.rfid_tags(id),
  sku_id uuid,
  kind varchar(20) NOT NULL CHECK (kind IN ('missing', 'unexpected', 'wrong_location', 'unknown', 'invalid_status')),
  status varchar(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'recount', 'resolved', 'accepted')),
  reason_code varchar(30) CHECK (reason_code IN
    ('missed_read', 'unpaid_exit', 'wrong_location', 'late_transaction', 'damaged_tag', 'unknown_tag', 'other')),
  reason_note varchar(1000) NOT NULL DEFAULT '',
  last_seen_at timestamptz,
  last_seen_location varchar(250),
  last_seen_device varchar(100),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES sasco.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  FOREIGN KEY (audit_id, run_id) REFERENCES sasco.inventory_audit_scan_runs(audit_id, id),
  FOREIGN KEY (tag_id, sku_id, epc) REFERENCES sasco.rfid_tags(id, sku_id, epc),
  UNIQUE (audit_id, id),
  UNIQUE (audit_id, run_id, epc),
  CHECK (kind <> 'missing' OR (tag_id IS NOT NULL AND sku_id IS NOT NULL)),
  CHECK ((status IN ('resolved', 'accepted')) = (resolved_at IS NOT NULL)),
  CHECK ((resolved_at IS NULL) = (resolved_by IS NULL)),
  CHECK (status NOT IN ('resolved', 'accepted') OR reason_code IS NOT NULL),
  CHECK (reason_code IS DISTINCT FROM 'other' OR btrim(reason_note) <> '')
);
CREATE INDEX inventory_audit_discrepancies_list ON sasco.inventory_audit_discrepancies(audit_id, run_id, status);

-- Liên kết chứng cứ từ hệ thống cổng/POS, chưa tạo cả phân hệ EAS hoặc POS.
CREATE TABLE sasco.inventory_audit_evidence (
  id uuid PRIMARY KEY,
  audit_id uuid NOT NULL,
  discrepancy_id uuid NOT NULL,
  source_system varchar(50) NOT NULL CHECK (btrim(source_system) <> ''),
  source_type varchar(30) NOT NULL CHECK (source_type IN ('gate_alert', 'sale', 'receipt', 'note')),
  source_id varchar(100) NOT NULL CHECK (btrim(source_id) <> ''),
  occurred_at timestamptz NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  FOREIGN KEY (audit_id, discrepancy_id) REFERENCES sasco.inventory_audit_discrepancies(audit_id, id),
  UNIQUE (discrepancy_id, source_system, source_type, source_id)
);

-- Một đề nghị cho từng EPC chênh lệch; không tự cộng/trừ inventory_balances.
CREATE TABLE sasco.inventory_audit_adjustments (
  id uuid PRIMARY KEY,
  audit_id uuid NOT NULL,
  discrepancy_id uuid NOT NULL,
  quantity_change smallint NOT NULL CHECK (quantity_change IN (-1, 1)),
  status varchar(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'applied')),
  reason varchar(1000) NOT NULL CHECK (btrim(reason) <> ''),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES sasco.users(id),
  applied_at timestamptz,
  applied_by uuid REFERENCES sasco.users(id),
  movement_id uuid REFERENCES sasco.inventory_movements(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id),
  FOREIGN KEY (audit_id, discrepancy_id) REFERENCES sasco.inventory_audit_discrepancies(audit_id, id),
  CHECK ((status <> 'pending') = (reviewed_at IS NOT NULL)),
  CHECK ((reviewed_at IS NULL) = (reviewed_by IS NULL)),
  CHECK ((status = 'applied') = (applied_at IS NOT NULL)),
  CHECK ((applied_at IS NULL) = (applied_by IS NULL)),
  CHECK ((status = 'applied') = (movement_id IS NOT NULL))
);
CREATE UNIQUE INDEX inventory_audit_adjustments_effective ON sasco.inventory_audit_adjustments(discrepancy_id)
  WHERE status <> 'rejected';
CREATE INDEX inventory_audit_adjustments_movement ON sasco.inventory_audit_adjustments(movement_id);

-- Lịch sử nghiệp vụ chỉ thêm, độc lập updated_at của header.
CREATE TABLE sasco.inventory_audit_events (
  id uuid PRIMARY KEY,
  audit_id uuid NOT NULL REFERENCES sasco.inventory_audits(id),
  event_type varchar(30) NOT NULL CHECK (event_type IN
    ('created', 'snapshot_taken', 'scan_started', 'scan_completed', 'reconciled',
     'discrepancy_resolved', 'adjustment_reviewed', 'adjustment_applied', 'counted', 'closed', 'cancelled')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid NOT NULL REFERENCES sasco.users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid NOT NULL REFERENCES sasco.users(id)
);
CREATE INDEX inventory_audit_events_history ON sasco.inventory_audit_events(audit_id, created_at, id);

-- Khóa phiên cha trước khi ghi bảng con để không ghi lọt trong lúc chốt phiên.
CREATE FUNCTION sasco.guard_inventory_audit_child() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_status text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.audit_id IS DISTINCT FROM OLD.audit_id THEN
    RAISE EXCEPTION 'Cannot move an audit record to another session' USING ERRCODE = '23514';
  END IF;
  SELECT status INTO parent_status FROM sasco.inventory_audits
    WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.audit_id ELSE NEW.audit_id END FOR UPDATE;
  IF parent_status IN ('closed', 'cancelled') THEN
    RAISE EXCEPTION 'Finalized audit is read only' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION sasco.guard_inventory_audit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE previous sasco.inventory_audits; run_status text;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.status IN ('closed', 'cancelled') THEN
    RAISE EXCEPTION 'Finalized audit is read only' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF TG_OP = 'INSERT' AND NEW.status <> 'draft' THEN
    RAISE EXCEPTION 'Audit must start as draft' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF ROW(NEW.warehouse_id, NEW.area_id, NEW.shift_id, NEW.business_date, NEW.started_at, NEW.cutoff_at,
      NEW.previous_audit_id, NEW.opening_source) IS DISTINCT FROM
      ROW(OLD.warehouse_id, OLD.area_id, OLD.shift_id, OLD.business_date, OLD.started_at, OLD.cutoff_at,
      OLD.previous_audit_id, OLD.opening_source) THEN
      RAISE EXCEPTION 'Audit scope and cutoff cannot change; cancel and create a new session' USING ERRCODE = '23514';
    END IF;
    IF NEW.status <> OLD.status AND NOT (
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
  IF NEW.status NOT IN ('closed', 'cancelled') AND EXISTS (
    SELECT 1 FROM sasco.inventory_audits a WHERE a.id <> NEW.id AND a.warehouse_id = NEW.warehouse_id
      AND a.status NOT IN ('closed', 'cancelled')
      AND (a.area_id IS NULL OR NEW.area_id IS NULL OR a.area_id = NEW.area_id)
  ) THEN
    RAISE EXCEPTION 'Another active audit overlaps this scope' USING ERRCODE = '23514';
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
CREATE TRIGGER inventory_audits_guard BEFORE INSERT OR UPDATE OR DELETE ON sasco.inventory_audits
  FOR EACH ROW EXECUTE FUNCTION sasco.guard_inventory_audit();

CREATE FUNCTION sasco.reject_inventory_audit_event_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Audit events are append only' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER inventory_audit_events_immutable BEFORE UPDATE OR DELETE ON sasco.inventory_audit_events
  FOR EACH ROW EXECUTE FUNCTION sasco.reject_inventory_audit_event_change();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['warehouse_areas', 'inventory_tag_locations', 'inventory_audits',
    'inventory_audit_lines', 'inventory_audit_tags', 'inventory_audit_movements',
    'inventory_audit_movement_tags', 'inventory_audit_scan_runs', 'inventory_audit_scan_reads',
    'inventory_audit_discrepancies', 'inventory_audit_evidence', 'inventory_audit_adjustments']
  LOOP
    EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE ON sasco.%I FOR EACH ROW EXECUTE FUNCTION sasco.touch_updated_at()', t || '_touch', t);
    IF t NOT IN ('warehouse_areas', 'inventory_tag_locations', 'inventory_audits') THEN
      EXECUTE format('CREATE TRIGGER %I BEFORE INSERT OR UPDATE OR DELETE ON sasco.%I FOR EACH ROW EXECUTE FUNCTION sasco.guard_inventory_audit_child()', t || '_guard', t);
    END IF;
  END LOOP;
END;
$$;

COMMENT ON TABLE sasco.inventory_audits IS 'Phiên kiểm kê và biên bản giao ca; số lượng tại thời điểm chốt, không phải tồn hiện tại.';
COMMENT ON TABLE sasco.inventory_audit_movements IS 'Snapshot biến động có hiệu lực; không tự ghi sổ hoặc trừ tồn lần nữa.';
COMMENT ON COLUMN sasco.inventory_audit_lines.adjustment_quantity IS 'Điều chỉnh có hiệu lực trước cutoff; không gồm điều chỉnh xử lý kết quả phiên này.';
COMMENT ON COLUMN sasco.inventory_audit_lines.handover_quantity IS 'Tồn bàn giao tách biệt tồn thực tế và tồn dự kiến, theo handover_basis.';
