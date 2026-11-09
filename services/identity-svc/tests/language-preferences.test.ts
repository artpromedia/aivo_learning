/**
 * Canonical user language preferences — the account-scoped write path.
 *
 * These tests exist because the previous behaviour was untestable by construction: the only
 * record of a language choice was a browser cookie, so "does it survive sign-out" and "does
 * it reach a second device" had no server-side truth to assert against. Each test below is
 * one of those questions, asked of the database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

let cached: Awaited<ReturnType<typeof buildSetup>> | null = null;

async function buildSetup() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { registerLanguagePreferenceRoutes } = await import(
    "../src/routes/language-preferences.js"
  );
  const app = Fastify();
  (app as any).db = db;
  await registerLanguagePreferenceRoutes(app);
  await app.ready();
  return { app, db };
}

async function setup() {
  if (!cached) cached = await buildSetup();
  return cached;
}

const stamp = () => `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

async function seedUser(
  db: any,
  opts: { role?: string; tenantType?: string } = {},
): Promise<{ tenantId: string; userId: string; token: string; role: string }> {
  const { tenants, users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const s = stamp();
  const role = opts.role ?? "PARENT";
  const [tenant] = await db
    .insert(tenants)
    .values({
      name: `Lang Tenant ${s}`,
      type: opts.tenantType ?? "B2C_FAMILY",
      licensingTier: "B2B_SEAT_LICENSED",
    } as any)
    .returning();
  const [user] = await db
    .insert(users)
    .values({
      email: `lang-${s}@example.test`,
      name: "Language Tester",
      role,
      tenantId: tenant.id,
    } as any)
    .returning();
  const token = await signJWT({
    sub: user.id,
    role,
    tenantId: tenant.id,
    email: user.email,
    name: user.name,
  } as any);
  return { tenantId: tenant.id, userId: user.id, token, role };
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

/* -------------------------------------------------------------------------- */

test("a language choice is stored against the account, not the request", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { token, userId } = await seedUser(db);

  const patch = await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: { uiLocale: "es" },
  });
  assert.equal(patch.statusCode, 200);
  const body = patch.json();
  assert.equal(body.preferences.uiLocale, "es");
  assert.equal(body.preferences.explicit, true);
  assert.equal(body.preferences.source, "self");
  assert.equal(body.effective.uiLocale, "es");
  assert.equal(body.effective.direction, "ltr");

  // The row is in the database, keyed by the user — not by a cookie or a session.
  const { userLanguagePreferences } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db
    .select()
    .from(userLanguagePreferences)
    .where(eq(userLanguagePreferences.userId, userId));
  assert.equal(row.uiLocale, "es");
});

test("Spanish survives sign-out and sign-in — a NEW token for the same account reads it back", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { token, userId, tenantId } = await seedUser(db);
  const { signJWT } = await import("@aivo/security");

  await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: { uiLocale: "es" },
  });

  // Signing out and back in mints a fresh token. Nothing else about the request carries the
  // choice — no cookie, no header, no client state.
  const freshToken = await signJWT({
    sub: userId,
    role: "PARENT",
    tenantId,
    email: `re-login-${stamp()}@example.test`,
    name: "Language Tester",
  } as any);

  const res = await app.inject({
    method: "GET",
    url: "/api/users/me/language-preferences",
    headers: auth(freshToken),
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().preferences.uiLocale, "es");
  assert.equal(res.json().effective.uiLocale, "es");
});

test("the same account on a second device sees Spanish without choosing again", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { token, userId, tenantId } = await seedUser(db);
  const { signJWT } = await import("@aivo/security");

  await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: { uiLocale: "es" },
  });

  // A second device is a second token against the same subject. The mobile app hydrates
  // through exactly this call, which is why SecureStore is a cache rather than the record.
  const deviceToken = await signJWT({
    sub: userId,
    role: "PARENT",
    tenantId,
    email: "device-2@example.test",
    name: "Language Tester",
  } as any);
  const res = await app.inject({
    method: "GET",
    url: "/api/users/me/language-preferences",
    headers: auth(deviceToken),
  });
  assert.equal(res.json().effective.uiLocale, "es");
});

