import { useRef, useState } from "react";
import {
  AlertTriangle,
  ClipboardCheck,
  FileSpreadsheet,
  History,
  MapPin,
  PackageMinus,
  PackagePlus,
  Printer,
  Receipt,
  ShoppingBag,
  Wallet,
  UserCheck,
} from "lucide-react";
import { CommonTable } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { KpiCard, KpiRow } from "@/components/app/KpiCard";
import { StatusBadge } from "@/components/app/StatusBadge";
import { fmtVnd } from "@/lib/format";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AuditBasis,
  AuditBucket,
  AuditStatus,
  AUDIT_EVENT_LABEL,
} from "@/constants/inventory-audit.constants";
import type { AuditDetail } from "@/types/inventory-audit.types";
import { downloadAuditExcel } from "../../shared/audit-export";
import {
  buildHandoverReport,
  scopeHandoverDetail,
  formatHandoverDate as date,
} from "../handover-report";
import { HandoverStockTable } from "./HandoverStockTable";
import { HandoverPrintDialog } from "./HandoverPrintDialog";
import { HandoverDiscrepancyTable } from "./HandoverDiscrepancyTable";
import { HandoverSignatureMark } from "./HandoverSignatureMark";

const quantity = (value: number | null) => (value === null ? "—" : value.toLocaleString("vi-VN"));

