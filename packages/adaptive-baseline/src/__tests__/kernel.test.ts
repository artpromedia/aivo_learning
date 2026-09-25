/**
 * The one versioned estimation kernel (implementation contract §5.1,
 * review finding B3).
 *
 * Pins, in order: the live SGD step is byte-identical after being lifted
 * into `sgdStep`; every replay now runs that same 3-PL step; the per-subject
 * estimate honours authored guessing (it did not before); posterior mode
 * really runs the posterior estimator per subject, with the serving path's
 * fallback codes; a subject never borrows another subject's evidence; and
 * too-little evidence is a visible state, never a value.
 */
import { describe, expect, it } from "vitest";
import {
  ESTIMATION_KERNEL_VERSION,
  ESTIMATOR_VERSION,
  SGD_ESTIMATOR_VERSION,
  SUBJECT_THETA_MIN_ITEMS,
  estimateAbility,
  estimateSubjectThetas,
  estimateSubjects,
  initBaseline,
  legacySubjectThetas2pl,
  pairsFromAdministered,
  recordAccessBarrier,
  recordResponse,
  recordSkip,
  replaySgd,
  replayThetaTrajectory,
  sgdStep,
  type BaselineItem,
  type BaselineState,
  type KernelOptions,
  type SupportedRetestRecord,
} from "../index.js";

function item(id: string, over: Partial<BaselineItem> = {}): BaselineItem {
  return {
    id,
    skillId: `skill-${id}`,
    difficulty: 0,
    modalities: ["visual"],
    lightReading: true,
    ...over,
  };
}

/** Run `answers` through the LIVE engine (recordResponse) from `priorTheta`. */
function live(bank: readonly BaselineItem[], answers: readonly boolean[], priorTheta?: number): BaselineState {
  let state = initBaseline({ priorTheta });
  bank.forEach((it, i) => {
    state = recordResponse({
      state,
      item: it,
      response: { itemId: it.id, correct: answers[i]!, responseTimeMs: 1000 },
    });
  });
  return state;
}

const identity: KernelOptions["keyOf"] = (s) => s;

