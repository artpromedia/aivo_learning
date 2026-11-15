// H7 (second half of D4): staging must refuse `migrate` and
// `backfill-journal[-heal]` dispatched from a ref whose packages/db journal
// has entries main lacks, unless the operator sets allow_unmerged_journal;
// production must not loosen.
//
// The comparison (scripts/ci/check-journal-on-main.mjs) is tested directly,
// the guard step's `if:` is evaluated (not pattern-matched), and its shell is
// executed with a stub `gh` serving main's journal.
//
// Run: node --test scripts/ci/__tests__/journal-on-main.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CONTENTS_LISTING_LIMIT, entriesMainLacks, gitBlobSha, main, parseJournal, parseListing } from "../check-journal-on-main.mjs";
import { evaluate } from "./github-expression.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const PYTHON = process.platform === "win32" ? "python" : "python3";

function loadWorkflow(rel) {
  const res = spawnSync(PYTHON, ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", path.join(REPO_ROOT, rel)], { encoding: "utf8" });
  assert.equal(res.status, 0, `${rel} is not valid YAML: ${res.stderr}`);
  const doc = JSON.parse(res.stdout);
  doc.on = doc.on ?? doc.true;
  return doc;
}

const entry = (idx, tag, when = 1_790_000_000_000 + idx) => ({ idx, version: "7", when, tag, breakpoints: true });
const journal = (...entries) => ({ version: "7", dialect: "postgresql", entries });
const MAIN = journal(entry(0, "0000_init"), entry(1, "0001_users"));
const AHEAD = journal(entry(0, "0000_init"), entry(1, "0001_users"), entry(2, "0002_branch_only"));
const BEHIND = journal(entry(0, "0000_init"));
const RENUMBERED = journal(entry(0, "0000_init"), entry(1, "0001_users", 42));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "journal-on-main-"));
process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }));
let n = 0;
const write = (doc) => {
  const file = path.join(tmp, `j-${n++}.json`);
  fs.writeFileSync(file, typeof doc === "string" ? doc : JSON.stringify(doc));
  return file;
};
const quiet = { log: () => {}, error: () => {} };

// The ref's migration files, and main's contents-API listing of its own
// (name + git blob sha). MAIN_FILES is main's view of 0000 and 0001.
const SQL = { "0000_init": "CREATE TABLE a (id int);\n", "0001_users": "CREATE TABLE users (id int);\n", "0002_branch_only": "CREATE TABLE b (id int);\n" };
const sqlDir = (overrides = {}) => {
  const dir = path.join(tmp, `sql-${n++}`);
  fs.mkdirSync(dir);
  for (const [tag, body] of Object.entries({ ...SQL, ...overrides })) fs.writeFileSync(path.join(dir, `${tag}.sql`), body);
  return dir;
};
const listing = (tags, overrides = {}) =>
  [...tags.map((tag) => ({ name: `${tag}.sql`, sha: gitBlobSha(Buffer.from(overrides[tag] ?? SQL[tag])), type: "file" })), { name: "meta", sha: "0".repeat(40), type: "dir" }];
const MAIN_FILES = listing(["0000_init", "0001_users"]);
const EDITED = { "0001_users": "CREATE TABLE users (id bigint);\n" };
const filesOf = (doc) => new Map(doc.map((f) => [f.name, f.sha]));
// The same files as the git trees API lists them (what the guard reads).
const treeOf = (doc, truncated = false) => ({
  sha: "1".repeat(40),
  url: "https://api.github.com/repos/owner/repo/git/trees/1",
  tree: doc.map((f) => ({ path: f.name, mode: f.type === "dir" ? "040000" : "100644", type: f.type === "dir" ? "tree" : "blob", sha: f.sha })),
  truncated,
});
const MAIN_TREE = treeOf(MAIN_FILES);

