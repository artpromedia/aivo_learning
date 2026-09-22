// @vitest-environment jsdom
/**
 * D01 §3 / C07 — verifier probes for the consent binding states, driven
 * through the REAL `FamilyConsent` page (transport mocked to the exact
 * Result shapes `callCanonical` produces from iep-svc's envelopes).
 *
 * Each probe targets a claim the implementation report makes but the
 * shipped suites do not pin directly:
 *   - a 409 `CONSENT_REFERENCE_INVALID` on DECLINE renders the service's
 *     sentence + code, takes focus, re-reads the chain, and leaves the row
 *     pending (never a recorded decline);
 *   - a refused REVOKE (403 `CONSENT_DECISION_DENIED`) renders the alert on
 *     the decided row, keeps the row granted, does not re-read, and keeps
 *     the half-written revoke reason;
 *   - the stale-grant refusal alert receives focus even though the chain is
 *     re-read in the same tick;
 *   - on a stale row a DECLINE is still allowed and only the server's
 *     response row changes the state;
 *   - an unreadable row leaks nothing from the foreign reference anywhere
 *     in the DOM (attributes included), and a stale row with no numbered
 *     active version never borrows the overview's number;
 *   - `binding.state = null` (nothing outstanding) shows no binding chrome;
 *   - two rapid clicks on one decision button submit once.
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

/* iep-svc lib/consent-binding.ts CONSENT_REFUSALS — verbatim. */
const DENIED_MESSAGE =
  "You can't decide this consent. Decision authority for this learner's consents belongs to someone else right now. If you believe this is not correct, contact the school team who manages this plan.";
const STALE_MESSAGE =
  "The plan has been updated since this consent was requested, so this request no longer describes the current record. It can't be granted as-is; the school team needs to request consent again against the current plan.";
const INVALID_MESSAGE =
  "This consent references a plan or version that is not this learner's current record. The school team must correct the request before it can be decided.";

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

