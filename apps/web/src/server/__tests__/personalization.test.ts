/**
 * Per-student personalization — "Claude + per-student context" now, per-student LoRA later.
 *
 * Phase A: a deterministic, byte-stable profile card per learner becomes the CACHED prompt prefix
 * (volatile mastery is excluded so the prefix — and its cache — survives across turns). Phase B: every
 * tutor turn is recorded as a (situation → decision) example; `loraReadiness`/`exportLoraDataset`/the
 * env-gated `triggerLoraTraining` seam are the bridge to a per-student adapter. Tenant-scoped + erased.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { runTutorTurn } from "../brain/orchestrator";
import { buildMessageRequest, buildAdapterRequest, generate } from "../brain/llm";
import {
  buildLearnerProfile,
  getLearnerContext,
  computeReward,
  recordInteraction,
  loraReadiness,
  exportLoraDataset,
  triggerLoraTraining,
  resolveAdapter,
  getAdapterStatus,
  syncAdapterStatus,
  adapterIdFor,
} from "../services/brain/personalization";

let db: Db;
const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const goal = { skillId: "rf.3.3", subject: "reading", targetMastery: 0.8 };
const obs = { isCorrect: true, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 10, frustration: false };

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  // Most of this suite exercises the LEGACY per-student LoRA lifecycle
  // (retired from the canonical path, MTO Phase 10); the default-off
  // behavior has its own describe block below.
  vi.stubEnv("AIVO_PER_STUDENT_LORA", "legacy-opt-in");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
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

describe("per-student adapter routing (Phase B)", () => {
  it("builds an OpenAI-compatible request and namespaces the adapter id by tenant", () => {
    const req = buildAdapterRequest({ system: "PERSONA", prompt: "go", fallback: "x", adapter: { servingUrl: "http://serve", model: "lora-tenant-demo-liam" } });
    expect(req.model).toBe("lora-tenant-demo-liam");
    expect(req.messages).toEqual([{ role: "system", content: "PERSONA" }, { role: "user", content: "go" }]);
    expect(adapterIdFor("tenant-demo", "liam")).toBe("lora-tenant-demo-liam");
  });

  it("generate() routes to the adapter when present, and falls back when it errors", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: "adapter says hi" } }] }) })));
    const hit = await generate({ system: "P", prompt: "go", fallback: "FB", adapter: { servingUrl: "http://serve", model: "lora-x" } });
    expect(hit.text).toBe("adapter says hi");
    expect(hit.model).toBe("lora-x");
    expect(hit.grounded).toBe(false);

    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("serving down"); }));
    const miss = await generate({ system: "P", prompt: "go", fallback: "FB", adapter: { servingUrl: "http://serve", model: "lora-x" } });
    expect(miss.text).toBe("FB"); // no Claude key in test → deterministic fallback
    expect(miss.grounded).toBe(true);
  });

  it("resolveAdapter returns null unless serving is configured AND a ready adapter exists", async () => {
    expect(await resolveAdapter(db, T, "liam")).toBeNull(); // no LORA_SERVING_URL
    vi.stubEnv("LORA_SERVING_URL", "http://serve");
    expect(await resolveAdapter(db, T, "liam")).toBeNull(); // configured, but no ready adapter
    const [adapter] = await db
      .insert(s.learnerAdapters)
      .values({
        tenantId: T,
        learnerId: "liam",
        status: "ready",
        adapterId: "lora-tenant-demo-liam",
      })
      .returning();
    // A trained adapter is not served until the fixed serving probe passes.
    expect(await resolveAdapter(db, T, "liam")).toBeNull();
    await db
      .update(s.learnerAdapters)
      .set({ evalPassedAt: new Date() })
      .where(eq(s.learnerAdapters.id, adapter.id));
    const r = await resolveAdapter(db, T, "liam");
    expect(r).toEqual({ servingUrl: "http://serve", model: "lora-tenant-demo-liam", apiKey: undefined });
  });

  it("triggerLoraTraining records the adapter lifecycle (deferred → pending, submitted → training)", async () => {
    await recordInteraction(db, { tenantId: T, learnerId: "liam", action: "say", model: "deterministic", source: "deterministic", completionText: "say: hi", blocked: false, masteryBefore: 0.5, masteryAfter: 0.6 });
    vi.stubEnv("LORA_MIN_SAMPLES", "1");

    // No trainer configured → deferred, pending row.
    const deferred = await triggerLoraTraining(db, admin, "liam");
    expect(deferred!.status).toBe("deferred");
    expect((await getAdapterStatus(db, T, "liam"))!.status).toBe("pending");

    // Trainer configured → submitted, training row + jobRef.
    vi.stubEnv("LORA_TRAINER_URL", "http://trainer");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ jobId: "job-1", adapterId: "lora-tenant-demo-liam" }) })));
    const submitted = await triggerLoraTraining(db, admin, "liam");
    expect(submitted!.status).toBe("submitted");
    const row = await getAdapterStatus(db, T, "liam");
    expect(row!.status).toBe("training");
    expect(row!.jobRef).toBe("job-1");
    expect(row!.adapterId).toBe("lora-tenant-demo-liam");
  });

  it("syncAdapterStatus reconciles a finished job to ready", async () => {
    await db.insert(s.learnerAdapters).values({ tenantId: T, learnerId: "liam", status: "training", jobRef: "job-1", adapterId: "lora-tenant-demo-liam" });
    vi.stubEnv("LORA_TRAINER_URL", "http://trainer");
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ status: "succeeded", adapterId: "lora-tenant-demo-liam" }) })));
    const synced = await syncAdapterStatus(db, T, "liam");
    expect(synced!.status).toBe("ready");
  });
});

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

describe("per-student LoRA is retired from the canonical path (MTO Phase 10)", () => {
  it("resolveAdapter refuses without the explicit legacy opt-in, even with a served-ready adapter", async () => {
    vi.stubEnv("AIVO_PER_STUDENT_LORA", "");
    vi.stubEnv("LORA_SERVING_URL", "http://serve");
    await db.insert(s.learnerAdapters).values({
      tenantId: T,
      learnerId: "liam",
      status: "ready",
      adapterId: "lora-tenant-demo-liam",
      evalPassedAt: new Date(),
    });
    expect(await resolveAdapter(db, T, "liam")).toBeNull();
  });

  it('"on" is not a valid opt-in — only the explicit legacy value re-enables', async () => {
    vi.stubEnv("AIVO_PER_STUDENT_LORA", "on");
    vi.stubEnv("LORA_SERVING_URL", "http://serve");
    await db.insert(s.learnerAdapters).values({
      tenantId: T,
      learnerId: "liam",
      status: "ready",
      adapterId: "lora-tenant-demo-liam",
      evalPassedAt: new Date(),
    });
    expect(await resolveAdapter(db, T, "liam")).toBeNull();
  });

  it("triggerLoraTraining refuses with an audited, documented reason", async () => {
    vi.stubEnv("AIVO_PER_STUDENT_LORA", "");
    vi.stubEnv("LORA_MIN_SAMPLES", "1");
    await recordInteraction(db, { tenantId: T, learnerId: "liam", action: "say", model: "deterministic", source: "deterministic", completionText: "say: hi", blocked: false, masteryBefore: 0.5, masteryAfter: 0.6 });
    const result = await triggerLoraTraining(db, admin, "liam");
    expect(result!.status).toBe("disabled");
    if (result!.status === "disabled") {
      expect(result.reason).toContain("PER_STUDENT_LORA_MIGRATION");
    }
    // No adapter row was created — the refusal happens before any lifecycle write.
    expect(await getAdapterStatus(db, T, "liam")).toBeNull();
  });
});
