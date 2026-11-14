/**
 * lib/user-scope.ts — the one tenant-scope decision for the comms routes
 * that act on ANOTHER user's notification data (ported from PR #430, source
 * 5c91caa4e).
 *
 * No database: a recording fake answers the single `users` lookup, so the
 * suite runs everywhere and can assert WHEN a lookup happens. Self,
 * PLATFORM_ADMIN and every non-admin role are decided without touching the
 * database; only a DISTRICT_ADMIN triggers the target-tenant read.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { users } from "@aivo/db";
import { resolveUserScope } from "../src/lib/user-scope.js";

const TENANT = "33333333-3333-4333-8333-333333333333";
const OTHER_TENANT = "99999999-9999-4999-8999-999999999999";
const TARGET = "55555555-5555-4555-8555-555555555555";
const ADMIN = "44444444-4444-4444-8444-444444444444";

/** `target === undefined` means "no such users row". */
function fakeDb(target?: { tenantId: string | null }) {
  const lookups: unknown[] = [];
  const chain: any = {
    from(table: unknown) {
      lookups.push(table);
      return chain;
    },
    where: () => chain,
    limit: () => Promise.resolve(target ? [target] : []),
  };
  return { db: { select: () => chain }, lookups };
}

const decide = (
  caller: Record<string, unknown> | null,
  target: { tenantId: string | null } | undefined,
  opts: { allowSelf?: boolean; userId?: unknown } = {},
) => {
  const { db, lookups } = fakeDb(target);
  return resolveUserScope(db, caller, "userId" in opts ? opts.userId : TARGET, {
    allowSelf: opts.allowSelf ?? true,
  }).then((scope) => ({ scope, lookups: lookups.length }));
};

test("self access is allowed without a lookup, for any role", async () => {
  for (const role of ["PARENT", "TEACHER", "CAREGIVER", "LEARNER", "DISTRICT_ADMIN"]) {
    assert.deepEqual(await decide({ sub: TARGET, role, tenantId: OTHER_TENANT }, undefined), {
      scope: "allowed",
      lookups: 0,
    });
  }
});

test("self access is only honoured where the route serves the caller's own data", async () => {
  // /api/comms/push passes allowSelf:false — a district admin naming their
  // own id is still decided on the users row, exactly as before the helper.
  assert.deepEqual(
    await decide({ sub: TARGET, role: "DISTRICT_ADMIN", tenantId: TENANT }, { tenantId: OTHER_TENANT }, { allowSelf: false }),
    { scope: "denied", lookups: 1 },
  );
  assert.deepEqual(
    await decide({ sub: TARGET, role: "PARENT", tenantId: TENANT }, { tenantId: TENANT }, { allowSelf: false }),
    { scope: "denied", lookups: 0 },
  );
});

test("an empty or missing subject never matches an empty or missing userId", async () => {
  assert.equal((await decide({ sub: "", role: "PARENT" }, undefined, { userId: "" })).scope, "denied");
  assert.equal((await decide({ role: "PARENT" }, undefined, { userId: undefined })).scope, "denied");
  assert.equal((await decide(null, undefined)).scope, "denied");
});

test("PLATFORM_ADMIN is allowed in any tenant without a lookup", async () => {
  assert.deepEqual(await decide({ sub: ADMIN, role: "PLATFORM_ADMIN", tenantId: OTHER_TENANT }, undefined), {
    scope: "allowed",
    lookups: 0,
  });
  assert.deepEqual(await decide({ sub: ADMIN, role: "PLATFORM_ADMIN" }, undefined), { scope: "allowed", lookups: 0 });
});

test("DISTRICT_ADMIN: own tenant allowed, another tenant denied — decided on the users row", async () => {
  const own = fakeDb({ tenantId: TENANT });
  assert.equal(
    await resolveUserScope(own.db, { sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT }, TARGET, { allowSelf: true }),
    "allowed",
  );
  assert.deepEqual(own.lookups, [users], "the target's tenant is read from users");

  assert.deepEqual(await decide({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: OTHER_TENANT }, { tenantId: TENANT }), {
    scope: "denied",
    lookups: 1,
  });
});

test("a tenantless DISTRICT_ADMIN matches nobody — not even a tenantless user", async () => {
  for (const tenantId of [undefined, null, ""]) {
    assert.equal((await decide({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId }, { tenantId: TENANT })).scope, "denied");
    assert.equal((await decide({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId }, { tenantId: null })).scope, "denied");
  }
  // A scoped admin does not reach a tenantless user either.
  assert.equal(
    (await decide({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT }, { tenantId: null })).scope,
    "denied",
  );
});

test("DISTRICT_ADMIN naming an unknown or malformed user id gets unknown_user", async () => {
  assert.deepEqual(await decide({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT }, undefined), {
    scope: "unknown_user",
    lookups: 1,
  });
  // A malformed id never reaches the uuid column.
  for (const userId of ["not-a-uuid", "", 42, null, undefined, `${TARGET}' OR '1'='1`]) {
    assert.deepEqual(await decide({ sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT }, { tenantId: TENANT }, { userId }), {
      scope: "unknown_user",
      lookups: 0,
    });
  }
});

test("no other role has authority over another user, same tenant or not", async () => {
  for (const role of ["SCHOOL_ADMIN", "PARENT", "TEACHER", "CAREGIVER", "THERAPIST", "LEARNER", "district_admin", undefined]) {
    assert.deepEqual(await decide({ sub: ADMIN, role, tenantId: TENANT }, { tenantId: TENANT }), {
      scope: "denied",
      lookups: 0,
    });
  }
});

test("a failed lookup propagates; it is never an allow", async () => {
  const db = {
    select: () => ({
      from: () => ({ where: () => ({ limit: () => Promise.reject(new Error("db down")) }) }),
    }),
  };
  await assert.rejects(
    resolveUserScope(db, { sub: ADMIN, role: "DISTRICT_ADMIN", tenantId: TENANT }, TARGET, { allowSelf: true }),
    /db down/,
  );
});
