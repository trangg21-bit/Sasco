import { AuditTab } from "@/constants/inventory-audit.constants";
import { AuditScreenLayout } from "../shared/AuditScreenLayout";
import { AuditStockPanel } from "../shared/AuditStockPanel";

export function ExpectedStockPage() {
  return (
    <AuditScreenLayout
      screen={AuditTab.Expected}
      description="Đối chiếu tồn đầu ca và các biến động để xác định tồn dự kiến cuối ca."
    >
      {(detail) =>
        detail ? (
          <AuditStockPanel detail={detail} tab={AuditTab.Expected} />
        ) : (
          <AuditStockPanel tab={AuditTab.Expected} />
        )
      }
    </AuditScreenLayout>
  );
}
