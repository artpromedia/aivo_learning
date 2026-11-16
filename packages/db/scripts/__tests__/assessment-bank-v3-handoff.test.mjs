/**
 * The v3 review handoff and the importer path that consumes it (K12-7;
 * docs/assessment/k12-7-v3-review-handoff.md).
 *
 * Pinned here, on the pure rules (lib/assessment-bank-v3-handoff.mjs) and on
 * the real CLI (import-assessment-bank.ts --v3-handoff, run under tsx with no
 * database):
 *   - only an `accepted` entry is imported, and `accepted` holds only for the
 *     exact content hash with an accepting subject_specialist AND an accepting
 *     assessment_reviewer record from two different reviewers;
 *   - changed content, `revised`, `rejected`, an unknown or draft graph skill,
 *     a constructed response and a missing IRT statement are never imported;
 *   - no bank-level or pool-level label accepts anything; a rejected hash is
 *     never accepted again;
 *   - zero accepted items is a no-op (no derived bank, exit 0);
 *   - the tracked handoff validates against the tracked bank: 0 accepted,
 *     18,810 candidates;
 *   - v1 / v2 import exactly as before (their content hashes and review
 *     states, computed by the edited importer itself).
 * The database half is assessment-bank-v3-handoff.db.test.mjs.
 *
 * Run: node --test "packages/db/scripts/__tests__/*.test.mjs"
 * (the migration-cycle job's "Cycle machinery unit tests" step). The lib
 * tests need the built @aivo/skill-graphs and @aivo/aivo-intelligence-contracts
 * dists; the CLI tests need packages/db/node_modules/.bin/tsx. A full
 * `pnpm install` provides all three.
 *
 * Every reviewer id below is synthetic (the reserved .invalid domain).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  BANK_TABLE_SUBJECTS,
  BLOCKER_DEFINITIONS,
  HANDOFF_BANK_ID,
  HANDOFF_DECISIONS_SCHEMA,
  HANDOFF_INDEX_FILE,
  HANDOFF_SCHEMA,
  IMPORT_BLOCKERS,
  applyDecisions,
  assertValidHandoff,
  buildHandoff,
  buildSeedGraphIndex,
  deriveImportBank,
  deriveImportItem,
  handoffBankVersion,
  importBlockersOf,
  itemContentSha256,
  parseHandoffFiles,
  resolveGraphSkill,
  reviewRecordProblems,
  validateHandoff,
} from "../lib/assessment-bank-v3-handoff.mjs";
import {
  buildCalibrationArtifact,
  itemContentSha256ForCalibration,
} from "../lib/assessment-bank-v3-calibration.mjs";
import {
  IMPORTABLE_SUBJECTS,
  assertImportableBank,
  discoveryHashMaterial,
  unimportableItemProblems,
} from "../lib/assessment-bank-import-guard.mjs";
import { bankV3Files, readBankV3 } from "../../../../scripts/curriculum/item-bank-v3.mjs";
import { bankContentDigest } from "../../../../scripts/curriculum/k12-3-validate-bank.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const dbRoot = path.resolve(here, "../..");
const repoRoot = path.resolve(dbRoot, "../..");
const TSX = path.join(dbRoot, "node_modules/.bin/tsx");
const IMPORTER = path.join(dbRoot, "scripts/import-assessment-bank.ts");
const REAL_HANDOFF_DIR = path.join(repoRoot, "packages/item-bank/data/assessment-bank-v3-review");
const REAL_BANK_DIR = path.join(repoRoot, "packages/item-bank/data/assessment-bank-v3");
const REAL_CALIBRATION_DIR = path.join(repoRoot, "packages/item-bank/data/assessment-bank-v3-calibration");

/* ------------------------------- fixtures -------------------------------- */

const OWNER = "owner-attested:2026-11-06";
const SPECIALIST = "reviewer-subject-001@fixtures.invalid";
const SPECIALIST_2 = "reviewer-subject-002@fixtures.invalid";
const ADJUDICATOR = "reviewer-assessment-001@fixtures.invalid";
const RELEASE = { id: "fixture-2026-11-16", integrationBaseSha: "d4c36e9e94054ec3c614f195da79e800829a0281" };

/** Real seed-graph skill ids (the content is the fixture's own), so the CLI, which reads the real seed graphs, resolves them. */
const MATH_SKILL = "ccss.math.1.md.a.1";
const CIVICS_SKILL = "aivo.social-studies.4.idea-to-rule";

/** Authored fixture parameters for these tests only — not a calibration of any real item. */
const FIXTURE_IRT = { irt: { a: 1, b: -0.4, c: 0.2 }, calibrationMethod: "authored_provisional", calibrationSampleSize: 0 };

const choiceItem = (skillId, statement, difficulty, extra = {}) => ({
  itemKey: `k12.v3.${skillId}.e${statement}.${difficulty}`,
  skillId,
  evidenceStatement: statement,
  difficulty,
  gradeBand: "1",
  subject: "math",
  provenance: "ai_drafted",
  reviewer: OWNER,
  prompt: `A ribbon is ${statement + 4} cubes long and a string is ${statement + 6} cubes long. Which one is longer?`,
  choices: [
    { id: "a", label: "The ribbon" },
    { id: "b", label: "The string" },
    { id: "c", label: "They are the same length" },
    { id: "d", label: "There is no way to tell" },
  ],
  answerKey: "b",
  ...extra,
});

const constructedItem = (skillId, statement, difficulty, extra = {}) => ({
  itemKey: `k12.v3.${skillId}.e${statement}.${difficulty}`,
  skillId,
  evidenceStatement: statement,
  difficulty,
  gradeBand: "1",
  subject: "math",
  provenance: "ai_drafted",
  reviewer: OWNER,
  prompt: "Put the three strips in order from shortest to longest and say how you know.",
  response: { kind: "constructed", exemplar: "Lines the strips up at one end and orders them.", criteria: ["Aligns one end", "Orders all three"] },
  ...extra,
});

/** Four items: MC with IRT, MC without IRT, constructed, MC with IRT in another subject. */
function fixtureBank(overrides = {}) {
  const items = [
    choiceItem(MATH_SKILL, 0, "easier", FIXTURE_IRT),
    choiceItem(MATH_SKILL, 0, "on_level"),
    constructedItem(MATH_SKILL, 0, "harder"),
    choiceItem(CIVICS_SKILL, 0, "easier", { ...FIXTURE_IRT, subject: "social-studies", gradeBand: "4" }),
  ];
  const bank = { bankId: HANDOFF_BANK_ID, version: 3, status: "reviewed", provenance: "ai_drafted", reviewer: OWNER, items };
  return { ...bank, attestation: { reviewer: "owner-attested:2026-11-14", items: items.length, contentSha256: bankContentDigest(items) }, ...overrides };
}
const KEY = {
  ready: `k12.v3.${MATH_SKILL}.e0.easier`,
  noIrt: `k12.v3.${MATH_SKILL}.e0.on_level`,
  constructed: `k12.v3.${MATH_SKILL}.e0.harder`,
  other: `k12.v3.${CIVICS_SKILL}.e0.easier`,
};

const fixtureGraphs = (status = "reviewed") =>
  buildSeedGraphIndex([
    { id: "fixture-graph-math", status, skills: [{ id: MATH_SKILL }] },
    { id: "fixture-graph-civics", skills: [{ id: CIVICS_SKILL }] },
  ]);

const record = (role, reviewerId, decision = "accepted", extra = {}) => ({ role, reviewerId, reviewedAt: "2026-11-15", decision, ...extra });
const QUORUM = [record("subject_specialist", SPECIALIST), record("assessment_reviewer", ADJUDICATOR, "accepted", { reviewedAt: "2026-11-16T09:30:00Z" })];

/**
 * Build a handoff for `bank` and apply human-entered decisions the way a
 * reviewer does: set fields on entries, then regenerate so every derived
 * field, count and digest is recomputed.
 */
