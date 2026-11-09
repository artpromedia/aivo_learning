/**
 * CC-06 — the tutor turn loop stamps the central routing receipt on the decision
 * trace and can no longer reach a per-student adapter runtime.
 *
 * DB-backed (PGlite + seed). ai-svc is a fetch stub at the HTTP boundary; every
 * URL the turn contacts is recorded so the ONLY host is AI_SVC_URL — even with
 * the legacy LoRA opt-in, a configured serving URL and a ready + eval-passed
 * adapter row on file.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../db/client";
import { seed } from "../../db/seed";
import * as s from "../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../core/rbac";
import { runTutorTurn } from "../orchestrator";
import { cannedUtterance } from "../canned";
import type { AgentAction } from "../tutors";
import { BRAIN_GENERATE_SCHEMA_VERSION, TenantScopeViolation } from "../aiSvcClient";
import * as personalization from "../../services/brain/personalization";

const AI_SVC_URL = "http://ai-svc.internal:8000";
const LORA_URL = "http://lora-serving.internal:8001";

function servedBody(requestId: string, over: Record<string, unknown> = {}) {
  return {
    schema_version: BRAIN_GENERATE_SCHEMA_VERSION,
    request_id: requestId,
    text: "A quarter is one of four equal parts — nice question!",
    attribution: {
      receipt_id: "33333333-3333-4333-8333-333333333333",
      request_id: requestId,
      schema_version: BRAIN_GENERATE_SCHEMA_VERSION,
      prompt_version: "web-brain/v1",
      route: "self-hosted",
      model_family: "aivo-educore",
      model_version_hash: "sha256:" + "12".repeat(32),
      fallback_class: "none",
      fallback_reason_hash: null,
      attempts: 1,
      cache_hit: false,
      serving_stage: "canary",
      tenant_authorization: "verified-learner-scope",
      ...over,
    },
    usage: { prompt_tokens: 50, completion_tokens: 14, cost_cents: 0 },
  };
}

/** Records every URL (and each request's headers + body); answers ai-svc from `answer`; any other host is a hard failure. */
function routerFetch(answer: (body: Record<string, unknown>) => Response | Error) {
  const urls: string[] = [];
  const requests: { headers: Record<string, string>; body: Record<string, unknown> }[] = [];
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    urls.push(u);
    if (!u.startsWith(AI_SVC_URL)) throw new Error(`forbidden host contacted: ${u}`);
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    requests.push({ headers: (init?.headers ?? {}) as Record<string, string>, body });
    const res = answer(body);
    if (res instanceof Error) throw res;
    return res;
  });
  return { fn: fn as unknown as typeof fetch, urls, requests };
}

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
});
beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await db.delete(s.learnerAdapters).where(eq(s.learnerAdapters.learnerId, "liam"));
});

const turnInput = (message?: string) => ({
  tenantId: T,
  learnerId: "liam",
  learnerName: "Liam",
  goal: { skillId: "oa.7", subject: "math", targetMastery: 0.8 },
  observation: { isCorrect: true, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 10, frustration: false },
  ...(message ? { learnerMessage: message } : {}),
});

async function outcomeOf(traceId: string): Promise<Record<string, unknown>> {
  const [row] = await db.select().from(s.decisionTraces).where(eq(s.decisionTraces.id, traceId));
  return row.outcome as Record<string, unknown>;
}

async function seedLegacyAdapterOptIn() {
  vi.stubEnv("AIVO_PER_STUDENT_LORA", "legacy-opt-in");
  vi.stubEnv("LORA_SERVING_URL", LORA_URL);
  vi.stubEnv("LORA_SERVING_KEY", "lora-key");
  await db.insert(s.learnerAdapters).values({ tenantId: T, learnerId: "liam", status: "ready", adapterId: "lora-tenant-demo-liam", evalPassedAt: new Date() });
}