test("region-qualified and mis-cased tags normalize to the supported base code", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { token } = await seedUser(db);

  for (const [input, expected] of [
    ["es-MX", "es"],
    ["PT_BR", "pt"],
    ["zh-Hant", "zh"],
  ] as const) {
    const res = await app.inject({
      method: "PATCH",
      url: "/api/users/me/language-preferences",
      headers: auth(token),
      payload: { uiLocale: input },
    });
    assert.equal(res.statusCode, 200, `${input} should be accepted`);
    assert.equal(res.json().preferences.uiLocale, expected);
  }
});

test("an unsupported locale is REFUSED, never coerced to English", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { token } = await seedUser(db);

  await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: { uiLocale: "es" },
  });

  for (const bad of ["klingon", "xx", "e", "'; drop table users; --"]) {
    const res = await app.inject({
      method: "PATCH",
      url: "/api/users/me/language-preferences",
      headers: auth(token),
      payload: { uiLocale: bad },
    });
    assert.ok(res.statusCode >= 400, `${bad} must be refused, got ${res.statusCode}`);
    if (res.statusCode === 400 && res.json().code) {
      assert.equal(res.json().code, "LOCALE_UNSUPPORTED");
    }
  }

  // A silent coercion would look identical to a successful save. The stored value is untouched.
  const after = await app.inject({
    method: "GET",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
  });
  assert.equal(after.json().preferences.uiLocale, "es");
});

test("an empty PATCH is refused — a 200 on a no-op is indistinguishable from a save", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { token } = await seedUser(db);
  const res = await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: {},
  });
  assert.ok(res.statusCode >= 400);
});

test("errors carry a stable code, not English prose as their only representation", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { token } = await seedUser(db);
  const res = await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: { uiLocale: "klingon" },
  });
  assert.equal(res.statusCode, 400);
  // The client renders the sentence from its own catalog, in the user's language.
  assert.equal(res.json().code, "LOCALE_UNSUPPORTED");
});

test("Arabic resolves with rtl direction", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { token } = await seedUser(db);
  const res = await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: { uiLocale: "ar" },
  });
  assert.equal(res.json().effective.uiLocale, "ar");
  assert.equal(res.json().effective.direction, "rtl");
  const arabic = res.json().options.find((o: any) => o.tag === "ar");
  assert.equal(arabic.direction, "rtl");
  assert.equal(arabic.nativeName, "العربية");
});

test("notification locale is independent of the interface locale, and null means follow", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { token } = await seedUser(db);

  await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: { uiLocale: "es" },
  });
  // Unset notification language follows the interface language.
  let res = await app.inject({
    method: "GET",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
  });
  assert.equal(res.json().preferences.notificationLocale, null);
  assert.equal(res.json().effective.notificationLocale, "es");

  // Explicitly choosing English notifications holds them there…
  res = await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: { notificationLocale: "en" },
  });
  assert.equal(res.json().effective.uiLocale, "es");
  assert.equal(res.json().effective.notificationLocale, "en");

  // …and switching the interface language afterwards does NOT drag them along.
  res = await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: { uiLocale: "fr" },
  });
  assert.equal(res.json().effective.uiLocale, "fr");
  assert.equal(res.json().effective.notificationLocale, "en");

  // Clearing it back to null restores following — which a copied-down value could not do.
  res = await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: { notificationLocale: null },
  });
  assert.equal(res.json().preferences.notificationLocale, null);
  assert.equal(res.json().effective.notificationLocale, "fr");
});

/* -------------------------------------------------------------- organization policy */

