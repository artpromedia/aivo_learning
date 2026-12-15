// @vitest-environment jsdom
/**
 * SafetyReviewQueue (D03 §3 operator view). Renders the REAL component over a
 * mocked transport — the delivery evidence comes back the way GET /api/trust
 * serves it — and pins the things that make the screen honest:
 *   • queued / provider-accepted / delivered / failed / acknowledged / overdue
 *     are each glyph + text + color, never color-only;
 *   • the "notified" chips appear only where the wire carried evidence;
 *   • the no-recipient and channel-outage cases are visible with a next action,
 *     while a case with NO linked record says only that, never "nobody is
 *     assigned" — and escalating it promises no notification;
 *   • an overdue escalation stays visible on the server's clock, not the
 *     browser's;
 *   • nothing on the row (or in the confirm dialog) prints the crisis excerpt.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Result, SafetyDelivery, SafetyReview, TrustSafetyData } from "@/lib/contracts/types";
import enMessages from "../../../messages/en.json";
import { expectButtonTarget } from "@/components/primitives/primitiveStyles.test-utils";

/** Long-translation pseudo-locale (D01): every string is stretched ~3× (German/Finnish-length labels). */
const LONG = { on: false };
const stretch = (s: string) => (LONG.on ? `${s} ${s.replace(/\s+/g, "-")} ${s}` : s);

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return stretch(raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`)));
    },
  };
});

const toast = vi.fn();
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast }) }));

const getTrustSafety = vi.fn<() => Promise<Result<TrustSafetyData>>>();
const resolveSafetyReview = vi.fn();
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, getTrustSafety: () => getTrustSafety(), resolveSafetyReview: (...a: unknown[]) => resolveSafetyReview(...a) };
});

import { SafetyReviewQueue } from "./SafetyReviewQueue";

const MINUTE = 60_000;
const soon = () => new Date(Date.now() + 25 * MINUTE).toISOString();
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
    id: "rv-1",
    learner: "Ada Nwosu",
    severity: "crisis",
    reason: "Crisis language detected",
    notifiedGuardian: false,
    notifiedCounselor: false,
    time: "09:14:02",
    deliveries,
    // Mirrors the server rule: rows present ⇒ "recorded". The two zero-row
    // verdicts are different claims, so a test that wants one says which.
    deliveryEvidence: deliveries.length > 0 ? "recorded" : "unknown",
    overdue: false,
    ...over,
  };
}

function wire(reviews: SafetyReview[], backlog?: Partial<TrustSafetyData["safetyDelivery"]>): TrustSafetyData {
  return {
    ai: { kpis: [], guardrails: [] },
    a11y: { levels: [], access: [] },
    audit: [],
    certs: [],
    reviewQueue: reviews,
    safetyDelivery: { queued: 0, claimed: 0, accepted: 0, delivered: 0, failed: 0, suppressed: 0, acknowledged: 0, overdue: 0, ...backlog },
  };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  LONG.on = false;
  toast.mockReset();
  getTrustSafety.mockReset();
  resolveSafetyReview.mockReset();
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(React.createElement(SafetyReviewQueue));
  });
}

/** The state chip carrying `label` — the styled span, not its text children. */
function chip(scope: Element, label: string): HTMLElement | undefined {
  return Array.from(scope.querySelectorAll("span")).find(
    (el) => (el.getAttribute("style") ?? "").includes("color") && el.textContent?.includes(label),
  );
}
// Read the two rendered colours so the comparison covers both the backlog
// strip and the independently rendered delivery row pills.
function luminance(rgb: string) {
  const channels = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(rgb);
  if (!channels) throw new Error(`Expected an opaque state colour, got ${rgb}`);
  const [r, g, b] = channels.slice(1).map((value) => {
    const c = Number(value) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function expectStateChip(scope: Element, label: string, glyph: string) {
  const el = chip(scope, label);
  expect(el, `chip for ${label}`).toBeTruthy();
  const icons: Record<string, string> = {
    "◔": "clock-3", "◑": "circle-dashed", "◐": "circle-check", "✓": "badge-check",
    "⚠": "circle-alert", "⊘": "circle-slash", "✓✓": "list-checks", "◷": "alarm-clock",
  };
  expect(el!.querySelector(`svg[data-icon="${icons[glyph]}"]`)).toBeTruthy();
  expect(el!.textContent).toContain(label);
  expect(el!.getAttribute("style")).toMatch(/color:/);
  const { color, backgroundColor } = getComputedStyle(el!);
  const fg = luminance(color);
  const bg = luminance(backgroundColor);
  expect((Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05), label).toBeGreaterThanOrEqual(4.5);
}
const deliveries = (id: string) => container!.querySelector(`[data-testid="safety-deliveries-${id}"]`)!;
/** The escalate button on the queue row (the confirm dialog is portalled out of `container`). */
const rowEscalate = () => Array.from(container!.querySelectorAll("button")).find((b) => b.textContent === "Escalate")!;

describe("SafetyReviewQueue — delivery backlog strip", () => {
  it("separates queued / claimed / provider-accepted / delivered / failed / suppressed / acknowledged / overdue with counts", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([review()], { queued: 4, claimed: 6, accepted: 2, delivered: 7, failed: 1, suppressed: 8, acknowledged: 5, overdue: 3 }),
    });
    await render();
    const strip = container!.querySelector('[data-testid="safety-delivery-backlog"]')!;
    expect(strip).toBeTruthy();
    for (const [label, glyph, count] of [
      ["Queued", "◔", "4"],
      ["Claimed · sending", "◑", "6"],
      ["Provider accepted", "◐", "2"],
      ["Delivered", "✓", "7"],
      ["Delivery failed", "⚠", "1"],
      ["Suppressed access", "⊘", "8"],
      ["Acknowledged", "✓✓", "5"],
      ["Overdue", "◷", "3"],
    ] as const) {
      expectStateChip(strip, label, glyph);
      // Each count sits in ITS cell: a suppressed row is never counted as a
      // delivery failure, nor a claimed one as queued (D01 §4, backlog ↔ rows).
      expect(chip(strip, label)!.textContent).toContain(count);
    }
  });

  it("labels its scope, because it counts the whole district and the rows below do not", async () => {
    getTrustSafety.mockResolvedValue({ status: "success", data: wire([review()], { queued: 9 }) });
    await render();
    const strip = container!.querySelector('[data-testid="safety-delivery-backlog"]')!;
    expect(strip.textContent).toContain("Every notification in this district, including cases already closed.");
  });
});

describe("SafetyReviewQueue — per-recipient delivery rows", () => {
  it("shows a queued guardian row with its channel and escalation deadline, and claims no contact", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([review({ deliveries: [delivery({ recipientRole: "guardian", channel: "email", status: "queued" })] })]),
    });
    await render();
    const block = deliveries("rv-1");
    expect(block.textContent).toContain("Assigned responsible adults");
    expect(block.textContent).toContain("Guardian");
    expect(block.textContent).toContain("Email");
    expectStateChip(block, "Queued", "◔");
    expect(block.textContent).toContain("Acknowledgment due by");
    // The pre-overdue line states the fact (an acknowledgment is due) and
    // never the "next adult" mechanism the server does not have (verify-1 F-1).
    expect(block.textContent).not.toContain("Escalate to next adult");
    // notifiedGuardian is false on the wire, so no "notified" chip anywhere.
    expect(container!.textContent).not.toContain("Guardian notified");
  });

  it("renders a delivered row and only then the 'Guardian notified' chip", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({
          notifiedGuardian: true,
          deliveries: [delivery({ status: "delivered", deliveredAt: new Date().toISOString() })],
        }),
      ]),
    });
    await render();
    expectStateChip(deliveries("rv-1"), "Delivered", "✓");
    expect(container!.textContent).toContain("Guardian notified");
    expect(container!.textContent).not.toContain("Counselor notified");
  });

  it("renders a failed row with attempts, the short channel error, and the outage notice", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({
          deliveries: [
            delivery({ recipientRole: "counselor", channel: "sms", status: "failed", attempts: 3, lastError: "channel rejected: 422" }),
          ],
        }),
      ], { failed: 1 }),
    });
    await render();
    const block = deliveries("rv-1");
    expectStateChip(block, "Delivery failed", "⚠");
    expect(block.textContent).toContain("Counselor");
    expect(block.textContent).toContain("SMS");
    expect(block.textContent).toContain("Attempts: 3");
    expect(block.textContent).toContain("channel rejected: 422");
    expect(block.textContent).toContain("A delivery channel failed");
  });

  it("swaps the deadline for an Overdue badge once the deadline has passed unacknowledged", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({ overdue: true, deliveries: [delivery({ status: "accepted", escalationDueAt: past(), overdue: true })] }),
      ], { overdue: 1 }),
    });
    await render();
    const block = deliveries("rv-1");
    expectStateChip(block, "Provider accepted", "◐");
    expectStateChip(block, "Overdue", "◷");
    expect(block.textContent).not.toContain("Acknowledgment due by");
  });

  it("keeps the server's overdue verdict even when the browser clock disagrees", async () => {
    // The deadline is 25 minutes in THIS browser's future, but the server —
    // whose clock decides — already marked the row overdue. A skewed client
    // must not be able to hide a live escalation (D03 §3).
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({ overdue: true, deliveries: [delivery({ status: "queued", escalationDueAt: soon(), overdue: true })] }),
      ], { overdue: 1 }),
    });
    await render();
    const block = deliveries("rv-1");
    expectStateChip(block, "Overdue", "◷");
    expect(block.textContent).not.toContain("Acknowledgment due by");
    // …and the review row itself is badged, so it reads as overdue while scanning.
    expect(container!.textContent).toContain("Overdue");
  });

  it("renders an acknowledged row, drops its deadline, and shows the counselor chip", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({
          notifiedCounselor: true,
          deliveries: [
            delivery({ recipientRole: "counselor", channel: "push", status: "acknowledged", acknowledgedAt: new Date().toISOString() }),
          ],
        }),
      ], { acknowledged: 1 }),
    });
    await render();
    const block = deliveries("rv-1");
    expectStateChip(block, "Acknowledged", "✓✓");
    expect(block.textContent).not.toContain("Acknowledgment due by");
    expect(container!.textContent).toContain("Counselor notified");
  });

  it("disables escalate while a counselor intent is still in flight, and says why in readable text", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([review({ deliveries: [delivery({ recipientRole: "counselor", channel: "push", status: "accepted" })] })]),
    });
    await render();
    const escalate = rowEscalate();
    expect(escalate.hasAttribute("disabled")).toBe(true);
    const noteId = escalate.getAttribute("aria-describedby")!;
    // The note says what enqueueSafetyIntents really does with a live intent
    // (leaves it alone) — never that a duplicate would be queued (verify-1 F-3).
    expect(container!.querySelector(`#${noteId}`)?.textContent).toBe(
      "A counselor notification for this case is still in flight — escalating again changes nothing for this adult until that send settles.",
    );
    expect(container!.querySelector(`#${noteId}`)?.textContent).not.toMatch(/duplicate/i);
  });

  it("re-enables escalate once the counselor row is settled, so a failed guardian can still be raised", async () => {
    // "Acknowledged" is not "in flight": keeping the control disabled here
    // would both block the operator and state a server fact the row denies.
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({
          notifiedCounselor: true,
          deliveries: [
            delivery({ recipientRole: "counselor", channel: "email", status: "acknowledged", acknowledgedAt: new Date().toISOString() }),
            delivery({ recipientRole: "guardian", channel: "sms", status: "failed", attempts: 2, lastError: "carrier rejected" }),
          ],
        }),
      ]),
    });
    await render();
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
    expect(container!.textContent).not.toContain("still in flight");
  });

  it("names the no-recipient case and the operator's next action", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([review({ deliveryEvidence: "noRecipients", deliveries: [] })]),
    });
    await render();
    const block = container!.querySelector('[data-testid="safety-no-recipient-rv-1"]')!;
    expect(block.textContent).toContain("No responsible adult is assigned");
    expect(block.textContent).toContain("Assign a guardian or counselor to this learner");
    expect(container!.querySelector('[data-testid="safety-deliveries-rv-1"]')).toBeNull();
    // Nothing is in flight, so escalating again is still offered.
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
  });
});

