/**
 * Versioned selection (contract §1.9 + §6; review B2; critic S1).
 *
 *   1. LEGACY REPLAY. A session with no `bankParams.selectionVersion` must
 *      rebuild the byte-identical snapshot it started on — its pinned
 *      `itemPoolSnapshotHash` is re-verified on every respond/finalize. The
 *      hashes below were computed with the selection code at fbaf87393
 *      (before coverage-blueprint selection existed) over the checked-in v2
 *      bank; they must never move.
 *   2. The B2 defect, reproduced on the legacy path: a Grade-7 learner's
 *      math/reading pool is G6/G7 only (no G4/G5 probe), and 12 of 36 items
 *      are science / social studies.
 *   3. `discovery-v1`: the same learner gets a Grade 3-6 prerequisite ladder
 *      in math and reading, zero science / social studies, SEL only as
 *      in-window items tagged sel_task (tag only: scoring exclusion is
 *      Phase 3's), no speech tasks — and the tags
 *      (section, role, gradeBand) never enter the snapshot hash.
 *
 * Runs the REAL loader + selection over the v2 JSON through a drizzle-shaped
 * fake (test/helpers/bank-json-db.ts): no Postgres needed.
 */
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  buildBaselineSnapshotFromDb,
  clearBankCacheForTest,
  type BuildFromDbParams,
} from "../src/services/assessment-bank-db.js";
import { resolveBaselineSnapshot } from "../src/services/baseline-bank-provider.js";
import { computeSnapshotHash, type BankSnapshot, type ScoredBankItem } from "../src/services/baseline-bank.js";
import { assessSnapshotCoverage, BankInsufficientError, parseGrade } from "../src/services/baseline-bank-readiness.js";
import { DISCOVERY_COVERAGE_BLUEPRINT_V1 } from "../src/services/discovery-coverage-blueprint.js";
import { bankRowsFromJson, fakeBankDb, readBankJson } from "./helpers/bank-json-db.js";

const originalEnv = process.env.NODE_ENV;
beforeEach(() => {
  process.env.NODE_ENV = "test";
  clearBankCacheForTest();
});
afterEach(() => {
  process.env.NODE_ENV = originalEnv;
  clearBankCacheForTest();
});

const V2_ROWS = bankRowsFromJson(readBankJson());

function v2Db(rows: any[] = V2_ROWS) {
  return fakeBankDb([{ id: "v2id", version: "v2.0.0", reviewState: "approved" }], { v2id: rows }).db;
}

async function build(params: BuildFromDbParams, rows?: any[]): Promise<BankSnapshot> {
  clearBankCacheForTest();
  const snap = await buildBaselineSnapshotFromDb(v2Db(rows), params);
  assert.ok(snap, "the v2 bank serves");
  return snap!;
}

const gradeOf = (it: ScoredBankItem) => {
  // Legacy items carry no gradeBand; v2 item keys are `<subject>-<grade>-…`.
  const fromKey = it.baseline.id.split("-")[1];
  return parseGrade(it.baseline.gradeBand ?? (fromKey === "k" ? "K" : fromKey));
};
const bySubject = (snap: BankSnapshot, subject: string) => snap.items.filter((it) => it.baseline.subjectId === subject);

/* ------------------------------ 1. legacy ------------------------------ */

/** Computed at fbaf87393 (pre-change selection) — see file header. */
const LEGACY_PINNED_HASHES: Record<string, string> = {
  "legacy-pin-learner-a|null": "fnv1a64-630236b6181653bc",
  "legacy-pin-learner-a|K": "fnv1a64-5feaa5b8bd026282",
  "legacy-pin-learner-a|3": "fnv1a64-cc29ae1ef250eaf2",
  "legacy-pin-learner-a|7": "fnv1a64-d5c54759e32173dc",
  "legacy-pin-learner-a|Grade 10": "fnv1a64-69f6ad311afd8c51",
  "legacy-pin-learner-a|12": "fnv1a64-14ad995967b1b7b7",
  "5f0c3a52-7a4e-4d0b-9a55-1c2b3d4e5f60|null": "fnv1a64-cf080419aa25c399",
  "5f0c3a52-7a4e-4d0b-9a55-1c2b3d4e5f60|K": "fnv1a64-3d95904aae4c824c",
  "5f0c3a52-7a4e-4d0b-9a55-1c2b3d4e5f60|3": "fnv1a64-03c88229a9b31058",
  "5f0c3a52-7a4e-4d0b-9a55-1c2b3d4e5f60|7": "fnv1a64-1d9d3f7b63a1c173",
  "5f0c3a52-7a4e-4d0b-9a55-1c2b3d4e5f60|Grade 10": "fnv1a64-99022b140321bee3",
  "5f0c3a52-7a4e-4d0b-9a55-1c2b3d4e5f60|12": "fnv1a64-1114d9953ae923fa",
};

