// @vitest-environment jsdom
/**
 * BC-P4 — S3 change summary (doc 12 BC-P4, doc 03 §8.5).
 *
 *   • structural vs mastery vs recommendation labeling exact;
 *   • degraded BC-05 mode: summary + field names, NO before/after panel, nothing invented;
 *   • served fieldDeltas render the before→after panel;
 *   • ack is non-blocking (teaching-continues copy) and states the remaining window;
 *   • source chip labels cover the change-source enum exhaustively;
 *   • empty feed renders "No changes since you approved vN."
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BrainChangeSummary } from "./BrainChangeSummary";
import {
  ackDaysLeft,
  changeRowLabel,
  pendingAcks,
  CHANGE_SOURCES,
  CHANGE_SOURCE_LABELS,
  checkCopy,
  type BrainProfileChangeRecord,
} from "@/lib/brain-clone";

const DAY = 24 * 60 * 60 * 1000;

function change(over: Partial<BrainProfileChangeRecord> = {}): BrainProfileChangeRecord {
  return {
    id: "chg-1",
    learnerId: "learner-1",
    kind: "structural",
    fields: ["supports.readAloud"],
    summary: "Read-aloud is now offered in every subject, not just reading.",
    source: "iep_update",
    requiresAck: true,
    createdAt: new Date(Date.now() - 2 * DAY).toISOString(),
    revision: 3,
    ...over,
  };
}

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});
async function render(el: React.ReactElement) {
  await act(async () => root.render(el));
}

describe("changes lib", () => {
  it("labels rows exactly: mastery=observed-only, recommendation=needs review — not active", () => {
    expect(changeRowLabel("mastery")).toBe("observed-only");
    expect(changeRowLabel("recommendation")).toBe("needs review — not active");
    expect(changeRowLabel("structural")).toBeNull();
  });

  it("pendingAcks = structural + unacked only", () => {
    const rows = [
      change({ id: "a" }),
      change({ id: "b", ackedAt: new Date().toISOString() }),
      change({ id: "c", kind: "mastery", requiresAck: false }),
    ];
    expect(pendingAcks(rows).map((c) => c.id)).toEqual(["a"]);
  });

  it("ackDaysLeft counts down the 14-day window and never goes negative", () => {
    const now = new Date();
    expect(ackDaysLeft(change({ createdAt: new Date(now.getTime() - 2 * DAY).toISOString() }), now)).toBe(12);
    expect(ackDaysLeft(change({ createdAt: new Date(now.getTime() - 30 * DAY).toISOString() }), now)).toBe(0);
  });

  it("every change-source label exists and is copy-clean", () => {
    for (const s of CHANGE_SOURCES) {
      expect(CHANGE_SOURCE_LABELS[s]).toBeTruthy();
      expect(checkCopy(CHANGE_SOURCE_LABELS[s]).ok, CHANGE_SOURCE_LABELS[s]).toBe(true);
    }
  });
});

describe("BrainChangeSummary rendering", () => {
  it("degraded BC-05 mode: summary + field names, no before/after arrows", async () => {
    await render(
      <BrainChangeSummary learnerFirstName="Amara" changes={[change()]} onAck={() => {}} />,
    );
    expect(container.textContent).toContain("AIVO found new insights about Amara");
    expect(container.textContent).toContain("1 change needs your acknowledgement");
    expect(container.textContent).toContain("Read-aloud is now offered in every subject");
    expect(container.textContent).toContain("Areas touched: supports.readAloud");
    expect(container.textContent).toContain("From an IEP update");
    expect(container.textContent).toContain("Acknowledge change");
    expect(container.textContent).toContain("Teaching never stops while you review");
    expect(container.textContent).toContain("12 more days");
    // no invented before/after values
    expect(container.querySelectorAll("svg.lucide-arrow-right")).toHaveLength(0);
  });

  it("served fieldDeltas render the plain-language before→after panel", async () => {
    await render(
      <BrainChangeSummary
        learnerFirstName="Amara"
        changes={[
          change({
            fieldDeltas: [{ path: "Read-aloud", beforeLabel: "Reading only", afterLabel: "Every subject" }],
          }),
        ]}
        onAck={() => {}}
      />,
    );
    expect(container.textContent).toContain("Reading only");
    expect(container.textContent).toContain("Every subject");
    expect(container.textContent).not.toContain("Areas touched:");
  });

  it("mastery and recommendation rows are quiet — no ack button, exact labels", async () => {
    await render(
      <BrainChangeSummary
        learnerFirstName="Amara"
        changes={[
          change({ id: "m", kind: "mastery", requiresAck: false, source: "engagement_sync" }),
          change({ id: "r", kind: "recommendation", requiresAck: false, source: "regression_detected" }),
        ]}
        onAck={() => {}}
      />,
    );
    expect(container.textContent).toContain("observed-only");
    expect(container.textContent).toContain("needs review — not active");
    expect(container.textContent).not.toContain("Acknowledge change");
  });

  it("ack button calls onAck with the change id and names the change in its accessible name", async () => {
    const onAck = vi.fn();
    await render(<BrainChangeSummary learnerFirstName="Amara" changes={[change()]} onAck={onAck} />);
    const btn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Acknowledge change"),
    )!;
    expect(btn.getAttribute("aria-label")).toContain("Read-aloud is now offered");
    await act(async () => btn.click());
    expect(onAck).toHaveBeenCalledWith("chg-1");
  });

  it("confirmed-empty feed reads 'No changes since you approved vN.'", async () => {
    await render(
      <BrainChangeSummary learnerFirstName="Amara" changes={[]} approvedRevision={2} onAck={() => {}} />,
    );
    expect(container.textContent).toContain("No changes since you approved v2.");
  });
});
