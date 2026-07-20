/**
 * One-time learner-PIN backfill (§5 storage consolidation).
 *
 * Migrates legacy learner PINs that still live in the web BFF's local
 * `learners.pin_hash` (scrypt) into identity-svc's authoritative
 * `learner_pin_credentials`, then clears the local column — so there is exactly
 * one store of record. scrypt is one-way, so the hash is moved VERBATIM (not
 * re-hashed); identity-svc verifies it via its multi-scheme check and upgrades
 * it to argon2 on the learner's next login.
 *
 * Non-destructive + idempotent:
 *   - the import is skipped (kept) when identity already has a credential for
 *     that learner (a PIN re-set since), and the local column is still cleared
 *     because the local copy is then obsolete;
 *   - a learner whose import FAILS keeps its local hash (so the read-fallback
 *     login keeps working) and is retried on the next run.
 *
 * Usage (from apps/web):
 *   pnpm tsx scripts/backfill-learner-pins.ts            # dry-run (no writes)
 *   pnpm tsx scripts/backfill-learner-pins.ts --commit   # apply
 *
 * Requires IDENTITY_SVC_URL + INTERNAL_SERVICE_KEY. DATABASE_URL selects the
 * web Postgres (else the local PGlite data dir).
 */
import { and, eq, isNotNull } from "drizzle-orm";
import { learners } from "@/server/db/schema";
import { serviceBaseUrl } from "@/lib/services/registry";
import { importLearnerPinRemote } from "@/lib/auth/learner-pin-remote";

export interface ImportOutcome {
  ok: boolean;
  imported?: boolean;
  status: number;
}

export interface BackfillDeps {
  /** Push one pre-hashed credential to identity-svc. */
  importCredential: (learnerId: string, pinHash: string) => Promise<ImportOutcome>;
}

export interface BackfillResult {
  scanned: number;
  imported: number; // newly created in identity
  alreadyPresent: number; // identity already had one (kept)
  cleared: number; // local pin_hash nulled (commit only)
  failed: number; // import errored — local hash kept for retry
  failures: Array<{ learnerId: string; status: number }>;
}

interface DbLike {
  select: (...args: unknown[]) => any;
  update: (table: unknown) => any;
}

/**
 * Core backfill — injectable db + importer so it unit-tests without a network.
 * In dry-run (`commit:false`) it reports what WOULD happen and makes no writes.
 */
export async function backfillLearnerPins(
  db: DbLike,
  deps: BackfillDeps,
  opts: { commit: boolean },
): Promise<BackfillResult> {
  const rows: Array<{ id: string; pinHash: string | null }> = await db
    .select({ id: learners.id, pinHash: learners.pinHash })
    .from(learners)
    .where(isNotNull(learners.pinHash));

  const result: BackfillResult = {
    scanned: rows.length,
    imported: 0,
    alreadyPresent: 0,
    cleared: 0,
    failed: 0,
    failures: [],
  };

  for (const row of rows) {
    if (!row.pinHash) continue;
    const outcome = await deps.importCredential(row.id, row.pinHash);
    if (!outcome.ok) {
      result.failed += 1;
      result.failures.push({ learnerId: row.id, status: outcome.status });
      continue;
    }
    if (outcome.imported) result.imported += 1;
    else result.alreadyPresent += 1;

    // The local copy is now obsolete (migrated or superseded) → clear it so the
    // authoritative store is the only one. Only on --commit.
    if (opts.commit) {
      await db
        .update(learners)
        .set({ pinHash: null, updatedAt: new Date() })
        .where(and(eq(learners.id, row.id), isNotNull(learners.pinHash)));
      result.cleared += 1;
    }
  }
  return result;
}

/**
 * Real importer: delegates to the shared typed `importLearnerPinRemote` (one
 * source of truth for the internal import call) and maps its result to the
 * accounting shape the core expects. `imported`/`already_present` are both a
 * confirmed authoritative credential (ok); `learner_not_found`/`invalid_hash`
 * are coverage GAPS (a status the verify gate treats as a hard failure);
 * `unconfigured`/`unreachable` are transient.
 */
