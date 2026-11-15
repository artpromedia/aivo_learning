#!/usr/bin/env node
/**
 * check-journal-on-main.mjs — does the dispatched ref's drizzle journal carry
 * entries that main does not? (H7, the second half of D4.)
 *
 * reusable-db-migrate.yml applies the migrations of whatever commit
 * migrations.yml was dispatched from. A staging `migrate` or
 * `backfill-journal[-heal]` from a branch whose journal has entries main
 * lacks records those entries in staging's `drizzle.__drizzle_migrations`
 * under the branch's tags; when main later lands different files for the same
 * numbers, staging holds rows that match no journal entry (hazard H5 /
 * item D3: `db:migrate:down` refuses on staging since 2026-11-08). The
 * workflow therefore refuses those actions on staging unless the operator
 * sets the explicit `allow_unmerged_journal` override.
 *
 * An entry is identified by its tag (`0410_session_paging_grace_expiry_indexes`).
 * An entry with the same tag but a different idx or `when` is reported too:
 * the migrator orders and records by them, so it is not the entry main has.
 * So is an entry whose `<tag>.sql` differs from main's file of that name
 * (compared by git blob sha against main's listing of the directory): the migrator
 * would apply and record the ref's SQL under a tag main defines differently,
 * and never re-run it once main's version lands.
 *
 * Usage:
 *   node scripts/ci/check-journal-on-main.mjs --journal <ref journal> --main-journal <main journal> \
 *     --main-files <main's git-trees-API listing of the migrations dir> [--migrations-dir <dir>] [--json]
 *   --main-files also accepts a contents-API directory listing (an array);
 *   the workflow reads the git trees API, which lists up to 100,000 entries
 *   and says when it truncated, where the contents API stops at 1,000.
 *   --migrations-dir defaults to the journal's grandparent (packages/db/drizzle).
 * Exit: 0 every entry is on main, 1 entries main lacks (listed), 2 unreadable input.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The contents API lists at most this many entries of one directory. */
export const CONTENTS_LISTING_LIMIT = 1000;