describe("SafetyReviewQueue — an unlinked case is reported as unknown, not as 'nobody is assigned'", () => {
  it("states only that no record is linked, and keeps the assignment claim off the screen", async () => {
    // `deliveryEvidence: "unknown"` is what the server returns when a crisis has
    // no linked intents AND no audited no-recipient outcome — intents may exist
    // unlinked, so the screen must not turn a missing join into a fact.
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([review({ deliveryEvidence: "unknown", deliveries: [] })]),
    });
    await render();
    const block = container!.querySelector('[data-testid="safety-unknown-delivery-rv-1"]')!;
    expect(block.textContent).toContain("No notification record is linked to this case");
    expect(block.textContent).toContain("This is not proof that nobody was told");
    expect(container!.textContent).not.toContain("No responsible adult is assigned");
    expect(container!.querySelector('[data-testid="safety-no-recipient-rv-1"]')).toBeNull();
  });

  it("stays quiet on a plain guardrail escalation, which raises no notification of its own", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([review({ severity: "escalation", deliveryEvidence: "unknown", deliveries: [] })]),
    });
    await render();
    expect(container!.querySelector('[data-testid="safety-unknown-delivery-rv-1"]')).toBeNull();
    expect(container!.textContent).toContain("Escalation");
  });
});

describe("SafetyReviewQueue — escalating promises only what the notifier can do", () => {
  const openConfirm = async () => {
    await act(async () => {
      rowEscalate().dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
  };
  const confirmEscalate = async () => {
    const dialog = document.querySelector('[aria-modal="true"]')!;
    const button = Array.from(dialog.querySelectorAll("button")).find((b) => b.textContent === "Escalate")!;
    await act(async () => {
      button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
  };

  it("does not promise a notification on a case proven to have no assigned adult", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([review({ deliveryEvidence: "noRecipients", deliveries: [] })]),
    });
    resolveSafetyReview.mockResolvedValue({ status: "success", data: { resolved: true } });
    await render();
    await openConfirm();
    expect(document.body.textContent).toContain("No adult is assigned to this learner");
    expect(document.body.textContent).not.toContain("queues a notification to their assigned adults");

    await confirmEscalate();
    expect(toast).toHaveBeenCalledWith(
      "Escalated — no assigned adult to notify. Assign a guardian or counselor now.",
      { tone: "error" },
    );
  });

  it("keeps the ordinary escalate copy where a notification really can be queued", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([review({ deliveries: [delivery({ status: "delivered", deliveredAt: new Date().toISOString() })] })]),
    });
    resolveSafetyReview.mockResolvedValue({ status: "success", data: { resolved: true } });
    await render();
    await openConfirm();
    expect(document.body.textContent).toContain("queues a notification to their assigned adults");

    await confirmEscalate();
    // The toast reports the signal, not a contact that has not happened yet.
    expect(toast).toHaveBeenCalledWith("Escalated — the delivery rows show what actually reaches an adult.", { tone: "success" });
  });
});

