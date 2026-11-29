// @vitest-environment jsdom
/**
 * D03 §2 (A08) — the staff side of the exact-change amendment binding, over
 * the REAL component with mocked transport.
 *
 * The two rules the server actually enforces, pinned here because breaking
 * either produces a 400 the UI cannot recover from:
 *
 *   1. `linkedRecommendationId` must be a `sped_recommendations` uuid
 *      (iep-svc routes/consents.ts L180-187). The picker therefore reads the
 *      canonical `listPlanRecommendations(planId)`, whose ids are that
 *      table's — not family-svc's synthesized `rec-<subject>-<learner>` rows.
 *   2. `planId`/`versionId`, when sent, must equal the linked
 *      recommendation's OWN `planId`/`baseVersionId` (consents.ts L193-196) —
 *      NOT the plan's current active version. The fixtures below deliberately
 *      put the picked recommendation on an EARLIER base version so that
 *      sending the plan head would be a visible failure.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type {
  CanonicalPlanWire,
  CanonicalVersionSummaryWire,
  ConsentWire,
  RecommendationDetailWire,
} from "@/lib/api/iepCanonical";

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

const listConsents = vi.fn();
const listLearnerPlans = vi.fn();
const listPlanVersions = vi.fn();
const listPlanRecommendations = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    listConsents: (...a: unknown[]) => listConsents(...a),
    listLearnerPlans: (...a: unknown[]) => listLearnerPlans(...a),
    listPlanVersions: (...a: unknown[]) => listPlanVersions(...a),
    listPlanRecommendations: (...a: unknown[]) => listPlanRecommendations(...a),
  };
});

const requestConsent = vi.fn();
vi.mock("./canonicalWire", async () => {
  const actual = await vi.importActual<typeof import("./canonicalWire")>("./canonicalWire");
  return { ...actual, requestConsent: (...a: unknown[]) => requestConsent(...a) };
});

import { StaffConsentView } from "./StaffConsentView";

/** iep-svc's own guard on `linkedRecommendationId` (routes/consents.ts L180). */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const L1 = "11111111-1111-1111-1111-111111111111";
const PLAN_ID = "22222222-2222-2222-2222-222222222222";
const V4_ID = "44444444-4444-4444-4444-444444444444"; // the plan's CURRENT active version
const V3_ID = "33333333-3333-3333-3333-333333333333"; // superseded — and REC_A's base
const REC_A_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const REC_B_ID = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";
const REC_APPLIED_ID = "cccccccc-3333-4333-8333-cccccccccccc";

const PLAN: CanonicalPlanWire = {
  id: PLAN_ID,
  learnerId: L1,
  lifecycleState: "active",
  activeVersionId: V4_ID,
  effectiveStart: "2026-01-05",
  effectiveEnd: null,
  annualReviewDue: null,
  reevaluationDue: null,
  rightsTransferredAt: null,
};

const version = (over: Partial<CanonicalVersionSummaryWire>): CanonicalVersionSummaryWire => ({
  id: V4_ID,
  planId: PLAN_ID,
  versionNumber: 4,
  state: "active",
  reason: "annual_review",
  effectiveStart: "2026-01-05",
  effectiveEnd: null,
  activatedAt: "2026-01-05T00:00:00.000Z",
  supersededAt: null,
  amendmentOfVersionId: null,
  contentHash: "hash4",
  ...over,
});

const VERSIONS = [version({ id: V3_ID, versionNumber: 3, state: "superseded", contentHash: "hash3" }), version({})];

const rec = (over: Partial<RecommendationDetailWire>): RecommendationDetailWire => ({
  id: REC_A_ID,
  planId: PLAN_ID,
  learnerId: L1,
  // Deliberately the SUPERSEDED version: an amendment is drafted against the
  // base it was computed on, which is exactly what the consent must bind to.
  baseVersionId: V3_ID,
  baseVersionHash: "hash3",
  origin: "iep_agent",
  title: "Extend reading response time",
  rationale: "Three probes show the learner needs longer to answer.",
  reasonCodes: ["progress_below_target"],
  evidence: [
    { evidenceId: "e1111111-1111-4111-8111-111111111111", kind: "goal_observation" },
    { evidenceId: "e2222222-2222-4222-8222-222222222222", kind: "assessment" },
  ],
  sufficiency: "sufficient",
  materiality: "material",
  patches: [
    {
      kind: "update_goal_target",
      goalId: "90000000-0000-4000-8000-000000000001",
      from: { targetStatement: "60 seconds" },
      to: { targetStatement: "90 seconds" },
    },
  ],
  requiredChain: [],
  impact: "More response time on comprehension checks.",
  expiresAt: null,
  state: "open",
  createdAt: "2026-04-01T00:00:00.000Z",
  ...over,
});

