import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TOUR_CLOSE_DELAY_MS, type TourStep } from "@/constants/onboarding.constants";
import { cn } from "@/lib/utils";
import {
  centerBox,
  measureTarget,
  placeCard,
  revealTarget,
  type ArrowSide,
  type Box,
  type Size,
} from "./tour-geometry";

/** Đường cong êm: nhanh lúc đầu, giảm tốc nhẹ khi tới đích. */
const EASE = "ease-[cubic-bezier(0.22,1,0.36,1)]";
const MOVE = `duration-500 ${EASE} motion-reduce:transition-none`;
const SCRIM = "rgb(8 20 45 / 0.62)";

const sameBox = (a: Box | null, b: Box | null) =>
  a === b ||
  (!!a &&
    !!b &&
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height);
const sameSize = (a: Size, b: Size) => a.width === b.width && a.height === b.height;

const arrowStyle = (side: ArrowSide, offset: number) =>
  side === "left"
    ? { left: -6, top: offset - 6 }
    : side === "top"
      ? { top: -6, left: offset - 6 }
      : { bottom: -6, left: offset - 6 };
const ARROW_BORDER: Record<ArrowSide, string> = {
  left: "border-b border-l",
  top: "border-l border-t",
  bottom: "border-b border-r",
};

interface OnboardingTourProps {
  steps: TourStep[];
  /** `completed` = true khi đi hết các bước, false khi bỏ qua / đóng giữa chừng. */
  onClose: (completed: boolean) => void;
}

/**
 * Hướng dẫn từng bước: làm mờ nền, khoét một vùng sáng quanh phần tử cần giới thiệu và đặt hộp chú thích cạnh đó.
 * Vùng sáng và hộp chú thích trượt mượt giữa các bước (chỉ animate transform / kích thước); tôn trọng `prefers-reduced-motion`.
 */