test("the organization default applies ONLY when the user has no explicit preference", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const admin = await seedUser(db, { role: "DISTRICT_ADMIN", tenantType: "B2B_DISTRICT" });

  const put = await app.inject({
    method: "PUT",
    url: `/api/organizations/${admin.tenantId}/language-policy`,
    headers: auth(admin.token),
    payload: { defaultLocale: "de", allowedLocales: ["de", "en", "es"], fallbackLocale: "en" },
  });
  assert.equal(put.statusCode, 200);
  assert.equal(put.json().policy.defaultLocale, "de");

  // A member with no stored preference falls through to the org default…
  const { signJWT } = await import("@aivo/security");
  const { users } = await import("@aivo/db");
  const s = stamp();
  const [member] = await db
    .insert(users)
    .values({
      email: `member-${s}@example.test`,
      name: "Member",
      role: "TEACHER",
      tenantId: admin.tenantId,
    } as any)
    .returning();
  const memberToken = await signJWT({
    sub: member.id,
    role: "TEACHER",
    tenantId: admin.tenantId,
    email: member.email,
    name: member.name,
  } as any);

  let res = await app.inject({
    method: "GET",
    url: "/api/users/me/language-preferences",
    headers: auth(memberToken),
  });
  assert.equal(res.json().stored, false);
  assert.equal(res.json().effective.uiLocale, "de");
  assert.equal(res.json().effective.sources.ui, "orgDefault");

  // …and the moment they choose for themselves, the org default stops applying.
  await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(memberToken),
    payload: { uiLocale: "es" },
  });
  res = await app.inject({
    method: "GET",
    url: "/api/users/me/language-preferences",
    headers: auth(memberToken),
  });
  assert.equal(res.json().effective.uiLocale, "es");
  assert.equal(res.json().effective.sources.ui, "userPreference");
});

test("a device hint never outranks the organization default, and never demotes a real choice", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const admin = await seedUser(db, { role: "DISTRICT_ADMIN", tenantType: "B2B_DISTRICT" });
  await app.inject({
    method: "PUT",
    url: `/api/organizations/${admin.tenantId}/language-policy`,
    headers: auth(admin.token),
    payload: { defaultLocale: "de", allowedLocales: ["de", "en", "es", "fr"], fallbackLocale: "en" },
  });

  const { signJWT } = await import("@aivo/security");
  const { users } = await import("@aivo/db");
  const s = stamp();
  const [member] = await db
    .insert(users)
    .values({ email: `hint-${s}@example.test`, name: "H", role: "TEACHER", tenantId: admin.tenantId } as any)
    .returning();
  const memberToken = await signJWT({
    sub: member.id,
    role: "TEACHER",
    tenantId: admin.tenantId,
    email: member.email,
    name: member.name,
  } as any);

  // A first-run browser hint is stored but must NOT beat the school's policy.
  let res = await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(memberToken),
    payload: { uiLocale: "fr", source: "device_hint" },
  });
  assert.equal(res.json().preferences.explicit, false);
  assert.equal(res.json().effective.uiLocale, "de");
  assert.equal(res.json().effective.sources.ui, "orgDefault");

  // A real choice does beat it.
  res = await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(memberToken),
    payload: { uiLocale: "es" },
  });
  assert.equal(res.json().preferences.explicit, true);
  assert.equal(res.json().effective.uiLocale, "es");

  // And a later device hint cannot demote that choice back below the policy.
  res = await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(memberToken),
    payload: { uiLocale: "fr", source: "device_hint" },
  });
  assert.equal(res.json().preferences.explicit, true);
  assert.equal(res.json().effective.uiLocale, "fr");
  assert.equal(res.json().effective.sources.ui, "userPreference");
});

test("a locale outside the organization's allow list is refused on write with its own code", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const admin = await seedUser(db, { role: "DISTRICT_ADMIN", tenantType: "B2B_DISTRICT" });
  await app.inject({
    method: "PUT",
    url: `/api/organizations/${admin.tenantId}/language-policy`,
    headers: auth(admin.token),
    payload: { defaultLocale: "en", allowedLocales: ["en", "es"], fallbackLocale: "en" },
  });

  const res = await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(admin.token),
    payload: { uiLocale: "ko" },
  });
  // Distinct from LOCALE_UNSUPPORTED: Korean is a language AIVO ships, this school has not
  // enabled it. The UI needs the difference to say "not available for your school yet".
  assert.equal(res.statusCode, 409);
  assert.equal(res.json().code, "LOCALE_NOT_ENABLED_FOR_ORG");

  const options = (
    await app.inject({
      method: "GET",
      url: "/api/users/me/language-preferences",
      headers: auth(admin.token),
    })
  ).json().options;
  assert.equal(options.find((o: any) => o.tag === "ko").enabledForOrg, false);
  assert.equal(options.find((o: any) => o.tag === "es").enabledForOrg, true);
});

