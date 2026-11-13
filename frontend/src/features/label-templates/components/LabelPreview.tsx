import type { CSSProperties } from "react";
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

/** Xem trước tem theo đúng kích thước (mm) và vị trí các thành phần, với dữ liệu mẫu. */
export function LabelPreview({ widthMm, heightMm, layout, scale = 5, className }: {
  widthMm: number;
  heightMm: number;
  layout: LabelLayout;
  /** px cho mỗi mm */
  scale?: number;
  className?: string;
}) {
  const place = (e: LabelElement): CSSProperties => ({
    left: e.x * scale,
    top: e.y * scale,
    fontSize: (e.fontSize ?? 8) * PT_TO_MM * scale,
    lineHeight: 1.1,
  });
  return (
    <div className={cn("overflow-auto", className)}>
      <div
        role="img"
        aria-label={`Xem trước tem ${widthMm} × ${heightMm} mm`}
        className="relative shrink-0 rounded-md border border-border bg-white text-black shadow-card"
        style={{ width: widthMm * scale, height: heightMm * scale }}
      >
        {layout.elements.filter((e) => e.visible).map((e) => (
          <div key={e.type} className="absolute whitespace-nowrap" style={place(e)}>
            {e.type === LabelElementType.Barcode ? (
              <div style={{ width: 22 * scale, height: 6 * scale, backgroundImage: "repeating-linear-gradient(90deg,#000 0 2px,#fff 2px 4px,#000 4px 5px,#fff 5px 8px)" }} />
            ) : e.type === LabelElementType.Logo ? (
              <span className="font-display font-bold tracking-wide text-primary">SASCO</span>
            ) : (
              <span className={cn(e.type === LabelElementType.Epc && "font-mono")}>
                {(SAMPLE[e.type] ?? LABEL_ELEMENT_LABEL[e.type]).slice(0, e.maxChars ?? 200)}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
