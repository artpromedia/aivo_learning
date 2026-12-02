/**
 * e2e/fixtures/staging-journeys.expected.json ↔ e2e/tests/staging parity.
 *
 * The manifest enumerates every REQUIRED core and fixture journey by
 * `<spec basename>::<test title>`, and the workflow fails a lane when one is
 * missing from the Playwright report. That is only a real guard if the
 * manifest tracks the specs: a title edited in a spec without the manifest
 * would fail staging for the wrong reason, and a spec added to a lane's
 * matcher without enrolment would leave the floor where it was. This test
 * reads each lane's spec set from the Playwright config, parses the spec
 * sources the same way a reviewer would (the `test("…")` literals) and
 * asserts the two sets are identical per lane.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const STAGING = path.join(ROOT, "e2e", "tests", "staging");
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "e2e", "fixtures", "staging-journeys.expected.json"), "utf8"));

// Lane membership is read from e2e/playwright.config.ts itself: which specs
// the `staging-chromium` (core) and `staging-fixture-chromium` projects
// collect. A list copied into this file went stale when the config gave the
// S12 canonical IEP journey its own project (staging-iep-s12-chromium): the
// copy still counted that spec as core, and no job ran this test to say so.
const CONFIG = fs.readFileSync(path.join(ROOT, "e2e", "playwright.config.ts"), "utf8");
// A regex literal's body: escapes, character classes (which may hold "/"), anything else.
const REGEX_BODY = String.raw`(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\[\n])+`;

/** `/…/flags`, or the name of a `const NAME = /…/;` declared in the config → RegExp. */
function regexOf(expression) {
  const text = expression.trim();
  const literal = new RegExp(`^/(${REGEX_BODY})/([a-z]*)$`).exec(text);
  if (literal) return new RegExp(literal[1], literal[2]);
  assert.match(text, /^[A-Za-z_$][\w$]*$/, `playwright.config.ts: unsupported pattern expression ${text}`);
  const declared = new RegExp(`const\\s+${text}\\s*=\\s*/(${REGEX_BODY})/([a-z]*)\\s*;`).exec(CONFIG);
  assert.ok(declared, `playwright.config.ts: no \`const ${text} = /…/;\``);
  return new RegExp(declared[1], declared[2]);
}

/** The testMatch and testIgnore patterns of one Playwright project. */
function projectPatterns(name) {
  const at = CONFIG.indexOf(`name: "${name}"`);
  assert.ok(at >= 0, `playwright.config.ts has no project named ${name}`);
  const next = CONFIG.indexOf('name: "', at + 1);
  const block = CONFIG.slice(at, next < 0 ? undefined : next);
  const match = /testMatch:\s*([^,\n]+),/.exec(block);
  assert.ok(match, `${name}: testMatch is a single pattern`);
  const ignore = [];
  const list = /testIgnore:\s*\[([\s\S]*?)\n\s*\],/.exec(block);
  if (list) {
    const item = new RegExp(`/${REGEX_BODY}/[a-z]*|[A-Za-z_$][\\w$]*`, "g");
    for (const line of list[1].split("\n")) {
      const code = line.replace(/^\s*\/\/.*$/, "");
      for (const m of code.matchAll(item)) ignore.push(regexOf(m[0]));
    }
  }
  return { match: regexOf(match[1]), ignore };
}

/** Every *.spec.ts under e2e/tests/staging as Playwright sees it: `tests/staging/…`. */
function stagingSpecs(dir = STAGING, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) stagingSpecs(abs, out);
    else if (entry.name.endsWith(".spec.ts")) out.push(path.relative(path.join(ROOT, "e2e"), abs).split(path.sep).join("/"));
  }
  return out.sort();
}

/** The specs a project collects: testMatch, minus testIgnore. */
function collectedBy(name) {
  const { match, ignore } = projectPatterns(name);
  return stagingSpecs().filter((rel) => match.test(rel) && !ignore.some((re) => re.test(rel)));
}

/** `test("title", …)` literals in source order (describe titles are not part of the id). */
function titlesIn(rel) {
  const src = fs.readFileSync(path.join(ROOT, "e2e", rel), "utf8");
  const re = /^\s*test\(\s*(["'`])((?:\\.|(?!\1).)*)\1\s*,/gm;
  const out = [];
  for (const m of src.matchAll(re)) out.push(m[2]);
  return out;
}

function idsFor(files) {
  return files.flatMap((rel) => titlesIn(rel).map((title) => `${path.posix.basename(rel)}::${title}`)).sort();
}

test("the lanes are read from the Playwright config, not from a copy of it", () => {
  const core = collectedBy("staging-chromium");
  const fixture = collectedBy("staging-fixture-chromium");
  assert.ok(core.includes("tests/staging/exact-sha-journeys.spec.ts"), "the core project collects the exact-SHA journeys");
  assert.ok(fixture.includes("tests/staging/invitation-identity-acceptance.spec.ts"), "the fixture project collects the invitation journeys");
  assert.deepEqual(core.filter((rel) => fixture.includes(rel)), [], "no spec is in both lanes");
  // Specs with a project of their own are not core: each is gated on its own
  // provisioning, and the core lane's zero-skip gate would fail on them.
  for (const own of ["clerk-adult-journeys", "canonical-host", "exchange-contract-live", "exchange-fault-isolated", "iep-canonical-s12", "homework-oversight/family-sharing"]) {
    assert.ok(!core.includes(`tests/staging/${own}.spec.ts`), `${own} is not collected by the core project`);
    assert.ok(stagingSpecs().includes(`tests/staging/${own}.spec.ts`), `${own} still exists (update this list when it moves)`);
  }
});

test("fixture lane manifest equals the fixture specs' test titles", () => {
  const fixtureFiles = collectedBy("staging-fixture-chromium");
  assert.ok(fixtureFiles.length > 0);
  assert.deepEqual([...manifest.lanes.fixture.journeys].sort(), idsFor(fixtureFiles));
});

test("core lane manifest equals the core specs' test titles", () => {
  const coreFiles = collectedBy("staging-chromium");
  assert.ok(coreFiles.length > 0);
  assert.deepEqual([...manifest.lanes.core.journeys].sort(), idsFor(coreFiles));
});

test("every enumerated id is unique and well-formed", () => {
  for (const lane of Object.values(manifest.lanes)) {
    const ids = lane.journeys;
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.match(id, /^[a-z0-9-]+\.spec\.ts::.+$/);
  }
});
