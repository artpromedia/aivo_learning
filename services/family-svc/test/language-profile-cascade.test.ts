/**
 * The family language cascade — preview, apply, undo.
 *
 * These tests replace an earlier suite that characterized the cascade as an opt-OUT: it wrote
 * every learner in the family unconditionally unless the caller enumerated `exceptLearnerIds`.
 * That contract could not keep the promise the UI makes ("a choice you made for one child is
 * never overwritten"), because protecting a child required the CALLER to already know which
 * children carried an override. Preservation is now a property of stored state — an axis is
 * written only where the stored value is null — so it holds whether or not the client asks
 * for it, and the tests below assert that rather than the opt-out list.
 *
 * Skips when DATABASE_URL is unset, matching the other family-svc integration suites.
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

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

/**
 * Three learners for one parent, one for another family.
 *
 * `locked` gets an explicit instructional language BEFORE the cascade runs — that is what
 * "this child has their own language" means in storage, and it is what the cascade must
 * refuse to overwrite. The other two have no profile row at all, which is the ordinary
 * starting state and the one the first cascade is allowed to fill.
 */
async function seed(db: any) {
  const { tenants, users, learners, languageProfiles } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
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

  const mkLearner = async (parentId: string, name: string) => {
    const userId = await mkUser("LEARNER", name);
    const [l] = await db
      .insert(learners)
      .values({ tenantId: t.id, userId, parentId, name } as any)
      .returning();
    return l.id as string;
  };
  const a = await mkLearner(parentSub, "lpc-a");
  const b = await mkLearner(parentSub, "lpc-b");
  const locked = await mkLearner(parentSub, "lpc-locked");
  const other = await mkLearner(otherParent, "lpc-other-family");

  await db.insert(languageProfiles).values({
    learnerId: locked,
    primaryLanguage: "en",
    preferredInstructionLanguage: "en",
    followFamilyDefault: false,
  } as any);

  return { tenantId: t.id, parentSub, otherParent, a, b, locked, other };
}

const token = (signJWT: any, sub: string, tenantId: string) =>
  signJWT({ sub, tenantId, role: "PARENT" });

