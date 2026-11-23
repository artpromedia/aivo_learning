// @vitest-environment jsdom
/**
 * CaseManagerHome (`/staff/caseload`, W4 §4.1) — iron rules:
 *   1. Every KPI number derives from the rows the real reads returned —
 *      when the actions read fails, action-derived KPIs render the reason,
 *      NEVER 0 (and never a fabricated count).
 *   2. The §3.4 data-state banner renders ONLY from a real read outcome:
 *      no banner on success, an alert with the backend's reason + real
 *      Retry on failure.
 *   3. Queue rows keep the server's own categorical severity (no blended
 *      score) and deep-link into the learner IEP record.
 *   4. Full boot failure renders the truthful error state with a working
 *      retry; IEP_CANONICAL_NOT_ENABLED renders the honest not-enabled
 *      state.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { StaffCaseloadActionWire, StaffCaseloadRowWire } from "@/lib/api/iepCanonical";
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

const getStaffCaseload = vi.fn();
const getStaffCaseloadActions = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getStaffCaseload: (...a: unknown[]) => getStaffCaseload(...a),
    getStaffCaseloadActions: (...a: unknown[]) => getStaffCaseloadActions(...a),
  };
});

import { CaseManagerHome } from "./CaseManagerHome";

const L1 = "11111111-1111-1111-1111-111111111111";
const L2 = "22222222-2222-2222-2222-222222222222";

const CASELOAD: StaffCaseloadRowWire[] = [
  { learnerId: L1, learnerName: "Maya Chen", planId: "p1", lifecycleState: "team_review", nextDeadline: null, openTaskCount: 1, latestReportStatus: "none" },
  { learnerId: L2, learnerName: null, planId: "p2", lifecycleState: "active", nextDeadline: null, openTaskCount: 0, latestReportStatus: "released" },
];

const OVERDUE_AT = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
const FAR_AT = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

const ACTIONS: StaffCaseloadActionWire[] = [
  { learnerId: L1, learnerName: "Maya Chen", planId: "p1", kind: "deadline", description: "Annual review due", dueAt: OVERDUE_AT, severity: "blocking" },
  { learnerId: L2, learnerName: null, planId: "p2", kind: "consent", description: "Parent consent requested", dueAt: FAR_AT, severity: "required" },
];

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getStaffCaseload.mockReset();
  getStaffCaseloadActions.mockReset();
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

describe("CaseManagerHome — real-read composition (W4 §4.1 layout grammar)", () => {
  beforeEach(() => {
    getStaffCaseload.mockResolvedValue({ status: "success", data: CASELOAD });
    getStaffCaseloadActions.mockResolvedValue({ status: "success", data: ACTIONS });
  });

  it("renders headline, KPI tiles derived from the reads, the next-action queue, and the command-center cross-link", async () => {
    await render(<CaseManagerHome />);
    // Headline + real-count subtitle (2 learners, 2 open actions).
    expect(container!.querySelector("h1")?.textContent).toBe("Case manager home");
    expect(text()).toContain("2 learners on your caseload · 2 open actions");
    // KPI tiles: open actions 2, blocking 1, caseload 2 — all from the reads.
    expect(container!.querySelector('a[aria-label^="Open actions: 2"]')).toBeTruthy();
    expect(container!.querySelector('a[aria-label^="Blocking: 1"]')).toBeTruthy();
    expect(container!.querySelector('a[aria-label^="Caseload: 2"]')).toBeTruthy();
    // Queue rows with the server's own severity vocabulary and deep links.
    expect(text()).toContain("Annual review due");
    expect(text()).toContain("Parent consent requested");
    expect(text()).toContain("Blocking");
    expect(text()).toContain("Required");
    expect(container!.querySelector(`a[href="/learners/${L1}/iep"]`)).toBeTruthy();
    expect(container!.querySelector(`a[href="/learners/${L2}/iep"]`)).toBeTruthy();
    // Cross-link to the untouched full command center route.
    expect(container!.querySelector('a[href="/staff/me/caseload"]')).toBeTruthy();
    // No §3.4 banner on a successful read.
    expect(container!.querySelector('[role="alert"]')).toBeNull();
  });

  it("shows lifecycle from the caseload read, the localized name fallback, and honest due pills (overdue vs future)", async () => {
    await render(<CaseManagerHome />);
    expect(text()).toContain("Team review");
    expect(text()).toContain("Maya Chen");
    expect(text()).toContain(enMessages.iep.canonical.nameUnavailable);
    expect(text()).not.toContain(L2.slice(0, 8));
    expect(text()).toMatch(/Overdue — was due/);
    expect(text()).toMatch(/Due \d/);
  });

  it("never renders a composite/blended risk score", async () => {
    await render(<CaseManagerHome />);
    expect(text()).not.toMatch(/risk score/i);
    expect(text()).not.toMatch(/composite/i);
    expect(text()).not.toMatch(/priority score/i);
  });
});

describe("CaseManagerHome — truthful error states (§3.4: banners only from real read outcomes)", () => {
  it("caseload read failure renders the error state whose retry re-runs the real read", async () => {
    getStaffCaseload.mockResolvedValue({ status: "error", error: { code: "SVC_500", message: "iep-svc unreachable" } });
    getStaffCaseloadActions.mockResolvedValue({ status: "success", data: [] });
    await render(<CaseManagerHome />);
    expect(text()).toContain("Could not load your caseload");
    expect(text()).toContain("iep-svc unreachable");
    expect(getStaffCaseload).toHaveBeenCalledTimes(1);

    // The retry control re-runs the boot reads for real.
    getStaffCaseload.mockResolvedValue({ status: "success", data: CASELOAD });
    const retry = [...container!.querySelectorAll("button")].find((b) => /try again|retry/i.test(b.textContent ?? ""));
    expect(retry).toBeTruthy();
    await act(async () => {
      retry!.click();
      for (let i = 0; i < 15; i++) await Promise.resolve();
    });
    expect(getStaffCaseload).toHaveBeenCalledTimes(2);
    expect(text()).toContain("Case manager home");
  });

  it("actions read failure renders the alert banner with the backend's reason, and action KPIs show the reason — NEVER 0", async () => {
    getStaffCaseload.mockResolvedValue({ status: "success", data: CASELOAD });
    getStaffCaseloadActions.mockResolvedValue({ status: "error", error: { code: "SVC_502", message: "actions feed down" } });
    await render(<CaseManagerHome />);

    const banner = container!.querySelector('[role="alert"]');
    expect(banner?.textContent).toContain('We couldn’t reach Aivo. Please try again in a moment.');
    // Subtitle admits the count is unavailable instead of claiming zero.
    expect(text()).toContain("open-action count unavailable");
    // Action-derived KPI tiles are unavailable, not zero.
    const openActionsTile = container!.querySelector('a[aria-label^="Open actions:"]');
    expect(openActionsTile?.getAttribute("aria-label")).toContain("unavailable");
    expect(openActionsTile?.textContent).not.toMatch(/\b0\b/);
    // The caseload-derived KPI still renders its real number.
    expect(container!.querySelector('a[aria-label^="Caseload: 2"]')).toBeTruthy();
  });

  it("IEP_CANONICAL_NOT_ENABLED renders the honest not-enabled state", async () => {
    getStaffCaseload.mockResolvedValue({ status: "error", error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "off" } });
    getStaffCaseloadActions.mockResolvedValue({ status: "error", error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "off" } });
    await render(<CaseManagerHome />);
    expect(text()).toMatch(/isn't turned on here yet/i);
  });

  it("handles 403 PermissionDenied, 401 expired session, and 410 retired route cleanly", async () => {
    getStaffCaseloadActions.mockResolvedValue({ status: "success", data: [] });

    getStaffCaseload.mockResolvedValueOnce({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<CaseManagerHome />);
    expect(text()).toMatch(/don't have access to the case manager home/i);
    if (root) act(() => root!.unmount());

    getStaffCaseload.mockResolvedValueOnce({ status: "error", error: { code: "SVC_401", message: "Unauthorized" } });
    await render(<CaseManagerHome />);
    expect(text()).toMatch(/session has expired/i);
    if (root) act(() => root!.unmount());

    getStaffCaseload.mockResolvedValueOnce({ status: "error", error: { code: "IEP_CANONICAL_RETIRED", message: "Retired" } });
    await render(<CaseManagerHome />);
    expect(text()).toMatch(/retired/i);
  });
});

describe("CaseManagerHome — honest empty states", () => {
  it("an empty caseload says so; it never renders an invented queue", async () => {
    getStaffCaseload.mockResolvedValue({ status: "success", data: [] });
    getStaffCaseloadActions.mockResolvedValue({ status: "success", data: [] });
    await render(<CaseManagerHome />);
    expect(text()).toMatch(/nothing on your caseload/i);
  });

  it("a non-empty caseload with zero open actions renders the all-clear state", async () => {
    getStaffCaseload.mockResolvedValue({ status: "success", data: CASELOAD });
    getStaffCaseloadActions.mockResolvedValue({ status: "success", data: [] });
    await render(<CaseManagerHome />);
    expect(text()).toMatch(/all clear for today/i);
  });
});
