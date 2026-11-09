// @vitest-environment jsdom
/**
 * D01 §4 verification probe, round 6 — the operator queue after fix-6's
 * Escalate rule, attacked on the shapes the rule does NOT touch:
 *   • a stalled lease (claimed, server leaseExpired) keeps Escalate held —
 *     the row's own instruction must then not ask for an escalate (no
 *     instruction may ever be paired with a dead control);
 *   • an overdue row wears exactly two chips (its lifecycle state + Overdue),
 *     each glyph + word, and its data attributes say so — the operator never
 *     loses the lifecycle fact under the overdue verdict;
 *   • the Escalate note element exists only while the control is disabled
 *     (no stale `aria-describedby` target once a held row unblocks it);
 *   • a suppressed row never renders its raw `lastError` ("suppressed: <code>")
 *     and never a deadline, whatever `escalationDueAt` carries.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Result, SafetyDelivery, SafetyReview, TrustSafetyData } from "@/lib/contracts/types";
import enMessages from "../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (p: string): unknown =>
    p.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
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
import { SafetyReviewQueue } from "./SafetyReviewQueue";

const soon = () => new Date(Date.now() + 30 * 60_000).toISOString();
const past = () => new Date(Date.now() - 5 * 60_000).toISOString();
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
    id: "rv-p6",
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
const rowEscalate = () => Array.from(container!.querySelectorAll("button")).find((b) => b.textContent === "Escalate")!;
const chips = (scope: Element) =>
  Array.from(scope.querySelectorAll<HTMLElement>("span")).filter(
    (el) => (el.getAttribute("style") ?? "").includes("color") && el.querySelector('[aria-hidden="true"]') !== null,
  );
const D = enMessages.trust.review.delivery;

describe("D01 safety probe v6 — a stalled lease holds Escalate, and no instruction on the case asks for it", () => {
  it("claimed + leaseExpired counselor beside a queued guardian: chip says stalled, Escalate disabled with the note, neither row's next action mentions an escalate", async () => {
    await render(
      wire([
        review({
          deliveries: [
            delivery({ recipientRole: "counselor", recipientName: "J. Okafor", channel: "sms", status: "claimed", attempts: 1, leaseExpired: true }),
            delivery({ recipientRole: "guardian", status: "queued", attempts: 0 }),
          ],
        }),
      ]),
    );
    const [stalled, guardian] = rows();
    expect(chips(stalled).map((c) => c.textContent)).toEqual([D.claimedStalled]);
    expect(chips(stalled)[0].querySelector('svg[data-icon="circle-dashed"]')).toBeTruthy();
    expect(nextAction(stalled)).toBe(`${D.nextAction} ${D.next.claimedStalled.replace("{count}", "2")}`);
    const escalate = rowEscalate();
    expect(escalate.hasAttribute("disabled")).toBe(true);
    const noteId = escalate.getAttribute("aria-describedby")!;
    expect(container!.querySelector(`#${noteId}`)!.textContent).toBe(D.escalateQueued);
    for (const row of [stalled, guardian]) expect(nextAction(row).toLowerCase()).not.toContain("escalat");
  });
});

describe("D01 safety probe v6 — an overdue row keeps its lifecycle chip beside the Overdue chip", () => {
  it.each(["queued", "claimed", "accepted", "delivered", "failed"] as const)("status=%s + server overdue: exactly two chips (state + Overdue), data-overdue=true, Escalate enabled, no note in the DOM", async (status) => {
    await render(wire([review({ deliveries: [delivery({ status, attempts: status === "queued" ? 0 : 1, overdue: true, escalationDueAt: past() })] })]));
    const [row] = rows();
    const labels = chips(row).map((c) => c.textContent);
    expect(labels.length).toBe(2);
    expect(labels[0]).toBe(D[status]);
    expect(labels[1]).toBe(D.overdue);
    const iconNames = { queued: "clock-3", claimed: "circle-dashed", accepted: "circle-check", delivered: "badge-check", failed: "circle-alert" };
    expect(chips(row)[0].querySelector(`svg[data-icon="${iconNames[status]}"]`)).toBeTruthy();
    expect(chips(row)[1].querySelector('svg[data-icon="alarm-clock"]')).toBeTruthy();
    expect(row.getAttribute("data-status")).toBe(status);
    expect(row.getAttribute("data-overdue")).toBe("true");
    expect(nextAction(row)).toContain(D.next.overdue);
    const escalate = rowEscalate();
    expect(escalate.hasAttribute("disabled")).toBe(false);
    expect(escalate.getAttribute("aria-describedby")).toBeNull();
    expect(container!.textContent).not.toContain(D.escalateQueued);
  });
});

describe("D01 safety probe v6 — a suppressed row: no raw code, no deadline, whatever the wire's escalationDueAt says", () => {
  it.each([soon(), past(), null])("escalationDueAt=%s", async (escalationDueAt) => {
    await render(
      wire([
        review({
          deliveries: [
            delivery({
              recipientRole: "counselor",
              recipientName: "J. Okafor",
              status: "suppressed",
              suppressedReason: "assignment_revoked",
              lastError: "suppressed: assignment_revoked",
              escalationDueAt,
            }),
          ],
        }),
      ]),
    );
    const [row] = rows();
    expect(chips(row).map((c) => c.textContent)).toEqual([D.suppressed]);
    expect(chips(row)[0].querySelector('svg[data-icon="circle-slash"]')).toBeTruthy();
    expect(row.textContent).not.toContain("suppressed: assignment_revoked");
    expect(row.textContent).not.toContain("assignment_revoked");
    expect(row.textContent).toContain(D.reason.assignment_revoked);
    expect(row.textContent).not.toContain(D.deadline.split("{")[0].trim());
    expect(row.getAttribute("data-overdue")).toBe("false");
    expect(container!.textContent).not.toContain(D.outage);
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
  });
});
