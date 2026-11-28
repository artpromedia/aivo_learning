// @vitest-environment jsdom
/**
 * CaseManagerCenter — iron rules:
 *   1. Empty-day state when the caseload is non-empty but no action is open.
 *   2. Every condition renders as its OWN row with its OWN categorical
 *      severity — there is NO composite/blended risk score anywhere.
 *   3. Per-learner rows carry lifecycle + evidence gaps + deep links into
 *      the learner IEP screens.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { EvidenceReadinessWire, StaffCaseloadActionWire, StaffCaseloadRowWire } from "@/lib/api/iepCanonical";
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
const getEvidenceReadiness = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getStaffCaseload: (...a: unknown[]) => getStaffCaseload(...a),
    getStaffCaseloadActions: (...a: unknown[]) => getStaffCaseloadActions(...a),
    getEvidenceReadiness: (...a: unknown[]) => getEvidenceReadiness(...a),
  };
});

import { CaseManagerCenter } from "./CaseManagerCenter";

const L1 = "11111111-1111-1111-1111-111111111111";
const L2 = "22222222-2222-2222-2222-222222222222";

const CASELOAD: StaffCaseloadRowWire[] = [
  { learnerId: L1, learnerName: "Maya Chen", planId: "p1", lifecycleState: "team_review", nextDeadline: null, openTaskCount: 1, latestReportStatus: "none" },
  { learnerId: L2, learnerName: null, planId: "p2", lifecycleState: "active", nextDeadline: null, openTaskCount: 0, latestReportStatus: "released" },
];

const ACTIONS: StaffCaseloadActionWire[] = [
  { learnerId: L1, learnerName: "Maya Chen", planId: "p1", kind: "deadline", description: "Annual review due", dueAt: "2026-09-01T00:00:00Z", severity: "blocking" },
  { learnerId: L1, learnerName: "Maya Chen", planId: "p1", kind: "decision", description: 'Recommendation "Increase reading goal" is awaiting a team decision', dueAt: null, severity: "advisory" },
];

const EVIDENCE_WITH_GAP: EvidenceReadinessWire = {
  learnerId: L1,
  planId: "p1",
  versionId: "v1",
  goals: [
    {
      goalId: "g1",
      statement: "Increase reading fluency",
      measurementPlan: { id: "mp1", minimumObservations: 6, cadence: { period: "weekly", perPeriod: 1 } },
      observations: { state: "missing", count: 2, minimumRequired: 6, reason: "2 of 6 required observations recorded" },
      freshness: { state: "ok", latestObservedAt: "2026-08-01T00:00:00Z" },
      excluded: { count: 0 },
    },
  ],
  unlinkedEvidence: { count: 0 },
  evidenceSnapshot: null,
  sourceDocuments: { state: "missing", count: null, unavailableReason: "not tracked in this service" },
};

const EVIDENCE_CLEAN: EvidenceReadinessWire = {
  learnerId: L2,
  planId: "p2",
  versionId: "v2",
  goals: [
    {
      goalId: "g2",
      statement: "Independent transitions",
      measurementPlan: { id: "mp2", minimumObservations: 4, cadence: { period: "weekly", perPeriod: 1 } },
      observations: { state: "ok", count: 8, minimumRequired: 4 },
      freshness: { state: "ok", latestObservedAt: "2026-08-10T00:00:00Z" },
      excluded: { count: 0 },
    },
  ],
  unlinkedEvidence: { count: 0 },
  evidenceSnapshot: null,
  sourceDocuments: { state: "missing", count: null, unavailableReason: "not tracked in this service" },
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getStaffCaseload.mockReset();
  getStaffCaseloadActions.mockReset();
  getEvidenceReadiness.mockReset().mockImplementation((learnerId: string) =>
    Promise.resolve({ status: "success", data: learnerId === L1 ? EVIDENCE_WITH_GAP : EVIDENCE_CLEAN }),
  );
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

describe("CaseManagerCenter — per-learner rows, lifecycle, evidence gaps, deep links", () => {
  beforeEach(() => {
    getStaffCaseload.mockResolvedValue({ status: "success", data: CASELOAD });
    getStaffCaseloadActions.mockResolvedValue({ status: "success", data: ACTIONS });
  });

  it("renders each learner's lifecycle chip, individual action rows with their own severity, and deep links into the learner IEP screens", async () => {
    await render(<CaseManagerCenter />);
    expect(text()).toContain("Team review");
    expect(text()).toContain("Active");
    expect(text()).toContain("Annual review due");
    expect(text()).toMatch(/awaiting a team decision/);
    expect(container!.querySelector(`a[href="/learners/${L1}/iep"]`)).toBeTruthy();
    expect(container!.querySelector(`a[href="/learners/${L2}/iep"]`)).toBeTruthy();
    expect(container!.querySelector('a[href^="/staff/me/caseload/"]')).toBeNull();
  });

  it("links each learner to the localized Virtual Brain review when the role can open it", async () => {
    await render(<CaseManagerCenter showBrainReviewLink />);
    for (const learnerId of [L1, L2]) {
      const link = container!.querySelector(`a[href="/staff/me/caseload/${learnerId}/brain"]`);
      expect(link?.textContent).toBe(enMessages.brain.districtReview.reviewLink);
    }
  });

  it("renders the real learner name — never a truncated id — falling back to the localized placeholder when the backend has none", async () => {
    await render(<CaseManagerCenter />);
    expect(text()).toContain("Maya Chen");
    expect(text()).toContain(enMessages.iep.canonical.nameUnavailable);
    expect(text()).not.toContain(L1.slice(0, 8));
    expect(text()).not.toContain(L2.slice(0, 8));
  });

  it("lists evidence gaps individually by goal, with a deep link to the readiness screen — no blended gap count", async () => {
    await render(<CaseManagerCenter />);
    expect(text()).toContain("Increase reading fluency");
    expect(text()).toContain("2 of 6 required observations recorded");
    expect(container!.querySelector(`a[href="/learners/${L1}/iep/readiness"]`)).toBeTruthy();
    // L2 has no gaps — says so explicitly rather than omitting the section.
    expect(text()).toMatch(/no evidence gaps on this learner/i);
  });

  it("NEVER renders a composite/blended risk score — only the backend's own categorical severities, each on its own row", async () => {
    await render(<CaseManagerCenter />);
    expect(text()).not.toMatch(/risk score/i);
    expect(text()).not.toMatch(/composite/i);
    expect(text()).not.toMatch(/priority score/i);
    // Both of L1's actions render as distinct rows with distinct severity pills.
    expect(text()).toContain("Blocking");
    expect(text()).toContain("Advisory");
  });
});

describe("CaseManagerCenter — empty states", () => {
  it("an empty caseload renders the honest 'nothing on your caseload' state", async () => {
    getStaffCaseload.mockResolvedValue({ status: "success", data: [] });
    getStaffCaseloadActions.mockResolvedValue({ status: "success", data: [] });
    await render(<CaseManagerCenter />);
    expect(text()).toMatch(/nothing on your caseload/i);
  });

  it("empty-day state: a non-empty caseload with zero open actions anywhere renders 'all clear for today'", async () => {
    getStaffCaseload.mockResolvedValue({ status: "success", data: CASELOAD });
    getStaffCaseloadActions.mockResolvedValue({ status: "success", data: [] });
    getEvidenceReadiness.mockResolvedValue({ status: "success", data: EVIDENCE_CLEAN });
    await render(<CaseManagerCenter />);
    expect(text()).toMatch(/all clear for today/i);
  });

  it("IEP_CANONICAL_NOT_ENABLED renders the honest not-enabled state", async () => {
    getStaffCaseload.mockResolvedValue({ status: "error", error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "off" } });
    getStaffCaseloadActions.mockResolvedValue({ status: "error", error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "off" } });
    await render(<CaseManagerCenter />);
    expect(text()).toMatch(/isn't turned on here yet/i);
  });

  it("handles 403 PermissionDenied, 401 expired session, and 410 retired route cleanly", async () => {
    getStaffCaseloadActions.mockResolvedValue({ status: "success", data: [] });

    getStaffCaseload.mockResolvedValueOnce({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<CaseManagerCenter />);
    expect(text()).toMatch(/don't have access to the case-manager command center/i);
    if (root) act(() => root!.unmount());

    getStaffCaseload.mockResolvedValueOnce({ status: "error", error: { code: "SVC_401", message: "Unauthorized" } });
    await render(<CaseManagerCenter />);
    expect(text()).toMatch(/session has expired/i);
    if (root) act(() => root!.unmount());

    getStaffCaseload.mockResolvedValueOnce({ status: "error", error: { code: "IEP_CANONICAL_RETIRED", message: "Retired" } });
    await render(<CaseManagerCenter />);
    expect(text()).toMatch(/retired/i);
  });
});
