/**
 * Required-support floor authorization on POST
 * /api/assessments/accessibility-preferences (design handoff D4,
 * requirement 2: "required support overwritten by learner preference").
 *
 * Before this gate ANY learner token could flip EVERY accessibility field,
 * including switching off a support an adult had turned on. These tests pin
 * the honest rule:
 *
 *   - adding support is always the learner's own call and applies instantly
 *   - turning off a support the adult floor requires is refused WHOLE, with
 *     403 { error: "adult_approval_required", fields: [...] } and no write
 *   - a field outside the floor stays entirely the learner's to switch off
 *   - PARENT / ADMIN / SERVICE callers are unaffected
 *
 * No database: the route is driven through a fake drizzle-shaped db, so this
 * file runs with or without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import {
  learnerAccessibilityPrefs,
  learnerSettings,
  learners,
  auditEvents,
} from "@aivo/db";
import { ACCESSIBILITY_DEFAULTS, type AccessibilityProfile } from "@aivo/accessibility-contract";
import { signJWT } from "@aivo/security";
import { registerAccessibilityPreferencesRoutes } from "../src/routes/accessibility-preferences.js";

const TENANT_ID = randomUUID();
const LEARNER_ID = randomUUID();
const LEARNER_USER_ID = randomUUID();
const PARENT_ID = randomUUID();

interface Write {
  op: "update" | "insert";
  table: unknown;
  values: Record<string, unknown>;
}

interface FakeDbOptions {
  /** `learner_settings.accommodations`, or null for "no settings row". */
  accommodations: Record<string, unknown> | null;
  /** Stored accessibility profile, or null for "nothing stored yet". */
  prefs: AccessibilityProfile | null;
}

interface FakeDb {
  db: any;
  writes: Write[];
  auditRows: Array<Record<string, unknown>>;
}

/**
 * Minimal drizzle-shaped double. Every `select()` is resolved by table
 * identity rather than by reading the where-clause, which is enough here:
 * the route only ever reads one learner per request.
 */
function makeDb(opts: FakeDbOptions): FakeDb {
  const writes: Write[] = [];
  const auditRows: Array<Record<string, unknown>> = [];

  const rowsFor = (table: unknown): unknown[] => {
    if (table === learners) {
      return [{ id: LEARNER_ID, userId: LEARNER_USER_ID, parentId: PARENT_ID, tenantId: TENANT_ID }];
    }
    if (table === learnerSettings) {
      return opts.accommodations === null ? [] : [{ accommodations: opts.accommodations }];
    }
    if (table === learnerAccessibilityPrefs) {
      return opts.prefs === null ? [] : [{ learnerId: LEARNER_ID, prefs: opts.prefs }];
    }
    return [];
  };

  const selectBuilder = () => ({
    from: (table: unknown) => ({
      where: () => ({
        limit: async () => rowsFor(table),
      }),
    }),
  });

  const db: any = {
    select: selectBuilder,
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => ({
        where: async () => {
          writes.push({ op: "update", table, values });
        },
      }),
    }),
    insert: (table: unknown) => ({
      values: async (values: Record<string, unknown>) => {
        writes.push({ op: "insert", table, values });
      },
    }),
    // appendAudit runs inside a transaction: advisory lock, read the chain
    // head, insert. The double keeps the audit rows so tests can assert what
    // a refusal recorded.
    transaction: async (fn: (tx: any) => Promise<unknown>) => {
      const tx = {
        execute: async () => [],
        insert: (table: unknown) => ({
          values: (row: Record<string, unknown>) => ({
            returning: async () => {
              if (table === auditEvents) auditRows.push(row);
              return [row];
            },
          }),
        }),
      };
      return fn(tx);
    },
  };

  return { db, writes, auditRows };
}

async function buildApp(fake: FakeDb): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  (app as any).db = fake.db;
  await registerAccessibilityPreferencesRoutes(app);
  await app.ready();
  return app;
}

async function learnerToken(): Promise<string> {
  return signJWT({ sub: LEARNER_USER_ID, role: "LEARNER", tenantId: TENANT_ID }, "5m");
}

async function parentToken(): Promise<string> {
  return signJWT({ sub: PARENT_ID, role: "PARENT", tenantId: TENANT_ID }, "5m");
}

/** The adult floor used by most cases: read-aloud and breaks are required. */
const ADULT_ACCOMMODATIONS = {
  readAloud: true,
  breakReminders: true,
  reducedAnimations: false,
  highContrast: false,
  visualSupports: false,
  // Keys with no accessibility-contract counterpart must never leak into the
  // floor; they are here so the mapping is exercised against real data.
  simplifiedUI: true,
  extendedTime: true,
  fontSize: "normal",
};

