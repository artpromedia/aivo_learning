// @vitest-environment jsdom
/**
 * D01 §4 verification probes, round 4 — operator queue (SafetyReviewQueue)
 * rendered for real over the mocked GET /api/trust wire. Refutation targets:
 *   • a FAILED row's next action says "then escalate to queue a new attempt"
 *     (notify.ts enqueueSafetyIntents really revives a failed row on the next
 *     escalate) — the Escalate control on the same case must therefore not
 *     be disabled by an unrelated counselor row still in flight, and the
 *     disabled note must never claim escalating "changes nothing";
 *   • the case header row at phone width: the learner column is `flex-1`
 *     (flex-basis 0%) + `truncate` beside a non-shrinkable controls column
 *     (two `whitespace-nowrap` 44 px buttons), so it contributes nothing to
 *     the wrap decision and is squeezed to the leftover pixels.
 * Cases that FAIL against the current source are quoted in
 * D01-safety-verify-4.md; the green controls stay here.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Result, SafetyDelivery, SafetyReview, TrustSafetyData } from "@/lib/contracts/types";
import enMessages from "../../../messages/en.json";
import { expectButtonTarget } from "@/components/primitives/primitiveStyles.test-utils";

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
    id: "rv-p4",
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
const D = enMessages.trust.review.delivery;

describe("D01 safety probe v4 — a failed row's 'then escalate' beside the Escalate control", () => {
  it("control: a failed guardian row with the counselor settled (acknowledged): the instruction says escalate and the control is enabled", async () => {
    await render(
      wire([
        review({
          deliveries: [
            delivery({ recipientRole: "counselor", channel: "email", status: "acknowledged", acknowledgedAt: new Date().toISOString() }),
            delivery({ recipientRole: "guardian", channel: "sms", status: "failed", attempts: 3, lastError: "carrier rejected" }),
          ],
        }),
      ]),
    );
    const failed = rows().find((r) => r.getAttribute("data-status") === "failed")!;
    expect(nextAction(failed)).toContain("escalate to queue a new attempt");
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
  });

  it("control: with no failed/suppressed row on the case, an in-flight counselor row may hold Escalate (nothing on screen asks for it)", async () => {
    await render(
      wire([
        review({
          deliveries: [
            delivery({ recipientRole: "counselor", channel: "email", status: "queued" }),
            delivery({ recipientRole: "guardian", channel: "sms", status: "accepted" }),
          ],
        }),
      ]),
    );
    const escalate = rowEscalate();
    expect(escalate.hasAttribute("disabled")).toBe(true);
    for (const r of rows()) expect(nextAction(r)).not.toMatch(/escalate/i);
  });
});

/**
 * The three cases that FAILED against the source verify-4 reviewed (quoted in
 * D01-safety-verify-4.md F-1 / F-2), restored verbatim by fix-5 as the
 * regression: Escalate is now decided from what enqueueSafetyIntents would
 * change (any failed/suppressed row re-enables it), and the header's learner
 * column carries a real flex-basis.
 */
describe("D01 safety probe v4 — restored fail-by-design cases (fixed in fix-5)", () => {
  it.each(["queued", "claimed", "accepted"] as const)(
    "a failed GUARDIAN row ('then escalate to queue a new attempt') + a counselor row in flight (%s): the Escalate control must not be disabled with a 'changes nothing' note",
    async (counselorStatus) => {
      await render(
        wire([
          review({
            deliveries: [
              delivery({ recipientRole: "counselor", channel: "email", status: counselorStatus, attempts: counselorStatus === "queued" ? 0 : 1 }),
              delivery({ recipientRole: "guardian", channel: "sms", status: "failed", attempts: 3, lastError: "carrier rejected" }),
            ],
          }),
        ]),
      );
      const failed = rows().find((r) => r.getAttribute("data-status") === "failed")!;
      expect(nextAction(failed)).toContain("escalate to queue a new attempt");
      const escalate = rowEscalate();
      const noteId = escalate.getAttribute("aria-describedby");
      const note = noteId ? container!.querySelector(`#${noteId}`)?.textContent ?? "" : "";
      expect({ disabled: escalate.hasAttribute("disabled"), note }).toEqual({ disabled: false, note: "" });
      expect(container!.textContent).not.toContain(D.escalateQueued);
    },
  );

  it("a failed COUNSELOR row beside a second counselor row still in flight: same contradiction", async () => {
    await render(
      wire([
        review({
          deliveries: [
            delivery({ recipientRole: "counselor", recipientName: "J. Okafor", channel: "email", status: "failed", attempts: 8, lastError: "channel rejected: 422" }),
            delivery({ recipientRole: "counselor", recipientName: "R. Vale", channel: "email", status: "claimed", attempts: 0 }),
          ],
        }),
      ]),
    );
    const failed = rows().find((r) => r.getAttribute("data-status") === "failed")!;
    expect(nextAction(failed)).toContain("escalate to queue a new attempt");
    expect(rowEscalate().hasAttribute("disabled")).toBe(false);
  });

  it("phone width: the case header's learner column must carry a real flex-basis (or the controls must wrap to their own line) so `flex-1` + `truncate` cannot collapse the learner's name beside two nowrap 44px buttons", async () => {
    await render(wire([review({ deliveries: [delivery({ status: "queued" })] })]));
    const learnerName = Array.from(container!.querySelectorAll("div")).find((d) => d.textContent === "Ada Nwosu" && d.className.includes("truncate"))!;
    const learnerCol = learnerName.parentElement!;
    const headerRow = learnerCol.parentElement!;
    expect(headerRow.className).toContain("flex-wrap");
    const controlsCol = Array.from(headerRow.children).find((c) => c.querySelector("button"))! as HTMLElement;
    const buttons = Array.from(controlsCol.querySelectorAll("button"));
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expectButtonTarget(button, "adult");
      expect(getComputedStyle(button).whiteSpace).toBe("nowrap");
    }
    const learnerHasBasis = /\bbasis-(?!0\b)|\bw-full\b|\bsm:basis-|\bmin-w-\[/.test(learnerCol.className);
    const controlsWrap = /\bw-full\b|\bbasis-full\b/.test(controlsCol.className);
    expect({ learnerCol: learnerCol.className, controlsCol: controlsCol.className, ok: learnerHasBasis || controlsWrap }).toMatchObject({ ok: true });
  });
});
