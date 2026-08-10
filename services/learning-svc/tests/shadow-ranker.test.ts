/**
 * GL-A7-5 — shadow-first learned ranker.
 *
 * The deterministic sequencer remains the production floor: these tests pin
 * that the shadow NEVER changes a decision, that it abstains rather than
 * inventing a ranking from no signal, that an unmeasured skill is not scored
 * as if measured, that access barriers deprioritize (never a wrong-answer
 * signal), and that agreement with production is recorded honestly.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  RANKER_VERSION,
  rankInShadow,
  shadowEvaluationSummary,
  type RankableCandidate,
} from "../src/services/shadow-ranker.js";

function cand(skillId: string, over: Partial<RankableCandidate> = {}): RankableCandidate {
  return {
    skillId,
    gradeBand: "3",
    eligible: true,
    viaFallback: false,
    reasonCodes: ["in-window"],
    ...over,
  };
}

describe("rankInShadow", () => {
  it("abstains with no eligible candidates", () => {
    const result = rankInShadow([cand("a", { eligible: false })], "a");
    assert.equal(result.shadowSelected, null);
    assert.equal(result.agreesWithProduction, null);
    assert.equal(result.abstainReason, "no-eligible-candidates");
  });

  it("abstains rather than inventing a ranking from no signal", () => {
    // Every component is zero: ranking here would be an arbitrary tiebreak
    // dressed up as a recommendation.
    const result = rankInShadow([cand("a"), cand("b")], "a");
    assert.equal(result.shadowSelected, null);
    assert.equal(result.abstainReason, "no-usable-features");
    assert.equal(result.agreesWithProduction, null);
  });

  it("does not score an unmeasured skill as if it were measured", () => {
    const result = rankInShadow([cand("measured"), cand("unmeasured")], "measured", {
      masteryBySkill: new Map([["measured", 0.5]]),
    });
    const unmeasured = result.scores.find((s) => s.skillId === "unmeasured")!;
    assert.equal(unmeasured.components.informativeness, 0);
    // The measured, maximally-informative skill outranks it.
    assert.equal(result.shadowSelected, "measured");
  });

  it("prefers the most informative skill (mastery nearest 0.5)", () => {
    const result = rankInShadow([cand("known"), cand("edge"), cand("mid")], "known", {
      masteryBySkill: new Map([
        ["known", 0.97],
        ["edge", 0.05],
        ["mid", 0.5],
      ]),
    });
    assert.equal(result.shadowSelected, "mid");
  });

  it("penalizes recency", () => {
    const features = {
      masteryBySkill: new Map([
        ["a", 0.5],
        ["b", 0.5],
      ]),
      recentSkillIds: new Set(["a"]),
    };
    const result = rankInShadow([cand("a"), cand("b")], "a", features);
    assert.equal(result.shadowSelected, "b");
  });

  it("deprioritizes barrier-heavy skills — never treats a barrier as ability", () => {
    const result = rankInShadow([cand("blocked"), cand("clear")], "blocked", {
      masteryBySkill: new Map([
        ["blocked", 0.5],
        ["clear", 0.5],
      ]),
      barrierCountBySkill: new Map([["blocked", 3]]),
    });
    assert.equal(result.shadowSelected, "clear");
    const blocked = result.scores.find((s) => s.skillId === "blocked")!;
    assert.ok((blocked.components.barriers) < (0));
  });

  it("penalizes fallback eligibility relative to in-window", () => {
    const result = rankInShadow(
      [cand("fallback", { viaFallback: true }), cand("inwindow")],
      "fallback",
      { masteryBySkill: new Map([["fallback", 0.5], ["inwindow", 0.5]]) },
    );
    assert.equal(result.shadowSelected, "inwindow");
  });

  it("records agreement and disagreement honestly", () => {
    const features = { masteryBySkill: new Map([["a", 0.5], ["b", 0.1]]) };
    assert.equal(rankInShadow([cand("a"), cand("b")], "a", features).agreesWithProduction, true);
    assert.equal(rankInShadow([cand("a"), cand("b")], "b", features).agreesWithProduction, false);
  });

  it("is deterministic — same input, same ranking", () => {
    const features = { masteryBySkill: new Map([["a", 0.5], ["b", 0.5], ["c", 0.5]]) };
    const first = rankInShadow([cand("c"), cand("a"), cand("b")], "a", features);
    const second = rankInShadow([cand("b"), cand("c"), cand("a")], "a", features);
    assert.deepEqual(first.scores.map((s) => s.skillId), second.scores.map((s) => s.skillId));
  });

  it("every score is explainable by its components", () => {
    const result = rankInShadow([cand("a")], "a", {
      masteryBySkill: new Map([["a", 0.5]]),
    });
    const score = result.scores[0]!;
    const summed = Object.values(score.components).reduce((s, v) => s + v, 0);
    assert.ok(Math.abs((score.score) - (summed)) < 1e-4);
  });
});

describe("shadowEvaluationSummary", () => {
  it("is PII-free and carries the ranker version", () => {
    const result = rankInShadow([cand("a"), cand("b")], "a", {
      masteryBySkill: new Map([["a", 0.5], ["b", 0.2]]),
    });
    const summary = shadowEvaluationSummary(result);
    assert.equal(summary.rankerVersion, RANKER_VERSION);
    assert.equal(summary.agreesWithProduction, true);
    // Skill ids and scores only — no learner identifiers anywhere.
    const serialized = JSON.stringify(summary);
    assert.ok(!(/learner/i).test(serialized));
    assert.ok((summary.topScores.length) <= (5));
  });

  it("declares the version as a HEURISTIC, not a trained model", () => {
    // Nothing here is trained yet; the version string must not claim to be.
    assert.ok((RANKER_VERSION).includes("heuristic"));
  });
});
