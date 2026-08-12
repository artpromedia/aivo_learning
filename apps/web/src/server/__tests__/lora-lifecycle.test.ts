/**
 * PR3-P1-05 — LoRA lifecycle completion:
 *   - eval-before-serve: a READY adapter is NEVER routed without a recorded
 *     passing serving-side evaluation probe;
 *   - the probe records evalPassedAt only when every probe returns a
 *     completion, and failure detail when not;
 *   - erasure is VERIFIED against the trainer (DELETE then 404 check) and
 *     unverified purges are surfaced, never silent.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import {
  evaluateAdapterForServing,
  purgeAdapter,
  resolveAdapter,
} from "../services/brain/personalization";

const TENANT = "tenant-demo";
const LEARNER = "learner-lora-1";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  // This suite exercises the LEGACY per-student LoRA lifecycle, which is
  // retired from the canonical path (MTO Phase 10) and only reachable
  // under the explicit opt-in.
  process.env.AIVO_PER_STUDENT_LORA = "legacy-opt-in";
});
afterEach(async () => {
  await db.delete(s.learnerAdapters).where(eq(s.learnerAdapters.learnerId, LEARNER));
  delete process.env.LORA_SERVING_URL;
  delete process.env.LORA_TRAINER_URL;
});

async function seedReadyAdapter(evalPassed = false) {
  await db.insert(s.learnerAdapters).values({
    tenantId: TENANT,
    learnerId: LEARNER,
    status: "ready",
    adapterId: `lora-${TENANT}-${LEARNER}`,
    baseModel: "base-1",
    ...(evalPassed ? { evalPassedAt: new Date() } : {}),
  });
}

describe("eval-before-serve", () => {
  it("a ready adapter WITHOUT a passing eval is not served", async () => {
    process.env.LORA_SERVING_URL = "http://lora-serving.test";
    await seedReadyAdapter(false);
    expect(await resolveAdapter(db, TENANT, LEARNER)).toBeNull();
  });

  it("a ready adapter WITH a passing eval is served", async () => {
    process.env.LORA_SERVING_URL = "http://lora-serving.test";
    await seedReadyAdapter(true);
    const resolved = await resolveAdapter(db, TENANT, LEARNER);
    expect(resolved?.model).toBe(`lora-${TENANT}-${LEARNER}`);
  });

  it("the probe records evalPassedAt only when every probe completes", async () => {
    process.env.LORA_SERVING_URL = "http://lora-serving.test";
    await seedReadyAdapter(false);
    const okFetch = (async () =>
      new Response(JSON.stringify({ choices: [{ text: "Great job!" }] }), { status: 200 })) as typeof fetch;
    const result = await evaluateAdapterForServing(db, TENANT, LEARNER, okFetch);
    expect(result.passed).toBe(true);
    const [row] = await db
      .select()
      .from(s.learnerAdapters)
      .where(and(eq(s.learnerAdapters.tenantId, TENANT), eq(s.learnerAdapters.learnerId, LEARNER)));
    expect(row.evalPassedAt).not.toBeNull();
    expect(await resolveAdapter(db, TENANT, LEARNER)).not.toBeNull();
  });

  it("a failing probe keeps the adapter unserved with failure detail", async () => {
    process.env.LORA_SERVING_URL = "http://lora-serving.test";
    await seedReadyAdapter(false);
    const badFetch = (async () => new Response("boom", { status: 500 })) as typeof fetch;
    const result = await evaluateAdapterForServing(db, TENANT, LEARNER, badFetch);
    expect(result.passed).toBe(false);
    const [row] = await db
      .select()
      .from(s.learnerAdapters)
      .where(and(eq(s.learnerAdapters.tenantId, TENANT), eq(s.learnerAdapters.learnerId, LEARNER)));
    expect(row.evalPassedAt).toBeNull();
    expect((row.evalDetail as { failures: string[] }).failures.length).toBeGreaterThan(0);
    expect(await resolveAdapter(db, TENANT, LEARNER)).toBeNull();
  });

  it("no serving endpoint → probe refuses (adapter stays unserved), never fakes a pass", async () => {
    await seedReadyAdapter(false);
    const result = await evaluateAdapterForServing(db, TENANT, LEARNER);
    expect(result.passed).toBe(false);
    expect(String(result.detail.reason)).toContain("LORA_SERVING_URL");
  });
});

describe("verified adapter erasure", () => {
  it("DELETE + 404 verification → verified", async () => {
    process.env.LORA_TRAINER_URL = "http://lora-trainer.test";
    const calls: { method: string; url: string }[] = [];
    const trainerFetch = (async (url: any, init?: any) => {
      calls.push({ method: init?.method ?? "GET", url: String(url) });
      if ((init?.method ?? "GET") === "DELETE") return new Response("", { status: 200 });
      return new Response("", { status: 404 }); // verification: adapter absent
    }) as typeof fetch;
    const outcome = await purgeAdapter(TENANT, LEARNER, db, trainerFetch);
    expect(outcome.verified).toBe(true);
    expect(calls.map((c) => c.method)).toEqual(["DELETE", "GET"]);
  });

  it("adapter still present after DELETE → NOT verified (surfaced, not silent)", async () => {
    process.env.LORA_TRAINER_URL = "http://lora-trainer.test";
    const trainerFetch = (async (_url: any, init?: any) =>
      new Response("", { status: (init?.method ?? "GET") === "DELETE" ? 200 : 200 })) as typeof fetch;
    const outcome = await purgeAdapter(TENANT, LEARNER, db, trainerFetch);
    expect(outcome.verified).toBe(false);
    expect(outcome.detail).toContain("still present");
  });

  it("no trainer configured → no remote weights can exist → verified", async () => {
    const outcome = await purgeAdapter(TENANT, LEARNER, db);
    expect(outcome.verified).toBe(true);
  });
});
