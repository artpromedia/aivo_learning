/**
 * K12-7 v3 review handoff — the generator, its drift check and its report
 * (scripts/curriculum/k12-7-v3-review-handoff.mjs). The rules themselves are
 * pinned from the importer's side in
 * packages/db/scripts/__tests__/assessment-bank-v3-handoff.test.mjs; this
 * suite pins what the curriculum side owns:
 *   - generation is deterministic and all-candidate for an undecided bank;
 *   - human-entered decisions are carried forward ONLY for an unchanged
 *     content hash; changed content returns to candidate with its history;
 *   - --check fails on drift and on a broken rule, and a regeneration that
 *     would break a rule or lose review records writes nothing;
 *   - the tracked handoff is in sync with the tracked bank and every tracked
 *     file is under the release gate's 5 MiB ceiling.
 *
 * Run: node --test scripts/curriculum/__tests__/k12-7-v3-review-handoff.test.mjs
 * The tracked-handoff tests need the built @aivo/skill-graphs (as the sibling
 * curriculum gates do). Every reviewer id below is synthetic.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  MAX_TRACKED_BYTES,
  checkHandoff,
  generateHandoff,
  loadSeedGraphIndex,
  readHandoffDir,
} from "../k12-7-v3-review-handoff.mjs";
import { bankV3Files, readBankV3 } from "../item-bank-v3.mjs";
import { bankContentDigest } from "../k12-3-validate-bank.mjs";
import { MAX_BYTES } from "../../ci/check-no-large-weights.mjs";
import {
  DEFAULT_RELEASE,
  HANDOFF_DECISIONS_SCHEMA,
  HANDOFF_DIR,
  HANDOFF_INDEX_FILE,
  HANDOFF_SCHEMA,
  buildSeedGraphIndex,
  itemContentSha256,
} from "../../../packages/db/scripts/lib/assessment-bank-v3-handoff.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const SCRIPT = join(ROOT, "scripts/curriculum/k12-7-v3-review-handoff.mjs");
const TRACKED = join(ROOT, HANDOFF_DIR);

const OWNER = "owner-attested:2026-11-06";
const SPECIALIST = "reviewer-subject-001@fixtures.invalid";
const ADJUDICATOR = "reviewer-assessment-001@fixtures.invalid";
const SKILL = "fx.math.2.compare-lengths";
const WRITING_SKILL = "fx.writing.7.revise-a-claim";
const graphIndex = buildSeedGraphIndex([
  { id: "fixture-graph-math", status: "reviewed", skills: [{ id: SKILL }] },
  { id: "fixture-graph-writing", status: "reviewed", skills: [{ id: WRITING_SKILL }] },
]);
/** Authored fixture parameters for these tests only — not a calibration of any real item. */
const FIXTURE_IRT = { irt: { a: 0.9, b: 0.3, c: 0.25 }, calibrationMethod: "authored_provisional" };

const choice = (statement, difficulty, extra = {}) => ({
  itemKey: `k12.v3.${SKILL}.e${statement}.${difficulty}`,
  skillId: SKILL,
  evidenceStatement: statement,
  difficulty,
  gradeBand: "2",
  subject: "math",
  provenance: "ai_drafted",
  reviewer: OWNER,
  prompt: `A pencil is ${statement + 9} cubes long and a crayon is ${statement + 5} cubes long. Which is shorter?`,
  choices: [{ id: "a", label: "The pencil" }, { id: "b", label: "The crayon" }, { id: "c", label: "Neither" }, { id: "d", label: "Both" }],
  answerKey: "b",
  ...extra,
});
const constructed = () => ({
  itemKey: `k12.v3.${WRITING_SKILL}.e0.on_level`,
  skillId: WRITING_SKILL,
  evidenceStatement: 0,
  difficulty: "on_level",
  gradeBand: "7",
  subject: "writing",
  provenance: "ai_drafted",
  reviewer: OWNER,
  prompt: "Revise the claim so that a reader could disagree with it, and explain the change.",
  response: { kind: "constructed", exemplar: "States a position and names what changed.", criteria: ["Arguable claim", "Explains the revision"] },
});
const fixtureBank = (items = [choice(0, "easier", FIXTURE_IRT), choice(0, "harder", FIXTURE_IRT), constructed()]) => ({
  bankId: "assessment-bank-v3", version: 3, status: "reviewed", provenance: "ai_drafted", reviewer: OWNER,
  attestation: { reviewer: "owner-attested:2026-11-14", items: items.length, contentSha256: bankContentDigest(items) },
  items,
});
const KEY = { easier: `k12.v3.${SKILL}.e0.easier`, harder: `k12.v3.${SKILL}.e0.harder`, writing: `k12.v3.${WRITING_SKILL}.e0.on_level` };
const record = (role, reviewerId, decision = "accepted") => ({ role, reviewerId, reviewedAt: "2026-11-15", decision });
const QUORUM = [record("subject_specialist", SPECIALIST), record("assessment_reviewer", ADJUDICATOR)];