function handoffWith(bank, edits = {}, { graphIndex = fixtureGraphs(), release = RELEASE } = {}) {
  const fresh = buildHandoff({ bank, graphIndex, release });
  const previous = parseHandoffFiles(fresh.files).handoff;
  for (const [itemKey, fields] of Object.entries(edits)) {
    assert.ok(previous.entries.has(itemKey), `fixture names an unknown item ${itemKey}`);
    previous.entries.set(itemKey, { ...previous.entries.get(itemKey), ...fields });
  }
  return buildHandoff({ bank, graphIndex, release, previous }).files;
}
const validate = (files, bank, graphIndex = fixtureGraphs()) => validateHandoff({ files, bank, graphIndex });
const editJson = (files, name, edit) => {
  const parsed = JSON.parse(files[name]);
  edit(parsed);
  return { ...files, [name]: `${JSON.stringify(parsed, null, 2)}\n` };
};
const entryOf = (files, subject, itemKey) => JSON.parse(files[`${subject}.json`]).entries.find((e) => e.itemKey === itemKey);

/** The importer's `contentHashOf`, transcribed (as in assessment-bank-import-guard.test.mjs). */
function importerContentHash(bank) {
  const items = [...bank.items]
    .sort((a, b) => a.itemKey.localeCompare(b.itemKey))
    .map((i) => ({ itemKey: i.itemKey, subject: i.subject, skillId: i.skillId, prompt: i.prompt, choices: i.choices, answerKey: i.answerKey, irt: i.irt, ...discoveryHashMaterial(i) }));
  return `sha256:${createHash("sha256").update(JSON.stringify({ bankId: bank.bankId, version: bank.version, items })).digest("hex")}`;
}

async function realSeedGraphIndex() {
  const dist = path.join(repoRoot, "packages/skill-graphs/dist/index.js");
  assert.ok(fs.existsSync(dist), `${dist} is missing: build @aivo/skill-graphs first (a full \`pnpm install\` does)`);
  const graphs = await import(pathToFileURL(dist).href);
  return buildSeedGraphIndex(graphs.SEED_GRAPHS, graphs.normalizeCurriculumSkillId);
}
const readDir = (dir) => Object.fromEntries(fs.readdirSync(dir).sort().map((name) => [name, fs.readFileSync(path.join(dir, name), "utf8")]));

/* ------------------------------ content hash ----------------------------- */

test("the item content hash is the bank digest of that one item: review stamps and key order do not move it, content does", () => {
  const item = choiceItem(MATH_SKILL, 0, "easier", FIXTURE_IRT);
  const hash = itemContentSha256(item);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(hash, bankContentDigest([item]));
  assert.equal(itemContentSha256({ ...item, reviewer: "owner-attested:2027-01-02" }), hash, "a re-stamped review record is not content");
  assert.equal(itemContentSha256(Object.fromEntries(Object.entries(item).reverse())), hash, "key order is not content");
  assert.notEqual(itemContentSha256({ ...item, prompt: `${item.prompt} ` }), hash, "one added space is new content");
  assert.notEqual(itemContentSha256({ ...item, answerKey: "a" }), hash);
  assert.notEqual(itemContentSha256({ ...item, irt: { ...item.irt, b: 0 } }), hash, "IRT parameters are content: new parameters need a new review");
});

test("the subject table pairs every canonical subject with one bank-table spelling, as the contracts canonicalize it", async () => {
  const dist = path.join(repoRoot, "packages/aivo-intelligence-contracts/dist/index.js");
  assert.ok(fs.existsSync(dist), `${dist} is missing: build @aivo/aivo-intelligence-contracts first`);
  const { canonicalizeSubject, SUBJECT_IDS } = await import(pathToFileURL(dist).href);
  assert.deepEqual(Object.keys(BANK_TABLE_SUBJECTS).sort(), [...SUBJECT_IDS].sort(), "every canonical subject, and nothing else");
  assert.deepEqual(Object.values(BANK_TABLE_SUBJECTS).sort(), [...IMPORTABLE_SUBJECTS].sort(), "every bank-table subject exactly once");
  for (const [canonical, stored] of Object.entries(BANK_TABLE_SUBJECTS)) {
    const recognised = canonicalizeSubject(stored);
    // A bank-table spelling the contracts know must canonicalize to its key.
    // One they do not list (today: physical_education) must at least be the
    // canonical id itself in snake_case — never a spelling of another subject.
    if (recognised !== null) assert.equal(recognised, canonical, `${stored} canonicalizes to ${canonical}`);
    else assert.equal(stored, canonical.replaceAll("-", "_"), `${stored} is ${canonical} in snake_case`);
  }
});

/* ------------------------- the state today: candidates -------------------- */

test("a fresh handoff is all candidates with real blockers, and zero accepted derives no bank", () => {
  const bank = fixtureBank();
  const files = handoffWith(bank);
  const result = validate(files, bank);
  assert.deepEqual(result.problems, []);
  assert.equal(result.accepted.length, 0);
  assert.deepEqual(result.report.totals.byDecision, { candidate: 4, accepted: 0, revised: 0, rejected: 0 });
  assert.equal(deriveImportBank(result), null, "nothing accepted: no bank object, so no version can be written");

  const reviewOnly = ["no_assessment_reviewer_adjudication", "no_subject_specialist_review"];
  assert.deepEqual(entryOf(files, "math", KEY.ready).importBlockers, reviewOnly);
  assert.deepEqual(entryOf(files, "math", KEY.noIrt).importBlockers, ["no_assessment_reviewer_adjudication", "no_irt_parameters", "no_subject_specialist_review"]);
  assert.deepEqual(entryOf(files, "math", KEY.constructed).importBlockers, [
    "constructed_response_not_storable", "no_assessment_reviewer_adjudication", "no_irt_parameters", "no_subject_specialist_review",
  ]);
  assert.equal(entryOf(files, "math", KEY.constructed).responseKind, "constructed");
  assert.deepEqual(entryOf(files, "math", KEY.ready).contentReview, { status: "reviewed", reviewer: OWNER });

  // The bank-level label is copied verbatim and accepts nothing.
  const index = JSON.parse(files[HANDOFF_INDEX_FILE]);
  assert.equal(index.schema, HANDOFF_SCHEMA);
  assert.deepEqual(index.bank.review, { status: "reviewed", reviewer: OWNER, attestation: bank.attestation });
  assert.equal(index.bank.contentSha256, bankContentDigest(bank.items));
  assert.deepEqual(index.release, RELEASE);
  assert.equal(index.pools.length, 2);
  assert.ok(index.pools.every((pool) => pool.qualifiedForImport === false));
  assert.deepEqual(index.pools.map((pool) => [pool.scope.subject, pool.scope.gradeGroup, pool.remainingCandidates]), [["math", "k-2", 3], ["social-studies", "3-5", 1]]);
});

test("the blocker vocabulary is closed, sorted and owned", () => {
  assert.deepEqual([...IMPORT_BLOCKERS], [...IMPORT_BLOCKERS].sort());
  for (const code of IMPORT_BLOCKERS) {
    assert.ok(BLOCKER_DEFINITIONS[code].owner.length > 0 && BLOCKER_DEFINITIONS[code].meaning.length > 0, code);
  }
  for (const code of ["no_irt_parameters", "constructed_response_not_storable", "no_subject_specialist_review", "no_assessment_reviewer_adjudication", "graph_skill_unresolved", "graph_skill_draft", "subject_not_importable"]) {
    assert.ok(IMPORT_BLOCKERS.includes(code), code);
  }
});