test("an invalid policy is refused: default and fallback must both be inside the allow list", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const admin = await seedUser(db, { role: "DISTRICT_ADMIN", tenantType: "B2B_DISTRICT" });

  for (const bad of [
    { defaultLocale: "fr", allowedLocales: ["en", "es"], fallbackLocale: "en" },
    { defaultLocale: "en", allowedLocales: ["en", "es"], fallbackLocale: "fr" },
    { defaultLocale: "klingon", allowedLocales: ["klingon"], fallbackLocale: "klingon" },
  ]) {
    const res = await app.inject({
      method: "PUT",
      url: `/api/organizations/${admin.tenantId}/language-policy`,
      headers: auth(admin.token),
      payload: bad,
    });
    assert.ok(res.statusCode >= 400, JSON.stringify(bad));
    if (res.json().code) assert.equal(res.json().code, "ORG_POLICY_INVALID");
  }
});

test("only a district or platform admin may write an organization's language policy", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const parent = await seedUser(db, { role: "PARENT" });

  const res = await app.inject({
    method: "PUT",
    url: `/api/organizations/${parent.tenantId}/language-policy`,
    headers: auth(parent.token),
    payload: { defaultLocale: "es", allowedLocales: ["es", "en"], fallbackLocale: "en" },
  });
  assert.equal(res.statusCode, 403);
  assert.equal(res.json().code, "LANGUAGE_PREFERENCE_FORBIDDEN");

  // Reading is allowed for a member — the policy explains the greyed rows in their switcher.
  const read = await app.inject({
    method: "GET",
    url: `/api/organizations/${parent.tenantId}/language-policy`,
    headers: auth(parent.token),
  });
  assert.equal(read.statusCode, 200);
});

test("an admin may not write another tenant's language policy", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const a = await seedUser(db, { role: "DISTRICT_ADMIN", tenantType: "B2B_DISTRICT" });
  const b = await seedUser(db, { role: "DISTRICT_ADMIN", tenantType: "B2B_DISTRICT" });

  const res = await app.inject({
    method: "PUT",
    url: `/api/organizations/${b.tenantId}/language-policy`,
    headers: auth(a.token),
    payload: { defaultLocale: "es", allowedLocales: ["es", "en"], fallbackLocale: "en" },
  });
  assert.equal(res.statusCode, 403);
});

test("every write is audited with codes only — never learner text — and enqueues no undeliverable outbox row", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { token, userId } = await seedUser(db);

  await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: { uiLocale: "es" },
  });

  const { auditEvents, adaptiveEventOutbox } = await import("@aivo/db");
  const { and, eq, desc } = await import("drizzle-orm");

  const [audit] = await db
    .select()
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.userId, userId),
        eq(auditEvents.eventType, "USER_LANGUAGE_PREFERENCES_UPDATED"),
      ),
    )
    .orderBy(desc(auditEvents.createdAt))
    .limit(1);
  assert.ok(audit, "a language write must leave an audit row");
  assert.deepEqual(audit.details.changes, [{ scope: "interface", from: null, to: "es" }]);
  assert.equal(audit.details.explicit, true);
  // The audit row is the durable record: ids, scope names and base codes only.
  const serialized = JSON.stringify(audit.details);
  assert.ok(!serialized.includes("Language Tester"), "audit details must not carry a name");
  assert.ok(!serialized.includes("@example.test"), "audit details must not carry an email");

  // No comms-svc notification is wanted for a language change, and no
  // service consumes the old `user.language_preferences.updated` row — the
  // identity outbox drain has no handler for it and dead-lettered every one
  // on its first tick. Nothing undeliverable is enqueued any more.
  const events = await db
    .select()
    .from(adaptiveEventOutbox)
    .where(eq(adaptiveEventOutbox.aggregateId, userId));
  assert.deepEqual(events, [], "a language change must not enqueue an undeliverable outbox row");
});

