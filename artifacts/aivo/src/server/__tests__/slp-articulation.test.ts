/**
 * SLP articulation depth: the pure phoneme inventory / cueing hierarchy / error classification, and
 * the enriched SLP service (developmental target, cue level + error type per trial, IEP-defensible
 * detail). The frozen SpecialNeedsData.slp shape stays unchanged (covered by special-needs.test).
 */
import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { PHONEMES, cueLevelForScore, classifyError, targetForProgress, CUEING_LEVELS } from "../services/special-needs/phonemes";
import { recordSpecialNeeds, getSlpDetail } from "../services/special-needs/service";

// speech-eval-svc is never configured in tests — see server/__tests__/special-needs.test.ts
// "SLP (trial-by-trial)" for the honest-refusal coverage. This file's "enriched SLP
// service" cases seed a trial row directly (bypassing recordSlp) to pin the READ-side
// detail composition (developmental norm + cueing/error classification) independently
// of whatever produced the row — a real ASR result, once one exists, shapes identically.

describe("phoneme inventory (pure)", () => {
  it("carries developmental norms in acquisition order", () => {
    expect(PHONEMES.length).toBeGreaterThanOrEqual(12);
    const ages = PHONEMES.map((p) => p.ageOfAcquisition);
    expect([...ages]).toEqual([...ages].sort((a, b) => a - b)); // sorted by age of acquisition
    const r = PHONEMES.find((p) => p.symbol === "/r/")!;
    expect(r.ageOfAcquisition).toBeGreaterThanOrEqual(6);
    expect(r.commonErrors.join(" ")).toMatch(/gliding|w/i);
  });
  it("cue level fades with accuracy (low score → more support)", () => {
    expect(cueLevelForScore(95)).toBe("independent");
    expect(cueLevelForScore(30)).toBe("full_model");
    expect(CUEING_LEVELS.indexOf(cueLevelForScore(30))).toBeGreaterThan(CUEING_LEVELS.indexOf(cueLevelForScore(95)));
  });
  it("classifies the error band", () => {
    expect(classifyError(85)).toBe("none");
    expect(classifyError(70)).toBe("distortion");
    expect(classifyError(50)).toBe("substitution");
    expect(classifyError(20)).toBe("omission");
  });
  it("advances the target through the inventory as phonemes are mastered", () => {
    expect(targetForProgress(0).symbol).toBe(PHONEMES[0].symbol);
    expect(targetForProgress(3).symbol).toBe(PHONEMES[3].symbol);
    expect(targetForProgress(999).symbol).toBe(PHONEMES[PHONEMES.length - 1].symbol);
  });
});

describe("enriched SLP service", () => {
  let db: Db;
  const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
  beforeEach(async () => {
    db = await createTestDb();
    await seed(db);
  });

  it("recording a trial with no speech-eval backend configured honestly refuses (see special-needs.test.ts for full coverage)", async () => {
    delete process.env.SPEECH_EVAL_SVC_URL;
    const r = await recordSpecialNeeds(db, teacher, "liam", { mode: "slp" });
    expect(r!.slp!.scoringAvailable).toBe(false);
    expect((await db.select().from(s.slpTrials).where(and(eq(s.slpTrials.tenantId, T), eq(s.slpTrials.learnerId, "liam")))).length).toBe(0);
  });

  it("composes the working target detail (developmental norm + cueing/error classification) from persisted trial data", async () => {
    const target = PHONEMES[0]; // earliest-acquired sound — targetForProgress(0)
    const cueLevel = cueLevelForScore(88);
    const errorType = classifyError(88);
    await db.insert(s.slpTrials).values({
      tenantId: T, learnerId: "liam", target: target.symbol, word: target.word,
      score: 88, cueLevel, errorType,
    });

    const detail = await getSlpDetail(db, teacher, "liam");
    expect(detail!.target).toBe(target.symbol);
    expect(detail!.ageOfAcquisition).toBe(target.ageOfAcquisition);
    expect(detail!.inventorySize).toBe(PHONEMES.length);
    expect(detail!.placementCue.length).toBeGreaterThan(0);
    expect(detail!.cueingHierarchy.length).toBe(CUEING_LEVELS.length);
    expect(detail!.cueLevel).toBe(cueLevel);
    expect(detail!.errorType).toBe(errorType);
    expect(detail!.lastScore).toBe(88);
    expect(detail!.scoringAvailable).toBe(false); // no speech-eval backend configured in tests
  });

  it("denies cross-tenant access", async () => {
    const other: Actor = { id: "x", role: "teacher", tenantId: "tenant-other" };
    expect(await getSlpDetail(db, other, "liam")).toBeNull();
  });
});
