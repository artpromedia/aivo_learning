/**
 * The canonical learner policy engine (./learner-policy) against a real,
 * fully migrated Postgres — the two things the move into @aivo/db ADDED:
 *
 *   1. `loadLearnerGrantEntries(db, principal, learnerId, now)` — the
 *      single-learner form of `listAccessibleLearnerGrants`. It must return
 *      exactly the bulk listing's entries for that learner (same entries, same
 *      candidate order), never another learner's, and apply the same
 *      tombstone / expiry / PENDING / DECLINED rules; `decideFromGrants` over
 *      it must agree with `authorizeLearnerRead` for care-team principals.
 *   2. On ALLOW, `authorizeLearnerRead` now also carries `relationship` and
 *      `grantId` wherever the engine knows them — additively: every field an
 *      allow or deny decision carried before is unchanged.
 *
 * The engine's pre-existing behaviour is certified by family-svc's C01 suites
 * (learner-read-policy*, revocation-tombstones, c01-*), which exercise it
 * through the family-svc re-export shims.
 *
 * Boots a real Postgres (AIVO_TEST_DATABASE_URL, or a testcontainer) and
 * applies the full journaled migration set, like the other @aivo/db
 * integration suites. Without a database the cases skip — except under
 * AIVO_REQUIRE_DB_CERTIFICATION=1, where a missing database FAILS the suite.
 */
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { eq } from "drizzle-orm";
import { defaultPermissionsForRelationship } from "@aivo/security";
import { createDb } from "../index.js";
import {
  accessGrantPermissions,
  caseloadAssignments,
  learnerAccessGrants,
  learnerCaregivers,
  learnerParents,
  learnerTeachers,
  learners,
  tenants,
  users,
} from "../schema/index.js";
import {
  CLINICAL_PROFILE_READ,
  IEP_PROFILE_READ,
  PROGRESS_READ,
  authorizeLearnerRead,
  authorizeLearnerReadTiers,
  decideFromGrants,
  listAccessibleLearnerGrants,
  listTeacherLearnerIds,
  loadLearnerGrantEntries,
  resolveLearnerActionAccess,
  resolveTeacherLink,
  type LearnerReadPolicy,
} from "../learner-policy/index.js";

type Db = ReturnType<typeof createDb>;

const STRICT = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";

let db: Db | null = null;
let stopContainer: (() => Promise<void>) | null = null;
let skipReason = "";

async function resolveUrl(): Promise<string | null> {
  if (process.env.AIVO_TEST_DATABASE_URL) return process.env.AIVO_TEST_DATABASE_URL;
  try {
    const { PostgreSqlContainer } = await import("@testcontainers/postgresql");
    const container = await new PostgreSqlContainer("postgres:16").start();
    stopContainer = async () => {
      await container.stop();
    };
    return container.getConnectionUri();
  } catch {
    return null;
  }
}

interface Principal {
  sub: string;
  tenantId: string;
  role: string;
  learnerId?: string;
}

/** Everything the cases read: ids of the seeded rows, per principal. */
interface Fixture {
  tenantId: string;
  learner1: string;
  learner2: string;
  learnerUser: string;
  parent: Principal;
  coParentGrant: Principal & { grantId: string };
  coParentSeat: Principal & { seatId: string };
  teacherGrant: Principal & { grantId: string };
  teacherLegacy: Principal & { linkId: string };
  caregiverGrant: Principal & { grantL1: string; grantL2: string };
  caregiverLegacy: Principal & { linkId: string };
  caregiverRevoked: Principal;
  caregiverExpiring: Principal & { grantId: string; expiresAt: Date };
  caregiverPending: Principal & { grantId: string };
  caregiverDeclined: Principal & { linkId: string };
  therapistCaseload: Principal & { caseloadId: string };
  stranger: Principal;
}

let fx: Fixture;

