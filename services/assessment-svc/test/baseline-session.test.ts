/**
 * Server-authoritative adaptive-baseline session tests.
 *
 * Two jobs:
 *   1. PSYCHOMETRIC SIMULATION (brief §11): drive the real engine through the
 *      server orchestrator with simulated responders and confirm the adaptive
 *      behaviour — higher ability ⇒ harder items + higher θ, struggle ⇒ easier
 *      items, reading difficulty does not suppress math, per-subject estimates
 *      can differ, the selector spans domains, runs respect MIN_ITEMS.
 *   2. SECURITY INVARIANTS (brief §6): the client never holds the bank, the
 *      answer key, or scoring; render payloads carry no params/keys; stale /
 *      unserved / drifted requests are rejected.
 *
 * No DB / no Fastify — the orchestrator is pure.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  itemProbability,
  estimateSubjectThetas,
  legacySubjectThetas2pl,
  type BaselineItem,
} from "@aivo/adaptive-baseline";
import {
  makeSnapshot,
  snapshotRef,
  resolveItem,
  toRenderSafeItem,
  assertRenderSafe,
  scoreResponse,
  verifySnapshot,
  type BankSnapshot,
  type ScoredBankItem,
} from "../src/services/baseline-bank.js";
import {
  startServerSession,
  submitServerResponse,
  finalizeServerSession,
  serializeServerSession,
  hydrateServerSession,
  type ServerSession,
} from "../src/services/baseline-session.js";

// --- fixtures ---------------------------------------------------------------

function mkItem(
  id: string,
  subjectId: string,
  difficulty: number,
  opts: Partial<BaselineItem> = {},
): ScoredBankItem {
  return {
    baseline: {
      id,
      skillId: `${subjectId}.${id}`,
      difficulty,
      modalities: opts.modalities ?? ["visual"],
      lightReading: opts.lightReading ?? false,
      discrimination: opts.discrimination ?? 1,
      subjectId,
    },
    prompt: `Question ${id}`,
    choices: [
      { id: "a", label: "Right" },
      { id: "b", label: "Wrong-1" },
      { id: "c", label: "Wrong-2" },
    ],
    surface: "multiple_choice",
    answerKey: "a",
  };
}

const DIFFS = [-2, -1.2, -0.4, 0.4, 1.2, 2];

function bankFor(subjects: string[], opts: Partial<BaselineItem> = {}): BankSnapshot {
  const items: ScoredBankItem[] = [];
  for (const s of subjects) {
    DIFFS.forEach((d, i) => items.push(mkItem(`${s}-${i}`, s, d, opts)));
  }
  return makeSnapshot({ bankId: "test-bank", bankVersion: "v1", items });
}

/**
 * A dense, single-or-multi-subject bank spanning −3..3 with `n` items per
 * subject. Needed when a test depends on *adaptive selection* differing by
 * ability: a small bank gets fully administered (every learner sees every
 * item), so item choice can only diverge when the pool is larger than the
 * MAX_ITEMS cap.
 */
function spreadBank(subjects: string[], n: number, opts: Partial<BaselineItem> = {}): BankSnapshot {
  const items: ScoredBankItem[] = [];
  for (const s of subjects) {
    for (let i = 0; i < n; i++) {
      const d = Math.round((-3 + (6 * i) / (n - 1)) * 100) / 100;
      items.push(mkItem(`${s}-${i}`, s, d, opts));
    }
  }
  return makeSnapshot({ bankId: "spread-bank", bankVersion: "v1", items });
}

// Deterministic PRNG so simulations are reproducible across runs/processes.
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

interface SimResult {
  served: ScoredBankItem[];
  finalTheta: number;
  subjectThetas: Record<string, number>;
  session: ServerSession;
  answered: number;
}

