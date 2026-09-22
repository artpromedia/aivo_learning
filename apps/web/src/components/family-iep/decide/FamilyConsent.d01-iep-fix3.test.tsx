// @vitest-environment jsdom
/**
 * D01 §3 / C07 — fix round 3 regressions (verify-2 F1, F2, F3), driven
 * through the REAL `FamilyConsent` and `FamilyIepCanonical` pages with the
 * transport mocked to the exact Result shapes `callCanonical` produces.
 *
 *   - F1: under a marker pseudo-locale that wraps EVERY catalog string in
 *     ⟦ ⟧, a pending and a granted row contain no bare English — the
 *     consent-state pill's word ("Pending" / "Granted") now comes from
 *     `familyIep.decide.consent.control.state.*` like every other label in
 *     `ConsentControl` (verify-2 REFUTE 1, previously failing).
 *   - F2: while a decision on one row is in flight, EVERY decision control
 *     on the page is disabled (`busy` is page-wide, `data-consent-busy`), so
 *     a click on another row is refused by a disabled button — never
 *     silently dropped by the in-flight ref (verify-2 REFUTE 2, previously
 *     failing). Once the response settles, the other row can be decided.
 *   - F3: a `binding: null` row that names a plan / version the server left
 *     unresolved (`reference: "invalid"` — refused for BOTH outcomes with
 *     409 CONSENT_REFERENCE_INVALID) says the team must correct it first;
 *     the "you can still … decide" sentence is kept only for a plan-less,
 *     version-less linked row (server `none`, decidable).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { BoundChangeWire, CanonicalFamilyOverview, ConsentBindingWire, ConsentWire } from "@/lib/api/iepCanonical";
import enMessages from "../../../../messages/en.json";

/**
 * Marker pseudo-locale: every catalog string is wrapped in ⟦ ⟧ (ICU
 * placeholders substituted), so any bare English on screen is a literal.
 * Toggled per test through `MARK`; off, the real next-intl translator over
 * messages/en.json runs and throws on a missing key.
 */