test("legacy selection (no selectionVersion) replays byte-identically: pinned pre-change hashes still verify", async () => {
  for (const [key, pinned] of Object.entries(LEGACY_PINNED_HASHES)) {
    const [learnerId, band] = key.split("|");
    const gradeBand = band === "null" ? null : band;
    // Exactly how resolveSessionSnapshot rebuilds: `{ learnerId, ...persisted.bankParams }`.
    const persistedBankParams = { gradeBand, countPerSubject: 6 };
    const snap = await build({ learnerId, ...persistedBankParams });
    assert.equal(snap.bankVersion, "v2.0.0");
    assert.equal(snap.itemPoolSnapshotHash, pinned, `legacy snapshot drifted for ${key}`);
    // Legacy items carry none of the discovery-v1 tags.
    for (const it of snap.items) {
      assert.equal(it.role, undefined);
      assert.equal(it.section, undefined);
      assert.equal(it.baseline.gradeBand, undefined);
    }
  }
});

/**
 * Content only migration 0297 can store: reviewed Speech / SEL tasks (a
 * recorded non-academic measure) and items recorded in another language,
 * at every grade the pinned learners are built at (and ungraded).
 */
function post0297Rows(): any[] {
  const template = V2_ROWS.find((r) => r.subject === "reading")!;
  const rows: any[] = [];
  for (const gradeBand of ["K", "3", "7", "10", "12", null]) {
    const g = gradeBand ?? "ungraded";
    rows.push(
      { ...template, itemKey: `speech-task-${g}`, subject: "speech", skillId: `speech.receptive.${g}`, gradeBand, measure: "communication_measure", contentLanguage: "en" },
      { ...template, itemKey: `sel-task-${g}`, subject: "sel", skillId: `sel.regulation.${g}`, gradeBand, measure: "sel_task", contentLanguage: null },
      { ...template, itemKey: `reading-es-${g}`, gradeBand, measure: null, contentLanguage: "es-MX" },
      { ...template, itemKey: `math-es-${g}`, subject: "math", skillId: `math.count.${g}`, gradeBand, measure: "academic_irt", contentLanguage: "es-MX" },
    );
  }
  return rows;
}

