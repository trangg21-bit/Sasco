import { Fragment, type ReactNode } from "react";
import { Panel } from "@/components/app/PageHeader";
import { useAuth } from "@/components/app/AuthProvider";
import { useWorkspace } from "@/components/app/workspace";
import { Button } from "@/components/ui/button";
import { getErrorMessage, Permission } from "@/lib/admin-api";
import { useAuditOptions } from "@/hooks/inventory-audit.hooks";
import type { AuditOptions } from "@/types/inventory-audit.types";

export function AuditPageBoundary({
  children,
}: {
  children: (scope: { options: AuditOptions; warehouse: string }) => ReactNode;
}) {
  const auth = useAuth();
  const { warehouse } = useWorkspace();
  const options = useAuditOptions(auth.can(Permission.AuditsRead));
  if (!auth.can(Permission.AuditsRead))
    return (
      <Panel>
        <p className="px-5 py-12 text-center text-sm text-muted-foreground">
          Bạn chưa được cấp quyền xem kiểm kê.
        </p>
      </Panel>
    );
  if (options.isPending)
    return <p className="p-8 text-sm text-muted-foreground">Đang tải thông tin kiểm kê…</p>;
  if (options.isError)
    return (
      <Panel>
        <div role="alert" className="space-y-3 p-5">
          <p>{getErrorMessage(options.error)}</p>
          <Button variant="outline" onClick={() => void options.refetch()}>
            Thử lại
          </Button>
        </div>
      </Panel>
    );
  return <Fragment key={warehouse}>{children({ options: options.data, warehouse })}</Fragment>;
}
