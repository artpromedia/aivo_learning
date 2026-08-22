/**
 * Clerk-origin session anchoring (red-team P1-3):
 *  - the sealed challenge binding is consumed ONLY for the exact challenge
 *    it was minted for (hash-tied), read-once, and expiring;
 *  - mintPlatformServiceToken refuses to re-mint from a Clerk-origin
 *    session — renewal on that rail is a fresh Clerk re-exchange, never a
 *    silent extension that could outlive a Clerk sign-out or revocation.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";
import { createHash } from "crypto";

const cookieStore = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (cookieStore.has(k) ? { value: cookieStore.get(k)! } : undefined),
    set: (k: string, v: string) => {
      cookieStore.set(k, v);
    },
    delete: (k: string) => {
      cookieStore.delete(k);
    },
  }),
}));

import { consumeClerkChallengeBinding, CLERK_BINDING_COOKIE } from "../clerk-binding";
import { sealPlatformSession } from "../cookie-crypto";
import { mintPlatformServiceToken } from "../mint";
import type { PlatformSession } from "../claims";

const CLERK = { issuer: "https://clerk.platform.test", subject: "user_2op", sessionId: "sess_2op" };

async function sealBinding(challengeToken: string, over: Record<string, unknown> = {}) {
  cookieStore.set(
    CLERK_BINDING_COOKIE,
    await sealPlatformSession({
      clerk: CLERK,
      challengeHash: createHash("sha256").update(challengeToken).digest("hex"),
      at: Date.now(),
      ...over,
    }),
  );
}

beforeEach(() => {
  cookieStore.clear();
});

describe("consumeClerkChallengeBinding", () => {
  it("returns the Clerk identity for the exact challenge and clears the cookie (read-once)", async () => {
    await sealBinding("mfa_tok_1");
    expect(await consumeClerkChallengeBinding("mfa_tok_1")).toEqual(CLERK);
    expect(cookieStore.has(CLERK_BINDING_COOKIE)).toBe(false);
    // Second read: gone.
    expect(await consumeClerkChallengeBinding("mfa_tok_1")).toBeNull();
  });

  it("a DIFFERENT challenge token reads as absent — a password-rail challenge can never adopt a stale Clerk binding", async () => {
    await sealBinding("mfa_tok_1");
    expect(await consumeClerkChallengeBinding("mfa_tok_other")).toBeNull();
  });

  it("an expired binding reads as absent", async () => {
    await sealBinding("mfa_tok_1", { at: Date.now() - 6 * 60 * 1000 });
    expect(await consumeClerkChallengeBinding("mfa_tok_1")).toBeNull();
  });

  it("a tampered/unsealed cookie reads as absent", async () => {
    cookieStore.set(CLERK_BINDING_COOKIE, "not-a-sealed-jws");
    expect(await consumeClerkChallengeBinding("mfa_tok_1")).toBeNull();
  });
});

describe("mintPlatformServiceToken — Clerk-origin sessions never re-mint", () => {
  const base: PlatformSession = {
    userId: "op_1",
    role: "PLATFORM_ADMIN",
    tenantId: null,
    accessToken: "tok",
    audience: "aivo:platform-admin",
    issuer: "aivo:identity-svc",
    mfa: true,
    assuranceLevel: "aal2",
    issuedAt: Math.floor(Date.now() / 1000),
  };

  it("provider 'clerk' → null regardless of signing-key availability", async () => {
    expect(
      await mintPlatformServiceToken({ ...base, provider: "clerk", clerk: CLERK }),
    ).toBeNull();
  });
});
