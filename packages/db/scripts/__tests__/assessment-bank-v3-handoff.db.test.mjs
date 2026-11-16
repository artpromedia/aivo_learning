/**
 * The v3 review-handoff import against REAL Postgres (K12-7;
 * docs/assessment/k12-7-v3-review-handoff.md). The pure rules are pinned by
 * assessment-bank-v3-handoff.test.mjs; this file proves what reaches the
 * database, through the real CLI (tsx scripts/import-assessment-bank.ts
 * --v3-handoff) and the real root scripts (pnpm assessment:bank:import[:v2]):
 *
 *   - the tracked handoff (0 accepted) writes NO bank version row;
 *   - a synthetic accepted fixture is imported, frozen and approved, with its
 *     graph skill, bank-table subject and stated IRT parameters;
 *   - an identical re-import is a no-op; different content under a frozen
 *     release id is refused and nothing changes;
 *   - revocation: --withdraw-review takes the frozen version back to
 *     pending_review without touching its content, never inserts, and a new
 *     handoff release imports a new version without the rejected item;
 *   - v1 and v2 (baseline-core) are exactly as before and after: the same
 *     version rows, item rows and content hashes.
 *
 * Needs a MIGRATED database: AIVO_TEST_DATABASE_URL first, then DATABASE_URL.
 * With neither the suite is SKIPPED (stated in the skip reason); under
 * AIVO_REQUIRE_DB_CERTIFICATION=1 a missing database FAILS instead. It writes
 * only under bank id `assessment-bank-v3` with a per-run release id and
 * removes its versions afterwards; it also runs the idempotent v1 / v2 imports,
 * which leave `baseline-core` v1.0.0 / v2.0.0 frozen in that database.
 *
 * Run: DATABASE_URL=postgres://... node --test packages/db/scripts/__tests__/assessment-bank-v3-handoff.db.test.mjs
 * Every reviewer id below is synthetic (the reserved .invalid domain).
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  HANDOFF_BANK_ID,
  buildHandoff,
  buildSeedGraphIndex,
  handoffBankVersion,
  parseHandoffFiles,
} from "../lib/assessment-bank-v3-handoff.mjs";
import { buildCalibrationArtifact } from "../lib/assessment-bank-v3-calibration.mjs";
import { bankV3Files } from "../../../../scripts/curriculum/item-bank-v3.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const dbRoot = path.resolve(here, "../..");
const repoRoot = path.resolve(dbRoot, "../..");
const TSX = path.join(dbRoot, "node_modules/.bin/tsx");
const IMPORTER = path.join(dbRoot, "scripts/import-assessment-bank.ts");
const REAL_HANDOFF_DIR = path.join(repoRoot, "packages/item-bank/data/assessment-bank-v3-review");
const REAL_BANK_DIR = path.join(repoRoot, "packages/item-bank/data/assessment-bank-v3");

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the v3 handoff import suite must execute, not skip",
  );
}
const skip = url ? false : "no database: set DATABASE_URL (or AIVO_TEST_DATABASE_URL) to a migrated PostgreSQL to run the v3 handoff import suite";

/* ------------------------------- fixtures -------------------------------- */

const OWNER = "owner-attested:2026-11-06";
const SPECIALIST = "reviewer-subject-001@fixtures.invalid";
const ADJUDICATOR = "reviewer-assessment-001@fixtures.invalid";
const MATH_SKILL = "ccss.math.1.md.a.1"; // a real seed-graph skill id; the item content is the fixture's own
const CIVICS_SKILL = "aivo.social-studies.4.idea-to-rule";
const RUN = randomBytes(4).toString("hex");
const BASE_SHA = "d4c36e9e94054ec3c614f195da79e800829a0281";
// The bank version (v3.0.0-<release id>) must fit varchar(32), so the per-run ids stay short.
const release = (name) => ({ id: `dbt-${RUN}-${name}`, integrationBaseSha: BASE_SHA });

/** Authored fixture parameters for these tests only — not a calibration of any real item. */
const FIXTURE_IRT = { irt: { a: 1.1, b: -0.6, c: 0.2 }, calibrationMethod: "authored_provisional", calibrationSampleSize: 0 };