test("an item free of content blockers is exactly one the import guard accepts", () => {
  const bank = fixtureBank();
  const graphIndex = fixtureGraphs();
  const content = ["constructed_response_not_storable", "no_irt_parameters", "subject_not_importable", "import_guard_refused"];
  for (const item of bank.items) {
    const { graphSkill } = resolveGraphSkill(item.skillId, graphIndex);
    const blockers = importBlockersOf({ item, contentSha256: itemContentSha256(item), graphSkill, reviews: QUORUM, history: [] });
    const guard = unimportableItemProblems({ items: [deriveImportItem(item, graphSkill)] });
    if (!blockers.some((b) => content.includes(b))) assert.deepEqual(guard, [], item.itemKey);
    else assert.ok(blockers.length > 0);
  }
  // A Speech item needs the communication measure and a "speech." skill: neither is invented.
  const speech = choiceItem(MATH_SKILL, 0, "easier", { ...FIXTURE_IRT, subject: "speech" });
  assert.ok(importBlockersOf({ item: speech, contentSha256: itemContentSha256(speech), graphSkill: { id: MATH_SKILL, graphId: "g", graphStatus: "reviewed" }, reviews: QUORUM, history: [] }).includes("subject_not_importable"));
  // A stated but unusable optional field is still refused, under the catch-all.
  const odd = choiceItem(MATH_SKILL, 0, "easier", { ...FIXTURE_IRT, content_language: "not a language tag" });
  assert.deepEqual(importBlockersOf({ item: odd, contentSha256: itemContentSha256(odd), graphSkill: { id: MATH_SKILL, graphId: "g", graphStatus: "reviewed" }, reviews: QUORUM, history: [] }), ["import_guard_refused"]);
});

/* ------------------------------ acceptance ------------------------------- */

test("an accepted multiple-choice item with authored IRT fixture fields is derived into the import bank — and only it", () => {
  const bank = fixtureBank();
  const files = handoffWith(bank, { [KEY.ready]: { importDecision: "accepted", reviews: QUORUM } });
  const result = validate(files, bank);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(entryOf(files, "math", KEY.ready).importBlockers, []);
  const index = JSON.parse(files[HANDOFF_INDEX_FILE]);
  assert.deepEqual(index.totals.byDecision, { candidate: 3, accepted: 1, revised: 0, rejected: 0 });
  assert.deepEqual(index.pools.map((pool) => pool.qualifiedForImport), [true, false]);

  const derived = deriveImportBank(result);
  assert.equal(derived.bankId, "assessment-bank-v3");
  assert.equal(derived.version, "v3.0.0-fixture-2026-11-16");
  assert.equal(derived.version, handoffBankVersion(RELEASE.id));
  assert.equal(derived.items.length, 1);
  assert.equal(derived.reviewedAt, "2026-11-16T09:30:00.000Z", "the latest accepting record");
  assert.match(derived.reviewedBy, /fixture-2026-11-16.*1 item\(s\), 2 reviewer id\(s\)/);
  const [item] = derived.items;
  const source = bank.items.find((i) => i.itemKey === KEY.ready);
  assert.deepEqual(
    { ...item, review: undefined },
    {
      itemKey: KEY.ready, subject: "math", skillId: MATH_SKILL, graphSkillId: MATH_SKILL, gradeBand: "1",
      prompt: source.prompt, choices: source.choices, answerKey: "b",
      irt: FIXTURE_IRT.irt, calibrationMethod: "authored_provisional", calibrationSampleSize: 0, review: undefined,
    },
  );
  assert.equal(item.review.status, "approved");
  assert.equal(item.review.contentSha256, itemContentSha256(source));
  assert.deepEqual(item.review.reviews.map((r) => [r.role, r.reviewerId]), [["subject_specialist", SPECIALIST], ["assessment_reviewer", ADJUDICATOR]]);
  assert.doesNotThrow(() => assertImportableBank(derived), "the v1 / v2 guard accepts the derived bank");
});

test("a canonical subject is stored under the bank tables' spelling", () => {
  const bank = fixtureBank();
  const files = handoffWith(bank, { [KEY.other]: { importDecision: "accepted", reviews: QUORUM } });
  const result = validate(files, bank);
  assert.deepEqual(result.problems, []);
  const derived = deriveImportBank(result);
  assert.deepEqual(derived.items.map((i) => [i.itemKey, i.subject, i.gradeBand]), [[KEY.other, "social_studies", "4"]]);
});

test("accepted without both roles, or with one reviewer in both roles, is refused", () => {
  const bank = fixtureBank();
  const cases = [
    ["no review record at all", [], /accepted without a subject_specialist review record[\s\S]*accepted without an assessment_reviewer review record/],
    ["subject specialist only", [QUORUM[0]], /accepted without an assessment_reviewer review record/],
    ["assessment reviewer only", [QUORUM[1]], /accepted without a subject_specialist review record/],
    ["two subject specialists", [QUORUM[0], record("subject_specialist", SPECIALIST_2)], /accepted without an assessment_reviewer review record/],
    ["one person in both roles", [record("subject_specialist", SPECIALIST), record("assessment_reviewer", SPECIALIST)], /from one reviewer id; two different reviewers are required/],
    ["one person in both roles, different letter case", [record("subject_specialist", SPECIALIST), record("assessment_reviewer", SPECIALIST.toUpperCase())], /from one reviewer id/],
    ["the adjudicator did not accept", [QUORUM[0], record("assessment_reviewer", ADJUDICATOR, "revised")], /accepted without an assessment_reviewer review record[\s\S]*a review record says revised/],
  ];
  for (const [name, reviews, expected] of cases) {
    const files = handoffWith(bank, { [KEY.ready]: { importDecision: "accepted", reviews } });
    const result = validate(files, bank);
    assert.match(result.problems.join("\n"), expected, name);
    assert.ok(result.problems.every((p) => !p.startsWith(KEY.noIrt)), `${name}: only the offending item is named`);
    assert.deepEqual(result.accepted, [], `${name}: nothing is handed to the importer`);
    assert.throws(() => deriveImportBank(result), /did not validate/, name);
    assert.throws(() => assertValidHandoff(result), /refusing the v3 review handoff: \d+ problem\(s\) — nothing was written to the database/, name);
  }
});

test("a review record must name a person: an owner attestation, an AI or system identity and a malformed record are refused", () => {
  assert.deepEqual(reviewRecordProblems(QUORUM[0]), []);
  assert.deepEqual(reviewRecordProblems(QUORUM[1]), []);
  assert.deepEqual(reviewRecordProblems(record("subject_specialist", SPECIALIST, "accepted", { notes: "Key checked against the evidence statement." })), []);
  const refused = [
    [record("subject_specialist", "owner-attested:2026-11-14"), /owner attestation, which is not an item-level review/],
    [record("subject_specialist", "claude-reviewer@fixtures.invalid"), /AI or system identity/],
    [record("assessment_reviewer", "pipeline@fixtures.invalid"), /AI or system identity/],
    [record("assessment_reviewer", "   "), /reviewerId must be a nonblank identifier/],
    [record("curriculum_owner", SPECIALIST), /review role "curriculum_owner" is not one of subject_specialist, assessment_reviewer/],
    [record("subject_specialist", SPECIALIST, "candidate"), /review decision "candidate" is not one of accepted, revised, rejected/],
    [{ ...QUORUM[0], reviewedAt: "2026-02-30" }, /is not a calendar date/],
    [{ ...QUORUM[0], reviewedAt: "last week" }, /reviewedAt must be a date/],
    [{ ...QUORUM[0], approvedBy: "x" }, /unexpected field approvedBy/],
    [{ ...QUORUM[0], notes: "" }, /notes, when present, must be nonblank/],
  ];
  for (const [candidate, expected] of refused) assert.match(reviewRecordProblems(candidate).join("\n"), expected);

  const bank = fixtureBank();
  const files = handoffWith(bank, { [KEY.ready]: { importDecision: "accepted", reviews: [record("subject_specialist", "owner-attested:2026-11-14"), QUORUM[1]] } });
  const result = validate(files, bank);
  assert.match(result.problems.join("\n"), /owner attestation[\s\S]*accepted without a subject_specialist review record/);
  assert.deepEqual(result.accepted, []);
});

