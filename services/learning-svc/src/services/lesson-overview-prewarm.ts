import type { OverviewLevelInput } from "@aivo/aivo-intelligence-contracts";
import type { ExpandedLessonSource } from "@aivo/lesson-media";
import { tenants, type Database } from "@aivo/db";
import {
  explanationExtensionFor,
  getAllTemplates,
  getTutorShell,
  lessonSchema,
  standardRenderProfile,
} from "@aivo/lesson-shell";
import { asc, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { learningRouteLog } from "../lib/route-log.js";
import { effectiveReviewStatus } from "./content-review/status.js";
import {
  explainerRenderQueueLimit,
  requestExplainerRender,
  type RenderRequestOutcome,
} from "./explainer-render-jobs.js";
import { ensureExpandedExplanationAsset, explainerVideoModeEnabled } from "./lesson-explanations.js";
import { lessonExplainersEnabledForTenant } from "./lesson-explainer.js";
import { ensureGeneratedOverviewExtension } from "./lesson-overview-extensions.js";
import { overviewLevelForLessonCell } from "./lesson-overview-level.js";
import { lessonContentHash } from "./lesson-script-generator.js";
import { effectiveLessonScriptModeForTenant } from "./lesson-script-mode.js";

const CONTENT_HASH = /^sha256:[a-f0-9]{64}$/;
const ENGLISH = /^en(?:-|$)/i;
const log = learningRouteLog.logger;
export const OVERVIEW_PREWARM_SERVICE = "learning-svc-overview-prewarm";
/**
 * The daily catalog prewarm's safe-cron job name. It is fixed, not per build:
 * packages/scheduling pins every started job against JOB_REGISTRY by name, and
 * a per-revision name could be neither registered nor watched.
 */
export const LESSON_OVERVIEW_CATALOG_PREWARM_JOB = "lesson-overview-catalog-prewarm";

export interface NeutralOverviewInput {
  tenantId: string;
  lesson: ExpandedLessonSource;
  lessonTemplateId: string;
  lessonVersion: number;
  lessonContentHash: string;
  overviewLevel: OverviewLevelInput | null;
  locale: string;
  tutorSlug: string;
  contentScope: string;
}

/** The neutral cell shares the request path's composer and durable render admission. */
export async function prewarmNeutralOverview(
  db: Database,
  input: NeutralOverviewInput,
): Promise<RenderRequestOutcome | null> {
  if (!explainerVideoModeEnabled() || !ENGLISH.test(input.locale) || !CONTENT_HASH.test(input.lessonContentHash)) return null;
  if (!(await lessonExplainersEnabledForTenant(db, input.tenantId))) return null;
  const tutor = getTutorShell(input.tutorSlug);
  if (!tutor || !["global", "tenant:" + input.tenantId].includes(input.contentScope)) return null;

  const assetInput = {
    lesson: input.lesson,
    lessonTemplateId: input.lessonTemplateId,
    lessonVersion: input.lessonVersion,
    lessonContentHash: input.lessonContentHash,
    overviewLevel: input.overviewLevel,
    locale: input.locale,
    renderProfile: standardRenderProfile(),
    pacing: "moderate" as const,
    tutor: { slug: tutor.slug, name: tutor.name, emoji: tutor.emoji },
    purpose: "preview" as const,
    focusStepId: null,
    alreadyExposedStepIds: [],
    contentScope: input.contentScope,
    audioDescriptionPreferred: false,
    log,
  };
  const result = await ensureExpandedExplanationAsset(db, assetInput);
  return result.status === "ready"
    ? requestExplainerRender(db, {
        assetId: result.asset.id,
        tenantId: input.tenantId,
        aheadOfTime: true,
        overviewLevel: input.overviewLevel,
      })
    : null;
}

/** Keys whose prewarm is queued or running; the prepared asset itself is stored in the database. */
const inflight = new Map<string, Promise<void>>();
let tail = Promise.resolve();

/** One best-effort background preparation at a time, independent of the reserve. */
export function queueOverviewPrewarm(key: string, run: () => Promise<unknown>): boolean {
  if (inflight.has(key) || inflight.size >= explainerRenderQueueLimit()) return false;
  const done = tail
    .then(run)
    .then(() => undefined)
    .catch((error: unknown) => {
      log.warn({
        event: "lesson_overview.prewarm_failed",
        errorType: error instanceof Error ? error.name : "unknown",
      }, "overview preparation failed");
    })
    .finally(() => inflight.delete(key));
  tail = done;
  inflight.set(key, tail);
  return true;
}

/** Ask the normal next-start planner to warm its selection after completion commits. */
export function requestCompletionOverviewPrewarm(
  app: FastifyInstance,
  db: Database,
  row: { id: string; tenantId: string | null; learnerId: string; status: string | null; sessionData: unknown } | undefined,
): boolean {
  if (!row || row.status !== "COMPLETED" || !row.tenantId || !explainerVideoModeEnabled()) return false;
  const tutorSlug = (row.sessionData as { lessonShell?: { tutorSlug?: unknown } } | null)?.lessonShell?.tutorSlug;
  if (typeof tutorSlug !== "string" || !getTutorShell(tutorSlug)) return false;
  const { tenantId, learnerId } = row;
  return queueOverviewPrewarm("completion:" + row.id, async () => {
    if (!(await lessonExplainersEnabledForTenant(db, tenantId))) return;
    const { expectedInternalServiceToken } = await import("../lib/tenant.js");
    const token = expectedInternalServiceToken();
    const result = await app.inject({
      method: "POST",
      url: "/api/learning/lesson-shell/prepare",
      headers: {
        "x-internal-service": OVERVIEW_PREWARM_SERVICE,
        ...(token ? { "x-service-token": token } : {}),
        "x-tenant-id": tenantId,
      },
      payload: { learnerId, tutorSlug, mode: "lesson", overviewPrewarm: true },
    });
    if (result.statusCode === 401 || result.statusCode === 403) {
      log.warn({ event: "lesson_overview.prewarm_unauthorized", statusCode: result.statusCode }, "overview preparation service was refused");
    }
  });
}

export function generatedOverviewPreparationEnabled(): boolean {
  return explainerVideoModeEnabled() || process.env.AIVO_GENERATED_OVERVIEW_EXTENSIONS === "true";
}

export interface GeneratedOverviewCandidate {
  template: unknown;
  contentHash: string | null;
  deliveryLevel: string;
  readingDemand: string | null;
  locale: string;
  tutorSlug: string;
}

export async function prewarmGeneratedOverview(
  db: Database,
  candidate: GeneratedOverviewCandidate,
  scope: { tenantId: string; contentScope: string },
): Promise<RenderRequestOutcome | null> {
  if (!generatedOverviewPreparationEnabled() || !ENGLISH.test(candidate.locale)) return null;
  const template = candidate.template as { id?: unknown; version?: unknown; lesson?: unknown } | null;
  if (!template || typeof template.id !== "string" || typeof template.version !== "number") return null;
  const level = overviewLevelForLessonCell(candidate);
  const lesson = lessonSchema.safeParse(template.lesson);
  if (!level || !lesson.success || !candidate.contentHash || lessonContentHash(template) !== candidate.contentHash) return null;
  if (!["global", "tenant:" + scope.tenantId].includes(scope.contentScope)) return null;
  if (!(await lessonExplainersEnabledForTenant(db, scope.tenantId))) return null;
  const lessonScriptMode = effectiveLessonScriptModeForTenant(scope.tenantId);
  if (lessonScriptMode !== "authored_only") {
    await ensureGeneratedOverviewExtension(db, {
      lesson: lesson.data,
      lessonContentHash: candidate.contentHash,
      overviewLevel: level,
      locale: candidate.locale,
      tenantId: scope.tenantId,
      lessonScriptMode,
    });
  }
  return prewarmNeutralOverview(db, {
    ...scope,
    lesson: lesson.data,
    lessonTemplateId: template.id,
    lessonVersion: template.version,
    lessonContentHash: candidate.contentHash,
    overviewLevel: level,
    locale: candidate.locale,
    tutorSlug: candidate.tutorSlug,
  });
}

/** Catalog templates and promoted program cells are global, and need one actual tenant for admission accounting. */
export async function overviewCatalogTenant(db: Database): Promise<string | null> {
  const rows = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.status, "active")).orderBy(asc(tenants.id));
  for (const row of rows) if (await lessonExplainersEnabledForTenant(db, row.id)) return row.id;
  return null;
}

