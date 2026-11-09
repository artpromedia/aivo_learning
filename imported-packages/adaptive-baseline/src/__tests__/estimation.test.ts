/**
 * GL-A5-3 remainder — measurement-grade posterior estimation (EAP/MAP/ML).
 *
 * The live engine's per-response SGD walk stays the SERVING estimator; this
 * suite proves the posterior estimator that shadows it is honest where the
 * SGD walk is weak: short tests, guessing at the low end, sparse banks,
 * all-correct/all-wrong patterns, and zero-evidence sessions. Every test is
 * deterministic — the simulations use a seeded LCG, never Math.random.
 */
import { describe, expect, it } from "vitest";
import {
  DEFAULT_ESTIMATOR_CONFIG,
  ESTIMATOR_VERSION,
  SGD_ESTIMATOR_VERSION,
  estimateAbility,
  estimateFromState,
  initBaseline,
  itemProbability,
  pairsFromAdministered,
  recordResponse,
  shadowCompare,
  type BaselineItem,
  type BaselineState,
  type ItemResponse,
  type ScoredPair,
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

function response(itemId: string, correct: boolean, over: Partial<ItemResponse> = {}): ItemResponse {
  return { itemId, correct, responseTimeMs: 4000, ...over };
}

/** Deterministic LCG (Numerical Recipes constants) — NO Math.random. */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** A spread bank: difficulties across [-3, 3], optionally guessable. */
function spreadBank(n: number, over: Partial<BaselineItem> = {}): BaselineItem[] {
  return Array.from({ length: n }, (_, k) =>
    item(`b${k}`, { difficulty: -3 + (6 * k) / (n - 1), ...over }),
  );
}

/** Simulate scored pairs under a TRUE θ with a seeded generator. */
function simulatePairs(trueTheta: number, bank: BaselineItem[], seed: number): ScoredPair[] {
  const rng = makeRng(seed);
  return bank.map((it) => ({ item: it, correct: rng() < itemProbability(trueTheta, it) }));
}

describe("simulation recovery (EAP)", () => {
  it("recovers a range of true abilities from 40-item simulated sessions", () => {
    for (const [trueTheta, seed] of [
      [-2, 11],
      [-0.5, 22],
      [0, 33],
      [1, 44],
      [2, 55],
    ] as const) {
      const est = estimateAbility(simulatePairs(trueTheta, spreadBank(40), seed));
      expect(est.basis).toBe("estimated");
      expect(est.converged).toBe(true);
      // Recovery within ~half a logit (sampling noise at 40 items runs
      // right up to 2·SE ≈ 0.6), and honestly covered by ±2·SE.
      expect(Math.abs(est.theta - trueTheta)).toBeLessThan(0.6);
      expect(Math.abs(est.theta - trueTheta)).toBeLessThanOrEqual(2 * est.se + 0.25);
      expect(est.se).toBeGreaterThan(0);
      expect(est.se).toBeLessThan(0.6);
    }
  });

  it("more evidence tightens the standard error", () => {
    const short = estimateAbility(simulatePairs(0.5, spreadBank(8), 7));
    const long = estimateAbility(simulatePairs(0.5, spreadBank(48), 7));
    expect(long.se).toBeLessThan(short.se);
    expect(long.diagnostics.dataInformation).toBeGreaterThan(short.diagnostics.dataInformation);
  });
});

describe("low-ability guessing (3-PL honesty)", () => {
  it("does not credit lucky guesses on hard guessable items as ability", () => {
    // A low learner facing HARD items with a real guessing floor: simulate
    // at θ = −2 where nearly every "correct" is a guess.
    const hardGuessable = Array.from({ length: 20 }, (_, k) =>
      item(`g${k}`, { difficulty: 2.5, guessing: 0.25 }),
    );
    const pairs = simulatePairs(-2, hardGuessable, 99);
    const withC = estimateAbility(pairs);
    // Strip the c-parameter (the pre-GL-A5-3 world): same answers now read
    // as real ability and the estimate jumps.
    const stripped = pairs.map(({ item: it, correct }) => ({
      item: { ...it, guessing: undefined },
      correct,
    }));
    const withoutC = estimateAbility(stripped);
    expect(withC.theta).toBeLessThan(withoutC.theta);
    // The 3-PL estimate stays in the low-ability region.
    expect(withC.theta).toBeLessThan(0);
  });

  it("reports guessable hard items as low-information evidence, not precision", () => {
    const guessable = estimateAbility(
      Array.from({ length: 10 }, (_, k) => ({
        item: item(`q${k}`, { difficulty: 2.5, guessing: 0.3 }),
        correct: k % 3 === 0,
      })),
    );
    const clean = estimateAbility(
      Array.from({ length: 10 }, (_, k) => ({
        item: item(`q${k}`, { difficulty: 0 }),
        correct: k % 2 === 0,
      })),
    );
    expect(guessable.se).toBeGreaterThan(clean.se);
  });
});

describe("sparse-bank behavior", () => {
  it("two items produce a wide, prior-pulled, still-converged estimate", () => {
    const est = estimateAbility([
      { item: item("s1", { difficulty: 1 }), correct: true },
      { item: item("s2", { difficulty: 1.5 }), correct: true },
    ]);
    expect(est.basis).toBe("estimated");
    expect(est.converged).toBe(true);
    // Two correct answers on hard items would send raw ML to the tails; the
    // prior keeps a two-item estimate honest and the SE says how little we
    // know. (Prior mean 0, so the estimate sits well below the raw signal.)
    expect(est.theta).toBeGreaterThan(0);
    expect(est.theta).toBeLessThan(1.6);
    expect(est.se).toBeGreaterThan(0.5);
  });

  it("an all-correct pattern never fabricates precision: ML hits the bound and says so", () => {
    const pairs = Array.from({ length: 6 }, (_, k) => ({
      item: item(`a${k}`, { difficulty: -1 + 0.3 * k }),
      correct: true,
    }));
    const ml = estimateAbility(pairs, { method: "ML" });
    expect(ml.diagnostics.hitBound).toBe(true);
    expect(ml.converged).toBe(false);
    expect(ml.theta).toBeLessThanOrEqual(DEFAULT_ESTIMATOR_CONFIG.bounds.hi);
    // EAP on the same pattern stays interior and converged — the prior is
    // doing exactly the stabilizing work short tests need.
    const eap = estimateAbility(pairs);
    expect(eap.converged).toBe(true);
    expect(eap.theta).toBeLessThan(DEFAULT_ESTIMATOR_CONFIG.bounds.hi - 0.5);
    expect(eap.diagnostics.boundaryMass).toBeLessThan(0.5);
  });

  it("every method's estimate lives inside the configured bounds, always", () => {
    const extreme = Array.from({ length: 30 }, (_, k) => ({
      item: item(`x${k}`, { difficulty: -2 + 0.1 * k }),
      correct: true,
    }));
    for (const method of ["EAP", "MAP", "ML"] as const) {
      const est = estimateAbility(extreme, { method });
      expect(est.theta).toBeGreaterThanOrEqual(DEFAULT_ESTIMATOR_CONFIG.bounds.lo);
      expect(est.theta).toBeLessThanOrEqual(DEFAULT_ESTIMATOR_CONFIG.bounds.hi);
    }
  });
});

describe("zero-evidence honesty (prior-only)", () => {
  it("no responses returns the prior labeled prior-only, never a fabricated ability", () => {
    const est = estimateAbility([]);
    expect(est.basis).toBe("prior-only");
    expect(est.converged).toBe(false);
    expect(est.theta).toBe(DEFAULT_ESTIMATOR_CONFIG.prior.mean);
    expect(est.se).toBe(DEFAULT_ESTIMATOR_CONFIG.prior.sd);
    expect(est.diagnostics.usedResponses).toBe(0);
    expect(est.diagnostics.dataInformation).toBe(0);
  });

  it("a session of only skips/barriers is prior-only with the exclusions counted", () => {
    const bank = [item("k1"), item("k2"), item("k3")];
    const state: Pick<BaselineState, "administered"> = {
      administered: [
        response("k1", false, { skipped: true }),
        response("k2", false, { skipped: true, accessBarrier: true, barrierKind: "aac_latency" }),
        response("k3", false, { skipped: true }),
      ],
    };
    const est = estimateFromState(state, bank);
    expect(est.basis).toBe("prior-only");
    expect(est.diagnostics.excludedNeutral).toBe(3);
    expect(est.diagnostics.usedResponses).toBe(0);
  });

  it("ML with no data reports the flat-prior center and uniform spread", () => {
    const est = estimateAbility([], { method: "ML" });
    const { lo, hi } = DEFAULT_ESTIMATOR_CONFIG.bounds;
    expect(est.theta).toBe((lo + hi) / 2);
    expect(est.se).toBeCloseTo((hi - lo) / Math.sqrt(12), 10);
    expect(est.basis).toBe("prior-only");
  });
});

describe("measurement neutrality (skips, barriers, unknown items)", () => {
  const bank = spreadBank(12);
  const scored: ItemResponse[] = [
    response("b2", true),
    response("b5", false),
    response("b7", true),
    response("b9", false),
  ];

  it("adding skips and barrier records changes NOTHING about the estimate", () => {
    const clean = estimateFromState({ administered: scored }, bank);
    const noisy = estimateFromState(
      {
        administered: [
          ...scored,
          response("b0", false, { skipped: true }),
          response("b1", true, { skipped: true, accessBarrier: true }),
        ],
      },
      bank,
    );
    expect(noisy.theta).toBe(clean.theta);
    expect(noisy.se).toBe(clean.se);
    expect(noisy.diagnostics.excludedNeutral).toBe(2);
    expect(noisy.diagnostics.usedResponses).toBe(4);
  });

  it("an unknown item id is excluded AND counted — never guessed at", () => {
    const { pairs, excludedUnknownItem } = pairsFromAdministered(
      [...scored, response("not-in-bank", true)],
      bank,
    );
    expect(pairs).toHaveLength(4);
    expect(excludedUnknownItem).toBe(1);
    const est = estimateFromState(
      { administered: [...scored, response("not-in-bank", true)] },
      bank,
    );
    expect(est.theta).toBe(estimateFromState({ administered: scored }, bank).theta);
    expect(est.diagnostics.excludedUnknownItem).toBe(1);
  });
});

describe("deterministic replay", () => {
  it("identical inputs produce byte-identical estimates on every run", () => {
    const pairs = simulatePairs(0.7, spreadBank(25), 1234);
    const a = estimateAbility(pairs);
    const b = estimateAbility(pairs);
    const c = estimateAbility(pairs.map((p) => ({ ...p })));
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(a)).toBe(JSON.stringify(c));
  });

  it("stamps the exact estimator version and config on every estimate", () => {
    const est = estimateAbility(simulatePairs(0, spreadBank(10), 5), { method: "MAP" });
    expect(est.version).toBe(ESTIMATOR_VERSION);
    expect(est.method).toBe("MAP");
    expect(est.config.quadraturePoints).toBe(DEFAULT_ESTIMATOR_CONFIG.quadraturePoints);
  });
});

