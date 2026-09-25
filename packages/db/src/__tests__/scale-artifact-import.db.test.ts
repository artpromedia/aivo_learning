/**
 * The calibration (scale) artifact importer (scripts/import-scale-artifact.ts
 * + scripts/lib/scale-artifact-import.ts; migration 0298, contract §5.8).
 *
 * Pinned guarantees:
 *   - validation happens BEFORE any database access, with @aivo/scoring
 *     `validateScaleArtifact`: `--production` refuses a `test_only` artifact
 *     and a digest that does not match the recomputed one is refused — the
 *     CLI exits 1 without ever connecting;
 *   - an import stores the canonical document (every digest-covered field)
 *     and its projections, and a loader can recompute the digest from the
 *     stored row alone;
 *   - the instants (validity window, approval time) are stored exactly as the
 *     document states them, sub-millisecond digits included;
 *   - re-importing the identical document is a no-op (`unchanged`, one row);
 *   - changed content under an existing key@version is refused (the stored
 *     row is untouched) — a new version is required; so is reusing an
 *     artifactId for another version.
 *
 * The database cases run inside transactions that are rolled back: the table
 * is immutable (DELETE is refused), so nothing is ever left behind. Uses the
 * TEST-ONLY scoring fixture, re-keyed per run, validated at a fixed instant
 * inside its validity window.
 *
 * Needs a MIGRATED database for the database cases: AIVO_TEST_DATABASE_URL
 * first, then DATABASE_URL; they skip with neither on ordinary runs and FAIL
 * under AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
import { createHash, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { computeScaleArtifactDigest, validateScaleArtifact } from "@aivo/scoring";
import { createDb } from "../index.js";
import { measurementScaleArtifacts } from "../schema/measurement-scale-artifacts.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the scale-artifact importer suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO_ROOT = path.resolve(DB_ROOT, "..", "..");

/**
 * The importer library lives beside its CLI in scripts/lib (outside this
 * package's `rootDir: src`, so it is loaded at run time, not compiled in).
 */
interface ImportOptions {
  production: boolean;
  now?: Date;
}
interface ImporterLib {
  prepareScaleArtifactImport(input: unknown, opts: ImportOptions): { digest: string; row: Record<string, unknown> };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  importScaleArtifact(db: any, input: unknown, opts: ImportOptions): Promise<Record<string, unknown>>;
  ScaleArtifactImportError: new (...args: never[]) => Error & { reasons: readonly string[] };
}
const lib = (await import(pathToFileURL(path.join(DB_ROOT, "scripts/lib/scale-artifact-import.ts")).href)) as ImporterLib;
const { ScaleArtifactImportError, importScaleArtifact, prepareScaleArtifactImport } = lib;
const FIXTURE = path.join(REPO_ROOT, "packages/scoring/src/__tests__/fixtures/math-grade-equivalent.test-only.json");
/** Inside the fixture's validity window (2026-01-01 … 2027-01-01). */
const NOW = new Date("2026-06-01T00:00:00Z");
const sha256Hex = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

type Artifact = Record<string, any>;

/** The test-only fixture under a fresh key / artifactId, re-digested (a valid artifact). */
function freshArtifact(edit: (a: Artifact) => void = () => {}): Artifact {
  const a = JSON.parse(fs.readFileSync(FIXTURE, "utf8")) as Artifact;
  const suffix = randomUUID().slice(0, 8);
  a.key = `${a.key}-${suffix}`;
  a.artifactId = `${a.artifactId}_${suffix}`;
  edit(a);
  a.digest = computeScaleArtifactDigest(a, sha256Hex);
  return a;
}

function writeArtifact(a: Artifact): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "scale-artifact-"));
  const file = path.join(dir, "artifact.test-only.json");
  fs.writeFileSync(file, JSON.stringify(a));
  return file;
}