/** Deterministic LCG (Numerical Recipes constants) — NO Math.random. */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe("sgdStep — the live update, lifted verbatim", () => {
  // Golden values captured from `recordResponse` BEFORE the step was lifted
  // into the kernel (same LCG, same items, seed 1.65). Exact equality: the
  // global live walk must be byte-identical, guessing and all.
  const GOLDEN: ReadonlyArray<readonly [theta: number, infoSum: number]> = [
    [1.6895424292712677, 0.08908354997396178],
    [1.7105316325115183, 0.17261342801404034],
    [1.7527178294005297, 0.24899205523612888],
    [1.3917741282090428, 0.3370990867785375],
    [1.4365821446123295, 0.3952352430672397],
    [1.5306306244471342, 0.504453852600731],
    [1.5374197383815618, 0.5210403002195312],
    [1.1544446876918348, 1.3583792233109873],
    [1.1776823340475535, 1.4480710706646818],
    [1.3254656146057122, 1.5335706111467484],
    [1.5061450941995793, 1.8857010014366977],
    [1.7233581717892459, 2.24028359670496],
    [1.729213545034475, 2.2547077460940264],
    [1.1217023970213056, 2.3033210434582614],
    [0.7057047385866837, 2.389873114197933],
    [0.4715715763512037, 2.632591409421723],
    [0.5341376949321576, 2.745771125335534],
    [0.6286070741651218, 2.767128255751059],
    [0.25092616933755507, 2.8060662571474273],
    [0.12382144187627428, 2.897339584038824],
    [-0.17985028926376226, 3.1340673923313553],
    [-0.08149895013194178, 3.156927705378837],
    [-0.02054406668768162, 3.1687970973151875],
    [-0.015241658631329588, 3.192747331901614],
  ];

  function goldenRun(): { items: BaselineItem[]; answers: boolean[] } {
    const rng = makeRng(20260925);
    const items = Array.from({ length: 24 }, (_, k) => ({
      id: `g${k}`,
      skillId: `sk${k % 5}`,
      difficulty: Math.round((rng() * 6 - 3) * 1000) / 1000,
      modalities: ["visual" as const],
      lightReading: true,
      ...(k % 3 === 0 ? {} : { discrimination: Math.round((0.5 + rng() * 1.5) * 1000) / 1000 }),
      ...(k % 4 === 0 ? {} : { guessing: [0, 0.2, 0.25, 0.9][k % 4] }),
    }));
    const answers = items.map(() => rng() < 0.55);
    return { items, answers };
  }

  it("recordResponse reproduces the pre-kernel global walk exactly (3-PL, seeded)", () => {
    const { items, answers } = goldenRun();
    let state = initBaseline({ priorTheta: 1.65 });
    items.forEach((it, i) => {
      state = recordResponse({
        state,
        item: it,
        response: { itemId: it.id, correct: answers[i]!, responseTimeMs: 1000 },
      });
      expect([state.theta, state.infoSum]).toEqual(GOLDEN[i]);
    });
  });

  it("sgdStep is the step recordResponse applies", () => {
    const { items, answers } = goldenRun();
    let theta = 1.65;
    let infoSum = 0;
    items.forEach((it, i) => {
      const step = sgdStep(theta, it, answers[i]!);
      theta = step.theta;
      infoSum += step.information;
      expect(theta).toBe(GOLDEN[i]![0]);
      expect(infoSum).toBe(GOLDEN[i]![1]);
    });
  });

  it("replaySgd from the run's seed ends exactly where the live run ended", () => {
    const { items, answers } = goldenRun();
    const replay = replaySgd(
      items.map((it, i) => ({ item: it, correct: answers[i]! })),
      { priorTheta: 1.65 },
    );
    expect(replay.theta).toBe(GOLDEN.at(-1)![0]);
    expect(replay.infoSum).toBe(GOLDEN.at(-1)![1]);
    expect(replay.trajectory[0]!.thetaBefore).toBe(1.65);
  });

  it("refuses a non-finite seed instead of poisoning every estimate", () => {
    expect(() => replaySgd([], { priorTheta: Number.NaN })).toThrow(/priorTheta must be finite/);
  });
});

describe("replayThetaTrajectory — the calibration feed runs the live 3-PL step", () => {
  it("reconstructs every serve-time θ of a guessing, seeded live run", () => {
    const bank = [0.4, 1.1, 1.65, 2.2, 1.65, 1.1].map((b, i) =>
      item(`r${i}`, { difficulty: b, discrimination: 1.2, guessing: 0.2 }),
    );
    const answers = [true, false, true, true, false, false];
    let state = initBaseline({ priorTheta: 1.65 });
    const thetaBefore: number[] = [];
    bank.forEach((it, i) => {
      thetaBefore.push(state.theta);
      state = recordResponse({
        state,
        item: it,
        response: { itemId: it.id, correct: answers[i]!, responseTimeMs: 900 },
      });
    });
    const replay = replayThetaTrajectory(state.administered, bank, { priorTheta: 1.65 });
    expect(replay.map((r) => r.thetaBefore)).toEqual(thetaBefore);
  });

  it("ignores guessing no longer: c changes the replayed trajectory", () => {
    const answers = [true, false, true, false];
    const bankOf = (c: number) => answers.map((_, i) => item(`q${i}`, { difficulty: 1, guessing: c }));
    const administered = answers.map((correct, i) => ({ itemId: `q${i}`, correct, responseTimeMs: 1 }));
    const plain = replayThetaTrajectory(administered, bankOf(0));
    const guessable = replayThetaTrajectory(administered, bankOf(0.25));
    expect(guessable.at(-1)!.thetaBefore).not.toBe(plain.at(-1)!.thetaBefore);
  });

  it("skips skipped and barrier servings, as the live run did", () => {
    const bank = [item("a"), item("b"), item("c")];
    let state = initBaseline();
    state = recordResponse({ state, item: bank[0]!, response: { itemId: "a", correct: true, responseTimeMs: 1 } });
    state = recordSkip({ state, item: bank[1]! });
    state = recordAccessBarrier({ state, item: bank[2]!, barrierKind: "device_failure" });
    expect(replayThetaTrajectory(state.administered, bank).map((r) => r.itemId)).toEqual(["a"]);
  });
});

