/**
 * scanner-vanished-file.test.mjs
 *
 * A scanner lists a directory and then stats or reads each entry. When
 * another process removes an entry in between, the scanner has to skip it: a
 * file that is gone has nothing to scan, and a finding for it would name a
 * file that is not part of the repository. Every other failure still has to
 * stop the scanner, because a gate that could not look at a file that IS
 * there must not pass.
 *
 * The reproduction has no timing in it. A dangling symlink is listed by
 * readdir and fails stat and read with ENOENT, which is what a removed file
 * looks like. The counter-case is a symlink that points at itself: it is
 * there and cannot be opened (ELOOP), so the scanner must fail.
 *
 * Every fixture is built under os.tmpdir(). Nothing is written into the
 * checkout: a scanner that finds its root from its own location is copied
 * into the fixture and run from there.
 */
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { auditRoot } from "../ci/audit-root.mjs";
import { isVanished, readListedDir, readListedFile, statListed } from "../ci/listed-files.mjs";
import { scanDeadLoggers, scanServices } from "../ci/check-log-pii.mjs";
import { scanServiceHelpers } from "../ci/check-storage-fallback-config.mjs";
import { evaluateWiringGate } from "../ci/check-wiring-gate.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRATCH = fs.mkdtempSync(path.join(os.tmpdir(), "scanner-vanished-"));
after(() => fs.rmSync(SCRATCH, { recursive: true, force: true }));

let fixtureCount = 0;

/** A fresh directory under SCRATCH holding `files` ({ "rel/path": "text" }). */
function fixture(files = {}) {
  fixtureCount += 1;
  const root = path.join(SCRATCH, `fixture-${fixtureCount}`);
  fs.mkdirSync(root, { recursive: true });
  for (const [rel, text] of Object.entries(files)) writeFile(root, rel, text);
  return root;
}

function writeFile(root, rel, text) {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, text);
}

/** An entry readdir lists and stat/read report as ENOENT: a file removed after the listing. */
function plantVanished(root, rel) {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.symlinkSync(path.join(root, "__never_created__"), abs);
}

/** An entry that is there and cannot be opened: a symlink to itself (ELOOP). */
function plantUnreadable(root, rel) {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.symlinkSync(path.basename(abs), abs);
}

// ── scripts/ci/listed-files.mjs ───────────────────────────────────────────

test("listed-files: a path that is there is read, stat-ed and listed as fs does it", () => {
  const root = fixture({ "src/a.ts": "alpha", "src/sub/b.ts": "beta" });
  assert.equal(readListedFile(path.join(root, "src/a.ts")), "alpha");
  assert.ok(statListed(path.join(root, "src/a.ts")).isFile());
  assert.ok(statListed(path.join(root, "src/sub")).isDirectory());
  assert.deepEqual(readListedDir(path.join(root, "src")).sort(), ["a.ts", "sub"]);
  const entries = readListedDir(path.join(root, "src"), { withFileTypes: true });
  assert.deepEqual(entries.map((e) => [e.name, e.isDirectory()]).sort(), [["a.ts", false], ["sub", true]]);
});

test("listed-files: an entry removed after the listing reads as null, stats as null and lists as empty", () => {
  const root = fixture({ "src/keep.ts": "keep", "src/gone.ts": "gone", "src/sub/inner.ts": "inner" });
  const dir = path.join(root, "src");
  const listed = fs.readdirSync(dir).sort();
  assert.deepEqual(listed, ["gone.ts", "keep.ts", "sub"]);

  // The other process, between this scanner's listing and its reads.
  fs.rmSync(path.join(dir, "gone.ts"));
  fs.rmSync(path.join(dir, "sub"), { recursive: true });

  assert.equal(readListedFile(path.join(dir, "keep.ts")), "keep");
  assert.equal(readListedFile(path.join(dir, "gone.ts")), null);
  assert.equal(statListed(path.join(dir, "gone.ts")), null);
  assert.equal(statListed(path.join(dir, "sub")), null);
  assert.deepEqual(readListedDir(path.join(dir, "sub")), []);
  assert.deepEqual(readListedDir(path.join(dir, "sub"), { withFileTypes: true }), []);
});

test("listed-files: a dangling symlink is listed and reads the same way as a removed file", () => {
  const root = fixture({ "src/keep.ts": "keep" });
  plantVanished(root, "src/gone.ts");
  assert.ok(fs.readdirSync(path.join(root, "src")).includes("gone.ts"), "the fixture is listed");
  assert.equal(readListedFile(path.join(root, "src/gone.ts")), null);
  assert.equal(statListed(path.join(root, "src/gone.ts")), null);
  assert.deepEqual(readListedDir(path.join(root, "src/gone.ts")), []);
});

