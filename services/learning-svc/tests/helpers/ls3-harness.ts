/**
 * LS-3 route-test harness: the real app over Postgres, ai-svc stubbed at the
 * HTTP seam (`fetch` to `/api/ai/generate`), every request ai-svc receives
 * and every route log line captured, synthetic learners, and the kit's
 * aivo.lesson.v1 examples as model replies.
 *
 * LABEL: every reply the stub returns is an AUTHORED fixture (the vendored
 * kit's `examples/*.lesson.json`, or a variant of one written in a test).
 * Nothing here is model output, and no suite that uses this harness says
 * anything about a model's behaviour.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { bootHarness, call, seedFamily, type CallResult, type Family, type Harness, type SeedOptions } from "./k12-7-harness.js";

const HERE = dirname(fileURLToPath(import.meta.url));
export const KIT_EXAMPLES = resolve(HERE, "../../../../packages/lesson-studio/kit/examples");
export const KIT_NAMES = ["growth-table", "growth-pieces", "hat-retell", "lever-trial", "rectangle-design", "rhythm-listen", "timetable-evidence"] as const;
export type KitName = (typeof KIT_NAMES)[number];

export const SERVICE_TOKEN = "ls3-internal-token";
export const BASE = "/api/learning/lesson-studio";

export function kitLesson(name: KitName): any {
  return JSON.parse(readFileSync(resolve(KIT_EXAMPLES, `${name}.lesson.json`), "utf8"));
}
export function kitRequest(name: KitName): any {
  return JSON.parse(readFileSync(resolve(KIT_EXAMPLES, `${name}.request.json`), "utf8")).context;
}

/** What the stub was sent, and how it answered. */
export interface AiExchange {
  body: any;
  raw: string;
  status: number;
}

export type AiHandler = (body: any, index: number) => Response | Promise<Response>;

export interface Ls3Harness {
  h: Harness;
  ai: AiExchange[];
  logLines: string[];
  /** Replace the ai-svc stub (each call gets the request body and its 0-based index). */
  setAi: (handler: AiHandler) => void;
  close: () => Promise<void>;
}

const realFetch = globalThis.fetch;

