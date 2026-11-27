import type { HandoverSignature } from "@/types/inventory-audit.types";

const clampCoord = (value: number) => Math.max(0, Math.min(1000, Math.round(value)));

/** Chuyển mảng nét vẽ chữ ký `[0..1000, 0..1000]` thành danh sách path SVG; bỏ qua nét không hợp lệ. */
function buildSignaturePaths(signature?: HandoverSignature | null): string[] {
  if (!Array.isArray(signature)) return [];
  const paths: string[] = [];
  for (const stroke of signature) {
    if (!Array.isArray(stroke) || stroke.length < 2) continue;
    const points = stroke.filter(
      (point): point is [number, number] =>
        Array.isArray(point) &&
        point.length >= 2 &&
        typeof point[0] === "number" &&
        Number.isFinite(point[0]) &&
        typeof point[1] === "number" &&
        Number.isFinite(point[1]),
    );
    if (points.length < 2) continue;
    const [firstX, firstY] = points[0]!;
    const segments = [`M${clampCoord(firstX)} ${clampCoord(firstY)}`];
    for (let index = 1; index < points.length; index += 1) {
      const [x, y] = points[index]!;
      segments.push(`L${clampCoord(x)} ${clampCoord(y)}`);
    }
    paths.push(segments.join(" "));
  }
  return paths;
}

/** Hiển thị chữ ký tay dạng vector SVG để giữ sắc nét cả khi xem trước và in biên bản PDF. */
export function HandoverSignatureMark({
  signature,
  label,
}: {
  signature?: HandoverSignature | null | undefined;
  label: string;
}) {
  const paths = buildSignaturePaths(signature);
  if (!paths.length) return null;

  return (
    <svg
      role="img"
      aria-label={`Chữ ký ${label}`}
      viewBox="0 0 1000 1000"
      preserveAspectRatio="none"
      className="signature-svg mx-auto block h-20 w-44"
      fill="none"
    >
      {paths.map((d, index) => (
        <path
          key={index}
          d={d}
          stroke="#0f172a"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

