/**
 * GET /api/auth/invite/:token — every invitation token store classifies,
 * under row-level security, for a non-owner service login (staging #1251, F3).
 *
 * The preview answers 404 + code NOT_IDENTITY_INVITE when a non-identity store
 * holds the token, and a code-less 404 when none does. Before migration 0471
 * the two adult-journey stores (private family offers and district guardian
 * contact requests) were never checked, so a private offer previewed exactly
 * like garbage and the web gate had to send both to sign-in. Those two tables
 * are tenant-isolated: a role that does not own them sees zero rows without
 * an app.tenant_id context, and this bearer-less preview has no tenant.
 *
 * The routes here run on a connection that is neither a superuser nor the
 * tables' owner: AIVO_RLS_RUNTIME_DATABASE_URL when CI provides one (the
 * db-certification convention), otherwise a disposable LOGIN role created
 * for this run as a member of app_runtime and dropped afterwards. Seeding
 * uses the owner connection (DATABASE_URL).
 *
 * DB-backed; skips when DATABASE_URL is unset (mirrors the other
 * identity-svc tests).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

const sha = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex");
const newToken = () => crypto.randomBytes(32).toString("base64url");

async function rowsOf(db: any, query: any): Promise<any[]> {
  const result = await db.execute(query);
  return Array.isArray(result) ? result : (result?.rows ?? []);
}

/** A non-owner, non-superuser login for the same database. */
async function runtimeLogin(owner: any): Promise<{ url: string; drop: () => Promise<void> }> {
  const configured = process.env.AIVO_RLS_RUNTIME_DATABASE_URL;
  if (configured) return { url: configured, drop: async () => {} };
  const { sql } = await import("drizzle-orm");
  const role = `identity_classify_${crypto.randomBytes(4).toString("hex")}`;
  const password = crypto.randomBytes(18).toString("base64url");
  try {
    await owner.execute(sql.raw(`CREATE ROLE ${role} LOGIN PASSWORD '${password}' IN ROLE app_runtime`));
  } catch (err) {
    throw new Error(
      "Could not create a disposable app_runtime login with the DATABASE_URL role. " +
        "Set AIVO_RLS_RUNTIME_DATABASE_URL to a non-owner app_runtime login for this database.",
      { cause: err },
    );
  }
  const url = new URL(process.env.DATABASE_URL!);
  url.username = role;
  url.password = password;
  return {
    url: url.toString(),
    drop: async () => {
      await owner.execute(sql.raw(`DROP ROLE IF EXISTS ${role}`));
    },
  };
}

