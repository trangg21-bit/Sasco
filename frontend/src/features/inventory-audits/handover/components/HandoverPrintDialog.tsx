import { useRef, useState } from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AuditBasis, AuditStatus } from "@/constants/inventory-audit.constants";
import type { AuditDetail } from "@/types/inventory-audit.types";
import { buildHandoverReport, formatHandoverDate as date } from "../handover-report";
import { HandoverSignatureMark } from "./HandoverSignatureMark";

const PrintScope = { Differences: "differences", All: "all" } as const;
const number = (value: number | null) => (value === null ? "—" : value.toLocaleString("vi-VN"));

const printStyles = `
  /* Zero page margins suppress the browser's date, title and URL headers/footers.
     Keep the document inset on the content box, including paginated fragments. */
  @page { size: A4 portrait; margin: 0; }
  body { margin: 0; color: #111827; font: 12px/1.5 Arial, sans-serif; }
  .print-document {
    box-sizing: border-box;
    padding: 14mm;
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
  }
  h1 { font-size: 20px; text-align: center; margin: 10px 0; }
  h2 { font-size: 14px; margin-top: 20px; }
  p { margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 11px; }
  th, td { border: 1px solid #cbd5e1; padding: 7px; text-align: left; }
  th { background: #f1f5f9; } thead { display: table-header-group; }
  tr { break-inside: avoid; } .signatures { break-inside: avoid; display: flex; justify-content: space-around; text-align: center; margin-top: 24px; }
  .signatures > div { width: 45%; } .signature-space { height: 80px; display: flex; align-items: center; justify-content: center; margin: 4px 0; }
  .signature-svg { width: 176px; height: 80px; display: block; }
  .opinion-line { display: flex; align-items: baseline; gap: 6px; margin: 6px 0; }
  .opinion-dots { flex: 1; border-bottom: 1.5px dotted #334155; }
  .notice { padding: 8px; border: 1px solid #cbd5e1; }
`;

