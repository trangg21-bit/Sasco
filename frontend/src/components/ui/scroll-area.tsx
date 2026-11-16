import * as React from "react";
import * as ScrollAreaPrimitive from "@radix-ui/react-scroll-area";

import { cn } from "@/lib/utils";

type ScrollOrientation = "vertical" | "horizontal" | "both";

type ScrollAreaProps = React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Root> & {
  /** Chiều cuộn có thanh cuộn: mặc định dọc. Đặt chiều cao (`max-h-*` / `h-*`) trên chính ScrollArea để có thanh dọc. */
  orientation?: ScrollOrientation;
  /** Class cho vùng chứa nội dung cuộn (viewport) */
  viewportClassName?: string;
};

/**
 * Vùng cuộn dùng chung có thanh cuộn tự vẽ, cùng kiểu với thanh cuộn gốc của dự án (xem `styles.css`): mảnh, bo tròn,
 * màu thương hiệu, chỉ hiện khi rê chuột / đang cuộn. Dùng khi cần thanh cuộn tự ẩn hoặc giống nhau tuyệt đối trên mọi trình duyệt;
 * còn lại `overflow-auto` thường đã có thanh cuộn đúng kiểu.
 *
 * ```tsx
 * <ScrollArea className="max-h-80" orientation="both">…</ScrollArea>
 * ```
 */
const ScrollArea = React.forwardRef<React.ElementRef<typeof ScrollAreaPrimitive.Root>, ScrollAreaProps>(
  ({ className, viewportClassName, orientation = "vertical", children, ...props }, ref) => (
    <ScrollAreaPrimitive.Root ref={ref} className={cn("relative overflow-hidden", className)} {...props}>
      <ScrollAreaPrimitive.Viewport className={cn("size-full rounded-[inherit] [&>div]:!block", viewportClassName)}>
        {children}
      </ScrollAreaPrimitive.Viewport>
      {orientation !== "horizontal" && <ScrollBar orientation="vertical" />}
      {orientation !== "vertical" && <ScrollBar orientation="horizontal" />}
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  ),
);
ScrollArea.displayName = "ScrollArea";

const ScrollBar = React.forwardRef<
  React.ElementRef<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>,
  React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>
>(({ className, orientation = "vertical", ...props }, ref) => (
  <ScrollAreaPrimitive.ScrollAreaScrollbar
    ref={ref}
    orientation={orientation}
    className={cn(
      "flex touch-none select-none p-[3px] transition-opacity data-[state=hidden]:opacity-0 data-[state=visible]:opacity-100",
      orientation === "vertical" && "h-full w-3",
      orientation === "horizontal" && "h-3 flex-col",
      className,
    )}
    {...props}
  >
    <ScrollAreaPrimitive.ScrollAreaThumb className="relative flex-1 cursor-pointer rounded-full bg-[var(--scrollbar-thumb)] transition-colors hover:bg-[var(--scrollbar-thumb-hover)] active:bg-[var(--scrollbar-thumb-active)]" />
  </ScrollAreaPrimitive.ScrollAreaScrollbar>
));
ScrollBar.displayName = "ScrollBar";

export { ScrollArea, ScrollBar };
export type { ScrollAreaProps };