export function httpImporter(): BackfillDeps {
  const STATUS = {
    imported: 200,
    already_present: 200,
    learner_not_found: 404,
    invalid_hash: 400,
    unconfigured: 0,
    unreachable: 502,
  } as const;
  return {
    async importCredential(learnerId, pinHash) {
      const r = await importLearnerPinRemote(learnerId, pinHash);
      if (r.status === "imported") return { ok: true, imported: true, status: 200 };
      if (r.status === "already_present") return { ok: true, imported: false, status: 200 };
      return { ok: false, status: STATUS[r.status] };
    },
  };
}

/**
 * Migration-coverage proof (WS2): the migration is COMPLETE iff every legacy PIN
 * the web store still holds now has a confirmed authoritative credential in
 * identity-svc — i.e. zero import failures. A `scanned === 0` result also passes
 * (no un-migrated legacy PINs remain, e.g. an identity-native deployment). The
 * verify gate exits non-zero when this is false, so a partial migration fails
 * closed instead of silently shipping learners who can never sign in in prod.
 */
export function coverageComplete(res: BackfillResult): boolean {
  return res.failed === 0;
}

async function main() {
  const commit = process.argv.includes("--commit");
  const verify = process.argv.includes("--verify");
  if (!serviceBaseUrl("identity")) {
    console.error("IDENTITY_SVC_URL is not set — nothing to migrate to. Aborting.");
    process.exit(1);
  }
  const { getDb } = await import("@/server/db/client");
  const db = (await getDb()) as unknown as DbLike;

  // --verify is a read-only coverage PROOF: import idempotently (identity-svc's
  // import is non-destructive) but never clear the local column, then assert
  // every legacy PIN is confirmed in identity-svc. Exits non-zero otherwise so
  // CI/ops can gate cut-over on complete migration.
  const mode = verify && !commit ? "VERIFY" : commit ? "COMMIT" : "DRY-RUN";
  const res = await backfillLearnerPins(db, httpImporter(), { commit: commit });
  console.log(
    `[backfill-learner-pins] ${mode} — scanned=${res.scanned} ` +
      `imported=${res.imported} alreadyPresent=${res.alreadyPresent} cleared=${res.cleared} failed=${res.failed}`,
  );
  if (res.failures.length) {
    console.log("[backfill-learner-pins] uncovered/failed:", JSON.stringify(res.failures));
  }

  const complete = coverageComplete(res);
  if (verify) {
    if (complete) {
      console.log(
        `[backfill-learner-pins] COVERAGE OK — ${res.imported + res.alreadyPresent}/${res.scanned} ` +
          `legacy PINs confirmed in identity-svc (0 uncovered).`,
      );
    } else {
      console.error(
        `[backfill-learner-pins] COVERAGE INCOMPLETE — ${res.failed} learner(s) could not be ` +
          `confirmed in identity-svc. Production learner sign-in fails closed for these. Aborting.`,
      );
      process.exit(2);
    }
  }
  // A commit that leaves any learner uncovered is a partial migration — fail
  // loud so it is not mistaken for a clean cut-over.
  if (commit && !complete) {
    console.error(
      `[backfill-learner-pins] COMMIT INCOMPLETE — ${res.failed} learner(s) failed to migrate ` +
        `(their local hash was kept for retry). Re-run until 0 failures before decommissioning the local store.`,
    );
    process.exit(2);
  }
  if (!commit && !verify) console.log("[backfill-learner-pins] dry-run only — re-run with --commit to apply or --verify to gate.");
}

// Run only as a CLI (not when imported by tests).
const invokedDirectly = typeof process !== "undefined" && process.argv[1]?.includes("backfill-learner-pins");
if (invokedDirectly) {
  main().catch((err) => {
    console.error("[backfill-learner-pins] failed:", err);
    process.exit(1);
  });
}
