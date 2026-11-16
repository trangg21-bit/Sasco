import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ScrollArea } from "@/components/common";

describe("ScrollArea", () => {
  it("renders its content inside a scrollable viewport", () => {
    render(
      <ScrollArea className="max-h-40" orientation="both" data-testid="area">
        <p>Nội dung dài</p>
      </ScrollArea>,
    );

    expect(screen.getByText("Nội dung dài")).toBeInTheDocument();
    expect(screen.getByTestId("area").querySelector("[data-radix-scroll-area-viewport]")).not.toBeNull();
  });
});
