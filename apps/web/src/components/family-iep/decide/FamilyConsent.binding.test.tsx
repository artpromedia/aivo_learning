// @vitest-environment jsdom
/**
 * D01 §3 — IEP exact-change & base-version binding (contract C07), driven
 * through the REAL `FamilyConsent` page from a mocked transport that answers
 * exactly what iep-svc answers:
 *
 *   - Waiting (bound amendment): `binding.state="waiting"` + the server's
 *     `binding.versionNumber` → "Base version N" + "Awaiting your decision";
 *     the exact from → to (text + line-through, `<del>`/`<ins>`) ABOVE the
 *     verbatim consent text; two equal buttons → one route; no default.
 *   - Stale reference: `binding.state="stale"` (activeVersionId ≠ versionId)
 *     → explained (`role="status"`) with a safe return to the current record;
 *     the server's 409 `CONSENT_BINDING_STALE` on a grant is rendered
 *     verbatim, the row stays pending (never a silent apply), and a
 *     half-written revoke reason survives the refresh.
 *   - Invalid / foreign reference: `binding = null` on a row that names a
 *     reference → "The change isn't readable here"; no version number, no
 *     plan or change handle quoted from the foreign row; the verbatim text
 *     still governs and the decision is still the reader's.
 *   - Decision denied: 403 `CONSENT_DECISION_DENIED` → the service's own
 *     sentence + code (mono), `role="alert"`, focus on the alert; never a
 *     recorded decision; no claim about which transferred-rights case applies.
 *
 * next-intl is the REAL translator over messages/en.json, set to throw on a
 * missing key, so what renders here is what renders in production for `en`.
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

/* The verbatim refusal sentences iep-svc answers with (lib/consent-binding.ts CONSENT_REFUSALS). */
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

describe("FamilyConsent — waiting (bound amendment)", () => {
  it("renders the server's base version, 'Awaiting your decision', and the exact from → to above the verbatim text", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [base({})] });
    await render();
    const r = row("c-amend");
    expect(r.getAttribute("data-consent-binding")).toBe("waiting");
    // `binding.versionNumber` — the server's number, as a pill with words.
    expect(r.querySelector('[data-binding-pill="base"]')!.textContent).toBe("Base version 7");
    expect(r.querySelector('[data-binding-pill="waiting"]')!.textContent).toContain("Awaiting your decision");
    // The exact change: prior value as deleted text (line-through), proposed value as inserted text, arrow as text.
    const dd = r.querySelector<HTMLElement>('[data-change-from="15 min"]')!;
    expect(dd.querySelector("del")!.textContent).toBe("15 min");
    expect(dd.querySelector("del")!.className).toContain("line-through");
    expect(dd.querySelector("ins")!.textContent).toBe("20 min");
    expect(dd.textContent).toBe("15 min → 20 min");
    // Above the verbatim legal text, which still renders byte-for-byte.
    const html = container.innerHTML;
    expect(html.indexOf("15 min")).toBeLessThan(html.indexOf(AMENDMENT_TEXT));
    expect(container.textContent).toContain(AMENDMENT_TEXT);
    // No stale claim, no "not readable" claim.
    expect(container.textContent).not.toContain("Plan changed");
    expect(container.textContent).not.toContain("readable here");
    expect(r.querySelector('[data-consent-binding-notice]')).toBeNull();
  });

  it("two equal buttons → one route, no default; nothing renders as granted before the server answers", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [base({})] });
    let settle!: (v: unknown) => void;
    decideConsent.mockReturnValue(new Promise((resolve) => (settle = resolve)));
    await render();
    const grant = findButton("Grant consent")!;
    const decline = findButton("Decline")!;
    expect(grant.className).toBe(decline.className.replace(/border-slate-500 text-slate-700 hover:bg-slate-50/, "border-emerald-600 text-emerald-700 hover:bg-emerald-50"));
    expect(grant.className).toContain("min-h-[44px]");
    expect(decline.className).toContain("min-h-[44px]");
    expect(grant.hasAttribute("autofocus")).toBe(false);
    expect(decline.hasAttribute("autofocus")).toBe(false);
    expect(document.activeElement).not.toBe(grant);
    await act(async () => {
      grant.click();
    });
    expect(decideConsent).toHaveBeenCalledWith("c-amend", "granted");
    // While the one route is in flight: both disabled, still pending, nothing claimed.
    expect((findButton("Grant consent") as HTMLButtonElement).disabled).toBe(true);
    expect((findButton("Decline") as HTMLButtonElement).disabled).toBe(true);
    expect(container.textContent).not.toContain("Granted");
    expect(findButton("Revoke this consent")).toBeUndefined();
    await act(async () => {
      settle({ status: "success", data: base({ state: "granted", decidedAt: "2026-09-12T10:00:00.000Z" }) });
    });
    await flush();
    // Only now — from the server's response row — does the state read granted.
    expect(container.textContent).toContain("Granted");
    expect(findButton("Revoke this consent")).toBeTruthy();
  });

  it("the server's `waiting` verdict outranks an id comparison the client could have made", async () => {
    // The overview's active version is NOT the bound one (a newer draft is not active yet): still waiting.
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v6", versionNumber: 6 }) });
    listConsents.mockResolvedValue({ status: "success", data: [base({ binding: { ...WAITING, activeVersionId: "v6", activeVersionNumber: 6 } })] });
    await render();
    const card = container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!;
    expect(card.getAttribute("data-amendment-decision")).toBe("requested");
    expect(container.textContent).not.toContain("Plan changed");
    expect(row("c-amend").querySelector('[data-consent-binding-notice]')).toBeNull();
  });
});

