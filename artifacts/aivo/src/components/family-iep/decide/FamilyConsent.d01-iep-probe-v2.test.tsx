// @vitest-environment jsdom
/**
 * D01 §3 / C07 — verifier probes, round 2 (kept: each one passes against the
 * fixed tree and pins a path the shipped suites do not).
 *
 *   1. The real-life stale path: a row READ as `waiting`, the plan moves, the
 *      guardian grants → 409 `CONSENT_BINDING_STALE` → the alert takes focus
 *      AND the re-read flips the row's chrome to the server's new verdict
 *      (struck base version, "Plan has moved to v9", stale notice with the
 *      safe return, card `stale`) — the row stays pending, nothing applied.
 *   2. On the plan's current record (`FamilyIepCanonical`, the stale state's
 *      safe-return destination) the WAITING state renders the exact from → to
 *      as `<del>`/`<ins>` ABOVE the verbatim consent text, from the row's own
 *      `boundChange.patches` — the same as the consent page.
 *   3. A refused REVOKE on the consent page (`CONSENT_DECISION_DENIED`) keeps
 *      the row granted, keeps the typed reason, focuses the alert, and issues
 *      no re-read.
 *
 * next-intl is the REAL translator over messages/en.json, throwing on a
 * missing key.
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
import { FamilyIepCanonical } from "@/components/iep-canonical/FamilyIepCanonical";

const L1 = "11111111-1111-1111-1111-111111111111";
const REC_ID = "3f2a1c9e-7b41-4d2e-9a10-6c5b8e4d2a77";
const AMENDMENT_TEXT = "I consent to amend the reading fluency goal as described above, effective from the next session.";
const STALE_MESSAGE =
  "The plan has been updated since this consent was requested, so this request no longer describes the current record. It can't be granted as-is; the school team needs to request consent again against the current plan.";
const DENIED_MESSAGE =
  "You can't decide this consent. Decision authority for this learner's consents belongs to someone else right now. If you believe this is not correct, contact the school team who manages this plan.";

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

async function render(page: "consent" | "record") {
  await act(async () => {
    root.render(page === "consent" ? <FamilyConsent learnerId={L1} /> : <FamilyIepCanonical learnerId={L1} />);
  });
  await flush();
}

const findButton = (label: string) =>
  Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes(label));
const row = (id: string) => container.querySelector<HTMLElement>(`[data-consent-row="${id}"]`)!;
const card = () => container.querySelector<HTMLElement>(`[data-amendment-recommendation="${REC_ID}"]`)!;

function setValue(el: HTMLElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("D01 IEP probe v2 — the plan moves under a waiting row", () => {
  for (const page of ["consent", "record"] as const) {
    it(`${page}: read as waiting → grant refused CONSENT_BINDING_STALE → alert focused AND the re-read flips the chrome to the server's stale verdict; still pending`, async () => {
      listConsents
        .mockResolvedValueOnce({ status: "success", data: [base({})] })
        .mockResolvedValue({ status: "success", data: [base({ binding: STALE })] });
      getCanonicalFamilyOverview
        .mockResolvedValueOnce({ status: "success", data: overview({ id: "v7", versionNumber: 7 }) })
        .mockResolvedValue({ status: "success", data: overview({ id: "v9", versionNumber: 9 }) });
      decideConsent.mockResolvedValue({
        status: "error",
        error: { code: "CONSENT_BINDING_STALE", message: STALE_MESSAGE, ref: "AIVO-IEP-CANONICAL-409" },
      });
      await render(page);
      // Read as waiting: no stale chrome yet.
      expect(row("c-amend").getAttribute("data-consent-binding")).toBe("waiting");
      expect(row("c-amend").querySelector('[data-consent-binding-notice]')).toBeNull();
      expect(card().getAttribute("data-amendment-decision")).toBe("requested");

      await act(async () => {
        findButton("Grant consent")!.click();
      });
      await flush();

      const r = row("c-amend");
      const alert = r.querySelector<HTMLElement>('[role="alert"]')!;
      expect(alert.getAttribute("data-consent-refusal")).toBe("CONSENT_BINDING_STALE");
      expect(alert.querySelector("p")!.textContent).toBe(STALE_MESSAGE);
      expect(alert.querySelector(".font-mono")!.textContent).toBe("CONSENT_BINDING_STALE");
      expect(document.activeElement).toBe(alert);
      // The re-read owns the row now: the server's stale verdict is what the chrome shows.
      expect(listConsents).toHaveBeenCalledTimes(2);
      expect(r.getAttribute("data-consent-binding")).toBe("stale");
      expect(r.querySelector('[data-binding-pill="base-superseded"] s')!.textContent).toBe("Base version 7");
      expect(r.querySelector('[data-binding-pill="moved"]')!.textContent).toContain("Plan has moved to v9");
      const notice = r.querySelector<HTMLElement>('[data-consent-binding-notice="stale"]')!;
      expect(notice.getAttribute("role")).toBe("status");
      expect(notice.querySelector(page === "consent" ? "a" : '[data-consent-binding-return="refresh"]')).not.toBeNull();
      expect(card().getAttribute("data-amendment-decision")).toBe("stale");
      expect(card().textContent).toContain("Version 7 — not the current version; this plan is now on version 9");
      // Never a silent apply: still pending, both equal controls, nothing granted.
      expect(container.textContent).not.toContain("Consent granted");
      expect(container.textContent).not.toContain("Amendment applied");
      expect((findButton("Grant consent") as HTMLButtonElement).disabled).toBe(false);
      expect((findButton("Decline") as HTMLButtonElement).disabled).toBe(false);
      // The verbatim text is unchanged and still governs.
      expect(r.textContent).toContain(AMENDMENT_TEXT);
    });
  }
});

describe("D01 IEP probe v2 — the current record renders the waiting state's exact change", () => {
  it("record page: <del>15 min</del> → <ins>20 min</ins> above the verbatim text, base version from binding.versionNumber, equal buttons", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [base({})] });
    await render("record");
    const r = row("c-amend");
    expect(r.getAttribute("data-consent-binding")).toBe("waiting");
    expect(r.querySelector('[data-binding-pill="base"]')!.textContent).toBe("Base version 7");
    expect(r.querySelector('[data-binding-pill="waiting"]')!.textContent).toContain("Awaiting your decision");
    const dd = r.querySelector<HTMLElement>('[data-change-from="15 min"]')!;
    expect(dd.querySelector("del")!.textContent).toBe("15 min");
    expect(dd.querySelector("del")!.className).toContain("line-through");
    expect(dd.querySelector("ins")!.textContent).toBe("20 min");
    expect(dd.textContent).toBe("15 min → 20 min");
    const html = r.innerHTML;
    expect(html.indexOf("15 min")).toBeLessThan(html.indexOf(AMENDMENT_TEXT));
    expect(r.textContent).toContain(AMENDMENT_TEXT);
    const grant = findButton("Grant consent")!;
    const decline = findButton("Decline")!;
    expect(grant.className).toContain("min-h-[44px]");
    expect(decline.className).toContain("min-h-[44px]");
    expect(grant.className.replace(/border-emerald-600 text-emerald-700 hover:bg-emerald-50/, "")).toBe(
      decline.className.replace(/border-slate-500 text-slate-700 hover:bg-slate-50/, ""),
    );
    expect(container.textContent).not.toContain("Plan changed");
    expect(container.textContent).not.toContain("readable here");
  });
});

describe("D01 IEP probe v2 — a refused revoke on the consent page", () => {
  it("403 CONSENT_DECISION_DENIED on revoke: alert focused with sentence + code, row still granted, typed reason kept, no re-read", async () => {
    listConsents.mockResolvedValue({
      status: "success",
      data: [base({ id: "c-g", state: "granted", decidedAt: "2026-09-12T10:00:00.000Z", linkedRecommendationId: null, boundChange: null })],
    });
    revokeConsent.mockResolvedValue({
      status: "error",
      error: { code: "CONSENT_DECISION_DENIED", message: DENIED_MESSAGE, ref: "AIVO-IEP-CANONICAL-403" },
    });
    await render("consent");
    await act(async () => {
      findButton("Revoke this consent")!.click();
    });
    const textarea = container.querySelector<HTMLTextAreaElement>("#revoke-reason-c-g")!;
    await act(async () => {
      setValue(textarea, "We moved districts");
    });
    await act(async () => {
      findButton("Confirm revoke")!.click();
    });
    await flush();
    expect(revokeConsent).toHaveBeenCalledWith("c-g", "We moved districts");
    const alert = row("c-g").querySelector<HTMLElement>('[role="alert"]')!;
    expect(alert.getAttribute("data-consent-refusal")).toBe("CONSENT_DECISION_DENIED");
    expect(alert.querySelector("p")!.textContent).toBe(DENIED_MESSAGE);
    expect(alert.querySelector(".font-mono")!.textContent).toBe("CONSENT_DECISION_DENIED");
    expect(document.activeElement).toBe(alert);
    expect(alert.textContent).toContain("If decision rights have transferred to your student");
    expect(container.textContent).toContain("Granted");
    expect(container.textContent).not.toContain("Revoked");
    expect(container.querySelector<HTMLTextAreaElement>("#revoke-reason-c-g")!.value).toBe("We moved districts");
    expect(listConsents).toHaveBeenCalledTimes(1);
  });
});