/** A temp workspace: a bank shard directory and an (initially absent) handoff directory. */
function workspace(bank = fixtureBank()) {
  const dir = mkdtempSync(join(tmpdir(), "k12-7-handoff-"));
  const bankDir = join(dir, "bank");
  const outDir = join(dir, "handoff");
  const writeBank = (next) => {
    rmSync(bankDir, { recursive: true, force: true }); // the shard layout is closed: no stale shard may remain
    mkdirSync(bankDir);
    for (const [name, text] of Object.entries(bankV3Files(next))) writeFileSync(join(bankDir, name), text);
  };
  writeBank(bank);
  const run = (options = {}) => generateHandoff({ bankDir, outDir, graphIndex, ...options });
  const check = () => checkHandoff({ bankDir, outDir, graphIndex });
  const entry = (subject, itemKey) => JSON.parse(readFileSync(join(outDir, `${subject}.json`), "utf8")).entries.find((e) => e.itemKey === itemKey);
  /** Edit one entry the way a reviewer does: only the human-entered fields, in the shard file. */
  const decide = (subject, itemKey, fields) => {
    const path = join(outDir, `${subject}.json`);
    const shard = JSON.parse(readFileSync(path, "utf8"));
    Object.assign(shard.entries.find((e) => e.itemKey === itemKey), fields);
    writeFileSync(path, `${JSON.stringify(shard, null, 2)}\n`);
  };
  const index = () => JSON.parse(readFileSync(join(outDir, HANDOFF_INDEX_FILE), "utf8"));
  return { dir, bankDir, outDir, writeBank, run, check, entry, decide, index };
}
const cli = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: ROOT, encoding: "utf8", timeout: 240_000 });

