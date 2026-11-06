/**
 * Drizzle readers for the whole-learner policy resolver and routes. Each
 * reads exactly the facts one serving condition needs (design §4) and
 * returns null / empty for "unknown" so the caller fails closed; none of
 * them caches across requests.
 */
import { and, eq, inArray, isNull, desc } from "drizzle-orm";
import type { Database } from "../index.js";
import type { TenantTransaction } from "../tenant-context.js";
import { consents } from "../schema/data-governance.js";
import { districtSettings } from "../schema/district.js";
import { learners } from "../schema/learners.js";
import {
  districtWholeLearnerPolicies,
  learnerWholeLearnerExclusions,
  wholeLearnerPolicyPacks,
  type DistrictWholeLearnerPolicyRow,
  type LearnerWholeLearnerExclusionRow,
  type WholeLearnerPolicyPackRow,
} from "../schema/whole-learner-policy.js";
import type { WholeLearnerPackLayerInput } from "./floors.js";
import {
  WHOLE_LEARNER_PACK_DOMAIN,
  isWholeLearnerPackLayer,
  wholeLearnerConsentType,
  type WholeLearnerPackLayer,
  type WholeLearnerPackState,
  type WholeLearnerTopic,
  type WholeLearnerTopicRule,
} from "./vocab.js";

/** A pool or a transaction — every reader accepts either. */
export type WholeLearnerPolicyDb = Database | TenantTransaction;

export interface WholeLearnerJurisdiction {
  /** ISO 3166-1 alpha-2, upper-case. */
  country: string;
  /** ISO 3166-2 code part ("CA"), upper-case; null outside federations. */
  subdivision: string | null;
  ncesId: string | null;
  verifiedAt: Date | null;
  setBy: string | null;
  setAt: Date | null;
}

/** The pack layers a jurisdiction must have ACTIVE before anything sensitive is served. */
export interface WholeLearnerRequiredPackLayer {
  jurisdiction: string;
  layer: WholeLearnerPackLayer;
}

/** "US" → [US/federal_baseline]; "US" + "CA" → [US/federal_baseline, US-CA/state_required]. */
export function requiredWholeLearnerPackLayers(country: string, subdivision: string | null | undefined): WholeLearnerRequiredPackLayer[] {
  const c = country.trim().toUpperCase();
  const s = subdivision?.trim().toUpperCase() || null;
  const out: WholeLearnerRequiredPackLayer[] = [{ jurisdiction: c, layer: "federal_baseline" }];
  if (s) out.push({ jurisdiction: `${c}-${s}`, layer: "state_required" });
  return out;
}

export type WholeLearnerPackResolution =
  | {
      status: "active";
      /** Every required layer, active, in application order — the resolver's input. */
      layers: WholeLearnerPackLayerInput[];
      packs: WholeLearnerPolicyPackRow[];
    }
  | {
      status: "not_active";
      /** The first required layer that is not active: its most advanced row's state, or "missing". */
      blocking: { jurisdiction: string; layer: WholeLearnerPackLayer; state: WholeLearnerPackState | "missing"; packId: string | null };
      packs: WholeLearnerPolicyPackRow[];
    };

const PACK_STATE_RANK: readonly string[] = ["retired", "rolled_back", "draft", "legal_review", "approved", "scheduled", "active"];

/**
 * Pure: from every pack row of a jurisdiction (any state), the serving
 * decision. Fail closed: EVERY required layer must have an active row — a
 * state pack in draft or legal review blocks even when the national pack is
 * active (D4), and a missing state pack blocks the same way.
 */
