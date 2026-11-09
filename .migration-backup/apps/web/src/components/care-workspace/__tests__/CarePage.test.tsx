// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CarePage, CarePageHeader, CareState } from "../CarePage";

describe("CarePage", () => {
  it("renders a page heading, back link, state role, and retry action", () => {
    const onRetry = vi.fn();
    render(
      <CarePage>
        <CarePageHeader
          title="Access"
          description="Manage shared care access."
          back={{ href: "/caregiver", label: "Back to caregiver" }}
        />
        <CareState
          kind="unavailable"
          title="Access is unavailable"
          body="Try again in a moment."
          onRetry={onRetry}
          retryLabel="Try again"
        />
        <CareState kind="empty" title="Nothing here yet" />
      </CarePage>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "Access" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to caregiver" })).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.getByText("Nothing here yet")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