const REC_A = rec({});
const REC_B = rec({
  id: REC_B_ID,
  baseVersionId: V4_ID,
  baseVersionHash: "hash4",
  origin: "team_member",
  title: "Slow the fractions unit",
  state: "in_review",
  impact: "Four weeks instead of two on the fractions unit.",
  patches: [
    {
      kind: "update_goal_target",
      goalId: "90000000-0000-4000-8000-000000000002",
      from: { targetStatement: "2 weeks" },
      to: { targetStatement: "4 weeks" },
    },
  ],
});
/** `sped_recommendations.state === "applied"` is history: never offered for a NEW binding. */
const REC_APPLIED = rec({ id: REC_APPLIED_ID, title: "Already applied change", state: "applied", baseVersionId: V4_ID });

const consent = (over: Partial<ConsentWire>): ConsentWire => ({
  id: "c-old",
  learnerId: L1,
  planId: PLAN_ID,
  versionId: V4_ID,
  linkedRecommendationId: null,
  kind: "amendment",
  state: "granted",
  consentText: "Consent for the May amendment.",
  requestedAt: "2026-05-01T00:00:00.000Z",
  decidedAt: "2026-05-02T00:00:00.000Z",
  decidedByPersonId: "u-parent",
  decisionMethod: "digital_signature",
  revokedAt: null,
  revocationReason: null,
  language: "en",
  ...over,
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  listConsents.mockResolvedValue({ status: "success", data: [consent({ linkedRecommendationId: REC_B_ID })] });
  listLearnerPlans.mockResolvedValue({ status: "success", data: [PLAN] });
  listPlanVersions.mockResolvedValue({ status: "success", data: VERSIONS });
  listPlanRecommendations.mockResolvedValue({ status: "success", data: [REC_A, REC_B, REC_APPLIED] });
  requestConsent.mockResolvedValue({ status: "success", data: consent({ id: "c-new" }) });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

function setValue(el: HTMLElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? window.HTMLSelectElement.prototype
        : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

const text = () => container.textContent ?? "";
const button = (label: string) => Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes(label));
const radios = () => Array.from(container.querySelectorAll<HTMLInputElement>('input[type="radio"]'));

async function flush() {
  await act(async () => {
    for (let i = 0; i < 24; i++) await Promise.resolve();
  });
}

async function renderView() {
  await act(async () => {
    root.render(<StaffConsentView learnerId={L1} />);
  });
  await flush();
}

/** Render, open the request panel and switch the kind to `amendment`. */
async function openAmendmentRequest() {
  await renderView();
  await act(async () => {
    button("Request a consent")!.click();
  });
  await act(async () => {
    setValue(container.querySelector("select")!, "amendment");
  });
  await flush();
}

describe("StaffConsentView — initial services consent", () => {
  async function sendInitialServicesRequest() {
    await renderView();
    await act(async () => button("Request a consent")!.click());
    await act(async () => setValue(container.querySelector("select")!, "initial_services"));
    await act(async () => setValue(container.querySelector("textarea")!, "I consent to the services in this IEP."));
    await act(async () => button("Send the consent request")!.click());
    await flush();
  }

  it("pins initial-services consent to the plan's draft for activation", async () => {
    listLearnerPlans.mockResolvedValue({ status: "success", data: [{ ...PLAN, lifecycleState: "approved", activeVersionId: null }] });
    listPlanVersions.mockResolvedValue({ status: "success", data: [version({ state: "draft" }), VERSIONS[0]] });

    await sendInitialServicesRequest();

    expect(requestConsent).toHaveBeenCalledOnce();
    expect(requestConsent).toHaveBeenCalledWith(L1, {
      kind: "initial_services", consentText: "I consent to the services in this IEP.", planId: PLAN_ID, versionId: V4_ID,
    });
  });

  it("refuses to send unbound initial-services consent when there is no eligible draft", async () => {
    await sendInitialServicesRequest();

    expect(requestConsent).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("The consent request was not recorded.");
  });
});

describe("StaffConsentView — A08 recommendation picker", () => {
  it("lists the plan's outstanding canonical recommendations, with the typed change and its impact", async () => {
    await openAmendmentRequest();
    // The CANONICAL read, keyed by plan — the id space the consent write validates against.
    expect(listPlanRecommendations).toHaveBeenCalledWith(PLAN_ID);
    expect(text()).toContain("Recommendation this amendment decides");
    expect(text()).toContain("Extend reading response time");
    // Read straight out of `RecommendationDetailWire.patches`, not a blurb.
    expect(text()).toContain("Target statement");
    expect(text()).toContain("60 seconds → 90 seconds");
    expect(text()).toContain("More response time on comprehension checks.");
    expect(text()).toContain("Slow the fractions unit");
    expect(text()).toContain("2 weeks → 4 weeks");
    // `sped_recommendations.state`: only open/in_review are outstanding.
    expect(text()).toContain("In review");
    expect(text()).not.toContain("Already applied change");
    expect(radios()).toHaveLength(2);
    // With a real list there is no free-text id box and no fallback note.
    expect(text()).not.toContain("Enter the recommendation id by hand instead");
  });

  it("binds the recommendation's OWN base version, and flags that it is behind the plan head", async () => {
    await openAmendmentRequest();
    await act(async () => {
      radios()[0]!.click();
    });
    expect(radios()[0]!.checked).toBe(true);
    // `sped_recommendations.base_version_id` — NOT the plan's active version.
    const baseVersion = container.querySelector(`[data-base-version-id="${V3_ID}"]`);
    expect(baseVersion).not.toBeNull();
    expect(baseVersion!.textContent).toContain("Version 3 — the version this recommendation was drafted against.");
    expect(baseVersion!.textContent).toContain("the plan is now on version 4");
    // The plan head is never silently substituted for the recommendation's base.
    expect(container.querySelector(`[data-base-version-id="${V4_ID}"]`)).toBeNull();
  });

  it("submits the recommendation's own uuid, planId and baseVersionId — the exact triple the server validates", async () => {
    await openAmendmentRequest();
    await act(async () => {
      radios()[0]!.click();
    });
    await act(async () => {
      setValue(container.querySelector("textarea")!, "I agree to extend the reading response time.");
    });
    await act(async () => {
      button("Send the consent request")!.click();
    });
    await flush();
    expect(requestConsent).toHaveBeenCalledTimes(1);
    expect(requestConsent).toHaveBeenCalledWith(L1, {
      kind: "amendment",
      consentText: "I agree to extend the reading response time.",
      linkedRecommendationId: REC_A_ID,
      planId: PLAN_ID,
      // The recommendation's base version. Sending V4_ID here is the 400 the
      // server raises on `versionId !== rec.baseVersionId`.
      versionId: V3_ID,
    });
    const sent = requestConsent.mock.calls[0]![1] as { linkedRecommendationId: string; versionId: string };
    expect(sent.linkedRecommendationId).toMatch(UUID_RE);
    expect(sent.versionId).not.toBe(V4_ID);
    // Never optimistic: the new row arrives from a fresh server read.
    expect(listConsents).toHaveBeenCalledTimes(2);
  });

  it("blocks an amendment request that has no recommendation picked", async () => {
    await openAmendmentRequest();
    await act(async () => {
      setValue(container.querySelector("textarea")!, "I agree to a change.");
    });
    await act(async () => {
      button("Send the consent request")!.click();
    });
    await flush();
    expect(requestConsent).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')!.textContent).toContain(
      "An amendment consent must be tied to the specific recommendation being decided.",
    );
  });
});

describe("StaffConsentView — the manual fallback", () => {
  it("appears when the plan genuinely has no outstanding recommendation", async () => {
    listPlanRecommendations.mockResolvedValue({ status: "success", data: [REC_APPLIED] });
    await openAmendmentRequest();
    expect(radios()).toHaveLength(0);
    expect(text()).toContain("This plan has no outstanding recommendation to bind an amendment to.");
    expect(text()).toContain("Enter the recommendation id by hand instead");
    expect(text()).toContain("The server takes the plan and base version from the recommendation record itself.");
  });

  it("distinguishes a failed read from an empty one", async () => {
    listPlanRecommendations.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "nope" } });
    await openAmendmentRequest();
    expect(text()).toContain("This plan's recommendations could not be read.");
    expect(text()).not.toContain("has no outstanding recommendation");
    expect(text()).toContain("Enter the recommendation id by hand instead");
  });

  it("says so when the learner has no canonical plan at all", async () => {
    listLearnerPlans.mockResolvedValue({ status: "success", data: [] });
    await openAmendmentRequest();
    expect(text()).toContain("no canonical IEP plan yet");
    // With no plan there is nothing to read recommendations for.
    expect(listPlanRecommendations).not.toHaveBeenCalled();
  });

  it("sends a hand-typed id ALONE, letting the server derive plan + base version", async () => {
    listPlanRecommendations.mockResolvedValue({ status: "success", data: [] });
    await openAmendmentRequest();
    const idField = container.querySelector<HTMLInputElement>('input:not([type="radio"])')!;
    await act(async () => {
      setValue(idField, REC_A_ID);
    });
    await act(async () => {
      setValue(container.querySelector("textarea")!, "I agree to the change.");
    });
    await act(async () => {
      button("Send the consent request")!.click();
    });
    await flush();
    // No planId / versionId: this surface does not know them, and guessing is
    // exactly what the server's mismatch 400 exists to catch.
    expect(requestConsent).toHaveBeenCalledWith(L1, {
      kind: "amendment",
      consentText: "I agree to the change.",
      linkedRecommendationId: REC_A_ID,
    });
  });
});

