/**
 * GL-F03 regression suite: no credential reaches a privacy export.
 *
 * The pre-fix identity-svc export selected whole `users` / `sessions` rows
 * into the bundle, and the orchestrator carried them through assembly and
 * serialization untouched — so `password_hash`, `totp_secret_encrypted` and
 * `refresh_token` could land in a downloadable artifact. billing-svc did the
 * same for `google_purchase_token`, integration-svc for an encrypted vendor
 * API key.
 *
 * Sentinel values below are synthetic. Nothing in this file reads a real
 * credential, and the guard is asserted to report PATHS only.
 */
import { describe, expect, it } from "vitest";
import Fastify from "fastify";
import {
  SENSITIVE_FIELD_EXCEPTIONS,
  assertNoSensitiveFields,
  exportProjection,
  findSensitiveFields,
  isSensitiveFieldName,
  mapExportRows,
  pickExportFields,
  registerGovernanceSubscriber,
} from "../index.js";

const SENTINEL = "SENTINEL-NEVER-EXPORT-8f3a1c";

describe("sensitive field naming", () => {
  it("catches every credential shape the audit named", () => {
    for (const name of [
      "passwordHash",
      "password_hash",
      "totpSecretEncrypted",
      "totp_secret_encrypted",
      "refreshToken",
      "refresh_token",
      "googlePurchaseToken",
      "coughdropApiKeyEncrypted",
      "credentialId",
      "pinHash",
      "mfaRecoveryCode",
      "clientSecret",
      "signingKey",
      "privateKey",
    ]) {
      expect(isSensitiveFieldName(name), name).toBe(true);
    }
  });

  it("does not flag ordinary account and learning fields", () => {
    for (const name of [
      "email",
      "name",
      "role",
      "lastLoginAt",
      "lastLoginIp",
      "mfaEnabled",
      "mfaMethod",
      "timezone",
      "masteryScore",
      "defaultPaymentMethodLast4",
      "defaultPaymentMethodBrand",
      "contentHash",
    ]) {
      expect(isSensitiveFieldName(name), name).toBe(false);
    }
  });

  it("honors the DOCUMENTED exceptions so real history is not lost", () => {
    // These trip the name patterns but carry no credential material, and the
    // subject is entitled to them. A silent drop was the failure mode.
    expect(isSensitiveFieldName("passwordChangedAt")).toBe(false);
    expect(isSensitiveFieldName("password_changed_at")).toBe(false);
    expect(isSensitiveFieldName("mustChangePassword")).toBe(false);
    // The audit chain digest IS the integrity proof of the subject's own
    // trail — withholding it would make the exported trail unverifiable.
    expect(isSensitiveFieldName("hash")).toBe(false);
    expect(isSensitiveFieldName("prevHash")).toBe(false);
    // ...but the specific credential hashes are still caught.
    expect(isSensitiveFieldName("passwordHash")).toBe(true);
    expect(isSensitiveFieldName("pin_hash")).toBe(true);
    expect(SENSITIVE_FIELD_EXCEPTIONS.has("hash")).toBe(true);
  });
});

describe("allowlisted DTOs", () => {
  const row = {
    id: "u1",
    email: "learner@example.test",
    name: "A. Learner",
    passwordHash: SENTINEL,
    totpSecretEncrypted: SENTINEL,
    lastLoginAt: "2026-09-01T00:00:00Z",
  };

  it("keeps only the allowlisted keys", () => {
    const dto = pickExportFields(row, ["id", "email", "name", "lastLoginAt"]);
    expect(dto).toEqual({
      id: "u1",
      email: "learner@example.test",
      name: "A. Learner",
      lastLoginAt: "2026-09-01T00:00:00Z",
    });
    expect(JSON.stringify(dto)).not.toContain(SENTINEL);
  });

  it("a column added to the schema LATER is excluded by default", () => {
    const widened = { ...row, newProviderRefreshToken: SENTINEL, newHarmlessFlag: true };
    const dto = pickExportFields(widened, ["id", "email"]);
    expect(Object.keys(dto)).toEqual(["id", "email"]);
    expect(JSON.stringify(dto)).not.toContain(SENTINEL);
  });

  it("omits an allowlisted key the row does not have (no phantom nulls)", () => {
    expect(pickExportFields(row, ["id", "nope"])).toEqual({ id: "u1" });
  });

  it("maps a whole result set", () => {
    const rows = mapExportRows([row, { ...row, id: "u2" }], ["id", "email"]);
    expect(rows).toEqual([
      { id: "u1", email: "learner@example.test" },
      { id: "u2", email: "learner@example.test" },
    ]);
  });
});

