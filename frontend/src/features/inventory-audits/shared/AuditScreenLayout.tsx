import type { ReactNode } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Panel } from "@/components/app/PageHeader";
import { SubHeader } from "@/components/common";
import { AppRoute, FilterValue } from "@/lib/admin-api";
import {
  AUDIT_SCREENS,
  type AuditScreen,
  type AuditSearch,
} from "@/constants/inventory-audit.constants";
import type { AuditDetail, AuditOptions } from "@/types/inventory-audit.types";
import { AuditPageBoundary } from "./AuditPageBoundary";
import { AuditScreenEntry } from "./AuditScreenEntry";
import { AuditSessionLayout } from "./AuditSessionLayout";

type Props = {
  screen: AuditScreen;
  description: string;
  children: (detail: AuditDetail | undefined) => ReactNode;
};

/** Shared access, selected-session URL and page chrome; business content belongs to each page. */
export function AuditScreenLayout(props: Props) {
  return (
    <AuditPageBoundary>{(scope) => <ScreenWorkspace {...scope} {...props} />}</AuditPageBoundary>
  );
}

function ScreenWorkspace({
  options,
  warehouse,
  screen,
  description,
  children,
}: Props & { options: AuditOptions; warehouse: string }) {
  const search = useSearch({ strict: false }) as AuditSearch;
  const navigate = useNavigate();
  const definition = AUDIT_SCREENS.find((item) => item.screen === screen)!;
  const selectedWarehouse = options.warehouses.find(
    (w) => w.code === warehouse || w.id === warehouse,
  );
  const chooseSession = (auditId?: string) =>
    void navigate({ to: definition.to, search: { auditId } });
  if (warehouse !== FilterValue.All && !selectedWarehouse)
    return (
      <>
        <SubHeader title={definition.label} description={description} />
        <Panel>
          <p className="p-6 text-sm text-muted-foreground">
            Kho đang chọn không nằm trong danh sách kho được cấp quyền. Chọn “Tất cả kho” hoặc kho
            phù hợp trên thanh trên cùng.
          </p>
        </Panel>
      </>
    );
  if (!search.auditId)
    return (
      <AuditScreenEntry
        title={definition.label}
        description={description}
        warehouseId={selectedWarehouse?.id}
        chooseSession={chooseSession}
      >
        {children(undefined)}
      </AuditScreenEntry>
    );
  return (
    <AuditSessionLayout
      key={search.auditId}
      id={search.auditId}
      title={definition.label}
      warehouseId={selectedWarehouse?.id}
      chooseSession={chooseSession}
      back={() => void navigate({ to: AppRoute.InventoryAuditSessions, search })}
    >
      {children}
    </AuditSessionLayout>
  );
}