export function selectServingPacks(
  rows: readonly WholeLearnerPolicyPackRow[],
  jurisdiction: { country: string; subdivision: string | null | undefined },
): WholeLearnerPackResolution {
  const required = requiredWholeLearnerPackLayers(jurisdiction.country, jurisdiction.subdivision);
  const packs = rows.filter((r) => r.domain === WHOLE_LEARNER_PACK_DOMAIN);
  const layers: WholeLearnerPackLayerInput[] = [];
  for (const req of required) {
    const candidates = packs.filter((r) => r.jurisdiction === req.jurisdiction && r.layer === req.layer);
    const active = candidates.find((r) => r.state === "active");
    if (!active) {
      const best = [...candidates].sort((a, b) => PACK_STATE_RANK.indexOf(b.state) - PACK_STATE_RANK.indexOf(a.state))[0];
      return {
        status: "not_active",
        blocking: { ...req, state: best ? (best.state as WholeLearnerPackState) : "missing", packId: best?.id ?? null },
        packs,
      };
    }
    if (!isWholeLearnerPackLayer(active.layer)) {
      return { status: "not_active", blocking: { ...req, state: "missing", packId: active.id }, packs };
    }
    layers.push({
      layer: active.layer,
      jurisdiction: active.jurisdiction,
      packId: active.id,
      rules: Array.isArray(active.rules) ? (active.rules as WholeLearnerTopicRule[]) : [],
    });
  }
  return { status: "active", layers, packs };
}

/** The district's jurisdiction from its settings row; null when no country is on record. */
export async function loadDistrictJurisdiction(db: WholeLearnerPolicyDb, tenantId: string): Promise<WholeLearnerJurisdiction | null> {
  const [row] = await db
    .select({
      country: districtSettings.jurisdictionCountry,
      subdivision: districtSettings.jurisdictionSubdivision,
      ncesId: districtSettings.jurisdictionNcesId,
      verifiedAt: districtSettings.jurisdictionVerifiedAt,
      setBy: districtSettings.jurisdictionSetBy,
      setAt: districtSettings.jurisdictionSetAt,
    })
    .from(districtSettings)
    .where(eq(districtSettings.tenantId, tenantId))
    .limit(1);
  if (!row?.country) return null;
  return {
    country: row.country.toUpperCase(),
    subdivision: row.subdivision ? row.subdivision.toUpperCase() : null,
    ncesId: row.ncesId ?? null,
    verifiedAt: row.verifiedAt ?? null,
    setBy: row.setBy ?? null,
    setAt: row.setAt ?? null,
  };
}

/** Every whole-learner pack row for a jurisdiction's required layers, any state (the GET policy view). */
export async function loadWholeLearnerPacks(
  db: WholeLearnerPolicyDb,
  jurisdiction: { country: string; subdivision: string | null | undefined },
): Promise<WholeLearnerPolicyPackRow[]> {
  const required = requiredWholeLearnerPackLayers(jurisdiction.country, jurisdiction.subdivision);
  return db
    .select()
    .from(wholeLearnerPolicyPacks)
    .where(
      and(
        eq(wholeLearnerPolicyPacks.domain, WHOLE_LEARNER_PACK_DOMAIN),
        inArray(
          wholeLearnerPolicyPacks.jurisdiction,
          required.map((r) => r.jurisdiction),
        ),
      ),
    )
    .orderBy(wholeLearnerPolicyPacks.jurisdiction, wholeLearnerPolicyPacks.layer, desc(wholeLearnerPolicyPacks.createdAt));
}

/** The active pack layers for a jurisdiction, or why nothing may be served (`policy.pack_not_active`). */
export async function loadActivePacks(
  db: WholeLearnerPolicyDb,
  country: string,
  subdivision: string | null | undefined,
): Promise<WholeLearnerPackResolution> {
  const rows = await loadWholeLearnerPacks(db, { country, subdivision });
  return selectServingPacks(rows, { country, subdivision });
}

/** The tenant's active district policy version, or null. */
export async function loadActiveDistrictPolicy(db: WholeLearnerPolicyDb, tenantId: string): Promise<DistrictWholeLearnerPolicyRow | null> {
  const [row] = await db
    .select()
    .from(districtWholeLearnerPolicies)
    .where(and(eq(districtWholeLearnerPolicies.tenantId, tenantId), eq(districtWholeLearnerPolicies.state, "active")))
    .limit(1);
  return row ?? null;
}