test("an organization language-policy write is audited and enqueues no undeliverable outbox row", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const admin = await seedUser(db, { role: "DISTRICT_ADMIN", tenantType: "B2B_DISTRICT" });

  const put = await app.inject({
    method: "PUT",
    url: `/api/organizations/${admin.tenantId}/language-policy`,
    headers: auth(admin.token),
    payload: { defaultLocale: "es", allowedLocales: ["es", "en"], fallbackLocale: "en" },
  });
  assert.equal(put.statusCode, 200, put.body);

  const { auditEvents, adaptiveEventOutbox } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const audits = await db
    .select()
    .from(auditEvents)
    .where(
      and(
        eq(auditEvents.tenantId, admin.tenantId),
        eq(auditEvents.eventType, "ORGANIZATION_LANGUAGE_POLICY_UPDATED"),
      ),
    );
  assert.equal(audits.length, 1, "the policy write must leave an audit row");

  const events = await db
    .select()
    .from(adaptiveEventOutbox)
    .where(eq(adaptiveEventOutbox.aggregateId, admin.tenantId));
  assert.deepEqual(events, [], "a policy write must not enqueue an undeliverable outbox row");
});

test("a write that changes nothing does not manufacture an event", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { token, userId } = await seedUser(db);
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");

  await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: { uiLocale: "es" },
  });
  const countAfterFirst = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(adaptiveEventOutbox)
    .where(eq(adaptiveEventOutbox.aggregateId, userId));

  // Re-sending the same value is a legitimate client retry, not a second change.
  await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: { uiLocale: "es" },
  });
  const countAfterSecond = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(adaptiveEventOutbox)
    .where(eq(adaptiveEventOutbox.aggregateId, userId));

  assert.equal(countAfterSecond[0].n, countAfterFirst[0].n);
});

test("an unauthenticated caller cannot read or write anyone's language", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app } = await setup();
  for (const [method, url] of [
    ["GET", "/api/users/me/language-preferences"],
    ["PATCH", "/api/users/me/language-preferences"],
  ] as const) {
    const res = await app.inject({ method, url, payload: { uiLocale: "es" } });
    assert.equal(res.statusCode, 401);
  }
});

/* ------------------------------------------------------------------ capabilities */

/**
 * Seed a learner guarded by `parentId`. The learner is itself a user (the schema requires
 * `user_id`), so this creates both rows.
 */
async function seedLearner(db: any, tenantId: string, parentId: string): Promise<string> {
  const { users, learners } = await import("@aivo/db");
  const s = stamp();
  const [learnerUser] = await db
    .insert(users)
    .values({
      email: `lang-learner-${s}@example.test`,
      name: "Language Learner",
      role: "LEARNER",
      tenantId,
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId, userId: learnerUser.id, parentId, name: "Language Learner" } as any)
    .returning();
  return learner.id;
}

test("capabilities: guardianship — not role — decides canManageFamilyLanguage", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();

  // A parent with a guarded learner: true, on GET and on PATCH alike.
  const guardian = await seedUser(db, { role: "PARENT" });
  await seedLearner(db, guardian.tenantId, guardian.userId);
  const read = await app.inject({
    method: "GET",
    url: "/api/users/me/language-preferences",
    headers: auth(guardian.token),
  });
  assert.equal(read.statusCode, 200);
  assert.equal(read.json().capabilities.canManageFamilyLanguage, true);

  const write = await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(guardian.token),
    payload: { uiLocale: "es" },
  });
  assert.equal(write.statusCode, 200);
  assert.equal(write.json().capabilities.canManageFamilyLanguage, true);

  // A parent-ROLE account with no guarded learner: false. The role string proves nothing.
  const childlessParent = await seedUser(db, { role: "PARENT" });
  const childless = await app.inject({
    method: "GET",
    url: "/api/users/me/language-preferences",
    headers: auth(childlessParent.token),
  });
  assert.equal(childless.json().capabilities.canManageFamilyLanguage, false);
});

