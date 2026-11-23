import type { CSSProperties, ReactNode } from "react";
import { Eye, Info, Package, Tag } from "lucide-react";
import { cn } from "@/lib/utils";
import { LABEL_ELEMENT_LABEL } from "@/constants/label-template.constants";
import { LabelElementType, type LabelElement, type LabelLayout } from "@/types/label-template.types";

const SAMPLE: Record<string, string> = {
  [LabelElementType.Name]: "Tên sản phẩm mẫu",
  [LabelElementType.Sku]: "SKU-0001",
  [LabelElementType.Price]: "125.000 đ",
  [LabelElementType.Epc]: "E280 1160 6000 0209 3F4A",
};

/** 1 pt ≈ 0,3528 mm */
const PT_TO_MM = 0.3528;
/** Số px cho mỗi mm: tem phóng to xem chi tiết / tem gắn trên sản phẩm (nhỏ hơn, gần kích thước thật). */
const ZOOM_SCALE = 5;
const ON_PRODUCT_SCALE = 2.4;
/** Sản phẩm mô phỏng luôn lớn hơn tem tối thiểu từng này lần (theo mỗi chiều). */
const PRODUCT_TO_LABEL_RATIO = 2.2;
const PRODUCT_MIN_PX = { width: 200, height: 150 };
const LABEL_CORNER_MM = 2.4;
const SAMPLE_BARCODE = "SKU-0001";

interface LabelSize { widthMm: number; heightMm: number; layout: LabelLayout }

/** Vạch mã vạch mô phỏng, sinh cố định từ nội dung (không phải mã vạch thật, chỉ để xem bố cục). */
function barcodeBars(text: string): number[] {
  const widths: number[] = [];
  for (const ch of `*${text}*`) {
    const code = ch.charCodeAt(0);
    for (let bit = 0; bit < 6; bit++) widths.push(1 + ((code >> bit) & 1) + (bit % 3 === 0 ? 1 : 0));
  }
  return widths;
}

/** Vạch (chỉ số chẵn) xen kẽ khoảng trống (chỉ số lẻ), tổng độ rộng đúng `widthPx`. */
function Barcode({ widthPx, heightPx }: { widthPx: number; heightPx: number }) {
  const widths = barcodeBars(SAMPLE_BARCODE);
  const unit = widthPx / widths.reduce((sum, w) => sum + w, 0);
  let x = 0;
  return (
    <svg width={widthPx} height={heightPx} viewBox={`0 0 ${widthPx} ${heightPx}`} aria-hidden>
      {widths.map((w, i) => {
        const bar = i % 2 === 0 ? <rect key={i} x={x} y={0} width={w * unit} height={heightPx} fill="#111" /> : null;
        x += w * unit;
        return bar;
      })}
    </svg>
  );
}

/** Ăng-ten RFID mờ phía sau nội dung, như lớp inlay thật của tem. */
function Inlay({ scale, widthMm, heightMm }: { scale: number; widthMm: number; heightMm: number }) {
  const w = widthMm * scale;
  const h = heightMm * scale;
  return (
    <svg className="pointer-events-none absolute inset-0" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      <g fill="none" stroke="#94a3b8" strokeOpacity={0.3} strokeWidth={Math.max(1, scale * 0.2)} strokeLinecap="round">
        <path d={`M ${w * 0.62} ${h * 0.86} h ${w * 0.3} v ${-h * 0.12} h ${-w * 0.24} v ${h * 0.06} h ${w * 0.18}`} />
        <path d={`M ${w * 0.62} ${h * 0.92} h ${w * 0.34}`} />
      </g>
      <rect x={w * 0.55} y={h * 0.8} width={scale * 3} height={scale * 2.2} rx={scale * 0.3} fill="#94a3b8" fillOpacity={0.3} />
    </svg>
  );
}

