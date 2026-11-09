/**
 * AIVO Evidence Program — server-side cohort attachment and pseudonymous keys.
 *
 * This is the part that makes learner measurement legal (EVIDENCE-EVENT-TAXONOMY
 * §1/§3). At intake the server:
 *
 *  - derives the SENSITIVE cohort dimensions (profile, age band, context) from
 *    GOVERNED data (the learner row and its tenant), never from the payload. A
 *    learner device can no more assert its own functioning profile than its own
 *    learner id. An unknown profile resolves to `safe_unknown`, never a guessed
 *    `standard`;
 *  - accepts only the COARSE capability dimensions (deviceClass, inputMethod)
 *    from the validated session hint, and the locale from the request;
 *  - mints two pseudonyms so the aggregation never touches a learner id: a
 *    rotating per-session key (HMAC of learner + session date + salt) and a
 *    stable retention cohort key (HMAC of learner + salt), the latter stored in
 *    a separate keyed table and deleted the same day a learner is deleted.
 *
 * The salt lives only on the server (env), never in a payload or an export.
 */
import { createHmac } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import { learners, tenants } from "../../db/schema";
import { learningCohortKeys } from "../../db/schema";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import type { LearnerSessionHint } from "@/lib/learner-analytics";

/** Closed cohort value spaces (kept in lockstep with @aivo/learning-analytics). */
export const COHORT_AGE_BANDS = ["k2", "g3_5", "g6_8", "g9_12"] as const;
export const COHORT_PROFILES = ["standard", "supported", "low_verbal", "non_verbal", "pre_symbolic", "safe_unknown"] as const;
export const COHORT_CONTEXTS = ["school", "home", "homeschool_flagged"] as const;
/** Approved reporting locales, from the single canonical registry (never re-declared). */
export const COHORT_LOCALES = SUPPORTED_LOCALES;

export interface CohortAttributes {
  ageBand: string | null;
  profile: string | null;
  inputMethod: string | null;
  reportLocale: string | null;
  deviceClass: string | null;
  context: string | null;
}

export interface LearnerCohortAttachment {
  cohort: CohortAttributes;
  /** Rotating per-session pseudonym for an event at the given occurrence time. */
  sessionKeyFor: (occurredAtIso: string) => string;
  /** Stable retention pseudonym for this learner. */
  cohortKey: string;
  /** The rotating-salt generation the keys belong to. */
  saltEpoch: string;
}

/** Server-only salt. A stable dev default keeps PGlite tests deterministic; a
 * real deployment MUST set LEARNER_ANALYTICS_SALT. Never sent or exported. */
function analyticsSalt(): string {
  return process.env.LEARNER_ANALYTICS_SALT ?? "aivo-learning-analytics-dev-salt";
}

/** Rotating-salt generation label. Rotating the epoch severs cross-epoch joins. */
export function saltEpoch(): string {
  return process.env.LEARNER_ANALYTICS_SALT_EPOCH ?? "e1";
}

function hmac(message: string): string {
  return createHmac("sha256", analyticsSalt()).update(message).digest("hex");
}

/** HMAC(learnerId + session date). All of a learner's events on one day share it. */
export function sessionKeyFor(learnerId: string, occurredAtIso: string): string {
  const day = /^\d{4}-\d{2}-\d{2}/.exec(occurredAtIso)?.[0] ?? "unknown-date";
  return hmac(`session:${saltEpoch()}:${learnerId}:${day}`);
}

/** Stable retention pseudonym. Never reversible to the learner id. */
export function cohortKeyFor(learnerId: string): string {
  return hmac(`cohort:${saltEpoch()}:${learnerId}`);
}

/** Functioning level → support profile. Missing/unknown → safe_unknown (never standard). */
export function profileFromFunctioningLevel(level: string | null | undefined): string {
  switch ((level ?? "").toUpperCase()) {
    case "STANDARD":
      return "standard";
    case "SUPPORTED":
      return "supported";
    case "LOW_VERBAL":
      return "low_verbal";
    case "NON_VERBAL":
      return "non_verbal";
    case "PRE_SYMBOLIC":
      return "pre_symbolic";
    default:
      return "safe_unknown";
  }
}

