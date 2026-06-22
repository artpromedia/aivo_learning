/**
 * Data-residency policy + enforcement (compliance). Each tenant declares a home region and the
 * regions its data may be processed in; `evaluateAccess` checks a request's origin region against the
 * policy (data-localization gate), and `assertTransferAllowed` guards cross-border data transfer.
 * Admin-scoped (trust:manage) + audited. Ported from the legacy residency-svc.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { geolocate, countryToRegion, type Region } from "./geo";

const REGIONS: Region[] = ["us", "eu", "in", "africa"];

export async function getResidency(db: Db, actor: Actor): Promise<s.TenantResidencyRow> {
  const [row] = await db.select().from(s.tenantResidency).where(eq(s.tenantResidency.tenantId, actor.tenantId));
  if (row) return row;
  const [created] = await db.insert(s.tenantResidency).values({ tenantId: actor.tenantId }).returning();
  return created;
}

export interface ResidencyInput {
  homeRegion?: Region;
  allowedRegions?: Region[];
  enforce?: boolean;
}

export async function setResidency(db: Db, actor: Actor, input: ResidencyInput): Promise<s.TenantResidencyRow> {
  const home = input.homeRegion && REGIONS.includes(input.homeRegion) ? input.homeRegion : "us";
  const allowed = (input.allowedRegions ?? [home]).filter((r) => REGIONS.includes(r));
  // The home region is always allowed.
  const allowedRegions = Array.from(new Set([home, ...allowed]));
  const set = { homeRegion: home, allowedRegions, enforce: input.enforce ?? false, updatedAt: new Date() };
  await getResidency(db, actor); // ensure a row exists
  const [row] = await db.update(s.tenantResidency).set(set).where(eq(s.tenantResidency.tenantId, actor.tenantId)).returning();
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "set_residency", resource: "residency/policy", details: { home, allowedRegions, enforce: set.enforce } });
  return row;
}

/** Pure: is a transfer to `targetRegion` allowed under this policy? (Allowed when not enforcing.) */
export function assertTransferAllowed(policy: s.TenantResidencyRow, targetRegion: Region): { allowed: boolean; reason: string } {
  if (!policy.enforce) return { allowed: true, reason: "enforcement disabled" };
  if (policy.allowedRegions.includes(targetRegion)) return { allowed: true, reason: `${targetRegion} is permitted` };
  return { allowed: false, reason: `cross-border transfer to ${targetRegion} blocked (allowed: ${policy.allowedRegions.join(", ")})` };
}

export interface AccessEvaluation {
  ip: string;
  country: string;
  region: Region;
  allowed: boolean;
  reason: string;
}

/** Evaluate an incoming request's origin against the tenant residency policy (data-localization). */
export async function evaluateAccess(db: Db, actor: Actor, ip: string): Promise<AccessEvaluation> {
  const policy = await getResidency(db, actor);
  const country = geolocate(ip);
  const region = countryToRegion(country);
  const verdict = assertTransferAllowed(policy, region);
  if (policy.enforce && !verdict.allowed) {
    await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "residency_block", resource: "residency/access", outcome: "Blocked", details: { ip, country, region } });
  }
  return { ip, country, region, allowed: verdict.allowed, reason: verdict.reason };
}
