import { AuditTab } from "@/constants/inventory-audit.constants";
import { AuditScreenLayout } from "../shared/AuditScreenLayout";
import { AuditScanPanel } from "./components/AuditScanPanel";
import { ScanEmptyState } from "./components/ScanEmptyState";

export function ScanPage() {
  return (
    <AuditScreenLayout
      screen={AuditTab.Scan}
      description="Quét EPC bằng đầu đọc RFID, ghi nhận và đối chiếu hàng thực tế cuối ca."
    >
      {(detail) =>
        detail ? (
          <AuditScanPanel key={detail.audit.selectedRunId ?? detail.audit.id} detail={detail} />
        ) : (
          <ScanEmptyState />
        )
      }
    </AuditScreenLayout>
  );
}
