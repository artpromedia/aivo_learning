// @vitest-environment jsdom
/**
 * Regression suite for FamilyIepCanonical and FamilyAskAgent gaps:
 *   - 404 (isNoPlanError) renders distinct "No IEP on file" state
 *   - planStatus === "lapsed" never renders "CURRENT ACTIVE" / "Active"
 *   - scheduled_only and in_force + scheduledVersion render separately with effectiveStart
 *   - Goal progress freshness (snapshotAsOf, latestObservationAt, snapshotStale)
 *   - Released notices allowlist filters out drafts; delivery_failed shows explanation
 *   - Consents cleared immediately on consentsResult error (403)
 *   - 401 / 403 / 503 distinct error states
 *   - FamilyAskAgent preserves text on failed turn, resets on learnerId switch & 403
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { CanonicalFamilyOverview, ConsentWire } from "@/lib/api/iepCanonical";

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

const getCanonicalFamilyOverview = vi.fn();
const listConsents = vi.fn();
const createAgentSession = vi.fn();
const createAgentTurn = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getCanonicalFamilyOverview: (...a: unknown[]) => getCanonicalFamilyOverview(...a),
    listConsents: (...a: unknown[]) => listConsents(...a),
    createAgentSession: (...a: unknown[]) => createAgentSession(...a),
    createAgentTurn: (...a: unknown[]) => createAgentTurn(...a),
  };
});

import { FamilyIepCanonical } from "../FamilyIepCanonical";
import { FamilyAskAgent } from "../FamilyAskAgent";

const L1 = "11111111-1111-1111-1111-111111111111";
const L2 = "22222222-2222-2222-2222-222222222222";

const baseOverview = (over: Partial<CanonicalFamilyOverview> = {}): CanonicalFamilyOverview => ({
  learnerId: L1,
  learnerName: "Jordan Mills",
  planStatus: "in_force",
  version: { id: "v3", versionNumber: 3, effectiveStart: "2026-09-01", effectiveEnd: "2027-08-31" },
  scheduledVersion: null,
  goals: [
    {
      id: "g1",
      statement: "Read grade-level passages aloud",
      domain: "reading",
      progress: "on track",
      snapshotAsOf: "2026-09-10T00:00:00Z",
      latestObservationAt: "2026-09-25T00:00:00Z",
      snapshotStale: true,
    },
  ],
  consentsPending: [],
  notices: [],
  meetings: [],
  ...over,
});

const pendingConsent: ConsentWire = {
  id: "c-1",
  learnerId: L1,
  planId: "p1",
  versionId: "v3",
  kind: "amendment",
  state: "pending",
  consentText: "Confidential consent text for learner 1",
  requestedAt: "2026-09-10T00:00:00Z",
  decidedAt: null,
  decidedByPersonId: null,
  decisionMethod: null,
  revokedAt: null,
  revocationReason: null,
  language: "en",
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  getCanonicalFamilyOverview.mockReset().mockResolvedValue({ status: "success", data: baseOverview() });
  listConsents.mockReset().mockResolvedValue({ status: "success", data: [] });
  createAgentSession.mockReset();
  createAgentTurn.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function renderEl(el: React.ReactElement) {
  await act(async () => {
    root.render(el);
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
}

function typeTextarea(el: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("FamilyIepCanonical — planStatus, freshness, notices allowlist, and error purge", () => {
  it("handles 404 (isNoPlanError) as a distinct 'No IEP on file' state rather than a generic load error", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({
      status: "error",
      error: { code: "SVC_404", message: "Not found", ref: "AIVO-IEP-CANONICAL-404" },
    });
    await renderEl(<FamilyIepCanonical learnerId={L1} />);
    expect(container.textContent).toContain("No IEP on file");
    expect(container.textContent).not.toContain("Could not load the IEP");
  });

  it("renders lapsed plan as LAPSED / EXPIRED (never CURRENT ACTIVE) while still showing goals", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({
      status: "success",
      data: baseOverview({ planStatus: "lapsed" }),
    });
    await renderEl(<FamilyIepCanonical learnerId={L1} />);
    expect(container.textContent).toContain("LAPSED / EXPIRED");
    expect(container.textContent).not.toContain("CURRENT ACTIVE");
    expect(container.textContent).toContain("Read grade-level passages aloud");
    expect(container.querySelector('[data-snapshot-stale="true"]')).toBeTruthy();
    expect(container.querySelector('[data-snapshot-as-of="2026-09-10T00:00:00Z"]')).toBeTruthy();
    expect(container.querySelector('[data-latest-observation-at="2026-09-25T00:00:00Z"]')).toBeTruthy();
  });

  it("renders scheduled_only and in_force + scheduledVersion separately with effectiveStart", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({
      status: "success",
      data: baseOverview({
        planStatus: "scheduled_only",
        version: null,
        scheduledVersion: { id: "v4", versionNumber: 4, effectiveStart: "2027-01-15" },
      }),
    });
    await renderEl(<FamilyIepCanonical learnerId={L1} />);
    expect(container.textContent).toContain("UPCOMING SCHEDULED");
    expect(container.textContent).not.toContain("CURRENT ACTIVE");

    getCanonicalFamilyOverview.mockResolvedValue({
      status: "success",
      data: baseOverview({
        planStatus: "in_force",
        scheduledVersion: { id: "v4", versionNumber: 4, effectiveStart: "2027-01-15" },
      }),
    });
    await renderEl(<FamilyIepCanonical key="in-force-scheduled" learnerId={L1} />);
    expect(container.textContent).toContain("CURRENT ACTIVE");
    expect(container.textContent).toContain("Upcoming scheduled replacement — Version 4");
    expect(container.querySelector('[data-scheduled-version="v4"]')).toBeTruthy();
  });

  it("filters out draft notices via isReleasedFamilyNotice and explains delivery_failed notices", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({
      status: "success",
      data: baseOverview({
        notices: [
          { id: "n-draft", noticeType: "meeting_notice", deliveryState: "draft", issuedAt: null },
          { id: "n-sent", noticeType: "prior_written_notice", deliveryState: "issued", issuedAt: "2026-09-01T00:00:00Z" },
          { id: "n-fail", noticeType: "procedural_safeguards", deliveryState: "delivery_failed", issuedAt: "2026-09-02T00:00:00Z" },
        ],
      }),
    });
    await renderEl(<FamilyIepCanonical learnerId={L1} />);
    expect(container.querySelector('[data-notice-id="n-draft"]')).toBeNull();
    expect(container.textContent).not.toContain("meeting notice");
    expect(container.querySelector('[data-notice-id="n-sent"]')?.textContent).toContain("Sent");
    expect(container.querySelector('[data-delivery-failed-note="n-fail"]')).toBeTruthy();
  });

  it("clears cached consents immediately when consentsResult transitions to 403 error", async () => {
    listConsents.mockResolvedValueOnce({ status: "success", data: [pendingConsent] });
    await renderEl(<FamilyIepCanonical learnerId={L1} />);
    expect(container.textContent).toContain("Confidential consent text for learner 1");

    // Simulate access revocation when consents re-read returns 403 (via learner reload or trigger)
    listConsents.mockResolvedValueOnce({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden", ref: "AIVO-IEP-CANONICAL-403" },
    });
    await renderEl(<FamilyIepCanonical learnerId={L2} />);
    expect(container.textContent).not.toContain("Confidential consent text for learner 1");
    expect(container.querySelector('[data-error-kind="access-denied"]')).toBeTruthy();
  });

  it("distinguishes 401 session expired, 403 access denied, and 503 service unavailable on overview load", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "error", error: { code: "SVC_401", message: "Unauthorized" } });
    await renderEl(<FamilyIepCanonical key="401" learnerId={L1} />);
    expect(container.querySelector('[data-error-kind="session-expired"]')).toBeTruthy();

    getCanonicalFamilyOverview.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await renderEl(<FamilyIepCanonical key="403" learnerId={L1} />);
    expect(container.querySelector('[data-error-kind="access-denied"]')).toBeTruthy();

    getCanonicalFamilyOverview.mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "Unavailable" } });
    await renderEl(<FamilyIepCanonical key="503" learnerId={L1} />);
    expect(container.querySelector('[data-error-kind="service-unavailable"]')).toBeTruthy();
  });
});

describe("FamilyAskAgent — no optimistic loss, learner reset, and 403 purge", () => {
  it("keeps typed text intact when createAgentTurn fails (never clears optimistically)", async () => {
    createAgentSession.mockResolvedValue({ status: "success", data: { id: "s1", learnerId: L1 } });
    createAgentTurn.mockResolvedValue({
      status: "error",
      error: { code: "SVC_503", message: "Unavailable" },
    });
    await renderEl(<FamilyAskAgent learnerId={L1} baseVersionId="v3" />);

    const openBtn = Array.from(container.querySelectorAll("button")).find((b) => /Ask about this plan/i.test(b.textContent ?? ""))!;
    await act(async () => openBtn.click());

    const ta = container.querySelector("textarea") as HTMLTextAreaElement;
    await act(async () => typeTextarea(ta, "What does supported mean?"));

    const sendBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Send")!;
    await act(async () => sendBtn.click());

    // Text must NOT have been discarded on failure!
    expect((container.querySelector("textarea") as HTMLTextAreaElement).value).toBe("What does supported mean?");
    expect(container.querySelector('[role="alert"]')).toBeTruthy();
  });

  it("resets sessionId, response, text, and error on learnerId switch and on 403", async () => {
    createAgentSession.mockResolvedValueOnce({ status: "success", data: { id: "s1", learnerId: L1 } });
    createAgentTurn.mockResolvedValueOnce({
      status: "success",
      data: {
        turnId: "t1",
        contentHash: "h1",
        state: "done",
        action: "answer_question",
        deterministicFallback: false,
        envelope: {
          learnerId: L1,
          audience: "parent",
          mode: "parent_explanation",
          planId: "p1",
          baseVersionId: "v3",
          activeVersionId: "v3",
          agentProfileVersion: "1",
          promptVersion: "1",
          model: "m",
          modelVersion: "1",
          deploymentId: "dep-1",
          hostingMode: "hosted",
          contractsVersion: "1",
          dataFreshAsOf: "2026-09-10T00:00:00Z",
          correlationId: "corr-1",
        },
        answer: [{ text: "Learner 1 private explanation", label: "verified", cites: [], material: false }],
        sufficiency: "Grounded in current plan.",
        proposal: null,
        missing: [],
        conflicts: [],
        refusal: null,
        toolReceipts: [],
        reasonCodes: [],
        createdArtifacts: [],
      },
    });
    await renderEl(<FamilyAskAgent learnerId={L1} baseVersionId="v3" />);
    const openBtn = Array.from(container.querySelectorAll("button")).find((b) => /Ask about this plan/i.test(b.textContent ?? ""))!;
    await act(async () => openBtn.click());

    const ta = container.querySelector("textarea") as HTMLTextAreaElement;
    await act(async () => typeTextarea(ta, "Question for learner 1"));
    const sendBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Send")!;
    await act(async () => sendBtn.click());
    expect(container.textContent).toContain("Learner 1 private explanation");
    expect((container.querySelector("textarea") as HTMLTextAreaElement).value).toBe("");

    // Switch to learner 2: previous response & session must be purged immediately.
    await renderEl(<FamilyAskAgent learnerId={L2} baseVersionId="v9" />);
    expect(container.textContent).not.toContain("Learner 1 private explanation");

    // On 403, clear session, response, and text.
    createAgentSession.mockResolvedValueOnce({
      status: "error",
      error: { code: "SVC_403", message: "Forbidden" },
    });
    await act(async () => typeTextarea(container.querySelector("textarea") as HTMLTextAreaElement, "Secret question"));
    const sendBtn2 = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Send")!;
    await act(async () => sendBtn2.click());
    expect((container.querySelector("textarea") as HTMLTextAreaElement).value).toBe("");
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("permission");
  });
});
