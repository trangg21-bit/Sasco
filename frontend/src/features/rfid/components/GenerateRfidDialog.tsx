import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Dices, FileSpreadsheet, Loader2, Sparkles, Tag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useGenerateRfid } from "@/hooks/rfid.hooks";
import type { LabelTemplate } from "@/types/label-template.types";

const EPC_REGEX = /^[0-9A-Za-z]{1,64}$/;

function generateRandomHex(length = 24): string {
  const chars = "0123456789ABCDEF";
  let result = "";
  const randomBytes = new Uint8Array(length);
  window.crypto.getRandomValues(randomBytes);
  for (let i = 0; i < length; i++) {
    result += chars[randomBytes[i] % 16];
  }
  return result;
}

type GenerateMode = "auto" | "manual";

/**
 * Hộp thoại Tạo / Khai báo mã RFID độc lập vào hệ thống (thẻ trắng, trạng thái Mới tạo).
 * Không ràng buộc Sản phẩm/SKU tại đây — việc gán vào sản phẩm/SKU được thực hiện riêng
 * tại trang "Gán mã RFID".
 */
export function GenerateRfidDialog({
  open,
  onOpenChange,
  templates,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templates: LabelTemplate[];
  onDone: () => void;
}) {
  const [mode, setMode] = useState<GenerateMode>("auto");
  const [autoQuantity, setAutoQuantity] = useState<number>(10);
  const [epcText, setEpcText] = useState<string>("");
  const [labelTemplateId, setLabelTemplateId] = useState<string>("");

  const generate = useGenerateRfid(() => {
    onOpenChange(false);
    onDone();
  });

  // Reset form khi mở modal
  useEffect(() => {
    if (open) {
      setMode("auto");
      setAutoQuantity(10);
      setEpcText("");
      setLabelTemplateId("");
    }
  }, [open]);

  // Phân tích danh sách EPC khi ở chế độ manual
  const rawEpcs = useMemo(() => {
    return epcText
      .split(/[\r\n,;\s]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
  }, [epcText]);

  const { invalidEpcs, duplicates } = useMemo(() => {
    const invalid: string[] = [];
    const dups: string[] = [];
    const seen = new Set<string>();

    for (const epc of rawEpcs) {
      if (!EPC_REGEX.test(epc)) {
        invalid.push(epc);
      }
      if (seen.has(epc)) {
        dups.push(epc);
      } else {
        seen.add(epc);
      }
    }
    return {
      invalidEpcs: invalid,
      duplicates: Array.from(new Set(dups)),
    };
  }, [rawEpcs]);

  const manualCount = rawEpcs.length;
  const hasDuplicates = duplicates.length > 0;
  const hasInvalid = invalidEpcs.length > 0;

  const isAutoValid = autoQuantity >= 1 && autoQuantity <= 5000;
  const isManualValid = manualCount > 0 && !hasDuplicates && !hasInvalid;
  const canSubmit = mode === "auto" ? isAutoValid : isManualValid;

  // Thêm ngẫu nhiên một số mã vào danh sách thủ công
  const handleAddRandomToManual = (count = 5) => {
    const generated: string[] = [];
    const existing = new Set(rawEpcs);
    while (generated.length < count) {
      const hex = generateRandomHex(24);
      if (!existing.has(hex)) {
        existing.add(hex);
        generated.push(hex);
      }
    }
    setEpcText((prev) => (prev ? `${prev.trim()}\n${generated.join("\n")}` : generated.join("\n")));
  };

  const handleSubmit = () => {
    if (!canSubmit) return;

    if (mode === "auto") {
      generate.mutate({
        quantity: autoQuantity,
        ...(labelTemplateId ? { labelTemplateId } : {}),
      });
    } else {
      generate.mutate({
        quantity: rawEpcs.length,
        epcs: rawEpcs,
        ...(labelTemplateId ? { labelTemplateId } : {}),
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-xl flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-12">
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            <Tag className="size-5 text-primary" />
            Tạo mã RFID
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Khai báo mã thẻ RFID vào hệ thống. Các mã thẻ được tạo độc lập và sẵn sàng để gán cho sản phẩm/SKU sau.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
          {/* Lựa chọn phương thức tạo RFID */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-muted/60 rounded-lg border border-border/70">
            <button
              type="button"
              onClick={() => setMode("auto")}
              className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-md transition-all ${
                mode === "auto"
                  ? "bg-background text-foreground shadow-sm border border-border/60"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Sparkles className="size-4 text-primary" />
              <span>Sinh mã tự động</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("manual")}
              className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-md transition-all ${
                mode === "manual"
                  ? "bg-background text-foreground shadow-sm border border-border/60"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FileSpreadsheet className="size-4 text-primary" />
              <span>Nhập / Quét danh sách mã</span>
            </button>
          </div>

          {/* Chế độ 1: Sinh mã tự động */}
          {mode === "auto" && (
            <div className="space-y-3.5 bg-card rounded-lg border border-border/60 p-4">
              <div className="space-y-2">
                <Label htmlFor="auto-quantity" className="text-xs font-medium">
                  Số lượng thẻ RFID cần tạo <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="auto-quantity"
                  type="number"
                  min={1}
                  max={5000}
                  value={autoQuantity || ""}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    setAutoQuantity(Number.isNaN(val) ? 0 : Math.max(0, Math.min(5000, val)));
                  }}
                  placeholder="Nhập số lượng mã cần sinh (ví dụ: 10, 50, 100)"
                  className="h-9 font-medium"
                />
                <p className="text-[11px] text-muted-foreground">
                  Tối đa 5.000 mã mỗi lần tạo. Hệ thống sẽ tự động sinh dải mã EPC chuẩn Hex 24 ký tự (96-bit) không trùng lặp.
                </p>
              </div>

              {/* Nút chọn nhanh số lượng */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] text-muted-foreground mr-1">Chọn nhanh:</span>
                {[10, 20, 50, 100, 500].map((num) => (
                  <Button
                    key={num}
                    type="button"
                    variant={autoQuantity === num ? "secondary" : "outline"}
                    size="sm"
                    onClick={() => setAutoQuantity(num)}
                    className="h-6 text-[11px] px-2.5 rounded-full"
                  >
                    {num} thẻ
                  </Button>
                ))}
              </div>
            </div>
          )}

          {/* Chế độ 2: Nhập hoặc quét danh sách mã có sẵn */}
          {mode === "manual" && (
            <div className="space-y-2.5 bg-card rounded-lg border border-border/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Label htmlFor="manual-epc-list" className="text-xs font-medium">
                    Danh sách mã RFID (EPC) <span className="text-destructive">*</span>
                  </Label>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                      manualCount === 0
                        ? "bg-muted text-muted-foreground border-border"
                        : !hasDuplicates && !hasInvalid
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-red-50 text-red-700 border-red-200"
                    }`}
                  >
                    Đã nhập: {manualCount} mã
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleAddRandomToManual(5)}
                    className="h-7 text-xs px-2.5 gap-1 text-slate-700 hover:text-primary"
                    title="Thêm ngẫu nhiên 5 mã mẫu"
                  >
                    <Dices className="size-3.5" />
                    +5 mã ngẫu nhiên
                  </Button>
                  {manualCount > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setEpcText("")}
                      className="h-7 text-xs px-2 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-3.5 mr-1" />
                      Xóa
                    </Button>
                  )}
                </div>
              </div>

              <Textarea
                id="manual-epc-list"
                value={epcText}
                onChange={(e) => setEpcText(e.target.value)}
                placeholder={`Dán hoặc quét danh sách mã RFID (mỗi mã 1 dòng hoặc cách nhau bằng dấu phẩy, khoảng trắng)...\nVí dụ:\nE28011606000021A1B2C3D4E\nE28011606000021A1B2C3D4F`}
                rows={6}
                className="font-mono text-xs leading-relaxed resize-y"
              />

              {/* Thông báo kiểm tra mã */}
              <div className="text-xs">
                {manualCount === 0 ? (
                  <p className="text-muted-foreground text-[11px]">
                    Dán hoặc quét danh sách mã RFID từ tem vật lý có sẵn, hoặc bấm &quot;+5 mã ngẫu nhiên&quot; để chèn mẫu.
                  </p>
                ) : hasInvalid ? (
                  <div className="flex items-start gap-1.5 text-destructive bg-destructive/10 border border-destructive/20 rounded-md p-2">
                    <AlertCircle className="size-4 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-medium">Mã RFID không hợp lệ:</span> Có {invalidEpcs.length} mã chứa ký tự đặc biệt hoặc quá 64 ký tự (ví dụ: {invalidEpcs.slice(0, 2).join(", ")}).
                    </div>
                  </div>
                ) : hasDuplicates ? (
                  <div className="flex items-start gap-1.5 text-destructive bg-destructive/10 border border-destructive/20 rounded-md p-2">
                    <AlertCircle className="size-4 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-medium">Trùng lặp mã RFID:</span> Có {duplicates.length} mã bị lặp lại ({duplicates.slice(0, 3).join(", ")}{duplicates.length > 3 ? "..." : ""}). Mỗi thẻ RFID phải có mã duy nhất.
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md p-2">
                    <CheckCircle2 className="size-4 shrink-0" />
                    <span>
                      <span className="font-semibold">Hợp lệ:</span> Đã nhập {manualCount} mã RFID hợp lệ, không trùng lặp.
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Mẫu tem (tùy chọn) */}
          <div className="space-y-1.5 pt-1 border-t border-border/60">
            <Label htmlFor="rfid-template" className="text-xs font-medium text-muted-foreground">
              Mẫu tem (Tùy chọn)
            </Label>
            <Select
              value={labelTemplateId || "default"}
              onValueChange={(val) => setLabelTemplateId(val === "default" ? "" : val)}
            >
              <SelectTrigger id="rfid-template" className="h-9 text-xs">
                <SelectValue placeholder="Mẫu mặc định" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="default">Mẫu mặc định</SelectItem>
                {templates.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.code} · {t.name} ({t.widthMm} × {t.heightMm} mm)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              Có thể gán mẫu tem in ngay hoặc gán sau khi in tem RFID.
            </p>
          </div>
        </div>

        <DialogFooter className="shrink-0 gap-2 sm:gap-0 border-t border-border px-6 py-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={generate.isPending}
          >
            Hủy
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit || generate.isPending}
            className="gap-1.5"
          >
            {generate.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Đang tạo RFID…
              </>
            ) : (
              <>
                <Tag className="size-4" />
                Tạo RFID
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
