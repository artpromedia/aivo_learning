// @vitest-environment jsdom
/**
 * EvidenceMap — truthfulness invariants:
 *   1. A `null` unlinked-evidence count renders its reason, never 0.
 *   2. Excluded observations stay visible with their count, never hidden.
 *   3. A denied assign-goal attempt renders id+existence only — no content.
 *   4. A successful assign-goal call reloads the readiness data.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { EvidenceReadinessWire } from "@/lib/api/iepCanonical";
import enMessages from "../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const getEvidenceReadiness = vi.fn();
const assignObservationGoal = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getEvidenceReadiness: (...a: unknown[]) => getEvidenceReadiness(...a),
    assignObservationGoal: (...a: unknown[]) => assignObservationGoal(...a),
  };
});

import { EvidenceMap } from "./EvidenceMap";

const L1 = "11111111-1111-1111-1111-111111111111";

const READINESS: EvidenceReadinessWire = {
  learnerId: L1,
  planId: "p1",
  versionId: "v1",
  goals: [
    {
      goalId: "g1",
      statement: "Increase reading fluency",
      measurementPlan: { id: "mp1", minimumObservations: 6, cadence: { period: "weekly", perPeriod: 1 } },
      observations: { state: "missing", count: 2, minimumRequired: 6, reason: "2 of 6 required observations recorded" },
      freshness: { state: "stale", latestObservedAt: "2026-06-01T00:00:00Z", reason: "latest observation is 73 day(s) old against a 7-day cadence" },
      excluded: { count: 3 },
    },
  ],
  unlinkedEvidence: { count: null, unavailableReason: "suppressed to protect learner privacy" },
  evidenceSnapshot: { id: "snap-1", hash: "abc123" },
  sourceDocuments: { state: "missing", count: null, unavailableReason: "iep-svc has no source-document ledger table" },
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getEvidenceReadiness.mockReset();
  assignObservationGoal.mockReset();
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
    for (let i = 0; i < 15; i++) await Promise.resolve();
  });
}
const text = () => container!.textContent ?? "";

/** React tracks the native input value setter, so a plain `.value =` write is invisible to it. */
function setInputValue(el: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
function setSelectValue(el: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

describe("EvidenceMap — readiness rendering", () => {
  beforeEach(() => {
    getEvidenceReadiness.mockResolvedValue({ status: "success", data: READINESS });
  });

  it("a null unlinked-evidence count NEVER renders 0 — it renders the unavailable reason", async () => {
    await render(<EvidenceMap learnerId={L1} />);
    expect(text()).not.toMatch(/\b0\b observation/);
    expect(text()).toContain("unavailable");
    expect(text()).toContain("suppressed to protect learner privacy");
  });

  it("excluded observations stay visible with their count — never dropped from the goal row", async () => {
    await render(<EvidenceMap learnerId={L1} />);
    expect(text()).toContain("3 excluded observation(s)");
    expect(text()).toContain("Excluded");
  });

  it("renders the observation and freshness state chips with glyph + text (never color-only)", async () => {
    await render(<EvidenceMap learnerId={L1} />);
    expect(text()).toContain("Missing");
    expect(text()).toContain("Stale");
    expect(text()).toContain("2 of 6 required observations recorded");
  });

  it("renders evidence-snapshot id/hash and the honest source-document unavailable reason", async () => {
    await render(<EvidenceMap learnerId={L1} />);
    expect(text()).toContain("snap-1");
    expect(text()).toContain("abc123");
    expect(text()).toContain("iep-svc has no source-document ledger table");
  });
});

describe("EvidenceMap — unlinked-evidence assign flow", () => {
  beforeEach(() => {
    getEvidenceReadiness.mockResolvedValue({ status: "success", data: READINESS });
  });

  it("states the honest limitation that there is no browsable list of unlinked observations", async () => {
    await render(<EvidenceMap learnerId={L1} />);
    expect(text()).toMatch(/does not yet expose a browsable list/i);
  });

  it("a successful assign reloads readiness and confirms what was recorded", async () => {
    assignObservationGoal.mockResolvedValue({ status: "success", data: { id: "obs-1" } });
    await render(<EvidenceMap learnerId={L1} />);

    const obsInput = container!.querySelector<HTMLInputElement>("#ev-obs-id")!;
    const goalSelect = container!.querySelector<HTMLSelectElement>("#ev-goal-id")!;
    await act(async () => {
      setInputValue(obsInput, "obs-1");
      setSelectValue(goalSelect, "g1");
    });
    const form = container!.querySelector("form")!;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });

    expect(assignObservationGoal).toHaveBeenCalledWith("obs-1", "g1");
    expect(getEvidenceReadiness).toHaveBeenCalledTimes(2); // initial load + reload after assign
    expect(text()).toMatch(/Assigned observation/);
  });

  it("DENIED-NO-CONTENT-LEAK: a 403 on assign renders only the id the caller typed and an access-denied chip — no content", async () => {
    assignObservationGoal.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden", ref: "AIVO-IEP-CANONICAL-403" },
    });
    await render(<EvidenceMap learnerId={L1} />);

    const obsInput = container!.querySelector<HTMLInputElement>("#ev-obs-id")!;
    const goalSelect = container!.querySelector<HTMLSelectElement>("#ev-goal-id")!;
    await act(async () => {
      setInputValue(obsInput, "secret-observation-id");
      setSelectValue(goalSelect, "g1");
    });
    const form = container!.querySelector("form")!;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });

    // The id the caller typed is echoed back (existence of the attempt), the
    // access-denied chip is shown, and NOTHING resembling fetched content
    // (excerpt/value/instrument) is ever rendered — because none was fetched.
    expect(text()).toContain("secret-observation-id");
    expect(text()).toContain("Access denied");
    expect(text()).toMatch(/no content was fetched or shown/i);
  });
});

describe("EvidenceMap — global states", () => {
  it("renders NotEnabledState honestly when the tenant hasn't cut over", async () => {
    getEvidenceReadiness.mockResolvedValue({
      status: "error",
      error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "not enabled", ref: "x" },
    });
    await render(<EvidenceMap learnerId={L1} />);
    expect(text()).toMatch(/isn't turned on here yet/i);
  });

  it("renders an honest empty state when the plan has no active version", async () => {
    getEvidenceReadiness.mockResolvedValue({
      status: "success",
      data: { ...READINESS, versionId: null, goals: [] },
    });
    await render(<EvidenceMap learnerId={L1} />);
    expect(text()).toMatch(/no active version yet/i);
  });

  it("handles 403 PermissionDenied, 401 expired session, and 410 retired route cleanly", async () => {
    getEvidenceReadiness.mockResolvedValueOnce({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<EvidenceMap learnerId={L1} />);
    expect(text()).toMatch(/don't have access to this learner's evidence map/i);
    if (root) act(() => root!.unmount());

    getEvidenceReadiness.mockResolvedValueOnce({ status: "error", error: { code: "SVC_401", message: "Unauthorized" } });
    await render(<EvidenceMap learnerId={L1} />);
    expect(text()).toMatch(/session has expired/i);
    if (root) act(() => root!.unmount());

    getEvidenceReadiness.mockResolvedValueOnce({ status: "error", error: { code: "IEP_CANONICAL_RETIRED", message: "Retired" } });
    await render(<EvidenceMap learnerId={L1} />);
    expect(text()).toMatch(/retired/i);
  });
});
