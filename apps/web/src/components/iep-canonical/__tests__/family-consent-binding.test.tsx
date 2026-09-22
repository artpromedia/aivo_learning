// @vitest-environment jsdom
/**
 * RT D2 screen 5 hard-fail fidelity checks (IMPLEMENTATION-MAP §5):
 *
 *  - Consent rows are bound to THIS recommendation + base version (C7
 *    `linkedRecommendationId`), and prior consent is shown EXPLICITLY as
 *    not applicable — never treated as approval for a new change.
 *  - The only family-facing product identity is "Aivo Adaptive Learning
 *    Engine" — no model/provider identifiers anywhere.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ConsentWire } from "@/lib/api/iepCanonical";

const getCanonicalFamilyOverview = vi.fn();
const listConsents = vi.fn();
const decideConsent = vi.fn();
const revokeConsent = vi.fn();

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

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getCanonicalFamilyOverview: (...a: unknown[]) => getCanonicalFamilyOverview(...a),
    listConsents: (...a: unknown[]) => listConsents(...a),
    decideConsent: (...a: unknown[]) => decideConsent(...a),
    revokeConsent: (...a: unknown[]) => revokeConsent(...a),
  };
});

import { FamilyIepCanonical } from "../FamilyIepCanonical";
import { ConsentControl } from "../ConsentControl";

function consent(overrides: Partial<ConsentWire>): ConsentWire {
  return {
    id: "c1",
    learnerId: "l1",
    planId: "p1",
    versionId: null,
    linkedRecommendationId: null,
    kind: "amendment",
    state: "pending",
    consentText: "Consent to adjust the reading goal target from 60 to 52 WCPM.",
    requestedAt: "2026-09-16T00:00:00Z",
    decidedAt: null,
    decidedByPersonId: null,
    decisionMethod: null,
    revokedAt: null,
    revocationReason: null,
    language: "en",
    ...overrides,
  };
}

/** Pending consent BOUND to this recommendation + the base version (C7). */
const BOUND_PENDING = consent({ id: "c-bound", linkedRecommendationId: "r1", versionId: "v1" });

/** A consent granted for an EARLIER amendment — non-transferable. */
const PRIOR_GRANTED = consent({
  id: "c-prior",
  state: "declined",
  linkedRecommendationId: "r-old",
  versionId: "v-old",
  consentText: "Consent for the May 2025 amendment.",
  decidedAt: "2025-05-10T00:00:00Z",
  decidedByPersonId: "u-parent",
  decisionMethod: "digital_signature",
});

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getCanonicalFamilyOverview.mockReset().mockResolvedValue({
    status: "success",
    data: {
      learnerId: "l1",
      learnerName: "Maya Rodriguez",
      version: { id: "v1", versionNumber: 4, effectiveStart: "2026-03-12", effectiveEnd: null },
      goals: [],
      consentsPending: [],
      notices: [
        { id: "n1", noticeType: "prior_written_notice", deliveryState: "viewed", issuedAt: "2026-09-16T00:00:00Z" },
      ],
      meetings: [
        { id: "m1", planId: "p1", meetingType: "amendment", status: "scheduled", agreedTime: "2026-09-24T16:00:00Z", purpose: "Discuss goal change" },
      ],
    },
  });
  listConsents.mockReset().mockResolvedValue({ status: "success", data: [BOUND_PENDING, PRIOR_GRANTED] });
  decideConsent.mockReset();
  revokeConsent.mockReset();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
  });
  await act(async () => {});
}

const text = () => container!.textContent ?? "";

describe("ConsentControl — a consent is bound to ONE change", () => {
  it("shows the binding note for a consent linked to a recommendation + version", () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const r = createRoot(el);
    act(() => {
      r.render(<ConsentControl consent={BOUND_PENDING} onGrant={() => {}} onDecline={() => {}} />);
    });
    const binding = el.querySelector('[data-consent-binding="r1"]');
    expect(binding).not.toBeNull();
    expect(binding!.textContent).toMatch(/for this specific change only/i);
    expect(binding!.textContent).toMatch(/plan version it was drafted against/i);
    act(() => r.unmount());
    el.remove();
  });

  it("renders no binding claim for an unbound consent", () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const r = createRoot(el);
    act(() => {
      r.render(<ConsentControl consent={consent({})} onGrant={() => {}} onDecline={() => {}} />);
    });
    expect(el.querySelector("[data-consent-binding]")).toBeNull();
    act(() => r.unmount());
    el.remove();
  });
});

describe("FamilyIepCanonical — RT D2 screen 5", () => {
  it("binds the pending consent to this change and shows prior consent as explicitly not applicable", async () => {
    await render(<FamilyIepCanonical learnerId="l1" />);
    // The pending consent for THIS change carries its binding…
    expect(container!.querySelector('[data-consent-binding="r1"]')).not.toBeNull();
    // …and the earlier decision is a dashed, explicit not-applicable row —
    // never silently reused as approval.
    const prior = container!.querySelector('[data-prior-consent="c-prior"]');
    expect(prior).not.toBeNull();
    expect(prior!.textContent).toMatch(/applied only to that specific change/i);
    expect(prior!.textContent).toMatch(/not applicable to new changes/i);
    // The prior row never offers grant/decline again.
    expect(Array.from(prior!.querySelectorAll("button"))).toHaveLength(0);
  });

  it("keeps learner identity + version banner visible and truthful delivery states", async () => {
    await render(<FamilyIepCanonical learnerId="l1" />);
    expect(text()).toContain("Maya Rodriguez");
    expect(text()).toContain("CURRENT ACTIVE");
    expect(text()).toContain("Version 4");
    // DELIVERY_STATE_META wording for the viewed notice.
    expect(text()).toContain("Viewed");
  });

  it("shows ONLY the public product name — no model/provider identifiers", async () => {
    await render(<FamilyIepCanonical learnerId="l1" />);
    expect(text()).toContain("Powered by the Aivo Adaptive Learning Engine");
    // No infrastructure identity ever reaches the family surface.
    expect(text()).not.toMatch(/deployment|hostingMode|modelVersion|claude|gpt|anthropic|openai/i);
  });
});
