/**
 * Seed helpers for the BH-09 whole-learner serving-rule suites: the facts
 * design §4 reads (`docs/redesign/whole-learner-district-policy.md`), written
 * straight into the tables the resolver reads — the district's jurisdiction,
 * an ACTIVE US federal pack built from the shipped draft rules, active
 * district policy versions, parent / student consent rows, IEP exclusions.
 *
 * Shared by tests/whole-learner-district-approval.test.ts and
 * tests/whole-learner-policy-resolution.test.ts. Nothing here touches the
 * release flag. Run these suites through tests/run-tests.sh so the shared
 * active test pack is retired after both parallel test processes finish.
 */
import { randomUUID } from "node:crypto";

type Db = any;
type DbMod = typeof import("@aivo/db");
type Orm = typeof import("drizzle-orm");

export interface SeedContext {
  db: Db;
  dbmod: DbMod;
  orm: Orm;
}

export const ALL_BANDS = ["k2", "g35", "g68", "g912"] as const;

/** A version string of our own: the shipped draft keeps its version row, and the test's active row never collides with it. */
export const TEST_ACTIVE_PACK_VERSION = "2026.11.0-test-active";

/** Upsert the district's jurisdiction on its settings row (null country = unknown). */
export async function setJurisdiction(ctx: SeedContext, tenantId: string, jurisdiction: { country: string | null; subdivision?: string | null }) {
  const { db, dbmod, orm } = ctx;
  const patch = {
    jurisdictionCountry: jurisdiction.country,
    jurisdictionSubdivision: jurisdiction.subdivision ?? null,
    jurisdictionSetAt: jurisdiction.country ? new Date() : null,
    updatedAt: new Date(),
  };
  const [existing] = await db.select({ id: dbmod.districtSettings.id }).from(dbmod.districtSettings).where(orm.eq(dbmod.districtSettings.tenantId, tenantId));
  if (existing) await db.update(dbmod.districtSettings).set(patch).where(orm.eq(dbmod.districtSettings.id, existing.id));
  else await db.insert(dbmod.districtSettings).values({ tenantId, ...patch } as any);
}

/** The retired single-admin override key: written so a test can prove it approves nothing any more. */
export async function setLegacyDistrictOverride(ctx: SeedContext, tenantId: string, approved: boolean) {
  const { db, dbmod, orm } = ctx;
  const featureOverrides = { wholeLearnerSensitiveContent: { approved, version: 1 } };
  const [existing] = await db.select({ id: dbmod.districtSettings.id }).from(dbmod.districtSettings).where(orm.eq(dbmod.districtSettings.tenantId, tenantId));
  if (existing) await db.update(dbmod.districtSettings).set({ featureOverrides, updatedAt: new Date() }).where(orm.eq(dbmod.districtSettings.id, existing.id));
  else await db.insert(dbmod.districtSettings).values({ tenantId, featureOverrides } as any);
}

/**
 * An ACTIVE `US` / `federal_baseline` pack carrying the shipped draft pack's
 * rules (US_FEDERAL_BASELINE_PACK) under a test version. Idempotent across
 * suites running concurrently: at most one active row per (domain,
 * jurisdiction, layer) exists, and whichever suite inserted it, both reuse it.
 */
