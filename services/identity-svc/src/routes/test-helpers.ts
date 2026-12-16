/**
 * Test-only routes for end-to-end and integration tests.
 *
 * These routes are ONLY registered when `IDENTITY_TEST_MODE=1` is set in the
 * environment. They MUST NEVER be enabled in production: they expose enough
 * to bypass MFA challenges (by reading the latest one-time code) and seed
 * arbitrary users.
 *
 * The startup logger surfaces a loud warning when this module registers, and
 * the route handlers themselves re-check the env flag on every request as
 * defense-in-depth (so flipping the flag at runtime instantly disables them).
 */
import { FastifyInstance } from "fastify";
import {
  users,
  mfaCodes,
  tenants,
  learners,
  learnerTeachers,
  iepProfiles,
  iepProgressNotes,
  iepEvaluations,
  parentInAppNotifications,
  webLearnerProfiles,
  districtAdminInvites,
  identityLinks,
  userContactMethods,
  clerkMigrationLedger,
  auditEvents,
  sessions,
  passwordHistory,
  appendAudit,
} from "@aivo/db";
import { eq, and, sql, desc, inArray } from "drizzle-orm";
import argon2 from "argon2";
import crypto from "node:crypto";
import { signJWT, hashOtpCode } from "@aivo/security";
import { mintInviteToken } from "./district-invitations.js";
import { hashPassword, selfServeTenantSpec } from "./auth.js";
import {
  restoreClerkLinksForReactivatedUser,
  retryClerkUnlockForUser,
} from "../services/clerk-lifecycle.js";
import {
  FIXTURE_AUTH_HEADER,
  fixtureAuthConfigured,
  fixtureAuthHeaderValid,
} from "../lib/fixture-auth.js";
import {
  getTestLastMfaCodeByEmailSchema,
  testSeedDistrictAdminSchema,
  testSeedIepTimelineFixtureSchema,
  testSeedIepEvaluationFixtureSchema,
  testSeedIepAuthoringFixtureSchema,
} from "./schemas.js";
import { identityRouteLog } from "../lib/route-log.js";

/**
 * Fixture tokens carry the sid of a REAL sessions row (R7): the per-request
 * authority check refuses a native-session sid with no live row, so a fixture
 * token must look exactly like a login. The row's refresh token is a hash of
 * a value nobody holds; the row expires with the fixture's useful life.
 */
async function fixtureSessionId(db: any, userId: string): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(sessions).values({
    id,
    userId,
    refreshToken: crypto.createHash("sha256").update(crypto.randomUUID()).digest("hex"),
    expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000),
    provider: "e2e-fixture",
    authenticatedAt: new Date(),
  });
  return id;
}

function testModeEnabled(): boolean {
  return process.env.IDENTITY_TEST_MODE === "1" && process.env.NODE_ENV !== "production";
}

