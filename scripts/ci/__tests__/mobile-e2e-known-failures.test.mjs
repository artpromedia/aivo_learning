import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  EXPIRY_WARNING_DAYS,
  FLOWS_RELDIR,
  LEDGER_RELPATH,
  MAX_ENTRY_DAYS,
  cell,
  classifyFinals,
  dayNumber,
  main,
  platformOfSuite,
  readJournal,
  renderLabel,
  validateLedger,
} from "../mobile-e2e-known-failures.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const TODAY = "2026-12-13";
const FLOWS = new Set(["lesson-walk", "sign-in", "weekly-plan"]);
const flowExists = (flow) => FLOWS.has(flow);

function entry(overrides = {}) {
  return {
    flow: "lesson-walk",
    cause: "The fixture lesson is not ready on staging, so the walk never starts.",
    issue: "https://github.com/example-org/example-repo/issues/12",
    owner: "example-lane",
    added: "2026-12-10",
    expires: "2026-12-20",
    ...overrides,
  };
}

function ledger(...entries) {
  return { schemaVersion: 1, entries };
}

function check(...entries) {
  return validateLedger({ ledger: ledger(...entries), today: TODAY, flowExists });
}

function journal(suiteName, finals) {
  return [
    JSON.stringify({ kind: "run-start", suiteName, flows: finals.map((f) => f.flow) }),
    ...finals.map((f) => JSON.stringify({ kind: "flow-final", ...f })),
    JSON.stringify({ kind: "run-end" }),
  ].join("\n");
}

const failed = (flow, failureMessage, classification = "product-failure") => ({
  flow,
  status: "failed",
  classification,
  failureMessage,
  attempts: 1,
});
const passed = (flow) => ({ flow, status: "passed", classification: "passed", attempts: 1 });
const notExecuted = (flow) => ({
  flow,
  status: "not-executed",
  classification: "not-executed",
  reason: "run budget exhausted",
  attempts: 0,
});

function tempRepo(ledgerValue) {
  const root = mkdtempSync(path.join(tmpdir(), "known-failures-"));
  mkdirSync(path.join(root, FLOWS_RELDIR), { recursive: true });
  for (const flow of FLOWS) writeFileSync(path.join(root, FLOWS_RELDIR, `${flow}.yaml`), "appId: example\n---\n");
  if (ledgerValue !== undefined) {
    writeFileSync(
      path.join(root, LEDGER_RELPATH),
      typeof ledgerValue === "string" ? ledgerValue : JSON.stringify(ledgerValue),
    );
  }
  return root;
}

function run(args) {
  const lines = [];
  const code = main(args, {}, (line) => lines.push(line));
  return { code, text: lines.join("\n") };
}

test("a sound entry validates, with both platforms when none is named", () => {
  const result = check(entry());
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.expired, []);
  assert.equal(result.entries.length, 1);
  assert.deepEqual(result.entries[0].platforms, ["android", "ios"]);
});

test("an empty ledger validates", () => {
  const result = check();
  assert.deepEqual(result.errors, []);
  assert.equal(result.entries.length, 0);
});

test("every required field is required", () => {
  for (const key of ["flow", "cause", "issue", "owner", "added", "expires"]) {
    const broken = entry();
    delete broken[key];
    const result = check(broken);
    assert.ok(result.errors.length > 0, `missing ${key} must fail`);
    assert.equal(result.entries.length, 0, `an entry missing ${key} labels nothing`);
  }
});

test("the tracked link must be an issue or pull request, not prose or another page", () => {
  for (const issue of [
    "tracked in the stand-up notes",
    "https://github.com/example-org/example-repo",
    "https://github.com/example-org/example-repo/issues/",
    "https://github.com/example-org/example-repo/issues/0",
    "http://github.com/example-org/example-repo/issues/12",
    "https://example.com/example-org/example-repo/issues/12",
    "https://github.com/example-org/example-repo/issues/12?x=<script>",
  ]) {
    assert.ok(check(entry({ issue })).errors.length > 0, `${issue} must be refused`);
  }
  assert.deepEqual(check(entry({ issue: "https://github.com/example-org/example-repo/pull/7" })).errors, []);
});

