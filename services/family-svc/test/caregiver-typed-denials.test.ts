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
 * learner_caregivers link was REVOKED, one whose canonical caregiver grant
 * was REVOKED, one whose grant is SUSPENDED and one whose grant has EXPIRED —
 * plus an ACCEPTED caregiver as the positive control, so the denials are not
 * an artefact of a broken fixture.
 *
 * Decision 3 (docs/redesign/backend-decisions-2026-11-02.md, workstream G):
 * "the parent grants access, and anything granted is available to the
 * granted caregiver". The reads that used to admit only the owning parent
 * now decide on the canonical learner-read policy for the data they serve.
 * The second half of this file pins that, per route, with canonical grants
 * built from the catalogue presets:
 *   - full support (every caregiver key incl. the clinical category) reads
 *     every switched route (200);
 *   - academic-only (no clinical category) reads the academic routes and
 *     gets the typed policy denial on the clinical ones;
 *   - schedule-and-transport reads the schedule / progress routes and is
 *     denied the IEP / clinical / curriculum ones;
 *   - a grant carrying only `caregiver.meetings.view` is denied every one;
 *   - the reads that stay parent-only by nature still refuse a full grant
 *     with `parent_owner_required`;
 *   - every paired WRITE still refuses the full-support caregiver.
 *
 * "Typed" means the body carries a machine code: a top-level `code` string,
 * or the structured `{ error: { code } }` envelope some modules use. The
 * handoff's clients treat an untyped 404/405/501 as "route not deployed",
 * so a bare `{ error: "Forbidden" }` is a failure here.
 *
 * G_FIXTURES=1 prints one server-produced 200 and one typed denial for
 * docs/redesign/round2/g-caregiver-grants.md.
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
  // A SUSPENDED grant is reported back to its holder with its status (so the
  // caregiver app can say "paused"), never as an ACCEPTED authority.
  "/api/access/learner/:learnerId/effective": (status, body) =>
    status === 200 && Array.isArray(body?.grants) && body.grants.every((g: any) => g?.status === "SUSPENDED")
      ? null
      : "must be 200 with no live grant",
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

/**
 * `legacyRead` / `legacyNone` are LEGACY learner_caregivers links whose
 * `permissions` jsonb records a restriction (`["read_summary"]` → only
 * `caregiver.dashboard.view`; `[]` → nothing). The other four are canonical
 * grants.
 */
type Preset = "full" | "academic" | "transport" | "minimal" | "legacyRead" | "legacyNone";

/** What a denied preset must receive. `ok` = 200. */
type Expect = "ok" | "no_grant" | "sensitivity" | "hidden";

const OK: Record<Preset, Expect> = { full: "ok", academic: "ok", transport: "ok", minimal: "no_grant", legacyRead: "ok", legacyNone: "no_grant" };
// Sessions need a schedule or progress key; the summary dashboard key is neither.
const SCHEDULE: Record<Preset, Expect> = { ...OK, legacyRead: "no_grant" };
const IEP: Record<Preset, Expect> = { full: "ok", academic: "ok", transport: "no_grant", minimal: "no_grant", legacyRead: "no_grant", legacyNone: "no_grant" };
// Clinical policies key on clinical actions, so a grant with no clinical key
// has no candidate at all (`policy.denied_no_grant`).
const CLINICAL: Record<Preset, Expect> = { full: "ok", academic: "no_grant", transport: "no_grant", minimal: "no_grant", legacyRead: "no_grant", legacyNone: "no_grant" };

/**
 * Every read switched from parent-only to the canonical policy, with the
 * policy it now decides on and what each preset must receive. `url` fills
 * the non-learner params with seeded ids so the 200 is a real read.
 */