describe("StaffConsentView — the bound change on an existing consent", () => {
  it("reports waiting, and names applying the amendment as the next action", async () => {
    // Granted consent on the CURRENT version, bound to a recommendation that
    // `sped_recommendations.state` still reports as in_review.
    listConsents.mockResolvedValue({
      status: "success",
      data: [consent({ id: "c-waiting", state: "granted", versionId: V4_ID, linkedRecommendationId: REC_B_ID })],
    });
    await renderView();
    const panel = container.querySelector("[data-amendment-decision]")!;
    expect(panel.getAttribute("data-amendment-decision")).toBe("waiting");
    expect(panel.textContent).toContain("Waiting on prerequisite");
    expect(panel.textContent).toContain("Slow the fractions unit");
    expect(panel.textContent).toContain("Apply the amendment to the plan");
  });

  it("reports applied from the recommendation's own state, not from the consent", async () => {
    listConsents.mockResolvedValue({
      status: "success",
      // Bound to an APPLIED recommendation while the consent still names the
      // superseded version — applying minted the new one, so this is not stale.
      data: [consent({ id: "c-applied", state: "granted", versionId: V3_ID, linkedRecommendationId: REC_APPLIED_ID })],
    });
    await renderView();
    const panel = container.querySelector("[data-amendment-decision]")!;
    expect(panel.getAttribute("data-amendment-decision")).toBe("applied");
    expect(panel.textContent).toContain("Amendment applied");
    expect(panel.textContent).not.toContain("Plan changed");
  });

  it("never lets another recommendation report on this consent's chain", async () => {
    listConsents.mockResolvedValue({
      status: "success",
      data: [
        consent({
          id: "c-foreign",
          state: "granted",
          versionId: V4_ID,
          // A binding no row in the list matches: the applied recommendation
          // sitting next to it must not be read as satisfying this consent.
          linkedRecommendationId: "dddddddd-4444-4444-8444-dddddddddddd",
        }),
      ],
    });
    await renderView();
    const panel = container.querySelector("[data-amendment-decision]")!;
    expect(panel.getAttribute("data-amendment-decision")).toBe("granted");
    expect(panel.textContent).not.toContain("Amendment applied");
    expect(panel.textContent).toContain("not in this plan's list");
  });

  it("reports an unread recommendation list as unread, not as a missing recommendation", async () => {
    listPlanRecommendations.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "nope" } });
    listConsents.mockResolvedValue({
      status: "success",
      data: [consent({ id: "c-unread", state: "granted", versionId: V4_ID, linkedRecommendationId: REC_B_ID })],
    });
    await renderView();
    const panel = container.querySelector("[data-amendment-decision]")!;
    // A read that failed proves nothing about the binding, so the panel must
    // not claim the recommendation is absent from the plan.
    expect(panel.textContent).toContain("could not be read");
    expect(panel.textContent).not.toContain("not in this plan's list");
    // And no recommendation-backed state is claimed from a list we never got.
    expect(panel.getAttribute("data-amendment-decision")).toBe("granted");
  });

  it("reads the bound change from the consent wire itself when it is there, even if the recommendation list could not be read", async () => {
    // `ConsentWire.boundChange` (iep-svc routes/consents.ts `attachBoundChanges`)
    // is the server's own answer for THIS row, so a failed list read costs
    // nothing: the title and the recommendation-backed state still render.
    listPlanRecommendations.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "nope" } });
    listConsents.mockResolvedValue({
      status: "success",
      data: [
        consent({
          id: "c-wire",
          state: "granted",
          versionId: V4_ID,
          linkedRecommendationId: REC_B_ID,
          boundChange: {
            recommendationId: REC_B_ID,
            title: REC_B.title,
            rationale: REC_B.rationale,
            origin: REC_B.origin,
            state: "in_review",
            materiality: REC_B.materiality,
            impact: REC_B.impact,
            baseVersionId: V4_ID,
            baseVersionNumber: 4,
            patches: REC_B.patches,
            evidenceCount: REC_B.evidence.length,
            createdAt: REC_B.createdAt,
          },
        }),
      ],
    });
    await renderView();
    const panel = container.querySelector("[data-amendment-decision]")!;
    expect(panel.getAttribute("data-amendment-decision")).toBe("waiting");
    expect(panel.textContent).toContain("Slow the fractions unit");
    expect(panel.textContent).not.toContain("could not be read");
    expect(panel.textContent).not.toContain("not in this plan's list");
  });

  it("shows no bound-change panel for a consent that carries no binding", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [consent({ kind: "initial_services", linkedRecommendationId: null })] });
    await renderView();
    expect(container.querySelector("[data-amendment-decision]")).toBeNull();
  });
});
