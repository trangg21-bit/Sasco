import { useRouterState } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";

/** Observe navigation only; do not subscribe the app shell to every router update. */
export function NavigationLoading() {
  const pending = useRouterState({select: state => state.status === "pending"});
  if (!pending) return null;
  return <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-0 z-[100]">
    <div className="h-1 w-full overflow-hidden bg-blue-100"><div className="h-full w-1/3 rounded-full bg-primary motion-safe:animate-[navigation-progress_1.2s_ease-in-out_infinite]"/></div>
    <div className="absolute right-6 top-4 flex items-center gap-2 rounded-xl border border-primary/15 bg-white px-4 py-2 text-sm font-medium text-primary shadow-lg"><Loader2 className="size-4 motion-safe:animate-spin"/>Đang chuyển màn…</div>
  </div>;
}

export function PagePending() {
  return <div role="status" aria-label="Đang tải màn hình" className="space-y-5 motion-safe:animate-pulse">
    <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 motion-safe:animate-spin"/>Đang tải màn hình…</div>
    <div className="h-8 w-64 rounded-lg bg-slate-200/80"/>
    <div className="rounded-2xl border border-border bg-white/90 p-5"><div className="mb-6 h-10 w-full rounded-xl bg-slate-100"/>{Array.from({length:5},(_,i)=><div key={i} className="mb-4 h-10 rounded-lg bg-slate-100"/>)}</div>
  </div>;
}
