// @vitest-environment jsdom
/**
 * SchoolSpedWorkspaceCanonical — iron rules:
 *   1. `count === null` renders its unavailable reason, never 0.
 *   2. All-clear renders ONLY when every queue is a real 0 — a queue that's
 *      merely unavailable can never count toward "clear".
 *   3. Caseload rows use `LifecycleStateChip` with the repo's 15-state
 *      vocabulary verbatim; an unknown state renders as-is.
 *   4. The caseload roster is the school-WIDE `getSchoolSpedCaseload` read
 *      (every learner at the school), never the signed-in staffer's own
 *      personal caseload — and every row shows the learner's real name,
 *      never a truncated id.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { SchoolCaseloadWire, SchoolSpedQueueRow } from "@/lib/api/iepCanonical";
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

const getSchoolSpedQueues = vi.fn();
const getSchoolSpedCaseload = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getSchoolSpedQueues: (...a: unknown[]) => getSchoolSpedQueues(...a),
    getSchoolSpedCaseload: (...a: unknown[]) => getSchoolSpedCaseload(...a),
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

function caseload(rows: SchoolCaseloadWire["rows"], total?: number): SchoolCaseloadWire {
  return { schoolId: "s1", rows, limit: 200, offset: 0, total: total ?? rows.length };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getSchoolSpedQueues.mockReset();
  getSchoolSpedCaseload.mockReset().mockResolvedValue({ status: "success", data: caseload([]) });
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

  it("reads the school-WIDE roster, not the signed-in staffer's own caseload", async () => {
    getSchoolSpedCaseload.mockResolvedValue({
      status: "success",
      data: caseload([
        {
          learnerId: "11111111-1111-1111-1111-111111111111",
          learnerName: "Priya Nair",
          planId: "p1",
          caseManager: { personId: "staff-1" },
          caseManagerUnavailableReason: null,
          lifecycleState: "team_review",
          activeVersion: null,
          openItems: { pendingConsents: 1, unsignedRequiredSignatures: 0, overdueDeadlines: 2 },
          evidenceGapCount: 0,
        },
      ]),
    });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(getSchoolSpedCaseload).toHaveBeenCalledWith("s1", expect.objectContaining({ limit: 200 }));
    expect(text()).toContain("Priya Nair");
    expect(text()).not.toMatch(/school-wide caseload roster is unavailable/i);
  });

  it("renders the real learner name — never a truncated id — falling back to the localized placeholder when the backend has none", async () => {
    getSchoolSpedCaseload.mockResolvedValue({
      status: "success",
      data: caseload([
        {
          learnerId: "22222222-2222-2222-2222-222222222222",
          learnerName: null,
          planId: "p2",
          caseManager: null,
          caseManagerUnavailableReason: "no active case_manager membership on this plan",
          lifecycleState: "active",
          activeVersion: null,
          openItems: { pendingConsents: 0, unsignedRequiredSignatures: 0, overdueDeadlines: 0 },
          evidenceGapCount: 0,
        },
      ]),
    });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toContain(enMessages.iep.canonical.nameUnavailable);
    expect(text()).not.toContain("22222222");
    expect(text()).toContain("no active case_manager membership on this plan");
  });

  it("renders each caseload row's LifecycleStateChip with the repo's 15-state vocabulary verbatim", async () => {
    getSchoolSpedCaseload.mockResolvedValue({
      status: "success",
      data: caseload([
        {
          learnerId: "11111111-1111-1111-1111-111111111111",
          learnerName: "Jordan Reyes",
          planId: "p1",
          caseManager: { personId: "staff-1" },
          caseManagerUnavailableReason: null,
          lifecycleState: "team_review",
          activeVersion: null,
          openItems: { pendingConsents: 0, unsignedRequiredSignatures: 0, overdueDeadlines: 0 },
          evidenceGapCount: 0,
        },
      ]),
    });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toContain("Team review");
  });

  it("an unknown lifecycle state on a caseload row renders VERBATIM, never coerced", async () => {
    getSchoolSpedCaseload.mockResolvedValue({
      status: "success",
      data: caseload([
        {
          learnerId: "22222222-2222-2222-2222-222222222222",
          learnerName: "Sam Okoye",
          planId: "p2",
          caseManager: null,
          caseManagerUnavailableReason: "no active case_manager membership on this plan",
          lifecycleState: "some_unrecognized_state",
          activeVersion: null,
          openItems: { pendingConsents: 0, unsignedRequiredSignatures: 0, overdueDeadlines: 0 },
          evidenceGapCount: 0,
        },
      ]),
    });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toContain("some_unrecognized_state");
  });

  it("an empty school roster renders an honest compact empty state, not a bare blank table", async () => {
    getSchoolSpedCaseload.mockResolvedValue({ status: "success", data: caseload([]) });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toMatch(/no learners on this roster/i);
  });

  it("a roster page short of the true total shows the honest truncation note, never a silent partial list", async () => {
    getSchoolSpedCaseload.mockResolvedValue({
      status: "success",
      data: caseload(
        [
          {
            learnerId: "11111111-1111-1111-1111-111111111111",
            learnerName: "Priya Nair",
            planId: "p1",
            caseManager: { personId: "staff-1" },
            caseManagerUnavailableReason: null,
            lifecycleState: "active",
            activeVersion: null,
            openItems: { pendingConsents: 0, unsignedRequiredSignatures: 0, overdueDeadlines: 0 },
            evidenceGapCount: 0,
          },
        ],
        214,
      ),
    });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toMatch(/showing the first 1 of 214 learners/i);
  });
});
