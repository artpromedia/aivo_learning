/**
 * EARLY-DONE plumbing (design `Baseline Warm-up.dc.html` stop rules).
 *
 * The engine decides the rule — two skips in a row ⇒ stop, "we have what we
 * need at this level" — and pins it in `@aivo/adaptive-baseline`'s
 * `shouldStop().earlyDone` (unit-covered by that package's own
 * `skip-streak-stop.test.ts`). The last two tests here drive that rule
 * end-to-end through the orchestrator; the first four cover everything that
 * stands between the decision and the client's completion card, because each
 * of those hops has already lost a field once (`accessPreferences` was dropped
 * on every /respond before the route started carrying it forward):
 *
 *   1. the jsonb state round-trip — the ONLY channel between two HTTP requests;
 *   2. the supported-retest tail, which runs AFTER the stop decision and must
 *      neither invent nor clear it;
 *   3. `submitServerResponse`, whose result is what the route sends on the
 *      wire as `earlyDone`;
 *   4. resume, so a learner who stops and comes back still gets the distinct
 *      "That's plenty — thank you!" ending rather than the ordinary one.
 *
 * No DB / no Fastify — the orchestrator is pure.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { BaselineItem } from "@aivo/adaptive-baseline";
import {
  serializeSession,
  hydrateSession,
  respondToRetest,
  type RunSession,
} from "../src/services/adaptive-baseline-runner.js";
import {
  makeSnapshot,
  snapshotRef,
  type BankSnapshot,
  type ScoredBankItem,
} from "../src/services/baseline-bank.js";
import {
  startServerSession,
  submitServerResponse,
  resumeServerSession,
  serializeServerSession,
  hydrateServerSession,
  type ServerSession,
} from "../src/services/baseline-session.js";

function mkItem(id: string, difficulty: number): ScoredBankItem {
  return {
    baseline: {
      id,
      skillId: `math.${id}`,
      difficulty,
      modalities: ["visual"] as BaselineItem["modalities"],
      lightReading: true,
      discrimination: 1,
      subjectId: "math",
    },
    prompt: `Question ${id}`,
    choices: [
      { id: "a", label: "Right" },
      { id: "b", label: "Wrong" },
    ],
    surface: "multiple_choice",
    answerKey: "a",
    hints: ["Look at the picture first."],
  };
}

const SNAPSHOT: BankSnapshot = makeSnapshot({
  bankId: "test-bank",
  bankVersion: "v1",
  items: [mkItem("m0", -1), mkItem("m1", 0), mkItem("m2", 1)],
});

/** A run that has ALREADY stopped early and is working through its retest tail. */
function earlyDoneRetestSession(queue: string[]): ServerSession {
  const run: RunSession = {
    state: {
      theta: -0.4,
      infoSum: 1.5,
      administered: [
        { itemId: "m0", correct: false, responseTimeMs: 900 },
        { itemId: "m1", correct: false, skipped: true, responseTimeMs: 400 },
        { itemId: "m2", correct: false, skipped: true, responseTimeMs: 300 },
      ],
      coveredSkills: new Set(["math.m0"]),
      readingDifficulty: false,
    },
    lastServedItemId: queue[0] ?? null,
    phase: "supported_retest",
    retestQueue: [...queue],
    supportedRetest: [],
    earlyDone: true,
  };
  return { run, bankRef: snapshotRef(SNAPSHOT), itemsAnswered: 1 };
}

test("earlyDone survives the session state round-trip", () => {
  const { run } = earlyDoneRetestSession(["m0"]);
  assert.equal(serializeSession(run).earlyDone, true);
  assert.equal(hydrateSession(serializeSession(run)).earlyDone, true);

  // Legacy rows predate the field entirely and must hydrate as NOT early-done
  // (an ordinary ending), never as undefined leaking into the wire.
  const legacy = hydrateSession({
    theta: 0,
    infoSum: 0,
    administered: [],
    coveredSkills: [],
    readingDifficulty: false,
  });
  assert.equal(legacy.earlyDone, false);
});

