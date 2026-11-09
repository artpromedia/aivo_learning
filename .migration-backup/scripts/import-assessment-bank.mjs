#!/usr/bin/env node
/**
 * Import a curriculum-reviewed assessment bank into the DB and FREEZE the
 * version (immutable). Re-running against an already-frozen version is a no-op
 * unless the content hash matches (idempotent); a hash mismatch on a frozen
 * version is a hard error — frozen bank versions never change. Reviewed
 * Speech / SEL content is imported with its `measure`, `response_modes`,
 * `content_language` and `rubric` (migration 0297); an item the tables cannot
 * hold faithfully — or an academic item relabelled as Speech — is refused
 * before any write (packages/db/scripts/lib/assessment-bank-import-guard.mjs).
 *
 * Usage:
 *   DATABASE_URL=... node scripts/import-assessment-bank.mjs \
 *     packages/item-bank/data/assessment-bank-v1.json
 */
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  assertImportableBank,
  discoveryColumns,
  discoveryHashMaterial,
} from "../packages/db/scripts/lib/assessment-bank-import-guard.mjs";

// Resolve @aivo/db (its compiled ESM entry) and the drizzle-orm operators
// through the packages/db workspace rather than a workspace-root dependency.
// Keeping these out of the root manifest is deliberate: a root dependency on
// @aivo/db drags its `prepare` (tsc) build into every filtered Docker install
// (e.g. apps/help-center), which has no reason to compile the db package.
// Same pattern as scripts/ops/provision-review-accounts.mts.
const repoRoot = path.resolve(fileURLToPath(import.meta.url), "..", "..");
const dbRoot = path.join(repoRoot, "packages", "db");
const dbDist = path.join(dbRoot, "dist", "index.js");
if (!existsSync(dbDist)) {
  console.error(
    `@aivo/db is not built (${path.relative(repoRoot, dbDist)} missing). ` +
      `Run \`pnpm --filter @aivo/db build\` first.`,
  );
  process.exit(2);
}
const requireFromDb = createRequire(path.join(dbRoot, "package.json"));
const { createDb, assessmentBankVersions, assessmentBankItems } = await import(pathToFileURL(dbDist).href);
const { and, eq } = requireFromDb("drizzle-orm");

function contentHashOf(bank) {
  // Hash the psychometrics + keys + choices, sorted by itemKey — pins the
  // exact bank contents independent of authoring order.
  const items = [...bank.items]
    .sort((a, b) => a.itemKey.localeCompare(b.itemKey))
    .map((i) => ({
      itemKey: i.itemKey,
      subject: i.subject,
      skillId: i.skillId,
      prompt: i.prompt,
      choices: i.choices,
      answerKey: i.answerKey,
      irt: i.irt,
      // Only the 0297 fields the item carries: v1 / v2 hash exactly as before.
      ...discoveryHashMaterial(i),
    }));
  const material = JSON.stringify({ bankId: bank.bankId, version: bank.version, items });
  return "sha256:" + createHash("sha256").update(material).digest("hex");
}

async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("usage: import-assessment-bank.mjs <bank.json>");
    process.exit(2);
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is required");
    process.exit(2);
  }
  const bank = JSON.parse(readFileSync(file, "utf8"));
  // Fail before connecting: nothing is written for a bank the tables cannot hold faithfully.
  assertImportableBank(bank);
  const hash = contentHashOf(bank);
  const db = createDb(url);

  const [existing] = await db
    .select()
    .from(assessmentBankVersions)
    .where(and(eq(assessmentBankVersions.bankId, bank.bankId), eq(assessmentBankVersions.version, bank.version)))
    .limit(1);

  if (existing) {
    if (existing.frozen) {
      if (existing.contentHash !== hash) {
        console.error(
          `REFUSING: ${bank.bankId}@${bank.version} is FROZEN with a different content hash. ` +
            `Frozen bank versions are immutable — publish a new version instead.`,
        );
        process.exit(1);
      }
      console.log(`${bank.bankId}@${bank.version} already frozen and identical — no-op.`);
      process.exit(0);
    }
    // Un-frozen existing version: replace items, then freeze.
    await db.delete(assessmentBankItems).where(eq(assessmentBankItems.bankVersionId, existing.id));
    await insertItems(db, existing.id, bank);
    await freeze(db, existing.id, hash);
    console.log(`Re-imported and froze ${bank.bankId}@${bank.version} (${bank.items.length} items).`);
    process.exit(0);
  }

  const [version] = await db
    .insert(assessmentBankVersions)
    .values({
      bankId: bank.bankId,
      version: bank.version,
      contentHash: hash,
      reviewedBy: bank.reviewedBy,
      reviewedAt: new Date(bank.reviewedAt),
      notes: bank.notes ?? null,
      frozen: false,
    })
    .returning();
  await insertItems(db, version.id, bank);
  await freeze(db, version.id, hash);
  console.log(
    `Imported and froze ${bank.bankId}@${bank.version}: ${bank.items.length} authored items, hash ${hash}.`,
  );
  process.exit(0);
}

async function insertItems(db, bankVersionId, bank) {
  const calib = bank.calibration ?? {};
  for (const it of bank.items) {
    await db.insert(assessmentBankItems).values({
      bankVersionId,
      itemKey: it.itemKey,
      subject: it.subject,
      skillId: it.skillId,
      gradeBand: it.gradeBand ?? null,
      standardCode: it.standardCode ?? null,
      surface: it.surface ?? "multiple_choice",
      prompt: it.prompt,
      choices: it.choices,
      answerKey: it.answerKey,
      hints: it.hints ?? [],
      modalities: it.modalities ?? [],
      lightReading: Boolean(it.lightReading),
      irtA: it.irt.a,
      irtB: it.irt.b,
      irtC: it.irt.c ?? 0,
      calibrationMethod: calib.method ?? "authored",
      calibrationSampleSize: it.calibrationSampleSize ?? 0,
      calibrationRunId: calib.runId ?? null,
      calibratedAt: calib.calibratedAt ? new Date(calib.calibratedAt) : null,
      ...discoveryColumns(it),
    });
  }
}

async function freeze(db, bankVersionId, hash) {
  await db
    .update(assessmentBankVersions)
    .set({ frozen: true, frozenAt: new Date(), contentHash: hash })
    .where(eq(assessmentBankVersions.id, bankVersionId));
}

main().catch((err) => {
  console.error("import failed:", err);
  process.exit(1);
});
