import { useState, useCallback } from "react";
import { api } from "@/lib/admin-api";
import { PosRoute, PosScanStatus, type SalesOrderView, type ScannedEpcResult } from "@/lib/admin-api";
import { toast } from "sonner";

export function usePosOrder() {
  const [order, setOrder] = useState<SalesOrderView | null>(null);
  const [loading, setLoading] = useState(false);
  const [scanResults, setScanResults] = useState<ScannedEpcResult[]>([]);

  const createOrder = useCallback(async (warehouseId: string, data: Record<string, unknown>) => {
    setLoading(true);
    try {
      const result = await api<SalesOrderView>("/pos/orders", "POST", { warehouseId, ...data });
      setOrder(result);
      setScanResults([]);
      toast.success(`Đã tạo giao dịch mới: ${result.code}`);
      return result;
    } catch (e: any) {
      toast.error(e.message ?? "Không thể tạo giao dịch");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const scanEpcs = useCallback(async (epcs: string[]) => {
    if (!order) return;
    setLoading(true);
    try {
      const results = await api<ScannedEpcResult[]>(`/pos/orders/${order.id}/scan-epcs`, "POST", { epcs });
      setScanResults(prev => [...results, ...prev]);
      const updated = await api<SalesOrderView>(`/pos/orders/${order.id}`);
      setOrder(updated);
      const accepted = results.filter(r => r.status === PosScanStatus.Accepted).length;
      const rejected = results.filter(r => r.status === PosScanStatus.Rejected).length;
      if (accepted > 0) toast.success(`Đã thêm ${accepted} mã RFID vào đơn`);
      if (rejected > 0) toast.warning(`${rejected} mã RFID bị từ chối`);
    } catch (e: any) {
      toast.error(e.message ?? "Lỗi quét EPC");
    } finally {
      setLoading(false);
    }
  }, [order]);

  const editScannedEpc = useCallback(async (oldEpc: string, newEpc: string) => {
    if (!order) return;
    setLoading(true);
    try {
      const results = await api<ScannedEpcResult[]>(`/pos/orders/${order.id}/scan-epcs`, "POST", { epcs: [newEpc] });
      setScanResults(prev => [...results, ...prev.filter(result => result.epc !== oldEpc)]);
      const updated = await api<SalesOrderView>(`/pos/orders/${order.id}`);
      setOrder(updated);
      if (results[0]?.status === PosScanStatus.Accepted) toast.success("Đã cập nhật mã RFID và thêm sản phẩm vào đơn");
      else toast.warning("Đã cập nhật mã RFID. Xem trạng thái sản phẩm trong danh sách.");
    } catch (e: any) {
      toast.error(e.message ?? "Không thể cập nhật mã RFID");
    } finally {
      setLoading(false);
    }
  }, [order]);

  const removeScannedItem = useCallback(async (epc: string, tagId: string | undefined, includedInOrder: boolean) => {
    if (!order) return;
    setLoading(true);
    try {
      if (includedInOrder) {
        if (!tagId) throw new Error("Không tìm thấy mã RFID để xóa khỏi đơn.");
        const itemRoute = PosRoute.RemoveItem
          .replace(":id", order.id)
          .replace(":tagId", tagId);
        const updated = await api<SalesOrderView>(itemRoute, "DELETE");
        setOrder(updated);
      }
      setScanResults(prev => prev.filter(result => result.epc !== epc));
      toast.success("Đã xóa sản phẩm");
    } catch (e: any) {
      toast.error(e.message ?? "Không thể xóa sản phẩm");
    } finally {
      setLoading(false);
    }
  }, [order]);

  const startPayment = useCallback(async (method: "qr" | "card") => {
    if (!order) return null;
    setLoading(true);
    try {
      const result = await api<{ attemptId: string; amount: number; method: string; qrData?: string; paymentUrl?: string; expiresAt?: string }>(
        `/pos/orders/${order.id}/payments`,
        "POST",
        { method },
      );
      const updated = await api<SalesOrderView>(`/pos/orders/${order.id}`);
      setOrder(updated);
      return result;
    } catch (e: any) {
      toast.error(e.message ?? "Không thể khởi tạo thanh toán");
      return null;
    } finally {
      setLoading(false);
    }
  }, [order]);

  const checkEpayPayment = useCallback(async (attemptId: string, silent = false) => {
    if (!order) return null;
    try {
      const result = await api<SalesOrderView>(`/pos/orders/${order.id}/payments/${attemptId}/status`);
      setOrder(result);
      if (result.status === "paid") toast.success("EPAY đã xác nhận thanh toán thành công.");
      return result;
    } catch (e: any) {
      if (!silent) toast.error(e.message ?? "Chưa kiểm tra được trạng thái thanh toán.");
      return null;
    }
  }, [order]);

  const simulatePayment = useCallback(async (attemptId: string, success: boolean, failureReason?: string) => {
    if (!order) return null;
    setLoading(true);
    try {
      const result = await api<SalesOrderView>(
        `/pos/orders/${order.id}/payments/${attemptId}/simulate`,
        "POST",
        { success, failureReason: failureReason ?? null },
      );
      setOrder(result);
      if (success) {
        toast.success("Thanh toán thành công! Tồn kho và mã RFID đã được cập nhật.");
      } else {
        toast.error(`Thanh toán bị từ chối: ${failureReason ?? "Không thành công"}`);
      }
      return result;
    } catch (e: any) {
      toast.error(e.message ?? "Lỗi xử lý thanh toán");
      return null;
    } finally {
      setLoading(false);
    }
  }, [order]);

  const cancelOrder = useCallback(async () => {
    if (!order) return;
    setLoading(true);
    try {
      const result = await api<SalesOrderView>(`/pos/orders/${order.id}/cancel`, "POST");
      setOrder(result);
      toast.info(`Đã hủy giao dịch ${result.code}`);
    } catch (e: any) {
      toast.error(e.message ?? "Không thể hủy đơn hàng");
    } finally {
      setLoading(false);
    }
  }, [order]);

  const resetOrder = useCallback(() => {
    setOrder(null);
    setScanResults([]);
  }, []);

  return {
    order,
    loading,
    scanResults,
    createOrder,
    scanEpcs,
    editScannedEpc,
    removeScannedItem,
    startPayment,
    checkEpayPayment,
    simulatePayment,
    cancelOrder,
    resetOrder,
  };
}