describe("review probe — six alternating responses at difficulty 1 / discrimination 1.2", () => {
  const answers = [true, false, true, false, true, false];
  const bankWith = (guessing: number) =>
    answers.map((_, i) =>
      item(`p${i}`, { difficulty: 1, discrimination: 1.2, guessing, subjectId: "math", skillId: `s${i % 2}` }),
    );

  it("guessing 0 vs 0.25 now changes the SUBJECT estimate (it did not before: both were 0.5)", () => {
    const plainBank = bankWith(0);
    const guessBank = bankWith(0.25);
    const plain = estimateSubjects(live(plainBank, answers), plainBank, { mode: "sgd", keyOf: identity }).math!;
    const guess = estimateSubjects(live(guessBank, answers), guessBank, { mode: "sgd", keyOf: identity }).math!;
    expect(plain.theta).toBeCloseTo(0.509, 3);
    expect(guess.theta).toBeCloseTo(0.066, 3);
    // The legacy compat shape moves too (the old 2-PL replay returned 0.5 for both).
    expect(estimateSubjectThetas(live(plainBank, answers), plainBank)).toEqual({ math: 0.5 });
    expect(estimateSubjectThetas(live(guessBank, answers), guessBank)).toEqual({ math: 0.1 });
  });

  it("a single-subject SGD estimate is exactly the live global θ (same step, same seed)", () => {
    for (const c of [0, 0.25]) {
      const bank = bankWith(c);
      const state = live(bank, answers);
      expect(estimateSubjects(state, bank, { mode: "sgd", keyOf: identity }).math!.theta).toBe(state.theta);
    }
  });
});

describe("posterior mode runs the posterior estimator per subject", () => {
  const mathBank = [-0.5, 0, 0.5, 1, 1.5, 0.2].map((b, i) =>
    item(`m${i}`, { difficulty: b, discrimination: 1.1, guessing: 0.2, subjectId: "math", skillId: `m-${i % 3}` }),
  );
  const readingBank = [-1, -0.5, 0, 0.5, -0.2].map((b, i) =>
    item(`r${i}`, { difficulty: b, subjectId: "reading", skillId: `r-${i % 2}` }),
  );
  const mathAnswers = [true, true, false, true, false, true];
  const readingAnswers = [true, false, false, true, false];

  function mixedState(): BaselineState {
    let state = initBaseline();
    const order = [...mathBank.map((it, i) => [it, mathAnswers[i]] as const), ...readingBank.map((it, i) => [it, readingAnswers[i]] as const)];
    for (const [it, correct] of order) {
      state = recordResponse({ state, item: it, response: { itemId: it.id, correct: correct!, responseTimeMs: 1 } });
    }
    return state;
  }

  it("each subject's θ and SE are the posterior over THAT subject's responses only", () => {
    const bank = [...mathBank, ...readingBank];
    const state = mixedState();
    const estimates = estimateSubjects(state, bank, { mode: "posterior", keyOf: identity });
    for (const [subject, subjectBank] of [
      ["math", mathBank],
      ["reading", readingBank],
    ] as const) {
      const own = pairsFromAdministered(state.administered, subjectBank).pairs;
      const posterior = estimateAbility(own);
      const e = estimates[subject]!;
      expect(e.mode).toBe("posterior");
      expect(e.fallbackReason).toBeUndefined();
      expect(e.theta).toBe(posterior.theta);
      expect(e.standardError).toBe(posterior.se);
      expect(e.information).toBe(posterior.diagnostics.dataInformation);
      expect(e.estimatorVersion).toBe(ESTIMATOR_VERSION);
      // Not the SGD walk and not a copied global posterior.
      const sgd = estimateSubjects(state, bank, { mode: "sgd", keyOf: identity })[subject]!;
      expect(e.theta).not.toBe(sgd.theta);
    }
    expect(estimates.math!.theta).not.toBe(estimates.reading!.theta);
  });

  it("the compat shape serves the posterior value in posterior mode", () => {
    const bank = [...mathBank, ...readingBank];
    const state = mixedState();
    const posterior = estimateSubjects(state, bank, { mode: "posterior", keyOf: identity });
    expect(estimateSubjectThetas(state, bank, { mode: "posterior" })).toEqual({
      math: Math.round(posterior.math!.theta! * 10) / 10,
      reading: Math.round(posterior.reading!.theta! * 10) / 10,
    });
  });

  it("falls back to SGD — with the serving path's reason — when the posterior does not converge", () => {
    // Bounded ML (flat prior) on an all-correct pattern runs into the upper
    // bound: a bound-pinned value is never served.
    const bank = mathBank.slice(0, 5);
    const state = live(bank, [true, true, true, true, true]);
    const e = estimateSubjects(state, bank, {
      mode: "posterior",
      posterior: { method: "ML" },
      keyOf: identity,
    }).math!;
    expect(e.mode).toBe("sgd");
    expect(e.fallbackReason).toBe("posterior_not_converged");
    expect(e.estimatorVersion).toBe(SGD_ESTIMATOR_VERSION);
    expect(e.theta).toBe(state.theta);
  });
});