test("listed-files: only ENOENT is skipped, every other failure is thrown", () => {
  const root = fixture({ "src/file.ts": "text" });
  plantUnreadable(root, "src/loop.ts");
  const file = path.join(root, "src/file.ts");
  const loop = path.join(root, "src/loop.ts");

  // A directory where a file was expected.
  assert.throws(() => readListedFile(path.join(root, "src")), { code: "EISDIR" });
  // A file where a directory was expected.
  assert.throws(() => readListedDir(file), { code: "ENOTDIR" });
  assert.throws(() => statListed(path.join(file, "child")), { code: "ENOTDIR" });
  assert.throws(() => readListedFile(path.join(file, "child")), { code: "ENOTDIR" });
  // An entry that exists and cannot be opened.
  assert.throws(() => readListedFile(loop), { code: "ELOOP" });
  assert.throws(() => statListed(loop), { code: "ELOOP" });
  assert.throws(() => readListedDir(loop), { code: "ELOOP" });

  assert.equal(isVanished({ code: "ENOENT" }), true);
  for (const code of ["EACCES", "EISDIR", "ENOTDIR", "ELOOP", "EMFILE", "EIO", "EPERM"]) {
    assert.equal(isVanished({ code }), false, code);
  }
  assert.equal(isVanished(new Error("no code")), false);
  assert.equal(isVanished(null), false);
  assert.equal(isVanished(undefined), false);
});

// ── scripts/ci/audit-root.mjs ─────────────────────────────────────────────
// The default `fail` (print, exit 2) is exercised end to end by the
// "--repo is strict" test in auditor-mutation.test.mjs.

const usageError = (message) => {
  throw new Error(message);
};

test("audit-root: without --repo the auditor keeps its own checkout", () => {
  assert.equal(auditRoot([], "/default/root", usageError), "/default/root");
  assert.equal(auditRoot(["--json", "--quiet"], "/default/root", usageError), "/default/root");
});

test("audit-root: --repo <dir> names the tree to audit, as an absolute path", () => {
  const root = fixture({ "marker.txt": "x" });
  assert.equal(auditRoot(["--json", "--repo", root], "/default/root", usageError), root);
  const relative = path.relative(process.cwd(), root);
  assert.equal(auditRoot(["--repo", relative, "--quiet"], "/default/root", usageError), root);
});

test("audit-root: a --repo with no directory behind it is a usage error, never a silent fallback", () => {
  const root = fixture({ "marker.txt": "x" });
  assert.throws(() => auditRoot(["--repo"], "/default/root", usageError), /--repo needs a directory/);
  assert.throws(() => auditRoot(["--repo", "--json"], "/default/root", usageError), /--repo needs a directory/);
  assert.throws(() => auditRoot(["--repo", path.join(root, "absent")], "/default/root", usageError), /not a directory/);
  assert.throws(() => auditRoot(["--repo", path.join(root, "marker.txt")], "/default/root", usageError), /not a directory/);
});

// ── CI scanners whose entry points take a root ────────────────────────────

test("check-log-pii: a vanished source file is skipped and the real finding is still reported", () => {
  const root = fixture({
    "services/demo-svc/src/routes/real.ts": `req.log?.warn?.({ email: user.email }, "x");\n`,
  });
  plantVanished(root, "services/demo-svc/src/routes/gone.ts");
  plantVanished(root, "services/demo-svc/src/gone-dir");

  const findings = scanServices(root, ["services/demo-svc/src"]);
  assert.deepEqual(findings.map((f) => f.file), ["services/demo-svc/src/routes/real.ts"]);

  plantUnreadable(root, "services/demo-svc/src/routes/loop.ts");
  assert.throws(() => scanServices(root, ["services/demo-svc/src"]), { code: "ELOOP" });
});

test("check-log-pii: the dead-logger scan skips a vanished source file and keeps its findings", () => {
  const root = fixture({
    "services/off-svc/src/index.ts": `const app = Fastify({ logger: false });\n`,
    "services/off-svc/src/routes/a.ts": `export function h(req: any) {\n  req.log.warn("x");\n}\n`,
  });
  plantVanished(root, "services/off-svc/src/routes/gone.ts");

  const { findings, stale } = scanDeadLoggers(root, {});
  assert.deepEqual(findings.map((f) => `${f.file}:${f.line}`), ["services/off-svc/src/routes/a.ts:2"]);
  assert.deepEqual(stale, []);

  plantUnreadable(root, "services/off-svc/src/routes/loop.ts");
  assert.throws(() => scanDeadLoggers(root, {}), { code: "ELOOP" });
});

test("check-storage-fallback-config: a vanished helper file is skipped and the real helper is still found", () => {
  const root = fixture({
    "services/demo-svc/src/storage.ts": [
      'const S3_BUCKET = process.env.SYLLABUS_S3_BUCKET || "";',
      'const LOCAL_DIR = process.env.SYLLABUS_STORAGE_DIR || path.resolve(process.cwd(), "../../data/syllabi");',
    ].join("\n"),
  });
  plantVanished(root, "services/demo-svc/src/gone.ts");

  assert.deepEqual(scanServiceHelpers(root), [
    {
      service: "demo-svc",
      file: "services/demo-svc/src/storage.ts",
      dirVar: "SYLLABUS_STORAGE_DIR",
      fallback: "../../data/syllabi",
      bucketVar: "SYLLABUS_S3_BUCKET",
    },
  ]);

  plantUnreadable(root, "services/demo-svc/src/loop.ts");
  assert.throws(() => scanServiceHelpers(root), { code: "ELOOP" });
});

