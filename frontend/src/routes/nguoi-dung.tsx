import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Check, Minus } from "lucide-react";
import { NameCell } from "@/components/app/Avatar";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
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
import { PageHeader, Panel, Toolbar } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import {
  DataTable,
  EmptyRow,
  FilterSelect,
  SearchInput,
  SearchButton,
  TablePagination,
  ResetFilters,
  Th,
  toOptions,
  useAppliedFilters,
  useTable,
} from "@/components/app/table-kit";
import { roles, users as seed, warehouses, type AppUser } from "@/data/mock";

export const Route = createFileRoute("/nguoi-dung")({
  head: () => ({
    meta: [
      { title: "Người dùng & phân quyền · SASCO Quản lý kho" },
      {
        name: "description",
        content: "Quản lý tài khoản, vai trò và quyền thao tác trên hệ thống kho SASCO.",
      },
      { property: "og:title", content: "Người dùng & phân quyền · SASCO Quản lý kho" },
      {
        property: "og:description",
        content: "Quản lý tài khoản, vai trò và quyền thao tác trên hệ thống kho SASCO.",
      },
    ],
  }),
  component: UsersPage,
});

const perms = ["Xem tồn kho", "Tạo phiếu", "Duyệt phiếu", "Kiểm kê", "Xem báo cáo", "Quản trị"];
const matrix: Record<string, boolean[]> = {
  "Quản trị hệ thống": [true, true, true, true, true, true],
  "Trưởng kho": [true, true, true, true, true, false],
  "Thủ kho": [true, true, false, true, false, false],
  "Kế toán kho": [true, false, false, false, true, false],
  "Nhân viên xem báo cáo": [true, false, false, false, true, false],
};

function UsersPage() {
  const [data, setData] = useState<AppUser[]>(seed);
  const f = useAppliedFilters({ q: "", role: "all" });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", role: "", wh: "Tất cả kho" });
  const rows = useMemo(
    () => data.filter((u) => f.applied.role === "all" || u.role === f.applied.role),
    [data, f.applied],
  );
  const t = useTable(rows, { search: (u) => `${u.name} ${u.email}`, query: f.applied.q });
  const emailOk = /^[^@\s]+@sasco\.com\.vn$/.test(form.email);

  return (
    <>
      <PageHeader
        title="Người dùng & phân quyền"
        description="Tài khoản truy cập hệ thống kho và quyền theo vai trò."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="size-4" />
            Thêm người dùng
          </Button>
        }
      />
      <Panel>
        <Toolbar>
          <SearchInput
            value={f.draft.q}
            onChange={(v) => f.set("q", v)}
            placeholder="Tìm họ tên, email"
            onEnter={f.apply}
          />
          <FilterSelect
            value={f.draft.role}
            onChange={(v) => f.set("role", v)}
            options={toOptions(roles)}
            allLabel="Tất cả vai trò"
            className="w-56"
          />
          <SearchButton onClick={f.apply} dirty={f.dirty} />
          <ResetFilters onClick={f.reset} disabled={!f.hasApplied} />
        </Toolbar>
        <DataTable minWidth={900}>
          <thead>
            <tr>
              <Th>Họ tên</Th>
              <Th>Email</Th>
              <Th>Vai trò</Th>
              <Th>Phạm vi kho</Th>
              <Th>Đăng nhập gần nhất</Th>
              <Th>Trạng thái</Th>
              <Th align="right">Kích hoạt</Th>
            </tr>
          </thead>
          <tbody>
            {t.pageRows.length === 0 ? (
              <EmptyRow colSpan={7} onReset={f.reset} />
            ) : (
              t.pageRows.map((u) => (
                <tr key={u.email} className="hover:bg-muted/40">
                  <td>
                    <NameCell name={u.name} sub={u.email} />
                  </td>
                  <td className="text-muted-foreground">{u.email}</td>
                  <td>
                    <StatusBadge status={u.role} tone="brand" />
                  </td>
                  <td>{u.warehouses}</td>
                  <td className="num text-muted-foreground">{u.lastLogin}</td>
                  <td>
                    <StatusBadge status={u.active ? "Hoạt động" : "Đã khóa"} />
                  </td>
                  <td className="text-right">
                    <Switch
                      checked={u.active}
                      disabled={u.role === "Trưởng kho" && u.name === "Nguyễn Thị Lan Anh"}
                      aria-label={`Kích hoạt ${u.name}`}
                      onCheckedChange={(v) => {
                        setData((d) =>
                          d.map((x) => (x.email === u.email ? { ...x, active: v } : x)),
                        );
                        toast.success(v ? "Đã mở khóa tài khoản" : "Đã khóa tài khoản", {
                          description: u.name,
                        });
                      }}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </DataTable>
        <TablePagination {...t} />
      </Panel>

      <Panel className="mt-6" title="Ma trận quyền theo vai trò">
        <DataTable minWidth={760}>
          <thead>
            <tr>
              <Th>Vai trò</Th>
              {perms.map((p) => (
                <th
                  key={p}
                  className="h-11 px-3 text-center text-xs font-medium text-muted-foreground"
                >
                  {p}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {roles.map((r) => (
              <tr key={r}>
                <td className="font-medium">{r}</td>
                {(matrix[r] ?? []).map((ok, i) => (
                  <td key={i} className="text-center">
                    {ok ? (
                      <Check className="mx-auto size-4 text-success" aria-label="Có quyền" />
                    ) : (
                      <Minus
                        className="mx-auto size-4 text-muted-foreground/50"
                        aria-label="Không có quyền"
                      />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </DataTable>
      </Panel>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">Thêm người dùng</DialogTitle>
            <DialogDescription>Tài khoản dùng email nội bộ @sasco.com.vn.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Họ tên *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Email *</Label>
              <Input
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="ten.ho@sasco.com.vn"
              />
              {form.email && !emailOk && (
                <p className="text-xs text-destructive">Email phải có đuôi @sasco.com.vn</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Vai trò *</Label>
                <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
                  <SelectTrigger>
                    <SelectValue placeholder="Chọn vai trò" />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((r) => (
                      <SelectItem key={r} value={r}>
                        {r}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">Phạm vi kho</Label>
                <Select value={form.wh} onValueChange={(v) => setForm({ ...form, wh: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Tất cả kho">Tất cả kho</SelectItem>
                    {warehouses.map((w) => (
                      <SelectItem key={w.code} value={w.short}>
                        {w.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Hủy
            </Button>
            <Button
              disabled={!form.name || !emailOk || !form.role}
              onClick={() => {
                setData((d) => [
                  {
                    name: form.name,
                    email: form.email,
                    role: form.role,
                    warehouses: form.wh,
                    lastLogin: "—",
                    active: true,
                  },
                  ...d,
                ]);
                toast.success("Đã gửi lời mời kích hoạt tài khoản", { description: form.email });
                setOpen(false);
                setForm({ name: "", email: "", role: "", wh: "Tất cả kho" });
              }}
            >
              Thêm người dùng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