test("an entry for a flow that does not exist fails", () => {
  const result = check(entry({ flow: "removed-flow" }));
  assert.match(result.errors.join("\n"), /no flow file .*removed-flow\.yaml/);
});

test("a flow given as a path or with its extension fails", () => {
  assert.ok(check(entry({ flow: "flows/lesson-walk" })).errors.length > 0);
  assert.ok(check(entry({ flow: "lesson-walk.yaml" })).errors.length > 0);
});

test("dates must be real calendar dates in order", () => {
  assert.equal(dayNumber("2026-02-30"), null);
  assert.equal(dayNumber("2026-2-3"), null);
  assert.equal(dayNumber("2026-12-13") - dayNumber("2026-12-10"), 3);
  assert.ok(check(entry({ expires: "2026-02-30" })).errors.length > 0);
  assert.ok(check(entry({ added: "13/12/2026" })).errors.length > 0);
  assert.ok(check(entry({ added: "2026-12-10", expires: "2026-12-10" })).errors.length > 0);
  assert.ok(check(entry({ added: "2026-12-14", expires: "2026-12-20" })).errors.length > 0, "added in the future");
});

test("an entry cannot run longer than the cap", () => {
  const added = "2026-12-01";
  const atCap = new Date(Date.parse(`${added}T00:00:00Z`) + MAX_ENTRY_DAYS * 86_400_000).toISOString().slice(0, 10);
  const overCap = new Date(Date.parse(`${added}T00:00:00Z`) + (MAX_ENTRY_DAYS + 1) * 86_400_000)
    .toISOString()
    .slice(0, 10);
  assert.deepEqual(check(entry({ added, expires: atCap })).errors, []);
  assert.match(check(entry({ added, expires: overCap })).errors.join("\n"), /at most 30 days/);
});

test("an entry is in force on its expiry date and past expiry the day after", () => {
  const onTheDay = validateLedger({ ledger: ledger(entry()), today: "2026-12-20", flowExists });
  assert.deepEqual(onTheDay.errors, []);
  assert.equal(onTheDay.expired.length, 0);
  const dayAfter = validateLedger({ ledger: ledger(entry()), today: "2026-12-21", flowExists });
  assert.deepEqual(dayAfter.errors, []);
  assert.equal(dayAfter.expired.length, 1);
  assert.equal(dayAfter.entries.length, 1, "a past-expiry entry still labels, so the summary can show it as past");
});

test("an entry close to expiry is reported as expiring soon", () => {
  const soon = validateLedger({ ledger: ledger(entry()), today: "2026-12-17", flowExists });
  assert.equal(EXPIRY_WARNING_DAYS, 3);
  assert.equal(soon.expiringSoon.length, 1);
  assert.equal(check(entry()).expiringSoon.length, 0);
});

test("unknown keys fail, so a misspelt field cannot be silently ignored", () => {
  assert.match(check(entry({ expiry: "2027-01-01" })).errors.join("\n"), /unknown key "expiry"/);
  const result = validateLedger({
    ledger: { schemaVersion: 1, entries: [], allow: ["lesson-walk"] },
    today: TODAY,
    flowExists,
  });
  assert.match(result.errors.join("\n"), /unknown top-level key "allow"/);
});

test("the platform list accepts only android and ios, once each", () => {
  assert.deepEqual(check(entry({ platforms: ["ios"] })).errors, []);
  for (const platforms of [[], ["web"], ["ios", "ios"], "ios"]) {
    assert.ok(check(entry({ platforms })).errors.length > 0, `${JSON.stringify(platforms)} must be refused`);
  }
});

test("two entries for the same flow, platform and message fail; different messages do not", () => {
  assert.match(check(entry(), entry({ platforms: ["ios"] })).errors.join("\n"), /duplicates entries\[0\] for ios/);
  assert.deepEqual(
    check(entry({ message: "lesson-root-welcome" }), entry({ message: "lesson-support-sheet" })).errors,
    [],
  );
  assert.deepEqual(check(entry({ platforms: ["android"] }), entry({ platforms: ["ios"] })).errors, []);
});