test("a content-hash mismatch is refused: an acceptance never covers changed content", () => {
  const bank = fixtureBank();
  const files = handoffWith(bank, { [KEY.ready]: { importDecision: "accepted", reviews: QUORUM } });
  assert.deepEqual(validate(files, bank).problems, []);

  // The bank item is edited after the acceptance was recorded; the handoff is stale.
  const edited = { ...bank, items: bank.items.map((i) => (i.itemKey === KEY.ready ? { ...i, prompt: `${i.prompt} Count the cubes.` } : i)) };
  const stale = validate(files, edited);
  const text = stale.problems.join("\n");
  assert.match(text, /generated against bank content [0-9a-f]{64}, but the bank is [0-9a-f]{64}/);
  assert.match(text, new RegExp(`${KEY.ready.replaceAll(".", "\\.")}: content hash mismatch — the entry names [0-9a-f]{64}, the bank item is [0-9a-f]{64}; its accepted decision does not cover the changed content`));
  assert.deepEqual(stale.accepted, []);

  // Naming the new hash by hand does not carry the approval over either: the digest and derived fields no longer match.
  const forged = editJson(files, "math.json", (shard) => {
    shard.entries.find((e) => e.itemKey === KEY.ready).contentSha256 = itemContentSha256(edited.items.find((i) => i.itemKey === KEY.ready));
  });
  const forgedResult = validate(forged, edited);
  assert.match(forgedResult.problems.join("\n"), /math\.json: sha256 is [0-9a-f]{64}, but handoff\.json records [0-9a-f]{64}/);
  assert.deepEqual(forgedResult.accepted, []);

  // Regenerating is the only way forward, and it returns the item to candidate.
  const regenerated = buildHandoff({ bank: edited, graphIndex: fixtureGraphs(), release: RELEASE, previous: parseHandoffFiles(files).handoff });
  const entry = entryOf(regenerated.files, "math", KEY.ready);
  assert.equal(entry.importDecision, "candidate");
  assert.deepEqual(entry.reviews, []);
  assert.equal(entry.supersedes, itemContentSha256(bank.items[0]));
  assert.deepEqual(entry.history, [{ contentSha256: itemContentSha256(bank.items[0]), importDecision: "accepted", reviews: QUORUM, supersededBy: entry.contentSha256 }]);
  const after = validate(regenerated.files, edited);
  assert.deepEqual(after.problems, []);
  assert.equal(deriveImportBank(after), null, "the approval was not inherited");
});

test("`revised` and `rejected` entries are valid records and are never imported", () => {
  const bank = fixtureBank();
  const files = handoffWith(bank, {
    [KEY.ready]: { importDecision: "accepted", reviews: QUORUM },
    [KEY.noIrt]: { importDecision: "revised", reviews: [record("subject_specialist", SPECIALIST, "revised", { notes: "Two choices can both be argued." })] },
    [KEY.other]: { importDecision: "rejected", reviews: [QUORUM[0], record("assessment_reviewer", ADJUDICATOR, "rejected")] },
  });
  const result = validate(files, bank);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.report.totals.byDecision, { candidate: 1, accepted: 1, revised: 1, rejected: 1 });
  assert.deepEqual(deriveImportBank(result).items.map((i) => i.itemKey), [KEY.ready]);
  assert.ok(entryOf(files, "math", KEY.noIrt).importBlockers.includes("content_rejected_or_revised"));
  assert.ok(entryOf(files, "social-studies", KEY.other).importBlockers.includes("content_rejected_or_revised"));

  // The label must be backed by a record, in both directions.
  const unbacked = validate(handoffWith(bank, { [KEY.other]: { importDecision: "rejected", reviews: [] } }), bank);
  assert.match(unbacked.problems.join("\n"), /importDecision rejected needs a review record whose decision is rejected/);
  const hidden = validate(handoffWith(bank, { [KEY.other]: { importDecision: "candidate", reviews: [record("assessment_reviewer", ADJUDICATOR, "rejected")] } }), bank);
  assert.match(hidden.problems.join("\n"), /a review record says rejected, so importDecision cannot stay candidate/);
});

test("a rejected hash is never accepted again — not by relabelling the entry, not by a pool label, not after the content comes back", () => {
  const bank = fixtureBank();
  const rejection = [QUORUM[0], record("assessment_reviewer", ADJUDICATOR, "rejected")];
  const rejected = handoffWith(bank, { [KEY.ready]: { importDecision: "rejected", reviews: rejection } });
  assert.deepEqual(validate(rejected, bank).problems, []);

  // 1. Relabel the entry while its rejection is on record.
  const relabelled = validate(handoffWith(bank, { [KEY.ready]: { importDecision: "accepted", reviews: rejection } }), bank);
  assert.match(relabelled.problems.join("\n"), /accepted although a review record says rejected/);
  assert.deepEqual(relabelled.accepted, []);

  // 2. A pool-level label: claim the pool qualified / accepted in the index.
  const pooled = editJson(rejected, HANDOFF_INDEX_FILE, (index) => {
    const pool = index.pools.find((p) => p.scope.subject === "math");
    pool.qualifiedForImport = true;
    pool.byDecision = { candidate: 2, accepted: 1, revised: 0, rejected: 0 };
    pool.remainingCandidates = 2;
  });
  const pooledResult = validate(pooled, bank);
  assert.match(pooledResult.problems.join("\n"), /pool math\/k-2 claims .*"qualifiedForImport":true.* but its entries give .*"qualifiedForImport":false.* — a pool label never accepts an item/);
  assert.deepEqual(pooledResult.accepted, []);
  assert.throws(() => deriveImportBank(pooledResult), /did not validate/);
  // ... and a bank-level one: totals that claim an acceptance.
  const totalled = validate(editJson(rejected, HANDOFF_INDEX_FILE, (index) => { index.totals.byDecision.accepted = 1; index.totals.acceptedForImport = 1; }), bank);
  assert.match(totalled.problems.join("\n"), /handoff\.json: totals are .* but the entries give/);
  assert.deepEqual(totalled.accepted, []);

  // 3. The content is revised, then the rejected content returns: its hash is remembered.
  const graphIndex = fixtureGraphs();
  const original = bank.items[0];
  const revisedBank = { ...bank, items: bank.items.map((i) => (i.itemKey === KEY.ready ? { ...i, prompt: `${i.prompt} Use the cubes.` } : i)) };
  const second = buildHandoff({ bank: revisedBank, graphIndex, release: RELEASE, previous: parseHandoffFiles(rejected).handoff });
  assert.deepEqual(validate(second.files, revisedBank).problems, []);
  const third = buildHandoff({ bank, graphIndex, release: RELEASE, previous: parseHandoffFiles(second.files).handoff });
  const back = entryOf(third.files, "math", KEY.ready);
  assert.equal(back.contentSha256, itemContentSha256(original));
  assert.equal(back.importDecision, "candidate");
  assert.deepEqual(back.history.map((h) => h.importDecision), ["rejected", "candidate"]);
  assert.ok(back.importBlockers.includes("content_rejected_or_revised"));
  const previous = parseHandoffFiles(third.files).handoff;
  previous.entries.set(KEY.ready, { ...previous.entries.get(KEY.ready), importDecision: "accepted", reviews: QUORUM });
  const reaccepted = validate(buildHandoff({ bank, graphIndex, release: RELEASE, previous }).files, bank);
  assert.match(reaccepted.problems.join("\n"), /accepted although this exact content hash was rejected or sent back for revision in an earlier revision; a rejected or revised hash is never accepted again/);
  assert.deepEqual(reaccepted.accepted, []);

  // The revised content itself can be reviewed and accepted: it is a different hash.
  const fresh = parseHandoffFiles(second.files).handoff;
  fresh.entries.set(KEY.ready, { ...fresh.entries.get(KEY.ready), importDecision: "accepted", reviews: QUORUM });
  const successor = validate(buildHandoff({ bank: revisedBank, graphIndex, release: RELEASE, previous: fresh }).files, revisedBank);
  assert.deepEqual(successor.problems, []);
  assert.deepEqual(deriveImportBank(successor).items.map((i) => i.itemKey), [KEY.ready]);
});