describe("subject isolation — no borrowing", () => {
  const reading = [-0.4, 0, 0.3, 0.8, -0.1].map((b, i) =>
    item(`read${i}`, { difficulty: b, guessing: 0.2, subjectId: "reading", skillId: `r${i % 2}` }),
  );
  const math = [1, 1.5, 2, 2.5, 3, 0.5].map((b, i) =>
    item(`math${i}`, { difficulty: b, guessing: 0.2, subjectId: "math", skillId: `m${i % 3}` }),
  );
  const readingAnswers = [true, false, true, false, false];

  it("math evidence never changes the reading estimate (SGD and posterior)", () => {
    const readingOnly = live(reading, readingAnswers);
    // Same reading answers interleaved with a strong math run.
    let mixed = initBaseline();
    for (let i = 0; i < math.length; i++) {
      mixed = recordResponse({ state: mixed, item: math[i]!, response: { itemId: math[i]!.id, correct: true, responseTimeMs: 1 } });
      if (i < reading.length) {
        mixed = recordResponse({
          state: mixed,
          item: reading[i]!,
          response: { itemId: reading[i]!.id, correct: readingAnswers[i]!, responseTimeMs: 1 },
        });
      }
    }
    const bank = [...reading, ...math];
    for (const mode of ["sgd", "posterior"] as const) {
      const alone = estimateSubjects(readingOnly, bank, { mode, keyOf: identity });
      const withMath = estimateSubjects(mixed, bank, { mode, keyOf: identity });
      expect(withMath.reading).toEqual(alone.reading);
      expect(withMath.math!.theta).not.toBe(withMath.reading!.theta);
    }
    // The global live θ DID move with the math answers — the subject did not.
    expect(mixed.theta).not.toBe(readingOnly.theta);
  });

  it("a subject with no evidence gets no value from the others", () => {
    const bank = [...math, item("w0", { subjectId: "writing" })];
    let state = live(math, [true, true, false, true, true, false]);
    state = recordSkip({ state, item: bank.at(-1)! });
    const writing = estimateSubjects(state, bank, { mode: "posterior", keyOf: identity }).writing!;
    expect(writing).toMatchObject({ basis: "prior_only", theta: null, standardError: null, independentCount: 0 });
  });
});

