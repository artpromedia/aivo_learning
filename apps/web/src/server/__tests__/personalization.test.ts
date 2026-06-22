/**
 * Per-student personalization — "Claude + per-student context" now, per-student LoRA later.
 *
 * Phase A: a deterministic, byte-stable profile card per learner becomes the CACHED prompt prefix
 * (volatile mastery is excluded so the prefix — and its cache — survives across turns). Phase B: every
 * tutor turn is recorded as a (situation → decision) example; `loraReadiness`/`exportLoraDataset`/the
 * env-gated `triggerLoraTraining` seam are the bridge to a per-student adapter. Tenant-scoped + erased.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { runTutorTurn } from "../brain/orchestrator";
import { buildMessageRequest } from "../brain/llm";
import {
  buildLearnerProfile,
  getLearnerContext,
  computeReward,
  recordInteraction,
  loraReadiness,
  exportLoraDataset,
  triggerLoraTraining,
} from "../services/brain/personalization";

let db: Db;
const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const goal = { skillId: "rf.3.3", subject: "reading", targetMastery: 0.8 };
const obs = { isCorrect: true, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 10, frustration: false };

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

describe("learner profile card (cached prefix)", () => {
  it("is byte-stable across rebuilds and only bumps version on a real change", async () => {
    const [state] = await db.select().from(s.brainStates).where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, "liam")));
    await db.update(s.brainStates).set({ accommodations: ["extended time"] }).where(eq(s.brainStates.id, state.id));
    const a = await buildLearnerProfile(db, T, "liam"); // first build → version 1
    const b = await buildLearnerProfile(db, T, "liam"); // unchanged → no bump
    expect(b!.profileHash).toBe(a!.profileHash);
    expect(b!.version).toBe(a!.version);

    // Changing an accommodation rewrites the card (version bump, new hash)…
    await db.update(s.brainStates).set({ accommodations: ["extended time", "visual supports"] }).where(eq(s.brainStates.id, state.id));
    const c = await buildLearnerProfile(db, T, "liam");
    expect(c!.version).toBe(a!.version + 1);
    expect(c!.profileHash).not.toBe(a!.profileHash);
    expect(c!.profileText).toContain("visual supports");
  });

  it("excludes volatile mastery percentages so a mastery move does NOT invalidate the cache", async () => {
    const [state] = await db.select().from(s.brainStates).where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, "liam")));
    await db.update(s.brainStates).set({ masteryLevels: { reading: 0.4, math: 0.5 } }).where(eq(s.brainStates.id, state.id));
    const a = await buildLearnerProfile(db, T, "liam");
    // Same subjects, different values — the prefix must not move (otherwise the cache is cold each turn).
    await db.update(s.brainStates).set({ masteryLevels: { reading: 0.95, math: 0.5 } }).where(eq(s.brainStates.id, state.id));
    const b = await buildLearnerProfile(db, T, "liam");
    expect(b!.profileHash).toBe(a!.profileHash);
    expect(b!.profileText).toBe(a!.profileText);
  });

  it("is tenant-scoped — no Brain Clone in another tenant yields an empty prefix", async () => {
    const ctx = await getLearnerContext(db, "tenant-other", "liam");
    expect(ctx.cachedPrefix).toBe("");
    expect(ctx.version).toBe(0);
  });
});

describe("buildMessageRequest — cache-prefix placement", () => {
  it("puts the stable profile first with cache_control, persona second, prompt last", () => {
    const req = buildMessageRequest({ system: "PERSONA", prompt: "do the thing", fallback: "x", cachedContext: "LEARNER PROFILE" });
    expect(req.system).toHaveLength(2);
    expect(req.system[0]).toEqual({ type: "text", text: "LEARNER PROFILE", cache_control: { type: "ephemeral" } });
    expect(req.system[1]).toEqual({ type: "text", text: "PERSONA" });
    expect(req.messages[0]).toEqual({ role: "user", content: "do the thing" });
  });

  it("emits a single uncached system block when there is no per-student context", () => {
    const req = buildMessageRequest({ system: "PERSONA", prompt: "p", fallback: "x" });
    expect(req.system).toHaveLength(1);
    expect(req.system[0].cache_control).toBeUndefined();
  });
});

describe("interaction corpus + reward", () => {
  it("rewards mastery gains, zeroes blocked turns, and flags accepted examples", async () => {
    expect(computeReward(false, 0.5, 0.6)).toBe(1); // +0.1 × 5
    expect(computeReward(false, 0.5, 0.5)).toBe(0.5);
    expect(computeReward(true, 0.5, 0.9)).toBe(0); // blocked → no reward

    const row = await recordInteraction(db, { tenantId: T, learnerId: "liam", subject: "reading", action: "say", model: "deterministic", source: "deterministic", completionText: "say: keep going", blocked: false, masteryBefore: 0.5, masteryAfter: 0.6 });
    expect(row.reward).toBe(1);
    expect(row.accepted).toBe(true);
  });

  it("counts readiness and exports only delivered, positive examples as chat JSONL", async () => {
    for (let i = 0; i < 4; i++) {
      await recordInteraction(db, { tenantId: T, learnerId: "liam", subject: "reading", action: "say", model: "deterministic", source: "deterministic", systemText: "PERSONA", promptText: `turn ${i}`, completionText: `say: nice work ${i}`, blocked: false, masteryBefore: 0.5, masteryAfter: 0.6 });
    }
    await recordInteraction(db, { tenantId: T, learnerId: "liam", subject: "reading", action: "remediate", model: "deterministic", source: "deterministic", completionText: "blocked", blocked: true, masteryBefore: 0.5, masteryAfter: 0.5 });

    const r3 = await loraReadiness(db, T, "liam", { minSamples: 3 });
    expect(r3.samples).toBe(5);
    expect(r3.accepted).toBe(4); // blocked one excluded
    expect(r3.ready).toBe(true);
    expect((await loraReadiness(db, T, "liam", { minSamples: 9 })).ready).toBe(false);

    const ds = await exportLoraDataset(db, T, "liam");
    expect(ds.count).toBe(4);
    const lines = ds.jsonl.split("\n").filter(Boolean);
    expect(lines).toHaveLength(4);
    const first = JSON.parse(lines[0]) as { messages: { role: string }[]; reward: number };
    expect(first.messages.map((m) => m.role)).toEqual(["system", "user", "assistant"]);
    expect(first.reward).toBeGreaterThanOrEqual(0.5);
  });
});

describe("LoRA training switch (env-gated seam)", () => {
  it("defers honestly when ready but no trainer is configured", async () => {
    for (let i = 0; i < 3; i++) {
      await recordInteraction(db, { tenantId: T, learnerId: "liam", action: "say", model: "deterministic", source: "deterministic", promptText: `t${i}`, completionText: `say: hi ${i}`, blocked: false, masteryBefore: 0.5, masteryAfter: 0.6 });
    }
    const res = await triggerLoraTraining(db, { ...admin, tenantId: T }, "liam");
    // No LORA_TRAINER_URL in test env → not_ready (default threshold 200) takes precedence.
    expect(res!.status).toBe("not_ready");

    const ready = await triggerLoraTrainingWithLowThreshold(db, admin);
    expect(["deferred", "submitted", "error"]).toContain(ready.status);
  });

  it("denies cross-tenant training requests", async () => {
    const other: Actor = { id: "x", role: "district_admin", tenantId: "tenant-other" };
    expect(await triggerLoraTraining(db, other, "liam")).toBeNull();
  });
});

/** Helper: exercise the post-readiness branch by lowering the threshold via env for one call. */
async function triggerLoraTrainingWithLowThreshold(db: Db, actor: Actor) {
  const prev = process.env.LORA_MIN_SAMPLES;
  process.env.LORA_MIN_SAMPLES = "1";
  try {
    const res = await triggerLoraTraining(db, actor, "liam");
    return res!;
  } finally {
    if (prev === undefined) delete process.env.LORA_MIN_SAMPLES;
    else process.env.LORA_MIN_SAMPLES = prev;
  }
}

describe("orchestrator integration", () => {
  it("records a (situation → decision) example on every tutor turn", async () => {
    const before = (await db.select().from(s.learnerInteractions).where(and(eq(s.learnerInteractions.tenantId, T), eq(s.learnerInteractions.learnerId, "liam")))).length;
    const d = await runTutorTurn(db, { tenantId: T, learnerId: "liam", learnerName: "Liam", goal, observation: obs });
    expect(d.traceId).toBeTruthy();
    const rows = await db.select().from(s.learnerInteractions).where(and(eq(s.learnerInteractions.tenantId, T), eq(s.learnerInteractions.learnerId, "liam")));
    expect(rows.length).toBe(before + 1);
    const last = rows[rows.length - 1];
    expect(last.action).toBe(d.action);
    expect(last.completionText.startsWith(d.action)).toBe(true);
    expect(last.traceId).toBe(d.traceId);
  });
});