/** ai-svc's 200 for an accepted LESSON_STUDIO_V1 call: `content` is the reply text. */
export function aiAccepted(lesson: unknown, over: { modelVersion?: string; providerRequestId?: string; promptVersion?: string } = {}): Response {
  const content = typeof lesson === "string" ? lesson : JSON.stringify(lesson);
  return new Response(
    JSON.stringify({
      content,
      model: "stub-model",
      serving: {
        studio: {
          content_type: "LESSON_STUDIO_V1",
          outcome: "accepted",
          repair_eligible: false,
          issues: [],
          violations: [],
          attempt: 1,
          model_calls: 1,
          model: "stub-model",
          model_version: over.modelVersion ?? "stub-model-2026-11",
          model_version_source: "provider_response",
          provider_request_id: over.providerRequestId ?? `req_${randomUUID().slice(0, 12)}`,
          provider_request_id_source: "provider_response",
          receipt_id: `rcpt_${randomUUID().slice(0, 12)}`,
          prompt: { version: over.promptVersion ?? "lesson-studio/1.0.0", system_sha256: "a".repeat(64), user_sha256: "b".repeat(64), system_prompt_sha256: "c".repeat(64) },
          schema: { version: "aivo.lesson.v1", sha256: "d".repeat(64) },
          content_sha256: "e".repeat(64),
          canonical_content_sha256: "f".repeat(64),
          reconciled: { grade_target: "match" },
        },
      },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

/** ai-svc's 502 for a repairable mismatch. */
export function aiRepairable(issues: string[], outcome = "structural_mismatch"): Response {
  return new Response(
    JSON.stringify({ detail: { error: { code: `lesson_studio_${outcome}`, message: "stub", studio: { outcome, repair_eligible: true, issues, violations: [{ path: "$", rule: issues[0] ?? "schema" }], model: "stub-model", model_version: "stub-model-2026-11", provider_request_id: `req_${randomUUID().slice(0, 12)}`, receipt_id: `rcpt_${randomUUID().slice(0, 12)}` } } } }),
    { status: 502, headers: { "content-type": "application/json" } },
  );
}

/** ai-svc's 503 for a stopped call (refused, safety_denied, privacy_denied, truncated, unavailable). */
export function aiStopped(outcome: string): Response {
  return new Response(JSON.stringify({ detail: { error: { code: `lesson_studio_${outcome}`, studio: { outcome, repair_eligible: false, issues: [], violations: [] } } } }), {
    status: 503,
    headers: { "content-type": "application/json" },
  });
}

/** The kit lesson whose tools match the request's allowed tools and step count. */
export function kitReplyFor(body: any): Response {
  const context = body?.studio_request?.context ?? {};
  const tools: string[] = context.allowedTools ?? [];
  const match = KIT_NAMES.find((name) => {
    const lesson = kitLesson(name);
    return lesson.steps.length === context.stepCount && lesson.steps.every((s: any) => tools.includes(s.tool)) && JSON.stringify([...new Set(lesson.steps.map((s: any) => s.tool))].sort()) === JSON.stringify([...tools].sort());
  });
  return match ? aiAccepted(kitLesson(match)) : aiStopped("unavailable");
}

export async function bootLs3(): Promise<Ls3Harness> {
  process.env.NODE_ENV = "test";
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_required";
  process.env.AIVO_FEATURE_GENERATED_LESSONS = "true";
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  delete process.env.AIVO_KILL_GENERATED_LESSONS;
  const h = await bootHarness();
  const ai: AiExchange[] = [];
  let handler: AiHandler = (body) => kitReplyFor(body);
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = typeof input === "string" ? input : input?.url ?? String(input);
    if (url.includes("/api/ai/generate")) {
      const raw = String(init?.body ?? "");
      const body = JSON.parse(raw);
      const res = await handler(body, ai.length);
      ai.push({ body, raw, status: res.status });
      return res;
    }
    return new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 });
  }) as typeof fetch;
  const logLines: string[] = [];
  const { learningRouteLog } = await import("../../src/lib/route-log.js");
  const real = learningRouteLog.logger;
  learningRouteLog.logger = new Proxy(real, {
    get(target, prop, receiver) {
      if (prop === "info" || prop === "warn" || prop === "error" || prop === "debug") {
        return (...args: unknown[]) => {
          logLines.push(JSON.stringify(args, (_k, v) => (v instanceof Error ? { name: v.name, message: v.message } : v)));
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });
  return {
    h,
    ai,
    logLines,
    setAi: (next) => {
      handler = next;
    },
    close: async () => {
      globalThis.fetch = realFetch;
      learningRouteLog.logger = real;
      await h.close();
    },
  };
}

/** A synthetic learner; `grade` is the enrolled grade. */
export function learner(h: Harness, opts: SeedOptions = {}): Promise<Family> {
  return seedFamily(h, { label: "ls3", ...opts });
}

export const ALL_MODES = ["type", "ink", "aac", "dictate", "manipulate", "partner"];

/** A second learner in the same tenant and family (same parent), so the two share a scope family. */
export async function siblingLearner(h: Harness, fam: Family, opts: { grade?: string; activeAccommodations?: string[] } = {}): Promise<Family> {
  const { users, learners, brainStates, learnerProfiles } = h.dbm;
  const grade = opts.grade ?? fam.grade;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const alignment = { grade_band: grade, delivery_level: grade };
  const [child] = await h.db.insert(users).values({ tenantId: fam.tenantId, name: "Synthetic Sibling", email: `ls3-s-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [row] = await h.db.insert(learners).values({ tenantId: fam.tenantId, userId: child.id, parentId: fam.parentId, name: "Synthetic Sibling", gradeLevel: grade, curriculumAlignment: alignment } as any).returning();
  await h.db.insert(brainStates).values({ tenantId: fam.tenantId, learnerId: row.id, masteryLevels: {}, functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: opts.activeAccommodations ?? [], curriculumAlignment: alignment, approvalStatus: "approved", version: 1 } as any);
  await h.db.insert(learnerProfiles).values({ learnerId: row.id, tenantId: fam.tenantId, thetaPlacement: 0, subjectThetas: {} } as any);
  const { signJWT } = await import("@aivo/security");
  return { ...fam, learnerId: row.id, childUserId: child.id, learnerToken: await signJWT({ sub: child.id, tenantId: fam.tenantId, role: "LEARNER", learnerId: row.id }), grade };
}

/** The internal prepare body of a kit example's request, for one learner. */
export function kitAssignment(fam: Family, name: KitName, over: Record<string, any> = {}): Record<string, any> {
  const ctx = kitRequest(name);
  const assets = name === "rhythm-listen"
    ? {
        audio: {
          beat_pair: {
            status: "ready",
            clips: [
              { label: "Play rhythm A", uri: "/aivo-studios/rhythm-a.wav", text: "Rhythm A: a short pattern of claps." },
              { label: "Play rhythm B", uri: "/aivo-studios/rhythm-b.wav", text: "Rhythm B: a short pattern of claps." },
            ],
          },
        },
      }
    : undefined;
  const slug = String(ctx.subject).toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
  return {
    learnerId: fam.learnerId,
    assignmentId: `asg-${name}`,
    occurrenceId: `occ-${name}-1`,
    tutorSlug: "nova",
    objective: { id: `obj-${name}`, version: "1", text: ctx.objective, graphSkillId: null, standardCodes: [] },
    rubric: { id: `rub-${name}`, version: "1", criteria: ctx.rubricCriteria.map((text: string, i: number) => ({ id: `c${i + 1}`, text })), allowedModes: ALL_MODES },
    plan: {
      subject: ctx.subject,
      subjectSlug: slug.slice(0, 60) || "subject",
      targetGrade: ctx.targetGrade,
      stepCount: ctx.stepCount,
      allowedTools: ctx.allowedTools,
      ...(ctx.maxChoices ? { maxChoices: ctx.maxChoices } : {}),
      language: ctx.language,
      audienceBand: ctx.audienceBand,
      ...(ctx.priorEvidence ? { priorEvidence: ctx.priorEvidence } : {}),
      supports: ctx.supports,
      ...(ctx.sourceMaterials ? { sourceMaterials: ctx.sourceMaterials } : {}),
      ...(assets ? { resources: assets } : {}),
    },
    ...over,
  };
}

/** The growth objective and rubric both presentations share (same grade, objective and rubric). */
export const GROWTH_KEY = {
  contract: "aivo.studio-host-key.v1",
  quantities: [
    { referent: ["mint"], value: 4, unit: "cm" },
    { referent: ["basil"], value: 3, unit: "cm" },
  ],
  disclosures: ["mint grew more", "choose mint"],
};

export function growthAssignment(fam: Family, presentation: "growth-table" | "growth-pieces", over: Record<string, any> = {}): Record<string, any> {
  const base = kitAssignment(fam, presentation);
  return {
    ...base,
    assignmentId: "asg-plant-growth",
    occurrenceId: `occ-plant-growth-${presentation}`,
    objective: { ...base.objective, id: "obj-plant-growth" },
    rubric: { ...base.rubric, id: "rub-plant-growth" },
    scoring: GROWTH_KEY,
    plan: { ...base.plan, subjectSlug: "math" },
    ...over,
  };
}

export async function authorize(t: Ls3Harness, body: Record<string, any>): Promise<CallResult> {
  const res = await t.h.app.inject({ method: "POST", url: `${BASE}/internal/assignments`, headers: { "x-service-token": SERVICE_TOKEN, "x-internal-service": "ls3-test" }, payload: body });
  let parsed: any = null;
  try {
    parsed = res.json();
  } catch {
    parsed = res.body;
  }
  return { status: res.statusCode, body: parsed, raw: String(res.body) };
}

export function prepareStudio(t: Ls3Harness, fam: Family, body: Record<string, any>, token = fam.parentToken): Promise<CallResult> {
  return call(t.h, token, "POST", `${BASE}/prepare`, { learnerId: fam.learnerId, ...body });
}

/** Authorize then prepare; asserts the prepare served a sequence. */
export async function authorizeAndPrepare(t: Ls3Harness, fam: Family, body: Record<string, any>): Promise<CallResult> {
  const auth = await authorize(t, body);
  assert.equal(auth.status, 200, auth.raw.slice(0, 400));
  return prepareStudio(t, fam, { assignmentId: body.assignmentId, occurrenceId: body.occurrenceId });
}

/** Rows of a table by column equality (synthetic test values only). */
export async function rows(t: Ls3Harness, table: string, where: Record<string, string>): Promise<any[]> {
  const clause = Object.entries(where)
    .map(([k, v]) => `${k} = '${String(v).replace(/'/g, "''")}'`)
    .join(" and ");
  const res = await t.h.db.execute(t.h.orm.sql.raw(`select * from ${table} where ${clause}`));
  return Array.isArray(res) ? res : (res.rows ?? []);
}

export { call, type CallResult, type Family };