test("generation writes one all-candidate entry per bank item, deterministically, and --check accepts it", async () => {
  const ws = workspace();
  const first = await ws.run();
  assert.equal(first.changed, true);
  assert.deepEqual(first.summary, { entries: 3, added: 3, resetToCandidate: 0, retired: 0 });
  assert.deepEqual(readdirSync(ws.outDir).sort(), ["handoff.json", "math.json", "writing.json"]);
  const index = ws.index();
  assert.equal(index.schema, HANDOFF_SCHEMA);
  assert.deepEqual(index.release, { ...DEFAULT_RELEASE });
  assert.deepEqual(index.totals.byDecision, { candidate: 3, accepted: 0, revised: 0, rejected: 0 });
  assert.deepEqual(index.shards.map((s) => [s.subject, s.file, s.items]), [["math", "math.json", 2], ["writing", "writing.json", 1]]);
  for (const shard of index.shards) {
    assert.equal(shard.sha256, createHash("sha256").update(readFileSync(join(ws.outDir, shard.file))).digest("hex"), `${shard.file} digest is over the file's bytes`);
  }
  assert.deepEqual(index.pools.map((p) => [p.scope.subject, p.scope.gradeGroup, p.scope.grades, p.items, p.qualifiedForImport, p.remainingCandidates]), [
    ["math", "k-2", ["K", "1", "2"], 2, false, 2],
    ["writing", "6-8", ["6", "7", "8"], 1, false, 1],
  ]);
  const easier = ws.entry("math", KEY.easier);
  assert.deepEqual(Object.keys(easier), [
    "itemKey", "contentSha256", "skillId", "graphSkill", "graphSkillReason", "gradeBand", "difficulty", "evidenceStatement",
    "responseKind", "calibrationStatus", "contentReview", "importDecision", "reviews", "supersedes", "supersededBy", "history", "importBlockers",
  ]);
  assert.equal(easier.contentSha256, itemContentSha256(fixtureBank().items[0]));
  assert.equal(easier.calibrationStatus, "provisionally_calibrated");
  assert.deepEqual(easier.graphSkill, { id: SKILL, graphId: "fixture-graph-math", graphStatus: "reviewed" });
  assert.deepEqual([easier.importDecision, easier.reviews, easier.supersedes, easier.supersededBy, easier.history], ["candidate", [], null, null, []]);
  assert.deepEqual(easier.importBlockers, ["no_assessment_reviewer_adjudication", "no_subject_specialist_review"]);
  assert.equal(ws.entry("writing", KEY.writing).responseKind, "constructed");
  assert.equal(ws.entry("writing", KEY.writing).calibrationStatus, "uncalibrated");
  // One entry per line: a decision changes one line of its shard.
  assert.equal(readFileSync(join(ws.outDir, "math.json"), "utf8").split("\n").filter((line) => line.startsWith('    {"itemKey"')).length, 2);

  const before = readHandoffDir(ws.outDir);
  const second = await ws.run();
  assert.equal(second.changed, false);
  assert.deepEqual(readHandoffDir(ws.outDir), before);
  assert.deepEqual((await ws.check()).problems, []);
});

test("a recorded decision is carried forward while the content hash is unchanged, and derived fields are recomputed", async () => {
  const ws = workspace();
  await ws.run();
  ws.decide("math", KEY.easier, { importDecision: "accepted", reviews: QUORUM });
  // The hand edit alone is drift (the shard digest and the counts are stale) ...
  assert.match((await ws.check()).problems.join("\n"), /math\.json: sha256 is [0-9a-f]{64}, but handoff\.json records/);
  // ... and the generator carries it forward, recomputing everything derived.
  const run = await ws.run();
  assert.deepEqual(run.summary, { entries: 3, added: 0, resetToCandidate: 0, retired: 0 });
  assert.deepEqual((await ws.check()).problems, []);
  const accepted = ws.entry("math", KEY.easier);
  assert.equal(accepted.importDecision, "accepted");
  assert.deepEqual(accepted.reviews, QUORUM);
  assert.deepEqual(accepted.importBlockers, []);
  assert.deepEqual(ws.index().totals.byDecision, { candidate: 2, accepted: 1, revised: 0, rejected: 0 });
  assert.equal(ws.index().pools[0].qualifiedForImport, true);
  // Regenerating again changes nothing: the decision is stable.
  assert.equal((await ws.run()).changed, false);
  // A new release id keeps the decisions and changes only the release block.
  const cut = await ws.run({ release: { id: "fixture-2026-12-01", integrationBaseSha: DEFAULT_RELEASE.integrationBaseSha } });
  assert.equal(cut.index.release.id, "fixture-2026-12-01");
  assert.equal(ws.entry("math", KEY.easier).importDecision, "accepted");
  assert.equal((await ws.run()).index.release.id, "fixture-2026-12-01", "the tracked release id is kept until a new one is named");
});

