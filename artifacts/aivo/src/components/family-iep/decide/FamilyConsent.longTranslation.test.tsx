// @vitest-environment jsdom
/**
 * D01 §3 — long-translation resilience for the consent binding states.
 *
 * A pseudo-locale stretches every catalog string ~3× (German/Finnish-length
 * labels) and the REAL `FamilyConsent` page renders the stale, unreadable and
 * denied states from it. The checks are the ones the SafetyReviewQueue suite
 * established for D01: every stretched string is present in full (nothing is
 * cut at the component boundary), no wrapping container or control carries a
 * class that would clip or refuse to wrap (`truncate`, `whitespace-nowrap`,
 * `overflow-hidden`), pill rows wrap, and the two decision buttons stack
 * below `sm` so long labels never overflow a phone width.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { CanonicalFamilyOverview, ConsentWire } from "@/lib/api/iepCanonical";
import enMessages from "../../../../messages/en.json";

/** Long-translation pseudo-locale (D01): every string is stretched ~3×. */
const stretch = (s: string) => `${s} ${s.replace(/\s+/g, "-")} ${s}`;

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return stretch(raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`)));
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

const L1 = "11111111-1111-1111-1111-111111111111";
const D = enMessages.familyIep.decide.consent;
const E = enMessages.errors;

const consent = (over: Partial<ConsentWire>): ConsentWire => ({
  id: "c1",
  learnerId: L1,
  planId: "p1",
  versionId: "v7",
  kind: "amendment",
  state: "pending",
  consentText: "I consent to amend the reading fluency goal as described above.",
  requestedAt: "2026-09-12T09:00:00.000Z",
  decidedAt: null,
  decidedByPersonId: null,
  decisionMethod: null,
  revokedAt: null,
  revocationReason: null,
  language: "en",
  linkedRecommendationId: null,
  boundChange: null,
  binding: { planId: "p1", versionId: "v7", versionNumber: 7, activeVersionId: "v9", activeVersionNumber: 9, state: "stale" },
  ...over,
});

const OVERVIEW: CanonicalFamilyOverview = {
  learnerId: L1,
  learnerName: "Jordan Mills",
  version: { id: "v9", versionNumber: 9, effectiveStart: "2026-01-01", effectiveEnd: null },
  goals: [],
  consentsPending: [],
  notices: [],
  meetings: [],
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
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

const NO_CLIP = /truncate|whitespace-nowrap|overflow-hidden/;
const findButton = (label: string) => Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes(label));

describe("FamilyConsent — long-translation pseudo-locale", () => {
  it("stale + unreadable notices and pills carry the stretched strings in full and can wrap", async () => {
    listConsents.mockResolvedValue({
      status: "success",
      data: [consent({}), consent({ id: "c2", binding: null, versionId: "v-x" })],
    });
    await render();

    const stale = container.querySelector<HTMLElement>('[data-consent-binding-notice="stale"]')!;
    for (const key of ["staleTitle", "staleBody", "staleReturn"] as const) {
      const long = stretch(D.binding[key]);
      expect(long.length).toBeGreaterThan(D.binding[key].length * 2.5);
      expect(stale.textContent).toContain(long);
    }
    expect(stale.className).not.toMatch(NO_CLIP);
    const link = stale.querySelector("a")!;
    expect(link.className).not.toMatch(NO_CLIP);
    expect(link.className).toContain("min-h-[44px]");

    const pillRow = container.querySelector<HTMLElement>('[data-consent-row="c1"] > div')!;
    expect(pillRow.className).toContain("flex-wrap");
    const moved = container.querySelector<HTMLElement>('[data-binding-pill="moved"]')!;
    expect(moved.textContent).toContain(stretch(D.binding.movedPill.replace("{version}", "9")));
    expect(moved.className).not.toMatch(NO_CLIP);
    const superseded = container.querySelector<HTMLElement>('[data-binding-pill="base-superseded"]')!;
    expect(superseded.textContent).toContain(stretch(D.binding.basePill.replace("{version}", "7")));

    const unreadable = container.querySelector<HTMLElement>('[data-consent-binding-notice="unreadable"]')!;
    expect(unreadable.textContent).toContain(stretch(D.binding.unreadableTitle));
    // `c2` names a plan + version the server left unresolved → the needs-correction body.
    expect(unreadable.textContent).toContain(stretch(D.binding.unreadableCorrectionBody));
    expect(unreadable.className).not.toMatch(NO_CLIP);
  });

  it("the refusal alert holds the stretched sentence, the code breaks rather than clips, and the buttons stack on phones", async () => {
    listConsents.mockResolvedValue({ status: "success", data: [consent({})] });
    decideConsent.mockResolvedValue({
      status: "error",
      error: { code: "CONSENT_DECISION_DENIED", message: "server sentence", ref: "AIVO-IEP-CANONICAL-403" },
    });
    await render();
    const grant = findButton("Grant consent")!;
    const group = grant.parentElement!;
    // Stacked by default, side-by-side only from `sm` — long labels never overflow 390px.
    expect(group.className).toContain("flex-col");
    expect(group.className).toContain("sm:flex-row");
    expect(grant.className).not.toMatch(NO_CLIP);
    await act(async () => {
      grant.click();
    });
    await flush();
    const alert = container.querySelector<HTMLElement>('[role="alert"]')!;
    expect(alert.textContent).toContain(stretch(E.consentDecisionDenied));
    expect(alert.textContent).toContain(stretch(D.decisionDeniedHint));
    expect(alert.className).not.toMatch(NO_CLIP);
    expect(alert.querySelector(".font-mono")!.className).toContain("break-all");
  });
});