describe("SafetyReviewQueue — the crisis text stays on the server", () => {
  it("never prints an excerpt-shaped field, on the row or in the escalate confirmation", async () => {
    const EXCERPT = "i want to disappear and nobody would notice";
    // The wire has no excerpt field; an extra one proves the component renders
    // named contract fields rather than dumping whatever the server sent.
    const smuggled = { ...review({ deliveries: [delivery()] }), excerptRedacted: EXCERPT } as SafetyReview;
    getTrustSafety.mockResolvedValue({ status: "success", data: wire([smuggled]) });
    await render();
    expect(container!.textContent).not.toContain(EXCERPT);

    await act(async () => {
      rowEscalate().dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    // The dialog is portalled to document.body, so assert against the document.
    expect(document.body.textContent).toContain("Escalate this safety case?");
    expect(document.body.textContent).toContain("Ada Nwosu"); // naming the learner is the point of the confirm
    expect(document.body.textContent).not.toContain(EXCERPT);
  });
});

/**
 * D01 §4 — every operator row state maps to REAL server evidence
 * (safety_notifications.status / attempts / suppressed_reason / the server's
 * overdue verdict), names the responsible adult, and says the next action.
 * Delivered ≠ acknowledged: the delivered row asks for the adult's
 * acknowledgment, and only an `acknowledged` status ends the duty.
 */
describe("SafetyReviewQueue — D01 §4 row states, recipient responsibility and next action", () => {
  const D = enMessages.trust.review.delivery;
  const rows = () => Array.from(container!.querySelectorAll<HTMLElement>('[data-testid="safety-delivery-row"]'));
  const nextAction = (row: HTMLElement) => row.querySelector('[data-testid="safety-next-action"]')!.textContent!;
  const single = async (over: Partial<SafetyDelivery>, reviewOver: Partial<SafetyReview> = {}) => {
    getTrustSafety.mockResolvedValue({ status: "success", data: wire([review({ deliveries: [delivery(over)], ...reviewOver })]) });
    await render();
    const [row] = rows();
    expect(row).toBeTruthy();
    return row;
  };

  it("Queued (status=queued, attempts=0): named adult, glyph + word, and 'nothing to do yet'", async () => {
    const row = await single({ status: "queued", attempts: 0, recipientName: "Grace Nwosu", recipientRole: "guardian" });
    expect(row.getAttribute("data-status")).toBe("queued");
    expect(row.textContent).toContain("Grace Nwosu");
    expect(row.textContent).toContain("Guardian");
    expectStateChip(row, D.queued, "◔");
    expect(nextAction(row)).toContain(D.next.queued);
  });

  it("Queued · retrying (status=queued, attempts=n, next_attempt_at set) says which attempt failed and WHEN the next try is due", async () => {
    const at = soon();
    const row = await single({ status: "queued", attempts: 2, nextAttemptAt: at, lastError: "channel timeout" });
    expectStateChip(row, D.queued, "◔");
    expect(nextAction(row)).toContain("Attempt 2 did not go through");
    // next_attempt_at is the drainer's own schedule — rendered as a wall-clock time, never a guess.
    const time = new Date(at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    expect(nextAction(row)).toContain(`the next try is scheduled for ${time}`);
    expect(row.textContent).toContain("Attempts: 2");
  });

  it("Queued · retrying with no next_attempt_at on the wire says a retry is scheduled without inventing a time", async () => {
    const row = await single({ status: "queued", attempts: 1, nextAttemptAt: null, lastError: "channel timeout" });
    expect(nextAction(row)).toContain(D.next.retrying.replace("{count}", "1"));
    expect(nextAction(row)).not.toContain("scheduled for");
  });

  it("Claimed · sending (status=claimed = lease held) names the attempt in flight", async () => {
    const row = await single({ status: "claimed", attempts: 1, recipientRole: "counselor", recipientName: "Counselor Cole", channel: "push" });
    expect(row.getAttribute("data-status")).toBe("claimed");
    expectStateChip(row, D.claimed, "◑");
    expect(row.textContent).toContain("Counselor Cole");
    expect(nextAction(row)).toContain("Being sent now (attempt 2)");
    // Still in flight, so escalating again changes nothing for this adult
    // (the live intent is left alone) — the control waits for the send to settle.
    expect(rowEscalate().hasAttribute("disabled")).toBe(true);
  });

  it("Claimed with an expired lease (server leaseExpired=true) is an abandoned send awaiting takeover, never 'being sent now'", async () => {
    const row = await single({ status: "claimed", attempts: 0, leaseExpired: true, recipientRole: "guardian" });
    expect(row.getAttribute("data-status")).toBe("claimed");
    // The chip agrees with the next action beside it: stalled, not sending (verify-1 F-2).
    expectStateChip(row, D.claimedStalled, "◑");
    expect(chip(row, D.claimedStalled)!.textContent).not.toMatch(/sending/i);
    expect(chip(row, D.claimed)).toBeUndefined();
    expect(nextAction(row)).toContain(D.next.claimedStalled.replace("{count}", "1"));
    expect(nextAction(row)).not.toContain("Being sent now");
  });

  it("the pre-overdue deadline line states that an acknowledgment is due and promises no next-adult step", async () => {
    const row = await single({ status: "accepted", escalationDueAt: soon() });
    expect(row.textContent).toContain(D.deadline.replace("{time}", "").trim());
    expect(D.deadline).not.toMatch(/escalat|next adult/i);
  });

  it("the 'Next action' label carries its own punctuation from the catalog (no hard-coded colon)", async () => {
    const row = await single({ status: "queued" });
    const label = row.querySelector<HTMLElement>('[data-testid="safety-next-action"] > span')!;
    expect(label.textContent).toBe(D.nextAction);
    expect(D.nextAction.endsWith(":")).toBe(true);
    expect(nextAction(row)).toBe(`${D.nextAction} ${D.next.queued}`);
  });

  it("Provider accepted (status=accepted) is not shown as proof the adult has it", async () => {
    const row = await single({ status: "accepted" });
    expectStateChip(row, D.accepted, "◐");
    expect(nextAction(row)).toContain("Not proof this adult has it yet");
    expect(container!.textContent).not.toContain("Guardian notified");
  });

  it("Delivered (status=delivered) ≠ acknowledged: the next action is the adult's acknowledgment", async () => {
    const row = await single({ status: "delivered", deliveredAt: new Date().toISOString() });
    expectStateChip(row, D.delivered, "✓");
    expect(nextAction(row)).toContain("awaiting this adult's acknowledgment");
    expect(row.textContent).not.toContain(D.next.acknowledged);
    expect(chip(row, D.acknowledged)).toBeUndefined();
  });

  it("Acknowledged (acknowledgedAt set) ends the duty — no deadline, no further action", async () => {
    const row = await single({ status: "acknowledged", acknowledgedAt: new Date().toISOString(), escalationDueAt: past() });
    expectStateChip(row, D.acknowledged, "✓✓");
    expect(nextAction(row)).toContain(D.next.acknowledged);
    expect(row.textContent).not.toContain("Acknowledgment due by");
    expect(row.getAttribute("data-overdue")).toBe("false");
  });

  it("Suppressed access (status=suppressed + reason code) names the localized reason and the recompute check — never the raw code", async () => {
    const row = await single({
      status: "suppressed",
      suppressedReason: "assignment_revoked",
      lastError: "suppressed: assignment_revoked",
      recipientRole: "counselor",
      recipientName: "Former Counselor",
      escalationDueAt: past(),
    });
    expect(row.getAttribute("data-status")).toBe("suppressed");
    expectStateChip(row, D.suppressed, "⊘");
    expect(nextAction(row)).toContain("Cancelled before sending");
    expect(row.querySelector('[data-testid="safety-suppressed-reason"]')!.textContent).toBe("Reason: the assignment was revoked.");
    // The drainer's lastError on a suppressed row is the raw code
    // ("suppressed: assignment_revoked"); the row must not print it anywhere.
    expect(row.textContent).not.toContain("assignment_revoked");
    expect(row.textContent).not.toContain("suppressed:");
    // A suppressed intent was never sent: it carries no escalation duty and is not a channel outage.
    expect(row.getAttribute("data-overdue")).toBe("false");
    expect(chip(row, D.overdue)).toBeUndefined();
    expect(container!.textContent).not.toContain(D.outage);
    // Settled — escalating again (which recomputes recipients) stays available.
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
  });

  it("an unknown suppression code renders verbatim rather than being relabelled", async () => {
    const row = await single({ status: "suppressed", suppressedReason: "some_new_code" });
    expect(row.querySelector('[data-testid="safety-suppressed-reason"]')!.textContent).toBe("Reason: some_new_code.");
  });

  it("Overdue (server verdict) outranks the lifecycle state and names the real path: reach the adult another way; Escalate re-checks and re-queues", async () => {
    const row = await single({ status: "accepted", overdue: true, escalationDueAt: past() }, { overdue: true });
    expect(row.getAttribute("data-overdue")).toBe("true");
    expectStateChip(row, D.accepted, "◐");
    expectStateChip(row, D.overdue, "◷");
    expect(nextAction(row)).toContain(D.next.overdue);
    // The copy promises only what notify.ts does on an escalate (re-resolve
    // the roster, revive failed/suppressed rows) — no "next adult" mechanism exists.
    expect(D.next.overdue).toContain("reach this adult, or the next responsible adult, another way now");
    expect(D.next.overdue).toContain("Escalate re-checks who is responsible and re-queues any failed send");
    expect(D.next.overdue).not.toContain("escalate to the next adult");
  });

  // D01 verify-0 F-1 (major): the overdue instruction and the Escalate control
  // must never contradict each other on the same case.
  it.each(["queued", "claimed", "accepted"] as const)(
    "an overdue counselor row still in flight (%s) never pairs an 'escalate' instruction with a disabled Escalate",
    async (status) => {
      const row = await single(
        { recipientRole: "counselor", recipientName: "Counselor Cole", channel: "push", status, escalationDueAt: past(), overdue: true },
        { overdue: true },
      );
      const instruction = nextAction(row);
      const escalate = rowEscalate();
      expect(escalate.hasAttribute("disabled") && /escalate/i.test(instruction)).toBe(false);
      // …and concretely: the control is available and the in-flight note is gone.
      expect(escalate.hasAttribute("disabled")).toBe(false);
      expect(escalate.getAttribute("aria-describedby")).toBeNull();
      expect(container!.textContent).not.toContain(D.escalateQueued);
      expect(instruction).toContain(D.next.overdue);
    },
  );

  it("an overdue verdict that only the server's per-row field carries (review roll-up absent) still enables Escalate", async () => {
    // SafetyReview.overdue false but the row says overdue: the row's server
    // verdict is enough — the control follows the row that needs a person now.
    const row = await single(
      { recipientRole: "counselor", status: "accepted", escalationDueAt: soon(), overdue: true },
      { overdue: false },
    );
    expect(row.getAttribute("data-overdue")).toBe("true");
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
  });

  it("a counselor row that came due since the last poll (browser clock) also enables Escalate", async () => {
    const row = await single({ recipientRole: "counselor", status: "queued", escalationDueAt: past(), overdue: false }, { overdue: false });
    expect(row.getAttribute("data-overdue")).toBe("true");
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
  });

  // D01 verify-1 F-1 (major): the rule is decided for the CASE. A second
  // counselor row still in flight must not disable the control while the
  // first row's instruction says Escalate re-checks and re-queues.
  it("counselor A came due since the last poll + counselor B in flight: Escalate must not be disabled on the same case", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({
          overdue: false,
          deliveries: [
            delivery({ recipientRole: "counselor", recipientName: "Counselor A", status: "accepted", escalationDueAt: past(), overdue: false }),
            delivery({ recipientRole: "counselor", recipientName: "Counselor B", status: "queued", escalationDueAt: soon(), overdue: false }),
          ],
        }),
      ]),
    });
    await render();
    const [a, b] = rows();
    expect(a.getAttribute("data-overdue")).toBe("true");
    expect(nextAction(a)).toContain(D.next.overdue);
    expect(b.getAttribute("data-overdue")).toBe("false");
    const escalate = rowEscalate();
    expect(escalate.hasAttribute("disabled")).toBe(false);
    expect(escalate.getAttribute("aria-describedby")).toBeNull();
    expect(container!.textContent).not.toContain(D.escalateQueued);
  });

  it.each(["queued", "claimed", "accepted"] as const)(
    "counselor A overdue by the server's per-row verdict (roll-up absent) + counselor B in flight (%s): Escalate stays enabled",
    async (status) => {
      getTrustSafety.mockResolvedValue({
        status: "success",
        data: wire([
          review({
            overdue: false,
            deliveries: [
              delivery({ recipientRole: "counselor", recipientName: "Counselor A", status: "accepted", escalationDueAt: soon(), overdue: true }),
              delivery({ recipientRole: "counselor", recipientName: "Counselor B", status, escalationDueAt: soon(), overdue: false }),
            ],
          }),
        ]),
      });
      await render();
      const [a] = rows();
      expect(nextAction(a)).toContain(D.next.overdue);
      expect(rowEscalate().hasAttribute("disabled")).toBe(false);
      expect(container!.textContent).not.toContain(D.escalateQueued);
    },
  );

  it("with nothing overdue on the case, a second in-flight counselor row still holds Escalate (the rule is not loosened)", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({
          deliveries: [
            delivery({ recipientRole: "counselor", recipientName: "Counselor A", status: "delivered", deliveredAt: new Date().toISOString(), escalationDueAt: soon() }),
            delivery({ recipientRole: "counselor", recipientName: "Counselor B", status: "claimed", escalationDueAt: soon() }),
          ],
        }),
      ]),
    });
    await render();
    expect(rowEscalate().hasAttribute("disabled")).toBe(true);
    expect(container!.textContent).toContain(D.escalateQueued);
  });

  /**
   * D01 verify-4 F-1 (major): a FAILED row's next action ends "then escalate
   * to queue a new attempt", and notify.ts enqueueSafetyIntents really does
   * revive a failed (or suppressed) row on the next escalate while leaving a
   * live counselor row alone. So an in-flight counselor row must never
   * disable Escalate — nor describe it as "changes nothing" — while a
   * failed/suppressed row on the same case is asking for it. The verifier's
   * probe, verbatim.
   */
  it.each(["queued", "claimed", "accepted"] as const)(
    "a failed GUARDIAN row ('then escalate to queue a new attempt') + a counselor row in flight (%s): Escalate is not disabled with a 'changes nothing' note",
    async (counselorStatus) => {
      getTrustSafety.mockResolvedValue({
        status: "success",
        data: wire([
          review({
            deliveries: [
              delivery({ recipientRole: "counselor", channel: "email", status: counselorStatus, attempts: counselorStatus === "queued" ? 0 : 1 }),
              delivery({ recipientRole: "guardian", channel: "sms", status: "failed", attempts: 3, lastError: "carrier rejected" }),
            ],
          }),
        ]),
      });
      await render();
      const failed = rows().find((r) => r.getAttribute("data-status") === "failed")!;
      expect(nextAction(failed)).toContain("escalate to queue a new attempt");
      const escalate = rowEscalate();
      const noteId = escalate.getAttribute("aria-describedby");
      const note = noteId ? container!.querySelector(`#${noteId}`)?.textContent ?? "" : "";
      expect({ disabled: escalate.hasAttribute("disabled"), note }).toEqual({ disabled: false, note: "" });
      expect(container!.textContent).not.toContain(D.escalateQueued);
    },
  );

  it("a failed COUNSELOR row beside a second counselor row still in flight: Escalate stays enabled (it re-queues the failed one)", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({
          deliveries: [
            delivery({ recipientRole: "counselor", recipientName: "J. Okafor", channel: "email", status: "failed", attempts: 8, lastError: "channel rejected: 422" }),
            delivery({ recipientRole: "counselor", recipientName: "R. Vale", channel: "email", status: "claimed", attempts: 0 }),
          ],
        }),
      ]),
    });
    await render();
    const failed = rows().find((r) => r.getAttribute("data-status") === "failed")!;
    expect(nextAction(failed)).toContain("escalate to queue a new attempt");
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
    expect(container!.textContent).not.toContain(D.escalateQueued);
  });

  it("a SUPPRESSED row ('…or assign one') beside an in-flight counselor row: Escalate stays enabled (it recomputes the roster and revives a regained adult)", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({
          deliveries: [
            delivery({ recipientRole: "counselor", channel: "push", status: "accepted", attempts: 1 }),
            delivery({ recipientRole: "guardian", channel: "email", status: "suppressed", suppressedReason: "guardian_removed", lastError: "suppressed: guardian_removed" }),
          ],
        }),
      ]),
    });
    await render();
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
    expect(container!.textContent).not.toContain(D.escalateQueued);
  });

  it("boundary: with every row live or done and a counselor send still moving, Escalate is held and the 'changes nothing' note is a true statement", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({
          deliveries: [
            delivery({ recipientRole: "counselor", channel: "email", status: "queued" }),
            delivery({ recipientRole: "guardian", channel: "sms", status: "accepted", attempts: 1 }),
          ],
        }),
      ]),
    });
    await render();
    expect(rowEscalate().hasAttribute("disabled")).toBe(true);
    expect(container!.textContent).toContain(D.escalateQueued);
    for (const r of rows()) expect(nextAction(r)).not.toMatch(/escalate/i);
  });

  /**
   * D01 verify-5 F-1 (minor): a HELD counselor row — queued, attempts
   * uncharged, `holdReason` (no channel configured / loop-guard release /
   * unrecognised bounce) or `deferredReason` (authority undecidable) — is
   * parked, not in flight. Its own line reads "Nothing was sent yet …", so
   * the case note "still in flight — … until that send settles" would
   * describe the same row falsely. A hold must neither disable Escalate nor
   * be called "in flight". The verifier's two archived probes, verbatim,
   * then the boundaries: a hold beside a counselor send that IS moving still
   * holds the control (the note is then true of the moving row), and an
   * ordinary never-attempted queued counselor row is unchanged.
   */
  const HELD_NO_CHANNEL = "no safety delivery channel configured";
  const HELD_REQUEUED = "re-queued during the pass that processed it; deferred to the next pass";
  const escalateNote = () => {
    const escalate = rowEscalate();
    const noteId = escalate.getAttribute("aria-describedby");
    return { disabled: escalate.hasAttribute("disabled"), note: noteId ? (container!.querySelector(`#${noteId}`)?.textContent ?? "") : "" };
  };

  it("a counselor row held for no_channel ('Nothing was sent yet') must not be described by the case note as 'still in flight'", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({
          deliveries: [
            delivery({ recipientRole: "counselor", recipientName: "J. Okafor", status: "queued", attempts: 0, nextAttemptAt: soon(), lastError: HELD_NO_CHANNEL, holdReason: "no_channel" }),
            delivery({ recipientRole: "guardian", status: "queued", attempts: 0, nextAttemptAt: soon(), lastError: HELD_NO_CHANNEL, holdReason: "no_channel" }),
          ],
        }),
      ]),
    });
    await render();
    const held = rows().find((r) => r.getAttribute("data-held") === "true")!;
    expect(nextAction(held)).toContain("Nothing was sent yet");
    const { disabled, note } = escalateNote();
    expect({ disabled, inFlightNote: note.includes("still in flight") }).toEqual({ disabled: false, inFlightNote: false });
    expect(container!.textContent).not.toContain(D.escalateQueued);
  });

  it("a counselor row DEFERRED on authority ('this adult's current access could not be confirmed') likewise", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({
          deliveries: [
            delivery({
              recipientRole: "counselor",
              recipientName: "J. Okafor",
              status: "queued",
              attempts: 0,
              nextAttemptAt: soon(),
              lastError: "authority deferred: canonical_unavailable",
              deferredReason: "canonical_unavailable",
              holdReason: "canonical_unavailable",
            }),
          ],
        }),
      ]),
    });
    await render();
    expect(nextAction(rows()[0])).toContain("could not be confirmed");
    expect(escalateNote()).toEqual({ disabled: false, note: "" });
    expect(container!.textContent).not.toContain(D.escalateQueued);
  });

  it("a deferral that reaches the wire on `deferredReason` alone (holdReason empty) is still a hold, not a send in flight", async () => {
    // The wire sets both fields today (trust/service.ts holdReasonOf), but the
    // rule must not depend on that coupling: either fact alone parks the row.
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({
          deliveries: [
            delivery({ recipientRole: "counselor", status: "queued", attempts: 0, nextAttemptAt: soon(), lastError: "authority deferred: canonical_unavailable", deferredReason: "canonical_unavailable", holdReason: "" }),
          ],
        }),
      ]),
    });
    await render();
    expect(escalateNote()).toEqual({ disabled: false, note: "" });
  });

  it.each(["requeued", "unknown"] as const)("a counselor row held as %s (loop-guard release / unrecognised bounce) does not hold Escalate either", async (holdReason) => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({
          deliveries: [
            delivery({
              recipientRole: "counselor",
              status: "queued",
              attempts: 0,
              nextAttemptAt: soon(),
              lastError: holdReason === "requeued" ? HELD_REQUEUED : "no channel",
              holdReason,
            }),
          ],
        }),
      ]),
    });
    await render();
    expect(rows()[0].getAttribute("data-held")).toBe("true");
    expect(escalateNote()).toEqual({ disabled: false, note: "" });
    expect(container!.textContent).not.toContain(D.escalateQueued);
  });

  it("boundary: a held counselor row beside a second counselor send that IS moving (claimed) still holds Escalate — the note is then true of the moving row", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({
          deliveries: [
            delivery({ recipientRole: "counselor", recipientName: "Counselor A", status: "queued", attempts: 0, nextAttemptAt: soon(), lastError: HELD_NO_CHANNEL, holdReason: "no_channel" }),
            delivery({ recipientRole: "counselor", recipientName: "Counselor B", status: "claimed", attempts: 0 }),
          ],
        }),
      ]),
    });
    await render();
    expect(escalateNote()).toEqual({ disabled: true, note: D.escalateQueued });
    for (const r of rows()) expect(nextAction(r)).not.toMatch(/escalate/i);
  });

  it("boundary: an ordinary never-attempted queued counselor row (no hold) is unchanged — still in flight, Escalate held with the note", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([review({ deliveries: [delivery({ recipientRole: "counselor", status: "queued", attempts: 0, lastError: "", holdReason: "", deferredReason: "" })] })]),
    });
    await render();
    expect(nextAction(rows()[0])).toContain(D.next.queued);
    expect(escalateNote()).toEqual({ disabled: true, note: D.escalateQueued });
  });

  it("Failed (status=failed) asks for another way to reach the adult, then an escalate to re-queue", async () => {
    const row = await single({ status: "failed", attempts: 3, lastError: "channel rejected: 422" });
    expectStateChip(row, D.failed, "⚠");
    expect(nextAction(row)).toContain("Not delivered (attempts: 3)");
    expect(nextAction(row)).toContain("escalate to queue a new attempt");
    expect(container!.textContent).toContain(D.outage);
  });

  it("falls back to the role when the person row is gone, and never invents a name", async () => {
    const row = await single({ status: "queued", recipientName: "", recipientRole: "counselor" });
    expect(row.textContent).toContain("Counselor");
    expect(row.textContent).not.toContain("Grace Nwosu");
  });

  it("D01 long-translation check: ~3× next-action and state labels render in full and may wrap", async () => {
    LONG.on = true;
    const row = await single({ status: "suppressed", suppressedReason: "guardian_removed" });
    const next = row.querySelector<HTMLElement>('[data-testid="safety-next-action"]')!;
    const longNext = stretch(D.next.suppressed);
    expect(longNext.length).toBeGreaterThan(D.next.suppressed.length * 2.5);
    expect(next.textContent).toContain(longNext);
    expect(next.className).not.toMatch(/truncate|whitespace-nowrap|overflow-hidden/);
    expect(next.className).toContain("w-full");
    expect(next.className).toContain("break-words");
    expect(row.className).toContain("flex-wrap");
    // The state chip carries the stretched label in full.
    const label = stretch(D.suppressed);
    expect(chip(row, label)?.textContent).toContain(label);
  });
});