test("a wrong schema version or shape fails", () => {
  const badVersion = validateLedger({ ledger: { schemaVersion: 2, entries: [] }, today: TODAY, flowExists });
  assert.ok(badVersion.errors.length > 0);
  assert.ok(validateLedger({ ledger: [], today: TODAY, flowExists }).errors.length > 0);
  assert.ok(validateLedger({ ledger: { schemaVersion: 1 }, today: TODAY, flowExists }).errors.length > 0);
});

test("the lane's platform comes from the runner's suite name", () => {
  assert.equal(platformOfSuite("android-shard2"), "android");
  assert.equal(platformOfSuite("ios-device-small-iphone"), "ios");
  assert.equal(platformOfSuite("web"), null);
  assert.equal(platformOfSuite(undefined), null);
});

test("the journal's last final record for a flow is the one that counts", () => {
  const text = [
    JSON.stringify({ kind: "run-start", suiteName: "android-shard1" }),
    "not json",
    JSON.stringify({ kind: "attempt", flow: "sign-in", classification: "infrastructure" }),
    JSON.stringify({ kind: "flow-final", ...failed("sign-in", "first") }),
    JSON.stringify({ kind: "flow-final", ...passed("sign-in") }),
  ].join("\n");
  const { finals, suiteName, unreadable } = readJournal(text);
  assert.equal(suiteName, "android-shard1");
  assert.equal(unreadable, 1);
  assert.equal(finals.length, 1);
  assert.equal(finals[0].status, "passed");
});

test("failures sort into known, new, not executed and stale", () => {
  const { entries } = check(entry({ platforms: ["android"] }), entry({ flow: "weekly-plan" }));
  const { finals } = readJournal(
    journal("android-shard1", [
      failed("lesson-walk", "Assertion is false: id: lesson-root-welcome is visible"),
      failed("sign-in", "Element not found: id: auth-continue"),
      notExecuted("removed-from-budget"),
      passed("weekly-plan"),
    ]),
  );
  const result = classifyFinals({ finals, entries, platform: "android" });
  assert.deepEqual(result.known.map((k) => k.record.flow), ["lesson-walk"]);
  assert.deepEqual(result.fresh.map((f) => f.record.flow), ["sign-in"]);
  assert.deepEqual(result.notExecuted.map((n) => n.record.flow), ["removed-from-budget"]);
  assert.deepEqual(result.stale.map((s) => s.entry.flow), ["weekly-plan"]);
});

test("an entry for one platform does not cover the same flow on the other", () => {
  const { entries } = check(entry({ platforms: ["android"] }));
  const { finals } = readJournal(journal("ios-shard1", [failed("lesson-walk", "anything")]));
  const result = classifyFinals({ finals, entries, platform: "ios" });
  assert.equal(result.known.length, 0);
  assert.deepEqual(result.fresh.map((f) => f.record.flow), ["lesson-walk"]);
});

test("a known flow that fails with a different message is new", () => {
  const { entries } = check(entry({ message: "lesson-root-welcome" }));
  const same = classifyFinals({
    finals: [failed("lesson-walk", "Assertion is false: id: lesson-root-welcome is visible")],
    entries,
    platform: "android",
  });
  assert.equal(same.known.length, 1);
  const different = classifyFinals({
    finals: [failed("lesson-walk", "Assertion is false: id: lesson-next is visible")],
    entries,
    platform: "android",
  });
  assert.equal(different.known.length, 0);
  assert.equal(different.fresh.length, 1);
  assert.equal(different.fresh[0].differsFrom.message, "lesson-root-welcome");
  const noMessage = classifyFinals({
    finals: [{ ...failed("lesson-walk", undefined), failureMessage: undefined }],
    entries,
    platform: "android",
  });
  assert.equal(noMessage.fresh.length, 1, "a failure with no message cannot match an entry that names one");
});

test("a not-executed flow is never labelled known, even with an entry", () => {
  const { entries } = check(entry());
  const result = classifyFinals({ finals: [notExecuted("lesson-walk")], entries, platform: "android" });
  assert.equal(result.known.length, 0);
  assert.equal(result.notExecuted.length, 1);
});

