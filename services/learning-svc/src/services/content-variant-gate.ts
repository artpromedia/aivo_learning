/**
 * Certified authored-variant gate (migration 0232) — the authored_only
 * counterpart of the generated-lesson leveling promise.
 *
 * When a learner's resolved reading demand sits below the enrolled-grade
 * target, an authored lesson may serve only as:
 *   1. a CERTIFIED variant from authored_variant_certifications (measured
 *      readability, answer key preserved, human-reviewed), or
 *   2. the default template WHEN its MEASURED Flesch-Kincaid grade stays
 *      within tolerance of the learner's reading demand, or
 *   3. a typed `content_variant_unavailable` refusal that queues exactly one
 *      open content_variant_requests row — never a silently-served
 *      high-reading-demand passage, and NEVER a lowered curriculum target.
 */
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  authoredVariantCertifications,
  contentVariantRequests,
  type AuthoredVariantCertificationRow,
} from "@aivo/db";
import { getTemplateById, type LessonTemplate } from "@aivo/lesson-shell";
import { decideServingLocale, lessonSubjectsFor } from "./instructional-locale.js";

/**
 * FK grades the served text may exceed the learner's reading-demand grade
 * by before the serve is refused — the same tolerance the generation-side
 * readability gate applies (quality_gate.py readability_ceiling).
 */
export const READING_DEMAND_TOLERANCE_FK = 1.5;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

export interface CertifiedVariantKey {
  tutorSlug: string;
  skillCode: string;
  targetGrade: string;
  /** The learner's resolved reading demand (grade band, e.g. "2"). */
  readingDemand: string;
  locale: string;
  /** Learner's response mode; 'any'-mode certifications always qualify. */
  responseMode: string;
}

export interface CertifiedVariant {
  row: AuthoredVariantCertificationRow;
  template: LessonTemplate;
}

/** Grade band → numeric rung for coverage checks (K = 0 … 12 = 12). */
export function gradeNumberOf(grade: string | null | undefined): number | null {
  if (grade == null) return null;
  const raw = String(grade).trim().toUpperCase();
  if (raw === "K") return 0;
  if (/^\d{1,2}$/.test(raw)) {
    const n = Number(raw);
    return n >= 0 && n <= 12 ? n : null;
  }
  return null;
}

/**
 * Whether a certification's reading-demand band covers a learner's reading
 * demand: exact single band ("4") or an inclusive range ("3-5", "K-2").
 * Unparseable bands cover nothing — a certification must say what it is.
 */
export function bandCoversGrade(band: string, grade: string): boolean {
  const g = gradeNumberOf(grade);
  if (g == null) return false;
  const trimmed = String(band).trim();
  const range = /^(K|\d{1,2})\s*-\s*(K|\d{1,2})$/i.exec(trimmed);
  if (range) {
    const lo = gradeNumberOf(range[1]);
    const hi = gradeNumberOf(range[2]);
    if (lo == null || hi == null) return false;
    return g >= Math.min(lo, hi) && g <= Math.max(lo, hi);
  }
  const single = gradeNumberOf(trimmed);
  return single != null && single === g;
}

/**
 * The locale a certified-variant key may carry (K-T0): the requested one
 * when the tutor's subject(s) are certified in it, English otherwise — the
 * same per-subject gate as the prepare state. A certified locale is matched
 * against that locale's certified rows (its localized variants); an
 * uncertified one is matched against English rows, never against a row
 * stamped with a language the subject is not certified in.
 */
export function certifiedVariantLocaleFor(locale: string | null | undefined, tutorSlug: string): string {
  return decideServingLocale({
    path: "certified_variant_key",
    requestedLocale: String(locale ?? "").trim().toLowerCase(),
    subjects: lessonSubjectsFor(tutorSlug),
  }).servedLocale;
}

/**
 * Resolve the certified variant to serve for one matrix key, or null.
 *
 * Only `certificationStatus = 'certified'` rows qualify, and a row counts
 * only when its templateId resolves to a servable template — a certification
 * pointing at nothing is treated as absent, not served blind. Preference
 * order: exact reading-demand band over covering range, exact response mode
 * over 'any', then newest review.
 */