test("an item that leaves the bank keeps its record, so a rejected hash stays rejected when the item returns", () => {
  const bank = fixtureBank();
  const graphIndex = fixtureGraphs();
  const rejection = [record("subject_specialist", SPECIALIST, "rejected")];
  const first = handoffWith(bank, { [KEY.other]: { importDecision: "rejected", reviews: rejection } });
  const without = { ...bank, items: bank.items.filter((i) => i.itemKey !== KEY.other) };
  const second = buildHandoff({ bank: without, graphIndex, release: RELEASE, previous: parseHandoffFiles(first).handoff });
  assert.deepEqual(validate(second.files, without).problems, []);
  assert.deepEqual(JSON.parse(second.files[HANDOFF_INDEX_FILE]).retired.map((r) => [r.itemKey, r.subject, r.importDecision]), [[KEY.other, "social-studies", "rejected"]]);
  assert.equal(Object.hasOwn(second.files, "social-studies.json"), false);

  const third = buildHandoff({ bank, graphIndex, release: RELEASE, previous: parseHandoffFiles(second.files).handoff });
  assert.deepEqual(validate(third.files, bank).problems, []);
  const returned = entryOf(third.files, "social-studies", KEY.other);
  assert.equal(returned.importDecision, "rejected", "identical content resumes its recorded decision");
  assert.deepEqual(returned.reviews, rejection);
  assert.deepEqual(JSON.parse(third.files[HANDOFF_INDEX_FILE]).retired, []);
});

/* ------------------------------ graph skills ----------------------------- */

test("an unknown, ambiguous or draft graph skill blocks the import, and accepting such an item is refused", () => {
  const bank = fixtureBank();
  assert.deepEqual(resolveGraphSkill(MATH_SKILL, fixtureGraphs()), { graphSkill: { id: MATH_SKILL, graphId: "fixture-graph-math", graphStatus: "reviewed" }, reason: null });
  assert.deepEqual(resolveGraphSkill(CIVICS_SKILL, fixtureGraphs()).graphSkill, { id: CIVICS_SKILL, graphId: "fixture-graph-civics", graphStatus: "legacy" });

  const unknown = buildSeedGraphIndex([{ id: "fixture-graph-civics", skills: [{ id: CIVICS_SKILL }] }]);
  const unknownFiles = handoffWith(bank, { [KEY.ready]: { importDecision: "accepted", reviews: QUORUM } }, { graphIndex: unknown });
  const unknownEntry = entryOf(unknownFiles, "math", KEY.ready);
  assert.equal(unknownEntry.graphSkill, null);
  assert.match(unknownEntry.graphSkillReason, /is not a skill of any seed graph/);
  assert.deepEqual(unknownEntry.importBlockers, ["graph_skill_unresolved"]);
  const unknownResult = validate(unknownFiles, bank, unknown);
  assert.match(unknownResult.problems.join("\n"), /accepted with open import blocker\(s\): graph_skill_unresolved/);
  assert.deepEqual(unknownResult.accepted, []);

  const draft = fixtureGraphs("draft");
  const draftFiles = handoffWith(bank, { [KEY.ready]: { importDecision: "accepted", reviews: QUORUM } }, { graphIndex: draft });
  assert.deepEqual(entryOf(draftFiles, "math", KEY.ready).graphSkill, { id: MATH_SKILL, graphId: "fixture-graph-math", graphStatus: "draft" });
  const draftResult = validate(draftFiles, bank, draft);
  assert.match(draftResult.problems.join("\n"), /accepted with open import blocker\(s\): graph_skill_draft/);
  assert.deepEqual(draftResult.accepted, []);

  // Two seed graphs defining one id: never picked between.
  const twice = buildSeedGraphIndex([{ id: "graph-one", skills: [{ id: MATH_SKILL }] }, { id: "graph-two", skills: [{ id: MATH_SKILL }] }]);
  assert.deepEqual(resolveGraphSkill(MATH_SKILL, twice), { graphSkill: null, reason: `skillId ${MATH_SKILL} is defined by more than one seed graph (graph-one, graph-two)` });

  // A handoff generated against other graphs is refused by the importer's own resolution.
  const reviewedFiles = handoffWith(bank, { [KEY.ready]: { importDecision: "accepted", reviews: QUORUM } });
  const moved = validate(reviewedFiles, bank, draft);
  assert.match(moved.problems.join("\n"), /graphSkill is .*"graphStatus":"reviewed".*, but the bank and seed graphs give .*"graphStatus":"draft"/);
  assert.deepEqual(moved.accepted, []);
});

/* ------------------------- what the tables cannot hold -------------------- */

test("a constructed response and a missing IRT statement are refused with their blocker, even with a full review", () => {
  const bank = fixtureBank();
  const constructed = validate(handoffWith(bank, { [KEY.constructed]: { importDecision: "accepted", reviews: QUORUM } }), bank);
  const constructedText = constructed.problems.join("\n");
  assert.match(constructedText, /accepted with open import blocker\(s\): constructed_response_not_storable, no_irt_parameters/);
  assert.match(constructedText, /no answer choices \/ answer key \(choices \/ answer_key are NOT NULL: the tables hold multiple-choice items only\) \(accepted\)/, "the import guard's own words");
  assert.deepEqual(constructed.accepted, []);

  const noIrt = validate(handoffWith(bank, { [KEY.noIrt]: { importDecision: "accepted", reviews: QUORUM } }), bank);
  const noIrtText = noIrt.problems.join("\n");
  assert.match(noIrtText, /accepted with open import blocker\(s\): no_irt_parameters/);
  assert.match(noIrtText, /no IRT parameters \(irt_a \/ irt_b are NOT NULL\) \(accepted\)/);
  assert.deepEqual(noIrt.accepted, []);

  // Parameters with no statement of how they were obtained are not importable either: nothing is defaulted.
  const unlabelled = { ...bank, items: bank.items.map((i) => (i.itemKey === KEY.ready ? { ...i, calibrationMethod: undefined } : i)) };
  delete unlabelled.items[0].calibrationMethod;
  unlabelled.attestation = { ...bank.attestation, contentSha256: bankContentDigest(unlabelled.items) };
  const unlabelledResult = validate(handoffWith(unlabelled, { [KEY.ready]: { importDecision: "accepted", reviews: QUORUM } }), unlabelled);
  assert.match(unlabelledResult.problems.join("\n"), /accepted with open import blocker\(s\): no_irt_parameters/);
  assert.deepEqual(unlabelledResult.accepted, []);
});

/* ----------------------------- cross-validation -------------------------- */

