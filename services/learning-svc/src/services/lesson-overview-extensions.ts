import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type {
  GeneratedOverviewExtensionWire,
  OverviewLevelInput,
  OverviewLevelInputWire,
} from "@aivo/aivo-intelligence-contracts";
import { generatedOverviewExtensionWireSchema, overviewLevelInputSchema } from "@aivo/aivo-intelligence-contracts/schema";
import { lessonOverviewExtensions, type Database } from "@aivo/db";
import { findForbiddenVocabulary } from "@aivo/lesson-media";
import { isScoredKind, type Lesson } from "@aivo/lesson-shell";
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { and, eq, isNull, lt, or } from "drizzle-orm";

const FLAG = "AIVO_GENERATED_OVERVIEW_EXTENSIONS";
const LEASE_MS = 120_000;
const RETRY_WAIT_MS = 3_600_000;
const DIGEST = /^sha256:[a-f0-9]{64}$/;
const EMAIL_ADDRESS = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

type EnvSource = Record<string, string | undefined>;
type GeneratedLessonScriptMode = "llm_required" | "llm_preferred" | "llm_test_bridge";

export interface GeneratedOverviewCell {
  lessonContentHash: string;
  overviewLevel: OverviewLevelInput | null | undefined;
  locale: string;
}

interface LessonOverviewRequest {
  tenant_id: string;
  lesson_content_hash: string;
  level: OverviewLevelInputWire;
  locale: string;
  lesson_script_mode: GeneratedLessonScriptMode;
  lesson: ReviewedOverviewLesson;
}

export interface ReviewedOverviewLesson {
  title: string;
  objective: string;
  facts: string[];
  item_prompts: string[];
  item_answers?: string[];
}

export interface GeneratedOverviewClient {
  extend(input: LessonOverviewRequest): Promise<unknown>;
  verify(input: LessonOverviewRequest & { extension: GeneratedOverviewExtensionWire }): Promise<unknown>;
}

function normalizedCell(input: GeneratedOverviewCell) {
  const level = overviewLevelInputSchema.safeParse(input.overviewLevel);
  const locale = input.locale.trim().toLowerCase();
  if (!level.success || !DIGEST.test(input.lessonContentHash) || locale.length > 63 || !/^en(?:-[a-z0-9]{2,8})*$/.test(locale)) {
    return null;
  }
  return {
    lessonContentHash: input.lessonContentHash,
    deliveryLevel: level.data.deliveryLevel,
    readingDemand: level.data.readingDemand,
    locale,
  };
}

function cellWhere(cell: NonNullable<ReturnType<typeof normalizedCell>>) {
  return and(
    eq(lessonOverviewExtensions.lessonContentHash, cell.lessonContentHash),
    eq(lessonOverviewExtensions.deliveryLevel, cell.deliveryLevel),
    cell.readingDemand === null
      ? isNull(lessonOverviewExtensions.readingDemand)
      : eq(lessonOverviewExtensions.readingDemand, cell.readingDemand),
    eq(lessonOverviewExtensions.locale, cell.locale),
  );
}

function ownedClient(env: EnvSource): GeneratedOverviewClient | null {
  const origin = env.AI_SVC_URL;
  if (!origin) return null;
  async function call(action: "extend" | "verify", body: LessonOverviewRequest) {
    const result = await fetch(new URL(`/api/ai/lesson-overview/${action}`, origin), {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Internal-Auth": internalSenderSecret("INTERNAL_AI_TOKEN") },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(35_000),
    });
    if (!result.ok) return null;
    return result.json() as Promise<unknown>;
  }
  return { extend: (input) => call("extend", input), verify: (input) => call("verify", input) };
}

function modelLesson(lesson: Lesson): ReviewedOverviewLesson {
  const facts = [
    lesson.why, lesson.byEnd, ...lesson.already,
    ...lesson.steps.filter((step) => step.kind === "teach").flatMap((step) => [
      step.prompt,
      ...(step.chunks ?? []),
    ]),
  ].map((part) => part.trim()).filter(Boolean);
  const items = lesson.steps.filter((step) => isScoredKind(step.kind));
  const itemPrompts = items.map((step) => step.prompt.trim()).filter(Boolean);
  const itemAnswers = items.flatMap((step) => step.choices?.filter((choice) => choice.correct).map((choice) => choice.t) ?? []);
  return { title: lesson.title, objective: lesson.objective, facts, item_prompts: itemPrompts, item_answers: itemAnswers };
}

function safeModelLesson(lesson: ReviewedOverviewLesson): ReviewedOverviewLesson | null {
  const { title, objective, facts, item_prompts, item_answers = [] } = lesson;
  const prose = [title, objective, ...facts, ...item_prompts, ...item_answers];
  if (facts.length === 0 || item_prompts.length > 36 || item_answers.length > 36 ||
      prose.some((part) => !part.trim() || part.length > 1200 || findForbiddenVocabulary(part) || EMAIL_ADDRESS.test(part))) {
    return null;
  }
  return { title, objective, facts: facts.slice(0, 36), item_prompts, item_answers };
}

