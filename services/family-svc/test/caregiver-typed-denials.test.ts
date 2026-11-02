/**
 * Redesign §3 verification: a caregiver WITHOUT a grant gets a TYPED denial
 * from every learner-scoped family-svc read — never a 2xx (empty or not) and
 * never a 5xx.
 *
 * The route list is DISCOVERED, not hand-maintained: every module index.ts
 * registers is registered here, and an onRoute hook collects each GET whose
 * path carries `:learnerId`. A route added later is covered automatically.
 *
 * Principals: a caregiver with no relationship at all, one whose legacy
 * learner_caregivers link was REVOKED, and one whose canonical caregiver
 * grant was REVOKED — plus an ACCEPTED caregiver as the positive control, so
 * the denials are not an artefact of a broken fixture.
 *
 * "Typed" means the body carries a machine code: a top-level `code` string,
 * or the structured `{ error: { code } }` envelope some modules use. The
 * handoff's clients treat an untyped 404/405/501 as "route not deployed",
 * so a bare `{ error: "Forbidden" }` is a failure here.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dbSuiteSkip } from "./helpers/db-gate.js";

// Feature-flagged route families must be exercised past their kill switch,
// or a 409 feature_disabled would hide the access decision behind it.
process.env.AIVO_FEATURE_HOLIDAY_PLANS = "true";
process.env.AIVO_FEATURE_HOLIDAY_LEARNING_ASSISTANT = "true";

/**
 * Learner-scoped GETs that are NOT a caregiver-facing read, with the exact
 * answer they must give instead. Anything not listed here must deny typed.
 */
const NOT_A_DENIAL: Record<string, (status: number, body: any) => string | null> = {
  // The caller's own effective-permission resolution: answers "you hold
  // nothing" for a learner you have no grant on. Discloses no learner data.
  "/api/access/learner/:learnerId/effective": (status, body) =>
    status === 200 && Array.isArray(body?.grants) && body.grants.length === 0 ? null : "must be 200 with no grants",
  // Service-to-service route (requires a service query + token); not a shell read.
  "/api/family/internal/learners/:learnerId/guardians": (status) =>
    status >= 400 && status < 500 ? null : "must refuse a caregiver token",
};

function typedCode(body: any): string | null {
  if (body && typeof body === "object" && !Array.isArray(body)) {
    if (typeof body.code === "string" && body.code) return body.code;
    if (body.error && typeof body.error === "object" && typeof body.error.code === "string") return body.error.code;
    // A typed 409 kill switch is a machine code too.
    if (body.error === "feature_disabled") return "feature_disabled";
  }
  return null;
}