const choiceItem = (skillId, subject, gradeBand, statement) => ({
  itemKey: `k12.v3.${skillId}.e${statement}.easier`,
  skillId,
  evidenceStatement: statement,
  difficulty: "easier",
  gradeBand,
  subject,
  provenance: "ai_drafted",
  reviewer: OWNER,
  prompt: `Fixture ${RUN}: a ribbon is ${statement + 4} cubes long and a string is ${statement + 6} cubes long. Which one is longer?`,
  choices: [
    { id: "a", label: "The ribbon" },
    { id: "b", label: "The string" },
    { id: "c", label: "They are the same length" },
    { id: "d", label: "There is no way to tell" },
  ],
  answerKey: "b",
  ...FIXTURE_IRT,
});
const bank = {
  bankId: HANDOFF_BANK_ID,
  version: 3,
  status: "reviewed",
  provenance: "ai_drafted",
  reviewer: OWNER,
  items: [choiceItem(MATH_SKILL, "math", "1", 0), choiceItem(MATH_SKILL, "math", "1", 1), choiceItem(CIVICS_SKILL, "social-studies", "4", 0)],
};
const [MATH_0, MATH_1, CIVICS_0] = bank.items.map((item) => item.itemKey);
const record = (role, reviewerId, decision = "accepted") => ({ role, reviewerId, reviewedAt: "2026-11-15", decision });
const QUORUM = [record("subject_specialist", SPECIALIST), record("assessment_reviewer", ADJUDICATOR)];
const ACCEPT = { importDecision: "accepted", reviews: QUORUM };
const REJECT = { importDecision: "rejected", reviews: [record("subject_specialist", SPECIALIST), record("assessment_reviewer", ADJUDICATOR, "rejected")] };

let graphIndex;
let sql;
const created = new Set();

function handoffDir(releaseBlock, edits) {
  const fresh = buildHandoff({ bank, graphIndex, release: releaseBlock });
  const previous = parseHandoffFiles(fresh.files).handoff;
  for (const [itemKey, fields] of Object.entries(edits)) previous.entries.set(itemKey, { ...previous.entries.get(itemKey), ...fields });
  const { files } = buildHandoff({ bank, graphIndex, release: releaseBlock, previous });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v3-handoff-db-"));
  const bankDir = path.join(dir, "bank");
  const outDir = path.join(dir, "handoff");
  fs.mkdirSync(bankDir);
  fs.mkdirSync(outDir);
  for (const [name, text] of Object.entries(bankV3Files(bank))) fs.writeFileSync(path.join(bankDir, name), text);
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(outDir, name), text);
  created.add(handoffBankVersion(releaseBlock.id));
  return { bankDir, outDir, version: handoffBankVersion(releaseBlock.id) };
}

// The tsx importer leaves its pool to close on the idle timeout (createDb:
// PG_POOL_IDLE_TIMEOUT_SEC, default 30 s); a 1 s timeout keeps each run short.
const importerEnv = () => ({ ...process.env, DATABASE_URL: url, PG_POOL_IDLE_TIMEOUT_SEC: "1" });
const runV3 = (handoff, bankDir, ...flags) =>
  spawnSync(TSX, [IMPORTER, "--v3-handoff", handoff, "--bank", bankDir, ...flags], { cwd: dbRoot, env: importerEnv(), encoding: "utf8", timeout: 240_000 });
const runRootScript = (script) => spawnSync("pnpm", [script], { cwd: repoRoot, env: importerEnv(), encoding: "utf8", timeout: 240_000 });
const output = (run) => `${run.stdout}\n${run.stderr}`;

const versionRow = async (version) =>
  (await sql`SELECT id, bank_id, version, content_hash, review_state, frozen, frozen_at, reviewed_by FROM assessment_bank_versions WHERE bank_id = ${HANDOFF_BANK_ID} AND version = ${version}`)[0];
const itemRows = (version) => sql`
  SELECT i.item_key, i.subject, i.skill_id, i.graph_skill_id, i.grade_band, i.surface, i.prompt, i.choices, i.answer_key,
         i.irt_a, i.irt_b, i.irt_c, i.calibration_method, i.calibration_sample_size, i.measure
    FROM assessment_bank_items i JOIN assessment_bank_versions v ON v.id = i.bank_version_id
   WHERE v.bank_id = ${HANDOFF_BANK_ID} AND v.version = ${version}
   ORDER BY i.item_key`;
/** Every version row and every item row of the database, as one comparable value. */
const snapshot = async (bankId) => ({
  versions: await sql`
    SELECT v.id, v.bank_id, v.version, v.content_hash, v.review_state, v.frozen, v.frozen_at, v.reviewed_by, v.reviewed_at, v.notes,
           (SELECT count(*)::int FROM assessment_bank_items i WHERE i.bank_version_id = v.id) AS items
      FROM assessment_bank_versions v WHERE v.bank_id = ${bankId} ORDER BY v.version`,
  items: (await sql`
    SELECT md5(coalesce(string_agg(to_jsonb(i)::text, '|' ORDER BY i.bank_version_id, i.item_key), '')) AS digest
      FROM assessment_bank_items i JOIN assessment_bank_versions v ON v.id = i.bank_version_id WHERE v.bank_id = ${bankId}`)[0].digest,
});
const v3VersionCount = async () => (await sql`SELECT count(*)::int AS n FROM assessment_bank_versions WHERE bank_id = ${HANDOFF_BANK_ID}`)[0].n;

