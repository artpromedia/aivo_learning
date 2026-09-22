// @vitest-environment jsdom
/**
 * D01 §4 verification probes, round 1 — operator queue (SafetyReviewQueue)
 * rendered for real over the mocked GET /api/trust wire. Tries to refute the
 * fix-1 claims:
 *   • two counselor rows where the server's per-row verdict marks one overdue
 *     while the other is in flight (the browser-clock variant of this case,
 *     and the stalled-lease chip wording, FAIL against the current source and
 *     are recorded in D01-safety-verify-1.md rather than kept here);
 *   • a suppressed row with no reason code still localizes ("access ended")
 *     and never prints a raw code;
 *   • an overdue failed row keeps the outage banner, the overdue instruction
 *     and an enabled Escalate.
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
const soon = () => new Date(Date.now() + 25 * MINUTE).toISOString();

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
    escalationDueAt: soon(),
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
    id: "rv-p1",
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
const chip = (scope: Element, label: string) =>
  Array.from(scope.querySelectorAll("span")).find((el) => (el.getAttribute("style") ?? "").includes("color") && el.textContent?.includes(label));
const D = enMessages.trust.review.delivery;

describe("D01 safety probe v1 — two counselor rows: one overdue, one in flight", () => {
  it("server per-row overdue on counselor A (roll-up true) + counselor B in flight: Escalate is enabled", async () => {
    await render(
      wire([
        review({
          overdue: true,
          deliveries: [
            delivery({ recipientRole: "counselor", recipientName: "Counselor A", status: "accepted", escalationDueAt: past(), overdue: true }),
            delivery({ recipientRole: "counselor", recipientName: "Counselor B", status: "queued", escalationDueAt: soon(), overdue: false }),
          ],
        }),
      ]),
    );
    const [a] = rows();
    expect(a.getAttribute("data-overdue")).toBe("true");
    expect(nextAction(a)).toContain(D.next.overdue);
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
    expect(container!.textContent).not.toContain(D.escalateQueued);
  });
});

describe("D01 safety probe v1 — stalled lease, empty reason, overdue failed", () => {
  it("rowNextAction: a claimed row with an expired lease is stalled even with attempts > 0, and never 'claimed'", () => {
    expect(rowNextAction(delivery({ status: "claimed", attempts: 2, leaseExpired: true }), false)).toEqual({ key: "claimedStalled", values: { count: 3 } });
    expect(rowNextAction(delivery({ status: "claimed", attempts: 2, leaseExpired: false }), false)).toEqual({ key: "claimed", values: { count: 3 } });
  });

  it("a suppressed row with an empty reason code localizes as 'access ended' and prints no raw code", async () => {
    await render(
      wire([review({ deliveries: [delivery({ status: "suppressed", suppressedReason: "", lastError: "suppressed: ", escalationDueAt: past() })] })]),
    );
    const [row] = rows();
    expect(row.querySelector('[data-testid="safety-suppressed-reason"]')!.textContent).toBe(`Reason: ${D.reason.unknown}.`);
    expect(row.textContent).not.toContain("suppressed:");
    expect(row.getAttribute("data-overdue")).toBe("false");
    expect(chip(row, D.overdue)).toBeUndefined();
  });

  it("an overdue FAILED row: overdue instruction outranks, outage banner stays, both glyphs present, Escalate enabled", async () => {
    await render(
      wire([
        review({
          overdue: true,
          deliveries: [delivery({ status: "failed", attempts: 3, lastError: "carrier rejected", escalationDueAt: past(), overdue: true })],
        }),
      ]),
    );
    const [row] = rows();
    expect(nextAction(row)).toContain(D.next.overdue);
    expect(nextAction(row)).not.toContain("Not delivered (attempts");
    expect(chip(row, D.failed)!.querySelector('[aria-hidden="true"]')!.textContent).toBe("⚠");
    expect(chip(row, D.overdue)!.querySelector('[aria-hidden="true"]')!.textContent).toBe("◷");
    expect(container!.textContent).toContain(D.outage);
    expect(row.textContent).toContain("carrier rejected");
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
  });

  it("a queued retry whose next_attempt_at already passed still states the schedule rather than inventing 'now'", async () => {
    const at = past();
    await render(wire([review({ deliveries: [delivery({ status: "queued", attempts: 1, nextAttemptAt: at })] })]));
    const [row] = rows();
    const time = new Date(at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    expect(nextAction(row)).toContain(`the next try is scheduled for ${time}`);
    expect(nextAction(row)).toContain("reach this adult another way");
  });
});