let MARK = false;
vi.mock("next-intl", async () => {
  const actual = await vi.importActual<typeof import("next-intl")>("next-intl");
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => {
      const real = actual.createTranslator({
        locale: "en",
        messages: enMessages as never,
        namespace: ns as never,
        onError: (error) => {
          throw error;
        },
        getMessageFallback: ({ namespace, key }) => {
          throw new Error(`Missing i18n key: ${namespace}.${key}`);
        },
      });
      return (key: string, vals?: Record<string, unknown>) => {
        if (!MARK) return real(key as never, vals as never);
        const full = ns ? `${ns}.${key}` : key;
        const raw = lookup(full);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
        return `⟦${raw.replace(/\{(\w+)[^}]*\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`))}⟧`;
      };
    },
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
const AMENDMENT_TEXT = "I consent to amend the reading fluency goal as described above.";
const CORRECTION_BODY =
  "We can't show the linked change on this page. This request names a plan or version that isn't this learner's current record, so it can't be decided until the school team corrects it. The consent text below is the exact record it would govern.";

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
const WAITING: ConsentBindingWire = { planId: "p1", versionId: "v7", versionNumber: 7, activeVersionId: "v7", activeVersionNumber: 7, state: "waiting" };

const base = (over: Partial<ConsentWire>): ConsentWire => ({
  id: "c-1",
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

const overview: CanonicalFamilyOverview = {
  learnerId: L1,
  learnerName: "Jordan Mills",
  version: { id: "v7", versionNumber: 7, effectiveStart: "2026-01-01", effectiveEnd: null },
  goals: [],
  consentsPending: [],
  notices: [],
  meetings: [],
};

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  MARK = false;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview });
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
const row = (id: string) => container.querySelector<HTMLElement>(`[data-consent-row="${id}"]`)!;
/** The `ConsentControl` root inside a row (the card that carries the state pill and the decision group). */
const control = (id: string) => row(id).querySelector<HTMLElement>("div.rounded-input.bg-card")!;
const buttonIn = (el: HTMLElement, label: string) =>
  Array.from(el.querySelectorAll("button")).find((b) => b.textContent?.includes(label)) as HTMLButtonElement;

/** Strip everything the translator marked, the verbatim consent text (server data), dates, digits and glyphs. */
const stripMarked = (s: string) =>
  s
    .replace(/⟦[^⟧]*⟧/g, "")
    .replace(new RegExp(AMENDMENT_TEXT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), "")
    .replace(/[◑◷✓✕↺→\d/:,\s.APM-]+/g, " ")
    .trim();

describe("F1 — the consent-state pill's word comes from the catalog (no bare English in a row)", () => {
  for (const page of ["consent", "record"] as const) {
    it(`${page}: under the marker pseudo-locale, a pending and a granted ConsentControl contain no unmarked English`, async () => {
      MARK = true;
      listConsents.mockResolvedValue({
        status: "success",
        data: [base({}), base({ id: "c-2", state: "granted", decidedAt: "2026-09-12T10:00:00.000Z" })],
      });
      await render(page);
      expect(control("c-1").textContent).toContain("⟦Pending⟧");
      expect(control("c-2").textContent).toContain("⟦Granted⟧");
      expect(stripMarked(control("c-1").textContent ?? "")).toBe("");
      expect(stripMarked(control("c-2").textContent ?? "")).toBe("");
      // The whole consent-page row (pills, notice, control, date) is catalog-only too.
      if (page === "consent") {
        expect(stripMarked(row("c-1").textContent ?? "")).toBe("");
        expect(stripMarked(row("c-2").textContent ?? "")).toBe("");
      }
    });
  }

  it("with the real translator, the pill still reads glyph + word for every state the catalog knows", async () => {
    listConsents.mockResolvedValue({
      status: "success",
      data: [
        base({}),
        base({ id: "c-g", state: "granted", decidedAt: "2026-09-12T10:00:00.000Z" }),
        base({ id: "c-d", state: "declined", decidedAt: "2026-09-12T10:00:00.000Z", binding: null, planId: null, versionId: null }),
        base({ id: "c-r", state: "revoked", decidedAt: "2026-09-12T10:00:00.000Z", revokedAt: "2026-09-13T10:00:00.000Z", binding: null, planId: null, versionId: null }),
        base({ id: "c-e", state: "expired", binding: null, planId: null, versionId: null }),
      ],
    });
    await render("consent");
    // The web Pill renders the glyph (`aria-hidden`) and the word as two spans.
    const pill = (id: string) => Array.from(control(id).querySelectorAll("span")).map((s) => s.textContent);
    expect(pill("c-1")).toEqual(expect.arrayContaining(["◑", "Pending"]));
    expect(pill("c-g")).toEqual(expect.arrayContaining(["✓", "Granted"]));
    expect(pill("c-d")).toEqual(expect.arrayContaining(["✕", "Declined"]));
    expect(pill("c-r")).toEqual(expect.arrayContaining(["↺", "Revoked"]));
    expect(pill("c-e")).toEqual(expect.arrayContaining(["◷", "Expired"]));
  });

  it("a state the catalog does not know renders as an UNKNOWN state — never its raw wire value, never a guessed known state", async () => {
    listConsents.mockResolvedValue({
      status: "success",
      data: [base({ id: "c-x", state: "superseded" as ConsentWire["state"], binding: null, planId: null, versionId: null })],
    });
    await render("consent");
    expect(control("c-x").textContent).toContain("Status not recognized");
    expect(control("c-x").textContent).not.toContain("superseded");
    expect(control("c-x").textContent).not.toContain("Pending");
  });
});

describe("F2 — the in-flight lock is visible on every row; a click on another row is never silently dropped", () => {
  for (const page of ["consent", "record"] as const) {
    it(`${page}: while row 1's decision is pending, row 2's controls are disabled and busy; after the response, row 2's click goes out`, async () => {
      listConsents.mockResolvedValue({ status: "success", data: [base({}), base({ id: "c-2" })] });
      let settle!: (value: unknown) => void;
      decideConsent.mockReturnValueOnce(new Promise((resolve) => (settle = resolve)));
      await render(page);
      await act(async () => {
        buttonIn(row("c-1"), "Grant consent").click();
      });
      expect(decideConsent).toHaveBeenCalledTimes(1);
      // Both rows read as busy; every decision button on the page is disabled.
      expect(control("c-1").getAttribute("data-consent-busy")).toBe("true");
      expect(control("c-2").getAttribute("data-consent-busy")).toBe("true");
      expect(control("c-2").getAttribute("aria-busy")).toBe("true");
      const decline2 = buttonIn(row("c-2"), "Decline");
      expect(decline2.disabled).toBe(true);
      expect(buttonIn(row("c-2"), "Grant consent").disabled).toBe(true);
      expect(buttonIn(row("c-1"), "Decline").disabled).toBe(true);
      // A click on the disabled button is a no-op the browser refuses — nothing goes out and nothing is faked.
      await act(async () => {
        decline2.click();
      });
      await flush();
      expect(decideConsent).toHaveBeenCalledTimes(1);
      expect(row("c-2").textContent).toContain("Pending");
      expect(row("c-2").querySelector('[role="alert"]')).toBeNull();
      // The first request settles (refused: decided elsewhere) → the lock lifts everywhere.
      await act(async () => {
        settle({ status: "error", error: { code: "already_decided", message: "already decided", ref: "AIVO-IEP-CANONICAL-409" } });
      });
      await flush();
      expect(control("c-2").getAttribute("data-consent-busy")).toBeNull();
      expect(buttonIn(row("c-2"), "Decline").disabled).toBe(false);
      decideConsent.mockResolvedValueOnce({
        status: "success",
        data: base({ id: "c-2", state: "declined", decidedAt: "2026-09-12T10:05:00.000Z", binding: { ...WAITING, state: null } }),
      });
      await act(async () => {
        buttonIn(row("c-2"), "Decline").click();
      });
      await flush();
      expect(decideConsent).toHaveBeenCalledTimes(2);
      expect(decideConsent).toHaveBeenLastCalledWith("c-2", "declined");
      // The decided state comes from the response row: the consent page keeps the row
      // (`ConsentControl` read-only), the record page moves it to its prior-consent row.
      const decided = page === "consent" ? control("c-2") : container.querySelector<HTMLElement>('[data-prior-consent="c-2"]')!;
      expect(decided.textContent).toContain("Declined");
      expect(decided.textContent).not.toContain("Pending");
    });

    it(`${page}: a granted row's Confirm revoke is disabled too while another row's decision is in flight`, async () => {
      listConsents.mockResolvedValue({
        status: "success",
        data: [base({}), base({ id: "c-g", state: "granted", decidedAt: "2026-09-12T10:00:00.000Z" })],
      });
      decideConsent.mockReturnValueOnce(new Promise(() => {}));
      await render(page);
      await act(async () => {
        buttonIn(row("c-g"), "Revoke this consent").click();
      });
      const textarea = container.querySelector<HTMLTextAreaElement>("#revoke-reason-c-g")!;
      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
        setter.call(textarea, "We moved districts");
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
      });
      expect(buttonIn(row("c-g"), "Confirm revoke").disabled).toBe(false);
      await act(async () => {
        buttonIn(row("c-1"), "Grant consent").click();
      });
      expect(decideConsent).toHaveBeenCalledTimes(1);
      expect(buttonIn(row("c-g"), "Confirm revoke").disabled).toBe(true);
      await act(async () => {
        buttonIn(row("c-g"), "Confirm revoke").click();
      });
      expect(revokeConsent).not.toHaveBeenCalled();
      // The draft reason is untouched by the lock.
      expect(textarea.value).toBe("We moved districts");
    });
  }
});

