// @vitest-environment jsdom
/**
 * D01 §3 (C07) — `FamilyIepCanonical` (`/family/:learnerId/iep`) is the
 * "current record" the consent page's STALE state returns to. This suite
 * drives the REAL page from a mocked transport shaped exactly like iep-svc's
 * answers and proves the safe return lands on a surface that keeps the state
 * honest (D01-iep-verify-0 F1):
 *
 *   - a `binding.state="stale"` consent renders the stale notice (role=status),
 *     the struck-through base version, "Plan has moved to vN" and — because
 *     this page IS the current record — a "Refresh this record" re-read, never
 *     a link back to itself;
 *   - Grant on that row → the server's 409 `CONSENT_BINDING_STALE` renders as
 *     an alert (verbatim sentence + mono code) that takes focus, the chain is
 *     re-read, and the row stays pending — never a silent no-op, never a
 *     recorded decision;
 *   - a 403 `CONSENT_DECISION_DENIED` renders the sentence + code + the
 *     transferred-rights hint, with no re-read;
 *   - `binding: null` on a foreign reference → "isn't readable here", no
 *     version number, no foreign id anywhere in the tree;
 *   - `ConsentControl`'s own labels come from the catalog (no hard-coded copy).
 *
 * next-intl is the REAL translator over messages/en.json, throwing on a
 * missing key, so what renders here is what renders in production for `en`.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { CanonicalFamilyOverview, ConsentBindingWire, ConsentWire } from "@/lib/api/iepCanonical";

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

import { FamilyIepCanonical } from "../FamilyIepCanonical";

const L1 = "11111111-1111-1111-1111-111111111111";
const AMENDMENT_TEXT = "I consent to amend the reading fluency goal as described above, effective from the next session.";

/* The verbatim refusal sentences iep-svc answers with (lib/consent-binding.ts CONSENT_REFUSALS). */
const DENIED_MESSAGE =
  "You can't decide this consent. Decision authority for this learner's consents belongs to someone else right now. If you believe this is not correct, contact the school team who manages this plan.";
const STALE_MESSAGE =
  "The plan has been updated since this consent was requested, so this request no longer describes the current record. It can't be granted as-is; the school team needs to request consent again against the current plan.";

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
  linkedRecommendationId: null,
  boundChange: null,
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
  getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v9", versionNumber: 9 }) });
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
    root.render(<FamilyIepCanonical learnerId={L1} />);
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

