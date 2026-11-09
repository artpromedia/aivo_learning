import { describe, expect, it } from "vitest";

import {
  checkpointFromLearnerSkillState,
  checkpointHasIndependentEstimate,
  learnerSkillStateFromCheckpoint,
  learnerSkillStateFromMasteryWire,
} from "./codecs.js";
import { learnerSkillStateSchema } from "./schema.js";
import { learnerSkillStateFixture } from "./fixtures.js";

describe("mastery-svc wire codec (GL-A6-1)", () => {
  it("decodes the live wire shape into a schema-valid canonical state", () => {
    const state = learnerSkillStateFromMasteryWire({
      learnerId: "lrn_1",
      skillId: "ccss.math.4.nf.a.1",
      wire: { p: 0.7, theta: 0.85, trend: "rising", n_obs: 12, subject: "math", recent_p: [0.6, 0.7] },
      tenantId: "ten_1",
      computedAt: "2026-07-14T09:00:00Z",
    });
    expect(state).not.toBeNull();
    const parsed = learnerSkillStateSchema.safeParse(state);
    expect(parsed.success, JSON.stringify(parsed)).toBe(true);
    expect(state!.trend).toBe("rising");
  });

  it("canonicalizes legacy subjects and refuses unknown ones", () => {
    const ela = learnerSkillStateFromMasteryWire({
      learnerId: "l", skillId: "s",
      wire: { p: 0.5, theta: 0, trend: "stable", n_obs: 1, subject: "ela" },
      computedAt: "2026-07-14T09:00:00Z",
    });
    expect(ela!.subjectId).toBe("reading");
    const unknown = learnerSkillStateFromMasteryWire({
      learnerId: "l", skillId: "s",
      wire: { p: 0.5, theta: 0, trend: "stable", n_obs: 1, subject: "basket-weaving" },
      computedAt: "2026-07-14T09:00:00Z",
    });
    expect(unknown).toBeNull();
  });

  it("never invents an unknown trend", () => {
    const state = learnerSkillStateFromMasteryWire({
      learnerId: "l", skillId: "s",
      wire: { p: 0.5, theta: 0, trend: "sideways", n_obs: 1, subject: "math" },
      computedAt: "2026-07-14T09:00:00Z",
    });
    expect(state!.trend).toBe("unknown");
  });
});

describe("checkpoint compact codec (GL-A6-1)", () => {
  it("round-trips the channel tallies and barrier count", () => {
    const compact = checkpointFromLearnerSkillState(learnerSkillStateFixture);
    expect(compact).toEqual({
      p: learnerSkillStateFixture.pMastery,
      n: learnerSkillStateFixture.nObs,
      independent: learnerSkillStateFixture.independentObs,
      supported: learnerSkillStateFixture.supportedObs,
      trend: learnerSkillStateFixture.trend,
      barrier: learnerSkillStateFixture.accessBarrierCount,
      uncertainty: learnerSkillStateFixture.uncertainty,
    });
    const back = learnerSkillStateFromCheckpoint({
      learnerId: learnerSkillStateFixture.learnerId,
      subjectId: learnerSkillStateFixture.subjectId,
      skillId: learnerSkillStateFixture.skillId,
      compact,
      observedStateVersion: 42,
      computedAt: learnerSkillStateFixture.computedAt,
    });
    expect(learnerSkillStateSchema.safeParse(back).success).toBe(true);
    expect(back.pMastery).toBe(learnerSkillStateFixture.pMastery);
    expect(back.independentObs).toBe(learnerSkillStateFixture.independentObs);
    expect(back.accessBarrierCount).toBe(learnerSkillStateFixture.accessBarrierCount);
    expect(back.observedStateVersion).toBe(42);
  });
});

describe("checkpoint compact codec — no independent estimate (E4)", () => {
  // The Main Brain monitor writes `p: null` for a lesson-evidence skill with
  // no independent session (supported / barrier-only evidence is not an
  // ability of zero). The decoder must accept it, must not crash, and must
  // not coerce it into a zero (or near-zero logit) posterior.
  const base = {
    n: 4,
    independent: 0,
    supported: 3,
    trend: "stable",
    barrier: 1,
    uncertainty: null,
  };
  const decode = (p: number | null) =>
    learnerSkillStateFromCheckpoint({
      learnerId: "lrn_1",
      subjectId: "math",
      skillId: "ccss.math.4.nf.a.1",
      compact: { ...base, p },
      observedStateVersion: 7,
      computedAt: "2026-11-03T09:00:00Z",
    });

  it("decodes p: null as NO canonical posterior (null), never as ability 0", () => {
    expect(() => decode(null)).not.toThrow();
    expect(decode(null)).toBeNull();
  });

  it("keeps a REAL zero estimate as a zero estimate", () => {
    const zero = decode(0);
    expect(zero).not.toBeNull();
    expect(zero!.pMastery).toBe(0);
    expect(learnerSkillStateSchema.safeParse(zero).success).toBe(true);
  });

  it("reports whether a compact entry carries an independent estimate", () => {
    expect(checkpointHasIndependentEstimate({ ...base, p: null })).toBe(false);
    expect(checkpointHasIndependentEstimate({ ...base, p: 0 })).toBe(true);
    expect(checkpointHasIndependentEstimate({ ...base, p: 0.62 })).toBe(true);
  });
});
