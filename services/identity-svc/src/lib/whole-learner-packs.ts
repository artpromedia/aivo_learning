/**
 * Whole-learner policy packs — the platform-scoped legal packs identity-svc
 * owns (`whole_learner_policy_packs`, migration 0384).
 *
 *   ensureWholeLearnerSeedPacks   boot-time, idempotent insert of the packs
 *                                 `@aivo/db` ships as DRAFT data (today the
 *                                 US federal baseline), `onConflictDoNothing`
 *                                 on (domain, jurisdiction, layer, version) —
 *                                 the same idiom as iep-svc's
 *                                 compliance-pack-seed. Never approves or
 *                                 activates anything: counsel does that
 *                                 through the platform lifecycle routes.
 *   packWire / policyPackView     wire shapes for the platform console and
 *                                 the district policy view.
 *
 * The release flag AIVO_FEATURE_WHOLE_LEARNER_HEALTH_SEL stays OFF; nothing
 * here reads or sets it.
 */
import { eq, and } from "drizzle-orm";
import {
  WHOLE_LEARNER_PACK_DOMAIN,
  WHOLE_LEARNER_SEED_PACKS,
  wholeLearnerPolicyPacks,
  requiredWholeLearnerPackLayers,
  type WholeLearnerPackResolution,
  type WholeLearnerPackSeed,
  type WholeLearnerPolicyPackRow,
} from "@aivo/db";

export interface WholeLearnerSeedResult {
  /** Rows this call inserted (0 on every boot after the first). */
  inserted: number;
  /** Every shipped pack's row id, inserted or pre-existing. */
  packIds: string[];
}

/**
 * Idempotent upsert of every shipped draft pack. Returns the row ids so a
 * test can drive the seeded row through legal review and activation.
 */
export async function ensureWholeLearnerSeedPacks(
  db: any,
  packs: readonly WholeLearnerPackSeed[] = WHOLE_LEARNER_SEED_PACKS,
): Promise<WholeLearnerSeedResult> {
  let inserted = 0;
  const packIds: string[] = [];
  for (const pack of packs) {
    if (pack.state !== "draft") {
      throw new Error(`ensureWholeLearnerSeedPacks: refused — shipped pack ${pack.jurisdiction}/${pack.layer}@${pack.version} must be draft, got "${pack.state}"`);
    }
    const rows = await db
      .insert(wholeLearnerPolicyPacks)
      .values({
        domain: pack.domain,
        jurisdiction: pack.jurisdiction,
        layer: pack.layer,
        version: pack.version,
        state: "draft",
        sourceAuthority: pack.sourceAuthority,
        rules: pack.rules,
      })
      .onConflictDoNothing({
        target: [wholeLearnerPolicyPacks.domain, wholeLearnerPolicyPacks.jurisdiction, wholeLearnerPolicyPacks.layer, wholeLearnerPolicyPacks.version],
      })
      .returning({ id: wholeLearnerPolicyPacks.id });
    if (rows.length > 0) {
      inserted += 1;
      packIds.push(rows[0].id);
      continue;
    }
    const [existing] = await db
      .select({ id: wholeLearnerPolicyPacks.id })
      .from(wholeLearnerPolicyPacks)
      .where(
        and(
          eq(wholeLearnerPolicyPacks.domain, pack.domain),
          eq(wholeLearnerPolicyPacks.jurisdiction, pack.jurisdiction),
          eq(wholeLearnerPolicyPacks.layer, pack.layer),
          eq(wholeLearnerPolicyPacks.version, pack.version),
        ),
      )
      .limit(1);
    if (existing) packIds.push(existing.id);
  }
  return { inserted, packIds };
}

function iso(v: Date | string | null | undefined): string | null {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** The platform console's full pack row (rules included; no tenant data exists on a pack). */
export function packWire(row: WholeLearnerPolicyPackRow) {
  return {
    id: row.id,
    domain: row.domain,
    jurisdiction: row.jurisdiction,
    layer: row.layer,
    version: row.version,
    state: row.state,
    sourceAuthority: row.sourceAuthority,
    rules: Array.isArray(row.rules) ? row.rules : [],
    legalReview: row.legalReview ?? null,
    effectiveStart: row.effectiveStart ?? null,
    effectiveEnd: row.effectiveEnd ?? null,
    importedBy: row.importedBy ?? null,
    reviewedBy: row.reviewedBy ?? null,
    reviewedAt: iso(row.reviewedAt),
    activatedBy: row.activatedBy ?? null,
    activatedAt: iso(row.activatedAt),
    rollbackReason: row.rollbackReason ?? null,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

/** `WholeLearnerPolicyPack` on the district policy view (client wire shape). */
export interface WholeLearnerPolicyPackView {
  id: string;
  version: string;
  /** "active" only when EVERY required layer is active; else the blocking layer's state ("missing" when it has no row). */
  state: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

/**
 * The pack card for the district view: the most specific required-layer
 * row that exists (the state pack when it has any row, else the national
 * pack), carrying the serving decision as its `state`. Null when no row
 * exists for any required layer.
 */
export function policyPackView(
  rows: readonly WholeLearnerPolicyPackRow[],
  resolution: WholeLearnerPackResolution,
  jurisdiction: { country: string; subdivision: string | null | undefined },
): WholeLearnerPolicyPackView | null {
  const packs = rows.filter((r) => r.domain === WHOLE_LEARNER_PACK_DOMAIN);
  if (packs.length === 0) return null;
  const required = requiredWholeLearnerPackLayers(jurisdiction.country, jurisdiction.subdivision);

  let row: WholeLearnerPolicyPackRow | null = null;
  if (resolution.status === "active") {
    row = resolution.packs.find((p) => p.id === resolution.layers[resolution.layers.length - 1]?.packId) ?? null;
  } else if (resolution.blocking.packId) {
    row = packs.find((p) => p.id === resolution.blocking.packId) ?? null;
  }
  if (!row) {
    // The blocking layer has no row: show the most specific layer that does.
    for (const req of [...required].reverse()) {
      const candidates = packs
        .filter((p) => p.jurisdiction === req.jurisdiction && p.layer === req.layer)
        .sort((a, b) => (a.state === "active" ? -1 : b.state === "active" ? 1 : b.createdAt.getTime() - a.createdAt.getTime()));
      if (candidates[0]) {
        row = candidates[0];
        break;
      }
    }
  }
  if (!row) return null;
  return {
    id: row.id,
    version: row.version,
    state: resolution.status === "active" ? "active" : resolution.blocking.state,
    reviewedBy: row.legalReview?.approverName ?? null,
    reviewedAt: iso(row.reviewedAt),
  };
}
