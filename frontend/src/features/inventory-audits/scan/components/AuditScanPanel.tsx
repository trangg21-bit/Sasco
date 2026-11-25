import { useState } from "react";
import { ScanLine, CheckCheck, RotateCcw } from "lucide-react";
import { CommonTable, ComboSelect, FilterBar, type FilterValues } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { Progress } from "@/components/app/KpiCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/components/app/AuthProvider";
import { Permission } from "@/lib/admin-api";
import {
  AuditAction,
  AuditRead,
  AuditStatus,
  AUDIT_READ_MAP,
  AuditScanStatus,
} from "@/constants/inventory-audit.constants";
import { useAuditMutation } from "@/hooks/inventory-audit.hooks";
import { inventoryAuditService } from "@/services/inventory-audit.service";
import type { AuditDetail } from "@/types/inventory-audit.types";
import { CarinaReader } from "@/components/app/CarinaReader";

export function AuditScanPanel({ detail }: { detail: AuditDetail }) {
  const auth = useAuth();
  const [device, setDevice] = useState("RFID-POC");
  const [epcs, setEpcs] = useState("");
  const [manual, setManual] = useState("");
  const [viewRunId, setViewRunId] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterValues>({});
  const mutation = useAuditMutation();
  const a = detail.audit;
  const currentRun = detail.runs.find((r) => r.id === a.selectedRunId);
  const run = detail.runs.find((r) => r.id === (viewRunId ?? a.selectedRunId));
  const counting =
    a.status === AuditStatus.Counting && currentRun?.status === AuditScanStatus.Scanning;
  const canWrite =
    auth.can(Permission.AuditsWrite) &&
    ![
      AuditStatus.Scheduled,
      AuditStatus.Working,
      AuditStatus.Closed,
      AuditStatus.Cancelled,
    ].includes(a.status as typeof AuditStatus.Closed | typeof AuditStatus.Cancelled);
  const reads = detail.reads.filter((r) => r.runId === run?.id);
  const valid = reads.filter((r) => r.classification === AuditRead.Valid).length;
  const expected = detail.lines.reduce((n, l) => n + l.expectedQuantity, 0);

  const getSkuName = (r: (typeof detail.reads)[number]) => {
    if (r.skuName) return r.skuName;
    if (r.productName) return r.productName;
    if (r.skuId) {
      const line = detail.lines.find((l) => l.skuId === r.skuId);
      if (line) return line.productName;
    }
    return "—";
  };

  const getWarehouse = (r: (typeof detail.reads)[number]) =>
    r.warehouseName ||
    (r.classification !== AuditRead.Unknown ? detail.audit.warehouseName : null) ||
    "—";

  const getArea = (r: (typeof detail.reads)[number]) => {
    if (r.areaName) return r.areaName;
    if (r.classification === AuditRead.Unknown) return "—";
    const tag = detail.tags.find((t) => t.epc === r.epc);
    if (tag?.lastSeenLocation) return tag.lastSeenLocation;
    if (detail.audit.areaName) return detail.audit.areaName;
    return "—";
  };

  const q = String(filters["q"] ?? "").toUpperCase();
  const rows = reads.filter(
    (r) =>
      (r.epc.includes(q) ||
        getSkuName(r).toUpperCase().includes(q) ||
        getWarehouse(r).toUpperCase().includes(q) ||
        getArea(r).toUpperCase().includes(q)) &&
      (!filters["classification"] || r.classification === filters["classification"]),
  );
  const batch = epcs
    .split(/[\s,;]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const action = (
    kind: (typeof AuditAction)[keyof typeof AuditAction],
    data: unknown,
    message: string,
    done?: () => void,
  ) =>
    mutation.mutate({
      run: () => inventoryAuditService.action(a.id, kind, data),
      message,
      ...(done ? { done } : {}),
    });
  return (
    <>
      <Panel>
        <div className="grid gap-5 p-5 lg:grid-cols-2">
          <div className="space-y-4">
            <div>
              <h2 className="font-semibold">Quét kiểm kê RFID</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Nhập EPC từ đầu đọc dạng bàn phím hoặc dán danh sách, mỗi mã cách nhau bằng dòng
                hoặc dấu phẩy.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="audit-device">Thiết bị / nguồn đọc</Label>
              <Input
                id="audit-device"
                value={device}
                maxLength={100}
                onChange={(e) => setDevice(e.target.value)}
                disabled={counting || !canWrite}
              />
            </div>
            {canWrite && !counting && (
              <Button
                disabled={mutation.isPending || !device.trim()}
                onClick={() =>
                  action(
                    AuditAction.StartScan,
                    { deviceCode: device.trim() },
                    "Đã mở lượt quét mới",
                    () => setViewRunId(null),
                  )
                }
              >
                {currentRun ? <RotateCcw /> : <ScanLine />}
                {currentRun ? "Quét lại toàn bộ" : "Bắt đầu quét"}
              </Button>
            )}
            {canWrite && counting && (
              <>
                <CarinaReader
                  onEpc={(epc) =>
                    setEpcs((current) =>
                      [...new Set([...current.split(/[\s,;]+/).filter(Boolean), epc])].join("\n"),
                    )
                  }
                />
                <div className="space-y-2">
                  <Label htmlFor="audit-epcs">EPC nhận được</Label>
                  <Textarea
                    id="audit-epcs"
                    value={epcs}
                    onChange={(e) => setEpcs(e.target.value)}
                    rows={5}
                    maxLength={33000}
                    placeholder="E280…&#10;E280…"
                  />
                </div>
                <Button
                  disabled={mutation.isPending || batch.length === 0 || batch.length > 500}
                  onClick={() =>
                    action(
                      AuditAction.Reads,
                      { runId: currentRun.id, epcs: batch },
                      "Đã ghi nhận dữ liệu quét",
                      () => setEpcs(""),
                    )
                  }
                >
                  <ScanLine />
                  Ghi nhận EPC ({batch.length})
                </Button>
                {batch.length > 500 && (
                  <p role="alert" className="text-sm text-destructive">
                    Mỗi lần nhận tối đa 500 EPC.
                  </p>
                )}
                <div className="space-y-2">
                  <Label htmlFor="manual-count">Số đếm tay đối chứng (tùy chọn)</Label>
                  <Input
                    id="manual-count"
                    type="number"
                    min={0}
                    step={1}
                    value={manual}
                    onChange={(e) => setManual(e.target.value)}
                  />
                </div>
                <Button
                  variant="outline"
                  disabled={
                    mutation.isPending ||
                    batch.length > 0 ||
                    (manual !== "" && (!Number.isInteger(Number(manual)) || Number(manual) < 0))
                  }
                  onClick={() =>
                    action(
                      AuditAction.Complete,
                      { runId: currentRun.id, manualCount: manual === "" ? null : Number(manual) },
                      "Đã kết thúc quét và đối chiếu EPC",
                    )
                  }
                >
                  <CheckCheck />
                  Kết thúc & đối chiếu
                </Button>
                {batch.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Ghi nhận hoặc xóa các EPC đang nhập trước khi kết thúc.
                  </p>
                )}
              </>
            )}
          </div>
          <div className="space-y-4 rounded-xl border border-border bg-muted/30 p-4">
            <Label>Lịch sử lượt quét</Label>
            <ComboSelect
              value={run?.id ?? null}
              options={detail.runs.map((r) => ({
                value: r.id,
                label: `Lượt ${r.runNo} · ${r.deviceCode} · ${r.finishedAt ? "Đã kết thúc" : "Đang quét"}`,
              }))}
              onChange={(v) => setViewRunId(v ? String(v) : null)}
              placeholder="Chưa có lượt quét"
            />
            <p className="text-3xl font-semibold num">
              {valid.toLocaleString("vi-VN")}{" "}
              <span className="text-base font-normal text-muted-foreground">
                / {expected.toLocaleString("vi-VN")} dự kiến
              </span>
            </p>
            <Progress value={expected ? Math.min(100, (valid / expected) * 100) : 0} />
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <dt className="text-muted-foreground">EPC duy nhất đã đọc</dt>
              <dd className="text-right num">{reads.length}</dd>
              <dt className="text-muted-foreground">Số lượng thiếu</dt>
              <dd className="text-right num font-semibold text-destructive">
                {Math.max(0, expected - valid).toLocaleString("vi-VN")}
              </dd>
              <dt className="text-muted-foreground">Đã bán, không tính tồn</dt>
              <dd className="text-right num">
                {reads.filter((r) => r.classification === AuditRead.Sold).length}
              </dd>
              <dt className="text-muted-foreground">Ngoại lệ cần kiểm tra</dt>
              <dd className="text-right num">
                {
                  reads.filter(
                    (r) =>
                      r.classification !== AuditRead.Valid && r.classification !== AuditRead.Sold,
                  ).length
                }
              </dd>
              <dt className="text-muted-foreground">Số đếm tay</dt>
              <dd className="text-right num">{run?.manualCount ?? "—"}</dd>
              <dt className="text-muted-foreground">Thời gian quét</dt>
              <dd className="text-right num">
                {run?.finishedAt
                  ? `${Math.max(0, Math.round((new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime()) / 1000))} giây`
                  : "Chưa kết thúc"}
              </dd>
            </dl>
            <p className="text-xs leading-relaxed text-muted-foreground">
              EPC đọc lặp chỉ tính một đơn vị. Quét lại toàn bộ tạo lượt riêng, giữ lịch sử và thay
              thế kết quả đối chiếu. Kho tạm dừng đồng bộ giao dịch trong lúc kiểm kê.
            </p>
          </div>
        </div>
      </Panel>
      <Panel className="mt-4">
        <FilterBar
          filters={[
            { key: "q", type: "text", placeholder: "Tìm EPC, tên SKU, kho, quầy" },
            {
              key: "classification",
              type: "select",
              placeholder: "Loại kết quả",
              options: Object.entries(AUDIT_READ_MAP).map(([value, item]) => ({
                value,
                label: item.label,
              })),
            },
          ]}
          onSearch={setFilters}
        />
        <CommonTable
          data={rows}
          rowKey="id"
          minWidth={1050}
          minHeight={250}
          emptyText="Chưa nhận EPC trong lượt quét này."
          columns={[
            { key: "epc", title: "EPC", primary: true, allowCopy: true },
            {
              key: "skuName",
              title: "Tên SKU",
              render: (r) => {
                const name = getSkuName(r);
                return name === "—" ? <span className="text-muted-foreground">—</span> : name;
              },
            },
            { key: "warehouseName", title: "Kho", render: (r) => getWarehouse(r) },
            {
              key: "areaName",
              title: "Quầy",
              render: (r) => {
                const area = getArea(r);
                return area === "—" ? <span className="text-muted-foreground">—</span> : area;
              },
            },
            { key: "classification", title: "Kết quả", type: "status", statusMap: AUDIT_READ_MAP },
            { key: "readCount", title: "Lần đọc", type: "number" },
            { key: "firstReadAt", title: "Đọc lần đầu", type: "datetime" },
            { key: "lastReadAt", title: "Đọc gần nhất", type: "datetime" },
          ]}
        />
      </Panel>
    </>
  );
}
