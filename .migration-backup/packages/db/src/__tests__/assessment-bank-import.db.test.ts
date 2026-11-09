/**
 * Both assessment-bank importers against REAL Postgres (migration 0297,
 * implementation contract §9 P01a-6).
 *
 * Pinned guarantees, for packages/db/scripts/import-assessment-bank.ts AND
 * scripts/import-assessment-bank.mjs:
 *   - reviewed Speech / SEL content is imported WITH its measure, response
 *     modes, content language and rubric; an item that carries none of them
 *     stores NULL (not recorded), never a claimed default;
 *   - the stored content hash covers those fields, so re-importing the same
 *     file is a no-op and changing any of them under a frozen version is
 *     refused (nothing written).
 * The pure refusals (relabelled Speech, what the tables cannot hold) are
 * pinned by scripts/__tests__/assessment-bank-import-guard.test.mjs.
 *
 * Each run imports under its own throwaway bank id (never baseline-core, so
 * nothing here can be served) and deletes its versions afterwards: a leftover
 * non-academic item would (rightly) make the 0297 rollback refuse.
 *
 * Needs a MIGRATED database: AIVO_TEST_DATABASE_URL first, then DATABASE_URL.
 * Skips with neither on ordinary runs; under AIVO_REQUIRE_DB_CERTIFICATION=1
 * a missing database FAILS instead of skipping. The importers need
 * packages/db/node_modules/.bin/tsx and a built packages/db/dist.
 */
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres, { type Sql } from "postgres";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the bank importer suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO_ROOT = path.resolve(DB_ROOT, "..", "..");
const TSX = path.join(DB_ROOT, "node_modules/.bin/tsx");

interface BankJson {
  bankId: string;
  version: string;
  reviewedBy: string;
  reviewedAt: string;
  calibration?: Record<string, unknown>;
  items: Array<Record<string, any>>;
}

const V2 = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, "packages/item-bank/data/assessment-bank-v2.json"), "utf8"),
) as BankJson & { contentReview?: unknown };

const speechTask = () => ({
  itemKey: "speech-3-listen-01",
  subject: "speech",
  skillId: "speech.receptive.3",
  gradeBand: "3",
  measure: "communication_measure",
  response_modes: ["touch", "aac"],
  content_language: "es-MX",
  prompt: "Escucha y elige el dibujo que muestra la palabra.",
  choices: [
    { id: "a", label: "perro" },
    { id: "b", label: "gato" },
    { id: "c", label: "pez" },
    { id: "d", label: "pájaro" },
  ],
  answerKey: "b",
  rubric: { criteria: [{ id: "receptive_match", description: "Selects the named picture", weight: 1 }] },
  irt: { a: 1, b: 0, c: 0.25 },
  review: { status: "approved", reviewedBy: "Test Reviewer" },
});

function testBank(bankId: string): BankJson {
  const pick = (subject: string) => V2.items.find((i) => i.subject === subject)!;
  const sel = pick("sel");
  return {
    bankId,
    version: "v0.1.0-import-test",
    reviewedBy: V2.reviewedBy,
    reviewedAt: V2.reviewedAt,
    calibration: V2.calibration,
    items: [
      pick("math"),
      pick("reading"),
      speechTask(),
      { ...sel, itemKey: "sel-task-import-test", measure: "sel_task", response_modes: ["touch"], content_language: "en" },
    ],
  };
}

function writeBank(bank: BankJson): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bank-import-db-"));
  const file = path.join(dir, `${bank.bankId}.json`);
  fs.writeFileSync(file, JSON.stringify(bank));
  return file;
}

// The tsx importer leaves its pool to close on the idle timeout (createDb:
// PG_POOL_IDLE_TIMEOUT_SEC, default 30 s); a 1 s timeout keeps each run short.
const importerEnv = () => ({ ...process.env, DATABASE_URL: url, PG_POOL_IDLE_TIMEOUT_SEC: "1" });
const IMPORTERS = [
  {
    name: "packages/db importer (tsx)",
    run: (file: string) =>
      spawnSync(TSX, ["scripts/import-assessment-bank.ts", file], { cwd: DB_ROOT, env: importerEnv(), encoding: "utf8", timeout: 120_000 }),
  },
  {
    name: "root importer (node)",
    run: (file: string) =>
      spawnSync(process.execPath, ["scripts/import-assessment-bank.mjs", file], { cwd: REPO_ROOT, env: importerEnv(), encoding: "utf8", timeout: 120_000 }),
  },
] as const;