test("a shard digest mismatch, a missing or extra entry, an unlisted file and hand-edited derived fields are all refused", () => {
  const bank = fixtureBank();
  const files = handoffWith(bank, { [KEY.ready]: { importDecision: "accepted", reviews: QUORUM } });

  // The shard changes by one byte after the index recorded its digest.
  const touched = validate({ ...files, "math.json": files["math.json"].replace("\n}\n", "\n}\n\n") }, bank);
  assert.match(touched.problems.join("\n"), /math\.json: sha256 is [0-9a-f]{64}, but handoff\.json records [0-9a-f]{64} — the shard was edited or replaced after the index was written/);
  assert.deepEqual(touched.accepted, []);
  // ... but a checkout that only converted line endings validates.
  assert.deepEqual(validate(Object.fromEntries(Object.entries(files).map(([n, t]) => [n, t.replaceAll("\n", "\r\n")])), bank).problems, []);

  // An entry removed from a shard (digest fixed up by hand): the bank item has no entry.
  const dropEntry = (source, itemKey) => {
    const shard = JSON.parse(source["math.json"]);
    shard.entries = shard.entries.filter((e) => e.itemKey !== itemKey);
    const text = `${JSON.stringify(shard, null, 2)}\n`;
    const withShard = { ...source, "math.json": text };
    return editJson(withShard, HANDOFF_INDEX_FILE, (index) => { index.shards.find((s) => s.subject === "math").sha256 = createHash("sha256").update(text).digest("hex"); });
  };
  const missing = validate(dropEntry(files, KEY.noIrt), bank);
  assert.match(missing.problems.join("\n"), new RegExp(`${KEY.noIrt.replaceAll(".", "\\.")}: bank item has no handoff entry`));
  assert.deepEqual(missing.accepted, []);

  // The bank lost an item the handoff still lists.
  const smaller = { ...bank, items: bank.items.filter((i) => i.itemKey !== KEY.noIrt) };
  const extra = validate(files, smaller);
  assert.match(extra.problems.join("\n"), new RegExp(`${KEY.noIrt.replaceAll(".", "\\.")}: handoff entry names an item the bank does not hold`));
  assert.deepEqual(extra.accepted, []);

  // The layout is closed.
  assert.match(validate({ ...files, "notes.json": "{}\n" }, bank).problems.join("\n"), /notes\.json: unlisted file in the handoff directory/);
  const noShard = { ...files };
  delete noShard["social-studies.json"];
  assert.match(validate(noShard, bank).problems.join("\n"), /social-studies\.json: missing shard/);
  assert.match(validate({ "math.json": files["math.json"] }, bank).problems.join("\n"), /handoff\.json: missing/);

  // Blockers emptied by hand (digest fixed up): recomputed, never trusted.
  const emptied = (() => {
    const shard = JSON.parse(files["math.json"]);
    const entry = shard.entries.find((e) => e.itemKey === KEY.constructed);
    entry.importBlockers = [];
    entry.importDecision = "accepted";
    entry.reviews = QUORUM;
    const text = `${JSON.stringify(shard, null, 2)}\n`;
    return editJson({ ...files, "math.json": text }, HANDOFF_INDEX_FILE, (index) => { index.shards.find((s) => s.subject === "math").sha256 = createHash("sha256").update(text).digest("hex"); });
  })();
  const emptiedResult = validate(emptied, bank);
  assert.match(emptiedResult.problems.join("\n"), /importBlockers is \[\], but the item computes \["constructed_response_not_storable","no_irt_parameters"\]/);
  assert.deepEqual(emptiedResult.accepted, []);

  // The bank-level record must be the bank's, verbatim.
  const relabelled = validate(editJson(files, HANDOFF_INDEX_FILE, (index) => { index.bank.review.reviewer = "owner-attested:2026-12-01"; }), bank);
  assert.match(relabelled.problems.join("\n"), /bank\.review must copy the bank's review record verbatim/);

  // A release id the bank version cannot carry.
  for (const id of ["has.dot", "has space", "x".repeat(40)]) {
    const bad = validate(editJson(files, HANDOFF_INDEX_FILE, (index) => { index.release.id = id; }), bank);
    assert.match(bad.problems.join("\n"), /release\.id/, id);
    assert.deepEqual(bad.accepted, []);
  }
});

test("validation failures name every offending item and the printed list is capped like the import guard's", () => {
  const items = Array.from({ length: 45 }, (_, n) => choiceItem(MATH_SKILL, n, "easier", FIXTURE_IRT));
  const bank = { ...fixtureBank(), items, attestation: undefined };
  delete bank.attestation;
  const edits = Object.fromEntries(items.map((i) => [i.itemKey, { importDecision: "accepted", reviews: [QUORUM[0]] }]));
  const result = validate(handoffWith(bank, edits), bank);
  for (const item of items) assert.ok(result.problems.some((p) => p.startsWith(`${item.itemKey}: accepted without an assessment_reviewer review record`)), item.itemKey);
  let message = "";
  try { assertValidHandoff(result); } catch (error) { message = error.message; }
  assert.match(message, /refusing the v3 review handoff: 45 problem\(s\) — nothing was written to the database:/);
  assert.equal(message.split("\n").filter((line) => line.startsWith("  - ")).length, 40);
  assert.match(message, /\.\.\. and 5 more$/);
});

/* -------------------------------- decisions ------------------------------ */

test("a decisions file is applied only to the exact content hash it names", () => {
  const bank = fixtureBank();
  const handoff = parseHandoffFiles(handoffWith(bank)).handoff;
  const hash = itemContentSha256(bank.items[0]);
  const decisions = (list) => ({ schema: HANDOFF_DECISIONS_SCHEMA, decisions: list });

  const applied = applyDecisions(handoff, decisions([{ itemKey: KEY.ready, contentSha256: hash, importDecision: "accepted", reviews: QUORUM }]));
  assert.deepEqual(applied.problems, []);
  const files = buildHandoff({ bank, graphIndex: fixtureGraphs(), release: RELEASE, previous: applied.handoff }).files;
  const result = validate(files, bank);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(deriveImportBank(result).items.map((i) => i.itemKey), [KEY.ready]);

  // Records accumulate: the specialist first, the adjudicator later; an identical record is not doubled.
  const first = applyDecisions(handoff, decisions([{ itemKey: KEY.ready, contentSha256: hash, reviews: [QUORUM[0]] }]));
  const second = applyDecisions(first.handoff, decisions([{ itemKey: KEY.ready, contentSha256: hash, importDecision: "accepted", reviews: QUORUM }]));
  assert.deepEqual(second.handoff.entries.get(KEY.ready).reviews, QUORUM);

  const other = applyDecisions(handoff, decisions([{ itemKey: KEY.ready, contentSha256: "0".repeat(64), importDecision: "accepted", reviews: QUORUM }]));
  assert.equal(other.handoff, null);
  assert.match(other.problems.join("\n"), /the decision names content 0{64}, but the item is [0-9a-f]{64} — a decision covers only the exact content that was reviewed/);
  assert.match(applyDecisions(handoff, decisions([{ itemKey: "k12.v3.no.such.item.e0.easier", contentSha256: hash }])).problems.join("\n"), /the handoff has no entry for this item/);
  assert.match(applyDecisions(handoff, { schema: "other", decisions: [] }).problems.join("\n"), /schema must be/);
});

/* -------------------------------- revocation ----------------------------- */

test("withdrawing the review derives the identical content with the claim removed", () => {
  const bank = fixtureBank();
  const result = validate(handoffWith(bank, { [KEY.ready]: { importDecision: "accepted", reviews: QUORUM }, [KEY.other]: { importDecision: "accepted", reviews: QUORUM } }), bank);
  assert.deepEqual(result.problems, []);
  const approved = deriveImportBank(result);
  const withdrawn = deriveImportBank(result, { withdrawReview: true });
  assert.equal(withdrawn.version, approved.version);
  assert.equal(importerContentHash(withdrawn), importerContentHash(approved), "same frozen content hash: the frozen-identical path applies");
  assert.deepEqual(withdrawn.items.map((i) => i.review.status), ["pending_human_review", "pending_human_review"]);
  assert.equal(withdrawn.contentReview.status, "pending_human_review");
  assert.equal(withdrawn.reviewedAt, null);
  assert.match(withdrawn.reviewedBy, /^PENDING — review claim withdrawn/);
  assert.deepEqual(approved.items.map((i) => i.review.status), ["approved", "approved"]);
  assert.doesNotThrow(() => assertImportableBank(withdrawn));
});

/* ------------------------------ the real handoff -------------------------- */

test("the tracked handoff validates against the tracked bank: 0 accepted, 18,810 candidates, nothing to import", async () => {
  const bank = readBankV3(repoRoot);
  const result = validateHandoff({
    files: readDir(REAL_HANDOFF_DIR),
    bank,
    graphIndex: await realSeedGraphIndex(),
    calibrationFiles: readDir(REAL_CALIBRATION_DIR),
  });
  assert.deepEqual(result.problems, []);
  assert.equal(bank.items.length, 18810);
  const { totals } = result.report;
  assert.equal(totals.items, 18810);
  assert.deepEqual(totals.byDecision, { candidate: 18810, accepted: 0, revised: 0, rejected: 0 });
  assert.deepEqual(totals.byResponseKind, { constructed: 18609, multiple_choice: 201 });
  assert.deepEqual(totals.byCalibrationStatus, { provisionally_calibrated: 18810, field_calibrated: 0, uncalibrated: 0 });
  assert.deepEqual(totals.byBlocker, {
    constructed_response_not_storable: 18609,
    content_rejected_or_revised: 0,
    graph_skill_draft: 0,
    graph_skill_unresolved: 0,
    import_guard_refused: 0,
    no_assessment_reviewer_adjudication: 18810,
    no_irt_parameters: 0,
    no_subject_specialist_review: 18810,
    reviews_not_independent: 0,
    subject_not_importable: 684,
  });
  assert.equal(totals.readyButNotAccepted, 0);
  assert.equal(result.accepted.length, 0);
  assert.equal(deriveImportBank(result), null);
  assert.equal(result.report.pools.length, 64);
  assert.ok(result.report.pools.every((pool) => pool.qualifiedForImport === false && pool.remainingCandidates === pool.items));
  assert.equal(result.report.handoff.bankContentSha256, bank.attestation.contentSha256, "generated against the attested content");
  assert.equal(result.report.handoff.bankContentSha256, bankContentDigest(bank.items));
  // The owner attestation is recorded and grants nothing.
  assert.deepEqual(result.handoff.index.bank.review, { status: "reviewed", reviewer: "owner-attested:2026-11-06", attestation: bank.attestation });
  for (const entry of result.handoff.entries.values()) {
    assert.equal(entry.calibrationStatus, "provisionally_calibrated");
    assert.equal(entry.importDecision, "candidate");
    assert.deepEqual(entry.reviews, []);
  }
});

test("calibration artifact integration: supplies IRT without modifying bank items and refuses hash drift or parameter tampering", async () => {
  requireTsx();
  const graphIndex = await realSeedGraphIndex();
  const bareItem = choiceItem(MATH_SKILL, 0, "easier"); // no inline irt/calibrationMethod
  const bareItems = [bareItem, constructedItem(MATH_SKILL, 0, "harder")];
  const bareBank = {
    ...fixtureBank(),
    items: bareItems,
    attestation: { reviewer: "owner-attested:2026-11-14", items: bareItems.length, contentSha256: bankContentDigest(bareItems) },
  };
  const cal = buildCalibrationArtifact({ bank: bareBank });
  const calibrationByItem = new Map(cal.entries.map((e) => [e.itemKey, e]));
  const fresh = buildHandoff({ bank: bareBank, graphIndex, release: RELEASE, calibrationByItem });
  const prev = parseHandoffFiles(fresh.files).handoff;
  prev.entries.set(bareItem.itemKey, { ...prev.entries.get(bareItem.itemKey), importDecision: "accepted", reviews: QUORUM });
  const handoff = buildHandoff({ bank: bareBank, graphIndex, release: RELEASE, previous: prev, calibrationByItem });

  const validated = validateHandoff({ files: handoff.files, bank: bareBank, graphIndex, calibrationFiles: cal.files });
  assert.deepEqual(validated.problems, []);
  assert.deepEqual(validated.report.totals.byCalibrationStatus, { provisionally_calibrated: 2, field_calibrated: 0, uncalibrated: 0 });
  const derived = deriveImportBank(validated);
  assert.equal(derived.items.length, 1);
  // Grade 1 easier => baseB = (1-4)*0.55 = -1.65, offset = -0.30 => -1.95; a = 1.0, c = 0.2.
  assert.deepEqual(derived.items[0].irt, { a: 1.0, b: -1.95, c: 0.2 });
  assert.equal(derived.items[0].calibrationMethod, "authored_provisional");
  assert.equal(derived.items[0].calibrationSampleSize, 0);

  // Tampering with calibration entry parameters fails closed on both lib and CLI.
  const tamperedCalFiles = editJson(cal.files, "math.json", (shard) => {
    shard.entries[0].irt.b = 0.5;
  });
  const tamperedResult = validateHandoff({ files: handoff.files, bank: bareBank, graphIndex, calibrationFiles: tamperedCalFiles });
  assert.match(tamperedResult.problems.join("\n"), /calibration: /);
  assert.deepEqual(tamperedResult.accepted, []);

  // Changing bank prompt invalidates the calibration contentSha256 and refuses.
  const editedBank = {
    ...bareBank,
    items: bareBank.items.map((it) => (it.itemKey === bareItem.itemKey ? { ...it, prompt: `${it.prompt} Count carefully.` } : it)),
  };
  const driftResult = validateHandoff({ files: handoff.files, bank: editedBank, graphIndex, calibrationFiles: cal.files });
  assert.match(driftResult.problems.join("\n"), /calibration: .*bank item is [0-9a-f]{64}|content hash mismatch/);
  assert.deepEqual(driftResult.accepted, []);

  // CLI validation with --calibration validates cleanly and refuses tampered calibration before touching DB.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v3-cal-cli-"));
  const bankDir = path.join(dir, "bank");
  const handoffDir = path.join(dir, "handoff");
  const calDir = path.join(dir, "cal");
  const badCalDir = path.join(dir, "bad-cal");
  for (const d of [bankDir, handoffDir, calDir, badCalDir]) fs.mkdirSync(d);
  for (const [name, text] of Object.entries(bankV3Files(bareBank))) fs.writeFileSync(path.join(bankDir, name), text);
  for (const [name, text] of Object.entries(handoff.files)) fs.writeFileSync(path.join(handoffDir, name), text);
  for (const [name, text] of Object.entries(cal.files)) fs.writeFileSync(path.join(calDir, name), text);
  for (const [name, text] of Object.entries(tamperedCalFiles)) fs.writeFileSync(path.join(badCalDir, name), text);

  const okCli = runImporter(["--v3-handoff", handoffDir, "--bank", bankDir, "--calibration", calDir, "--validate-only"]);
  assert.equal(okCli.status, 0, `${okCli.stdout}\n${okCli.stderr}`);
  assert.match(okCli.stdout, /calibration status: provisionally_calibrated 2, field_calibrated 0, uncalibrated 0/);
  assert.match(okCli.stdout, /1 accepted item\(s\) of 2/);

  const badCli = runImporter(["--v3-handoff", handoffDir, "--bank", bankDir, "--calibration", badCalDir, "--validate-only"]);
  assert.equal(badCli.status, 1, `${badCli.stdout}\n${badCli.stderr}`);
  assert.match(badCli.stderr, /calibration:/);
});

/* ---------------------------------- the CLI ------------------------------ */

const cliEnv = () => {
  const env = { ...process.env };
  delete env.DATABASE_URL; // these runs must not need, or reach, a database
  return env;
};
const runImporter = (args) => spawnSync(TSX, [IMPORTER, ...args], { cwd: dbRoot, env: cliEnv(), encoding: "utf8", timeout: 180_000 });
const requireTsx = () => assert.ok(fs.existsSync(TSX), `${TSX} is missing: run \`pnpm install\` (tsx is a @aivo/db devDependency)`);

function writeFixture(bank, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v3-handoff-"));
  const bankDir = path.join(dir, "bank");
  const handoffDir = path.join(dir, "handoff");
  fs.mkdirSync(bankDir);
  fs.mkdirSync(handoffDir);
  for (const [name, text] of Object.entries(bankV3Files(bank))) fs.writeFileSync(path.join(bankDir, name), text);
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(handoffDir, name), text);
  return { dir, bankDir, handoffDir };
}