function runCli(args: string[]) {
  // Nothing listens on port 1: a CLI that reached the database would fail with a connection error instead.
  return spawnSync(path.join(DB_ROOT, "node_modules/.bin/tsx"), ["scripts/import-scale-artifact.ts", ...args], {
    cwd: DB_ROOT,
    env: { ...process.env, DATABASE_URL: "postgres://scale-artifact@127.0.0.1:1/none", NODE_ENV: "test" },
    encoding: "utf8",
    timeout: 120_000,
  });
}

describe("scale-artifact import — validation before any database access", () => {
  it("plans the canonical document and its projections for a valid artifact", () => {
    const a = freshArtifact();
    const plan = prepareScaleArtifactImport(a, { production: false, now: NOW });
    expect(plan.digest).toBe(a.digest);
    expect(plan.row).toMatchObject({
      artifactId: a.artifactId,
      artifactKey: a.key,
      version: a.version,
      digest: a.digest,
      scope: "test_only",
      subjectKey: "math",
      unit: "grade_equivalent",
      resolution: 0.5,
      approvedBy: null,
      approvedAt: null,
      approvalRefs: null,
    });
    expect(plan.row.validityFrom).toEqual(new Date(a.validFrom));
    const document = plan.row.document as Record<string, unknown>;
    for (const excluded of ["digest", "withdrawnAt", "withdrawnReason"]) expect(document).not.toHaveProperty(excluded);
    expect(document.meaning).toBe(a.meaning);
  });

  it("refuses a test_only artifact for production, a digest mismatch and a withdrawn artifact", () => {
    const refused = (input: unknown, production: boolean) => {
      try {
        prepareScaleArtifactImport(input, { production, now: NOW });
      } catch (err) {
        expect(err).toBeInstanceOf(ScaleArtifactImportError);
        return (err as InstanceType<typeof ScaleArtifactImportError>).reasons;
      }
      throw new Error("expected a refusal");
    };
    expect(refused(freshArtifact(), true)).toContain("test_only_in_production");
    expect(refused({ ...freshArtifact(), meaning: "edited after digesting" }, false)).toContain("digest_mismatch");
    expect(refused(freshArtifact((a) => {
      a.withdrawnAt = "2026-05-01T00:00:00Z";
      a.withdrawnReason = "superseded";
    }), false)).toContain("withdrawn");
  });

  it("the CLI refuses --production for a test_only artifact, and a digest mismatch, without connecting", () => {
    const production = runCli([writeArtifact(freshArtifact()), "--production"]);
    expect(production.status, production.stderr).toBe(1);
    expect(production.stderr).toMatch(/refusing to import scale artifact .*test_only_in_production.*\(nothing was written\)/);
    const tampered = runCli([writeArtifact({ ...freshArtifact(), resolution: 0.25 })]);
    expect(tampered.status, tampered.stderr).toBe(1);
    expect(tampered.stderr).toMatch(/digest_mismatch/);
    for (const res of [production, tampered]) expect(res.stderr).not.toMatch(/ECONNREFUSED|connect/i);
    const bad = runCli(["--dry-run"]);
    expect(bad.status).toBe(2);
  }, 240_000);
});

