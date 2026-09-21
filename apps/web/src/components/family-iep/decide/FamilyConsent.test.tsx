// @vitest-environment jsdom
/**
 * W5 §6.8 — consent truthfulness:
 *   1. The EXACT stored consentText renders verbatim — never paraphrased.
 *   2. Grant and decline are the SAME real endpoint with equal-weight
 *      controls (both present, both enabled, same control geometry).
 *   3. A decided state renders ONLY from the server's response row; a
 *      refused decision renders the server's words and never flips state.
 *
 * D03 §2 (A08) — the exact-change amendment decision, within what a GUARDIAN
 * is authorized to read:
 *   4. A consent carrying `linkedRecommendationId` shows the binding above
 *      the legal text — child, plan, version, change reference, scope line —
 *      and says plainly that the school's change record is not openable from
 *      this page. It never invents the change, and never shows a load-failure
 *      panel for a read this surface does not even make.
 *   5. The states rendered are only the ones `sped_consents` backs: "Plan
 *      changed" when the bound version is no longer the plan's active one,
 *      with a Refresh that keeps in-progress draft work. "Waiting on
 *      prerequisite" and "Amendment applied" need `sped_recommendations`,
 *      which is `requireStaffOnLearner`, so this surface never claims them.
 *   6. A decision re-reads the chain this surface can read.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { CanonicalFamilyOverview, ConsentWire } from "@/lib/api/iepCanonical";
import enMessages from "../../../../messages/en.json";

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
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => React.createElement("a", { href }, children),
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

/** The exact stored legal text — the screen must render it byte-for-byte. */
const EXACT_TEXT =
  "I give permission for Maple Elementary to begin the special-education services described in version 3 of Jordan's IEP: reading intervention 4×30 minutes weekly, speech 2×30, and a monthly OT consult.";

const PENDING_CONSENT: ConsentWire & { versionId: string } = {
  id: "c1",
  learnerId: L1,
  planId: "p1",
  kind: "initial_services",
  state: "pending",
  consentText: EXACT_TEXT,
  requestedAt: "2026-08-20T19:12:00.000Z",
  decidedAt: null,
  decidedByPersonId: null,
  decisionMethod: null,
  revokedAt: null,
  revocationReason: null,
  language: "en",
  versionId: "v1",
};

const AMENDMENT_TEXT = "I agree to raise the reading-fluency target from 80 to 90 words per minute on Jordan's IEP.";

/** Real `sped_consents.linked_recommendation_id` shape: the uuid iep-svc stores. */
const REC_ID = "3f2a1c9e-7b41-4d2e-9a10-6c5b8e4d2a77";

/** A consent BOUND to one recommendation + the base version it was drafted against. */
const BOUND_PENDING: ConsentWire = {
  ...PENDING_CONSENT,
  id: "c-amend",
  kind: "amendment",
  consentText: AMENDMENT_TEXT,
  linkedRecommendationId: REC_ID,
};

const OVERVIEW: CanonicalFamilyOverview = {
  learnerId: L1,
  learnerName: "Jordan Mills",
  version: { id: "v1", versionNumber: 3, effectiveStart: "2026-01-01", effectiveEnd: null },
  goals: [],
  consentsPending: [{ id: "c1", kind: "initial_services", requestedAt: "2026-08-20T19:12:00.000Z" }],
  notices: [],
  meetings: [],
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  listConsents.mockResolvedValue({ status: "success", data: [PENDING_CONSENT] });
  getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: OVERVIEW });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

async function render() {
  await act(async () => {
    root.render(<FamilyConsent learnerId={L1} />);
  });
  await act(async () => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  });
}

const findButton = (label: string) =>
  Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes(label));

