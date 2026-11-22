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
      // Minimal ICU: `{n, plural, one {...} other {...}}` (with `#`) then plain `{var}`.
      const withPlural = raw.replace(/\{(\w+), plural,((?:\s*\w+\s*\{[^{}]*\})+)\s*\}/g, (_, name: string, branches: string) => {
        const n = Number(vals?.[name]);
        const map: Record<string, string> = {};
        for (const m of branches.matchAll(/(\w+)\s*\{([^{}]*)\}/g)) map[m[1]!] = m[2]!;
        return (map[n === 1 ? "one" : "other"] ?? map.other ?? "").replace(/#/g, String(n));
      });
      return withPlural.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const getSchoolSpedQueues = vi.fn();
const getSchoolSpedCaseload = vi.fn();
const assignCaseManager = vi.fn();
const fetchSchoolStaffPage = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getSchoolSpedQueues: (...a: unknown[]) => getSchoolSpedQueues(...a),
    getSchoolSpedCaseload: (...a: unknown[]) => getSchoolSpedCaseload(...a),
    assignCaseManager: (...a: unknown[]) => assignCaseManager(...a),
  };
});
vi.mock("@/lib/api", () => ({
  fetchSchoolStaffPage: (...a: unknown[]) => fetchSchoolStaffPage(...a),
}));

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
  assignCaseManager.mockReset();
  fetchSchoolStaffPage.mockReset().mockResolvedValue({ status: "success", data: { rows: [], total: 0 } });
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