describe("FamilyConsent — stale reference", () => {
  it("explains the stale base version with a safe return to the current record, and strikes the base version in text", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v9", versionNumber: 9 }) });
    listConsents.mockResolvedValue({ status: "success", data: [base({ binding: STALE })] });
    await render();
    const r = row("c-amend");
    expect(r.getAttribute("data-consent-binding")).toBe("stale");
    const notice = r.querySelector<HTMLElement>('[data-consent-binding-notice="stale"]')!;
    expect(notice.getAttribute("role")).toBe("status");
    expect(notice.textContent).toContain("This change was written against an earlier version");
    expect(notice.textContent).toContain(
      "The plan has been updated since this request. To keep your decision accurate, review it against the current record.",
    );
    const link = notice.querySelector("a")!;
    expect(link.getAttribute("href")).toBe(`/family/${L1}/iep`);
    expect(link.textContent).toContain("Go to the current record");
    expect(link.className).toContain("min-h-[44px]");
    // Pills: the base version is struck through IN TEXT (`<s>`), and the move is named with the server's number.
    expect(r.querySelector('[data-binding-pill="base-superseded"] s')!.textContent).toBe("Base version 7");
    expect(r.querySelector('[data-binding-pill="moved"]')!.textContent).toContain("Plan has moved to v9");
    // The change card agrees (server verdict), and the version rows use the server's numbers.
    const card = container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!;
    expect(card.getAttribute("data-amendment-decision")).toBe("stale");
    expect(card.textContent).toContain("Version 7 — not the current version; this plan is now on version 9");
    // The decision is still the reader's: both buttons, equal, enabled — the server decides what a grant means.
    expect((findButton("Grant consent") as HTMLButtonElement).disabled).toBe(false);
    expect((findButton("Decline") as HTMLButtonElement).disabled).toBe(false);
  });

  it("a grant against a stale version renders the server's refusal verbatim, re-reads, and never applies", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v9", versionNumber: 9 }) });
    listConsents.mockResolvedValue({ status: "success", data: [base({ binding: STALE })] });
    decideConsent.mockResolvedValue({
      status: "error",
      error: { code: "CONSENT_BINDING_STALE", message: STALE_MESSAGE, ref: "AIVO-IEP-CANONICAL-409" },
    });
    await render();
    expect(listConsents).toHaveBeenCalledTimes(1);
    await act(async () => {
      findButton("Grant consent")!.click();
    });
    await flush();
    const alert = row("c-amend").querySelector<HTMLElement>('[role="alert"]')!;
    expect(alert.textContent).toContain(STALE_MESSAGE);
    expect(alert.querySelector(".font-mono")!.textContent).toBe("CONSENT_BINDING_STALE");
    expect(alert.getAttribute("data-consent-refusal")).toBe("CONSENT_BINDING_STALE");
    // The chain was re-read (the plan moved), the row is still pending, nothing was applied or granted.
    expect(listConsents).toHaveBeenCalledTimes(2);
    expect(container.textContent).not.toContain("Consent granted");
    expect(container.textContent).not.toContain("Amendment applied");
    expect(findButton("Grant consent")).toBeTruthy();
    expect(findButton("Decline")).toBeTruthy();
  });

  it("a half-written revoke reason survives the refresh from the stale notice's row", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v9", versionNumber: 9 }) });
    listConsents.mockResolvedValue({
      status: "success",
      data: [base({ id: "c-granted", state: "granted", decidedAt: "2026-09-12T10:00:00.000Z", binding: STALE })],
    });
    await render();
    const r = row("c-granted");
    expect(r.querySelector('[data-consent-binding-notice="stale"]')).toBeTruthy();
    await act(async () => {
      findButton("Revoke this consent")!.click();
    });
    const reason = container.querySelector<HTMLTextAreaElement>("#revoke-reason-c-granted")!;
    await act(async () => {
      setValue(reason, "I want to talk this through with the team first");
    });
    await act(async () => {
      findButton("Refresh")!.click();
    });
    await flush();
    expect(listConsents).toHaveBeenCalledTimes(2);
    expect(container.querySelector<HTMLTextAreaElement>("#revoke-reason-c-granted")!.value).toBe(
      "I want to talk this through with the team first",
    );
    // Still the stale explanation, still granted — nothing was revoked or applied by the refresh.
    expect(r.querySelector('[data-consent-binding-notice="stale"]')).toBeTruthy();
    expect(revokeConsent).not.toHaveBeenCalled();
  });
});