/** git's blob id of `bytes` (what the contents API reports as `sha`). */
export function gitBlobSha(bytes) {
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

/**
 * Parse main's listing of the migrations directory into Map<file name, blob
 * sha>; throws with a reason. Two shapes:
 *   - the git trees API (`GET /repos/{o}/{r}/git/trees/{tree sha}`, not
 *     recursive): `{ sha, tree: [{ path, type, sha }], truncated }`. A
 *     listing the API marks `truncated` proves nothing.
 *   - the contents API (an array of `{ name, sha }`), which lists at most
 *     CONTENTS_LISTING_LIMIT entries without saying it stopped, so a listing
 *     at the limit proves nothing.
 */
export function parseListing(text, label) {
  let doc;
  try {
    doc = JSON.parse(text);
  } catch (e) {
    throw new Error(`${label}: not JSON (${e.message})`);
  }
  if (doc && !Array.isArray(doc) && typeof doc === "object" && "tree" in doc) return parseTree(doc, label);
  if (!Array.isArray(doc) || doc.length === 0) throw new Error(`${label}: not a non-empty directory listing`);
  if (doc.length >= CONTENTS_LISTING_LIMIT) throw new Error(`${label}: ${doc.length} entries reaches the contents API listing limit; it may be truncated`);
  const files = new Map();
  for (const [i, f] of doc.entries()) {
    if (!f || typeof f.name !== "string" || typeof f.sha !== "string") throw new Error(`${label}: entry ${i} has no name/sha`);
    files.set(f.name, f.sha);
  }
  return files;
}

function parseTree(doc, label) {
  if (doc.truncated !== false) {
    throw new Error(
      doc.truncated === true
        ? `${label}: the git trees API truncated the listing, so main's migration files cannot all be compared`
        : `${label}: the git trees listing does not say whether it is complete (no truncated: false)`,
    );
  }
  if (!Array.isArray(doc.tree) || doc.tree.length === 0) throw new Error(`${label}: not a non-empty tree listing`);
  const files = new Map();
  for (const [i, f] of doc.tree.entries()) {
    if (!f || typeof f.path !== "string" || typeof f.sha !== "string" || typeof f.type !== "string") {
      throw new Error(`${label}: tree entry ${i} has no path/type/sha`);
    }
    if (f.type === "blob") files.set(f.path, f.sha);
  }
  return files;
}

/** Parse and shape-check a drizzle `_journal.json`; throws with a reason. */
export function parseJournal(text, label) {
  let doc;
  try {
    doc = JSON.parse(text);
  } catch (e) {
    throw new Error(`${label}: not JSON (${e.message})`);
  }
  if (!doc || !Array.isArray(doc.entries)) throw new Error(`${label}: no entries array`);
  for (const [i, entry] of doc.entries.entries()) {
    if (!entry || typeof entry.tag !== "string" || entry.tag === "") throw new Error(`${label}: entry ${i} has no tag`);
  }
  if (doc.entries.length === 0) throw new Error(`${label}: empty journal`);
  return doc;
}

/**
 * Entries of `ref` that `main` does not carry. Returns
 * [{ tag, reason: "absent" | "differs", detail? }] in journal order.
 */
export function entriesMainLacks(ref, main, { mainFiles, migrationsDir } = {}) {
  const onMain = new Map(main.entries.map((e) => [e.tag, e]));
  const out = [];
  for (const entry of ref.entries) {
    const m = onMain.get(entry.tag);
    if (!m) {
      out.push({ tag: entry.tag, reason: "absent" });
      continue;
    }
    const diffs = ["idx", "when"].filter((k) => m[k] !== entry[k]).map((k) => `${k} ${JSON.stringify(entry[k])} vs main ${JSON.stringify(m[k])}`);
    if (mainFiles) {
      const name = `${entry.tag}.sql`;
      const local = join(migrationsDir, name);
      const localSha = existsSync(local) ? gitBlobSha(readFileSync(local)) : null;
      if (localSha === null) diffs.push(`${name} missing from this ref`);
      else if (!mainFiles.has(name)) diffs.push(`${name} missing from main`);
      else if (mainFiles.get(name) !== localSha) diffs.push(`${name} differs from main's (blob ${localSha.slice(0, 12)} vs ${mainFiles.get(name).slice(0, 12)})`);
    }
    if (diffs.length) out.push({ tag: entry.tag, reason: "differs", detail: diffs.join(", ") });
  }
  return out;
}

function parseArgs(argv) {
  const args = { json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") args.json = true;
    else if (a === "--journal") args.journal = argv[++i];
    else if (a === "--main-journal") args.mainJournal = argv[++i];
    else if (a === "--main-files") args.mainFiles = argv[++i];
    else if (a === "--migrations-dir") args.migrationsDir = argv[++i];
    else throw new Error(`unknown argument ${a}`);
  }
  if (!args.journal || !args.mainJournal || !args.mainFiles) throw new Error("--journal, --main-journal and --main-files are required");
  args.migrationsDir ??= dirname(dirname(args.journal));
  return args;
}

export function main(argv = process.argv.slice(2), out = console) {
  let args;
  let ref;
  let mainJournal;
  let mainFiles;
  try {
    args = parseArgs(argv);
    ref = parseJournal(readFileSync(args.journal, "utf8"), args.journal);
    mainJournal = parseJournal(readFileSync(args.mainJournal, "utf8"), "main journal");
    mainFiles = parseListing(readFileSync(args.mainFiles, "utf8"), "main migrations listing");
  } catch (e) {
    out.error(`check-journal-on-main: cannot judge: ${e.message}`);
    return 2;
  }
  const lacking = entriesMainLacks(ref, mainJournal, { mainFiles, migrationsDir: args.migrationsDir });
  if (args.json) {
    out.log(JSON.stringify({ refEntries: ref.entries.length, mainEntries: mainJournal.entries.length, lacking }, null, 2));
  } else if (lacking.length === 0) {
    out.log(`OK: all ${ref.entries.length} journal entries of this ref are on main (main has ${mainJournal.entries.length}).`);
  } else {
    out.log(`${lacking.length} journal ${lacking.length === 1 ? "entry of this ref is" : "entries of this ref are"} not on main:`);
    for (const l of lacking) out.log(`  ${l.tag}: ${l.reason === "absent" ? "absent from main" : `differs from main (${l.detail})`}`);
  }
  return lacking.length === 0 ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = main();
}