test("caregiver without a grant gets a typed denial from every learner-scoped read", { skip: dbSuiteSkip() }, async (t) => {
  const Fastify = (await import("fastify")).default;
  const dbm: any = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();

  const index = readFileSync(new URL("../src/index.ts", import.meta.url), "utf8");
  const modules = [...index.matchAll(/^import \{ (register\w+Routes) \} from "\.\/routes\/([\w-]+)\.js";/gm)].map(
    (m) => [m[1], m[2]] as const,
  );
  assert.ok(modules.length >= 40, `expected the full route registry, found ${modules.length}`);

  const { db, teardown } = await dbm.provisionTestDatabase();
  const app = Fastify({ logger: false });
  app.decorate("db", db);
  const routes = new Set<string>();
  app.addHook("onRoute", (r: any) => {
    const methods = Array.isArray(r.method) ? r.method : [r.method];
    if (methods.includes("GET") && /:learnerId\b/.test(r.url)) routes.add(r.url);
  });
  for (const [fn, file] of modules) {
    const mod: any = await import(`../src/routes/${file}.js`);
    await mod[fn](app);
  }
  await app.ready();
  assert.ok(routes.size >= 60, `expected the learner-scoped read surface, found ${routes.size}`);

  const tenantId = randomUUID(), parentId = randomUUID(), learnerUserId = randomUUID(), learnerId = randomUUID();
  const cg = { none: randomUUID(), legacyRevoked: randomUUID(), grantRevoked: randomUUID(), active: randomUUID() };
  try {
    await db.insert(dbm.tenants).values({ id: tenantId, name: "caregiver denials", slug: `cgd-${tenantId}` });
    await db.insert(dbm.users).values([
      { id: parentId, tenantId, name: "Parent", email: `${parentId}@t.test`, role: "PARENT" },
      { id: learnerUserId, tenantId, name: "Kid", role: "LEARNER" },
      ...Object.values(cg).map((id) => ({ id, tenantId, name: "Caregiver", email: `${id}@t.test`, role: "CAREGIVER" })),
    ]);
    await db.insert(dbm.learners).values({ id: learnerId, tenantId, userId: learnerUserId, name: "Kid", parentId });
    await db.insert(dbm.learnerCaregivers).values([
      { tenantId, learnerId, caregiverUserId: cg.legacyRevoked, caregiverEmail: `${cg.legacyRevoked}@t.test`, status: "REVOKED", invitedBy: parentId },
      { tenantId, learnerId, caregiverUserId: cg.active, caregiverEmail: `${cg.active}@t.test`, status: "ACCEPTED", acceptedAt: new Date(), invitedBy: parentId },
    ]);
    await db.insert(dbm.learnerAccessGrants).values({
      tenantId, learnerId, grantedBy: parentId, userId: cg.grantRevoked, relationship: "caregiver",
      invitationSource: "parent_invited", status: "REVOKED", revokedAt: new Date(), revokedBy: parentId,
    });

    const tokenFor = (sub: string) => signJWT({ sub, tenantId, role: "CAREGIVER", email: `${sub}@t.test` }, "5m");
    const urlFor = (route: string) => route.replace(/:learnerId\b/g, learnerId).replace(/:(\w+)/g, () => randomUUID());
    const read = async (route: string, sub: string) => {
      const res = await app.inject({ method: "GET", url: urlFor(route), headers: { authorization: `Bearer ${await tokenFor(sub)}` } });
      let body: any = null;
      try { body = res.json(); } catch { body = res.body; }
      return { status: res.statusCode, body };
    };

    for (const [label, sub] of [["no grant", cg.none], ["legacy link revoked", cg.legacyRevoked], ["canonical grant revoked", cg.grantRevoked]] as const) {
      await t.test(label, async () => {
        const failures: string[] = [];
        for (const route of [...routes].sort()) {
          const { status, body } = await read(route, sub);
          const exception = NOT_A_DENIAL[route];
          if (exception) {
            const why = exception(status, body);
            if (why) failures.push(`${route}: ${why} (got ${status} ${JSON.stringify(body).slice(0, 120)})`);
            continue;
          }
          if (status < 400 || status >= 500 || !typedCode(body)) {
            failures.push(`${route}: ${status} ${JSON.stringify(body).slice(0, 120)}`);
          }
        }
        assert.deepEqual(failures, [], `untyped or non-denial answers:\n${failures.join("\n")}`);
      });
    }

    await t.test("positive control: the ACCEPTED caregiver reads the caregiver shell", async () => {
      for (const route of [
        "/api/family/learners/:learnerId/sessions",
        "/api/family/learners/:learnerId/mastery",
        "/api/family/learners/:learnerId/engagement",
        "/api/family/learners/:learnerId/detail",
        "/api/family/learners/:learnerId/activity",
        "/api/family/learners/:learnerId/reports",
        "/api/family/iep/:learnerId/progress",
      ]) {
        assert.ok(routes.has(route), `${route} must still be registered`);
        const { status, body } = await read(route, cg.active);
        assert.equal(status, 200, `${route}: ${JSON.stringify(body).slice(0, 160)}`);
      }
    });
  } finally {
    await app.close();
    await teardown();
  }
});
