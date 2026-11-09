// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import * as React from "react";
import { act } from "react";
import { renderWithIntl } from "@/test/render-with-intl";
import * as api from "@/lib/api/brain-lens";
import { RoleLensHeader, FieldCapabilityTable, NotSharedDialog, AccessEndedGate } from "./RoleLens";

const LENS: api.BrainLens = {
  role: "caregiver",
  relationshipId: "g-1",
  scope: {
    domains: ["math"],
    fields: [
      { id: "domains.math.estimate", label: "Domain estimate", capability: "view" },
      { id: "corrections.submit", label: "Correction requests", capability: "request" },
    ],
  },
  hiddenCount: 7,
  provenance: { policy: "default", grantId: "g-1", grantedAt: "2026-01-01" },
};

const flush = () => act(async () => Promise.resolve());

describe("RoleLensHeader", () => {
  beforeEach(() => vi.restoreAllMocks());
  it("renders the role badge + capability summary + provenance", async () => {
    vi.spyOn(api, "getBrainLens").mockResolvedValue({ status: "success", data: LENS });
    const r = await renderWithIntl(<RoleLensHeader learnerId="l-1" />);
    await flush();
    expect(r.container.querySelector("[data-testid='role-lens-header']")).toBeTruthy();
    expect(r.container.textContent).toMatch(/Caregiver/);
    r.unmount();
  });
  it("renders nothing when the lens is unavailable", async () => {
    vi.spyOn(api, "getBrainLens").mockResolvedValue({ status: "error", error: { code: "X", message: "x", ref: "t" } } as never);
    const r = await renderWithIntl(<RoleLensHeader learnerId="l-1" />);
    await flush();
    expect(r.container.querySelector("[data-testid='role-lens-header']")).toBeNull();
    r.unmount();
  });
});

describe("FieldCapabilityTable", () => {
  beforeEach(() => vi.restoreAllMocks());
  it("lists visible fields and counts hidden ones — never names them", async () => {
    vi.spyOn(api, "getBrainLens").mockResolvedValue({ status: "success", data: LENS });
    const r = await renderWithIntl(<FieldCapabilityTable learnerId="l-1" />);
    await flush();
    expect(r.container.textContent).toContain("Domain estimate");
    expect(r.container.textContent).toMatch(/7 field/);
    r.unmount();
  });
});

describe("NotSharedDialog", () => {
  it("names what IS visible instead of the denied field", async () => {
    const r = await renderWithIntl(
      <NotSharedDialog fieldLabel="therapy notes" ownerLabel="the parent" visibleLabels={["Domain estimate"]} onClose={() => {}} />,
    );
    expect(r.container.querySelector("[data-testid='not-shared-dialog']")).toBeTruthy();
    expect(r.container.textContent).toContain("Domain estimate");
    r.unmount();
  });
  it("closes on OK", async () => {
    const onClose = vi.fn();
    const r = await renderWithIntl(<NotSharedDialog fieldLabel="x" ownerLabel="parent" visibleLabels={[]} onClose={onClose} />);
    const btn = r.container.querySelector("button")!;
    await act(async () => btn.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(onClose).toHaveBeenCalled();
    r.unmount();
  });
});

describe("AccessEndedGate", () => {
  it("renders the ended copy and purges learner-scoped storage keys", async () => {
    window.localStorage.setItem("aivo.brain.l-1.prefs", "x");
    window.localStorage.setItem("unrelated", "y");
    const r = await renderWithIntl(<AccessEndedGate learnerId="l-1" learnerName="Sam" endedAt="2026-02-01" />);
    await flush();
    expect(r.container.querySelector("[data-testid='access-ended-gate']")).toBeTruthy();
    expect(window.localStorage.getItem("aivo.brain.l-1.prefs")).toBeNull();
    expect(window.localStorage.getItem("unrelated")).toBe("y");
    r.unmount();
  });
});
