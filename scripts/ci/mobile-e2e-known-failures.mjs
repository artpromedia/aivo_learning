#!/usr/bin/env node
/**
 * The Mobile E2E known-failure ledger: validate it, and label a lane's
 * failures against it in the job summary.
 *
 * Why this exists. Mobile E2E has been red for a long time, so a red run says
 * nothing by itself: a failure that started today looks the same as one that
 * has failed for weeks. The ledger (apps/mobile/.maestro/known-failures.json)
 * names each flow that is known to fail, with a tracked issue or pull
 * request, an owner and an expiry date. This script sorts a lane's failures
 * into "in the ledger" and "new", so the new ones stand out.
 *
 * What it never does. It never passes a failing run, removes a flow from a
 * lane, retries anything or changes a classification. `label` only writes
 * text and always exits 0, because the lane has already reported its own
 * failure. `validate` can only fail a run: on a malformed ledger, and on an
 * entry past its expiry date.
 *
 * Usage:
 *   node scripts/ci/mobile-e2e-known-failures.mjs validate
 *        [--ledger <file>] [--repo-root <dir>] [--today yyyy-mm-dd]
 *        [--structure-only]
 *     Exit 1 on a malformed ledger or an entry past its expiry.
 *     --structure-only reports an expired entry as a warning; CI on a pull
 *     request uses it, so only the Mobile E2E run fails on expiry.
 *
 *   node scripts/ci/mobile-e2e-known-failures.mjs label <journal.jsonl>
 *        [--ledger <file>] [--repo-root <dir>] [--today yyyy-mm-dd]
 *        [--summary <file>]            (default: $GITHUB_STEP_SUMMARY)
 *     Always exits 0.
 */
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const LEDGER_RELPATH = "apps/mobile/.maestro/known-failures.json";
export const FLOWS_RELDIR = "apps/mobile/.maestro/flows";
export const SCHEMA_VERSION = 1;
/** The longest a single entry may run from `added` to `expires`. */
export const MAX_ENTRY_DAYS = 30;
/** `validate` warns when an entry expires within this many days. */
export const EXPIRY_WARNING_DAYS = 3;
export const PLATFORMS = ["android", "ios"];

const ENTRY_KEYS = ["flow", "platforms", "message", "cause", "issue", "owner", "added", "expires"];
const TRACKED_LINK = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/(?:issues|pull)\/[1-9]\d*$/;
const FLOW_NAME = /^[a-z0-9][a-z0-9-]*$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TYPED_INPUT = /Inputting text/i;
const PIN_OR_SECRET = /(MAESTRO_LEARNER_PIN(?:_D[1-4])?\s*[:=]\s*|PASSWORD\s*[:=]\s*)(?:"(?:[^"\\]|\\.)*"|[^\s,}\]]+)/gi;

/** Days since the epoch for a real calendar date written yyyy-mm-dd, else null. */
export function dayNumber(value) {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return null;
  const ms = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(ms)) return null;
  if (new Date(ms).toISOString().slice(0, 10) !== value) return null;
  return Math.round(ms / 86_400_000);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Check a parsed ledger.
 *
 * @param {object} args
 * @param {unknown} args.ledger          the parsed JSON
 * @param {string}  args.today           yyyy-mm-dd
 * @param {(flow: string) => boolean} args.flowExists
 * @returns {{ errors: string[], expired: object[], expiringSoon: object[], entries: object[] }}
 *   `errors` are structural. `expired` entries are reported separately so the
 *   caller decides whether expiry fails (the Mobile E2E run) or warns (CI).
 */
