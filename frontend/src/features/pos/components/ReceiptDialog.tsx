import { Printer, CheckCircle2 } from "lucide-react";
import sascoLogo from "@/assets/sasco-logo.png";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { SalesOrderView } from "@/lib/admin-api";

interface ReceiptDialogProps {
  open: boolean;
  onClose: () => void;
  order: SalesOrderView;
  mode?: "invoice" | "receipt";
}

function numberToVietnameseWords(n: number): string {
  if (n <= 0) return "Không đồng";
  const units = ["", " nghìn", " triệu", " tỷ", " nghìn tỷ"];
  const digits = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];

  function readBlock(b: number, showZeroHundred: boolean): string {
    const h = Math.floor(b / 100);
    const t = Math.floor((b % 100) / 10);
    const u = b % 10;
    let res = "";

    if (h > 0 || showZeroHundred) {
      res += digits[h] + " trăm ";
    }

    if (t === 0 && u > 0) {
      if (h > 0 || showZeroHundred) res += "lẻ ";
      res += digits[u];
    } else if (t === 1) {
      res += "mười ";
      if (u === 1) res += "một";
      else if (u === 5) res += "lăm";
      else if (u > 0) res += digits[u];
    } else if (t > 1) {
      res += digits[t] + " mươi ";
      if (u === 1) res += "mốt";
      else if (u === 4) res += "tư";
      else if (u === 5) res += "lăm";
      else if (u > 0) res += digits[u];
    }

    return res.trim();
  }

  let temp = Math.abs(Math.round(n));
  const parts: string[] = [];
  let unitIndex = 0;

  while (temp > 0) {
    const chunk = temp % 1000;
    if (chunk > 0) {
      const showZero = temp >= 1000;
      const s = readBlock(chunk, showZero);
      parts.unshift(s + units[unitIndex]);
    }
    temp = Math.floor(temp / 1000);
    unitIndex++;
  }

  const str = parts.join(" ").replace(/\s+/g, " ").trim();
  if (!str) return "Không đồng";
  return `${str.charAt(0).toUpperCase() + str.slice(1)} đồng chẵn`;
}

