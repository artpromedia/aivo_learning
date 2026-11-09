// @vitest-environment jsdom
/**
 * D01 §3 / C07 — fix round 4 regressions (verify-3 F1, F2, F3), driven
 * through the REAL `FamilyConsent` and `FamilyIepCanonical` pages with the
 * transport mocked to the exact Result shapes `callCanonical` produces.
 *
 *   - F1 (child boundary): after learner A's consents were read, the SAME
 *     mounted page is re-rendered for learner B (the Next.js App Router
 *     keeps a page component's instance across a dynamic-segment change).
 *     While B's list is in flight — and in the first render for B, before
 *     `useResult` has even reset — no consent row of A (its verbatim text,
 *     its exact change, its decision buttons, its consent id) renders under
 *     B's name, and no decision can go out for A's row. The list is tagged
 *     with the learner it was read FOR inside the fetcher
 *     (`tagConsentsWithLearner`), so the boundary does not rest on timing.
 *     Both family surfaces, plus the late-answer race (A's list answering
 *     after the switch is discarded).
 *   - F2: a row ALREADY decided whose stored reference the server left
 *     unresolved (`binding: null` + foreign plan / version) is not told it
 *     "can't be decided until the school team corrects it" — its decision
 *     stands as recorded; a granted one keeps its written revoke, which the
 *     server never blocks on the binding. Notice (unlinked rows) and card
 *     (linked rows), both pages; a PENDING row keeps the correction sentence.
 *   - F3: a linked row whose change IS readable (`boundChange` on the wire)
 *     but whose plan reference the server refused (`binding: null` +
 *     `planId`) says so BEFORE the click, on the card, since the server
 *     refuses BOTH outcomes for it (409 CONSENT_REFERENCE_INVALID).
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
const L2 = "22222222-2222-2222-2222-222222222222";
const REC_ID = "3f2a1c9e-7b41-4d2e-9a10-6c5b8e4d2a77";
const TEXT_A = "I consent to amend the reading fluency goal for the FIRST child as described above.";
const TEXT_B = "I consent to the re-evaluation of the SECOND child as described above.";
const FOREIGN_PLAN = "pfor3ign-0000-4000-8000-000000000009";
const FOREIGN_VERSION = "vfor3ign-0000-4000-8000-000000000009";
const CORRECTION_FRAGMENT = "can't be decided until the school team corrects it";
const DECIDABLE_FRAGMENT = "You can still read and decide";
const DECIDED_BODY =
  "We can't show what this consent was linked to on this page — it isn't part of this learner's current record. Your decision stands as recorded; a granted consent can still be withdrawn in writing.";

const WAITING: ConsentBindingWire = { planId: "p1", versionId: "v7", versionNumber: 7, activeVersionId: "v7", activeVersionNumber: 7, state: "waiting" };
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
  patches: [{ kind: "update_goal_target", goalId: "90000000-0000-4000-8000-000000000001", from: { targetStatement: "15 min" }, to: { targetStatement: "20 min" } }],
  evidenceCount: 3,
  createdAt: "2026-09-10T12:00:00.000Z",
};

const base = (over: Partial<ConsentWire>): ConsentWire => ({
  id: "c-A",
  learnerId: L1,
  planId: "p1",
  versionId: "v7",
  kind: "amendment",
  state: "pending",
  consentText: TEXT_A,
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
const rowB = (): ConsentWire =>
  base({ id: "c-B", learnerId: L2, kind: "reevaluation", consentText: TEXT_B, planId: "p2", versionId: "v2", binding: { ...WAITING, planId: "p2", versionId: "v2", versionNumber: 2, activeVersionId: "v2", activeVersionNumber: 2 } });
/** A row already GRANTED whose stored plan / version the server left unresolved (`reference: "invalid"`). */
const grantedInvalid = (over: Partial<ConsentWire> = {}): ConsentWire =>
  base({
    id: "c-granted-invalid",
    state: "granted",
    decidedAt: "2026-09-12T10:00:00.000Z",
    decisionMethod: "guardian_portal",
    planId: FOREIGN_PLAN,
    versionId: FOREIGN_VERSION,
    binding: null,
    ...over,
  });

const overviewFor = (learnerId: string, learnerName: string): CanonicalFamilyOverview => ({
  learnerId,
  learnerName,
  version: { id: "v7", versionNumber: 7, effectiveStart: "2026-01-01", effectiveEnd: null },
  goals: [],
  consentsPending: [],
  notices: [],
  meetings: [],
});