export function validateLedger({ ledger, today, flowExists }) {
  const errors = [];
  const expired = [];
  const expiringSoon = [];
  const todayDay = dayNumber(today);
  if (todayDay === null) {
    return { errors: [`today must be a yyyy-mm-dd date, got ${JSON.stringify(today)}`], expired, expiringSoon, entries: [] };
  }
  if (!ledger || typeof ledger !== "object" || Array.isArray(ledger)) {
    return { errors: ["the ledger must be a JSON object"], expired, expiringSoon, entries: [] };
  }
  if (ledger.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`schemaVersion must be ${SCHEMA_VERSION}`);
  }
  for (const key of Object.keys(ledger)) {
    if (key !== "schemaVersion" && key !== "entries") errors.push(`unknown top-level key "${key}"`);
  }
  if (!Array.isArray(ledger.entries)) {
    errors.push("entries must be an array");
    return { errors, expired, expiringSoon, entries: [] };
  }

  const seen = new Map();
  const entries = [];
  ledger.entries.forEach((entry, index) => {
    const at = `entries[${index}]`;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      errors.push(`${at} must be an object`);
      return;
    }
    const name = isNonEmptyString(entry.flow) ? `${at} (${entry.flow})` : at;
    let sound = true;
    const fail = (message) => {
      errors.push(`${name}: ${message}`);
      sound = false;
    };

    for (const key of Object.keys(entry)) {
      if (!ENTRY_KEYS.includes(key)) fail(`unknown key "${key}"`);
    }
    if (!isNonEmptyString(entry.flow) || !FLOW_NAME.test(entry.flow)) {
      fail("flow must be a flow name such as learner-lesson-complete, without a path or .yaml");
    } else if (!flowExists(entry.flow)) {
      fail(`no flow file ${FLOWS_RELDIR}/${entry.flow}.yaml exists; a ledger entry for a removed flow must go too`);
    }

    let platforms = PLATFORMS;
    if (entry.platforms !== undefined) {
      if (
        !Array.isArray(entry.platforms) ||
        entry.platforms.length === 0 ||
        entry.platforms.some((p) => !PLATFORMS.includes(p)) ||
        new Set(entry.platforms).size !== entry.platforms.length
      ) {
        fail(`platforms, when given, must be a non-empty list from ${PLATFORMS.join(", ")} without repeats`);
      } else {
        platforms = entry.platforms;
      }
    }
    if (entry.message !== undefined && (!isNonEmptyString(entry.message) || entry.message.trim().length < 6)) {
      fail("message, when given, must be at least 6 characters of the failure message this entry covers");
    }
    if (!isNonEmptyString(entry.cause) || entry.cause.trim().length < 20) {
      fail("cause must say in a sentence why the flow fails (at least 20 characters)");
    }
    if (!isNonEmptyString(entry.issue) || !TRACKED_LINK.test(entry.issue)) {
      fail("issue must be the https://github.com/<owner>/<repo>/issues/<n> or /pull/<n> link that tracks the fix");
    }
    if (!isNonEmptyString(entry.owner)) {
      fail("owner must name who is fixing it");
    }

    const added = dayNumber(entry.added);
    const expires = dayNumber(entry.expires);
    if (added === null) fail("added must be a yyyy-mm-dd date");
    if (expires === null) fail("expires must be a yyyy-mm-dd date");
    if (added !== null && added > todayDay) fail(`added (${entry.added}) is in the future`);
    if (added !== null && expires !== null) {
      if (expires <= added) fail("expires must be after added");
      else if (expires - added > MAX_ENTRY_DAYS) {
        fail(
          `runs ${expires - added} days; an entry may run at most ${MAX_ENTRY_DAYS} days from added to expires. ` +
            "To keep it longer, change added and expires in a reviewed commit that says why it is still failing",
        );
      }
    }

    if (isNonEmptyString(entry.flow)) {
      for (const platform of platforms) {
        const key = `${entry.flow}\u0000${platform}\u0000${entry.message ?? ""}`;
        if (seen.has(key)) fail(`duplicates entries[${seen.get(key)}] for ${platform}`);
        else seen.set(key, index);
      }
    }

    if (!sound) return;
    const normal = { ...entry, platforms, index };
    entries.push(normal);
    if (expires < todayDay) expired.push(normal);
    else if (expires - todayDay <= EXPIRY_WARNING_DAYS) expiringSoon.push(normal);
  });

  return { errors, expired, expiringSoon, entries };
}

