import { useEffect, useMemo, useState } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Dices, Loader2, Tag, Trash2 } from "lucide-react";
import { ComboSelect, type Option } from "@/components/common";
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
import { rfidService } from "@/services/rfid.service";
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

/**
 * Đăng ký / gán danh sách EPC có sẵn cho các đơn vị hàng của một SKU.
 * Flow: Chọn Sản phẩm -> Chọn SKU của sản phẩm đó -> Khai báo số lượng -> Nhập danh sách RFID.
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
  const [productId, setProductId] = useState<string | null>(null);
  const [skuId, setSkuId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState<number>(1);
  const [epcText, setEpcText] = useState<string>("");
  const [labelTemplateId, setLabelTemplateId] = useState<string>("");
  const [skuOptions, setSkuOptions] = useState<Option[]>([]);
  const [loadingSkus, setLoadingSkus] = useState<boolean>(false);

  const generate = useGenerateRfid(() => {
    onOpenChange(false);
    onDone();
  });

  // Reset form khi mở modal
  useEffect(() => {
    if (open) {
      setProductId(null);
      setSkuId(null);
      setQuantity(1);
      setEpcText("");
      setLabelTemplateId("");
      setSkuOptions([]);
      setLoadingSkus(false);
    }
  }, [open]);

  // Khi chọn sản phẩm: tự động tải danh sách SKU của sản phẩm đó
  const handleProductChange = async (val: string | number | null) => {
    const pid = val ? String(val) : null;
    setProductId(pid);
    setSkuId(null);
    setSkuOptions([]);

    if (!pid) return;

    setLoadingSkus(true);
    try {
      const res = await rfidService.assignmentSkus(pid);
      const options: Option[] = (res.items ?? []).map((s) => ({
        value: s.id,
        label: `${s.code} · ${s.name}`,
      }));
      setSkuOptions(options);
      // Nếu chỉ có đúng 1 SKU, tự động chọn luôn SKU đó
      if (options.length === 1 && options[0]) {
        setSkuId(String(options[0].value));
      }
    } catch {
      setSkuOptions([]);
    } finally {
      setLoadingSkus(false);
    }
  };

  const loadProducts = async (search: string): Promise<Option[]> => {
    try {
      const res = await rfidService.assignmentProducts(search);
      return (res.items ?? []).map((p) => ({
        value: p.id,
        label: `${p.code} · ${p.name}`,
      }));
    } catch {
      return [];
    }
  };

  // Phân tích danh sách mã RFID nhập vào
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

  const count = rawEpcs.length;
  const targetQuantity = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
  const diff = count - targetQuantity;
  const hasDuplicates = duplicates.length > 0;
  const hasInvalid = invalidEpcs.length > 0;
  const isMatch = targetQuantity > 0 && count === targetQuantity;
  const isValid = Boolean(skuId) && targetQuantity > 0 && isMatch && !hasDuplicates && !hasInvalid;

  // Tiện ích: sinh ngẫu nhiên số lượng mã đúng bằng số lượng khai báo
  const handleAutoGenerate = () => {
    const num = Math.max(1, Math.min(targetQuantity || 1, 500));
    const generated: string[] = [];
    const set = new Set<string>();
    while (generated.length < num) {
      const hex = generateRandomHex(24);
      if (!set.has(hex)) {
        set.add(hex);
        generated.push(hex);
      }
    }
    setEpcText(generated.join("\n"));
  };

  const handleSubmit = () => {
    if (!isValid || !skuId) return;
    generate.mutate({
      skuId,
      quantity: targetQuantity,
      epcs: rawEpcs,
      ...(labelTemplateId ? { labelTemplateId } : {}),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            <Tag className="size-5 text-primary" />
            Tạo RFID
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Gán EPC có sẵn cho một đơn vị hàng. Chọn sản phẩm, chọn SKU và gán danh sách mã RFID cho từng đơn vị hàng vật lý.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Cặp chọn Sản phẩm -> SKU */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">
                Sản phẩm <span className="text-destructive">*</span>
              </Label>
              <ComboSelect
                value={productId}
                onChange={handleProductChange}
                loadOptions={loadProducts}
                placeholder="Tìm mã hoặc tên sản phẩm…"
                searchPlaceholder="Gõ mã hoặc tên để tìm…"
                clearable
              />
              <p className="text-[11px] text-muted-foreground">Chọn sản phẩm cần gán RFID.</p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium">
                SKU của sản phẩm <span className="text-destructive">*</span>
              </Label>
              <ComboSelect
                value={skuId}
                onChange={(val) => setSkuId(val ? String(val) : null)}
                options={skuOptions}
                disabled={!productId || loadingSkus}
                placeholder={
                  !productId
                    ? "Vui lòng chọn sản phẩm trước"
                    : loadingSkus
                      ? "Đang tải SKU…"
                      : skuOptions.length === 0
                        ? "Sản phẩm chưa có SKU"
                        : "Chọn SKU của sản phẩm…"
                }
                searchPlaceholder="Tìm SKU…"
                clearable
              />
              <p className="text-[11px] text-muted-foreground">
                {productId
                  ? `Có ${skuOptions.length} SKU thuộc sản phẩm đã chọn.`
                  : "Chỉ hiện SKU sau khi chọn sản phẩm."}
              </p>
            </div>
          </div>

          {/* Khai báo số lượng sản phẩm / đơn vị hàng trong SKU */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="rfid-quantity" className="text-xs font-medium">
                Số lượng sản phẩm (đơn vị hàng vật lý) trong SKU <span className="text-destructive">*</span>
              </Label>
            </div>
            <Input
              id="rfid-quantity"
              type="number"
              min={1}
              max={5000}
              value={quantity || ""}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                setQuantity(Number.isNaN(val) ? 0 : Math.max(0, val));
              }}
              placeholder="Nhập số lượng đơn vị hàng"
              className="h-9 font-medium"
            />
            <p className="text-[11px] text-muted-foreground">
              Số lượng cá thể sản phẩm thực tế cần gán thẻ RFID (mỗi đơn vị sẽ nhận 1 mã RFID).
            </p>
          </div>

          {/* Nhập danh sách mã RFID */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Label htmlFor="rfid-list" className="text-xs font-medium">
                  Danh sách mã RFID (EPC) <span className="text-destructive">*</span>
                </Label>
                {/* Badge đếm */}
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${count === 0
                      ? "bg-muted text-muted-foreground border-border"
                      : isMatch && !hasDuplicates && !hasInvalid
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : count < targetQuantity
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : "bg-red-50 text-red-700 border-red-200"
                    }`}
                >
                  Đã nhập: {count} / {targetQuantity} mã
                  {count > 0 && !isMatch && (
                    <span className="ml-1 font-normal">
                      ({diff > 0 ? `Thừa ${diff}` : `Thiếu ${Math.abs(diff)}`})
                    </span>
                  )}
                </span>
              </div>

              {/* Utility buttons */}
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAutoGenerate}
                  disabled={targetQuantity <= 0}
                  className="h-7 text-xs px-2.5 gap-1 text-slate-700 hover:text-primary"
                  title="Tự động sinh ngẫu nhiên số lượng mã RFID hợp lệ"
                >
                  <Dices className="size-3.5" />
                  Sinh ngẫu nhiên {targetQuantity > 0 ? targetQuantity : ""} mã
                </Button>
                {count > 0 && (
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
              id="rfid-list"
              value={epcText}
              onChange={(e) => setEpcText(e.target.value)}
              placeholder={`Dán hoặc quét danh sách mã RFID (mỗi mã 1 dòng hoặc cách nhau bằng dấu phẩy, khoảng trắng)...\nVí dụ:\nE28011606000021A1B2C3D4E\nE28011606000021A1B2C3D4F`}
              rows={5}
              className="font-mono text-xs leading-relaxed resize-y"
            />

            {/* Thông báo trạng thái và cảnh báo số lượng */}
            <div className="text-xs">
              {count === 0 ? (
                <p className="text-muted-foreground text-[11px]">
                  Nhập danh sách mã RFID tương ứng với {targetQuantity} sản phẩm vật lý, hoặc bấm &quot;Sinh ngẫu nhiên&quot; để điền tự động.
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
                    <span className="font-medium">Trùng lặp mã RFID:</span> Có {duplicates.length} mã bị lặp lại trong danh sách ({duplicates.slice(0, 3).join(", ")}{duplicates.length > 3 ? "..." : ""}). Mỗi đơn vị hàng phải mang mã duy nhất.
                  </div>
                </div>
              ) : diff < 0 ? (
                <div className="flex items-center gap-1.5 text-amber-700 bg-amber-50 border border-amber-200 rounded-md p-2">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span>
                    <span className="font-semibold">Thiếu {Math.abs(diff)} mã RFID:</span> Đã nhập {count}/{targetQuantity} mã. Vui lòng nhập hoặc quét thêm {Math.abs(diff)} mã cho đủ số lượng sản phẩm.
                  </span>
                </div>
              ) : diff > 0 ? (
                <div className="flex items-center gap-1.5 text-destructive bg-red-50 border border-red-200 rounded-md p-2">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>
                    <span className="font-semibold">Thừa {diff} mã RFID:</span> Đã nhập {count}/{targetQuantity} mã. Vui lòng bỏ bớt {diff} mã để khớp với số lượng khai báo.
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md p-2">
                  <CheckCircle2 className="size-4 shrink-0" />
                  <span>
                    <span className="font-semibold">Khớp số lượng:</span> Đã nhập đủ {count}/{targetQuantity} mã RFID hợp lệ. Hệ thống sẽ gán ngẫu nhiên các mã này cho {targetQuantity} đơn vị hàng của SKU.
                  </span>
                </div>
              )}
            </div>
          </div>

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
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0 pt-2 border-t border-border">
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
            disabled={!isValid || generate.isPending}
            className="gap-1.5"
          >
            {generate.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Đang gán RFID…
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