test("entries main lacks: absent tags and same-tag entries that differ, nothing for a ref at or behind main", () => {
  assert.deepEqual(entriesMainLacks(MAIN, MAIN), []);
  assert.deepEqual(entriesMainLacks(BEHIND, MAIN), [], "a ref behind main carries nothing main lacks");
  assert.deepEqual(entriesMainLacks(AHEAD, MAIN), [{ tag: "0002_branch_only", reason: "absent" }]);
  const [differs] = entriesMainLacks(RENUMBERED, MAIN);
  assert.equal(differs.tag, "0001_users");
  assert.equal(differs.reason, "differs");
  assert.match(differs.detail, /^when 42 vs main/);
});

test("entries main lacks: a same-tag entry whose SQL differs from main's file is not main's entry", () => {
  const same = { mainFiles: filesOf(MAIN_FILES), migrationsDir: sqlDir() };
  assert.deepEqual(entriesMainLacks(MAIN, MAIN, same), []);
  assert.deepEqual(entriesMainLacks(AHEAD, MAIN, same), [{ tag: "0002_branch_only", reason: "absent" }]);
  const [edited, ...rest] = entriesMainLacks(MAIN, MAIN, { mainFiles: filesOf(MAIN_FILES), migrationsDir: sqlDir(EDITED) });
  assert.deepEqual(rest, []);
  assert.equal(edited.tag, "0001_users");
  assert.equal(edited.reason, "differs");
  assert.match(edited.detail, /0001_users\.sql differs from main's/);
  const [missing] = entriesMainLacks(MAIN, MAIN, { mainFiles: filesOf(listing(["0000_init"])), migrationsDir: sqlDir() });
  assert.match(missing.detail, /0001_users\.sql missing from main/);
  // The id is git's blob id, which the contents API reports as `sha`
  // (`git hash-object /dev/null`, and of SQL["0000_init"]).
  assert.equal(gitBlobSha(Buffer.alloc(0)), "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391");
  assert.equal(gitBlobSha(Buffer.from(SQL["0000_init"])), "75afa8faf7b29c5f6e08df9e881178cafe861812");
});

test("main's listing must be a readable, untruncated directory listing", () => {
  assert.equal(parseListing(JSON.stringify(MAIN_FILES), "x").get("0000_init.sql"), MAIN_FILES[0].sha);
  assert.throws(() => parseListing("<html>", "x"), /not JSON/);
  assert.throws(() => parseListing("[]", "x"), /non-empty/);
  assert.throws(() => parseListing(JSON.stringify({ message: "Not Found" }), "x"), /non-empty/);
  assert.throws(() => parseListing(JSON.stringify([{ name: "a.sql" }]), "x"), /no name\/sha/);
  const full = Array.from({ length: CONTENTS_LISTING_LIMIT }, (_, i) => ({ name: `${i}.sql`, sha: "0".repeat(40) }));
  assert.throws(() => parseListing(JSON.stringify(full), "x"), /may be truncated/);
});

test("main's git trees listing: blobs by path, and a truncated or unmarked listing proves nothing", () => {
  const files = parseListing(JSON.stringify(MAIN_TREE), "x");
  assert.equal(files.get("0000_init.sql"), MAIN_FILES[0].sha);
  assert.equal(files.has("meta"), false, "a subtree is not a migration file");
  assert.throws(() => parseListing(JSON.stringify(treeOf(MAIN_FILES, true)), "x"), /git trees API truncated the listing/);
  assert.throws(() => parseListing(JSON.stringify({ ...MAIN_TREE, truncated: undefined }), "x"), /does not say whether it is complete/);
  assert.throws(() => parseListing(JSON.stringify({ ...MAIN_TREE, tree: [] }), "x"), /non-empty tree listing/);
  assert.throws(() => parseListing(JSON.stringify({ ...MAIN_TREE, tree: [{ path: "a.sql" }] }), "x"), /no path\/type\/sha/);
  // Past the contents API's 1,000: the trees API listing still judges.
  const many = Array.from({ length: CONTENTS_LISTING_LIMIT + 500 }, (_, i) => ({ name: `${i}.sql`, sha: "0".repeat(40), type: "file" }));
  assert.equal(parseListing(JSON.stringify(treeOf(many)), "x").size, CONTENTS_LISTING_LIMIT + 500);
});

test("the CLI exits 0 / 1 / 2 and never judges an unreadable journal or listing", () => {
  const m = write(MAIN);
  const files = write(MAIN_FILES);
  const dir = sqlDir();
  const cli = (ref, mainJournal, mainFiles = files, migrationsDir = dir) =>
    main(["--journal", ref, "--main-journal", mainJournal, "--main-files", mainFiles, "--migrations-dir", migrationsDir], quiet);
  assert.equal(cli(write(MAIN), m), 0);
  assert.equal(cli(write(AHEAD), m), 1);
  assert.equal(cli(write(MAIN), m, files, sqlDir(EDITED)), 1, "an edited migration main already defines is refused");
  assert.equal(cli(write(AHEAD), write("not json")), 2);
  assert.equal(cli(write(AHEAD), write({ entries: [] })), 2, "an empty main journal proves nothing");
  assert.equal(cli(write(AHEAD), path.join(tmp, "missing.json")), 2);
  assert.equal(cli(write(MAIN), m, write("<html>")), 2, "an unreadable listing proves nothing");
  assert.equal(cli(write(MAIN), m, write(MAIN_TREE)), 0, "the trees API listing judges like the contents listing");
  assert.equal(cli(write(MAIN), m, write(MAIN_TREE), sqlDir(EDITED)), 1);
  assert.equal(cli(write(MAIN), m, write(treeOf(MAIN_FILES, true))), 2, "a truncated tree proves nothing");
  assert.equal(main(["--journal", write(MAIN), "--main-journal", m], quiet), 2, "the listing is required");
  assert.equal(main(["--journal", write(AHEAD)], quiet), 2);
  assert.throws(() => parseJournal(JSON.stringify({ entries: [{ idx: 0 }] }), "x"), /entry 0 has no tag/);
});

test("the committed packages/db journal parses as the guard reads it", () => {
  const doc = parseJournal(fs.readFileSync(path.join(REPO_ROOT, "packages/db/drizzle/meta/_journal.json"), "utf8"), "journal");
  assert.ok(doc.entries.length > 400);
});

// ── the workflow guard ───────────────────────────────────────────────────────

const REUSABLE = loadWorkflow(".github/workflows/reusable-db-migrate.yml");
const MIGRATE_STEPS = REUSABLE.jobs.migrate.steps;
const GUARD_INDEX = MIGRATE_STEPS.findIndex((s) => /^Refuse a staging journal that main lacks/.test(s.name ?? ""));
const GUARD = MIGRATE_STEPS[GUARD_INDEX];

test("reusable-db-migrate: allow_unmerged_journal is a declared, default-false boolean", () => {
  const input = REUSABLE.on.workflow_call.inputs.allow_unmerged_journal;
  assert.equal(input.type, "boolean");
  assert.equal(input.default, false);
  assert.equal(input.required, false);
});

test("reusable-db-migrate: the guard runs for exactly the journal-writing actions, before any cluster access", () => {
  assert.ok(GUARD, "the guard step exists");
  assert.equal(GUARD["continue-on-error"], undefined);
  const runs = (action, extra = {}) => evaluate(GUARD.if, { inputs: { environment: "staging", action, verify_only: false, verify_pending: false, ...extra } });
  for (const action of ["migrate", "backfill-journal", "backfill-journal-heal"]) assert.equal(runs(action), true, `${action} is guarded`);
  for (const action of ["status", "validate", "dry-run"]) assert.equal(runs(action), false, `${action} writes nothing and is not guarded`);
  assert.equal(runs("migrate", { verify_only: true }), false, "verify_only applies nothing");
  assert.equal(runs("migrate", { verify_pending: true }), false, "verify_pending applies nothing");
  // Every step that reaches the cluster or writes the journal comes after it.
  for (const re of [/^Write kubeconfig/, /^Tunnel to the database/, /^Backfill drizzle journal/, /^Run migration preflight/]) {
    const at = MIGRATE_STEPS.findIndex((s) => re.test(s.name ?? ""));
    assert.ok(at > GUARD_INDEX, `${re} runs after the guard`);
  }
  assert.equal(GUARD.env.ALLOW_UNMERGED_JOURNAL, "${{ inputs.allow_unmerged_journal }}");
  assert.equal(GUARD.env.ENVIRONMENT, "${{ inputs.environment }}");
  assert.equal(GUARD.env.MAIN_REF, "main");
  assert.equal(GUARD.env.JOURNAL, "packages/db/drizzle/meta/_journal.json");
  assert.equal(GUARD.env.MIGRATIONS_DIR, "packages/db/drizzle");
  assert.match(GUARD.run, /--main-files "\$\{main_files\}"/, "the guard compares the migration files, not only the journal");
  assert.match(GUARD.run, /gh api "repos\/\$\{GITHUB_REPOSITORY\}\/git\/trees\/\$\{migrations_tree\}"/, "the listing comes from the git trees API");
  assert.doesNotMatch(GUARD.run, /contents\/\$\{MIGRATIONS_DIR\}\?/, "not from the contents API, which stops at 1,000 entries");
});

/**
 * Run the guard's shell with a stub `gh` that serves `mainDoc` for the
 * journal, the migrations directory's tree sha for its parent's contents
 * listing (the `--jq` answer; `treeSha` null: no such directory) and
 * `mainFiles` for the git trees listing (a missing `mainDoc` or a null
 * `mainFiles`: that call fails). Any contents-API listing of the migrations
 * directory itself fails, so a guard that still reads it is caught.
 */
function runGuard({ environment, action = "migrate", allow = false, ref, mainDoc, mainFiles = MAIN_TREE, treeSha = "1".repeat(40), sql = {} }) {
  const bin = path.join(tmp, `bin-${n++}`);
  fs.mkdirSync(bin);
  const migrationsDir = sqlDir(sql);
  const serve = (doc) => (doc == null ? `echo "HTTP 404" >&2; exit 1` : `cat ${JSON.stringify(write(doc))}`);
  fs.writeFileSync(
    path.join(bin, "gh"),
    "#!/usr/bin/env bash\n" +
      'case "$*" in\n' +
      `  *"/contents/${migrationsDir}?"*) echo "the contents API lists at most 1000 entries" >&2; exit 1 ;;\n` +
      `  *"/contents/${path.dirname(migrationsDir)}?"*) ${treeSha == null ? "exit 0" : `echo ${treeSha}`} ;;\n` +
      `  *"/git/trees/${treeSha}"*) ${serve(mainFiles)} ;;\n` +
      `  *) ${serve(mainDoc)} ;;\n` +
      "esac\n",
    { mode: 0o755 },
  );
  const summary = path.join(tmp, `summary-${n++}.md`);
  const res = spawnSync("bash", ["-c", GUARD.run], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      ENVIRONMENT: environment,
      ACTION: action,
      ALLOW_UNMERGED_JOURNAL: String(allow),
      GH_TOKEN: "unused",
      GITHUB_REPOSITORY: "owner/repo",
      JOURNAL: write(ref),
      MIGRATIONS_DIR: migrationsDir,
      MAIN_REF: "main",
      GITHUB_STEP_SUMMARY: summary,
    },
  });
  return { code: res.status, out: `${res.stdout}${res.stderr}`, summary: fs.existsSync(summary) ? fs.readFileSync(summary, "utf8") : "" };
}

