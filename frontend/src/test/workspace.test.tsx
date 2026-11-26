import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { WorkspaceBoundary, WorkspaceProvider, useWorkspace } from "@/components/app/workspace";
import { WorkspaceSelector } from "@/components/app/WorkspaceSelector";
import { WarehouseRoute, WorkspaceScope } from "@/constants/warehouse.constants";
import * as api from "@/lib/admin-api";

const auth = vi.hoisted(() => ({ user: { id: "u1", warehouseIds: ["w1", "w2"] } }));
vi.mock("@/components/app/AuthProvider", () => ({ useAuth: () => auth }));

const warehouses = [
  { id: "w1", code: "K001", name: "Kho tổng" },
  { id: "w2", code: "T2", name: "Cửa hàng T2" },
];

function Controls() {
  const { warehouse, setWarehouse, setLockReason } = useWorkspace();
  return <>
    <output data-testid="warehouse">{warehouse}</output>
    <button onClick={() => setWarehouse("w1")}>Chọn kho</button>
    <button onClick={() => setWarehouse("w2")}>Chọn T2</button>
    <button onClick={() => setWarehouse("unassigned")}>Chọn ngoài quyền</button>
    <button onClick={() => setLockReason("Đang xử lý đơn")}>Khóa đổi kho</button>
    <button onClick={() => setLockReason("")}>Mở khóa</button>
  </>;
}
function Form() {
  const [value, setValue] = useState("");
  return <input aria-label="Dữ liệu đang nhập" value={value} onChange={event => setValue(event.target.value)} />;
}
function App() {
  return <WorkspaceProvider>
    <WorkspaceSelector />
    <Controls />
    <WorkspaceBoundary><Form /></WorkspaceBoundary>
  </WorkspaceProvider>;
}
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><App /></QueryClientProvider>);
}

beforeEach(() => {
  auth.user = { id: "u1", warehouseIds: ["w1", "w2"] };
  vi.spyOn(api, "api").mockResolvedValue(warehouses);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("requires users with multiple locations to choose before working", async () => {
  mount();
  expect(await screen.findByText("Chọn kho/cửa hàng làm việc")).toBeInTheDocument();
  expect(screen.queryByLabelText("Dữ liệu đang nhập")).not.toBeInTheDocument();
  expect(api.api).toHaveBeenCalledWith(WarehouseRoute.Profile);
  fireEvent.click(screen.getByText("Chọn T2"));
  expect(screen.getByTestId("warehouse")).toHaveTextContent("w2");
  expect(screen.getByLabelText("Dữ liệu đang nhập")).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Kho/cửa hàng làm việc" })).toHaveTextContent("T2 · Cửa hàng T2");
});

it("automatically selects the only assigned location and rejects unauthorized choices", async () => {
  auth.user.warehouseIds = ["w2"];
  mount();
  await screen.findByLabelText("Dữ liệu đang nhập");
  expect(screen.getByTestId("warehouse")).toHaveTextContent("w2");
  expect(screen.getByRole("combobox")).toBeDisabled();
  fireEvent.click(screen.getByText("Chọn ngoài quyền"));
  expect(screen.getByTestId("warehouse")).toHaveTextContent("w2");
});

it("locks location changes during an order and unlocks after saving or finishing", async () => {
  mount();
  await screen.findByText("Chọn kho/cửa hàng làm việc");
  fireEvent.click(screen.getByText("Chọn T2"));
  fireEvent.click(screen.getByText("Khóa đổi kho"));
  expect(screen.getByRole("combobox")).toBeDisabled();
  fireEvent.click(screen.getByText("Chọn kho"));
  expect(screen.getByTestId("warehouse")).toHaveTextContent("w2");
  fireEvent.click(screen.getByText("Mở khóa"));
  fireEvent.click(screen.getByText("Chọn kho"));
  expect(screen.getByTestId("warehouse")).toHaveTextContent("w1");
});

it("does not carry an account's location into another account", async () => {
  const view = mount();
  await screen.findByText("Chọn kho/cửa hàng làm việc");
  fireEvent.click(screen.getByText("Chọn T2"));
  auth.user = { id: "u2", warehouseIds: ["w1", "w2"] };
  view.rerender(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><App /></QueryClientProvider>);
  await screen.findByText("Chọn kho/cửa hàng làm việc");
  expect(screen.getByTestId("warehouse")).toHaveTextContent(WorkspaceScope.Unselected);
});

it("clears unsaved page state when switching locations", async () => {
  mount();
  await screen.findByText("Chọn kho/cửa hàng làm việc");
  fireEvent.click(screen.getByText("Chọn T2"));
  fireEvent.change(screen.getByLabelText("Dữ liệu đang nhập"), { target: { value: "Dữ liệu T2" } });
  fireEvent.click(screen.getByText("Chọn kho"));
  expect(screen.getByLabelText("Dữ liệu đang nhập")).toHaveValue("");
});

it("asks for confirmation when switching locations from the header", async () => {
  mount();
  await screen.findByText("Chọn kho/cửa hàng làm việc");
  fireEvent.click(screen.getByText("Chọn T2"));
  fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: "K001 · Kho tổng" }));
  expect(screen.getByRole("alertdialog")).toHaveTextContent("Đổi kho/cửa hàng làm việc?");
  expect(screen.getByTestId("warehouse")).toHaveTextContent("w2");
  fireEvent.click(screen.getByRole("button", { name: "Hủy" }));
  expect(screen.getByTestId("warehouse")).toHaveTextContent("w2");
  fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: "K001 · Kho tổng" }));
  fireEvent.click(screen.getByRole("button", { name: "Đổi kho/cửa hàng" }));
  expect(screen.getByTestId("warehouse")).toHaveTextContent("w1");
});

it("offers retry when the assigned locations cannot be loaded", async () => {
  vi.mocked(api.api).mockRejectedValueOnce(new Error("offline"));
  mount();
  expect(await screen.findByRole("alert")).toHaveTextContent("Không thể tải danh sách");
  fireEvent.click(screen.getByText("Thử lại"));
  await waitFor(() => expect(screen.getByText("Chọn kho/cửa hàng làm việc")).toBeInTheDocument());
});