const STORED_PREFS: AccessibilityProfile = {
  ...ACCESSIBILITY_DEFAULTS,
  readAloud: true,
  breakReminders: true,
  largeText: true,
};

test("learner turning a floor-required support OFF is refused and nothing is written", async () => {
  const fake = makeDb({ accommodations: ADULT_ACCOMMODATIONS, prefs: STORED_PREFS });
  const app = await buildApp(fake);
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/assessments/accessibility-preferences",
      headers: { authorization: `Bearer ${await learnerToken()}` },
      payload: { learnerId: LEARNER_ID, readAloud: false },
    });

    assert.equal(res.statusCode, 403);
    assert.deepEqual(res.json(), { error: "adult_approval_required", fields: ["readAloud"] });
    assert.equal(fake.writes.length, 0, "a refused patch must not write");

    // The refusal is auditable, and the audit says which fields were refused.
    const refusal = fake.auditRows.at(-1) as { eventType: string; details: any } | undefined;
    assert.ok(refusal, "a refusal must emit an audit row");
    assert.equal(refusal!.eventType, "ACCESSIBILITY_PREFERENCES_UPDATED");
    assert.equal(refusal!.details.action, "refused");
    assert.deepEqual(refusal!.details.refusedFields, ["readAloud"]);
  } finally {
    await app.close();
  }
});

test("every refused field is named, in contract order", async () => {
  const fake = makeDb({ accommodations: ADULT_ACCOMMODATIONS, prefs: STORED_PREFS });
  const app = await buildApp(fake);
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/assessments/accessibility-preferences",
      headers: { authorization: `Bearer ${await learnerToken()}` },
      // Sent in the opposite order to the contract's field list.
      payload: { learnerId: LEARNER_ID, breakReminders: false, readAloud: false },
    });

    assert.equal(res.statusCode, 403);
    // ACCESSIBILITY_FIELDS order: readAloud before breakReminders.
    assert.deepEqual(res.json().fields, ["readAloud", "breakReminders"]);
    assert.equal(fake.writes.length, 0);
  } finally {
    await app.close();
  }
});

test("a refused patch leaves the stored profile exactly as it was", async () => {
  const fake = makeDb({ accommodations: ADULT_ACCOMMODATIONS, prefs: STORED_PREFS });
  const app = await buildApp(fake);
  try {
    const refused = await app.inject({
      method: "POST",
      url: "/api/assessments/accessibility-preferences",
      headers: { authorization: `Bearer ${await learnerToken()}` },
      payload: { learnerId: LEARNER_ID, readAloud: false, largeText: false },
    });
    assert.equal(refused.statusCode, 403);

    const read = await app.inject({
      method: "GET",
      url: `/api/assessments/accessibility-preferences/${LEARNER_ID}`,
      headers: { authorization: `Bearer ${await learnerToken()}` },
    });
    assert.equal(read.statusCode, 200);
    // largeText was in the same patch and is NOT floor-required, but the
    // refusal is whole: it must not have been applied either.
    assert.deepEqual(read.json().prefs, STORED_PREFS);
  } finally {
    await app.close();
  }
});

test("learner turning a NON-floor field off succeeds", async () => {
  const fake = makeDb({ accommodations: ADULT_ACCOMMODATIONS, prefs: STORED_PREFS });
  const app = await buildApp(fake);
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/assessments/accessibility-preferences",
      headers: { authorization: `Bearer ${await learnerToken()}` },
      payload: { learnerId: LEARNER_ID, largeText: false },
    });

    assert.equal(res.statusCode, 200);
    const body = res.json() as { status: string; prefs: AccessibilityProfile };
    assert.equal(body.status, "updated");
    assert.equal(body.prefs.largeText, false);
    // The floor supports stay on, untouched.
    assert.equal(body.prefs.readAloud, true);
    assert.equal(body.prefs.breakReminders, true);
    assert.equal(fake.writes.length, 1);
    assert.equal(fake.writes[0].op, "update");
  } finally {
    await app.close();
  }
});

test("learner turning a support ON is always allowed, floor field or not", async () => {
  const fake = makeDb({ accommodations: ADULT_ACCOMMODATIONS, prefs: STORED_PREFS });
  const app = await buildApp(fake);
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/assessments/accessibility-preferences",
      headers: { authorization: `Bearer ${await learnerToken()}` },
      payload: {
        learnerId: LEARNER_ID,
        readAloud: true, // floor field, re-affirmed
        highContrast: true, // not on the floor
        extraHints: true,
      },
    });

    assert.equal(res.statusCode, 200);
    const prefs = (res.json() as { prefs: AccessibilityProfile }).prefs;
    assert.equal(prefs.readAloud, true);
    assert.equal(prefs.highContrast, true);
    assert.equal(prefs.extraHints, true);
    assert.equal(fake.writes.length, 1);
  } finally {
    await app.close();
  }
});