async function seed(d: Db): Promise<Fixture> {
  const tag = randomUUID().slice(0, 8);
  const [tenant] = await d
    .insert(tenants)
    .values({ name: `learner-policy-${tag}`, type: "B2C_FAMILY" } as any)
    .returning({ id: tenants.id });
  const tenantId = tenant.id;

  const mkUser = async (role: string, label: string): Promise<Principal & { email: string }> => {
    const email = `lp-${label}-${tag}@test.local`;
    const [u] = await d
      .insert(users)
      .values({ tenantId, name: `lp ${label}`, email, role } as any)
      .returning({ id: users.id });
    return { sub: u.id, tenantId, role, email };
  };

  const parent = await mkUser("PARENT", "parent");
  const learnerUser = await mkUser("LEARNER", "kid");
  const siblingUser = await mkUser("LEARNER", "sibling");
  const [l1] = await d
    .insert(learners)
    .values({ tenantId, userId: learnerUser.sub, parentId: parent.sub, name: "Policy Kid" } as any)
    .returning({ id: learners.id });
  const [l2] = await d
    .insert(learners)
    .values({ tenantId, userId: siblingUser.sub, parentId: parent.sub, name: "Policy Sibling" } as any)
    .returning({ id: learners.id });

  const grant = async (args: {
    userId: string;
    learnerId?: string;
    relationship: string;
    status?: string;
    expiresAt?: Date | null;
    permissions?: Array<{ key: string; category?: string | null }>;
  }): Promise<string> => {
    const [g] = await d
      .insert(learnerAccessGrants)
      .values({
        tenantId,
        learnerId: args.learnerId ?? l1.id,
        grantedBy: parent.sub,
        userId: args.userId,
        relationship: args.relationship,
        invitationSource: "parent_invited",
        status: args.status ?? "ACCEPTED",
        expiresAt: args.expiresAt ?? null,
        ...(args.status === "REVOKED" ? { revokedAt: new Date(), revokedBy: parent.sub } : {}),
      } as any)
      .returning({ id: learnerAccessGrants.id });
    for (const p of args.permissions ?? []) {
      await d.insert(accessGrantPermissions).values({
        grantId: g.id,
        permissionKey: p.key,
        sensitiveCategory: p.category ?? null,
        grantedBy: parent.sub,
      } as any);
    }
    return g.id;
  };
  const caregiverLink = async (u: { sub: string; email: string }, status = "ACCEPTED"): Promise<string> => {
    const [row] = await d
      .insert(learnerCaregivers)
      .values({
        tenantId,
        learnerId: l1.id,
        caregiverEmail: u.email,
        caregiverUserId: u.sub,
        invitedBy: parent.sub,
        status,
        acceptedAt: status === "ACCEPTED" ? new Date() : null,
      } as any)
      .returning({ id: learnerCaregivers.id });
    return row.id;
  };
  const progress = [{ key: "caregiver.progress.view" }];

  const coParentGrant = await mkUser("PARENT", "co-grant");
  const coParentGrantId = await grant({ userId: coParentGrant.sub, relationship: "guardian" });

  const coParentSeat = await mkUser("PARENT", "co-seat");
  const [seat] = await d
    .insert(learnerParents)
    .values({
      tenantId,
      learnerId: l1.id,
      userId: coParentSeat.sub,
      parentEmail: coParentSeat.email,
      isPrimary: false,
      source: "family_invitation",
      status: "ACCEPTED",
      invitedBy: parent.sub,
      acceptedAt: new Date(),
    } as any)
    .returning({ id: learnerParents.id });

  const teacherGrant = await mkUser("TEACHER", "teacher-grant");
  const teacherGrantId = await grant({ userId: teacherGrant.sub, relationship: "parent_invited_teacher" });

  const teacherLegacy = await mkUser("TEACHER", "teacher-legacy");
  const [teacherLink] = await d
    .insert(learnerTeachers)
    .values({
      tenantId,
      learnerId: l1.id,
      teacherEmail: teacherLegacy.email,
      teacherUserId: teacherLegacy.sub,
      invitedBy: parent.sub,
      source: "district",
      status: "ACCEPTED",
      acceptedAt: new Date(),
    } as any)
    .returning({ id: learnerTeachers.id });

  const caregiverGrant = await mkUser("CAREGIVER", "cg-grant");
  const cgGrantL1 = await grant({
    userId: caregiverGrant.sub,
    relationship: "caregiver",
    permissions: [...progress, { key: "caregiver.support_plan.view", category: "clinical" }],
  });
  const cgGrantL2 = await grant({
    userId: caregiverGrant.sub,
    learnerId: l2.id,
    relationship: "caregiver",
    permissions: progress,
  });

  const caregiverLegacy = await mkUser("CAREGIVER", "cg-legacy");
  const cgLegacyLink = await caregiverLink(caregiverLegacy);

  // A REVOKED canonical grant tombstones the stale ACCEPTED legacy link (B11).
  const caregiverRevoked = await mkUser("CAREGIVER", "cg-revoked");
  await grant({ userId: caregiverRevoked.sub, relationship: "caregiver", status: "REVOKED", permissions: progress });
  await caregiverLink(caregiverRevoked);

  // Live now; past `expiresAt` the grant becomes a tombstone over the legacy link.
  const caregiverExpiring = await mkUser("CAREGIVER", "cg-expiring");
  const expiresAt = new Date(Date.now() + 60 * 60_000);
  const cgExpiringId = await grant({
    userId: caregiverExpiring.sub,
    relationship: "caregiver",
    expiresAt,
    permissions: progress,
  });
  await caregiverLink(caregiverExpiring);

  // A PENDING row covers its relationship but is never an authority.
  const caregiverPending = await mkUser("CAREGIVER", "cg-pending");
  const cgPendingId = await grant({
    userId: caregiverPending.sub,
    relationship: "caregiver",
    status: "PENDING",
    permissions: progress,
  });
  await caregiverLink(caregiverPending);

  // A DECLINED invitation neither grants nor tombstones: the legacy link speaks.
  const caregiverDeclined = await mkUser("CAREGIVER", "cg-declined");
  await grant({ userId: caregiverDeclined.sub, relationship: "caregiver", status: "DECLINED", permissions: progress });
  const cgDeclinedLink = await caregiverLink(caregiverDeclined);

  const therapistCaseload = await mkUser("THERAPIST", "caseload");
  const [caseload] = await d
    .insert(caseloadAssignments)
    .values({
      tenantId,
      therapistUserId: therapistCaseload.sub,
      learnerId: l1.id,
      organizationId: tenantId,
      status: "active",
      assignedBy: parent.sub,
    } as any)
    .returning({ id: caseloadAssignments.id });

  const stranger = await mkUser("TEACHER", "stranger");

  const p = (u: Principal) => ({ sub: u.sub, tenantId: u.tenantId, role: u.role });
  return {
    tenantId,
    learner1: l1.id,
    learner2: l2.id,
    learnerUser: learnerUser.sub,
    parent: p(parent),
    coParentGrant: { ...p(coParentGrant), grantId: coParentGrantId },
    coParentSeat: { ...p(coParentSeat), seatId: seat.id },
    teacherGrant: { ...p(teacherGrant), grantId: teacherGrantId },
    teacherLegacy: { ...p(teacherLegacy), linkId: teacherLink.id },
    caregiverGrant: { ...p(caregiverGrant), grantL1: cgGrantL1, grantL2: cgGrantL2 },
    caregiverLegacy: { ...p(caregiverLegacy), linkId: cgLegacyLink },
    caregiverRevoked: p(caregiverRevoked),
    caregiverExpiring: { ...p(caregiverExpiring), grantId: cgExpiringId, expiresAt },
    caregiverPending: { ...p(caregiverPending), grantId: cgPendingId },
    caregiverDeclined: { ...p(caregiverDeclined), linkId: cgDeclinedLink },
    therapistCaseload: { ...p(therapistCaseload), caseloadId: caseload.id },
    stranger: p(stranger),
  };
}

