/**
 * Per-student personalization — governed learner context on the canonical path; per-student LoRA
 * retired (serving path deleted at CC-06).
 *
 * The profile card: a deterministic, byte-stable card per learner becomes the minimized
 * `governed_context` prefix sent to ai-svc (volatile mastery is excluded so the prefix — and its
 * cache — survives across turns). The interaction corpus: every tutor turn is recorded as a
 * (situation → decision) example; `loraReadiness`/`exportLoraDataset` are read-only measurement, and
 * the env-gated `triggerLoraTraining` seam stays refused by default. No inference-side adapter
 * resolution exists any more. Tenant-scoped + erased.
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { runTutorTurn } from "../brain/orchestrator";
import { buildBrainGenerateBody } from "../brain/aiSvcClient";
import * as personalization from "../services/brain/personalization";
import {
  buildLearnerProfile,
  getLearnerContext,
  computeReward,
  recordInteraction,
  loraReadiness,
  exportLoraDataset,
  triggerLoraTraining,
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

describe("governed context placement — the profile card is the minimized prefix sent to ai-svc", () => {
  it("rides as governed_context (stable prefix) beside the persona and the per-turn prompt", () => {
    const body = buildBrainGenerateBody(
      { purpose: "tutor_turn", tenantId: T, system: "PERSONA", prompt: "do the thing", governedContext: "LEARNER PROFILE" },
      "req-1",
      { modelFamily: null, defaultTimeoutMs: 1000 },
    );
    expect(body.governed_context).toBe("LEARNER PROFILE");
    expect(body.system).toBe("PERSONA");
    expect(body.prompt).toBe("do the thing");
    // No provider request shape (no cache_control blocks, no vendor model id) is built in the app.
    expect(JSON.stringify(body)).not.toContain("cache_control");
    expect(body.model_family).toBeNull();
  });

  it("sends no governed context when there is no per-student card", () => {
    const body = buildBrainGenerateBody({ purpose: "tutor_turn", tenantId: T, system: "PERSONA", prompt: "p" }, "req-2", { modelFamily: null, defaultTimeoutMs: 1000 });
    expect(body.governed_context).toBeNull();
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

describe("legacy adapter lifecycle (training bookkeeping only — never serving)", () => {
  it("namespaces the adapter id by tenant", () => {
    expect(adapterIdFor("tenant-demo", "liam")).toBe("lora-tenant-demo-liam");
  });

  it("no inference-side adapter resolution exists — even a served-ready row under the opt-in is never routed", async () => {
    const mod = personalization as unknown as Record<string, unknown>;
    expect(mod.resolveAdapter).toBeUndefined();
    expect(mod.evaluateAdapterForServing).toBeUndefined();
    vi.stubEnv("LORA_SERVING_URL", "http://serve");
    await db.insert(s.learnerAdapters).values({ tenantId: T, learnerId: "liam", status: "ready", adapterId: "lora-tenant-demo-liam", evalPassedAt: new Date() });
    // A tutor turn with the opt-in + serving URL + ready row makes NO network call (no ai-svc here → floor).
    const fetchSpy = vi.fn(async (url: string) => { throw new Error(`must not be called: ${url}`); });
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubEnv("AI_SVC_URL", "");
    const d = await runTutorTurn(db, { tenantId: T, learnerId: "liam", learnerName: "Liam", goal, observation: obs, learnerMessage: "help?" });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(d.rung).toBe("deterministic");
    const row = await getAdapterStatus(db, T, "liam");
    expect(row?.status).toBe("ready"); // lifecycle history is untouched — and unserved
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

  it("syncAdapterStatus reconciles a finished job to ready WITHOUT probing any serving runtime", async () => {
    await db.insert(s.learnerAdapters).values({ tenantId: T, learnerId: "liam", status: "training", jobRef: "job-1", adapterId: "lora-tenant-demo-liam" });
    vi.stubEnv("LORA_TRAINER_URL", "http://trainer");
    vi.stubEnv("LORA_SERVING_URL", "http://serve");
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => { urls.push(String(url)); return { ok: true, json: async () => ({ status: "succeeded", adapterId: "lora-tenant-demo-liam" }) }; }));
    const synced = await syncAdapterStatus(db, T, "liam");
    expect(synced!.status).toBe("ready");
    expect(urls).toEqual(["http://trainer/jobs/job-1"]); // the job status only — no /v1/completions probe
    expect((await getAdapterStatus(db, T, "liam"))!.evalPassedAt).toBeNull();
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

describe("per-student LoRA is retired from the canonical path (MTO Phase 10; serving deleted at CC-06)", () => {
  it.each([["", "default off"], ["on", '"on" is not a valid opt-in'], ["legacy-opt-in", "even the explicit legacy opt-in"]])(
    "AIVO_PER_STUDENT_LORA=%j (%s): a served-ready adapter never reaches a tutor turn",
    async (flag) => {
      vi.stubEnv("AIVO_PER_STUDENT_LORA", flag);
      vi.stubEnv("LORA_SERVING_URL", "http://serve");
      vi.stubEnv("AI_SVC_URL", "");
      await db.insert(s.learnerAdapters).values({
        tenantId: T,
        learnerId: "liam",
        status: "ready",
        adapterId: "lora-tenant-demo-liam",
        evalPassedAt: new Date(),
      });
      const fetchSpy = vi.fn(async (url: string) => { throw new Error(`must not be called: ${url}`); });
      vi.stubGlobal("fetch", fetchSpy);
      const d = await runTutorTurn(db, { tenantId: T, learnerId: "liam", learnerName: "Liam", goal, observation: obs, learnerMessage: "help?" });
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(d.rung).toBe("deterministic");
      const rows = await db.select().from(s.learnerInteractions).where(and(eq(s.learnerInteractions.tenantId, T), eq(s.learnerInteractions.learnerId, "liam")));
      expect(rows.at(-1)?.model).toBe("deterministic");
    },
  );

  it("perStudentLoraEnabled only recognises the explicit legacy value (training-trigger gate)", () => {
    vi.stubEnv("AIVO_PER_STUDENT_LORA", "on");
    expect(personalization.perStudentLoraEnabled()).toBe(false);
    vi.stubEnv("AIVO_PER_STUDENT_LORA", "legacy-opt-in");
    expect(personalization.perStudentLoraEnabled()).toBe(true);
  });

  it("triggerLoraTraining refuses with an audited, documented reason", async () => {
    vi.stubEnv("AIVO_PER_STUDENT_LORA", "");
    vi.stubEnv("LORA_MIN_SAMPLES", "1");
    await recordInteraction(db, { tenantId: T, learnerId: "liam", action: "say", model: "deterministic", source: "deterministic", completionText: "say: hi", blocked: false, masteryBefore: 0.5, masteryAfter: 0.6 });
    const result = await triggerLoraTraining(db, admin, "liam");
    expect(result?.status).toBe("disabled");
    if (result?.status === "disabled") {
      expect(result.reason).toContain("PER_STUDENT_LORA_MIGRATION");
    }
    // No adapter row was created — the refusal happens before any lifecycle write.
    expect(await getAdapterStatus(db, T, "liam")).toBeNull();
  });
});