before(async () => {
  if (skip) return;
  assert.ok(fs.existsSync(TSX), `${TSX} is missing: run \`pnpm install\``);
  const dist = path.join(repoRoot, "packages/skill-graphs/dist/index.js");
  assert.ok(fs.existsSync(dist), `${dist} is missing: build @aivo/skill-graphs first`);
  const graphs = await import(pathToFileURL(dist).href);
  graphIndex = buildSeedGraphIndex(graphs.SEED_GRAPHS, graphs.normalizeCurriculumSkillId);
  const { default: postgres } = await import("postgres");
  sql = postgres(url, { max: 1, onnotice: () => {} });
  const [{ present }] = await sql`SELECT to_regclass('public.assessment_bank_versions') IS NOT NULL AS present`;
  assert.ok(present, "the database is not migrated (no assessment_bank_versions table): run pnpm --filter @aivo/db db:migrate first");
});

after(async () => {
  if (!sql) return;
  if (created.size > 0) {
    // Items cascade (assessment_bank_items_version_fk ON DELETE CASCADE).
    await sql`DELETE FROM assessment_bank_versions WHERE bank_id = ${HANDOFF_BANK_ID} AND version = ANY(${[...created]})`;
  }
  await sql.end({ timeout: 2 });
});

test("v1 and v2 import as before, and a v3 handoff run leaves them untouched", { skip }, async () => {
  const shipped = {
    "v1.0.0": { contentHash: "sha256:1af80d398bd5c141d974abd5161c1ef09f30df407f98eb2e42bb677c7ef1e52c", items: 12 },
    "v2.0.0": { contentHash: "sha256:3e29d98d49f1f03414f16fdaac48ee54c3e510c64b787052c167b6b2b23d94aa", items: 321 },
  };
  for (const script of ["assessment:bank:import", "assessment:bank:import:v2"]) {
    const run = runRootScript(script);
    assert.equal(run.status, 0, `${script}: ${output(run)}`);
    assert.match(run.stdout, /Imported and froze baseline-core@|already frozen and identical - no-op\./, script);
  }
  const beforeV3 = await snapshot("baseline-core");
  for (const [version, expected] of Object.entries(shipped)) {
    const stored = beforeV3.versions.find((v) => v.version === version);
    assert.ok(stored, `baseline-core@${version} is in the database`);
    assert.deepEqual(
      [stored.content_hash, stored.review_state, stored.frozen, stored.items],
      [expected.contentHash, "approved", true, expected.items],
      `baseline-core@${version}`,
    );
  }

  // A full v3 run in between: the tracked handoff (nothing accepted) and an accepted fixture.
  const real = runV3(REAL_HANDOFF_DIR, REAL_BANK_DIR);
  assert.equal(real.status, 0, output(real));
  const fixture = handoffDir(release("una"), { [MATH_0]: ACCEPT });
  const imported = runV3(fixture.outDir, fixture.bankDir);
  assert.equal(imported.status, 0, output(imported));
  assert.ok(await versionRow(fixture.version), "the v3 fixture version exists, under its own bank id");

  for (const script of ["assessment:bank:import", "assessment:bank:import:v2"]) {
    const run = runRootScript(script);
    assert.equal(run.status, 0, `${script}: ${output(run)}`);
    assert.match(run.stdout, /baseline-core@v[12]\.0\.0 already frozen and identical - no-op\./, script);
  }
  assert.deepEqual(await snapshot("baseline-core"), beforeV3, "the same version rows, item rows and hashes");
});