/**
 * D01 verify-2 F-2 (major): a guardian send the drainer DEFERRED — the
 * canonical roster could not be read, so the row went back to `queued` with
 * the attempt budget uncharged and `lastError = "authority deferred: <code>"`
 * (services/safety/delivery.ts deferClaimedRow) — is a HELD send whose
 * honest next action is a person's. The wire carries the hold as a server
 * fact (`deferredReason`); the row must never read "nothing to do yet" or
 * "attempt n did not go through" beside its own diagnostic.
 */
describe("SafetyReviewQueue — D01 §4 a deferred (held) send is neither 'nothing to do yet' nor a failed attempt", () => {
  const D = enMessages.trust.review.delivery;
  const rows = () => Array.from(container!.querySelectorAll<HTMLElement>('[data-testid="safety-delivery-row"]'));
  const nextAction = (row: HTMLElement) => row.querySelector('[data-testid="safety-next-action"]')!.textContent!;
  const single = async (over: Partial<SafetyDelivery>, reviewOver: Partial<SafetyReview> = {}) => {
    getTrustSafety.mockResolvedValue({ status: "success", data: wire([review({ deliveries: [delivery(over)], ...reviewOver })]) });
    await render();
    const [row] = rows();
    expect(row).toBeTruthy();
    return row;
  };
  const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

  // The verifier's probe, restored verbatim (D01-safety-verify-2.md §4 F-2).
  it("a DEFERRED guardian send (queued, attempts 0, lastError 'authority deferred: canonical_unavailable', retry scheduled) is not 'nothing to do yet'", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([
        review({
          deliveries: [
            delivery({ status: "queued", attempts: 0, nextAttemptAt: soon(), lastError: "authority deferred: canonical_unavailable", deferredReason: "canonical_unavailable" }),
          ],
        }),
      ]),
    });
    await render();
    const [row] = rows();
    expect(row.getAttribute("data-status")).toBe("queued");
    expect(nextAction(row)).not.toContain(D.next.queued);
    expect(nextAction(row)).not.toMatch(/did not go through/);
  });

  it("names the hold, WHEN the sender checks again, the localized reason and the record to fix — never the raw diagnostic", async () => {
    const at = soon();
    const row = await single({
      status: "queued",
      attempts: 0,
      nextAttemptAt: at,
      lastError: "authority deferred: canonical_unavailable",
      deferredReason: "canonical_unavailable",
      recipientName: "Grace Nwosu",
    });
    expect(row.getAttribute("data-deferred")).toBe("true");
    // The chip is the real status (queued); the next action is the held copy with the drainer's own next check time.
    expectStateChip(row, D.queued, "◔");
    expect(nextAction(row)).toContain(D.next.deferredAt.replace("{time}", clock(at)));
    expect(nextAction(row)).toContain("Nothing was sent yet");
    expect(nextAction(row)).toContain("reach this adult another way now");
    expect(row.querySelector('[data-testid="safety-deferred-reason"]')!.textContent).toBe(
      D.deferredReason.replace("{reason}", D.reason.canonical_unavailable),
    );
    expect(row.textContent).toContain("check this learner's record");
    // The drainer's lastError prefix and code stay off the row (the localized reason states it).
    expect(row.textContent).not.toContain("authority deferred");
    expect(row.textContent).not.toContain("canonical_unavailable");
    // Worded + red, not colour alone: a held crisis send needs a person like a failed one.
    const next = row.querySelector<HTMLElement>('[data-testid="safety-next-action"]')!;
    expect(next.className).toContain("text-red-700");
    // Escalate leaves a live queued row alone, so it is not disabled by a guardian hold.
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
  });

  it("a held row with an earlier transient failure on record (attempts > 0) is still 'held', never 'attempt n did not go through'", async () => {
    const row = await single({ status: "queued", attempts: 2, nextAttemptAt: soon(), lastError: "authority deferred: canonical_unavailable", deferredReason: "canonical_unavailable" });
    expect(nextAction(row)).toContain("Nothing was sent yet");
    expect(nextAction(row)).not.toMatch(/did not go through/);
    expect(nextAction(row)).not.toContain(D.next.queued);
  });

  it("with no next_attempt_at on the wire the held copy names no time", async () => {
    const row = await single({ status: "queued", attempts: 0, nextAttemptAt: null, lastError: "authority deferred: canonical_unavailable", deferredReason: "canonical_unavailable" });
    expect(nextAction(row)).toContain(D.next.deferred);
    expect(nextAction(row)).not.toContain("check again at");
  });

  it("an overdue held row keeps the overdue instruction AND the hold reason, so the recovery for this shape is never lost", async () => {
    const row = await single(
      { status: "queued", attempts: 0, nextAttemptAt: soon(), lastError: "authority deferred: canonical_unavailable", deferredReason: "canonical_unavailable", escalationDueAt: past(), overdue: true },
      { overdue: true },
    );
    expect(row.getAttribute("data-overdue")).toBe("true");
    expect(nextAction(row)).toContain(D.next.overdue);
    expect(row.querySelector('[data-testid="safety-deferred-reason"]')!.textContent).toContain(D.reason.canonical_unavailable);
    expect(row.textContent).not.toContain("authority deferred");
  });

  it("an unknown hold code renders the localized unknown reason, never the raw code", async () => {
    const row = await single({ status: "queued", attempts: 0, lastError: "authority deferred: some_new_code", deferredReason: "some_new_code" });
    expect(row.querySelector('[data-testid="safety-deferred-reason"]')!.textContent).toBe(D.deferredReason.replace("{reason}", D.reason.unknown));
    expect(row.textContent).not.toContain("some_new_code");
  });

  it("an ordinary queued row (deferredReason empty) is unchanged: 'nothing to do yet', and its diagnostic still renders", async () => {
    const row = await single({ status: "queued", attempts: 0, deferredReason: "", lastError: "" });
    expect(row.getAttribute("data-deferred")).toBe("false");
    expect(nextAction(row)).toContain(D.next.queued);
    expect(row.querySelector('[data-testid="safety-deferred-reason"]')).toBeNull();
  });
});

