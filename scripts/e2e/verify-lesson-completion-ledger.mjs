#!/usr/bin/env node
// =============================================================================
// scripts/e2e/verify-lesson-completion-ledger.mjs
// -----------------------------------------------------------------------------
// P04 — device certification of a lesson completion is checked against the
// SERVER, not a screen. After a lane's Maestro run, for every lesson-
// completion flow that PASSED on the device this reads, with the fixture
// PARENT's credential (the adult who must see the progress):
//
//   1. parent-visible progress — GET …/lesson-shell/summaries/:learnerId
//      must list at least one lesson whose summary was written inside the
//      flow's own time window (the device's celebration is not evidence);
//   2. exactly-once receipt — for each such session, GET
//      …/lesson-shell/:sessionId/completion-receipt must report
//      `complete: true` and `exactlyOnce: true` (summary, policy outcome,
//      milestone, lesson_completed event, usage commit, mastery evidence and
//      the deterministic outbox keys each landed exactly once).
//
// It appends ONE `ledger-check` record per flow to the lane's journal (flow
// name, status, counts, closed-vocabulary problem codes, session ids —
// never a token, a password, learner content or a response body).
// generate-e2e-certification.mjs requires a `passed` ledger-check for every
// LEDGER_CHECK_FLOWS flow that passed on the device, so a green walk whose
// server ledger is wrong (or unreadable) cannot certify.
//
// CLI (credentials from env only: E2E_STAGING_PARENT_EMAIL / _PASSWORD):
//   node scripts/e2e/verify-lesson-completion-ledger.mjs \
//     --base https://staging.aivolearning.com \
//     --journal "$RUNNER_TEMP/maestro-report/journal.jsonl" \
//     --learner-id "$MAESTRO_LEARNER_ID"
//
// Unit tests: scripts/e2e/__tests__/verify-lesson-completion-ledger.test.mjs
// =============================================================================
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The flows whose device verdict needs the server's exactly-once ledger. */
export const LEDGER_CHECK_FLOWS = Object.freeze(["learner-lesson-complete.yaml", "learner-lesson-complete-recovery.yaml"]);

/** Slack around a flow's window for the summary's server timestamp (clock skew, commit latency). */
export const WINDOW_SLACK_MS = { before: 5_000, after: 120_000 };

const NATIVE = { "x-aivo-client": "native", accept: "application/json" };
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** The passed/failed final verdict of each ledger flow in the journal. */
export function ledgerFlowFinals(journalEntries, flows = LEDGER_CHECK_FLOWS) {
  const finals = new Map();
  for (const e of journalEntries) {
    if (e?.kind === "flow-final" && flows.includes(e.flow)) finals.set(e.flow, e);
  }
  return finals;
}

/**
 * Pure verdict for ONE passed flow from what the server returned.
 * summaries: [{ sessionId, createdAt }]; receipts: Map(sessionId → receipt | null).
 */
export function evaluateLedger({ final, summaries, receipts }) {
  const start = Date.parse(final.startedAt) - WINDOW_SLACK_MS.before;
  const end = Date.parse(final.finishedAt) + WINDOW_SLACK_MS.after;
  const inWindow = (summaries ?? []).filter((s) => {
    const t = Date.parse(s?.createdAt);
    return Number.isFinite(t) && t >= start && t <= end && typeof s?.sessionId === "string" && ID_RE.test(s.sessionId);
  });
  const problems = [];
  if (inWindow.length === 0) problems.push("no_parent_visible_summary_in_window");
  const sessions = [];
  for (const s of inWindow) {
    const r = receipts.get(s.sessionId) ?? null;
    if (!r) {
      problems.push("receipt_unreadable");
      sessions.push({ sessionId: s.sessionId, complete: false, exactlyOnce: false });
      continue;
    }
    if (r.exactlyOnce !== true) problems.push("not_exactly_once");
    if (r.complete !== true) problems.push("receipt_incomplete");
    sessions.push({
      sessionId: s.sessionId,
      complete: r.complete === true,
      exactlyOnce: r.exactlyOnce === true,
      problems: Array.isArray(r.problems) ? r.problems.filter((p) => typeof p === "string" && /^[a-z_]{1,64}$/.test(p)) : [],
    });
  }
  return { status: problems.length === 0 ? "passed" : "failed", problems: [...new Set(problems)], sessions };
}

