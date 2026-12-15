import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  D11_MIN_TARGET_PX,
  EXPIRY_WARNING_DAYS,
  LEDGER_RELPATH,
  MATRIX_RELPATH,
  MAX_ENTRY_DAYS,
  REGISTER_IDS,
  REQUIRED_PRESENTATIONS,
  RULE_IDS,
  TOKENS_RELPATH,
  cellKey,
  contractPairs,
  dayNumber,
  entryCovers,
  expectedCells,
  judgeResults,
  main,
  renderSummary,
  targetFloorPx,
  validateLedger,
  validateMatrix,
} from "../render-matrix.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const TODAY = "2026-12-13";
const readRepoJson = (rel) => JSON.parse(readFileSync(path.join(REPO_ROOT, rel), "utf8"));

// A small contract and matrix, so each test states exactly what it relies on.
function contract() {
  const slot = (id, kind) => ({ kind, template: { id, version: 1 } });
  return {
    contractVersion: "generated-activity/v1",
    templates: [{ tag: "choose-answer@1" }, { tag: "put-in-order@1" }],
    cases: [
      { name: "standard", plan: { accessClass: "standard", slots: [slot("choose-answer", "mcq"), slot("put-in-order", "order")] } },
      { name: "two choices", plan: { accessClass: "reduced_choices", slots: [slot("choose-answer", "mcq"), slot("put-in-order", "order")] } },
      { name: "aac", plan: { accessClass: "aac_first", slots: [slot("choose-answer", "mcq")] } },
    ],
  };
}

function tokens() {
  return {
    native: { register: { prek2: { target: 72 }, g35: { target: 64 }, g68: { target: 48 }, g912: { target: 44 } } },
    root: { register: { prek2: { target: "4.5rem" }, g35: { target: "4rem" }, g68: { target: "3rem" }, g912: { target: "2.75rem" } } },
  };
}

function matrix(overrides = {}) {
  const presentation = (id, accessClasses, extra = {}) => ({ id, accessClasses, inputMethod: "touch", minTargetPx: null, render: {}, ...extra });
  return {
    schemaVersion: 1,
    contractVersion: "generated-activity/v1",
    d11MinTargetPx: 64,
    registers: [
      { id: "prek2", floorPx: 72 },
      { id: "g35", floorPx: 64 },
      { id: "g68", floorPx: 48 },
      { id: "g912", floorPx: 44 },
    ],
    viewports: [
      { id: "phone-390", width: 390, height: 844, noHorizontalScroll: true },
      { id: "desktop-1280", width: 1280, height: 800, noHorizontalScroll: true },
    ],
    surfaces: [{ id: "studio" }, { id: "work" }],
    presentations: [
      presentation("standard", ["standard"]),
      presentation("two-choices-no-reading", ["reduced_choices"]),
      presentation("switch-scanning", ["aac_first", "standard"], { inputMethod: "switch_1" }),
      presentation("eye-gaze", ["aac_first", "standard"], { inputMethod: "eye_gaze" }),
      presentation("aac", ["aac_first", "standard"]),
      presentation("cvi-low-stimulation", ["standard"]),
      presentation("extended-pacing-confirm", ["standard"]),
    ],
    rules: RULE_IDS.map((id) => ({ id })),
    tiers: [
      { id: "web", runner: "e2e/tests/ui/render-matrix.ui.spec.ts" },
      { id: "mobile", runner: null },
    ],
    harness: { scanDelayMs: 300, dwellMs: 5000 },
    ...overrides,
  };
}

function cellEntry(overrides = {}) {
  return {
    rule: "target-size",
    surface: "*",
    template: "*",
    presentation: "*",
    register: "*",
    viewport: "*",
    cause: "The generated buttons are 44 px tall; the floor is 64 px.",
    item: "CX2-1",
    owner: "Codex",
    added: "2026-12-13",
    expires: "2027-01-12",
    ...overrides,
  };
}