export function AuditHandoverPanel({ detail }: { detail: AuditDetail }) {
  const a = detail.audit;
  const report = buildHandoverReport(detail);
  const saleMovements = detail.movements.filter((m) => m.bucket === AuditBucket.Sale);
  const salesOrderCount =
    detail.salesSummary?.orderCount ??
    new Set(saleMovements.map((m) => m.documentCode || m.sourceId || m.id)).size;
  const salesItemCount =
    detail.salesSummary?.itemCount ??
    saleMovements.reduce((sum, m) => sum + Math.abs(m.quantityChange), 0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [selectedArea, setSelectedArea] = useState<string | null>(null);
  const areaDialogRef = useRef<HTMLDivElement>(null);
  const closed = a.status === AuditStatus.Closed;
  const exportReport = () => {
    const handoverBasisLabel =
      a.handoverBasis === AuditBasis.System
        ? "Theo sổ hệ thống"
        : a.handoverBasis === AuditBasis.AdjustedActual
          ? "Theo thực tế đã điều chỉnh"
          : "Chưa chốt";
    downloadAuditExcel(`${a.code}-bao-cao-ban-giao`, [
      {
        name: "Tổng hợp bàn giao",
        title: `SASCO · BÁO CÁO TỒN & BÀN GIAO CA (${a.code})`,
        metadata: [
          ["Cửa hàng / kho", a.warehouseName],
          ["Phạm vi", a.areaName ?? "Toàn kho / cửa hàng"],
          ["Ca làm việc", a.shiftName],
          ["Chốt số liệu", date(a.cutoffAt)],
          ["Hoàn tất bàn giao", date(a.closedAt)],
          ["Cơ sở bàn giao", handoverBasisLabel],
          ["Người giao ca", `${a.giverName} (${date(a.giverConfirmedAt)})`],
          ["Người nhận ca", `${a.receiverName} (${date(a.receiverConfirmedAt)})`],
          [
            "Trạng thái",
            closed
              ? "Đã bàn giao"
              : a.status === AuditStatus.Cancelled
                ? "Phiên đã hủy"
                : "Kết quả tạm tính",
          ],
          ["Ghi chú phiên", a.note || "Không có"],
        ],
        tables: [
          {
            title: "Tổng hợp theo quầy / khu vực",
            headers: ["Quầy / khu vực", "Dự kiến", "Thực đếm hợp lệ", "Thiếu", "Thừa", "SKU thiếu"],
            rows: report.areas.map((r) => [
              r.areaName,
              r.expected,
              r.actual,
              r.missing,
              r.extra,
              report.completed ? r.missingSkus : null,
            ]),
          },
        ],
      },
      {
        name: "Chi tiết theo SKU",
        title: `CHI TIẾT ĐỐI CHIẾU & BÀN GIAO THEO SKU · ${a.code}`,
        tables: [
          {
            headers: [
              "Mã SKU",
              "Tên hàng",
              "Nhóm hàng",
              "ĐVT",
              "Đầu ca",
              "Nhập",
              "Trả lại",
              "Đã bán",
              "Xuất",
              "Điều chỉnh",
              "Dự kiến",
              "Thực đếm hợp lệ",
              "Thiếu theo SKU",
              "Thừa theo SKU",
              "Bàn giao",
            ],
            rows: detail.lines.map((l) => [
              l.skuCode,
              l.productName,
              l.groupName,
              l.unitName,
              l.openingQuantity,
              l.receiptQuantity,
              l.returnQuantity,
              l.soldQuantity,
              l.issueQuantity,
              l.adjustmentQuantity,
              l.expectedQuantity,
              l.actualQuantity,
              l.actualQuantity === null ? null : Math.max(0, l.expectedQuantity - l.actualQuantity),
              l.actualQuantity === null ? null : Math.max(0, l.actualQuantity - l.expectedQuantity),
              l.handoverQuantity,
            ]),
          },
        ],
      },
    ]);
  };

  return (
    <>
      <Panel className="mb-4">
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">Báo cáo tồn & bàn giao ca</h2>
              <StatusBadge
                status={
                  closed
                    ? "Đã bàn giao"
                    : a.status === AuditStatus.Cancelled
                      ? "Phiên đã hủy"
                      : "Kết quả tạm tính"
                }
                tone={closed ? "success" : "warning"}
              />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {a.warehouseName} · {a.areaName ?? "Toàn kho / cửa hàng"} · {a.shiftName}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Chốt số liệu: {date(a.cutoffAt)} · Hoàn tất bàn giao: {date(a.closedAt)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setHistoryOpen(true)}>
              <History />
              Lịch sử
            </Button>
            <Button variant="outline" onClick={exportReport}>
              <FileSpreadsheet />
              Xuất Excel
            </Button>
            <Button onClick={() => setPrintOpen(true)}>
              <Printer />
              In biên bản
            </Button>
          </div>
        </div>
      </Panel>

      <KpiRow className="sm:grid-cols-2 xl:grid-cols-5">
        <KpiCard
          size="sm"
          icon={PackageMinus}
          label="Hàng thiếu"
          value={quantity(report.missing)}
          tone="danger"
          hint="Cộng thiếu theo từng quầy / SKU"
        />
        <KpiCard
          size="sm"
          icon={PackagePlus}
          label="Hàng thừa"
          value={quantity(report.extra)}
          tone="warning"
          hint="Không bù trừ với hàng thiếu"
        />
        <KpiCard
          size="sm"
          icon={Receipt}
          label="Số hóa đơn"
          value={quantity(salesOrderCount)}
          hint="Hóa đơn bán hàng trong ca"
        />
        <KpiCard
          size="sm"
          icon={ShoppingBag}
          label="Số hàng đã bán"
          value={quantity(salesItemCount)}
          tone="success"
          hint="Tổng số lượng sản phẩm đã bán trong ca"
        />
        <KpiCard
          size="sm"
          icon={Wallet}
          label="Doanh thu trong ca"
          value={detail.salesSummary ? fmtVnd(detail.salesSummary.revenue) : "—"}
          tone="success"
          hint={
            detail.salesSummary ? "Tổng doanh thu bán hàng trong ca" : "Chưa có dữ liệu doanh thu"
          }
        />
      </KpiRow>

      <Panel className="mb-4">
        <div className="border-b px-5 py-4">
          <h3 className="font-semibold">Xác nhận & thông tin bàn giao</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Theo dõi xác nhận của hai bên. Thao tác kiểm đếm và xác nhận bàn giao thực hiện trên
            súng RFID.
          </p>
        </div>
        <div className="grid gap-4 p-5 md:grid-cols-3">
          {[
            { label: "Người giao ca", name: a.giverName, at: a.giverConfirmedAt, signature: a.giverSignature },
            { label: "Người nhận ca", name: a.receiverName, at: a.receiverConfirmedAt, signature: a.receiverSignature },
          ].map((person) => (
            <div key={person.label} className="rounded-xl border p-4">
              <div className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
                <UserCheck className="size-4" />
                {person.label}
              </div>
              <p className="font-semibold">{person.name}</p>
              <p className="my-2 text-xs text-muted-foreground">{date(person.at)}</p>
              <StatusBadge
                status={person.at ? "Đã xác nhận" : "Chờ xác nhận"}
                tone={person.at ? "success" : "neutral"}
              />
              {person.signature?.length ? (
                <div className="mt-3 rounded-lg border border-dashed bg-muted/15 px-3 py-1.5">
                  <HandoverSignatureMark signature={person.signature} label={person.label.toLowerCase()} />
                </div>
              ) : null}
            </div>
          ))}
          <div className="rounded-xl border bg-muted/20 p-4">
            <div className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
              <ClipboardCheck className="size-4" />
              Cơ sở bàn giao
            </div>
            <p className="text-sm font-semibold">
              {a.handoverBasis === AuditBasis.System
                ? "Theo sổ hệ thống"
                : a.handoverBasis === AuditBasis.AdjustedActual
                  ? "Theo thực tế đã điều chỉnh"
                  : "Chưa chốt cơ sở bàn giao"}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Xác nhận kiểm đếm: {date(a.countedAt)}. Biên bản có ô ký giấy để hai bên xác nhận và
              lưu hồ sơ.
            </p>
          </div>
        </div>
        {a.note && (
          <p className="border-t px-5 py-3 text-sm">
            <span className="font-medium">Ghi chú phiên: </span>
            {a.note}
          </p>
        )}
      </Panel>

      {!closed && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-warning/25 bg-warning-soft/40 p-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
          <p>
            {a.status === AuditStatus.Cancelled
              ? "Phiên đã hủy. Số liệu chỉ dùng để tra cứu."
              : "Phiên chưa hoàn tất bàn giao. Báo cáo và bản in được đánh dấu tạm tính."}
          </p>
        </div>
      )}

      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4">
          <div>
            <h3 className="font-semibold">Tổng hợp theo quầy / khu vực</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Bấm vào quầy / khu vực để xem SKU và số lượng của riêng quầy đó. Ưu tiên quầy có thiếu
              hàng.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Số thực đếm gồm EPC quét hợp lệ và EPC có giao dịch bán qua POS từ lúc chụp tồn đến
              hết lượt quét.
            </p>
          </div>
          <StatusBadge
            status={
              report.completed
                ? report.missing || report.extra
                  ? "Có chênh lệch"
                  : "Khớp số lượng"
                : "Chưa đủ kết quả"
            }
            tone={report.completed && !report.missing && !report.extra ? "success" : "warning"}
          />
        </div>
        <CommonTable
          data={report.areas}
          rowKey="areaName"
          minHeight={0}
          minWidth={740}
          onRowClick={(row) => setSelectedArea(row.areaName)}
          rowClassName={(row) => (row.areaName === selectedArea ? "bg-primary-soft" : "")}
          columns={[
            {
              key: "areaName",
              title: "Quầy / khu vực",
              primary: true,
              render: (row) => (
                <button
                  type="button"
                  className="text-left font-semibold text-primary underline-offset-4 hover:underline focus-visible:underline"
                  onClick={(event) => {
                    event.stopPropagation();
                    setSelectedArea(row.areaName);
                  }}
                  aria-haspopup="dialog"
                >
                  {row.areaName}
                </button>
              ),
            },
            { key: "expected", title: "Dự kiến", type: "number" },
            {
              key: "actual",
              title: "Thực đếm hợp lệ",
              render: (r) => quantity(r.actual),
              align: "right",
            },
            {
              key: "missing",
              title: "Thiếu",
              render: (r) => (
                <span
                  className={r.missing ? "font-semibold text-destructive" : "text-muted-foreground"}
                >
                  {quantity(r.missing)}
                </span>
              ),
              align: "right",
            },
            {
              key: "extra",
              title: "Thừa",
              render: (r) => (
                <span className={r.extra ? "font-semibold text-warning" : "text-muted-foreground"}>
                  {quantity(r.extra)}
                </span>
              ),
              align: "right",
            },
            {
              key: "missingSkus",
              title: "SKU thiếu",
              render: (r) => (report.completed ? quantity(r.missingSkus) : "—"),
              align: "right",
            },
            {
              key: "result",
              title: "Kết quả",
              render: (r) => (
                <StatusBadge
                  status={
                    r.actual === null
                      ? "Chưa kiểm đếm"
                      : r.missing
                        ? "Có thiếu"
                        : r.extra
                          ? "Có thừa"
                          : "Khớp đủ"
                  }
                  tone={
                    r.actual === null
                      ? "neutral"
                      : r.missing
                        ? "danger"
                        : r.extra
                          ? "warning"
                          : "success"
                  }
                />
              ),
            },
          ]}
          emptyText="Chưa có dữ liệu tồn theo quầy."
        />
        {report.unassigned && (
          <p className="border-t px-5 py-3 text-xs text-muted-foreground">
            Hàng chưa đủ dữ liệu EPC / vị trí được nhóm vào “Chưa xác định quầy”. Không tính nhóm
            này vào tổng số quầy.
          </p>
        )}
      </Panel>

      <Dialog open={selectedArea !== null} onOpenChange={(open) => !open && setSelectedArea(null)}>
        <DialogContent
          ref={areaDialogRef}
          className="flex max-h-[90vh] max-w-7xl flex-col gap-0 overflow-hidden border border-border/70 p-0 shadow-2xl"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            areaDialogRef.current?.focus();
          }}
        >
          <DialogHeader className="rounded-t-2xl border-b border-border/60 bg-gradient-to-br from-primary/5 to-transparent px-6 py-5 pr-12 text-left">
            <div className="flex items-center gap-3">
              <div className="grid size-11 shrink-0 place-items-center rounded-2xl border border-primary/10 bg-primary/5 text-primary">
                <MapPin className="size-5" />
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Chi tiết hàng hóa bàn giao
                </p>
                <DialogTitle className="text-xl font-semibold tracking-tight">
                  {selectedArea}
                </DialogTitle>
              </div>
            </div>
            <DialogDescription>
              Danh sách SKU và kết quả đối chiếu tồn của quầy / khu vực.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 overflow-auto rounded-b-2xl px-4 py-5 sm:px-6">
            {selectedArea && (
              <HandoverStockTable
                key={`${a.id}:${selectedArea}`}
                detail={scopeHandoverDetail(detail, selectedArea)}
                scopedArea={selectedArea}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      <HandoverDiscrepancyTable detail={detail} />

      <Panel className="mt-4">
        <details className="p-5">
          <summary className="cursor-pointer text-sm font-semibold">Biến động trong ca</summary>
          <p className="my-3 text-xs text-muted-foreground">
            Tồn dự kiến = Đầu ca + Nhập + Trả lại − Bán − Xuất + Điều chỉnh.
          </p>
          <CommonTable
            data={detail.lines}
            rowKey="id"
            minHeight={0}
            columns={[
              { key: "skuCode", title: "SKU" },
              { key: "openingQuantity", title: "Đầu ca", type: "number" },
              { key: "receiptQuantity", title: "Nhập", type: "number" },
              { key: "returnQuantity", title: "Trả lại", type: "number" },
              { key: "soldQuantity", title: "Bán", type: "number" },
              { key: "issueQuantity", title: "Xuất", type: "number" },
              { key: "adjustmentQuantity", title: "Điều chỉnh", type: "number" },
              { key: "expectedQuantity", title: "Dự kiến", type: "number" },
            ]}
          />
        </details>
      </Panel>

      <HandoverPrintDialog detail={detail} open={printOpen} onOpenChange={setPrintOpen} />
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="flex max-h-[85vh] max-w-5xl flex-col">
          <DialogHeader>
            <DialogTitle>Lịch sử thao tác</DialogTitle>
            <DialogDescription>Nhật ký phiên bàn giao {a.code}.</DialogDescription>
          </DialogHeader>
          <div className="overflow-auto">
            <CommonTable
              data={detail.events}
              rowKey="id"
              minHeight={0}
              columns={[
                { key: "eventType", title: "Thao tác", valueMap: AUDIT_EVENT_LABEL },
                { key: "createdAt", title: "Thời điểm", type: "datetime" },
                { key: "actorName", title: "Người thao tác" },
              ]}
            />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