beforeAll(async () => {
  const url = await resolveUrl();
  if (!url) {
    skipReason = "no Docker/Postgres reachable (set AIVO_TEST_DATABASE_URL or start Docker)";
    if (STRICT) {
      throw new Error(`AIVO_REQUIRE_DB_CERTIFICATION=1 but ${skipReason} — this real-Postgres suite must execute, not skip`);
    }
    return;
  }
  const client = postgres(url, { max: 1 });
  const here = path.dirname(fileURLToPath(import.meta.url));
  await migrate(drizzle(client), { migrationsFolder: path.resolve(here, "..", "..", "drizzle") });
  await client.end({ timeout: 5 });

  db = createDb(url, { max: 4 });
  fx = await seed(db);
}, 180_000);

afterAll(async () => {
  await (db as unknown as { $client?: { end: (o: { timeout: number }) => Promise<void> } } | null)?.$client?.end({
    timeout: 5,
  });
  if (stopContainer) await stopContainer();
}, 60_000);

/** Every seeded principal whose authority is a care-team relationship (grant entries). */
function careTeamPrincipals(): Array<[string, Principal]> {
  return [
    ["teacherGrant", fx.teacherGrant],
    ["teacherLegacy", fx.teacherLegacy],
    ["caregiverGrant", fx.caregiverGrant],
    ["caregiverLegacy", fx.caregiverLegacy],
    ["caregiverRevoked", fx.caregiverRevoked],
    ["caregiverExpiring", fx.caregiverExpiring],
    ["caregiverPending", fx.caregiverPending],
    ["caregiverDeclined", fx.caregiverDeclined],
    ["therapistCaseload", fx.therapistCaseload],
    ["stranger", fx.stranger],
  ];
}