describe("runTutorTurn — governed routing receipt on the decision trace", () => {
  it("self-hosted answer → servingMode self_hosted, family + central receipt on outcome.routing, no provider internals", async () => {
    vi.stubEnv("AI_SVC_URL", AI_SVC_URL);
    vi.stubEnv("NODE_ENV", "test");
    const { fn, urls } = routerFetch((body) => new Response(JSON.stringify(servedBody(String(body.request_id))), { status: 200 }));
    vi.stubGlobal("fetch", fn);

    const d = await runTutorTurn(db, turnInput("what is a quarter?"));

    expect(d.rung).toBe("full");
    expect(d.utterance).toContain("quarter");
    expect(urls.every((u) => u.startsWith(AI_SVC_URL))).toBe(true);
    const outcome = await outcomeOf(d.traceId);
    expect(outcome.servingMode).toBe("self_hosted");
    expect(outcome.servingModel).toBe("aivo-educore");
    expect(outcome.routing).toMatchObject({
      route: "self-hosted",
      receiptId: "33333333-3333-4333-8333-333333333333",
      modelFamily: "aivo-educore",
      schemaVersion: BRAIN_GENERATE_SCHEMA_VERSION,
      fallbackClass: "none",
    });
    expect(typeof (outcome.routing as Record<string, unknown>).requestId).toBe("string");
    const dumped = JSON.stringify(outcome);
    for (const leak of ["anthropic", "claude", "api.openai", "deploymentId", "dep_"]) expect(dumped).not.toContain(leak);
    // The interaction corpus records the FAMILY, never a vendor id.
    const rows = await db.select().from(s.learnerInteractions).where(eq(s.learnerInteractions.traceId, d.traceId));
    expect(rows[0]?.model).toBe("aivo-educore");
    expect(rows[0]?.source).toBe("model");
  });

  it("hosted fallback (central decision) → servingMode hosted_fallback with the opaque family and the fallback class", async () => {
    vi.stubEnv("AI_SVC_URL", AI_SVC_URL);
    vi.stubEnv("NODE_ENV", "test");
    const { fn } = routerFetch(
      (body) =>
        new Response(
          JSON.stringify(servedBody(String(body.request_id), { route: "hosted-fallback", model_family: "hosted", model_version_hash: null, fallback_class: "self_hosted_unavailable", fallback_reason_hash: "hmac-sha256:" + "34".repeat(32), attempts: 2, serving_stage: null })),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", fn);

    const d = await runTutorTurn(db, turnInput("what is a quarter?"));
    const outcome = await outcomeOf(d.traceId);
    expect(outcome.servingMode).toBe("hosted_fallback");
    expect(outcome.servingModel).toBe("hosted");
    // The trace holds the opaque family, the keyed reason hash and NO version hash — nothing a reader could invert to a vendor id.
    expect(outcome.routing).toMatchObject({ route: "hosted-fallback", modelFamily: "hosted", modelVersionHash: null, fallbackClass: "self_hosted_unavailable", fallbackReasonHash: "hmac-sha256:" + "34".repeat(32) });
  });

  it("ai-svc unreachable → canned floor, servingReason model_fallback, routing deterministic-fallback with the reason", async () => {
    vi.stubEnv("AI_SVC_URL", AI_SVC_URL);
    vi.stubEnv("NODE_ENV", "test");
    const { fn, urls } = routerFetch(() => Object.assign(new Error("ECONNREFUSED"), { name: "TypeError" }));
    vi.stubGlobal("fetch", fn);

    const d = await runTutorTurn(db, turnInput("what is a quarter?"));
    expect(d.rung).toBe("deterministic");
    expect(d.utterance).toBe(cannedUtterance("en", d.action as AgentAction, "Liam"));
    expect(urls).toHaveLength(1); // one attempt, no retry storm
    const outcome = await outcomeOf(d.traceId);
    expect(outcome.servingMode).toBe("deterministic_fallback");
    expect(outcome.servingReason).toBe("model_fallback");
    expect(outcome.routing).toMatchObject({ route: "deterministic-fallback", fallbackReason: "unreachable", modelFamily: "deterministic", receiptId: null });
  });

  it("tenant scope: the ACTOR's tenant rides as the auth context header, the Brain Clone row's tenant as the body scope (equal for a real turn), and what ai-svc enforced is stamped on outcome.routing", async () => {
    vi.stubEnv("AI_SVC_URL", AI_SVC_URL);
    vi.stubEnv("NODE_ENV", "test");
    const { fn, requests } = routerFetch((body) => new Response(JSON.stringify(servedBody(String(body.request_id))), { status: 200 }));
    vi.stubGlobal("fetch", fn);

    const d = await runTutorTurn(db, turnInput("what is a quarter?"));

    expect(requests).toHaveLength(1);
    // Header = actor tenant (auth context); body = the learner row's tenant (resource scope). Same
    // value by construction on the BFF — the comparison is a guard, the enforced isolation is ai-svc's.
    expect(requests[0].headers["x-tenant-id"]).toBe(T);
    expect(requests[0].body).toMatchObject({ tenant_id: T, learner_id: "liam", purpose: "tutor_turn", surface: "web-brain" });
    const outcome = await outcomeOf(d.traceId);
    expect(outcome.routing).toMatchObject({ route: "self-hosted", tenantAuthorization: "verified-learner-scope" });
  });

  it("a learner ai-svc refuses as outside the asserted tenant (403 tenant-scope-violation from the authoritative-table check) aborts the turn — no utterance, no trace row, never canned text", async () => {
    vi.stubEnv("AI_SVC_URL", AI_SVC_URL);
    vi.stubEnv("NODE_ENV", "test");
    const { fn, urls } = routerFetch(
      () => new Response(JSON.stringify({ code: "tenant-scope-violation", message: "learner does not belong to the asserted tenant", retryable: false }), { status: 403 }),
    );
    vi.stubGlobal("fetch", fn);
    const before = (await db.select().from(s.decisionTraces)).length;

    await expect(runTutorTurn(db, turnInput("what is a quarter?"))).rejects.toBeInstanceOf(TenantScopeViolation);
    expect(urls).toHaveLength(1);
    expect((await db.select().from(s.decisionTraces)).length).toBe(before);
  });

  it("the deterministic floor stamps tenantAuthorization null — no central check happened, and the trace says so", async () => {
    vi.stubEnv("AI_SVC_URL", AI_SVC_URL);
    vi.stubEnv("NODE_ENV", "test");
    const { fn } = routerFetch(() => Object.assign(new Error("ECONNREFUSED"), { name: "TypeError" }));
    vi.stubGlobal("fetch", fn);
    const d = await runTutorTurn(db, turnInput("what is a quarter?"));
    expect((await outcomeOf(d.traceId)).routing).toMatchObject({ route: "deterministic-fallback", tenantAuthorization: null });
  });

  it("no AI_SVC_URL → no model attempt at all; routing is an explicit not-attempted stamp", async () => {
    vi.stubEnv("AI_SVC_URL", "");
    const fn = vi.fn(async () => { throw new Error("must not be called"); });
    vi.stubGlobal("fetch", fn);
    const d = await runTutorTurn(db, turnInput("what is a quarter?"));
    expect(fn).not.toHaveBeenCalled();
    const outcome = await outcomeOf(d.traceId);
    expect(outcome.servingMode).toBe("deterministic_fallback");
    expect(outcome.servingReason).toBe("no_model_access");
    expect(outcome.routing).toEqual({ route: "not-attempted", reason: "no_model_access" });
  });
});

describe("runTutorTurn — no learner-specific adapter can resolve (retirement is structural)", () => {
  it("with the legacy opt-in, a serving URL and a ready + eval-passed adapter row, the turn still ONLY contacts ai-svc", async () => {
    await seedLegacyAdapterOptIn();
    vi.stubEnv("AI_SVC_URL", AI_SVC_URL);
    vi.stubEnv("NODE_ENV", "test");
    const { fn, urls } = routerFetch((body) => {
      // The governed request carries no adapter, no serving URL, no adapter id.
      const dumped = JSON.stringify(body);
      expect(dumped).not.toContain("lora-");
      expect(dumped).not.toContain(LORA_URL);
      expect(body.model_family).toBeNull();
      return new Response(JSON.stringify(servedBody(String(body.request_id))), { status: 200 });
    });
    vi.stubGlobal("fetch", fn);

    const d = await runTutorTurn(db, turnInput("what is a quarter?"));
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.every((u) => u.startsWith(AI_SVC_URL))).toBe(true);
    expect(urls.some((u) => u.startsWith(LORA_URL))).toBe(false);
    expect((await outcomeOf(d.traceId)).servingModel).toBe("aivo-educore");
  });

  it("with the legacy opt-in and NO ai-svc, the floor answers and no adapter runtime is contacted", async () => {
    await seedLegacyAdapterOptIn();
    vi.stubEnv("AI_SVC_URL", "");
    const fn = vi.fn(async (url: string) => { throw new Error(`must not be called: ${url}`); });
    vi.stubGlobal("fetch", fn);
    const d = await runTutorTurn(db, turnInput("what is a quarter?"));
    expect(fn).not.toHaveBeenCalled();
    expect(d.rung).toBe("deterministic");
  });

  it("the personalization module exports no inference-side adapter resolution", () => {
    const mod = personalization as unknown as Record<string, unknown>;
    expect(mod.resolveAdapter).toBeUndefined();
    expect(mod.evaluateAdapterForServing).toBeUndefined();
  });
});