export function HandoverPrintDialog({
  detail,
  open,
  onOpenChange,
}: {
  detail: AuditDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [scope, setScope] = useState<string>(PrintScope.Differences);
  const a = detail.audit;
  const report = buildHandoverReport(detail);
  const rows =
    scope === PrintScope.All
      ? detail.lines
      : detail.lines.filter(
          (l) => l.actualQuantity !== null && l.actualQuantity !== l.expectedQuantity,
        );
  const closed = a.status === AuditStatus.Closed;

  const print = () => {
    if (!contentRef.current) return;
    frameRef.current?.remove();
    const frame = document.createElement("iframe");
    frameRef.current = frame;
    frame.title = "In biên bản bàn giao ca";
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;";
    frame.onload = () => {
      if (!frame.contentWindow) return;
      frame.contentWindow.onafterprint = () => {
        frame.remove();
        frameRef.current = null;
      };
      frame.contentWindow.focus();
      frame.contentWindow.print();
    };
    // React escapes all session/product values before they enter the print document.
    frame.srcdoc = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title></title><style>${printStyles}</style></head><body><div class="print-document">${contentRef.current.innerHTML}</div></body></html>`;
    document.body.appendChild(frame);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-5xl flex-col">
        <DialogHeader>
          <DialogTitle>Xem trước biên bản bàn giao</DialogTitle>
          <DialogDescription>
            In khổ A4 hoặc chọn “Lưu dưới dạng PDF” trong hộp thoại in của trình duyệt.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={scope === PrintScope.Differences ? "default" : "outline"}
              onClick={() => setScope(PrintScope.Differences)}
            >
              Chi tiết chênh lệch
            </Button>
            <Button
              size="sm"
              variant={scope === PrintScope.All ? "default" : "outline"}
              onClick={() => setScope(PrintScope.All)}
            >
              Toàn bộ hàng hóa
            </Button>
          </div>
          <Button onClick={print}>
            <Printer />
            In / Lưu PDF
          </Button>
        </div>
        <div className="overflow-auto rounded-lg bg-muted/30 p-4">
          <div
            ref={contentRef}
            className="mx-auto max-w-[800px] bg-white p-6 text-sm text-slate-900 [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_table]:text-xs [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:p-2 [&_th]:text-left [&_td]:border [&_td]:border-slate-300 [&_td]:p-2 [&_h2]:mb-2 [&_h2]:mt-5 [&_h2]:font-semibold [&_p]:my-1"
          >
            <p>
              <strong>SASCO · {a.warehouseName}</strong>
            </p>
            <h1 className="my-3 text-center text-xl font-bold">BIÊN BẢN KIỂM KÊ & BÀN GIAO CA</h1>
            <p className="text-center">Mã phiên: {a.code}</p>
            {!closed && (
              <p className="notice my-3 border p-2 text-center font-semibold">
                {a.status === AuditStatus.Cancelled
                  ? "PHIÊN ĐÃ HỦY — CHỈ DÙNG TRA CỨU"
                  : "BẢN TẠM TÍNH — CHƯA HOÀN TẤT BÀN GIAO"}
              </p>
            )}
            <p>
              Ca: {a.shiftName} · Phạm vi: {a.areaName ?? "Toàn kho / cửa hàng"}
            </p>
            <p>
              Chốt số liệu: {date(a.cutoffAt)} · Bàn giao: {date(a.closedAt)}
            </p>
            <p>
              Người giao: <strong>{a.giverName}</strong> · Xác nhận: {date(a.giverConfirmedAt)}
            </p>
            <p>
              Người nhận: <strong>{a.receiverName}</strong> · Xác nhận:{" "}
              {date(a.receiverConfirmedAt)}
            </p>
            <p>
              Cơ sở bàn giao:{" "}
              {a.handoverBasis === AuditBasis.System
                ? "Theo sổ hệ thống"
                : a.handoverBasis === AuditBasis.AdjustedActual
                  ? "Theo thực tế đã điều chỉnh"
                  : "Chưa chốt"}
            </p>
            <h2>1. Tổng hợp kết quả</h2>
            <table>
              <thead>
                <tr>
                  <th>Dự kiến</th>
                  <th>Thực đếm hợp lệ</th>
                  <th>Thiếu</th>
                  <th>Thừa</th>
                  <th>SKU khớp đủ</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{number(report.expected)}</td>
                  <td>{number(report.actual)}</td>
                  <td>{number(report.missing)}</td>
                  <td>{number(report.extra)}</td>
                  <td>
                    {report.matchedSkus} / {detail.lines.length}
                  </td>
                </tr>
              </tbody>
            </table>
            <p>
              Thiếu / thừa cộng riêng theo từng quầy và SKU, không bù trừ giữa các quầy. Hàng trong
              dự kiến được đối chiếu theo vị trí tại thời điểm chụp tồn. Kết quả đối chiếu gồm EPC
              quét hợp lệ và EPC có giao dịch bán qua POS từ lúc chụp tồn đến hết lượt quét.
            </p>
            <table>
              <thead>
                <tr>
                  <th>Quầy / khu vực</th>
                  <th>Dự kiến</th>
                  <th>Thực đếm</th>
                  <th>Thiếu</th>
                  <th>Thừa</th>
                </tr>
              </thead>
              <tbody>
                {report.areas.map((r) => (
                  <tr key={r.areaName}>
                    <td>{r.areaName}</td>
                    <td>{number(r.expected)}</td>
                    <td>{number(r.actual)}</td>
                    <td>{number(r.missing)}</td>
                    <td>{number(r.extra)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {report.unassigned && (
              <p>Một phần hàng hóa chưa đủ dữ liệu vị trí / EPC để phân bổ theo quầy.</p>
            )}
            <h2>
              2. {scope === PrintScope.All ? "Chi tiết hàng hóa" : "Chênh lệch số lượng theo SKU"}
            </h2>
            <table>
              <thead>
                <tr>
                  <th>SKU / Tên hàng</th>
                  <th>ĐVT</th>
                  <th>Dự kiến</th>
                  <th>Thực đếm</th>
                  <th>Thiếu</th>
                  <th>Thừa</th>
                  <th>Bàn giao</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.id}>
                    <td>
                      {l.skuCode}
                      <br />
                      {l.productName}
                    </td>
                    <td>{l.unitName}</td>
                    <td>{number(l.expectedQuantity)}</td>
                    <td>{number(l.actualQuantity)}</td>
                    <td>
                      {number(
                        l.actualQuantity === null
                          ? null
                          : Math.max(0, l.expectedQuantity - l.actualQuantity),
                      )}
                    </td>
                    <td>
                      {number(
                        l.actualQuantity === null
                          ? null
                          : Math.max(0, l.actualQuantity - l.expectedQuantity),
                      )}
                    </td>
                    <td>{number(l.handoverQuantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && (
              <p>
                {report.completed
                  ? "Không có chênh lệch tổng số lượng theo SKU. Xem tổng hợp theo quầy để đối chiếu vị trí."
                  : "Chưa có đủ kết quả kiểm đếm để kết luận chênh lệch."}
              </p>
            )}
            <h2>3. Ý kiến và xác nhận</h2>
            <p>Ghi chú phiên: {a.note || "Không có"}</p>
            <p className="opinion-line flex items-baseline gap-1.5">
              <span>Ý kiến hai bên:</span>
              <span className="opinion-dots flex-1 border-b border-dotted border-slate-700">
                {"\u00A0"}
              </span>
            </p>
            <p className="opinion-line flex items-baseline">
              <span className="opinion-dots flex-1 border-b border-dotted border-slate-700">
                {"\u00A0"}
              </span>
            </p>
            <p>Hai bên xác nhận bàn giao theo số liệu và các chênh lệch liệt kê trong biên bản.</p>
            <div className="signatures mt-6 flex justify-around text-center">
              {[
                {
                  title: "NGƯỜI GIAO CA",
                  label: "người giao ca",
                  name: a.giverName,
                  signature: a.giverSignature,
                },
                {
                  title: "NGƯỜI NHẬN CA",
                  label: "người nhận ca",
                  name: a.receiverName,
                  signature: a.receiverSignature,
                },
              ].map((party) => (
                <div key={party.title}>
                  <strong>{party.title}</strong>
                  <p>(Ký, ghi rõ họ tên)</p>
                  <div className="signature-space flex h-20 items-center justify-center">
                    <HandoverSignatureMark signature={party.signature} label={party.label} />
                  </div>
                  <strong>{party.name}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