export async function activateFederalPack(ctx: SeedContext): Promise<{ id: string }> {
  const { db, dbmod, orm } = ctx;
  const pack = dbmod.US_FEDERAL_BASELINE_PACK;
  const activeWhere = orm.and(
    orm.eq(dbmod.wholeLearnerPolicyPacks.domain, pack.domain),
    orm.eq(dbmod.wholeLearnerPolicyPacks.jurisdiction, pack.jurisdiction),
    orm.eq(dbmod.wholeLearnerPolicyPacks.layer, pack.layer),
    orm.eq(dbmod.wholeLearnerPolicyPacks.state, "active"),
  );
  const [already] = await db.select({ id: dbmod.wholeLearnerPolicyPacks.id }).from(dbmod.wholeLearnerPolicyPacks).where(activeWhere).limit(1);
  if (already) return { id: already.id };
  const now = new Date();
  await db
    .insert(dbmod.wholeLearnerPolicyPacks)
    .values({
      domain: pack.domain,
      jurisdiction: pack.jurisdiction,
      layer: pack.layer,
      version: TEST_ACTIVE_PACK_VERSION,
      state: "active",
      sourceAuthority: pack.sourceAuthority,
      rules: pack.rules,
      legalReview: { approverName: "Test Counsel", approverRole: "counsel", approvedAt: now.toISOString(), sourceDocuments: ["test"] },
      reviewedAt: now,
      activatedAt: now,
    } as any)
    .onConflictDoUpdate({
      target: [
        dbmod.wholeLearnerPolicyPacks.domain,
        dbmod.wholeLearnerPolicyPacks.jurisdiction,
        dbmod.wholeLearnerPolicyPacks.layer,
        dbmod.wholeLearnerPolicyPacks.version,
      ],
      set: { state: "active", activatedAt: now, updatedAt: now },
    });
  const [row] = await db.select({ id: dbmod.wholeLearnerPolicyPacks.id }).from(dbmod.wholeLearnerPolicyPacks).where(activeWhere).limit(1);
  if (!row) throw new Error("activateFederalPack: no active US/federal_baseline pack after insert");
  return { id: row.id };
}

export type TopicChoiceOverride = { enabled?: boolean; gradeBands?: readonly string[]; consentMode?: string; noticeLeadDays?: number };

/** One choice per sensitive topic (client order): disabled unless named in `enabled`, every band, written parent opt-in. */
export function topicChoices(enabled: Partial<Record<string, TopicChoiceOverride | true>>, ctx: SeedContext) {
  return ctx.dbmod.WHOLE_LEARNER_SENSITIVE_TOPICS.map((topic) => {
    const over = enabled[topic];
    const o: TopicChoiceOverride = over === true ? {} : (over ?? { enabled: false });
    return {
      topic,
      enabled: o.enabled ?? true,
      gradeBands: [...(o.gradeBands ?? ALL_BANDS)],
      consentMode: o.consentMode ?? "parent_opt_in_written",
      noticeLeadDays: o.noticeLeadDays ?? 0,
    };
  });
}

export const TEST_CRISIS_PROTOCOL = { responderRole: "School counselor", hours: "07:30–16:00 school days", afterHoursFallback: "988 Suicide & Crisis Lifeline" };

/** An ACTIVE district policy version (two distinct uuids proposed/decided it). Supersedes nothing: the caller revokes the previous one first. */
export async function activateDistrictVersion(
  ctx: SeedContext,
  tenantId: string,
  args: { packId: string; topics: ReturnType<typeof topicChoices>; crisisProtocol?: typeof TEST_CRISIS_PROTOCOL | null; version?: number; effectiveFrom?: Date },
): Promise<{ id: string; version: number }> {
  const { db, dbmod, orm } = ctx;
  const [latest] = await db
    .select({ version: dbmod.districtWholeLearnerPolicies.version })
    .from(dbmod.districtWholeLearnerPolicies)
    .where(orm.eq(dbmod.districtWholeLearnerPolicies.tenantId, tenantId))
    .orderBy(orm.desc(dbmod.districtWholeLearnerPolicies.version))
    .limit(1);
  const version = args.version ?? (latest?.version ?? 0) + 1;
  const now = new Date();
  const [row] = await db
    .insert(dbmod.districtWholeLearnerPolicies)
    .values({
      tenantId,
      version,
      state: "active",
      jurisdictionCountry: "US",
      jurisdictionSubdivision: null,
      packIds: [args.packId],
      floorSnapshot: [],
      topics: args.topics,
      crisisProtocol: args.crisisProtocol === undefined ? TEST_CRISIS_PROTOCOL : args.crisisProtocol,
      boardPolicyRef: "Board policy 5141.9 (test)",
      titleIvFunded: false,
      dpiaOnFile: false,
      attestation: { text: "I attest (test)", version: "test@1", acceptedAt: now.toISOString() },
      proposedBy: randomUUID(),
      proposedByName: "Proposer (test)",
      proposedAt: now,
      decidedBy: randomUUID(),
      decidedByName: "Approver (test)",
      decidedAt: now,
      decision: "approve",
      effectiveFrom: args.effectiveFrom ?? now,
    } as any)
    .returning({ id: dbmod.districtWholeLearnerPolicies.id, version: dbmod.districtWholeLearnerPolicies.version });
  return row;
}

