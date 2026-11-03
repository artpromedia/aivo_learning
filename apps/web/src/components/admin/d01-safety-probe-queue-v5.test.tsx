// @vitest-environment jsdom
/**
 * D01 §4 verification probes, round 5 — operator queue (SafetyReviewQueue)
 * rendered for real over the mocked GET /api/trust wire. Refutation targets:
 *   • the full state matrix: every `safety_notifications.status` the wire can
 *     carry renders its OWN chip (glyph + word), the named adult + role, and
 *     a next action — and no row borrows another state's chip or instruction
 *     (delivered never wears ✓✓, acknowledged never asks for an acknowledgment);
 *   • reduced motion by construction: nothing in a delivery row or the case
 *     header carries a Tailwind animation/transition class (the only motion in
 *     this domain is the Button loader, neutralised by globals.css);
 *   • the disable note is never rendered while any row on the case asks for an
 *     escalate (failed / suppressed / overdue), whatever the counselor rows do.
 * Cases that FAIL against the current source are quoted in
 * D01-safety-verify-5.md; the green facts stay here.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Result, SafetyDelivery, SafetyDeliveryStatus, SafetyReview, TrustSafetyData } from "@/lib/contracts/types";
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
    id: "rv-p5",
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
/** The styled state chips (Pill: inline colour style + aria-hidden glyph + label). */
const chips = (scope: Element) =>
  Array.from(scope.querySelectorAll<HTMLElement>("span")).filter(
    (el) => (el.getAttribute("style") ?? "").includes("color") && el.querySelector('[aria-hidden="true"]') !== null,
  );
const D = enMessages.trust.review.delivery;

const STATE_MATRIX: Array<{ status: SafetyDeliveryStatus; over: Partial<SafetyDelivery>; chip: string; glyph: string; next: string }> = [
  { status: "queued", over: {}, chip: D.queued, glyph: "◔", next: D.next.queued },
  { status: "claimed", over: { attempts: 1 }, chip: D.claimed, glyph: "◑", next: D.next.claimed.replace("{count}", "2") },
  { status: "accepted", over: { attempts: 1 }, chip: D.accepted, glyph: "◐", next: D.next.accepted },
  { status: "delivered", over: { attempts: 1, deliveredAt: new Date().toISOString() }, chip: D.delivered, glyph: "✓", next: D.next.delivered },
  {
    status: "acknowledged",
    over: { attempts: 1, deliveredAt: new Date().toISOString(), acknowledgedAt: new Date().toISOString(), escalationDueAt: past() },
    chip: D.acknowledged,
    glyph: "✓✓",
    next: D.next.acknowledged,
  },
  { status: "suppressed", over: { suppressedReason: "guardian_removed", lastError: "suppressed: guardian_removed" }, chip: D.suppressed, glyph: "⊘", next: D.next.suppressed },
  { status: "failed", over: { attempts: 8, lastError: "channel rejected: 422" }, chip: D.failed, glyph: "⚠", next: D.next.failed.replace("{count}", "8") },
];

