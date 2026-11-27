import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "./AuthProvider";
import { api, getErrorMessage, HttpMethod, QueryKey, type AuthStatus } from "@/lib/admin-api";
import {
  WarehouseQueryKey,
  WarehouseRoute,
  WorkspaceScope,
  WorkspaceStorageKey,
} from "@/constants/warehouse.constants";
import type { AssignedWarehouse } from "@/types/warehouse.types";

type StoredWorkspace = { userId: string; warehouseId: string };

function parseStoredWorkspace(raw: string | null, userId?: string): string | null {
  if (!userId || !raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredWorkspace>;
    return parsed.userId === userId && typeof parsed.warehouseId === "string"
      ? parsed.warehouseId
      : null;
  } catch {
    return null;
  }
}

function readStoredWorkspace(userId?: string): string | null {
  if (!userId || typeof window === "undefined") return null;
  try {
    return parseStoredWorkspace(window.localStorage.getItem(WorkspaceStorageKey.Selected), userId);
  } catch {
    return null;
  }
}

function writeStoredWorkspace(userId: string, warehouseId: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      WorkspaceStorageKey.Selected,
      JSON.stringify({ userId, warehouseId } satisfies StoredWorkspace),
    );
  } catch {
    // ignore storage quota errors
  }
}

export function clearSessionWorkspace() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(WorkspaceStorageKey.Selected);
    window.sessionStorage.removeItem(WorkspaceStorageKey.Session);
  } catch {
    // ignore
  }
}

type Ctx = {
  warehouse: string;
  currentWarehouse: AssignedWarehouse | null;
  warehouses: AssignedWarehouse[];
  entered: boolean;
  enterWorkspace: (w: string) => void;
  leaveWorkspace: () => void;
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
  const [enteredState, setEnteredState] = useState<{ userId: string | undefined; warehouseId: string | null }>(() => ({
    userId: user?.id,
    warehouseId: readStoredWorkspace(user?.id),
  }));
  const [lock, setLock] = useState({ userId: user?.id, reason: "" });
  const query = useQuery({
    queryKey: [WarehouseQueryKey.Assigned, WarehouseRoute.Profile, user?.id],
    queryFn: () => api<AssignedWarehouse[]>(WarehouseRoute.Profile),
    enabled: !!user,
  });
  const warehouses = useMemo(() => (query.data ?? []).filter(w => user?.warehouseIds.includes(w.id)), [query.data, user?.warehouseIds]);
  const sessionWarehouseId = enteredState.userId === user?.id
    ? enteredState.warehouseId
    : readStoredWorkspace(user?.id);
  const entered = !!user && !!sessionWarehouseId && warehouses.some(w => w.id === sessionWarehouseId);

  const selectedId = selection.userId === user?.id && warehouses.some(w => w.id === selection.warehouse)
    ? selection.warehouse
    : entered
      ? sessionWarehouseId
      : user?.preferredWarehouseId;
  const currentWarehouse: AssignedWarehouse | null =
    warehouses.find(w => w.id === selectedId)
    ?? (warehouses.length === 1 ? (warehouses[0] ?? null) : null);
  const warehouse = currentWarehouse?.id ?? WorkspaceScope.Unselected;
  const lockReason = lock.userId === user?.id ? lock.reason : "";
  useEffect(() => {
    if (!user || typeof window === "undefined") return;
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea !== window.localStorage || event.key !== WorkspaceStorageKey.Selected) {
        return;
      }
      if (lockReason) return;
      const nextWarehouseId = parseStoredWorkspace(event.newValue, user.id);
      setEnteredState({ userId: user.id, warehouseId: nextWarehouseId });
      if (nextWarehouseId) {
        setSelection({ userId: user.id, warehouse: nextWarehouseId });
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [user, lockReason]);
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
      writeStoredWorkspace(userId, targetId);
      setEnteredState({ userId, warehouseId: targetId });
    },
    onError: error => toast.error(`Không lưu được kho/cửa hàng. ${getErrorMessage(error)}`),
  });
  const enterWorkspace = useCallback((value: string) => {
    if (!user || saveWarehouse.isPending || !warehouses.some(w => w.id === value)) return;
    writeStoredWorkspace(user.id, value);
    setEnteredState({ userId: user.id, warehouseId: value });
    setSelection({ userId: user.id, warehouse: value });
    if (value !== user.preferredWarehouseId) {
      saveWarehouse.mutate({ userId: user.id, warehouseId: value });
    }
  }, [user, saveWarehouse, warehouses]);
  const leaveWorkspace = useCallback(() => {
    if (lockReason) {
      toast.error(lockReason);
      return;
    }
    clearSessionWorkspace();
    setEnteredState({ userId: user?.id, warehouseId: null });
  }, [lockReason, user?.id]);
  const setWarehouse = useCallback((value: string) => {
    if (!user || lockReason || saveWarehouse.isPending || value === warehouse || !warehouses.some(w => w.id === value)) return;
    saveWarehouse.mutate({ userId: user.id, warehouseId: value });
  }, [user, lockReason, saveWarehouse, warehouse, warehouses]);
  return (
    <WorkspaceContext.Provider value={{
      warehouse, currentWarehouse, warehouses, entered, enterWorkspace, leaveWorkspace, setWarehouse, lockReason,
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
