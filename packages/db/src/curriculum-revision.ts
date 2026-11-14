/**
 * Draft revision identity for curriculum versions (SG05, migration 0402).
 *
 * `curriculum_versions.revision` is the compare-and-set token every content
 * save, standards validation and publish names. `content_hash` is the sha256
 * of the canonical stored content at the last revision-aware save.
 *
 * Other writers (the planning assistant, importers) still change draft rows
 * without knowing about revisions. `settleCurriculumRevision` closes that
 * gap: it recomputes the hash from the stored rows and, when it no longer
 * matches the recorded one, advances the revision — so a client holding the
 * old revision is refused instead of saving over, validating or publishing
 * content it never saw.
 *
 * Rows are read with `to_jsonb(row)` so content columns added by a sibling
 * migration (0403: unit term labels / stated dates, unit and objective
 * teacher constraints) take part in the hash as soon as they exist, without this package's
 * schema having to declare them.
 */
import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;
type RawRow = Record<string, unknown>;

export interface CurriculumDraftRevision {
  /** Opaque identity of (number, content): changes whenever either does. */
  id: string;
  number: number;
  hash: string;
  savedAt: string;
}

export interface RawCurriculumObjective extends RawRow {
  standards: RawRow[];
}
export interface RawCurriculumUnit extends RawRow {
  objectives: RawCurriculumObjective[];
}

function rowsOf(res: unknown): RawRow[] {
  const list = Array.isArray(res) ? res : ((res as { rows?: unknown[] } | null)?.rows ?? []);
  return (list as Array<{ row?: unknown }>).map((r) => {
    const row = r?.row;
    if (typeof row === "string") {
      try {
        return JSON.parse(row) as RawRow;
      } catch {
        return {};
      }
    }
    return (row ?? {}) as RawRow;
  });
}

/**
 * The stored unit → objective → standard tree with every database column
 * (snake_case keys), in teaching order.
 */
export async function loadCurriculumTree(db: DbLike, versionId: string): Promise<RawCurriculumUnit[]> {
  const units = rowsOf(
    await db.execute(sql`
      SELECT to_jsonb(u) AS row
      FROM curriculum_version_units u
      WHERE u.version_id = ${versionId}
      ORDER BY u.term_number, u.order_index, u.created_at, u.id`),
  );
  if (units.length === 0) return [];
  const objectives = rowsOf(
    await db.execute(sql`
      SELECT to_jsonb(o) AS row
      FROM curriculum_unit_objectives o
      JOIN curriculum_version_units u ON u.id = o.unit_id
      WHERE u.version_id = ${versionId}
      ORDER BY o.order_index, o.created_at, o.id`),
  );
  const standards = rowsOf(
    await db.execute(sql`
      SELECT to_jsonb(s) AS row
      FROM curriculum_objective_standards s
      JOIN curriculum_unit_objectives o ON o.id = s.objective_id
      JOIN curriculum_version_units u ON u.id = o.unit_id
      WHERE u.version_id = ${versionId}
      ORDER BY s.created_at, s.id`),
  );
  const standardsByObjective = new Map<string, RawRow[]>();
  for (const s of standards) {
    const k = String(s.objective_id);
    standardsByObjective.set(k, [...(standardsByObjective.get(k) ?? []), s]);
  }
  const objectivesByUnit = new Map<string, RawCurriculumObjective[]>();
  for (const o of objectives) {
    const k = String(o.unit_id);
    objectivesByUnit.set(k, [
      ...(objectivesByUnit.get(k) ?? []),
      { ...o, standards: standardsByObjective.get(String(o.id)) ?? [] },
    ]);
  }
  return units.map((u) => ({ ...u, objectives: objectivesByUnit.get(String(u.id)) ?? [] }));
}

function isEmpty(v: unknown): boolean {
  if (v === null || v === undefined || v === "") return true;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object") return Object.keys(v as object).length === 0;
  return false;
}

/** Key-sorted JSON with empty values dropped, so absent ≡ null ≡ [] ≡ "". */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v ?? null)).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const keys = Object.keys(obj)
      .filter((k) => !isEmpty(obj[k]))
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

/**
 * The content a teacher authors and a publish freezes. Ids, parser
 * confidence, mapping decisions, catalogue verdicts, source anchors and the
 * computed pacing dates (brain-svc is their one writer) are deliberately
 * NOT content: they change without the teacher editing.
 */
