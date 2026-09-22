// @vitest-environment jsdom
/**
 * D01 §3 / C07 — fix round 2 regressions (verify-1 F2, F3, F4), driven
 * through the REAL `FamilyConsent` and `FamilyIepCanonical` pages with the
 * transport mocked to the exact Result shapes `callCanonical` produces;
 * next-intl is the real translator over messages/en.json, throwing on a
 * missing key.
 *
 *   - F2: a WAITING row bound to a LATER draft than the plan's active version
 *     (`binding.state="waiting"`, `versionNumber 8 > activeVersionNumber 7`)
 *     is never described with the stale "not the current version; this plan
 *     is now on version N" sentence — the server did not call it stale, so
 *     the card must not imply the plan moved past the request.
 *   - F3: the stale card's in-page Refresh (the affordance that keeps a
 *     half-written revoke reason mounted) is a ≥44px target like every other
 *     D01 control.
 *   - F4: two submissions inside ONE React batch make ONE request on both
 *     family surfaces (the in-flight lock is a ref set synchronously before
 *     the await, not the render closure's `busyConsentId`).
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
const REC_ID = "3f2a1c9e-7b41-4d2e-9a10-6c5b8e4d2a77";
const AMENDMENT_TEXT = "I consent to amend the reading fluency goal as described above, effective from the next session.";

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
/** A request written against draft v8 while the plan's active version is still v7 — `describeConsentBinding` calls this WAITING. */
const WAITING_LATER_DRAFT: ConsentBindingWire = { planId: "p1", versionId: "v8", versionNumber: 8, activeVersionId: "v7", activeVersionNumber: 7, state: "waiting" };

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

async function render(page: "consent" | "record") {
  await act(async () => {
    root.render(page === "consent" ? <FamilyConsent learnerId={L1} /> : <FamilyIepCanonical learnerId={L1} />);
  });
  await flush();
}

const findButton = (label: string) =>
  Array.from(container.querySelectorAll("button")).find((b) => b.textContent?.includes(label));

const row = (id: string) => container.querySelector<HTMLElement>(`[data-consent-row="${id}"]`)!;
const card = () => container.querySelector<HTMLElement>(`[data-amendment-recommendation="${REC_ID}"]`)!;
const appliesToRow = () => {
  const dts = Array.from(card().querySelectorAll("dt"));
  const dt = dts.find((d) => d.textContent === "Applies to")!;
  return dt.nextElementSibling!.textContent;
};

describe("F2 — a WAITING row bound to a later draft than the active version", () => {
  for (const page of ["consent", "record"] as const) {
    it(`${page}: says "the version this change was written against", never the stale "now on version N" sentence`, async () => {
      listConsents.mockResolvedValue({
        status: "success",
        data: [base({ versionId: "v8", boundChange: { ...BOUND_CHANGE, baseVersionId: "v8", baseVersionNumber: 8 }, binding: WAITING_LATER_DRAFT })],
      });
      await render(page);
      const r = row("c-amend");
      expect(r.getAttribute("data-consent-binding")).toBe("waiting");
      expect(r.querySelector('[data-binding-pill="base"]')!.textContent).toBe("Base version 8");
      expect(r.querySelector('[data-binding-pill="waiting"]')!.textContent).toContain("Awaiting your decision");
      expect(card().getAttribute("data-amendment-decision")).toBe("requested");
      expect(appliesToRow()).toBe("Version 8 — the version this change was written against");
      expect(card().textContent).not.toContain("not the current version");
      expect(card().textContent).not.toContain("this plan is now on version");
      expect(container.textContent).not.toContain("Plan changed");
      // The scope sentence names the bound version, not the active one.
      expect(card().textContent).toContain("Your consent authorizes only this change on version 8.");
    });
  }

  it("a server `stale` verdict still gets the superseded sentence (the plan DID move past the request)", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v9", versionNumber: 9 }) });
    listConsents.mockResolvedValue({ status: "success", data: [base({ binding: STALE })] });
    await render("consent");
    expect(card().getAttribute("data-amendment-decision")).toBe("stale");
    expect(appliesToRow()).toBe("Version 7 — not the current version; this plan is now on version 9");
  });

  it("a server `state: null` verdict on a non-active bound version is not called superseded either", async () => {
    listConsents.mockResolvedValue({
      status: "success",
      data: [
        base({
          state: "declined",
          decidedAt: "2026-09-13T10:00:00.000Z",
          versionId: "v8",
          boundChange: { ...BOUND_CHANGE, baseVersionId: "v8", baseVersionNumber: 8 },
          binding: { ...WAITING_LATER_DRAFT, state: null },
        }),
      ],
    });
    await render("consent");
    expect(appliesToRow()).toBe("Version 8 — the version this change was written against");
    expect(card().textContent).not.toContain("this plan is now on version");
  });

  it("only a service older than `binding` (field absent) leaves the client id comparison in force", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v9", versionNumber: 9 }) });
    const older = base({});
    delete (older as Partial<ConsentWire>).binding;
    listConsents.mockResolvedValue({ status: "success", data: [older] });
    await render("consent");
    expect(card().getAttribute("data-amendment-decision")).toBe("stale");
    expect(appliesToRow()).toBe("Version 7 — not the current version; this plan is now on version 9");
  });
});

