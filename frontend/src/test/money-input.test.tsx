import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { formatMoneyDigits, MoneyInput } from "@/components/common";
import { FormDialog } from "@/components/common";

function Harness({
  initial = null,
  max,
  onValue,
}: {
  initial?: number | null;
  max?: number;
  onValue?: (v: number | null) => void;
}) {
  const [value, setValue] = useState<number | null>(initial);
  return (
    <MoneyInput
      value={value}
      max={max}
      placeholder="Giá"
      onChange={(v) => {
        setValue(v);
        onValue?.(v);
      }}
    />
  );
}

describe("MoneyInput", () => {
  it("groups thousands with dots as you type and reports an integer", () => {
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);
    const input = screen.getByPlaceholderText("Giá") as HTMLInputElement;

    fireEvent.change(input, { target: { value: "1000000" } });

    expect(input.value).toBe("1.000.000");
    expect(onValue).toHaveBeenLastCalledWith(1000000);
    expect(screen.getByText("₫")).toBeInTheDocument();
  });

  it("keeps digits only (paste with letters, separators, leading zeros) and clears to null", () => {
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);
    const input = screen.getByPlaceholderText("Giá") as HTMLInputElement;

    fireEvent.change(input, { target: { value: "00a12.5,0b" } });
    expect(input.value).toBe("1.250");
    expect(onValue).toHaveBeenLastCalledWith(1250);

    fireEvent.change(input, { target: { value: "" } });
    expect(input.value).toBe("");
    expect(onValue).toHaveBeenLastCalledWith(null);
  });

  it("refuses more digits than the maximum value has", () => {
    render(<Harness initial={999} max={999} />);
    const input = screen.getByPlaceholderText("Giá") as HTMLInputElement;

    fireEvent.change(input, { target: { value: "9.9991" } });

    expect(input.value).toBe("999");
  });

  it("formats existing values and is used by the form engine for type money", () => {
    expect(formatMoneyDigits("1234567890")).toBe("1.234.567.890");
    expect(formatMoneyDigits("999")).toBe("999");
    render(
      <FormDialog
        open
        onOpenChange={() => {}}
        onSubmit={() => {}}
        config={{
          title: "Thử",
          fields: [
            {
              key: "price",
              type: "money",
              label: "Giá",
              placeholder: "Nhập giá",
              defaultValue: 22000,
            },
          ],
        }}
      />,
    );
    expect((screen.getByPlaceholderText("Nhập giá") as HTMLInputElement).value).toBe("22.000");
  });
});