function tierEntry(overrides = {}) {
  return {
    rule: "tier",
    tier: "mobile",
    cause: "The mobile lesson walk measures no register or target size yet.",
    item: "AG2-8",
    owner: "Antigravity",
    added: "2026-12-13",
    expires: "2027-01-12",
    ...overrides,
  };
}

const ledger = (...entries) => ({ schemaVersion: 1, entries });
const checkLedger = (entries, options = {}) =>
  validateLedger({ ledger: ledger(...entries), matrix: options.matrix ?? matrix(), contract: contract(), today: options.today ?? TODAY });

/** One run in which every expected cell was measured, with the given failures by cell key. */
function runOf(failuresByKey = {}, m = matrix()) {
  return {
    cells: expectedCells(m, contract()).map((cell) => {
      const { tier: _tier, ...rest } = cell;
      return { ...rest, failures: failuresByKey[cellKey(cell)] ?? [] };
    }),
  };
}

test("dayNumber accepts real dates only", () => {
  assert.equal(dayNumber("1970-01-02"), 1);
  assert.equal(dayNumber("2026-02-30"), null);
  assert.equal(dayNumber("2026-2-3"), null);
  assert.equal(dayNumber(20261213), null);
});

test("contractPairs lists each template once per access class, with its carrier", () => {
  const pairs = contractPairs(contract());
  assert.equal(pairs.length, 5);
  assert.deepEqual(pairs.find((p) => p.template === "put-in-order@1" && p.accessClass === "reduced_choices"), {
    template: "put-in-order@1",
    accessClass: "reduced_choices",
    carrier: "order",
  });
});

test("expectedCells multiplies pairs a presentation serves by registers, viewports and renderers", () => {
  // standard (2 pairs): 6 presentations; reduced_choices (2): 1; aac_first (1): 3  =>  12 + 2 + 3 = 17 pairs.
  const cells = expectedCells(matrix(), contract());
  assert.equal(cells.length, 17 * 4 * 2 * 2);
  assert.equal(new Set(cells.map(cellKey)).size, cells.length);
  assert.ok(cells.every((cell) => cell.tier === "web"));
  assert.ok(!cells.some((cell) => cell.presentation === "standard" && cell.accessClass !== "standard"));
});

test("the target floor is the largest of the register, the D11 floor and the learner's own minimum", () => {
  const m = matrix();
  assert.equal(targetFloorPx(m, "prek2", "standard"), 72);
  assert.equal(targetFloorPx(m, "g912", "standard"), D11_MIN_TARGET_PX);
  m.presentations[0].minTargetPx = 96;
  assert.equal(targetFloorPx(m, "g912", "standard"), 96);
  m.d11MinTargetPx = 0;
  m.presentations[0].minTargetPx = null;
  assert.equal(targetFloorPx(m, "g912", "standard"), 44);
});

test("validateMatrix accepts the reference matrix", () => {
  assert.deepEqual(validateMatrix({ matrix: matrix(), contract: contract(), tokens: tokens() }).errors, []);
});

test("validateMatrix holds the D11 floor at 64 px", () => {
  const { errors } = validateMatrix({ matrix: matrix({ d11MinTargetPx: 44 }), contract: contract(), tokens: tokens() });
  assert.ok(errors.some((e) => e.includes("d11MinTargetPx must be 64")), errors.join("\n"));
});

test("validateMatrix ties each register floor to the design tokens", () => {
  const m = matrix();
  m.registers[0].floorPx = 44;
  let { errors } = validateMatrix({ matrix: m, contract: contract(), tokens: tokens() });
  assert.ok(errors.some((e) => e.includes("register prek2: floorPx 44 differs from the design token (72)")), errors.join("\n"));

  const drifted = tokens();
  drifted.root.register.g35.target = "3rem";
  ({ errors } = validateMatrix({ matrix: matrix(), contract: contract(), tokens: drifted }));
  assert.ok(errors.some((e) => e.includes("register g35: the web token (3rem) and the native token (64 px) disagree")), errors.join("\n"));

  ({ errors } = validateMatrix({ matrix: matrix(), contract: contract(), tokens: {} }));
  assert.equal(errors.filter((e) => e.includes("no target in the design tokens")).length, 4);
});