test("CLI: the tracked handoff is a successful no-op without a database — report, 'nothing accepted for import', exit 0", () => {
  requireTsx();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v3-handoff-report-"));
  const reportFile = path.join(dir, "report.json");
  const run = runImporter(["--v3-handoff", REAL_HANDOFF_DIR, "--bank", REAL_BANK_DIR, "--calibration", REAL_CALIBRATION_DIR, "--validate-only", "--report", reportFile]);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  assert.match(run.stdout, /items 18810: candidate 18810, accepted 0, revised 0, rejected 0/);
  assert.match(run.stdout, /calibration status: provisionally_calibrated 18810, field_calibrated 0, uncalibrated 0/);
  assert.match(run.stdout, /nothing accepted for import: 0 of 18810 item\(s\) are accepted in handoff release k12-7-2026-11-16 — no bank version was written and no database connection was made\./);
  const report = JSON.parse(fs.readFileSync(reportFile, "utf8"));
  assert.equal(report.ok, true);
  assert.equal(report.outcome, "nothing_accepted");
  assert.equal(report.derived, null);
  assert.deepEqual(report.totals.byDecision, { candidate: 18810, accepted: 0, revised: 0, rejected: 0 });
  assert.deepEqual(report.totals.byCalibrationStatus, { provisionally_calibrated: 18810, field_calibrated: 0, uncalibrated: 0 });

  // Without --validate-only (and using auto-detected sibling calibration dir) the run is the same no-op: zero accepted never needs a database.
  const direct = runImporter(["--v3-handoff", REAL_HANDOFF_DIR, "--bank", REAL_BANK_DIR]);
  assert.equal(direct.status, 0, `${direct.stdout}\n${direct.stderr}`);
  assert.match(direct.stdout, /nothing accepted for import: 0 of 18810/);
  assert.doesNotMatch(`${direct.stdout}${direct.stderr}`, /DATABASE_URL|ECONNREFUSED/);
});

