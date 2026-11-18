import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { EpcScanInput } from "@/components/app/EpcScanInput";
import type { CarinaReport } from "@/lib/carina-reader";

const device = vi.hoisted(() => ({ captureEpcs: vi.fn(), release: vi.fn(), connect: vi.fn() }));
vi.mock("@/features/rfid-gate/gate-monitoring-context", () => ({
  useGateMonitoring: () => ({
    connected: true,
    captureEpcs: device.captureEpcs,
    connect: device.connect,
  }),
}));
let receive: (report: CarinaReport) => void;
const report = { raw: ">T1000AABBCCDD", epc: "AABBCCDD", pc: "1000" };
beforeEach(() => {
  vi.clearAllMocks();
  device.captureEpcs.mockImplementation((fn: typeof receive) => {
    receive = fn;
    return device.release;
  });
});

it("automatically consumes the connected reader, deduplicates reads, and releases it on close", async () => {
  const onScan = vi.fn().mockResolvedValue(undefined);
  const view = render(<EpcScanInput autoScan hideControls onScan={onScan} />);
  expect(screen.queryByLabelText("EPC thực tế")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Quét bằng thiết bị" })).not.toBeInTheDocument();
  await act(async () => {
    receive(report);
    receive(report);
  });
  await waitFor(() => expect(onScan).toHaveBeenCalledExactlyOnceWith("AABBCCDD"));
  view.unmount();
  expect(device.release).toHaveBeenCalledOnce();
  expect(device.connect).not.toHaveBeenCalled();
});

it("keeps ownership while loading so reads cannot become gate alarms", async () => {
  const onScan = vi.fn().mockResolvedValue(undefined);
  const view = render(<EpcScanInput autoScan disabled onScan={onScan} />);
  await act(async () => receive(report));
  expect(onScan).not.toHaveBeenCalled();
  view.rerender(<EpcScanInput autoScan hideControls onScan={onScan} />);
  expect(device.captureEpcs).toHaveBeenCalledOnce();
  await act(async () => receive(report));
  await waitFor(() => expect(onScan).toHaveBeenCalledOnce());
});