/** Mặt tem theo đúng kích thước (mm) và vị trí các thành phần, với dữ liệu mẫu. */
function LabelFace({ widthMm, heightMm, layout, scale, className, style }: LabelSize & { scale: number; className?: string; style?: CSSProperties }) {
  const place = (e: LabelElement): CSSProperties => ({
    left: e.x * scale,
    top: e.y * scale,
    fontSize: (e.fontSize ?? 8) * PT_TO_MM * scale,
    lineHeight: 1.1,
  });
  const radius = Math.max(4, LABEL_CORNER_MM * scale);
  return (
    <div
      role="img"
      aria-label={`Tem ${widthMm} × ${heightMm} mm`}
      className={cn("relative shrink-0 overflow-hidden border border-black/10 bg-white text-black", className)}
      style={{ width: widthMm * scale, height: heightMm * scale, borderRadius: radius, ...style }}
    >
      <Inlay scale={scale} widthMm={widthMm} heightMm={heightMm} />
      {layout.elements.filter((e) => e.visible).map((e) => {
        if (e.type === LabelElementType.Barcode) {
          const marginMm = Math.max(2, e.x ?? 2);
          const barcodeWidthMm = Math.max(20, widthMm - marginMm * 2);
          return (
            <div
              key={e.type}
              className="absolute"
              style={{
                left: marginMm * scale,
                top: e.y * scale,
                width: barcodeWidthMm * scale,
              }}
            >
              <div className="flex flex-col items-center gap-0.5 w-full">
                <Barcode widthPx={barcodeWidthMm * scale} heightPx={5.5 * scale} />
                <span className="font-mono text-slate-800 font-medium" style={{ fontSize: 2.2 * scale }}>
                  {SAMPLE_BARCODE}
                </span>
              </div>
            </div>
          );
        }
        return (
          <div key={e.type} className="absolute whitespace-nowrap" style={place(e)}>
            {e.type === LabelElementType.Logo ? (
              <span className="font-display font-bold tracking-wide text-primary">SASCO</span>
            ) : (
              <span className={cn(e.type === LabelElementType.Epc && "font-mono text-slate-800", e.type === LabelElementType.Price && "font-bold text-black")}>
                {(SAMPLE[e.type] ?? LABEL_ELEMENT_LABEL[e.type]).slice(0, e.maxChars ?? 200)}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Mũi tên chỉ kích thước chiều rộng (mm) của tem. */
function HorizontalDimension({ widthPx, label }: { widthPx: number; label: string }) {
  return (
    <div className="flex items-center gap-1.5" style={{ width: widthPx }}>
      <div className="flex flex-1 items-center">
        <svg className="size-2 shrink-0 text-blue-500" viewBox="0 0 6 8" fill="currentColor">
          <path d="M6 0 L0 4 L6 8 Z" />
        </svg>
        <div className="h-[1.5px] w-full bg-blue-300" />
      </div>
      <span className="shrink-0 rounded-md bg-blue-100/90 px-2.5 py-0.5 text-xs font-medium text-blue-700">
        {label}
      </span>
      <div className="flex flex-1 items-center">
        <div className="h-[1.5px] w-full bg-blue-300" />
        <svg className="size-2 shrink-0 text-blue-500" viewBox="0 0 6 8" fill="currentColor">
          <path d="M0 0 L6 4 L0 8 Z" />
        </svg>
      </div>
    </div>
  );
}

/** Mũi tên chỉ kích thước chiều cao (mm) của tem. */
function VerticalDimension({ heightPx, label }: { heightPx: number; label: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5" style={{ height: heightPx }}>
      <div className="flex flex-1 flex-col items-center">
        <svg className="size-2 shrink-0 text-blue-500" viewBox="0 0 8 6" fill="currentColor">
          <path d="M0 6 L4 0 L8 6 Z" />
        </svg>
        <div className="w-[1.5px] h-full bg-blue-300" />
      </div>
      <span className="shrink-0 whitespace-nowrap rounded-md bg-blue-100/90 px-2 py-0.5 text-xs font-medium text-blue-700">
        {label}
      </span>
      <div className="flex flex-1 flex-col items-center">
        <div className="w-[1.5px] h-full bg-blue-300" />
        <svg className="size-2 shrink-0 text-blue-500" viewBox="0 0 8 6" fill="currentColor">
          <path d="M0 0 L4 6 L8 0 Z" />
        </svg>
      </div>
    </div>
  );
}

/** Tem phóng to, có mũi tên chỉ kích thước chuẩn. */
function ZoomedLabel(size: LabelSize) {
  const widthPx = size.widthMm * ZOOM_SCALE;
  const heightPx = size.heightMm * ZOOM_SCALE;

  return (
    <div className="relative inline-flex flex-col items-center">
      {/* Kích thước chiều rộng phía trên */}
      <div className="mb-2.5">
        <HorizontalDimension widthPx={widthPx} label={`${size.widthMm} mm`} />
      </div>

      {/* Mặt tem và kích thước chiều cao bên phải */}
      <div className="relative">
        <LabelFace
          {...size}
          scale={ZOOM_SCALE}
          className="border border-slate-200/90 bg-white shadow-md"
        />

        {/* Kích thước chiều cao bên phải tem */}
        <div className="absolute left-[calc(100%+12px)] top-0 flex h-full items-center">
          <VerticalDimension heightPx={heightPx} label={`${size.heightMm} mm`} />
        </div>
      </div>
    </div>
  );
}

/** Hộp hàng mô phỏng với tem dán lên mặt trước, để thấy tem to nhỏ thế nào so với sản phẩm. */
function LabelOnProduct(size: LabelSize) {
  const labelW = size.widthMm * ON_PRODUCT_SCALE;
  const labelH = size.heightMm * ON_PRODUCT_SCALE;
  const width = Math.max(PRODUCT_MIN_PX.width, labelW * PRODUCT_TO_LABEL_RATIO);
  const height = Math.max(PRODUCT_MIN_PX.height, labelH * PRODUCT_TO_LABEL_RATIO);
  return (
    <div className="mx-auto" style={{ width, height: height + 18 }} aria-label="Tem dán trên sản phẩm" role="group">
      <div className="relative rounded-xl shadow-md" style={{ width, height, background: "linear-gradient(160deg,#d9b48a,#c79a69)" }}>
        {/* nắp hộp và băng keo */}
        <div className="absolute inset-x-0 top-0 h-[14%] rounded-t-xl bg-black/10" />
        <div className="absolute inset-y-0 left-1/2 w-[14%] -translate-x-1/2 bg-white/30" />
        <div className="absolute inset-0 rounded-xl bg-gradient-to-tr from-black/10 via-transparent to-white/20" />
        <LabelFace
          {...size}
          scale={ON_PRODUCT_SCALE}
          className="shadow-md"
          style={{ position: "absolute", left: (width - labelW) / 2, top: Math.max(height * 0.2, (height - labelH) / 2 + 6), transform: "rotate(-1.5deg)" }}
        />
      </div>
      <div className="mx-auto mt-2 h-2.5 rounded-[50%] bg-black/10 blur-[4px]" style={{ width: width * 0.9 }} />
    </div>
  );
}

function Pane({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-blue-100 bg-white shadow-xs">
      <div className="flex items-center gap-2 border-b border-blue-100/70 bg-[#dbeafe] px-4 py-2.5">
        {icon}
        <span className="text-sm font-semibold text-blue-950">{title}</span>
      </div>
      <div className="flex min-h-[220px] flex-1 items-center justify-center overflow-x-auto bg-[#ecf3fd]/60 p-4">
        {children}
      </div>
    </div>
  );
}

/**
 * Xem trước mẫu tem: bên trái là tem gắn lên sản phẩm (gần kích thước thật), bên phải là tem phóng to có ghi kích thước.
 * Dữ liệu trên tem là dữ liệu mẫu.
 */
export function LabelPreview(size: LabelSize & { className?: string }) {
  const { className, ...label } = size;
  return (
    <div className={cn("space-y-3", className)}>
      <div className="overflow-hidden rounded-2xl border border-blue-200/80 bg-[#f4f8fe]">
        <div className="flex items-center gap-2 border-b border-blue-200/60 bg-[#dbeafe] px-4 py-2.5">
          <Eye className="size-4.5 shrink-0 text-blue-600" />
          <span className="text-sm font-bold text-blue-950">Xem trước tem</span>
        </div>
        <div className="grid gap-3.5 p-3.5 md:grid-cols-2">
          <Pane
            icon={<Package className="size-4 shrink-0 text-blue-600" />}
            title="Gắn trên sản phẩm"
          >
            <LabelOnProduct {...label} />
          </Pane>
          <Pane
            icon={<Tag className="size-4 shrink-0 text-blue-600" />}
            title={`Tem phóng to (${label.widthMm} × ${label.heightMm} mm)`}
          >
            <ZoomedLabel {...label} />
          </Pane>
        </div>
      </div>
      <div className="flex items-center justify-center gap-1.5 pt-0.5 text-xs text-slate-600">
        <Info className="size-4 shrink-0 text-blue-600" />
        <span>Hiển thị dạng bố cục và kích thước tem {label.widthMm} × {label.heightMm} mm với dữ liệu mẫu.</span>
      </div>
    </div>
  );
}