describe("F3 — the unreadable copy follows the server's classification of the reference", () => {
  for (const page of ["consent", "record"] as const) {
    it(`${page}: an unresolved plan / version (reference "invalid") says the team must correct it first; no decision is promised`, async () => {
      listConsents.mockResolvedValue({
        status: "success",
        data: [
          // Unlinked row (notice) and linked row (card), both naming a foreign plan / version.
          base({ id: "c-human", planId: "pfor3ign-0000-4000-8000-000000000009", versionId: "vfor3ign-0000-4000-8000-000000000009", binding: null }),
          base({
            id: "c-linked",
            planId: "pfor3ign-0000-4000-8000-000000000009",
            versionId: "vfor3ign-0000-4000-8000-000000000009",
            linkedRecommendationId: REC_ID,
            boundChange: null,
            binding: null,
          }),
        ],
      });
      await render(page);
      const notice = row("c-human").querySelector<HTMLElement>('[data-consent-binding-notice="unreadable"]')!;
      expect(notice.getAttribute("data-consent-binding-reference")).toBe("invalid");
      expect(notice.textContent).toContain(CORRECTION_BODY);
      const card = row("c-linked").querySelector<HTMLElement>(`[data-amendment-recommendation="${REC_ID}"]`)!;
      expect(card.querySelector('[data-consent-binding-reference="invalid"]')!.textContent).toBe(CORRECTION_BODY);
      expect(container.textContent).not.toContain("You can still read and decide");
      // Nothing from the foreign record, no number, no stale claim.
      expect(container.innerHTML).not.toContain("pfor3ign");
      expect(container.innerHTML).not.toContain("vfor3ign");
      expect(row("c-human").textContent).not.toMatch(/Base version|Plan version|moved to v/);
      // The buttons stay (the server is the authority); on a click its refusal renders verbatim.
      expect(buttonIn(row("c-human"), "Grant consent").disabled).toBe(false);
      expect(buttonIn(row("c-human"), "Decline").disabled).toBe(false);
      decideConsent.mockResolvedValueOnce({
        status: "error",
        error: {
          code: "CONSENT_REFERENCE_INVALID",
          message: "This consent references a plan or version that is not this learner's current record. The school team must correct the request before it can be decided.",
          ref: "AIVO-IEP-CANONICAL-409",
        },
      });
      await act(async () => {
        buttonIn(row("c-human"), "Decline").click();
      });
      await flush();
      const alert = row("c-human").querySelector<HTMLElement>('[role="alert"]')!;
      expect(alert.getAttribute("data-consent-refusal")).toBe("CONSENT_REFERENCE_INVALID");
      expect(alert.textContent).toContain("The school team must correct the request before it can be decided.");
      expect(row("c-human").textContent).toContain("Pending");
    });

    it(`${page}: a plan-less, version-less linked row (reference "none") makes no correction claim — the row is decidable`, async () => {
      listConsents.mockResolvedValue({
        status: "success",
        data: [base({ id: "c-linked-only", planId: null, versionId: null, linkedRecommendationId: REC_ID, boundChange: null, binding: null })],
      });
      await render(page);
      expect(row("c-linked-only").getAttribute("data-consent-binding")).toBe("unreadable");
      const card = row("c-linked-only").querySelector<HTMLElement>(`[data-amendment-recommendation="${REC_ID}"]`)!;
      expect(card.textContent).toContain("The change isn't readable here");
      expect(card.querySelector('[data-consent-binding-reference]')).toBeNull();
      expect(container.textContent).not.toContain("until the school team corrects it");
      expect(buttonIn(row("c-linked-only"), "Grant consent").disabled).toBe(false);
      expect(buttonIn(row("c-linked-only"), "Decline").disabled).toBe(false);
    });
  }
});