test("the supported-retest tail carries earlyDone through to the done session", () => {
  const session = earlyDoneRetestSession(["m0", "m2"]);
  const first = respondToRetest({
    session: session.run,
    itemId: "m0",
    correctWithSupport: true,
    promptType: "hint",
  });
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.session.phase, "supported_retest");
  assert.equal(first.session.earlyDone, true);

  const last = respondToRetest({
    session: first.session,
    itemId: "m2",
    correctWithSupport: false,
    promptType: "hint",
  });
  assert.equal(last.ok, true);
  if (!last.ok) return;
  assert.equal(last.session.phase, "done");
  // The ending is a property of the INDEPENDENT run — the retest neither
  // creates it nor washes it out.
  assert.equal(last.session.earlyDone, true);
});

test("earlyDone reaches the /respond result the route puts on the wire", () => {
  const session = earlyDoneRetestSession(["m0"]);
  const out = submitServerResponse({
    session,
    snapshot: SNAPSHOT,
    servedActivityId: "m0",
    response: "a",
    supported: true,
  });
  assert.equal(out.ok, true);
  if (!out.ok) return;
  assert.equal(out.done, true);
  assert.equal(out.earlyDone, true);

  // A run that ended any other way reports false — the distinct copy is for
  // the learner's own opt-out, not for every completion.
  const ordinary = earlyDoneRetestSession(["m0"]);
  ordinary.run.earlyDone = false;
  const plain = submitServerResponse({
    session: ordinary,
    snapshot: SNAPSHOT,
    servedActivityId: "m0",
    response: "a",
    supported: true,
  });
  assert.equal(plain.ok, true);
  if (!plain.ok) return;
  assert.equal(plain.earlyDone, false);
});

// --- end-to-end through the real engine stop rule ---------------------------

/** Dense bank so the run ends on the STOP RULE, never on exhaustion. */
const DENSE: BankSnapshot = makeSnapshot({
  bankId: "dense-bank",
  bankVersion: "v1",
  items: Array.from({ length: 24 }, (_, i) => mkItem(`d${i}`, -2.4 + (i * 4.8) / 23)),
});

function submit(
  session: ServerSession,
  opts: { skipped?: boolean; correct?: boolean } = {},
): Extract<ReturnType<typeof submitServerResponse>, { ok: true }> {
  const out = submitServerResponse({
    session,
    snapshot: DENSE,
    servedActivityId: session.run.lastServedItemId!,
    response: opts.skipped ? undefined : opts.correct === false ? "b" : "a",
    supported: session.run.phase === "supported_retest",
    skipped: opts.skipped,
  });
  assert.equal(out.ok, true, `submit rejected: ${JSON.stringify(!out.ok && out)}`);
  return out as Extract<typeof out, { ok: true }>;
}

test("two skips in a row end the run early — and the flag reaches the response", () => {
  const { session } = startServerSession({ snapshot: DENSE });
  const first = submit(session, { skipped: true });
  assert.equal(first.done, false, "one skip is not a signal — the warm-up continues");
  assert.equal(first.earlyDone, false);

  const second = submit(first.session, { skipped: true });
  assert.equal(second.done, true, "two skips in a row: we have what we need at this level");
  assert.equal(second.earlyDone, true, "the response carries the distinct early-done state");
  assert.equal(second.phase, "done");
  // Neither skip was measured: θ never moved and no answer was counted.
  assert.equal(second.theta, session.run.state.theta);
  assert.equal(second.itemsAnswered, 0);
  // And no supported-retest tail is pushed at a learner who just opted out.
  assert.equal(second.session.run.retestQueue.length, 0);
});

test("skip → answer → skip does NOT end the run (the streak is broken)", () => {
  const { session } = startServerSession({ snapshot: DENSE });
  const a = submit(session, { skipped: true });
  const b = submit(a.session, { correct: true });
  const cResp = submit(b.session, { skipped: true });
  assert.equal(cResp.done, false, "an answer between skips is not a two-skip streak");
  assert.equal(cResp.earlyDone, false);
  assert.equal(cResp.session.run.phase, "independent");
  assert.ok(cResp.session.run.lastServedItemId, "the warm-up keeps serving");
});

test("resume keeps the distinct ending after a stop-and-come-back", () => {
  const session = earlyDoneRetestSession(["m0"]);
  const persisted = serializeServerSession(session);
  const resumed = resumeServerSession({
    session: hydrateServerSession(persisted),
    snapshot: SNAPSHOT,
  });
  assert.equal(resumed.earlyDone, true);
  assert.equal(resumed.phase, "supported_retest");
});