test("changed content is a new revision: it returns to candidate, records the prior hash and never inherits the approval", async () => {
  const ws = workspace();
  await ws.run();
  ws.decide("math", KEY.easier, { importDecision: "accepted", reviews: QUORUM });
  ws.decide("math", KEY.harder, { importDecision: "accepted", reviews: QUORUM });
  await ws.run();
  const priorHash = ws.entry("math", KEY.easier).contentSha256;

  const edited = fixtureBank([choice(0, "easier", { ...FIXTURE_IRT, prompt: "A pencil is 9 cubes long and a crayon is 5 cubes long. Which is shorter? Count each one." }), choice(0, "harder", FIXTURE_IRT), constructed()]);
  ws.writeBank(edited);
  const stale = await ws.check();
  assert.match(stale.problems.join("\n"), /content hash mismatch — the entry names [0-9a-f]{64}, the bank item is [0-9a-f]{64}; its accepted decision does not cover the changed content/);

  const run = await ws.run();
  assert.deepEqual(run.summary, { entries: 3, added: 0, resetToCandidate: 1, retired: 0 });
  const revised = ws.entry("math", KEY.easier);
  assert.notEqual(revised.contentSha256, priorHash);
  assert.equal(revised.importDecision, "candidate");
  assert.deepEqual(revised.reviews, []);
  assert.equal(revised.supersedes, priorHash);
  assert.equal(revised.supersededBy, null);
  assert.deepEqual(revised.history, [{ contentSha256: priorHash, importDecision: "accepted", reviews: QUORUM, supersededBy: revised.contentSha256 }]);
  assert.deepEqual(revised.importBlockers, ["no_assessment_reviewer_adjudication", "no_subject_specialist_review"]);
  // The untouched item keeps its decision.
  assert.equal(ws.entry("math", KEY.harder).importDecision, "accepted");
  assert.deepEqual(ws.index().totals.byDecision, { candidate: 2, accepted: 1, revised: 0, rejected: 0 });
  assert.deepEqual((await ws.check()).problems, []);
  // A re-stamped review record (not content) resets nothing.
  ws.writeBank({ ...edited, items: edited.items.map((item) => ({ ...item, reviewer: "owner-attested:2026-12-24" })), reviewer: "owner-attested:2026-12-24" });
  const restamped = await ws.run();
  assert.equal(restamped.summary.resetToCandidate, 0);
  assert.equal(ws.entry("math", KEY.harder).importDecision, "accepted");
  assert.deepEqual(ws.entry("math", KEY.harder).contentReview, { status: "reviewed", reviewer: "owner-attested:2026-12-24" });
});

test("a regeneration that would break a rule, or lose review records, writes nothing", async () => {
  const ws = workspace();
  await ws.run();
  ws.decide("writing", KEY.writing, { importDecision: "accepted", reviews: QUORUM });
  const edited = readHandoffDir(ws.outDir);
  await assert.rejects(ws.run(), /the regenerated handoff breaks \d+ rule\(s\); nothing was written:[\s\S]*accepted with open import blocker\(s\): constructed_response_not_storable, no_irt_parameters/);
  assert.deepEqual(readHandoffDir(ws.outDir), edited, "the files are exactly as the reviewer left them");

  // An accepted decision without both roles is refused the same way.
  ws.decide("writing", KEY.writing, { importDecision: "candidate", reviews: [] });
  ws.decide("math", KEY.easier, { importDecision: "accepted", reviews: [QUORUM[0]] });
  await assert.rejects(ws.run(), /accepted without an assessment_reviewer review record/);

  // A shard that cannot be parsed would silently drop every decision in it.
  const broken = workspace();
  await broken.run();
  writeFileSync(join(broken.outDir, "math.json"), "{ not json");
  await assert.rejects(broken.run(), /cannot carry review decisions forward[\s\S]*math\.json: not JSON/);
  assert.equal(readFileSync(join(broken.outDir, "math.json"), "utf8"), "{ not json");
  // A file the layout does not know is never deleted by the generator.
  const extra = workspace();
  await extra.run();
  writeFileSync(join(extra.outDir, "review-notes.json"), "{}\n");
  await assert.rejects(extra.run(), /unlisted file\(s\) review-notes\.json — remove them by hand/);
  assert.equal(existsSync(join(extra.outDir, "review-notes.json")), true);
});

