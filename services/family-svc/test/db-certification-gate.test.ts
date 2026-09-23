/**
 * P07 — the AIVO_REQUIRE_DB_CERTIFICATION contract of this service's
 * real-Postgres suites (test/helpers/db-gate.ts), proven by running a real
 * suite in a child `tsx --test` process:
 *
 *   - an ordinary run without DATABASE_URL SKIPS (the dev convention stays);
 *   - a certification run without DATABASE_URL FAILS at load — never a skip;
 *   - a certification run that hands the RLS runtime-role matrix an
 *     over-privileged connection (the owner/superuser) FAILS — the matrix is
 *     never "proven" on a role RLS does not bind, and never quietly skipped;
 *   - the teacher-syllabus OCR cases, whose in-suite prerequisite is the
 *     tesseract/pdftoppm CLIs, skip without them in an ordinary run and FAIL
 *     without them in a certification run.
 *
 * All but the runtime-role case need no database and run everywhere; that one
 * is DB-gated like every real-Postgres suite (it runs in the certification job).
 */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

const SERVICE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TSX_CLI = path.join(SERVICE_DIR, "node_modules", "tsx", "dist", "cli.mjs");
const GATE_KEYS = ["DATABASE_URL", "AIVO_RLS_RUNTIME_DATABASE_URL", "AIVO_REQUIRE_DB_CERTIFICATION"];

function childEnv(overrides: Record<string, string>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const k of GATE_KEYS) delete env[k];
  // node:test marks its own child processes; a nested runner that inherits
  // the marker reports in the internal child protocol instead of TAP.
  delete env.NODE_TEST_CONTEXT;
  return { ...env, ...overrides };
}

function runSuite(file: string, env: NodeJS.ProcessEnv, extraArgs: string[] = []) {
  const res = spawnSync(process.execPath, [TSX_CLI, "--test", "--test-reporter=tap", ...extraArgs, file], {
    cwd: SERVICE_DIR,
    env,
    encoding: "utf8",
    timeout: 240_000,
  });
  const out = `${res.stdout ?? ""}${res.stderr ?? ""}`;
  const count = (k: string) => Number(out.match(new RegExp(`^# ${k} (\\d+)$`, "m"))?.[1] ?? Number.NaN);
  return { status: res.status, out, pass: count("pass"), fail: count("fail"), skipped: count("skipped") };
}

test("ordinary run without DATABASE_URL: a real-Postgres suite skips (dev convention)", () => {
  const r = runSuite("test/aac-board.test.ts", childEnv({}));
  assert.equal(r.status, 0, r.out);
  assert.equal(r.fail, 0, r.out);
  assert.equal(r.pass, 0, r.out);
  assert.equal(r.skipped, 2, r.out);
});

test("certification run (AIVO_REQUIRE_DB_CERTIFICATION=1) without DATABASE_URL: the suite FAILS, never skips", () => {
  const r = runSuite("test/aac-board.test.ts", childEnv({ AIVO_REQUIRE_DB_CERTIFICATION: "1" }));
  assert.notEqual(r.status, 0, r.out);
  assert.equal(r.skipped, 0, r.out);
  assert.ok(r.fail >= 1, r.out);
  assert.match(r.out, /AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set/);
});

// The teacher-syllabus OCR cases carry a second, in-suite prerequisite: the
// tesseract / pdftoppm CLIs. They are checked before the app (or the
// database) is touched, so these runs need no database: DATABASE_URL only has
// to be set for the suite's DB gate to let the cases start, and PATH is
// emptied of the CLIs (node and tsx are launched by absolute path).
const NEVER_CONTACTED_DB = "postgres://nobody@127.0.0.1:1/never_contacted";
const OCR_CASES = ["--test-name-pattern", "OCR'd \\(tesseract\\)|takes the OCR branch"];
const PATH_WITHOUT_OCR = mkdtempSync(path.join(tmpdir(), "aivo-no-ocr-path-"));
after(() => rmSync(PATH_WITHOUT_OCR, { recursive: true, force: true }));

test("ordinary run without the OCR CLIs: the syllabus OCR cases skip loudly (dev convention)", () => {
  const r = runSuite("test/teacher-syllabus.test.ts", childEnv({ DATABASE_URL: NEVER_CONTACTED_DB, PATH: PATH_WITHOUT_OCR }), OCR_CASES);
  assert.equal(r.status, 0, r.out);
  assert.equal(r.fail, 0, r.out);
  assert.equal(r.pass, 0, r.out);
  assert.equal(r.skipped, 2, r.out);
  assert.match(r.out, /# SKIP tesseract\/pdftoppm not installed on this host/);
});

test("certification run without the OCR CLIs: the syllabus OCR cases FAIL, never skip", () => {
  const r = runSuite(
    "test/teacher-syllabus.test.ts",
    childEnv({ AIVO_REQUIRE_DB_CERTIFICATION: "1", DATABASE_URL: NEVER_CONTACTED_DB, PATH: PATH_WITHOUT_OCR }),
    OCR_CASES,
  );
  assert.notEqual(r.status, 0, r.out);
  assert.equal(r.skipped, 0, r.out);
  assert.equal(r.pass, 0, r.out);
  assert.equal(r.fail, 2, r.out);
  assert.match(r.out, /AIVO_REQUIRE_DB_CERTIFICATION=1: required prerequisite missing — tesseract\/pdftoppm not installed/);
});

test(
  "certification run with an over-privileged runtime connection: the RLS role matrix FAILS, never skips",
  { skip: SKIP },
  () => {
    // The owner connection (superuser / table owner in every test cluster)
    // standing in for the runtime role — exactly the "run the runtime-role
    // matrix as owner to make it pass" shortcut the certification forbids.
    const owner = process.env.DATABASE_URL!;
    const r = runSuite(
      "test/learner-read-policy-rls-role.test.ts",
      childEnv({ AIVO_REQUIRE_DB_CERTIFICATION: "1", DATABASE_URL: owner, AIVO_RLS_RUNTIME_DATABASE_URL: owner }),
    );
    assert.notEqual(r.status, 0, r.out);
    assert.equal(r.skipped, 0, r.out);
    assert.equal(r.pass, 0, r.out);
    assert.ok(r.fail >= 1, r.out);
    assert.match(
      r.out,
      /required prerequisite missing — runtime role (\S+ is superuser\/bypassrls|is \S+, not the production-equivalent app_runtime role|\S+ owns learners)/,
    );
  },
);
