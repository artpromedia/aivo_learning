/**
 * PR2 unit tests: District learner SSO (rostered-only matching, never JIT-create)
 * and revocable teacher-issued QR/badge login tokens.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  _resetLearnerBadgeRevocationsForTests,
  extractBadgeToken,
  issueLearnerBadgeToken,
  resolveRosteredLearnerForSso,
  revokeLearnerBadge,
  verifyLearnerBadgeToken,
} from "../src/services/learner-sso.js";

function makeMockDb(rowsByCall: any[][]) {
  let idx = 0;
  return {
    select() {
      return {
        from() {
          return {
            where() {
              return {
                limit() {
                  return Promise.resolve(rowsByCall[idx++] ?? []);
                },
              };
            },
          };
        },
      };
    },
  };
}

describe("PR2 District Learner SSO (rostered-only, never JIT)", () => {
  beforeEach(() => {
    _resetLearnerBadgeRevocationsForTests();
  });

  it("matches an active rostered learner in the same tenant by email/externalId", async () => {
    const db = makeMockDb([
      [{ id: "u-1", tenantId: "t-district", role: "LEARNER", email: "maya@district.edu", isActive: true }],
      [{ id: "l-1", userId: "u-1", tenantId: "t-district", name: "Maya R." }],
    ]);
    const res = await resolveRosteredLearnerForSso(db, {
      tenantId: "t-district",
      email: "Maya@District.edu",
      provider: "clever",
    });
    assert.equal(res.matched, true);
    if (res.matched) {
      assert.equal(res.learner.id, "l-1");
      assert.equal(res.user.role, "LEARNER");
    }
  });

  it("refuses an un-rostered IdP identity with learner_not_rostered (never JIT-creates)", async () => {
    const db = makeMockDb([[]]);
    const res = await resolveRosteredLearnerForSso(db, {
      tenantId: "t-district",
      email: "unrostered@district.edu",
      externalId: "clever-999",
      provider: "clever",
    });
    assert.equal(res.matched, false);
    if (!res.matched) {
      assert.equal(res.code, "learner_not_rostered");
      assert.match(res.message, /rostered/i);
    }
  });

  it("refuses a deactivated learner account with learner_deactivated", async () => {
    const db = makeMockDb([
      [{ id: "u-2", tenantId: "t-district", role: "LEARNER", email: "old@district.edu", isActive: false }],
    ]);
    const res = await resolveRosteredLearnerForSso(db, {
      tenantId: "t-district",
      email: "old@district.edu",
      provider: "saml",
    });
    assert.equal(res.matched, false);
    if (!res.matched) {
      assert.equal(res.code, "learner_deactivated");
    }
  });
});

describe("PR2 Teacher-Issued Revocable QR / Badge Login Tokens", () => {
  const testEnv = { AUTH_SECRET: "test-badge-signing-secret-at-least-32-chars" } as NodeJS.ProcessEnv;

  beforeEach(() => {
    _resetLearnerBadgeRevocationsForTests();
  });

  it("issues, parses qrPayload, verifies, and immediately revokes by badgeId", () => {
    const now = 1_700_000_000_000;
    const issued = issueLearnerBadgeToken({
      tenantId: "t-district",
      learnerId: "l-1",
      learnerUserId: "u-1",
      issuedBy: "teacher-1",
      ttlHours: 24,
      nowMs: now,
      env: testEnv,
    });
    assert.ok(issued.badgeToken.startsWith("aivo_badge_v1."));
    assert.equal(extractBadgeToken(issued.qrPayload), issued.badgeToken);

    const ok = verifyLearnerBadgeToken(issued.qrPayload, { nowMs: now + 60_000, env: testEnv });
    assert.equal(ok.valid, true);
    if (ok.valid) {
      assert.equal(ok.payload.learnerId, "l-1");
      assert.equal(ok.payload.tenantId, "t-district");
    }

    // Tampered token fails closed
    const tampered = verifyLearnerBadgeToken(`${issued.badgeToken}x`, { nowMs: now + 60_000, env: testEnv });
    assert.equal(tampered.valid, false);
    if (!tampered.valid) assert.equal(tampered.code, "invalid_badge");

    // Revoking by badgeId immediately refuses login
    revokeLearnerBadge({
      tenantId: "t-district",
      badgeId: issued.badgeId,
      revokedBy: "teacher-1",
      nowMs: now + 120_000,
    });
    const afterRevoke = verifyLearnerBadgeToken(issued.badgeToken, { nowMs: now + 180_000, env: testEnv });
    assert.equal(afterRevoke.valid, false);
    if (!afterRevoke.valid) assert.equal(afterRevoke.code, "badge_revoked");
  });

  it("revokes all badges for a learner in a tenant without affecting other tenants", () => {
    const now = 1_700_000_000_000;
    const badgeA = issueLearnerBadgeToken({
      tenantId: "t-a",
      learnerId: "l-shared-id",
      learnerUserId: "u-a",
      issuedBy: "teacher-a",
      nowMs: now,
      env: testEnv,
    });
    const badgeB = issueLearnerBadgeToken({
      tenantId: "t-b",
      learnerId: "l-shared-id",
      learnerUserId: "u-b",
      issuedBy: "teacher-b",
      nowMs: now,
      env: testEnv,
    });

    revokeLearnerBadge({ tenantId: "t-a", learnerId: "l-shared-id", revokedBy: "teacher-a", nowMs: now + 1000 });
    assert.equal(verifyLearnerBadgeToken(badgeA.badgeToken, { nowMs: now + 2000, env: testEnv }).valid, false);
    assert.equal(verifyLearnerBadgeToken(badgeB.badgeToken, { nowMs: now + 2000, env: testEnv }).valid, true);
  });

  it("rejects expired badges and fails closed in production without a secret", () => {
    const now = 1_700_000_000_000;
    const issued = issueLearnerBadgeToken({
      tenantId: "t-a",
      learnerId: "l-1",
      learnerUserId: "u-1",
      issuedBy: "teacher-a",
      ttlHours: 1,
      nowMs: now,
      env: testEnv,
    });
    const expired = verifyLearnerBadgeToken(issued.badgeToken, { nowMs: now + 2 * 3600_000, env: testEnv });
    assert.equal(expired.valid, false);
    if (!expired.valid) assert.equal(expired.code, "badge_expired");

    assert.throws(
      () =>
        issueLearnerBadgeToken({
          tenantId: "t-a",
          learnerId: "l-1",
          learnerUserId: "u-1",
          issuedBy: "teacher-a",
          env: { NODE_ENV: "production" } as NodeJS.ProcessEnv,
        }),
      /LEARNER_BADGE_SECRET or AUTH_SECRET/,
    );
  });
});
