/**
 * Tests for `POST /api/family/language-profile/cascade` — the family-wide language
 * cascade (the microservice mirror of the live web app's family→learner cascade).
 *
 * Contract:
 *   - 401 without a bearer;
 *   - 200 sets EVERY learner the authenticated parent owns to the chosen language,
 *     upserting language_profiles;
 *   - learners listed in `exceptLearnerIds` are preserved (per-learner override) and
 *     reported under `skipped`;
 *   - another family's learner is never touched (parent-scoped).
 *
 * Skips when DATABASE_URL is not set — the same pattern the other family-svc DB
 * tests use (these are Postgres integration tests, not run without a database).
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerLanguageProfileRoutes } = await import("../src/routes/language-profile.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLanguageProfileRoutes(app);
  await app.ready();
  return { app, db, signJWT };
}

async function teardown(app: any, db: any) {
  await app.close();
  try {
    await (db as any).$client?.end?.({ timeout: 2 });
  } catch {
    /* ignore */
  }
}

async function seed(db: any) {
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = Date.now();
  const [t] = await db
    .insert(tenants)
    .values({ name: `lpc-${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();

  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId: t.id, name, role, email: `${name}-${stamp}@test.local` } as any)
      .returning();
    return u.id as string;
  };
  const parentSub = await mkUser("PARENT", "lpc-parent");
  const otherParent = await mkUser("PARENT", "lpc-other");
  const lu1 = await mkUser("LEARNER", "lpc-l1");
  const lu2 = await mkUser("LEARNER", "lpc-l2");
  const lu3 = await mkUser("LEARNER", "lpc-l3");

  const mkLearner = async (userId: string, parentId: string, name: string) => {
    const [l] = await db
      .insert(learners)
      .values({ tenantId: t.id, userId, parentId, name } as any)
      .returning();
    return l.id as string;
  };
  const a = await mkLearner(lu1, parentSub, "Cascade A");
  const b = await mkLearner(lu2, parentSub, "Cascade B");
  const other = await mkLearner(lu3, otherParent, "Other Family");

  return { tenantId: t.id, parentSub, otherParent, a, b, other };
}

function token(signJWT: any, sub: string, tenantId: string) {
  return signJWT({ sub, tenantId, role: "PARENT" });
}

test("language cascade — 401 without a bearer", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/family/language-profile/cascade",
      payload: { primaryLanguage: "German" },
    });
    assert.equal(res.statusCode, 401);
  } finally {
    await teardown(app, db);
  }
});

test(
  "language cascade — sets every learner in the family, skips overrides, isolates other families",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);
      const res = await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade",
        headers: { authorization: `Bearer ${tok}` },
        payload: { primaryLanguage: "German", preferredInstructionLanguage: "German", exceptLearnerIds: [fx.b] },
      });
      assert.equal(res.statusCode, 200);
      const out = res.json();
      assert.equal(out.status, "cascaded");

      const touched = [...out.updated, ...out.created];
      assert.ok(touched.includes(fx.a)); // family learner A updated
      assert.ok(!touched.includes(fx.b)); // B excluded (override preserved)
      assert.ok(out.skipped.includes(fx.b));
      assert.ok(!touched.includes(fx.other)); // another family is never touched

      const { languageProfiles } = await import("@aivo/db");
      const { eq } = await import("drizzle-orm");
      const [pa] = await db.select().from(languageProfiles).where(eq(languageProfiles.learnerId, fx.a));
      assert.equal(pa.primaryLanguage, "German");
      assert.equal(pa.preferredInstructionLanguage, "German");
      const otherRows = await db
        .select()
        .from(languageProfiles)
        .where(eq(languageProfiles.learnerId, fx.other));
      assert.equal(otherRows.length, 0);
    } finally {
      await teardown(app, db);
    }
  },
);