/** android or ios from a runner suite name such as android-shard2 or ios-device-ipad, else null. */
export function platformOfSuite(suiteName) {
  if (typeof suiteName !== "string") return null;
  const head = suiteName.split("-")[0];
  return PLATFORMS.includes(head) ? head : null;
}

/** The final per-flow records of a journal, its suite name, and how many lines were unreadable. */
export function readJournal(text) {
  const finals = new Map();
  let suiteName = null;
  let unreadable = 0;
  for (const line of String(text).split(/\r?\n/)) {
    if (line.trim() === "") continue;
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      unreadable += 1;
      continue;
    }
    if (!record || typeof record !== "object") continue;
    if (record.kind === "run-start" && typeof record.suiteName === "string") suiteName = record.suiteName;
    if (record.kind === "flow-final" && typeof record.flow === "string") finals.set(record.flow, record);
  }
  return { finals: [...finals.values()], suiteName, unreadable };
}

/**
 * Sort a lane's final records against the ledger.
 *
 * A failed flow is "known" only when an entry names the flow and the lane's
 * platform and, if the entry gives a message, the failure message contains
 * it. A flow the ledger names that fails with a different message is "new":
 * that is a different failure of the same flow, and it must not hide.
 */
export function classifyFinals({ finals, entries, platform }) {
  const known = [];
  const fresh = [];
  const notExecuted = [];
  const stale = [];
  const forPlatform = (entry) => platform === null || entry.platforms.includes(platform);

  for (const record of finals) {
    const candidates = entries.filter((entry) => entry.flow === record.flow && forPlatform(entry));
    if (record.status === "passed") {
      for (const entry of candidates) stale.push({ record, entry });
      continue;
    }
    if (record.status === "not-executed") {
      notExecuted.push({ record });
      continue;
    }
    const message = typeof record.failureMessage === "string" ? record.failureMessage : "";
    const match = candidates.find((entry) => entry.message === undefined || message.includes(entry.message));
    if (match) known.push({ record, entry: match });
    else fresh.push({ record, differsFrom: candidates[0] ?? null });
  }
  return { known, fresh, notExecuted, stale };
}

