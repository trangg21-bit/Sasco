import { useRef, useState } from "react";
import { Check, CheckCircle2, ImagePlus, Link2, Loader2, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import placeholderImage from "@/assets/product-placeholder.png";
import { productService } from "@/services/product.service";

interface ProductImagePickerProps {
  value?: string | null | undefined;
  onChange: (value: string | null) => void;
  disabled?: boolean;
}

/** Chuyển file ảnh thành Data URL đã nén và thu nhỏ (tối đa 480px) */
async function processImageFile(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Chỉ hỗ trợ tệp định dạng ảnh (PNG, JPG, WebP).");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Kích thước tệp vượt quá 5 MB.");
  }

  const bitmap = await createImageBitmap(file);
  const maxSide = 480;
  let { width, height } = bitmap;
  if (width > maxSide || height > maxSide) {
    if (width > height) {
      height = Math.round((height * maxSide) / width);
      width = maxSide;
    } else {
      width = Math.round((width * maxSide) / height);
      height = maxSide;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Trình duyệt không hỗ trợ xử lý ảnh.");

  ctx.drawImage(bitmap, 0, 0, width, height);

  let dataUrl = canvas.toDataURL("image/webp", 0.85);
  if (!dataUrl.startsWith("data:image/webp")) {
    dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  }
  return dataUrl;
}

export function ProductImagePicker({ value, onChange, disabled }: ProductImagePickerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [urlValue, setUrlValue] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Chỉ hỗ trợ tệp định dạng ảnh (PNG, JPG, WebP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Kích thước tệp vượt quá 5 MB.");
      return;
    }

    try {
      setUploading(true);
      const res = await productService.uploadImage(file);
      onChange(res.url);
      setShowUrlInput(false);
      toast.success("Đã tải ảnh lên máy chủ backend thành công.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể tải ảnh lên máy chủ.");
    } finally {
      setUploading(false);
    }
  };

  const handleApplyUrl = () => {
    const trimmed = urlValue.trim();
    if (!trimmed) {
      toast.error("Vui lòng nhập đường dẫn URL ảnh.");
      return;
    }
    onChange(trimmed);
    setUrlValue("");
    setShowUrlInput(false);
  };

  return (
    <div className="space-y-2">
      <input
        ref={fileInputRef}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp"
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFile(file);
          e.target.value = "";
        }}
      />

      {value ? (
        /* Đã có ảnh: Hiển thị preview */
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 p-3.5">
          <a
            href={value}
            target="_blank"
            rel="noreferrer"
            title="Bấm để xem ảnh kích thước đầy đủ"
            className="shrink-0 group relative cursor-pointer"
          >
            <img
              src={value}
              alt="Xem trước ảnh sản phẩm"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = placeholderImage;
              }}
              className="size-24 sm:size-28 rounded-xl border border-slate-200 dark:border-slate-700 bg-white object-cover shadow-xs group-hover:opacity-90 transition-opacity"
            />
          </a>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-4" />
              Đã chọn ảnh sản phẩm
            </p>
            <p className="text-[11px] text-muted-foreground">
              Bấm vào ảnh để xem kích thước đầy đủ
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled || uploading}
              onClick={() => fileInputRef.current?.click()}
              className="h-8 text-xs font-medium"
            >
              {uploading ? <Loader2 className="size-3.5 mr-1 animate-spin" /> : <Upload className="size-3.5 mr-1" />}
              {uploading ? "Đang tải..." : "Đổi ảnh"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => onChange(null)}
              className="h-8 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              title="Xóa ảnh"
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        </div>
      ) : showUrlInput ? (
        /* Chế độ nhập URL ảnh */
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 p-3 space-y-2">
          <div className="flex items-center gap-2">
            <Input
              type="url"
              placeholder="Dán liên kết ảnh (vd: https://domain.com/image.jpg)..."
              value={urlValue}
              onChange={(e) => setUrlValue(e.target.value)}
              disabled={disabled}
              className="h-9 text-xs flex-1 bg-white dark:bg-slate-900"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleApplyUrl();
                }
              }}
            />
            <Button
              type="button"
              size="sm"
              disabled={disabled || !urlValue.trim()}
              onClick={handleApplyUrl}
              className="h-9 text-xs"
            >
              <Check className="size-3.5 mr-1" />
              Áp dụng
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={() => {
                setShowUrlInput(false);
                setUrlValue("");
              }}
              className="h-9 text-xs"
            >
              <X className="size-3.5" />
            </Button>
          </div>
        </div>
      ) : (
        /* Chưa có ảnh: Dropzone tải ảnh */
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (disabled) return;
            const file = e.dataTransfer.files?.[0];
            if (file) void handleFile(file);
          }}
          className={cn(
            "flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-dashed p-3.5 transition-colors",
            isDragging
              ? "border-blue-500 bg-blue-50/50 dark:bg-blue-950/30"
              : "border-slate-300 dark:border-slate-800 bg-slate-50/40 hover:bg-slate-50/80 dark:bg-slate-900/40",
            disabled && "opacity-50 cursor-not-allowed",
          )}
        >
          <div className="flex items-center gap-3">
            <div className="grid size-9 place-items-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 shrink-0">
              <ImagePlus className="size-4.5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Tải ảnh sản phẩm (PNG, JPG, WebP tối đa 5 MB)
              </p>
              <p className="text-[11px] text-muted-foreground">
                Kéo thả tệp vào đây hoặc bấm nút để chọn
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled || uploading}
              onClick={() => fileInputRef.current?.click()}
              className="h-8 text-xs font-medium"
            >
              {uploading ? <Loader2 className="size-3.5 mr-1 animate-spin" /> : <Upload className="size-3.5 mr-1" />}
              {uploading ? "Đang tải lên..." : "Chọn tệp"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled || uploading}
              onClick={() => setShowUrlInput(true)}
              className="h-8 text-xs text-muted-foreground hover:text-slate-900"
              title="Nhập đường dẫn URL ảnh"
            >
              <Link2 className="size-3.5 mr-1" />
              Nhập link
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