describe("D01 safety probe v5 — the full state matrix, one row each, nothing borrowed", () => {
  it.each(STATE_MATRIX)("status=$status renders its own chip, the named adult + role, and its own next action", async ({ status, over, chip, glyph, next }) => {
    await render(wire([review({ deliveries: [delivery({ status, recipientRole: "counselor", recipientName: "J. Okafor", channel: "sms", ...over })] })]));
    const [row] = rows();
    expect(row.getAttribute("data-status")).toBe(status);
    expect(row.textContent).toContain("J. Okafor");
    expect(row.textContent).toContain(D.roleCounselor);
    expect(row.textContent).toContain(D.channelSms);
    // Exactly ONE state chip on a not-overdue row, and it is this state's.
    const rowChips = chips(row);
    expect(rowChips.map((c) => c.textContent)).toEqual([chip]);
    const iconNames: Record<string, string> = {
      "◔": "clock-3", "◑": "circle-dashed", "◐": "circle-check", "✓": "badge-check",
      "⚠": "circle-alert", "⊘": "circle-slash", "✓✓": "list-checks",
    };
    expect(rowChips[0].querySelector(`svg[data-icon="${iconNames[glyph]}"]`)).toBeTruthy();
    expect(nextAction(row)).toBe(`${D.nextAction} ${next}${status === "suppressed" ? ` ${D.suppressedReason.replace("{reason}", D.reason.guardian_removed)}` : ""}`);
    // No other state's instruction leaks onto the row.
    for (const other of STATE_MATRIX) if (other.status !== status) expect(nextAction(row)).not.toContain(other.next.split("{")[0].slice(0, 24));
    expect(row.getAttribute("data-overdue")).toBe("false");
  });

  it("delivered ≠ acknowledged on the same case: only the acknowledged row wears ✓✓ and drops its deadline; the delivered row keeps the deadline and asks for the adult", async () => {
    await render(
      wire([
        review({
          deliveries: [
            delivery({ recipientRole: "guardian", recipientName: "Grace Nwosu", status: "delivered", deliveredAt: new Date().toISOString(), escalationDueAt: soon() }),
            delivery({ recipientRole: "counselor", recipientName: "J. Okafor", status: "acknowledged", deliveredAt: new Date().toISOString(), acknowledgedAt: new Date().toISOString(), escalationDueAt: soon() }),
          ],
        }),
      ]),
    );
    const [delivered, acknowledged] = rows();
    expect(chips(delivered).map((c) => c.textContent)).toEqual([D.delivered]);
    expect(chips(delivered)[0].querySelector('svg[data-icon="badge-check"]')).toBeTruthy();
    expect(delivered.textContent).toContain(D.deadline.split("{")[0].trim());
    expect(nextAction(delivered)).toContain("awaiting this adult's acknowledgment");
    expect(chips(acknowledged).map((c) => c.textContent)).toEqual([D.acknowledged]);
    expect(chips(acknowledged)[0].querySelector('svg[data-icon="list-checks"]')).toBeTruthy();
    expect(acknowledged.textContent).not.toContain(D.deadline.split("{")[0].trim());
    expect(nextAction(acknowledged)).toBe(`${D.nextAction} ${D.next.acknowledged}`);
  });
});

describe("D01 safety probe v5 — reduced motion by construction", () => {
  it("no delivery row and no case header carries an animation or transition class (the only motion is the Button loader, neutralised globally)", async () => {
    await render(
      wire([
        review({
          overdue: true,
          deliveries: STATE_MATRIX.map((m) => delivery({ status: m.status, ...m.over, escalationDueAt: m.status === "accepted" ? past() : soon(), overdue: m.status === "accepted" })),
        }),
      ]),
    );
    expect(rows()).toHaveLength(STATE_MATRIX.length);
    const learnerName = Array.from(container!.querySelectorAll("div")).find((d) => d.textContent === "Ada Nwosu")!;
    const header = learnerName.parentElement!.parentElement!;
    const everything = [...rows(), header].flatMap((el) => [el, ...Array.from(el.querySelectorAll<HTMLElement>("*"))]);
    const animated = everything.filter((el) => /\banimate-|\btransition\b|\btransition-(?!none)/.test(el.className ?? "") && el.tagName !== "BUTTON");
    expect(animated.map((el) => `${el.tagName}.${el.className}`)).toEqual([]);
  });
});

