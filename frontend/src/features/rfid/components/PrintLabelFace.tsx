import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";
import { LabelElementType } from "@/types/label-template.types";
import type { LabelPrintJob } from "@/types/label-print.types";

export function LabelBarcode({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (ref.current)
      JsBarcode(ref.current, value, {
        format: "CODE128",
        height: 30,
        width: 1,
        margin: 10,
        fontSize: 12,
        displayValue: true,
      });
  }, [value]);
  return (
    <svg
      ref={ref}
      aria-label={`Barcode ${value}`}
      style={{ height: "10mm", width: "auto", maxWidth: "100%" }}
    />
  );
}

/** Dùng cùng một mặt tem cho xem trước và in, theo kích thước và tọa độ mm của mẫu đã lưu. */
export function PrintLabelFace({ job, epc }: { job: LabelPrintJob; epc: string }) {
  const values: Partial<Record<LabelElementType, string>> = {
    [LabelElementType.Name]: job.productName,
    [LabelElementType.Sku]: job.skuCode,
    [LabelElementType.Price]: `${job.retailPrice.toLocaleString("vi-VN")} ₫`,
    [LabelElementType.Epc]: epc,
    [LabelElementType.Logo]: "SASCO",
  };
  return (
    <div
      className="print-label"
      style={{
        position: "relative",
        width: `${job.template.widthMm}mm`,
        height: `${job.template.heightMm}mm`,
        background: "white",
        color: "black",
        overflow: "hidden",
        flexShrink: 0,
      }}
    >
      {job.template.layout.elements
        .filter((e) => e.visible)
        .map((e) => (
          <div
            key={e.type}
            style={{
              position: "absolute",
              left: `${e.x}mm`,
              top: `${e.y}mm`,
              fontSize: `${e.fontSize ?? 8}pt`,
              maxWidth: `${Math.max(0, job.template.widthMm - e.x)}mm`,
              whiteSpace: "nowrap",
              lineHeight: 1.15,
            }}
          >
            {e.type === LabelElementType.Barcode ? (
              <LabelBarcode value={job.barcode} />
            ) : (
              (values[e.type] ?? "").slice(0, e.maxChars ?? 200)
            )}
          </div>
        ))}
    </div>
  );
}