const principalOnly = (p: Principal) => ({ sub: p.sub, tenantId: p.tenantId });

describe("loadLearnerGrantEntries (single-learner grant listing)", () => {
  it("equals the bulk listing's entries for that learner, in order, for every principal and learner", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const all: Array<[string, Principal]> = [
      ["parent", fx.parent],
      ["coParentGrant", fx.coParentGrant],
      ["coParentSeat", fx.coParentSeat],
      ...careTeamPrincipals(),
    ];
    for (const [label, principal] of all) {
      const bulk = await listAccessibleLearnerGrants(db, principalOnly(principal));
      for (const learnerId of [fx.learner1, fx.learner2]) {
        const single = await loadLearnerGrantEntries(db, principalOnly(principal), learnerId);
        expect(single, `${label} on ${learnerId === fx.learner1 ? "learner1" : "learner2"}`).toEqual(
          bulk.get(learnerId) ?? [],
        );
      }
    }
  });

  it("narrows to the learner: a principal with grants on two learners only gets that learner's entries", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const l1 = await loadLearnerGrantEntries(db, principalOnly(fx.caregiverGrant), fx.learner1);
    expect(l1).toEqual([
      {
        id: fx.caregiverGrant.grantL1,
        learnerId: fx.learner1,
        relationship: "caregiver",
        status: "ACCEPTED",
        permissions: expect.arrayContaining(["caregiver.progress.view", "caregiver.support_plan.view"]),
        sensitiveCategories: ["clinical"],
        via: "grant",
      },
    ]);
    expect(l1[0].permissions).toHaveLength(2);
    const l2 = await loadLearnerGrantEntries(db, principalOnly(fx.caregiverGrant), fx.learner2);
    expect(l2).toEqual([
      {
        id: fx.caregiverGrant.grantL2,
        learnerId: fx.learner2,
        relationship: "caregiver",
        status: "ACCEPTED",
        permissions: ["caregiver.progress.view"],
        sensitiveCategories: [],
        via: "grant",
      },
    ]);
  });

  it("synthesizes an uncovered legacy link to the relationship's catalogue defaults", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const [entry, ...rest] = await loadLearnerGrantEntries(db, principalOnly(fx.caregiverLegacy), fx.learner1);
    expect(rest).toEqual([]);
    expect(entry).toMatchObject({
      id: fx.caregiverLegacy.linkId,
      learnerId: fx.learner1,
      relationship: "caregiver",
      status: "ACCEPTED",
      via: "legacy",
    });
    expect([...entry.permissions].sort()).toEqual([...defaultPermissionsForRelationship("caregiver")].sort());

    const teacher = await loadLearnerGrantEntries(db, principalOnly(fx.teacherLegacy), fx.learner1);
    expect(teacher).toHaveLength(1);
    expect(teacher[0]).toMatchObject({
      id: fx.teacherLegacy.linkId,
      relationship: "district_teacher",
      status: "ACCEPTED",
      via: "legacy",
    });
  });

  it("applies the canonical tombstones: revoked and time-expired grants suppress the stale legacy link", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    expect(await loadLearnerGrantEntries(db, principalOnly(fx.caregiverRevoked), fx.learner1)).toEqual([]);

    // Before expiry the canonical grant speaks (the legacy link is covered)…
    const live = await loadLearnerGrantEntries(db, principalOnly(fx.caregiverExpiring), fx.learner1);
    expect(live.map((e) => [e.id, e.via, e.status])).toEqual([[fx.caregiverExpiring.grantId, "grant", "ACCEPTED"]]);
    // …after it, the time-expired row is a tombstone — nothing, not the legacy link.
    const later = new Date(fx.caregiverExpiring.expiresAt.getTime() + 60_000);
    expect(await loadLearnerGrantEntries(db, principalOnly(fx.caregiverExpiring), fx.learner1, later)).toEqual([]);
    expect(
      (await listAccessibleLearnerGrants(db, principalOnly(fx.caregiverExpiring), later)).get(fx.learner1) ?? [],
    ).toEqual([]);
  });

  it("keeps PENDING rows as covering (non-authority) entries and ignores DECLINED invitations", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const pending = await loadLearnerGrantEntries(db, principalOnly(fx.caregiverPending), fx.learner1);
    expect(pending.map((e) => [e.id, e.via, e.status])).toEqual([[fx.caregiverPending.grantId, "grant", "PENDING"]]);
    expect(decideFromGrants(pending, PROGRESS_READ)).toBe(false);

    const declined = await loadLearnerGrantEntries(db, principalOnly(fx.caregiverDeclined), fx.learner1);
    expect(declined.map((e) => [e.id, e.via, e.status])).toEqual([[fx.caregiverDeclined.linkId, "legacy", "ACCEPTED"]]);
  });

  it("lists an active caseload as the district-default clinical authority", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const entries = await loadLearnerGrantEntries(db, principalOnly(fx.therapistCaseload), fx.learner1);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      id: fx.therapistCaseload.caseloadId,
      learnerId: fx.learner1,
      relationship: "district_therapist",
      status: "ACCEPTED",
      sensitiveCategories: ["clinical"],
      via: "caseload",
    });
    expect(entries[0].permissions).toContain("therapist.support_plan.view");
    expect(await loadLearnerGrantEntries(db, principalOnly(fx.therapistCaseload), fx.learner2)).toEqual([]);
  });

  it("lists no care-team authority for ownership, co-parents or strangers, and nothing for invalid ids", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    expect(await loadLearnerGrantEntries(db, principalOnly(fx.parent), fx.learner1)).toEqual([]);
    expect(await loadLearnerGrantEntries(db, principalOnly(fx.coParentSeat), fx.learner1)).toEqual([]);
    expect(await loadLearnerGrantEntries(db, principalOnly(fx.stranger), fx.learner1)).toEqual([]);
    // The canonical guardian grant IS a grant row (relationship guardian).
    const coParent = await loadLearnerGrantEntries(db, principalOnly(fx.coParentGrant), fx.learner1);
    expect(coParent.map((e) => [e.id, e.relationship, e.via])).toEqual([[fx.coParentGrant.grantId, "guardian", "grant"]]);

    expect(await loadLearnerGrantEntries(db, { sub: "not-a-uuid", tenantId: fx.tenantId }, fx.learner1)).toEqual([]);
    expect(await loadLearnerGrantEntries(db, { sub: fx.caregiverGrant.sub, tenantId: "tenant-demo" }, fx.learner1)).toEqual(
      [],
    );
    expect(await loadLearnerGrantEntries(db, principalOnly(fx.caregiverGrant), "not-a-uuid")).toEqual([]);
  });

  // principals × policies round-trips against the shared Postgres; measured
  // past 5s on a loaded CI runner.
  it("decides tiers exactly like authorizeLearnerRead for every care-team principal", { timeout: 30_000 }, async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const policies: Array<[string, LearnerReadPolicy]> = [
      ["PROGRESS_READ", PROGRESS_READ],
      ["CLINICAL_PROFILE_READ", CLINICAL_PROFILE_READ],
      ["IEP_PROFILE_READ", IEP_PROFILE_READ],
    ];
    const seen = { allow: 0, deny: 0 };
    for (const [label, principal] of careTeamPrincipals()) {
      const entries = await loadLearnerGrantEntries(db, principalOnly(principal), fx.learner1);
      for (const [policyName, policy] of policies) {
        const read = await authorizeLearnerRead(db, principal, fx.learner1, policy);
        expect(decideFromGrants(entries, policy), `${label} under ${policyName}`).toBe(read.allow);
        seen[read.allow ? "allow" : "deny"] += 1;
      }
    }
    // The matrix exercises both outcomes, so agreement is not vacuous.
    expect(seen.allow).toBeGreaterThan(0);
    expect(seen.deny).toBeGreaterThan(0);
  });

  it("throws on a lookup failure so callers fail closed", async () => {
    const broken = {
      transaction: async () => {
        throw new Error("connection refused");
      },
    } as unknown as Db;
    await expect(
      loadLearnerGrantEntries(broken, { sub: randomUUID(), tenantId: randomUUID() }, randomUUID()),
    ).rejects.toThrow("connection refused");
  });
});

