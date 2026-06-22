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

  it("records cue level + error type per trial and exposes the working target detail", async () => {
    await recordSpecialNeeds(db, teacher, "liam", { mode: "slp" });
    const [trial] = await db.select().from(s.slpTrials).where(and(eq(s.slpTrials.tenantId, T), eq(s.slpTrials.learnerId, "liam")));
    expect(trial.cueLevel).toBeTruthy();
    expect(trial.errorType).toBeTruthy();
    expect(trial.target).toBe(PHONEMES[0].symbol); // starts at the earliest-acquired sound

    const detail = await getSlpDetail(db, teacher, "liam");
    expect(detail!.target).toBe(PHONEMES[0].symbol);
    expect(detail!.ageOfAcquisition).toBe(PHONEMES[0].ageOfAcquisition);
    expect(detail!.inventorySize).toBe(PHONEMES.length);
    expect(detail!.placementCue.length).toBeGreaterThan(0);
    expect(detail!.cueingHierarchy.length).toBe(CUEING_LEVELS.length);
  });

  it("denies cross-tenant access", async () => {
    const other: Actor = { id: "x", role: "teacher", tenantId: "tenant-other" };
    expect(await getSlpDetail(db, other, "liam")).toBeNull();
  });
});
