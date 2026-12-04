import etcLogo from "@/assets/etc-logo.jpg";
import epayLogo from "@/assets/epay-logo.jpg";
import { cn } from "@/lib/utils";

const EPAY_LOGO_SIZES = {
  sm: { box: "h-7 w-[66px]", img: "size-28" },
  md: { box: "h-9 w-[86px]", img: "size-36" },
} as const;

/** Hiển thị logo EPAY và cắt phần lề trắng thừa của ảnh gốc. */
export function EpayLogo({
  size = "sm",
  className,
}: {
  size?: keyof typeof EPAY_LOGO_SIZES;
  className?: string;
}) {
  const s = EPAY_LOGO_SIZES[size];
  return (
    <div className={cn("flex items-center justify-center overflow-hidden", s.box, className)}>
      <img src={epayLogo} alt="EPAY" className={cn("max-w-none shrink-0 object-contain", s.img)} />
    </div>
  );
}

export function DeveloperLogos() {
  return (
    <div className="flex items-center justify-center gap-5">
      <img src={etcLogo} alt="ETC" className="h-7 w-auto object-contain" />
      <span aria-hidden="true" className="h-5 w-px bg-slate-200" />
      <EpayLogo size="sm" />
    </div>
  );
}
