/**
 * PR3-P1-05 / CC-06 — LoRA lifecycle after retirement of the serving path:
 *   - there is NO inference-side adapter resolution and NO serving probe any
 *     more (both deleted at CC-06): a `ready` row, with or without a recorded
 *     eval, is lifecycle history for operators — never routed to a learner;
 *   - status reconciliation talks to the trainer's job endpoint only, never
 *     to a serving runtime;
 *   - erasure is VERIFIED against the trainer (DELETE then 404 check) and
 *     unverified purges are surfaced, never silent.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import * as personalization from "../services/brain/personalization";
import { getAdapterStatus, purgeAdapter, syncAdapterStatus } from "../services/brain/personalization";

const TENANT = "tenant-demo";
const LEARNER = "learner-lora-1";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  // This suite exercises the LEGACY per-student LoRA lifecycle bookkeeping,
  // which is retired from the canonical path (MTO Phase 10) and only
  // reachable under the explicit opt-in. Serving is gone regardless.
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

describe("serving resolution is retired (CC-06)", () => {
  it("no inference-side adapter resolution or serving probe is exported", () => {
    const mod = personalization as unknown as Record<string, unknown>;
    expect(mod.resolveAdapter).toBeUndefined();
    expect(mod.evaluateAdapterForServing).toBeUndefined();
  });

  it("the module source carries no serving-runtime URL, credential, or OpenAI-compatible probe path", () => {
    const src = readFileSync(path.resolve(__dirname, "../services/brain/personalization.ts"), "utf8");
    for (const banned of ["LORA_SERVING_URL", "LORA_SERVING_KEY", "/v1/completions", "/v1/chat/completions"]) {
      expect(src, `personalization.ts must not contain ${banned}`).not.toContain(banned);
    }
  });

  it("a ready adapter WITH a recorded eval is lifecycle history only — readable, never served", async () => {
    process.env.LORA_SERVING_URL = "http://lora-serving.test";
    await seedReadyAdapter(true);
    const row = await getAdapterStatus(db, TENANT, LEARNER);
    expect(row?.status).toBe("ready");
    expect(row?.evalPassedAt).not.toBeNull();
    // Nothing in the module can turn that row into a serving decision.
    expect(Object.keys(personalization).filter((k) => /resolve|serving|probe/i.test(k))).toEqual([]);
  });

  it("status reconciliation contacts the trainer's job endpoint only — never a serving runtime", async () => {
    process.env.LORA_TRAINER_URL = "http://lora-trainer.test";
    process.env.LORA_SERVING_URL = "http://lora-serving.test";
    await db.insert(s.learnerAdapters).values({ tenantId: TENANT, learnerId: LEARNER, status: "training", jobRef: "job-9", adapterId: `lora-${TENANT}-${LEARNER}` });
    const urls: string[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL | Request) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ status: "succeeded", adapterId: `lora-${TENANT}-${LEARNER}` }), { status: 200 });
    }) as typeof fetch;
    try {
      const synced = await syncAdapterStatus(db, TENANT, LEARNER);
      expect(synced?.status).toBe("ready");
    } finally {
      globalThis.fetch = originalFetch;
    }
    expect(urls).toEqual(["http://lora-trainer.test/jobs/job-9"]);
    const [row] = await db
      .select()
      .from(s.learnerAdapters)
      .where(and(eq(s.learnerAdapters.tenantId, TENANT), eq(s.learnerAdapters.learnerId, LEARNER)));
    expect(row.evalPassedAt).toBeNull(); // no probe ran, nothing was marked servable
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
