import {
  TOUR_ATTRIBUTE,
  TOUR_CARD_GAP,
  TOUR_SPOTLIGHT_PADDING,
  TOUR_VIEWPORT_MARGIN,
  TourPlacement,
  type TourTarget,
} from "@/constants/onboarding.constants";

export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}
export interface Size {
  width: number;
  height: number;
}
export type ArrowSide = "left" | "top" | "bottom";
export interface CardPlacement {
  top: number;
  left: number;
  arrow: { side: ArrowSide; offset: number } | null;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

export const findTargets = (target: TourTarget): HTMLElement[] =>
  Array.from(document.querySelectorAll<HTMLElement>(`[${TOUR_ATTRIBUTE}="${target}"]`));

/** Đưa phần tử vào vùng nhìn thấy của menu cuộn (menu trái có `overflow-y-auto`). */
export function revealTarget(target: TourTarget) {
  const elements = findTargets(target);
  elements.at(-1)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  elements[0]?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/** Hình chữ nhật bao quanh mọi phần tử cùng `data-tour` (một nhóm menu gồm nhiều dòng), đã cộng khoảng đệm. */
export function measureTarget(target: TourTarget): Box | null {
  const rects = findTargets(target)
    .map((element) => element.getBoundingClientRect())
    .filter((rect) => rect.width > 0 || rect.height > 0);
  if (rects.length === 0) return null;
  const top = Math.min(...rects.map((r) => r.top));
  const left = Math.min(...rects.map((r) => r.left));
  const right = Math.max(...rects.map((r) => r.right));
  const bottom = Math.max(...rects.map((r) => r.bottom));
  const pad = TOUR_SPOTLIGHT_PADDING;
  return {
    top: top - pad,
    left: left - pad,
    width: right - left + pad * 2,
    height: bottom - top + pad * 2,
  };
}

/** Điểm giữa màn hình, kích thước 0: vùng sáng thu lại nên toàn màn hình bị làm mờ. */
export const centerBox = (viewport: Size): Box => ({
  top: viewport.height / 2,
  left: viewport.width / 2,
  width: 0,
  height: 0,
});

/**
 * Đặt hộp chú thích cạnh vùng làm nổi bật. Ưu tiên theo `placement`, tự đổi hướng khi tràn màn hình,
 * và luôn kẹp trong màn hình. `arrow` là mũi tên trỏ vào phần tử (null khi đặt giữa màn hình).
 */
export function placeCard(
  box: Box | null,
  placement: TourPlacement,
  card: Size,
  viewport: Size,
): CardPlacement {
  const margin = TOUR_VIEWPORT_MARGIN;
  const gap = TOUR_CARD_GAP;
  const maxLeft = Math.max(margin, viewport.width - card.width - margin);
  const maxTop = Math.max(margin, viewport.height - card.height - margin);

  if (!box || placement === TourPlacement.Center) {
    return {
      top: Math.max(margin, (viewport.height - card.height) / 2),
      left: Math.max(margin, (viewport.width - card.width) / 2),
      arrow: null,
    };
  }

  const centerX = box.left + box.width / 2;
  const centerY = box.top + box.height / 2;

  if (
    placement === TourPlacement.Right &&
    box.left + box.width + gap + card.width <= viewport.width - margin
  ) {
    const top = clamp(centerY - card.height / 2, margin, maxTop);
    return {
      top,
      left: box.left + box.width + gap,
      arrow: { side: "left", offset: clamp(centerY - top, 24, Math.max(24, card.height - 24)) },
    };
  }

  // Phía dưới; nếu không đủ chỗ thì lật lên phía trên.
  const fitsBelow = box.top + box.height + gap + card.height <= viewport.height - margin;
  const left = clamp(centerX - card.width / 2, margin, maxLeft);
  const arrowOffset = clamp(centerX - left, 24, Math.max(24, card.width - 24));
  if (fitsBelow || box.top - gap - card.height < margin) {
    return {
      top: clamp(box.top + box.height + gap, margin, maxTop),
      left,
      arrow: { side: "top", offset: arrowOffset },
    };
  }
  return { top: box.top - gap - card.height, left, arrow: { side: "bottom", offset: arrowOffset } };
}