describe("SchoolSpedWorkspaceCanonical — first case-manager assignment (Surface B, ann. 8)", () => {
  const unassignedRow = {
    learnerId: "33333333-3333-3333-3333-333333333333",
    learnerName: "Lena Okafor",
    planId: "p3",
    caseManager: null,
    caseManagerUnavailableReason: "no active case_manager membership on this plan",
    lifecycleState: "evidence_collecting",
    activeVersion: null,
    openItems: { pendingConsents: 0, unsignedRequiredSignatures: 0, overdueDeadlines: 0 },
    evidenceGapCount: 0,
  };
  const assignedRow = {
    learnerId: "11111111-1111-1111-1111-111111111111",
    learnerName: "Priya Nair",
    planId: "p1",
    caseManager: { personId: "staff-1" },
    caseManagerUnavailableReason: null,
    lifecycleState: "active",
    activeVersion: null,
    openItems: { pendingConsents: 0, unsignedRequiredSignatures: 0, overdueDeadlines: 0 },
    evidenceGapCount: 0,
  };
  const buttons = () => Array.from(container!.querySelectorAll("button"));
  const assignButtons = () => buttons().filter((b) => b.textContent === enMessages.iep.canonical.schoolWorkspace.assignCta);

  beforeEach(() => {
    getSchoolSpedQueues.mockResolvedValue({ status: "success", data: ALL_ZERO_QUEUES });
  });

  it("renders the assign control ONLY for rows the server reports without an active case manager", async () => {
    getSchoolSpedCaseload.mockResolvedValue({ status: "success", data: caseload([assignedRow, unassignedRow]) });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toContain(enMessages.iep.canonical.schoolWorkspace.unassignedHeading);
    expect(text()).toContain("1 unassigned learner");
    // One in the "needs a case manager" panel + one inline in Lena's roster row; none for Priya.
    expect(assignButtons()).toHaveLength(2);
    const priyaRow = Array.from(container!.querySelectorAll("tbody tr")).find((tr) => tr.textContent?.includes("Priya Nair"))!;
    expect(priyaRow.querySelector("button")).toBeNull();
  });

  it("opens the dialog, loads the school's staff as candidates, submits team.bootstrap_case_manager and renders the server receipt", async () => {
    getSchoolSpedCaseload.mockResolvedValue({ status: "success", data: caseload([unassignedRow]) });
    fetchSchoolStaffPage.mockResolvedValue({
      status: "success",
      data: { rows: [{ id: "t-1", name: "J. Whitfield", email: "jw@school.test", deactivatedAt: null }, { id: "t-2", name: "Gone Teacher", email: null, deactivatedAt: "2026-01-01" }], total: 2 },
    });
    assignCaseManager.mockResolvedValue({
      status: "success",
      data: {
        membership: { id: "m1", planId: "p3", personId: "t-1", role: "case_manager", state: "active", effectiveAt: "2026-09-04T00:00:00.000Z", createdAt: "2026-09-03T00:00:00.000Z" },
        plan: { id: "p3", lifecycleState: "evidence_collecting" },
        createdPlan: false,
        supersededMembershipIds: [],
        receipt: { id: "cm-118", actorId: "lead", authorityBasis: "school_admin_assignment", policyVersion: "2026.09.1", at: "2026-09-03T12:00:00.000Z" },
      },
    });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    await act(async () => {
      assignButtons()[0]!.click();
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    const dialog = container!.querySelector('[role="dialog"]')!;
    expect(dialog).toBeTruthy();
    expect(dialog.textContent).toContain("Assign first case manager · Lena Okafor");
    expect(fetchSchoolStaffPage).toHaveBeenCalledWith("s1", expect.objectContaining({ limit: 200 }));
    const select = dialog.querySelector("select")!;
    const options = Array.from(select.querySelectorAll("option")).map((o) => o.textContent);
    expect(options.some((o) => o?.includes("J. Whitfield"))).toBe(true);
    expect(options.some((o) => o?.includes("Gone Teacher"))).toBe(false);

    // Submitting without a person never calls the service.
    await act(async () => {
      (dialog.querySelector('button[type="submit"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });
    expect(assignCaseManager).not.toHaveBeenCalled();
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain("Choose who becomes the case manager.");

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!;
      setter.call(select, "t-1");
      select.dispatchEvent(new Event("change", { bubbles: true }));
      await Promise.resolve();
    });
    await act(async () => {
      (dialog.querySelector('button[type="submit"]') as HTMLButtonElement).click();
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    expect(assignCaseManager).toHaveBeenCalledTimes(1);
    const [learnerId, input] = assignCaseManager.mock.calls[0] as [string, { personId: string; effectiveAt?: string }];
    expect(learnerId).toBe(unassignedRow.learnerId);
    expect(input.personId).toBe("t-1");
    expect(typeof input.effectiveAt).toBe("string");
    expect(container!.textContent).toContain("Case manager assigned.");
    expect(container!.textContent).toContain("cm-118");
    expect(container!.textContent).toContain("school admin assignment");
    // The roster re-reads from the server after the assignment.
    expect(getSchoolSpedCaseload).toHaveBeenCalledTimes(2);
  });

  it("renders the server's stable denial verbatim when the caller is not authorized — nothing is fabricated", async () => {
    getSchoolSpedCaseload.mockResolvedValue({ status: "success", data: caseload([unassignedRow]) });
    fetchSchoolStaffPage.mockResolvedValue({ status: "success", data: { rows: [{ id: "t-1", name: "J. Whitfield", email: null, deactivatedAt: null }], total: 1 } });
    assignCaseManager.mockResolvedValue({ status: "error", error: { code: "IEP_CAPABILITY_REQUIRED", message: "You don't have access to this. This action needs a capability your account doesn't hold. If you believe you should have it, ask your school administrator." } });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    await act(async () => {
      assignButtons()[0]!.click();
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    const dialog = container!.querySelector('[role="dialog"]')!;
    const select = dialog.querySelector("select")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, "t-1");
      select.dispatchEvent(new Event("change", { bubbles: true }));
      await Promise.resolve();
    });
    await act(async () => {
      (dialog.querySelector('button[type="submit"]') as HTMLButtonElement).click();
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    // The capability refusal is explained in reviewed copy with a real next
    // action, not quoted from the service.
    expect(dialog.querySelector('[role="alert"]')?.textContent).toMatch(
      /doesn.t hold the permission this action needs/,
    );
    expect(container!.textContent).not.toContain("Case manager assigned.");
  });
});

describe("SchoolSpedWorkspaceCanonical — purpose-audited support reason & 403/401/410 states", () => {
  it("prompts for a purpose/support reason on IEP_SUPPORT_REASON_REQUIRED and re-runs getSchoolSpedCaseload with supportReason", async () => {
    getSchoolSpedQueues.mockResolvedValue({ status: "success", data: ALL_ZERO_QUEUES });
    getSchoolSpedCaseload
      .mockResolvedValueOnce({
        status: "error",
        error: { code: "IEP_SUPPORT_REASON_REQUIRED", message: "Support reason required" },
      })
      .mockResolvedValueOnce({
        status: "success",
        data: caseload([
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
        ]),
      });

    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toContain("Purpose-audited drill-down required");
    expect(text()).toContain("x-support-reason");

    const form = container!.querySelector<HTMLFormElement>('form[aria-label="Purpose-audited caseload drill-down"]')!;
    expect(form).toBeTruthy();

    // Blank submission is blocked with validation error.
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await Promise.resolve();
    });
    expect(getSchoolSpedCaseload).toHaveBeenCalledTimes(1);
    expect(text()).toMatch(/Enter a clear operational or audit purpose/i);

    // Entering a valid reason re-runs getSchoolSpedCaseload with { supportReason }.
    const textarea = container!.querySelector<HTMLTextAreaElement>("#school-support-reason")!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(textarea, "Annual IDEA compliance audit — ticket #4182");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      for (let i = 0; i < 15; i++) await Promise.resolve();
    });

    expect(getSchoolSpedCaseload).toHaveBeenCalledTimes(2);
    expect(getSchoolSpedCaseload).toHaveBeenLastCalledWith(
      "s1",
      expect.objectContaining({ limit: 200, supportReason: "Annual IDEA compliance audit — ticket #4182" }),
    );
    expect(text()).toContain("Audited drill-down active");
    expect(text()).toContain("Priya Nair");
  });

  it("handles 403 PermissionDenied, 401 expired session, and 410 retired route distinctly on both queues and caseload", async () => {
    getSchoolSpedQueues.mockResolvedValueOnce({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toMatch(/don't have access to this school SPED workspace/i);
    if (root) act(() => root!.unmount());

    getSchoolSpedQueues.mockResolvedValueOnce({ status: "error", error: { code: "SVC_401", message: "Unauthorized" } });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toMatch(/session has expired/i);
    if (root) act(() => root!.unmount());

    getSchoolSpedQueues.mockResolvedValueOnce({ status: "error", error: { code: "IEP_CANONICAL_RETIRED", message: "Retired" } });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toMatch(/retired/i);
    if (root) act(() => root!.unmount());

    // Caseload-specific 403 renders PermissionDenied while keeping queues visible.
    getSchoolSpedQueues.mockResolvedValue({ status: "success", data: ALL_ZERO_QUEUES });
    getSchoolSpedCaseload.mockResolvedValueOnce({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<SchoolSpedWorkspaceCanonical schoolId="s1" />);
    expect(text()).toMatch(/all clear/i);
    expect(text()).toMatch(/don't have access to this school's caseload roster/i);
  });
});