describe("too little evidence is a visible state, never a value", () => {
  it(`below ${SUBJECT_THETA_MIN_ITEMS} items: basis insufficient, θ null — reported, not omitted`, () => {
    const bank = [0, 0.5, 1].map((b, i) => item(`x${i}`, { difficulty: b, subjectId: "writing" }));
    const state = live(bank, [true, false, true]);
    for (const mode of ["sgd", "posterior"] as const) {
      const e = estimateSubjects(state, bank, { mode, keyOf: identity }).writing!;
      expect(e).toMatchObject({
        basis: "insufficient",
        mode,
        theta: null,
        standardError: null,
        information: null,
        independentCount: 3,
        converged: false,
        estimatorVersion: null,
        kernelVersion: ESTIMATION_KERNEL_VERSION,
      });
    }
    // The compat shape has no way to say "insufficient", so it omits it.
    expect(estimateSubjectThetas(state, bank)).toEqual({});
  });

  it("skips, barriers and unknown items never count as evidence", () => {
    const bank = [0, 0.2, 0.4, 0.6, 0.8].map((b, i) => item(`k${i}`, { difficulty: b, subjectId: "math" }));
    let state = live(bank.slice(0, 3), [true, false, true]);
    state = recordSkip({ state, item: bank[3]! });
    state = recordAccessBarrier({ state, item: bank[4]!, barrierKind: "device_failure" });
    state = { ...state, administered: [...state.administered, { itemId: "drifted", correct: true, responseTimeMs: 1 }] };
    const e = estimateSubjects(state, bank, { mode: "sgd", keyOf: identity }).math!;
    expect(e.independentCount).toBe(3);
    expect(e.basis).toBe("insufficient");
  });
});

describe("supported evidence is counted, never estimated", () => {
  it("supportedCount per subject; θ identical with or without the ledger", () => {
    const bank = [0, 0.5, 1, 1.5, 2].map((b, i) => item(`s${i}`, { difficulty: b, subjectId: "math" }));
    const state = live(bank, [true, false, false, true, false]);
    const supported: SupportedRetestRecord[] = [
      { itemId: "s1", correctWithSupport: true, promptType: "hint" },
      { itemId: "s2", correctWithSupport: true, promptType: "worked_example" },
    ];
    const without = estimateSubjects(state, bank, { mode: "sgd", keyOf: identity }).math!;
    const withLedger = estimateSubjects(state, bank, { mode: "sgd", keyOf: identity, supported }).math!;
    expect(without.supportedCount).toBe(0);
    expect(withLedger.supportedCount).toBe(2);
    expect(withLedger.theta).toBe(without.theta);
    expect(withLedger.independentCount).toBe(5);
  });
});

describe("estimate diagnostics", () => {
  it("all-correct: ceiling-bound and not converged (the walk just stopped)", () => {
    const bank = [0, 0.1, 0.2, 0.3].map((b, i) => item(`c${i}`, { difficulty: b, subjectId: "math" }));
    const e = estimateSubjects(live(bank, [true, true, true, true]), bank, { mode: "sgd", keyOf: identity }).math!;
    expect(e).toMatchObject({ basis: "estimated", ceilingBound: true, floorBound: false, converged: false });
  });

  it("all-incorrect: floor-bound", () => {
    const bank = [0, 0.1, 0.2, 0.3].map((b, i) => item(`f${i}`, { difficulty: b, subjectId: "math" }));
    const e = estimateSubjects(live(bank, [false, false, false, false]), bank, { mode: "sgd", keyOf: identity }).math!;
    expect(e).toMatchObject({ floorBound: true, ceilingBound: false, converged: false });
  });

  it("a mixed pattern inside the administered difficulty range is neither bound and converged", () => {
    const bank = [-1, -0.5, 0, 0.5, 1].map((b, i) => item(`n${i}`, { difficulty: b, subjectId: "math", skillId: `k${i % 2}` }));
    const e = estimateSubjects(live(bank, [true, true, false, true, false]), bank, { mode: "sgd", keyOf: identity }).math!;
    expect(e).toMatchObject({ floorBound: false, ceilingBound: false, converged: true, distinctSkills: 2 });
    expect(e.standardError).toBe(1 / Math.sqrt(e.information!));
  });

});