test("items recorded (migration 0297) as non-academic or in another language are never selected; legacy hashes do not move", async () => {
  const injected = post0297Rows();
  const injectedKeys = new Set(injected.map((r) => r.itemKey));
  for (const [key, pinned] of Object.entries(LEGACY_PINNED_HASHES)) {
    const [learnerId, band] = key.split("|");
    const snap = await build({ learnerId, gradeBand: band === "null" ? null : band, countPerSubject: 6 }, [...V2_ROWS, ...injected]);
    assert.equal(snap.itemPoolSnapshotHash, pinned, `legacy snapshot moved for ${key}`);
    assert.equal(snap.items.filter((it) => injectedKeys.has(it.baseline.id)).length, 0, key);
  }
  // discovery-v1: the Speech section has no learner tasks and the "en" snapshot takes no other language;
  // the SEL task is SEL-section content (tag sel_task), never an academic item.
  for (const gradeBand of ["3", "7", "12"]) {
    const snap = await build({ ...G7, gradeBand }, [...V2_ROWS, ...injected]);
    const served = snap.items.filter((it) => injectedKeys.has(it.baseline.id));
    assert.deepEqual(
      served.map((it) => it.baseline.id).filter((id) => !id.startsWith("sel-task-")),
      [],
      `grade ${gradeBand}: only the SEL tasks may be selected`,
    );
    for (const it of served) assert.deepEqual([it.section, it.role], ["sel", "sel_task"], it.baseline.id);
  }
  // ...and a recorded SEL task IS served there: with the bank's own SEL items taken out, the SEL
  // section selects the recorded sel_task items (never an empty section passing trivially above).
  const selOnly = await build({ ...G7 }, [...V2_ROWS.filter((r) => r.subject !== "sel"), ...injected]);
  const selSection = selOnly.items.filter((it) => it.section === "sel");
  assert.ok(selSection.length > 0, "the SEL section selects the recorded SEL tasks");
  for (const it of selSection) {
    assert.match(it.baseline.id, /^sel-task-/);
    assert.equal(it.role, "sel_task", it.baseline.id);
  }
  // Recorded as academic AND English is today's item: eligible like any other.
  const academicEn = { ...V2_ROWS.find((r) => r.subject === "math" && r.gradeBand === "7")!, itemKey: "math-7-recorded-en", measure: "academic_irt", contentLanguage: "en" };
  const pool = await build({ learnerId: "legacy-pin-learner-a", gradeBand: "7", countPerSubject: 60 }, [...V2_ROWS, academicEn]);
  assert.ok(pool.items.some((it) => it.baseline.id === "math-7-recorded-en"));
});

test("a legacy refusal keeps its decision and blockers, and additively names each area's gap", async () => {
  process.env.NODE_ENV = "staging";
  const kTo3 = V2_ROWS.filter((r) => ["K", "1", "2", "3"].includes(r.gradeBand));
  const err = await buildBaselineSnapshotFromDb(v2Db(kTo3), { learnerId: "l", gradeBand: "Grade 10" }).then(
    () => null,
    (e) => e,
  );
  assert.ok(err instanceof BankInsufficientError, String(err));
  // The legacy decision and its blockers, exactly as before.
  assert.equal(err.report.itemsInWindow, 0);
  assert.match(err.report.blockers.join(" "), /only 0 item\(s\) within 3 grade\(s\) of Grade 10/);
  // Additive: which areas the bank cannot measure at this grade.
  assert.equal(err.report.blueprintVersion, "discovery-coverage/1");
  assert.deepEqual(
    err.report.areas?.map((a) => [a.section, a.availability]),
    [
      ["math", "unsupported"],
      ["ela.reading", "unsupported"],
      ["ela.writing", "unsupported"],
      ["sel", "unsupported"],
      ["speech", "unsupported"],
    ],
  );
});

test("the B2 defect, reproduced on the (unchanged) legacy path: Grade 7 gets no G4/G5 probe and 12 out-of-scope items", async () => {
  const snap = await build({ learnerId: "legacy-pin-learner-a", gradeBand: "7", countPerSubject: 6 });
  for (const subject of ["math", "reading"]) {
    const grades = new Set(bySubject(snap, subject).map(gradeOf));
    assert.ok([...grades].every((g) => g === 6 || g === 7), `${subject} legacy grades ${[...grades]}`);
    assert.equal(grades.has(4) || grades.has(5), false);
  }
  assert.equal(bySubject(snap, "science").length + bySubject(snap, "social_studies").length, 12);
  assert.equal(snap.items.length, 36);
});

/* ---------------------------- 2. discovery-v1 --------------------------- */

const G7 = { learnerId: "legacy-pin-learner-a", gradeBand: "7", countPerSubject: 6, selectionVersion: "discovery-v1" } as const;