function readJournal(path) {
  if (!existsSync(path)) return [];
  const out = [];
  for (const line of readFileSync(path, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      /* the certification names corrupt lines itself */
    }
  }
  return out;
}

/**
 * Run the checks and return the ledger-check records (one per ledger flow in
 * the journal). `fetchFn` is injectable for tests; errors never carry bodies.
 */
export async function verifyLessonCompletionLedger({ base, journalEntries, learnerId, email, password, fetchFn = fetch, now = () => new Date() }) {
  const finals = ledgerFlowFinals(journalEntries);
  const records = [];
  const passed = [...finals.values()].filter((f) => f.status === "passed");
  for (const f of finals.values()) {
    if (f.status !== "passed") {
      records.push({ kind: "ledger-check", flow: f.flow, status: "skipped", reason: "flow-not-passed", at: now().toISOString() });
    }
  }
  if (passed.length === 0) return records;

  const fail = (reason) => {
    for (const f of passed) records.push({ kind: "ledger-check", flow: f.flow, status: "failed", problems: [reason], at: now().toISOString() });
    return records;
  };
  if (!base || !/^https?:\/\//.test(base)) return fail("no_api_base");
  if (!learnerId || !ID_RE.test(learnerId)) return fail("no_learner_id");
  if (!email || !password) return fail("no_parent_credentials");

  const url = (p) => `${base.replace(/\/+$/, "")}${p}`;
  let token;
  try {
    const res = await fetchFn(url("/api/auth/token"), {
      method: "POST",
      headers: { ...NATIVE, "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const env = await res.json().catch(() => null);
    token = res.status === 200 && env?.status === "success" ? env.data?.accessToken : undefined;
  } catch {
    token = undefined;
  }
  if (!token) return fail("parent_sign_in_failed");
  const auth = { ...NATIVE, authorization: `Bearer ${token}` };

  let summaries;
  try {
    const res = await fetchFn(url(`/api/bff/learning/api/learning/lesson-shell/summaries/${encodeURIComponent(learnerId)}`), { headers: auth });
    const body = await res.json().catch(() => null);
    summaries = res.status === 200 && Array.isArray(body) ? body.map((r) => ({ sessionId: r?.sessionId, createdAt: r?.createdAt })) : undefined;
  } catch {
    summaries = undefined;
  }
  if (!summaries) return fail("parent_summaries_unreadable");

  const receipts = new Map();
  for (const s of summaries) {
    if (typeof s.sessionId !== "string" || !ID_RE.test(s.sessionId) || receipts.has(s.sessionId)) continue;
    const inAnyWindow = passed.some((f) => evaluateLedger({ final: f, summaries: [s], receipts: new Map([[s.sessionId, {}]]) }).sessions.length > 0);
    if (!inAnyWindow) continue;
    try {
      const res = await fetchFn(
        url(`/api/bff/learning/api/learning/lesson-shell/${encodeURIComponent(s.sessionId)}/completion-receipt`),
        { headers: auth },
      );
      receipts.set(s.sessionId, res.status === 200 ? await res.json().catch(() => null) : null);
    } catch {
      receipts.set(s.sessionId, null);
    }
  }

  for (const f of passed) {
    const verdict = evaluateLedger({ final: f, summaries, receipts });
    records.push({ kind: "ledger-check", flow: f.flow, ...verdict, at: now().toISOString() });
  }
  return records;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const arg = (name) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  const journal = arg("journal");
  if (!journal) {
    console.error("::error title=ledger check::--journal is required");
    process.exit(1);
  }
  const records = await verifyLessonCompletionLedger({
    base: arg("base"),
    journalEntries: readJournal(journal),
    learnerId: arg("learner-id"),
    email: process.env.E2E_STAGING_PARENT_EMAIL,
    password: process.env.E2E_STAGING_PARENT_PASSWORD,
  });
  for (const r of records) {
    appendFileSync(journal, `${JSON.stringify(r)}\n`);
    const detail = r.problems?.length ? ` (${r.problems.join(", ")})` : r.reason ? ` (${r.reason})` : "";
    const line = `ledger-check ${r.flow}: ${r.status}${detail}${r.sessions ? ` sessions=${r.sessions.length}` : ""}`;
    if (r.status === "failed") console.error(`::error title=Lesson completion ledger::${line}`);
    else console.log(line);
  }
  if (records.length === 0) console.log("ledger-check: no lesson-completion flow in this lane's journal");
}
