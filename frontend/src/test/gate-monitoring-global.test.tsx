import { useState, type ReactNode } from "react";
import { ReadableStream, WritableStream } from "node:stream/web";
import { TextDecoder, TextEncoder } from "node:util";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GateMonitoringProvider } from "@/features/rfid-gate/GateMonitoringProvider";
import { useGateMonitoring } from "@/features/rfid-gate/gate-monitoring-context";
import { api, ApiRoute, RfidGateResolutionStatus, RfidGateStatus } from "@/lib/admin-api";
import { gateAlarm } from "@/lib/gate-alarm";
import { GateStorageKey, gatePreferenceKey } from "@/features/rfid-gate/gate-preferences";

vi.mock("@/components/app/AuthProvider", () => ({ useAuth: () => ({ user: { id: "test-user" }, can: () => true }) }));
vi.mock("@/components/app/workspace", () => ({ useWorkspace: () => ({ warehouse: "wh-1" }) }));
const warehouses = [{ id: "wh-1", name: "Cửa hàng POC", code: "POC" }];
vi.mock("@/hooks/rfid.hooks", () => ({ useMyWarehouses: () => ({ data: warehouses }) }));
vi.mock("@tanstack/react-router", () => ({ Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a> }));
vi.mock("@/lib/admin-api", async (original) => ({ ...await original<typeof import("@/lib/admin-api")>(), api: vi.fn() }));
vi.mock("@/lib/gate-alarm", () => ({ gateAlarm: { start: vi.fn(), stop: vi.fn(), beep: vi.fn(), toggleMute: vi.fn() } }));
vi.mock("@/features/cameras/components/CameraPlaybackModal", () => ({ CameraPlaybackModal: () => null }));

function mockSerialPort(stream: ReadableStream<Uint8Array>) {
  let opened = false;
  const writable = new WritableStream<Uint8Array>();
  return {
    get readable() { return opened ? stream : null; },
    get writable() { return opened ? writable : null; },
    open: vi.fn(async () => { opened = true; }),
    close: vi.fn(async () => { opened = false; }),
    getInfo: () => ({ usbVendorId: 0x067b, usbProductId: 0x2303 }),
  };
}

function GateControls() {
  const monitor = useGateMonitoring();
  return <button onClick={monitor.connect}>{monitor.connected ? "Đã kết nối" : "Kết nối thử"}</button>;
}

function FrameCounts() {
  const monitor=useGateMonitoring();
  return <><GateControls/><output aria-label="Số frame">{monitor.frameCount}</output><output aria-label="Lượt đọc">{monitor.readItems[0]?.readCount ?? 0}</output></>;
}

function CaptureControls({ onEpc }: { onEpc: (epc: string) => void }) {
  const monitor=useGateMonitoring();
  const [release,setRelease]=useState<(() => void)|null>(null);
  return <><GateControls/><button onClick={()=>setRelease(()=>monitor.captureEpcs(report=>onEpc(report.epc)))}>Nhận EPC thử</button><button onClick={()=>{release?.();setRelease(null);}}>Trả về giám sát</button></>;
}

function NavigationHarness() {
  const [otherPage, setOtherPage] = useState(false);
  return <GateMonitoringProvider>
    <button onClick={() => setOtherPage(!otherPage)}>{otherPage ? "Về giám sát" : "Sang nhập kho"}</button>
    {otherPage ? <h1>Phiếu nhập kho</h1> : <FrameCounts />}
  </GateMonitoringProvider>;
}

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
beforeEach(() => { vi.mocked(api).mockReset(); vi.mocked(gateAlarm.start).mockClear(); vi.mocked(gateAlarm.stop).mockClear(); });