describe("FamilyConsent — invalid / foreign reference", () => {
  it("binding null on a linked row: 'not readable here', no version number, no foreign plan or change handle", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v3", versionNumber: 3 }) });
    listConsents.mockResolvedValue({
      status: "success",
      data: [
        base({
          planId: "pfor3ign-0000-4000-8000-000000000009",
          versionId: "vfor3ign-0000-4000-8000-000000000009",
          boundChange: null,
          binding: null,
          consentText: "I consent to the change described in the attached plan documentation.",
        }),
      ],
    });
    await render();
    const r = row("c-amend");
    expect(r.getAttribute("data-consent-binding")).toBe("unreadable");
    const card = container.querySelector<HTMLElement>(`[data-amendment-recommendation="${REC_ID}"]`)!;
    expect(card.getAttribute("data-consent-binding")).toBe("unreadable");
    expect(card.getAttribute("data-amendment-change")).toBe("unreadable");
    expect(card.textContent).toContain("The change isn't readable here");
    expect(card.textContent).toContain("isn't something this page can open");
    expect(card.textContent).toContain("The plan version this request names isn't readable here");
    // No number is guessed: not the overview's, not any.
    expect(container.textContent).not.toContain("Plan version");
    expect(container.textContent).not.toContain("Base version");
    expect(container.textContent).not.toContain("version 3");
    expect(container.textContent).not.toMatch(/Version \d/);
    // Nothing from the foreign row is quoted, and no stale claim is made from its ids.
    expect(container.textContent).not.toContain("pfor3ign");
    expect(container.textContent).not.toContain("vfor3ign");
    expect(container.textContent).not.toContain("IEP plan ");
    expect(container.textContent).not.toContain("Recommendation 3f2a1c9e");
    expect(container.textContent).not.toContain("Plan changed");
    expect(card.getAttribute("data-amendment-decision")).toBe("requested");
    expect(r.querySelector('[data-consent-binding-notice="stale"]')).toBeNull();
    // The verbatim text still governs. This row names a plan / version the server could not
    // resolve (`reference: "invalid"`), which iep-svc refuses for BOTH outcomes (409
    // CONSENT_REFERENCE_INVALID) until the team corrects it — so the card says so BEFORE the
    // click and never promises a decision (fix round 3, verify-2 F3). The buttons stay: the
    // server remains the authority and its refusal renders verbatim on a click.
    expect(container.textContent).toContain("I consent to the change described in the attached plan documentation.");
    expect(card.querySelector('[data-consent-binding-reference="invalid"]')!.textContent).toBe(
      "We can't show the linked change on this page. This request names a plan or version that isn't this learner's current record, so it can't be decided until the school team corrects it. The consent text below is the exact record it would govern.",
    );
    expect(container.textContent).not.toContain("You can still read and decide");
    expect((findButton("Grant consent") as HTMLButtonElement).disabled).toBe(false);
    expect((findButton("Decline") as HTMLButtonElement).disabled).toBe(false);
  });

  it("binding null on a row without a change card naming a plan / version: the notice says the team must correct it first (role=status)", async () => {
    listConsents.mockResolvedValue({
      status: "success",
      data: [base({ id: "c-human", linkedRecommendationId: null, boundChange: null, binding: null, versionId: "v-x" })],
    });
    await render();
    const r = row("c-human");
    const notice = r.querySelector<HTMLElement>('[data-consent-binding-notice="unreadable"]')!;
    expect(notice.getAttribute("role")).toBe("status");
    expect(notice.getAttribute("data-consent-binding-reference")).toBe("invalid");
    expect(notice.textContent).toContain("The change isn't readable here");
    // The server refuses a grant AND a decline on an unresolved plan / version (409
    // CONSENT_REFERENCE_INVALID), so the notice never promises a decision (fix round 3).
    expect(notice.textContent).toContain(
      "This request names a plan or version that isn't this learner's current record, so it can't be decided until the school team corrects it. The consent text below is the exact record it would govern.",
    );
    expect(notice.textContent).not.toContain("You can still read and decide");
    expect(container.textContent).not.toContain("Plan version");
    expect(container.querySelector('[data-amendment-recommendation]')).toBeNull();
    expect(container.textContent).toContain(AMENDMENT_TEXT);
    // The buttons stay — the server is the authority, and its refusal renders on a click.
    expect((findButton("Grant consent") as HTMLButtonElement).disabled).toBe(false);
    expect((findButton("Decline") as HTMLButtonElement).disabled).toBe(false);
  });

  it("binding null on a plan-less, version-less row that only names a change (server `none`): still decidable, and the notice says so", async () => {
    listConsents.mockResolvedValue({
      status: "success",
      data: [base({ id: "c-linked-only", planId: null, versionId: null, boundChange: null, binding: null })],
    });
    await render();
    const r = row("c-linked-only");
    expect(r.getAttribute("data-consent-binding")).toBe("unreadable");
    // The linked row carries the card; the card's not-readable copy makes no correction claim
    // (the server binds nothing here and decides the row on its verbatim text).
    const card = container.querySelector<HTMLElement>(`[data-amendment-recommendation="${REC_ID}"]`)!;
    expect(card.getAttribute("data-consent-binding")).toBe("unreadable");
    expect(card.textContent).toContain("The change isn't readable here");
    expect(card.querySelector('[data-consent-binding-reference="invalid"]')).toBeNull();
    expect(container.textContent).not.toContain("until the school team corrects it");
    expect(container.textContent).toContain(AMENDMENT_TEXT);
    expect((findButton("Grant consent") as HTMLButtonElement).disabled).toBe(false);
    expect((findButton("Decline") as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("FamilyConsent — decision denied", () => {
  it("renders the service's refusal and code in an alert that receives focus; never a recorded decision; no case claimed", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [base({})] });
    decideConsent.mockResolvedValue({
      status: "error",
      error: { code: "CONSENT_DECISION_DENIED", message: DENIED_MESSAGE, ref: "AIVO-IEP-CANONICAL-403" },
    });
    await render();
    await act(async () => {
      findButton("Decline")!.click();
    });
    await flush();
    const alert = row("c-amend").querySelector<HTMLElement>('[role="alert"]')!;
    expect(alert.textContent).toContain(DENIED_MESSAGE);
    const code = alert.querySelector<HTMLElement>(".font-mono")!;
    expect(code.textContent).toBe("CONSENT_DECISION_DENIED");
    expect(document.activeElement).toBe(alert);
    // The hint stays conditional — this page cannot read which case applies.
    expect(alert.textContent).toContain("If decision rights have transferred to your student");
    expect(alert.textContent).not.toMatch(/rights have been transferred|has transferred to the student/);
    // Nothing softened into success; the row is still pending with both controls; no re-read for a 403.
    expect(container.textContent).not.toContain("Consent declined");
    expect(container.textContent).not.toContain("Consent granted");
    expect(findButton("Grant consent")).toBeTruthy();
    expect(findButton("Decline")).toBeTruthy();
    expect(listConsents).toHaveBeenCalledTimes(1);
  });

  it("an unknown transport failure keeps the page's own copy — never a fake success, never the raw message", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [base({})] });
    decideConsent.mockResolvedValue({
      status: "error",
      error: { code: "SERVICE_UNREACHABLE", message: "Could not reach the canonical IEP plane.", ref: "AIVO-IEP-CANONICAL-502" },
    });
    await render();
    await act(async () => {
      findButton("Grant consent")!.click();
    });
    await flush();
    const alert = row("c-amend").querySelector<HTMLElement>('[role="alert"]')!;
    expect(alert.textContent).not.toContain("canonical IEP plane");
    expect(alert.textContent).toContain("SERVICE_UNREACHABLE");
    expect(container.textContent).not.toContain("Consent granted");
  });
});