function setValue(el: HTMLElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("FamilyConsent", () => {
  it("renders the exact stored consentText verbatim, with the known version number and request time", async () => {
    await render();
    const text = container.textContent ?? "";
    expect(text).toContain(EXACT_TEXT);
    // Version number only because the consent's versionId matches the overview's active version.
    expect(text).toContain("Plan version 3");
    expect(text).toContain("Waiting for your decision");
  });

  it("grant and decline are equal-weight controls calling the SAME real endpoint", async () => {
    const granted = { ...PENDING_CONSENT, state: "granted" as const, decidedAt: "2026-08-25T10:00:00.000Z" };
    decideConsent.mockResolvedValue({ status: "success", data: granted });
    await render();

    const grant = findButton("Grant consent")!;
    const decline = findButton("Decline")!;
    expect(grant).toBeTruthy();
    expect(decline).toBeTruthy();
    // Equal weight: both enabled, same base geometry classes (no biased sizing).
    expect(grant.disabled).toBe(false);
    expect(decline.disabled).toBe(false);
    expect(grant.className).toContain("min-h-[44px]");
    expect(decline.className).toContain("min-h-[44px]");

    listConsents.mockResolvedValue({ status: "success", data: [granted] });
    await act(async () => {
      grant.click();
    });
    expect(decideConsent).toHaveBeenCalledWith("c1", "granted");
  });

  it("declining from this screen is one step through the same decision call", async () => {
    const declined = { ...PENDING_CONSENT, state: "declined" as const, decidedAt: "2026-08-25T10:00:00.000Z" };
    decideConsent.mockResolvedValue({ status: "success", data: declined });
    await render();
    listConsents.mockResolvedValue({ status: "success", data: [declined] });
    await act(async () => {
      findButton("Decline")!.click();
    });
    // Same mocked endpoint as grant, only the decision word differs; no extra payload.
    expect(decideConsent).toHaveBeenCalledTimes(1);
    expect(decideConsent).toHaveBeenCalledWith("c1", "declined");
    // The declined state comes from the response row.
    expect(container.textContent).toContain("Declined");
  });

  it("a granted state renders only from the server response row", async () => {
    const granted = { ...PENDING_CONSENT, state: "granted" as const, decidedAt: "2026-08-25T10:00:00.000Z" };
    decideConsent.mockResolvedValue({ status: "success", data: granted });
    await render();
    expect(container.textContent).not.toContain("Granted");
    listConsents.mockResolvedValue({ status: "success", data: [granted] });
    await act(async () => {
      findButton("Grant consent")!.click();
    });
    const text = container.textContent ?? "";
    expect(text).toContain("Granted");
    // The exact text is still shown on the decided card.
    expect(text).toContain(EXACT_TEXT);
  });

  it("a refused decision renders the server's words verbatim and never flips the state", async () => {
    decideConsent.mockResolvedValue({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden", ref: "AIVO-IEP-CANONICAL-403" },
    });
    await render();
    await act(async () => {
      findButton("Grant consent")!.click();
    });
    const text = container.textContent ?? "";
    expect(text).toContain('You don’t have access to this.');
    expect(text).toContain("SVC_403");
    // Still pending — both decision buttons remain, nothing granted.
    expect(text).not.toContain("Granted");
    expect(findButton("Grant consent")).toBeTruthy();
    expect(findButton("Decline")).toBeTruthy();
  });
});

describe("FamilyConsent — D03 §2 exact-change amendment decision", () => {
  it("shows the binding and its scope ABOVE the verbatim consent text", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [BOUND_PENDING] });
    await render();
    const text = container.textContent ?? "";
    expect(text).toContain("Exactly what you're deciding");
    expect(text).toContain("Jordan Mills");
    expect(text).toContain("Version 3 — the plan's current version");
    // The one handle on the change record a guardian can quote to the team.
    expect(text).toContain(`Recommendation ${REC_ID.slice(0, 8)}`);
    expect(text).toContain("Your consent authorizes only this change on version 3.");
    expect(text).toContain("It can't be reused for another child, recommendation or version.");
    // The binding is above the legal text, not after it.
    const html = container.innerHTML;
    expect(html.indexOf("Exactly what you&#x27;re deciding")).toBeLessThan(html.indexOf("I agree to raise the reading-fluency target"));
    // Still a real, equal-weight decision underneath.
    expect(findButton("Grant consent")).toBeTruthy();
    expect(findButton("Decline")).toBeTruthy();
  });

  it("says the change record is not readable here instead of faking a failed read", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [BOUND_PENDING] });
    await render();
    const text = container.textContent ?? "";
    expect(text).toContain("isn't something this page can open");
    expect(text).toContain("ask the school team for the written recommendation");
    // No recommendation read is made on this surface, so there is no failure
    // to report and nothing is invented in place of the missing detail.
    expect(text).not.toContain("couldn't load");
    expect(text).not.toContain("Proposed change");
    // The exact legal text still renders, verbatim — it IS the description.
    expect(text).toContain(AMENDMENT_TEXT);
  });

  it("renders 'Plan changed' with a Refresh that keeps an in-progress revoke reason", async () => {
    const stale: ConsentWire = {
      ...BOUND_PENDING,
      id: "c-stale",
      state: "granted",
      versionId: "v-old",
      decidedAt: "2026-08-26T10:00:00.000Z",
    };
    listConsents.mockResolvedValue({ status: "success", data: [stale] });
    await render();

    const card = container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!;
    expect(card.getAttribute("data-amendment-decision")).toBe("stale");
    expect(card.textContent).toContain("Plan changed");
    expect(card.textContent).toContain("Not the current version — this plan is now on version 3");
    expect(card.textContent).toContain("Next: Ask the team to send a new consent request for the plan's current version.");

    // Start a revoke and type a reason, then refresh: the draft must survive.
    await act(async () => {
      findButton("Revoke this consent")!.click();
    });
    const reason = container.querySelector<HTMLTextAreaElement>("#revoke-reason-c-stale")!;
    await act(async () => {
      setValue(reason, "I want to talk this through with the team first");
    });
    await act(async () => {
      findButton("Refresh")!.click();
    });
    await act(async () => {
      for (let i = 0; i < 12; i++) await Promise.resolve();
    });
    expect(listConsents).toHaveBeenCalledTimes(2);
    expect(getCanonicalFamilyOverview).toHaveBeenCalledTimes(2);
    expect(container.querySelector<HTMLTextAreaElement>("#revoke-reason-c-stale")!.value).toBe(
      "I want to talk this through with the team first",
    );
  });

  it("a granted consent reports the DECISION only — never that the change happened", async () => {
    const granted: ConsentWire = { ...BOUND_PENDING, state: "granted", decidedAt: "2026-08-26T10:00:00.000Z" };
    listConsents.mockResolvedValue({ status: "success", data: [granted] });
    await render();
    const card = container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!;
    // `waiting` and `applied` both need `sped_recommendations.state`, which no
    // guardian read exposes — so neither is ever claimed here.
    expect(card.getAttribute("data-amendment-decision")).toBe("granted");
    expect(card.textContent).toContain("Consent granted");
    expect(card.textContent).not.toContain("Amendment applied");
    expect(card.textContent).not.toContain("Waiting on prerequisite");
    expect(card.textContent).toContain("This page shows the change as applied only once the plan record says so.");
  });

  it("re-reads the consent chain after a decision, and claims nothing beyond the response row", async () => {
    const granted: ConsentWire = { ...BOUND_PENDING, state: "granted", decidedAt: "2026-08-26T10:00:00.000Z" };
    listConsents.mockResolvedValue({ status: "success", data: [BOUND_PENDING] });
    decideConsent.mockResolvedValue({ status: "success", data: granted });
    await render();
    expect(listConsents).toHaveBeenCalledTimes(1);
    expect(getCanonicalFamilyOverview).toHaveBeenCalledTimes(1);

    listConsents.mockResolvedValue({ status: "success", data: [granted] });
    await act(async () => {
      findButton("Grant consent")!.click();
    });
    await act(async () => {
      for (let i = 0; i < 12; i++) await Promise.resolve();
    });
    expect(listConsents).toHaveBeenCalledTimes(2);
    expect(getCanonicalFamilyOverview).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("Consent granted");
    expect(container.textContent).not.toContain("Amendment applied");
  });
});