export function canonicalCurriculumContent(version: RawRow, units: RawCurriculumUnit[]): Record<string, unknown> {
  const v = version as Record<string, unknown>;
  return {
    title: v.title ?? null,
    subject: v.subject ?? null,
    gradeLevel: v.gradeLevel ?? v.grade_level ?? null,
    academicYear: v.academicYear ?? v.academic_year ?? null,
    term: v.term ?? null,
    courseName: v.courseName ?? v.course_name ?? null,
    units: units.map((u) => ({
      termNumber: u.term_number ?? 1,
      title: u.title ?? null,
      durationWeeks: u.duration_weeks ?? 1,
      topics: u.topics ?? [],
      vocabulary: u.vocabulary ?? [],
      termLabel: u.term_label ?? null,
      startDate: u.source_start_date ?? null,
      endDate: u.source_end_date ?? null,
      teacherConstraints: u.teacher_constraints ?? [],
      objectives: u.objectives.map((o) => ({
        text: o.objective_text ?? "",
        requirement: o.requirement ?? "required",
        cognitiveLevel: o.cognitive_level ?? null,
        teacherConstraints: o.teacher_constraints ?? [],
        standards: o.standards
          .map((s) => [String(s.standard_code ?? ""), s.framework ? String(s.framework) : ""] as [string, string])
          .sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])))
          .map(([code, framework]) => (framework ? `${code}\u0000${framework}` : code)),
      })),
    })),
  };
}

export function curriculumContentHash(version: RawRow, units: RawCurriculumUnit[]): string {
  return createHash("sha256").update(canonicalJson(canonicalCurriculumContent(version, units))).digest("hex");
}

function isoOf(v: unknown): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  if (typeof v === "string" && v) {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

export function curriculumRevisionNumber(version: RawRow): number {
  const n = Number((version as Record<string, unknown>).revision);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

export function toDraftRevision(version: RawRow, hash: string, numberOverride?: number): CurriculumDraftRevision {
  const v = version as Record<string, unknown>;
  const number = numberOverride ?? curriculumRevisionNumber(version);
  return {
    id: `${number}-${hash.slice(0, 16)}`,
    number,
    hash,
    savedAt:
      isoOf(v.revisionSavedAt ?? v.revision_saved_at) ??
      isoOf(v.updatedAt ?? v.updated_at) ??
      isoOf(v.createdAt ?? v.created_at) ??
      new Date(0).toISOString(),
  };
}

export interface SettledCurriculumRevision {
  revision: CurriculumDraftRevision;
  validatedRevision: number | null;
  /** True when stored content had drifted from the recorded hash and the revision was advanced. */
  advanced: boolean;
  tree: RawCurriculumUnit[];
}

/**
 * Make the recorded revision describe the stored content. MUST run inside a
 * transaction that holds the version row `FOR UPDATE` (pass the locked row).
 *
 *   * `bump: true`  — a content save just happened in this transaction:
 *     revision + 1, new hash, validation receipt cleared.
 *   * `bump: false` — reconcile only: record a missing hash; advance the
 *     revision when the stored content no longer matches the recorded hash
 *     (an untracked writer changed it). `frozen` versions (published and
 *     later) are never advanced — their hash is the publication receipt.
 */
export async function settleCurriculumRevision(
  tx: DbLike,
  version: RawRow,
  opts: { bump: boolean; frozen?: boolean; now?: Date },
): Promise<SettledCurriculumRevision> {
  const v = version as Record<string, unknown>;
  const versionId = String(v.id);
  const tree = await loadCurriculumTree(tx, versionId);
  const hash = curriculumContentHash(version, tree);
  const storedNumber = curriculumRevisionNumber(version);
  const storedHash = typeof v.contentHash === "string" && v.contentHash ? v.contentHash : null;
  const storedValidated =
    Number.isInteger(Number(v.validatedRevision)) && Number(v.validatedRevision) >= 1 ? Number(v.validatedRevision) : null;
  const now = opts.now ?? new Date();

  if (opts.frozen) {
    return {
      revision: toDraftRevision(version, storedHash ?? hash),
      validatedRevision: storedValidated,
      advanced: false,
      tree,
    };
  }
  const drifted = storedHash !== null && storedHash !== hash;
  if (opts.bump || drifted) {
    const number = storedNumber + 1;
    await tx.execute(sql`
      UPDATE curriculum_versions
      SET revision = ${number}, content_hash = ${hash}, revision_saved_at = ${now.toISOString()}::timestamptz,
          validated_revision = NULL, updated_at = ${now.toISOString()}::timestamptz
      WHERE id = ${versionId}`);
    return {
      revision: toDraftRevision({ ...v, revisionSavedAt: now }, hash, number),
      validatedRevision: null,
      advanced: !opts.bump,
      tree,
    };
  }
  if (storedHash === null) {
    await tx.execute(sql`UPDATE curriculum_versions SET content_hash = ${hash} WHERE id = ${versionId} AND content_hash IS NULL`);
  }
  return { revision: toDraftRevision(version, hash), validatedRevision: storedValidated, advanced: false, tree };
}