function featureEnabled(env: EnvSource): boolean {
  return env[FLAG]?.trim().toLowerCase() === "true";
}

export async function readVerifiedOverviewExtension(
  db: Database,
  input: GeneratedOverviewCell,
  env: EnvSource = process.env,
): Promise<GeneratedOverviewExtensionWire | null> {
  const cell = normalizedCell(input);
  if (!cell || !featureEnabled(env)) return null;
  const [row] = await db.select({ extension: lessonOverviewExtensions.extension })
    .from(lessonOverviewExtensions)
    .where(and(cellWhere(cell), eq(lessonOverviewExtensions.status, "verified")))
    .limit(1);
  const parsed = generatedOverviewExtensionWireSchema.safeParse(row?.extension);
  return parsed.success && parsed.data.verification.status === "verified" ? parsed.data : null;
}

function rejectedDraft(draft: GeneratedOverviewExtensionWire): GeneratedOverviewExtensionWire {
  return { ...draft, verification: { ...draft.verification, status: "rejected" } };
}

/**
 * Write and verify once per lesson cell. The expiring claim is stored in the
 * database so concurrent prewarm producers share the result and a crashed
 * process cannot publish over a replacement claim.
 */
export async function ensureGeneratedOverviewExtension(
  db: Database,
  input: GeneratedOverviewCell & {
    tenantId: string;
    lessonScriptMode: GeneratedLessonScriptMode;
  } & ({ lesson: Lesson } | { reviewedStudioLesson: ReviewedOverviewLesson }),
  opts: { env?: EnvSource; client?: GeneratedOverviewClient } = {},
): Promise<GeneratedOverviewExtensionWire | null> {
  const env = opts.env ?? process.env;
  const cell = normalizedCell(input);
  if (!cell || !featureEnabled(env) || input.lessonScriptMode === "llm_test_bridge") return null;
  const client = opts.client ?? ownedClient(env);
  const lesson = safeModelLesson("lesson" in input ? modelLesson(input.lesson) : input.reviewedStudioLesson);
  if (!client || !lesson) return null;

  const now = new Date();
  const leaseToken = randomUUID();
  const claim = { status: "processing", leaseToken, leaseExpiresAt: new Date(now.getTime() + LEASE_MS), updatedAt: now };
  const [claimed] = await db.insert(lessonOverviewExtensions).values({ ...cell, ...claim })
    .onConflictDoUpdate({
      target: [lessonOverviewExtensions.lessonContentHash, lessonOverviewExtensions.deliveryLevel, lessonOverviewExtensions.readingDemand, lessonOverviewExtensions.locale],
      set: { ...claim, extension: null },
      setWhere: or(
        and(eq(lessonOverviewExtensions.status, "processing"), lt(lessonOverviewExtensions.leaseExpiresAt, now)),
        and(eq(lessonOverviewExtensions.status, "not_run"), lt(lessonOverviewExtensions.updatedAt, new Date(now.getTime() - RETRY_WAIT_MS))),
      ),
    })
    .returning({ id: lessonOverviewExtensions.id });
  if (!claimed) return readVerifiedOverviewExtension(db, input, env);

  const level = { delivery_level: cell.deliveryLevel, reading_demand: cell.readingDemand, source: "lesson_cell" } as const;
  const { item_answers, ...writerLesson } = lesson;
  const request = {
    tenant_id: input.tenantId,
    lesson_content_hash: cell.lessonContentHash,
    level,
    locale: cell.locale,
    lesson_script_mode: input.lessonScriptMode,
  };
  let result: GeneratedOverviewExtensionWire | null = null;
  try {
    const draft = generatedOverviewExtensionWireSchema.safeParse(await client.extend({ ...request, lesson: writerLesson }));
    if (draft.success && draft.data.verification.status === "not_run" &&
        draft.data.lesson_content_hash === cell.lessonContentHash && draft.data.locale === cell.locale &&
        isDeepStrictEqual(draft.data.level, level)) {
      result = rejectedDraft(draft.data);
      const reviewed = generatedOverviewExtensionWireSchema.safeParse(await client.verify({
        ...request, lesson: { ...writerLesson, item_answers }, extension: draft.data,
      }));
      if (reviewed.success && reviewed.data.verification.status !== "not_run" && isDeepStrictEqual({
        ...reviewed.data,
        provenance: { ...reviewed.data.provenance, verifier_model_ref: draft.data.provenance.verifier_model_ref },
        verification: draft.data.verification,
      }, draft.data)) {
        result = reviewed.data;
      }
    }
  } catch {
    // An unavailable writer leaves a retryable cell. An unavailable verifier
    // keeps the writer's draft with a rejected disposition.
  }
  const [written] = await db.update(lessonOverviewExtensions)
    .set({ extension: result, status: result?.verification.status ?? "not_run", leaseToken: null, leaseExpiresAt: null, updatedAt: new Date() })
    .where(and(eq(lessonOverviewExtensions.id, claimed.id), eq(lessonOverviewExtensions.leaseToken, leaseToken)))
    .returning({ id: lessonOverviewExtensions.id });
  return written && result?.verification.status === "verified" ? result : null;
}
