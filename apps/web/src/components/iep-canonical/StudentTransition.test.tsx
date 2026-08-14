// @vitest-environment jsdom
/**
 * StudentTransition — truthfulness invariants:
 *   1. VERBATIM-LEARNER-VOICE: learner voice text renders EXACTLY as
 *      returned, never truncated/rewritten, in a visually distinct block
 *      that states no one may edit it here.
 *   2. When the deeper plan/version read is denied (the real backend
 *      behavior today — staff-only), the transition-specific sections
 *      render an honest "not available yet" reason, never fabricated data
 *      and never a silent blank.
 *   3. Rights-at-18 status is derived from a REAL age-of-majority notice in
 *      the family overview, never invented.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { CanonicalFamilyOverview, CanonicalPlanWire, CanonicalVersionDetailWire } from "@/lib/api/iepCanonical";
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

const getCanonicalFamilyOverview = vi.fn();
const listLearnerPlans = vi.fn();
const getVersion = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getCanonicalFamilyOverview: (...a: unknown[]) => getCanonicalFamilyOverview(...a),
    listLearnerPlans: (...a: unknown[]) => listLearnerPlans(...a),
    getVersion: (...a: unknown[]) => getVersion(...a),
  };
});

import { StudentTransition } from "./StudentTransition";

const L1 = "11111111-1111-1111-1111-111111111111";

const OVERVIEW: CanonicalFamilyOverview = {
  learnerId: L1,
  learnerName: "Riley Chen",
  version: { id: "v1", versionNumber: 3, effectiveStart: "2026-01-01", effectiveEnd: null },
  goals: [{ id: "g1", statement: "Read grade-level text with 90% accuracy", domain: "reading", progress: "on track" }],
  consentsPending: [],
  notices: [
    { id: "n1", noticeType: "age_of_majority", deliveryState: "delivered", issuedAt: "2026-07-01T00:00:00Z" },
  ],
  meetings: [{ id: "m1", planId: "p1", meetingType: "transition", status: "scheduled", agreedTime: "2026-09-15T15:00:00Z", purpose: "Annual transition review" }],
};

const PLAN: CanonicalPlanWire = {
  id: "plan-1", learnerId: L1, lifecycleState: "active", activeVersionId: "v1",
  effectiveStart: "2026-01-01", effectiveEnd: null, annualReviewDue: null, reevaluationDue: null, rightsTransferredAt: null,
};

const VERSION: CanonicalVersionDetailWire = {
  id: "v1", planId: "plan-1", versionNumber: 3, state: "active", reason: "annual_review",
  effectiveStart: "2026-01-01", effectiveEnd: null, activatedAt: "2026-01-01T00:00:00Z", supersededAt: null,
  amendmentOfVersionId: null, contentHash: "hash",
  content: {
    goals: [],
    servicePrescriptions: [],
    transitionPlans: [
      {
        id: "tp1", versionId: "v1", learnerId: L1,
        transitionAssessments: [], postsecondaryGoals: [{ area: "education", goal: "Enroll in community college" }],
        transitionServices: [], coursesOfStudy: ["Algebra II"],
        learnerVoiceText: "I want to study graphic design after I graduate.",
        learnerVoiceRecordedAt: "2026-06-01T00:00:00Z",
        agencyInvitations: [], ageOfMajorityRequiredBy: null, ageOfMajorityProvidedAt: null, ageOfMajorityNoticeId: null,
      },
    ],
  },
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getCanonicalFamilyOverview.mockReset();
  listLearnerPlans.mockReset().mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
  getVersion.mockReset();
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
    for (let i = 0; i < 20; i++) await Promise.resolve();
  });
}
const text = () => container!.textContent ?? "";

describe("StudentTransition — family-overview-backed sections (real, self-accessible today)", () => {
  beforeEach(() => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: OVERVIEW });
  });

  it("greets the student by their real learnerName when the overview carries one", async () => {
    listLearnerPlans.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<StudentTransition learnerId={L1} />);
    expect(container!.querySelector("h1")!.textContent).toBe("Riley Chen's transition plan");
  });

  it("a null learnerName renders the honest generic heading, never a placeholder name", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: { ...OVERVIEW, learnerName: null } });
    listLearnerPlans.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<StudentTransition learnerId={L1} />);
    expect(container!.querySelector("h1")!.textContent).toBe("My transition plan");
  });

  it("renders my IEP goals from the family overview, worded (never a bare number)", async () => {
    listLearnerPlans.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<StudentTransition learnerId={L1} />);
    expect(text()).toContain("Read grade-level text with 90% accuracy");
    expect(text()).toContain("on track");
  });

  it("rights-at-18: derives status from a REAL age-of-majority notice, never invented", async () => {
    listLearnerPlans.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<StudentTransition learnerId={L1} />);
    expect(text()).toContain("Age-of-majority notice");
    expect(text()).toContain("Delivered");
  });

  it("renders my meetings and states RSVP isn't a self-service action here", async () => {
    listLearnerPlans.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<StudentTransition learnerId={L1} />);
    expect(text()).toContain("Annual transition review");
    expect(text()).toMatch(/isn't a self-service action/i);
  });
});

describe("StudentTransition — deep transition-plan read honesty", () => {
  beforeEach(() => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: OVERVIEW });
  });

  it("when the plan record is denied (today's real backend behavior), renders an honest 'not available yet' reason — no fabricated content", async () => {
    listLearnerPlans.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<StudentTransition learnerId={L1} />);
    expect(text()).toMatch(/not available yet/i);
    expect(text()).toMatch(/staff-only/i);
    expect(text()).not.toContain("Enroll in community college");
  });

  it("VERBATIM-LEARNER-VOICE: when the deep read succeeds, quotes learnerVoiceText EXACTLY, marks it uneditable, and shows postsecondary goals", async () => {
    listLearnerPlans.mockResolvedValue({ status: "success", data: [PLAN] });
    getVersion.mockResolvedValue({ status: "success", data: VERSION });
    await render(<StudentTransition learnerId={L1} />);

    expect(text()).toContain("I want to study graphic design after I graduate.");
    expect(text()).toMatch(/nobody.*can edit these words/i);
    expect(text()).toContain("Enroll in community college");
    expect(text()).toContain("Algebra II");

    const blockquote = container!.querySelector("blockquote")!;
    expect(blockquote.textContent).toContain("I want to study graphic design after I graduate.");
  });
});

describe("StudentTransition — global states", () => {
  it("renders NotEnabledState honestly when the tenant hasn't cut over", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({
      status: "error",
      error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "not enabled", ref: "x" },
    });
    await render(<StudentTransition learnerId={L1} />);
    expect(text()).toMatch(/canonical iep plane not enabled/i);
  });
});