describe("exportProjection", () => {
  // A stand-in for a drizzle table: property -> column marker.
  const table = {
    id: "col:id",
    email: "col:email",
    passwordHash: "col:password_hash",
    passwordChangedAt: "col:password_changed_at",
  };

  it("projects only the allowlisted columns, so secrets never leave the db", () => {
    expect(exportProjection(table, ["id", "email"])).toEqual({
      id: "col:id",
      email: "col:email",
    });
  });

  it("THROWS on an allowlist that names a credential — never silently skips", () => {
    // A silent skip is how a reviewer's mistake becomes invisible.
    expect(() => exportProjection(table, ["id", "passwordHash"])).toThrow(
      /credential-shaped column: passwordHash/,
    );
  });

  it("throws on a typo rather than dropping a field the subject is owed", () => {
    expect(() => exportProjection(table, ["id", "emial"])).toThrow(
      /does not have: emial/,
    );
  });

  it("allows a documented exception through", () => {
    expect(exportProjection(table, ["id", "passwordChangedAt"])).toEqual({
      id: "col:id",
      passwordChangedAt: "col:password_changed_at",
    });
  });
});

describe("findSensitiveFields reports paths, never values", () => {
  it("finds a nested credential and names its path", () => {
    const bundle = {
      users: [{ id: "u1", passwordHash: SENTINEL }],
      sessions: [{ id: "s1", refreshToken: SENTINEL }],
    };
    const findings = findSensitiveFields(bundle);
    const paths = findings.map((f) => f.path);
    expect(paths).toContain("users[0].passwordHash");
    expect(paths).toContain("sessions[0].refreshToken");
    // The whole finding set must be safe to log.
    expect(JSON.stringify(findings)).not.toContain(SENTINEL);
  });

  it("passes a clean bundle", () => {
    expect(findSensitiveFields({ users: [{ id: "u1", email: "a@b.test" }] })).toEqual([]);
  });

  it("survives a cycle instead of hanging", () => {
    const a: Record<string, unknown> = { id: "1" };
    a.self = a;
    expect(() => findSensitiveFields(a)).not.toThrow();
  });

  it("assertNoSensitiveFields throws with paths only", () => {
    try {
      assertNoSensitiveFields({ integrations: { coughdropApiKeyEncrypted: SENTINEL } });
      throw new Error("expected a refusal");
    } catch (err) {
      const message = (err as Error).message;
      expect(message).toMatch(/integrations\.coughdropApiKeyEncrypted/);
      expect(message).not.toContain(SENTINEL);
    }
  });
});

describe("the shared subscriber refuses a credential-bearing bundle", () => {
  function buildOwner(bundle: unknown) {
    const app = Fastify({ logger: false });
    registerGovernanceSubscriber(app, {
      service: "fixture-svc",
      internalKey: "test-key",
      erase: () => ({ counts: {} }),
      export: () => ({ counts: { rows: 1 }, bundle }),
    });
    return app;
  }

  it("returns ok:false — a secret-bearing export is never confirmed", async () => {
    const app = buildOwner({ users: [{ id: "u1", passwordHash: SENTINEL }] });
    const res = await app.inject({
      method: "POST",
      url: "/__governance/export",
      headers: { "x-internal-key": "test-key" },
      payload: { subjectId: "u1", subjectType: "learner", tenantId: null, dsarId: null },
    });
    expect(res.statusCode).toBe(500);
    const body = res.json() as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error).toMatch(/sensitive fields/);
    // The refusal itself must not echo the secret.
    expect(res.body).not.toContain(SENTINEL);
    await app.close();
  });

  it("confirms a clean, allowlisted bundle", async () => {
    const app = buildOwner({ users: [{ id: "u1", email: "a@b.test" }] });
    const res = await app.inject({
      method: "POST",
      url: "/__governance/export",
      headers: { "x-internal-key": "test-key" },
      payload: { subjectId: "u1", subjectType: "learner", tenantId: null, dsarId: null },
    });
    expect(res.statusCode).toBe(200);
    expect((res.json() as { ok: boolean }).ok).toBe(true);
    await app.close();
  });

  it("a subject's account/security history still survives the guard", async () => {
    // The point of the fix is not to strip the export bare: the subject
    // keeps what a person actually needs to audit their own account.
    const app = buildOwner({
      users: [
        {
          id: "u1",
          email: "a@b.test",
          mfaEnabled: true,
          mfaMethod: "totp_app",
          lastLoginAt: "2026-09-01T00:00:00Z",
          lastLoginIp: "203.0.113.4",
          passwordChangedAt: "2026-06-01T00:00:00Z",
        },
      ],
      webauthn_credentials: [{ id: "w1", label: "Phone passkey", lastUsedAt: null }],
    });
    const res = await app.inject({
      method: "POST",
      url: "/__governance/export",
      headers: { "x-internal-key": "test-key" },
      payload: { subjectId: "u1", subjectType: "learner", tenantId: null, dsarId: null },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { bundle: { users: { mfaMethod: string }[] } };
    // `mfaMethod: "totp_app"` is a VALUE that contains "totp" — the guard
    // inspects keys, not values, so it must not be mistaken for a secret.
    expect(body.bundle.users[0].mfaMethod).toBe("totp_app");
    await app.close();
  });
});