describe("bound flags describe the evidence, not a seed-shrunk θ (contract §5.5)", () => {
  /** assessment-svc MAX_ABS_DIFFICULTY — the serving clamp every v2 b passes through. */
  const SERVING_CLAMP = 3;
  const v2Item = (id: string, b: number, skill: string) =>
    item(id, { difficulty: b, discrimination: 1.2, guessing: 0.2, subjectId: "math", skillId: skill });

  it("5 of 6 correct on serving-clamped b=3 items is never floor-bound (either mode)", () => {
    const bank = [0, 1, 2, 3, 4, 5].map((i) => v2Item(`top${i}`, 3, `t${i % 3}`));
    const state = live(bank, [true, true, true, false, true, true]);
    for (const mode of ["sgd", "posterior"] as const) {
      for (const servingDifficultyClamp of [undefined, SERVING_CLAMP]) {
        const e = estimateSubjects(state, bank, { mode, keyOf: identity, servingDifficultyClamp }).math!;
        // θ lags far below b=3 (seed 0 / N(0,1) prior) — that is imprecision, not a floor.
        expect(e.theta!).toBeLessThan(3);
        expect(e).toMatchObject({ floorBound: false, ceilingBound: false });
      }
    }
  });

  it("50% on on-level Grade-7 items (b 1.1–2.2) is neither floor- nor ceiling-bound", () => {
    const bank = [1.1, 1.65, 2.2, 1.1, 1.65, 2.2].map((b, i) => v2Item(`g7-${i}`, b, `g${i % 3}`));
    const state = live(bank, [true, false, true, false, true, false]);
    for (const mode of ["sgd", "posterior"] as const) {
      const e = estimateSubjects(state, bank, { mode, keyOf: identity, servingDifficultyClamp: SERVING_CLAMP }).math!;
      expect(e.theta!).toBeLessThan(1.1); // below every administered b …
      expect(e).toMatchObject({ floorBound: false, ceilingBound: false, converged: true }); // … yet not bound
    }
  });

  it("all-incorrect at the easiest servable items is floor-bound only; all-correct at the hardest ceiling-bound only", () => {
    const easy = [0, 1, 2, 3, 4, 5].map((i) => v2Item(`lo${i}`, -3, `l${i % 2}`));
    const hard = [0, 1, 2, 3, 4, 5].map((i) => v2Item(`hi${i}`, 3, `h${i % 2}`));
    for (const mode of ["sgd", "posterior"] as const) {
      const opts = { mode, keyOf: identity, servingDifficultyClamp: SERVING_CLAMP };
      const low = estimateSubjects(live(easy, easy.map(() => false)), easy, opts).math!;
      expect(low).toMatchObject({ floorBound: true, ceilingBound: false });
      const high = estimateSubjects(live(hard, hard.map(() => true)), hard, opts).math!;
      expect(high).toMatchObject({ floorBound: false, ceilingBound: true });
    }
  });

  it("an estimate at or beyond the serving clamp is bound on that side — only when the clamp is known", () => {
    const top = [0, 1, 2, 3].map((i) => v2Item(`c${i}`, 3, `c${i % 2}`));
    const answers = [true, false, true, true];
    const high = live(top, answers, 3.5);
    const seeded = { mode: "sgd" as const, keyOf: identity, priorTheta: 3.5 };
    const atClamp = estimateSubjects(high, top, { ...seeded, servingDifficultyClamp: SERVING_CLAMP }).math!;
    expect(atClamp.theta!).toBeGreaterThanOrEqual(SERVING_CLAMP);
    expect(atClamp).toMatchObject({ ceilingBound: true, floorBound: false });
    expect(estimateSubjects(high, top, seeded).math!).toMatchObject({ ceilingBound: false, floorBound: false });

    const bottom = [0, 1, 2, 3].map((i) => v2Item(`f${i}`, -3, `f${i % 2}`));
    const low = live(bottom, [false, true, false, false], -3.5);
    const floorEst = estimateSubjects(low, bottom, {
      mode: "sgd",
      keyOf: identity,
      priorTheta: -3.5,
      servingDifficultyClamp: SERVING_CLAMP,
    }).math!;
    expect(floorEst.theta!).toBeLessThanOrEqual(-SERVING_CLAMP);
    expect(floorEst).toMatchObject({ floorBound: true, ceilingBound: false });
  });

  it("a posterior that ran into its own bound marks that side (and falls back to SGD) — even on a mixed pattern", () => {
    // Bounded ML over [−1, 1]: the mixed pattern's likelihood peaks outside
    // the bounds, so the posterior pins to one — that side is not measured.
    const posterior = { method: "ML" as const, bounds: { lo: -1, hi: 1 } };
    const hard = [0, 1, 2, 3, 4].map((i) => v2Item(`mlh${i}`, 2, `m${i % 2}`));
    const high = estimateSubjects(live(hard, [true, true, true, false, true]), hard, { mode: "posterior", posterior, keyOf: identity }).math!;
    expect(high).toMatchObject({ mode: "sgd", fallbackReason: "posterior_not_converged", ceilingBound: true, floorBound: false });
    const easy = [0, 1, 2, 3, 4].map((i) => v2Item(`mle${i}`, -2, `m${i % 2}`));
    const low = estimateSubjects(live(easy, [false, false, true, false, false]), easy, { mode: "posterior", posterior, keyOf: identity }).math!;
    expect(low).toMatchObject({ mode: "sgd", fallbackReason: "posterior_not_converged", floorBound: true, ceilingBound: false });
  });

  it("across seeded random patterns, a bound is exactly an all-correct / all-incorrect pattern (clamp not reached)", () => {
    const rng = makeRng(7);
    let floors = 0;
    for (let run = 0; run < 300; run++) {
      const bank = Array.from({ length: 6 }, (_, k) =>
        v2Item(`r${run}-${k}`, Math.round((rng() * 4 - 2) * 100) / 100, `s${k % 3}`),
      );
      const answers = bank.map(() => rng() < 0.6);
      const state = live(bank, answers);
      for (const mode of ["sgd", "posterior"] as const) {
        const e = estimateSubjects(state, bank, { mode, keyOf: identity, servingDifficultyClamp: SERVING_CLAMP }).math!;
        expect(e.floorBound).toBe(!answers.some(Boolean));
        expect(e.ceilingBound).toBe(answers.every(Boolean));
        if (e.floorBound) floors += 1;
      }
    }
    // The old "θ below the easiest administered item" rule flagged most of these.
    expect(floors).toBeLessThan(10);
  });

  it("refuses a non-positive or non-finite serving clamp instead of silently skipping the check", () => {
    const bank = [v2Item("x", 0, "x")];
    const state = live(bank, [true]);
    for (const bad of [0, -3, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => estimateSubjects(state, bank, { mode: "sgd", keyOf: identity, servingDifficultyClamp: bad })).toThrow(
        /servingDifficultyClamp/,
      );
    }
  });
});

