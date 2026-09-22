// @vitest-environment jsdom
/**
 * D01 §3 / C07 — verifier probe, round 3 (kept as a regression), through
 * the REAL `FamilyConsent` page with the transport mocked to the exact
 * Result shapes `callCanonical` produces.
 *
 * Child boundary on a learner switch: after learner A's consents were read,
 * the SAME mounted page is re-rendered for learner B (the Next.js App Router
 * keeps a page component's instance across a dynamic-segment change). While
 * B's consent list is still in flight, no consent row of A — its verbatim
 * text, its decision buttons, its consent id — may render under B, and no
 * decision may be sent for A's row. The consent page's `loading` gate
 * (`consentsResult.status === "loading"` → `<Loading>`) is what keeps this
 * true; this probe pins it.
 *
 * The same scenario against `FamilyIepCanonical` (the stale state's safe
 * return) was verify-3 F1; since fix round 4 BOTH pages tag the list with
 * the learner it was read for inside the fetcher (`tagConsentsWithLearner`)
 * and render only a list tagged with the rendered learner, so the boundary
 * no longer rests on the loading gate's timing. The record-page scenario,
 * the post-answer and late-answer cases, and the refusal reset are pinned in
 * `FamilyConsent.d01-iep-fix4.test.tsx`.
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

const L1 = "11111111-1111-1111-1111-111111111111";
const L2 = "22222222-2222-2222-2222-222222222222";
const TEXT_A = "I consent to amend the reading fluency goal for the FIRST child as described above.";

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

describe("child boundary — a learner switch never shows the previous child's consent rows under the new child", () => {
  it("consent page: while learner B's consent list is in flight, learner A's row is not rendered and cannot be decided", async () => {
    getCanonicalFamilyOverview.mockImplementation(async (id: string) => ({
      status: "success",
      data: overviewFor(id, id === L1 ? "Jordan Mills" : "Riley Mills"),
    }));
    listConsents.mockImplementationOnce(async () => ({ status: "success", data: [base({})] }));
    await act(async () => {
      root.render(<FamilyConsent learnerId={L1} />);
    });
    await flush();
    expect(row("c-A")).not.toBeNull();
    expect(container.textContent).toContain(TEXT_A);

    // Learner B: the overview answers at once, the consent list never does.
    listConsents.mockImplementationOnce(() => new Promise(() => {}));
    await act(async () => {
      root.render(<FamilyConsent learnerId={L2} />);
    });
    await flush();
    expect(listConsents).toHaveBeenLastCalledWith(L2);
    // Nothing of A's under B: no row, no verbatim text, no decision control for A's id.
    expect(row("c-A")).toBeNull();
    expect(container.textContent).not.toContain(TEXT_A);
    expect(container.querySelector('[role="group"]')).toBeNull();
    expect(decideConsent).not.toHaveBeenCalled();
  });
});
