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
    channel: "email",
    status: "queued",
    attempts: 0,
    lastError: "",
    escalationDueAt: soon(),
    deliveredAt: null,
    acknowledgedAt: null,
    overdue: false,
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
    safetyDelivery: { queued: 0, accepted: 0, delivered: 0, failed: 0, acknowledged: 0, overdue: 0, ...backlog },
  };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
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
function expectStateChip(scope: Element, label: string, glyph: string) {
  const el = chip(scope, label);
  expect(el, `chip for ${label}`).toBeTruthy();
  // glyph + text + color, all three (never color alone).
  expect(el!.querySelector('[aria-hidden="true"]')?.textContent).toBe(glyph);
  expect(el!.textContent).toContain(label);
  expect(el!.getAttribute("style")).toMatch(/color:/);
}
const deliveries = (id: string) => container!.querySelector(`[data-testid="safety-deliveries-${id}"]`)!;
/** The escalate button on the queue row (the confirm dialog is portalled out of `container`). */
const rowEscalate = () => Array.from(container!.querySelectorAll("button")).find((b) => b.textContent === "Escalate")!;

describe("SafetyReviewQueue — delivery backlog strip", () => {
  it("separates queued / provider-accepted / delivered / failed / acknowledged / overdue with counts", async () => {
    getTrustSafety.mockResolvedValue({
      status: "success",
      data: wire([review()], { queued: 4, accepted: 2, delivered: 7, failed: 1, acknowledged: 5, overdue: 3 }),
    });
    await render();
    const strip = container!.querySelector('[data-testid="safety-delivery-backlog"]')!;
    expect(strip).toBeTruthy();
    for (const [label, glyph] of [
      ["Queued", "◔"],
      ["Provider accepted", "◐"],
      ["Delivered", "✓"],
      ["Delivery failed", "⚠"],
      ["Acknowledged", "✓✓"],
      ["Overdue", "◷"],
    ] as const) {
      expectStateChip(strip, label, glyph);
    }
    expect(strip.textContent).toContain("4");
    expect(strip.textContent).toContain("3");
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
    expect(block.textContent).toContain("Escalate to next adult by");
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
    expect(block.textContent).not.toContain("Escalate to next adult by");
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
    expect(block.textContent).not.toContain("Escalate to next adult by");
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
    expect(block.textContent).not.toContain("Escalate to next adult by");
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
    expect(container!.querySelector(`#${noteId}`)?.textContent).toBe(
      "A counselor notification for this case is still in flight — escalating again would only queue a duplicate.",
    );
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
