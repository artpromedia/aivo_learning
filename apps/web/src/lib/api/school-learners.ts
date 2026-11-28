/**
 * School-scoped learner DIRECTORY adapter — client layer only.
 * ---------------------------------------------------------------------------
 * This module is imported by SchoolLearnerDirectory.tsx (a client island) and
 * the AdminJumpPalette, and therefore reads through @/lib/api (viaService:
 * relative URL, browser fetch, the user's own session cookie). It must NOT be
 * imported by a server component: server reads go through readService and
 * live in lib/admin-dashboard/sources/school-learner.ts.
 *
 * Contract C-1 is LIVE: GET /api/school/learners answers a paged,
 * server-searched envelope when directory params are present (identity-svc
 * runs q / sort / view / pagination in SQL and reports an honest total), so
 * `serverSearched` is true end-to-end and the browser never downloads a
 * roster to filter it. This adapter is still the single seam: if the wire
 * shape evolves again, only this file changes — no caller, no component and
 * no URL changes.
 *
 * What the rows carry is only what the server can serve TRUTHFULLY:
 *   - `baseline` from the real learner_profiles table
 *     ("complete" | "notStarted");
 *   - `enrollment` has no source-of-record column anywhere, so it stays
 *     null and the server names it in missingSources — never inferred.
 */
import { isPlanId, type PlanId } from "@aivo/billing-entitlements";
import { fetchSchoolLearnerPage, getLearnerPlan, type SchoolLearnerPageRowWire } from "@/lib/api";

export type SchoolLearnerView = "all" | "needsBaseline" | "services";

export interface SchoolLearnerQuery {
  search: string;
  view: SchoolLearnerView;
  sort: { key: "name" | "gradeLevel"; dir: "asc" | "desc" };
  page: number;
  pageSize: number;
}

export const EMPTY_LEARNER_QUERY: SchoolLearnerQuery = {
  search: "",
  view: "all",
  sort: { key: "name", dir: "asc" },
  page: 1,
  pageSize: 50,
};

/** A directory row. Only fields the endpoint actually serves are non-null. */
export interface SchoolLearnerListRow {
  id: string;
  name: string;
  gradeLevel: string | null;
  schoolId: string | null;
  /** No source-of-record enrollment column exists — null, never inferred. */
  enrollment: "enrolled" | "pending" | "withdrawn" | null;
  /** From learner_profiles (the finalised adaptive baseline). */
  baseline: "complete" | "inProgress" | "notStarted" | "waived" | null;
  /** Present when the directory serves an explicit contract seat result. */
  seat?: { assigned: boolean; planId: PlanId | null };
}

export interface SchoolLearnerPlan {
  planId: PlanId;
  seatAssigned: boolean | null;
}

export interface SchoolLearnerPage {
  rows: SchoolLearnerListRow[];
  total: number;
  /** ISO timestamp of the read the rows came from. */
  asOf: string;
  /** True when the server ran the search (contract C-1 — live). */
  serverSearched: boolean;
  /** Named upstreams that did not answer. Never silently dropped. */
  missingSources: string[];
  /** Columns the caller may not read, with the reason to show. */
  hiddenColumns: { key: string; label: string; reason: string }[];
  page: number;
  pageCount: number;
}

export type ClientRead<T> =
  | { status: "success"; data: T }
  | { status: "unavailable"; dependency: string };

const ENROLLMENT_VALUES = new Set(["enrolled", "pending", "withdrawn"]);
const BASELINE_VALUES = new Set(["complete", "inProgress", "notStarted", "waived"]);

/**
 * The C-1 cursor is offset-shaped and this adapter is its paired client:
 * page N encodes as base64url({o: (N-1)×pageSize}), which is what lets a
 * reloaded `?page=3` URL land on page 3 without walking cursors from page 1.
 * The encoding is part of the C-1 contract and changes with it, here and in
 * identity-svc together.
 */