export async function selectCertifiedVariant(
  db: DbLike,
  requestedKey: CertifiedVariantKey,
): Promise<CertifiedVariant | null> {
  const key: CertifiedVariantKey = {
    ...requestedKey,
    locale: certifiedVariantLocaleFor(requestedKey.locale, requestedKey.tutorSlug),
  };
  const responseModes = key.responseMode === "any" ? ["any"] : [key.responseMode, "any"];
  const rows = (await db
    .select()
    .from(authoredVariantCertifications)
    .where(
      and(
        eq(authoredVariantCertifications.tutorSlug, key.tutorSlug),
        eq(authoredVariantCertifications.skillCode, key.skillCode),
        eq(authoredVariantCertifications.targetGrade, key.targetGrade),
        eq(authoredVariantCertifications.locale, key.locale),
        inArray(authoredVariantCertifications.responseMode, responseModes),
        eq(authoredVariantCertifications.certificationStatus, "certified"),
      ),
    )
    .orderBy(desc(authoredVariantCertifications.updatedAt))) as AuthoredVariantCertificationRow[];

  const covering = rows.filter((r) => bandCoversGrade(r.readingDemandBand, key.readingDemand));
  covering.sort((a, b) => {
    const exactBand =
      Number(b.readingDemandBand.trim() === key.readingDemand) -
      Number(a.readingDemandBand.trim() === key.readingDemand);
    if (exactBand !== 0) return exactBand;
    const exactMode = Number(b.responseMode === key.responseMode) - Number(a.responseMode === key.responseMode);
    if (exactMode !== 0) return exactMode;
    return 0; // updatedAt DESC order from the query is preserved (stable sort)
  });

  for (const row of covering) {
    const template = getTemplateById(row.templateId);
    if (template) return { row, template };
  }
  return null;
}

/**
 * Queue one open content_variant_requests row for a missing certified
 * variant. Idempotent via the partial unique open-row index
 * (uq_content_variant_request_open + onConflictDoNothing): a retried
 * prepare re-uses the existing open request instead of duplicating it.
 * Returns the open row's id (fresh or pre-existing) for the learner-facing
 * reference, or null when even the read-back failed.
 */
export async function queueContentVariantRequest(
  db: DbLike,
  args: {
    tenantId: string | null;
    learnerId: string | null;
    key: CertifiedVariantKey;
    reason: string;
    requestedBy?: string | null;
    lessonSessionId?: string | null;
  },
): Promise<{ id: string | null }> {
  // The request row names the variant that would serve: the same gated locale.
  const key: CertifiedVariantKey = {
    ...args.key,
    locale: certifiedVariantLocaleFor(args.key.locale, args.key.tutorSlug),
  };
  await db
    .insert(contentVariantRequests)
    .values({
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      tutorSlug: key.tutorSlug,
      skillCode: key.skillCode,
      targetGrade: key.targetGrade,
      readingDemandBand: key.readingDemand,
      locale: key.locale,
      responseMode: key.responseMode,
      status: "queued",
      reason: args.reason,
      requestedBy: args.requestedBy ?? null,
      lessonSessionId: args.lessonSessionId ?? null,
    })
    // Arbiter = the PARTIAL open-row unique index. The installed drizzle
    // emits the index predicate only through the legacy `where` key
    // (`targetWhere` renders no predicate → "no unique or exclusion
    // constraint matching the ON CONFLICT specification").
    .onConflictDoNothing({
      target: [
        contentVariantRequests.tutorSlug,
        contentVariantRequests.skillCode,
        contentVariantRequests.targetGrade,
        contentVariantRequests.readingDemandBand,
        contentVariantRequests.locale,
        contentVariantRequests.responseMode,
      ],
      where: sql`"status" IN ('queued', 'generating', 'review')`,
    });
  const [open] = await db
    .select({ id: contentVariantRequests.id })
    .from(contentVariantRequests)
    .where(
      and(
        eq(contentVariantRequests.tutorSlug, key.tutorSlug),
        eq(contentVariantRequests.skillCode, key.skillCode),
        eq(contentVariantRequests.targetGrade, key.targetGrade),
        eq(contentVariantRequests.readingDemandBand, key.readingDemand),
        eq(contentVariantRequests.locale, key.locale),
        eq(contentVariantRequests.responseMode, key.responseMode),
        inArray(contentVariantRequests.status, ["queued", "generating", "review"]),
      ),
    )
    .orderBy(desc(contentVariantRequests.createdAt))
    .limit(1);
  return { id: open?.id ?? null };
}

