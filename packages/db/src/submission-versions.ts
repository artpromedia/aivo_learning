/**
 * WS3 retained versions (migration 0317): one append-only row in
 * contribution_submission_versions per insert/update of a contribution
 * source row, written inside the SAME transaction as the source write.
 * Version is server-computed: inserts get 1; updates take prior max + 1
 * under the source row's FOR UPDATE lock, so concurrent writers can never
 * mint the same version twice (the uq_csv_source_version index backstops).
 */
import { sql } from "drizzle-orm";
import { contributionSubmissionVersions } from "./schema/collaboration.js";

export type ContributionSourceKind =
  | "parent_assessment"
  | "caregiver_observation"
  | "teacher_assessment"
  | "therapist_assessment";

// Minimal drizzle db/tx surface the helper needs — keeps the helper
// assignable from both Database and PgTransaction without generics.
type Tx = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  execute: (q: any) => Promise<any>;
  insert: (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    t: any,
  ) => { values: (v: Record<string, unknown>) => Promise<any> };
};

/** Lock the source row and return the next version number. */
export async function nextSubmissionVersion(
  db: Tx,
  sourceKind: ContributionSourceKind,
  table: "parent_assessments" | "caregiver_observations" | "teacher_assessments" | "therapist_assessments",
  sourceId: string,
): Promise<number> {
  const res = (await db.execute(sql`SELECT 1 FROM ${sql.raw(table)} WHERE id = ${sourceId} FOR UPDATE`)) as unknown;
  void res;
  const rows = (await db.execute(
    sql`SELECT COALESCE(MAX(version), 0) + 1 AS v FROM contribution_submission_versions WHERE source_kind = ${sourceKind} AND source_id = ${sourceId}`,
  )) as { rows?: { v: number | string }[] } | { v: number | string }[];
  const list = Array.isArray(rows) ? rows : (rows.rows ?? []);
  return Number(list[0]?.v ?? 1);
}

/** Append the version row for a source write that already happened on this tx. */
export async function recordSubmissionVersion(
  db: Tx,
  args: {
    tenantId: string;
    learnerId: string;
    sourceKind: ContributionSourceKind;
    sourceId: string;
    submittedBy: string | null;
    version: number;
    snapshot: Record<string, unknown>;
    touchedFields: string[];
  },
): Promise<void> {
  await db.insert(contributionSubmissionVersions).values(args);
}

/** Insert-path convenience: version 1, touched fields = keys provided. */
export async function recordSubmissionInsertVersion(
  db: Tx,
  args: Omit<Parameters<typeof recordSubmissionVersion>[1], "version">,
): Promise<void> {
  await recordSubmissionVersion(db, { ...args, version: 1 });
}