const SWITCHED: { route: string; policy: string; expect: Record<Preset, Expect> }[] = [
  { route: "/api/family/learners/:learnerId/calendar", policy: "SESSIONS_READ", expect: SCHEDULE },
  { route: "/api/family/learners/:learnerId/tutors", policy: "PROGRESS_READ", expect: OK },
  { route: "/api/family/iep/:learnerId/goals", policy: "IEP_GOALS_READ", expect: IEP },
  { route: "/api/family/iep/:learnerId/goals/:goalId", policy: "IEP_GOALS_READ", expect: IEP },
  { route: "/api/family/iep/:learnerId/documents", policy: "IEP_PROFILE_READ", expect: CLINICAL },
  { route: "/api/family/iep/:learnerId/report", policy: "IEP_GOALS_READ (+ clinical tiers)", expect: IEP },
  { route: "/api/family/iep/:learnerId/dape/profile", policy: "IEP_GOALS_READ", expect: IEP },
  {
    route: "/api/family/iep/:learnerId/dape/activity",
    policy: "IEP_GOALS_READ + CLINICAL_PROFILE_READ",
    expect: { full: "ok", academic: "sensitivity", transport: "no_grant", minimal: "no_grant", legacyRead: "no_grant", legacyNone: "no_grant" },
  },
  { route: "/api/family/iep/:learnerId/dape/progress", policy: "IEP_GOALS_READ", expect: IEP },
  { route: "/api/family/interests/:learnerId", policy: "LEARNER_DETAIL_READ", expect: OK },
  { route: "/api/family/learner-settings/:learnerId", policy: "LEARNER_DETAIL_READ (+ accommodations tier)", expect: OK },
  { route: "/api/family/milestones/:learnerId", policy: "ACTIVITY_READ", expect: OK },
  { route: "/api/family/streaks/:learnerId", policy: "PROGRESS_READ", expect: OK },
  { route: "/api/family/whats-working/:learnerId", policy: "PROGRESS_READ", expect: OK },
  { route: "/api/family/language-profile/:learnerId", policy: "CLINICAL_PROFILE_READ", expect: CLINICAL },
  { route: "/api/family/language-profile/:learnerId/coughdrop-sync/status", policy: "CLINICAL_PROFILE_READ", expect: CLINICAL },
  { route: "/api/family/learners/:learnerId/language", policy: "LEARNER_DETAIL_READ", expect: OK },
  { route: "/api/family/transition/:learnerId", policy: "IEP_GOALS_READ", expect: IEP },
  {
    route: "/api/family/learners/:learnerId/assessment",
    policy: "INTAKE_ASSESSMENT_READ",
    expect: { full: "ok", academic: "sensitivity", transport: "no_grant", minimal: "no_grant", legacyRead: "no_grant", legacyNone: "no_grant" },
  },
  {
    route: "/api/family/learners/:learnerId/education-context",
    policy: "CURRICULUM_HUB_READ",
    // No authority for this read keeps the route's deliberate 404.
    expect: { full: "ok", academic: "ok", transport: "hidden", minimal: "hidden", legacyRead: "hidden", legacyNone: "hidden" },
  },
];

/** Reads that stay parent-only by nature (see the workstream G doc). */
const KEPT_PARENT_ONLY = [
  "/api/access/learner/:learnerId/grants",
  "/api/access/learner/:learnerId/invitations",
  "/api/family/collaboration/:learnerId/members",
  "/api/family/data-export/:learnerId",
  "/api/family/speech-buddy/consent/:learnerId",
  "/api/learners/:learnerId/curriculum-requests",
  "/api/learners/:learnerId/team/members",
  "/api/learners/:learnerId/team/entitlements",
  "/api/learners/:learnerId/team/downgrade-impact",
  // Parent IEP progress report bundles: the family plan promises the report
  // to the learner's parents, so a caregiver grant does not open it.
  "/api/family/learners/:learnerId/iep-access",
  "/api/family/learners/:learnerId/iep-reports",
  "/api/family/learners/:learnerId/iep-reports/:bundleId",
  "/api/family/learners/:learnerId/iep-reports/:bundleId/export",
];