describe.runIf(!!url)("assessment-bank importers persist the migration-0297 columns (live Postgres)", () => {
  let sql: Sql;
  const bankIds: string[] = [];

  beforeAll(() => {
    expect(fs.existsSync(TSX), `${TSX} is missing: run pnpm install`).toBe(true);
    expect(fs.existsSync(path.join(DB_ROOT, "dist/index.js")), "build @aivo/db first").toBe(true);
    sql = postgres(url!, { max: 1, onnotice: () => {} });
  });

  afterAll(async () => {
    if (bankIds.length > 0) {
      // Items cascade (assessment_bank_items_version_fk ON DELETE CASCADE).
      await sql`DELETE FROM assessment_bank_versions WHERE bank_id = ANY(${bankIds})`;
    }
    await sql?.end({ timeout: 2 });
  });

  for (const importer of IMPORTERS) {
    it(`${importer.name}: imports the columns, re-imports as a no-op, refuses a changed rubric under the frozen version`, async () => {
      const bankId = `import-test-${randomUUID().slice(0, 8)}`;
      bankIds.push(bankId);
      const bank = testBank(bankId);
      const file = writeBank(bank);

      const first = importer.run(file);
      expect(first.status, `${first.stdout}\n${first.stderr}`).toBe(0);
      expect(first.stdout).toMatch(new RegExp(`Imported and froze ${bankId}@v0\\.1\\.0-import-test`));

      const rows = await sql`
        SELECT i.item_key, i.subject, i.measure, i.response_modes, i.content_language, i.rubric, v.frozen, v.content_hash
          FROM assessment_bank_items i JOIN assessment_bank_versions v ON v.id = i.bank_version_id
         WHERE v.bank_id = ${bankId}
         ORDER BY i.item_key`;
      const byKey = Object.fromEntries(rows.map((r) => [r.item_key, r]));
      expect(Object.keys(byKey).sort()).toEqual(bank.items.map((i) => i.itemKey).sort());
      expect(byKey["speech-3-listen-01"]).toMatchObject({
        subject: "speech",
        measure: "communication_measure",
        response_modes: ["touch", "aac"],
        content_language: "es-MX",
        rubric: speechTask().rubric,
        frozen: true,
      });
      expect(byKey["sel-task-import-test"]).toMatchObject({ measure: "sel_task", response_modes: ["touch"], content_language: "en", rubric: null });
      for (const v2Item of bank.items.slice(0, 2)) {
        expect(byKey[v2Item.itemKey], v2Item.itemKey).toMatchObject({ measure: null, response_modes: null, content_language: null, rubric: null });
      }
      const storedHash = rows[0].content_hash;

      const again = importer.run(file);
      expect(again.status, `${again.stdout}\n${again.stderr}`).toBe(0);
      expect(again.stdout).toMatch(/already frozen and identical/);

      // A changed rubric (a 0297 field) under the frozen version is a content change: refused, nothing written.
      const rubricEdit = { criteria: [{ id: "x", description: "y", weight: 1 }] };
      const edited = {
        ...bank,
        items: bank.items.map((i) => (i.itemKey === "speech-3-listen-01" ? { ...i, rubric: rubricEdit } : i)),
      };
      const refused = importer.run(writeBank(edited));
      expect(refused.status, `${refused.stdout}\n${refused.stderr}`).not.toBe(0);
      expect(`${refused.stdout}\n${refused.stderr}`).toMatch(/frozen with a different content hash/i);
      const [after] = await sql`SELECT content_hash FROM assessment_bank_versions WHERE bank_id = ${bankId}`;
      expect(after.content_hash).toBe(storedHash);
      const [{ rubric }] = await sql`
        SELECT i.rubric FROM assessment_bank_items i JOIN assessment_bank_versions v ON v.id = i.bank_version_id
         WHERE v.bank_id = ${bankId} AND i.item_key = 'speech-3-listen-01'`;
      expect(rubric).toEqual(speechTask().rubric);
    }, 240_000);
  }
});
