// @vitest-environment jsdom
/**
 * W4 §6.1 — the chooser renders ONLY real entry paths: blank authoring (the
 * real create wizard), import (learner-scoped link into the real ingestion
 * flow), and from-recommendation (the real inbox route). No fabricated
 * "continue a saved draft" / "create from evidence" cards.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const listAuthorableLearners = vi.fn();

vi.mock("@/lib/api", () => ({
  listAuthorableLearners: (...a: unknown[]) => listAuthorableLearners(...a),
  listIepPeople: () => Promise.resolve({ status: "success", data: [] }),
  createIepDraft: () => Promise.resolve({ status: "error", error: { code: "TEST", message: "not under test" } }),
}));

import { StaffIepChooser } from "./StaffIepChooser";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  listAuthorableLearners.mockResolvedValue({
    status: "success",
    data: [{ id: "l1", name: "Jordan Mills", grade: "Grade 4", avatarColor: "var(--role-learner-avatar-bg)", initials: "JM", hasIep: false, hasActive: false, hasDraft: false }],
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

async function renderChooser() {
  await act(async () => {
    root.render(<StaffIepChooser />);
  });
}

describe("StaffIepChooser", () => {
  it("renders exactly the four real entry paths and nothing invented", async () => {
    await renderChooser();
    const entries = Array.from(container.querySelectorAll("[data-chooser-entry]"));
    expect(entries.map((e) => e.getAttribute("data-chooser-entry")).sort()).toEqual(["blank", "family-requests", "import", "recommendation"]);
    // The from-recommendation entry is a real link to the real inbox route.
    const rec = container.querySelector('[data-chooser-entry="recommendation"]');
    expect(rec?.getAttribute("href")).toBe("/iep/recommendations");
    // No prototype-only paths that have no backing flow.
    expect(container.textContent).not.toContain("Continue a saved draft");
    expect(container.textContent).not.toContain("Create from collected evidence");
  });

  it("import entry expands the real roster and links into the real ingestion flow per learner", async () => {
    await renderChooser();
    const importCard = container.querySelector('[data-chooser-entry="import"]') as HTMLButtonElement;
    await act(async () => {
      importCard.click();
    });
    expect(listAuthorableLearners).toHaveBeenCalled();
    const link = Array.from(container.querySelectorAll("a")).find((a) => a.getAttribute("href")?.includes("/ingestion"));
    expect(link?.getAttribute("href")).toBe("/learners/l1/iep/ingestion");
    expect(container.textContent).toContain("Jordan Mills");
  });

  it("renders exactly the narrowed canonical caseload the roster route returns", async () => {
    listAuthorableLearners.mockResolvedValue({
      status: "success",
      data: [{ id: "l2", name: "Casey Ortiz", grade: "Grade 5", avatarColor: "var(--role-learner-avatar-bg)", initials: "CO", hasIep: true, hasActive: false, hasDraft: true }],
    });
    await renderChooser();
    await act(async () => {
      (container.querySelector('[data-chooser-entry="import"]') as HTMLButtonElement).click();
    });
    const links = Array.from(container.querySelectorAll("a")).filter((a) => a.getAttribute("href")?.includes("/ingestion"));
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/learners/l2/iep/ingestion"]);
    expect(container.textContent).not.toContain("Jordan Mills");
  });

  it("an empty caseload renders the honest empty state, not an error", async () => {
    listAuthorableLearners.mockResolvedValue({ status: "success", data: [] });
    await renderChooser();
    await act(async () => {
      (container.querySelector('[data-chooser-entry="import"]') as HTMLButtonElement).click();
    });
    expect(container.textContent).toContain("No learners are available for IEP authoring on your caseload.");
    expect(Array.from(container.querySelectorAll("a")).some((a) => a.getAttribute("href")?.includes("/ingestion"))).toBe(false);
  });
});