test("validateMatrix requires all four registers in order", () => {
  const m = matrix();
  m.registers.pop();
  const { errors } = validateMatrix({ matrix: m, contract: contract(), tokens: tokens() });
  assert.ok(errors.some((e) => e.includes(`registers must be ${REGISTER_IDS.join(", ")}`)), errors.join("\n"));
});

test("validateMatrix requires the 390 px and 1280 px viewports and the scroll check at 390 px", () => {
  const m = matrix();
  m.viewports = [{ id: "phone-390", width: 390, height: 844, noHorizontalScroll: false }];
  const { errors } = validateMatrix({ matrix: m, contract: contract(), tokens: tokens() });
  assert.ok(errors.some((e) => e.includes("viewports must include a 1280 px one")), errors.join("\n"));
  assert.ok(errors.some((e) => e.includes("the 390 px viewport must check for horizontal scrolling")), errors.join("\n"));
});

test("validateMatrix requires every key presentation, and rejects one that cannot be removed quietly", () => {
  for (const id of REQUIRED_PRESENTATIONS) {
    const m = matrix();
    m.presentations = m.presentations.filter((p) => p.id !== id);
    const { errors } = validateMatrix({ matrix: m, contract: contract(), tokens: tokens() });
    assert.ok(errors.some((e) => e.includes(`presentations must include "${id}"`)), `${id}: ${errors.join("\n")}`);
  }
});

test("validateMatrix rejects an unknown access class, a bad minimum, a duplicate id and a reordered rule list", () => {
  const m = matrix();
  m.presentations[0].accessClasses = ["everyone"];
  m.presentations[1].minTargetPx = -1;
  m.surfaces.push({ id: "studio" });
  m.rules = [...m.rules].reverse();
  const { errors } = validateMatrix({ matrix: m, contract: contract(), tokens: tokens() });
  assert.ok(errors.some((e) => e.includes('access class "everyone" is not in the contract fixture')), errors.join("\n"));
  assert.ok(errors.some((e) => e.includes("minTargetPx must be a positive number or null")), errors.join("\n"));
  assert.ok(errors.some((e) => e.includes('duplicate id "studio"')), errors.join("\n"));
  assert.ok(errors.some((e) => e.startsWith("rules must be")), errors.join("\n"));
});

test("validateMatrix fails when a template has no standard fixture lesson or the contract version moved", () => {
  const c = contract();
  c.templates.push({ tag: "sort-into-groups@1" });
  c.contractVersion = "generated-activity/v2";
  const { errors } = validateMatrix({ matrix: matrix(), contract: c, tokens: tokens() });
  assert.ok(errors.some((e) => e.includes("template sort-into-groups@1 has no fixture lesson in the standard access class")), errors.join("\n"));
  assert.ok(errors.some((e) => e.includes("contractVersion generated-activity/v1 differs from the fixture (generated-activity/v2)")), errors.join("\n"));
});

test("validateMatrix requires the harness timings", () => {
  const { errors } = validateMatrix({ matrix: matrix({ harness: { scanDelayMs: 300 } }), contract: contract(), tokens: tokens() });
  assert.deepEqual(errors, ["harness.dwellMs must be a positive number of milliseconds"]);
});

test("validateMatrix fails when a tier's runner file is missing", () => {
  const { errors } = validateMatrix({ matrix: matrix(), contract: contract(), tokens: tokens(), fileExists: () => false });
  assert.deepEqual(errors, ["tier web: runner e2e/tests/ui/render-matrix.ui.spec.ts does not exist"]);
});

test("validateLedger accepts a tier entry and a cell entry", () => {
  const result = checkLedger([tierEntry(), cellEntry()]);
  assert.deepEqual(result.errors, []);
  assert.equal(result.entries.length, 2);
  assert.deepEqual(result.expired, []);
});

test("validateLedger requires an open entry for a tier with no runner", () => {
  const { errors } = checkLedger([cellEntry()]);
  assert.ok(errors.some((e) => e.includes('tier "mobile" has no runner and no open entry')), errors.join("\n"));
});

