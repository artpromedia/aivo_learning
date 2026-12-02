/**
 * e2e/fixtures/staging-journeys.expected.json ↔ e2e/tests/staging parity.
 *
 * The manifest enumerates every REQUIRED core and fixture journey by
 * `<spec basename>::<test title>`, and the workflow fails a lane when one is
 * missing from the Playwright report. That is only a real guard if the
 * manifest tracks the specs: a title edited in a spec without the manifest
 * would fail staging for the wrong reason, and a spec added to a lane's
 * matcher without enrolment would leave the floor where it was. This test
 * parses the spec sources the same way a reviewer would (the `test("…")`
 * literals) and asserts the two sets are identical per lane.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const STAGING = path.join(ROOT, "e2e", "tests", "staging");
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "e2e", "fixtures", "staging-journeys.expected.json"), "utf8"));

// Mirrors e2e/playwright.config.ts: the fixture project's exact spec set, and
// the core project = every staging spec minus fixture + Clerk/contract specs.
const FIXTURE_SPECS = [
  "focus-browser-strict-lock.spec.ts",
  "notification-destinations.spec.ts",
  "invitation-identity-acceptance.spec.ts",
  "invitation-collaboration-acceptance.spec.ts",
];
const NON_CORE = new Set([
  ...FIXTURE_SPECS,
  "clerk-adult-journeys.spec.ts",
  "canonical-host.spec.ts",
  "exchange-contract-live.spec.ts",
  "exchange-fault-isolated.spec.ts",
  // Its own project (staging-iep-s12-chromium): the core project ignores it.
  "iep-canonical-s12.spec.ts",
]);

/**
 * The staging specs the core project (`staging-chromium`) ignores, read from
 * e2e/playwright.config.ts itself: each `testIgnore` entry is a regex literal
 * or a named regex constant declared in the same file. NON_CORE above is the
 * reviewed copy of that list; the test below fails when the two drift, which
 * is how a spec moved to its own project left this suite red without anyone
 * touching the manifest.
 */
function coreIgnoredByConfig(files) {
  const config = fs.readFileSync(path.join(ROOT, "e2e", "playwright.config.ts"), "utf8");
  const project = config.slice(config.indexOf('name: "staging-chromium"'));
  const list = /testIgnore:\s*\[([\s\S]*?)\]/.exec(project)?.[1];
  assert.ok(list, "the staging-chromium project declares a testIgnore list");
  const patterns = [];
  for (const raw of list.split("\n").map((line) => line.trim().replace(/,$/, "")).filter(Boolean)) {
    const literal = /^\/(.+)\/([a-z]*)$/.exec(raw);
    if (literal) {
      patterns.push(new RegExp(literal[1], literal[2]));
      continue;
    }
    assert.match(raw, /^[A-Z0-9_]+$/, `unrecognised testIgnore entry: ${raw}`);
    const declared = new RegExp(`const ${raw} =\\s*\\n?\\s*\\/(.+)\\/([a-z]*);`).exec(config);
    assert.ok(declared, `testIgnore names ${raw}, which is not a regex constant in playwright.config.ts`);
    patterns.push(new RegExp(declared[1], declared[2]));
  }
  return files.filter((file) => patterns.some((re) => re.test(`tests/staging/${file}`)));
}

/** `test("title", …)` literals in source order (describe titles are not part of the id). */
function titlesIn(file) {
  const src = fs.readFileSync(path.join(STAGING, file), "utf8");
  const re = /^\s*test\(\s*(["'`])((?:\\.|(?!\1).)*)\1\s*,/gm;
  const out = [];
  for (const m of src.matchAll(re)) out.push(m[2]);
  return out;
}

function idsFor(files) {
  return files.flatMap((file) => titlesIn(file).map((title) => `${file}::${title}`)).sort();
}

test("fixture lane manifest equals the fixture specs' test titles", () => {
  assert.deepEqual([...manifest.lanes.fixture.journeys].sort(), idsFor(FIXTURE_SPECS));
});

test("core lane manifest equals the core specs' test titles", () => {
  const coreFiles = fs
    .readdirSync(STAGING)
    .filter((f) => f.endsWith(".spec.ts") && !NON_CORE.has(f))
    .sort();
  assert.ok(coreFiles.length > 0);
  assert.deepEqual([...manifest.lanes.core.journeys].sort(), idsFor(coreFiles));
});

test("NON_CORE is exactly the set of staging specs the core Playwright project ignores", () => {
  const files = fs.readdirSync(STAGING).filter((f) => f.endsWith(".spec.ts")).sort();
  assert.deepEqual([...NON_CORE].sort(), coreIgnoredByConfig(files));
});

test("every enumerated id is unique and well-formed", () => {
  for (const lane of Object.values(manifest.lanes)) {
    const ids = lane.journeys;
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.match(id, /^[a-z0-9-]+\.spec\.ts::.+$/);
  }
});