it("coalesces UI updates without losing frames or duplicate read counts",async()=>{
  let controller!:ReadableStreamDefaultController<Uint8Array>;
  const stream=new ReadableStream<Uint8Array>({start(c){controller=c;}});
  const port = mockSerialPort(stream);
  const { close } = port;
  vi.stubGlobal("navigator",{serial:{requestPort:vi.fn().mockResolvedValue(port)}});
  vi.stubGlobal("TextDecoder",TextDecoder);vi.stubGlobal("TextEncoder",TextEncoder);
  Object.defineProperty(window,"isSecureContext",{value:true,configurable:true});
  vi.mocked(api).mockResolvedValue({status:"paid",shouldAlarm:false,message:"Đã thanh toán",tag:null,alert:null});
  const view=render(<GateMonitoringProvider><FrameCounts/></GateMonitoringProvider>);
  fireEvent.click(screen.getByText("Kết nối thử"));await screen.findByText("Đã kết nối");
  await act(async()=>controller.enqueue(new TextEncoder().encode(">T3000E280689400005022BDC3494C\r\n".repeat(100))));
  await waitFor(()=>expect(screen.getByLabelText("Số frame")).toHaveTextContent(/^100$/));
  await waitFor(()=>expect(screen.getByLabelText("Lượt đọc")).toHaveTextContent(/^100$/));
  expect(api).toHaveBeenCalledOnce();view.unmount();await waitFor(()=>expect(close).toHaveBeenCalledOnce());
});

it("routes an explicitly captured EPC to receiving and resumes gate checks without reopening the port",async()=>{
  let controller!:ReadableStreamDefaultController<Uint8Array>;
  const stream=new ReadableStream<Uint8Array>({start(c){controller=c;}});
  const port = mockSerialPort(stream);
  const { close } = port;
  const requestPort=vi.fn().mockResolvedValue(port);
  vi.stubGlobal("navigator",{serial:{requestPort}});vi.stubGlobal("TextDecoder",TextDecoder);vi.stubGlobal("TextEncoder",TextEncoder);
  Object.defineProperty(window,"isSecureContext",{value:true,configurable:true});
  vi.mocked(api).mockClear();
  vi.mocked(api).mockResolvedValue({status:"paid",shouldAlarm:false,message:"Đã thanh toán",tag:null,alert:null});
  const received=vi.fn();
  const view=render(<GateMonitoringProvider><CaptureControls onEpc={received}/></GateMonitoringProvider>);
  fireEvent.click(screen.getByText("Kết nối thử"));await screen.findByText("Đã kết nối");
  fireEvent.click(screen.getByText("Nhận EPC thử"));expect(screen.getByText("Đang quét EPC")).toBeInTheDocument();
  await act(async()=>controller.enqueue(new TextEncoder().encode(">T3000E280689400005022BDC3494C\r\n")));
  expect(received).toHaveBeenCalledWith("E280689400005022BDC3494C");expect(api).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Trả về giám sát"));
  await act(async()=>controller.enqueue(new TextEncoder().encode(">T3000E280689400005022BDC3494C\r\n")));
  await waitFor(()=>expect(api).toHaveBeenCalledTimes(1));
  expect(requestPort).toHaveBeenCalledTimes(1);expect(close).not.toHaveBeenCalled();view.unmount();
  await waitFor(()=>expect(close).toHaveBeenCalledTimes(1));
});