test("discovery-v1, Grade 7: math and reading get Grade 3-6 prerequisite probes; zero science / social studies", async () => {
  const snap = await build(G7);
  for (const subject of ["math", "reading"]) {
    const items = bySubject(snap, subject);
    const probes = items.filter((it) => it.role === "prerequisite_probe");
    assert.deepEqual(
      probes.map(gradeOf).sort((a, b) => a! - b!),
      [3, 4, 5, 6],
      `${subject}: one approved probe per grade g-1 … g-4`,
    );
    const grades = new Set(items.map(gradeOf));
    for (const g of [4, 5, 6]) assert.ok(grades.has(g), `${subject} has a Grade ${g} probe`);
    // The near pool is the legacy one, untouched.
    assert.equal(items.filter((it) => it.role === "near").length, 6);
  }
  assert.equal(bySubject(snap, "science").length, 0);
  assert.equal(bySubject(snap, "social_studies").length, 0);
  assert.equal(bySubject(snap, "speech").length, 0, "no speech learner task exists; reading items are never relabelled");
  for (const it of snap.items) {
    assert.ok(it.section, `${it.baseline.id} carries its section`);
    assert.ok(it.role, `${it.baseline.id} carries its role`);
    assert.ok(it.baseline.gradeBand, `${it.baseline.id} carries its grade`);
  }
  // Post-selection check agrees.
  const report = assessSnapshotCoverage(snap, DISCOVERY_COVERAGE_BLUEPRINT_V1, { gradeBand: "7" });
  assert.equal(report.adequate, true, report.blockers.join("; "));
  assert.equal(report.outOfBlueprint.total, 0);
});

test("discovery-v1, Grade 7 writing: the ladder applies to every academic section and never repeats a near item", async () => {
  // Learner B: the writing near pool is G7/G8 only → a probe at every ladder grade, 6 … 3.
  const b = await build({ ...G7, learnerId: "5f0c3a52-7a4e-4d0b-9a55-1c2b3d4e5f60" });
  const bProbes = bySubject(b, "writing").filter((it) => it.role === "prerequisite_probe");
  assert.deepEqual(bProbes.map(gradeOf).sort((x, y) => x! - y!), [3, 4, 5, 6]);
  for (const it of bProbes) assert.equal(it.section, "ela.writing");

  // Learner A: the near pool already holds ALL four G6 writing items, so the
  // G6 rung has no unused item — it is skipped, never filled with a repeat.
  const a = await build(G7);
  const writing = bySubject(a, "writing");
  const g6Near = writing.filter((it) => it.role === "near" && gradeOf(it) === 6);
  assert.equal(g6Near.length, 4, "every G6 writing item in the v2 bank is in learner A's near pool");
  assert.deepEqual(
    writing
      .filter((it) => it.role === "prerequisite_probe")
      .map(gradeOf)
      .sort((x, y) => x! - y!),
    [3, 4, 5],
  );
  assert.equal(new Set(writing.map((it) => it.baseline.id)).size, writing.length, "no writing item is served twice");
  // The ladder grade is still covered (by the near pool), so the post-selection check holds.
  const report = assessSnapshotCoverage(a, DISCOVERY_COVERAGE_BLUEPRINT_V1, { gradeBand: "7" });
  assert.deepEqual(report.sections.find((s) => s.section === "ela.writing")?.ladder?.missing, []);
});

