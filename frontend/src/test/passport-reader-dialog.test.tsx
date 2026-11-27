import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PassportReaderDialog } from "../features/pos/components/PassportReaderDialog";
import { scanPassport } from "../features/pos/passport-reader";
vi.mock("../features/pos/passport-reader", () => ({ scanPassport: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
describe("Passport dialog", () => {
  it("requires a real scan and operator confirmation before applying fields", async () => {
    const result = { passengerName: "TEST PASSENGER", passportNumber: "TEST123", passportExpiry: "2030-01-01", dateOfBirth: "1990-01-01", nationality: "Việt Nam", isExpired: false };
    vi.mocked(scanPassport).mockResolvedValue(result);
    const onApply = vi.fn(), onClose = vi.fn();
    render(<PassportReaderDialog open onApply={onApply} onClose={onClose} />);
    expect(screen.getByRole("button", { name: /Điền vào đơn hàng/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("heading", { name: "Quét hộ chiếu" }));
    expect(onApply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Quét hộ chiếu" }));
    await screen.findByText(result.passportNumber);
    expect(onApply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Điền vào đơn hàng/ }));
    expect(onApply).toHaveBeenCalledWith(result);
    expect(onClose).toHaveBeenCalledOnce();
  });
  it("reports a device error and keeps apply disabled", async () => {
    vi.mocked(scanPassport).mockRejectedValue(new Error("Thiết bị không kết nối"));
    render(<PassportReaderDialog open onApply={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Quét hộ chiếu" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Thiết bị không kết nối");
    expect(screen.getByRole("button", { name: /Điền vào đơn hàng/ })).toBeDisabled();
  });
  it("cancels the USB scan when the operator closes the dialog", async () => {
    vi.mocked(scanPassport).mockImplementation(() => new Promise(() => {}));
    render(<PassportReaderDialog open onApply={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Quét hộ chiếu" }));
    await waitFor(() => expect(scanPassport).toHaveBeenCalledOnce());
    const signal = vi.mocked(scanPassport).mock.calls[0]![0];
    fireEvent.click(screen.getByRole("button", { name: "Đóng / Nhập tay" }));
    expect(signal.aborted).toBe(true);
  });
});
