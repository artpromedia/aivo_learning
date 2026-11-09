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
 *   4. A consent carrying `boundChange` (iep-svc routes/consents.ts
 *      `attachBoundChanges` — the consent wire's own copy of the bound
 *      recommendation) shows the exact change above the legal text: title,
 *      each patch's own from → to values, evidence count, proposer and the
 *      version it applies to. A consent whose `boundChange` is null (unbound,
 *      foreign, or an older service) shows only the binding the row carries
 *      and says plainly that the record is not openable from this page — it
 *      never invents the change, and never shows a load-failure panel for a
 *      read this surface does not make.
 *   5. "Plan changed" derives from `boundChange.baseVersionId` (else the
 *      consent's own `versionId`) against the overview's active version, with
 *      a Refresh that keeps in-progress draft work. "Waiting on prerequisite"
 *      and "Amendment applied" derive from `boundChange.state` and are never
 *      claimed without it.
 *   6. A decision re-reads the chain this surface can read. Its response row
 *      (the same shape the reads carry, `boundChange` included) owns the
 *      state until the re-read lands; a response from a service older than
 *      the field keeps the `boundChange` already read for that row rather
 *      than flipping the card to "not readable here".
 *
 * next-intl is the REAL translator over messages/en.json, set to throw on a
 * missing key, so what renders here is what renders in production for `en`.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { BoundChangeWire, CanonicalFamilyOverview, ConsentWire } from "@/lib/api/iepCanonical";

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

/**
 * A consent BOUND to one recommendation + the base version it was drafted
 * against, whose bound change the server did NOT serialize (`null`: unbound,
 * foreign, or an older service — the honest fallback branch).
 */
const BOUND_PENDING: ConsentWire = {
  ...PENDING_CONSENT,
  id: "c-amend",
  kind: "amendment",
  consentText: AMENDMENT_TEXT,
  linkedRecommendationId: REC_ID,
  boundChange: null,
};

/** `ConsentWire.boundChange` as `GET /learners/:id/consents` serializes it — the recommendation's own fields. */
const BOUND_CHANGE: BoundChangeWire = {
  recommendationId: REC_ID,
  title: "Raise the reading-fluency target",
  rationale: "Three consecutive probes met the current 80 words-per-minute target.",
  origin: "team_member",
  state: "in_review",
  materiality: "material",
  impact: "A higher weekly fluency target.",
  baseVersionId: "v1",
  baseVersionNumber: 3,
  patches: [
    {
      kind: "update_goal_target",
      goalId: "90000000-0000-4000-8000-000000000001",
      from: { targetStatement: "80 words per minute" },
      to: { targetStatement: "90 words per minute" },
    },
  ],
  evidenceCount: 3,
  createdAt: "2026-08-15T12:00:00.000Z",
};

/** The same consent with the bound change readable on the wire. */
const BOUND_WITH_CHANGE: ConsentWire = { ...BOUND_PENDING, id: "c-bound", boundChange: BOUND_CHANGE };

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

/** A promise settled by the test — holds a re-read open so the state before it lands is observable. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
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

  it("with boundChange null, says the change record is not readable here instead of faking a failed read", async () => {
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

  it("with boundChange null, a granted consent reports the DECISION only — never that the change happened", async () => {
    const granted: ConsentWire = { ...BOUND_PENDING, state: "granted", decidedAt: "2026-08-26T10:00:00.000Z" };
    listConsents.mockResolvedValue({ status: "success", data: [granted] });
    await render();
    const card = container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!;
    // `waiting` and `applied` both need `sped_recommendations.state`, which
    // only `boundChange` carries — so neither is claimed without it.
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

describe("FamilyConsent — the exact change, from the consent wire's boundChange", () => {
  it("renders the change rows ABOVE the verbatim consent text, and numbers the version from the wire", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [BOUND_WITH_CHANGE] });
    await render();
    const text = container.textContent ?? "";
    const card = container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!;
    expect(card.getAttribute("data-amendment-change")).toBe("bound");
    expect(card.getAttribute("data-amendment-decision")).toBe("requested");
    // `boundChange.title` and the patch's own from → to under its canonical label.
    expect(text).toContain("Proposed change");
    expect(text).toContain("Raise the reading-fluency target");
    expect(text).toContain("Target statement: 80 words per minute → 90 words per minute");
    // `boundChange.evidenceCount`, `origin`, `state`, `baseVersionNumber`.
    expect(text).toContain("3 cited sources");
    expect(text).toContain("A member of the school team");
    expect(text).toContain("Under review by the team");
    expect(text).toContain("Version 3 — the plan's current version");
    expect(text).toContain("Plan version 3");
    // The honest fallback is gone because the record is in hand.
    expect(text).not.toContain("isn't something this page can open");
    expect(text).not.toContain("Not recorded in what this page can read");
    // Above the legal text, which still renders verbatim underneath.
    const html = container.innerHTML;
    expect(html.indexOf("Target statement")).toBeLessThan(html.indexOf("I agree to raise the reading-fluency target"));
    expect(text).toContain(AMENDMENT_TEXT);
    // Still a real, equal-weight decision underneath — nothing about the change auto-decides it.
    expect(findButton("Grant consent")).toBeTruthy();
    expect(findButton("Decline")).toBeTruthy();
    expect(decideConsent).not.toHaveBeenCalled();
  });

  it("numbers a superseded bound version from boundChange.baseVersionNumber and reports 'Plan changed'", async () => {
    const stale: ConsentWire = {
      ...BOUND_WITH_CHANGE,
      id: "c-stale-bound",
      versionId: "v-old",
      boundChange: { ...BOUND_CHANGE, baseVersionId: "v-old", baseVersionNumber: 2 },
    };
    listConsents.mockResolvedValue({ status: "success", data: [stale] });
    await render();
    const text = container.textContent ?? "";
    const card = container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!;
    expect(card.getAttribute("data-amendment-decision")).toBe("stale");
    // The pill numbers the consent's own version from the wire — it is not the active one.
    expect(text).toContain("Plan version 2");
    expect(text).not.toContain("Plan version 3");
    expect(card.textContent).toContain("Version 2 — not the current version; this plan is now on version 3");
    expect(card.textContent).toContain("Next: Ask the team to send a new consent request for the plan's current version.");
    expect(findButton("Refresh")).toBeTruthy();
  });

  it("derives 'Waiting on prerequisite' from boundChange.state on a granted consent", async () => {
    const granted: ConsentWire = {
      ...BOUND_WITH_CHANGE,
      state: "granted",
      decidedAt: "2026-08-26T10:00:00.000Z",
      boundChange: { ...BOUND_CHANGE, state: "open" },
    };
    listConsents.mockResolvedValue({ status: "success", data: [granted] });
    await render();
    const card = container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!;
    expect(card.getAttribute("data-amendment-decision")).toBe("waiting");
    expect(card.textContent).toContain("Waiting on prerequisite");
    expect(card.textContent).toContain("The school team still has to apply the change");
    expect(card.textContent).not.toContain("Amendment applied");
  });

  it("derives 'Amendment applied' from boundChange.state, not from the consent", async () => {
    const applied: ConsentWire = {
      ...BOUND_WITH_CHANGE,
      state: "granted",
      versionId: "v-old",
      decidedAt: "2026-08-26T10:00:00.000Z",
      // Applying minted the new active version, so the base is behind it — not stale.
      boundChange: { ...BOUND_CHANGE, state: "applied", baseVersionId: "v-old", baseVersionNumber: 2 },
    };
    listConsents.mockResolvedValue({ status: "success", data: [applied] });
    await render();
    const card = container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!;
    expect(card.getAttribute("data-amendment-decision")).toBe("applied");
    expect(card.textContent).toContain("Amendment applied");
    expect(card.textContent).toContain("Applied to the plan");
    expect(card.textContent).not.toContain("Plan changed");
  });

  it("after a grant, the response row's own boundChange drives the state until the re-read lands — never the click", async () => {
    // `POST /consents/:id/decision` answers with the same row shape the reads
    // carry, serialized after the server's saga re-trigger — so the response
    // can already say the team decided while the listed row said in_review.
    const grantedRow: ConsentWire = {
      ...BOUND_WITH_CHANGE,
      state: "granted",
      decidedAt: "2026-08-26T10:00:00.000Z",
      boundChange: { ...BOUND_CHANGE, state: "decided" },
    };
    listConsents.mockResolvedValue({ status: "success", data: [BOUND_WITH_CHANGE] });
    decideConsent.mockResolvedValue({ status: "success", data: grantedRow });
    await render();
    expect(container.textContent).not.toContain("Waiting on prerequisite");

    // The re-read is held open so the state BETWEEN the response and the
    // re-read is observable.
    const reread = deferred<{ status: "success"; data: ConsentWire[] }>();
    listConsents.mockImplementationOnce(() => reread.promise);
    await act(async () => {
      findButton("Grant consent")!.click();
    });
    await flush();
    expect(decideConsent).toHaveBeenCalledWith("c-bound", "granted");
    expect(listConsents).toHaveBeenCalledTimes(2);
    let card = container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!;
    expect(card.getAttribute("data-amendment-change")).toBe("bound");
    // `boundChange.state === "decided"` on a granted consent: the team decided,
    // the plan record has not yet applied it — waiting, not applied.
    expect(card.getAttribute("data-amendment-decision")).toBe("waiting");
    expect(card.textContent).toContain("Decided by the team — not yet applied to the plan");
    expect(card.textContent).not.toContain("Amendment applied");

    // The re-read then owns the row: the plan record now says applied.
    await act(async () => {
      reread.resolve({
        status: "success",
        data: [{ ...grantedRow, boundChange: { ...BOUND_CHANGE, state: "applied" } }],
      });
    });
    await flush();
    card = container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!;
    expect(card.getAttribute("data-amendment-decision")).toBe("applied");
    expect(card.textContent).toContain("Amendment applied");
  });

  it("a decision response from a service older than boundChange keeps the change already read until the re-read replaces the row", async () => {
    // The pre-field contract: the raw decided `sped_consents` row, no
    // `boundChange` key at all. Dropping to the "not readable here" branch
    // for a change the card showed a moment ago would be a false claim, so
    // the row keeps the `boundChange` the list read returned.
    const grantedNoBound: ConsentWire = {
      ...PENDING_CONSENT,
      id: "c-bound",
      kind: "amendment",
      consentText: AMENDMENT_TEXT,
      linkedRecommendationId: REC_ID,
      state: "granted",
      decidedAt: "2026-08-26T10:00:00.000Z",
    };
    expect("boundChange" in grantedNoBound).toBe(false);
    listConsents.mockResolvedValue({ status: "success", data: [BOUND_WITH_CHANGE] });
    decideConsent.mockResolvedValue({ status: "success", data: grantedNoBound });
    await render();

    const reread = deferred<{ status: "success"; data: ConsentWire[] }>();
    listConsents.mockImplementationOnce(() => reread.promise);
    await act(async () => {
      findButton("Grant consent")!.click();
    });
    await flush();
    expect(listConsents).toHaveBeenCalledTimes(2);
    let card = container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!;
    // Still the bound branch, from the list read's own `boundChange` (state
    // in_review) on the now-granted row: waiting, not "not readable here".
    expect(card.getAttribute("data-amendment-change")).toBe("bound");
    expect(card.getAttribute("data-amendment-decision")).toBe("waiting");
    expect(card.textContent).toContain("Raise the reading-fluency target");
    expect(card.textContent).toContain("Under review by the team");
    expect(card.textContent).not.toContain("isn't something this page can open");
    expect(card.textContent).not.toContain("Not recorded in what this page can read");

    // The re-read replaces the row wholesale, including its `boundChange`.
    await act(async () => {
      reread.resolve({
        status: "success",
        data: [{ ...grantedNoBound, boundChange: { ...BOUND_CHANGE, state: "decided" } }],
      });
    });
    await flush();
    card = container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!;
    expect(card.getAttribute("data-amendment-decision")).toBe("waiting");
    expect(card.textContent).toContain("Decided by the team — not yet applied to the plan");
  });

  it("a revoke response without boundChange keeps the bound branch too, then the re-read owns the row", async () => {
    const granted: ConsentWire = {
      ...BOUND_WITH_CHANGE,
      state: "granted",
      decidedAt: "2026-08-26T10:00:00.000Z",
      boundChange: { ...BOUND_CHANGE, state: "decided" },
    };
    // Older-service revoke response: the raw revoked row, no `boundChange` key.
    const revokedNoBound: ConsentWire = {
      ...PENDING_CONSENT,
      id: "c-bound",
      kind: "amendment",
      consentText: AMENDMENT_TEXT,
      linkedRecommendationId: REC_ID,
      state: "revoked",
      decidedAt: "2026-08-26T10:00:00.000Z",
      revokedAt: "2026-08-27T09:00:00.000Z",
      revocationReason: "I want to talk this through with the team first",
    };
    expect("boundChange" in revokedNoBound).toBe(false);
    listConsents.mockResolvedValue({ status: "success", data: [granted] });
    revokeConsent.mockResolvedValue({ status: "success", data: revokedNoBound });
    await render();
    expect(container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!.getAttribute("data-amendment-decision")).toBe("waiting");

    await act(async () => {
      findButton("Revoke this consent")!.click();
    });
    await act(async () => {
      setValue(container.querySelector<HTMLTextAreaElement>("#revoke-reason-c-bound")!, "I want to talk this through with the team first");
    });
    const reread = deferred<{ status: "success"; data: ConsentWire[] }>();
    listConsents.mockImplementationOnce(() => reread.promise);
    await act(async () => {
      findButton("Confirm revoke")!.click();
    });
    await flush();
    expect(revokeConsent).toHaveBeenCalledWith("c-bound", "I want to talk this through with the team first");
    expect(listConsents).toHaveBeenCalledTimes(2);
    let card = container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!;
    expect(card.getAttribute("data-amendment-change")).toBe("bound");
    // `sped_consents.state` from the response row; the change it revoked stays readable.
    expect(card.getAttribute("data-amendment-decision")).toBe("revoked");
    expect(card.textContent).toContain("Raise the reading-fluency target");
    expect(card.textContent).not.toContain("isn't something this page can open");

    await act(async () => {
      reread.resolve({ status: "success", data: [{ ...revokedNoBound, boundChange: { ...BOUND_CHANGE, state: "withdrawn" } }] });
    });
    await flush();
    card = container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)!;
    expect(card.getAttribute("data-amendment-decision")).toBe("revoked");
    // The re-read's `boundChange.state` now backs the change section.
    expect(card.querySelector("[data-amendment-change-state]")!.getAttribute("data-amendment-change-state")).toBe("withdrawn");
  });
});