test("discovery-v1 never serves an item twice in one snapshot (grades K-12 and unknown, many learners)", async () => {
  const bands = [null, "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
  let snapshots = 0;
  for (let i = 0; i < 8; i++) {
    for (const gradeBand of bands) {
      const snap = await build({ ...G7, learnerId: `dedupe-learner-${i}`, gradeBand });
      const ids = snap.items.map((it) => it.baseline.id);
      assert.equal(new Set(ids).size, ids.length, `duplicate item for dedupe-learner-${i} at ${gradeBand}`);
      snapshots += 1;
    }
  }
  assert.equal(snapshots, 112);
});

/**
 * discovery-v1 snapshot hashes, computed at wf/p2-coverage-blueprint
 * 66bad2f80 (the first discovery-v1 selection) over the v2 bank. Not live
 * yet — Phase 3 persists `selectionVersion: "discovery-v1"` on new sessions,
 * after which every in-flight discovery session re-verifies its hash on each
 * respond/finalize. These pins freeze the selection before that happens: a
 * change that moves any of them needs a new selection version, not an edit.
 */
const DISCOVERY_V1_PINNED_HASHES: Record<string, string> = {
  "legacy-pin-learner-a|null": "fnv1a64-0c07d2c8bc053c3f",
  "legacy-pin-learner-a|K": "fnv1a64-b6b87ab877985396",
  "legacy-pin-learner-a|3": "fnv1a64-ac36d364fd03d219",
  "legacy-pin-learner-a|7": "fnv1a64-8a84355f940511fe",
  "legacy-pin-learner-a|Grade 10": "fnv1a64-b7f221e2e61b4a4a",
  "legacy-pin-learner-a|12": "fnv1a64-3569ba515fffc398",
  "5f0c3a52-7a4e-4d0b-9a55-1c2b3d4e5f60|null": "fnv1a64-f2fdfb0cf010a84a",
  "5f0c3a52-7a4e-4d0b-9a55-1c2b3d4e5f60|K": "fnv1a64-73211067766a6b44",
  "5f0c3a52-7a4e-4d0b-9a55-1c2b3d4e5f60|3": "fnv1a64-c5a7df1278215acf",
  "5f0c3a52-7a4e-4d0b-9a55-1c2b3d4e5f60|7": "fnv1a64-6699b6566688c396",
  "5f0c3a52-7a4e-4d0b-9a55-1c2b3d4e5f60|Grade 10": "fnv1a64-8ed34e73f28474aa",
  "5f0c3a52-7a4e-4d0b-9a55-1c2b3d4e5f60|12": "fnv1a64-2f2cc2d5f916def9",
};

test("discovery-v1 selection is frozen: pinned snapshot hashes still verify", async () => {
  for (const [key, pinned] of Object.entries(DISCOVERY_V1_PINNED_HASHES)) {
    const [learnerId, band] = key.split("|");
    const gradeBand = band === "null" ? null : band;
    // How a discovery-v1 session will rebuild: `{ learnerId, ...persisted.bankParams }`.
    const snap = await build({ learnerId, gradeBand, countPerSubject: 6, selectionVersion: "discovery-v1" });
    assert.equal(snap.bankVersion, "v2.0.0");
    assert.equal(snap.itemPoolSnapshotHash, pinned, `discovery-v1 snapshot drifted for ${key}`);
    assert.notEqual(snap.itemPoolSnapshotHash, LEGACY_PINNED_HASHES[key], `${key}: discovery-v1 is a different pool from legacy`);
  }
});

test("discovery-v1 SEL: in-window items only, tagged as sel_task candidates (no ladder)", async () => {
  const snap = await build(G7);
  const sel = bySubject(snap, "sel");
  assert.ok(sel.length > 0);
  for (const it of sel) {
    assert.equal(it.role, "sel_task");
    assert.equal(it.section, "sel");
    assert.ok(Math.abs(gradeOf(it)! - 7) <= 3, `SEL ${it.baseline.id} is in the ±3 window`);
  }
  // Grade 10+: the v2 bank has no in-window SEL item — none is served (unsupported, not stretched down).
  const g11 = await build({ ...G7, gradeBand: "11" });
  assert.equal(bySubject(g11, "sel").length, 0);
});

test("discovery-v1 near pools are the legacy near pools, item for item (math / reading / writing)", async () => {
  const legacy = await build({ learnerId: G7.learnerId, gradeBand: "7", countPerSubject: 6 });
  const discovery = await build(G7);
  for (const subject of ["math", "reading", "writing"]) {
    assert.deepEqual(
      bySubject(discovery, subject)
        .filter((it) => it.role === "near")
        .map((it) => it.baseline.id)
        .sort(),
      bySubject(legacy, subject)
        .map((it) => it.baseline.id)
        .sort(),
      subject,
    );
  }
});

test("discovery-v1 is deterministic per learner and hash-rotates the ladder across learners", async () => {
  const a = await build(G7);
  const b = await build(G7);
  assert.equal(a.itemPoolSnapshotHash, b.itemPoolSnapshotHash);
  assert.notEqual(
    a.itemPoolSnapshotHash,
    LEGACY_PINNED_HASHES["legacy-pin-learner-a|7"],
    "a discovery-v1 snapshot is a different pool from the legacy one",
  );
  const g4Probes = new Set<string>();
  for (let i = 0; i < 12; i++) {
    const snap = await build({ ...G7, learnerId: `rotation-learner-${i}` });
    const probe = snap.items.find((it) => it.baseline.subjectId === "math" && it.role === "prerequisite_probe" && gradeOf(it) === 4);
    assert.ok(probe, "every learner gets a Grade 4 math probe");
    g4Probes.add(probe!.baseline.id);
  }
  assert.ok(g4Probes.size > 1, "different learners draw different Grade 4 cells (hash(learnerId:section:grade) rotation)");
});

test("section / role / gradeBand never enter computeSnapshotHash", async () => {
  const snap = await build(G7);
  const stripped = snap.items.map(({ section: _s, role: _r, ...rest }) => {
    const { gradeBand: _g, ...baseline } = rest.baseline;
    return { ...rest, baseline };
  });
  assert.equal(computeSnapshotHash(stripped), snap.itemPoolSnapshotHash);
  const retagged = snap.items.map((it) => ({
    ...it,
    role: "near" as const,
    section: "math" as const,
    baseline: { ...it.baseline, gradeBand: "12" },
  }));
  assert.equal(computeSnapshotHash(retagged), snap.itemPoolSnapshotHash);
});

test("an unknown selectionVersion is refused, never guessed", async () => {
  await assert.rejects(
    () => buildBaselineSnapshotFromDb(v2Db(), { learnerId: "l", gradeBand: "7", selectionVersion: "discovery-v9" }),
    /unknown baseline selectionVersion "discovery-v9"/,
  );
});

/** math + reading items at Grade 7 only (plenty for legacy), plus science. */
function gradeSevenOnlyRows(): any[] {
  const rows: any[] = [];
  for (const subject of ["math", "reading", "science"]) {
    for (let i = 0; i < 8; i++) {
      rows.push({ ...V2_ROWS[0], itemKey: `${subject}-7-only-${i}`, subject, skillId: `${subject}.x.7`, gradeBand: "7", irtB: 1.65 });
    }
  }
  return rows;
}

test("discovery-v1 fails closed in production/staging on a missing prerequisite ladder (per-area blockers); legacy still serves", async () => {
  process.env.NODE_ENV = "staging";
  const rows = gradeSevenOnlyRows();
  // Legacy gate: 24 in-window items across 3 raw subjects → adequate, serves.
  const legacy = await build({ learnerId: "l", gradeBand: "7" }, rows);
  assert.equal(legacy.items.length, 18);
  clearBankCacheForTest();
  const err = await buildBaselineSnapshotFromDb(v2Db(rows), { learnerId: "l", gradeBand: "7", selectionVersion: "discovery-v1" }).then(
    () => null,
    (e) => e,
  );
  assert.ok(err instanceof BankInsufficientError, String(err));
  assert.equal(err.report.blueprintVersion, "discovery-coverage/1");
  // Both gates would refuse this bank (no ladder anywhere); the report is the
  // PRE-selection gate's — the bank's 8 + 8 in-window items, not the 6 + 6 a
  // snapshot would hold.
  assert.equal(err.report.itemsInWindow, 16);
  assert.match(err.report.blockers.join(" "), /math: no prerequisite probe at grade\(s\) 6, 5, 4, 3/);
  assert.deepEqual(
    err.report.areas?.filter((a) => a.blockers.length > 0).map((a) => a.section),
    ["math", "ela.reading"],
  );
  // dev/test: warns and serves (as the legacy gate does), still without science.
  process.env.NODE_ENV = "test";
  const dev = await build({ learnerId: "l", gradeBand: "7", selectionVersion: "discovery-v1" }, rows);
  assert.equal(bySubject(dev, "science").length, 0);
});

/** One real v2 math item and one real v2 reading item at each of grades 6, 5, 4 and 3. */
function oneItemPerGradeRows(): any[] {
  const rows: any[] = [];
  for (const subject of ["math", "reading"]) {
    for (const grade of ["6", "5", "4", "3"]) {
      const row = V2_ROWS.find((r) => r.subject === subject && r.gradeBand === grade);
      assert.ok(row, `v2 has a ${subject} item at grade ${grade}`);
      rows.push(row);
    }
  }
  return rows;
}

test("discovery-v1 readiness BEFORE selection is the in-window floor: it refuses what the post-selection check alone accepts", async () => {
  // Grade 7 over one math + one reading item at each of G6-G3: only G6/G5/G4
  // are within ±3, so each section has 3 in-window items (< 4). The ladder
  // G6 … G3 is complete. Selection would draw G6/G5/G4 as the near pool plus
  // the G3 prerequisite probe — 4 items per section — and the post-selection
  // check (which counts below-window probes toward minItems) accepts that.
  const rows = oneItemPerGradeRows();
  const params = { learnerId: "l", gradeBand: "7", selectionVersion: "discovery-v1" } as const;

  // What selection yields when it is allowed to run (dev/test warns and serves):
  process.env.NODE_ENV = "test";
  const served = await build(params, rows);
  for (const subject of ["math", "reading"]) {
    const items = bySubject(served, subject);
    assert.deepEqual(items.filter((it) => it.role === "near").map(gradeOf).sort(), [4, 5, 6], subject);
    assert.deepEqual(items.filter((it) => it.role === "prerequisite_probe").map(gradeOf), [3], subject);
  }
  const late = assessSnapshotCoverage(served, DISCOVERY_COVERAGE_BLUEPRINT_V1, { gradeBand: "7" });
  assert.equal(late.adequate, true, "the post-selection check alone would serve this snapshot");

  // Production/staging: the pre-selection gate refuses it.
  for (const env of ["staging", "production"]) {
    process.env.NODE_ENV = env;
    clearBankCacheForTest();
    const err = await buildBaselineSnapshotFromDb(v2Db(rows), params).then(
      () => null,
      (e) => e,
    );
    assert.ok(err instanceof BankInsufficientError, `${env}: ${String(err)}`);
    assert.deepEqual(err.report.blockers, [
      "math: only 3 item(s) within 3 grade(s) of 7; 4 are required (SUBJECT_THETA_MIN_ITEMS)",
      "ela.reading: only 3 item(s) within 3 grade(s) of 7; 4 are required (SUBJECT_THETA_MIN_ITEMS)",
    ]);
    assert.equal(err.report.itemsInWindow, 6);
    assert.deepEqual(
      err.report.areas?.map((a) => [a.section, a.availability]),
      [
        ["math", "thin"],
        ["ela.reading", "thin"],
        ["ela.writing", "unsupported"],
        ["sel", "unsupported"],
        ["speech", "unsupported"],
      ],
    );
  }
});

test("discovery-v1 fails closed AFTER selection when the selected snapshot cannot meet the floors", async () => {
  // The bank passes pre-selection readiness at Grade K (27 in-window math,
  // no ladder below K), but a 1-per-section draw cannot hold 4 items.
  process.env.NODE_ENV = "production";
  const err = await buildBaselineSnapshotFromDb(v2Db(), {
    learnerId: "l",
    gradeBand: "K",
    countPerSubject: 1,
    selectionVersion: "discovery-v1",
  }).then(
    () => null,
    (e) => e,
  );
  assert.ok(err instanceof BankInsufficientError, String(err));
  assert.match(err.report.blockers.join(" "), /math: only 1 item\(s\) in the selected snapshot/);
  // Legacy with the same params is not judged by the blueprint.
  clearBankCacheForTest();
  const legacy = await buildBaselineSnapshotFromDb(v2Db(), { learnerId: "l", gradeBand: "K", countPerSubject: 1 });
  assert.ok(legacy);
});

test("the dev seed never stands in for a discovery-v1 snapshot (it serves out-of-blueprint and 'speech' MCQs)", async () => {
  // No DB bank (null db, dev/test): legacy falls back to the seed as before...
  const seed = await resolveBaselineSnapshot(null, { learnerId: "l", gradeBand: "7" });
  assert.equal(seed.bankId, "baseline-fallback");
  // ...a discovery-v1 session refuses it.
  await assert.rejects(
    () => resolveBaselineSnapshot(null, { learnerId: "l", gradeBand: "7", selectionVersion: "discovery-v1" }),
    /requires a frozen DB assessment bank/,
  );
});