test("the tracked handoff (0 accepted of 18,810) writes no bank version row", { skip }, async () => {
  const versionsBefore = await sql`SELECT id FROM assessment_bank_versions ORDER BY id`;
  const itemsBefore = (await sql`SELECT count(*)::int AS n FROM assessment_bank_items`)[0].n;
  const run = runV3(REAL_HANDOFF_DIR, REAL_BANK_DIR);
  assert.equal(run.status, 0, output(run));
  assert.match(run.stdout, /nothing accepted for import: 0 of 18810 item\(s\) are accepted in handoff release k12-7-2026-11-16 — no bank version was written and no database connection was made\./);
  assert.deepEqual(await sql`SELECT id FROM assessment_bank_versions ORDER BY id`, versionsBefore);
  assert.equal((await sql`SELECT count(*)::int AS n FROM assessment_bank_items`)[0].n, itemsBefore);
  assert.equal((await sql`SELECT count(*)::int AS n FROM assessment_bank_versions WHERE bank_id = ${HANDOFF_BANK_ID} AND version = ${handoffBankVersion("k12-7-2026-11-16")}`)[0].n, 0);
});

test("an accepted fixture is imported, frozen and approved; a re-import is a no-op; changed content under the frozen release is refused", { skip }, async () => {
  const fixture = handoffDir(release("acc"), { [MATH_0]: ACCEPT, [CIVICS_0]: ACCEPT });
  const reportFile = path.join(path.dirname(fixture.outDir), "report.json");
  const first = runV3(fixture.outDir, fixture.bankDir, "--report", reportFile);
  assert.equal(first.status, 0, output(first));
  assert.match(first.stdout, new RegExp(`Imported and froze assessment-bank-v3@${fixture.version.replaceAll(".", "\\.")}: 2 authored items, review_state=approved`));
  const report = JSON.parse(fs.readFileSync(reportFile, "utf8"));

  const row = await versionRow(fixture.version);
  assert.equal(row.frozen, true);
  assert.ok(row.frozen_at instanceof Date);
  assert.equal(row.review_state, "approved");
  assert.equal(row.content_hash, report.derived.contentHash);
  assert.match(row.reviewed_by, /item-level subject_specialist review and assessment_reviewer adjudication on each of 2 item\(s\), 2 reviewer id\(s\)/);

  const rows = await itemRows(fixture.version);
  assert.deepEqual(rows.map((r) => r.item_key), [CIVICS_0, MATH_0].sort(), "only the accepted items; the candidate is absent");
  const math = rows.find((r) => r.item_key === MATH_0);
  assert.deepEqual(
    { ...math },
    {
      item_key: MATH_0, subject: "math", skill_id: MATH_SKILL, graph_skill_id: MATH_SKILL, grade_band: "1", surface: "multiple_choice",
      prompt: bank.items[0].prompt, choices: bank.items[0].choices, answer_key: "b",
      irt_a: 1.1, irt_b: -0.6, irt_c: 0.2, calibration_method: "authored_provisional", calibration_sample_size: 0, measure: null,
    },
  );
  const civics = rows.find((r) => r.item_key === CIVICS_0);
  assert.equal(civics.subject, "social_studies", "the bank tables' spelling of social-studies");
  assert.equal(civics.graph_skill_id, CIVICS_SKILL);

  // Identical re-import: a no-op.
  const again = runV3(fixture.outDir, fixture.bankDir);
  assert.equal(again.status, 0, output(again));
  assert.match(again.stdout, /already frozen and identical - no-op\./);
  assert.deepEqual(await versionRow(fixture.version), row);
  assert.deepEqual(await itemRows(fixture.version), rows);

  // One more acceptance under the SAME release id is different content for a frozen version: refused.
  const widened = handoffDir(release("acc"), { [MATH_0]: ACCEPT, [MATH_1]: ACCEPT, [CIVICS_0]: ACCEPT });
  const refused = runV3(widened.outDir, widened.bankDir);
  assert.notEqual(refused.status, 0, output(refused));
  assert.match(output(refused), /is frozen with a different content hash; publish a new version/);
  assert.deepEqual(await versionRow(fixture.version), row);
  assert.deepEqual(await itemRows(fixture.version), rows);
});