describe("FamilyConsent — the binding verdict is a server field on every row shape", () => {
  it("a decision response from a service older than `binding` keeps the verdict already read until the re-read owns the row", async () => {
    const decided = base({ state: "granted", decidedAt: "2026-09-12T10:00:00.000Z" });
    delete (decided as Partial<ConsentWire>).binding;
    let settleReread!: (v: unknown) => void;
    listConsents
      .mockResolvedValueOnce({ status: "success", data: [base({})] })
      .mockReturnValueOnce(new Promise((resolve) => (settleReread = resolve)));
    decideConsent.mockResolvedValue({ status: "success", data: decided });
    await render();
    await act(async () => {
      findButton("Grant consent")!.click();
    });
    await flush();
    // The response row lacks the field: the row keeps the `waiting` verdict it
    // was read with (a real server field), now in the decided section — which
    // carries no decision pills, and no stale notice for a waiting verdict.
    expect(row("c-amend").getAttribute("data-consent-binding")).toBe("waiting");
    expect(row("c-amend").querySelector("[data-binding-pill]")).toBeNull();
    expect(row("c-amend").querySelector("[data-consent-binding-notice]")).toBeNull();
    expect(container.textContent).toContain("Granted");
    await act(async () => {
      settleReread({ status: "success", data: [{ ...decided, binding: { ...WAITING, state: null } }] });
    });
    await flush();
    expect(row("c-amend").getAttribute("data-consent-binding")).toBe("none");
  });

  it("with no `binding` on the wire at all (older service), the page keeps the number it can read from the overview", async () => {
    const legacy = base({ versionId: "v7" });
    delete (legacy as Partial<ConsentWire>).binding;
    listConsents.mockResolvedValue({ status: "success", data: [legacy] });
    await render();
    expect(row("c-amend").getAttribute("data-consent-binding")).toBe("none");
    expect(container.textContent).toContain("Plan version 7");
    expect(container.textContent).not.toContain("Base version");
  });
});