function simulate(
  snapshot: BankSnapshot,
  thetaBySubject: Record<string, number>,
  opts: { seed?: number; readingDifficulty?: boolean; priorTheta?: number } = {},
): SimResult {
  const rng = lcg(opts.seed ?? 1);
  let st = startServerSession({
    snapshot,
    readingDifficulty: opts.readingDifficulty,
    priorTheta: opts.priorTheta,
  });
  const served: ScoredBankItem[] = [];
  let guard = 0;
  while (st.item && !st.done && guard++ < 120) {
    // After the stop rule the session may enter the supported-retest pass;
    // those servings carry a support prompt, are answered with the matching
    // marker, and are NOT counted as independent evidence here.
    const inRetest = st.session.run.phase === "supported_retest";
    const item = resolveItem(snapshot, st.item.servedActivityId)!;
    if (!inRetest) served.push(item);
    const tt = thetaBySubject[item.baseline.subjectId!] ?? thetaBySubject._ ?? 0;
    const willBeCorrect = rng() < itemProbability(tt, item.baseline);
    // Send the actual choice token; the SERVER decides correctness from its key.
    const response = willBeCorrect ? item.answerKey : "b";
    const out = submitServerResponse({
      session: st.session,
      snapshot,
      servedActivityId: st.item.servedActivityId,
      response,
      responseTimeMs: 900,
      supported: inRetest,
    });
    assert.equal(out.ok, true, `submit rejected: ${out.ok === false ? out.reason : ""}`);
    if (out.ok) {
      assert.equal(out.correct, willBeCorrect); // server scoring matches the choice sent
      st = { session: out.session, item: out.item, done: out.done } as typeof st;
    }
  }
  const fin = finalizeServerSession({ session: st.session, snapshot });
  return {
    served,
    finalTheta: fin.result.finalTheta,
    subjectThetas: fin.subjectThetas,
    session: st.session,
    answered: st.session.itemsAnswered,
  };
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

// --- psychometric simulation ------------------------------------------------

test("higher ability ⇒ higher final θ and harder items than a struggling learner", () => {
  // Dense 40-item pool so adaptive selection (not exhaustion) drives item choice.
  const bank = spreadBank(["math"], 40);
  const high = simulate(bank, { _: 2.2 }, { seed: 7 });
  const low = simulate(bank, { _: -2.2 }, { seed: 7 });
  assert.ok(high.finalTheta > low.finalTheta + 0.5, `high ${high.finalTheta} !> low ${low.finalTheta}`);
  assert.ok(
    avg(high.served.map((i) => i.baseline.difficulty)) >
      avg(low.served.map((i) => i.baseline.difficulty)),
    "high-ability learner should see harder items on average",
  );
});

test("every run respects MIN_ITEMS (no premature 1-item placement)", () => {
  const bank = bankFor(["math", "reading", "sel"]);
  const r = simulate(bank, { _: 0.2 }, { seed: 3 });
  assert.ok(r.answered >= 6, `answered ${r.answered} < MIN_ITEMS`);
});

test("the selector spans multiple domains (does not trap in one subject)", () => {
  const bank = bankFor(["math", "reading", "sel"]);
  const r = simulate(bank, { math: 0.5, reading: 0.0, sel: -0.5 }, { seed: 11 });
  const subjects = new Set(r.served.map((i) => i.baseline.subjectId));
  assert.ok(subjects.size >= 2, `only covered ${[...subjects].join(",")}`);
});

test("per-subject estimates can differ (strong math, weak reading)", () => {
  const bank = bankFor(["math", "reading"]);
  const r = simulate(bank, { math: 2.5, reading: -2.5 }, { seed: 5 });
  // Use a low min-items so the differential is observable from the run state,
  // independent of how many items the stop rule allowed per subject.
  const per = estimateSubjectThetas(r.session.run.state, bank.items.map((i) => i.baseline), {
    minItems: 1,
  });
  assert.ok(per.math !== undefined && per.reading !== undefined, "expected both subject θ");
  assert.ok(per.math > per.reading, `math ${per.math} !> reading ${per.reading}`);
});

test("reading difficulty does NOT suppress a strong math estimate", () => {
  // Math items are light-reading; reading items are heavy-reading. Dense pools
  // so each subject gets enough items for a stable per-subject estimate.
  const mathItems = spreadBank(["math"], 14, { lightReading: true }).items;
  const readItems = spreadBank(["reading"], 14, { lightReading: false, modalities: ["reading"] }).items;
  const bank = makeSnapshot({ bankId: "rl", bankVersion: "v1", items: [...mathItems, ...readItems] });

  const strongMath = { math: 2.2, reading: 0.0 };
  const normal = simulate(bank, strongMath, { seed: 9, readingDifficulty: false });
  const withRD = simulate(bank, strongMath, { seed: 9, readingDifficulty: true });

  const mathOf = (r: SimResult) =>
    estimateSubjectThetas(r.session.run.state, bank.items.map((i) => i.baseline), { minItems: 1 }).math ?? -99;
  // Math placement stays clearly above-average under reading difficulty (not
  // dragged toward zero/negative) and is close to the no-RD estimate.
  assert.ok(mathOf(withRD) >= 0.5, `math under RD ${mathOf(withRD)} suppressed`);
  assert.ok(Math.abs(mathOf(withRD) - mathOf(normal)) <= 0.6, "RD should not materially collapse math θ");
});

test("simulation is deterministic for a fixed seed", () => {
  const bank = bankFor(["math", "reading"]);
  const a = simulate(bank, { _: 0.6 }, { seed: 42 });
  const b = simulate(bank, { _: 0.6 }, { seed: 42 });
  assert.equal(a.finalTheta, b.finalTheta);
  assert.deepEqual(a.served.map((i) => i.baseline.id), b.served.map((i) => i.baseline.id));
});

// --- security invariants ----------------------------------------------------

test("render-safe items carry no psychometrics or answer key", () => {
  const bank = bankFor(["math"]);
  const st = startServerSession({ snapshot: bank });
  assert.ok(st.item);
  const keys = Object.keys(st.item!);
  for (const forbidden of ["difficulty", "discrimination", "answerKey", "skillId", "subjectId", "baseline", "correct"]) {
    assert.ok(!keys.includes(forbidden), `render item leaked "${forbidden}"`);
  }
  // Exhaustive allowlist — a new field on the wire must be argued for HERE.
  // `area` (the learner-facing topic chip) is a coarse curriculum key derived
  // server-side; the assertion below pins that it is NOT the skillId in
  // disguise.
  assert.deepEqual(keys.sort(), ["area", "choices", "lightReading", "modalities", "prompt", "servedActivityId", "surface"]);
  const bankItem = bank.items[0]!;
  assert.notEqual(st.item!.area, bankItem.baseline.skillId);
  assert.ok(/^[a-z_]+$/.test(String(st.item!.area)), "area must be a coarse snake_case key");
  assert.doesNotThrow(() => assertRenderSafe(st.item));
  // And the guard actually fires on a leak.
  assert.throws(() => assertRenderSafe({ ...st.item, difficulty: 1.2 }), /render_safety_violation/);
});

test("the server scores from its own key — a wrong choice cannot count correct", () => {
  const bank = bankFor(["math"]);
  const st = startServerSession({ snapshot: bank });
  const wrong = submitServerResponse({
    session: st.session,
    snapshot: bank,
    servedActivityId: st.item!.servedActivityId,
    response: "b", // key is always "a"
  });
  assert.ok(wrong.ok && wrong.correct === false);

  const st2 = startServerSession({ snapshot: bank });
  const right = submitServerResponse({
    session: st2.session,
    snapshot: bank,
    servedActivityId: st2.item!.servedActivityId,
    response: "a",
  });
  assert.ok(right.ok && right.correct === true);
  // scoreResponse is the single source of truth and ignores any client claim.
  const item = resolveItem(bank, st.item!.servedActivityId)!;
  assert.equal(scoreResponse(item, { choiceId: "a", correct: true /* ignored */ }), true);
  assert.equal(scoreResponse(item, { choiceId: "b", correct: true /* ignored */ }), false);
});

test("a response to anything other than the last-served item is rejected", () => {
  const bank = bankFor(["math"]);
  const st = startServerSession({ snapshot: bank });
  const bad = submitServerResponse({
    session: st.session,
    snapshot: bank,
    servedActivityId: "math-5-not-served",
    response: "a",
  });
  assert.deepEqual(bad, { ok: false, reason: "unexpected_item" });
});

test("a stale/duplicate replay of an already-answered item is rejected", () => {
  const bank = bankFor(["math"]);
  const st = startServerSession({ snapshot: bank });
  const firstId = st.item!.servedActivityId;
  const ok = submitServerResponse({ session: st.session, snapshot: bank, servedActivityId: firstId, response: "a" });
  assert.ok(ok.ok);
  // Replaying the same (now-answered) item against the advanced session is stale.
  const replay = submitServerResponse({ session: ok.ok ? ok.session : st.session, snapshot: bank, servedActivityId: firstId, response: "a" });
  assert.equal(replay.ok, false);
});

test("a drifted or swapped bank snapshot is rejected, not silently re-scored", () => {
  const bank = bankFor(["math"]);
  const ref = snapshotRef(bank);
  // Tamper: change an item's difficulty after the session pinned the hash.
  const tampered: BankSnapshot = {
    ...bank,
    items: bank.items.map((it, i) =>
      i === 0 ? { ...it, baseline: { ...it.baseline, difficulty: it.baseline.difficulty + 1 } } : it,
    ),
  };
  assert.throws(() => verifySnapshot(tampered, ref), /bank_snapshot_drift/);
  // A different bankId/version is also rejected.
  assert.throws(
    () => verifySnapshot({ ...bank, bankId: "other" }, ref),
    /bank_snapshot_mismatch/,
  );
});

test("session survives serialize/hydrate (resume after interruption)", () => {
  const bank = bankFor(["math", "reading"]);
  const st = startServerSession({ snapshot: bank });
  const r1 = submitServerResponse({ session: st.session, snapshot: bank, servedActivityId: st.item!.servedActivityId, response: "a" });
  assert.ok(r1.ok);
  const round = hydrateServerSession(JSON.parse(JSON.stringify(serializeServerSession(r1.ok ? r1.session : st.session))));
  // The rehydrated session can keep going against the same render item.
  const next = r1.ok ? r1.item : null;
  assert.ok(next);
  const r2 = submitServerResponse({ session: round, snapshot: bank, servedActivityId: next!.servedActivityId, response: "a" });
  assert.ok(r2.ok);
  assert.equal(r2.ok ? r2.itemsAnswered : 0, 2);
});

test("toRenderSafeItem is a pure projection of the resolved item", () => {
  const bank = bankFor(["math"]);
  const item = bank.items[0];
  const safe = toRenderSafeItem(item);
  assert.equal(safe.servedActivityId, item.baseline.id);
  assert.equal(safe.prompt, item.prompt);
  assert.deepEqual(safe.choices, item.choices);
  assert.equal(safe.lightReading, item.baseline.lightReading);
});

// --- serving-estimator selection (GL-A5-3 remainder) -------------------------
//
// The shadow record is ALWAYS computed; which estimator's θ lands in
// result.finalTheta is an explicit host decision (AIVO_BASELINE_ESTIMATOR),
// defaulting to the live SGD walk — placement thresholds never move silently.

test("finalize always carries the estimator shadow, serving SGD by default", () => {
  const bank = spreadBank(["math"], 40);
  const r = simulate(bank, { _: 1.2 }, { seed: 21 });
  const fin = finalizeServerSession({ session: r.session, snapshot: bank });
  assert.equal(fin.servingEstimator, "sgd");
  assert.equal(fin.servingEstimatorVersion, fin.estimatorShadow.sgd.version);
  // Default serving is byte-identical to the historical finalize: SGD θ.
  assert.equal(fin.result.finalTheta, fin.estimatorShadow.sgd.theta);
  // The shadow computed the posterior over the same evidence, with version.
  assert.equal(fin.estimatorShadow.posterior.basis, "estimated");
  assert.ok(fin.estimatorShadow.posterior.se > 0);
  assert.ok(Number.isFinite(fin.estimatorShadow.absDifference));
});

test("the shadow keeps the legacy 2-PL subject θ next to the guessing-aware one that now serves (contract §5.1)", () => {
  // Every v2 item carries c = 0.2: the served subject θ is 3-PL now, and the
  // pre-kernel value that ignored guessing must stay on record beside it.
  const items: ScoredBankItem[] = [];
  for (const s of ["math", "reading"]) {
    for (let i = 0; i < 20; i++) {
      const it = mkItem(`${s}-g${i}`, s, Math.round((-3 + (6 * i) / 19) * 100) / 100);
      it.baseline.guessing = 0.2;
      items.push(it);
    }
  }
  const bank = makeSnapshot({ bankId: "guessing-bank", bankVersion: "v1", items });
  const r = simulate(bank, { math: 0.4, reading: -0.6 }, { seed: 31 });
  const fin = finalizeServerSession({ session: r.session, snapshot: bank });
  const baselineItems = bank.items.map((i) => i.baseline);
  assert.deepEqual(fin.estimatorShadow.legacySubjectThetas2pl, legacySubjectThetas2pl(r.session.run.state, baselineItems));
  assert.deepEqual(fin.subjectThetas, estimateSubjectThetas(r.session.run.state, baselineItems));
  assert.deepEqual(Object.keys(fin.estimatorShadow.legacySubjectThetas2pl).sort(), Object.keys(fin.subjectThetas).sort());
  assert.ok(
    Object.keys(fin.subjectThetas).some((s) => fin.subjectThetas[s] !== fin.estimatorShadow.legacySubjectThetas2pl[s]),
    `guessing moved no subject: ${JSON.stringify(fin.subjectThetas)} vs ${JSON.stringify(fin.estimatorShadow.legacySubjectThetas2pl)}`,
  );
  // The global shadow is untouched by the addition.
  assert.equal(fin.result.finalTheta, fin.estimatorShadow.sgd.theta);
});

test("estimator: 'posterior' serves the EAP θ (and its rounded placement twin)", () => {
  const bank = spreadBank(["math"], 40);
  const r = simulate(bank, { _: 0.8 }, { seed: 22 });
  const sgd = finalizeServerSession({ session: r.session, snapshot: bank });
  const post = finalizeServerSession({ session: r.session, snapshot: bank, estimator: "posterior" });
  assert.equal(post.servingEstimator, "posterior");
  assert.equal(post.servingEstimatorVersion, post.estimatorShadow.posterior.version);
  assert.equal(post.result.finalTheta, post.estimatorShadow.posterior.theta);
  assert.equal(
    post.result.profile.thetaPlacement,
    Math.round(post.estimatorShadow.posterior.theta * 10) / 10,
  );
  // The shadow record itself is estimator-invariant: same evidence, same math.
  assert.equal(post.estimatorShadow.sgd.theta, sgd.estimatorShadow.sgd.theta);
  assert.equal(post.estimatorShadow.posterior.theta, sgd.estimatorShadow.posterior.theta);
});

test("posterior serving FAILS CLOSED to SGD when the posterior is unusable", () => {
  // A session whose only responses are skips carries zero ability evidence:
  // the posterior is prior-only and must never serve.
  const bank = bankFor(["math"]);
  let st = startServerSession({ snapshot: bank });
  let guard = 0;
  while (st.item && !st.done && guard++ < 30) {
    const out = submitServerResponse({
      session: st.session,
      snapshot: bank,
      servedActivityId: st.item.servedActivityId,
      response: null,
      skipped: true,
    });
    assert.ok(out.ok);
    if (out.ok) st = { session: out.session, item: out.item, done: out.done } as typeof st;
  }
  const fin = finalizeServerSession({ session: st.session, snapshot: bank, estimator: "posterior" });
  assert.equal(fin.servingEstimator, "sgd");
  assert.equal(fin.servingFallbackReason, "posterior_prior_only");
  assert.equal(fin.result.finalTheta, fin.estimatorShadow.sgd.theta);
  assert.equal(fin.estimatorShadow.posterior.basis, "prior-only");
});
