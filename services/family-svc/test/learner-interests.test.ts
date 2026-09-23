/**
 * Learner-facing interest controls (design handoff D3).
 *
 * Two halves:
 *   1. Authorization + read shaping against a stubbed drizzle chain
 *      (rewards.test.ts pattern), so the learner-self gate and the
 *      users.id-vs-learners.id resolution run without a database. This is the
 *      trap run #176 hit: a LEARNER token's `sub` is the learner's users.id,
 *      and every relationship table keys on learners.id.
 *   2. The four actions end to end against Postgres (skipped without
 *      DATABASE_URL), including the avoid signal that makes "stop" survive
 *      re-scoring.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

// ---------------------------------------------------------------------------
// 1. Stubbed-chain half (always runs)
// ---------------------------------------------------------------------------

const LEARNER_USER_ID = "11111111-1111-4111-8111-111111111111";
const LEARNER_ROW_ID = "22222222-2222-4222-8222-222222222222";

interface StubState {
  /** learners lookups, answered in call order: by id, then by user_id. */
  learnersByCall: Array<Array<Record<string, unknown>>>;
  signals: Array<Record<string, unknown>>;
  controls: Array<Record<string, unknown>>;
}

function fakeDb(state: StubState) {
  let learnersCall = 0;
  return {
    select() {
      return {
        from(table: unknown) {
          const name = String(
            (table as Record<symbol, unknown>)?.[Symbol.for("drizzle:Name")] ?? "",
          );
          let rows: Array<Record<string, unknown>>;
          if (name === "learners") {
            rows = state.learnersByCall[learnersCall] ?? [];
            learnersCall += 1;
          } else if (name === "learner_interest_signals") {
            rows = state.signals;
          } else if (name === "learner_interest_controls") {
            rows = state.controls;
          } else {
            rows = [];
          }
          const chain = {
            where: () => chain,
            orderBy: () => chain,
            limit: async () => rows,
            then: (resolve: (value: unknown[]) => void) => resolve(rows),
          };
          return chain;
        },
      };
    },
  };
}

async function buildStubApp(db: unknown) {
  const Fastify = (await import("fastify")).default;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { registerLearnerInterestRoutes } = await import("../src/routes/learner-interests.js");
  const app = Fastify({ logger: false });
  (app as unknown as { db: unknown }).db = db;
  await registerLearnerInterestRoutes(app as never);
  await app.ready();
  return app;
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "5m");
}

function signal(slug: string, overrides: Record<string, unknown> = {}) {
  return {
    slug,
    source: "caregiver_intake",
    polarity: 1,
    confidence: 1,
    observedAt: new Date("2026-08-01T00:00:00.000Z"),
    ...overrides,
  };
}

test("learner interests: 401 without a token", async () => {
  const app = await buildStubApp(fakeDb({ learnersByCall: [], signals: [], controls: [] }));
  try {
    const res = await app.inject({ method: "GET", url: "/api/family/learner/interests" });
    assert.equal(res.statusCode, 401);
  } finally {
    await app.close();
  }
});

test("learner interests: a parent token is refused on the learner surface", async () => {
  const app = await buildStubApp(fakeDb({ learnersByCall: [], signals: [], controls: [] }));
  try {
    const token = await tokenFor({
      sub: "33333333-3333-4333-8333-333333333333",
      role: "PARENT",
      tenantId: "tenant-demo",
    });
    for (const call of [
      { method: "GET" as const, url: "/api/family/learner/interests" },
      {
        method: "POST" as const,
        url: "/api/family/learner/interests/dinosaurs/action",
        payload: { action: "stop" },
      },
    ]) {
      const res = await app.inject({ ...call, headers: { authorization: `Bearer ${token}` } });
      assert.equal(res.statusCode, 403, res.payload);
    }
  } finally {
    await app.close();
  }
});