/** Grade string → age band. Unknown grade → null (never guessed). */
export function ageBandFromGrade(grade: string | null | undefined): string | null {
  const g = (grade ?? "").trim().toLowerCase();
  if (g === "k" || g === "kg" || g === "0" || g === "1" || g === "2") return "k2";
  const n = Number.parseInt(g, 10);
  if (Number.isNaN(n)) return null;
  if (n <= 2) return "k2";
  if (n <= 5) return "g3_5";
  if (n <= 8) return "g6_8";
  if (n <= 12) return "g9_12";
  return null;
}

/** Tenant type → learning context. district/school → school; family → home. */
export function contextFromTenantType(tenantType: string | null | undefined): string | null {
  switch ((tenantType ?? "").toLowerCase()) {
    case "district":
    case "school":
      return "school";
    case "family":
      return "home";
    default:
      return null;
  }
}

/** Base-code locale if it is an approved reporting locale, else null. */
export function localeIfApproved(locale: string | null | undefined): string | null {
  if (!locale) return null;
  const base = locale.split("-")[0].toLowerCase();
  return (COHORT_LOCALES as readonly string[]).includes(base) ? base : null;
}

/**
 * Resolve the full cohort attachment for a learner at intake. Reads the
 * governed learner + tenant rows (tenant-scoped), merges the validated session
 * hint and the request locale, and mints the pseudonymous keys. Never throws:
 * a missing learner row yields a safe_unknown profile and null dimensions
 * rather than blocking telemetry (analytics must never break a learner session).
 */
export async function resolveLearnerCohort(
  db: Db,
  learnerId: string,
  tenantId: string,
  opts: { requestLocale?: string | null; sessionHint?: LearnerSessionHint | null } = {},
): Promise<LearnerCohortAttachment> {
  let profile = "safe_unknown";
  let ageBand: string | null = null;
  let context: string | null = null;
  let preferredLanguage: string | null = null;
  try {
    const [row] = await db
      .select({
        functioningLevel: learners.functioningLevel,
        grade: learners.grade,
        preferredLanguage: learners.preferredLanguage,
        tenantType: tenants.type,
      })
      .from(learners)
      .leftJoin(tenants, eq(learners.tenantId, tenants.id))
      .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)))
      .limit(1);
    if (row) {
      profile = profileFromFunctioningLevel(row.functioningLevel);
      ageBand = ageBandFromGrade(row.grade);
      context = contextFromTenantType(row.tenantType);
      preferredLanguage = row.preferredLanguage;
    }
  } catch {
    /* governed read failed: keep safe_unknown + nulls, never guess */
  }

  const hint = opts.sessionHint ?? null;
  const cohort: CohortAttributes = {
    ageBand,
    profile,
    context,
    reportLocale: localeIfApproved(preferredLanguage) ?? localeIfApproved(opts.requestLocale) ?? null,
    deviceClass: hint?.deviceClass ?? null,
    inputMethod: hint?.inputMethod ?? null,
  };

  return {
    cohort,
    sessionKeyFor: (iso: string) => sessionKeyFor(learnerId, iso),
    cohortKey: cohortKeyFor(learnerId),
    saltEpoch: saltEpoch(),
  };
}

/** Upsert the learner's retention cohort-key row (idempotent, one per learner). */
export async function ensureCohortKey(
  db: Db,
  attachment: LearnerCohortAttachment,
  identity: { learnerId: string; tenantId: string },
): Promise<void> {
  await db
    .insert(learningCohortKeys)
    .values({
      tenantId: identity.tenantId,
      learnerId: identity.learnerId,
      cohortKey: attachment.cohortKey,
      saltEpoch: attachment.saltEpoch,
    })
    .onConflictDoNothing({ target: learningCohortKeys.learnerId });
}
