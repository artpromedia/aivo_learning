/**
 * Calibration (scale) artifact import — the only writer of
 * `measurement_scale_artifacts` (migration 0298; implementation contract
 * §5.8). Shared by the CLI (scripts/import-scale-artifact.ts) and its tests.
 *
 *   1. `prepareScaleArtifactImport` (pure, before any database access):
 *      validates the document with @aivo/scoring `validateScaleArtifact` —
 *      format, canonical academic subject, strictly monotone finite knots the
 *      resolution divides, claim rules no looser than the platform gates,
 *      validity window around NOW, not withdrawn, a production artifact
 *      approved, and the digest RECOMPUTED from the canonical JSON and equal
 *      to the one the document claims. `production` refuses `test_only`
 *      artifacts (the same rule every production / staging loader applies).
 *      Any failure refuses the import with every reason; nothing is written.
 *   2. `importScaleArtifact` inserts the row — the canonical document plus
 *      its typed projections — or, when that key@version already exists,
 *      answers `unchanged` if the stored digest is identical and REFUSES
 *      otherwise: an artifact version is immutable (the table's trigger
 *      refuses any change but a withdrawal anyway), so changed content needs a
 *      new version. A concurrent import of the same version resolves the same
 *      way.
 *
 * No production artifact ships in this repository; test-only fixtures live
 * under `__tests__/fixtures/*.test-only.json`.
 */
import { createHash } from "node:crypto";
import { eq, and, sql } from "drizzle-orm";
import {
  canonicalScaleArtifactJson,
  computeScaleArtifactDigest,
  validateScaleArtifact,
  type ValidatedScaleArtifact,
} from "@aivo/scoring";

import { measurementScaleArtifacts } from "../../src/schema/measurement-scale-artifacts.js";

export interface ScaleArtifactImportOptions {
  /** Production / staging: refuse `test_only` artifacts. */
  production: boolean;
  /** Validation instant (validity window); defaults to now. */
  now?: Date;
}

export interface ScaleArtifactImportPlan {
  artifact: ValidatedScaleArtifact;
  /** The digest recomputed from the canonical JSON (equals the document's). */
  digest: string;
  /** The planned row. Its instants are JS Dates (milliseconds); the insert casts the document's own strings instead (`storedRow`). */
  row: typeof measurementScaleArtifacts.$inferInsert;
}

export interface ScaleArtifactImportResult {
  outcome: "imported" | "unchanged";
  artifactId: string;
  key: string;
  version: string;
  digest: string;
  scope: string;
}

/** A refused import: every reason, and nothing was written. */
export class ScaleArtifactImportError extends Error {
  constructor(
    message: string,
    readonly reasons: readonly string[],
  ) {
    super(message);
    this.name = "ScaleArtifactImportError";
  }
}

const sha256Hex = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex");

function describe(input: unknown): string {
  const doc = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>;
  return `${String(doc.key ?? "<no key>")}@${String(doc.version ?? "<no version>")}`;
}

/** Validate and plan the row; throws `ScaleArtifactImportError` (before any database access). */
export function prepareScaleArtifactImport(input: unknown, opts: ScaleArtifactImportOptions): ScaleArtifactImportPlan {
  const validation = validateScaleArtifact(input, {
    now: opts.now ?? new Date(),
    production: opts.production,
    sha256Hex,
  });
  if (!validation.ok) {
    throw new ScaleArtifactImportError(
      `refusing to import scale artifact ${describe(input)}: ${validation.errors.join(", ")} (nothing was written)`,
      validation.errors,
    );
  }
  const artifact = validation.artifact;
  const digest = computeScaleArtifactDigest(artifact, sha256Hex);
  // The digest-covered payload, exactly: every field but `digest` and the
  // withdrawal facts (a loader recomputes the digest from this column).
  const document = JSON.parse(canonicalScaleArtifactJson(artifact)) as Record<string, unknown>;
  return {
    artifact,
    digest,
    row: {
      artifactId: artifact.artifactId,
      artifactKey: artifact.key,
      version: artifact.version,
      digest,
      scope: artifact.scope,
      subjectKey: artifact.subjectKey,
      unit: artifact.unit,
      method: artifact.method,
      applicability: artifact.applicability,
      conversion: artifact.conversion,
      resolution: artifact.resolution,
      validityFrom: new Date(artifact.validFrom),
      validityTo: artifact.validTo === null ? null : new Date(artifact.validTo),
      approvedBy: artifact.approval?.approvedBy ?? null,
      approvedAt: artifact.approval ? new Date(artifact.approval.approvedAt) : null,
      approvalRefs: artifact.approval?.approvalRefs ?? null,
      document,
    },
  };
}

