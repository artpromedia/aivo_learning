import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { compareStaffMigration, type EffectiveRight, type StaffMigrationSubject } from "../src/staff-migration.js";
import { compareSignedInventory } from "../scripts/compare-staff-migration.js";

const now = 1000;
const right: EffectiveRight = { permission: "districts.view", scopeKey: "district/a", predicateVersion: "district.member.v2", fields: ["districtRef"], expiresAtMs: 2000 };
const subject: StaffMigrationSubject = { legacyWireRole: "SALES", targetRole: "sales", verifiedWorkforceIdentity: true,
  revoked: false, sourceComplete: true, oldRights: [right], proposedRights: [right] };

test("retains the narrower fields and expiry within exactly the original predicates", () => {
  const p = compareStaffMigration({ ...subject, proposedRights: [{ ...right, expiresAtMs: null, fields: ["districtRef", "address"] }] }, now);
  assert.deepEqual(p.retained, [right]);
  assert.equal(p.quarantineState, "review_required");
  assert.equal(p.gainKeys.length, 1);
});
test("mismatched scope, changed predicates and disjoint field masks confer no rights", () => {
  for (const candidate of [{ ...right, scopeKey: "district/b" }, { ...right, predicateVersion: "district.all" }, { ...right, fields: ["address"] }]) {
    const p = compareStaffMigration({ ...subject, proposedRights: [candidate] }, now);
    assert.equal(p.retained.length, 0); assert.equal(p.lossKeys.length, 1); assert.equal(p.gainKeys.length, 1);
  }
});
test("revoked, unknown, ambiguous, expired and unverified identities cannot migrate a positive entitlement", () => {
  for (const change of [{ revoked: true }, { legacyWireRole: "SECURITY" }, { legacyWireRole: "TEACHER" },
    { verifiedWorkforceIdentity: false }, { sourceComplete: false }, { oldRights: [right, right] }]) {
    assert.equal(compareStaffMigration({ ...subject, ...change }, now).quarantineState, "no_access");
  }
  assert.equal(compareStaffMigration(subject, 2000).retained.length, 0);
});
test("care and engineering ceilings withhold unsupported verbs even if both inputs list them", () => {
  for (const [wire, role, permission] of [["CUSTOMER_CARE","support","viewAs.create"], ["ENGINEERING","ops","health.edit"]] as const) {
    const row = { ...right, permission };
    assert.equal(compareStaffMigration({ ...subject, targetRole: role, legacyWireRole: wire, oldRights: [row], proposedRights: [row] }, now).retained.length, 0);
  }
});
test("independently verified inventory yields pseudonymous impact rows, and refuses tampering or expired snapshots", () => {
  const keys = generateKeyPairSync("ed25519"); const other = generateKeyPairSync("ed25519");
  const manifest = { version: 1, audience: "aivo.workforce.migration", policyVersion: "workforce.v1", batchRef: "cohort1",
    asOfMs: now, expiresAtMs: now+100, subjects: [{ ...subject, staffRef: "a".repeat(64) }] };
  const bytes = Buffer.from(JSON.stringify(manifest));
  const signed = { payload: bytes.toString("base64"), signature: sign(null, bytes, keys.privateKey).toString("base64") };
  assert.equal(compareSignedInventory(signed, keys.publicKey, now).rows[0].retainedCount, 1);
  assert.throws(() => compareSignedInventory(signed, other.publicKey, now));
  assert.throws(() => compareSignedInventory(signed, keys.publicKey, now+100));
  assert.throws(() => compareSignedInventory({ ...signed,payload: Buffer.from("other").toString("base64") }, keys.publicKey, now));
});

test("malformed source rows quarantine the subject without disclosing a raw constraint identifier", () => {
  for (const malformed of [null, { ...right, fields: null }, { ...right, scopeKey: "*" }]) {
    const result = compareStaffMigration({ ...subject, oldRights: [malformed as unknown as EffectiveRight] }, now);
    assert.equal(result.quarantineState, "no_access");
  }
  const result = compareStaffMigration({ ...subject, proposedRights: [{ ...right, scopeKey: "case/test-subject" }] }, now);
  assert.ok(result.gainKeys[0].startsWith("districts.view#"));
  assert.ok(!JSON.stringify(result.gainKeys).includes("test-subject"));
});