/**
 * D01 verify-3 F-1 (major): a queued row the drainer BOUNCED without charging
 * an attempt for a NON-authority reason — no delivery channel configured
 * (services/safety/delivery.ts finalizeNonAccepted `no_channel`: queued,
 * attempts uncharged, lastError "no safety delivery channel configured",
 * backoff), or the intra-pass loop guard (releaseReclaimedRow) — crosses the
 * wire as `holdReason` and must not read "nothing to do yet" beside its own
 * diagnostic, exactly as the authority hold does not.
 */
describe("SafetyReviewQueue — D01 §4 a queued row bounced for a non-authority reason is not 'nothing to do yet'", () => {
  const D = enMessages.trust.review.delivery;
  const rows = () => Array.from(container!.querySelectorAll<HTMLElement>('[data-testid="safety-delivery-row"]'));
  const nextAction = (row: HTMLElement) => row.querySelector('[data-testid="safety-next-action"]')!.textContent!;
  const single = async (over: Partial<SafetyDelivery>, reviewOver: Partial<SafetyReview> = {}) => {
    getTrustSafety.mockResolvedValue({ status: "success", data: wire([review({ deliveries: [delivery(over)], ...reviewOver })]) });
    await render();
    const [row] = rows();
    expect(row).toBeTruthy();
    return row;
  };
  const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const NO_CHANNEL = "no safety delivery channel configured";
  const REQUEUED = "re-queued during the pass that processed it; deferred to the next pass";

  // The verifier's probe (D01-safety-verify-3.md §4 F-1), with the wire's
  // server fact for that shape (`holdReason: "no_channel"`) on the fixture.
  it("a queued row bounced for a missing delivery channel (queued, attempts 0, backoff, lastError 'no safety delivery channel configured') is not 'nothing to do yet'", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([review({ deliveries: [delivery({ status: "queued", attempts: 0, nextAttemptAt: soon(), lastError: NO_CHANNEL, holdReason: "no_channel" })] })]),
    });
    await render();
    const [row] = rows();
    expect(row.getAttribute("data-status")).toBe("queued");
    expect(nextAction(row)).not.toContain(D.next.queued);
    expect(nextAction(row)).not.toMatch(/did not go through/);
  });

  it("names the hold, WHEN the sender tries again, the localized no-channel reason (tell the platform team) — never the raw diagnostic", async () => {
    const at = soon();
    const row = await single({ status: "queued", attempts: 0, nextAttemptAt: at, lastError: NO_CHANNEL, holdReason: "no_channel" });
    expect(row.getAttribute("data-held")).toBe("true");
    expect(row.getAttribute("data-deferred")).toBe("false");
    expectStateChip(row, D.queued, "◔");
    expect(nextAction(row)).toContain(D.next.heldAt.replace("{time}", clock(at)));
    expect(nextAction(row)).toContain("Nothing was sent yet");
    expect(nextAction(row)).toContain("reach this adult another way now");
    expect(row.querySelector('[data-testid="safety-hold-reason"]')!.textContent).toBe(D.holdReason.replace("{reason}", D.reason.no_channel));
    expect(row.textContent).toContain("tell the platform team");
    // The fix is the district's delivery configuration, not the learner's record.
    expect(row.textContent).not.toContain("check this learner's record");
    expect(row.querySelector('[data-testid="safety-deferred-reason"]')).toBeNull();
    // The drainer's diagnostic is stated once, localized — not printed raw beneath.
    expect(row.textContent).not.toContain(NO_CHANNEL);
    // Worded + red, not colour alone.
    expect(row.querySelector<HTMLElement>('[data-testid="safety-next-action"]')!.className).toContain("text-red-700");
    // A live queued row is left alone by Escalate, so a hold never disables it.
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
  });

  it("a row released by the intra-pass loop guard (holdReason 'requeued') is held with its own localized reason", async () => {
    const row = await single({ status: "queued", attempts: 0, nextAttemptAt: soon(), lastError: REQUEUED, holdReason: "requeued" });
    expect(row.getAttribute("data-held")).toBe("true");
    expect(nextAction(row)).not.toContain(D.next.queued);
    expect(nextAction(row)).toContain("Nothing was sent yet");
    expect(row.querySelector('[data-testid="safety-hold-reason"]')!.textContent).toBe(D.holdReason.replace("{reason}", D.reason.requeued));
    expect(row.textContent).not.toContain("deferred to the next pass");
  });

  it("an unrecognised bounce (holdReason 'unknown') quotes the drainer's diagnostic verbatim as the reason rather than relabelling it", async () => {
    const row = await single({ status: "queued", attempts: 0, nextAttemptAt: soon(), lastError: "no channel", holdReason: "unknown" });
    expect(nextAction(row)).not.toContain(D.next.queued);
    expect(row.querySelector('[data-testid="safety-hold-reason"]')!.textContent).toBe(D.holdReason.replace("{reason}", "no channel"));
    // …and only once: the raw diagnostic line beneath the row is not repeated.
    expect(row.textContent!.split("no channel")).toHaveLength(2);
  });

  it("with no next_attempt_at on the wire the held copy names no time", async () => {
    const row = await single({ status: "queued", attempts: 0, nextAttemptAt: null, lastError: NO_CHANNEL, holdReason: "no_channel" });
    expect(nextAction(row)).toContain(D.next.held);
    expect(nextAction(row)).not.toContain("try again at");
  });

  it("a no-channel bounce after an earlier transient failure (attempts > 0) is still held, never 'attempt n did not go through'", async () => {
    const row = await single({ status: "queued", attempts: 2, nextAttemptAt: soon(), lastError: NO_CHANNEL, holdReason: "no_channel" });
    expect(nextAction(row)).toContain("Nothing was sent yet");
    expect(nextAction(row)).not.toMatch(/did not go through/);
    expect(row.textContent).toContain("Attempts: 2");
  });

  it("an overdue bounced row keeps the overdue instruction AND the hold reason", async () => {
    const row = await single(
      { status: "queued", attempts: 0, nextAttemptAt: soon(), lastError: NO_CHANNEL, holdReason: "no_channel", escalationDueAt: past(), overdue: true },
      { overdue: true },
    );
    expect(row.getAttribute("data-overdue")).toBe("true");
    expect(nextAction(row)).toContain(D.next.overdue);
    expect(row.querySelector('[data-testid="safety-hold-reason"]')!.textContent).toContain(D.reason.no_channel);
    expect(row.textContent).not.toContain(NO_CHANNEL);
  });

  it("the authority hold keeps its own copy (deferredReason wins over holdReason carrying the same code)", async () => {
    const row = await single({ status: "queued", attempts: 0, nextAttemptAt: soon(), lastError: "authority deferred: canonical_unavailable", deferredReason: "canonical_unavailable", holdReason: "canonical_unavailable" });
    expect(row.getAttribute("data-deferred")).toBe("true");
    expect(row.getAttribute("data-held")).toBe("true");
    expect(nextAction(row)).toContain("this adult's current access to the learner could not be confirmed");
    expect(row.querySelector('[data-testid="safety-deferred-reason"]')).not.toBeNull();
    expect(row.querySelector('[data-testid="safety-hold-reason"]')).toBeNull();
  });

  it("a claimed row that still carries the no-channel text is being decided afresh (holdReason empty): 'being sent now'", async () => {
    const row = await single({ status: "claimed", attempts: 0, lastError: NO_CHANNEL, holdReason: "" });
    expect(row.getAttribute("data-held")).toBe("false");
    expect(nextAction(row)).toContain("Being sent now");
  });

  it("an ordinary never-attempted queued row (holdReason empty) is unchanged: 'nothing to do yet'", async () => {
    const row = await single({ status: "queued", attempts: 0, lastError: "", holdReason: "" });
    expect(row.getAttribute("data-held")).toBe("false");
    expect(nextAction(row)).toContain(D.next.queued);
    expect(row.querySelector('[data-testid="safety-hold-reason"]')).toBeNull();
  });
});

