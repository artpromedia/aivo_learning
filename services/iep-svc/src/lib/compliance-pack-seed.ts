/**
 * Federal-baseline compliance-pack seeding (wave-3 item 1e).
 *
 * `sped_compliance_packs` is TENANT-scoped (`(tenant_id, jurisdiction,
 * layer, version)` is the unique key), so there is no single global row to
 * write at process boot the way a jurisdiction-wide pack conceptually
 * suggests. This module seeds the shipped `FEDERAL_BASELINE_PACK`
 * (domain/compliance/packs/federal-baseline.ts) for ONE tenant, idempotent
 * on that same (tenant, jurisdiction, layer, version) key via
 * `onConflictDoNothing`, and is called from the two natural first-touch
 * points for a tenant's IEP data — plan creation (`routes/plans.ts`) and
 * the activation gate (`routes/versions.ts`) — so every tenant that ever
 * touches this service ends up with its draft baseline pack seeded exactly
 * once, without a boot-time job that would need to enumerate every tenant
 * up front.
 */
import { and, eq } from "drizzle-orm";
import { spedCompliancePacks, type Database, type SpedCompliancePackRow } from "@aivo/db";
import { FEDERAL_BASELINE_PACK } from "../domain/compliance/packs/federal-baseline.js";

/**
 * Idempotent upsert of the federal-baseline pack for `tenantId`. Returns the
 * existing or newly-seeded row. Ships `state: "draft"` — only the
 * legal-review gate route (`routes/compliance-packs.ts`) may move it
 * forward.
 */
export async function ensureFederalBaselinePackSeeded(
  db: Database,
  tenantId: string,
  actorId?: string,
): Promise<SpedCompliancePackRow> {
  const [existing] = await db
    .select()
    .from(spedCompliancePacks)
    .where(
      and(
        eq(spedCompliancePacks.tenantId, tenantId),
        eq(spedCompliancePacks.jurisdiction, FEDERAL_BASELINE_PACK.jurisdiction),
        eq(spedCompliancePacks.layer, FEDERAL_BASELINE_PACK.layer),
        eq(spedCompliancePacks.version, FEDERAL_BASELINE_PACK.version),
      ),
    );
  if (existing) return existing;

  const inserted = await db
    .insert(spedCompliancePacks)
    .values({
      tenantId,
      jurisdiction: FEDERAL_BASELINE_PACK.jurisdiction,
      layer: FEDERAL_BASELINE_PACK.layer,
      version: FEDERAL_BASELINE_PACK.version,
      state: "draft",
      sourceAuthority: FEDERAL_BASELINE_PACK.sourceAuthority,
      rules: {
        requiredSections: FEDERAL_BASELINE_PACK.requiredSections,
        requiredRoles: FEDERAL_BASELINE_PACK.requiredRoles,
        consentRules: FEDERAL_BASELINE_PACK.consentRules,
        timelineRules: FEDERAL_BASELINE_PACK.timelineRules,
        pwnRequirements: FEDERAL_BASELINE_PACK.pwnRequirements,
        progressReports: FEDERAL_BASELINE_PACK.progressReports,
        eligibilityCategories: FEDERAL_BASELINE_PACK.eligibilityCategories,
        applicableAges: FEDERAL_BASELINE_PACK.applicableAges,
        transitionAgeDefault: FEDERAL_BASELINE_PACK.transitionAgeDefault,
      },
      forms: {},
      createdBy: actorId,
      source: "human_entry",
    })
    .onConflictDoNothing({
      target: [spedCompliancePacks.tenantId, spedCompliancePacks.jurisdiction, spedCompliancePacks.layer, spedCompliancePacks.version],
    })
    .returning();
  if (inserted.length > 0) return inserted[0]!;

  // Lost the race to a concurrent seed — read back the row it wrote.
  const [row] = await db
    .select()
    .from(spedCompliancePacks)
    .where(
      and(
        eq(spedCompliancePacks.tenantId, tenantId),
        eq(spedCompliancePacks.jurisdiction, FEDERAL_BASELINE_PACK.jurisdiction),
        eq(spedCompliancePacks.layer, FEDERAL_BASELINE_PACK.layer),
        eq(spedCompliancePacks.version, FEDERAL_BASELINE_PACK.version),
      ),
    );
  return row!;
}