test("--check fails on hand-edited derived fields: a pool label, a blocker list, a graph status", async () => {
  const tamper = async (edit) => {
    const ws = workspace();
    await ws.run();
    edit(ws);
    return (await ws.check()).problems.join("\n");
  };
  assert.match(
    await tamper((ws) => {
      const index = ws.index();
      index.pools[0].qualifiedForImport = true;
      writeFileSync(join(ws.outDir, HANDOFF_INDEX_FILE), `${JSON.stringify(index, null, 2)}\n`);
    }),
    /pool math\/k-2 claims .* — a pool label never accepts an item/,
  );
  assert.match(await tamper((ws) => ws.decide("math", KEY.easier, { importBlockers: [] })), /importBlockers is \[\], but the item computes \["no_assessment_reviewer_adjudication","no_subject_specialist_review"\]/);
  assert.match(
    await tamper((ws) => ws.decide("math", KEY.easier, { graphSkill: { id: SKILL, graphId: "fixture-graph-math", graphStatus: "signed" } })),
    /graphSkill is .*"graphStatus":"signed".*, but the bank and seed graphs give .*"graphStatus":"reviewed"/,
  );
  // Formatting-only drift (a re-serialised shard with its digest fixed up) is still drift.
  assert.match(
    await tamper((ws) => {
      const text = `${JSON.stringify(JSON.parse(readFileSync(join(ws.outDir, "writing.json"), "utf8")), null, 2)}\n`;
      writeFileSync(join(ws.outDir, "writing.json"), text);
      const index = ws.index();
      index.shards.find((s) => s.subject === "writing").sha256 = createHash("sha256").update(text).digest("hex");
      writeFileSync(join(ws.outDir, HANDOFF_INDEX_FILE), `${JSON.stringify(index, null, 2)}\n`);
    }),
    /writing\.json: differs from the generated form/,
  );
});

test("--apply records reviewers' decisions for the exact content hash they name, and refuses any other", async () => {
  const ws = workspace();
  await ws.run();
  const hash = ws.entry("math", KEY.easier).contentSha256;
  const decisions = (list) => ({ schema: HANDOFF_DECISIONS_SCHEMA, decisions: list });

  const applied = await ws.run({ decisions: decisions([{ itemKey: KEY.easier, contentSha256: hash, importDecision: "accepted", reviews: QUORUM }]) });
  assert.equal(applied.changed, true);
  assert.equal(ws.entry("math", KEY.easier).importDecision, "accepted");
  assert.deepEqual((await ws.check()).problems, []);

  const tracked = readHandoffDir(ws.outDir);
  await assert.rejects(
    ws.run({ decisions: decisions([{ itemKey: KEY.harder, contentSha256: hash, importDecision: "accepted", reviews: QUORUM }]) }),
    /1 decision\(s\) refused; nothing was written:[\s\S]*a decision covers only the exact content that was reviewed/,
  );
  await assert.rejects(
    ws.run({ decisions: decisions([{ itemKey: KEY.harder, contentSha256: ws.entry("math", KEY.harder).contentSha256, importDecision: "accepted", reviews: [QUORUM[0]] }]) }),
    /nothing was written:[\s\S]*accepted without an assessment_reviewer review record/,
  );
  assert.deepEqual(readHandoffDir(ws.outDir), tracked);
  await assert.rejects(workspace().run({ decisions: decisions([{ itemKey: KEY.easier, contentSha256: hash }]) }), /holds no handoff yet — generate it first/);
});

