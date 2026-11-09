import { describe, it, expect, beforeAll } from "vitest";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { takeTurn, observationFromSignal } from "../services/brain/turn";
import { setLearnerLanguage } from "../services/family/language";

const liamLearner: Actor = { id: "liam", role: "learner", tenantId: T };
const sarah: Actor = { id: "sarah", role: "parent", tenantId: T };

describe("turn — signal → observation mapping", () => {
  it("maps a stuck signal to a frustration observation", () => {
    expect(observationFromSignal("stuck")).toMatchObject({ frustration: true, isCorrect: false });
  });
  it("maps a correct signal to a successful observation", () => {
    expect(observationFromSignal("correct")).toMatchObject({ frustration: false, isCorrect: true });
  });
});

describe("takeTurn — HTTP-reachable agentic turn", () => {
  let db: Db;
  beforeAll(async () => { db = await createTestDb(); await seed(db); });

  it("a learner can drive their own turn and gets a real utterance", async () => {
    const d = await takeTurn(db, liamLearner, "liam", { tutorId: "nova", signal: "correct" });
    expect(d.utterance.length).toBeGreaterThan(0);
    expect(d.tutor).toBe("Nova"); // subject resolved from tutorId "nova" → math → Nova
    expect(d.traceId).toBeTruthy();
  });

  it("a guardian can drive a turn for their learner", async () => {
    const d = await takeTurn(db, sarah, "liam", { subject: "reading", signal: "stuck" });
    expect(d.action).toBe("offer_break"); // frustration → regulation break
  });

  it("serves the turn in the learner's stored language (no locale on the call)", async () => {
    await setLearnerLanguage(db, sarah, "liam", "German");
    const d = await takeTurn(db, liamLearner, "liam", { subject: "reading", signal: "stuck" });
    expect(d.utterance).toContain("Bewegungspause");
    expect(d.utterance).not.toContain("movement break");
  });

  it("serves ANY language via an explicit locale — German was only the example", async () => {
    const es = await takeTurn(db, liamLearner, "liam", { subject: "reading", signal: "stuck", locale: "es" });
    expect(es.utterance).toContain("pausa"); // Spanish
    const ja = await takeTurn(db, liamLearner, "liam", { subject: "reading", signal: "stuck", locale: "ja" });
    expect(ja.utterance).toMatch(/[ぁ-んァ-ヶ一-龯]/); // Japanese script (explicit locale beats stored German)
    expect(ja.utterance).not.toContain("Bewegungspause");
  });

  it("refuses a learner acting on a different learner", async () => {
    await expect(takeTurn(db, liamLearner, "maya", { signal: "correct" })).rejects.toThrow(/forbidden/);
  });

  it("refuses a parent outside their guardianship", async () => {
    const stranger: Actor = { id: "nobody", role: "parent", tenantId: T };
    await expect(takeTurn(db, stranger, "liam", { signal: "correct" })).rejects.toThrow(/forbidden/);
  });
});
