/**
 * P4 (D01) — the internal representation constraint engine:
 *
 *   - service-only surface: a human bearer token is refused 403;
 *   - probe reports availability per kind from the SAME interest engine the
 *     planner uses (authored sources decide plain/another; the theme pick
 *     decides nature_example, with stop controls surfacing as theme_stopped);
 *   - generate is deterministic reviewed content: plain = the authored
 *     simplePrompt, another = the authored anotherWay (ask preserved on a
 *     non-teach step), nature = a fixed framing over REGISTERED theme nouns;
 *   - a THEMED delivery records learner_theme_uses (fatigue window, B10).
 *
 * Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

async function bootstrap() {
  const { createDb, closeDb, tenants, users, learners, learnerInterestSignals, learnerInterestControls } =
    await import("@aivo/db");
  const { registerInternalRepresentationRoutes } = await import("../src/routes/internalRepresentations.js");
  const db = createDb(process.env.DATABASE_URL!);
  const suffix = crypto.randomBytes(4).toString("hex");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `p4-gen-${suffix}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "P4 Parent", email: `p4-p-${suffix}@test.local`, role: "PARENT" } as any)
    .returning();
  const seedLearner = async (name: string) => {
    const [child] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name, email: `p4-${name}-${suffix}@test.local`, role: "LEARNER" } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name, gradeLevel: "3" } as any)
      .returning();
    return learner.id as string;
  };
  const themed = await seedLearner("themed");
  const stopped = await seedLearner("stopped");
  const fresh = new Date();
  await db.insert(learnerInterestSignals).values([
    { tenantId: tenant.id, learnerId: themed, slug: "dinosaurs", source: "caregiver_intake", polarity: 1, confidence: 1, observedAt: fresh },
    { tenantId: tenant.id, learnerId: stopped, slug: "dinosaurs", source: "caregiver_intake", polarity: 1, confidence: 1, observedAt: fresh },
  ] as any);
  await db
    .insert(learnerInterestControls)
    .values({ tenantId: tenant.id, learnerId: stopped, slug: "dinosaurs", state: "stopped" } as any);

  const appFor = async (auth: Record<string, unknown>) => {
    const app = Fastify({ logger: false });
    app.addHook("onRequest", async (req) => {
      (req as any).auth = auth;
    });
    registerInternalRepresentationRoutes(app, db);
    await app.ready();
    return app;
  };
  return { db, closeDb, tenant, themed, stopped, appFor };
}

const SOURCES = {
  prompt: "Which fraction is bigger, 3/4 or 2/3?",
  simplePrompt: "Which is bigger: 3/4 or 2/3?",
  anotherWay: "Think of two same-size pizzas cut into different slices.",
  readAloud: null,
  stepKind: "quiz",
  visual: null,
};

test("P4: generation is service-only, constraint-checked and deterministic from reviewed sources", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const service = await ctx.appFor({ sub: "service", role: "service", tenantId: ctx.tenant.id, serviceName: "learning-svc" });
  const human = await ctx.appFor({ sub: crypto.randomUUID(), role: "PARENT", tenantId: ctx.tenant.id });
  const post = (app: any, payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: "/api/internal/tutor/representations/generate", payload });
  const base = (learnerId: string, extra: Record<string, unknown> = {}) => ({
    tenantId: ctx.tenant.id,
    learnerId,
    tutorSlug: "nova",
    gradeBand: "3",
    sources: SOURCES,
    seed: "fixed-seed",
    ...extra,
  });

  try {
    // Service-only.
    const refused = await post(human, base(ctx.themed, { mode: "probe" }));
    assert.equal(refused.statusCode, 403, refused.body);
    assert.equal(refused.json().code, "internal_only");

    // Probe: authored sources decide plain/another; the interest engine
    // decides nature. Stop controls surface honestly.
    const probe = await post(service, base(ctx.themed, { mode: "probe" }));
    assert.equal(probe.statusCode, 200, probe.body);
    const offers = Object.fromEntries(probe.json().offers.map((o: any) => [o.kind, o]));
    assert.equal(offers.nature_example.available, true, JSON.stringify(offers));
    assert.equal(offers.plain_example.available, true);
    assert.equal(offers.another_example.available, true);

    const probeStopped = await post(service, base(ctx.stopped, { mode: "probe" }));
    const stoppedOffers = Object.fromEntries(probeStopped.json().offers.map((o: any) => [o.kind, o]));
    assert.equal(stoppedOffers.nature_example.available, false);
    assert.equal(stoppedOffers.nature_example.unavailableReason, "theme_stopped");

    const probeNoSources = await post(
      service,
      base(ctx.themed, { mode: "probe", sources: { ...SOURCES, simplePrompt: null, anotherWay: null } }),
    );
    const bare = Object.fromEntries(probeNoSources.json().offers.map((o: any) => [o.kind, o]));
    assert.equal(bare.plain_example.available, false);
    assert.equal(bare.plain_example.unavailableReason, "not_supported_for_step");
    assert.equal(bare.another_example.unavailableReason, "not_supported_for_step");

    // plain = the authored simple wording, verbatim.
    const plain = await post(service, base(ctx.themed, { kind: "plain_example" }));
    assert.equal(plain.statusCode, 200, plain.body);
    assert.equal(plain.json().ok, true);
    assert.equal(plain.json().presentation.prompt, SOURCES.simplePrompt);
    assert.equal(plain.json().presentation.themeSlug, null);

    // another = the authored alternate; on an ASKING step the ask survives.
    const another = await post(service, base(ctx.themed, { kind: "another_example" }));
    assert.equal(another.json().ok, true);
    assert.ok(another.json().presentation.prompt.startsWith(SOURCES.anotherWay));
    assert.ok(another.json().presentation.prompt.includes(SOURCES.prompt), "the ask survives on a quiz step");

    // nature = fixed framing over REGISTERED nouns + authored base, themed
    // scene visual, and a learner_theme_uses delivery record.
    const { learnerThemeUses } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const before = await ctx.db.select().from(learnerThemeUses).where(eq(learnerThemeUses.learnerId, ctx.themed));
    const nature = await post(service, base(ctx.themed, { kind: "nature_example" }));
    assert.equal(nature.json().ok, true, nature.body);
    assert.equal(nature.json().presentation.themeSlug, "dinosaurs");
    assert.match(nature.json().presentation.prompt, /^Picture .+ while you work on this\./);
    assert.ok(nature.json().presentation.prompt.includes(SOURCES.prompt), "the authored ask survives");
    assert.equal((nature.json().presentation.visual as any).type, "scene");
    const after = await ctx.db.select().from(learnerThemeUses).where(eq(learnerThemeUses.learnerId, ctx.themed));
    assert.equal(after.length, before.length + 1, "the themed delivery is recorded for fatigue");
    assert.equal(after[after.length - 1].slug, "dinosaurs");

    // Deterministic: the same seed produces the same prompt.
    const natureAgain = await post(service, base(ctx.themed, { kind: "nature_example" }));
    assert.equal(natureAgain.json().presentation.prompt, nature.json().presentation.prompt);

    // A stopped theme refuses with alternatives, never a silent fallback.
    const stoppedGen = await post(service, base(ctx.stopped, { kind: "nature_example" }));
    assert.equal(stoppedGen.json().ok, false);
    assert.equal(stoppedGen.json().code, "content_unavailable");
    assert.equal(stoppedGen.json().offersReason, "theme_stopped");
    assert.ok(stoppedGen.json().alternatives.includes("plain_example"));
  } finally {
    await service.close();
    await human.close();
    await ctx.closeDb(ctx.db);
  }
});
