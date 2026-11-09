// =============================================================================
// P04 — the lesson-completion ledger check the device lanes run after Maestro:
// a device "You did it!" certifies only when the PARENT sees the lesson and
// the server's completion receipt says every effect landed exactly once.
// =============================================================================
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LEDGER_CHECK_FLOWS,
  evaluateLedger,
  verifyLessonCompletionLedger,
} from "../verify-lesson-completion-ledger.mjs";
import { buildCertification } from "../../ci/generate-e2e-certification.mjs";

const final = (flow, status = "passed") => ({
  kind: "flow-final",
  flow,
  status,
  startedAt: "2026-09-23T04:43:48.000Z",
  finishedAt: "2026-09-23T04:56:56.000Z",
});
const inWindow = "2026-09-23T04:55:10.000Z";
const RECEIPT_OK = { complete: true, exactlyOnce: true, problems: [] };

/** A fake staging: token route, parent summaries, per-session receipts. */
function fakeStaging({ summaries, receipts, tokenStatus = 200 }) {
  const calls = [];
  const fetchFn = async (url, init = {}) => {
    calls.push({ url, auth: init.headers?.authorization ?? null, body: init.body ?? null });
    const json = (status, body) => ({ status, json: async () => body });
    if (url.endsWith("/api/auth/token")) {
      return tokenStatus === 200 ? json(200, { status: "success", data: { accessToken: "tok-parent" } }) : json(tokenStatus, { status: "error" });
    }
    const m = url.match(/lesson-shell\/summaries\/([^/]+)$/);
    if (m) return json(200, summaries);
    const r = url.match(/lesson-shell\/([^/]+)\/completion-receipt$/);
    if (r) return receipts[r[1]] ? json(200, receipts[r[1]]) : json(404, { error: "Session not found" });
    return json(404, {});
  };
  return { fetchFn, calls };
}

const base = "https://staging.example.test";
const creds = { email: "parent@e2e.test", password: "not-a-real-secret" };

test("a passed walk whose lesson the parent sees and whose receipt is exactly-once → passed", async () => {
  const s = fakeStaging({
    summaries: [
      { sessionId: "sess-old", createdAt: "2026-09-22T04:55:10.000Z" },
      { sessionId: "sess-new", createdAt: inWindow },
    ],
    receipts: { "sess-new": RECEIPT_OK, "sess-old": RECEIPT_OK },
  });
  const records = await verifyLessonCompletionLedger({
    base,
    journalEntries: [final("learner-lesson-complete.yaml")],
    learnerId: "5e4b6fd1-b51d-4462-b2c3-ac5f97964142",
    ...creds,
    fetchFn: s.fetchFn,
  });
  assert.equal(records.length, 1);
  assert.equal(records[0].status, "passed");
  assert.deepEqual(records[0].sessions.map((x) => x.sessionId), ["sess-new"], "only the flow's own window counts");
  // Only the in-window receipt was read; the parent's token, never the learner's.
  assert.ok(s.calls.some((c) => c.url.endsWith("/sess-new/completion-receipt") && c.auth === "Bearer tok-parent"));
  assert.ok(!s.calls.some((c) => c.url.endsWith("/sess-old/completion-receipt")));
  // Records carry no credential or token.
  const serialized = JSON.stringify(records);
  for (const secret of [creds.password, creds.email, "tok-parent"]) assert.ok(!serialized.includes(secret));
});

test("the celebration without a parent-visible summary FAILS (the screen is not evidence)", async () => {
  const s = fakeStaging({ summaries: [{ sessionId: "sess-old", createdAt: "2026-09-22T04:55:10.000Z" }], receipts: {} });
  const [r] = await verifyLessonCompletionLedger({ base, journalEntries: [final("learner-lesson-complete.yaml")], learnerId: "l-1", ...creds, fetchFn: s.fetchFn });
  assert.equal(r.status, "failed");
  assert.deepEqual(r.problems, ["no_parent_visible_summary_in_window"]);
});

