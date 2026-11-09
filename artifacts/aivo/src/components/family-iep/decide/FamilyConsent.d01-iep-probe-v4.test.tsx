// @vitest-environment jsdom
/**
 * D01 §3 / C07 — verifier probe, round 4 (kept as a regression), through
 * the REAL `FamilyConsent` page with the transport mocked to the exact
 * Result shapes `callCanonical` produces (next-intl is the real translator
 * over messages/en.json, throwing on a missing key).
 *
 * Quarantine transition: the C07 read-only report + quarantine procedure
 * moves a pending row with an invalid reference to `expired`. A grant
 * refused 409 `CONSENT_REFERENCE_INVALID` is followed by the chain re-read,
 * which now answers the row as `expired`. On the consent page the refusal
 * must stay — verbatim sentence + mono code, `role="alert"`, focused — while
 * the row moves to the decided section with the state-neutral body and no
 * decision affordance; never a recorded decision, never a foreign id.
 *
 * Both family pages retain the refusal when the row moves into history.
 * The consent page must not commit an empty-state claim while its newly
 * loaded list is still being synchronized into local state.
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

import { FamilyConsent } from "./FamilyConsent";
import { FamilyIepCanonical } from "@/components/iep-canonical/FamilyIepCanonical";

const L1 = "11111111-1111-1111-1111-111111111111";
const TEXT_A = "I consent to amend the reading fluency goal for the FIRST child as described above.";
const FOREIGN_PLAN = "pfor3ign-0000-4000-8000-000000000009";
const FOREIGN_VERSION = "vfor3ign-0000-4000-8000-000000000009";
const INVALID_MESSAGE =
  "This consent references a plan or version that is not this learner's current record. The school team must correct the request before it can be decided.";
const DECIDED_BODY =
  "We can't show what this consent was linked to on this page — it isn't part of this learner's current record. Your decision stands as recorded; a granted consent can still be withdrawn in writing.";

const WAITING: ConsentBindingWire = { planId: "p1", versionId: "v7", versionNumber: 7, activeVersionId: "v7", activeVersionNumber: 7, state: "waiting" };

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
const pendingInvalid = (): ConsentWire => base({ id: "c-quarantine", planId: FOREIGN_PLAN, versionId: FOREIGN_VERSION, binding: null });

const overviewFor = (learnerId: string, learnerName: string): CanonicalFamilyOverview => ({
  learnerId,
  learnerName,
  version: { id: "v7", versionNumber: 7, effectiveStart: "2026-01-01", effectiveEnd: null },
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
  getCanonicalFamilyOverview.mockImplementation(async (id: string) => ({ status: "success", data: overviewFor(id, "Jordan Mills") }));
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
const row = (id: string) => container.querySelector<HTMLElement>(`[data-consent-row="${id}"]`);
const buttonIn = (el: HTMLElement, label: string) =>
  Array.from(el.querySelectorAll("button")).find((b) => b.textContent?.includes(label)) as HTMLButtonElement | undefined;

describe("D01 IEP probe v4 — a refusal survives the re-read that moves the row out of 'pending'", () => {
  it.each([
    ["consent", FamilyConsent],
    ["record", FamilyIepCanonical],
  ] as const)("%s page: a quarantined row becomes expired while its refusal remains shown and focused", async (page, Page) => {
    listConsents.mockResolvedValueOnce({ status: "success", data: [pendingInvalid()] });
    await act(async () => {
      root.render(<Page learnerId={L1} />);
    });
    await flush();
    const r0 = row("c-quarantine")!;
    expect(r0).not.toBeNull();
    expect(r0.querySelector('[role="group"]')).not.toBeNull();

    decideConsent.mockResolvedValueOnce({
      status: "error",
      error: { code: "CONSENT_REFERENCE_INVALID", message: INVALID_MESSAGE, ref: "AIVO-IEP-CANONICAL-409" },
    });
    // The C07 quarantine moved the pending row to `expired` in the meantime.
    listConsents.mockResolvedValue({ status: "success", data: [{ ...pendingInvalid(), state: "expired" }] });
    await act(async () => {
      buttonIn(r0, "Grant consent")!.click();
    });
    await flush();

    expect(decideConsent).toHaveBeenCalledTimes(1);
    expect(decideConsent).toHaveBeenCalledWith("c-quarantine", "granted");
    expect(listConsents).toHaveBeenCalledTimes(2);
    // The row now reads as decided: no decision group, no "Granted", no foreign metadata, no guessed number.
    expect(container.querySelector('[role="group"]')).toBeNull();
    expect(container.textContent).toContain("Expired");
    expect(container.textContent).not.toContain("Granted");
    expect(container.innerHTML).not.toContain("pfor3ign");
    expect(container.innerHTML).not.toContain("vfor3ign");
    expect(row("c-quarantine")!.textContent).not.toMatch(/version \d/i);
    // The refusal is still the page's answer — verbatim, code in mono, alert, focused.
    const alert = container.querySelector<HTMLElement>('[role="alert"]');
    expect(alert, "the refusal alert vanished with the re-read").not.toBeNull();
    expect(alert!.textContent).toContain(INVALID_MESSAGE);
    expect(alert!.querySelector(".font-mono")!.textContent).toBe("CONSENT_REFERENCE_INVALID");
    expect(document.activeElement).toBe(alert);
    if (page === "consent") {
      const notice = row("c-quarantine")!.querySelector<HTMLElement>('[data-consent-binding-notice="unreadable"]')!;
      expect(notice.getAttribute("role")).toBe("status");
      expect(notice.getAttribute("data-consent-binding-standing")).toBe("decided");
      expect(notice.textContent).toContain(DECIDED_BODY);
    }
  });

  it("never commits an empty-state message while synchronizing a list with pending consents", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [base({})] });
    const committedText: string[] = [];
    await act(async () => {
      root.render(
        <React.Profiler id="consent-page" onRender={() => committedText.push(container.textContent ?? "")}>
          <FamilyConsent learnerId={L1} />
        </React.Profiler>,
      );
    });
    await flush();
    expect(committedText.length).toBeGreaterThan(0);
    expect(committedText.filter((text) => text.includes("Nothing is waiting for your decision"))).toEqual([]);
    expect(row("c-A")).not.toBeNull();
    expect(container.textContent).toContain(TEXT_A);
  });

  it("still shows the empty state after the current learner's empty list is loaded", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [] });
    await act(async () => {
      root.render(<FamilyConsent learnerId={L1} />);
    });
    await flush();
    expect(container.textContent).toContain("Nothing is waiting for your decision");
    expect(container.querySelector("[data-consent-row]")).toBeNull();
  });
});