test("caregiver without a grant gets a typed denial from every learner-scoped read", { skip: dbSuiteSkip() }, async (t) => {
  const Fastify = (await import("fastify")).default;
  const dbm: any = await import("@aivo/db");
  const sec: any = await import("@aivo/security");
  const { initKeys, signJWT } = sec;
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
  const cg = {
    none: randomUUID(),
    legacyRevoked: randomUUID(),
    grantRevoked: randomUUID(),
    grantSuspended: randomUUID(),
    grantExpired: randomUUID(),
    active: randomUUID(),
  };
  const granted: Record<Preset, string> = {
    full: randomUUID(),
    academic: randomUUID(),
    transport: randomUUID(),
    minimal: randomUUID(),
    legacyRead: randomUUID(),
    legacyNone: randomUUID(),
  };
  const grantIds: Partial<Record<Preset, string>> = {};
  const goalId = randomUUID();
  const fixtures = process.env.G_FIXTURES === "1";
  try {
    await db.insert(dbm.tenants).values({ id: tenantId, name: "caregiver denials", slug: `cgd-${tenantId}` });
    await db.insert(dbm.users).values([
      { id: parentId, tenantId, name: "Parent", email: `${parentId}@t.test`, role: "PARENT" },
      { id: learnerUserId, tenantId, name: "Kid", role: "LEARNER" },
      ...[...Object.values(cg), ...Object.values(granted)].map((id) => ({
        id, tenantId, name: "Caregiver", email: `${id}@t.test`, role: "CAREGIVER",
      })),
    ]);
    await db.insert(dbm.learners).values({ id: learnerId, tenantId, userId: learnerUserId, name: "Kid", parentId });
    await db.insert(dbm.learnerPlanAssignments).values({
      tenantId,
      learnerId,
      accountOwnerId: parentId,
      planId: "premium",
      planVersion: "2026-11-21.1",
      status: "active",
      sponsorshipType: "consumer",
    });
    await db.insert(dbm.learnerCaregivers).values([
      { tenantId, learnerId, caregiverUserId: cg.legacyRevoked, caregiverEmail: `${cg.legacyRevoked}@t.test`, status: "REVOKED", invitedBy: parentId },
      { tenantId, learnerId, caregiverUserId: cg.active, caregiverEmail: `${cg.active}@t.test`, status: "ACCEPTED", acceptedAt: new Date(), invitedBy: parentId },
    ]);
    await db.insert(dbm.learnerAccessGrants).values({
      tenantId, learnerId, grantedBy: parentId, userId: cg.grantRevoked, relationship: "caregiver",
      invitationSource: "parent_invited", status: "REVOKED", revokedAt: new Date(), revokedBy: parentId,
    });

    // Canonical caregiver grants whose permission rows come from the
    // catalogue, exactly as the parent's invite flow writes them.
    const catalogue = (sec.LEARNER_PERMISSIONS as { key: string; validFor: string[]; sensitive?: string; presets?: string[] }[])
      .filter((p) => p.validFor.includes("caregiver"));
    const keysFor = (preset: Preset): string[] => {
      if (preset === "minimal") return ["caregiver.meetings.view"];
      const name = { full: "caregiver.full_support", academic: "caregiver.academic_only", transport: "caregiver.schedule_and_transport" }[preset];
      return catalogue.filter((p) => p.presets?.includes(name)).map((p) => p.key);
    };
    const insertGrant = async (userId: string, keys: string[], over: Record<string, unknown>) => {
      const [g] = await db.insert(dbm.learnerAccessGrants).values({
        tenantId, learnerId, grantedBy: parentId, userId, relationship: "caregiver",
        invitationSource: "parent_invited", status: "ACCEPTED", acceptedAt: new Date(), ...over,
      }).returning();
      await db.insert(dbm.accessGrantPermissions).values(keys.map((key) => ({
        grantId: g.id, permissionKey: key,
        sensitiveCategory: catalogue.find((p) => p.key === key)?.sensitive ?? null, grantedBy: parentId,
      })));
      return g.id as string;
    };
    for (const preset of ["full", "academic", "transport", "minimal"] as const) {
      grantIds[preset] = await insertGrant(granted[preset], keysFor(preset), {});
    }
    // Legacy links whose permissions jsonb records a restriction: honoured
    // exactly (read_summary → caregiver.dashboard.view; [] → nothing).
    await db.insert(dbm.learnerCaregivers).values([
      { tenantId, learnerId, caregiverUserId: granted.legacyRead, caregiverEmail: `${granted.legacyRead}@t.test`, status: "ACCEPTED", acceptedAt: new Date(), invitedBy: parentId, permissions: ["read_summary"] },
      { tenantId, learnerId, caregiverUserId: granted.legacyNone, caregiverEmail: `${granted.legacyNone}@t.test`, status: "ACCEPTED", acceptedAt: new Date(), invitedBy: parentId, permissions: [] },
    ]);
    assert.ok(keysFor("full").includes("caregiver.support_plan.view"), "full support carries the clinical category");
    assert.ok(!keysFor("academic").some((k) => catalogue.find((p) => p.key === k)?.sensitive), "academic-only is not clinical");
    // Tombstones: a SUSPENDED grant and a time-EXPIRED grant, each carrying
    // every full-support key — the permissions must not survive the status.
    await insertGrant(cg.grantSuspended, keysFor("full"), { status: "SUSPENDED", suspendedAt: new Date() });
    await insertGrant(cg.grantExpired, keysFor("full"), { expiresAt: new Date(Date.now() - 60_000) });

    // Real rows, so the granted reads return data rather than empty sets.
    const [profile] = await db.insert(dbm.iepProfiles).values({
      learnerId, disabilityCategories: ["specific_learning_disability"], accommodations: ["extended_time"],
    }).returning();
    await db.insert(dbm.iepGoals).values({
      id: goalId, learnerId, iepProfileId: profile.id, goalText: "Run 50 metres with a steady gait", domain: "motor",
      baseline: "10", targetCriteria: "80",
    });
    await db.insert(dbm.transitionPlans).values({ learnerId, tenantId, vocationalInterests: ["animal care"] });
    await db.insert(dbm.languageProfiles).values({ learnerId, primaryLanguage: "es" });
    await db.insert(dbm.learnerInterestSignals).values({ tenantId, learnerId, slug: "dinosaurs", source: "caregiver_intake", polarity: 1 });
    await db.insert(dbm.learnerMilestones).values({ learnerId, type: "streak", title: "Five days in a row" });

    const tokenFor = (sub: string) => signJWT({ sub, tenantId, role: "CAREGIVER", email: `${sub}@t.test` }, "5m");
    const urlFor = (route: string) =>
      route
        .replace(/:learnerId\b/g, learnerId)
        .replace(/:goalId\b/g, goalId)
        .replace(/:(\w+)/g, () => randomUUID());
    const call = async (method: string, url: string, sub: string, payload?: unknown) => {
      const res = await app.inject({
        method: method as any, url, headers: { authorization: `Bearer ${await tokenFor(sub)}` },
        ...(payload === undefined ? {} : { payload: payload as any }),
      });
      let body: any = null;
      try { body = res.json(); } catch { body = res.body; }
      return { status: res.statusCode, body };
    };
    const read = (route: string, sub: string) => call("GET", urlFor(route), sub);

    for (const [label, sub] of [
      ["no grant", cg.none],
      ["legacy link revoked", cg.legacyRevoked],
      ["canonical grant revoked", cg.grantRevoked],
      ["canonical grant suspended", cg.grantSuspended],
      ["canonical grant expired", cg.grantExpired],
    ] as const) {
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

    await t.test("tombstones name themselves on the switched reads", async () => {
      for (const [sub, code] of [
        [cg.grantRevoked, "policy.denied_status_revoked"],
        [cg.grantSuspended, "policy.denied_status_suspended"],
        [cg.grantExpired, "policy.denied_status_expired"],
      ] as const) {
        for (const route of ["/api/family/learners/:learnerId/calendar", "/api/family/iep/:learnerId/goals", "/api/family/interests/:learnerId"]) {
          const { status, body } = await read(route, sub);
          assert.equal(status, 403, `${route}: ${JSON.stringify(body)}`);
          assert.equal(body.code, code, `${route}`);
        }
      }
    });

    await t.test("positive control: the ACCEPTED caregiver reads the caregiver shell", async () => {
      for (const route of [
        "/api/family/learners/:learnerId/sessions",
        "/api/family/learners/:learnerId/mastery",
        "/api/family/learners/:learnerId/engagement",
        "/api/family/learners/:learnerId/detail",
        "/api/family/learners/:learnerId/activity",
        "/api/family/learners/:learnerId/reports",
        "/api/family/iep/:learnerId/progress",
        // Decision 3: reads that used to be parent-only now honour the legacy
        // link's catalogue-default (non-clinical) scope.
        "/api/family/learners/:learnerId/calendar",
        "/api/family/iep/:learnerId/goals",
        "/api/family/milestones/:learnerId",
      ]) {
        assert.ok(routes.has(route), `${route} must still be registered`);
        const { status, body } = await read(route, cg.active);
        assert.equal(status, 200, `${route}: ${JSON.stringify(body).slice(0, 160)}`);
      }
    });

    await t.test("decision 3: each switched read follows the grant's scope", async () => {
      const failures: string[] = [];
      for (const { route, policy, expect } of SWITCHED) {
        assert.ok(routes.has(route), `${route} must be registered`);
        for (const preset of Object.keys(granted) as Preset[]) {
          const { status, body } = await read(route, granted[preset]);
          const want = expect[preset];
          const got = `${status}:${typedCode(body) ?? ""}`;
          // The language-preference route keeps its client-catalog code and
          // carries the policy reason beside it.
          const reason = body?.reason ?? typedCode(body);
          const ok =
            want === "ok" ? status === 200
            : want === "no_grant" ? status === 403 && reason === "policy.denied_no_grant"
            : want === "sensitivity" ? status === 403 && reason === "policy.denied_sensitivity"
            : status === 404 && body?.code === "learner_not_found";
          if (!ok) failures.push(`${route} [${policy}] ${preset}: want ${want}, got ${got} ${JSON.stringify(body).slice(0, 140)}`);
        }
      }
      assert.deepEqual(failures, [], failures.join("\n"));
    });

    await t.test("a restricted legacy caregiver keeps exactly its legacy permissions on the existing reads too", async () => {
      // ["read_summary"] → caregiver.dashboard.view only.
      for (const route of ["/api/family/learners/:learnerId/detail", "/api/family/learners/:learnerId/mastery"]) {
        const { status, body } = await read(route, granted.legacyRead);
        assert.equal(status, 200, `${route}: ${JSON.stringify(body).slice(0, 160)}`);
      }
      for (const route of [
        "/api/family/learners/:learnerId/sessions",
        "/api/family/learners/:learnerId/reports",
        "/api/family/iep/:learnerId/progress",
        "/api/family/learners/:learnerId/brain",
      ]) {
        const { status, body } = await read(route, granted.legacyRead);
        assert.equal(status, 403, `${route}: ${JSON.stringify(body).slice(0, 160)}`);
        assert.equal(body.code, "policy.denied_no_grant", route);
      }
      // [] → nothing at all, even the summary.
      const none = await read("/api/family/learners/:learnerId/detail", granted.legacyNone);
      assert.equal(none.status, 403);
      assert.equal(none.body.code, "policy.denied_no_grant");
      // The unrestricted legacy link (column default) keeps the catalogue
      // default set, as before: sessions, reports and IEP progress read.
      for (const route of ["/api/family/learners/:learnerId/sessions", "/api/family/learners/:learnerId/reports", "/api/family/iep/:learnerId/progress"]) {
        assert.equal((await read(route, cg.active)).status, 200, route);
      }
    });

    await t.test("granted reads return the learner's data, projected to the grant", async () => {
      const goals = await read("/api/family/iep/:learnerId/goals", granted.academic);
      assert.equal(goals.body[0]?.id, goalId);
      const goal = await read("/api/family/iep/:learnerId/goals/:goalId", granted.academic);
      assert.equal(goal.body.goalText, "Run 50 metres with a steady gait");

      // The IEP report's clinical parts ride on their own tiers.
      const fullReport = await read("/api/family/iep/:learnerId/report", granted.full);
      assert.deepEqual(fullReport.body.iepProfile?.disabilityCategories, ["specific_learning_disability"]);
      const academicReport = await read("/api/family/iep/:learnerId/report", granted.academic);
      assert.equal(academicReport.status, 200);
      assert.equal(academicReport.body.iepProfile, null, "academic grant: no IEP profile");
      assert.equal(academicReport.body.learner.functioningLevel, null, "academic grant: no functioning level");
      assert.deepEqual(academicReport.body.brainSummary.activeAccommodations, []);
      assert.equal(academicReport.body.goals.length, 1, "goal progress still reported");

      // Learner settings: the parent's own notification choices never leave
      // the owner view; accommodations follow the clinical tier.
      const parentSettings = await read("/api/family/learner-settings/:learnerId", parentId);
      assert.ok(parentSettings.body.notifications, "owner keeps notifications");
      const fullSettings = await read("/api/family/learner-settings/:learnerId", granted.full);
      assert.ok(fullSettings.body.accommodations, "clinical grant reads accommodations");
      assert.equal(fullSettings.body.notifications, undefined);
      assert.equal(fullSettings.body.alignmentPreferences, undefined);
      assert.ok(fullSettings.body.learningGoals);
      const academicSettings = await read("/api/family/learner-settings/:learnerId", granted.academic);
      assert.equal(academicSettings.body.accommodations, undefined, "no clinical scope, no accommodations");

      const transition = await read("/api/family/transition/:learnerId", granted.academic);
      assert.deepEqual(transition.body.vocationalInterests, ["animal care"]);
      const language = await read("/api/family/language-profile/:learnerId", granted.full);
      assert.equal(language.body.primaryLanguage, "es");
      const interests = await read("/api/family/interests/:learnerId", granted.transport);
      assert.equal(interests.body.signals[0]?.slug, "dinosaurs");
      const milestones = await read("/api/family/milestones/:learnerId", granted.transport);
      assert.equal(milestones.body.milestones[0]?.title, "Five days in a row");

      if (fixtures) {
        console.log(`G_FIXTURE granted.200 GET /api/family/iep/:learnerId/report (academic-only caregiver) ${JSON.stringify(academicReport.body)}`);
        const denied = await read("/api/family/learners/:learnerId/assessment", granted.academic);
        console.log(`G_FIXTURE denied.403 GET /api/family/learners/:learnerId/assessment (academic-only caregiver) ${denied.status} ${JSON.stringify(denied.body)}`);
        const revoked = await read("/api/family/iep/:learnerId/goals", cg.grantRevoked);
        console.log(`G_FIXTURE denied.403 GET /api/family/iep/:learnerId/goals (revoked caregiver) ${revoked.status} ${JSON.stringify(revoked.body)}`);
      }
    });

    await t.test("calendar: parent-created events stay scoped to their creator", async () => {
      const created = await call("POST", "/api/family/calendar", parentId, { title: "IEP meeting", date: "2026-11-20", kind: "meeting" });
      assert.equal(created.status, 201);
      const asParent = await read("/api/family/learners/:learnerId/calendar", parentId);
      assert.ok(asParent.body.some((e: any) => e.id === created.body.id), "the parent sees their event");
      const asCaregiver = await read("/api/family/learners/:learnerId/calendar", granted.full);
      assert.equal(asCaregiver.status, 200);
      assert.ok(!asCaregiver.body.some((e: any) => e.id === created.body.id), "the caregiver never sees the parent's events");
    });

    await t.test("reads that stay parent-only refuse even a full-support grant", async () => {
      const failures: string[] = [];
      for (const route of KEPT_PARENT_ONLY) {
        assert.ok(routes.has(route), `${route} must be registered`);
        const { status, body } = await read(route, granted.full);
        if (status !== 403 || body?.code !== "parent_owner_required") failures.push(`${route}: ${status} ${JSON.stringify(body).slice(0, 120)}`);
      }
      assert.deepEqual(failures, [], failures.join("\n"));
    });

    await t.test("writes stay parent-only: a full-support caregiver is refused", async () => {
      const writes: [string, string, unknown][] = [
        ["PUT", `/api/family/learner-settings/${learnerId}`, { learningGoals: { dailyGoalMinutes: 5 } }],
        ["POST", `/api/family/interests/${learnerId}`, { slug: "trains" }],
        ["DELETE", `/api/family/interests/${learnerId}/${randomUUID()}`, undefined],
        ["POST", `/api/family/whats-working/${learnerId}`, {}],
        ["POST", `/api/family/transition/${learnerId}`, { vocationalInterests: ["x"] }],
        ["POST", `/api/family/language-profile/${learnerId}`, { primaryLanguage: "en" }],
        ["PATCH", `/api/family/learners/${learnerId}/language`, { instructionalLocale: "en" }],
        ["POST", `/api/family/language-profile/${learnerId}/coughdrop-sync`, {}],
        ["PATCH", `/api/family/learners/${learnerId}/assessment/diagnoses`, { list: ["adhd"] }],
        ["POST", `/api/family/speech-buddy/consent/${learnerId}`, { ageBand: "6-9" }],
        ["POST", `/api/family/learners/${learnerId}/reports/request`, { type: "custom" }],
        ["POST", `/api/access/learner/${learnerId}/invite/caregiver`, { email: "x@t.test" }],
        ["POST", `/api/access/grants/${grantIds.full}/revoke`, {}],
      ];
      const failures: string[] = [];
      for (const [method, url, payload] of writes) {
        const { status, body } = await call(method, url, granted.full, payload);
        if (status !== 403) failures.push(`${method} ${url}: ${status} ${JSON.stringify(body).slice(0, 120)}`);
      }
      assert.deepEqual(failures, [], failures.join("\n"));
      // Nothing the caregiver attempted landed.
      const { eq } = await import("drizzle-orm");
      const [settings] = await db.select().from(dbm.learnerSettings).where(eq(dbm.learnerSettings.learnerId, learnerId));
      assert.ok(!settings || (settings.learningGoals as any)?.dailyGoalMinutes !== 5, "settings unchanged");
    });
  } finally {
    await app.close();
    await teardown();
  }
});