export function OnboardingTour({ steps, onClose }: OnboardingTourProps) {
  const [index, setIndex] = useState(0);
  const [viewport, setViewport] = useState<Size>(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  const [box, setBox] = useState<Box | null>(null);
  const [cardSize, setCardSize] = useState<Size>({ width: 0, height: 0 });
  /** Bật transition sau lần đặt vị trí đầu tiên để vùng sáng / hộp không "bay" từ góc màn hình vào. */
  const [animated, setAnimated] = useState(false);
  const [visible, setVisible] = useState(false);
  const direction = useRef<1 | -1>(1);
  const closing = useRef(false);
  const closeTimer = useRef<number | undefined>(undefined);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  const step = steps[index]!;
  const isFirst = index === 0;
  const isLast = index === steps.length - 1;
  const target = step.target;

  const measure = useCallback(() => {
    setViewport((prev) => {
      const next = { width: window.innerWidth, height: window.innerHeight };
      return sameSize(prev, next) ? prev : next;
    });
    const next = target ? measureTarget(target) : null;
    setBox((prev) => (sameBox(prev, next) ? prev : next));
  }, [target]);

  // Đổi bước: cuộn phần tử vào tầm nhìn rồi đo lại vị trí.
  useLayoutEffect(() => {
    if (target) revealTarget(target);
    measure();
  }, [target, measure]);

  // Cửa sổ đổi kích thước / cuộn: vùng sáng bám theo phần tử.
  useEffect(() => {
    let frame = 0;
    let settle: number | undefined;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const onResize = () => {
      schedule();
      // Menu trái tự thu gọn khi đổi cỡ màn hình (có transition chiều rộng): đo lại sau khi xong.
      window.clearTimeout(settle);
      settle = window.setTimeout(measure, 260);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", schedule, true);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", schedule, true);
    };
  }, [measure]);

  // Kích thước hộp chú thích đổi theo nội dung từng bước.
  useLayoutEffect(() => {
    const element = cardRef.current;
    if (!element) return;
    const read = () => {
      const next = { width: element.offsetWidth, height: element.offsetHeight };
      setCardSize((prev) => (sameSize(prev, next) ? prev : next));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Hiện dần lớp phủ, rồi mới bật transition di chuyển.
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      setVisible(true);
      second = requestAnimationFrame(() => setAnimated(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, []);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  // Giữ tiêu điểm bàn phím ở nút "Tiếp theo" mỗi khi đổi bước.
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, [index]);

  const close = (completed: boolean) => {
    if (closing.current) return;
    closing.current = true;
    setVisible(false);
    closeTimer.current = window.setTimeout(() => onClose(completed), TOUR_CLOSE_DELAY_MS);
  };
  const go = (delta: 1 | -1) => {
    const nextIndex = index + delta;
    if (nextIndex < 0) return;
    if (nextIndex >= steps.length) {
      close(true);
      return;
    }
    direction.current = delta;
    setIndex(nextIndex);
  };

  // Phím tắt: ← → chuyển bước, Esc bỏ qua, Tab chỉ xoay vòng trong hộp chú thích.
  const actions = useRef({ go, close });
  actions.current = { go, close };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        actions.current.go(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        actions.current.go(-1);
      } else if (event.key === "Escape") {
        event.preventDefault();
        actions.current.close(false);
      } else if (event.key === "Tab") {
        const focusable = Array.from(
          cardRef.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? [],
        );
        if (focusable.length === 0) return;
        const first = focusable[0]!;
        const last = focusable[focusable.length - 1]!;
        const active = document.activeElement;
        if (!cardRef.current?.contains(active)) {
          event.preventDefault();
          first.focus();
        } else if (event.shiftKey && active === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const spotlight = box ?? centerBox(viewport);
  const placement = placeCard(box, step.placement, cardSize, viewport);
  const arrow = placement.arrow ?? { side: "left" as const, offset: 24 };
  const Icon = step.icon;

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-100 overflow-hidden transition-opacity duration-200 ease-out motion-reduce:transition-none",
        visible ? "opacity-100" : "opacity-0",
      )}
    >
      {/* Vùng sáng: box-shadow khổng lồ làm mờ toàn bộ phần còn lại của màn hình. */}
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute rounded-2xl",
          animated && `transition-[top,left,width,height] ${MOVE}`,
        )}
        style={{
          top: spotlight.top,
          left: spotlight.left,
          width: spotlight.width,
          height: spotlight.height,
          boxShadow: `0 0 0 9999px ${SCRIM}`,
        }}
      >
        <div
          className={cn(
            "tour-pulse absolute inset-0 rounded-2xl transition-opacity duration-300 motion-reduce:transition-none",
            box ? "opacity-100" : "opacity-0",
          )}
        />
      </div>

      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={cn(
          "absolute left-0 top-0 w-85 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-card text-card-foreground shadow-2xl will-change-transform",
          animated && `transition-transform ${MOVE}`,
        )}
        style={{ transform: `translate3d(${placement.left}px, ${placement.top}px, 0)` }}
      >
        <span
          aria-hidden="true"
          className={cn(
            "absolute size-3 rotate-45 bg-card",
            ARROW_BORDER[arrow.side],
            placement.arrow ? "opacity-100" : "opacity-0",
            animated && `transition-[top,left,bottom,opacity] ${MOVE}`,
          )}
          style={arrowStyle(arrow.side, arrow.offset)}
        />

        <button
          type="button"
          onClick={() => close(false)}
          aria-label="Đóng hướng dẫn"
          className="absolute right-3 top-3 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-4" />
        </button>

        <div className="p-5 pb-4">
          <div
            key={step.id}
            aria-live="polite"
            className={cn(
              "animate-in fade-in-0 duration-300 motion-reduce:animate-none",
              direction.current === 1 ? "slide-in-from-right-3" : "slide-in-from-left-3",
            )}
          >
            <div className="mb-3 grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
              <Icon className="size-5" />
            </div>
            <h2 id={titleId} className="pr-8 text-base font-semibold leading-snug text-foreground">
              {step.title}
            </h2>
            <p id={descriptionId} className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {step.description}
            </p>
          </div>

          <div className="mt-5 flex items-center justify-between">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {steps.map((item, dot) => (
                <span
                  key={item.id}
                  className={cn(
                    "h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none",
                    dot === index
                      ? "w-5 bg-primary"
                      : dot < index
                        ? "w-1.5 bg-primary/40"
                        : "w-1.5 bg-border",
                  )}
                />
              ))}
            </div>
            <span className="num text-xs text-muted-foreground">
              {index + 1}/{steps.length}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3">
          {isLast ? (
            <span />
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => close(false)}
            >
              Bỏ qua
            </Button>
          )}
          <div className="flex items-center gap-2">
            {!isFirst && (
              <Button type="button" variant="outline" size="sm" onClick={() => go(-1)}>
                <ArrowLeft className="size-4" />
                Quay lại
              </Button>
            )}
            <Button ref={nextRef} type="button" size="sm" onClick={() => go(1)}>
              {isLast ? "Hoàn tất" : isFirst ? "Bắt đầu" : "Tiếp theo"}
              {isLast ? <Check className="size-4" /> : <ArrowRight className="size-4" />}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