test("validateLedger refuses to list a tier that has a runner", () => {
  const { errors } = checkLedger([tierEntry(), tierEntry({ tier: "web" })]);
  assert.ok(errors.some((e) => e.includes('tier "web" has a runner, so it cannot be listed as open')), errors.join("\n"));
});

test("validateLedger requires every axis, known values, a cause, an item and an owner", () => {
  const { register: _register, ...noRegister } = cellEntry();
  const { errors } = checkLedger([
    tierEntry(),
    noRegister,
    cellEntry({ template: "make-a-poster@1" }),
    cellEntry({ viewport: [] }),
    cellEntry({ rule: "looks-nice" }),
    cellEntry({ cause: "flaky" }),
    cellEntry({ item: "later" }),
    cellEntry({ owner: " " }),
    cellEntry({ notes: "an extra key" }),
  ]);
  for (const expected of [
    '"register" is required',
    'template "make-a-poster@1" is not in the matrix',
    '"viewport" is an empty list',
    'rule "looks-nice" is not one of',
    '"cause" must say what is wrong',
    '"item" must be a work item id',
    '"owner" is required',
    'unknown key "notes"',
  ]) {
    assert.ok(errors.some((e) => e.includes(expected)), `${expected}\n${errors.join("\n")}`);
  }
});

test("validateLedger accepts a work item id or a GitHub issue link as the item", () => {
  const ok = checkLedger([tierEntry(), cellEntry({ item: "https://github.com/example-org/example-repo/issues/12" }), cellEntry({ rule: "renders", item: "D11-R5" })]);
  assert.deepEqual(ok.errors, []);
});

test("validateLedger makes an axe entry name the axe rule", () => {
  const { errors } = checkLedger([tierEntry(), cellEntry({ rule: "axe" })]);
  assert.ok(errors.some((e) => e.includes('an axe entry names the axe rule in "detail"')), errors.join("\n"));
  assert.deepEqual(checkLedger([tierEntry(), cellEntry({ rule: "axe", detail: "color-contrast" })]).errors, []);
});

test("validateLedger caps an entry's life and rejects a duplicate", () => {
  const { errors } = checkLedger([tierEntry(), cellEntry({ expires: "2027-02-01" }), cellEntry({ rule: "renders" }), cellEntry({ rule: "renders" }), cellEntry({ rule: "axe", detail: "label", expires: "2026-12-13" })]);
  assert.ok(errors.some((e) => e.includes(`an entry lasts at most ${MAX_ENTRY_DAYS} days`)), errors.join("\n"));
  assert.ok(errors.some((e) => e.includes("duplicate of an earlier entry")), errors.join("\n"));
  assert.ok(errors.some((e) => e.includes('"expires" must be after "added"')), errors.join("\n"));
});

test("validateLedger reports expired entries and those about to expire", () => {
  const entries = [tierEntry({ added: "2026-11-01", expires: "2026-11-30" }), cellEntry({ added: "2026-11-20", expires: "2026-12-18" }), cellEntry({ rule: "renders" })];
  const result = checkLedger(entries);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.expired.map((e) => e.rule), ["tier"]);
  assert.deepEqual(result.expiringSoon.map((e) => e.rule), ["target-size"]);
  assert.ok(5 <= EXPIRY_WARNING_DAYS);
  // The last day of an entry is still inside it.
  assert.deepEqual(checkLedger(entries, { today: "2026-11-30" }).expired, []);
});

