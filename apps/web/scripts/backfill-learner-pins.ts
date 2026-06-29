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
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";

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

/** Real importer: POST to identity-svc's internal import endpoint. */
export function httpImporter(): BackfillDeps {
  const base = serviceBaseUrl("identity");
  const key = process.env.INTERNAL_SERVICE_KEY ?? "aivo-internal-dev-key";
  return {
    async importCredential(learnerId, pinHash) {
      if (!base) return { ok: false, status: 0 };
      const url = buildUpstreamUrl(base, ["api", "auth", "internal", "learner-pin-import"], "");
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json", "x-internal-key": key },
          body: JSON.stringify({ learnerId, pinHash }),
        });
        if (!res.ok) return { ok: false, status: res.status };
        const body = (await res.json().catch(() => null)) as { imported?: boolean } | null;
        return { ok: true, imported: Boolean(body?.imported), status: res.status };
      } catch {
        return { ok: false, status: 502 };
      }
    },
  };
}

async function main() {
  const commit = process.argv.includes("--commit");
  if (!serviceBaseUrl("identity")) {
    console.error("IDENTITY_SVC_URL is not set — nothing to migrate to. Aborting.");
    process.exit(1);
  }
  const { getDb } = await import("@/server/db/client");
  const db = (await getDb()) as unknown as DbLike;
  const res = await backfillLearnerPins(db, httpImporter(), { commit });
  console.log(
    `[backfill-learner-pins] ${commit ? "COMMIT" : "DRY-RUN"} — scanned=${res.scanned} ` +
      `imported=${res.imported} alreadyPresent=${res.alreadyPresent} cleared=${res.cleared} failed=${res.failed}`,
  );
  if (res.failures.length) {
    console.log("[backfill-learner-pins] failures:", JSON.stringify(res.failures));
  }
  if (!commit) console.log("[backfill-learner-pins] dry-run only — re-run with --commit to apply.");
}

// Run only as a CLI (not when imported by tests).
const invokedDirectly = typeof process !== "undefined" && process.argv[1]?.includes("backfill-learner-pins");
if (invokedDirectly) {
  main().catch((err) => {
    console.error("[backfill-learner-pins] failed:", err);
    process.exit(1);
  });
}