test("learner interests: a LEARNER token whose sub is the users.id resolves to the learners row", async () => {
  const app = await buildStubApp(
    fakeDb({
      // First lookup (sub AS learners.id) misses, second (sub as users.id) hits.
      learnersByCall: [[], [{ id: LEARNER_ROW_ID }]],
      signals: [signal("dinosaurs")],
      controls: [],
    }),
  );
  try {
    const token = await tokenFor({
      sub: LEARNER_USER_ID,
      role: "LEARNER",
      tenantId: "tenant-demo",
    });
    const res = await app.inject({
      method: "GET",
      url: "/api/family/learner/interests",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.payload);
    const body = res.json() as {
      learnerId: string;
      interests: Array<{ slug: string; state: string; active: boolean; pausedUntil: string | null; reasonCode: string | null }>;
      scored: Array<{ slug: string; reasonCode: string }>;
      topTheme: { slug: string; label: string; reasonCode: string | null } | null;
    };
    // The payload is scoped to the learners-ROW id, never to the token sub.
    assert.equal(body.learnerId, LEARNER_ROW_ID);
    assert.notEqual(body.learnerId, LEARNER_USER_ID);
    assert.deepEqual(body.interests, [
      {
        slug: "dinosaurs",
        state: "active",
        pausedUntil: null,
        active: true,
        reasonCode: "caregiver_pick",
      },
    ]);
    assert.equal(body.scored[0]!.reasonCode, "caregiver_pick");
    // The whole theme object survives serialization, label included.
    assert.deepEqual(body.topTheme, {
      slug: "dinosaurs",
      label: "Dinosaurs",
      reasonCode: "caregiver_pick",
    });
  } finally {
    await app.close();
  }
});

test("learner interests: a LEARNER token that resolves to no learner row is refused", async () => {
  const app = await buildStubApp(
    fakeDb({ learnersByCall: [[], []], signals: [], controls: [] }),
  );
  try {
    const token = await tokenFor({
      sub: LEARNER_USER_ID,
      role: "LEARNER",
      tenantId: "tenant-demo",
    });
    const res = await app.inject({
      method: "GET",
      url: "/api/family/learner/interests",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 403);
  } finally {
    await app.close();
  }
});

test("learner interests: stopped and paused slugs leave the ranking, an expired pause returns", async () => {
  const { buildLearnerInterestsPayload } = await import("../src/routes/learner-interests.js");
  const now = new Date("2026-08-20T12:00:00.000Z");
  const db = fakeDb({
    learnersByCall: [],
    signals: [
      signal("dinosaurs", { confidence: 1 }),
      signal("trains", { confidence: 0.9 }),
      signal("space", { confidence: 0.8 }),
      signal("ocean", { confidence: 0.7 }),
    ],
    controls: [
      { slug: "dinosaurs", state: "stopped", pausedUntil: null },
      { slug: "trains", state: "paused", pausedUntil: new Date("2026-08-21T00:00:00.000Z") },
      // The pause window has already passed: this one is live again.
      { slug: "space", state: "paused", pausedUntil: new Date("2026-08-19T00:00:00.000Z") },
    ],
  });

  const payload = await buildLearnerInterestsPayload(db, LEARNER_ROW_ID, now);
  const bySlug = new Map(payload.interests.map((i) => [i.slug, i]));

  assert.equal(bySlug.get("dinosaurs")!.state, "stopped");
  assert.equal(bySlug.get("dinosaurs")!.active, false);
  assert.equal(bySlug.get("trains")!.state, "paused");
  assert.equal(bySlug.get("trains")!.pausedUntil, "2026-08-21T00:00:00.000Z");
  assert.equal(bySlug.get("trains")!.active, false);
  // Expired pause: active again, and no stale pausedUntil reported.
  assert.equal(bySlug.get("space")!.state, "active");
  assert.equal(bySlug.get("space")!.pausedUntil, null);
  assert.equal(bySlug.get("space")!.active, true);
  assert.equal(bySlug.get("ocean")!.active, true);

  // The ranked list the client themes from carries neither the stopped nor
  // the live-paused slug.
  const scoredSlugs = payload.scored.map((s) => s.slug);
  assert.ok(!scoredSlugs.includes("dinosaurs"));
  assert.ok(!scoredSlugs.includes("trains"));
  assert.ok(scoredSlugs.includes("space"));
  // The top-scoring interest is stopped, so it can never be the theme.
  assert.ok(payload.topTheme);
  assert.notEqual(payload.topTheme!.slug, "dinosaurs");
  assert.notEqual(payload.topTheme!.slug, "trains");
  assert.equal(payload.topTheme!.reasonCode, "caregiver_pick");
});

test("learner interests: an adult-recorded avoid signal reads as stopped with no control row", async () => {
  const { buildLearnerInterestsPayload } = await import("../src/routes/learner-interests.js");
  const db = fakeDb({
    learnersByCall: [],
    signals: [signal("ocean", { polarity: -1, source: "iep_signal" }), signal("space")],
    controls: [],
  });
  const payload = await buildLearnerInterestsPayload(db, LEARNER_ROW_ID, new Date("2026-08-20T12:00:00.000Z"));
  const ocean = payload.interests.find((i) => i.slug === "ocean")!;
  assert.equal(ocean.state, "stopped");
  assert.equal(ocean.active, false);
  assert.equal(ocean.reasonCode, "iep_signal");
  assert.equal(payload.topTheme!.slug, "space");
});

// ---------------------------------------------------------------------------
// 2. Action lifecycle against Postgres
// ---------------------------------------------------------------------------

async function bootstrapDb() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerLearnerInterestRoutes } = await import("../src/routes/learner-interests.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerInterestRoutes(app);
  await app.ready();
  return { app, db };
}

test(
  "learner interests: use / not_today / swap / stop apply, re-rank and persist honestly",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrapDb();
    const { and, eq } = await import("drizzle-orm");
    const { tenants, users, learners, learnerInterestSignals, learnerInterestControls } =
      await import("@aivo/db");
    const stamp = Date.now();

    const [t] = await db
      .insert(tenants)
      .values({ name: `li-${stamp}`, type: "B2B_DISTRICT" } as any)
      .returning();
    const [parent] = await db
      .insert(users)
      .values({ tenantId: t.id, name: "P", role: "PARENT", email: `li-p-${stamp}@test.local` } as any)
      .returning();
    const [learnerUser] = await db
      .insert(users)
      .values({ tenantId: t.id, name: "Kid", role: "LEARNER" } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Kid" } as any)
      .returning();

    const seed = async (slug: string, confidence: number, source = "caregiver_intake") =>
      db.insert(learnerInterestSignals).values({
        tenantId: t.id,
        learnerId: learner.id,
        slug,
        source,
        polarity: 1,
        confidence,
        observedAt: new Date(),
      } as any);
    await seed("dinosaurs", 1);
    await seed("trains", 0.9);
    await seed("space", 0.8);

    try {
      // The token carries the learner's USERS id, exactly like pin-login.
      const auth = {
        authorization: `Bearer ${await tokenFor({ sub: learnerUser.id, role: "LEARNER", tenantId: t.id })}`,
      };
      const act = (slug: string, action: string) =>
        app.inject({
          method: "POST",
          url: `/api/family/learner/interests/${slug}/action`,
          headers: auth,
          payload: { action },
        });

      const initial = await app.inject({
        method: "GET",
        url: "/api/family/learner/interests",
        headers: auth,
      });
      assert.equal(initial.statusCode, 200, initial.payload);
      assert.equal(initial.json().learnerId, learner.id);
      assert.equal(initial.json().topTheme.slug, "dinosaurs");

      // not_today: paused with a real server-set window, and NO avoid signal.
      const notToday = await act("dinosaurs", "not_today");
      assert.equal(notToday.statusCode, 200, notToday.payload);
      const afterPause = notToday.json();
      const paused = afterPause.interests.find((i: any) => i.slug === "dinosaurs");
      assert.equal(paused.state, "paused");
      assert.equal(paused.active, false);
      assert.ok(Date.parse(paused.pausedUntil) > Date.now());
      // Re-ranked in the SAME response: the next candidate is now the theme.
      assert.equal(afterPause.topTheme.slug, "trains");
      const pauseSignals = await db
        .select()
        .from(learnerInterestSignals)
        .where(
          and(
            eq(learnerInterestSignals.learnerId, learner.id),
            eq(learnerInterestSignals.slug, "dinosaurs"),
          ),
        );
      assert.equal(
        pauseSignals.filter((s: any) => s.polarity === -1).length,
        0,
        "a pause is never a negative signal",
      );

      // swap: pauses the current theme so the next candidate surfaces.
      const swapped = await act("trains", "swap");
      assert.equal(swapped.statusCode, 200, swapped.payload);
      assert.equal(swapped.json().topTheme.slug, "space");
      assert.equal(
        swapped.json().interests.find((i: any) => i.slug === "trains").state,
        "paused",
      );

      // stop: state stopped AND a polarity -1 self_report signal.
      const stopped = await act("space", "stop");
      assert.equal(stopped.statusCode, 200, stopped.payload);
      const afterStop = stopped.json();
      assert.equal(afterStop.interests.find((i: any) => i.slug === "space").state, "stopped");
      assert.equal(afterStop.topTheme, null, "every candidate is out of rotation");
      assert.ok(!afterStop.scored.some((s: any) => s.slug === "space"));
      const avoid = await db
        .select()
        .from(learnerInterestSignals)
        .where(
          and(
            eq(learnerInterestSignals.learnerId, learner.id),
            eq(learnerInterestSignals.slug, "space"),
            eq(learnerInterestSignals.polarity, -1),
          ),
        );
      assert.equal(avoid.length, 1);
      assert.equal(avoid[0].source, "self_report");

      // A later positive engagement signal must NOT quietly relist a stop.
      await seed("space", 1, "engagement");
      const relisted = await app.inject({
        method: "GET",
        url: "/api/family/learner/interests",
        headers: auth,
      });
      assert.equal(
        relisted.json().interests.find((i: any) => i.slug === "space").active,
        false,
        "stop is silent-relist-proof",
      );

      // use: the learner undoes their OWN stop.
      const resumed = await act("space", "use");
      assert.equal(resumed.statusCode, 200, resumed.payload);
      const spaceAfterUse = resumed.json().interests.find((i: any) => i.slug === "space");
      assert.equal(spaceAfterUse.state, "active");
      assert.equal(spaceAfterUse.active, true);
      const clearedAvoid = await db
        .select()
        .from(learnerInterestSignals)
        .where(
          and(
            eq(learnerInterestSignals.learnerId, learner.id),
            eq(learnerInterestSignals.slug, "space"),
            eq(learnerInterestSignals.polarity, -1),
          ),
        );
      assert.equal(clearedAvoid.length, 0);

      // An adult-recorded avoid is NOT undoable by the learner.
      await db.insert(learnerInterestSignals).values({
        tenantId: t.id,
        learnerId: learner.id,
        slug: "trains",
        source: "caregiver_intake",
        polarity: -1,
        confidence: 1,
        observedAt: new Date(),
      } as any);
      const tryUnblock = await act("trains", "use");
      assert.equal(tryUnblock.statusCode, 200, tryUnblock.payload);
      assert.equal(
        tryUnblock.json().interests.find((i: any) => i.slug === "trains").active,
        false,
        "a learner cannot clear an adult's avoid signal",
      );
      const adultAvoid = await db
        .select()
        .from(learnerInterestSignals)
        .where(
          and(
            eq(learnerInterestSignals.learnerId, learner.id),
            eq(learnerInterestSignals.slug, "trains"),
            eq(learnerInterestSignals.polarity, -1),
          ),
        );
      assert.equal(adultAvoid.length, 1);

      // One control row per (learner, slug): actions upsert, never append.
      const controls = await db
        .select()
        .from(learnerInterestControls)
        .where(eq(learnerInterestControls.learnerId, learner.id));
      assert.equal(controls.length, 3);

      // A bad action or slug is refused before anything is written.
      const badAction = await act("dinosaurs", "delete_everything");
      assert.equal(badAction.statusCode, 400);
      const badSlug = await app.inject({
        method: "POST",
        url: "/api/family/learner/interests/NOT%20A%20SLUG/action",
        headers: auth,
        payload: { action: "stop" },
      });
      assert.equal(badSlug.statusCode, 400);
    } finally {
      await app.close();
    }
  },
);