/** One table cell: one line, bounded, with no typed input, secrets or markup. */
export function cell(value, max = 220) {
  if (typeof value !== "string" || value.length === 0) return "—";
  const text = value
    .split(/\r?\n/)
    .filter((line) => !TYPED_INPUT.test(line))
    .join(" ")
    .replace(PIN_OR_SECRET, "$1[REDACTED]")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length === 0) return "—";
  const bounded = text.length > max ? `${text.slice(0, max - 1)}…` : text;
  return bounded
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\|/g, "\\|")
    .replace(/`/g, "'");
}

/** The Markdown section for one lane; empty when the lane has nothing to report. */
export function renderLabel({ journalText, entries, expired = [], today, journalMissing = false }) {
  const out = [];
  if (journalMissing) {
    out.push("### Known-failure ledger");
    out.push("");
    out.push("No journal was written, so no flow reported a result in this lane. Nothing here is covered by the ledger.");
    out.push("");
    return out.join("\n");
  }
  const { finals, suiteName, unreadable } = readJournal(journalText);
  const platform = platformOfSuite(suiteName);
  const { known, fresh, notExecuted, stale } = classifyFinals({ finals, entries, platform });
  const expiredIndexes = new Set(expired.map((entry) => entry.index));

  // A lane with results, no failure, nothing to remove and nothing past
  // expiry has nothing to say; the summary stays free of one line per lane.
  const failures = known.length + fresh.length + notExecuted.length;
  if (finals.length > 0 && failures === 0 && stale.length === 0 && expired.length === 0 && unreadable === 0) {
    return "";
  }

  out.push(`### Known-failure ledger: ${cell(suiteName ?? "lane not named in the journal", 80)}`);
  out.push("");
  if (platform === null) {
    out.push("The journal does not name an Android or iOS lane, so entries were matched on the flow name alone.");
    out.push("");
  }
  if (failures === 0) {
    out.push(
      finals.length === 0
        ? "The journal holds no final flow result. Nothing here is covered by the ledger."
        : "No flow failed in this lane.",
    );
    out.push("");
  }

  if (fresh.length > 0) {
    out.push(`**New: ${fresh.length} failing ${fresh.length === 1 ? "flow is" : "flows are"} not covered by the ledger.** Look at these first.`);
    out.push("");
    out.push("| Flow | Classification | Failure | Note |");
    out.push("| --- | --- | --- | --- |");
    for (const { record, differsFrom } of fresh) {
      const note = differsFrom
        ? `The ledger covers this flow only for failures containing "${cell(differsFrom.message, 80)}". This failure is different.`
        : "—";
      out.push(`| ${cell(record.flow, 80)} | ${cell(record.classification, 40)} | ${cell(record.failureMessage)} | ${note} |`);
    }
    out.push("");
  }

  if (known.length > 0) {
    out.push(`**Known: ${known.length} failing ${known.length === 1 ? "flow is" : "flows are"} in the ledger.** They still fail this run.`);
    out.push("");
    out.push("| Flow | Failure here | Recorded cause | Tracked in | Owner | Expires |");
    out.push("| --- | --- | --- | --- | --- | --- |");
    for (const { record, entry } of known) {
      const expires = expiredIndexes.has(entry.index) ? `**${entry.expires} (past)**` : entry.expires;
      out.push(
        `| ${cell(record.flow, 80)} | ${cell(record.failureMessage)} | ${cell(entry.cause)} | ${entry.issue} | ${cell(entry.owner, 60)} | ${expires} |`,
      );
    }
    out.push("");
  }

  if (notExecuted.length > 0) {
    out.push(
      `**Not executed: ${notExecuted.length} ${notExecuted.length === 1 ? "flow" : "flows"}.** The lane ran out of budget or lost its gate before reaching them. They count as failures and the ledger says nothing about them.`,
    );
    out.push("");
    out.push("| Flow | Reason |");
    out.push("| --- | --- |");
    for (const { record } of notExecuted) out.push(`| ${cell(record.flow, 80)} | ${cell(record.reason)} |`);
    out.push("");
  }

  if (stale.length > 0) {
    out.push(
      `**Remove from the ledger: ${stale.length} ${stale.length === 1 ? "entry names a flow" : "entries name flows"} that passed here.** An entry is removed once its flow passes on every lane it names.`,
    );
    out.push("");
    out.push("| Flow | Tracked in | Owner | Expires |");
    out.push("| --- | --- | --- | --- |");
    for (const { record, entry } of stale) {
      out.push(`| ${cell(record.flow, 80)} | ${entry.issue} | ${cell(entry.owner, 60)} | ${entry.expires} |`);
    }
    out.push("");
  }

  if (expired.length > 0) {
    out.push(
      `**${expired.length} ledger ${expired.length === 1 ? "entry is" : "entries are"} past expiry on ${today}.** The verdict job fails the run until each is fixed and removed, or renewed in a reviewed commit.`,
    );
    out.push("");
  }
  if (unreadable > 0) {
    out.push(`${unreadable} journal ${unreadable === 1 ? "line was" : "lines were"} unreadable and skipped.`);
    out.push("");
  }
  return out.join("\n");
}

function loadLedger(ledgerPath) {
  if (!existsSync(ledgerPath)) return { error: `ledger not found: ${ledgerPath}` };
  try {
    return { ledger: JSON.parse(readFileSync(ledgerPath, "utf8")) };
  } catch (err) {
    return { error: `ledger is not valid JSON: ${String(err.message ?? err)}` };
  }
}