test("the summary puts new failures first and says the known ones still fail", () => {
  const { entries } = check(entry());
  const text = renderLabel({
    journalText: journal("android-shard1", [
      failed("lesson-walk", "Assertion is false: id: lesson-root-welcome is visible"),
      failed("sign-in", "Element not found: id: auth-continue"),
    ]),
    entries,
    today: TODAY,
  });
  assert.match(text, /### Known-failure ledger: android-shard1/);
  assert.match(text, /\*\*New: 1 failing flow is not covered by the ledger\.\*\*/);
  assert.match(text, /\*\*Known: 1 failing flow is in the ledger\.\*\* They still fail this run\./);
  assert.ok(text.indexOf("**New:") < text.indexOf("**Known:"));
  assert.match(text, /\| sign-in \| product-failure \| Element not found: id: auth-continue \|/);
  assert.match(text, /https:\/\/github\.com\/example-org\/example-repo\/issues\/12 \| example-lane \| 2026-12-20 \|/);
});

test("the summary marks a past-expiry entry and says the run fails for it", () => {
  const checked = validateLedger({ ledger: ledger(entry()), today: "2026-12-25", flowExists });
  const text = renderLabel({
    journalText: journal("ios-shard2", [failed("lesson-walk", "anything")]),
    entries: checked.entries,
    expired: checked.expired,
    today: "2026-12-25",
  });
  assert.match(text, /\*\*2026-12-20 \(past\)\*\*/);
  assert.match(text, /1 ledger entry is past expiry on 2026-12-25/);
});

test("the summary names entries to remove when their flow passed", () => {
  const { entries } = check(entry());
  const text = renderLabel({ journalText: journal("android-shard1", [passed("lesson-walk")]), entries, today: TODAY });
  assert.match(text, /No flow failed in this lane\./);
  assert.match(text, /\*\*Remove from the ledger: 1 entry names a flow that passed here\.\*\*/);
});

test("a lane with no failure and nothing to remove adds nothing to the summary", () => {
  const { entries } = check(entry({ platforms: ["ios"] }));
  const journalText = journal("android-shard1", [passed("lesson-walk"), passed("sign-in")]);
  assert.equal(renderLabel({ journalText, entries, today: TODAY }), "");

  const root = tempRepo(ledger(entry({ platforms: ["ios"] })));
  const journalPath = path.join(root, "journal.jsonl");
  const summary = path.join(root, "summary.md");
  writeFileSync(journalPath, journalText);
  writeFileSync(summary, "");
  const result = run(["label", journalPath, "--repo-root", root, "--today", TODAY, "--summary", summary]);
  assert.equal(result.code, 0);
  assert.equal(readFileSync(summary, "utf8"), "");
  assert.match(result.text, /nothing is added to the job summary/);
});

test("a green lane still reports a past-expiry entry", () => {
  const checked = validateLedger({ ledger: ledger(entry({ platforms: ["ios"] })), today: "2026-12-25", flowExists });
  const text = renderLabel({
    journalText: journal("android-shard1", [passed("sign-in")]),
    entries: checked.entries,
    expired: checked.expired,
    today: "2026-12-25",
  });
  assert.match(text, /No flow failed in this lane\./);
  assert.match(text, /1 ledger entry is past expiry on 2026-12-25/);
});

test("a missing or empty journal is said plainly and labels nothing", () => {
  const { entries } = check(entry());
  assert.match(renderLabel({ journalText: "", entries, today: TODAY, journalMissing: true }), /No journal was written/);
  assert.match(renderLabel({ journalText: "", entries, today: TODAY }), /no final flow result/);
});

test("a table cell is one bounded line with no typed input, secrets or markup", () => {
  assert.equal(cell("a | b\nc"), "a \\| b c");
  assert.equal(cell("<img src=x onerror=1> & `code`"), "&lt;img src=x onerror=1&gt; &amp; 'code'");
  assert.equal(cell("step one\nInputting text 4821\nstep two"), "step one step two");
  assert.equal(cell("env MAESTRO_LEARNER_PIN_D1=7 PASSWORD: hunter22 end"), "env MAESTRO_LEARNER_PIN_D1=[REDACTED] PASSWORD: [REDACTED] end");
  assert.equal(cell("x".repeat(500)).length, 220);
  assert.equal(cell(undefined), "—");
  assert.equal(cell("   "), "—");
});

test("validate exits 0 on a sound ledger and 1 on a malformed one", () => {
  const sound = tempRepo(ledger(entry()));
  assert.equal(run(["validate", "--repo-root", sound, "--today", TODAY]).code, 0);
  const malformed = tempRepo("{ not json");
  const result = run(["validate", "--repo-root", malformed, "--today", TODAY]);
  assert.equal(result.code, 1);
  assert.match(result.text, /::error title=Known-failure ledger::ledger is not valid JSON/);
  const missing = tempRepo();
  assert.equal(run(["validate", "--repo-root", missing, "--today", TODAY]).code, 1);
});

test("validate fails on a past-expiry entry, and only warns with --structure-only", () => {
  const root = tempRepo(ledger(entry()));
  const strict = run(["validate", "--repo-root", root, "--today", "2026-12-21"]);
  assert.equal(strict.code, 1);
  assert.match(strict.text, /::error title=Known-failure ledger entry past expiry::lesson-walk/);
  const structure = run(["validate", "--repo-root", root, "--today", "2026-12-21", "--structure-only"]);
  assert.equal(structure.code, 0);
  assert.match(structure.text, /::warning title=Known-failure ledger entry past expiry::lesson-walk/);
});

test("--structure-only still fails a malformed ledger", () => {
  const root = tempRepo(ledger(entry({ issue: "none yet" })));
  assert.equal(run(["validate", "--repo-root", root, "--today", TODAY, "--structure-only"]).code, 1);
});

test("label always exits 0 and appends to the summary file", () => {
  const root = tempRepo(ledger(entry()));
  const journalPath = path.join(root, "journal.jsonl");
  const summary = path.join(root, "summary.md");
  writeFileSync(journalPath, journal("android-shard1", [failed("sign-in", "Element not found"), failed("lesson-walk", "x")]));
  writeFileSync(summary, "earlier content\n");
  const result = run(["label", journalPath, "--repo-root", root, "--today", TODAY, "--summary", summary]);
  assert.equal(result.code, 0);
  const written = readFileSync(summary, "utf8");
  assert.ok(written.startsWith("earlier content\n"), "the summary is appended to, never replaced");
  assert.match(written, /\*\*New: 1 failing flow is not covered by the ledger\.\*\*/);
  assert.match(written, /\*\*Known: 1 failing flow is in the ledger\.\*\*/);
});

test("label exits 0 with a broken ledger, a past-expiry ledger and no journal, and labels nothing as known", () => {
  const broken = tempRepo("{ not json");
  const journalPath = path.join(broken, "journal.jsonl");
  writeFileSync(journalPath, journal("android-shard1", [failed("lesson-walk", "x")]));
  const first = run(["label", journalPath, "--repo-root", broken, "--today", TODAY]);
  assert.equal(first.code, 0);
  assert.match(first.text, /The ledger could not be read/);
  assert.match(first.text, /\*\*New: 1 failing flow is not covered by the ledger\.\*\*/);
  assert.doesNotMatch(first.text, /\*\*Known:/);

  const expired = tempRepo(ledger(entry()));
  assert.equal(run(["label", journalPath, "--repo-root", expired, "--today", "2027-01-05"]).code, 0);
  assert.equal(run(["label", path.join(expired, "absent.jsonl"), "--repo-root", expired, "--today", TODAY]).code, 0);
  assert.equal(run(["label", "--repo-root", expired, "--today", TODAY]).code, 0);
});

test("an unknown command prints usage and exits 2", () => {
  assert.equal(run(["approve"]).code, 2);
});

test("the tracked ledger in this repository is structurally sound", () => {
  const result = run(["validate", "--repo-root", REPO_ROOT, "--structure-only"]);
  assert.equal(result.code, 0, result.text);
});