test("check-wiring-gate: a vanished candidate file references nothing and does not stop the search", () => {
  const feature = "packages/demo/src/feature.ts";
  const root = fixture({
    [feature]: "export function wiredFn() {}\nexport function unwiredFn() {}\n",
    "services/demo-svc/src/user.ts": 'import { wiredFn } from "@aivo/demo";\nwiredFn();\n',
  });
  plantVanished(root, "services/demo-svc/src/gone.ts");
  const addedExports = [
    { file: feature, symbol: "wiredFn" },
    { file: feature, symbol: "unwiredFn" },
  ];

  // The search for unwiredFn reads every candidate, the vanished one included.
  const result = evaluateWiringGate({ root, addedExports, allowlist: new Map() });
  assert.deepEqual(result.unwired, [{ file: feature, symbol: "unwiredFn" }]);
  assert.equal(result.checked, 2);

  plantUnreadable(root, "services/demo-svc/src/loop.ts");
  assert.throws(() => evaluateWiringGate({ root, addedExports, allowlist: new Map() }), { code: "ELOOP" });
});

// ── Scanners that find their root from their own location ─────────────────
// Each is copied into a fixture with the one module it imports
// (ci/listed-files.mjs) and run there. A scanner that grows another local
// import fails here with ERR_MODULE_NOT_FOUND: add the module to COPIED.

const COPIED = ["ci/listed-files.mjs"];

const SELF_ROOTED_SCANNERS = [
  {
    script: "check-fabricated-reads.mjs",
    dir: "apps/web/src/lib/api",
    clean: ["client.ts", "export const client = 1;\n"],
    defect: ["fallback.ts", 'export const read = () => ok<User>({ name: "Ada Lovelace" });\n'],
  },
  {
    script: "check-mobile-identity.mjs",
    dir: "apps/mobile/src/screens",
    clean: ["Home.tsx", "export const Home = () => null;\n"],
    defect: ["Profile.tsx", "const userId = currentUser?.id ?? role;\n"],
  },
  {
    script: "check-no-placeholder-exports.mjs",
    dir: "apps/web/src/lib",
    clean: ["report.ts", "export const report = 1;\n"],
    defect: ["download.ts", 'export const url = "export://report/123";\n'],
  },
];

function copyScanner(script) {
  const root = fixture();
  for (const rel of [script, ...COPIED]) {
    const to = path.join(root, "scripts", rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(ROOT, "scripts", rel), to);
  }
  return root;
}

function runCopied(root, script) {
  const run = spawnSync(process.execPath, [path.join(root, "scripts", script)], { cwd: root, encoding: "utf8" });
  return { code: run.status, stdout: run.stdout ?? "", stderr: run.stderr ?? "" };
}

for (const { script, dir, clean, defect } of SELF_ROOTED_SCANNERS) {
  test(`${script}: a vanished file is skipped, a real finding is kept, an unreadable file still fails`, () => {
    const root = copyScanner(script);
    writeFile(root, `${dir}/${clean[0]}`, clean[1]);
    plantVanished(root, `${dir}/gone.ts`);
    plantVanished(root, `${dir}/gone-dir`);

    const passing = runCopied(root, script);
    assert.equal(passing.code, 0, `clean tree with a vanished entry must pass\n${passing.stdout}\n${passing.stderr}`);
    assert.doesNotMatch(passing.stderr, /ENOENT/);
    assert.match(passing.stdout, /^PASS:/m);

    writeFile(root, `${dir}/${defect[0]}`, defect[1]);
    const failing = runCopied(root, script);
    assert.equal(failing.code, 1, `the planted defect must fail the scan\n${failing.stdout}\n${failing.stderr}`);
    assert.ok(failing.stdout.includes(`${dir}/${defect[0]}`), `the finding names the real file\n${failing.stdout}`);
    assert.match(failing.stdout, /^FAIL:/m);
    assert.doesNotMatch(failing.stdout + failing.stderr, /gone\.ts|gone-dir|ENOENT/, "the vanished entries are not reported");

    plantUnreadable(root, `${dir}/loop.ts`);
    const crashed = runCopied(root, script);
    assert.notEqual(crashed.code, 0, "a file that is there and cannot be read must not pass");
    assert.match(crashed.stderr, /ELOOP/);
    assert.doesNotMatch(crashed.stdout, /^(PASS|FAIL):/m, "the scan stops, it does not report a verdict");
  });
}
