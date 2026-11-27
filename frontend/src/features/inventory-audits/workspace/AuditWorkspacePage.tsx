import { useNavigate, useSearch } from "@tanstack/react-router";
import { Boxes, ClipboardCheck, ScanLine, ShoppingBag, TriangleAlert } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AUDIT_WORKSPACE_TABS,
  AuditBucket,
  AuditTab,
  type AuditSearch,
  type AuditWorkspaceTab,
} from "@/constants/inventory-audit.constants";
import { AppRoute } from "@/lib/admin-api";
import { cn } from "@/lib/utils";
import type { AuditDetail } from "@/types/inventory-audit.types";
import { AuditDifferencesPanel } from "../differences/components/AuditDifferencesPanel";
import { DifferencesEmptyState } from "../differences/components/DifferencesEmptyState";
import { AuditSalesPanel } from "../sales/components/AuditSalesPanel";
import { AuditScanPanel } from "../scan/components/AuditScanPanel";
import { ScanEmptyState } from "../scan/components/ScanEmptyState";
import { AuditScreenLayout } from "../shared/AuditScreenLayout";
import { AuditStockPanel } from "../shared/AuditStockPanel";
import { WorkspaceTabSummary } from "./WorkspaceTabSummary";

const tabIcons = {
  [AuditTab.Opening]: Boxes,
  [AuditTab.Sales]: ShoppingBag,
  [AuditTab.Expected]: ClipboardCheck,
  [AuditTab.Scan]: ScanLine,
  [AuditTab.Differences]: TriangleAlert,
} as const;

export function AuditWorkspacePage() {
  const search = useSearch({ strict: false }) as AuditSearch;
  const navigate = useNavigate();
  const activeTab: AuditWorkspaceTab = search.tab ?? AuditTab.Opening;

  const setTab = (next: string) => {
    const tab = next as AuditWorkspaceTab;
    void navigate({
      to: AppRoute.InventoryAuditWorkspace,
      search: { ...search, tab },
    });
  };

  return (
    <AuditScreenLayout
      screen={AuditTab.Workspace}
      hideSummary
      description="Theo dõi tồn đầu ca, hàng bán trong ca, tồn dự kiến, quét tồn thực tế và xử lý sai lệch theo ca."
    >
      {(detail) => <WorkspaceTabs detail={detail} activeTab={activeTab} onTabChange={setTab} />}
    </AuditScreenLayout>
  );
}

function WorkspaceTabs({
  detail,
  activeTab,
  onTabChange,
}: {
  detail: AuditDetail | undefined;
  activeTab: AuditWorkspaceTab;
  onTabChange: (tab: string) => void;
}) {
  const saleCount = detail
    ? (detail.salesSummary?.itemCount ??
      detail.movements
        .filter((m) => m.bucket === AuditBucket.Sale)
        .reduce((sum, m) => sum + Math.abs(m.quantityChange), 0))
    : 0;
  const run = detail?.audit.selectedRunId
    ? detail.reads.filter((r) => r.runId === detail.audit.selectedRunId)
    : (detail?.reads ?? []);
  const scanCount = run.length;
  const diffCount = detail?.audit.selectedRunId
    ? detail.differences.filter((d) => d.runId === detail.audit.selectedRunId).length
    : (detail?.differences.length ?? 0);

  const badgeOf = (tab: AuditWorkspaceTab) => {
    if (!detail) return null;
    if (tab === AuditTab.Sales && saleCount > 0) return saleCount;
    if (tab === AuditTab.Scan && scanCount > 0) return scanCount;
    if (tab === AuditTab.Differences && diffCount > 0) return diffCount;
    return null;
  };

  return (
    <Tabs value={activeTab} onValueChange={onTabChange}>
      <div className="mb-4 overflow-x-auto rounded-2xl border border-border/80 bg-card p-1.5 shadow-2xs">
        <TabsList className="flex h-auto w-full flex-nowrap justify-start gap-1 bg-transparent p-0 sm:grid sm:grid-cols-5">
          {AUDIT_WORKSPACE_TABS.map(({ tab, label }) => {
            const Icon = tabIcons[tab];
            const count = badgeOf(tab);
            return (
              <TabsTrigger
                key={tab}
                value={tab}
                className="flex h-9 shrink-0 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-xs sm:text-[13px]"
              >
                <Icon className="size-4 shrink-0" />
                <span className="truncate">{label}</span>
                {count !== null && (
                  <span
                    className={cn(
                      "num rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none",
                      activeTab === tab
                        ? "bg-white/20 text-white"
                        : tab === AuditTab.Differences
                          ? "bg-warning-soft text-warning"
                          : "bg-muted text-muted-foreground",
                    )}
                  >
                    {count.toLocaleString("vi-VN")}
                  </span>
                )}
              </TabsTrigger>
            );
          })}
        </TabsList>
      </div>

      <WorkspaceTabSummary tab={activeTab} detail={detail} />

      <TabsContent value={AuditTab.Opening} className="mt-0">
        {detail ? (
          <AuditStockPanel detail={detail} tab={AuditTab.Opening} />
        ) : (
          <AuditStockPanel tab={AuditTab.Opening} />
        )}
      </TabsContent>

      <TabsContent value={AuditTab.Sales} className="mt-0">
        {detail ? <AuditSalesPanel detail={detail} /> : <AuditSalesPanel />}
      </TabsContent>

      <TabsContent value={AuditTab.Expected} className="mt-0">
        {detail ? (
          <AuditStockPanel detail={detail} tab={AuditTab.Expected} />
        ) : (
          <AuditStockPanel tab={AuditTab.Expected} />
        )}
      </TabsContent>

      <TabsContent value={AuditTab.Scan} className="mt-0">
        {detail ? (
          <AuditScanPanel key={detail.audit.selectedRunId ?? detail.audit.id} detail={detail} />
        ) : (
          <ScanEmptyState />
        )}
      </TabsContent>

      <TabsContent value={AuditTab.Differences} className="mt-0">
        {detail ? <AuditDifferencesPanel detail={detail} /> : <DifferencesEmptyState />}
      </TabsContent>
    </Tabs>
  );
}