/** The district revokes its active version (design §5: one person may revoke; takes effect at the next request). */
export async function revokeDistrictVersion(ctx: SeedContext, versionId: string) {
  const { db, dbmod, orm } = ctx;
  await db
    .update(dbmod.districtWholeLearnerPolicies)
    .set({ state: "revoked", revokedAt: new Date(), revokedBy: randomUUID(), updatedAt: new Date() })
    .where(orm.eq(dbmod.districtWholeLearnerPolicies.id, versionId));
}

/** A `whole_learner.<topic>` consent-ledger row for the learner, bound to a district version. */
export async function recordConsent(
  ctx: SeedContext,
  args: {
    tenantId: string;
    learnerId: string;
    topic: string;
    policyVersion: string;
    actorRole?: "parent" | "learner";
    actorId?: string | null;
    granted?: boolean;
    createdAt?: Date;
    revokedAt?: Date | null;
    effectiveFrom?: Date | null;
    effectiveUntil?: Date | null;
  },
): Promise<{ id: string }> {
  const { db, dbmod } = ctx;
  const createdAt = args.createdAt ?? new Date();
  const [row] = await db
    .insert(dbmod.consents)
    .values({
      tenantId: args.tenantId,
      subjectId: args.learnerId,
      subjectType: "learner",
      consentType: dbmod.wholeLearnerConsentType(args.topic as any),
      granted: args.granted ?? true,
      actorId: args.actorId ?? null,
      actorRole: args.actorRole ?? "parent",
      method: "test",
      policyVersion: args.policyVersion,
      purpose: dbmod.WHOLE_LEARNER_CONSENT_PURPOSE,
      effectiveFrom: args.effectiveFrom === undefined ? new Date(createdAt.getTime() - 60_000) : args.effectiveFrom,
      effectiveUntil: args.effectiveUntil ?? null,
      revokedAt: args.revokedAt ?? null,
      createdAt,
    } as any)
    .returning({ id: dbmod.consents.id });
  return row;
}

export async function revokeConsent(ctx: SeedContext, consentId: string) {
  const { db, dbmod, orm } = ctx;
  await db.update(dbmod.consents).set({ revokedAt: new Date() }).where(orm.eq(dbmod.consents.id, consentId));
}

/** An OPEN IEP-team exclusion of one topic for the learner. */
export async function excludeTopic(ctx: SeedContext, args: { tenantId: string; learnerId: string; topic: string }): Promise<{ id: string }> {
  const { db, dbmod } = ctx;
  const [row] = await db
    .insert(dbmod.learnerWholeLearnerExclusions)
    .values({ tenantId: args.tenantId, learnerId: args.learnerId, topic: args.topic, source: "iep_team", planRef: "IEP 2026-27 (test)", setBy: randomUUID() } as any)
    .returning({ id: dbmod.learnerWholeLearnerExclusions.id });
  return row;
}

export async function clearExclusion(ctx: SeedContext, exclusionId: string) {
  const { db, dbmod, orm } = ctx;
  await db.update(dbmod.learnerWholeLearnerExclusions).set({ clearedAt: new Date(), clearedBy: randomUUID() }).where(orm.eq(dbmod.learnerWholeLearnerExclusions.id, exclusionId));
}

/** Everything a US district needs for a topic to be servable, in one call: jurisdiction, active pack, active version. */
export async function seedServableDistrict(
  ctx: SeedContext,
  tenantId: string,
  args: { enabled: Partial<Record<string, TopicChoiceOverride | true>>; crisisProtocol?: typeof TEST_CRISIS_PROTOCOL | null },
) {
  await setJurisdiction(ctx, tenantId, { country: "US" });
  const pack = await activateFederalPack(ctx);
  const version = await activateDistrictVersion(ctx, tenantId, { packId: pack.id, topics: topicChoices(args.enabled, ctx), crisisProtocol: args.crisisProtocol });
  return { pack, version };
}