test("staging refuses a journal main lacks unless the override is set, and records the override", () => {
  for (const action of ["migrate", "backfill-journal", "backfill-journal-heal"]) {
    const refused = runGuard({ environment: "staging", action, ref: AHEAD, mainDoc: MAIN });
    assert.equal(refused.code, 1, `${action}: ${refused.out}`);
    assert.match(refused.out, /0002_branch_only/);
    assert.match(refused.out, /::error title=Unmerged journal::/);
  }
  const allowed = runGuard({ environment: "staging", ref: AHEAD, mainDoc: MAIN, allow: true });
  assert.equal(allowed.code, 0, allowed.out);
  assert.match(allowed.out, /::warning title=Unmerged journal allowed::/);
  assert.match(allowed.summary, /OVERRIDDEN/);
  assert.equal(runGuard({ environment: "staging", ref: RENUMBERED, mainDoc: MAIN }).code, 1, "a same-tag entry that differs from main is refused");
  const edited = runGuard({ environment: "staging", ref: MAIN, mainDoc: MAIN, sql: EDITED });
  assert.equal(edited.code, 1, "a migration file edited on this ref is refused although its journal entry matches main");
  assert.match(edited.out, /0001_users\.sql differs from main's/);
});

test("staging passes a ref at or behind main, and fails closed when main's journal cannot be read", () => {
  const same = runGuard({ environment: "staging", ref: MAIN, mainDoc: MAIN });
  assert.equal(same.code, 0, same.out);
  assert.match(same.summary, /Main-journal guard: OK/);
  assert.equal(runGuard({ environment: "staging", ref: BEHIND, mainDoc: MAIN }).code, 0);
  const unreadable = runGuard({ environment: "staging", ref: MAIN });
  assert.equal(unreadable.code, 1, "no main journal, no proof");
  assert.match(unreadable.out, /could not compare/);
  assert.equal(runGuard({ environment: "staging", ref: MAIN, mainDoc: "<html>" }).code, 1, "an unparseable main journal is no proof either");
  const noListing = runGuard({ environment: "staging", ref: MAIN, mainDoc: MAIN, mainFiles: null });
  assert.equal(noListing.code, 1, "no listing of main's migration files, no proof");
  assert.match(noListing.out, /could not compare/);
  const noTree = runGuard({ environment: "staging", ref: MAIN, mainDoc: MAIN, treeSha: null });
  assert.equal(noTree.code, 1, "no migrations directory on main, no proof");
  assert.match(noTree.out, /could not compare/);
  const truncated = runGuard({ environment: "staging", ref: MAIN, mainDoc: MAIN, mainFiles: treeOf(MAIN_FILES, true) });
  assert.equal(truncated.code, 1, "a truncated tree listing fails closed");
  assert.match(truncated.out, /git trees API truncated the listing/);
  assert.equal(runGuard({ environment: "staging", ref: MAIN, allow: true }).code, 0, "the override also covers an unreadable main journal, on staging only");
});

test("production does not loosen: the guard leaves it to its own gates and refuses the override", () => {
  const plain = runGuard({ environment: "production", ref: AHEAD, mainDoc: MAIN });
  assert.equal(plain.code, 0, plain.out);
  const overridden = runGuard({ environment: "production", ref: AHEAD, mainDoc: MAIN, allow: true });
  assert.equal(overridden.code, 1, overridden.out);
  assert.match(overridden.out, /::error title=Override refused::/);
});

test("migrations.yml: the override is an operator input that only the staging path receives", () => {
  const wf = loadWorkflow(".github/workflows/migrations.yml");
  const input = wf.on.workflow_dispatch.inputs.allow_unmerged_journal;
  assert.equal(input.type, "boolean");
  assert.equal(input.default, false);
  assert.equal(input.required, false);
  assert.equal(wf.jobs["migrate-staging"].with.allow_unmerged_journal, "${{ inputs.allow_unmerged_journal }}");
  for (const [id, job] of Object.entries(wf.jobs)) {
    if (job.uses !== "./.github/workflows/reusable-db-migrate.yml" || id === "migrate-staging") continue;
    assert.equal(job.with?.allow_unmerged_journal, undefined, `${id} must not pass the staging override`);
  }
  for (const rel of [".github/workflows/deploy-staging.yml", ".github/workflows/deploy-production.yml"]) {
    for (const [id, job] of Object.entries(loadWorkflow(rel).jobs)) {
      if (job.uses === "./.github/workflows/reusable-db-migrate.yml") assert.equal(job.with?.allow_unmerged_journal, undefined, `${rel} ${id}`);
    }
  }
});