describe("zero independent evidence is never an estimate, whatever minItems says", () => {
  it("minItems 0: a skipped-only subject stays prior_only with θ null, and the compat shape omits it", () => {
    const bank = [item("w", { subjectId: "writing" }), ...[0, 0.2, 0.4, 0.6].map((b, i) => item(`mm${i}`, { difficulty: b, subjectId: "math" }))];
    let state = initBaseline();
    state = recordSkip({ state, item: bank[0]! });
    bank.slice(1).forEach((it, i) => {
      state = recordResponse({ state, item: it, response: { itemId: it.id, correct: i % 2 === 0, responseTimeMs: 1 } });
    });
    for (const mode of ["sgd", "posterior"] as const) {
      const writing = estimateSubjects(state, bank, { mode, keyOf: identity, minItems: 0 }).writing!;
      expect(writing).toMatchObject({ basis: "prior_only", theta: null, standardError: null, information: null, estimatorVersion: null });
    }
    expect(estimateSubjectThetas(state, bank, { minItems: 0 })).toEqual({ math: expect.any(Number) });
  });
});

describe("legacySubjectThetas2pl — the frozen pre-kernel value, shadow only (contract §5.1)", () => {
  it("still ignores guessing: the review probe gives 0.5 for c = 0 and c = 0.25 alike", () => {
    const answers = [true, false, true, false, true, false];
    for (const guessing of [0, 0.25]) {
      const bank = answers.map((_, i) => item(`lp${i}`, { difficulty: 1, discrimination: 1.2, guessing, subjectId: "math" }));
      expect(legacySubjectThetas2pl(live(bank, answers), bank)).toEqual({ math: 0.5 });
    }
  });

  it("reproduces the pre-kernel estimateSubjectThetas exactly (golden captured from the base commit)", () => {
    // Mixed subjects (raw keys kept), mixed a / c, periodic skips. Values
    // captured by running fbaf87393's estimateSubjectThetas on this input.
    const rng = makeRng(20260925);
    const subjects = ["math", "reading", "writing", "Mathematics"];
    const bank = Array.from({ length: 18 }, (_, k) => ({
      id: `g${k}`,
      skillId: `sk${k % 5}`,
      subjectId: subjects[Math.floor(rng() * subjects.length)]!,
      difficulty: Math.round((rng() * 6 - 3) * 1000) / 1000,
      modalities: ["visual" as const],
      lightReading: true,
      ...(k % 3 === 0 ? {} : { discrimination: Math.round((0.5 + rng() * 1.5) * 1000) / 1000 }),
      ...(k % 4 === 0 ? {} : { guessing: [0, 0.2, 0.25, 0.3][k % 4] }),
    }));
    const administered = bank.map((it, k) => ({
      itemId: it.id,
      correct: rng() < 0.55,
      responseTimeMs: 1,
      ...(k % 7 === 6 ? { skipped: true } : {}),
    }));
    expect(legacySubjectThetas2pl({ administered }, bank)).toEqual({ reading: -0.5, math: 0.7 });
    // The served (kernel, guessing-aware) value moved — the comparison the shadow exists for.
    expect(estimateSubjectThetas({ administered }, bank)).toEqual({ reading: -0.6, math: 0.6 });
  });
});

