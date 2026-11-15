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
 *
 * Usage:
 *   node scripts/ci/check-journal-on-main.mjs --journal <ref journal> --main-journal <main journal> [--json]
 * Exit: 0 every entry is on main, 1 entries main lacks (listed), 2 unreadable input.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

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
export function entriesMainLacks(ref, main) {
  const onMain = new Map(main.entries.map((e) => [e.tag, e]));
  const out = [];
  for (const entry of ref.entries) {
    const m = onMain.get(entry.tag);
    if (!m) {
      out.push({ tag: entry.tag, reason: "absent" });
      continue;
    }
    const diffs = ["idx", "when"].filter((k) => m[k] !== entry[k]).map((k) => `${k} ${JSON.stringify(entry[k])} vs main ${JSON.stringify(m[k])}`);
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
    else throw new Error(`unknown argument ${a}`);
  }
  if (!args.journal || !args.mainJournal) throw new Error("--journal and --main-journal are required");
  return args;
}

export function main(argv = process.argv.slice(2), out = console) {
  let args;
  let ref;
  let mainJournal;
  try {
    args = parseArgs(argv);
    ref = parseJournal(readFileSync(args.journal, "utf8"), args.journal);
    mainJournal = parseJournal(readFileSync(args.mainJournal, "utf8"), "main journal");
  } catch (e) {
    out.error(`check-journal-on-main: cannot judge: ${e.message}`);
    return 2;
  }
  const lacking = entriesMainLacks(ref, mainJournal);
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
