// @vitest-environment jsdom
/**
 * SchoolSpedWorkspaceCanonical — iron rules:
 *   1. `count === null` renders its unavailable reason, never 0.
 *   2. All-clear renders ONLY when every queue is a real 0 — a queue that's
 *      merely unavailable can never count toward "clear".
 *   3. Caseload rows use `LifecycleStateChip` with the repo's 15-state
 *      vocabulary verbatim; an unknown state renders as-is.
 *   4. The school-wide caseload gap is stated honestly, not worked around.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { SchoolSpedQueueRow, StaffCaseloadRowWire } from "@/lib/api/iepCanonical";

const getSchoolSpedQueues = vi.fn();
const getStaffCaseload = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getSchoolSpedQueues: (...a: unknown[]) => getSchoolSpedQueues(...a),
    getStaffCaseload: (...a: unknown[]) => getStaffCaseload(...a),
  };
});

import { SchoolSpedWorkspaceCanonical } from "./SchoolSpedWorkspaceCanonical";

const ALL_ZERO_QUEUES: SchoolSpedQueueRow[] = [
  { key: "meetings-this-week", count: 0 },
  { key: "overdue-deadlines", count: 0 },
  { key: "missing-consents", count: 0 },
  { key: "unsigned-versions", count: 0 },
  { key: "progress-reports-due", count: 0 },
  { key: "unlinked-evidence", count: 0 },
  { key: "transfers-pending", count: 0 },
];

const MIXED_QUEUES: SchoolSpedQueueRow[] = [
  { key: "meetings-this-week", count: 3 },
  { key: "overdue-deadlines", count: 0 },
  { key: "missing-consents", count: 0 },
  { key: "unsigned-versions", count: 0 },
  { key: "progress-reports-due", count: null, unavailableReason: "progress-report due-date scheduling is not yet computed anywhere in this service" },
  { key: "unlinked-evidence", count: 0 },
  { key: "transfers-pending", count: null, unavailableReason: "sped_migration_runs is tenant/district-scoped only (no school_id column)" },
];

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getSchoolSpedQueues.mockReset();
  getStaffCaseload.mockReset().mockResolvedValue({ status: "success", data: [] });
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
}
const text = () => container!.textContent ?? "";

describe("SchoolSpedWorkspaceCanonical — all-clear vs. unavailable", () => {
  it("renders the all-clear state only when EVERY queue is a genuine 0", async () => {
    getSchoolSpedQueues.mockResolvedValue({ status: "success", data: ALL_ZERO_QUEUES });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toMatch(/all clear/i);
  });

  it("a queue with a null count NEVER renders 0, and blocks the all-clear state (unavailable is not the same fact as empty)", async () => {
    getSchoolSpedQueues.mockResolvedValue({ status: "success", data: MIXED_QUEUES });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).not.toMatch(/all clear/i);
    const transfersTile = [...container!.querySelectorAll("[aria-label]")].find((el) => /^Transfers pending:/.test(el.getAttribute("aria-label") ?? ""));
    expect(transfersTile).toBeTruthy();
    expect(transfersTile!.getAttribute("aria-label")).toMatch(/unavailable — sped_migration_runs/);
    const meetingsTile = [...container!.querySelectorAll("[aria-label]")].find((el) => /^Meetings this week:/.test(el.getAttribute("aria-label") ?? ""));
    expect(meetingsTile!.getAttribute("aria-label")).toMatch(/^Meetings this week: 3\b/);
  });

  it("an unrecognized future queue key still renders (humanized), never silently dropped", async () => {
    getSchoolSpedQueues.mockResolvedValue({ status: "success", data: [{ key: "waivers-pending", count: 2 }] });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toContain("Waivers pending");
  });
});

describe("SchoolSpedWorkspaceCanonical — caseload roster", () => {
  beforeEach(() => {
    getSchoolSpedQueues.mockResolvedValue({ status: "success", data: ALL_ZERO_QUEUES });
  });

  it("states the school-wide caseload gap honestly — never presents the personal caseload as the school's", async () => {
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toMatch(/school-wide caseload roster is unavailable/i);
    expect(text()).toMatch(/your own/i);
  });

  it("renders each caseload row's LifecycleStateChip with the repo's 15-state vocabulary verbatim", async () => {
    const rows: StaffCaseloadRowWire[] = [
      { learnerId: "11111111-1111-1111-1111-111111111111", planId: "p1", lifecycleState: "team_review", nextDeadline: null, openTaskCount: 2, latestReportStatus: "none" },
    ];
    getStaffCaseload.mockResolvedValue({ status: "success", data: rows });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toContain("Team review");
  });

  it("an unknown lifecycle state on a caseload row renders VERBATIM, never coerced", async () => {
    const rows: StaffCaseloadRowWire[] = [
      { learnerId: "22222222-2222-2222-2222-222222222222", planId: "p2", lifecycleState: "some_unrecognized_state", nextDeadline: null, openTaskCount: 0, latestReportStatus: "none" },
    ];
    getStaffCaseload.mockResolvedValue({ status: "success", data: rows });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toContain("some_unrecognized_state");
  });

  it("an empty personal caseload renders an honest compact empty state, not a bare blank table", async () => {
    getStaffCaseload.mockResolvedValue({ status: "success", data: [] });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toMatch(/no personal caseload assignments/i);
  });
});