type Page = "consent" | "record";
const PAGES: Page[] = ["consent", "record"];

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  getCanonicalFamilyOverview.mockImplementation(async (id: string) => ({
    status: "success",
    data: overviewFor(id, id === L1 ? "Jordan Mills" : "Riley Mills"),
  }));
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
async function render(page: Page, learnerId: string) {
  await act(async () => {
    root.render(page === "consent" ? <FamilyConsent learnerId={learnerId} /> : <FamilyIepCanonical learnerId={learnerId} />);
  });
  await flush();
}
const row = (id: string) => container.querySelector<HTMLElement>(`[data-consent-row="${id}"]`);
const buttonIn = (el: HTMLElement, label: string) =>
  Array.from(el.querySelectorAll("button")).find((b) => b.textContent?.includes(label)) as HTMLButtonElement | undefined;
type Deferred = { promise: Promise<unknown>; resolve: (v: unknown) => void };
const deferred = (): Deferred => {
  let resolve!: (v: unknown) => void;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

describe("F1 — a learner switch never shows the previous child's consent rows under the new child", () => {
  for (const page of PAGES) {
    it(`${page} page: while learner B's list is in flight, learner A's row, text, change and decision group are gone and no decision goes out`, async () => {
      listConsents.mockImplementationOnce(async () => ({ status: "success", data: [base({ linkedRecommendationId: REC_ID, boundChange: BOUND_CHANGE })] }));
      await render(page, L1);
      expect(row("c-A")).not.toBeNull();
      expect(container.textContent).toContain(TEXT_A);

      // Learner B: the overview answers at once, the consent list never does.
      listConsents.mockImplementationOnce(() => new Promise(() => {}));
      await render(page, L2);
      expect(listConsents).toHaveBeenLastCalledWith(L2);
      if (page === "record") expect(container.textContent).toContain("Riley Mills's IEP");
      // Nothing of A's under B: no row, no verbatim text, no exact change, no decision control, no card.
      expect(row("c-A")).toBeNull();
      expect(container.textContent).not.toContain(TEXT_A);
      expect(container.textContent).not.toContain("15 min");
      expect(container.querySelector('[role="group"]')).toBeNull();
      expect(container.querySelector(`[data-amendment-recommendation="${REC_ID}"]`)).toBeNull();
      expect(decideConsent).not.toHaveBeenCalled();
    });

    it(`${page} page: once B's list answers, only B's rows render, and a decision from B's page goes to B's consent id`, async () => {
      listConsents.mockImplementationOnce(async () => ({ status: "success", data: [base({})] }));
      await render(page, L1);
      expect(row("c-A")).not.toBeNull();

      const b = deferred();
      listConsents.mockImplementationOnce(() => b.promise);
      await render(page, L2);
      expect(row("c-A")).toBeNull();
      await act(async () => {
        b.resolve({ status: "success", data: [rowB()] });
      });
      await flush();
      expect(row("c-B")).not.toBeNull();
      expect(row("c-A")).toBeNull();
      expect(container.textContent).toContain(TEXT_B);
      expect(container.textContent).not.toContain(TEXT_A);

      decideConsent.mockResolvedValueOnce({ status: "success", data: { ...rowB(), state: "granted", decidedAt: "2026-09-13T10:00:00.000Z" } });
      listConsents.mockResolvedValue({ status: "success", data: [{ ...rowB(), state: "granted", decidedAt: "2026-09-13T10:00:00.000Z" }] });
      await act(async () => {
        buttonIn(row("c-B")!, "Grant consent")!.click();
      });
      await flush();
      expect(decideConsent).toHaveBeenCalledTimes(1);
      expect(decideConsent).toHaveBeenCalledWith("c-B", "granted");
    });

    it(`${page} page: learner A's list answering AFTER the switch to B is discarded — A's row never appears under B`, async () => {
      const a = deferred();
      listConsents.mockImplementationOnce(() => a.promise);
      await render(page, L1);
      expect(row("c-A")).toBeNull();

      listConsents.mockImplementationOnce(async () => ({ status: "success", data: [rowB()] }));
      await render(page, L2);
      expect(row("c-B")).not.toBeNull();
      // A's late answer lands now.
      await act(async () => {
        a.resolve({ status: "success", data: [base({})] });
      });
      await flush();
      expect(row("c-A")).toBeNull();
      expect(container.textContent).not.toContain(TEXT_A);
      expect(row("c-B")).not.toBeNull();
      expect(container.textContent).toContain(TEXT_B);
    });
  }

  it("record page: a refusal shown for learner A's row is not carried to learner B's page", async () => {
    listConsents.mockImplementationOnce(async () => ({ status: "success", data: [base({})] }));
    decideConsent.mockResolvedValueOnce({
      status: "error",
      error: { code: "CONSENT_DECISION_DENIED", message: "denied", ref: "AIVO-IEP-CANONICAL-403" },
    });
    await render("record", L1);
    await act(async () => {
      buttonIn(row("c-A")!, "Grant consent")!.click();
    });
    await flush();
    expect(container.querySelector('[role="alert"]')).not.toBeNull();

    listConsents.mockImplementationOnce(async () => ({ status: "success", data: [rowB()] }));
    await render("record", L2);
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.querySelector("[data-consent-refusal]")).toBeNull();
    expect(row("c-B")).not.toBeNull();
  });
});