test("entryCovers matches on the rule, the detail and every axis", () => {
  const cell = { surface: "studio", template: "choose-answer@1", presentation: "standard", register: "g35", viewport: "phone-390" };
  const failure = { rule: "axe", detail: "color-contrast", message: "" };
  assert.equal(entryCovers(cellEntry({ rule: "axe", detail: "color-contrast" }), cell, failure), true);
  assert.equal(entryCovers(cellEntry({ rule: "axe", detail: "label" }), cell, failure), false);
  assert.equal(entryCovers(cellEntry({ rule: "target-size" }), cell, failure), false);
  assert.equal(entryCovers(cellEntry({ rule: "axe", detail: "color-contrast", register: ["g68", "g912"] }), cell, failure), false);
  assert.equal(entryCovers(cellEntry({ rule: "axe", detail: "color-contrast", register: ["g35", "g68"], surface: "studio" }), cell, failure), true);
  // The detail is the same on both sides, or the entry does not cover the failure.
  assert.equal(entryCovers(cellEntry({ rule: "target-size" }), cell, { rule: "target-size", message: "" }), true);
  assert.equal(entryCovers(cellEntry({ rule: "target-size" }), cell, { rule: "target-size", detail: "dwell-area", message: "" }), false);
  assert.equal(entryCovers(cellEntry({ rule: "target-size", detail: "dwell-area" }), cell, { rule: "target-size", detail: "dwell-area", message: "" }), true);
  assert.equal(entryCovers(cellEntry({ rule: "reachable-control", detail: "switch" }), cell, { rule: "reachable-control", message: "" }), false);
});

test("judgeResults: a clean run has nothing new, open, missing or stale", () => {
  const verdict = judgeResults({ results: runOf(), matrix: matrix(), contract: contract(), entries: [tierEntry()] });
  assert.equal(verdict.expected, 272);
  assert.equal(verdict.measured, 272);
  assert.equal(verdict.failingCells, 0);
  assert.deepEqual([verdict.fresh, verdict.open, verdict.missing, verdict.unexpected, verdict.stale], [[], [], [], [], []]);
});

test("judgeResults: a failure the ledger lists is open, any other is new", () => {
  const key = "web|studio|choose-answer@1|standard|standard|g35|phone-390";
  const other = "web|work|put-in-order@1|standard|standard|g68|desktop-1280";
  const results = runOf({
    [key]: [{ rule: "target-size", message: "44 px" }, { rule: "axe", detail: "color-contrast", message: "low contrast" }],
    [other]: [{ rule: "target-size", message: "44 px" }],
  });
  const entries = [tierEntry(), cellEntry({ surface: "studio" })];
  const verdict = judgeResults({ results, matrix: matrix(), contract: contract(), entries });
  assert.equal(verdict.failingCells, 2);
  assert.equal(verdict.open.length, 1);
  assert.equal(verdict.open[0].entry, entries[1]);
  assert.deepEqual(verdict.fresh.map((f) => `${f.cell.surface}:${f.failure.rule}`), ["studio:axe", "work:target-size"]);
  assert.deepEqual(verdict.stale, []);
});

test("judgeResults: an entry that matches no failure is stale, and a tier entry never is", () => {
  const stale = cellEntry({ rule: "renders" });
  const verdict = judgeResults({ results: runOf(), matrix: matrix(), contract: contract(), entries: [tierEntry(), stale] });
  assert.deepEqual(verdict.stale, [stale]);
});

test("judgeResults: a cell that was not measured is missing, and one outside the matrix is unexpected", () => {
  const results = runOf();
  const dropped = results.cells.pop();
  results.cells.push({ ...dropped, register: "college", failures: [] });
  const verdict = judgeResults({ results, matrix: matrix(), contract: contract(), entries: [tierEntry()] });
  assert.equal(verdict.missing.length, 1);
  assert.equal(cellKey(verdict.missing[0]), cellKey({ tier: "web", ...dropped }));
  assert.equal(verdict.unexpected.length, 1);
});

