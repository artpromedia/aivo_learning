/**
 * "Skip this one" + resume (ADR 0009 §4).
 *
 * A skip is a self-regulation move, never a wrong answer: it must leave θ,
 * subject θs, item counts (confidence volume), frustration, and the
 * supported-retest miss pool untouched, while still consuming the serving so
 * the item is never re-served and the MAX cap bounds the run. Resume re-serves
 * the exact pending item with all prior answers intact. No DB / no Fastify —
 * the orchestrator is pure.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  makeSnapshot,
  type BankSnapshot,
  type ScoredBankItem,
} from "../src/services/baseline-bank.js";
import {
  startServerSession,
  submitServerResponse,
  finalizeServerSession,
  resumeServerSession,
  serializeServerSession,
  hydrateServerSession,
  type ServerSession,
} from "../src/services/baseline-session.js";
import type { BaselineItem } from "@aivo/adaptive-baseline";

function mkItem(id: string, subjectId: string, difficulty: number, opts: Partial<BaselineItem> = {}): ScoredBankItem {
  return {
    baseline: {
      id,
      skillId: `${subjectId}.${id}`,
      difficulty,
      modalities: ["visual"],
      lightReading: false,
      discrimination: opts.discrimination ?? 1,
      subjectId,
    },
    prompt: `Question ${id}`,
    choices: [
      { id: "a", label: "Right" },
      { id: "b", label: "Wrong" },
    ],
    surface: "multiple_choice",
    answerKey: "a",
  };
}

// Dense bank (24 items/subject) so the STOP RULE — not bank exhaustion —
// always ends the independent run, even when half the servings are skips.
function bankFor(subjects: string[]): BankSnapshot {
  const items: ScoredBankItem[] = [];
  for (const s of subjects) {
    for (let i = 0; i < 24; i++) {
      const d = -2.4 + (i * 4.8) / 23;
      items.push(mkItem(`${s}-${i}`, s, Math.round(d * 100) / 100));
    }
  }
  return makeSnapshot({ bankId: "skip-bank", bankVersion: "v1", items });
}

function answerCurrent(
  session: ServerSession,
  snapshot: BankSnapshot,
  opts: { correct?: boolean; skipped?: boolean } = {},
) {
  const servedActivityId = session.run.lastServedItemId!;
  const supported = session.run.phase === "supported_retest";
  const outcome = submitServerResponse({
    session,
    snapshot,
    servedActivityId,
    response: opts.skipped ? undefined : opts.correct === false ? "b" : "a",
    supported,
    skipped: opts.skipped,
  });
  assert.equal(outcome.ok, true, `submit must succeed (${JSON.stringify(!outcome.ok && outcome)})`);
  return outcome as Extract<ReturnType<typeof submitServerResponse>, { ok: true }>;
}

test("a skip never moves θ, itemsAnswered, or subject counts — but consumes the serving", () => {
  const snapshot = bankFor(["math", "reading"]);
  let { session } = startServerSession({ snapshot });
  const served = session.run.lastServedItemId;
  const thetaBefore = session.run.state.theta;
  const infoBefore = session.run.state.infoSum;

  const outcome = answerCurrent(session, snapshot, { skipped: true });
  assert.equal(outcome.skipped, true);
  assert.equal(outcome.correct, false);
  assert.equal(outcome.theta, thetaBefore, "θ untouched by a skip");
  assert.equal(outcome.session.run.state.infoSum, infoBefore, "no Fisher information from a skip");
  assert.equal(outcome.itemsAnswered, 0, "skips are not θ-evidence volume");
  // The serving was consumed: a different item is served next, never a re-serve.
  assert.notEqual(outcome.session.run.lastServedItemId, served);
  const rec = outcome.session.run.state.administered.at(-1)!;
  assert.equal(rec.itemId, served);
  assert.equal(rec.skipped, true);
});

test("skips are excluded from finalize counts and subject θs; scored answers still count", () => {
  const snapshot = bankFor(["math", "reading"]);
  let { session } = startServerSession({ snapshot });
  let skips = 0;
  let scored = 0;
  // Alternate: skip, answer, skip, answer… until the run ends.
  for (let i = 0; i < 60; i++) {
    if (session.run.phase !== "independent" || !session.run.lastServedItemId) break;
    const doSkip = i % 2 === 0;
    const outcome = answerCurrent(session, snapshot, doSkip ? { skipped: true } : { correct: true });
    session = outcome.session;
    if (outcome.skipped) skips += 1;
    else scored += 1;
    if (outcome.done || session.run.phase !== "independent") break;
  }
  assert.ok(skips > 0 && scored > 0, "the alternation exercised both paths");
  // Drain any retest pass by skipping it (also exercises retest skips).
  while (session.run.phase === "supported_retest" && session.run.lastServedItemId) {
    session = answerCurrent(session, snapshot, { skipped: true }).session;
  }
  const final = finalizeServerSession({ session, snapshot });
  assert.equal(final.result.itemsAdministered, scored, "itemsAdministered counts SCORED responses only");
  assert.equal(final.result.itemsSkipped, skips);
  const totalSubjectCount = Object.values(final.subjectItemCounts).reduce((a, b) => a + b, 0);
  assert.equal(totalSubjectCount, scored, "confidence volume excludes skips");
  // All-correct scored answers → skipped items never became retest attempts.
  assert.equal(final.retestSummaries["math"]?.attempted ?? 0, 0);
  assert.equal(final.retestSummaries["reading"]?.attempted ?? 0, 0);
});

test("a skipped retest serving is not an attempt — the support-boost signal stays honest", () => {
  const snapshot = bankFor(["math", "reading"]);
  let { session } = startServerSession({ snapshot });
  // Answer everything WRONG so the retest pass has missed items to serve.
  for (
    let i = 0;
    i < 60 && session.run.phase === "independent" && session.run.lastServedItemId;
    i++
  ) {
    session = answerCurrent(session, snapshot, { correct: false }).session;
  }
  assert.equal(session.run.phase, "supported_retest", "wrong answers must trigger the retest pass");
  const queueLen = session.run.retestQueue.length;
  assert.ok(queueLen > 0);
  // Skip the first supported serving, answer the rest correctly.
  session = answerCurrent(session, snapshot, { skipped: true }).session;
  assert.equal(session.run.supportedRetest.length, 0, "a skipped retest is NOT an attempt");
  while (session.run.phase === "supported_retest" && session.run.lastServedItemId) {
    session = answerCurrent(session, snapshot, { correct: true }).session;
  }
  const final = finalizeServerSession({ session, snapshot });
  const attempted = Object.values(final.retestSummaries).reduce((n, s) => n + s.attempted, 0);
  assert.equal(attempted, queueLen - 1, "attempted counts answered retests only");
});

test("resume re-serves the exact pending item with prior answers intact", () => {
  const snapshot = bankFor(["math", "reading"]);
  let { session } = startServerSession({ snapshot });
  session = answerCurrent(session, snapshot, { correct: true }).session;
  session = answerCurrent(session, snapshot, { correct: false }).session;
  const pending = session.run.lastServedItemId;

  // Round-trip through the persisted jsonb shape (what the route does).
  const rehydrated = hydrateServerSession(serializeServerSession(session));
  const resumed = resumeServerSession({ session: rehydrated, snapshot });
  assert.equal(resumed.done, false);
  assert.equal(resumed.item?.servedActivityId, pending, "resume serves the pending item");
  assert.equal(resumed.itemsAnswered, 2, "prior answers survive the round-trip");
  assert.equal(resumed.phase, "independent");

  // The resumed session accepts the pending item's answer (no integrity break).
  const outcome = answerCurrent(resumed.session, snapshot, { correct: true });
  assert.equal(outcome.itemsAnswered, 3);
});

test("resume during the supported-retest pass re-serves WITH the support prompt", () => {
  const snapshot = bankFor(["math", "reading"]);
  let { session } = startServerSession({ snapshot });
  for (
    let i = 0;
    i < 60 && session.run.phase === "independent" && session.run.lastServedItemId;
    i++
  ) {
    session = answerCurrent(session, snapshot, { correct: false }).session;
  }
  assert.equal(session.run.phase, "supported_retest");
  const resumed = resumeServerSession({ session, snapshot });
  assert.equal(resumed.phase, "supported_retest");
  assert.ok(resumed.item?.support, "retest resume carries the support prompt");
});