describe("F3 — the stale card's in-page Refresh is a ≥44px target", () => {
  it("min-h-[44px], like the notice's return and the decision buttons", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: overview({ id: "v9", versionNumber: 9 }) });
    listConsents.mockResolvedValue({
      status: "success",
      data: [base({ id: "c-granted", state: "granted", decidedAt: "2026-09-12T10:00:00.000Z", binding: STALE })],
    });
    await render("consent");
    const refresh = Array.from(card().querySelectorAll("button")).find((b) => b.textContent?.includes("Refresh"))!;
    expect(refresh).toBeTruthy();
    expect(refresh.className).toMatch(/min-h-\[44px\]/);
    expect(refresh.className).not.toMatch(/min-h-\[40px\]/);
    // Every D01 control on the page is 44px.
    const returnLink = row("c-granted").querySelector<HTMLElement>('[data-consent-binding-notice="stale"] a')!;
    expect(returnLink.getAttribute("href")).toBe(`/family/${L1}/iep`);
    expect(returnLink.className).toMatch(/min-h-\[44px\]/);
    for (const b of Array.from(container.querySelectorAll("button"))) {
      if (b.className.includes("min-h-[")) expect(b.className).toMatch(/min-h-\[44px\]/);
    }
  });
});

describe("F4 — two submissions inside ONE React batch make one request", () => {
  for (const page of ["consent", "record"] as const) {
    it(`${page}: two clicks on Grant in one act → decideConsent once; the lock releases after the response`, async () => {
      listConsents.mockResolvedValue({ status: "success", data: [base({ linkedRecommendationId: null, boundChange: null })] });
      let settle!: (value: unknown) => void;
      decideConsent.mockReturnValueOnce(new Promise((resolve) => (settle = resolve)));
      await render(page);
      const grant = findButton("Grant consent")!;
      await act(async () => {
        grant.click();
        grant.click();
      });
      expect(decideConsent).toHaveBeenCalledTimes(1);
      // Mixed pair in the same batch: still nothing more goes out.
      await act(async () => {
        findButton("Decline")!.click();
      });
      expect(decideConsent).toHaveBeenCalledTimes(1);
      // The server refuses (already decided elsewhere): the lock is released,
      // the refusal is shown, and the row can be acted on again.
      await act(async () => {
        settle({ status: "error", error: { code: "already_decided", message: "already decided", ref: "AIVO-IEP-CANONICAL-409" } });
      });
      await flush();
      expect(row("c-amend").querySelector('[role="alert"]')!.getAttribute("data-consent-refusal")).toBe("already_decided");
      decideConsent.mockResolvedValueOnce({ status: "error", error: { code: "already_decided", message: "already decided" } });
      await act(async () => {
        findButton("Decline")!.click();
      });
      await flush();
      expect(decideConsent).toHaveBeenCalledTimes(2);
    });

    it(`${page}: a revoke and a decision cannot overlap either`, async () => {
      listConsents.mockResolvedValue({
        status: "success",
        data: [base({ id: "c-granted", state: "granted", decidedAt: "2026-09-12T10:00:00.000Z", linkedRecommendationId: null, boundChange: null })],
      });
      revokeConsent.mockReturnValueOnce(new Promise(() => {}));
      await render(page);
      await act(async () => {
        findButton("Revoke this consent")!.click();
      });
      const textarea = container.querySelector<HTMLTextAreaElement>("#revoke-reason-c-granted")!;
      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
        setter.call(textarea, "We moved districts");
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await act(async () => {
        findButton("Confirm revoke")!.click();
        findButton("Confirm revoke")!.click();
      });
      expect(revokeConsent).toHaveBeenCalledTimes(1);
      expect(decideConsent).not.toHaveBeenCalled();
    });
  }
});
