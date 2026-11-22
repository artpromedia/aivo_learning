// @vitest-environment jsdom
/**
 * W4 §5 learner IEP case workspace — composition tests over MOCKED REAL
 * reads (the canonical client's own wire shapes):
 *   1. the five tabs render their composed sections;
 *   2. the next action derives from the wire's lifecycle state (authored
 *      label, real state) and changes when the state changes;
 *   3. a failed plan read renders a truthful error state, and a 403/404
 *      renders the honest permission screen with the service's own reason
 *      (identical for both statuses — existence never leaks);
 *   4. the mandatory VersionBanner is present on the Plan tab;
 *   5. NO save chip renders when no embedded surface reported a real save
 *      state (§3.5 — never a decorative "Saved").
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        enMessages as Record<string, unknown>,
      );
  return {
    useLocale: () => "en",
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

// Avoid pulling the full mock-api index into this suite — name resolution is
// best-effort in the component and null is an honest outcome.
vi.mock("@/lib/api/useLearnerNames", () => ({
  useLearnerNames: () => () => null,
}));

const listLearnerPlans = vi.fn();
const listPlanVersions = vi.fn();
const listConsents = vi.fn();
const listPlanMeetings = vi.fn();
const listPlanRecommendations = vi.fn();
const listLearnerNotices = vi.fn();
const listPlanTeamMemberships = vi.fn();
const getLearnerTimeline = vi.fn();
const getStaffCaseload = vi.fn();
const getVersion = vi.fn();
const getSignatureStatus = vi.fn();
const getGoalProgress = vi.fn();
const getMeeting = vi.fn();
const listAgentSessions = vi.fn();
const getLearnerImplementation = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    listLearnerPlans: (...a: unknown[]) => listLearnerPlans(...a),
    listPlanVersions: (...a: unknown[]) => listPlanVersions(...a),
    listConsents: (...a: unknown[]) => listConsents(...a),
    listPlanMeetings: (...a: unknown[]) => listPlanMeetings(...a),
    listPlanRecommendations: (...a: unknown[]) => listPlanRecommendations(...a),
    listLearnerNotices: (...a: unknown[]) => listLearnerNotices(...a),
    listPlanTeamMemberships: (...a: unknown[]) => listPlanTeamMemberships(...a),
    getLearnerTimeline: (...a: unknown[]) => getLearnerTimeline(...a),
    getStaffCaseload: (...a: unknown[]) => getStaffCaseload(...a),
    getVersion: (...a: unknown[]) => getVersion(...a),
    getSignatureStatus: (...a: unknown[]) => getSignatureStatus(...a),
    getGoalProgress: (...a: unknown[]) => getGoalProgress(...a),
    getMeeting: (...a: unknown[]) => getMeeting(...a),
    listAgentSessions: (...a: unknown[]) => listAgentSessions(...a),
    getLearnerImplementation: (...a: unknown[]) => getLearnerImplementation(...a),
  };
});

import { IepCaseWorkspace } from "./IepCaseWorkspace";
import { NEXT_ACTION_BY_STATE, LIFECYCLE_PHASES, ALL_LIFECYCLE_STATES, phaseIndexFor } from "./nextAction";

const L1 = "11111111-1111-1111-1111-111111111111";

const PLAN = {
  id: "p1",
  learnerId: L1,
  lifecycleState: "team_review",
  activeVersionId: "v3",
  effectiveStart: null,
  effectiveEnd: null,
  annualReviewDue: "2027-03-12",
  reevaluationDue: null,
  rightsTransferredAt: null,
};

const VERSIONS = [
  {
    id: "v3",
    planId: "p1",
    versionNumber: 3,
    state: "draft",
    reason: "annual_review",
    effectiveStart: null,
    effectiveEnd: null,
    activatedAt: null,
    supersededAt: null,
    amendmentOfVersionId: "v2",
    contentHash: "h3",
  },
  {
    id: "v2",
    planId: "p1",
    versionNumber: 2,
    state: "active",
    reason: "initial",
    effectiveStart: "2026-03-12",
    effectiveEnd: null,
    activatedAt: "2026-03-12T00:00:00Z",
    supersededAt: null,
    amendmentOfVersionId: null,
    contentHash: "h2",
  },
];

const VERSION_DETAIL = {
  ...VERSIONS[0],
  content: {
    presentLevels: [{ id: "pl1", area: "Reading", narrative: "Decodes accurately at 62 wcpm.", evidence: [{}, {}] }],
    goals: [{ id: "g1", versionId: "v3", statement: "Reads 105 wcpm with 96% accuracy", domain: "reading" }],
    accommodations: [{ id: "a1", name: "Extended time", description: "1.5× on assessments" }],
    servicePrescriptions: [
      {
        id: "sp1",
        serviceType: "Reading intervention",
        category: "special_education",
        providerRole: "special_education_teacher",
        frequency: { count: 4, period: "weekly" },
        sessionMinutes: 30,
        location: "resource room",
        groupSize: "small_group",
        startDate: "2026-03-12",
        endDate: "2027-03-12",
      },
    ],
    placements: [
      {
        id: "plc1",
        placementDescription: "General education with pull-out intervention",
        lreStatement: "Least restrictive environment statement",
        generalEducationPercent: 83,
      },
    ],
    transitionPlans: [],
  },
};

const SIGNATURE_STATUS = {
  versionId: "v3",
  contentHash: "h3",
  required: [
    { personId: "per1", role: "case_manager", signed: true },
    { personId: "per2", role: "parent_guardian", signed: false },
  ],
  complete: false,
  collectedCount: 1,
};

const PROGRESS = {
  goalId: "g1",
  status: "on_track",
  currentLevel: { independent: { value: 78, asOf: "2026-08-23" } },
  trend: { independent: { slopePerWeek: 2, observationCount: 12 } },
  sufficiency: "12 observations across 8 weeks",
  observationCount: 12,
  dataFreshAsOf: "2026-08-23T10:00:00Z",
};

const CONSENTS = [
  {
    id: "c1",
    learnerId: L1,
    planId: "p1",
    kind: "initial_services",
    state: "pending",
    consentText: "Consent to the initial provision of services in version 3.",
    requestedAt: "2026-08-22T00:00:00Z",
    decidedAt: null,
    decidedByPersonId: null,
    decisionMethod: null,
    revokedAt: null,
    revocationReason: null,
    language: "en",
  },
];

const MEETINGS = [
  { id: "m1", planId: "p1", meetingType: "annual_review", status: "scheduled", agreedTime: "2099-09-03T15:30:00Z", purpose: "Annual review planning" },
];

const MEETING_DETAIL = {
  id: "m1",
  planId: "p1",
  learnerId: L1,
  meetingType: "annual_review",
  purpose: "Annual review planning",
  proposedTimes: [],
  agreedTime: "2099-09-03T15:30:00Z",
  timezone: "UTC",
  location: null,
  requiredRoles: [],
  interpreter: null,
  parentLanguage: null,
  communicationMode: null,
  agenda: [],
  documentIds: [],
  notes: null,
  decisions: [{ subject: "Reading services", decision: "Add one weekly session", decidedAt: "2026-08-20T00:00:00Z", recordedBy: "u1" }],
  unresolvedIssues: [],
  noticeIds: [],
  recordingPolicy: null,
  status: "scheduled",
};

const RECOMMENDATIONS = [
  {
    id: "r1",
    planId: "p1",
    learnerId: L1,
    baseVersionId: "v3",
    baseVersionHash: "h3",
    origin: "iep_agent",
    title: "Increase reading sessions",
    rationale: "Trend supports one more session.",
    reasonCodes: [],
    evidence: [],
    sufficiency: "adequate",
    materiality: "material",
    patches: [],
    requiredChain: [],
    impact: "services",
    state: "open",
    createdAt: "2026-08-20T00:00:00Z",
  },
];

const NOTICES = [
  {
    id: "n1",
    learnerId: L1,
    planId: "p1",
    noticeType: "prior_written_notice",
    meetingId: null,
    linkedRecommendationId: null,
    language: "en",
    translation: "not_required",
    deliveryState: "draft",
    issuedBy: null,
    issuedAt: null,
    deliveredAt: null,
    viewedAt: null,
    deliveryMethod: null,
    createdAt: "2026-08-21T00:00:00Z",
  },
];

const TEAM = [
  {
    id: "tm1",
    planId: "p1",
    learnerId: L1,
    personId: "per1",
    role: "case_manager",
    relationshipBasis: "assigned case manager",
    canReview: true,
    canApprove: true,
    canConsent: false,
    signatureRequired: true,
    advisory: false,
    expiresAt: null,
    state: "active",
    createdAt: "2026-03-01T00:00:00Z",
  },
];

const TIMELINE = {
  learnerId: L1,
  asOf: "2026-08-25T00:00:00Z",
  open: [
    {
      ruleId: "team-review-comments",
      layer: "federal_baseline",
      description: "Team review comments outstanding",
      startedByEventId: "e1",
      startedAt: "2026-08-18T00:00:00Z",
      dueDate: "2026-08-28",
      severity: "blocking",
      daysRemaining: 3,
      overdue: false,
    },
  ],
  satisfied: [],
};

function ok<T>(data: T) {
  return Promise.resolve({ status: "success", data });
}

function wireAllHappy(planOverrides: Partial<typeof PLAN> = {}) {
  listLearnerPlans.mockImplementation(() => ok([{ ...PLAN, ...planOverrides }]));
  listPlanVersions.mockImplementation(() => ok(VERSIONS));
  listConsents.mockImplementation(() => ok(CONSENTS));
  listPlanMeetings.mockImplementation(() => ok(MEETINGS));
  listPlanRecommendations.mockImplementation(() => ok(RECOMMENDATIONS));
  listLearnerNotices.mockImplementation(() => ok(NOTICES));
  listPlanTeamMemberships.mockImplementation(() => ok(TEAM));
  getLearnerTimeline.mockImplementation(() => ok(TIMELINE));
  getStaffCaseload.mockImplementation(() =>
    ok([{ learnerId: L1, learnerName: "Jordan Mills", planId: "p1", lifecycleState: "team_review", nextDeadline: null, openTaskCount: 0, latestReportStatus: "none" }]),
  );
  getVersion.mockImplementation(() => ok(VERSION_DETAIL));
  getSignatureStatus.mockImplementation(() => ok(SIGNATURE_STATUS));
  getGoalProgress.mockImplementation(() => ok(PROGRESS));
  getMeeting.mockImplementation(() => ok(MEETING_DETAIL));
  listAgentSessions.mockImplementation(() => ok([]));
  getLearnerImplementation.mockImplementation(() =>
    ok({
      learnerId: L1,
      planStatus: "in_force",
      version: { id: "v2", versionNumber: 2, effectiveStart: "2026-03-12", effectiveEnd: null, activatedAt: "2026-03-12T00:00:00Z", contentHash8: "h2000000" },
      scheduledVersion: null,
      responsibilities: [],
      goals: [],
      accommodations: [],
    }),
  );
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  for (const fn of [
    listLearnerPlans,
    listPlanVersions,
    listConsents,
    listPlanMeetings,
    listPlanRecommendations,
    listLearnerNotices,
    listPlanTeamMemberships,
    getLearnerTimeline,
    getStaffCaseload,
    getVersion,
    getSignatureStatus,
    getGoalProgress,
    getMeeting,
    listAgentSessions,
    getLearnerImplementation,
  ]) {
    fn.mockReset();
  }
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
    for (let i = 0; i < 30; i++) await Promise.resolve();
  });
}

async function flush() {
  await act(async () => {
    for (let i = 0; i < 30; i++) await Promise.resolve();
  });
}

const text = () => container!.textContent ?? "";

function clickButtonByText(label: string) {
  const buttons = [...container!.querySelectorAll("button")];
  const btn = buttons.find((b) => (b.textContent ?? "").includes(label));
  if (!btn) throw new Error(`No button containing "${label}"`);
  act(() => {
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

const en = enMessages.staffIep.case;

describe("IepCaseWorkspace — five tabs compose over mocked real reads", () => {
  it("renders the case header, the tab strip, and each tab's composed section", async () => {
    wireAllHappy();
    await render(<IepCaseWorkspace learnerId={L1} />);

    // header — learner name resolved from the caseload read, real lifecycle chip
    expect(text()).toContain("Jordan Mills");
    expect(text()).toContain("Team review");
    expect(text()).toContain("Version 3 (draft)");

    // Overview (§5.5): lifecycle phases + real waiting-on rows
    expect(text()).toContain(en.overview.phases.teamReview);
    expect(text()).toContain("Team review comments outstanding");
    expect(text()).toContain("Consent pending — initial services");
    expect(text()).toContain("Increase reading sessions");

    // Plan (§5.6)
    clickButtonByText(en.tabs.plan);
    await flush();
    expect(text()).toContain(en.plan.presentLevels);
    expect(text()).toContain("Decodes accurately at 62 wcpm.");
    expect(text()).toContain("Extended time");
    expect(text()).toContain("Reading intervention");
    expect(text()).toContain("General education with pull-out intervention");

    // Progress & Evidence (§5.7): worded status from the wire, freshness only where provided
    clickButtonByText(en.tabs.progress);
    await flush();
    expect(text()).toContain("Reads 105 wcpm with 96% accuracy");
    expect(text()).toContain("On track");
    expect(text()).toContain("Progress data as of");
    expect(container!.querySelector(`a[href="/learners/${L1}/iep/evidence"]`)).toBeTruthy();
    expect(container!.querySelector(`a[href="/learners/${L1}/iep/goals/g1"]`)).toBeTruthy();

    // Team & Decisions (§5.8): roster read, real decisions, separate legal ledgers
    clickButtonByText(en.tabs.team);
    await flush();
    expect(text()).toContain("Case manager");
    expect(text()).toContain("Add one weekly session");
    expect(text()).toContain(en.team.legalFooter);
    expect(text()).toContain(en.team.consentFooter);
    expect(container!.querySelector(`a[href="/learners/${L1}/iep/meetings/m1"]`)).toBeTruthy();

    // History & Notices (§5.9): real version timeline + PWN entry link
    clickButtonByText(en.tabs.history);
    await flush();
    expect(text()).toContain("Version 3");
    expect(text()).toContain("Version 2");
    expect(text()).toContain(en.history.deliveryNote);
    expect(container!.querySelector(`a[href="/learners/${L1}/iep/notices/n1"]`)).toBeTruthy();
  });

  it("renders the agent panel as a labeled entry with a REAL sessions read when toggled", async () => {
    wireAllHappy();
    await render(<IepCaseWorkspace learnerId={L1} />);
    expect(listAgentSessions).not.toHaveBeenCalled();
    clickButtonByText(en.agent.toggle);
    await flush();
    expect(listAgentSessions).toHaveBeenCalledWith(L1);
    expect(text()).toContain(en.agent.subtitle);
    expect(text()).toContain(en.agent.noSessions);
    expect(container!.querySelector(`a[href="/learners/${L1}/iep/agent"]`)).toBeTruthy();
  });
});

describe("next action derives from the wire's lifecycle state", () => {
  it("team_review → the team-review action with a real tab CTA", async () => {
    wireAllHappy();
    await render(<IepCaseWorkspace learnerId={L1} />);
    expect(text()).toContain(en.nextAction.states.team_review.label);
    // real deadline from the timeline read feeds the meta line
    expect(text()).toContain("Team review comments outstanding");
  });

  it("evidence_collecting → a different authored action whose CTA is the real evidence route", async () => {
    wireAllHappy({ lifecycleState: "evidence_collecting" });
    await render(<IepCaseWorkspace learnerId={L1} />);
    expect(text()).toContain(en.nextAction.states.evidence_collecting.label);
    expect(text()).not.toContain(en.nextAction.states.team_review.label);
    const evidenceLinks = [...container!.querySelectorAll(`a[href="/learners/${L1}/iep/evidence"]`)];
    expect(evidenceLinks.length).toBeGreaterThan(0);
  });

  it("an unknown (future) state renders honestly — verbatim state, no coerced action", async () => {
    wireAllHappy({ lifecycleState: "some_future_state" });
    await render(<IepCaseWorkspace learnerId={L1} />);
    expect(text()).toContain("some_future_state");
    for (const spec of Object.values(NEXT_ACTION_BY_STATE)) {
      expect(text()).not.toContain(en.nextAction.states[spec.key as keyof typeof en.nextAction.states].label);
    }
  });

  it("every canonical lifecycle state has exactly one authored next action and one phase", () => {
    expect(ALL_LIFECYCLE_STATES.length).toBe(15);
    for (const state of ALL_LIFECYCLE_STATES) {
      expect(NEXT_ACTION_BY_STATE[state], state).toBeTruthy();
      expect(phaseIndexFor(state), state).toBeGreaterThanOrEqual(0);
    }
    const covered = LIFECYCLE_PHASES.flatMap((p) => [...p.states]);
    expect(covered.sort()).toEqual([...ALL_LIFECYCLE_STATES].sort());
  });
});

describe("error and permission semantics", () => {
  it("a failed plan read renders a truthful, localized error state", async () => {
    listLearnerPlans.mockResolvedValue({
      status: "error",
      error: { code: "SERVICE_UNREACHABLE", message: "Could not reach the IEP record service.", ref: "AIVO-IEP-CANONICAL-502" },
    });
    await render(<IepCaseWorkspace learnerId={L1} />);
    expect(text()).toContain(en.loadFailed);
    // Reviewed copy for the structured code. The service's own sentence is
    // engineer-facing English and must not be the case manager's explanation —
    // but the failure is still reported as a failure, not hidden.
    // The shared ErrorState's own reviewed, localized body. It used to be
    // OVERRIDDEN by the service's message — engineer-facing English replacing
    // copy this component already had. The failure is still reported as a
    // failure, with a retry; only the wording changed.
    expect(text()).toContain('We couldn’t load this right now. Your data is safe — please try again.');
    expect(text()).not.toContain("Could not reach the IEP record service.");
  });

  it("403 renders the honest permission screen, explained in the reader's language", async () => {
    listLearnerPlans.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden", ref: "AIVO-IEP-CANONICAL-403" },
    });
    await render(<IepCaseWorkspace learnerId={L1} />);
    // The screen's OWN permission copy, which is more specific than the
    // generic denial message — and the API's "Forbidden" never appears.
    expect(text()).toContain(en.perm.title);
    expect(text()).not.toContain("Forbidden");
    expect(container!.querySelector('a[href="/staff/me/caseload"]')).toBeTruthy();
  });

  it("404 renders the SAME permission screen — existence never leaks", async () => {
    listLearnerPlans.mockResolvedValue({
      status: "error",
      error: { code: "SVC_404", message: "Not found", ref: "AIVO-IEP-CANONICAL-404" },
    });
    await render(<IepCaseWorkspace learnerId={L1} />);
    expect(text()).toContain(en.perm.title);
    // no wording that confirms or denies the learner exists
    expect(text().toLowerCase()).not.toContain("does not exist");
    expect(text().toLowerCase()).not.toContain("no such learner");
  });

  it("a failed SUB-read produces the honest degraded banner naming the section, with a real retry", async () => {
    wireAllHappy();
    listPlanTeamMemberships.mockResolvedValue({
      status: "error",
      error: { code: "SVC_500", message: "team read failed", ref: "AIVO-IEP-CANONICAL-500" },
    });
    await render(<IepCaseWorkspace learnerId={L1} />);
    const alert = container!.querySelector('[role="alert"]');
    expect(alert?.textContent ?? "").toContain(en.slices.team);
    expect(alert?.textContent ?? "").toContain(en.retry);
  });
});

describe("mandatory version banner and the save chip's honesty", () => {
  it("the Plan tab always carries the VersionBanner for the rendered version", async () => {
    wireAllHappy();
    await render(<IepCaseWorkspace learnerId={L1} />);
    clickButtonByText(en.tabs.plan);
    await flush();
    expect(text()).toContain("DRAFT AMENDMENT");
    expect(text()).toContain("Version 3");
    const statusEls = [...container!.querySelectorAll('[role="status"]')];
    expect(statusEls.some((el) => (el.textContent ?? "").includes("DRAFT AMENDMENT"))).toBe(true);
  });

  it("renders NO save chip when no embedded surface reported a real save state", async () => {
    wireAllHappy();
    await render(<IepCaseWorkspace learnerId={L1} />);
    expect(container!.querySelector('[data-testid="case-save-chip"]')).toBeNull();
    expect(text()).not.toContain(en.header.saveChip.saved);
    for (const tabKey of ["plan", "progress", "team", "history"] as const) {
      clickButtonByText(en.tabs[tabKey]);
      await flush();
      expect(container!.querySelector('[data-testid="case-save-chip"]')).toBeNull();
    }
  });

  it("wires getLearnerImplementation to show active, scheduled, and draft versions together plus missing acknowledgments and open blockers", async () => {
    wireAllHappy();
    getLearnerImplementation.mockResolvedValue({
      status: "success",
      data: {
        learnerId: L1,
        planStatus: "in_force",
        version: { id: "v2", versionNumber: 2, effectiveStart: "2026-03-12", effectiveEnd: null, activatedAt: "2026-03-12T00:00:00Z", contentHash8: "h2000000" },
        scheduledVersion: { id: "v4", versionNumber: 4, effectiveStart: "2099-01-15", effectiveEnd: "2099-12-31", activatedAt: "2026-11-20T00:00:00Z", contentHash8: "h4000000" },
        responsibilities: [
          { id: "r1", personId: "t1", subjectKind: "accommodation", subjectId: "a1", subjectSummary: "Extended time — 1.5×", classContext: "Rm 114", state: "pending_ack", acknowledgedAt: null, effectiveStart: "2026-03-12", effectiveEnd: null, assignedAt: "2026-03-12T00:00:00Z", revision: 1 },
          { id: "r2", personId: "t2", appliesFromScheduledVersion: true, subjectKind: "accommodation", subjectId: "a2", subjectSummary: "Audio read-aloud", classContext: "Rm 202", state: "blocked", acknowledgedAt: null, effectiveStart: "2099-01-15", effectiveEnd: null, assignedAt: "2026-11-20T00:00:00Z", revision: 1 },
        ],
        goals: [],
        accommodations: [],
      },
    });
    await render(<IepCaseWorkspace learnerId={L1} />);
    expect(getLearnerImplementation).toHaveBeenCalledWith(L1);
    // Overview displays active, scheduled, and proposed (draft) versions + missing acks & blockers.
    expect(text()).toContain("Plan versions & implementation status");
    expect(text()).toContain("Version 2");
    expect(text()).toContain("Version 4");
    expect(text()).toContain("Version 3");
    expect(text()).toContain("2 missing acknowledgments");
    expect(text()).toContain("1 open blocker");
    expect(text()).toContain("1 open implementation blocker reported by staff");
    expect(text()).toContain("2 responsibilities awaiting staff acknowledgment");

    // Plan tab displays both draft VersionBanner and SCHEDULED VersionBanner plus implementation summary.
    clickButtonByText(en.tabs.plan);
    await flush();
    expect(text()).toContain("DRAFT AMENDMENT");
    expect(text()).toContain("SCHEDULED");
    expect(text()).toContain("2099-01-15");
    expect(text()).toContain("2 missing acknowledgments");
  });

  it("handles 401 expired session and 410 retired route distinctly", async () => {
    listLearnerPlans.mockResolvedValueOnce({ status: "error", error: { code: "SVC_401", message: "Unauthorized" } });
    await render(<IepCaseWorkspace learnerId={L1} />);
    expect(text()).toMatch(/session has expired/i);
    if (root) act(() => root!.unmount());

    listLearnerPlans.mockResolvedValueOnce({ status: "error", error: { code: "IEP_CANONICAL_RETIRED", message: "Route retired" } });
    await render(<IepCaseWorkspace learnerId={L1} />);
    expect(text()).toMatch(/retired/i);
  });
});
