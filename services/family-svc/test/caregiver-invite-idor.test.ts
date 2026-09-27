/**
 * F-45: caregiver invite-respond IDOR.
 *
 * The /api/family/collaboration/invite/:token/respond route looks up the invite
 * by row id. Before the fix, ANY authenticated JWT could self-bind to that
 * invite (IDOR). The fix requires the responder to be the invited party —
 * either presenting the hashed single-use token OR authenticating as the exact
 * invited email. This suite proves:
 *   • a stranger (wrong email, no token) is rejected 403
 *   • the invited email can accept
 *   • a valid single-use token can accept (and is consumed on use)
 *   • an already-responded invite is 409
 *
 * Auto-migrates Postgres via provisionTestDatabase. Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerReportsRecsRoutes } = await import("../src/routes/reports-recs.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerReportsRecsRoutes(app);
  await app.ready();
  return { app, db, teardown };
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

const hashInviteToken = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex");

test(
  "caregiver invite-respond rejects a wrong-email stranger and accepts only the invited party (F-45)",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    const { tenants, users, learners, learnerCaregivers } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const stamp = Date.now();
    try {
      const [tenant] = await db
        .insert(tenants)
        .values({ name: `idor-${stamp}`, type: "B2C_FAMILY" } as any)
        .returning();
      const [parent] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name: "idor-parent", role: "PARENT", email: `parent-${stamp}@test.local` } as any)
        .returning();
      const [learnerUser] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name: "idor-learner", role: "LEARNER", email: `lu-${stamp}@test.local` } as any)
        .returning();
      const [learner] = await db
        .insert(learners)
        .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Robin" } as any)
        .returning();

      const invitedEmail = `caregiver-${stamp}@test.local`;

      // ---- helper to create a fresh pending invite (optionally with a token) ----
      const mkInvite = async (rawToken?: string) => {
        const [inv] = await db
          .insert(learnerCaregivers)
          .values({
            tenantId: tenant.id,
            learnerId: learner.id,
            caregiverEmail: invitedEmail,
            invitedBy: parent.id,
            status: "PENDING",
            tokenHash: rawToken ? hashInviteToken(rawToken) : null,
            expiresAt: new Date(Date.now() + 72 * 3600 * 1000),
          } as any)
          .returning();
        return inv as { id: string };
      };

      const respond = async (inviteId: string, jwt: string, body: Record<string, unknown>) =>
        app.inject({
          method: "POST",
          url: `/api/family/collaboration/invite/${inviteId}/respond`,
          headers: { authorization: `Bearer ${jwt}` },
          payload: body,
        });

      // Real user rows for the accepters (caregiver_user_id is a FK to users).
      const mkUser = async (email: string, emailVerified = true) => {
        const [u] = await db
          .insert(users)
          .values({ tenantId: tenant.id, name: email, role: "CAREGIVER", email, emailVerified } as any)
          .returning();
        return u as { id: string };
      };

      // A stranger with a valid JWT but the WRONG email and no token → 403 IDOR block.
      const stranger = await mkUser(`stranger-${stamp}@test.local`);
      const strangerId = stranger.id;
      const strangerJwt = await tokenFor({ sub: strangerId, tenantId: tenant.id, role: "CAREGIVER", email: `stranger-${stamp}@test.local` });
      const inv1 = await mkInvite();
      const strangerRes = await respond(inv1.id, strangerJwt, { accept: true });
      assert.equal(strangerRes.statusCode, 403);
      // The invite was NOT bound to the stranger.
      const [afterStranger] = await db.select().from(learnerCaregivers).where(eq(learnerCaregivers.id, inv1.id));
      assert.equal(afterStranger.status, "PENDING");
      assert.equal(afterStranger.caregiverUserId, null);

      // An attacker who self-registers the invited email but has NOT verified it
      // must NOT be able to accept via the email-match path (the JWT email claim
      // alone is not proof of email control).
      const caregiver = await mkUser(invitedEmail, false);
      const caregiverId = caregiver.id;
      const caregiverJwt = await tokenFor({ sub: caregiverId, tenantId: tenant.id, role: "CAREGIVER", email: invitedEmail });
      const unverifiedRes = await respond(inv1.id, caregiverJwt, { accept: true });
      assert.equal(unverifiedRes.statusCode, 403);
      const [afterUnverified] = await db.select().from(learnerCaregivers).where(eq(learnerCaregivers.id, inv1.id));
      assert.equal(afterUnverified.status, "PENDING");

      // Once the invited email is VERIFIED, the same user can accept.
      await db.update(users).set({ emailVerified: true } as any).where(eq(users.id, caregiverId));
      const acceptRes = await respond(inv1.id, caregiverJwt, { accept: true });
      assert.equal(acceptRes.statusCode, 200);
      assert.equal((acceptRes.json() as { accepted: boolean }).accepted, true);
      const [accepted] = await db.select().from(learnerCaregivers).where(eq(learnerCaregivers.id, inv1.id));
      assert.equal(accepted.status, "ACCEPTED");
      assert.equal(accepted.caregiverUserId, caregiverId);

      // Responding again to an already-accepted invite → 409.
      const replay = await respond(inv1.id, caregiverJwt, { accept: true });
      assert.equal(replay.statusCode, 409);

      // A valid single-use TOKEN lets even a caller whose email differs accept
      // (the token proves possession of the invite). Token is consumed on use.
      const rawToken = crypto.randomBytes(32).toString("base64url");
      const inv2 = await mkInvite(rawToken);
      const other = await mkUser(`other-${stamp}@test.local`);
      const otherId = other.id;
      const otherJwt = await tokenFor({ sub: otherId, tenantId: tenant.id, role: "CAREGIVER", email: `other-${stamp}@test.local` });
      // Wrong token → 403.
      const badToken = await respond(inv2.id, otherJwt, { accept: true, token: "not-the-token" });
      assert.equal(badToken.statusCode, 403);
      // Correct token → 200 and token consumed.
      const goodToken = await respond(inv2.id, otherJwt, { accept: true, token: rawToken });
      assert.equal(goodToken.statusCode, 200);
      const [tokAccepted] = await db.select().from(learnerCaregivers).where(eq(learnerCaregivers.id, inv2.id));
      assert.equal(tokAccepted.status, "ACCEPTED");
      assert.equal(tokAccepted.caregiverUserId, otherId);
      assert.equal(tokAccepted.tokenHash, null); // single-use: consumed
    } finally {
      await teardown();
      await app.close();
    }
  },
);

test(
  "invite-by-token routes answer 404 (never 500) for a token that is not a caregiver-invite id — e.g. an access-invitation single-use token",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    const { tenants, users } = await import("@aivo/db");
    const stamp = Date.now();
    try {
      const [tenant] = await db
        .insert(tenants)
        .values({ name: `idor-shape-${stamp}`, type: "B2C_FAMILY" } as any)
        .returning();
      const [caller] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name: "shape-caller", role: "CAREGIVER", email: `shape-${stamp}@test.local`, emailVerified: true } as any)
        .returning();
      const jwt = await tokenFor({ sub: caller.id, tenantId: tenant.id, role: "CAREGIVER", email: `shape-${stamp}@test.local` });
      // The /accept-invite page previews EVERY emailed link through this route.
      // An access-invitation token (43-char base64url) is not a uuid: before the
      // guard the uuid comparison reached the driver (22P02) and every
      // collaboration accept page paid a 500 on load (Deploy — Staging #931
      // network summary). Unknown-but-uuid-shaped ids keep their 404 too.
      const notAnId = crypto.randomBytes(32).toString("base64url");
      const unknownUuid = crypto.randomUUID();
      for (const token of [notAnId, "malformed-collaboration-token", unknownUuid]) {
        const preview = await app.inject({
          method: "GET",
          url: `/api/family/collaboration/invite/${encodeURIComponent(token)}`,
          headers: { authorization: `Bearer ${jwt}` },
        });
        assert.equal(preview.statusCode, 404, `GET preview for ${token.slice(0, 8)}… must be 404, got ${preview.statusCode}`);
        const respond = await app.inject({
          method: "POST",
          url: `/api/family/collaboration/invite/${encodeURIComponent(token)}/respond`,
          headers: { authorization: `Bearer ${jwt}` },
          payload: { accept: true, token },
        });
        assert.equal(respond.statusCode, 404, `POST respond for ${token.slice(0, 8)}… must be 404, got ${respond.statusCode}`);
      }
    } finally {
      await app.close();
      await teardown();
    }
  },
);
