// @vitest-environment jsdom
/**
 * D01 §4 verification probes, round 3 — operator queue (SafetyReviewQueue)
 * rendered for real over the mocked GET /api/trust wire. Refutation targets:
 *   • a queued row the drainer could not send for a reason OTHER than an
 *     authority deferral (delivery.ts finalizeNonAccepted `no_channel`: back
 *     to queued, attempts uncharged, backoff, lastError "no safety delivery
 *     channel configured") must not read "Nothing to do yet";
 *   • the escalate confirmation's commit control (the button that actually
 *     sends the decision) is a ≥44px hit target like the row controls.
 * Cases that FAIL against the current source are quoted in
 * D01-safety-verify-3.md; the green controls stay here.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Result, SafetyDelivery, SafetyReview, TrustSafetyData } from "@/lib/contracts/types";
import enMessages from "../../../messages/en.json";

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
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

const getTrustSafety = vi.fn<() => Promise<Result<TrustSafetyData>>>();
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, getTrustSafety: () => getTrustSafety(), resolveSafetyReview: vi.fn() };
});

import { SafetyReviewQueue, rowNextAction } from "./SafetyReviewQueue";

const MINUTE = 60_000;
const soon = () => new Date(Date.now() + 5 * MINUTE).toISOString();

function delivery(over: Partial<SafetyDelivery> = {}): SafetyDelivery {
  return {
    recipientRole: "guardian",
    recipientName: "Grace Nwosu",
    channel: "email",
    status: "queued",
    attempts: 0,
    lastError: "",
    nextAttemptAt: null,
    suppressedReason: "",
    deferredReason: "",
    holdReason: "",
    escalationDueAt: new Date(Date.now() + 25 * MINUTE).toISOString(),
    deliveredAt: null,
    acknowledgedAt: null,
    overdue: false,
    leaseExpired: false,
    ...over,
  };
}
function review(over: Partial<SafetyReview> = {}): SafetyReview {
  const deliveries = over.deliveries ?? [];
  return {
    id: "rv-p3",
    learner: "Ada Nwosu",
    severity: "crisis",
    reason: "Crisis language detected",
    notifiedGuardian: false,
    notifiedCounselor: false,
    time: "09:14:02",
    deliveries,
    deliveryEvidence: deliveries.length > 0 ? "recorded" : "unknown",
    overdue: false,
    ...over,
  };
}
function wire(reviews: SafetyReview[]): TrustSafetyData {
  return {
    ai: { kpis: [], guardrails: [] },
    a11y: { levels: [], access: [] },
    audit: [],
    certs: [],
    reviewQueue: reviews,
    safetyDelivery: { queued: 0, claimed: 0, accepted: 0, delivered: 0, failed: 0, suppressed: 0, acknowledged: 0, overdue: 0 },
  };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;
beforeEach(() => getTrustSafety.mockReset());
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
async function render(data: TrustSafetyData) {
  getTrustSafety.mockResolvedValue({ status: "success", data });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(React.createElement(SafetyReviewQueue));
  });
}
const rows = () => Array.from(container!.querySelectorAll<HTMLElement>('[data-testid="safety-delivery-row"]'));
const nextAction = (row: HTMLElement) => row.querySelector('[data-testid="safety-next-action"]')!.textContent!;
const D = enMessages.trust.review.delivery;

describe("D01 safety probe v3 — queued rows the drainer bounced for a non-authority reason", () => {
  it("control: an ordinary never-attempted queued row (no diagnostic, no backoff) is 'nothing to do yet'", async () => {
    await render(wire([review({ deliveries: [delivery({ status: "queued", attempts: 0 })] })]));
    const [row] = rows();
    expect(nextAction(row)).toContain(D.next.queued);
    expect(row.getAttribute("data-deferred")).toBe("false");
  });

  it("control: rowNextAction keys a held row on the server's deferredReason, not on the diagnostic text", () => {
    expect(rowNextAction(delivery({ status: "queued", attempts: 0, nextAttemptAt: soon(), deferredReason: "canonical_unavailable" }), false).key).toBe("deferredAt");
    expect(rowNextAction(delivery({ status: "queued", attempts: 0, nextAttemptAt: null, deferredReason: "canonical_unavailable" }), false).key).toBe("deferred");
  });
});
