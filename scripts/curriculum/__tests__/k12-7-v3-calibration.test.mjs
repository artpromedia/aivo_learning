/**
 * K12-7 v3 provisional calibration artifact — generator, hash-drift check, and
 * planted-defect refusals (`scripts/curriculum/k12-7-v3-calibration.mjs`).
 *
 * Run: node --test scripts/curriculum/__tests__/k12-7-v3-calibration.test.mjs
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { MAX_TRACKED_BYTES, checkCalibration, generateCalibration, readCalibrationDir } from "../k12-7-v3-calibration.mjs";
import { bankV3Files, readBankV3 } from "../item-bank-v3.mjs";
import { bankContentDigest } from "../k12-3-validate-bank.mjs";
import { MAX_BYTES } from "../../ci/check-no-large-weights.mjs";
import {
  CALIBRATION_DIR,
  CALIBRATION_INDEX_FILE,
  CALIBRATION_SCHEMA,
  MIN_CALIBRATION_SAMPLE_SIZE,
  PROVISIONAL_METHOD,
  itemContentSha256ForCalibration,
  provisionalIrtForItem,
  validateCalibrationArtifact,
} from "../../../packages/db/scripts/lib/assessment-bank-v3-calibration.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SCRIPT = join(ROOT, "scripts/curriculum/k12-7-v3-calibration.mjs");
const TRACKED = join(ROOT, CALIBRATION_DIR);
const OWNER = "owner-attested:2026-11-06";

function fixtureBank() {
  const items = [
    {
      itemKey: "k12.v3.ccss.math.1.md.a.1.e0.easier",
      skillId: "ccss.math.1.md.a.1",
      evidenceStatement: 0,
      difficulty: "easier",
      gradeBand: "1",
      subject: "math",
      provenance: "ai_drafted",
      reviewer: OWNER,
      prompt: "Which pencil is shorter: 4 cubes or 7 cubes?",
      choices: [
        { id: "a", label: "4 cubes" },
        { id: "b", label: "7 cubes" },
        { id: "c", label: "Same" },
        { id: "d", label: "Cannot tell" },
      ],
      answerKey: "a",
    },
    {
      itemKey: "k12.v3.ccss.math.k.cc.a.1.e0.on_level",
      skillId: "ccss.math.k.cc.a.1",
      evidenceStatement: 0,
      difficulty: "on_level",
      gradeBand: "K",
      subject: "math",
      provenance: "ai_drafted",
      reviewer: OWNER,
      prompt: "Count aloud by ones starting at 1.",
      response: { kind: "constructed", exemplar: "1, 2, 3, 4, 5", criteria: ["Counts forward in sequence"] },
    },
    {
      itemKey: "k12.v3.ccss.ela.10.ri.1.e0.harder",
      skillId: "ccss.ela.10.ri.1",
      evidenceStatement: 0,
      difficulty: "harder",
      gradeBand: "10",
      subject: "reading",
      provenance: "ai_drafted",
      reviewer: OWNER,
      prompt: "Cite textual evidence for the author's primary claim.",
      response: { kind: "constructed", exemplar: "Cites paragraph 2.", criteria: ["Explicit evidence"] },
    },
  ];
  return {
    bankId: "assessment-bank-v3",
    version: 3,
    status: "reviewed",
    provenance: "ai_drafted",
    reviewer: OWNER,
    attestation: { reviewer: OWNER, items: items.length, contentSha256: bankContentDigest(items) },
    items,
  };
}

function workspace(bank = fixtureBank()) {
  const dir = mkdtempSync(join(tmpdir(), "k12-7-cal-"));
  const bankDir = join(dir, "bank");
  const outDir = join(dir, "calibration");
  const writeBank = (next) => {
    rmSync(bankDir, { recursive: true, force: true });
    mkdirSync(bankDir, { recursive: true });
    for (const [name, text] of Object.entries(bankV3Files(next))) writeFileSync(join(bankDir, name), text);
  };
  writeBank(bank);
  return {
    dir,
    bankDir,
    outDir,
    writeBank,
    run: () => generateCalibration({ bankDir, outDir }),
    check: () => checkCalibration({ bankDir, outDir }),
  };
}

test("v2 provisional formula matches documented ladder and offsets", () => {
  const bank = fixtureBank();
  const mc = provisionalIrtForItem(bank.items[0]); // grade 1, easier, MC
  assert.deepEqual(mc.irt, { a: 1.0, b: -1.95, c: 0.2 }); // (1-4)*0.55 - 0.30 = -1.65 - 0.30 = -1.95
  assert.equal(mc.calibrationMethod, PROVISIONAL_METHOD);
  assert.equal(mc.calibrationSampleSize, 0);

  const crK = provisionalIrtForItem(bank.items[1]); // K -> 0, on_level, CR
  assert.deepEqual(crK.irt, { a: 1.1, b: -2.2, c: 0 }); // (0-4)*0.55 + 0 = -2.20

  const cr10 = provisionalIrtForItem(bank.items[2]); // 10, harder, CR
  assert.deepEqual(cr10.irt, { a: 1.2, b: 3.6, c: 0 }); // (10-4)*0.55 + 0.30 = 3.30 + 0.30 = 3.60
});

test("calibration artifact generates deterministically and refuses hash drift and planted defects", () => {
  const ws = workspace();
  const first = ws.run();
  assert.equal(first.changed, true);
  assert.equal(first.index.schema, CALIBRATION_SCHEMA);
  assert.deepEqual(first.index.totals, {
    items: 3,
    provisionallyCalibrated: 3,
    fieldCalibrated: 0,
    zeroSample: 3,
    byCalibrationMethod: { authored_provisional: 3 },
    byResponseKind: { constructed: 2, multiple_choice: 1 },
  });
  assert.equal(ws.run().changed, false);
  assert.equal(ws.check().problems.length, 0);

  // Planted defect 1: bank item content modified -> hash drift detected
  const bank = fixtureBank();
  const edited = {
    ...bank,
    items: bank.items.map((it, idx) => (idx === 0 ? { ...it, prompt: `${it.prompt} Measure carefully.` } : it)),
  };
  edited.attestation = { reviewer: OWNER, items: edited.items.length, contentSha256: bankContentDigest(edited.items) };
  ws.writeBank(edited);
  const drift = ws.check();
  assert.match(drift.problems.join("\n"), /content hash mismatch/);

  // Planted defect 2: tampered IRT parameter in shard
  const ws2 = workspace();
  ws2.run();
  const mathPath = join(ws2.outDir, "math.json");
  const mathShard = JSON.parse(readFileSync(mathPath, "utf8"));
  mathShard.entries[0].irt.b = 0.0;
  const tamperedText = `${JSON.stringify(mathShard)}\n`;
  const files = readCalibrationDir(ws2.outDir);
  files["math.json"] = tamperedText;
  const idx = JSON.parse(files[CALIBRATION_INDEX_FILE]);
  idx.shards.find((s) => s.subject === "math").sha256 = createHash("sha256").update(tamperedText).digest("hex");
  files[CALIBRATION_INDEX_FILE] = `${JSON.stringify(idx, null, 2)}\n`;
  const tamperedResult = validateCalibrationArtifact({ files, bank: fixtureBank() });
  assert.match(tamperedResult.problems.join("\n"), /differs from v2 ladder/);

  // Planted defect 3: nonzero sample size claimed for authored_provisional
  const files3 = readCalibrationDir(ws2.outDir);
  const mathShard3 = JSON.parse(files3["math.json"]);
  mathShard3.entries[0].calibrationSampleSize = 45;
  files3["math.json"] = `${JSON.stringify(mathShard3)}\n`;
  assert.match(validateCalibrationArtifact({ files: files3, bank: fixtureBank() }).problems.join("\n"), /must record calibrationSampleSize 0/);

  // Planted defect 4: field_calibrated_2pl below MIN_CALIBRATION_SAMPLE_SIZE
  const files4 = readCalibrationDir(ws2.outDir);
  const mathShard4 = JSON.parse(files4["math.json"]);
  mathShard4.entries[0].calibrationMethod = "field_calibrated_2pl";
  mathShard4.entries[0].calibrationSampleSize = MIN_CALIBRATION_SAMPLE_SIZE - 1;
  mathShard4.entries[0].fieldCalibration = { runId: "r1", calibratedAt: "2026-11-16", seB: 0.1, seA: 0.1, infit: 1, outfit: 1 };
  files4["math.json"] = `${JSON.stringify(mathShard4)}\n`;
  assert.match(
    validateCalibrationArtifact({ files: files4, bank: fixtureBank() }).problems.join("\n"),
    new RegExp(`requires integer calibrationSampleSize >= ${MIN_CALIBRATION_SAMPLE_SIZE}`),
  );
});

test("tracked calibration artifact covers all 18,810 v3 items, is in sync, and obeys 5 MiB ceiling", () => {
  const bank = readBankV3(ROOT);
  const result = checkCalibration({ root: ROOT });
  assert.deepEqual(result.problems, []);
  assert.equal(result.report.totals.items, 18810);
  assert.equal(result.report.totals.provisionallyCalibrated, 18810);
  assert.equal(result.report.totals.fieldCalibrated, 0);
  assert.equal(result.report.totals.zeroSample, 18810);
  assert.equal(result.byItemKey.size, bank.items.length);

  // Spot-check exact item binding
  const firstItem = bank.items[0];
  const entry = result.byItemKey.get(firstItem.itemKey);
  assert.equal(entry.contentSha256, itemContentSha256ForCalibration(firstItem));

  // Size ceiling check
  assert.equal(MAX_TRACKED_BYTES, MAX_BYTES);
  const names = readdirSync(TRACKED).sort();
  assert.equal(names.length, 17);
  for (const name of names) {
    assert.ok(statSync(join(TRACKED, name)).size < MAX_BYTES, `${name} exceeds MAX_BYTES`);
  }

  const cli = spawnSync(process.execPath, [SCRIPT, "--check"], { cwd: ROOT, encoding: "utf8", timeout: 120_000 });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /✓ K12-7 v3 calibration in sync: 18810 items — authored_provisional 18810, field_calibrated 0, zero_sample 18810/);
});
