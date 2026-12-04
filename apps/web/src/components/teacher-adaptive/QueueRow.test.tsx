// @vitest-environment jsdom
/**
 * InterventionQueueRow (TEACHER-QUEUE-02) — honest-action acceptance:
 *   • every visible string resolves through the `teacherAdaptive` catalog
 *     (never hardcoded English), including type/urgency chip labels;
 *   • evidence renders the REAL check ids + freshness (deep-linkable), and
 *     the learner link targets the teacher's adaptive learner page;
 *   • Approve NEVER fakes success — it renders the designed honest
 *     unavailable notice (platform action ledger is an open dependency);
 *   • Dismiss requires a reason, surfaces the durable receipt id on a real
 *     recorded outcome, and renders the honest unavailable notice (row still
 *     open, buttons still live) when no durable ledger exists;
 *   • a server-dismissed row renders its recorded reason and no dead buttons.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        enMessages as Record<string, unknown>,
      );
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

import { QueueRow } from "./QueueRow";
import type { QueueMutationResult } from "./api";
import type { QueueRowVM } from "@/server/services/adaptive-teacher/types";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
function render(el: React.ReactElement) {
  if (root) {
    act(() => root!.unmount());
    container?.remove();
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}

const messages = (enMessages as unknown as { teacherAdaptive: { queue: Record<string, Record<string, string>> } })
  .teacherAdaptive.queue;

function row(overrides: Partial<QueueRowVM> = {}): QueueRowVM {
  return {
    id: "tq:review-overdue:learner-1",
    learnerRef: { id: "learner-1", name: "Amara Q", grade: "5" },
    type: "review-overdue",
    urgency: "medium",
    reasonCodes: ["reviews-due", "oldest-overdue-days"],
    evidence: {
      checkIds: ["chk-1", "chk-2"],
      dueCount: 2,
      overdueDays: 4,
      freshestAt: "2026-08-25T10:00:00.000Z",
    },
    proposedActionKey: "scheduleReviewTime",
    status: "open",
    dismissedReason: null,
    ...overrides,
  };
}

const okDismiss = (): Promise<QueueMutationResult> =>
  Promise.resolve({
    ok: true,
    receipt: { id: "OP-abc123", kind: "teacher.queue.dismiss", actor: "teacher", at: "2026-08-27T12:00:00.000Z" },
    data: { receipt: { id: "OP-abc123", kind: "teacher.queue.dismiss", actor: "teacher", at: "2026-08-27T12:00:00.000Z" } },
  });
const noLedgerDismiss = (): Promise<QueueMutationResult> =>
  Promise.resolve({ ok: false, state: "unavailable", reason: "no-durable-ledger" });
const approveUnavailable = (): QueueMutationResult => ({
  ok: false,
  state: "unavailable",
  reason: "platform-action-ledger",
});

function clickButton(label: string) {
  const button = [...document.body.querySelectorAll("button")].find((b) => b.textContent === label);
  expect(button, `button "${label}"`).toBeTruthy();
  act(() => button!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
}

describe("QueueRow", () => {
  it("renders catalog labels, real evidence ids, and the learner deep link", () => {
    render(<QueueRow row={row()} onDismiss={okDismiss} onApprove={approveUnavailable} />);
    const text = document.body.textContent ?? "";
    expect(text).toContain("Amara Q");
    expect(text).toContain(messages.type.reviewOverdue);
    expect(text).toContain(messages.urgency.medium);
    expect(text).toContain(messages.reason.reviewsDue.replace("{count}", "2"));
    expect(text).toContain(messages.reason.oldestOverdueDays.replace("{days}", "4"));
    expect(text).toContain(messages.proposed.scheduleReviewTime);
    expect(document.body.querySelector('[data-testid="evidence-check-ids"]')?.textContent).toContain("chk-1, chk-2");
    const link = document.body.querySelector('a[href="/teacher/students/learner-1/adaptive"]');
    expect(link?.textContent).toBe(messages.evidence.viewLearner);
  });

  it("approve renders the designed honest-unavailable notice — never fake success", () => {
    render(<QueueRow row={row()} onDismiss={okDismiss} onApprove={approveUnavailable} />);
    clickButton(messages.actions.approve);
    const notice = document.body.querySelector('[data-testid="honest-unavailable"]');
    expect(notice?.textContent).toContain(messages.actions.approveUnavailableTitle);
    expect(notice?.textContent).toContain(messages.actions.approveUnavailableBody);
    expect(document.body.textContent).not.toContain(messages.actions.dismissRecorded);
  });

  it("dismiss requires a reason, passes it through, and surfaces the durable receipt", async () => {
    const onDismiss = vi.fn(okDismiss);
    const onRecorded = vi.fn();
    render(<QueueRow row={row()} onDismiss={onDismiss} onApprove={approveUnavailable} onRecorded={onRecorded} />);
    clickButton(messages.actions.dismiss);
    const confirm = [...document.body.querySelectorAll("button")].find(
      (b) => b.textContent === messages.actions.dismissConfirm,
    )!;
    expect(confirm.hasAttribute("disabled")).toBe(true); // no reason yet

    const input = document.body.querySelector("input")!;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "covered in small group");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(confirm.hasAttribute("disabled")).toBe(false);
    await act(async () => {
      confirm.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onDismiss).toHaveBeenCalledWith("covered in small group");
    expect(onRecorded).toHaveBeenCalledWith("OP-abc123");
    const line = document.body.querySelector('[data-testid="dismissed-line"]');
    expect(line?.textContent).toContain(messages.actions.dismissRecorded);
    expect(line?.textContent).toContain("OP-abc123");
  });

  it("renders the honest unavailable notice when no durable ledger exists — row stays open", async () => {
    render(<QueueRow row={row()} onDismiss={noLedgerDismiss} onApprove={approveUnavailable} />);
    clickButton(messages.actions.dismiss);
    const input = document.body.querySelector("input")!;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "n/a");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      [...document.body.querySelectorAll("button")]
        .find((b) => b.textContent === messages.actions.dismissConfirm)!
        .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    const notice = document.body.querySelector('[data-testid="honest-unavailable"]');
    expect(notice?.textContent).toContain(messages.actions.dismissUnavailableTitle);
    // Nothing was recorded: no receipt line, actions still live.
    expect(document.body.querySelector('[data-testid="dismissed-line"]')).toBeNull();
    expect(
      [...document.body.querySelectorAll("button")].some((b) => b.textContent === messages.actions.dismiss),
    ).toBe(true);
  });

  it("a server-dismissed row shows the recorded reason and offers no dead buttons", () => {
    render(
      <QueueRow
        row={row({ status: "dismissed", dismissedReason: "reviewed together" })}
        onDismiss={okDismiss}
        onApprove={approveUnavailable}
      />,
    );
    expect(document.body.textContent).toContain(
      messages.status.dismissedWithReason.replace("{reason}", "reviewed together"),
    );
    expect(document.body.querySelectorAll("button")).toHaveLength(0);
  });
});