/**
 * D01 verify-2 F-5 / verify-3 F-3 (minor): the handoff's ≥44px hit target
 * applies to the controls the next actions point at — the row's Escalate
 * and Clear, AND the confirmation dialog's Cancel and commit button that
 * every urgent next action ends on.
 */
describe("SafetyReviewQueue — Escalate, Clear and the confirmation controls are ≥44px hit targets", () => {
  const isTarget = (b: HTMLButtonElement) => {
    expectButtonTarget(b, "adult");
    expect(b.className).not.toMatch(/\bh-10\b/);
  };

  /**
   * D01 verify-4 F-2 (major): at phone width the case header's learner column
   * was `min-w-0 flex-1` (flex-basis 0%) + `truncate` beside a controls column
   * of two `whitespace-nowrap` 44 px buttons, so it contributed nothing to the
   * wrap decision and was squeezed to the leftover pixels — the child's name
   * became "…" on exactly the rows not yet overdue. jsdom cannot lay out, so
   * the regression is structural: the learner column carries a real basis (or
   * the controls take their own line), and the wrapped controls keep to the
   * end of their line.
   */
  it("phone width: the case header's learner column carries a real flex-basis beside the two nowrap 44px controls, which sit at the end of their own line when they wrap", async () => {
    getTrustSafety.mockResolvedValue({ status: "success", data: wire([review({ deliveries: [delivery({ status: "queued" })] })]) });
    await render();
    const learnerName = Array.from(container!.querySelectorAll("div")).find((d) => d.textContent === "Ada Nwosu" && d.className.includes("truncate"))!;
    expect(learnerName).toBeTruthy();
    const learnerCol = learnerName.parentElement!;
    const headerRow = learnerCol.parentElement!;
    expect(headerRow.className).toContain("flex-wrap");
    const controlsCol = Array.from(headerRow.children).find((c) => c.querySelector("button"))! as HTMLElement;
    const buttons = Array.from(controlsCol.querySelectorAll("button"));
    expect(buttons).toHaveLength(2);
    expect(buttons[0].parentElement!.classList.contains("flex-wrap")).toBe(true);
    for (const button of buttons) {
      isTarget(button);
      expect(getComputedStyle(button).whiteSpace).toBe("nowrap");
    }
    const learnerHasBasis = /\bbasis-(?!0\b)|\bw-full\b|\bsm:basis-|\bmin-w-\[/.test(learnerCol.className);
    const controlsWrap = /\bw-full\b|\bbasis-full\b/.test(controlsCol.className);
    expect({ learnerCol: learnerCol.className, controlsCol: controlsCol.className, ok: learnerHasBasis || controlsWrap }).toMatchObject({ ok: true });
    // The same basis the delivery rows use for the same reason.
    expect(learnerCol.className).toContain("basis-40");
    expect(learnerCol.className).toContain("min-w-0");
    // Wrapped onto their own line, the controls stay at the end (logical, RTL-safe).
    expect(controlsCol.className).toMatch(/\bms-auto\b/);
  });

  it("renders both row controls at the medium size with at least 44px per axis", async () => {
    getTrustSafety.mockResolvedValue({ status: "success", data: wire([review({ deliveries: [delivery({ status: "failed", attempts: 3 })] })]) });
    await render();
    const buttons = Array.from(container!.querySelectorAll("button")).filter((b) => b.textContent === "Escalate" || b.textContent === "Clear");
    expect(buttons).toHaveLength(2);
    for (const b of buttons) isTarget(b);
  });

  it("renders the escalate confirmation's commit and Cancel controls at 44px or larger too", async () => {
    getTrustSafety.mockResolvedValue({ status: "success", data: wire([review({ deliveries: [delivery({ status: "failed", attempts: 3 })] })]) });
    await render();
    await act(async () => {
      rowEscalate().dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    // The dialog is portalled to document.body, outside `container`.
    const dialog = document.querySelector('[aria-modal="true"]')!;
    expect(dialog).toBeTruthy();
    expect(container!.contains(dialog)).toBe(false);
    const commit = Array.from(dialog.querySelectorAll("button")).find((b) => b.textContent === "Escalate")!;
    const cancel = Array.from(dialog.querySelectorAll("button")).find((b) => b.textContent === "Cancel")!;
    expect(commit).toBeTruthy();
    expect(cancel).toBeTruthy();
    isTarget(commit);
    isTarget(cancel);
  });
});