export function registerTestHelperRoutes(app: FastifyInstance) {
  if (!testModeEnabled()) return;

  identityRouteLog.logger.warn(
    "IDENTITY_TEST_MODE=1: registering /api/__test__/* helper routes. NEVER enable in production.",
  );

  // Liveness probe consumed by `identityTestModeReachable()` in
  // e2e/lib/fixtures.ts. When test mode is off this returns 404 (the
  // module isn't registered at all), so probing for 200 == "test mode
  // is on" is sufficient.
  app.get("/api/__test__/health", async (_req, reply) => {
    if (!testModeEnabled()) return reply.status(404).send({ error: "Not found" });
    return { ok: true, mode: "test", service: "identity-svc" };
  });

  // Idempotent seed for a B2C_FAMILY parent. Used by the Stripe purchase
  // → entitlement and learner lesson-loop e2e specs. Returns a real
  // access token so the caller can drive authenticated requests against
  // billing-svc / tutor-svc.
  app.post<{ Body: { email: string; password: string; tenantName?: string; tenantId?: string } }>(
    "/api/__test__/seed-parent",
    async (req, reply) => {
      if (!testModeEnabled()) return reply.status(404).send({ error: "Not found" });
      const db = (app as any).db;
      const { email, password, tenantName, tenantId } = req.body ?? ({} as any);
      if (!email || !password) {
        return reply.status(400).send({ error: "email and password required" });
      }
      const lcEmail = email.toLowerCase();

      // When tenantId is supplied (district-pilot e2e), seed the parent INTO that
      // existing tenant — so the parent lives under the district, not a new B2C
      // tenant. Otherwise create/reuse a B2C_FAMILY tenant by name.
      let tenant: any;
      if (tenantId) {
        [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
        if (!tenant) return reply.status(400).send({ error: "tenantId not found" });
      } else {
        const desiredTenantName = tenantName ?? `E2E Family ${lcEmail}`;
        [tenant] = await db
          .select()
          .from(tenants)
          .where(eq(tenants.name, desiredTenantName))
          .limit(1);
        if (!tenant) {
          [tenant] = await db
            .insert(tenants)
            .values({ name: desiredTenantName, type: "B2C_FAMILY" as any })
            .returning();
        }
      }

      const passwordHash = await argon2.hash(password);
      let [user] = await db.select().from(users).where(eq(users.email, lcEmail)).limit(1);
      if (user) {
        await db
          .update(users)
          .set({
            passwordHash,
            role: "PARENT",
            tenantId: tenant.id,
            mfaEnabled: false,
            deactivatedAt: null,
          })
          .where(eq(users.id, user.id));
        [user] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
      } else {
        [user] = await db
          .insert(users)
          .values({
            email: lcEmail,
            name: "E2E Parent",
            passwordHash,
            role: "PARENT" as any,
            tenantId: tenant.id,
            mfaEnabled: false,
          })
          .returning();
      }

      // Reactivation is only complete when the Clerk identity link is restored
      // too: clearing deactivatedAt above re-enables identifier matching, but a
      // link that a housekeeping reconcile pass parked at "suspended" keeps
      // gate 1 of the exchange refusing this account (403 account_deactivated).
      // This is the inverse of reconcileClerkDeactivations and the half of the
      // reset the WS-6 deactivated-account journey (J13) was missing — without
      // it a suspended link leaks across runs and poisons every later phase-A
      // sign-in. No-op for the many fixtures that never held a Clerk link.
      // The restore also unlocks the Clerk account the deactivation pass locked.
      const restoredLinks = await restoreClerkLinksForReactivatedUser(db, user.id);
      // Nothing to restore can still mean a locked Clerk account: a run killed
      // mid-cleanup, or a reset by a build from before the restore unlocked,
      // leaves an ACTIVE link whose Clerk user is refused at sign-in (Deploy —
      // Staging run 44560008297, J13 retry). Ask for the unlock again so the
      // fixture really is back to a known state.
      if (restoredLinks === 0) await retryClerkUnlockForUser(db, user.id);

      const accessToken = await signJWT({
        sub: user.id,
        tenantId: tenant.id,
        role: user.role,
        email: user.email,
        name: user.name,
        // Round 9: fixtures mint real-shaped access tokens — explicit
        // family + a fresh stable sid so step-up flows work end-to-end.
        token_use: "access",
        sid: await fixtureSessionId(db, user.id),
      });

      return {
        userId: user.id,
        tenantId: tenant.id,
        email: user.email,
        role: user.role,
        accessToken,
      };
    },
  );

  // Idempotent seed for a LEARNER child of an existing parent. The learner
  // gets their own underlying users row (role=LEARNER) plus a learners
  // row keyed by parentId so RLS-style scoping in family-svc works.
  app.post<{
    Body: { parentUserId: string; tenantId: string; name?: string; gradeLevel?: string };
  }>("/api/__test__/seed-learner", async (req, reply) => {
    if (!testModeEnabled()) return reply.status(404).send({ error: "Not found" });
    const db = (app as any).db;
    const { parentUserId, tenantId, name, gradeLevel } = req.body ?? ({} as any);
    if (!parentUserId || !tenantId) {
      return reply.status(400).send({ error: "parentUserId and tenantId required" });
    }
    const learnerName = name ?? `E2E Learner ${parentUserId.slice(0, 8)}`;
    // Reuse an existing learner for this parent so the helper stays
    // idempotent across reruns. Identified by (parentId, name).
    const existing = await db
      .select()
      .from(learners)
      .where(and(eq(learners.parentId, parentUserId), eq(learners.name, learnerName)))
      .limit(1);
    if (existing[0]) {
      return {
        learnerId: existing[0].id,
        learnerUserId: existing[0].userId,
        parentUserId,
        tenantId,
      };
    }
    // Underlying user row for the learner. argon2 hash is irrelevant —
    // learners don't log in via password — but the column is NOT NULL.
    const placeholderHash = await argon2.hash(`learner-placeholder-${Date.now()}`);
    const [learnerUser] = await db
      .insert(users)
      .values({
        email: `learner-${parentUserId.slice(0, 8)}-${Date.now()}@e2e.test`,
        name: learnerName,
        passwordHash: placeholderHash,
        role: "LEARNER" as any,
        tenantId,
        mfaEnabled: false,
      })
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({
        tenantId,
        userId: learnerUser.id,
        parentId: parentUserId,
        name: learnerName,
        gradeLevel: gradeLevel ?? "5",
      })
      .returning();
    // Mirror into the web-v2 learner store: billing's pilot seat usage
    // counts web_learner_profiles, so a seeded learner occupies a real seat.
    await db
      .insert(webLearnerProfiles)
      .values({
        id: learner.id,
        tenantId,
        data: { name: learnerName, createdAt: new Date().toISOString(), seededBy: "e2e" },
      })
      .onConflictDoNothing();
    return {
      learnerId: learner.id,
      learnerUserId: learnerUser.id,
      parentUserId,
      tenantId,
    };
  });

  // Fetch the latest unused login MFA code for an email. Used by Playwright
  // happy-path specs to complete the MFA challenge for forced-MFA roles.
  app.get<{ Params: { email: string } }>(
    "/api/__test__/last-mfa-code/:email",
    { schema: getTestLastMfaCodeByEmailSchema },
    async (req, reply) => {
      if (!testModeEnabled()) return reply.status(404).send({ error: "Not found" });
      const db = (app as any).db;
      const email = decodeURIComponent(req.params.email).toLowerCase();
      const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (!user) return reply.status(404).send({ error: "User not found" });
      const [latest] = await db
        .select()
        .from(mfaCodes)
        .where(
          and(
            eq(mfaCodes.userId, user.id),
            eq(mfaCodes.used, false),
            eq(mfaCodes.purpose, "login"),
          ),
        )
        .orderBy(sql`created_at DESC`)
        .limit(1);
      if (!latest) return reply.status(404).send({ error: "No MFA code issued" });
      // OTPs are hashed at rest (only code_hash is stored), so the
      // original challenge code is unrecoverable by design. Mint a fresh
      // valid code for the PENDING challenge instead — same generator and
      // hashing as the real flow, and verify-mfa picks the latest unused
      // row, so the returned plaintext authenticates exactly once.
      const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      await db.insert(mfaCodes).values({
        userId: user.id,
        codeHash: hashOtpCode(code),
        purpose: "login",
        expiresAt,
      });
      return { code, expiresAt };
    },
  );

  // Idempotent seeding for a DISTRICT_ADMIN test fixture used by e2e specs.
  app.post<{
    Body: {
      email: string;
      password: string;
      tenantName?: string;
      mfaEnabled?: boolean;
      seatLimit?: number;
    };
  }>(
    "/api/__test__/seed-district-admin",
    { schema: testSeedDistrictAdminSchema },
    async (req, reply) => {
      if (!testModeEnabled()) return reply.status(404).send({ error: "Not found" });
      const db = (app as any).db;
      const {
        email,
        password,
        tenantName = "E2E District Tenant",
        mfaEnabled = false,
        seatLimit,
      } = req.body;
      if (!email || !password) {
        return reply.status(400).send({ error: "email and password required" });
      }

      // Pilot district carries a seat cap so the Sprint 2 parent-invite e2e can
      // exercise seat enforcement. A unique tenant name per seatLimit avoids
      // colliding with the default tenant.
      const desiredTenantName =
        typeof seatLimit === "number" ? `${tenantName} (cap ${seatLimit})` : tenantName;
      let [tenant] = await db
        .select()
        .from(tenants)
        .where(eq(tenants.name, desiredTenantName))
        .limit(1);
      if (!tenant) {
        [tenant] = await db
          .insert(tenants)
          .values({
            name: desiredTenantName,
            type: "B2B_DISTRICT" as any,
            ...(typeof seatLimit === "number"
              ? { licensingTier: "B2B_SEAT_LICENSED", seatLimit }
              : {}),
          } as any)
          .returning();
      } else if (typeof seatLimit === "number") {
        await db
          .update(tenants)
          .set({ licensingTier: "B2B_SEAT_LICENSED", seatLimit } as any)
          .where(eq(tenants.id, tenant.id));
      }

      const passwordHash = await argon2.hash(password);
      const lcEmail = email.toLowerCase();
      let [user] = await db.select().from(users).where(eq(users.email, lcEmail)).limit(1);
      if (user) {
        await db
          .update(users)
          .set({
            passwordHash,
            role: "DISTRICT_ADMIN",
            tenantId: tenant.id,
            mfaEnabled,
            deactivatedAt: null,
          })
          .where(eq(users.id, user.id));
      } else {
        [user] = await db
          .insert(users)
          .values({
            email: lcEmail,
            name: "E2E District Admin",
            passwordHash,
            role: "DISTRICT_ADMIN",
            tenantId: tenant.id,
            mfaEnabled,
          })
          .returning();
      }

      const accessToken = await signJWT({
        sub: user.id,
        tenantId: tenant.id,
        role: user.role,
        email: user.email,
        name: user.name,
        // Round 9: fixtures mint real-shaped access tokens — explicit
        // family + a fresh stable sid so step-up flows work end-to-end.
        token_use: "access",
        sid: await fixtureSessionId(db, user.id),
      });
      return {
        id: user.id,
        userId: user.id,
        email: user.email,
        role: user.role,
        tenantId: tenant.id,
        accessToken,
      };
    },
  );

  // Idempotent seed for a SCHOOL_ADMIN under a B2B_SCHOOL tenant. Mirrors
  // seed-district-admin; consumed by e2e/lib/fixtures.ts seedSchoolAdmin
  // (admin-console RBAC specs need a real non-platform admin token).
  app.post<{
    Body: { email: string; password: string; tenantName?: string; mfaEnabled?: boolean };
  }>("/api/__test__/seed-school-admin", async (req, reply) => {
    if (!testModeEnabled()) return reply.status(404).send({ error: "Not found" });
    const db = (app as any).db;
    const {
      email,
      password,
      tenantName = "E2E School Tenant",
      mfaEnabled = false,
    } = req.body ?? ({} as any);
    if (!email || !password) {
      return reply.status(400).send({ error: "email and password required" });
    }

    let [tenant] = await db.select().from(tenants).where(eq(tenants.name, tenantName)).limit(1);
    if (!tenant) {
      [tenant] = await db
        .insert(tenants)
        .values({ name: tenantName, type: "B2B_SCHOOL" as any } as any)
        .returning();
    }

    const passwordHash = await argon2.hash(password);
    const lcEmail = email.toLowerCase();
    let [user] = await db.select().from(users).where(eq(users.email, lcEmail)).limit(1);
    if (user) {
      await db
        .update(users)
        .set({
          passwordHash,
          role: "SCHOOL_ADMIN",
          tenantId: tenant.id,
          mfaEnabled,
          deactivatedAt: null,
        })
        .where(eq(users.id, user.id));
    } else {
      [user] = await db
        .insert(users)
        .values({
          email: lcEmail,
          name: "E2E School Admin",
          passwordHash,
          role: "SCHOOL_ADMIN",
          tenantId: tenant.id,
          mfaEnabled,
        })
        .returning();
    }

    const accessToken = await signJWT({
      sub: user.id,
      tenantId: tenant.id,
      role: user.role,
      email: user.email,
      name: user.name,
      // Round 9: explicit family + fresh stable sid (see above).
      token_use: "access",
      sid: await fixtureSessionId(db, user.id),
    });
    return {
      id: user.id,
      userId: user.id,
      email: user.email,
      role: user.role,
      tenantId: tenant.id,
      accessToken,
    };
  });

  // Idempotent seed for a tenant-less SUPPORT platform-staff user. The admin
  // console's nav-shell e2e uses it to prove role-gated items stay hidden
  // for non-admin platform roles.
  app.post<{ Body: { email: string; password: string } }>(
    "/api/__test__/seed-support",
    async (req, reply) => {
      if (!testModeEnabled()) return reply.status(404).send({ error: "Not found" });
      const db = (app as any).db;
      const { email, password } = req.body ?? ({} as any);
      if (!email || !password) {
        return reply.status(400).send({ error: "email and password required" });
      }
      const lcEmail = email.toLowerCase();
      const passwordHash = await argon2.hash(password);
      let [user] = await db.select().from(users).where(eq(users.email, lcEmail)).limit(1);
      if (user) {
        await db
          .update(users)
          .set({
            passwordHash,
            role: "SUPPORT",
            tenantId: null,
            mfaEnabled: false,
            deactivatedAt: null,
          })
          .where(eq(users.id, user.id));
        [user] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
      } else {
        [user] = await db
          .insert(users)
          .values({
            email: lcEmail,
            name: "E2E Support Staff",
            passwordHash,
            role: "SUPPORT" as any,
            tenantId: null,
            mfaEnabled: false,
          })
          .returning();
      }
      const accessToken = await signJWT({
        sub: user.id,
        tenantId: null,
        role: user.role,
        email: user.email,
        name: user.name,
        // Round 9: explicit family + fresh stable sid (see above).
        token_use: "access",
        sid: await fixtureSessionId(db, user.id),
      });
      return {
        id: user.id,
        userId: user.id,
        email: user.email,
        role: user.role,
        tenantId: "",
        accessToken,
      };
    },
  );

  // Idempotent seed for a PLATFORM_ADMIN. Used by the district-pilot e2e to
  // drive POST /api/admin/pilots with a real platform-admin bearer token.
  // Platform admins are tenant-less; the response shape mirrors the other
  // seed-* helpers (e2e/lib/fixtures.ts seedPlatformAdmin).
  app.post<{ Body: { email: string; password: string; mfaEnabled?: boolean } }>(
    "/api/__test__/seed-platform-admin",
    async (req, reply) => {
      if (!testModeEnabled()) return reply.status(404).send({ error: "Not found" });
      const db = (app as any).db;
      const { email, password, mfaEnabled = false } = req.body ?? ({} as any);
      if (!email || !password) {
        return reply.status(400).send({ error: "email and password required" });
      }
      const lcEmail = email.toLowerCase();
      const passwordHash = await argon2.hash(password);
      let [user] = await db.select().from(users).where(eq(users.email, lcEmail)).limit(1);
      if (user) {
        await db
          .update(users)
          .set({
            passwordHash,
            role: "PLATFORM_ADMIN",
            tenantId: null,
            mfaEnabled,
            deactivatedAt: null,
          })
          .where(eq(users.id, user.id));
        [user] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
      } else {
        [user] = await db
          .insert(users)
          .values({
            email: lcEmail,
            name: "E2E Platform Admin",
            passwordHash,
            role: "PLATFORM_ADMIN" as any,
            tenantId: null,
            mfaEnabled,
          })
          .returning();
      }
      const accessToken = await signJWT({
        sub: user.id,
        tenantId: null,
        role: user.role,
        email: user.email,
        name: user.name,
        // Round 9: explicit family + fresh stable sid (see above).
        token_use: "access",
        sid: await fixtureSessionId(db, user.id),
      });
      return { userId: user.id, tenantId: "", role: user.role, accessToken };
    },
  );

  // Idempotent seeding for the parent IEP "Updates" timeline e2e fixture.
  // Builds two tenants:
  //   - Tenant A (B2C_FAMILY): a PARENT with a LEARNER child + a finalised
  //     IEP profile + two progress notes (one parent-visible, one internal).
  //   - Tenant B (B2B_SCHOOL): a TEACHER with no relationship to the
  //     learner above. Used to assert cross-tenant access is blocked.
  // Re-running the endpoint resets passwords + replaces the seeded notes
  // so the spec sees a deterministic timeline on every run.
  app.post<{
    Body: {
      parentEmail: string;
      parentPassword: string;
      teacherEmail: string;
      teacherPassword: string;
      learnerName?: string;
      parentNoteBody?: string;
      internalNoteBody?: string;
      // Sprint 3 task #18: when true, additionally seed an unread row in
      // parent_in_app_notifications so the spec can assert the global
      // dashboard bell picks up IEP-pipeline events, not just legacy
      // parent_notifications.
      seedInAppUnread?: boolean;
      inAppTitle?: string;
    };
  }>(
    "/api/__test__/seed-iep-timeline-fixture",
    { schema: testSeedIepTimelineFixtureSchema },
    async (req, reply) => {
      if (!testModeEnabled()) return reply.status(404).send({ error: "Not found" });
      const db = (app as any).db;
      const {
        parentEmail,
        parentPassword,
        teacherEmail,
        teacherPassword,
        learnerName = "E2E Updates Learner",
        parentNoteBody = "PARENT_VISIBLE_NOTE_BODY: timeline e2e parent-visible",
        internalNoteBody = "INTERNAL_ONLY_NOTE_BODY: timeline e2e internal-only",
        seedInAppUnread = false,
        inAppTitle = "E2E in-app: new progress note",
      } = req.body;
      if (!parentEmail || !parentPassword || !teacherEmail || !teacherPassword) {
        return reply.status(400).send({
          error: "parentEmail, parentPassword, teacherEmail, teacherPassword required",
        });
      }
      if (parentEmail.toLowerCase() === teacherEmail.toLowerCase()) {
        return reply.status(400).send({ error: "parent and teacher emails must differ" });
      }

      // Two distinct tenants — names keyed off the email so concurrent runs
      // with different fixtures don't collide.
      const parentTenantName = `E2E Family Tenant <${parentEmail.toLowerCase()}>`;
      const teacherTenantName = `E2E School Tenant <${teacherEmail.toLowerCase()}>`;

      let [parentTenant] = await db
        .select()
        .from(tenants)
        .where(eq(tenants.name, parentTenantName))
        .limit(1);
      if (!parentTenant) {
        [parentTenant] = await db
          .insert(tenants)
          .values({ name: parentTenantName, type: "B2C_FAMILY" as any })
          .returning();
      }
      let [teacherTenant] = await db
        .select()
        .from(tenants)
        .where(eq(tenants.name, teacherTenantName))
        .limit(1);
      if (!teacherTenant) {
        [teacherTenant] = await db
          .insert(tenants)
          .values({ name: teacherTenantName, type: "B2B_SCHOOL" as any })
          .returning();
      }

      async function upsertUser(
        email: string,
        password: string,
        role: string,
        name: string,
        tenantId: string,
      ) {
        const lc = email.toLowerCase();
        const passwordHash = await argon2.hash(password);
        let [u] = await db.select().from(users).where(eq(users.email, lc)).limit(1);
        if (u) {
          await db
            .update(users)
            .set({
              passwordHash,
              role: role as any,
              tenantId,
              mfaEnabled: false,
              deactivatedAt: null,
            })
            .where(eq(users.id, u.id));
          [u] = await db.select().from(users).where(eq(users.id, u.id)).limit(1);
        } else {
          [u] = await db
            .insert(users)
            .values({
              email: lc,
              name,
              passwordHash,
              role: role as any,
              tenantId,
              mfaEnabled: false,
            })
            .returning();
        }
        return u;
      }

      const parentUser = await upsertUser(
        parentEmail,
        parentPassword,
        "PARENT",
        "E2E Parent",
        parentTenant.id,
      );
      const teacherUser = await upsertUser(
        teacherEmail,
        teacherPassword,
        "TEACHER",
        "E2E Teacher",
        teacherTenant.id,
      );

      // Learner needs an underlying user row (LEARNER role). Look up by a
      // synthetic name+parent pair so we don't need a separate email.
      const learnerUserName = `${learnerName} <${parentUser.id}>`;
      let [learnerUser] = await db
        .select()
        .from(users)
        .where(and(eq(users.name, learnerUserName), eq(users.role, "LEARNER" as any)))
        .limit(1);
      if (!learnerUser) {
        [learnerUser] = await db
          .insert(users)
          .values({
            name: learnerUserName,
            role: "LEARNER" as any,
            tenantId: parentTenant.id,
          })
          .returning();
      } else if (learnerUser.tenantId !== parentTenant.id) {
        await db
          .update(users)
          .set({ tenantId: parentTenant.id })
          .where(eq(users.id, learnerUser.id));
      }

      let [learner] = await db
        .select()
        .from(learners)
        .where(and(eq(learners.userId, learnerUser.id), eq(learners.parentId, parentUser.id)))
        .limit(1);
      if (!learner) {
        [learner] = await db
          .insert(learners)
          .values({
            tenantId: parentTenant.id,
            userId: learnerUser.id,
            parentId: parentUser.id,
            name: learnerName,
            gradeLevel: "3",
          })
          .returning();
      } else if (learner.tenantId !== parentTenant.id) {
        await db
          .update(learners)
          .set({ tenantId: parentTenant.id })
          .where(eq(learners.id, learner.id));
      }

      let [profile] = await db
        .select()
        .from(iepProfiles)
        .where(eq(iepProfiles.learnerId, learner.id))
        .orderBy(sql`updated_at DESC`)
        .limit(1);
      if (!profile) {
        [profile] = await db
          .insert(iepProfiles)
          .values({
            learnerId: learner.id,
            source: "authored",
            lifecycleState: "finalised",
            gradeLevel: "3",
          })
          .returning();
      } else if (profile.lifecycleState !== "finalised") {
        [profile] = await db
          .update(iepProfiles)
          .set({ lifecycleState: "finalised", updatedAt: new Date() })
          .where(eq(iepProfiles.id, profile.id))
          .returning();
      }

      // Reset notes for this profile so each run starts clean — otherwise
      // re-runs would accumulate duplicates that confuse the assertions.
      await db.delete(iepProgressNotes).where(eq(iepProgressNotes.iepProfileId, profile.id));
      const [parentNote] = await db
        .insert(iepProgressNotes)
        .values({
          iepProfileId: profile.id,
          learnerId: learner.id,
          authorId: parentUser.id,
          body: parentNoteBody,
          visibility: "parent",
        })
        .returning();
      const [internalNote] = await db
        .insert(iepProgressNotes)
        .values({
          iepProfileId: profile.id,
          learnerId: learner.id,
          authorId: parentUser.id,
          body: internalNoteBody,
          visibility: "internal",
        })
        .returning();

      let inAppNotificationId: string | null = null;
      if (seedInAppUnread) {
        // Reset existing in-app rows for this parent so re-runs start clean.
        await db
          .delete(parentInAppNotifications)
          .where(eq(parentInAppNotifications.parentId, parentUser.id));
        const [row] = await db
          .insert(parentInAppNotifications)
          .values({
            parentId: parentUser.id,
            learnerId: learner.id,
            category: "progress_notes",
            template: "iep_progress_note",
            title: inAppTitle,
            body: parentNoteBody,
            link: `/dashboard/parent/learner/${learner.id}/iep`,
          })
          .returning();
        inAppNotificationId = row.id;
      }

      return {
        parent: { id: parentUser.id, email: parentUser.email, tenantId: parentTenant.id },
        teacher: { id: teacherUser.id, email: teacherUser.email, tenantId: teacherTenant.id },
        learner: { id: learner.id, name: learner.name, tenantId: parentTenant.id },
        iepProfileId: profile.id,
        notes: { parentNoteId: parentNote.id, internalNoteId: internalNote.id },
        bodies: { parent: parentNoteBody, internal: internalNoteBody },
        inAppNotificationId,
        inAppTitle: seedInAppUnread ? inAppTitle : null,
      };
    },
  );

  // Idempotent seeding for the IEP authoring Playwright spec (task #14).
  // Builds a B2B_DISTRICT tenant with TEACHER + PARENT + LEARNER, plus an
  // ACCEPTED learnerTeachers link the IEP authoring writes gate on.
  // Re-running clears prior authored drafts so the spec opens against an
  // empty drafts list.
  type SeedFixtureBody = {
    parentEmail: string;
    parentPassword: string;
    teacherEmail: string;
    teacherPassword: string;
    learnerName?: string;
    tenantName?: string;
  };

  async function seedTeacherParentLearnerFixture(
    body: SeedFixtureBody,
    defaults: {
      learnerName: string;
      tenantPrefix: string;
      parentLabel: string;
      teacherLabel: string;
    },
    cleanup: (ctx: { db: any; learnerId: string }) => Promise<void>,
  ) {
    const db = (app as any).db;
    const {
      parentEmail,
      parentPassword,
      teacherEmail,
      teacherPassword,
      learnerName = defaults.learnerName,
      tenantName,
    } = body;

    if (!parentEmail || !parentPassword || !teacherEmail || !teacherPassword) {
      return {
        status: 400,
        payload: { error: "parentEmail, parentPassword, teacherEmail, teacherPassword required" },
      };
    }
    if (parentEmail.toLowerCase() === teacherEmail.toLowerCase()) {
      return { status: 400, payload: { error: "parent and teacher emails must differ" } };
    }

    const tName = tenantName || `${defaults.tenantPrefix} <${teacherEmail.toLowerCase()}>`;
    let [tenant] = await db.select().from(tenants).where(eq(tenants.name, tName)).limit(1);
    if (!tenant) {
      [tenant] = await db
        .insert(tenants)
        .values({ name: tName, type: "B2B_DISTRICT" as any })
        .returning();
    }

    async function upsertUser(
      email: string,
      password: string,
      role: string,
      name: string,
      tenantId: string,
    ) {
      const lc = email.toLowerCase();
      const passwordHash = await argon2.hash(password);
      let [u] = await db.select().from(users).where(eq(users.email, lc)).limit(1);
      if (u) {
        await db
          .update(users)
          .set({
            passwordHash,
            role: role as any,
            tenantId,
            mfaEnabled: false,
            deactivatedAt: null,
          })
          .where(eq(users.id, u.id));
        [u] = await db.select().from(users).where(eq(users.id, u.id)).limit(1);
      } else {
        [u] = await db
          .insert(users)
          .values({
            email: lc,
            name,
            passwordHash,
            role: role as any,
            tenantId,
            mfaEnabled: false,
          })
          .returning();
      }
      return u;
    }

    const parentUser = await upsertUser(
      parentEmail,
      parentPassword,
      "PARENT",
      defaults.parentLabel,
      tenant.id,
    );
    const teacherUser = await upsertUser(
      teacherEmail,
      teacherPassword,
      "TEACHER",
      defaults.teacherLabel,
      tenant.id,
    );

    const learnerUserName = `${learnerName} <${parentUser.id}>`;
    let [learnerUser] = await db
      .select()
      .from(users)
      .where(and(eq(users.name, learnerUserName), eq(users.role, "LEARNER" as any)))
      .limit(1);
    if (!learnerUser) {
      [learnerUser] = await db
        .insert(users)
        .values({
          name: learnerUserName,
          role: "LEARNER" as any,
          tenantId: tenant.id,
        })
        .returning();
    } else if (learnerUser.tenantId !== tenant.id) {
      await db.update(users).set({ tenantId: tenant.id }).where(eq(users.id, learnerUser.id));
    }

    let [learner] = await db
      .select()
      .from(learners)
      .where(and(eq(learners.userId, learnerUser.id), eq(learners.parentId, parentUser.id)))
      .limit(1);
    if (!learner) {
      [learner] = await db
        .insert(learners)
        .values({
          tenantId: tenant.id,
          userId: learnerUser.id,
          parentId: parentUser.id,
          name: learnerName,
          gradeLevel: "3",
        })
        .returning();
    } else if (learner.tenantId !== tenant.id) {
      await db.update(learners).set({ tenantId: tenant.id }).where(eq(learners.id, learner.id));
    }

    let [link] = await db
      .select()
      .from(learnerTeachers)
      .where(
        and(
          eq(learnerTeachers.learnerId, learner.id),
          eq(learnerTeachers.teacherUserId, teacherUser.id),
        ),
      )
      .limit(1);
    if (!link) {
      [link] = await db
        .insert(learnerTeachers)
        .values({
          tenantId: tenant.id,
          learnerId: learner.id,
          teacherEmail: teacherUser.email,
          teacherUserId: teacherUser.id,
          invitedBy: parentUser.id,
          status: "ACCEPTED",
          acceptedAt: new Date(),
        } as any)
        .returning();
    } else if (link.status !== "ACCEPTED") {
      await db
        .update(learnerTeachers)
        .set({ status: "ACCEPTED", acceptedAt: new Date() })
        .where(eq(learnerTeachers.id, link.id));
    }

    await cleanup({ db, learnerId: learner.id });

    return {
      status: 200,
      payload: {
        parent: { id: parentUser.id, email: parentUser.email, tenantId: tenant.id },
        teacher: { id: teacherUser.id, email: teacherUser.email, tenantId: tenant.id },
        learner: { id: learner.id, name: learner.name, tenantId: tenant.id },
      },
    };
  }

  // Idempotent seeding for eligibility-evaluation e2e tests.
  app.post<{ Body: SeedFixtureBody }>(
    "/api/__test__/seed-iep-evaluation-fixture",
    { schema: testSeedIepEvaluationFixtureSchema },
    async (req, reply) => {
      if (!testModeEnabled()) return reply.status(404).send({ error: "Not found" });
      const result = await seedTeacherParentLearnerFixture(
        req.body,
        {
          learnerName: "E2E Eval Learner",
          tenantPrefix: "E2E Eval Tenant",
          parentLabel: "E2E Eval Parent",
          teacherLabel: "E2E Eval Teacher",
        },
        async ({ db, learnerId }) => {
          await db.delete(iepEvaluations).where(eq(iepEvaluations.learnerId, learnerId));
        },
      );
      if (result.status !== 200) return reply.status(result.status).send(result.payload);
      return result.payload;
    },
  );

  // Idempotent seeding for IEP authoring e2e tests.
  app.post<{ Body: SeedFixtureBody }>(
    "/api/__test__/seed-iep-authoring-fixture",
    { schema: testSeedIepAuthoringFixtureSchema },
    async (req, reply) => {
      if (!testModeEnabled()) return reply.status(404).send({ error: "Not found" });
      const result = await seedTeacherParentLearnerFixture(
        req.body,
        {
          learnerName: "E2E Authoring Learner",
          tenantPrefix: "E2E Authoring Tenant",
          parentLabel: "E2E Authoring Parent",
          teacherLabel: "E2E Authoring Teacher",
        },
        async ({ db, learnerId }) => {
          await db
            .delete(iepProfiles)
            .where(and(eq(iepProfiles.learnerId, learnerId), eq(iepProfiles.source, "authored")));
        },
      );
      if (result.status !== 200) return reply.status(result.status).send(result.payload);
      return result.payload;
    },
  );

  // Fixture-route diagnostics (mobile E2E delta, gap G): registered whenever
  // TEST MODE is on — even when FIXTURE_AUTH_TOKEN is unset — so CI can
  // DIFFERENTIATE the dark-route causes instead of reading one opaque 404:
  //   404 → test mode off (this route absent) or the release predates it;
  //   401 → test mode ON but the presented token mismatches (or the service
  //         has no token configured);
  //   200 → fixture surface available; the payload carries the build SHA so
  //         the diagnose gate can also pin "expected release not deployed".
  // This is a deliberate, NARROW exception to the 404-indistinguishability
  // rule: it exists only on non-production TEST_MODE deployments, reveals
  // only that test mode is on plus the build commit (already public on
  // /health), and NEVER unlocks a mutating route — mint-invite/seed-account
  // below keep the strict 404-on-mismatch guard unchanged.
  app.get("/api/__test__/status", async (req, reply) => {
    if (!testModeEnabled()) return reply.status(404).send({ error: "Not found" });
    if (!fixtureAuthConfigured() || !fixtureAuthHeaderValid(req.headers[FIXTURE_AUTH_HEADER])) {
      return reply.status(401).send({ error: "fixture-auth" });
    }
    return {
      ok: true,
      service: "identity-svc",
      testMode: true,
      fixtureAuth: "ok",
      sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null,
    };
  });

  // -----------------------------------------------------------------------
  // Staging fixture-control surface: /api/__test__/mint-invite and
  // /api/__test__/seed-account.
  //
  // STRICTER GUARD than the helpers above (which they do NOT change): these
  // two routes are only registered when FIXTURE_AUTH_TOKEN is a non-empty
  // string (on top of IDENTITY_TEST_MODE=1 + non-production, already enforced
  // by the early return at the top of registerTestHelperRoutes), and every
  // request must carry the exact token in the x-fixture-auth header. A
  // missing/wrong header answers 404 {error:"Not found"} — byte-identical to
  // the routes not being registered at all. See ../lib/fixture-auth.ts.
  // -----------------------------------------------------------------------
  if (!fixtureAuthConfigured()) {
    identityRouteLog.logger.warn(
      "IDENTITY_TEST_MODE=1 but FIXTURE_AUTH_TOKEN is not set: fixture routes " +
        "/api/__test__/mint-invite, /api/__test__/seed-account and " +
        "/api/__test__/fixture-register stay dark. " +
        "Set FIXTURE_AUTH_TOKEN (any non-empty secret) to enable them.",
    );
    return;
  }

  /** Per-request re-check (defense-in-depth, same spirit as testModeEnabled):
   *  env flags AND the timing-safe x-fixture-auth header comparison. */
  function fixtureRequestAllowed(req: { headers: Record<string, unknown> }): boolean {
    return (
      testModeEnabled() &&
      fixtureAuthConfigured() &&
      fixtureAuthHeaderValid(req.headers[FIXTURE_AUTH_HEADER])
    );
  }

  const FIXTURE_DISTRICT_TENANT_NAME = "E2E Fixture District";
  const FIXTURE_INVITER_EMAIL = "fixture-inviter@e2e.test";
  const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  /** Deterministic staging tenant the fixture routes hang rows off — the same
   *  lookup-by-name-or-create pattern the seed-parent helper uses. */
  async function ensureFixtureDistrictTenant(db: any) {
    let [tenant] = await db
      .select()
      .from(tenants)
      .where(eq(tenants.name, FIXTURE_DISTRICT_TENANT_NAME))
      .limit(1);
    if (!tenant) {
      [tenant] = await db
        .insert(tenants)
        .values({ name: FIXTURE_DISTRICT_TENANT_NAME, type: "B2B_DISTRICT" as any } as any)
        .returning();
    }
    return tenant;
  }

  /** district_admin_invites.invited_by is a NOT NULL FK to users, so minted
   *  invites need a real inviter row. Deterministic synthetic DISTRICT_ADMIN
   *  with NO passwordHash — it can never sign in. */
  async function ensureFixtureInviter(db: any, tenantId: string) {
    let [inviter] = await db
      .select()
      .from(users)
      .where(eq(users.email, FIXTURE_INVITER_EMAIL))
      .limit(1);
    if (!inviter) {
      [inviter] = await db
        .insert(users)
        .values({
          email: FIXTURE_INVITER_EMAIL,
          name: "E2E Fixture Inviter",
          role: "DISTRICT_ADMIN" as any,
          tenantId,
          mfaEnabled: false,
        } as any)
        .returning();
    }
    return inviter;
  }

  // Mint a NEW-ACCOUNT (identity) invitation equivalent to what a
  // DISTRICT_ADMIN creates via the staff-invite console: same
  // district_admin_invites row, same token generation + sha256 hashing
  // (mintInviteToken, shared with district-invitations.ts), so
  // GET /api/auth/invite/:token previews it and accept-invite works.
  // The raw token appears ONLY in this response — never in logs or the DB.
  // Roles the fixture may mint — the invite-acceptable professional set the
  // WS-6 journey matrix drives (teacher / caregiver / therapist), matching
  // clerk-account-resolution's INVITE_ACCEPT_ROLES subset a district console
  // could really send.
  const MINTABLE_INVITE_ROLES = new Set(["TEACHER", "CAREGIVER", "THERAPIST"]);

  app.post<{ Body: { email: string; ttlMinutes?: number; role?: string } }>(
    "/api/__test__/mint-invite",
    async (req, reply) => {
      if (!fixtureRequestAllowed(req)) return reply.status(404).send({ error: "Not found" });
      const db = (app as any).db;
      const { email, ttlMinutes, role } = req.body ?? ({} as any);
      if (typeof email !== "string" || !EMAIL_SHAPE.test(email)) {
        return reply.status(400).send({ error: "valid email required" });
      }
      if (
        ttlMinutes !== undefined &&
        (typeof ttlMinutes !== "number" || !Number.isFinite(ttlMinutes) || ttlMinutes <= 0)
      ) {
        return reply.status(400).send({ error: "ttlMinutes must be a positive number" });
      }
      if (role !== undefined && !MINTABLE_INVITE_ROLES.has(String(role))) {
        return reply
          .status(400)
          .send({ error: "role must be TEACHER, CAREGIVER, or THERAPIST" });
      }
      const ttl = Math.min(60, Math.max(1, Math.floor(ttlMinutes ?? 30)));

      const tenant = await ensureFixtureDistrictTenant(db);
      const inviter = await ensureFixtureInviter(db, tenant.id);

      const { rawToken, tokenHash } = mintInviteToken();
      const expiresAt = new Date(Date.now() + ttl * 60 * 1000);
      const [invite] = await db
        .insert(districtAdminInvites)
        .values({
          tenantId: tenant.id,
          email: email.toLowerCase(),
          name: "E2E Invitee",
          role: (role as string | undefined) ?? "TEACHER",
          schoolId: null,
          invitedBy: inviter.id,
          tokenHash,
          expiresAt,
        } as any)
        .returning();

      return reply.status(201).send({
        token: rawToken,
        publicRef: invite.id,
        expiresAt,
        kind: "identity" as const,
      });
    },
  );

  // Idempotent CAREGIVER/THERAPIST/TEACHER account seed that can sign in via
  // the native email/password path. Modeled on seed-parent above, but never
  // repurposes an account that exists under a different role (409) — role
  // fixtures must not silently mutate each other.
  //
  // `verifyEmail: true` marks the address verified (users.emailVerified plus
  // the verified contact method). family-svc seats a learner-team invitation
  // at once only for an account that holds the invited role AND has verified
  // the address (mayAutoAcceptInvite); every other account gets a single-use
  // emailed link, which a fixture cannot read. Omitted/false never revokes an
  // existing verification, so a re-seed cannot silently un-seat a fixture.
  const SEED_ACCOUNT_ROLES = ["CAREGIVER", "THERAPIST", "TEACHER"] as const;
  const SEED_ACCOUNT_DEFAULT_NAME: Record<(typeof SEED_ACCOUNT_ROLES)[number], string> = {
    CAREGIVER: "E2E Caregiver",
    THERAPIST: "E2E Therapist",
    TEACHER: "E2E Teacher",
  };
  app.post<{
    Body: {
      email: string;
      password: string;
      role: (typeof SEED_ACCOUNT_ROLES)[number];
      name?: string;
      verifyEmail?: boolean;
    };
  }>("/api/__test__/seed-account", async (req, reply) => {
    if (!fixtureRequestAllowed(req)) return reply.status(404).send({ error: "Not found" });
    const db = (app as any).db;
    const { email, password, role, name, verifyEmail } = req.body ?? ({} as any);
    if (typeof email !== "string" || !EMAIL_SHAPE.test(email)) {
      return reply.status(400).send({ error: "valid email required" });
    }
    if (typeof password !== "string" || password.length === 0) {
      return reply.status(400).send({ error: "password required" });
    }
    if (!SEED_ACCOUNT_ROLES.includes(role)) {
      return reply.status(400).send({ error: `role must be one of ${SEED_ACCOUNT_ROLES.join(", ")}` });
    }
    if (verifyEmail !== undefined && typeof verifyEmail !== "boolean") {
      return reply.status(400).send({ error: "verifyEmail must be a boolean" });
    }
    const lcEmail = email.toLowerCase();

    const [existing] = await db.select().from(users).where(eq(users.email, lcEmail)).limit(1);
    if (existing && existing.role !== role) {
      return reply
        .status(409)
        .send({ error: `email already exists with role ${existing.role}` });
    }

    const passwordHash = await argon2.hash(password);
    if (existing) {
      // Same role: refresh the credential so the caller's password always
      // signs in, and reactivate — same reset semantics as seed-parent.
      await db
        .update(users)
        .set({
          passwordHash,
          mfaEnabled: false,
          deactivatedAt: null,
          ...(verifyEmail === true ? { emailVerified: true } : {}),
        })
        .where(eq(users.id, existing.id));
      if (verifyEmail === true) await verifiedContact(db, existing.id, "email", lcEmail);
      return reply.status(200).send({
        userId: existing.id,
        created: false,
        emailVerified: verifyEmail === true || existing.emailVerified === true,
      });
    }

    const tenant = await ensureFixtureDistrictTenant(db);
    const [user] = await db
      .insert(users)
      .values({
        email: lcEmail,
        name: name ?? SEED_ACCOUNT_DEFAULT_NAME[role as (typeof SEED_ACCOUNT_ROLES)[number]],
        passwordHash,
        role: role as any,
        tenantId: tenant.id,
        mfaEnabled: false,
        ...(verifyEmail === true ? { emailVerified: true } : {}),
      } as any)
      .returning();
    if (verifyEmail === true) await verifiedContact(db, user.id, "email", lcEmail);
    return reply.status(201).send({ userId: user.id, created: true, emailVerified: verifyEmail === true });
  });

  // -----------------------------------------------------------------------
  // POST /api/__test__/fixture-register — create-only PARENT/TEACHER account
  // (Gate B line B6.5; docs/agent-handoff/platform-redteam-2026-12-13/
  // switch-on/proposal-fixture-register-route.md). Same fixtureRequestAllowed
  // guard as mint-invite/seed-account: 404 {error:"Not found"} without the
  // exact x-fixture-auth header.
  //
  // What POST /api/auth/register wrote (the path that ran before its
  // account-entry-v2 `410 use_family_signup` early return), in its order:
  //   1. pg_advisory_xact_lock(hashtextextended('registration:' || email, 0)),
  //      then a lower(email) lookup; an address on file writes nothing.
  //   2. tenants  {name: "<name>'s Family" | "<name>'s School",
  //                type: B2C_FAMILY (PARENT) | B2B_SCHOOL (TEACHER)}
  //   3. users    {tenantId, email (trimmed, lowercased), passwordHash
  //                (hashPassword), name, role, passwordChangedAt: now,
  //                provisionedBy: "self_registration", emailVerified: false}
  //                (mfaEnabled false by column default)
  //   4. password_history {userId, passwordHash}
  //   5. audit_events (hash-chained, appendAudit) {eventType: "REGISTER",
  //                resourceType: "user", resourceId: userId, tenantId, userId,
  //                details: {role, email, tenantType}, ipAddress, userAgent}
  //   6. queueEmailVerification: email_verification_tokens {userId, tokenHash,
  //      expiresAt +24h} (after retiring the user's unused tokens: none for a
  //      new user), email_outbox {verify_email template row, status pending},
  //      and the superseded-row sweep (no-op for a new user).
  //   7. After commit: an HTTP dispatch to comms-svc
  //      /api/comms/internal/verify-email (on failure, email_outbox.last_error
  //      is updated). Then a 650 ms timing pad; no session, token or cookie.
  // It wrote no learner, no consent row, no user_contact_methods row, no
  // tenant_memberships row and published no event.
  //
  // Replicated here, in ONE transaction under the same advisory lock: 2, 3
  // (with emailVerified: true and mfaEnabled: false set explicitly, per the
  // approved spec), 4 (password rotation/reuse checks read it), and one audit
  // row (5) — typed E2E_FIXTURE_REGISTER, as family-svc's fixture routes type
  // theirs, so a fixture creation never reads as a real self-registration.
  // NOT replicated: 6 and 7 — the address is created verified, so a
  // verification link would only be a dangling credential and an outbound
  // email to a fixture inbox.
  //
  // Create-only: an address on file (any case) is never written to — no
  // password reset, rename, tenant move, reactivation or MFA change. Same role
  // → 200 {created:false}; another role → 409. Concurrent first calls
  // serialize on the advisory lock, so the second sees the first's committed
  // row and answers created:false; users.email has no unique index today (only
  // users_email_lower_idx), so the 23505 branch below is a belt-and-braces
  // fallback, not the arbiter.
  // -----------------------------------------------------------------------
  const FIXTURE_REGISTER_ROLES = ["PARENT", "TEACHER"] as const;
  type FixtureRegisterRole = (typeof FIXTURE_REGISTER_ROLES)[number];

  app.post<{ Body: { email: string; password: string; name: string; role: FixtureRegisterRole } }>(
    "/api/__test__/fixture-register",
    async (req, reply) => {
      if (!fixtureRequestAllowed(req)) return reply.status(404).send({ error: "Not found" });
      const db = (app as any).db;
      const { email, password, name, role } = req.body ?? ({} as any);
      if (typeof email !== "string" || !EMAIL_SHAPE.test(email) || email.length > 255) {
        return reply.status(400).send({ error: "valid email required" });
      }
      if (typeof password !== "string" || password.length === 0) {
        return reply.status(400).send({ error: "password required" });
      }
      // 240 keeps "<name>'s Family"/"<name>'s School" inside tenants.name's 255.
      if (typeof name !== "string" || name.trim().length === 0 || name.length > 240) {
        return reply.status(400).send({ error: "name required" });
      }
      if (!FIXTURE_REGISTER_ROLES.includes(role)) {
        return reply
          .status(400)
          .send({ error: `role must be one of ${FIXTURE_REGISTER_ROLES.join(", ")}` });
      }
      const lcEmail = email.trim().toLowerCase();
      const onFile = sql`lower(${users.email}) = ${lcEmail}`;

      const answerExisting = (existing: { id: string; role: string }) =>
        existing.role === role
          ? reply.status(200).send({ userId: existing.id, created: false })
          : reply.status(409).send({ error: `email already exists with role ${existing.role}` });

      const [existing] = await db
        .select({ id: users.id, role: users.role })
        .from(users)
        .where(onFile)
        .limit(1);
      if (existing) return answerExisting(existing);

      const passwordHash = await hashPassword(password);
      const tenantSpec = selfServeTenantSpec(role, name);
      let result: { created: true; userId: string } | { created: false; existing: { id: string; role: string } };
      try {
        result = await db.transaction(async (tx: any) => {
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtextextended(${"registration:" + lcEmail}, 0))`,
          );
          const [raced] = await tx
            .select({ id: users.id, role: users.role })
            .from(users)
            .where(onFile)
            .limit(1);
          if (raced) return { created: false, existing: raced };
          const [tenant] = await tx.insert(tenants).values(tenantSpec).returning();
          const [user] = await tx
            .insert(users)
            .values({
              tenantId: tenant.id,
              email: lcEmail,
              passwordHash,
              name,
              role,
              passwordChangedAt: new Date(),
              provisionedBy: "self_registration",
              emailVerified: true,
              mfaEnabled: false,
            })
            .returning();
          await tx.insert(passwordHistory).values({ userId: user.id, passwordHash });
          await appendAudit(tx, "audit_events", auditEvents, {
            tenantId: tenant.id,
            userId: user.id,
            eventType: "E2E_FIXTURE_REGISTER",
            resourceType: "user",
            resourceId: user.id,
            details: { role, email: lcEmail, tenantType: tenantSpec.type },
            ipAddress:
              req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null,
            userAgent: (req.headers["user-agent"] as string) || null,
          });
          return { created: true, userId: user.id };
        });
      } catch (err) {
        const e = err as { code?: unknown; cause?: { code?: unknown } };
        if (e?.code !== "23505" && e?.cause?.code !== "23505") throw err;
        const [winner] = await db
          .select({ id: users.id, role: users.role })
          .from(users)
          .where(onFile)
          .limit(1);
        if (!winner) throw err;
        result = { created: false, existing: winner };
      }
      if (!result.created) return answerExisting(result.existing);
      return reply.status(201).send({ userId: result.userId, created: true });
    },
  );

  // -----------------------------------------------------------------------
  // WS-6 Clerk journey seams (design contract spec/01 cohorts). Same
  // fixtureRequestAllowed guard as mint-invite/seed-account; every route
  // answers 404 without the exact x-fixture-auth header. These exist so the
  // 18-journey matrix can SEED a cohort state and then ASSERT the invariants
  // ("no duplicate user or tenant", "audit event exists", "same AIVO UUID")
  // that the black-box browser run cannot see on its own.
  // -----------------------------------------------------------------------

  const E164_SHAPE = /^\+[1-9]\d{7,14}$/;

  /** Seed one PARENT family (own B2C tenant + one learner) — the pre-Clerk
   *  adult every JIT/collision journey starts from. Idempotent by email. */
  // SINGLE token on purpose: the parent dashboard displays only the learner's
  // FIRST name token (apps/web wire/family.ts splits on whitespace), so a
  // two-word name like "E2E Learner" never appears verbatim on the signed-in
  // surface and the journey matrix's family-visible assertion can only fail
  // (Deploy — Staging run 32656891887, J2/J4/J5). One distinctive token both
  // displays verbatim and cannot false-match the parent's own name. Keep in
  // sync with familyLearnerName in e2e/tests/staging/clerk-adult-journeys.spec.ts.
  const SEED_LEARNER_NAME = "E2ELearner";

  async function seedParentFamily(
    db: any,
    input: { email: string; name?: string; passwordHash?: string | null },
  ) {
    const lcEmail = input.email.toLowerCase();
    const [existing] = await db.select().from(users).where(eq(users.email, lcEmail)).limit(1);
    if (existing) {
      // CONVERGE, don't just reuse: the journey emails are stable across
      // runs, so on staging this early-return is the COMMON path — a learner
      // row seeded before the single-token rename below would keep its old
      // "E2E Learner" name forever and fail the family-visible assertion on
      // every future run. Rename any learner of this fixture parent to the
      // canonical seeded name.
      await db
        .update(learners)
        .set({ name: SEED_LEARNER_NAME })
        .where(and(eq(learners.parentId, existing.id), sql`${learners.name} <> ${SEED_LEARNER_NAME}`));
      return existing;
    }
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `E2E Family ${lcEmail}`, type: "B2C_FAMILY" as any } as any)
      .returning();
    const [user] = await db
      .insert(users)
      .values({
        email: lcEmail,
        name: input.name ?? "E2E Pre-Clerk Parent",
        role: "PARENT" as any,
        tenantId: tenant.id,
        emailVerified: true,
        mfaEnabled: false,
        ...(input.passwordHash !== undefined ? { passwordHash: input.passwordHash } : {}),
      } as any)
      .returning();
    await db
      .insert(learners)
      .values({
        parentId: user.id,
        tenantId: tenant.id,
        name: SEED_LEARNER_NAME,
        pinHash: await argon2.hash("0000"),
      } as any)
      .onConflictDoNothing();
    return user;
  }

  async function verifiedContact(
    db: any,
    userId: string,
    type: "email" | "phone",
    value: string,
  ) {
    await db
      .insert(userContactMethods)
      .values({
        userId,
        type,
        valueNormalized: value.toLowerCase(),
        verifiedAt: new Date(),
        isPrimary: true,
        source: "e2e-fixture",
        updatedAt: new Date(),
      } as any)
      .onConflictDoUpdate({
        target: [userContactMethods.userId, userContactMethods.type, userContactMethods.valueNormalized],
        set: { verifiedAt: new Date(), updatedAt: new Date() },
      });
  }

  // Seed a cohort state (one POST per journey precondition). Body:
  //   { kind, ...params } — kinds below. Responds with the ids a journey
  // must later assert against (userId/tenantId), never a credential.
  app.post<{ Body: Record<string, unknown> }>(
    "/api/__test__/clerk-cohort",
    {
      // SELF-DIAGNOSING 500s (staging journey J14, runs 32671260190/32676115372):
      // the suspend_tenant kind answers a bare {"error":"Internal Server Error"}
      // on staging while passing hermetically, and the pod log is the only
      // place the cause lands — which stalls diagnosis for as long as nobody
      // can reach kubectl. These routes already sit behind the triple gate
      // (TEST_MODE + non-production + x-fixture-auth), so surfacing the
      // Postgres error code and a redacted, truncated message in the 500 body
      // is safe and makes the journey failure name its own cause. Raw tokens
      // never appear in driver error messages; emails are redacted anyway.
      errorHandler: (err, req, reply) => {
        const e = err as { message?: unknown; code?: unknown };
        identityRouteLog.logger.error(
          { err_message: String(e?.message ?? ""), pg_code: e?.code ?? null },
          "clerk_cohort_failed",
        );
        const detail = String(e?.message ?? "unknown")
          .replace(/[^\s"']+@[^\s"']+/g, "<email>")
          .slice(0, 300);
        void reply
          .status(500)
          .send({ error: "clerk-cohort-failed", code: e?.code ?? null, detail });
      },
    },
    async (req, reply) => {
      if (!fixtureRequestAllowed(req)) return reply.status(404).send({ error: "Not found" });
      const db = (app as any).db;
      const body = (req.body ?? {}) as Record<string, unknown>;
      const kind = String(body.kind ?? "");
      const email = typeof body.email === "string" ? body.email.toLowerCase() : "";
      const wantEmail = () => {
        if (!EMAIL_SHAPE.test(email)) {
          reply.status(400).send({ error: "valid email required" });
          return false;
        }
        return true;
      };

      switch (kind) {
        // Cohort 1/2/4 base: a pre-Clerk PARENT with family + verified email.
        // password: plain (argon2-hashed here) → migrated-password journeys;
        // unsupportedHash: true → the hash-scheme-recovery journey (a digest
        // Clerk cannot import; the account must still recover via email OTP).
        case "pre_clerk_parent": {
          if (!wantEmail()) return;
          const passwordHash =
            typeof body.password === "string" && body.password
              ? await argon2.hash(body.password)
              : body.unsupportedHash === true
                ? "$unsupported-scheme$v1$e2e-fixture"
                : null;
          const user = await seedParentFamily(db, { email, passwordHash });
          await verifiedContact(db, user.id, "email", email);
          if (typeof body.phone === "string" && E164_SHAPE.test(body.phone)) {
            await verifiedContact(db, user.id, "phone", body.phone);
          }
          return reply.send({ userId: user.id, tenantId: user.tenantId });
        }
        // Cohort 5 (existing Clerk identity, controlled pre-link): the
        // migration CLI's ledger row — gate 2 resolves it on first exchange.
        case "ledger_prelink": {
          if (!wantEmail()) return;
          const subject = String(body.clerkUserId ?? "");
          if (!subject.startsWith("user_")) {
            return reply.status(400).send({ error: "clerkUserId (user_…) required" });
          }
          const user = await seedParentFamily(db, { email });
          await db
            .insert(clerkMigrationLedger)
            .values({
              userId: user.id,
              clerkUserId: subject,
              status: "created",
              migrationRunId: "e2e-fixture",
            } as any)
            .onConflictDoNothing();
          return reply.send({ userId: user.id, tenantId: user.tenantId });
        }
        // Gate-1 state: an ACTIVE (or overridden-status) identity link.
        case "identity_link": {
          if (!wantEmail()) return;
          const subject = String(body.clerkUserId ?? "");
          const issuer = String(body.issuer ?? "");
          if (!subject.startsWith("user_") || !issuer.startsWith("https://")) {
            return reply.status(400).send({ error: "clerkUserId and https issuer required" });
          }
          const user = await seedParentFamily(db, { email });
          await db
            .insert(identityLinks)
            .values({
              userId: user.id,
              tenantId: user.tenantId,
              provider: "clerk",
              issuer,
              externalId: subject,
              email,
              emailVerified: true,
              status: typeof body.status === "string" ? body.status : "active",
              migrationSource: "migration",
              lastUsedAt: new Date(),
            } as any)
            .onConflictDoNothing();
          return reply.send({ userId: user.id, tenantId: user.tenantId });
        }
        // Cohort 9: duplicate verified EMAIL across two distinct parents.
        case "duplicate_email": {
          if (!wantEmail()) return;
          const first = await seedParentFamily(db, { email });
          const twinEmail = `twin-${crypto.randomBytes(3).toString("hex")}-${email}`;
          const twin = await seedParentFamily(db, { email: twinEmail });
          await verifiedContact(db, first.id, "email", email);
          await verifiedContact(db, twin.id, "email", email); // the collision
          return reply.send({ userIds: [first.id, twin.id] });
        }
        // Cohort 9: duplicate verified PHONE (the shared family number).
        case "duplicate_phone": {
          const phone = String(body.phone ?? "");
          if (!E164_SHAPE.test(phone)) {
            return reply.status(400).send({ error: "E.164 phone required" });
          }
          const salt = crypto.randomBytes(3).toString("hex");
          const first = await seedParentFamily(db, { email: `dupphone-a-${salt}@e2e.test` });
          const twin = await seedParentFamily(db, { email: `dupphone-b-${salt}@e2e.test` });
          await verifiedContact(db, first.id, "phone", phone);
          await verifiedContact(db, twin.id, "phone", phone);
          return reply.send({ userIds: [first.id, twin.id] });
        }
        // Cohort 10: staff/privileged holder of a verified email.
        case "staff": {
          if (!wantEmail()) return;
          const role = String(body.role ?? "TEACHER");
          if (!["TEACHER", "THERAPIST", "CAREGIVER", "DISTRICT_ADMIN", "SCHOOL_ADMIN"].includes(role)) {
            return reply.status(400).send({ error: "unsupported staff role" });
          }
          const tenant = await ensureFixtureDistrictTenant(db);
          const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
          const user =
            existing ??
            (
              await db
                .insert(users)
                .values({
                  email,
                  name: "E2E Staff",
                  role: role as any,
                  tenantId: tenant.id,
                  emailVerified: true,
                  mfaEnabled: false,
                } as any)
                .returning()
            )[0];
          await verifiedContact(db, user.id, "email", email);
          return reply.send({ userId: user.id, tenantId: user.tenantId });
        }
        // Platform-operator cohort for the containment journeys. J20 (round 3)
        // seeds it UNLINKED — a verified email only, NO clerkUserId, because
        // platform staff never hold a customer Clerk identity — and asserts
        // the wrong-surface RESOLUTION (403 platform_surface_required with
        // zero links). J21 (district-door containment) uses the same cohort
        // with a password. An optional clerkUserId still seeds a ledger
        // pre-link for tests that need the linked shape; no certification
        // journey does.
        case "platform_prelink": {
          if (!wantEmail()) return;
          const subject = String(body.clerkUserId ?? "");
          // The ledger pre-link is only seeded when a clerkUserId is
          // supplied; J20 and J21 supply none.
          if (subject && !subject.startsWith("user_")) {
            return reply.status(400).send({ error: "clerkUserId (user_…) required" });
          }
          const passwordHash =
            typeof body.password === "string" && body.password
              ? await argon2.hash(body.password)
              : null;
          const tenant = await ensureFixtureDistrictTenant(db);
          const [existing] = await db.select().from(users).where(eq(users.email, email)).limit(1);
          const user =
            existing ??
            (
              await db
                .insert(users)
                .values({
                  email,
                  name: "E2E Platform Operator",
                  role: "PLATFORM_ADMIN" as any,
                  tenantId: tenant.id,
                  emailVerified: true,
                  mfaEnabled: false,
                  ...(passwordHash ? { passwordHash } : {}),
                } as any)
                .returning()
            )[0];
          if (existing) {
            await db
              .update(users)
              .set({
                name: existing.name ?? "E2E Platform Operator",
                role: "PLATFORM_ADMIN" as any,
                tenantId: tenant.id,
                emailVerified: true,
                mfaEnabled: false,
                deactivatedAt: null,
                ...(passwordHash ? { passwordHash } : {}),
              } as any)
              .where(eq(users.id, user.id));
          }
          await verifiedContact(db, user.id, "email", email);
          if (subject) {
            await db
              .insert(clerkMigrationLedger)
              .values({
                userId: user.id,
                clerkUserId: subject,
                status: "created",
                migrationRunId: "e2e-fixture",
              } as any)
              .onConflictDoNothing();
          }
          return reply.send({ userId: user.id, tenantId: user.tenantId });
        }
        // Cohort 11 signals — each names the human who can undo it.
        case "deactivate": {
          if (!wantEmail()) return;
          const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
          if (!user) return reply.status(404).send({ error: "no such user" });
          await db.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, user.id));
          return reply.send({ userId: user.id });
        }
        case "suspend_tenant": {
          if (!wantEmail()) return;
          const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
          if (!user?.tenantId) return reply.status(404).send({ error: "no such user/tenant" });
          await db
            .update(tenants)
            .set({ status: body.restore === true ? "active" : "suspended" })
            .where(eq(tenants.id, user.tenantId));
          return reply.send({ tenantId: user.tenantId });
        }
        // Cohort 11 / WS-5: pin the tenant's own door policy.
        case "pin_tenant": {
          if (!wantEmail()) return;
          const mode = String(body.authProvider ?? "");
          if (!["legacy", "dual", "clerk"].includes(mode)) {
            return reply.status(400).send({ error: "authProvider must be legacy|dual|clerk" });
          }
          const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
          if (!user?.tenantId) return reply.status(404).send({ error: "no such user/tenant" });
          await db
            .update(tenants)
            .set({ authProvider: mode })
            .where(eq(tenants.id, user.tenantId));
          return reply.send({ tenantId: user.tenantId });
        }
        // Isolated B2B legacy-only tenant member for live tenant_legacy_only
        // exchange-card verification (never mutates shared E2E Fixture District).
        case "b2b_legacy_member": {
          if (!wantEmail()) return;
          const tenantName = `E2E Legacy B2B ${email}`;
          let [tenant] = await db
            .select()
            .from(tenants)
            .where(eq(tenants.name, tenantName))
            .limit(1);
          if (!tenant) {
            [tenant] = await db
              .insert(tenants)
              .values({
                name: tenantName,
                type: "B2B_DISTRICT" as any,
                authProvider: "legacy",
              } as any)
              .returning();
          } else if (tenant.authProvider !== "legacy" || tenant.type !== "B2B_DISTRICT") {
            await db
              .update(tenants)
              .set({ authProvider: "legacy", type: "B2B_DISTRICT" as any })
              .where(eq(tenants.id, tenant.id));
          }
          let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
          if (!user) {
            [user] = await db
              .insert(users)
              .values({
                email,
                name: "E2E Legacy B2B Parent",
                role: "PARENT" as any,
                tenantId: tenant.id,
                emailVerified: true,
                mfaEnabled: false,
              } as any)
              .returning();
          } else {
            await db
              .update(users)
              .set({
                role: "PARENT" as any,
                tenantId: tenant.id,
                emailVerified: true,
                deactivatedAt: null,
              } as any)
              .where(eq(users.id, user.id));
          }
          await verifiedContact(db, user.id, "email", email);
          return reply.send({ userId: user.id, tenantId: tenant.id });
        }
        // Multi-learner parent cohort for live device-memory chooser/restore/revocation.
        case "parent_multi_learners": {
          if (!wantEmail()) return;
          const rawNames = Array.isArray(body.learnerNames)
            ? body.learnerNames.map((n) => String(n).trim()).filter(Boolean)
            : ["E2ELearnerA", "E2ELearnerB", "E2ELearnerC"];
          if (rawNames.length < 2 || rawNames.length > 5) {
            return reply.status(400).send({ error: "learnerNames must contain 2..5 non-empty names" });
          }
          const tenantName = `E2E Family ${email}`;
          let [tenant] = await db
            .select()
            .from(tenants)
            .where(eq(tenants.name, tenantName))
            .limit(1);
          if (!tenant) {
            [tenant] = await db
              .insert(tenants)
              .values({ name: tenantName, type: "B2C_FAMILY" as any } as any)
              .returning();
          }
          let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
          if (!user) {
            [user] = await db
              .insert(users)
              .values({
                email,
                name: "E2E Multi-Learner Parent",
                role: "PARENT" as any,
                tenantId: tenant.id,
                emailVerified: true,
                mfaEnabled: false,
              } as any)
              .returning();
          } else {
            await db
              .update(users)
              .set({
                role: "PARENT" as any,
                tenantId: tenant.id,
                emailVerified: true,
                deactivatedAt: null,
              } as any)
              .where(eq(users.id, user.id));
          }
          await verifiedContact(db, user.id, "email", email);

          const learnerIds: string[] = [];
          const pinHash = await argon2.hash("0000");
          for (const learnerName of rawNames) {
            const [existingLearner] = await db
              .select()
              .from(learners)
              .where(and(eq(learners.tenantId, tenant.id), eq(learners.name, learnerName)))
              .limit(1);
            if (existingLearner) {
              if (existingLearner.parentId !== user.id) {
                await db
                  .update(learners)
                  .set({ parentId: user.id })
                  .where(eq(learners.id, existingLearner.id));
              }
              learnerIds.push(existingLearner.id);
              continue;
            }
            const placeholderHash = await argon2.hash(`learner-placeholder-${Date.now()}`);
            const [learnerUser] = await db
              .insert(users)
              .values({
                email: `learner-${user.id.slice(0, 8)}-${crypto.randomBytes(3).toString("hex")}@e2e.test`,
                name: learnerName,
                passwordHash: placeholderHash,
                role: "LEARNER" as any,
                tenantId: tenant.id,
                mfaEnabled: false,
              } as any)
              .returning();
            const [learner] = await db
              .insert(learners)
              .values({
                tenantId: tenant.id,
                userId: learnerUser.id,
                parentId: user.id,
                name: learnerName,
                pinHash,
                gradeLevel: "5",
              } as any)
              .returning();
            await db
              .insert(webLearnerProfiles)
              .values({
                id: learner.id,
                tenantId: tenant.id,
                data: { name: learnerName, createdAt: new Date().toISOString(), seededBy: "e2e" },
              } as any)
              .onConflictDoNothing();
            learnerIds.push(learner.id);
          }
          return reply.send({ userId: user.id, tenantId: tenant.id, learnerIds });
        }
        // Revoke/unlink one learner from a parent (re-parent to a tenant holder
        // user so NOT NULL/FK constraints stay intact and restore is atomic).
        case "unlink_parent_learner": {
          if (!wantEmail()) return;
          const learnerId = String(body.learnerId ?? "");
          if (!learnerId) return reply.status(400).send({ error: "learnerId required" });
          const [parent] = await db.select().from(users).where(eq(users.email, email)).limit(1);
          if (!parent?.tenantId) return reply.status(404).send({ error: "no such user/tenant" });
          const holderEmail = `revoked-holder-${parent.tenantId}@e2e.test`;
          let [holder] = await db.select().from(users).where(eq(users.email, holderEmail)).limit(1);
          if (!holder) {
            [holder] = await db
              .insert(users)
              .values({
                email: holderEmail,
                name: "E2E Revoked Learner Holder",
                role: "CAREGIVER" as any,
                tenantId: parent.tenantId,
                mfaEnabled: false,
              } as any)
              .returning();
          }
          const updated = await db
            .update(learners)
            .set({ parentId: holder.id })
            .where(and(eq(learners.id, learnerId), eq(learners.parentId, parent.id)))
            .returning({ id: learners.id });
          if (updated.length === 0) {
            return reply.status(404).send({ error: "learner not linked to parent" });
          }
          return reply.send({ unlinkedLearnerId: updated[0].id });
        }
        case "restore_parent_learner": {
          if (!wantEmail()) return;
          const learnerId = String(body.learnerId ?? "");
          if (!learnerId) return reply.status(400).send({ error: "learnerId required" });
          const [parent] = await db.select().from(users).where(eq(users.email, email)).limit(1);
          if (!parent?.tenantId) return reply.status(404).send({ error: "no such user/tenant" });
          const updated = await db
            .update(learners)
            .set({ parentId: parent.id })
            .where(and(eq(learners.id, learnerId), eq(learners.tenantId, parent.tenantId)))
            .returning({ id: learners.id });
          if (updated.length === 0) {
            return reply.status(404).send({ error: "learner not found in tenant" });
          }
          return reply.send({ restoredLearnerId: updated[0].id });
        }
        default:
          return reply.status(400).send({ error: "unknown cohort kind" });
      }
    },
  );

  // Read-side journey assertions. Query params: email= and/or subject=
  // (Clerk user id). Answers counts + shapes ONLY — ids and enum values,
  // never a credential and never another user's identifiers.
  app.get<{ Querystring: { email?: string; subject?: string } }>(
    "/api/__test__/clerk-state",
    async (req, reply) => {
      if (!fixtureRequestAllowed(req)) return reply.status(404).send({ error: "Not found" });
      const db = (app as any).db;
      const email = (req.query.email ?? "").toLowerCase();
      const subject = req.query.subject ?? "";
      const out: Record<string, unknown> = {};

      if (email && EMAIL_SHAPE.test(email)) {
        const holders = await db.select().from(users).where(eq(users.email, email));
        out.usersByEmail = holders.map((u: any) => ({
          userId: u.id,
          role: u.role,
          tenantId: u.tenantId,
          deactivated: u.deactivatedAt != null,
        }));
        const tenantIds = [...new Set(holders.map((u: any) => u.tenantId).filter(Boolean))];
        out.tenantCount = tenantIds.length;
        if (tenantIds.length > 0) {
          const rows = await db
            .select({ id: tenants.id, status: tenants.status, authProvider: tenants.authProvider })
            .from(tenants)
            .where(inArray(tenants.id, tenantIds as string[]));
          out.tenants = rows;
        }
      }

      if (subject.startsWith("user_")) {
        const links = await db
          .select()
          .from(identityLinks)
          .where(and(eq(identityLinks.provider, "clerk"), eq(identityLinks.externalId, subject)));
        out.links = links.map((l: any) => ({
          userId: l.userId,
          status: l.status,
          migrationSource: l.migrationSource,
        }));
        const audits = await db
          .select({ eventType: auditEvents.eventType, createdAt: auditEvents.createdAt })
          .from(auditEvents)
          .where(eq(auditEvents.resourceId, subject))
          .orderBy(desc(auditEvents.createdAt))
          .limit(20);
        out.auditEvents = audits.map((a: any) => a.eventType);
      }

      return reply.send(out);
    },
  );
}
