/**
 * Access barriers in the server baseline session (shared invariant 4 /
 * GL-A5-1): a barrier-confounded serving is consumed with ZERO measurement
 * effect, is never scored, never counts as the learner's own skip signal,
 * and never enters the retest miss pool. No DB / no Fastify — the
 * orchestrator is pure; the route's event-row insert is covered by its
 * transaction with the session state.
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
  type ServerSession,
} from "../src/services/baseline-session.js";
import type { BaselineItem } from "@aivo/adaptive-baseline";

function mkItem(id: string, subjectId: string, difficulty: number): ScoredBankItem {
  return {
    baseline: {
      id,
      skillId: `${subjectId}.${id}`,
      difficulty,
      modalities: ["visual"],
      lightReading: false,
      discrimination: 1,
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

function bankFor(subjects: string[]): BankSnapshot {
  const items: ScoredBankItem[] = [];
  for (const s of subjects) {
    for (let i = 0; i < 24; i++) {
      const d = -2.4 + (i * 4.8) / 23;
      items.push(mkItem(`${s}-${i}`, s, Math.round(d * 100) / 100));
    }
  }
  return makeSnapshot({ bankId: "barrier-bank", bankVersion: "v1", items });
}

function submit(
  session: ServerSession,
  snapshot: BankSnapshot,
  opts: { correct?: boolean; skipped?: boolean; barrier?: boolean } = {},
) {
  const servedActivityId = session.run.lastServedItemId!;
  const outcome = submitServerResponse({
    session,
    snapshot,
    servedActivityId,
    response: opts.skipped || opts.barrier ? undefined : opts.correct === false ? "b" : "a",
    supported: session.run.phase === "supported_retest",
    skipped: opts.skipped,
    accessBarrier: opts.barrier ? { kind: "device-failure" } : undefined,
  });
  assert.equal(outcome.ok, true, `submit must succeed (${JSON.stringify(!outcome.ok && outcome)})`);
  return outcome as Extract<ReturnType<typeof submitServerResponse>, { ok: true }>;
}

test("a barrier leaves θ and the scored-evidence volume untouched", () => {
  const snapshot = bankFor(["math", "reading"]);
  let { session } = startServerSession({ snapshot });
  const first = submit(session, snapshot, { correct: true });
  session = first.session;
  const thetaBefore = session.run.state.theta;
  const answeredBefore = session.run.itemsAnswered ?? first.itemsAnswered;
  const out = submit(session, snapshot, { barrier: true });
  assert.equal(out.session.run.state.theta, thetaBefore, "θ must not move on a barrier");
  assert.equal(out.itemsAnswered, answeredBefore, "barrier adds no scored evidence");
  assert.equal(out.correct, false);
});

test("a barrier consumes the serving — the item is never re-served", () => {
  const snapshot = bankFor(["math", "reading"]);
  let { session } = startServerSession({ snapshot });
  const barrierItem = session.run.lastServedItemId!;
  const out = submit(session, snapshot, { barrier: true });
  const served = new Set(out.session.run.state.administered.map((r) => r.itemId));
  assert.ok(served.has(barrierItem));
  assert.notEqual(out.session.run.lastServedItemId, barrierItem);
});

test("a barrier is recorded distinctly from the learner's skip", () => {
  const snapshot = bankFor(["math", "reading"]);
  const { session } = startServerSession({ snapshot });
  const out = submit(session, snapshot, { barrier: true });
  const record = out.session.run.state.administered.at(-1)!;
  assert.equal(record.accessBarrier, true);
  assert.equal(record.barrierKind, "device-failure");
  assert.equal(record.skipped, true, "excluded through the proven skip machinery");
});

test("skip, barrier, skip still fires the learner's two-skip early stop", () => {
  const snapshot = bankFor(["math", "reading"]);
  let { session } = startServerSession({ snapshot });
  // Enough scored answers first so min-item guards don't mask the stop rule.
  for (let i = 0; i < 6; i++) {
    const out = submit(session, snapshot, { correct: i % 2 === 0 });
    session = out.session;
    if (out.done) assert.fail("run must not finish during warm-up");
  }
  let out = submit(session, snapshot, { skipped: true });
  session = out.session;
  out = submit(session, snapshot, { barrier: true });
  session = out.session;
  // The barrier must NOT have reset the learner's skip signal: one more
  // skip makes two consecutive learner skips.
  out = submit(session, snapshot, { skipped: true });
  assert.equal(out.earlyDone, true, "two learner skips around a barrier = early done");
});

test("one skip + one barrier is NOT an early stop (a barrier is not a skip)", () => {
  const snapshot = bankFor(["math", "reading"]);
  let { session } = startServerSession({ snapshot });
  for (let i = 0; i < 6; i++) {
    session = submit(session, snapshot, { correct: i % 2 === 0 }).session;
  }
  let out = submit(session, snapshot, { skipped: true });
  session = out.session;
  out = submit(session, snapshot, { barrier: true });
  assert.equal(out.earlyDone, false, "a device failure must never trip the two-skips stop");
  assert.equal(out.done, false);
});