describe("F2 — a row already decided with an unresolved reference is not told it 'can't be decided'", () => {
  for (const page of PAGES) {
    it(`${page} page: the notice on a GRANTED unlinked row is state-neutral, the revoke stays, and a written revoke goes out unblocked`, async () => {
      listConsents.mockResolvedValue({ status: "success", data: [grantedInvalid()] });
      await render(page, L1);
      const r = row("c-granted-invalid")!;
      expect(r).not.toBeNull();
      const notice = r.querySelector<HTMLElement>('[data-consent-binding-notice="unreadable"]')!;
      expect(notice).not.toBeNull();
      expect(notice.getAttribute("role")).toBe("status");
      expect(notice.getAttribute("data-consent-binding-standing")).toBe("decided");
      expect(r.textContent).toContain("Granted");
      expect(notice.textContent).toContain("The change isn't readable here");
      expect(notice.textContent).toContain(DECIDED_BODY);
      expect(notice.textContent).not.toContain(CORRECTION_FRAGMENT);
      expect(notice.textContent).not.toContain(DECIDABLE_FRAGMENT);
      // Nothing from the foreign record is quoted, and no version number is guessed.
      expect(container.innerHTML).not.toContain("pfor3ign");
      expect(container.innerHTML).not.toContain("vfor3ign");
      expect(r.textContent).not.toMatch(/version \d/i);
      // The one remaining action is a written revoke — offered, and never blocked by the binding.
      const revoke = buttonIn(r, "Revoke this consent")!;
      expect(revoke).toBeTruthy();
      await act(async () => {
        revoke.click();
      });
      await flush();
      const reason = r.querySelector<HTMLTextAreaElement>("textarea")!;
      expect(reason).not.toBeNull();
      const revokedRow: ConsentWire = grantedInvalid({ state: "revoked", revokedAt: "2026-09-14T10:00:00.000Z", revocationReason: "We changed our minds." });
      revokeConsent.mockResolvedValueOnce({ status: "success", data: revokedRow });
      listConsents.mockResolvedValue({ status: "success", data: [revokedRow] });
      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
        setter.call(reason, "We changed our minds.");
        reason.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(async () => {
        buttonIn(r, "Confirm revoke")!.click();
      });
      await flush();
      expect(revokeConsent).toHaveBeenCalledWith("c-granted-invalid", "We changed our minds.");
      expect(decideConsent).not.toHaveBeenCalled();
    });

    it(`${page} page: a GRANTED linked row (change card, change not serialized) carries the state-neutral sentence — never the correction claim`, async () => {
      listConsents.mockResolvedValue({ status: "success", data: [grantedInvalid({ linkedRecommendationId: REC_ID, boundChange: null })] });
      await render(page, L1);
      const r = row("c-granted-invalid")!;
      const card = r.querySelector<HTMLElement>(`[data-amendment-recommendation="${REC_ID}"]`)!;
      expect(card).not.toBeNull();
      expect(card.getAttribute("data-consent-binding")).toBe("unreadable");
      expect(card.querySelector('[data-consent-binding-standing="decided"]')!.textContent).toBe(DECIDED_BODY);
      expect(card.querySelector('[data-consent-binding-reference="invalid"]')).toBeNull();
      expect(r.textContent).not.toContain(CORRECTION_FRAGMENT);
      // The notice is suppressed for linked rows (the card carries the state), so the sentence appears exactly once.
      expect(r.querySelector('[data-consent-binding-notice="unreadable"]')).toBeNull();
      expect(r.textContent!.split(DECIDED_BODY).length - 1).toBe(1);
      expect(container.innerHTML).not.toContain("pfor3ign");
    });

    it(`${page} page: a PENDING row with the same unresolved reference still says the team must correct it first (notice and card)`, async () => {
      listConsents.mockResolvedValue({
        status: "success",
        data: [
          base({ id: "c-pending-invalid", planId: FOREIGN_PLAN, versionId: FOREIGN_VERSION, binding: null }),
          base({ id: "c-pending-linked-invalid", planId: FOREIGN_PLAN, versionId: FOREIGN_VERSION, binding: null, linkedRecommendationId: REC_ID, boundChange: null }),
        ],
      });
      await render(page, L1);
      const notice = row("c-pending-invalid")!.querySelector<HTMLElement>('[data-consent-binding-notice="unreadable"]')!;
      expect(notice.getAttribute("data-consent-binding-standing")).toBe("pending");
      expect(notice.textContent).toContain(CORRECTION_FRAGMENT);
      expect(notice.textContent).not.toContain(DECIDED_BODY);
      const card = row("c-pending-linked-invalid")!.querySelector<HTMLElement>(`[data-amendment-recommendation="${REC_ID}"]`)!;
      expect(card.querySelector('[data-consent-binding-reference="invalid"]')!.textContent).toContain(CORRECTION_FRAGMENT);
      expect(card.querySelector('[data-consent-binding-standing="decided"]')).toBeNull();
    });
  }

  it("consent page: declined / revoked / expired rows with an unresolved reference get the same state-neutral sentence and no decision affordance", async () => {
    listConsents.mockResolvedValue({
      status: "success",
      data: [
        grantedInvalid({ id: "c-declined", state: "declined" }),
        grantedInvalid({ id: "c-revoked", state: "revoked", revokedAt: "2026-09-14T10:00:00.000Z", revocationReason: "no" }),
        grantedInvalid({ id: "c-expired", state: "expired", decidedAt: null }),
      ],
    });
    await render("consent", L1);
    for (const id of ["c-declined", "c-revoked", "c-expired"]) {
      const r = row(id)!;
      expect(r).not.toBeNull();
      const notice = r.querySelector<HTMLElement>('[data-consent-binding-notice="unreadable"]')!;
      expect(notice.textContent).toContain(DECIDED_BODY);
      expect(notice.textContent).not.toContain(CORRECTION_FRAGMENT);
      expect(notice.textContent).not.toContain(DECIDABLE_FRAGMENT);
      expect(r.querySelector('[role="group"]')).toBeNull();
      expect(buttonIn(r, "Revoke this consent")).toBeUndefined();
    }
  });
});

