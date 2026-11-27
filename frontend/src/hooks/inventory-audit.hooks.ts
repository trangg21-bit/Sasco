import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useApiMutation } from "@/hooks/use-api-mutation";
import { AuditQuery } from "@/constants/inventory-audit.constants";
import { inventoryAuditService } from "@/services/inventory-audit.service";

export function useAuditOptions(enabled: boolean) {
  return useQuery({
    queryKey: [AuditQuery.Root, AuditQuery.Options],
    queryFn: inventoryAuditService.options,
    enabled,
  });
}
export function useAuditDetail(id: string) {
  return useQuery({
    queryKey: [AuditQuery.Root, AuditQuery.Detail, id],
    queryFn: () => inventoryAuditService.detail(id),
    enabled: !!id,
  });
}
export function useAuditMutation(onDone?: () => void) {
  const client = useQueryClient();
  return useApiMutation({
    mutationFn: (task: { run: () => Promise<unknown>; message: string; done?: () => void }) =>
      task.run(),
    success: (_, task) => task.message,
    onSuccess: (_, task) => {
      void client.invalidateQueries({ queryKey: [AuditQuery.Root] });
      task.done?.();
      onDone?.();
    },
  });
}