test("PARENT turning a floor-required support off succeeds", async () => {
  const fake = makeDb({ accommodations: ADULT_ACCOMMODATIONS, prefs: STORED_PREFS });
  const app = await buildApp(fake);
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/assessments/accessibility-preferences",
      headers: { authorization: `Bearer ${await parentToken()}` },
      payload: { learnerId: LEARNER_ID, readAloud: false },
    });

    assert.equal(res.statusCode, 200);
    assert.equal((res.json() as { prefs: AccessibilityProfile }).prefs.readAloud, false);
    assert.equal(fake.writes.length, 1);
    const stored = fake.writes[0].values.prefs as AccessibilityProfile;
    assert.equal(stored.readAloud, false, "the adult's change must reach storage");
  } finally {
    await app.close();
  }
});

test("no learner_settings row means no floor: the learner controls everything", async () => {
  const fake = makeDb({ accommodations: null, prefs: STORED_PREFS });
  const app = await buildApp(fake);
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/assessments/accessibility-preferences",
      headers: { authorization: `Bearer ${await learnerToken()}` },
      payload: { learnerId: LEARNER_ID, readAloud: false, breakReminders: false },
    });

    assert.equal(res.statusCode, 200);
    const prefs = (res.json() as { prefs: AccessibilityProfile }).prefs;
    assert.equal(prefs.readAloud, false);
    assert.equal(prefs.breakReminders, false);
  } finally {
    await app.close();
  }
});

test("accommodation keys with no contract counterpart never become a floor", async () => {
  // simplifiedUI / extendedTime / fontSize are true or set in the adult store
  // but have nowhere to land in the accessibility profile, so they must not
  // restrict any field the learner can actually reach.
  const fake = makeDb({
    accommodations: { simplifiedUI: true, extendedTime: true, fontSize: "large" },
    prefs: STORED_PREFS,
  });
  const app = await buildApp(fake);
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/assessments/accessibility-preferences",
      headers: { authorization: `Bearer ${await learnerToken()}` },
      payload: { learnerId: LEARNER_ID, readAloud: false, shorterSteps: false },
    });
    assert.equal(res.statusCode, 200);
    assert.equal((res.json() as { prefs: AccessibilityProfile }).prefs.readAloud, false);
  } finally {
    await app.close();
  }
});

test("reducedAnimations in the adult store floors reducedMotion in the profile", async () => {
  // The one mapping where the two vocabularies disagree on the name.
  const fake = makeDb({
    accommodations: { reducedAnimations: true },
    prefs: { ...ACCESSIBILITY_DEFAULTS, reducedMotion: true },
  });
  const app = await buildApp(fake);
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/assessments/accessibility-preferences",
      headers: { authorization: `Bearer ${await learnerToken()}` },
      payload: { learnerId: LEARNER_ID, reducedMotion: false },
    });
    assert.equal(res.statusCode, 403);
    assert.deepEqual(res.json().fields, ["reducedMotion"]);
    assert.equal(fake.writes.length, 0);
  } finally {
    await app.close();
  }
});

test("a stored row that predates the adult floor is healed on the next learner write", async () => {
  // The adult turned read-aloud on after the learner had switched it off.
  // The learner edits something unrelated; the stored profile must come back
  // consistent with the floor rather than keeping a value that every reader
  // already overrides.
  const fake = makeDb({
    accommodations: { readAloud: true },
    prefs: { ...ACCESSIBILITY_DEFAULTS, readAloud: false },
  });
  const app = await buildApp(fake);
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/assessments/accessibility-preferences",
      headers: { authorization: `Bearer ${await learnerToken()}` },
      payload: { learnerId: LEARNER_ID, largeText: true },
    });
    assert.equal(res.statusCode, 200);
    const prefs = (res.json() as { prefs: AccessibilityProfile }).prefs;
    assert.equal(prefs.largeText, true);
    assert.equal(prefs.readAloud, true);
  } finally {
    await app.close();
  }
});

test("an unrelated caller still gets 403 Forbidden, not the floor refusal", async () => {
  const fake = makeDb({ accommodations: ADULT_ACCOMMODATIONS, prefs: STORED_PREFS });
  const app = await buildApp(fake);
  try {
    const strangerToken = await signJWT(
      { sub: randomUUID(), role: "LEARNER", tenantId: TENANT_ID },
      "5m",
    );
    const res = await app.inject({
      method: "POST",
      url: "/api/assessments/accessibility-preferences",
      headers: { authorization: `Bearer ${strangerToken}` },
      payload: { learnerId: LEARNER_ID, readAloud: true },
    });
    assert.equal(res.statusCode, 403);
    assert.deepEqual(res.json(), { error: "Forbidden" });
    assert.equal(fake.writes.length, 0);
  } finally {
    await app.close();
  }
});