describe.runIf(!!url)("scale-artifact import (live Postgres)", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let db: any;
  const ROLLBACK = new Error("rollback (test)");
  /** A transaction that is always rolled back: the immutable table keeps no test rows. */
  async function rolledBack(fn: (tx: any) => Promise<void>): Promise<void> {
    try {
      await db.transaction(async (tx: any) => {
        await fn(tx);
        throw ROLLBACK;
      });
    } catch (err) {
      if (err !== ROLLBACK) throw err;
    }
  }

  beforeAll(() => {
    db = createDb(url!, { max: 2 });
  });

  afterAll(async () => {
    await db?.$client?.end?.({ timeout: 2 });
  });

  it("imports the document and projections; a loader recomputes the digest from the stored row", async () => {
    await rolledBack(async (tx) => {
      const a = freshArtifact();
      const r = await importScaleArtifact(tx, a, { production: false, now: NOW });
      expect(r).toEqual({ outcome: "imported", artifactId: a.artifactId, key: a.key, version: a.version, digest: a.digest, scope: "test_only" });
      const [row] = await tx.select().from(measurementScaleArtifacts).where(eq(measurementScaleArtifacts.artifactKey, a.key));
      expect(row).toMatchObject({ artifactId: a.artifactId, version: a.version, digest: a.digest, scope: "test_only", withdrawnAt: null });
      // What a loader does: rebuild the artifact from the row and re-validate (digest recomputed, never trusted).
      const reloaded = { ...row.document, digest: row.digest, withdrawnAt: null, withdrawnReason: null };
      const validation = validateScaleArtifact(reloaded, { now: NOW, production: false, sha256Hex });
      expect(validation.ok, JSON.stringify(validation)).toBe(true);
    });
  });

  it("stores the instants exactly as the document states them, to the microsecond", async () => {
    await rolledBack(async (tx) => {
      // Sub-millisecond digits and an offset: a JS Date would round them away
      // and the row would disagree with its document (the 0298 CHECK refuses that).
      const a = freshArtifact((x) => {
        x.validFrom = "2026-01-01T00:00:00.123456Z";
        x.validTo = "2026-12-31T23:59:59.999999+02:00";
        x.approval = { approvedBy: "Psychometrics Lead", approvedAt: "2026-05-01T12:00:00.000001Z", approvalRefs: ["STUDY-1"] };
      });
      expect((await importScaleArtifact(tx, a, { production: false, now: NOW })).outcome).toBe("imported");
      const [exact] = await tx.execute(sql`
        SELECT validity_from = ${a.validFrom}::timestamptz
           AND validity_to = ${a.validTo}::timestamptz
           AND approved_at = ${a.approval.approvedAt}::timestamptz AS ok
          FROM measurement_scale_artifacts WHERE artifact_key = ${a.key}`);
      expect(exact.ok).toBe(true);
    });
  });

  it("re-importing the identical document is a no-op", async () => {
    await rolledBack(async (tx) => {
      const a = freshArtifact();
      expect((await importScaleArtifact(tx, a, { production: false, now: NOW })).outcome).toBe("imported");
      expect((await importScaleArtifact(tx, JSON.parse(JSON.stringify(a)), { production: false, now: NOW })).outcome).toBe("unchanged");
      const rows = await tx.select().from(measurementScaleArtifacts).where(eq(measurementScaleArtifacts.artifactKey, a.key));
      expect(rows).toHaveLength(1);
    });
  });

  it("refuses changed content under an existing version, and an artifactId reused by another version", async () => {
    await rolledBack(async (tx) => {
      const a = freshArtifact();
      await importScaleArtifact(tx, a, { production: false, now: NOW });
      // Same key@version, validly re-digested, different content.
      const changed: Artifact = { ...a, meaning: `${a.meaning} (revised)` };
      changed.digest = computeScaleArtifactDigest(changed, sha256Hex);
      await expect(importScaleArtifact(tx, changed, { production: false, now: NOW })).rejects.toThrow(
        /already exists with different content .* publish a new version/,
      );
      const [row] = await tx.select().from(measurementScaleArtifacts).where(eq(measurementScaleArtifacts.artifactKey, a.key));
      expect(row.digest).toBe(a.digest);
      expect((row.document as Record<string, unknown>).meaning).toBe(a.meaning);

      // A new version that reuses the artifactId: every version needs its own id.
      const reused: Artifact = { ...a, version: "0.2.0-test" };
      reused.digest = computeScaleArtifactDigest(reused, sha256Hex);
      await expect(importScaleArtifact(tx, reused, { production: false, now: NOW })).rejects.toThrow(
        /artifactId .* is already recorded for another version/,
      );
      // A new version with its own id imports.
      const next: Artifact = { ...a, version: "0.2.0-test", artifactId: `${a.artifactId}_v2` };
      next.digest = computeScaleArtifactDigest(next, sha256Hex);
      expect((await importScaleArtifact(tx, next, { production: false, now: NOW })).outcome).toBe("imported");
    });
  });
});