test("a duplicated effect (receipt not exactly-once) FAILS with the receipt's own problem codes", async () => {
  const s = fakeStaging({
    summaries: [{ sessionId: "sess-new", createdAt: inWindow }],
    receipts: { "sess-new": { complete: false, exactlyOnce: false, problems: ["duplicate_usage_commit"] } },
  });
  const [r] = await verifyLessonCompletionLedger({ base, journalEntries: [final("learner-lesson-complete-recovery.yaml")], learnerId: "l-1", ...creds, fetchFn: s.fetchFn });
  assert.equal(r.status, "failed");
  assert.deepEqual(r.problems.sort(), ["not_exactly_once", "receipt_incomplete"]);
  assert.deepEqual(r.sessions[0].problems, ["duplicate_usage_commit"]);
});

test("missing credentials / failed sign-in / unreadable receipt fail CLOSED — never a silent pass", async () => {
  const s = fakeStaging({ summaries: [{ sessionId: "sess-new", createdAt: inWindow }], receipts: {} });
  const journalEntries = [final("learner-lesson-complete.yaml")];
  const [noCreds] = await verifyLessonCompletionLedger({ base, journalEntries, learnerId: "l-1", fetchFn: s.fetchFn });
  assert.deepEqual([noCreds.status, noCreds.problems], ["failed", ["no_parent_credentials"]]);
  const denied = fakeStaging({ summaries: [], receipts: {}, tokenStatus: 401 });
  const [signInFailed] = await verifyLessonCompletionLedger({ base, journalEntries, learnerId: "l-1", ...creds, fetchFn: denied.fetchFn });
  assert.deepEqual(signInFailed.problems, ["parent_sign_in_failed"]);
  const [unreadable] = await verifyLessonCompletionLedger({ base, journalEntries, learnerId: "l-1", ...creds, fetchFn: s.fetchFn });
  assert.deepEqual(unreadable.problems, ["receipt_unreadable"]);
});

test("a flow that failed on the device is recorded 'skipped' (its own failure already fails the lane) and is not checked", async () => {
  const s = fakeStaging({ summaries: [], receipts: {} });
  const records = await verifyLessonCompletionLedger({
    base,
    journalEntries: [final("learner-lesson-complete.yaml", "failed"), final("login-parent.yaml")],
    learnerId: "l-1",
    ...creds,
    fetchFn: s.fetchFn,
  });
  assert.deepEqual(records.map((r) => [r.flow, r.status]), [["learner-lesson-complete.yaml", "skipped"]]);
  assert.equal(s.calls.length, 0);
});

test("evaluateLedger honours the window slack (a summary written just after the flow ended still counts)", () => {
  const v = evaluateLedger({
    final: final("learner-lesson-complete.yaml"),
    summaries: [{ sessionId: "s1", createdAt: "2026-09-23T04:57:30.000Z" }],
    receipts: new Map([["s1", RECEIPT_OK]]),
  });
  assert.equal(v.status, "passed");
});

test("the certification refuses a passed lesson-completion flow without a passed ledger check", () => {
  const meta = { sha: "a".repeat(40), platform: "android", suite: "full" };
  const planned = ["learner-lesson-complete.yaml", "login-parent.yaml"];
  const walked = [final("learner-lesson-complete.yaml"), final("login-parent.yaml")];

  const missing = buildCertification({ journalEntries: walked, plannedFlows: planned, meta });
  assert.equal(missing.complete, false);
  assert.ok(missing.problems.some((p) => p.includes("learner-lesson-complete.yaml: passed on the device but its server ledger check did not pass")));

  const failed = buildCertification({
    journalEntries: [...walked, { kind: "ledger-check", flow: "learner-lesson-complete.yaml", status: "failed", problems: ["not_exactly_once"] }],
    plannedFlows: planned,
    meta,
  });
  assert.equal(failed.complete, false);
  assert.ok(failed.problems.some((p) => p.includes("not_exactly_once")));

  const ok = buildCertification({
    journalEntries: [...walked, { kind: "ledger-check", flow: "learner-lesson-complete.yaml", status: "passed", problems: [] }],
    plannedFlows: planned,
    meta,
  });
  assert.equal(ok.complete, true, ok.problems.join("; "));
  assert.equal(ok.flows.find((f) => f.flow === "learner-lesson-complete.yaml").ledgerCheck, "passed");
  assert.deepEqual([...LEDGER_CHECK_FLOWS], ["learner-lesson-complete.yaml", "learner-lesson-complete-recovery.yaml"]);
});