/** An ISO-8601 instant from the document, cast by Postgres (see `storedRow`). */
const instant = (iso: string) => sql`${iso}::timestamptz`;

/**
 * The row as written: `plan.row`, with the instants (validity window,
 * approval time) cast from the document's OWN strings by Postgres — exactly
 * what migration 0298's instants CHECK compares them with. A JS Date would
 * drop sub-millisecond digits the document may carry and the row would then
 * disagree with its document.
 */
function storedRow(plan: ScaleArtifactImportPlan) {
  const { artifact } = plan;
  return {
    ...plan.row,
    validityFrom: instant(artifact.validFrom),
    validityTo: artifact.validTo === null ? null : instant(artifact.validTo),
    approvedAt: artifact.approval ? instant(artifact.approval.approvedAt) : null,
  };
}

function isUniqueViolation(err: unknown): boolean {
  let cursor: unknown = err;
  for (let depth = 0; cursor && depth < 4; depth += 1) {
    if (String((cursor as { code?: unknown }).code) === "23505") return true;
    cursor = (cursor as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * Import one artifact document (validated first, see
 * `prepareScaleArtifactImport`). `db` is a drizzle database or transaction.
 */
export async function importScaleArtifact(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  input: unknown,
  opts: ScaleArtifactImportOptions,
): Promise<ScaleArtifactImportResult> {
  const plan = prepareScaleArtifactImport(input, opts);
  const { artifact, digest } = plan;
  const result = (outcome: ScaleArtifactImportResult["outcome"]): ScaleArtifactImportResult => ({
    outcome,
    artifactId: artifact.artifactId,
    key: artifact.key,
    version: artifact.version,
    digest,
    scope: artifact.scope,
  });

  const compareExisting = async (): Promise<ScaleArtifactImportResult | null> => {
    const [existing] = await db
      .select({
        artifactId: measurementScaleArtifacts.artifactId,
        digest: measurementScaleArtifacts.digest,
      })
      .from(measurementScaleArtifacts)
      .where(
        and(
          eq(measurementScaleArtifacts.artifactKey, artifact.key),
          eq(measurementScaleArtifacts.version, artifact.version),
        ),
      )
      .limit(1);
    if (!existing) return null;
    if (existing.digest === digest && existing.artifactId === artifact.artifactId) return result("unchanged");
    throw new ScaleArtifactImportError(
      `REFUSING: scale artifact ${artifact.key}@${artifact.version} already exists with different content ` +
        `(stored ${existing.digest}, this document ${digest}) — an artifact version is immutable; publish a new version`,
      ["version_exists_with_different_content"],
    );
  };

  const known = await compareExisting();
  if (known) return known;
  try {
    // Its own (sub)transaction: on a caller's transaction this is a savepoint,
    // so a refused insert leaves that transaction usable for the re-read.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await db.transaction(async (tx: any) => {
      await tx.insert(measurementScaleArtifacts).values(storedRow(plan));
    });
  } catch (err) {
    if (!isUniqueViolation(err)) throw err;
    // A concurrent import of this version won, or the artifact id / digest is
    // already taken by another version.
    const raced = await compareExisting();
    if (raced) return raced;
    throw new ScaleArtifactImportError(
      `REFUSING: scale artifact ${artifact.key}@${artifact.version}: its artifactId ${artifact.artifactId} or digest ` +
        `is already recorded for another version — every version needs its own artifactId`,
      ["artifact_id_or_digest_taken"],
    );
  }
  return result("imported");
}
