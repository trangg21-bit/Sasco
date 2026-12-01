import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ScanLine,
  RotateCcw,
  UserRound,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { scanPassport, type ParsedPassport } from "../passport-reader";
import "./PassportReaderDialog.css";
export type { ParsedPassport } from "../passport-reader";

interface PassportReaderDialogProps {
  open: boolean;
  onClose: () => void;
  onApply: (data: ParsedPassport) => void;
}

function PassportIllustration({ scanning, complete }: { scanning: boolean; complete: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`passport-visual ${scanning ? "passport-visual-scanning" : ""}`}
    >
      <div className="passport-visual-glow" />
      <div className="passport-scan-frame">
        <span />
        <span />
        <span />
        <span />
        <div className="passport-book">
          <div className="passport-book-cover" />
          <div className="passport-book-page">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <div className="grid size-5 place-items-center rounded-full border border-blue-200 text-blue-500">
                <BookOpen className="size-3" />
              </div>
              <div className="h-1.5 w-14 rounded bg-slate-300" />
            </div>
            <div className="mt-3 flex gap-3">
              <div className="grid h-16 w-12 shrink-0 place-items-center rounded bg-blue-100 text-blue-300">
                <UserRound className="size-10" strokeWidth={1.25} />
              </div>
              <div className="flex flex-1 flex-col gap-2 pt-1">
                <i className="h-1.5 w-full rounded bg-slate-300" />
                <i className="h-1.5 w-4/5 rounded bg-slate-200" />
                <i className="h-1.5 w-3/5 rounded bg-slate-200" />
                <i className="h-1.5 w-4/5 rounded bg-slate-200" />
              </div>
            </div>
            <div className="passport-mrz-lines mt-3 h-6 opacity-50" />
          </div>
        </div>
        {scanning && <div className="passport-scan-beam" />}
        {complete && (
          <div className="absolute -bottom-2 -right-2 grid size-10 place-items-center rounded-full border-4 border-[#122953] bg-emerald-400 text-emerald-950 shadow-lg">
            <Check className="size-5" strokeWidth={3} />
          </div>
        )}
      </div>
      <div className="passport-reader-base">
        <div />
      </div>
    </div>
  );
}

