/**
 * Welcome confirmations (/api/users/me/onboarding-confirmations): the terms
 * acceptance and the guardian attestation are SEPARATE, versioned records
 * (never merged into one consent); recording one is idempotent on
 * user + kind + documentVersion and audited once.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { SKIP, buildApp, closeApp, seedParent, seedUser, type TestApp } from "./helpers/dob-grade.js";

let ctx: TestApp | null = null;
const setup = async () => (ctx ??= await buildApp());
after(() => closeApp(ctx));

const URL = "/api/users/me/onboarding-confirmations";

async function post(app: any, token: string, payload: Record<string, unknown>) {
  return app.inject({ method: "POST", url: URL, headers: { authorization: `Bearer ${token}` }, payload });
}

test("terms and guardian attestation are each their own versioned record; a repeat is idempotent", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedParent(db);

  const terms = await post(app, fam.token, { kind: "terms", documentVersion: "terms-2026-11" });
  assert.equal(terms.statusCode, 201, terms.body);
  const t1 = terms.json();
  assert.equal(t1.created, true);
  assert.equal(t1.confirmation.kind, "terms");
  assert.equal(t1.confirmation.documentVersion, "terms-2026-11");
  assert.ok(!Number.isNaN(Date.parse(t1.confirmation.acceptedAt)), "acceptedAt is ISO 8601");

  const again = await post(app, fam.token, { kind: "terms", documentVersion: "terms-2026-11" });
  assert.equal(again.statusCode, 200, again.body);
  assert.equal(again.json().created, false);
  assert.equal(again.json().confirmation.id, t1.confirmation.id, "the same record");
  assert.equal(again.json().confirmation.acceptedAt, t1.confirmation.acceptedAt, "the first acceptance time stands");

  const attest = await post(app, fam.token, { kind: "guardian_attestation", documentVersion: "attest-v1" });
  assert.equal(attest.statusCode, 201, attest.body);
  assert.notEqual(attest.json().confirmation.id, t1.confirmation.id, "never merged with the terms record");

  // A new document version is a new acceptance.
  const v2 = await post(app, fam.token, { kind: "terms", documentVersion: "terms-2027-01" });
  assert.equal(v2.statusCode, 201);

  const list = await app.inject({ method: "GET", url: URL, headers: { authorization: `Bearer ${fam.token}` } });
  assert.equal(list.statusCode, 200, list.body);
  const records = list.json().confirmations;
  assert.deepEqual(
    records.map((r: any) => `${r.kind}:${r.documentVersion}`).sort(),
    ["guardian_attestation:attest-v1", "terms:terms-2026-11", "terms:terms-2027-01"],
  );

  const { sql } = await import("drizzle-orm");
  const audits = await db.execute(
    sql`SELECT details FROM audit_events WHERE user_id = ${fam.parent.id}::uuid AND event_type = 'ONBOARDING_CONFIRMATION_RECORDED'`,
  );
  const rows = Array.isArray(audits) ? audits : audits.rows;
  assert.equal(rows.length, 3, "one audit event per recorded confirmation, none for the repeat");
  assert.deepEqual(
    rows.map((r: any) => `${r.details.kind}:${r.details.documentVersion}`).sort(),
    ["guardian_attestation:attest-v1", "terms:terms-2026-11", "terms:terms-2027-01"],
  );
});

test("typed refusals: unknown kind, missing or malformed version, a non-parent caller", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const fam = await seedParent(db);
  const badKind = await post(app, fam.token, { kind: "privacy_and_terms", documentVersion: "v1" });
  assert.equal(badKind.statusCode, 400);
  assert.equal(badKind.json().code, "INVALID_CONFIRMATION_KIND");
  assert.equal(badKind.json().retryable, false);
  for (const documentVersion of [undefined, "", "   ", "x".repeat(65), "has space", "../etc"]) {
    const res = await post(app, fam.token, { kind: "terms", documentVersion });
    assert.equal(res.statusCode, 400, `${documentVersion}: ${res.body}`);
    assert.equal(res.json().code, "INVALID_DOCUMENT_VERSION");
  }
  const teacher = await seedUser(db, fam.tenant.id, "TEACHER");
  const asTeacher = await post(app, teacher.token, { kind: "terms", documentVersion: "v1" });
  assert.equal(asTeacher.statusCode, 403);
  assert.equal(asTeacher.json().code, "PARENT_ONLY");
  const unauth = await app.inject({ method: "GET", url: URL });
  assert.equal(unauth.statusCode, 401);
  const list = await app.inject({ method: "GET", url: URL, headers: { authorization: `Bearer ${fam.token}` } });
  assert.deepEqual(list.json().confirmations, [], "nothing was recorded by a refused request");
});