it("keeps the serial stream open across pages and shows a dismissible, non-modal alert", async () => {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({ start(value) { controller = value; } });
  const port = mockSerialPort(stream);
  const { close } = port;
  const requestPort = vi.fn().mockResolvedValue(port);
  vi.stubGlobal("navigator", { serial: { requestPort } });
  vi.stubGlobal("TextDecoder", TextDecoder);
  vi.stubGlobal("TextEncoder", TextEncoder);
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
  vi.mocked(api).mockResolvedValue({
    status: "unpaid", shouldAlarm: true, message: "Hàng chưa thanh toán", tag: null,
    alert: { id: "alert-1", epc: "E280689400005022BDC3494C", gateName: "Cổng POC", productName: "Hàng POC", readCount: 1, lastReadAt: new Date().toISOString(), resolutionStatus: "open" },
  });
  const view = render(<NavigationHarness />);
  fireEvent.click(screen.getByText("Kết nối thử"));
  await screen.findByText("Đã kết nối");
  fireEvent.click(screen.getByText("Sang nhập kho"));
  expect(screen.getByText("Phiếu nhập kho")).toBeInTheDocument();
  expect(close).not.toHaveBeenCalled();
  await act(async () => { controller.enqueue(new TextEncoder().encode(">T3000E280689400005022BDC3494C\r\n")); });
  expect(await screen.findByRole("region", { name: "Cảnh báo an ninh cổng ra" })).toBeInTheDocument();
  expect(screen.getByText("Hàng POC")).toBeInTheDocument();
  expect(gateAlarm.start).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Về giám sát" }));
  expect(screen.getByRole("button", { name: "Sang nhập kho" })).toBeInTheDocument();
  expect(requestPort).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Đóng nhắc nhở cảnh báo" }));
  expect(screen.queryByRole("region", { name: "Cảnh báo an ninh cổng ra" })).not.toBeInTheDocument();
  expect(close).not.toHaveBeenCalled();
  await act(async () => { controller.enqueue(new TextEncoder().encode(">T3000E280689400005022BDC3494C\r\n")); });
  await waitFor(() => expect(screen.getByLabelText("Lượt đọc")).toHaveTextContent(/^2$/));
  expect(screen.queryByRole("region", { name: "Cảnh báo an ninh cổng ra" })).not.toBeInTheDocument();
  expect(gateAlarm.start).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Cảnh báo (1)" }));
  expect(screen.getByRole("region", { name: "Cảnh báo an ninh cổng ra" })).toBeInTheDocument();
  expect(api).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Đóng nhắc nhở cảnh báo" }));
  vi.setSystemTime(Date.now() + 31_000);
  try {
    await act(async () => { controller.enqueue(new TextEncoder().encode(">T3000E280689400005022BDC3494C\r\n")); });
    expect(await screen.findByRole("region", { name: "Cảnh báo an ninh cổng ra" })).toBeInTheDocument();
    expect(gateAlarm.start).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
  view.unmount();
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
});

it("restores an authorized device after reload without prompting and remembers an explicit disconnect", async () => {
  const deviceKey = gatePreferenceKey(GateStorageKey.Device, "test-user");
  const configKey = gatePreferenceKey(GateStorageKey.Configuration, "test-user");
  localStorage.setItem(deviceKey, JSON.stringify({ usbVendorId: 0x067b, usbProductId: 0x2303 }));
  localStorage.setItem(configKey, JSON.stringify({ warehouseId: "wh-1", gateName: "Cổng đã lưu" }));
  const stream = new ReadableStream<Uint8Array>();
  const port = mockSerialPort(stream);
  const { close } = port;
  const requestPort = vi.fn();
  const getPorts = vi.fn().mockResolvedValue([port]);
  vi.stubGlobal("navigator", { serial: { requestPort, getPorts } });
  vi.stubGlobal("TextDecoder", TextDecoder);
  vi.stubGlobal("TextEncoder", TextEncoder);
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
  function Status() {
    const monitor = useGateMonitoring();
    return <><span>{monitor.gateName}</span><button onClick={monitor.disconnect}>{monitor.connected ? "Ngắt máy đã lưu" : "Chờ kết nối"}</button></>;
  }
  render(<GateMonitoringProvider><Status /></GateMonitoringProvider>);
  await screen.findByText("Ngắt máy đã lưu");
  expect(screen.getByText("Cổng đã lưu")).toBeInTheDocument();
  expect(requestPort).not.toHaveBeenCalled();
  expect(getPorts).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Ngắt máy đã lưu"));
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  expect(localStorage.getItem(deviceKey)).toBeNull();
});

it("keeps pending alerts visible, updates repeated reads and appends detections while resolving", async () => {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const stream = new ReadableStream<Uint8Array>({ start(value) { controller = value; } });
  const port = mockSerialPort(stream);
  const { close } = port;
  vi.stubGlobal("navigator", { serial: { requestPort: vi.fn().mockResolvedValue(port) } });
  vi.stubGlobal("TextDecoder", TextDecoder); vi.stubGlobal("TextEncoder", TextEncoder);
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
  const epcs = ["E280689400005022BDC3494C", "E280689400005022BDC3494D", "E280689400005022BDC3494E"];
  const makeAlert = (epc: string) => ({ id: epc, epc, warehouseId: "wh-1", gateName: "Cổng chính - Cửa hàng T2", productName: `Hàng ${epc}`, readCount: 1, lastReadAt: new Date().toISOString(), resolutionStatus: RfidGateResolutionStatus.Open });
  const resolvedEpcs = new Set<string>();
  vi.mocked(api).mockImplementation(async (route, _method, body) => {
    if (route === ApiRoute.RfidGateVerify) {
      const epc = (body as { epc: string }).epc;
      const alert = makeAlert(epc);
      if (resolvedEpcs.has(epc)) alert.id = `${epc}-new`;
      return { status: RfidGateStatus.Unpaid, shouldAlarm: true, message: "Hàng chưa thanh toán", tag: null, alert };
    }
    const epc = route.slice(route.lastIndexOf("/") + 1);
    const { resolutionStatus } = body as { resolutionStatus: RfidGateResolutionStatus };
    if (resolutionStatus === RfidGateResolutionStatus.Resolved) resolvedEpcs.add(epc);
    return { ...makeAlert(epc), resolutionStatus };
  });
  const send = async (epc: string) => {
    await act(async () => { controller.enqueue(new TextEncoder().encode(`>T3000${epc}\r\n`)); });
  };
  const view = render(<GateMonitoringProvider><GateControls /></GateMonitoringProvider>);
  fireEvent.click(screen.getByText("Kết nối thử")); await screen.findByText("Đã kết nối");
  await send(epcs[0]!);
  await screen.findByRole("region", { name: "Cảnh báo an ninh cổng ra" });
  await send(epcs[0]!);
  await screen.findByText("2 lượt");
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(vi.mocked(api).mock.calls.filter(([route]) => route === ApiRoute.RfidGateVerify)).toHaveLength(1);
  // Acknowledgment must not reset the local count or dismiss an unresolved warning.
  fireEvent.click(screen.getByRole("button", { name: "Tiếp nhận" }));
  await screen.findByText("Đã tiếp nhận");
  expect(screen.getByText("2 lượt")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Đóng nhắc nhở cảnh báo" }));
  await send(epcs[1]!);
  await screen.findByText(`Hàng ${epcs[1]}`);
  expect(screen.getAllByRole("article")).toHaveLength(2);
  const first = screen.getByText(`Hàng ${epcs[0]}`).closest("article")!;
  fireEvent.click(within(first).getByRole("button", { name: "Xử lý cảnh báo" }));
  await screen.findByRole("dialog", { name: "Xử lý cảnh báo cổng an ninh" });
  await send(epcs[2]!);
  fireEvent.click(screen.getByRole("button", { name: "Xác nhận đóng cảnh báo" }));
  await screen.findByRole("region", { name: "Cảnh báo an ninh cổng ra" });
  expect(gateAlarm.stop).toHaveBeenCalledOnce();
  expect(screen.queryByText(`Hàng ${epcs[0]}`)).not.toBeInTheDocument();
  expect(screen.getAllByRole("article")).toHaveLength(2);
  for (const epc of [epcs[2], epcs[1]]) {
    const article = screen.getByText(`Hàng ${epc}`).closest("article")!;
    fireEvent.click(within(article).getByRole("button", { name: "Xử lý cảnh báo" }));
    fireEvent.click(await screen.findByRole("button", { name: "Xác nhận đóng cảnh báo" }));
    await waitFor(() => expect(screen.queryByText(`Hàng ${epc}`)).not.toBeInTheDocument());
  }
  await waitFor(() => expect(screen.queryByRole("region", { name: "Cảnh báo an ninh cổng ra" })).not.toBeInTheDocument());
  expect(gateAlarm.stop).toHaveBeenCalledTimes(3);
  await send(epcs[0]!);
  expect(await screen.findByText(`Hàng ${epcs[0]}`)).toBeInTheDocument();
  expect(gateAlarm.start).toHaveBeenCalledTimes(4);
  view.unmount();
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
});