describe("FamilyIepCanonical — the stale state's safe return keeps the state honest (F1)", () => {
  it("a stale consent is explained (role=status) with the struck base version, 'Plan has moved to v9' and a re-read — never a link back to this page", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [base({ binding: STALE })] });
    await render();
    const r = row("c-amend");
    expect(r.getAttribute("data-consent-binding")).toBe("stale");
    const notice = r.querySelector<HTMLElement>('[data-consent-binding-notice="stale"]')!;
    expect(notice.getAttribute("role")).toBe("status");
    expect(notice.textContent).toContain("This change was written against an earlier version");
    expect(notice.textContent).toContain("review it against the current record");
    // On the current record itself the safe return is a re-read, not a self-link.
    expect(notice.querySelector("a")).toBeNull();
    const refresh = notice.querySelector<HTMLButtonElement>('[data-consent-binding-return="refresh"]')!;
    expect(refresh.tagName).toBe("BUTTON");
    expect(refresh.textContent).toContain("Refresh this record");
    expect(refresh.className).toContain("min-h-[44px]");
    // Base version struck through in TEXT (+ the words), not colour alone.
    const struck = r.querySelector<HTMLElement>('[data-binding-pill="base-superseded"] s')!;
    expect(struck.textContent).toBe("Base version 7");
    expect(r.querySelector('[data-binding-pill="moved"]')!.textContent).toContain("Plan has moved to v9");
    expect(r.querySelector('[data-binding-pill="waiting"]')).toBeNull();
    // The verbatim consent text and both equal decision buttons are still there.
    expect(r.textContent).toContain(AMENDMENT_TEXT);
    expect(findButton("Grant consent")).toBeTruthy();
    expect(findButton("Decline")).toBeTruthy();

    // The re-read: consents + overview are read again; rows stay mounted.
    expect(listConsents).toHaveBeenCalledTimes(1);
    await act(async () => {
      refresh.click();
    });
    await flush();
    expect(listConsents).toHaveBeenCalledTimes(2);
    expect(getCanonicalFamilyOverview).toHaveBeenCalledTimes(2);
    expect(row("c-amend")).not.toBeNull();
    expect(decideConsent).not.toHaveBeenCalled();
  });

  it("Grant on a stale row → the 409 CONSENT_BINDING_STALE renders verbatim as a focused alert with its code, the chain is re-read, and the row stays pending", async () => {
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
    expect(decideConsent).toHaveBeenCalledTimes(1);
    expect(decideConsent).toHaveBeenCalledWith("c-amend", "granted");
    const alert = row("c-amend").querySelector<HTMLElement>('[role="alert"]')!;
    expect(alert).not.toBeNull();
    expect(alert.getAttribute("data-consent-refusal")).toBe("CONSENT_BINDING_STALE");
    // The service's own sentence, byte for byte, and the code in mono.
    expect(alert.querySelector("p")!.textContent).toBe(STALE_MESSAGE);
    const code = alert.querySelector<HTMLElement>(".font-mono")!;
    expect(code.textContent).toBe("CONSENT_BINDING_STALE");
    // Focus lands on the server's answer.
    expect(document.activeElement).toBe(alert);
    // No transferred-rights hint for a 409 — the page never claims which case applies.
    expect(alert.textContent).not.toContain("decision rights have transferred");
    // The row's standing changed under the reader → the chain is re-read.
    expect(listConsents).toHaveBeenCalledTimes(2);
    expect(getCanonicalFamilyOverview).toHaveBeenCalledTimes(2);
    // Never a silent apply, never a recorded decision: still pending, both controls offered.
    expect(container.textContent).not.toContain("Granted");
    expect(container.textContent).not.toContain("Amendment applied");
    expect(findButton("Grant consent")).toBeTruthy();
    expect((findButton("Grant consent") as HTMLButtonElement).disabled).toBe(false);
    expect((findButton("Decline") as HTMLButtonElement).disabled).toBe(false);
    expect(findButton("Revoke this consent")).toBeUndefined();
    expect(row("c-amend").querySelector('[data-consent-binding-notice="stale"]')).not.toBeNull();
  });

  it("a 403 CONSENT_DECISION_DENIED renders the sentence, the code and the careful hint; no re-read; still pending", async () => {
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
    expect(alert.getAttribute("data-consent-refusal")).toBe("CONSENT_DECISION_DENIED");
    expect(alert.querySelector("p")!.textContent).toBe(DENIED_MESSAGE);
    expect(alert.querySelector(".font-mono")!.textContent).toBe("CONSENT_DECISION_DENIED");
    expect(alert.textContent).toContain("If decision rights have transferred to your student");
    expect(alert.textContent).toContain("Your case manager can confirm which applies");
    expect(document.activeElement).toBe(alert);
    // Nothing about the row changed → no re-read; the row is still the reader's to decide.
    expect(listConsents).toHaveBeenCalledTimes(1);
    expect(container.textContent).not.toContain("Declined");
    expect(findButton("Grant consent")).toBeTruthy();
    expect(findButton("Decline")).toBeTruthy();
  });

  it("a refused REVOKE on a granted row is shown too, and the typed reason survives", async () => {
    listConsents.mockResolvedValue({
      status: "success",
      data: [base({ id: "c-g", state: "granted", decidedAt: "2026-09-12T10:00:00.000Z", decidedByPersonId: "u1" })],
    });
    revokeConsent.mockResolvedValue({
      status: "error",
      error: { code: "CONSENT_DECISION_DENIED", message: DENIED_MESSAGE, ref: "AIVO-IEP-CANONICAL-403" },
    });
    await render();
    await act(async () => {
      findButton("Revoke this consent")!.click();
    });
    const textarea = container.querySelector<HTMLTextAreaElement>("textarea")!;
    await act(async () => {
      setValue(textarea, "Talk to the team first");
    });
    await act(async () => {
      findButton("Confirm revoke")!.click();
    });
    await flush();
    expect(revokeConsent).toHaveBeenCalledWith("c-g", "Talk to the team first");
    const alert = row("c-g").querySelector<HTMLElement>('[role="alert"]')!;
    expect(alert.querySelector("p")!.textContent).toBe(DENIED_MESSAGE);
    // Still granted (the server refused), reason still there, nothing revoked.
    expect(container.textContent).toContain("Granted");
    expect(container.textContent).not.toContain("Revoked");
    expect(container.querySelector<HTMLTextAreaElement>("textarea")!.value).toBe("Talk to the team first");
  });

  it("a decision renders as made only from the server's response row, then the chain is re-read", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [base({})] });
    let settle!: (v: unknown) => void;
    decideConsent.mockReturnValue(new Promise((resolve) => (settle = resolve)));
    await render();
    await act(async () => {
      findButton("Grant consent")!.click();
    });
    expect((findButton("Grant consent") as HTMLButtonElement).disabled).toBe(true);
    expect(container.textContent).not.toContain("Granted");
    await act(async () => {
      settle({ status: "success", data: base({ state: "granted", decidedAt: "2026-09-12T10:00:00.000Z" }) });
    });
    await flush();
    expect(container.textContent).toContain("Granted");
    expect(findButton("Grant consent")).toBeUndefined();
    expect(listConsents).toHaveBeenCalledTimes(2);
    expect(row("c-amend").querySelector('[role="alert"]')).toBeNull();
  });

  it("binding null on a row naming a foreign reference → 'isn't readable here', no version number, no foreign id in the tree", async () => {
    const foreignPlan = "pfor3ign-0000-4000-8000-000000000009";
    const foreignVersion = "vfor3ign-0000-4000-8000-000000000009";
    listConsents.mockResolvedValue({
      status: "success",
      data: [base({ planId: foreignPlan, versionId: foreignVersion, binding: null })],
    });
    await render();
    const r = row("c-amend");
    expect(r.getAttribute("data-consent-binding")).toBe("unreadable");
    const notice = r.querySelector<HTMLElement>('[data-consent-binding-notice="unreadable"]')!;
    expect(notice.getAttribute("role")).toBe("status");
    expect(notice.textContent).toContain("The change isn't readable here");
    // An unresolved plan / version is `reference: "invalid"` — iep-svc refuses a grant AND a
    // decline (409 CONSENT_REFERENCE_INVALID) until the team corrects it, so the notice says so
    // instead of promising a decision (fix round 3, verify-2 F3).
    expect(notice.getAttribute("data-consent-binding-reference")).toBe("invalid");
    expect(notice.textContent).toContain(
      "This request names a plan or version that isn't this learner's current record, so it can't be decided until the school team corrects it. The consent text below is the exact record it would govern.",
    );
    expect(notice.textContent).not.toContain("You can still read and decide");
    expect(r.textContent).not.toMatch(/Base version|Plan version|moved to v/);
    expect(r.innerHTML).not.toContain(foreignPlan);
    expect(r.innerHTML).not.toContain(foreignVersion);
    // The verbatim text governs; the buttons stay because the server is the authority.
    expect(r.textContent).toContain(AMENDMENT_TEXT);
    expect(findButton("Grant consent")).toBeTruthy();
    expect(findButton("Decline")).toBeTruthy();
  });

  it("a waiting row shows the server's base version and 'Awaiting your decision', and ConsentControl's labels come from the catalog", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [base({})] });
    await render();
    const r = row("c-amend");
    expect(r.querySelector('[data-binding-pill="base"]')!.textContent).toBe("Base version 7");
    expect(r.querySelector('[data-binding-pill="waiting"]')!.textContent).toContain("Awaiting your decision");
    // `familyIep.decide.consent.control.*` (F3): kind label + group name.
    expect(r.textContent).toContain("Consent to amendment");
    expect(r.querySelector('[role="group"]')!.getAttribute("aria-label")).toBe("Decision for Consent to amendment");
  });
});