function parseArgs(argv) {
  const positional = [];
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--structure-only") options.structureOnly = true;
    else if (arg.startsWith("--")) {
      options[arg.slice(2)] = argv[i + 1];
      i += 1;
    } else positional.push(arg);
  }
  return { positional, options };
}

function entryLine(entry) {
  return `${entry.flow} (${entry.platforms.join(", ")}): expires ${entry.expires}, owner ${entry.owner}, ${entry.issue}`;
}

export function main(argv, env = process.env, write = (line) => console.log(line)) {
  const { positional, options } = parseArgs(argv);
  const [command, journalPath] = positional;
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(options["repo-root"] ?? path.join(scriptDir, "..", ".."));
  const ledgerPath = path.resolve(options.ledger ?? path.join(repoRoot, LEDGER_RELPATH));
  const today = options.today ?? new Date().toISOString().slice(0, 10);
  const flowExists = (flow) => existsSync(path.join(repoRoot, FLOWS_RELDIR, `${flow}.yaml`));

  if (command !== "validate" && command !== "label") {
    write("usage: mobile-e2e-known-failures.mjs validate|label <journal.jsonl> [--ledger f] [--repo-root d] [--today yyyy-mm-dd]");
    return 2;
  }

  const loaded = loadLedger(ledgerPath);
  const result = loaded.error
    ? { errors: [loaded.error], expired: [], expiringSoon: [], entries: [] }
    : validateLedger({ ledger: loaded.ledger, today, flowExists });

  if (command === "validate") {
    for (const error of result.errors) write(`::error title=Known-failure ledger::${error}`);
    for (const entry of result.expired) {
      const level = options.structureOnly ? "warning" : "error";
      write(
        `::${level} title=Known-failure ledger entry past expiry::${entryLine(entry)}. Fix the flow and remove the entry, or renew it in a reviewed commit that says why it still fails. The Mobile E2E run fails while it is past expiry.`,
      );
    }
    for (const entry of result.expiringSoon) {
      write(`::warning title=Known-failure ledger entry expires soon::${entryLine(entry)}`);
    }
    const failed = result.errors.length > 0 || (!options.structureOnly && result.expired.length > 0);
    if (failed) return 1;
    write(
      `OK: known-failure ledger has ${result.entries.length} ${result.entries.length === 1 ? "entry" : "entries"}` +
        (result.expired.length > 0 ? `, ${result.expired.length} past expiry (reported, not failed here)` : "") +
        ".",
    );
    for (const entry of result.entries) write(`  - ${entryLine(entry)}`);
    return 0;
  }

  // label: text only, and never a failure of its own.
  try {
    const lines = [];
    if (result.errors.length > 0) {
      lines.push("### Known-failure ledger");
      lines.push("");
      lines.push("The ledger could not be read, so no failure in this lane is labelled as known:");
      lines.push("");
      for (const error of result.errors) lines.push(`- ${cell(error, 300)}`);
      lines.push("");
    }
    const journalMissing = !journalPath || !existsSync(journalPath);
    const journalText = journalMissing ? "" : readFileSync(journalPath, "utf8");
    const label = renderLabel({ journalText, entries: result.entries, expired: result.expired, today, journalMissing });
    if (label !== "") lines.push(label);
    if (lines.length === 0) {
      write("No flow failed in this lane and no ledger entry needs attention; nothing is added to the job summary.");
      return 0;
    }
    const text = `${lines.join("\n")}\n`;
    const summaryPath = options.summary ?? env.GITHUB_STEP_SUMMARY;
    if (summaryPath) appendFileSync(summaryPath, text);
    write(text);
  } catch (err) {
    write(`known-failure labelling skipped: ${String(err?.message ?? err)}`);
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main(process.argv.slice(2)));
}