test("CLI: an accepted fixture validates and derives; an invalid revision is refused before any database access", async () => {
  requireTsx();
  const bank = fixtureBank();
  // The CLI resolves graph skills from the real seed graphs, so the fixture is generated against them.
  const graphIndex = await realSeedGraphIndex();
  assert.notEqual(resolveGraphSkill(MATH_SKILL, graphIndex).graphSkill, null, `${MATH_SKILL} is a real seed-graph skill`);

  const accepted = handoffWith(bank, { [KEY.ready]: { importDecision: "accepted", reviews: QUORUM } }, { graphIndex });
  const good = writeFixture(bank, accepted);
  const ok = runImporter(["--v3-handoff", good.handoffDir, "--bank", good.bankDir, "--validate-only", "--report", path.join(good.dir, "report.json")]);
  assert.equal(ok.status, 0, `${ok.stdout}\n${ok.stderr}`);
  assert.match(ok.stdout, /derived assessment-bank-v3@v3\.0\.0-fixture-2026-11-16: 1 accepted item\(s\) of 4, review_state=approved, hash sha256:[0-9a-f]{64}\./);
  assert.match(ok.stdout, /validate-only: no database connection was made and nothing was written\./);
  const report = JSON.parse(fs.readFileSync(path.join(good.dir, "report.json"), "utf8"));
  assert.deepEqual({ ...report.derived, contentHash: undefined }, { bankId: "assessment-bank-v3", version: "v3.0.0-fixture-2026-11-16", items: 1, contentHash: undefined, reviewState: "approved" });
  const derived = deriveImportBank(validateHandoff({ files: accepted, bank, graphIndex }));
  assert.equal(report.derived.contentHash, importerContentHash(derived), "the importer hashes the derived bank like any other bank");

  // An import (no --validate-only) of an accepted fixture needs the database — and says so instead of guessing one.
  const needsDb = runImporter(["--v3-handoff", good.handoffDir, "--bank", good.bankDir]);
  assert.equal(needsDb.status, 1);
  assert.match(needsDb.stderr, /DATABASE_URL is required/);

  // The same handoff with one reviewer in both roles: refused on the CLI exactly as in the lib.
  const invalid = handoffWith(bank, { [KEY.ready]: { importDecision: "accepted", reviews: [record("subject_specialist", SPECIALIST), record("assessment_reviewer", SPECIALIST)] } }, { graphIndex });
  const bad = writeFixture(bank, invalid);
  const env = { ...process.env, DATABASE_URL: "postgres://v3-handoff@127.0.0.1:1/none" }; // nothing listens on port 1
  const refused = spawnSync(TSX, [IMPORTER, "--v3-handoff", bad.handoffDir, "--bank", bad.bankDir, "--report", path.join(bad.dir, "report.json")], { cwd: dbRoot, env, encoding: "utf8", timeout: 180_000 });
  assert.equal(refused.status, 1, `${refused.stdout}\n${refused.stderr}`);
  assert.match(refused.stderr, /refusing the v3 review handoff: \d+ problem\(s\) — nothing was written to the database:/);
  assert.match(refused.stderr, new RegExp(`${KEY.ready.replaceAll(".", "\\.")}: accepted with the subject_specialist and assessment_reviewer records from one reviewer id`));
  assert.doesNotMatch(`${refused.stdout}${refused.stderr}`, /ECONNREFUSED|connect/i, "never reached the database");
  const refusedReport = JSON.parse(fs.readFileSync(path.join(bad.dir, "report.json"), "utf8"));
  assert.equal(refusedReport.ok, false);
  assert.equal(refusedReport.outcome, "refused");
  assert.equal(refusedReport.derived, null);
  assert.deepEqual(refusedReport.problems, validateHandoff({ files: invalid, bank, graphIndex }).problems, "the CLI and the lib report the same problems");

  // Usage errors are refusals too.
  const usage = runImporter(["--v3-handoff", good.handoffDir]);
  assert.equal(usage.status, 1);
  assert.match(usage.stderr, /usage: import-assessment-bank\.ts --v3-handoff <handoffDir> --bank <v3BankDir>/);
  assert.match(runImporter(["--v3-handoff", good.handoffDir, "--bank", good.bankDir, "--force"]).stderr, /unknown argument --force/);
});

test("the edited importer still computes the shipped v1 / v2 content hashes and review states", () => {
  requireTsx();
  // The hashes the importer stored for the shipped banks before this change
  // (pinned independently in assessment-bank-import-guard.test.mjs).
  const shipped = {
    "assessment-bank-v1.json": { contentHash: "sha256:1af80d398bd5c141d974abd5161c1ef09f30df407f98eb2e42bb677c7ef1e52c", reviewState: "approved", items: 12 },
    "assessment-bank-v2.json": { contentHash: "sha256:3e29d98d49f1f03414f16fdaac48ee54c3e510c64b787052c167b6b2b23d94aa", reviewState: "approved", items: 321 },
  };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "v3-handoff-probe-"));
  const probe = path.join(dir, "probe.mts");
  fs.writeFileSync(probe, `
    import { readFileSync } from "node:fs";
    import { pathToFileURL } from "node:url";
    const [importer, ...banks] = process.argv.slice(2);
    const m = await import(pathToFileURL(importer).href);
    const out: Record<string, unknown> = {};
    for (const file of banks) {
      const bank = JSON.parse(readFileSync(file, "utf8"));
      out[file.split("/").pop()!] = { contentHash: m.contentHashOf(bank), reviewState: m.computeReviewState(bank), items: bank.items.length };
    }
    console.log(JSON.stringify(out));
  `);
  const banks = Object.keys(shipped).map((name) => path.join(repoRoot, "packages/item-bank/data", name));
  const run = spawnSync(TSX, [probe, IMPORTER, ...banks], { cwd: dbRoot, env: cliEnv(), encoding: "utf8", timeout: 120_000 });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout), shipped);

  // The single-file CLI is unchanged: one path, DATABASE_URL required, no option parsing in the way.
  const noUrl = runImporter([banks[0]]);
  assert.notEqual(noUrl.status, 0);
  assert.match(noUrl.stderr, /DATABASE_URL is required/);
  const noFile = runImporter([]);
  assert.notEqual(noFile.status, 0);
  assert.match(noFile.stderr, /usage: import-assessment-bank\.ts <bank\.json>/);
});