test("revocation: --withdraw-review takes the frozen version to pending_review, and a new release imports without the rejected item", { skip }, async () => {
  const original = handoffDir(release("rva"), { [MATH_0]: ACCEPT, [MATH_1]: ACCEPT });
  const imported = runV3(original.outDir, original.bankDir);
  assert.equal(imported.status, 0, output(imported));
  const row = await versionRow(original.version);
  const rows = await itemRows(original.version);
  assert.equal(row.review_state, "approved");

  // --withdraw-review never inserts: an unknown version is refused and no row appears.
  const never = handoffDir(release("rvn"), { [MATH_0]: ACCEPT });
  const countBefore = await v3VersionCount();
  const nothing = runV3(never.outDir, never.bankDir, "--withdraw-review");
  assert.notEqual(nothing.status, 0, output(nothing));
  assert.match(output(nothing), /is not a frozen version in this database; there is no review claim to withdraw/);
  assert.equal(await v3VersionCount(), countBefore);
  assert.equal(await versionRow(never.version), undefined);

  // a. Withdraw the claim on the frozen version: same content, pending_review.
  const withdrawn = runV3(original.outDir, original.bankDir, "--withdraw-review");
  assert.equal(withdrawn.status, 0, output(withdrawn));
  assert.match(withdrawn.stdout, /frozen and identical; review_state approved -> pending_review/);
  const pending = await versionRow(original.version);
  assert.equal(pending.review_state, "pending_review");
  assert.match(pending.reviewed_by, /^PENDING — review claim withdrawn/);
  assert.deepEqual([pending.id, pending.content_hash, pending.frozen, pending.frozen_at], [row.id, row.content_hash, true, row.frozen_at], "frozen content is untouched");
  assert.deepEqual(await itemRows(original.version), rows);
  const twice = runV3(original.outDir, original.bankDir, "--withdraw-review");
  assert.equal(twice.status, 0, output(twice));
  assert.match(twice.stdout, /already frozen and identical - no-op\./);

  // b. The rejection is recorded and a NEW release id is cut: a new version without the item.
  const successor = handoffDir(release("rvb"), { [MATH_0]: REJECT, [MATH_1]: ACCEPT });
  const next = runV3(successor.outDir, successor.bankDir);
  assert.equal(next.status, 0, output(next));
  const nextRow = await versionRow(successor.version);
  assert.deepEqual([nextRow.review_state, nextRow.frozen], ["approved", true]);
  assert.deepEqual((await itemRows(successor.version)).map((r) => r.item_key), [MATH_1]);
  assert.equal((await versionRow(original.version)).review_state, "pending_review", "the withdrawn version stays out of serving");

  // The same rejection under the OLD release id cannot rewrite the frozen version.
  const rewrite = handoffDir(release("rva"), { [MATH_0]: REJECT, [MATH_1]: ACCEPT });
  const refused = runV3(rewrite.outDir, rewrite.bankDir);
  assert.notEqual(refused.status, 0, output(refused));
  assert.match(output(refused), /is frozen with a different content hash; publish a new version/);
  assert.deepEqual(await itemRows(original.version), rows);
});

test("an accepted item without inline IRT imports parameters from the verified sibling calibration artifact", { skip }, async () => {
  const bareItem = { ...bank.items[0] };
  delete bareItem.irt;
  delete bareItem.calibrationMethod;
  delete bareItem.calibrationSampleSize;
  const bareBank = { ...bank, items: [bareItem] };
  const cal = buildCalibrationArtifact({ bank: bareBank });
  const calibrationByItem = new Map(cal.entries.map((e) => [e.itemKey, e]));
  const rel = release("cal");
  const fresh = buildHandoff({ bank: bareBank, graphIndex, release: rel, calibrationByItem });
  const previous = parseHandoffFiles(fresh.files).handoff;
  previous.entries.set(bareItem.itemKey, { ...previous.entries.get(bareItem.itemKey), ...ACCEPT });
  const built = buildHandoff({ bank: bareBank, graphIndex, release: rel, previous, calibrationByItem });

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v3-handoff-cal-db-"));
  const bankDir = path.join(dir, "bank");
  const calDir = path.join(dir, "bank-calibration");
  const outDir = path.join(dir, "handoff");
  for (const d of [bankDir, calDir, outDir]) fs.mkdirSync(d);
  for (const [name, text] of Object.entries(bankV3Files(bareBank))) fs.writeFileSync(path.join(bankDir, name), text);
  for (const [name, text] of Object.entries(cal.files)) fs.writeFileSync(path.join(calDir, name), text);
  for (const [name, text] of Object.entries(built.files)) fs.writeFileSync(path.join(outDir, name), text);
  const version = handoffBankVersion(rel.id);
  created.add(version);

  const imported = runV3(outDir, bankDir);
  assert.equal(imported.status, 0, output(imported));
  const row = await versionRow(version);
  assert.equal(row.frozen, true);
  assert.equal(row.review_state, "approved");
  const [item] = await itemRows(version);
  // Grade 1 easier => baseB = (1-4)*0.55 = -1.65, offset = -0.30 => -1.95; a = 1.0, c = 0.2.
  assert.equal(item.irt_a, 1.0);
  assert.equal(item.irt_b, -1.95);
  assert.equal(item.irt_c, 0.2);
  assert.equal(item.calibration_method, "authored_provisional");
  assert.equal(item.calibration_sample_size, 0);
});