const bearer = (tok: string) => ({ authorization: `Bearer ${tok}` });
const idem = () => `idem-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;

const axisOf = async (db: any, learnerId: string) => {
  const { languageProfiles } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db
    .select()
    .from(languageProfiles)
    .where(eq(languageProfiles.learnerId, learnerId));
  return row ?? null;
};

/* -------------------------------------------------------------------------- */

test("cascade — 401 without a bearer", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    for (const url of [
      "/api/family/language-profile/cascade",
      "/api/family/language-profile/cascade/preview",
    ]) {
      const res = await app.inject({ method: "POST", url, payload: { locale: "de" } });
      assert.equal(res.statusCode, 401);
    }
  } finally {
    await teardown(app, db);
  }
});

test("cascade — an unsupported locale is refused with a stable code", { skip: SKIP }, async () => {
  const { app, db, signJWT } = await bootstrap();
  try {
    const fx = await seed(db);
    const tok = await token(signJWT, fx.parentSub, fx.tenantId);
    const res = await app.inject({
      method: "POST",
      url: "/api/family/language-profile/cascade",
      headers: bearer(tok),
      payload: { locale: "klingon", idempotencyKey: idem() },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().code, "LOCALE_UNSUPPORTED");
  } finally {
    await teardown(app, db);
  }
});

test(
  "cascade — a free-text language name is refused, not stored raw",
  { skip: SKIP },
  async () => {
    // The old contract accepted "German" and wrote it verbatim into a varchar(50), which is
    // how a column that is supposed to hold BCP-47 came to hold prose.
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);
      const res = await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade",
        headers: bearer(tok),
        payload: { locale: "German", idempotencyKey: idem() },
      });
      assert.equal(res.statusCode, 400);
      assert.equal(res.json().code, "LOCALE_UNSUPPORTED");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "preview says exactly what apply will do, scope for scope",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);

      const preview = await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade/preview",
        headers: bearer(tok),
        payload: { locale: "es" },
      });
      assert.equal(preview.statusCode, 200);
      const p = preview.json();
      assert.equal(p.counts.willChange, 2, "two learners inherit every requested scope");
      // The locked learner chose their own LESSON language but has never had a read-aloud or
      // curriculum language set, so a cascade moves those two and leaves lessons alone. That
      // is a third outcome, and the review screen has to be able to say it.
      assert.equal(p.counts.partiallyPreserved, 1);
      assert.equal(p.counts.preserved, 0);

      const partial = p.learners.find((l: any) => l.outcome === "partially_preserved");
      assert.equal(partial.learnerId, fx.locked);
      assert.deepEqual(partial.preservedScopes, ["instructional"]);
      assert.deepEqual(partial.changingScopes, ["communication", "curriculum"]);
      // The row renders the value being kept, not just the word "preserved".
      assert.equal(partial.preservedValues.instructional, "en");

      // A preview is read-only: nothing has been written yet.
      assert.equal(await axisOf(db, fx.a), null);

      const apply = await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade",
        headers: bearer(tok),
        payload: { locale: "es", idempotencyKey: idem() },
      });
      assert.equal(apply.statusCode, 200);
      const r = apply.json();
      assert.equal(r.counts.updated, 3, "three learners had at least one scope written");
      assert.equal(r.counts.failed, 0);

      // Preview and apply agree, learner for learner and scope for scope — the property the
      // shared planner buys. A second implementation would drift here first.
      const byId = new Map(p.learners.map((l: any) => [l.learnerId, l]));
      for (const learner of r.learners) {
        const planned = byId.get(learner.learnerId);
        assert.deepEqual(learner.appliedScopes, planned.changingScopes, learner.learnerId);
        assert.deepEqual(learner.preservedScopes, planned.preservedScopes, learner.learnerId);
      }
      // The partially-preserved learner carries its own code so the receipt can say which
      // half moved rather than a flat "updated".
      const partialRow = r.learners.find((l: any) => l.learnerId === fx.locked);
      assert.equal(partialRow.code, "CASCADE_UPDATED_PARTIALLY_PRESERVED");

      assert.equal((await axisOf(db, fx.a)).preferredInstructionLanguage, "es");
      assert.equal((await axisOf(db, fx.b)).preferredInstructionLanguage, "es");

      // The locked learner is byte-for-byte untouched.
      const lockedRow = await axisOf(db, fx.locked);
      assert.equal(lockedRow.preferredInstructionLanguage, "en");
      assert.equal(lockedRow.followFamilyDefault, false);

      // Another family is never in scope.
      assert.equal(await axisOf(db, fx.other), null);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "an inheriting axis is stored as NULL, so preservation survives the family choosing the same language",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);

      // The locked learner's own choice is English. The family now also chooses English.
      // A cascade that decided preservation by comparing values would see "already English"
      // and quietly convert this child's deliberate choice into inheritance.
      await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade",
        headers: bearer(tok),
        payload: { locale: "en", idempotencyKey: idem() },
      });

      const lockedRow = await axisOf(db, fx.locked);
      assert.equal(lockedRow.followFamilyDefault, false, "their own choice is still their own");

      // The other two inherited, so they were written and now carry a value.
      assert.equal((await axisOf(db, fx.a)).preferredInstructionLanguage, "en");

      // And a later cascade to Spanish still preserves the locked learner.
      await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade",
        headers: bearer(tok),
        payload: { locale: "es", idempotencyKey: idem() },
      });
      assert.equal((await axisOf(db, fx.locked)).preferredInstructionLanguage, "en");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "overrideLearnerIds replaces exactly the named learner and nobody else",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);

      // Give learner B their own language too, so there are two preserved learners and only
      // one of them is overridden.
      await app.inject({
        method: "PATCH",
        url: `/api/family/learners/${fx.b}/language`,
        headers: bearer(tok),
        payload: { instructionalLocale: "fr" },
      });

      const res = await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade",
        headers: bearer(tok),
        payload: { locale: "es", overrideLearnerIds: [fx.b], idempotencyKey: idem() },
      });
      assert.equal(res.statusCode, 200);

      assert.equal((await axisOf(db, fx.b)).preferredInstructionLanguage, "es", "named → replaced");
      assert.equal(
        (await axisOf(db, fx.locked)).preferredInstructionLanguage,
        "en",
        "not named → untouched",
      );
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "a repeated idempotency key does not cascade twice",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);
      const key = idem();

      const first = await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade",
        headers: bearer(tok),
        payload: { locale: "es", idempotencyKey: key },
      });
      const second = await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade",
        headers: bearer(tok),
        payload: { locale: "es", idempotencyKey: key },
      });

      assert.equal(second.statusCode, 200);
      assert.equal(second.json().batchId, first.json().batchId, "replayed, not re-run");

      // The second pass must not have seen its own writes as overrides to preserve.
      assert.equal(second.json().counts.updated, first.json().counts.updated);

      const { languageCascadeBatches } = await import("@aivo/db");
      const { eq, sql } = await import("drizzle-orm");
      const [{ n }] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(languageCascadeBatches)
        .where(eq(languageCascadeBatches.guardianId, fx.parentSub));
      assert.equal(n, 1);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "undo restores every learner to the value the cascade replaced, including back to inherit",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);

      const applied = await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade",
        headers: bearer(tok),
        payload: { locale: "es", idempotencyKey: idem() },
      });
      const { batchId, undoToken } = applied.json();
      assert.ok(undoToken, "a fresh cascade returns a usable undo token");
      assert.equal((await axisOf(db, fx.a)).preferredInstructionLanguage, "es");

      const undone = await app.inject({
        method: "POST",
        url: `/api/family/language-profile/cascade/${batchId}/undo`,
        headers: bearer(tok),
        payload: { undoToken },
      });
      assert.equal(undone.statusCode, 200);

      // Learner A was INHERITING before the cascade, so undo must return them to inheriting —
      // null, not the cascaded value and not some default.
      const a = await axisOf(db, fx.a);
      assert.equal(a.preferredInstructionLanguage, null);
      assert.equal(a.followFamilyDefault, true);

      // A second undo of the same batch is refused.
      const again = await app.inject({
        method: "POST",
        url: `/api/family/language-profile/cascade/${batchId}/undo`,
        headers: bearer(tok),
        payload: { undoToken },
      });
      assert.equal(again.statusCode, 404);
      assert.equal(again.json().code, "CASCADE_ALREADY_UNDONE");
    } finally {
      await teardown(app, db);
    }
  },
);

test("undo with a wrong token is refused and changes nothing", { skip: SKIP }, async () => {
  const { app, db, signJWT } = await bootstrap();
  try {
    const fx = await seed(db);
    const tok = await token(signJWT, fx.parentSub, fx.tenantId);
    const applied = await app.inject({
      method: "POST",
      url: "/api/family/language-profile/cascade",
      headers: bearer(tok),
      payload: { locale: "es", idempotencyKey: idem() },
    });
    const { batchId } = applied.json();

    const res = await app.inject({
      method: "POST",
      url: `/api/family/language-profile/cascade/${batchId}/undo`,
      headers: bearer(tok),
      payload: { undoToken: "not-the-right-token-at-all" },
    });
    // Reports "not found" rather than "wrong token": confirming a batch id exists tells a
    // caller who is not the guardian something they should not learn.
    assert.equal(res.statusCode, 404);
    assert.equal(res.json().code, "CASCADE_BATCH_NOT_FOUND");
    assert.equal((await axisOf(db, fx.a)).preferredInstructionLanguage, "es");
  } finally {
    await teardown(app, db);
  }
});

test(
  "another guardian cannot undo a batch that is not theirs",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);
      const applied = await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade",
        headers: bearer(tok),
        payload: { locale: "es", idempotencyKey: idem() },
      });
      const { batchId, undoToken } = applied.json();

      const intruder = await token(signJWT, fx.otherParent, fx.tenantId);
      const res = await app.inject({
        method: "POST",
        url: `/api/family/language-profile/cascade/${batchId}/undo`,
        headers: bearer(intruder),
        payload: { undoToken },
      });
      assert.equal(res.statusCode, 404);
      assert.equal((await axisOf(db, fx.a)).preferredInstructionLanguage, "es");
    } finally {
      await teardown(app, db);
    }
  },
);

/* ------------------------------------------------------------- per-learner axes */

test(
  "a learner's instructional language is independent of their parent's interface language",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);

      // The parent cascades Spanish, then sets one child back to English lessons. Both
      // statements hold at once, indefinitely, with no reconciliation.
      await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade",
        headers: bearer(tok),
        payload: { locale: "es", idempotencyKey: idem() },
      });
      const patch = await app.inject({
        method: "PATCH",
        url: `/api/family/learners/${fx.a}/language`,
        headers: bearer(tok),
        payload: { instructionalLocale: "en" },
      });
      assert.equal(patch.statusCode, 200);

      const read = await app.inject({
        method: "GET",
        url: `/api/family/learners/${fx.a}/language`,
        headers: bearer(tok),
      });
      const body = read.json();
      assert.equal(body.own.instructionalLocale, "en");
      assert.equal(body.followFamilyDefault, false);
      const instructional = body.axes.find((a: any) => a.scope === "instructional");
      assert.equal(instructional.value, "en");
      assert.equal(instructional.state, "overridden");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "clearing an axis to null restores inheritance from the family default",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);
      await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade",
        headers: bearer(tok),
        payload: { locale: "es", idempotencyKey: idem() },
      });
      await app.inject({
        method: "PATCH",
        url: `/api/family/learners/${fx.a}/language`,
        headers: bearer(tok),
        payload: { instructionalLocale: "fr" },
      });

      const cleared = await app.inject({
        method: "PATCH",
        url: `/api/family/learners/${fx.a}/language`,
        headers: bearer(tok),
        payload: { instructionalLocale: null },
      });
      assert.equal(cleared.statusCode, 200);
      assert.equal(cleared.json().own.instructionalLocale, null);

      const read = await app.inject({
        method: "GET",
        url: `/api/family/learners/${fx.a}/language`,
        headers: bearer(tok),
      });
      const instructional = read.json().axes.find((a: any) => a.scope === "instructional");
      // Inherits the family default the cascade established, and SAYS it is inheriting.
      assert.equal(instructional.state, "inherited");
      assert.equal(instructional.inheritedFrom, "family");
      assert.equal(instructional.value, "es");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "followFamilyDefault:true clears every axis, and cannot be sent with axis values",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);

      await app.inject({
        method: "PATCH",
        url: `/api/family/learners/${fx.a}/language`,
        headers: bearer(tok),
        payload: { instructionalLocale: "fr", curriculumLocale: "fr" },
      });

      // The two statements contradict each other about the same columns; accepting both
      // would make the stored result depend on write order.
      const conflicting = await app.inject({
        method: "PATCH",
        url: `/api/family/learners/${fx.a}/language`,
        headers: bearer(tok),
        payload: { followFamilyDefault: true, instructionalLocale: "de" },
      });
      assert.equal(conflicting.statusCode, 400);

      const follow = await app.inject({
        method: "PATCH",
        url: `/api/family/learners/${fx.a}/language`,
        headers: bearer(tok),
        payload: { followFamilyDefault: true },
      });
      assert.equal(follow.statusCode, 200);
      assert.deepEqual(follow.json().own, {
        instructionalLocale: null,
        communicationLocale: null,
        assessmentLocale: null,
        curriculumLocale: null,
      });
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "an uncertified locale cannot be set as a learner's assessment language",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);
      const res = await app.inject({
        method: "PATCH",
        url: `/api/family/learners/${fx.a}/language`,
        headers: bearer(tok),
        payload: { assessmentLocale: "es" },
      });
      // A scored benchmark in an unreviewed translation measures the translation, not the
      // learner. Refused with its own code so the UI can explain which scope is blocked.
      assert.equal(res.statusCode, 409);
      assert.equal(res.json().code, "LOCALE_NOT_CERTIFIED_FOR_SCOPE");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "a cascade never touches the assessment axis",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);
      await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade",
        headers: bearer(tok),
        payload: { locale: "es", idempotencyKey: idem() },
      });
      // Instruction moved; the language a child is MEASURED in did not.
      const row = await axisOf(db, fx.a);
      assert.equal(row.preferredInstructionLanguage, "es");
      assert.equal(row.assessmentLanguage, null);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "a parent cannot read or write a learner outside their family",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);
      for (const [method, payload] of [
        ["GET", undefined],
        ["PATCH", { instructionalLocale: "es" }],
      ] as const) {
        const res = await app.inject({
          method,
          url: `/api/family/learners/${fx.other}/language`,
          headers: bearer(tok),
          ...(payload ? { payload } : {}),
        });
        assert.equal(res.statusCode, 403, `${method} must be refused`);
      }
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "the clinical language profile is preserved through an axis write",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);

      // A pathologist's profile: dominance, processing speed, code-switching.
      await app.inject({
        method: "POST",
        url: `/api/family/language-profile/${fx.a}`,
        headers: bearer(tok),
        payload: {
          primaryLanguage: "es",
          secondaryLanguages: ["en"],
          dominanceByDomain: { academic: "en", social: "es" },
          processingSpeed: { es: 1.0, en: 0.8 },
          codeSwitchingFrequency: 0.35,
        },
      });

      // Setting the lesson language is not a clinical assessment and must not overwrite one.
      await app.inject({
        method: "PATCH",
        url: `/api/family/learners/${fx.a}/language`,
        headers: bearer(tok),
        payload: { instructionalLocale: "en" },
      });

      const row = await axisOf(db, fx.a);
      assert.equal(row.primaryLanguage, "es");
      assert.deepEqual(row.secondaryLanguages, ["en"]);
      assert.deepEqual(row.dominanceByDomain, { academic: "en", social: "es" });
      assert.deepEqual(row.processingSpeed, { es: 1.0, en: 0.8 });
      assert.ok(Math.abs(row.codeSwitchingFrequency - 0.35) < 1e-6);
      assert.equal(row.preferredInstructionLanguage, "en");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "cascade — a caller who guards no learners is refused, on preview and on apply",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const { tenants, users } = await import("@aivo/db");

      // Non-guardian roles in the SAME tenant: a teacher, a therapist, and a district admin.
      // None guards a learner, so none may preview or apply a family cascade — the refusal
      // is the enforcement; the hidden UI (capabilities.canManageFamilyLanguage=false) is
      // only a courtesy.
      const stampv = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
      for (const role of ["TEACHER", "THERAPIST", "DISTRICT_ADMIN"]) {
        const [u] = await db
          .insert(users)
          .values({
            tenantId: fx.tenantId,
            name: `lpc-${role.toLowerCase()}`,
            role,
            email: `lpc-${role.toLowerCase()}-${stampv}@test.local`,
          } as any)
          .returning();
        const tok = await signJWT({ sub: u.id, tenantId: fx.tenantId, role });
        for (const [url, payload] of [
          ["/api/family/language-profile/cascade/preview", { locale: "es" }],
          [
            "/api/family/language-profile/cascade",
            { locale: "es", idempotencyKey: idem() },
          ],
        ] as const) {
          const res = await app.inject({
            method: "POST",
            url,
            headers: bearer(tok),
            payload,
          });
          assert.equal(res.statusCode, 403, `${role} ${url} must be refused`);
          assert.equal(res.json().code, "LANGUAGE_PREFERENCE_FORBIDDEN");
        }
      }

      // Cross-tenant: a guardian from ANOTHER tenant sees no learners here — refused, so
      // there is no cross-tenant family management even with a valid guardian identity.
      const [foreignTenant] = await db
        .insert(tenants)
        .values({ name: `lpc-foreign-${stampv}`, type: "B2B_DISTRICT" } as any)
        .returning();
      const foreignTok = await signJWT({
        sub: fx.parentSub,
        tenantId: foreignTenant.id,
        role: "PARENT",
      });
      const cross = await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade",
        headers: bearer(foreignTok),
        payload: { locale: "es", idempotencyKey: idem() },
      });
      assert.equal(cross.statusCode, 403);
      assert.equal(cross.json().code, "LANGUAGE_PREFERENCE_FORBIDDEN");

      // And the real guardian still passes, in their own tenant.
      const ok = await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade/preview",
        headers: bearer(await token(signJWT, fx.parentSub, fx.tenantId)),
        payload: { locale: "es" },
      });
      assert.equal(ok.statusCode, 200);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "cascade — guardianship matches the capability ledger: an ACCEPTED co-parent seat may cascade",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const { users, learnerParents } = await import("@aivo/db");
      const stampv = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

      // A co-parent holding an ACCEPTED seat on one of the family's learners: the
      // preferences payload advertises canManageFamilyLanguage=true for them, so the
      // cascade endpoints must agree — same ledger, same answer.
      const [coParent] = await db
        .insert(users)
        .values({
          tenantId: fx.tenantId,
          name: "lpc-coparent",
          role: "PARENT",
          email: `lpc-coparent-${stampv}@test.local`,
        } as any)
        .returning();
      await db.insert(learnerParents).values({
        tenantId: fx.tenantId,
        learnerId: fx.a,
        userId: coParent.id,
        status: "ACCEPTED",
      } as any);

      const tok = await signJWT({ sub: coParent.id, tenantId: fx.tenantId, role: "PARENT" });
      const preview = await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade/preview",
        headers: bearer(tok),
        payload: { locale: "es" },
      });
      assert.equal(preview.statusCode, 200);
      const learnersSeen = preview.json().learners.map((l: any) => l.learnerId);
      assert.ok(learnersSeen.includes(fx.a), "the seat's learner is in the co-parent's roster");
      assert.ok(!learnersSeen.includes(fx.other), "other families stay out of the roster");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "language writes are audited per learner and enqueue no undeliverable outbox row",
  { skip: SKIP },
  async () => {
    const { app, db, signJWT } = await bootstrap();
    try {
      const fx = await seed(db);
      const tok = await token(signJWT, fx.parentSub, fx.tenantId);

      // A per-learner axis write and a family cascade: the two paths that used to
      // enqueue `learner.language_context.updated` with audience "tutor-svc".
      const patch = await app.inject({
        method: "PATCH",
        url: `/api/family/learners/${fx.b}/language`,
        headers: bearer(tok),
        payload: { instructionalLocale: "fr" },
      });
      assert.equal(patch.statusCode, 200, patch.body);
      const cascade = await app.inject({
        method: "POST",
        url: "/api/family/language-profile/cascade",
        headers: bearer(tok),
        payload: { locale: "es", idempotencyKey: idem() },
      });
      assert.equal(cascade.statusCode, 200, cascade.body);
      const updated: string[] = cascade
        .json()
        .learners.filter((l: any) => l.status === "updated")
        .map((l: any) => l.learnerId);
      assert.ok(updated.length > 0, "the cascade changed at least one learner");

      const { auditEvents, adaptiveEventOutbox } = await import("@aivo/db");
      const { and, eq, inArray } = await import("drizzle-orm");

      // The audit row is the durable record: one per learner actually changed,
      // carrying ids, scope names and base codes only.
      const audits = await db
        .select()
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.tenantId, fx.tenantId),
            eq(auditEvents.eventType, "LANGUAGE_PROFILE_UPDATED"),
          ),
        );
      const perLearner = audits.filter((a: any) => a.details?.mode === "per_learner");
      const perCascade = audits.filter((a: any) => a.details?.mode === "cascade");
      assert.deepEqual(
        perLearner.map((a: any) => a.details.learnerId),
        [fx.b],
        "the per-learner write leaves one audit row",
      );
      assert.deepEqual(
        perCascade.map((a: any) => a.details.learnerId).sort(),
        [...updated].sort(),
        "the cascade leaves one audit row per learner it changed",
      );
      for (const a of audits) {
        assert.ok(!JSON.stringify(a.details).includes("lpc-"), "audit details carry no learner name");
      }

      // Nothing consumes `learner.language_context.updated`: the family outbox
      // drain dead-lettered every such row (unroutable_audience:tutor-svc) and
      // tutor-svc has no route for it. Nothing undeliverable is enqueued any more.
      const rows = await db
        .select()
        .from(adaptiveEventOutbox)
        .where(inArray(adaptiveEventOutbox.aggregateId, [fx.a, fx.b, fx.locked, fx.other]));
      assert.deepEqual(rows, [], "a language write must not enqueue an undeliverable outbox row");
    } finally {
      await teardown(app, db);
    }
  },
);
