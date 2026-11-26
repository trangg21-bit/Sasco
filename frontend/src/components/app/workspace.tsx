import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "./AuthProvider";
import { api, getErrorMessage, HttpMethod, QueryKey, type AuthStatus } from "@/lib/admin-api";
import { WarehouseQueryKey, WarehouseRoute, WorkspaceScope } from "@/constants/warehouse.constants";
import type { AssignedWarehouse } from "@/types/warehouse.types";

type Ctx = {
  warehouse: string;
  warehouses: AssignedWarehouse[];
  setWarehouse: (w: string) => void;
  lockReason: string;
  setLockReason: (reason: string) => void;
  loading: boolean;
  saving: boolean;
  error: boolean;
  retry: () => void;
};
const WorkspaceContext = createContext<Ctx | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [selection, setSelection] = useState({ userId: user?.id, warehouse: WorkspaceScope.Unselected as string });
  const [lock, setLock] = useState({ userId: user?.id, reason: "" });
  const query = useQuery({
    queryKey: [WarehouseQueryKey.Assigned, WarehouseRoute.Profile, user?.id],
    queryFn: () => api<AssignedWarehouse[]>(WarehouseRoute.Profile),
    enabled: !!user,
  });
  const warehouses = useMemo(() => (query.data ?? []).filter(w => user?.warehouseIds.includes(w.id)), [query.data, user?.warehouseIds]);
  const selectedId = selection.userId === user?.id && warehouses.some(w => w.id === selection.warehouse)
    ? selection.warehouse : user?.preferredWarehouseId;
  const warehouse = warehouses.find(w => w.id === selectedId)?.id
    ?? (warehouses.length === 1 ? warehouses[0].id : WorkspaceScope.Unselected);
  const lockReason = lock.userId === user?.id ? lock.reason : "";
  const setLockReason = useCallback((reason: string) => {
    setLock({ userId: user?.id, reason });
  }, [user?.id]);
  const saveWarehouse = useMutation({
    mutationFn: ({ warehouseId }: { warehouseId: string; userId: string }) =>
      api<{ preferredWarehouseId?: string }>(WarehouseRoute.Preferred, HttpMethod.Put, { warehouseId }),
    onSuccess: async (res, { userId, warehouseId }) => {
      const targetId = res?.preferredWarehouseId ?? warehouseId;
      await client.cancelQueries({ queryKey: [QueryKey.Auth], exact: true });
      client.setQueryData<AuthStatus>([QueryKey.Auth], current =>
        current?.user?.id === userId
          ? { ...current, user: { ...current.user, preferredWarehouseId: targetId } }
          : current,
      );
      setSelection({ userId, warehouse: targetId });
    },
    onError: error => toast.error(`Không lưu được kho/cửa hàng. ${getErrorMessage(error)}`),
  });
  const setWarehouse = useCallback((value: string) => {
    if (!user || lockReason || saveWarehouse.isPending || value === warehouse || !warehouses.some(w => w.id === value)) return;
    saveWarehouse.mutate({ userId: user.id, warehouseId: value });
  }, [user, lockReason, saveWarehouse, warehouse, warehouses]);
  return (
    <WorkspaceContext.Provider value={{
      warehouse, warehouses, setWarehouse, lockReason,
      setLockReason,
      loading: query.isLoading, saving: saveWarehouse.isPending, error: query.isError, retry: () => { void query.refetch(); },
    }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

/** Keep the header accessible while requiring a working location before opening a page. */
export function WorkspaceBoundary({ children }: { children: ReactNode }) {
  const { warehouse, warehouses, loading, error, retry } = useWorkspace();
  if (loading) return <p className="py-12 text-center text-sm text-muted-foreground">Đang tải kho/cửa hàng…</p>;
  if (error) return <div role="alert" className="py-12 text-center text-sm">
    <p>Không thể tải danh sách kho/cửa hàng.</p>
    <button type="button" onClick={retry} className="mt-3 text-primary underline">Thử lại</button>
  </div>;
  if (warehouses.length > 1 && warehouse === WorkspaceScope.Unselected) {
    return <div className="rounded-xl border bg-card p-8 text-center">
      <h2 className="font-semibold">Chọn kho/cửa hàng làm việc</h2>
      <p className="mt-2 text-sm text-muted-foreground">Vui lòng chọn một kho/cửa hàng trên thanh đầu trang để bắt đầu thao tác.</p>
    </div>;
  }
  return <div key={warehouse}>{children}</div>;
}
export function useWorkspace() {
  const c = useContext(WorkspaceContext);
  if (!c) throw new Error("useWorkspace must be inside WorkspaceProvider");
  return c;
}
