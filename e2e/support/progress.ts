import type { Page } from "@playwright/test";

export const DemoTiming = { ActionDelay: 300, StepPause: 900, CompletionPause: 3_000 } as const;
export const ProgressStatus = { Running: "running", Passed: "passed", Failed: "failed" } as const;
const ProgressKey = {
  Storage: "sasco:e2e-journey-progress",
  Event: "sasco:e2e-journey-step",
  Popup: "sasco-e2e-progress-popup",
} as const;
export interface JourneyProgress {
  step: number;
  total: number;
  title: string;
  status: (typeof ProgressStatus)[keyof typeof ProgressStatus];
}

export async function installProgressPopup(page: Page) {
  await page.addInitScript(
    ({ keys, statuses }) => {
      const render = () => {
        const raw = sessionStorage.getItem(keys.Storage);
        if (!raw) return;
        const progress = JSON.parse(raw) as {
          step: number;
          total: number;
          title: string;
          status: string;
        };
        let popup = document.getElementById(keys.Popup);
        if (!popup) {
          popup = document.createElement("aside");
          popup.id = keys.Popup;
          popup.setAttribute("aria-label", "Tiến trình Playwright");
          popup.setAttribute("aria-live", "polite");
          popup.style.cssText =
            "position:fixed;right:20px;bottom:20px;z-index:2147483647;width:340px;padding:18px 20px;background:#fff;border:1px solid #ccd7ec;border-left:5px solid #294b8d;border-radius:14px;box-shadow:0 8px 32px #162e542b;font:14px/1.5 system-ui,sans-serif;color:#1f2937;pointer-events:none;text-align:left";
          document.body.appendChild(popup);
        }
        popup.replaceChildren();
        const header = document.createElement("div");
        header.textContent = "PLAYWRIGHT · QUẢN TRỊ HUY";
        header.style.cssText =
          "font-size:11px;letter-spacing:.07em;font-weight:700;color:#60708b;margin-bottom:8px";
        const counter = document.createElement("div");
        counter.textContent =
          progress.status === statuses.Passed
            ? "✓ Đã hoàn tất"
            : progress.status === statuses.Failed
              ? "✕ Bước kiểm thử thất bại"
              : `Đang chạy bước ${progress.step}/${progress.total}`;
        counter.style.cssText = "font-size:16px;font-weight:700;color:#294b8d;margin-bottom:5px";
        const title = document.createElement("div");
        title.textContent = progress.title;
        title.style.cssText = "font-size:14px;margin-bottom:12px";
        const track = document.createElement("div");
        track.style.cssText = "height:6px;border-radius:4px;background:#e8edf5;overflow:hidden";
        const bar = document.createElement("div");
        bar.style.cssText = `height:100%;width:${Math.round((progress.step / progress.total) * 100)}%;background:#294b8d;border-radius:4px;transition:width .3s`;
        track.appendChild(bar);
        const note = document.createElement("div");
        note.textContent = "Một case · Một tab · Dữ liệu kiểm thử riêng";
        note.style.cssText = "font-size:11px;color:#60708b;margin-top:9px";
        popup.append(header, counter, title, track, note);
      };
      window.addEventListener(keys.Event, render);
      if (document.readyState === "loading")
        document.addEventListener("DOMContentLoaded", render, { once: true });
      else render();
    },
    { keys: ProgressKey, statuses: ProgressStatus },
  );
}

export async function showProgress(page: Page, progress: JourneyProgress) {
  await page.evaluate(
    ({ key, event, progress }) => {
      sessionStorage.setItem(key, JSON.stringify(progress));
      window.dispatchEvent(new Event(event));
    },
    { key: ProgressKey.Storage, event: ProgressKey.Event, progress },
  );
}
