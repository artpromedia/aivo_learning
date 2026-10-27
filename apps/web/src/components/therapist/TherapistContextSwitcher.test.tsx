/** @vitest-environment jsdom */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TherapistContextSwitcher } from "./TherapistContextSwitcher";

const scope = vi.hoisted(() => ({
  contexts: [{ kind: "district", organizationId: "org-1", label: "District org-1" }],
  activeContextIdx: 0,
  setActiveContextIdx: vi.fn(),
  status: "ready",
  learners: [],
}));

vi.mock("./TherapistScope", () => ({
  useTherapistScope: () => scope,
}));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

describe("TherapistContextSwitcher", () => {
  it("shows the switcher with an explicit empty-workspace state", () => {
    render(<TherapistContextSwitcher />);

    expect(screen.getByRole("button", { name: "District org-1" })).toBeTruthy();
    expect(screen.getByText("emptyWorkspaceTitle")).toBeTruthy();
    expect(screen.getByText("emptyWorkspaceBody")).toBeTruthy();
  });
});
