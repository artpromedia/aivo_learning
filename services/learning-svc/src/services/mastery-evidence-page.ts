/**
 * BK-F2: the SQL side of the mastery-evidence list — keyset paging and the
 * filters, with catalogue filters turned into id sets so paging stays in
 * Postgres (docs/adaptive-learning/bk-f2-readable-skills-design.md §3).
 *
 * Rows store the seed's original skill id; the catalogue keys on the
 * dotted-lowercase form. `NORMALIZED_SKILL_ID` is the SQL twin of
 * `normalizeCurriculumSkillId` (trim, lowercase, first hyphenated prefix →
 * dot) so the two always agree.
 */
import { desc, eq, ilike, inArray, or, and, sql, type SQL } from "drizzle-orm";
import { adaptiveMasteryEvidence } from "@aivo/db";
import type { SkillCatalogue } from "./skill-catalogue.js";
import { catalogueIds, catalogueMatchesQuery, type SkillListQuery } from "./skill-list-query.js";

const T = adaptiveMasteryEvidence;

export const NORMALIZED_SKILL_ID: SQL = sql`regexp_replace(lower(btrim(${T.skillId})), '^([a-z0-9]+)-', '\\1.')`;

/** `created_at` truncated to the millisecond — the keyset's time column
 *  (JS dates carry ms; Postgres keeps µs). */
export const CREATED_AT_MS: SQL = sql`date_trunc('milliseconds', ${T.createdAt})`;

/** The keyset value of a row, rendered by Postgres so it round-trips exactly. */
export const CURSOR_AT: SQL<string> = sql<string>`to_char(${CREATED_AT_MS}, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

function anyOf(expr: SQL, values: readonly string[]): SQL {
  return sql`${expr} = ANY(${sql.param([...values])}::text[])`;
}

function likePattern(needle: string): string {
  return `%${needle.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/** WHERE conditions for the filters (learner scoping and cursor excluded). */
export function evidenceFilterConditions(query: SkillListQuery, catalogue: SkillCatalogue): SQL[] {
  const f = query.filters;
  const out: SQL[] = [];
  if (f.skill) out.push(eq(T.skillId, f.skill));
  if (f.subject) {
    const wanted = new Set(f.subject);
    const subjectIds = catalogueIds(catalogue, (rec) => wanted.has(rec.subject));
    const allIds = catalogueIds(catalogue, () => true);
    // A skill in the catalogue answers to ITS subject; a skill that is not
    // falls back to the domain it was recorded under (the old behaviour).
    out.push(
      or(
        anyOf(NORMALIZED_SKILL_ID, subjectIds),
        and(anyOf(sql`${T.subjectKey}`, query.subjectRowKeys ?? []), sql`NOT (${anyOf(NORMALIZED_SKILL_ID, allIds)})`),
      )!,
    );
  }
  if (f.subDomain) {
    const wanted = new Set(f.subDomain);
    out.push(anyOf(NORMALIZED_SKILL_ID, catalogueIds(catalogue, (rec) => rec.subDomain !== null && wanted.has(rec.subDomain))));
  }
  if (f.grade) {
    const wanted = new Set(f.grade);
    out.push(anyOf(NORMALIZED_SKILL_ID, catalogueIds(catalogue, (rec) => wanted.has(rec.gradeBand))));
  }
  if (f.state) out.push(inArray(T.outcome, [...f.state]));
  if (f.q) {
    const q = f.q;
    const pattern = likePattern(q);
    out.push(
      or(
        anyOf(NORMALIZED_SKILL_ID, catalogueIds(catalogue, (rec) => catalogueMatchesQuery(rec, q))),
        ilike(T.standardCode, pattern),
        ilike(T.skillId, pattern),
      )!,
    );
  }
  return out;
}

/** Rows strictly after the keyset `{ t, id }` in newest-first order. */
export function evidenceAfterCursor(cursor: { t: string; id: string }): SQL {
  return sql`(${CREATED_AT_MS}, ${T.id}) < (${cursor.t}::timestamp, ${cursor.id}::uuid)`;
}

/** Newest first, ties broken by id (a keyset needs a total order). */
export const EVIDENCE_ORDER = [desc(CREATED_AT_MS), desc(T.id)] as const;