export function PassportReaderDialog({ open, onClose, onApply }: PassportReaderDialogProps) {
  const [parsed, setParsed] = useState<ParsedPassport | null>(null);
  const [isReading, setIsReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!open) {
      request.current?.abort();
      request.current = null;
      setParsed(null);
      setError(null);
      setIsReading(false);
      return;
    }
    void read();
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [open]);
  const read = async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setParsed(null);
    setError(null);
    setIsReading(true);
    try {
      const result = await scanPassport(controller.signal);
      if (!controller.signal.aborted) setParsed(result);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : "Không đọc được hộ chiếu.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setIsReading(false);
      }
    }
  };
  const close = () => {
    request.current?.abort();
    onClose();
  };
  const dateLabel = (value: string | undefined) =>
    value ? value.split("-").reverse().join("/") : "—";
  const title = isReading
    ? "Đang quét hộ chiếu"
    : parsed
      ? "Quét thành công"
      : error
        ? "Chưa đọc được hộ chiếu"
        : "Sẵn sàng quét";

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) close();
      }}
    >
      <DialogContent className="flex max-h-[90vh] max-w-[760px] flex-col gap-0 overflow-hidden rounded-2xl p-0 shadow-2xl sm:rounded-3xl">
        <header className="shrink-0 flex items-center gap-3 border-b border-slate-100 bg-white px-6 py-5 pr-12">
          <div className="grid size-11 shrink-0 place-items-center rounded-2xl border border-blue-100 bg-blue-50 text-[#1657CB]">
            <ScanLine className="size-5" />
          </div>
          <div>
            <DialogTitle className="text-[17px] font-bold text-slate-900">
              Quét hộ chiếu
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs text-slate-500">
              Điền nhanh thông tin hành khách
            </DialogDescription>
          </div>
        </header>

        <div className="min-h-0 flex-1 grid overflow-y-auto sm:grid-cols-[0.95fr_1.05fr]">
          <section className="relative flex flex-col items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_50%_35%,#234b83_0%,#112a50_50%,#0b1c38_100%)] px-6 py-7 text-center text-white sm:min-h-[366px] sm:py-9">
            <div
              className="absolute inset-0 opacity-[0.06] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]"
              aria-hidden="true"
            />
            {parsed?.portraitImage ? (
              <div className="relative rounded-2xl border border-white/25 bg-white/10 p-1.5 shadow-2xl backdrop-blur-sm">
                <img
                  src={parsed.portraitImage}
                  alt={`Ảnh hộ chiếu ${parsed.passengerName}`}
                  className="h-44 w-36 rounded-xl object-cover object-top"
                />
                <div className="absolute -bottom-2.5 -right-2.5 grid size-9 place-items-center rounded-full border-4 border-[#122953] bg-emerald-400 text-emerald-950 shadow-lg">
                  <Check className="size-4" strokeWidth={3} />
                </div>
              </div>
            ) : (
              <PassportIllustration scanning={isReading} complete={!!parsed} />
            )}
            <div className="relative mt-5 space-y-2">
              <p
                className="flex items-center justify-center gap-2 text-[15px] font-semibold"
                role="status"
                aria-live="polite"
              >
                {isReading ? (
                  <Loader2 className="size-4 animate-spin motion-reduce:animate-none text-sky-300" />
                ) : parsed ? (
                  <CheckCircle2 className="size-4 text-emerald-300" />
                ) : null}
                {title}
              </p>
              <p className="text-xs leading-relaxed text-blue-100/75">
                {isReading
                  ? "Giữ hộ chiếu nằm yên trên mặt kính."
                  : parsed
                    ? "Kiểm tra thông tin trước khi tiếp tục."
                    : "Úp trang thông tin hộ chiếu lên mặt kính."}
              </p>
            </div>
            <Button
              type="button"
              onClick={read}
              disabled={isReading}
              className="relative mt-5 h-10 min-w-40 gap-2 rounded-xl border border-white/15 bg-white text-[#164a94] shadow-lg hover:bg-blue-50 disabled:bg-white/10 disabled:text-blue-100 disabled:opacity-100"
            >
              {isReading ? (
                <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
              ) : parsed || error ? (
                <RotateCcw className="size-4" />
              ) : (
                <ScanLine className="size-4" />
              )}
              {isReading ? "Đang quét…" : parsed || error ? "Quét lại" : "Quét hộ chiếu"}
            </Button>
          </section>

          <section className="flex flex-col justify-center bg-white px-6 py-6 sm:px-7">
            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-rose-100 bg-rose-50 p-3 text-xs leading-relaxed text-rose-700"
              >
                <AlertTriangle className="mb-2 size-4" />
                {error}
              </div>
            )}
            {parsed ? (
              <>
                <div className="mb-5 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">Thông tin hộ chiếu</h3>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${parsed.isExpired ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}
                  >
                    {parsed.isExpired ? "Hết hạn" : "Còn hạn"}
                  </span>
                </div>
                {parsed.isExpired && (
                  <p role="alert" className="mb-4 flex items-center gap-2 text-xs text-rose-700">
                    <AlertTriangle className="size-4 shrink-0" />
                    Hộ chiếu đã hết hạn
                  </p>
                )}
                <dl className="grid grid-cols-2 gap-x-5 gap-y-4">
                  <div className="col-span-2 border-b border-slate-100 pb-3.5">
                    <dt className="text-[11px] font-medium text-slate-500">Họ và tên</dt>
                    <dd className="mt-1 break-words text-base font-bold tracking-tight text-slate-900">
                      {parsed.passengerName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-slate-500">Số hộ chiếu</dt>
                    <dd className="mt-1 break-all font-mono text-sm font-semibold text-[#1657CB]">
                      {parsed.passportNumber}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-slate-500">Quốc tịch</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {parsed.nationality}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-slate-500">Ngày sinh</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {dateLabel(parsed.dateOfBirth)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-slate-500">Giới tính</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {parsed.gender ?? "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-slate-500">Ngày cấp</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {dateLabel(parsed.passportIssueDate)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-slate-500">Ngày hết hạn</dt>
                    <dd
                      className={`mt-1 text-sm font-semibold ${parsed.isExpired ? "text-rose-600" : "text-slate-900"}`}
                    >
                      {dateLabel(parsed.passportExpiry)}
                    </dd>
                  </div>
                </dl>
                <p className="mt-5 rounded-lg bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
                  Đối chiếu họ tên và ngày tháng với hộ chiếu trước khi điền.
                </p>
              </>
            ) : (
              <>
                <h3 className="mb-5 text-sm font-bold text-slate-900">Quét trong 3 bước</h3>
                <ol className="space-y-5">
                  {[
                    ["Mở trang thông tin", "Trang có ảnh và thông tin cá nhân."],
                    ["Đặt hộ chiếu lên máy", "Úp trang thông tin, giữ phẳng trên kính."],
                    ["Bấm quét và kiểm tra", "Đối chiếu kết quả trước khi điền."],
                  ].map(([heading, description], index) => (
                    <li key={heading} className="flex items-start gap-3">
                      <span
                        className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${isReading ? "bg-blue-50 text-[#1657CB]" : "bg-slate-100 text-slate-500"}`}
                      >
                        {index + 1}
                      </span>
                      <div className="pt-0.5">
                        <p className="text-xs font-semibold text-slate-800">{heading}</p>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                          {description}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </section>
        </div>

        <footer className="shrink-0 flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/80 px-6 py-4">
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-xl border-slate-200 bg-white px-4 text-xs text-slate-600 shadow-none"
            onClick={close}
          >
            Đóng / Nhập tay
          </Button>
          <Button
            type="button"
            disabled={!parsed || isReading}
            className="h-10 gap-2 rounded-xl bg-[#1657CB] px-4 text-xs font-semibold text-white hover:bg-[#1249AF] disabled:bg-slate-200 disabled:text-slate-400 disabled:opacity-100"
            onClick={() => {
              if (parsed) {
                onApply(parsed);
                close();
              }
            }}
          >
            Điền vào đơn hàng
            <ArrowRight className="size-4" />
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
