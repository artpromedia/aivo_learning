/**
 * WS-E reconciliation — the district IEP summary must count the same
 * things whichever implementation computes it:
 *   1. the bounded SQL aggregate (production) vs the retained row-scan
 *      (legacy semantics oracle) over a fixture exercising every branch —
 *      active/draft, overdue/due-soon/comfortable review dates,
 *      orphan profiles, unsigned required signers, in-review ingestions,
 *      cross-tenant noise;
 *   2. the canonical iep-svc mapper: field mapping + the suppression rule
 *      (a suppressed cohort must surface as PARTIAL, never a number).
 */
import { describe, it, expect, beforeEach } from "vitest";
import { createTestDb, type Db } from "../../../db/client";
import { seed } from "../../../db/seed";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../../../core/rbac";
import {
  getDistrictIepSummary,
  getDistrictIepSummaryLegacyRowScan,
} from "../compliance";
import { mapCanonicalDistrictIepSummary } from "../../../../lib/admin-dashboard/sources/district";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const OTHER_TENANT = "tenant-other-recon";

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

const DAY = 86_400_000;

async function addProfile(
  tenantId: string,
  learnerId: string,
  status: "active" | "draft" | "archived",
  reviewInDays: number,
  opts: { unsignedRequired?: boolean; updatedDaysAgo?: number } = {},
) {
  const now = Date.now();
  const [p] = await db
    .insert(s.iepProfiles)
    .values({
      tenantId,
      learnerId,
      status,
      lifecycleState: status === "draft" ? "draft" : "active",
      reviewDate: new Date(now + reviewInDays * DAY),
      updatedAt: new Date(now - (opts.updatedDaysAgo ?? 0) * DAY),
    } as any)
    .returning();
  if (opts.unsignedRequired) {
    await db.insert(s.iepSigners).values({
      tenantId,
      profileId: p.id,
      personId: "ppl-okafor",
      role: "guardian",
      required: true,
      signed: false,
    } as any);
  }
  return p;
}

describe("SQL aggregate ≡ legacy row-scan over a full-branch fixture", () => {
  it("every summary field agrees, including orphan and cross-tenant exclusion", async () => {
    // Learners the seed provides: liam/eli/noah/zoe (tenant T).
    await addProfile(T, "eli", "active", -10); // overdue
    await addProfile(T, "noah", "active", 12); // due in 30
    await addProfile(T, "zoe", "active", 200, { updatedDaysAgo: 90 }); // comfortable, old update
    await addProfile(T, "eli", "draft", 60, { unsignedRequired: true }); // awaiting signature
    await addProfile(T, "noah", "draft", 60); // plain draft
    // Orphan: a profile whose learner is NOT in the tenant directory.
    await addProfile(T, "learner-not-in-tenant", "active", -5);
    // Cross-tenant noise: another tenant's learner + profile.
    await db.insert(s.learners).values({
      tenantId: OTHER_TENANT,
      id: "other-learner",
      firstName: "Other",
      lastName: "Tenant",
    } as any);
    await addProfile(OTHER_TENANT, "other-learner", "active", -5);
    // In-review ingestion for a tenant learner + one for the orphan.
    await db.insert(s.iepIngestions).values({ tenantId: T, learnerId: "zoe", status: "review" } as any);
    await db.insert(s.iepIngestions).values({
      tenantId: T,
      learnerId: "learner-not-in-tenant",
      status: "review",
    } as any);

    const viaSql = await getDistrictIepSummary(db, admin);
    const viaRowScan = await getDistrictIepSummaryLegacyRowScan(db, admin);
    expect(viaSql).toEqual(viaRowScan);

    // Sanity against the fixture itself (not just each other): the seed's
    // own active profile (liam) + our three; orphan + other-tenant excluded.
    expect(viaSql.active).toBe(4);
    expect(viaSql.overdue).toBe(1);
    expect(viaSql.reviewsDueIn30Days).toBe(1);
    expect(viaSql.drafts).toBe(2);
    expect(viaSql.awaitingSignatures).toBe(1);
    expect(viaSql.evaluationsInProgress).toBe(1); // orphan ingestion excluded
  });

  it("empty tenant: both implementations report truthful zeros", async () => {
    const emptyAdmin: Actor = { id: "ppl-x", role: "district_admin", tenantId: OTHER_TENANT };
    const viaSql = await getDistrictIepSummary(db, emptyAdmin);
    const viaRowScan = await getDistrictIepSummaryLegacyRowScan(db, emptyAdmin);
    expect(viaSql).toEqual(viaRowScan);
    expect(viaSql.active).toBe(0);
  });
});

describe("canonical iep-svc mapper (cutover tenants)", () => {
  it("maps unsuppressed canonical counts onto the summary shape", () => {
    const { summary, suppressed } = mapCanonicalDistrictIepSummary({
      byLifecycle: { active: { count: 42 }, draft: { count: 0 } },
      overdueAnnualReviews: { count: 12 },
      reviewsDueIn30Days: { count: 15 },
      unsignedActiveVersions: { count: 10 },
    });
    expect(suppressed).toEqual([]);
    expect(summary.active).toBe(42);
    expect(summary.overdue).toBe(12);
    expect(summary.reviewsDueIn30Days).toBe(15);
    expect(summary.dueForReview).toBe(15);
    expect(summary.drafts).toBe(0);
    expect(summary.awaitingSignatures).toBe(10);
  });

  it("a suppressed cohort is reported as suppressed — the caller must go partial, never render the placeholder", () => {
    const { suppressed } = mapCanonicalDistrictIepSummary({
      byLifecycle: { active: { count: 42 } },
      // 1..9 → suppressed by the canonical service's cohort rule.
      overdueAnnualReviews: { count: null },
      reviewsDueIn30Days: { count: 15 },
      unsignedActiveVersions: { count: 0 },
    });
    expect(suppressed).toContain("overdue");
    expect(suppressed).not.toContain("active");
  });
});
