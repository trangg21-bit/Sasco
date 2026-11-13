import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Clock3,
  Eye,
  LockKeyhole,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AdminResource,
  AdminStatus,
  ApiRoute,
  FilterValue,
  HttpMethod,
  Permission,
  QueryKey,
  WarehouseType,
  api,
  getErrorMessage,
  resourcePath,
  type AdminData,
  type AdminGroup,
  type AdminShift,
  type AdminUser,
  type AdminWarehouse,
} from "@/lib/admin-api";
import { cn } from "@/lib/utils";
import { useAuth } from "./AuthProvider";
import { NameCell } from "./Avatar";
import { KpiCard, KpiRow } from "./KpiCard";
import { PageHeader, Panel, Toolbar } from "./PageHeader";
import { StatusBadge } from "./StatusBadge";
import {
  DataTable,
  EmptyRow,
  FilterSelect,
  ResetFilters,
  SearchButton,
  SearchInput,
  TablePagination,
  Th,
  useAppliedFilters,
  useTable,
} from "./table-kit";

const StatusLabel = AdminStatus;
const resourceInfo = {
  [AdminResource.Users]: {
    title: "Người dùng",
    single: "người dùng",
    description: "Quản lý tài khoản, nhóm quyền, phạm vi kho và phân ca làm việc.",
    read: Permission.UsersRead,
    write: Permission.UsersWrite,
    code: "Email",
    detail: "Nhóm người dùng",
    scope: "Kho/cửa hàng",
    icon: Users,
  },
  [AdminResource.Groups]: {
    title: "Nhóm người dùng",
    single: "nhóm người dùng",
    description: "Quản lý thành viên và quyền thao tác được cấp cho từng nhóm.",
    read: Permission.GroupsRead,
    write: Permission.GroupsWrite,
    code: "Mô tả",
    detail: "Quyền được cấp",
    scope: "Thành viên",
    icon: ShieldCheck,
  },
  [AdminResource.Shifts]: {
    title: "Ca làm việc",
    single: "ca làm việc",
    description: "Quản lý ca/phiên làm việc. Ca qua đêm kết thúc vào ngày tiếp theo.",
    read: Permission.ShiftsRead,
    write: Permission.ShiftsWrite,
    code: "Mã ca",
    detail: "Khung giờ",
    scope: "Mô tả",
    icon: Clock3,
  },
  [AdminResource.Warehouses]: {
    title: "Kho/cửa hàng",
    single: "kho/cửa hàng",
    description: "Quản lý điểm vận hành và gán người dùng phụ trách.",
    read: Permission.WarehousesRead,
    write: Permission.WarehousesWrite,
    code: "Mã kho/cửa hàng",
    detail: "Loại",
    scope: "Địa chỉ",
    icon: Building2,
  },
} as const;
type Entity = AdminUser | AdminGroup | AdminShift | AdminWarehouse;
interface RowView {
  id: string;
  name: string;
  code: string;
  detail: string;
  scope: string;
  status: string;
  entity: Entity;
}
const names = (ids: string[], entities: { id: string; name: string }[]) =>
  entities
    .filter((e) => ids.includes(e.id))
    .map((e) => e.name)
    .join(", ") || "Chưa gán";
const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "Asia/Ho_Chi_Minh",
      }).format(new Date(value))
    : "Chưa đăng nhập";