describe("method agreement", () => {
  it("MAP and EAP agree closely on a well-behaved response set", () => {
    const pairs = simulatePairs(0.3, spreadBank(36), 77);
    const eap = estimateAbility(pairs, { method: "EAP" });
    const map = estimateAbility(pairs, { method: "MAP" });
    expect(Math.abs(eap.theta - map.theta)).toBeLessThan(0.2);
  });
});

describe("config validation", () => {
  it("rejects impossible configurations instead of estimating with them", () => {
    const pairs = [{ item: item("v1"), correct: true }];
    expect(() => estimateAbility(pairs, { prior: { mean: 0, sd: 0 } })).toThrow(/prior\.sd/);
    expect(() => estimateAbility(pairs, { bounds: { lo: 2, hi: -2 } })).toThrow(/bounds/);
    expect(() => estimateAbility(pairs, { quadraturePoints: 4 })).toThrow(/quadraturePoints/);
  });
});

describe("shadow comparison against the live SGD engine", () => {
  /** Drive a REAL engine session over simulated answers, then shadow it. */
  function liveSession(trueTheta: number, bank: BaselineItem[], seed: number): BaselineState {
    const rng = makeRng(seed);
    let state = initBaseline();
    for (const it of bank) {
      const correct = rng() < itemProbability(trueTheta, it);
      state = recordResponse({ state, item: it, response: response(it.id, correct) });
    }
    return state;
  }

  it("produces a full two-estimator record over the SAME evidence", () => {
    const bank = spreadBank(30);
    const state = liveSession(0.8, bank, 314);
    const shadow = shadowCompare(state, bank);
    expect(shadow.sgd.version).toBe(SGD_ESTIMATOR_VERSION);
    expect(shadow.posterior.version).toBe(ESTIMATOR_VERSION);
    expect(shadow.sgd.theta).toBe(state.theta);
    expect(shadow.absDifference).toBeCloseTo(Math.abs(state.theta - shadow.posterior.theta), 12);
    expect(shadow.sgd.seApprox).toBeGreaterThan(0);
    // On a healthy 30-item run the two estimators tell the same story.
    expect(shadow.absDifference).toBeLessThan(1);
  });

  it("serves nothing and mutates nothing — the live state is untouched", () => {
    const bank = spreadBank(15);
    const state = liveSession(-0.5, bank, 271);
    const before = JSON.stringify({ theta: state.theta, infoSum: state.infoSum, n: state.administered.length });
    shadowCompare(state, bank);
    const after = JSON.stringify({ theta: state.theta, infoSum: state.infoSum, n: state.administered.length });
    expect(after).toBe(before);
  });

  it("flags disagreement honestly when the walk and the posterior diverge", () => {
    // A pathological tiny session: one hard correct answer leaves SGD near
    // the prior while the posterior barely moves either — but the record
    // must carry whatever the difference IS, plus the coverage verdict.
    const bank = [item("h1", { difficulty: 3 })];
    let state = initBaseline();
    state = recordResponse({ state, item: bank[0], response: response("h1", true) });
    const shadow = shadowCompare(state, bank);
    expect(typeof shadow.sgdWithinTwoSe).toBe("boolean");
    expect(shadow.sgdWithinTwoSe).toBe(
      shadow.absDifference <= 2 * shadow.posterior.se,
    );
  });
});