/**
 * Pure serve/refuse decision for the default authored template when no
 * certified variant exists. A refusal requires a MEASURED breach: an
 * unmeasurable text (null) always serves — the gate never blocks on its own
 * failure to measure.
 */
export function authoredServeDecision(args: {
  readingDemand: string;
  targetGrade: string;
  measuredReadability: number | null;
}): "serve" | "refuse" {
  const demand = gradeNumberOf(args.readingDemand);
  const target = gradeNumberOf(args.targetGrade);
  if (demand == null || target == null || demand >= target) return "serve";
  if (args.measuredReadability == null) return "serve";
  return args.measuredReadability > demand + READING_DEMAND_TOLERANCE_FK ? "refuse" : "serve";
}

export type AuthoredServePlan =
  | {
      strategy: "certified_variant";
      targetObjectiveSkillId: string;
      targetGrade: string;
      deliveryLevel: string;
      variant: CertifiedVariant;
      fallbackReason: null;
    }
  | {
      strategy: "bridge_fallback";
      targetObjectiveSkillId: string;
      targetGrade: string;
      deliveryLevel: string;
      bridgeSkillId: string | null;
      fallbackReason: "certified_variant_unavailable_fallback_bridge";
      queuedRequestId: string | null;
    };

/**
 * WS2.4: Authored-mode serving selection.
 *
 * Always prefers a CERTIFIED variant of the enrolled-grade `targetObjective`
 * leveled to `deliveryLevel`. Falls back to a lower-grade bridge skill ONLY
 * when no certified variant exists, queuing a variant request and recording
 * the explicit reason (`certified_variant_unavailable_fallback_bridge`).
 */
export async function selectAuthoredServePlan(args: {
  db?: DbLike;
  tutorSlug: string;
  targetObjectiveSkillId: string;
  targetGrade: string;
  deliveryLevel: string;
  locale: string;
  responseMode: string;
  fallbackBridgeSkillId: string | null;
  tenantId?: string | null;
  learnerId?: string | null;
  selectVariant?: (key: CertifiedVariantKey) => Promise<CertifiedVariant | null>;
  queueRequest?: (key: CertifiedVariantKey, reason: string) => Promise<{ id: string | null }>;
}): Promise<AuthoredServePlan> {
  const key: CertifiedVariantKey = {
    tutorSlug: args.tutorSlug,
    skillCode: args.targetObjectiveSkillId,
    targetGrade: args.targetGrade,
    readingDemand: args.deliveryLevel,
    locale: args.locale,
    responseMode: args.responseMode,
  };

  const variant = args.selectVariant
    ? await args.selectVariant(key)
    : args.db
      ? await selectCertifiedVariant(args.db, key)
      : null;

  if (variant) {
    return {
      strategy: "certified_variant",
      targetObjectiveSkillId: args.targetObjectiveSkillId,
      targetGrade: args.targetGrade,
      deliveryLevel: args.deliveryLevel,
      variant,
      fallbackReason: null,
    };
  }

  const queued = args.queueRequest
    ? await args.queueRequest(key, "certified_variant_unavailable_fallback_bridge")
    : args.db
      ? await queueContentVariantRequest(args.db, {
          tenantId: args.tenantId ?? null,
          learnerId: args.learnerId ?? null,
          key,
          reason: "certified_variant_unavailable_fallback_bridge",
        })
      : { id: null };

  return {
    strategy: "bridge_fallback",
    targetObjectiveSkillId: args.targetObjectiveSkillId,
    targetGrade: args.targetGrade,
    deliveryLevel: args.deliveryLevel,
    bridgeSkillId: args.fallbackBridgeSkillId,
    fallbackReason: "certified_variant_unavailable_fallback_bridge",
    queuedRequestId: queued.id,
  };
}