describe("D01 safety probe v5 — the disable note is never shown beside a row that asks for an escalate", () => {
  it.each(["failed", "suppressed"] as const)(
    "a %s guardian row + counselor rows queued AND claimed AND accepted: Escalate is enabled and the 'changes nothing' note is absent",
    async (status) => {
      await render(
        wire([
          review({
            deliveries: [
              delivery({ recipientRole: "counselor", recipientName: "A", status: "queued" }),
              delivery({ recipientRole: "counselor", recipientName: "B", status: "claimed", attempts: 1 }),
              delivery({ recipientRole: "counselor", recipientName: "C", status: "accepted", attempts: 1 }),
              delivery({
                recipientRole: "guardian",
                status,
                attempts: status === "failed" ? 3 : 0,
                lastError: status === "failed" ? "carrier rejected" : "suppressed: guardian_removed",
                suppressedReason: status === "suppressed" ? "guardian_removed" : "",
              }),
            ],
          }),
        ]),
      );
      const escalate = rowEscalate();
      expect(escalate.hasAttribute("disabled")).toBe(false);
      expect(escalate.getAttribute("aria-describedby")).toBeNull();
      expect(container!.textContent).not.toContain(D.escalateQueued);
    },
  );

  it("an overdue DELIVERED guardian row (unacknowledged past the deadline) beside a claimed counselor: overdue outranks, Escalate enabled", async () => {
    await render(
      wire([
        review({
          deliveries: [
            delivery({ recipientRole: "counselor", status: "claimed", attempts: 0 }),
            delivery({ recipientRole: "guardian", status: "delivered", deliveredAt: past(), escalationDueAt: past(), overdue: true }),
          ],
        }),
      ]),
    );
    const overdue = rows().find((r) => r.getAttribute("data-overdue") === "true")!;
    expect(overdue.getAttribute("data-status")).toBe("delivered");
    expect(nextAction(overdue)).toBe(`${D.nextAction} ${D.next.overdue}`);
    expect(chips(overdue).map((c) => c.textContent)).toEqual([D.delivered, D.overdue]);
    expect(chips(overdue)[0].querySelector('svg[data-icon="badge-check"]')).toBeTruthy();
    expect(chips(overdue)[1].querySelector('svg[data-icon="alarm-clock"]')).toBeTruthy();
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
    expect(container!.textContent).not.toContain(D.escalateQueued);
  });
});

/**
 * Restored (fixed in fix-6): the two verify-5 fail-by-design cases, verbatim
 * from `scratchpad/d01-safety-verify5/d01-safety-verify5-probe-queue-failcases.tsx`
 * (only the `NO_CHANNEL` constant that file declared at module level is
 * declared here). Target: a COUNSELOR row the drainer HELD (queued,
 * holdReason "no_channel" / deferredReason "canonical_unavailable", nothing
 * sent, attempts uncharged) — the row itself reads "Nothing was sent yet …",
 * so the case's Escalate note must not call the same row "still in flight",
 * and a parked row must not hold the control.
 */
describe("D01 safety probe v5 (restored, fixed in fix-6) — a HELD counselor row and the Escalate note", () => {
  const NO_CHANNEL = "no safety delivery channel configured";

  it("a counselor row held for no_channel ('Nothing was sent yet') must not be described by the case note as 'still in flight'", async () => {
    await render(
      wire([
        review({
          deliveries: [
            delivery({ recipientRole: "counselor", recipientName: "J. Okafor", status: "queued", attempts: 0, nextAttemptAt: soon(), lastError: NO_CHANNEL, holdReason: "no_channel" }),
            delivery({ recipientRole: "guardian", status: "queued", attempts: 0, nextAttemptAt: soon(), lastError: NO_CHANNEL, holdReason: "no_channel" }),
          ],
        }),
      ]),
    );
    const held = rows().find((r) => r.getAttribute("data-held") === "true")!;
    expect(nextAction(held)).toContain("Nothing was sent yet");
    const escalate = rowEscalate();
    const noteId = escalate.getAttribute("aria-describedby");
    const note = noteId ? container!.querySelector(`#${noteId}`)?.textContent ?? "" : "";
    // Either the control is not held by a parked row, or the note does not
    // call the parked row "in flight".
    expect({ disabled: escalate.hasAttribute("disabled"), inFlightNote: note.includes("still in flight") }).toEqual({ disabled: false, inFlightNote: false });
  });

  it("a counselor row DEFERRED on authority ('this adult's current access could not be confirmed') likewise", async () => {
    await render(
      wire([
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
    );
    const escalate = rowEscalate();
    const noteId = escalate.getAttribute("aria-describedby");
    const note = noteId ? container!.querySelector(`#${noteId}`)?.textContent ?? "" : "";
    expect({ disabled: escalate.hasAttribute("disabled"), note }).toEqual({ disabled: false, note: "" });
    expect(container!.textContent).not.toContain(D.escalateQueued);
  });
});