describe("F3 — a readable change on a row whose plan reference the server refused says so BEFORE the click", () => {
  for (const page of PAGES) {
    it(`${page} page: boundChange present + binding null + planId → the card shows the exact change AND the correction sentence; the 409 then renders verbatim`, async () => {
      listConsents.mockResolvedValue({
        status: "success",
        data: [
          base({
            id: "c-linked-invalid",
            planId: FOREIGN_PLAN,
            versionId: FOREIGN_VERSION,
            linkedRecommendationId: REC_ID,
            boundChange: BOUND_CHANGE,
            binding: null,
          }),
        ],
      });
      await render(page, L1);
      const r = row("c-linked-invalid")!;
      const card = r.querySelector<HTMLElement>(`[data-amendment-recommendation="${REC_ID}"]`)!;
      expect(card.getAttribute("data-consent-binding")).toBe("unreadable");
      expect(card.getAttribute("data-amendment-change")).toBe("bound");
      // The exact change is readable — from → to, with the prior value struck through …
      expect(card.textContent).toContain("15 min → 20 min");
      expect(card.querySelector("del")!.textContent).toBe("15 min");
      expect(card.querySelector("ins")!.textContent).toBe("20 min");
      // … and the refused reference is said before the click, on the card itself.
      const correction = card.querySelector<HTMLElement>('[data-consent-binding-reference="invalid"]')!;
      expect(correction).not.toBeNull();
      expect(correction.textContent).toContain(CORRECTION_FRAGMENT);
      expect(r.textContent).not.toContain(DECIDED_BODY);
      // No foreign metadata, no guessed version number, no "plan changed" claim.
      expect(container.innerHTML).not.toContain("pfor3ign");
      expect(container.innerHTML).not.toContain("vfor3ign");
      expect(card.textContent).toContain("The plan version this request names isn't readable here");
      expect(card.getAttribute("data-amendment-decision")).toBe("requested");
      expect(card.textContent).not.toMatch(/Version \d/);
      // The buttons stay — the server remains the authority, and its refusal renders verbatim, focused, then a re-read.
      decideConsent.mockResolvedValueOnce({
        status: "error",
        error: {
          code: "CONSENT_REFERENCE_INVALID",
          message: "This consent references a plan or version that is not this learner's current record. The school team must correct the request before it can be decided.",
          ref: "AIVO-IEP-CANONICAL-409",
        },
      });
      await act(async () => {
        buttonIn(r, "Grant consent")!.click();
      });
      await flush();
      const alert = r.querySelector<HTMLElement>('[role="alert"]')!;
      expect(alert).not.toBeNull();
      expect(alert.getAttribute("data-consent-refusal")).toBe("CONSENT_REFERENCE_INVALID");
      expect(alert.textContent).toContain("The school team must correct the request before it can be decided.");
      expect(document.activeElement).toBe(alert);
      expect(listConsents).toHaveBeenCalledTimes(2);
      expect(r.textContent).not.toContain("Granted");
    });
  }
});