test("the CLI regenerates, checks, reports and cuts a release", () => {
  const ws = workspace();
  const paths = ["--bank", ws.bankDir, "--out", ws.outDir];
  // The CLI reads the real seed graphs, where the fixture's skills do not exist: stated per entry, never guessed.
  const generated = cli(...paths);
  assert.equal(generated.status, 0, generated.stderr);
  assert.match(generated.stdout, /K12-7 v3 review handoff written \(release k12-7-2026-11-16\): 3 entries — candidate 3, accepted 0, revised 0, rejected 0; 3 new, 0 returned to candidate after a content change, 0 newly retired/);
  assert.equal(ws.entry("math", KEY.easier).graphSkill, null);
  assert.match(ws.entry("math", KEY.easier).graphSkillReason, /is not a skill of any seed graph/);
  assert.ok(ws.entry("math", KEY.easier).importBlockers.includes("graph_skill_unresolved"));

  const checked = cli(...paths, "--check");
  assert.equal(checked.status, 0, checked.stderr);
  assert.match(checked.stdout, /✓ K12-7 v3 review handoff in sync \(release k12-7-2026-11-16\): 3 entries — candidate 3, accepted 0, revised 0, rejected 0/);

  const report = cli(...paths, "--report");
  assert.equal(report.status, 0, report.stderr);
  assert.match(report.stdout, /items 3: candidate 3, accepted 0, revised 0, rejected 0/);
  assert.match(report.stdout, /response kind: constructed 1, multiple_choice 2/);
  assert.match(report.stdout, /graph_skill_unresolved\s+3\s+owner: curriculum owner/);
  assert.match(report.stdout, /pools \(subject × grade group\): 2; qualified for import: 0/);
  const json = JSON.parse(cli(...paths, "--report", "--json").stdout);
  assert.deepEqual(json.totals.byDecision, { candidate: 3, accepted: 0, revised: 0, rejected: 0 });
  assert.deepEqual(json.bySubject.map((s) => [s.subject, s.items]), [["math", 2], ["writing", 1]]);
  assert.deepEqual(json.byGradeGroup.map((g) => [g.gradeGroup, g.items]), [["k-2", 2], ["3-5", 0], ["6-8", 1], ["9-12", 0]]);

  const cut = cli(...paths, "--release", "fixture-2026-12-01");
  assert.equal(cut.status, 0, cut.stderr);
  assert.deepEqual(ws.index().release, { id: "fixture-2026-12-01", integrationBaseSha: DEFAULT_RELEASE.integrationBaseSha });

  // Drift exits 1 and names the problem; the tracked files are not rewritten by --check.
  ws.decide("math", KEY.easier, { importDecision: "accepted" });
  const drift = cli(...paths, "--check");
  assert.equal(drift.status, 1);
  assert.match(drift.stderr, /K12-7 v3 review handoff: \d+ problem\(s\)/);
  assert.match(drift.stderr, /accepted without a subject_specialist review record/);

  for (const bad of [["--check", "--report"], ["--json"], ["--check", "--release", "x"], ["--base-sha", "abc"], ["--frobnicate"]]) {
    const run = cli(...paths, ...bad);
    assert.equal(run.status, 1, bad.join(" "));
    assert.match(run.stderr, /Usage: node scripts\/curriculum\/k12-7-v3-review-handoff\.mjs/, bad.join(" "));
  }
  assert.match(cli("--bank", ws.bankDir, "--out", join(ws.dir, "absent"), "--check").stderr, /is missing: run node scripts\/curriculum\/k12-7-v3-review-handoff\.mjs/);
});

