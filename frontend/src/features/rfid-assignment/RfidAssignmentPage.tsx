import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  Dices,
  Layers,
  Loader2,
  Package,
  PackageCheck,
  Tag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/app/AuthProvider";
import { Panel } from "@/components/app/PageHeader";
import { ComboSelect, SubHeader, type Option } from "@/components/common";
import { Button } from "@/components/ui/button";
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
import { useActiveLabelTemplates } from "@/hooks/label-template.hooks";
import { useGenerateRfid } from "@/hooks/rfid.hooks";
import { AppRoute, Permission } from "@/lib/admin-api";
import { rfidService } from "@/services/rfid.service";
import type { GenerateRfidResult } from "@/types/rfid.types";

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
 * Màn hình riêng: Gán mã RFID cho sản phẩm (đơn vị hàng vật lý) trong SKU.
 * Luồng:
 * 1. Chọn Sản phẩm
 * 2. Chọn SKU của sản phẩm đó
 * 3. Khai báo số lượng sản phẩm (đơn vị hàng vật lý) trong SKU
 * 4. Nhập hoặc quét danh sách mã RFID (EPC) -> Kiểm tra cảnh báo thiếu/thừa -> Tự gán random.
 */
export function RfidAssignmentPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const canWrite = auth.can(Permission.RfidWrite);

  const [productId, setProductId] = useState<string | null>(null);
  const [productInfo, setProductInfo] = useState<{ id: string; code: string; name: string } | null>(null);
  const [skuId, setSkuId] = useState<string | null>(null);
  const [skuInfo, setSkuInfo] = useState<{ id: string; code: string; name: string } | null>(null);
  const [quantity, setQuantity] = useState<number>(5);
  const [epcText, setEpcText] = useState<string>("");
  const [labelTemplateId, setLabelTemplateId] = useState<string>("");
  const [skuOptions, setSkuOptions] = useState<Option[]>([]);
  const [rawSkus, setRawSkus] = useState<{ id: string; code: string; name: string }[]>([]);
  const [loadingSkus, setLoadingSkus] = useState<boolean>(false);
  const [lastResult, setLastResult] = useState<{
    productName: string;
    skuCode: string;
    skuName: string;
    result: GenerateRfidResult;
    assignedAt: Date;
  } | null>(null);

  const templates = useActiveLabelTemplates(canWrite).data ?? [];

  const generate = useGenerateRfid(() => {
    // Lưu kết quả gán gần nhất
    if (skuInfo && productInfo) {
      setLastResult({
        productName: productInfo.name,
        skuCode: skuInfo.code,
        skuName: skuInfo.name,
        result: {
          skuId: skuInfo.id,
          quantity: rawEpcs.length,
          labelTemplateId: labelTemplateId || null,
          items: rawEpcs.map((epc, i) => ({ id: `assigned-${i}`, epc })),
        },
        assignedAt: new Date(),
      });
    }
    setEpcText("");
  });

  // Khi người dùng chọn Sản phẩm
  const handleProductChange = async (val: string | number | null) => {
    const pid = val ? String(val) : null;
    setProductId(pid);
    setSkuId(null);
    setSkuInfo(null);
    setSkuOptions([]);
    setRawSkus([]);

    if (!pid) {
      setProductInfo(null);
      return;
    }

    setLoadingSkus(true);
    try {
      const res = await rfidService.assignmentSkus(pid);
      const items = res.items ?? [];
      setRawSkus(items);
      const options: Option[] = items.map((s) => ({
        value: s.id,
        label: `${s.code} · ${s.name}`,
      }));
      setSkuOptions(options);

      // Nếu chỉ có 1 SKU, tự động chọn luôn
      if (items.length === 1 && items[0]) {
        setSkuId(items[0].id);
        setSkuInfo(items[0]);
      }
    } catch {
      setSkuOptions([]);
      setRawSkus([]);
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

  // Cập nhật SKU đã chọn
  const handleSkuChange = (val: string | number | null) => {
    const sid = val ? String(val) : null;
    setSkuId(sid);
    const found = rawSkus.find((s) => s.id === sid);
    setSkuInfo(found ?? null);
  };

  // Phân tích danh sách mã RFID (EPC)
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

  // Tiện ích: Tự động sinh ngẫu nhiên số lượng mã khớp với khai báo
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
    toast.success(`Đã tự động tạo ngẫu nhiên ${num} mã RFID hợp lệ.`);
  };

  const handleCopyEpcs = (list: string[]) => {
    void navigator.clipboard.writeText(list.join("\n"));
    toast.success("Đã sao chép danh sách mã RFID vào bộ nhớ đệm.");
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

  if (!canWrite) {
    return (
      <Panel>
        <p className="px-5 py-12 text-center text-sm text-muted-foreground">
          Bạn chưa được cấp quyền gán mã RFID.
        </p>
      </Panel>
    );
  }

  return (
    <>
      <SubHeader
        title="Gán mã RFID cho hàng hóa"
        description="Định danh và gán danh sách mã RFID (EPC) cho từng đơn vị sản phẩm vật lý trong SKU."
        breadcrumbs={[
          { text: "Kho hàng", to: "/" },
          { text: "Quản lý RFID", to: AppRoute.Rfid },
          { text: "Gán mã RFID" },
        ]}
        actions={[
          {
            label: "Xem Quản lý RFID",
            icon: <Layers className="size-4" />,
            variant: "outline",
            to: AppRoute.Rfid,
            onClick: () => navigate({ to: AppRoute.Rfid }),
          },
        ]}
      />

      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* CỘT TRÁI: BƯỚC 1 - CHỌN SẢN PHẨM & SKU, KHAI BÁO SỐ LƯỢNG (5 cột) */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-border">
                <div className="size-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                  1
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Chọn Sản phẩm & SKU</h3>
                  <p className="text-xs text-muted-foreground">Chọn sản phẩm và biến thể SKU cần gán mã</p>
                </div>
              </div>

              {/* 1. Chọn Sản phẩm */}
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">
                  Sản phẩm <span className="text-destructive">*</span>
                </Label>
                <ComboSelect
                  value={productId}
                  onChange={(val) => {
                    handleProductChange(val);
                    // Lấy tên sản phẩm để hiển thị
                    if (val) {
                      loadProducts("").then((items) => {
                        const found = items.find((i) => i.value === val);
                        if (found) {
                          const [code, ...names] = found.label.split(" · ");
                          setProductInfo({ id: String(val), code: code ?? "", name: names.join(" · ") });
                        }
                      });
                    }
                  }}
                  loadOptions={loadProducts}
                  placeholder="Tìm theo mã hoặc tên sản phẩm…"
                  searchPlaceholder="Gõ mã hoặc tên để tìm kiếm…"
                  clearable
                />
                <p className="text-[11px] text-muted-foreground">
                  Gõ từ khóa để tìm sản phẩm có SKU đang hoạt động.
                </p>
              </div>

              {/* 2. Chọn SKU */}
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">
                  SKU của sản phẩm <span className="text-destructive">*</span>
                </Label>
                <ComboSelect
                  value={skuId}
                  onChange={handleSkuChange}
                  options={skuOptions}
                  disabled={!productId || loadingSkus}
                  placeholder={
                    !productId
                      ? "Vui lòng chọn sản phẩm ở trên trước"
                      : loadingSkus
                      ? "Đang nạp danh sách SKU…"
                      : skuOptions.length === 0
                      ? "Sản phẩm chưa có SKU nào"
                      : "Chọn SKU của sản phẩm…"
                  }
                  searchPlaceholder="Tìm kiếm SKU…"
                  clearable
                />
                <p className="text-[11px] text-muted-foreground">
                  {productId
                    ? `Sản phẩm này có ${skuOptions.length} SKU có thể gán mã.`
                    : "Chỉ hiển thị các SKU thuộc sản phẩm đã chọn."}
                </p>
              </div>

              {/* Card tóm tắt SKU đã chọn */}
              {skuInfo && (
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between font-semibold text-primary">
                    <span className="flex items-center gap-1.5">
                      <Package className="size-4" />
                      {skuInfo.code}
                    </span>
                    <span className="text-[11px] font-normal text-muted-foreground">Đã chọn SKU</span>
                  </div>
                  <p className="text-foreground font-medium">{skuInfo.name}</p>
                </div>
              )}
            </div>

            {/* Khai báo số lượng & Mẫu tem */}
            <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-border">
                <div className="size-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                  2
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Khai báo số lượng</h3>
                  <p className="text-xs text-muted-foreground">Số đơn vị hàng vật lý cần gắn thẻ RFID</p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="assign-quantity" className="text-xs font-medium">
                    Số lượng đơn vị hàng trong SKU <span className="text-destructive">*</span>
                  </Label>
                  <span className="text-[11px] text-muted-foreground">Ví dụ: 5</span>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    id="assign-quantity"
                    type="number"
                    min={1}
                    max={5000}
                    value={quantity || ""}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setQuantity(Number.isNaN(val) ? 0 : Math.max(0, val));
                    }}
                    placeholder="Nhập số lượng (vd: 5)"
                    className="h-10 font-semibold text-base"
                  />
                  <div className="flex gap-1 shrink-0">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="h-10 w-10 text-base font-bold"
                      title="Giảm 1"
                    >
                      -
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setQuantity((q) => q + 1)}
                      className="h-10 w-10 text-base font-bold"
                      title="Tăng 1"
                    >
                      +
                    </Button>
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Mỗi đơn vị sản phẩm vật lý trong SKU này sẽ được gán với đúng 1 mã RFID duy nhất.
                </p>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-border/70">
                <Label htmlFor="assign-template" className="text-xs font-medium text-muted-foreground">
                  Mẫu tem (Tùy chọn)
                </Label>
                <Select
                  value={labelTemplateId || "default"}
                  onValueChange={(val) => setLabelTemplateId(val === "default" ? "" : val)}
                >
                  <SelectTrigger id="assign-template" className="h-9 text-xs">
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
          </div>

          {/* CỘT PHẢI: BƯỚC 2 - NHẬP DANH SÁCH MÃ RFID & ĐỐI CHIẾU THỪA/THIẾU (7 cột) */}
          <div className="lg:col-span-7 space-y-5">
            <div className="bg-card border border-border rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border">
                <div className="flex items-center gap-2.5">
                  <div className="size-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                    3
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">Nhập danh sách mã RFID (EPC)</h3>
                    <p className="text-xs text-muted-foreground">
                      Quét bằng máy đọc RFID hoặc dán danh sách mã
                    </p>
                  </div>
                </div>

                {/* Badge trạng thái đối soát */}
                <div
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold border transition-colors ${
                    count === 0
                      ? "bg-muted text-muted-foreground border-border"
                      : isMatch && !hasDuplicates && !hasInvalid
                      ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                      : count < targetQuantity
                      ? "bg-amber-50 text-amber-700 border-amber-300"
                      : "bg-red-50 text-red-700 border-red-300"
                  }`}
                >
                  <span>Đã nhập: {count} / {targetQuantity} mã</span>
                  {count > 0 && !isMatch && (
                    <span className="font-normal">
                      ({diff > 0 ? `Thừa ${diff}` : `Thiếu ${Math.abs(diff)}`})
                    </span>
                  )}
                </div>
              </div>

              {/* Thanh công cụ tiện ích */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAutoGenerate}
                    disabled={targetQuantity <= 0}
                    className="h-8 text-xs gap-1.5 text-slate-700 hover:text-primary"
                    title="Tự động phát sinh ngẫu nhiên số lượng mã hex 24 ký tự in hoa"
                  >
                    <Dices className="size-4" />
                    Tự động sinh ngẫu nhiên {targetQuantity > 0 ? targetQuantity : ""} mã
                  </Button>
                </div>

                {count > 0 && (
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCopyEpcs(rawEpcs)}
                      className="h-8 text-xs text-muted-foreground hover:text-foreground gap-1"
                    >
                      <Copy className="size-3.5" />
                      Sao chép
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setEpcText("")}
                      className="h-8 text-xs text-muted-foreground hover:text-destructive gap-1"
                    >
                      <Trash2 className="size-3.5" />
                      Xóa
                    </Button>
                  </div>
                )}
              </div>

              {/* Textarea nhập mã RFID */}
              <Textarea
                value={epcText}
                onChange={(e) => setEpcText(e.target.value)}
                placeholder={`Dán danh sách mã hoặc quét liên tục bằng súng đọc RFID (mỗi mã 1 dòng)...\nVí dụ:\nE28011606000021A1B2C3D01\nE28011606000021A1B2C3D02\nE28011606000021A1B2C3D03\n...`}
                rows={7}
                className="font-mono text-xs leading-relaxed resize-y"
              />

              {/* Thông báo kiểm tra đối chiếu thừa / thiếu / trùng lặp */}
              <div className="text-xs">
                {count === 0 ? (
                  <div className="p-3 rounded-xl bg-muted/40 border border-border/80 text-muted-foreground space-y-1">
                    <p className="font-medium text-foreground">Hướng dẫn nhập liệu:</p>
                    <p className="text-[11px]">
                      • Dán danh sách mã EPC (mỗi mã một dòng hoặc cách nhau bởi dấu phẩy, khoảng trắng).
                      <br />
                      • Dùng súng đọc RFID quét trực tiếp lên các sản phẩm để tự động nhận mã liên tục.
                      <br />
                      • Hoặc bấm <strong>&quot;Tự động sinh ngẫu nhiên {targetQuantity} mã&quot;</strong> để hệ thống tự phát sinh mã EPC ngẫu nhiên chuẩn Gen2.
                    </p>
                  </div>
                ) : hasInvalid ? (
                  <div className="flex items-start gap-2 p-3 text-destructive bg-destructive/10 border border-destructive/20 rounded-xl">
                    <AlertCircle className="size-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Mã RFID không hợp lệ ({invalidEpcs.length} mã)</p>
                      <p className="text-[11px] mt-0.5">
                        Mã RFID chỉ gồm chữ và số in hoa (tối đa 64 ký tự). Ví dụ mã sai: {invalidEpcs.slice(0, 3).join(", ")}.
                      </p>
                    </div>
                  </div>
                ) : hasDuplicates ? (
                  <div className="flex items-start gap-2 p-3 text-destructive bg-destructive/10 border border-destructive/20 rounded-xl">
                    <AlertCircle className="size-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Trùng lặp mã RFID ({duplicates.length} mã bị lặp lại)</p>
                      <p className="text-[11px] mt-0.5">
                        Mỗi sản phẩm phải có 1 mã RFID duy nhất. Mã bị trùng: {duplicates.slice(0, 3).join(", ")}.
                      </p>
                    </div>
                  </div>
                ) : diff < 0 ? (
                  <div className="flex items-start gap-2 p-3 text-amber-800 bg-amber-50 border border-amber-200 rounded-xl">
                    <AlertTriangle className="size-4 shrink-0 mt-0.5 text-amber-600" />
                    <div>
                      <p className="font-semibold">Thiếu {Math.abs(diff)} mã RFID (Đã nhập {count}/{targetQuantity} mã)</p>
                      <p className="text-[11px] mt-0.5">
                        Bạn đã khai báo {targetQuantity} sản phẩm trong SKU nhưng mới chỉ nhập {count} mã. Vui lòng quét hoặc nhập thêm {Math.abs(diff)} mã cho đủ số lượng.
                      </p>
                    </div>
                  </div>
                ) : diff > 0 ? (
                  <div className="flex items-start gap-2 p-3 text-destructive bg-red-50 border border-red-200 rounded-xl">
                    <AlertCircle className="size-4 shrink-0 mt-0.5 text-red-600" />
                    <div>
                      <p className="font-semibold">Thừa {diff} mã RFID (Đã nhập {count}/{targetQuantity} mã)</p>
                      <p className="text-[11px] mt-0.5">
                        Số lượng mã RFID nhập vào ({count}) đang nhiều hơn số lượng sản phẩm khai báo ({targetQuantity}). Vui lòng bỏ bớt {diff} mã để khớp số lượng.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2 p-3 text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl">
                    <CheckCircle2 className="size-4 shrink-0 mt-0.5 text-emerald-600" />
                    <div>
                      <p className="font-semibold">Khớp số lượng hoàn hảo ({count}/{targetQuantity} mã)</p>
                      <p className="text-[11px] mt-0.5">
                        Toàn bộ {count} mã RFID đều hợp lệ và không bị trùng lặp. Khi xác nhận, hệ thống sẽ gán ngẫu nhiên từng mã này cho {targetQuantity} đơn vị sản phẩm vật lý của SKU.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Danh sách preview các thẻ hợp lệ đã nhận diện */}
              {rawEpcs.length > 0 && (
                <div className="pt-2 border-t border-border/60 space-y-2">
                  <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
                    <span>Xem trước danh sách mã ({rawEpcs.length} mã):</span>
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                    {rawEpcs.map((epc, idx) => (
                      <div
                        key={`${epc}-${idx}`}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border bg-muted/20 text-xs font-mono"
                      >
                        <span className="flex items-center gap-2">
                          <span className="text-[10px] text-muted-foreground font-sans w-5">#{idx + 1}</span>
                          <span className={EPC_REGEX.test(epc) ? "text-foreground" : "text-destructive font-bold"}>
                            {epc}
                          </span>
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            const next = rawEpcs.filter((_, i) => i !== idx);
                            setEpcText(next.join("\n"));
                          }}
                          className="size-6 p-0 text-muted-foreground hover:text-destructive"
                          title="Xóa mã này"
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Nút hành động Submit */}
              <div className="pt-3 border-t border-border flex items-center justify-end gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEpcText("");
                    setProductId(null);
                    setSkuId(null);
                  }}
                  disabled={generate.isPending}
                >
                  Làm mới
                </Button>

                <Button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!isValid || generate.isPending}
                  size="default"
                  className="gap-2 px-6"
                >
                  {generate.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Đang gán RFID…
                    </>
                  ) : (
                    <>
                      <Tag className="size-4" />
                      Xác nhận Gán RFID ({count}/{targetQuantity})
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* LỊCH SỬ ĐỢT VỪA GÁN THÀNH CÔNG */}
        {lastResult && (
          <div className="bg-card border border-emerald-200 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
                <PackageCheck className="size-5" />
                <span>Đợt vừa gán thành công lúc {lastResult.assignedAt.toLocaleTimeString("vi-VN")}</span>
              </div>
              <Button
                variant="outline"
                size="sm"
                asChild
                className="gap-1.5 text-xs text-slate-700"
              >
                <Link to={AppRoute.Rfid}>
                  Xem trong Quản lý RFID
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-muted/40 border border-border">
                <span className="text-muted-foreground text-[11px]">Sản phẩm:</span>
                <p className="font-semibold text-foreground mt-0.5">{lastResult.productName}</p>
              </div>
              <div className="p-3 rounded-xl bg-muted/40 border border-border">
                <span className="text-muted-foreground text-[11px]">SKU:</span>
                <p className="font-semibold text-foreground mt-0.5">{lastResult.skuCode} · {lastResult.skuName}</p>
              </div>
              <div className="p-3 rounded-xl bg-muted/40 border border-border">
                <span className="text-muted-foreground text-[11px]">Số lượng đã gán:</span>
                <p className="font-semibold text-emerald-700 mt-0.5">{lastResult.result.quantity} đơn vị sản phẩm</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