export function ReceiptDialog({
  open,
  onClose,
  order,
  mode = "invoice",
}: ReceiptDialogProps) {
  const isReceipt = mode === "receipt";
  const docDialogTitle = isReceipt
    ? "Biên lai bán hàng miễn thuế"
    : "Hóa đơn bán hàng miễn thuế";
  const docHeaderTitle = isReceipt ? "BIÊN LAI BÁN HÀNG MIỄN THUẾ" : "HÓA ĐƠN BÁN HÀNG MIỄN THUẾ";
  const printActionLabel = isReceipt ? "In biên lai" : "In hóa đơn";

  const formatMoney = (val: number) =>
    new Intl.NumberFormat("vi-VN").format(val) + " đ";

  const successPayment = order.payments.find((p) => p.status === "success");

  const formatVietnameseDate = (dateStr?: string | null) => {
    const d = dateStr ? new Date(dateStr) : new Date();
    const dd = d.getDate().toString().padStart(2, "0");
    const mm = (d.getMonth() + 1).toString().padStart(2, "0");
    const yyyy = d.getFullYear();
    return `Ngày ${dd} tháng ${mm} năm ${yyyy}`;
  };

  const formatTimeOnly = (dateStr?: string | null) => {
    const d = dateStr ? new Date(dateStr) : new Date();
    const pad = (n: number) => n.toString().padStart(2, "0");
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };

  const formatPassengerType = (type?: string | null) => {
    if (!type) return "Departure";
    const lower = type.toLowerCase();
    if (lower.includes("depart") || lower.includes("xuất")) return "Departure";
    if (lower.includes("transit") || lower.includes("quá")) return "Transit";
    if (lower.includes("arriv") || lower.includes("nhập")) return "Arrival";
    return type;
  };

  const formatPaymentMethod = (method?: string | null) => {
    if (!method) return "VÍ ĐIỆN TỬ (QR)";
    const upper = method.toUpperCase();
    if (upper.includes("QR") || upper.includes("EPAY")) return "VÍ ĐIỆN TỬ (QR)";
    if (upper.includes("CARD") || upper.includes("THẺ")) return "THẺ NGÂN HÀNG (POS)";
    return upper;
  };

  const posRefCode = successPayment?.referenceCode || `TR${Date.now()}`;
  const isSimulatedPayment = Boolean(
    posRefCode.startsWith("SIM-") ||
    formatPaymentMethod(successPayment?.method).includes("THẺ") ||
    successPayment?.referenceCode?.startsWith("SIM-") ||
    isReceipt
  );

  const handlePrint = () => {
    const printEl = document.getElementById("pos-receipt-print");
    if (!printEl) {
      window.print();
      return;
    }

    // Tạo iframe ẩn độc lập để in chuẩn khổ (A5 ngang cho Biên lai, K80/A4 dọc cho Hóa đơn)
    const printFrame = document.createElement("iframe");
    printFrame.style.position = "fixed";
    printFrame.style.left = "-9999px";
    printFrame.style.top = "0";
    printFrame.style.width = isReceipt ? "210mm" : "80mm";
    printFrame.style.height = isReceipt ? "148mm" : "200mm";
    printFrame.style.border = "none";
    document.body.appendChild(printFrame);

    const frameDoc = printFrame.contentWindow?.document;
    if (!frameDoc) {
      window.print();
      return;
    }

    // Lấy các stylesheet hiện có của app (Tailwind, Fonts) để giữ trọn vẹn định dạng
    const styleSheets = Array.from(document.querySelectorAll("link[rel='stylesheet'], style"))
      .map((el) => el.outerHTML)
      .join("\n");

    const printCss = isReceipt
      ? `
        @page {
          size: A5 landscape;
          margin: 0 !important;
        }
        @page :left { margin: 0 !important; }
        @page :right { margin: 0 !important; }
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          width: 210mm !important;
          height: 148mm !important;
          max-width: 210mm !important;
          max-height: 148mm !important;
          background: #ffffff !important;
          color: #000000 !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
          overflow: hidden !important;
        }
        .a5-landscape-print-container {
          width: 210mm !important;
          max-width: 210mm !important;
          padding: 3mm 5mm !important;
          margin: 0 auto !important;
          background: #ffffff !important;
          box-sizing: border-box !important;
        }
        #pos-receipt-print {
          border: 2px solid #0f172a !important;
          box-shadow: none !important;
          padding: 8px 12px !important;
          margin: 0 !important;
          background: #ffffff !important;
          width: 100% !important;
          box-sizing: border-box !important;
        }
      `
      : `
        @page {
          size: portrait;
          margin: 4mm 6mm !important;
        }
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          width: 100% !important;
          background: #ffffff !important;
          color: #000000 !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
        }
        .a5-landscape-print-container {
          width: 80mm !important;
          max-width: 80mm !important;
          margin: 0 auto !important;
          padding: 2mm 0 !important;
          background: #ffffff !important;
          box-sizing: border-box !important;
        }
        #pos-receipt-print {
          border: 1px dashed #64748b !important;
          box-shadow: none !important;
          padding: 8px 10px !important;
          margin: 0 !important;
          background: #ffffff !important;
          width: 100% !important;
          box-sizing: border-box !important;
        }
      `;

    frameDoc.open();
    frameDoc.write(`
      <!DOCTYPE html>
      <html lang="vi">
        <head>
          <meta charset="utf-8" />
          <title>&nbsp;</title>
          ${styleSheets}
          <style>
            *, *::before, *::after {
              box-sizing: border-box !important;
            }
            ${printCss}
            table {
              width: 100% !important;
              border-collapse: collapse !important;
            }
            th, td {
              border-color: #cbd5e1 !important;
            }
          </style>
        </head>
        <body>
          <div class="a5-landscape-print-container">
            ${printEl.outerHTML}
          </div>
        </body>
      </html>
    `);
    frameDoc.close();

    // Chờ nạp xong CSS rồi in
    setTimeout(() => {
      printFrame.contentWindow?.focus();
      printFrame.contentWindow?.print();
      setTimeout(() => {
        if (document.body.contains(printFrame)) {
          document.body.removeChild(printFrame);
        }
      }, 1500);
    }, 250);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      {/* Khung dialog: Rộng 880px cho Biên lai A5 ngang, Max-w-md cho Hóa đơn dọc */}
      <DialogContent
        className={
          isReceipt
            ? "flex max-h-[90vh] max-w-[880px] w-[95vw] flex-col gap-0 p-0 overflow-hidden sm:rounded-2xl border border-slate-200 shadow-2xl bg-slate-100/90"
            : "flex max-h-[90vh] max-w-md w-[95vw] flex-col gap-0 p-0 overflow-hidden sm:rounded-2xl border border-slate-200 shadow-2xl bg-slate-100/90"
        }
      >
        <DialogHeader className="shrink-0 bg-white px-6 py-3 pr-12 border-b border-slate-200 no-print">
          <div className="flex items-center justify-between pr-6">
            <div className="flex items-center gap-2">
              <DialogTitle className="text-sm font-bold text-slate-900">
                {docDialogTitle}
              </DialogTitle>
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-300 flex items-center gap-1">
                <CheckCircle2 className="size-3" /> Hợp lệ
              </span>
            </div>
          </div>
        </DialogHeader>

        {/* Khung chứa mẫu in */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {isReceipt ? (
            /* BIÊN LAI BÁN HÀNG MIỄN THUẾ - KHỔ A5 NGANG */
            <div
              id="pos-receipt-print"
              className="relative bg-white mx-auto p-4 sm:p-5 rounded-sm border-2 border-slate-800 shadow-sm text-slate-900 font-sans text-xs leading-relaxed select-text"
            >
              {/* Header: Logo SASCO bên trái | Tiêu đề ở giữa | Mã đơn & Thời gian bên phải */}
              <div className="grid grid-cols-[130px_1fr_160px] items-center gap-2 pb-2">
                {/* Logo SASCO đang dùng của hệ thống */}
                <div className="flex items-center">
                  <img
                    src={sascoLogo}
                    alt="SASCO"
                    className="h-8 w-auto max-w-[130px] object-contain"
                  />
                </div>

                {/* Tiêu đề chứng từ */}
                <div className="text-center px-1">
                  <h1 className="text-base sm:text-lg font-bold uppercase text-slate-900 tracking-wide font-serif leading-tight">
                    {docHeaderTitle}
                  </h1>
                  <p className="text-[11px] text-slate-700 italic mt-0.5 font-medium">
                    {formatVietnameseDate(order.paidAt)}
                  </p>
                </div>

                {/* Thông tin mã đơn & thời gian */}
                <div className="border-l border-slate-400 pl-3 text-xs text-slate-800 space-y-0.5 text-left font-sans">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 text-[11px]">Mã đơn:</span>
                    <span className="font-bold text-slate-950 font-mono text-[11px]">{order.code}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-600 text-[11px]">Thời gian:</span>
                    <span className="font-mono text-slate-900 text-[11px]">{formatTimeOnly(order.paidAt)}</span>
                  </div>
                </div>
              </div>

              {/* Thông tin Đơn vị bán hàng & Cửa hàng */}
              <div className="mt-1 text-xs text-slate-800 leading-snug space-y-0.5 pt-1 border-t border-slate-200">
                <p>
                  <span className="text-slate-700">Đơn vị bán hàng: </span>
                  <span className="font-bold text-slate-950 uppercase">
                    CÔNG TY CỔ PHẦN DỊCH VỤ HÀNG KHÔNG SÂN BAY{" "}
                    <span className="whitespace-nowrap">TÂN SƠN NHẤT</span>
                  </span>
                </p>
                <p>
                  <span className="text-slate-700">Cửa hàng: </span>
                  <span className="font-bold text-slate-950">SASCO DUTY FREE SHOP</span>
                  <span> - {order.warehouseName || "Cửa hàng Miễn thuế T2"}</span>
                </p>
              </div>

              {/* Đường kẻ ngang phân cách */}
              <div className="border-b border-sky-400 my-2.5" />

              {/* 2 Cột: Thông tin Hành khách & Thông tin thanh toán (có watermark SASCO chìm) */}
              <div className="relative py-1">
                {/* Watermark chìm SASCO ở giữa */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-0 overflow-hidden">
                  <span className="text-sky-400/20 font-sans font-black text-5xl tracking-widest rotate-[-30deg]">
                    SASCO
                  </span>
                </div>

                <div className="relative z-10 grid grid-cols-2 gap-6 text-xs text-slate-800">
                  {/* Cột trái: Thông tin hành khách */}
                  <div className="space-y-1">
                    <div className="grid grid-cols-[100px_1fr]">
                      <span className="text-slate-700">Hành khách:</span>
                      <span className="font-bold text-slate-950 uppercase">
                        {order.passengerName || "Khách lẻ"}
                      </span>
                    </div>
                    <div className="grid grid-cols-[100px_1fr]">
                      <span className="text-slate-700">Số hộ chiếu:</span>
                      <span className="font-medium text-slate-900">{order.passportNumber || "N/A"}</span>
                    </div>
                    <div className="grid grid-cols-[100px_1fr]">
                      <span className="text-slate-700">Chuyến bay:</span>
                      <span className="font-medium text-slate-900">
                        {order.flightNumber || "N/A"}{" "}
                        {order.flightDestination ? `(${order.flightDestination})` : ""}
                      </span>
                    </div>
                    <div className="grid grid-cols-[100px_1fr]">
                      <span className="text-slate-700">Loại khách:</span>
                      <span className="font-medium text-slate-900">{formatPassengerType(order.passengerType)}</span>
                    </div>
                  </div>

                  {/* Cột phải: Thông tin thanh toán */}
                  <div className="space-y-1 border-l border-slate-300 pl-6">
                    <div className="grid grid-cols-[150px_1fr]">
                      <span className="text-slate-700">Phương thức thanh toán:</span>
                      <span className="font-bold text-slate-950 uppercase">
                        {formatPaymentMethod(successPayment?.method)}
                      </span>
                    </div>
                    <div className="grid grid-cols-[150px_1fr]">
                      <span className="text-slate-700">Thu ngân:</span>
                      <span className="font-bold text-slate-950">{order.cashierName || "admin"}</span>
                    </div>
                    <div className="grid grid-cols-[150px_1fr]">
                      <span className="text-slate-700">Mã giao dịch POS:</span>
                      <span className="font-mono text-slate-900">{posRefCode}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bảng sản phẩm */}
              <div className="mt-3 border border-slate-400 rounded-xs overflow-hidden">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-[#d8edf8] text-slate-950 font-bold border-b border-slate-400">
                    <tr>
                      <th className="w-12 py-2 px-2 text-center border-r border-slate-300">STT</th>
                      <th className="py-2 px-3 text-left border-r border-slate-300">Tên mặt hàng</th>
                      <th className="w-16 py-2 px-2 text-center border-r border-slate-300">SL</th>
                      <th className="w-32 py-2 px-3 text-right border-r border-slate-300">Đơn giá</th>
                      <th className="w-36 py-2 px-3 text-right">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-300">
                    {order.lines.map((l, idx) => (
                      <tr key={l.id} className="bg-white">
                        <td className="py-2 px-2 text-center border-r border-slate-300 font-medium">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-300">
                          <div className="font-bold text-slate-950 leading-tight">
                            {l.skuName}
                          </div>
                          <div className="text-[10.5px] text-slate-600 uppercase mt-0.5 font-mono">
                            {l.skuCode}
                          </div>
                        </td>
                        <td className="py-2 px-2 text-center border-r border-slate-300 font-medium">
                          {l.quantity}
                        </td>
                        <td className="py-2 px-3 text-right border-r border-slate-300 font-mono text-slate-800">
                          {formatMoney(l.unitPrice)}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-slate-950 font-mono">
                          {formatMoney(l.lineTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Khối tổng tiền thanh toán */}
              <div className="mt-2.5 flex items-center justify-between bg-[#d8edf8] px-4 py-2 rounded-xs border border-sky-300">
                <span className="font-bold text-slate-950 text-sm sm:text-base">
                  Tổng tiền thanh toán:
                </span>
                <span className="font-black text-xl sm:text-2xl text-slate-950 font-mono tracking-tight">
                  {formatMoney(order.totalAmount)}
                </span>
              </div>

              {/* Dòng số tiền viết bằng chữ */}
              <div className="mt-1 border border-slate-300 px-3.5 py-1.5 text-xs text-slate-900 rounded-xs bg-white">
                <span className="font-semibold text-slate-700">Số tiền viết bằng chữ: </span>
                <span className="italic font-medium text-slate-900">
                  {numberToVietnameseWords(order.totalAmount)}
                </span>
              </div>

              {/* Lời nhắc chân trang & Dòng cảnh báo giao dịch giả lập */}
              <div className="mt-2.5 pt-1.5 border-t border-sky-300 text-center space-y-1">
                <p className="text-xs text-slate-700 italic">
                  Hàng miễn thuế chỉ được sử dụng hoặc mang ra khỏi lãnh thổ Việt Nam theo quy định.
                </p>
                {isSimulatedPayment && (
                  <div className="pt-0.5">
                    <span className="inline-block px-4 py-0.5 border border-dashed border-red-500 bg-red-50 text-red-600 font-bold text-[11px] sm:text-xs tracking-wider uppercase rounded-xs">
                      *** GIẢ LẬP – KHÔNG CÓ GIÁ TRỊ THANH TOÁN ***
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* HÓA ĐƠN BÁN HÀNG - KHỔ DỌC (THERMAL RECEIPT) */
            <div
              id="pos-receipt-print"
              className="bg-white mx-auto p-4 sm:p-5 rounded-lg border border-slate-300 shadow-sm text-xs font-sans space-y-3 max-w-sm select-text"
            >
              {/* Header */}
              <div className="text-center space-y-1 pb-2 border-b border-dashed border-slate-300">
                <div className="flex justify-center mb-1">
                  <img src={sascoLogo} alt="SASCO" className="h-7 w-auto object-contain" />
                </div>
                <h1 className="text-xs font-bold uppercase text-slate-900 leading-tight">
                  CÔNG TY CỔ PHẦN DỊCH VỤ HÀNG KHÔNG SÂN BAY{" "}
                  <span className="whitespace-nowrap">TÂN SƠN NHẤT</span>
                </h1>
                <p className="font-semibold text-slate-700 text-[11px]">SASCO DUTY FREE SHOP</p>
                <p className="text-[10.5px] text-slate-500">
                  Cửa hàng: {order.warehouseName || "Cửa hàng Miễn thuế T2"}
                </p>
                <h2 className="text-sm font-black uppercase text-slate-900 pt-1 tracking-wide">
                  HÓA ĐƠN BÁN HÀNG
                </h2>
              </div>

              {/* Metadata */}
              <div className="space-y-1 text-[11px] text-slate-700 pb-2 border-b border-dashed border-slate-300">
                <div className="flex justify-between">
                  <span className="text-slate-500">Mã đơn:</span>
                  <span className="font-mono font-bold text-slate-950">{order.code}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Thời gian:</span>
                  <span className="font-mono text-slate-900">
                    {order.paidAt ? new Date(order.paidAt).toLocaleString("vi-VN") : new Date().toLocaleString("vi-VN")}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Thu ngân:</span>
                  <span className="font-medium text-slate-900">{order.cashierName || "admin"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Hành khách:</span>
                  <span className="font-bold text-slate-950 uppercase">{order.passengerName || "Khách lẻ"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Số hộ chiếu:</span>
                  <span className="font-medium text-slate-900">{order.passportNumber || "N/A"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Chuyến bay:</span>
                  <span className="font-medium text-slate-900">
                    {order.flightNumber || "N/A"}{order.flightDestination ? ` (${order.flightDestination})` : ""}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Loại khách:</span>
                  <span className="text-slate-900">{formatPassengerType(order.passengerType)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Phương thức:</span>
                  <span className="font-bold text-slate-950 uppercase">{formatPaymentMethod(successPayment?.method)}</span>
                </div>
              </div>

              {/* Items Table */}
              <div className="pb-2 border-b border-dashed border-slate-300">
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-300 font-bold text-slate-800">
                      <th className="py-1">Tên mặt hàng</th>
                      <th className="py-1 text-center w-8">SL</th>
                      <th className="py-1 text-right w-18">Đơn giá</th>
                      <th className="py-1 text-right w-20">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {order.lines.map((l) => (
                      <tr key={l.id}>
                        <td className="py-1 pr-1">
                          <div className="font-medium text-slate-900 leading-tight">{l.skuName}</div>
                          <div className="text-[9.5px] font-mono text-slate-500">{l.skuCode}</div>
                        </td>
                        <td className="py-1 text-center font-medium">{l.quantity}</td>
                        <td className="py-1 text-right font-mono text-slate-600">{formatMoney(l.unitPrice)}</td>
                        <td className="py-1 text-right font-mono font-bold text-slate-950">{formatMoney(l.lineTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Total */}
              <div className="space-y-1 pt-1 pb-2 border-b border-dashed border-slate-300">
                <div className="flex justify-between items-baseline">
                  <span className="font-bold text-slate-900 text-xs">Tổng cộng (VND):</span>
                  <span className="font-black text-base text-slate-950 font-mono">{formatMoney(order.totalAmount)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-600">
                  <span>Mã giao dịch POS:</span>
                  <span className="font-mono text-slate-900">{posRefCode}</span>
                </div>
                <div className="text-[10.5px] text-slate-700 pt-0.5">
                  <span className="font-semibold">Bằng chữ: </span>
                  <span className="italic">{numberToVietnameseWords(order.totalAmount)}</span>
                </div>
              </div>

              {/* Footer */}
              <div className="text-center text-[10px] text-slate-500 space-y-1 pt-1">
                <p>Hàng miễn thuế chỉ được sử dụng hoặc mang ra khỏi lãnh thổ Việt Nam theo quy định.</p>
                <p className="font-semibold text-slate-700">Xin cảm ơn Quý khách & Chúc Quý khách chuyến bay tốt đẹp!</p>
                {isSimulatedPayment && (
                  <div className="pt-1">
                    <span className="inline-block px-3 py-0.5 border border-dashed border-red-500 bg-red-50 text-red-600 font-bold text-[10px] tracking-wider uppercase rounded-xs">
                      *** GIẢ LẬP – KHÔNG CÓ GIÁ TRỊ THANH TOÁN ***
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="shrink-0 px-6 py-3 bg-white border-t border-slate-200 flex items-center justify-between no-print">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="text-xs h-9 px-4 border-slate-300 text-slate-700 hover:bg-slate-50"
          >
            Đóng
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handlePrint}
            className="h-9 text-xs bg-[#1657CB] hover:bg-[#1249AF] text-white font-semibold px-5 flex items-center gap-1.5 shadow-xs"
          >
            <Printer className="size-3.5" />
            <span>{printActionLabel}</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