test("renderSummary states the counts and names new failures, open entries and stale ones", () => {
  const key = "web|studio|choose-answer@1|standard|standard|g35|phone-390";
  const results = runOf({ [key]: [{ rule: "target-size", message: "a | b\n<c>" }, { rule: "renders", message: "blank" }] });
  const entries = [tierEntry(), cellEntry(), cellEntry({ rule: "axe", detail: "label" })];
  const verdict = judgeResults({ results, matrix: matrix(), contract: contract(), entries });
  const summary = renderSummary({ verdict, expired: [], expiringSoon: [entries[1]] });
  assert.match(summary, /Cells expected: 272\. Measured: 272\. Cells with a failure: 1\./);
  assert.match(summary, /Failures: 1 new, 1 covered by the open-cells ledger\. Cells not measured: 0\./);
  assert.match(summary, /### New failures/);
  assert.match(summary, /\| renders \|  \| studio \| choose-answer@1 \| standard \| 1 \| blank \|/);
  assert.match(summary, /### Open cells/);
  assert.match(summary, /\| target-size \|  \| 1 \| CX2-1 \| Codex \| 2027-01-12 \|/);
  assert.match(summary, /### Ledger entries that matched nothing/);
  assert.match(summary, /### Ledger entries that expire soon/);
});

// ---- the command line, against a small repository on disk ----

function repo({ ledgerEntries = [tierEntry()], matrixOverrides = {}, runner = true } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "render-matrix-"));
  const write = (rel, value) => {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), typeof value === "string" ? value : JSON.stringify(value));
  };
  write(MATRIX_RELPATH, matrix({ contractFixture: "contract.json", ...matrixOverrides }));
  write("contract.json", contract());
  write(TOKENS_RELPATH, tokens());
  write(LEDGER_RELPATH, ledger(...ledgerEntries));
  if (runner) write("e2e/tests/ui/render-matrix.ui.spec.ts", "// the runner\n");
  return { root, write };
}

function run(args, env = {}) {
  const lines = [];
  const code = main(args, env, (line) => lines.push(line));
  return { code, out: lines.join("\n") };
}

test("cli: validate passes on a well-formed matrix and ledger", () => {
  const { root } = repo();
  const { code, out } = run(["validate", "--repo-root", root, "--today", TODAY]);
  assert.equal(code, 0, out);
  assert.match(out, /render matrix: 272 web cells, 1 open entries/);
});

test("cli: validate fails on a matrix error, a ledger error and a missing runner", () => {
  assert.equal(run(["validate", "--repo-root", repo({ matrixOverrides: { d11MinTargetPx: 44 } }).root, "--today", TODAY]).code, 1);
  assert.equal(run(["validate", "--repo-root", repo({ ledgerEntries: [] }).root, "--today", TODAY]).code, 1);
  const missing = run(["validate", "--repo-root", repo({ runner: false }).root, "--today", TODAY]);
  assert.equal(missing.code, 1);
  assert.match(missing.out, /::error file=scripts\/ci\/render-matrix\/matrix\.json::tier web: runner .* does not exist/);
});

test("cli: an expired entry fails validate, and only warns with --structure-only", () => {
  const { root } = repo();
  const late = run(["validate", "--repo-root", root, "--today", "2027-02-01"]);
  assert.equal(late.code, 1);
  assert.match(late.out, /::error file=scripts\/ci\/render-matrix\/open-cells\.json::open cell \(tier, AG2-8\) expired on 2027-01-12/);
  const structure = run(["validate", "--structure-only", "--repo-root", root, "--today", "2027-02-01"]);
  assert.equal(structure.code, 0, structure.out);
  assert.match(structure.out, /::warning file=.*expired on 2027-01-12/);
});

test("cli: judge passes a clean run and a run whose failures are all listed", () => {
  const { root, write } = repo({ ledgerEntries: [tierEntry(), cellEntry()] });
  const key = "web|studio|choose-answer@1|standard|standard|g35|phone-390";
  write("clean.json", runOf());
  write("known.json", runOf({ [key]: [{ rule: "target-size", message: "44 px" }] }));
  const clean = run(["judge", path.join(root, "clean.json"), "--repo-root", root, "--today", TODAY]);
  assert.equal(clean.code, 0, clean.out);
  assert.match(clean.out, /::warning file=.*open cell \(target-size, CX2-1\) matched no failure in this run: remove it/);
  const known = run(["judge", path.join(root, "known.json"), "--repo-root", root, "--today", TODAY, "--summary", path.join(root, "summary.md")]);
  assert.equal(known.code, 0, known.out);
  assert.match(readFileSync(path.join(root, "summary.md"), "utf8"), /Failures: 0 new, 1 covered/);
});

