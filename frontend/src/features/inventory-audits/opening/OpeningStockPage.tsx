import { AuditTab } from "@/constants/inventory-audit.constants";
import { AuditScreenLayout } from "../shared/AuditScreenLayout";
import { AuditStockPanel } from "../shared/AuditStockPanel";

export function OpeningStockPage() {
  return (
    <AuditScreenLayout
      screen={AuditTab.Opening}
      description="Tra cứu số lượng và EPC hàng hóa được bàn giao đầu ca."
    >
      {(detail) =>
        detail ? (
          <AuditStockPanel detail={detail} tab={AuditTab.Opening} />
        ) : (
          <AuditStockPanel tab={AuditTab.Opening} />
        )
      }
    </AuditScreenLayout>
  );
}