test("the tracked handoff is in sync with the tracked bank: 18,810 candidates, nothing accepted", async () => {
  const bank = readBankV3(ROOT);
  const result = await checkHandoff();
  assert.deepEqual(result.problems, []);
  const index = JSON.parse(readFileSync(join(TRACKED, HANDOFF_INDEX_FILE), "utf8"));
  assert.equal(index.schema, HANDOFF_SCHEMA);
  assert.equal(index.bankId, "assessment-bank-v3");
  assert.deepEqual(index.release, { id: "k12-7-2026-11-16", integrationBaseSha: "d4c36e9e94054ec3c614f195da79e800829a0281" });
  assert.equal(index.bank.contentSha256, bankContentDigest(bank.items));
  assert.equal(index.bank.contentSha256, bank.attestation.contentSha256);
  assert.deepEqual(index.bank.review, { status: bank.status, reviewer: bank.reviewer, attestation: bank.attestation });
  assert.equal(index.totals.items, 18810);
  assert.deepEqual(index.totals.byDecision, { candidate: 18810, accepted: 0, revised: 0, rejected: 0 });
  assert.deepEqual(index.totals.byResponseKind, { constructed: 18609, multiple_choice: 201 });
  assert.deepEqual(index.totals.byCalibrationStatus, { provisionally_calibrated: 18810, field_calibrated: 0, uncalibrated: 0 });
  assert.equal(index.totals.acceptedForImport, 0);
  assert.equal(index.shards.length, 16);
  assert.equal(index.shards.reduce((sum, shard) => sum + shard.items, 0), 18810);
  assert.equal(index.pools.length, 64);
  assert.equal(index.pools.reduce((sum, pool) => sum + pool.items, 0), 18810);
  assert.ok(index.pools.every((pool) => pool.qualifiedForImport === false && pool.byDecision.candidate === pool.items && pool.remainingCandidates === pool.items));
  assert.deepEqual(index.retired, []);

  // Every graph skill resolved from the seed graphs; none guessed, none draft today.
  const realGraphs = await loadSeedGraphIndex(ROOT);
  let entries = 0;
  for (const shard of index.shards) {
    for (const entry of JSON.parse(readFileSync(join(TRACKED, shard.file), "utf8")).entries) {
      entries += 1;
      assert.deepEqual(entry.graphSkill, { id: entry.skillId, graphId: realGraphs.get(entry.skillId).graphId, graphStatus: realGraphs.get(entry.skillId).graphStatus });
      assert.notEqual(entry.graphSkill.graphStatus, "draft");
      assert.equal(entry.calibrationStatus, "provisionally_calibrated");
      assert.equal(entry.importDecision, "candidate");
      assert.deepEqual(entry.reviews, []);
      assert.ok(!entry.importBlockers.includes("no_irt_parameters") && entry.importBlockers.includes("no_subject_specialist_review") && entry.importBlockers.includes("no_assessment_reviewer_adjudication"));
    }
  }
  assert.equal(entries, 18810);
});

test("every tracked handoff file is under the release gate's large-file ceiling", () => {
  assert.equal(MAX_TRACKED_BYTES, MAX_BYTES, "the generator's ceiling is check-no-large-weights' MAX_BYTES");
  const names = readdirSync(TRACKED).sort();
  assert.equal(names.length, 17, "handoff.json and one shard per subject");
  for (const name of names) {
    const { size } = statSync(join(TRACKED, name));
    assert.ok(size < MAX_BYTES, `${name} is ${size} bytes`);
  }
});

test("the tracked handoff CLI: --check passes and --report prints the current counts", () => {
  const checked = cli("--check");
  assert.equal(checked.status, 0, checked.stderr);
  assert.match(checked.stdout, /✓ K12-7 v3 review handoff in sync \(release k12-7-2026-11-16\): 18810 entries — candidate 18810, accepted 0, revised 0, rejected 0/);
  const report = cli("--report");
  assert.equal(report.status, 0, report.stderr);
  for (const line of [
    /items 18810: candidate 18810, accepted 0, revised 0, rejected 0/,
    /response kind: constructed 18609, multiple_choice 201/,
    /calibration status: provisionally_calibrated 18810, field_calibrated 0, uncalibrated 0/,
    /constructed_response_not_storable\s+18609\s+owner: assessment owner/,
    /no_irt_parameters\s+0\s+owner: assessment owner/,
    /no_subject_specialist_review\s+18810\s+owner: curriculum subject specialists/,
    /no_assessment_reviewer_adjudication\s+18810\s+owner: assessment owner/,
    /subject_not_importable\s+684\s+owner: assessment owner/,
    /graph_skill_unresolved\s+0\s+/,
    /graph_skill_draft\s+0\s+/,
    /pools \(subject × grade group\): 64; qualified for import: 0/,
  ]) assert.match(report.stdout, line);
});
