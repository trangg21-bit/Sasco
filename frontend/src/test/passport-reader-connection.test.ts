import { afterEach, describe, expect, it, vi } from "vitest";
import { ensurePassportReader } from "../features/pos/passport-reader-connection";

const healthy = () => new Response(JSON.stringify({ available: true, version: "2" }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
describe("Passport reader automatic startup", () => {
  it("reuses the running reader without opening another application", async () => {
    const fetcher = vi.fn().mockImplementation(async () => healthy());
    vi.stubGlobal("fetch", fetcher);
    const launch = vi.fn();
    await ensurePassportReader(new AbortController().signal, launch);
    expect(launch).not.toHaveBeenCalled();
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it("launches once and waits until the local reader responds", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockRejectedValueOnce(new TypeError("offline"))
        .mockImplementation(async () => healthy()),
    );
    const launch = vi.fn();
    await ensurePassportReader(new AbortController().signal, launch);
    expect(launch).toHaveBeenCalledOnce();
  });
  it("cancels polling when the user closes the dialog", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    const controller = new AbortController();
    await expect(
      ensurePassportReader(controller.signal, () => controller.abort()),
    ).rejects.toBeDefined();
  });
  it("reports an old bridge rather than silently using the slow version", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ available: true }))),
    );
    const launch = vi.fn();
    await expect(ensurePassportReader(new AbortController().signal, launch)).rejects.toThrow(
      "phiên bản cũ",
    );
    expect(launch).not.toHaveBeenCalled();
  });
  it("reports a blocked external application launch", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await expect(
      ensurePassportReader(new AbortController().signal, () => {
        throw new Error("blocked");
      }),
    ).rejects.toThrow("cho phép trình duyệt");
  });
  it("times out instead of polling indefinitely when the helper is not installed", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    const launch = vi.fn();
    const outcome = expect(
      ensurePassportReader(new AbortController().signal, launch),
    ).rejects.toThrow("thiết lập");
    await vi.advanceTimersByTimeAsync(13000);
    await outcome;
    expect(launch).toHaveBeenCalledOnce();
  });
});