test("capabilities: teachers, therapists, learners and administrators get false", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  for (const role of [
    "TEACHER",
    "THERAPIST",
    "LEARNER",
    "DISTRICT_ADMIN",
    "SCHOOL_ADMIN",
    "PLATFORM_ADMIN",
  ]) {
    const user = await seedUser(db, { role });
    const res = await app.inject({
      method: "GET",
      url: "/api/users/me/language-preferences",
      headers: auth(user.token),
    });
    assert.equal(res.statusCode, 200, role);
    assert.equal(
      res.json().capabilities.canManageFamilyLanguage,
      false,
      `${role} without guardianship must not receive the family capability`,
    );
  }
});

test("capabilities: an ACCEPTED co-parent seat is guardianship; a PENDING one is not", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { learnerParents } = await import("@aivo/db");

  const primary = await seedUser(db, { role: "PARENT" });
  const learnerId = await seedLearner(db, primary.tenantId, primary.userId);

  const coParent = await seedUser(db, { role: "PARENT" });
  await db.insert(learnerParents).values({
    tenantId: primary.tenantId,
    learnerId,
    userId: coParent.userId,
    status: "PENDING",
  } as any);
  const pending = await app.inject({
    method: "GET",
    url: "/api/users/me/language-preferences",
    headers: auth(coParent.token),
  });
  assert.equal(pending.json().capabilities.canManageFamilyLanguage, false);

  // The seat table holds ONE live row per learner+user (partial unique index), so acceptance
  // is a status transition on the existing seat — same as the real accept flow.
  const { eq, and } = await import("drizzle-orm");
  await db
    .update(learnerParents)
    .set({ status: "ACCEPTED" })
    .where(
      and(eq(learnerParents.learnerId, learnerId), eq(learnerParents.userId, coParent.userId)),
    );
  const accepted = await app.inject({
    method: "GET",
    url: "/api/users/me/language-preferences",
    headers: auth(coParent.token),
  });
  assert.equal(accepted.json().capabilities.canManageFamilyLanguage, true);
});

test("capabilities: a guardian ACCESS GRANT counts; a teacher grant does not", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { learnerAccessGrants } = await import("@aivo/db");

  const primary = await seedUser(db, { role: "PARENT" });
  const learnerId = await seedLearner(db, primary.tenantId, primary.userId);

  const grantee = await seedUser(db, { role: "TEACHER" });
  await db.insert(learnerAccessGrants).values({
    tenantId: primary.tenantId,
    learnerId,
    grantedBy: primary.userId,
    userId: grantee.userId,
    relationship: "district_teacher",
    invitationSource: "district",
    status: "ACCEPTED",
  } as any);
  const asTeacher = await app.inject({
    method: "GET",
    url: "/api/users/me/language-preferences",
    headers: auth(grantee.token),
  });
  assert.equal(
    asTeacher.json().capabilities.canManageFamilyLanguage,
    false,
    "a teacher grant must not confer the family capability",
  );

  await db.insert(learnerAccessGrants).values({
    tenantId: primary.tenantId,
    learnerId,
    grantedBy: primary.userId,
    userId: grantee.userId,
    relationship: "guardian",
    invitationSource: "parent_invited",
    status: "ACCEPTED",
  } as any);
  const asGuardian = await app.inject({
    method: "GET",
    url: "/api/users/me/language-preferences",
    headers: auth(grantee.token),
  });
  assert.equal(
    asGuardian.json().capabilities.canManageFamilyLanguage,
    true,
    "a person who independently holds guardianship gets the capability regardless of role",
  );
});

test("a uiLocale PATCH never mutates the notification or content locale", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { app, db } = await setup();
  const { token } = await seedUser(db);

  // Establish all three scopes distinctly.
  await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: { uiLocale: "es", notificationLocale: "fr", preferredContentLocale: "pt" },
  });

  // Change ONLY the interface language.
  const res = await app.inject({
    method: "PATCH",
    url: "/api/users/me/language-preferences",
    headers: auth(token),
    payload: { uiLocale: "de" },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.preferences.uiLocale, "de");
  assert.equal(body.preferences.notificationLocale, "fr");
  assert.equal(body.preferences.preferredContentLocale, "pt");
  assert.equal(body.effective.notificationLocale, "fr");
  assert.equal(body.effective.preferredContentLocale, "pt");
});
