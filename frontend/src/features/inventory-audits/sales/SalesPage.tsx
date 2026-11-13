import { AuditTab } from "@/constants/inventory-audit.constants";
import { AuditScreenLayout } from "../shared/AuditScreenLayout";
import { AuditSalesPanel } from "./components/AuditSalesPanel";

export function SalesPage() {
  return (
    <AuditScreenLayout
      screen={AuditTab.Sales}
      description="Tra cứu hàng đã bán thành công trong ca, đơn bán và EPC liên quan."
    >
      {(detail) => (detail ? <AuditSalesPanel detail={detail} /> : <AuditSalesPanel />)}
    </AuditScreenLayout>
  );
}