test(
  "invite preview classifies every collaboration store under RLS as a non-owner service login",
  { skip: SKIP },
  async () => {
    const Fastify = (await import("fastify")).default;
    const cookie = (await import("@fastify/cookie")).default;
    const { sql } = await import("drizzle-orm");
    const { createDb, closeDb, tenants, users, learners, schools } = await import("@aivo/db");
    const { registerAuthRoutes } = await import("../src/routes/auth");
    const { resetInviteRateLimitsForTest } = await import("../src/lib/invite-rate-limit");

    const owner = createDb(process.env.DATABASE_URL!);
    const login = await runtimeLogin(owner);
    const runtime = createDb(login.url);
    const app = Fastify();
    await app.register(cookie);
    (app as any).db = runtime;
    await registerAuthRoutes(app);
    await app.ready();

    try {
      // The routes really run as a role RLS binds.
      const [who] = await rowsOf(
        runtime,
        sql`SELECT r.rolsuper, r.rolbypassrls,
                   pg_has_role(current_user, c.relowner, 'USAGE') AS owns_offers
              FROM pg_roles r, pg_class c
             WHERE r.rolname = current_user AND c.oid = 'public.adult_journey_invitations'::regclass`,
      );
      assert.equal(who.rolsuper, false, "runtime login must not be a superuser");
      assert.equal(who.rolbypassrls, false, "runtime login must not bypass RLS");
      assert.equal(who.owns_offers, false, "runtime login must not own the offer tables");

      await resetInviteRateLimitsForTest(owner);
      const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
      const [tenant] = await owner
        .insert(tenants)
        .values({ name: `classify-${stamp}`, type: "B2C_FAMILY" } as any)
        .returning();
      const mkUser = async (role: string, name: string) => {
        const [u] = await owner
          .insert(users)
          .values({ tenantId: tenant.id, name, role, email: `${name}-${stamp}@test.local`, emailVerified: true } as any)
          .returning();
        return u as { id: string };
      };
      const parent = await mkUser("PARENT", "parent");
      const teacher = await mkUser("TEACHER", "teacher");
      const learnerUser = await mkUser("LEARNER", "learner");
      const [learner] = await owner
        .insert(learners)
        .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Fixture" } as any)
        .returning();
      const [school] = await owner
        .insert(schools)
        .values({ tenantId: tenant.id, name: `school-${stamp}` } as any)
        .returning();
      const [classroom] = await rowsOf(
        owner,
        sql`INSERT INTO classrooms (school_id, tenant_id, name) VALUES (${school.id}, ${tenant.id}, 'room') RETURNING id`,
      );
      const [enrollment] = await rowsOf(
        owner,
        sql`INSERT INTO classroom_enrollments (classroom_id, learner_id) VALUES (${classroom.id}, ${learner.id}) RETURNING id`,
      );

      const t = {
        teacherParent: newToken(),
        learnerTeacher: newToken(),
        learnerCaregiver: newToken(),
        learnerTherapist: newToken(),
        learnerParent: newToken(),
        accessLive: newToken(),
        accessConsumed: newToken(),
        legacyCollab: newToken(),
        familyOfferPending: newToken(),
        familyOfferAccepted: newToken(),
        guardianRequest: newToken(),
        garbage: newToken(),
      };
      const T = tenant.id;
      const L = learner.id;
      const later = new Date(Date.now() + 86_400_000).toISOString();
      await owner.execute(sql`INSERT INTO teacher_parent_invites (tenant_id, teacher_user_id, learner_id, parent_email, token_hash, expires_at)
        VALUES (${T}, ${teacher.id}, ${L}, ${`tp-${stamp}@test.local`}, ${sha(t.teacherParent)}, ${later})`);
      await owner.execute(sql`INSERT INTO learner_teachers (tenant_id, learner_id, teacher_email, invited_by, token_hash)
        VALUES (${T}, ${L}, ${`lt-${stamp}@test.local`}, ${parent.id}, ${sha(t.learnerTeacher)})`);
      await owner.execute(sql`INSERT INTO learner_caregivers (tenant_id, learner_id, caregiver_email, invited_by, token_hash)
        VALUES (${T}, ${L}, ${`lc-${stamp}@test.local`}, ${parent.id}, ${sha(t.learnerCaregiver)})`);
      await owner.execute(sql`INSERT INTO learner_therapists (tenant_id, learner_id, therapist_email, invited_by, token_hash)
        VALUES (${T}, ${L}, ${`lth-${stamp}@test.local`}, ${parent.id}, ${sha(t.learnerTherapist)})`);
      await owner.execute(sql`INSERT INTO learner_parents (tenant_id, learner_id, token_hash)
        VALUES (${T}, ${L}, ${sha(t.learnerParent)})`);
      await owner.execute(sql`INSERT INTO access_invitations (tenant_id, learner_id, relationship, invitation_source, invited_by, permissions, recipient_email, status, token_hash)
        VALUES (${T}, ${L}, 'caregiver', 'parent_invited', ${parent.id}, '[]'::jsonb, ${`al-${stamp}@test.local`}, 'PENDING', ${sha(t.accessLive)})`);
      await owner.execute(sql`INSERT INTO access_invitations (tenant_id, learner_id, relationship, invitation_source, invited_by, permissions, recipient_email, status, token_hash, consumed_token_hash, cancelled_at)
        VALUES (${T}, ${L}, 'caregiver', 'parent_invited', ${parent.id}, '[]'::jsonb, ${`ac-${stamp}@test.local`}, 'CANCELLED', NULL, ${sha(t.accessConsumed)}, now())`);
      await owner.execute(sql`INSERT INTO collaboration_invites (tenant_id, learner_id, invited_by, invitee_email, role, token, expires_at)
        VALUES (${T}, ${L}, ${parent.id}, ${`ci-${stamp}@test.local`}, 'TEACHER', ${t.legacyCollab}, ${later})`);
      const offer = (token: string, status: string, op: string) =>
        owner.execute(sql`INSERT INTO adult_journey_invitations (tenant_id, learner_id, source, flow, issuer_user_id, recipient_email, recipient_label, token_hash, operation_id, expires_at, status)
          VALUES (${T}, ${L}, 'family', 'parent-caregiver', ${parent.id}, ${`${op}-${stamp}@test.local`}, 'Caregiver', ${sha(token)}, ${`${op}-${stamp}`}, ${later}, ${status})`);
      await offer(t.familyOfferPending, "pending", "offer-pending");
      // Accepting keeps token_hash (NOT NULL), so a reopened link still classifies.
      await offer(t.familyOfferAccepted, "accepted", "offer-accepted");
      await owner.execute(sql`INSERT INTO adult_guardian_contact_requests (tenant_id, school_id, learner_id, enrollment_id, requested_by, recipient_email, recipient_label, token_hash, operation_id, expires_at)
        VALUES (${T}, ${school.id}, ${L}, ${enrollment.id}, ${teacher.id}, ${`gr-${stamp}@test.local`}, 'Guardian', ${sha(t.guardianRequest)}, ${`guardian-${stamp}`}, ${later})`);

      // RLS really hides the offer rows from this login: a plain query cannot
      // classify them, which is why the preview goes through the function.
      const [hidden] = await rowsOf(
        runtime,
        sql`SELECT
              (SELECT count(*) FROM adult_journey_invitations WHERE token_hash = ${sha(t.familyOfferPending)})::int AS offers,
              (SELECT count(*) FROM adult_guardian_contact_requests WHERE token_hash = ${sha(t.guardianRequest)})::int AS requests`,
      );
      assert.deepEqual(hidden, { offers: 0, requests: 0 }, "offer rows must be invisible to the runtime login");

      const preview = (token: string) =>
        app.inject({ method: "GET", url: `/api/auth/invite/${encodeURIComponent(token)}` });

      const held = Object.entries(t).filter(([k]) => k !== "garbage");
      const heldResponses = [];
      for (const [store, token] of held) {
        const res = await preview(token);
        assert.equal(res.statusCode, 404, `${store}: ${res.body}`);
        assert.equal((res.json() as any).code, "NOT_IDENTITY_INVITE", `${store} must classify as a collaboration token`);
        heldResponses.push(res);
      }

      const garbageBodies = [];
      for (const token of [t.garbage, "malformed-e2e-token", "malformed-collaboration-token"]) {
        const res = await preview(token);
        assert.equal(res.statusCode, 404, res.body);
        assert.deepEqual(Object.keys(res.json() as object), ["error"], `no store holds ${token.slice(0, 9)}…: no code`);
        garbageBodies.push(res.json() as { error: string });
      }

      // Shape failures are the only 400.
      const short = await preview("short-token");
      assert.equal(short.statusCode, 400, short.body);

      // A private offer and garbage differ only in `code`.
      const offerBody = heldResponses[held.findIndex(([k]) => k === "familyOfferPending")].json() as any;
      const { code, ...offerRest } = offerBody;
      assert.equal(code, "NOT_IDENTITY_INVITE");
      for (const g of garbageBodies) assert.deepEqual(offerRest, g);
      for (const r of heldResponses) {
        assert.deepEqual(Object.keys(r.json() as object).sort(), ["code", "error"]);
        const raw = r.body.toLowerCase();
        for (const word of ["learner", "school", "tenant", "pending", "accepted", stamp]) {
          assert.ok(!raw.includes(word), `preview body must not mention "${word}": ${r.body}`);
        }
      }
    } finally {
      await app.close();
      await closeDb(runtime);
      await login.drop();
      await closeDb(owner);
    }
  },
);