describe("D01 IEP probe — refusals the shipped suites do not pin", () => {
  it("409 CONSENT_REFERENCE_INVALID on DECLINE: verbatim sentence + mono code, focus on the alert, chain re-read, row still pending", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [base({})] });
    decideConsent.mockResolvedValue({
      status: "error",
      error: { code: "CONSENT_REFERENCE_INVALID", message: INVALID_MESSAGE, ref: "AIVO-IEP-CANONICAL-409" },
    });
    await render();
    await act(async () => {
      findButton("Decline")!.click();
    });
    await flush();
    expect(decideConsent).toHaveBeenCalledWith("c-amend", "declined");
    const alert = row("c-amend").querySelector<HTMLElement>('[role="alert"]')!;
    expect(alert.textContent).toContain(INVALID_MESSAGE);
    expect(alert.querySelector(".font-mono")!.textContent).toBe("CONSENT_REFERENCE_INVALID");
    expect(document.activeElement).toBe(alert);
    // No transferred-rights hint on a reference refusal — the page does not guess a case.
    expect(alert.textContent).not.toContain("If decision rights have transferred");
    expect(listConsents).toHaveBeenCalledTimes(2);
    expect(container.textContent).not.toContain("Consent declined");
    expect(findButton("Grant consent")).toBeTruthy();
    expect(findButton("Decline")).toBeTruthy();
  });

  it("403 CONSENT_DECISION_DENIED on REVOKE: alert on the decided row with focus + hint, still granted, no re-read, the typed reason is kept", async () => {
    listConsents.mockResolvedValue({
      status: "success",
      data: [base({ id: "c-granted", state: "granted", decidedAt: "2026-09-12T10:00:00.000Z" })],
    });
    revokeConsent.mockResolvedValue({
      status: "error",
      error: { code: "CONSENT_DECISION_DENIED", message: DENIED_MESSAGE, ref: "AIVO-IEP-CANONICAL-403" },
    });
    await render();
    await act(async () => {
      findButton("Revoke this consent")!.click();
    });
    const reason = container.querySelector<HTMLTextAreaElement>("#revoke-reason-c-granted")!;
    await act(async () => {
      setValue(reason, "We moved districts");
    });
    await act(async () => {
      findButton("Confirm revoke")!.click();
    });
    await flush();
    expect(revokeConsent).toHaveBeenCalledWith("c-granted", "We moved districts");
    const alert = row("c-granted").querySelector<HTMLElement>('[role="alert"]')!;
    expect(alert.textContent).toContain(DENIED_MESSAGE);
    expect(alert.querySelector(".font-mono")!.textContent).toBe("CONSENT_DECISION_DENIED");
    expect(alert.textContent).toContain("If decision rights have transferred to your student");
    expect(document.activeElement).toBe(alert);
    expect(listConsents).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("Granted");
    expect(container.textContent).not.toContain("Consent revoked");
    expect(container.querySelector<HTMLTextAreaElement>("#revoke-reason-c-granted")!.value).toBe("We moved districts");
  });

  it("stale-grant refusal: the alert takes focus even though the chain is re-read in the same tick, and the row stays pending", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v9", versionNumber: 9 }) });
    listConsents.mockResolvedValue({ status: "success", data: [base({ binding: STALE })] });
    decideConsent.mockResolvedValue({
      status: "error",
      error: { code: "CONSENT_BINDING_STALE", message: STALE_MESSAGE, ref: "AIVO-IEP-CANONICAL-409" },
    });
    await render();
    await act(async () => {
      findButton("Grant consent")!.click();
    });
    await flush();
    const alert = row("c-amend").querySelector<HTMLElement>('[role="alert"]')!;
    expect(document.activeElement).toBe(alert);
    expect(listConsents).toHaveBeenCalledTimes(2);
    expect(row("c-amend").getAttribute("data-consent-binding")).toBe("stale");
    expect(row("c-amend").querySelector('[data-consent-binding-notice="stale"]')).toBeTruthy();
    expect(container.textContent).not.toContain("Consent granted");
  });

  it("stale row: DECLINE is allowed; the state flips only from the server's response row, after which the stale chrome is gone", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v9", versionNumber: 9 }) });
    const declined = base({ state: "declined", decidedAt: "2026-09-12T10:00:00.000Z", binding: { ...STALE, state: null } });
    listConsents.mockResolvedValueOnce({ status: "success", data: [base({ binding: STALE })] }).mockResolvedValue({ status: "success", data: [declined] });
    decideConsent.mockResolvedValue({ status: "success", data: declined });
    await render();
    await act(async () => {
      findButton("Decline")!.click();
    });
    await flush();
    expect(decideConsent).toHaveBeenCalledWith("c-amend", "declined");
    expect(container.textContent).toContain("Declined");
    expect(container.querySelector('[data-consent-binding-notice="stale"]')).toBeNull();
    expect(container.querySelector("[data-binding-pill]")).toBeNull();
    expect(row("c-amend").getAttribute("data-consent-binding")).toBe("none");
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("unreadable row: the foreign plan/version ids appear nowhere in the DOM (attributes included); no number, no stale claim", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v3", versionNumber: 3 }) });
    listConsents.mockResolvedValue({
      status: "success",
      data: [
        base({
          planId: "pfor3ign-0000-4000-8000-000000000009",
          versionId: "vfor3ign-0000-4000-8000-000000000009",
          boundChange: null,
          binding: null,
        }),
      ],
    });
    await render();
    const html = container.innerHTML;
    expect(html).not.toContain("pfor3ign");
    expect(html).not.toContain("vfor3ign");
    expect(container.textContent).not.toMatch(/[Vv]ersion \d/);
    expect(container.textContent).toContain("The change isn't readable here");
    expect(container.textContent).not.toContain("Plan changed");
    expect(container.textContent).toContain(AMENDMENT_TEXT);
  });

  it("stale with an unnumbered active version: 'The plan has moved on' — the overview's number is never borrowed", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v9", versionNumber: 9 }) });
    listConsents.mockResolvedValue({
      status: "success",
      data: [base({ binding: { ...STALE, activeVersionId: null, activeVersionNumber: null } })],
    });
    await render();
    const moved = row("c-amend").querySelector<HTMLElement>('[data-binding-pill="moved"]')!;
    expect(moved.textContent).toContain("The plan has moved on");
    expect(moved.textContent).not.toContain("v9");
    expect(row("c-amend").querySelector('[data-binding-pill="base-superseded"] s')!.textContent).toBe("Base version 7");
  });

  it("binding.state = null (nothing outstanding) on a granted + applied row: no pills, no notice, 'Amendment applied' from the record", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v8", versionNumber: 8 }) });
    listConsents.mockResolvedValue({
      status: "success",
      data: [
        base({
          id: "c-applied",
          state: "granted",
          decidedAt: "2026-09-12T10:00:00.000Z",
          boundChange: { ...BOUND_CHANGE, state: "applied" },
          binding: { ...WAITING, activeVersionId: "v8", activeVersionNumber: 8, state: null },
        }),
      ],
    });
    await render();
    const r = row("c-applied");
    expect(r.getAttribute("data-consent-binding")).toBe("none");
    expect(r.querySelector("[data-binding-pill]")).toBeNull();
    expect(r.querySelector("[data-consent-binding-notice]")).toBeNull();
    expect(r.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!.getAttribute("data-amendment-decision")).toBe("applied");
    expect(container.textContent).not.toContain("Plan changed");
  });

  it("two clicks on Grant as separate DOM events submit ONE decision (the disabled state lands between them)", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [base({})] });
    let settle!: (v: unknown) => void;
    decideConsent.mockReturnValue(new Promise((resolve) => (settle = resolve)));
    await render();
    const grant = findButton("Grant consent")!;
    // Two discrete events: React flushes the `busy` state after the first, so
    // the second finds a disabled button. (Two clicks inside ONE batch would
    // reach the handler twice — the handler has no in-closure guard; the
    // server's `state = 'pending'` UPDATE guard then answers `already_decided`.)
    await act(async () => {
      grant.click();
    });
    expect((findButton("Grant consent") as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      findButton("Grant consent")!.click();
    });
    expect(decideConsent).toHaveBeenCalledTimes(1);
    await act(async () => {
      settle({ status: "success", data: base({ state: "granted", decidedAt: "2026-09-12T10:00:00.000Z" }) });
    });
    await flush();
    expect(decideConsent).toHaveBeenCalledTimes(1);
  });
});
