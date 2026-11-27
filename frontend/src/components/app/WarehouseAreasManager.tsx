import { useState, type FormEvent } from "react";
import { AlertTriangle, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "./StatusBadge";
import {
  AdminStatus,
  AdminSubResource,
  ApiRoute,
  HttpMethod,
  api,
  getErrorMessage,
  resourcePath,
  type AdminArea,
  type AdminWarehouse,
} from "@/lib/admin-api";

interface AreaFormState {
  id?: string;
  code: string;
  name: string;
}

export function WarehouseAreasManager({
  warehouse,
  areas,
  canWrite,
  onReload,
}: {
  warehouse: AdminWarehouse;
  areas: AdminArea[];
  canWrite: boolean;
  onReload: () => Promise<void>;
}) {
  const [editor, setEditor] = useState<AreaFormState | null>(null);
  const [deleting, setDeleting] = useState<AdminArea | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleSaveArea = async (e: FormEvent) => {
    e.preventDefault();
    if (!editor) return;
    setError("");

    const code = editor.code.trim().toUpperCase();
    const name = editor.name.trim();

    if (!code) {
      setError("Vui lòng nhập mã khu vực.");
      return;
    }
    if (!name) {
      setError("Vui lòng nhập tên khu vực.");
      return;
    }

    setBusy(true);
    try {
      if (editor.id) {
        await api(
          resourcePath(AdminSubResource.Areas, editor.id),
          HttpMethod.Put,
          { code, name },
        );
        toast.success("Đã cập nhật khu vực");
      } else {
        await api(
          resourcePath(AdminSubResource.Areas),
          HttpMethod.Post,
          { warehouseId: warehouse.id, code, name },
        );
        toast.success("Đã thêm khu vực mới");
      }
      await onReload();
      setEditor(null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (area: AdminArea, active: boolean) => {
    setBusy(true);
    try {
      await api(
        `${resourcePath(AdminSubResource.Areas, area.id)}/${ApiRoute.Active}`,
        HttpMethod.Patch,
        { active },
      );
      await onReload();
      toast.success(active ? "Đã kích hoạt khu vực" : "Đã ngừng hoạt động khu vực");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteArea = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(
        resourcePath(AdminSubResource.Areas, deleting.id),
        HttpMethod.Delete,
      );
      toast.success("Đã xóa khu vực");
      await onReload();
      setDeleting(null);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 pt-2">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <span>Khu vực trực thuộc</span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
              {areas.length}
            </span>
          </h4>
          <p className="text-xs text-muted-foreground">
            Phân chia quầy hàng, kệ hàng hoặc phân khu kiểm kê cho {warehouse.name}.
          </p>
        </div>
        {canWrite && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs"
            onClick={() => {
              setError("");
              setEditor({ code: "", name: "" });
            }}
          >
            <Plus className="size-3.5" />
            Thêm khu vực
          </Button>
        )}
      </div>

      {areas.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border/80 p-6 text-center">
          <p className="text-xs text-muted-foreground">
            Kho này chưa có khu vực nào. Nhấn “Thêm khu vực” để phân chia quầy kệ hoặc phân khu kiểm kê.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border/70">
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-border/60 bg-muted/60 text-muted-foreground backdrop-blur-xs">
                <tr>
                  <th className="px-3 py-2 font-medium">Mã khu vực</th>
                  <th className="px-3 py-2 font-medium">Tên khu vực</th>
                  <th className="px-3 py-2 font-medium">Trạng thái</th>
                  <th className="px-3 py-2 text-right font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {areas.map((area) => (
                  <tr key={area.id} className="transition-colors hover:bg-muted/30">
                    <td className="px-3 py-2 font-mono font-medium text-foreground">
                      {area.code}
                    </td>
                    <td className="px-3 py-2 font-medium text-foreground">
                      {area.name}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge
                        status={area.active ? AdminStatus.Active : AdminStatus.Suspended}
                      />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {canWrite && (
                          <>
                            <Switch
                              aria-label={`Bật/tắt ${area.name}`}
                              className="mr-1.5 scale-90"
                              disabled={busy}
                              checked={area.active}
                              onCheckedChange={(checked) =>
                                void handleToggleActive(area, checked)
                              }
                            />
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-7"
                              title="Chỉnh sửa khu vực"
                              disabled={busy}
                              onClick={() => {
                                setError("");
                                setEditor({ id: area.id, code: area.code, name: area.name });
                              }}
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-7 text-destructive hover:text-destructive"
                              title="Xóa khu vực"
                              disabled={busy}
                              onClick={() => setDeleting(area)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Dialog thêm / sửa khu vực */}
      {editor && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) setEditor(null);
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>
                {editor.id ? "Chỉnh sửa khu vực" : "Thêm khu vực kiểm kê"}
              </DialogTitle>
              <DialogDescription>
                Kho trực thuộc: <span className="font-semibold text-foreground">{warehouse.name}</span>
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSaveArea} className="space-y-4 py-2">
              {error && (
                <div role="alert" className="flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-xs text-destructive">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="area-code" className="text-xs font-medium">
                  Mã khu vực <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="area-code"
                  placeholder="Ví dụ: KV-MYPHAM, KV-RUOU"
                  value={editor.code}
                  maxLength={30}
                  className="font-mono uppercase text-sm"
                  onChange={(e) =>
                    setEditor((prev) =>
                      prev ? { ...prev, code: e.target.value.toUpperCase() } : null
                    )
                  }
                  required
                />
                <p className="text-[11px] text-muted-foreground">
                  Mã viết hoa, tối đa 30 ký tự, không trùng trong cùng kho.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="area-name" className="text-xs font-medium">
                  Tên khu vực <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="area-name"
                  placeholder="Ví dụ: Quầy Mỹ Phẩm, Quầy Rượu Ngoại"
                  value={editor.name}
                  maxLength={150}
                  className="text-sm"
                  onChange={(e) =>
                    setEditor((prev) => (prev ? { ...prev, name: e.target.value } : null))
                  }
                  required
                />
              </div>

              <DialogFooter className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setEditor(null)}
                >
                  Hủy
                </Button>
                <Button type="submit" disabled={busy}>
                  {busy ? "Đang lưu…" : editor.id ? "Cập nhật" : "Thêm khu vực"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* Dialog xác nhận xóa khu vực */}
      {deleting && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) setDeleting(null);
          }}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Xóa khu vực?</DialogTitle>
              <DialogDescription>
                Khu vực “<span className="font-semibold text-foreground">{deleting.name}</span>” ({deleting.code}) sẽ bị xóa. Thao tác chỉ thành công nếu khu vực chưa liên kết dữ liệu kiểm kê hoặc thẻ RFID.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setDeleting(null)}
              >
                Hủy
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => void handleDeleteArea()}
              >
                {busy ? "Đang xóa…" : "Xóa khu vực"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
