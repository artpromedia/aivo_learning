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
import { EXAMPLE_STATE_OVERLAY_PACK } from "../domain/compliance/packs/example-state-overlay.js";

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

/**
 * True when the FICTIONAL US-ZZ example-state overlay pack may be seeded in
 * this process. Same idiom as other dev-only seed paths in this repo
 * (reports-svc `seedDataAllowed()`): non-production by default, with no
 * production opt-in flag at all here — this pack must NEVER exist in a
 * production database, so unlike reports-svc there is no escape hatch env
 * var to bypass the check.
 */
export function exampleStateOverlaySeedAllowed(): boolean {
  return process.env.NODE_ENV !== "production";
}

/**
 * Idempotent upsert of the FICTIONAL `EXAMPLE_STATE_OVERLAY_PACK`
 * ("US-ZZ" — conformance testing only, see
 * domain/compliance/packs/example-state-overlay.ts) for `tenantId`. REFUSES
 * outright (throws, never silently no-ops) when
 * `exampleStateOverlaySeedAllowed()` is false — a production process must
 * never reach the insert. Ships `state: "draft"`, exactly like the federal
 * baseline pack; nothing evaluates this pack's rules unless a caller
 * explicitly opts a request into it (`lib/active-compliance.ts`), and this
 * fictional pack is never approved through the legal-review gate.
 */
export async function ensureExampleStateOverlaySeeded(
  db: Database,
  tenantId: string,
  actorId?: string,
): Promise<SpedCompliancePackRow> {
  if (!exampleStateOverlaySeedAllowed()) {
    throw new Error(
      "ensureExampleStateOverlaySeeded: refused — the fictional US-ZZ overlay pack is never seedable when NODE_ENV=production",
    );
  }

  const [existing] = await db
    .select()
    .from(spedCompliancePacks)
    .where(
      and(
        eq(spedCompliancePacks.tenantId, tenantId),
        eq(spedCompliancePacks.jurisdiction, EXAMPLE_STATE_OVERLAY_PACK.jurisdiction),
        eq(spedCompliancePacks.layer, EXAMPLE_STATE_OVERLAY_PACK.layer),
        eq(spedCompliancePacks.version, EXAMPLE_STATE_OVERLAY_PACK.version),
      ),
    );
  if (existing) return existing;

  const inserted = await db
    .insert(spedCompliancePacks)
    .values({
      tenantId,
      jurisdiction: EXAMPLE_STATE_OVERLAY_PACK.jurisdiction,
      layer: EXAMPLE_STATE_OVERLAY_PACK.layer,
      version: EXAMPLE_STATE_OVERLAY_PACK.version,
      state: "draft",
      sourceAuthority: EXAMPLE_STATE_OVERLAY_PACK.sourceAuthority,
      rules: {
        timelineRules: EXAMPLE_STATE_OVERLAY_PACK.timelineRules,
        transitionAgeDefault: EXAMPLE_STATE_OVERLAY_PACK.transitionAgeDefault,
      },
      forms: { schemas: EXAMPLE_STATE_OVERLAY_PACK.formSchemas },
      createdBy: actorId,
      source: "human_entry",
    })
    .onConflictDoNothing({
      target: [spedCompliancePacks.tenantId, spedCompliancePacks.jurisdiction, spedCompliancePacks.layer, spedCompliancePacks.version],
    })
    .returning();
  if (inserted.length > 0) return inserted[0]!;

  const [row] = await db
    .select()
    .from(spedCompliancePacks)
    .where(
      and(
        eq(spedCompliancePacks.tenantId, tenantId),
        eq(spedCompliancePacks.jurisdiction, EXAMPLE_STATE_OVERLAY_PACK.jurisdiction),
        eq(spedCompliancePacks.layer, EXAMPLE_STATE_OVERLAY_PACK.layer),
        eq(spedCompliancePacks.version, EXAMPLE_STATE_OVERLAY_PACK.version),
      ),
    );
  return row!;
}
