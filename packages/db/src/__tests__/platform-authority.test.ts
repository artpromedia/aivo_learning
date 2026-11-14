/**
 * R7: token-shape classification and the no-query paths of the access-token
 * authority check. The DB-backed decisions are exercised against real
 * Postgres in services/identity-svc/tests/access-token-authority.test.ts.
 */
import { describe, expect, it } from "vitest";
import {
  AccessTokenAuthorityUnavailable,
  AccessTokenRevoked,
  checkAccessTokenAuthority,
  classifyAccessToken,
} from "../platform-authority.js";

const U1 = "3f1d2c4b-5a6e-4f70-8a91-b2c3d4e5f601";
const U2 = "7a8b9c0d-1e2f-4a3b-8c4d-5e6f7a8b9c02";

describe("classifyAccessToken", () => {
  it("names every shape main mints", () => {
    expect(classifyAccessToken({ sub: U1, role: "PARENT", sid: U2 })).toBe("native-session");
    expect(classifyAccessToken({ sub: U1, role: "PLATFORM_ADMIN", sid: U2 })).toBe("native-session");
    expect(classifyAccessToken({ sub: U1, role: "TEACHER", sid: "clerk:sess_123" })).toBe("clerk-session");
    expect(classifyAccessToken({ sub: U1, role: "TEACHER" })).toBe("sessionless-user");
    expect(classifyAccessToken({ sub: U1, role: "PARENT", imp: true, sid: U2 })).toBe("impersonation");
    expect(classifyAccessToken({ sub: "system:integration-svc:edfi-sedm-61", role: "DISTRICT_ADMIN" })).toBe("service");
  });

  it("refuses platform roles outside a native session, and unknown sid formats", () => {
    expect(classifyAccessToken({ sub: U1, role: "PLATFORM_ADMIN" })).toBe("unsupported");
    expect(classifyAccessToken({ sub: U1, role: "SUPPORT", sid: "clerk:sess_1" })).toBe("unsupported");
    expect(classifyAccessToken({ sub: U1, role: "FINANCE", imp: true })).toBe("unsupported");
    expect(classifyAccessToken({ sub: "op_finance", role: "FINANCE" })).toBe("unsupported");
    expect(classifyAccessToken({ sub: U1, role: "TEACHER", sid: "sso:legacy" })).toBe("unsupported");
    expect(classifyAccessToken({ sub: U1, role: "TEACHER", sid: "clerk:" })).toBe("unsupported");
    expect(classifyAccessToken({ sub: U1, role: "TEACHER", sid: 42 })).toBe("unsupported");
  });
});

describe("checkAccessTokenAuthority without a store round trip", () => {
  const explode = {
    execute: async () => {
      throw new Error("must not be called");
    },
  } as never;

  it("passes impersonation and service tokens through without a query", async () => {
    await checkAccessTokenAuthority(explode, { sub: U1, role: "PARENT", imp: true });
    await checkAccessTokenAuthority(explode, { sub: "system:x", role: "DISTRICT_ADMIN" });
  });

  it("refuses an unsupported shape before any query", async () => {
    await expect(checkAccessTokenAuthority(explode, { sub: U1, role: "PLATFORM_ADMIN" })).rejects.toBeInstanceOf(
      AccessTokenRevoked,
    );
  });

  it("maps a store error to AccessTokenAuthorityUnavailable without echoing it", async () => {
    const failing = {
      execute: async () => {
        throw new Error(`Failed query: select ... params: ${U1}`);
      },
    } as never;
    const err = await checkAccessTokenAuthority(failing, { sub: U1, role: "TEACHER", sid: U2 }).catch((e) => e);
    expect(err).toBeInstanceOf(AccessTokenAuthorityUnavailable);
    expect(String(err.message)).not.toContain(U1);
  });

  it("refuses a missing account and narrows availableRoles from the store's answer", async () => {
    const none = { execute: async () => [] } as never;
    await expect(checkAccessTokenAuthority(none, { sub: U1, role: "TEACHER", sid: U2 })).rejects.toMatchObject({
      reason: "account_missing",
    });
    const tenant = "0b1c2d3e-4f50-4a61-8b72-c3d4e5f6a703";
    const row = {
      execute: async () => [
        {
          role: "PARENT",
          tenant_id: tenant,
          deactivated: false,
          session_live: true,
          membership_role: null,
          learner_tenant_id: null,
          extra_roles: ["TEACHER", "SUPPORT"],
        },
      ],
    } as never;
    const payload: Record<string, unknown> = {
      sub: U1,
      role: "PARENT",
      sid: U2,
      tenantId: tenant,
      availableRoles: ["PARENT", "TEACHER", "THERAPIST", "SUPPORT"],
    };
    await checkAccessTokenAuthority(row, payload);
    expect(payload.availableRoles).toEqual(["PARENT", "TEACHER"]);
  });
  it("refuses malformed impersonation attribution before any query", async () => {
    await expect(
      checkAccessTokenAuthority(explode, { sub: U1, role: "TEACHER", impersonatedBy: "op-1" }),
    ).rejects.toMatchObject({ reason: "unsupported_token_shape" });
    await expect(
      checkAccessTokenAuthority(explode, { sub: U1, role: "TEACHER", impersonatorSid: U2 }),
    ).rejects.toMatchObject({ reason: "unsupported_token_shape" });
    await expect(
      checkAccessTokenAuthority(explode, { sub: U1, role: "TEACHER", impersonatedBy: U2, impersonatorSid: "x" }),
    ).rejects.toMatchObject({ reason: "unsupported_token_shape" });
  });

  it("refuses a legacy impersonation token whose operator is inactive, off the platform plane or signed out", async () => {
    const tenant = "0b1c2d3e-4f50-4a61-8b72-c3d4e5f6a703";
    const answer = (over: Record<string, unknown>) =>
      ({
        execute: async () => [
          {
            role: "TEACHER",
            tenant_id: tenant,
            deactivated: false,
            session_live: null,
            membership_role: null,
            learner_tenant_id: null,
            extra_roles: [],
            impersonator_role: "PLATFORM_ADMIN",
            impersonator_deactivated: false,
            impersonator_session_live: true,
            ...over,
          },
        ],
      }) as never;
    const token = { sub: U1, role: "TEACHER", tenantId: tenant, impersonatedBy: U2, impersonatorSid: U1 };
    await checkAccessTokenAuthority(answer({}), { ...token });
    for (const over of [
      { impersonator_deactivated: true },
      { impersonator_deactivated: null, impersonator_role: null },
      { impersonator_role: "TEACHER" },
      { impersonator_session_live: false },
    ]) {
      await expect(checkAccessTokenAuthority(answer(over), { ...token })).rejects.toMatchObject({
        reason: "impersonator_revoked",
      });
    }
  });
});
