// @vitest-environment jsdom
/**
 * D01 §3 / C07 — verification round 1 probes, driven through the REAL
 * `FamilyConsent` page (transport mocked to the exact Result shapes
 * `callCanonical` produces from iep-svc's envelopes; next-intl is the real
 * translator over messages/en.json, throwing on a missing key).
 *
 * Each probe targets a claim of the round-1 fix report that no shipped suite
 * pins directly:
 *   - a stale GRANTED consent with no change card (human-authored amendment)
 *     still gets the stale explanation + the safe return, and its revoke
 *     controls stay usable (revoke is never blocked by staleness; the state
 *     flips only from the server's response row);
 *   - the refusal alert is the ONLY element that takes focus (the status
 *     notices never do), and a second refusal on the same row re-focuses it.
 *
 * Two further probes of this round REFUTED the implementation and live in the
 * scratchpad as the fix's regression tests
 * (`<scratchpad>/d01-iep/v1/FamilyConsent.d01-iep-probe-v1-strict.test.tsx`):
 * a WAITING row bound to a later draft than the active version is described
 * with the stale "not the current version; this plan is now on version N"
 * sentence (D01-iep-verify-1 F2), and the stale card's in-page Refresh is a
 * 40px target (F3).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { BoundChangeWire, CanonicalFamilyOverview, ConsentBindingWire, ConsentWire } from "@/lib/api/iepCanonical";

vi.mock("next-intl", async () => {
  const actual = await vi.importActual<typeof import("next-intl")>("next-intl");
  const messages = (await import("../../../../messages/en.json")).default;
  return {
    useTranslations: (ns?: string) =>
      actual.createTranslator({
        locale: "en",
        messages: messages as never,
        namespace: ns as never,
        onError: (error) => {
          throw error;
        },
        getMessageFallback: ({ namespace, key }) => {
          throw new Error(`Missing i18n key: ${namespace}.${key}`);
        },
      }),
  };
});
vi.mock("next/link", () => ({
  default: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) =>
    React.createElement("a", { href, className }, children),
}));

const listConsents = vi.fn();
const decideConsent = vi.fn();
const revokeConsent = vi.fn();
const getCanonicalFamilyOverview = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    listConsents: (...a: unknown[]) => listConsents(...a),
    decideConsent: (...a: unknown[]) => decideConsent(...a),
    revokeConsent: (...a: unknown[]) => revokeConsent(...a),
    getCanonicalFamilyOverview: (...a: unknown[]) => getCanonicalFamilyOverview(...a),
  };
});

import { FamilyConsent } from "./FamilyConsent";

const L1 = "11111111-1111-1111-1111-111111111111";
const REC_ID = "3f2a1c9e-7b41-4d2e-9a10-6c5b8e4d2a77";
const AMENDMENT_TEXT = "I consent to amend the reading fluency goal as described above, effective from the next session.";
const DENIED_MESSAGE =
  "You can't decide this consent. Decision authority for this learner's consents belongs to someone else right now. If you believe this is not correct, contact the school team who manages this plan.";
const STALE_MESSAGE =
  "The plan has been updated since this consent was requested, so this request no longer describes the current record. It can't be granted as-is; the school team needs to request consent again against the current plan.";

const BOUND_CHANGE: BoundChangeWire = {
  recommendationId: REC_ID,
  title: "Reading fluency goal — minutes per session",
  rationale: "Three consecutive probes met the current target.",
  origin: "team_member",
  state: "in_review",
  materiality: "material",
  impact: "Five more minutes of fluency practice per session.",
  baseVersionId: "v7",
  baseVersionNumber: 7,
  patches: [
    {
      kind: "update_goal_target",
      goalId: "90000000-0000-4000-8000-000000000001",
      from: { targetStatement: "15 min" },
      to: { targetStatement: "20 min" },
    },
  ],
  evidenceCount: 3,
  createdAt: "2026-09-10T12:00:00.000Z",
};

const WAITING: ConsentBindingWire = { planId: "p1", versionId: "v7", versionNumber: 7, activeVersionId: "v7", activeVersionNumber: 7, state: "waiting" };
const STALE: ConsentBindingWire = { planId: "p1", versionId: "v7", versionNumber: 7, activeVersionId: "v9", activeVersionNumber: 9, state: "stale" };

const base = (over: Partial<ConsentWire>): ConsentWire => ({
  id: "c-amend",
  learnerId: L1,
  planId: "p1",
  versionId: "v7",
  kind: "amendment",
  state: "pending",
  consentText: AMENDMENT_TEXT,
  requestedAt: "2026-09-12T09:00:00.000Z",
  decidedAt: null,
  decidedByPersonId: null,
  decisionMethod: null,
  revokedAt: null,
  revocationReason: null,
  language: "en",
  linkedRecommendationId: REC_ID,
  boundChange: BOUND_CHANGE,
  binding: WAITING,
  ...over,
});

const overview = (version: { id: string; versionNumber: number }): CanonicalFamilyOverview => ({
  learnerId: L1,
  learnerName: "Jordan Mills",
  version: { ...version, effectiveStart: "2026-01-01", effectiveEnd: null },
  goals: [],
  consentsPending: [],
  notices: [],
  meetings: [],
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v7", versionNumber: 7 }) });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

async function flush() {
  await act(async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  });
}

async function render() {
  await act(async () => {
    root.render(<FamilyConsent learnerId={L1} />);
  });
  await flush();
}

const findButton = (label: string) =>
  Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes(label));

function setValue(el: HTMLElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

const row = (id: string) => container.querySelector<HTMLElement>(`[data-consent-row="${id}"]`)!;

describe("D01 IEP probe v1 — stale state affordances", () => {
  it("a stale GRANTED human-authored consent (no change card) is explained with the safe return, and revoke stays usable", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v9", versionNumber: 9 }) });
    listConsents.mockResolvedValue({
      status: "success",
      data: [base({ id: "c-human", state: "granted", decidedAt: "2026-09-12T10:00:00.000Z", linkedRecommendationId: null, boundChange: null, binding: STALE })],
    });
    revokeConsent.mockResolvedValue({
      status: "success",
      data: base({ id: "c-human", state: "revoked", revokedAt: "2026-09-13T10:00:00.000Z", linkedRecommendationId: null, boundChange: null, binding: { ...STALE, state: null } }),
    });
    await render();
    const r = row("c-human");
    const notice = r.querySelector<HTMLElement>('[data-consent-binding-notice="stale"]')!;
    expect(notice.getAttribute("role")).toBe("status");
    expect(notice.querySelector("a")!.getAttribute("href")).toBe(`/family/${L1}/iep`);
    expect(container.querySelector("[data-amendment-recommendation]")).toBeNull();
    // Revoke is not blocked by staleness (server rule) and flips only from the response row.
    await act(async () => {
      findButton("Revoke this consent")!.click();
    });
    await act(async () => {
      setValue(container.querySelector<HTMLTextAreaElement>("#revoke-reason-c-human")!, "We moved districts");
    });
    await act(async () => {
      findButton("Confirm revoke")!.click();
    });
    await flush();
    expect(revokeConsent).toHaveBeenCalledWith("c-human", "We moved districts");
    expect(container.textContent).toContain("Revoked");
    expect(row("c-human").getAttribute("data-consent-binding")).toBe("none");
    expect(row("c-human").querySelector('[data-consent-binding-notice="stale"]')).toBeNull();
  });
});

describe("D01 IEP probe v1 — focus discipline", () => {
  it("status notices never take focus; the refusal alert does, and a second refusal on the same row re-focuses it", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v9", versionNumber: 9 }) });
    listConsents.mockResolvedValue({ status: "success", data: [base({ binding: STALE })] });
    decideConsent
      .mockResolvedValueOnce({ status: "error", error: { code: "CONSENT_BINDING_STALE", message: STALE_MESSAGE, ref: "AIVO-IEP-CANONICAL-409" } })
      .mockResolvedValueOnce({ status: "error", error: { code: "CONSENT_DECISION_DENIED", message: DENIED_MESSAGE, ref: "AIVO-IEP-CANONICAL-403" } });
    await render();
    const notice = row("c-amend").querySelector<HTMLElement>('[data-consent-binding-notice="stale"]')!;
    expect(notice.hasAttribute("tabindex")).toBe(false);
    expect(document.activeElement).not.toBe(notice);
    await act(async () => {
      findButton("Grant consent")!.click();
    });
    await flush();
    const alert1 = row("c-amend").querySelector<HTMLElement>('[role="alert"]')!;
    expect(document.activeElement).toBe(alert1);
    expect(alert1.getAttribute("data-consent-refusal")).toBe("CONSENT_BINDING_STALE");
    // Move focus away, refuse again: the (new) alert takes focus again.
    await act(async () => {
      findButton("Decline")!.focus();
    });
    expect(document.activeElement).toBe(findButton("Decline"));
    await act(async () => {
      findButton("Decline")!.click();
    });
    await flush();
    const alert2 = row("c-amend").querySelector<HTMLElement>('[role="alert"]')!;
    expect(alert2.getAttribute("data-consent-refusal")).toBe("CONSENT_DECISION_DENIED");
    expect(alert2.querySelector(".font-mono")!.textContent).toBe("CONSENT_DECISION_DENIED");
    expect(document.activeElement).toBe(alert2);
    expect(row("c-amend").querySelectorAll('[role="alert"]').length).toBe(1);
  });
});