function cursorForPage(page: number, pageSize: number): string | undefined {
  const offset = Math.max(0, page - 1) * pageSize;
  if (offset === 0) return undefined;
  const json = JSON.stringify({ o: offset });
  const base64 =
    typeof btoa === "function"
      ? btoa(json)
      : Buffer.from(json, "utf8").toString("base64");
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function toListRow(row: SchoolLearnerPageRowWire): SchoolLearnerListRow {
  const seat = row.seat;
  return {
    id: row.id,
    name: row.name,
    gradeLevel: row.gradeLevel,
    schoolId: row.schoolId,
    enrollment: ENROLLMENT_VALUES.has(row.enrollment ?? "")
      ? (row.enrollment as SchoolLearnerListRow["enrollment"])
      : null,
    baseline: BASELINE_VALUES.has(row.baseline ?? "")
      ? (row.baseline as SchoolLearnerListRow["baseline"])
      : null,
    ...(typeof seat?.assigned === "boolean" && { seat: {
      assigned: seat.assigned,
      planId: seat.assigned && typeof seat.planId === "string" && isPlanId(seat.planId) ? seat.planId : null,
    } }),
  };
}

export async function readSchoolLearnerPlan(
  row: SchoolLearnerListRow,
  signal: AbortSignal,
): Promise<SchoolLearnerPlan | null> {
  // The self-contained billing fallback does not read the platform's seat
  // assignments. It cannot establish that a district learner is on Free.
  const result = await getLearnerPlan(row.id, { requireBillingService: true, signal });
  const plan = result.data;
  if (result.status !== "success" || plan?.learnerId !== row.id || !isPlanId(plan.planId)) return null;
  const hasContract = plan.sponsorshipType === "enterprise" && plan.source === "assignment" &&
    typeof plan.sponsor?.contractId === "string" && plan.sponsor.contractId.trim().length > 0;
  return {
    planId: plan.planId,
    seatAssigned: row.seat?.assigned ?? (hasContract ? true : plan.source === "none" && plan.planId === "free" ? false : null),
  };
}

/**
 * Directory read. Returns `unavailable` with the named dependency when the
 * upstream fails — never an empty page, which is the defect this replaces.
 * An out-of-range page clamps to the last real page (one bounded re-read)
 * rather than rendering nothing.
 */
export async function listSchoolLearners(
  schoolId: string | null,
  query: SchoolLearnerQuery,
): Promise<ClientRead<SchoolLearnerPage>> {
  const fetchPage = async (page: number) =>
    fetchSchoolLearnerPage(schoolId, {
      q: query.search.trim() || undefined,
      limit: query.pageSize,
      cursor: cursorForPage(page, query.pageSize),
      sort: query.sort.key,
      dir: query.sort.dir,
      view: query.view,
    });

  let page = Math.max(1, query.page);
  let result = await fetchPage(page);
  if (result.status !== "success" || !result.data) {
    return { status: "unavailable", dependency: "identity-svc /api/school/learners" };
  }

  let wire = result.data;
  const pageCountOf = (total: number) => Math.max(1, Math.ceil(total / query.pageSize));

  // Clamp: a stale URL can name a page past the end of a shrunken result
  // set. One bounded re-read of the real last page beats an empty screen.
  if (wire.rows.length === 0 && wire.total > 0 && page > pageCountOf(wire.total)) {
    page = pageCountOf(wire.total);
    result = await fetchPage(page);
    if (result.status !== "success" || !result.data) {
      return { status: "unavailable", dependency: "identity-svc /api/school/learners" };
    }
    wire = result.data;
  }

  return {
    status: "success",
    data: {
      rows: wire.rows.map(toListRow),
      total: wire.total,
      asOf: wire.asOf,
      serverSearched: wire.serverSearched === true,
      missingSources: Array.isArray(wire.missingSources) ? wire.missingSources : [],
      // Enrollment is not withheld by policy — it is not served. A
      // permission gap and a contract gap read differently to an operator,
      // so they must not share a rendering.
      hiddenColumns: Array.isArray(wire.hiddenColumns) ? wire.hiddenColumns : [],
      page,
      pageCount: pageCountOf(wire.total),
    },
  };
}