test("cli: judge fails on a new failure, an unmeasured cell, an unexpected cell and an expired entry", () => {
  const { root, write } = repo({ ledgerEntries: [tierEntry(), cellEntry()] });
  const key = "web|studio|choose-answer@1|standard|standard|g35|phone-390";
  write("new.json", runOf({ [key]: [{ rule: "renders", message: "blank" }] }));
  const fresh = run(["judge", path.join(root, "new.json"), "--repo-root", root, "--today", TODAY]);
  assert.equal(fresh.code, 1);
  assert.match(fresh.out, /::error::render matrix: 1 new failure\(s\) in 1 group\(s\)/);

  const short = runOf();
  short.cells.pop();
  write("short.json", short);
  const missing = run(["judge", path.join(root, "short.json"), "--repo-root", root, "--today", TODAY]);
  assert.equal(missing.code, 1);
  assert.match(missing.out, /::error::render matrix: 1 cell\(s\) were not measured/);

  const extra = runOf();
  extra.cells.push({ ...extra.cells[0], viewport: "watch-200" });
  write("extra.json", extra);
  assert.match(run(["judge", path.join(root, "extra.json"), "--repo-root", root, "--today", TODAY]).out, /1 measured cell\(s\) are not in the matrix/);

  write("known.json", runOf({ [key]: [{ rule: "target-size", message: "44 px" }] }));
  assert.equal(run(["judge", path.join(root, "known.json"), "--repo-root", root, "--today", "2027-02-01"]).code, 1);
  assert.equal(run(["judge", path.join(root, "absent.json"), "--repo-root", root, "--today", TODAY]).code, 1);
  assert.equal(run(["judge", "--repo-root", root, "--today", TODAY]).code, 2);
  assert.equal(run(["tidy", "--repo-root", root]).code, 2);
});

test("cli: an empty results file measures nothing, which fails", () => {
  const { root, write } = repo();
  write("empty.json", { cells: [] });
  const { code, out } = run(["judge", path.join(root, "empty.json"), "--repo-root", root, "--today", TODAY]);
  assert.equal(code, 1);
  assert.match(out, /272 cell\(s\) were not measured/);
});

// ---- the repository's own files ----

test("the repository's matrix and ledger are well formed", () => {
  const { code, out } = run(["validate", "--structure-only", "--repo-root", REPO_ROOT, "--today", TODAY]);
  assert.equal(code, 0, out);
});

test("the repository's matrix draws all eleven templates on all eight carriers", () => {
  const m = readRepoJson(MATRIX_RELPATH);
  const c = readRepoJson(m.contractFixture);
  const cells = expectedCells(m, c);
  assert.equal(new Set(cells.map((cell) => cell.template)).size, c.templates.length);
  assert.equal(c.templates.length, 11);
  assert.deepEqual([...new Set(cells.map((cell) => cell.carrier))].sort(), ["checkin", "guided", "ink", "manipulate", "mcq", "order", "reflect", "speak"]);
  for (const presentation of m.presentations) {
    assert.ok(cells.some((cell) => cell.presentation === presentation.id), `${presentation.id} draws at least one cell`);
  }
  for (const template of c.templates) {
    for (const register of REGISTER_IDS) {
      assert.ok(cells.some((cell) => cell.template === template.tag && cell.register === register), `${template.tag} in ${register}`);
    }
  }
});

test("the web runner reads the matrix file and hands its results to the judge", () => {
  const m = readRepoJson(MATRIX_RELPATH);
  const runner = m.tiers.find((tier) => tier.id === "web").runner;
  assert.ok(existsSync(path.join(REPO_ROOT, runner)));
  const source = readFileSync(path.join(REPO_ROOT, runner), "utf8");
  assert.ok(source.includes(MATRIX_RELPATH), "the runner reads the matrix definition");
  assert.ok(source.includes("scripts/ci/render-matrix.mjs"), "the runner calls the judge");
  assert.ok(!/\btest\.(skip|fixme|fail)\b/.test(source), "the runner skips nothing");
});
