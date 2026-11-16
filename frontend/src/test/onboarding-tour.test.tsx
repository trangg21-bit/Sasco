import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  TOUR_ATTRIBUTE,
  TOUR_CLOSE_DELAY_MS,
  TourPlacement,
  TourTarget,
  TOUR_STEPS,
} from "@/constants/onboarding.constants";
import { OnboardingTour } from "@/features/onboarding/OnboardingTour";
import { hasSeenTour, markTourSeen } from "@/features/onboarding/onboarding-storage";
import { placeCard } from "@/features/onboarding/tour-geometry";

const steps = TOUR_STEPS.slice(0, 3);

describe("OnboardingTour", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("moves forward and back, and finishes on the last step", () => {
    const onClose = vi.fn();
    render(<OnboardingTour steps={steps} onClose={onClose} />);

    expect(screen.getByRole("dialog", { name: steps[0]!.title })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Quay lại/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Bắt đầu/ }));
    expect(screen.getByRole("dialog", { name: steps[1]!.title })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Quay lại/ }));
    expect(screen.getByRole("dialog", { name: steps[0]!.title })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "ArrowRight" });
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(screen.getByRole("dialog", { name: steps[2]!.title })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Hoàn tất/ }));
    expect(onClose).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(TOUR_CLOSE_DELAY_MS));
    expect(onClose).toHaveBeenCalledWith(true);
  });

  it("reports a skip with Escape", () => {
    const onClose = vi.fn();
    render(<OnboardingTour steps={steps} onClose={onClose} />);

    fireEvent.keyDown(document, { key: "Escape" });
    act(() => void vi.advanceTimersByTime(TOUR_CLOSE_DELAY_MS));

    expect(onClose).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledWith(false);
  });
});

describe("placeCard", () => {
  const viewport = { width: 1280, height: 800 };
  const card = { width: 340, height: 200 };

  it("puts the card to the right of a sidebar target with the arrow pointing at it", () => {
    const placed = placeCard(
      { top: 300, left: 8, width: 240, height: 100 },
      TourPlacement.Right,
      card,
      viewport,
    );
    expect(placed.left).toBe(8 + 240 + 16);
    expect(placed.arrow?.side).toBe("left");
    expect(placed.top).toBe(350 - card.height / 2);
  });

  it("keeps the card inside the viewport for targets near the bottom", () => {
    const placed = placeCard(
      { top: 760, left: 8, width: 240, height: 40 },
      TourPlacement.Right,
      card,
      viewport,
    );
    expect(placed.top + card.height).toBeLessThanOrEqual(viewport.height - 16);
  });

  it("places header targets below and clamps horizontally", () => {
    const placed = placeCard(
      { top: 8, left: 1200, width: 60, height: 48 },
      TourPlacement.Bottom,
      card,
      viewport,
    );
    expect(placed.arrow?.side).toBe("top");
    expect(placed.left + card.width).toBeLessThanOrEqual(viewport.width - 16);
  });

  it("centers the card when there is no target", () => {
    const placed = placeCard(null, TourPlacement.Center, card, viewport);
    expect(placed).toEqual({ top: 300, left: 470, arrow: null });
  });
});

describe("tour targets and storage", () => {
  it("has one unique step per target and a leading welcome step", () => {
    const targets = TOUR_STEPS.filter((s) => s.target).map((s) => s.target);
    expect(new Set(targets).size).toBe(targets.length);
    expect(TOUR_STEPS[0]!.target).toBeUndefined();
    expect(Object.values(TourTarget).every((t) => targets.includes(t))).toBe(true);
    expect(TOUR_ATTRIBUTE).toBe("data-tour");
  });

  it("remembers the tour per user", () => {
    window.localStorage.clear();
    expect(hasSeenTour("u1")).toBe(false);
    markTourSeen("u1");
    expect(hasSeenTour("u1")).toBe(true);
    expect(hasSeenTour("u2")).toBe(false);
  });
});
