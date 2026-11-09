import { describe, it, expect, beforeAll } from "vitest";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { setFamilyLanguage, setLearnerLanguage, getLearnerLanguageProfile } from "../services/family/language";
import { runTutorTurn } from "../brain/orchestrator";

// "sarah" guards the whole seeded roster (liam, maya, …) — the family in the fixtures.
const sarah: Actor = { id: "sarah", role: "parent", tenantId: T };

describe("family → learner language cascade", () => {
  let db: Db;
  beforeAll(async () => { db = await createTestDb(); await seed(db); });

  it("cascades a family-wide language to every learner the guardian guards", async () => {
    const res = await setFamilyLanguage(db, sarah, "German"); // free-text name resolves to "de"
    expect(res.locale).toBe("de");
    expect(res.updated).toContain("liam");
    expect(res.updated.length).toBeGreaterThanOrEqual(6);
    expect(res.preserved).toHaveLength(0);
    expect(await getLearnerLanguageProfile(db, T, "liam")).toEqual({ preferredInstructionLanguage: "de" });
  });

  it("preserves a per-learner override when a later family cascade runs", async () => {
    await setLearnerLanguage(db, sarah, "liam", "French");     // override + lock liam
    const res = await setFamilyLanguage(db, sarah, "Spanish"); // cascade the rest around it
    expect(res.locale).toBe("es");
    expect(res.preserved).toContain("liam");
    expect(res.updated).not.toContain("liam");
    expect(await getLearnerLanguageProfile(db, T, "liam")).toEqual({ preferredInstructionLanguage: "fr" });
    expect(await getLearnerLanguageProfile(db, T, "maya")).toEqual({ preferredInstructionLanguage: "es" });
  });

  it("clears the override so the learner follows future cascades again", async () => {
    await setLearnerLanguage(db, sarah, "liam", "German", false); // unlock
    const res = await setFamilyLanguage(db, sarah, "fr");
    expect(res.updated).toContain("liam");
    expect(await getLearnerLanguageProfile(db, T, "liam")).toEqual({ preferredInstructionLanguage: "fr" });
  });

  it("rejects an unsupported language", async () => {
    await expect(setFamilyLanguage(db, sarah, "Klingon")).rejects.toThrow(/unsupported_language/);
  });

  it("refuses a per-learner write outside the caller's guardianship", async () => {
    const stranger: Actor = { id: "not-a-guardian", role: "parent", tenantId: T };
    await expect(setLearnerLanguage(db, stranger, "liam", "German")).rejects.toThrow(/forbidden/);
  });
});

describe("orchestrator reads the stored language (no per-call wiring needed)", () => {
  let db: Db;
  beforeAll(async () => { db = await createTestDb(); await seed(db); });

  const goal = { skillId: "rf.3.3", subject: "reading", targetMastery: 0.8 };
  const frustrated = { isCorrect: false, attemptsOnBeat: 3, recentMissStreak: 2, hintsUsed: 1, secondsOnBeat: 40, frustration: true };

  it("serves the learner in German once the family chose German — with NO locale on the call", async () => {
    await setLearnerLanguage(db, sarah, "liam", "German");
    const d = await runTutorTurn(db, {
      tenantId: T, learnerId: "liam", learnerName: "Liam", goal, observation: frustrated,
    });
    expect(d.utterance).toContain("Bewegungspause");   // German, sourced from stored state
    expect(d.utterance).not.toContain("movement break");
  });

  it("lets an explicit UI override beat the stored family language", async () => {
    // liam is stored as German above; an explicit English override still wins for this turn
    const d = await runTutorTurn(db, {
      tenantId: T, learnerId: "liam", learnerName: "Liam", goal, observation: frustrated,
      locale: "en",
    });
    expect(d.utterance).toContain("movement break");
  });
});