describe("keying and seeding", () => {
  it("groups by the caller's canonical key; the compat shape keeps raw bank keys", () => {
    const bank = [
      ...[0, 0.5].map((b, i) => item(`e${i}`, { difficulty: b, subjectId: "ela" })),
      ...[0.2, 0.7].map((b, i) => item(`rd${i}`, { difficulty: b, subjectId: "reading" })),
    ];
    const state = live(bank, [true, false, true, false]);
    const canonical = (s: string) => (s === "ela" ? "reading" : s);
    const merged = estimateSubjects(state, bank, { mode: "sgd", keyOf: canonical });
    expect(Object.keys(merged)).toEqual(["reading"]);
    expect(merged.reading!.independentCount).toBe(4);
    expect(estimateSubjectThetas(state, bank, { minItems: 2 })).toEqual({
      ela: expect.any(Number),
      reading: expect.any(Number),
    });
  });

  it("items the keyOf rejects carry no subject evidence", () => {
    const bank = [0, 0.5, 1, 1.5].map((b, i) => item(`z${i}`, { difficulty: b, subjectId: "science" }));
    const state = live(bank, [true, false, true, false]);
    expect(estimateSubjects(state, bank, { mode: "sgd", keyOf: (s) => (s === "science" ? null : s) })).toEqual({});
  });

  it("priorTheta seeds each subject's SGD walk (default 0, unchanged)", () => {
    const bank = [1.65, 1.65, 1.1, 2.2].map((b, i) => item(`sd${i}`, { difficulty: b, subjectId: "math", guessing: 0.2 }));
    const answers = [true, false, true, true];
    const seeded = live(bank, answers, 1.65);
    const e = estimateSubjects(seeded, bank, { mode: "sgd", keyOf: identity, priorTheta: 1.65 }).math!;
    expect(e.theta).toBe(seeded.theta);
    const unseeded = estimateSubjects(seeded, bank, { mode: "sgd", keyOf: identity }).math!;
    expect(unseeded.theta).toBe(live(bank, answers).theta);
  });

  it("is deterministic", () => {
    const bank = [0, 0.5, 1, 1.5, 2].map((b, i) => item(`d${i}`, { difficulty: b, subjectId: "math", guessing: 0.2 }));
    const state = live(bank, [true, false, true, true, false]);
    for (const mode of ["sgd", "posterior"] as const) {
      expect(estimateSubjects(state, bank, { mode, keyOf: identity })).toEqual(
        estimateSubjects(state, bank, { mode, keyOf: identity }),
      );
    }
  });
});