describe("authorizeLearnerRead: relationship and grantId on allow (additive)", () => {
  it.for(["district", "school", "sis", "classroom"])(
    "keeps a %s teacher's roster access when the parent revokes a separate invitation",
    async (source, ctx) => {
      if (!db) return ctx.skip(skipReason);
      const email = `lp-${source}-${randomUUID().slice(0, 8)}@test.local`;
      const [teacher] = await db.insert(users).values({
        tenantId: fx.tenantId, name: "Roster Teacher", email, role: "TEACHER",
      }).returning({ id: users.id });
      const [link] = await db.insert(learnerTeachers).values({
        tenantId: fx.tenantId, learnerId: fx.learner1, teacherUserId: teacher.id, teacherEmail: email,
        invitedBy: teacher.id, status: "ACCEPTED", source, countsTowardPlan: false,
      }).returning({ id: learnerTeachers.id });
      await db.insert(learnerAccessGrants).values({
        tenantId: fx.tenantId, learnerId: fx.learner1, userId: teacher.id, grantedBy: fx.parent.sub,
        invitationSource: "parent_invited", relationship: "parent_invited_teacher", status: "REVOKED",
        revokedAt: new Date(), revokedBy: fx.parent.sub,
      });
      const principal = { sub: teacher.id, tenantId: fx.tenantId, role: "TEACHER" };
      expect(await resolveTeacherLink(db, principal, fx.learner1)).toEqual({
        allow: true, reason: "policy.granted", relationship: "district_teacher", grantId: link.id,
      });
      expect(await listTeacherLearnerIds(db, principal)).toEqual([fx.learner1]);
    },
  );

  it("owner via learners.parent_id: guardian, no grant row", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    expect(await authorizeLearnerRead(db, fx.parent, fx.learner1, PROGRESS_READ)).toEqual({
      allow: true,
      via: "owner",
      relationship: "guardian",
    });
  });

  it("co-parent: guardian, carrying the canonical guardian grant or the learner_parents seat", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    expect(await authorizeLearnerRead(db, fx.coParentGrant, fx.learner1, PROGRESS_READ)).toEqual({
      allow: true,
      via: "owner",
      reason: "policy.granted",
      relationship: "guardian",
      grantId: fx.coParentGrant.grantId,
    });
    expect(await authorizeLearnerRead(db, fx.coParentSeat, fx.learner1, PROGRESS_READ)).toEqual({
      allow: true,
      via: "owner",
      reason: "policy.granted",
      relationship: "guardian",
      grantId: fx.coParentSeat.seatId,
    });
  });

  it("teacher: the teacher relationship and the canonical grant or legacy link that decided it", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    expect(await authorizeLearnerRead(db, fx.teacherGrant, fx.learner1, PROGRESS_READ)).toEqual({
      allow: true,
      via: "teacher",
      reason: "policy.granted",
      relationship: "parent_invited_teacher",
      grantId: fx.teacherGrant.grantId,
    });
    expect(await authorizeLearnerRead(db, fx.teacherLegacy, fx.learner1, PROGRESS_READ)).toEqual({
      allow: true,
      via: "teacher",
      reason: "policy.granted",
      relationship: "district_teacher",
      grantId: fx.teacherLegacy.linkId,
    });
  });

  it("caseload: district_therapist and the caseload assignment", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    expect(await authorizeLearnerRead(db, fx.therapistCaseload, fx.learner1, CLINICAL_PROFILE_READ)).toEqual({
      allow: true,
      via: "caseload",
      relationship: "district_therapist",
      grantId: fx.therapistCaseload.caseloadId,
    });
  });

  it("grant: the resolver candidate's relationship and id — this learner's grant, or the synthesized legacy link", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    expect(await authorizeLearnerRead(db, fx.caregiverGrant, fx.learner1, PROGRESS_READ)).toEqual({
      allow: true,
      via: "grant",
      reason: "policy.granted",
      relationship: "caregiver",
      grantId: fx.caregiverGrant.grantL1,
    });
    expect(await authorizeLearnerRead(db, fx.caregiverGrant, fx.learner2, PROGRESS_READ)).toMatchObject({
      allow: true,
      via: "grant",
      grantId: fx.caregiverGrant.grantL2,
    });
    expect(await authorizeLearnerRead(db, fx.caregiverLegacy, fx.learner1, PROGRESS_READ)).toEqual({
      allow: true,
      via: "grant",
      reason: "policy.granted",
      relationship: "caregiver",
      grantId: fx.caregiverLegacy.linkId,
    });
    // The same candidate the action resolver picks.
    const action = await resolveLearnerActionAccess(db, {
      user: fx.caregiverGrant,
      action: "caregiver.progress.view",
      learnerId: fx.learner1,
    });
    expect(action).toEqual({
      allow: true,
      reason: "policy.granted",
      grantId: fx.caregiverGrant.grantL1,
      relationship: "caregiver",
    });
  });

  it("self and platform staff: unchanged, no relationship row decides them", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const self = { sub: fx.learnerUser, tenantId: fx.tenantId, role: "LEARNER", learnerId: fx.learner1 };
    expect(await authorizeLearnerRead(db, self, fx.learner1, PROGRESS_READ)).toEqual({ allow: true, via: "self" });
    const admin = { sub: randomUUID(), tenantId: randomUUID(), role: "PLATFORM_ADMIN" };
    expect(await authorizeLearnerRead(db, admin, fx.learner1, PROGRESS_READ)).toEqual({
      allow: true,
      via: "platform_admin",
    });
  });

  it("denials keep their exact shape: { allow: false, reason } and nothing else", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    expect(await authorizeLearnerRead(db, fx.caregiverRevoked, fx.learner1, PROGRESS_READ)).toEqual({
      allow: false,
      reason: "policy.denied_status_revoked",
    });
    expect(await authorizeLearnerRead(db, fx.caregiverPending, fx.learner1, PROGRESS_READ)).toEqual({
      allow: false,
      reason: "policy.denied_no_grant",
    });
    expect(await authorizeLearnerRead(db, fx.stranger, fx.learner1, PROGRESS_READ)).toEqual({
      allow: false,
      reason: "policy.denied_no_grant",
    });
    // A teacher on a clinical-only surface (allowTeacher: false) is not a grant candidate.
    expect(await authorizeLearnerRead(db, fx.teacherGrant, fx.learner1, CLINICAL_PROFILE_READ)).toEqual({
      allow: false,
      reason: "policy.denied_no_grant",
    });
  });

  it("the tiered decision carries the same fields on its base decision", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const tiered = await authorizeLearnerReadTiers(db, fx.caregiverGrant, fx.learner1, PROGRESS_READ, {
      clinical: CLINICAL_PROFILE_READ,
    });
    expect(tiered).toEqual({
      allow: true,
      decision: {
        allow: true,
        via: "grant",
        reason: "policy.granted",
        relationship: "caregiver",
        grantId: fx.caregiverGrant.grantL1,
      },
      extras: { clinical: true },
    });
  });

  it("the grant a decision names is the live row: revoking it ends both the decision and the entries", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    // Its own caregiver, so the shared fixture above is never mutated.
    const [u] = await db
      .insert(users)
      .values({
        tenantId: fx.tenantId,
        name: "lp cg-to-revoke",
        email: `lp-cg-to-revoke-${randomUUID().slice(0, 8)}@test.local`,
        role: "CAREGIVER",
      } as any)
      .returning({ id: users.id });
    const [g] = await db
      .insert(learnerAccessGrants)
      .values({
        tenantId: fx.tenantId,
        learnerId: fx.learner2,
        grantedBy: fx.parent.sub,
        userId: u.id,
        relationship: "caregiver",
        invitationSource: "parent_invited",
        status: "ACCEPTED",
      } as any)
      .returning({ id: learnerAccessGrants.id });
    await db.insert(accessGrantPermissions).values({
      grantId: g.id,
      permissionKey: "caregiver.progress.view",
      grantedBy: fx.parent.sub,
    } as any);
    const caregiver = { sub: u.id, tenantId: fx.tenantId, role: "CAREGIVER" };

    expect(await authorizeLearnerRead(db, caregiver, fx.learner2, PROGRESS_READ)).toMatchObject({
      allow: true,
      via: "grant",
      grantId: g.id,
    });
    expect((await loadLearnerGrantEntries(db, principalOnly(caregiver), fx.learner2)).map((e) => e.id)).toEqual([g.id]);

    await db
      .update(learnerAccessGrants)
      .set({ status: "REVOKED", revokedAt: new Date(), revokedBy: fx.parent.sub } as any)
      .where(eq(learnerAccessGrants.id, g.id));
    expect(await authorizeLearnerRead(db, caregiver, fx.learner2, PROGRESS_READ)).toEqual({
      allow: false,
      reason: "policy.denied_status_revoked",
    });
    expect(await loadLearnerGrantEntries(db, principalOnly(caregiver), fx.learner2)).toEqual([]);
  });
});
