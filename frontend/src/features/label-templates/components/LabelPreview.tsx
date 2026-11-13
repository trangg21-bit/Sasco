import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { LABEL_ELEMENT_LABEL } from "@/constants/label-template.constants";
import { LabelElementType, type LabelElement, type LabelLayout } from "@/types/label-template.types";

const SAMPLE: Record<string, string> = {
  [LabelElementType.Name]: "Tên sản phẩm mẫu",
  [LabelElementType.Sku]: "SKU-0001",
  [LabelElementType.Price]: "125.000 ₫",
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
const LABEL_CORNER_MM = 1.5;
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
      <g fill="none" stroke="#9aa3b2" strokeOpacity={0.22} strokeWidth={Math.max(1, scale * 0.18)} strokeLinecap="round">
        <path d={`M ${w * 0.62} ${h * 0.86} h ${w * 0.3} v ${-h * 0.12} h ${-w * 0.24} v ${h * 0.06} h ${w * 0.18}`} />
        <path d={`M ${w * 0.62} ${h * 0.92} h ${w * 0.34}`} />
      </g>
      <rect x={w * 0.55} y={h * 0.8} width={scale * 3} height={scale * 2.2} rx={scale * 0.3} fill="#9aa3b2" fillOpacity={0.28} />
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
  return (
    <div
      role="img"
      aria-label={`Tem ${widthMm} × ${heightMm} mm`}
      className={cn("relative shrink-0 overflow-hidden border border-black/10 bg-gradient-to-br from-white to-neutral-100 text-black", className)}
      style={{ width: widthMm * scale, height: heightMm * scale, borderRadius: LABEL_CORNER_MM * scale, ...style }}
    >
      <Inlay scale={scale} widthMm={widthMm} heightMm={heightMm} />
      {layout.elements.filter((e) => e.visible).map((e) => (
        <div key={e.type} className="absolute whitespace-nowrap" style={place(e)}>
          {e.type === LabelElementType.Barcode ? (
            <div className="flex flex-col items-center gap-0.5">
              <Barcode widthPx={22 * scale} heightPx={5 * scale} />
              <span className="font-mono" style={{ fontSize: 2 * scale }}>{SAMPLE_BARCODE}</span>
            </div>
          ) : e.type === LabelElementType.Logo ? (
            <span className="font-display font-bold tracking-wide text-primary">SASCO</span>
          ) : (
            <span className={cn(e.type === LabelElementType.Epc && "font-mono", e.type === LabelElementType.Price && "font-semibold")}>
              {(SAMPLE[e.type] ?? LABEL_ELEMENT_LABEL[e.type]).slice(0, e.maxChars ?? 200)}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

/** Đường kích thước ghi số đo (mm) bên cạnh tem. */
function Dimension({ label, vertical = false, style }: { label: string; vertical?: boolean; style: CSSProperties }) {
  const line = <span className={cn("bg-border", vertical ? "w-px flex-1" : "h-px flex-1")} />;
  return (
    <div className={cn("num flex items-center gap-1.5 text-[11px] text-muted-foreground", vertical && "flex-col")} style={style}>
      {line}
      <span className={vertical ? "[writing-mode:vertical-rl]" : ""}>{label}</span>
      {line}
    </div>
  );
}

/** Tem phóng to, có ghi kích thước. */
function ZoomedLabel(size: LabelSize) {
  return (
    <div className="mx-auto flex w-fit flex-col gap-1.5">
      <Dimension label={`${size.widthMm} mm`} style={{ width: size.widthMm * ZOOM_SCALE }} />
      <div className="flex items-center gap-2">
        <LabelFace {...size} scale={ZOOM_SCALE} className="shadow-pop" />
        <Dimension label={`${size.heightMm} mm`} vertical style={{ height: size.heightMm * ZOOM_SCALE }} />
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
      <div className="relative rounded-lg shadow-pop" style={{ width, height, background: "linear-gradient(160deg,#d9b48a,#c79a69)" }}>
        {/* nắp hộp và băng keo */}
        <div className="absolute inset-x-0 top-0 h-[14%] rounded-t-lg bg-black/10" />
        <div className="absolute inset-y-0 left-1/2 w-[14%] -translate-x-1/2 bg-white/30" />
        <div className="absolute inset-0 rounded-lg bg-gradient-to-tr from-black/10 via-transparent to-white/20" />
        <LabelFace {...size} scale={ON_PRODUCT_SCALE} className="shadow-md"
          style={{ position: "absolute", left: (width - labelW) / 2, top: Math.max(height * 0.2, (height - labelH) / 2 + 6), transform: "rotate(-1.5deg)" }} />
      </div>
      <div className="mx-auto mt-1 h-2 rounded-[50%] bg-black/10 blur-[3px]" style={{ width: width * 0.9 }} />
    </div>
  );
}

function Pane({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-input bg-muted/40 px-4 py-4 [background-image:radial-gradient(var(--color-border)_1px,transparent_1px)] [background-size:16px_16px]">
      <p className="text-center text-xs font-medium text-muted-foreground">{title}</p>
      <div className="flex min-h-0 flex-1 items-center overflow-x-auto"><div className="mx-auto">{children}</div></div>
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
    <div className={cn("space-y-2", className)}>
      <div className="grid gap-3 md:grid-cols-2">
        <Pane title="Gắn trên sản phẩm"><LabelOnProduct {...label} /></Pane>
        <Pane title="Tem phóng to"><ZoomedLabel {...label} /></Pane>
      </div>
      <p className="text-center text-xs text-muted-foreground">Hiển thị đúng bố cục và kích thước tem {label.widthMm} × {label.heightMm} mm với dữ liệu mẫu.</p>
    </div>
  );
}
