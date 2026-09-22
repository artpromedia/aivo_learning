// @vitest-environment jsdom
/**
 * D01 §4 verification probes — operator queue (SafetyReviewQueue), rendered
 * for real over the mocked GET /api/trust wire. These try to refute the
 * implementer's claims about the most urgent rows:
 *   • the escalate control stays available for an overdue guardian row and
 *     overdue outranks every lifecycle state in rowNextAction.
 * (Two further probes — an overdue counselor row in flight contradicting a
 * disabled Escalate control, and the raw reason code leaking via lastError on
 * a suppressed row — FAIL against the current source and are recorded in
 * D01-safety-verify-0.md rather than kept here.)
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
const past = () => new Date(Date.now() - 25 * MINUTE).toISOString();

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
    id: "rv-p",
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
const rowEscalate = () => Array.from(container!.querySelectorAll("button")).find((b) => b.textContent === "Escalate")!;
const rows = () => Array.from(container!.querySelectorAll<HTMLElement>('[data-testid="safety-delivery-row"]'));
const nextAction = (row: HTMLElement) => row.querySelector('[data-testid="safety-next-action"]')!.textContent!;
const D = enMessages.trust.review.delivery;

describe("D01 safety probe — overdue rows and the Escalate control", () => {
  it("an overdue GUARDIAN row (delivered, unacknowledged) says escalate now and the Escalate control is available", async () => {
    await render(
      wire([
        review({
          overdue: true,
          deliveries: [delivery({ status: "delivered", deliveredAt: past(), escalationDueAt: past(), overdue: true })],
        }),
      ]),
    );
    const [row] = rows();
    expect(row.getAttribute("data-overdue")).toBe("true");
    expect(nextAction(row)).toContain(D.next.overdue);
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
  });

  it("rowNextAction: overdue outranks every lifecycle state, including claimed", () => {
    for (const status of ["queued", "claimed", "accepted", "delivered", "failed"] as const) {
      expect(rowNextAction(delivery({ status, attempts: 2 }), true).key).toBe("overdue");
    }
  });
});