export async function prewarmReviewedAuthoredOverviews(db: Database): Promise<{ status: "ok" | "partial"; sent: number; failed: number }> {
  const outcome = { status: "ok" as "ok" | "partial", sent: 0, failed: 0 };
  if (!explainerVideoModeEnabled()) return outcome;
  const tenantId = await overviewCatalogTenant(db);
  if (!tenantId) return outcome;
  for (const template of getAllTemplates()) {
    const authored = explanationExtensionFor(template.id, template.version);
    if (!authored) continue;
    try {
      if (await effectiveReviewStatus(db, "explanation_extension", authored.extensionId) !== "reviewed") continue;
      const result = await prewarmNeutralOverview(db, {
        tenantId,
        contentScope: "global",
        lesson: template.lesson,
        lessonTemplateId: template.id,
        lessonVersion: template.version,
        lessonContentHash: lessonContentHash(template),
        overviewLevel: null,
        locale: "en",
        tutorSlug: template.tutorSlug,
      });
      if (result && result.status !== "unavailable" && !result.coalesced) outcome.sent++;
      if (result?.status === "unavailable" && ["capacity_exhausted", "render_quota_exhausted"].includes(result.reasonCode)) break;
    } catch {
      outcome.status = "partial";
      outcome.failed++;
    }
  }
  return outcome;
}