/** The tenant's pending proposal, or null. */
export async function loadPendingDistrictProposal(db: WholeLearnerPolicyDb, tenantId: string): Promise<DistrictWholeLearnerPolicyRow | null> {
  const [row] = await db
    .select()
    .from(districtWholeLearnerPolicies)
    .where(and(eq(districtWholeLearnerPolicies.tenantId, tenantId), eq(districtWholeLearnerPolicies.state, "proposed")))
    .limit(1);
  return row ?? null;
}

/** Every version for the tenant, newest first (the history view). */
export async function loadDistrictPolicyHistory(db: WholeLearnerPolicyDb, tenantId: string): Promise<DistrictWholeLearnerPolicyRow[]> {
  return db
    .select()
    .from(districtWholeLearnerPolicies)
    .where(eq(districtWholeLearnerPolicies.tenantId, tenantId))
    .orderBy(desc(districtWholeLearnerPolicies.version));
}

export type WholeLearnerConsentRow = typeof consents.$inferSelect;

/**
 * The `whole_learner.<topic>` ledger rows for the learner — by learner id AND
 * user id (`subjectIds`), the same subjects family-svc's tutor-consent read
 * uses — newest first. `evaluateConsent` decides what they mean.
 */
export async function loadWholeLearnerConsentRows(
  db: WholeLearnerPolicyDb,
  args: { tenantId: string; subjectIds: readonly string[]; topics: readonly WholeLearnerTopic[] },
): Promise<WholeLearnerConsentRow[]> {
  const subjectIds = [...new Set(args.subjectIds.filter(Boolean))];
  const types = [...new Set(args.topics.map(wholeLearnerConsentType))];
  if (!subjectIds.length || !types.length) return [];
  return db
    .select()
    .from(consents)
    .where(and(eq(consents.tenantId, args.tenantId), inArray(consents.subjectId, subjectIds), inArray(consents.consentType, types)))
    .orderBy(desc(consents.createdAt));
}

/** The rows for one topic, out of a `loadWholeLearnerConsentRows` result. */
export function consentRowsForTopic<T extends { consentType: string }>(rows: readonly T[], topic: WholeLearnerTopic): T[] {
  const type = wholeLearnerConsentType(topic);
  return rows.filter((r) => r.consentType === type);
}

export interface WholeLearnerLearnerFacts {
  learnerId: string;
  tenantId: string;
  userId: string;
  gradeLevel: string | null;
  // A `YYYY-MM-DD` day: learners.date_of_birth is a date read in string mode.
  dateOfBirth: string | null;
}

/** The learner facts the resolver needs (grade band, age, consent subject ids); null when the learner is not in the tenant. */
export async function loadLearnerPolicyFacts(
  db: WholeLearnerPolicyDb,
  args: { tenantId: string; learnerId: string },
): Promise<WholeLearnerLearnerFacts | null> {
  const [row] = await db
    .select({ learnerId: learners.id, tenantId: learners.tenantId, userId: learners.userId, gradeLevel: learners.gradeLevel, dateOfBirth: learners.dateOfBirth })
    .from(learners)
    .where(and(eq(learners.id, args.learnerId), eq(learners.tenantId, args.tenantId)))
    .limit(1);
  if (!row) return null;
  return { learnerId: row.learnerId, tenantId: row.tenantId, userId: row.userId, gradeLevel: row.gradeLevel ?? null, dateOfBirth: row.dateOfBirth ?? null };
}

/** The learner's OPEN IEP/504 topic exclusions (design §4.6). */
export async function loadLearnerExclusions(
  db: WholeLearnerPolicyDb,
  args: { tenantId: string; learnerId: string },
): Promise<LearnerWholeLearnerExclusionRow[]> {
  return db
    .select()
    .from(learnerWholeLearnerExclusions)
    .where(
      and(
        eq(learnerWholeLearnerExclusions.tenantId, args.tenantId),
        eq(learnerWholeLearnerExclusions.learnerId, args.learnerId),
        isNull(learnerWholeLearnerExclusions.clearedAt),
      ),
    );
}
