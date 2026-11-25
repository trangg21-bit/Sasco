import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkPassportReader,
  ensurePassportReader,
  PassportReaderConnection,
  PassportServiceStatus,
} from "../features/pos/passport-reader-connection";

const health = (available: boolean, version: string = PassportReaderConnection.Version) =>
  new Response(JSON.stringify({ available, version }));
const signal = () => new AbortController().signal;
afterEach(() => vi.unstubAllGlobals());

describe("Passport reader USB connection", () => {
  it("uses the running reader when it reports a connected USB device", async () => {
    const fetcher = vi.fn().mockResolvedValue(health(true));
    vi.stubGlobal("fetch", fetcher);
    await expect(ensurePassportReader(signal())).resolves.toBeUndefined();
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledWith(
      PassportReaderConnection.BaseUrl + PassportReaderConnection.HealthRoute,
      expect.objectContaining({ credentials: "omit" }),
    );
  });

  it("reports unplugged and connected according to successive health responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(health(false)).mockResolvedValueOnce(health(true)));
    await expect(checkPassportReader(signal())).resolves.toBe(PassportServiceStatus.Disconnected);
    await expect(checkPassportReader(signal())).resolves.toBe(PassportServiceStatus.Connected);
  });

  it("requests an immediate hardware check when the user clicks Connect", async () => {
    const fetcher = vi.fn().mockResolvedValue(health(true));
    vi.stubGlobal("fetch", fetcher);
    await expect(checkPassportReader(signal(), true)).resolves.toBe(PassportServiceStatus.Connected);
    expect(fetcher).toHaveBeenCalledWith(
      PassportReaderConnection.BaseUrl + PassportReaderConnection.ConnectRoute,
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("recognizes a reader package that does not support manual connect yet", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(health(true, "3")));
    await expect(checkPassportReader(signal(), true)).resolves.toBe(PassportServiceStatus.UpdateRequired);
  });

  it("distinguishes an inaccessible service from an older bridge", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(health(true, "2")));
    await expect(checkPassportReader(signal())).resolves.toBe(PassportServiceStatus.Offline);
    await expect(ensurePassportReader(signal())).rejects.toThrow("Cần cập nhật");
  });

  it("propagates cancellation", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(checkPassportReader(controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  });
});