export function AdminPage({ resource }: { resource: AdminResource }) {
  const auth = useAuth();
  const client = useQueryClient();
  const info = resourceInfo[resource];
  const canRead = auth.can(info.read, info.write);
  const canWrite = auth.can(info.write);
  const query = useQuery({
    queryKey: [QueryKey.Admin],
    queryFn: () => api<AdminData>(ApiRoute.AdminData),
    enabled: canRead,
    retry: false,
  });
  const [editor, setEditor] = useState<{ entity: Entity | null } | null>(null);
  const [selected, setSelected] = useState<RowView | null>(null);
  const [deleting, setDeleting] = useState<RowView | null>(null);
  const [busy, setBusy] = useState(false);
  const filter = useAppliedFilters({
    q: "",
    status: FilterValue.All as string,
    group: FilterValue.All as string,
    shift: FilterValue.All as string,
  });
  const data = query.data;
  const allRows = useMemo<RowView[]>(() => {
    if (!data) return [];
    switch (resource) {
      case AdminResource.Users:
        return data.users.map((entity) => ({
          id: entity.id,
          name: entity.name,
          code: entity.email,
          detail: names(entity.groupIds, data.groups),
          scope: names(entity.warehouseIds, data.warehouses),
          status: entity.active ? StatusLabel.Active : StatusLabel.Locked,
          entity,
        }));
      case AdminResource.Groups:
        return data.groups.map((entity) => ({
          id: entity.id,
          name: entity.name,
          code: entity.description,
          detail: `${entity.permissions.length} quyền`,
          scope: `${entity.userIds.length} người dùng`,
          status: entity.system ? AdminStatus.SystemGroup : AdminStatus.CustomGroup,
          entity,
        }));
      case AdminResource.Shifts:
        return data.shifts.map((entity) => ({
          id: entity.id,
          name: entity.name,
          code: entity.code,
          detail: `${entity.startTime} – ${entity.endTime}${entity.endTime < entity.startTime ? " (+1 ngày)" : ""}`,
          scope: entity.description,
          status: "",
          entity,
        }));
      case AdminResource.Warehouses:
        return data.warehouses.map((entity) => ({
          id: entity.id,
          name: entity.name,
          code: entity.code,
          detail: entity.type === WarehouseType.Warehouse ? "Kho" : "Cửa hàng",
          scope: entity.address,
          status: entity.active ? StatusLabel.Active : AdminStatus.Suspended,
          entity,
        }));
    }
  }, [data, resource]);
  const filtered = useMemo(
    () =>
      allRows.filter((row) => {
        if (resource !== AdminResource.Users) return true;
        const user = row.entity as AdminUser;
        return (
          (filter.applied.status === FilterValue.All ||
            user.active === (filter.applied.status === FilterValue.Active)) &&
          (filter.applied.group === FilterValue.All ||
            user.groupIds.includes(filter.applied.group)) &&
          (filter.applied.shift === FilterValue.All || user.shiftId === filter.applied.shift)
        );
      }),
    [allRows, resource, filter.applied],
  );
  const table = useTable(filtered, {
    search: (row) => `${row.name} ${row.code} ${row.detail} ${row.scope}`,
    query: filter.applied.q,
  });
  const reload = async () => {
    await client.invalidateQueries({ queryKey: [QueryKey.Admin] });
    await auth.refresh();
  };
  const toggleUser = async (user: AdminUser, active: boolean) => {
    setBusy(true);
    try {
      await api(
        `${resourcePath(AdminResource.Users, user.id)}/${ApiRoute.Active}`,
        HttpMethod.Patch,
        { active },
      );
      await reload();
      toast.success(active ? "Đã mở khóa tài khoản" : "Đã khóa tài khoản");
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  const deleteShift = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(resourcePath(AdminResource.Shifts, deleting.id), HttpMethod.Delete);
      await reload();
      setDeleting(null);
      toast.success("Đã xóa ca làm việc");
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  const detailFields = (row: RowView): [string, ReactNode][] => {
    const fields: [string, ReactNode][] = [
      ["Tên", row.name],
      [info.code, row.code || "—"],
      [info.detail, row.detail || "—"],
      [info.scope, row.scope || "—"],
    ];
    if (row.status) fields.push(["Trạng thái", <StatusBadge status={row.status} />]);
    if (resource === AdminResource.Users) {
      const user = row.entity as AdminUser;
      fields.push(
        ["Ca làm việc", user.shiftId ? names([user.shiftId], data!.shifts) : "Chưa phân ca"],
        ["Đăng nhập gần nhất", formatDate(user.lastLogin)],
      );
    }
    if (resource === AdminResource.Warehouses)
      fields.push([
        "Danh sách nhân sự",
        names((row.entity as AdminWarehouse).userIds, data!.users),
      ]);
    if (resource === AdminResource.Groups) {
      const group = row.entity as AdminGroup;
      const grantedPermissions = data!.permissionCatalog.filter((p) =>
        group.permissions.includes(p.key),
      );
      fields.push(
        ["Danh sách thành viên", names(group.userIds, data!.users)],
        [
          "Chi tiết quyền",
          grantedPermissions.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {grantedPermissions.map((p) => (
                <span
                  key={p.key}
                  className="inline-flex items-center rounded-md border border-border/70 bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground shadow-2xs"
                >
                  {p.label}
                </span>
              ))}
            </div>
          ) : (
            "Chưa cấp quyền"
          ),
        ],
      );
    }
    return fields;
  };

  if (!canRead)
    return (
      <Panel>
        <div className="p-8 text-sm">Bạn chưa được cấp quyền xem mục này.</div>
      </Panel>
    );
  return (
    <>
      <PageHeader
        title={info.title}
        description={info.description}
        actions={
          canWrite && (
            <Button disabled={!data || query.isError} onClick={() => setEditor({ entity: null })}>
              <Plus className="size-4" />
              Thêm {info.single}
            </Button>
          )
        }
      />
      {query.isPending ? (
        <Panel>
          <p className="p-8 text-sm text-muted-foreground">Đang tải dữ liệu…</p>
        </Panel>
      ) : query.isError ? (
        <Panel>
          <div className="space-y-3 p-8">
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(query.error)}
            </p>
            <Button variant="outline" onClick={() => void query.refetch()}>
              Thử lại
            </Button>
          </div>
        </Panel>
      ) : (
        data && (
          <>
            <KpiRow>
              <KpiCard icon={info.icon} label={`Tổng ${info.single}`} value={allRows.length} />
              <KpiCard
                icon={Users}
                label={
                  resource === AdminResource.Users ? "Tài khoản hoạt động" : "Người dùng liên quan"
                }
                value={
                  resource === AdminResource.Users
                    ? data.users.filter((u) => u.active).length
                    : resource === AdminResource.Shifts
                      ? data.users.filter((u) => u.shiftId !== null).length
                      : new Set(
                          (resource === AdminResource.Groups
                            ? data.groups
                            : data.warehouses
                          ).flatMap((e) => e.userIds),
                        ).size
                }
              />
              <KpiCard icon={ShieldCheck} label="Nhóm quyền" value={data.groups.length} />
              <KpiCard icon={Clock3} label="Ca làm việc" value={data.shifts.length} />
            </KpiRow>
            <Panel>
              <Toolbar>
                <SearchInput
                  value={filter.draft.q}
                  onChange={(v) => filter.set("q", v)}
                  placeholder={`Tìm ${info.single}`}
                  onEnter={filter.apply}
                />
                {resource === AdminResource.Users && (
                  <>
                    <FilterSelect
                      value={filter.draft.group}
                      onChange={(v) => filter.set("group", v)}
                      options={data.groups.map((g) => ({ value: g.id, label: g.name }))}
                      allLabel="Tất cả nhóm"
                    />
                    <FilterSelect
                      value={filter.draft.shift}
                      onChange={(v) => filter.set("shift", v)}
                      options={data.shifts.map((s) => ({ value: s.id, label: s.name }))}
                      allLabel="Tất cả ca"
                    />
                    <FilterSelect
                      value={filter.draft.status}
                      onChange={(v) => filter.set("status", v)}
                      options={[
                        { value: FilterValue.Active, label: StatusLabel.Active },
                        { value: FilterValue.Locked, label: StatusLabel.Locked },
                      ]}
                      allLabel="Tất cả trạng thái"
                    />
                  </>
                )}
                <SearchButton onClick={filter.apply} dirty={filter.dirty} />
                <ResetFilters onClick={filter.reset} disabled={!filter.hasApplied} />
              </Toolbar>
              <DataTable minWidth={1100}>
                <thead>
                  <tr>
                    <Th>Tên</Th>
                    <Th>{info.code}</Th>
                    <Th>{info.detail}</Th>
                    <Th>{info.scope}</Th>
                    {resource === AdminResource.Users && <Th>Ca làm việc</Th>}
                    {resource !== AdminResource.Shifts && <Th>Trạng thái</Th>}
                    <Th align="right">Thao tác</Th>
                  </tr>
                </thead>
                <tbody>
                  {table.pageRows.length === 0 ? (
                    <EmptyRow
                      colSpan={
                        resource === AdminResource.Users
                          ? 7
                          : resource === AdminResource.Shifts
                            ? 5
                            : 6
                      }
                      onReset={filter.reset}
                    />
                  ) : (
                    table.pageRows.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <button
                            className="rounded text-left focus-visible:ring-2 focus-visible:ring-ring"
                            onClick={() => setSelected(row)}
                          >
                            <NameCell name={row.name} />
                          </button>
                        </td>
                        <td className="max-w-56 truncate" title={row.code}>
                          {row.code || "—"}
                        </td>
                        <td className="max-w-64 truncate" title={row.detail}>
                          {row.detail || "—"}
                        </td>
                        <td className="max-w-64 truncate" title={row.scope}>
                          {row.scope || "—"}
                        </td>
                        {resource === AdminResource.Users && (
                          <td>
                            {(row.entity as AdminUser).shiftId
                              ? names([(row.entity as AdminUser).shiftId!], data.shifts)
                              : "Chưa phân ca"}
                          </td>
                        )}
                        {resource !== AdminResource.Shifts && (
                          <td>
                            <StatusBadge status={row.status} />
                          </td>
                        )}
                        <td>
                          <div className="flex justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label={`Xem ${row.name}`}
                              onClick={() => setSelected(row)}
                            >
                              <Eye className="size-4" />
                            </Button>
                            {canWrite && (
                              <>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  aria-label={`Sửa ${row.name}`}
                                  onClick={() => setEditor({ entity: row.entity })}
                                >
                                  <Pencil className="size-4" />
                                </Button>
                                {resource === AdminResource.Users && (
                                  <Switch
                                    aria-label={`Kích hoạt ${row.name}`}
                                    className="mx-2 self-center"
                                    disabled={busy || row.id === auth.user?.id}
                                    checked={(row.entity as AdminUser).active}
                                    onCheckedChange={(v) =>
                                      void toggleUser(row.entity as AdminUser, v)
                                    }
                                  />
                                )}
                                {resource === AdminResource.Shifts && (
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    aria-label={`Xóa ${row.name}`}
                                    onClick={() => setDeleting(row)}
                                  >
                                    <Trash2 className="size-4 text-destructive" />
                                  </Button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </DataTable>
              <TablePagination {...table} />
            </Panel>
            {editor && (
              <EntityEditor
                key={editor.entity?.id ?? resource}
                resource={resource}
                entity={editor.entity}
                data={data}
                onClose={() => setEditor(null)}
                onSaved={reload}
              />
            )}
            {selected && (
              <Dialog
                open={selected !== null}
                onOpenChange={(open) => {
                  if (!open) setSelected(null);
                }}
              >
                <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
                  <DialogHeader className="border-b border-border/60 pb-3.5 text-left">
                    <div className="flex items-center gap-2.5">
                      <DialogTitle className="num text-xl font-bold">{selected.name}</DialogTitle>
                      {selected.status && <StatusBadge status={selected.status} />}
                    </div>
                    <DialogDescription className="text-xs text-muted-foreground">
                      Chi tiết {info.single}
                    </DialogDescription>
                  </DialogHeader>
                  <dl className="grid grid-cols-1 gap-x-6 gap-y-4 py-4 sm:grid-cols-2 text-sm">
                    {detailFields(selected).map(([k, v], index) => {
                      const isFull = k === "Chi tiết quyền" || k === "Mô tả" || k === "Địa chỉ";
                      return (
                        <div key={`${k}-${index}`} className={cn(isFull && "sm:col-span-2")}>
                          <dt className="text-xs font-medium text-muted-foreground">{k}</dt>
                          <dd className="mt-1 font-medium text-foreground">{v}</dd>
                        </div>
                      );
                    })}
                  </dl>
                  <DialogFooter className="flex items-center justify-end gap-2 border-t border-border/60 pt-3">
                    <Button variant="outline" onClick={() => setSelected(null)}>
                      Đóng
                    </Button>
                    {canWrite && (
                      <Button
                        onClick={() => {
                          setEditor({ entity: selected.entity });
                          setSelected(null);
                        }}
                      >
                        <Pencil className="size-4" />
                        Chỉnh sửa
                      </Button>
                    )}
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </>
        )
      )}
      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setDeleting(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xóa ca làm việc?</DialogTitle>
            <DialogDescription>
              Ca “{deleting?.name}” sẽ bị xóa. Chỉ có thể xóa ca chưa được phân cho người dùng.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setDeleting(null)}>
              Hủy
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void deleteShift()}>
              {busy ? "Đang xóa…" : "Xóa ca"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

interface FormState {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  active: boolean;
  shiftId: string;
  groupIds: string[];
  warehouseIds: string[];
  userIds: string[];
  permissions: string[];
  code: string;
  description: string;
  startTime: string;
  endTime: string;
  type: AdminWarehouse["type"];
  address: string;
}
function EntityEditor({
  resource,
  entity,
  data,
  onClose,
  onSaved,
}: {
  resource: AdminResource;
  entity: Entity | null;
  data: AdminData;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const info = resourceInfo[resource];
  const user = resource === AdminResource.Users ? (entity as AdminUser | null) : null;
  const group = resource === AdminResource.Groups ? (entity as AdminGroup | null) : null;
  const shift = resource === AdminResource.Shifts ? (entity as AdminShift | null) : null;
  const warehouse =
    resource === AdminResource.Warehouses ? (entity as AdminWarehouse | null) : null;
  const [form, setForm] = useState<FormState>({
    name: entity?.name ?? "",
    email: user?.email ?? "",
    password: "",
    confirmPassword: "",
    active: user?.active ?? warehouse?.active ?? true,
    shiftId: user?.shiftId ?? FilterValue.None,
    groupIds: user?.groupIds ?? [],
    warehouseIds: user?.warehouseIds ?? [],
    userIds: group?.userIds ?? warehouse?.userIds ?? [],
    permissions: group?.permissions ?? [],
    code: shift?.code ?? warehouse?.code ?? "",
    description: group?.description ?? shift?.description ?? "",
    startTime: shift?.startTime ?? "",
    endTime: shift?.endTime ?? "",
    type: warehouse?.type ?? WarehouseType.Warehouse,
    address: warehouse?.address ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (resource === AdminResource.Users) {
      if (!entity && !form.password) {
        setError("Vui lòng nhập mật khẩu cho tài khoản mới.");
        return;
      }
      if (form.password && form.password.length < 10) {
        setError("Mật khẩu phải có ít nhất 10 ký tự.");
        return;
      }
      if (form.password && form.password !== form.confirmPassword) {
        setError("Mật khẩu nhập lại không khớp với mật khẩu đã nhập.");
        return;
      }
    }
    setBusy(true);
    let payload: object;
    switch (resource) {
      case AdminResource.Users:
        payload = {
          name: form.name,
          email: form.email,
          active: form.active,
          groupIds: form.groupIds,
          warehouseIds: form.warehouseIds,
          shiftId: form.shiftId === FilterValue.None ? null : form.shiftId,
          ...(form.password ? { password: form.password } : {}),
        };
        break;
      case AdminResource.Groups:
        payload = {
          name: form.name,
          description: form.description,
          userIds: form.userIds,
          permissions: form.permissions,
        };
        break;
      case AdminResource.Shifts:
        payload = {
          name: form.name,
          code: form.code,
          startTime: form.startTime,
          endTime: form.endTime,
          description: form.description,
        };
        break;
      case AdminResource.Warehouses:
        payload = {
          name: form.name,
          code: form.code,
          type: form.type,
          address: form.address,
          active: form.active,
          userIds: form.userIds,
        };
        break;
    }
    try {
      await api(
        resourcePath(resource, entity?.id),
        entity ? HttpMethod.Put : HttpMethod.Post,
        payload,
      );
      await onSaved();
      toast.success(entity ? "Đã cập nhật dữ liệu" : "Đã thêm dữ liệu");
      onClose();
    } catch (caught) {
      setError(getErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {entity ? "Chỉnh sửa" : "Thêm"} {info.single}
          </DialogTitle>
          <DialogDescription>{info.description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <fieldset disabled={busy} className="space-y-4">
            {resource === AdminResource.Users ? (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field label="Tên *" id="entity-name">
                    <Input
                      id="entity-name"
                      required
                      maxLength={150}
                      placeholder="Họ và tên"
                      value={form.name}
                      onChange={(e) => set("name", e.target.value)}
                    />
                  </Field>
                  <Field label="Email *" id="entity-email">
                    <Input
                      id="entity-email"
                      type="email"
                      required
                      maxLength={254}
                      autoComplete="off"
                      placeholder="email@sasco.com.vn"
                      value={form.email}
                      onChange={(e) => set("email", e.target.value)}
                    />
                  </Field>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Field
                    label={entity ? "Mật khẩu mới (để trống nếu giữ nguyên)" : "Mật khẩu *"}
                    id="entity-password"
                  >
                    <Input
                      id="entity-password"
                      type="password"
                      autoComplete="new-password"
                      required={!entity}
                      minLength={10}
                      maxLength={128}
                      placeholder="Ít nhất 10 ký tự"
                      value={form.password}
                      onChange={(e) => set("password", e.target.value)}
                    />
                  </Field>
                  <Field
                    label={entity ? "Nhập lại mật khẩu mới" : "Nhập lại mật khẩu *"}
                    id="entity-confirm-password"
                  >
                    <Input
                      id="entity-confirm-password"
                      type="password"
                      autoComplete="new-password"
                      required={!entity || Boolean(form.password)}
                      minLength={form.password ? 10 : undefined}
                      maxLength={128}
                      placeholder="Xác nhận mật khẩu"
                      value={form.confirmPassword}
                      onChange={(e) => set("confirmPassword", e.target.value)}
                    />
                  </Field>
                </div>
                {(!entity || form.password) && (
                  <p className="-mt-2 text-xs text-muted-foreground">
                    Ít nhất 10 ký tự. Đổi mật khẩu sẽ kết thúc các phiên đăng nhập cũ.
                  </p>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
                  <Field label="Ca làm việc" id="entity-shift">
                    <Select value={form.shiftId} onValueChange={(v) => set("shiftId", v)}>
                      <SelectTrigger id="entity-shift">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={FilterValue.None}>Chưa phân ca</SelectItem>
                        {data.shifts.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name} · {s.startTime} – {s.endTime}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <div className="flex h-10 items-center gap-3 rounded-lg border border-border bg-muted/20 px-3">
                    <Switch
                      id="entity-active"
                      checked={form.active}
                      onCheckedChange={(v) => set("active", v)}
                    />
                    <Label htmlFor="entity-active" className="cursor-pointer text-sm font-medium">
                      Tài khoản hoạt động
                    </Label>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <CheckList
                    title="Nhóm người dùng"
                    options={data.groups.map((g) => ({ id: g.id, label: g.name }))}
                    value={form.groupIds}
                    onChange={(v) => set("groupIds", v)}
                  />
                  <CheckList
                    title="Phạm vi kho/cửa hàng"
                    options={data.warehouses.map((w) => ({
                      id: w.id,
                      label: `${w.code} · ${w.name}`,
                    }))}
                    value={form.warehouseIds}
                    onChange={(v) => set("warehouseIds", v)}
                  />
                </div>
              </>
            ) : (
              <Field label="Tên *" id="entity-name">
                <Input
                  id="entity-name"
                  required
                  maxLength={150}
                  value={form.name}
                  onChange={(e) => set("name", e.target.value)}
                />
              </Field>
            )}
            {(resource === AdminResource.Shifts || resource === AdminResource.Warehouses) && (
              <Field label="Mã *" id="entity-code">
                <Input
                  id="entity-code"
                  required
                  maxLength={30}
                  pattern="[A-Za-z0-9][A-Za-z0-9_-]{0,29}"
                  value={form.code}
                  onChange={(e) => set("code", e.target.value.toUpperCase())}
                />
                <p className="text-xs text-muted-foreground">
                  Chữ A–Z, số, gạch ngang và gạch dưới.
                </p>
              </Field>
            )}
            {resource === AdminResource.Shifts && (
              <div className="grid grid-cols-2 gap-4">
                <Field label="Giờ bắt đầu *" id="entity-start">
                  <Input
                    id="entity-start"
                    type="time"
                    required
                    value={form.startTime}
                    onChange={(e) => set("startTime", e.target.value)}
                  />
                </Field>
                <Field label="Giờ kết thúc *" id="entity-end">
                  <Input
                    id="entity-end"
                    type="time"
                    required
                    value={form.endTime}
                    onChange={(e) => set("endTime", e.target.value)}
                  />
                </Field>
              </div>
            )}
            {(resource === AdminResource.Shifts || resource === AdminResource.Groups) && (
              <Field label="Mô tả" id="entity-description">
                <Textarea
                  id="entity-description"
                  maxLength={500}
                  value={form.description}
                  onChange={(e) => set("description", e.target.value)}
                />
              </Field>
            )}
            {resource === AdminResource.Groups && (
              <>
                <CheckList
                  title="Quyền của nhóm"
                  options={data.permissionCatalog.map((p) => ({ id: p.key, label: p.label }))}
                  value={form.permissions}
                  onChange={(v) => set("permissions", v)}
                  disabled={group?.system === true}
                />
                {group?.system && (
                  <p className="text-xs text-muted-foreground">
                    Nhóm hệ thống luôn giữ đầy đủ quyền quản trị.
                  </p>
                )}
              </>
            )}
            {resource === AdminResource.Warehouses && (
              <>
                <Field label="Loại *" id="entity-type">
                  <Select
                    value={form.type}
                    onValueChange={(v) => set("type", v as FormState["type"])}
                  >
                    <SelectTrigger id="entity-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={WarehouseType.Warehouse}>Kho</SelectItem>
                      <SelectItem value={WarehouseType.Store}>Cửa hàng</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Địa chỉ" id="entity-address">
                  <Textarea
                    id="entity-address"
                    maxLength={500}
                    value={form.address}
                    onChange={(e) => set("address", e.target.value)}
                  />
                </Field>
              </>
            )}
            {(resource === AdminResource.Groups || resource === AdminResource.Warehouses) && (
              <CheckList
                title="Người dùng trong nhóm/phạm vi"
                options={data.users.map((u) => ({
                  id: u.id,
                  label: `${u.name} · ${u.email}${u.active ? "" : " (đã khóa)"}`,
                }))}
                value={form.userIds}
                onChange={(v) => set("userIds", v)}
              />
            )}
            {resource === AdminResource.Warehouses && (
              <div className="flex items-center gap-3">
                <Switch
                  id="entity-active"
                  checked={form.active}
                  onCheckedChange={(v) => set("active", v)}
                />
                <Label htmlFor="entity-active">Đang hoạt động</Label>
              </div>
            )}
          </fieldset>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Hủy
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Đang lưu…" : "Lưu"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
function CheckList({
  title,
  options,
  value,
  onChange,
  disabled = false,
}: {
  title: string;
  options: { id: string; label: string }[];
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">{title}</legend>
      <div className="max-h-44 space-y-2 overflow-y-auto rounded-lg border border-border p-3">
        {options.length === 0 ? (
          <p className="text-xs text-muted-foreground">Chưa có dữ liệu để chọn.</p>
        ) : (
          options.map((option) => (
            <label key={option.id} className="flex cursor-pointer items-start gap-2 text-sm">
              <Checkbox
                className="mt-0.5"
                disabled={disabled}
                checked={value.includes(option.id)}
                onCheckedChange={(checked) =>
                  onChange(checked ? [...value, option.id] : value.filter((id) => id !== option.id))
                }
              />
              <span>{option.label}</span>
            </label>
          ))
        )}
      </div>
    </fieldset>
  );
}
