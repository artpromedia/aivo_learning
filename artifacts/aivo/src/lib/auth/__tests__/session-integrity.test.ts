/**
 * F-01 — session cookie integrity.
 *
 * The session cookie is a SIGNED HS256 JWS (see cookie-crypto.ts), not plain
 * base64(JSON). These tests assert:
 *   (a) a legitimately written session round-trips through getSession/getActor;
 *   (b) a forged/tampered cookie (hand-crafted base64 JSON, or a JWS whose body
 *       was altered) is REJECTED — getSession AND getActor return null;
 *   (c) with a real signing secret set, the fail-closed dev fallback isn't what's
 *       protecting us — a cookie signed with a DIFFERENT key is rejected.
 *
 * next/headers cookies() is mocked with an in-memory jar so the helpers run
 * outside a request.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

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
  headers: async () => ({ get: () => null }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const e = new Error("NEXT_REDIRECT") as Error & { digest?: string };
    e.digest = `NEXT_REDIRECT;replace;${url}`;
    throw e;
  },
}));

import * as jose from "jose";
import { SESSION_COOKIE, writeSession, getCurrentUser, getSession, type SessionData } from "../session";
import { getActor } from "@/server/core/http";

const SECRET = "test-cookie-secret-not-a-placeholder-32chars";

const legitSession: SessionData = {
  userId: "user-legit",
  role: "parent",
  tenantId: "tenant-real",
  email: "legit@example.com",
  permissions: ["iep:read"],
};

beforeEach(() => {
  cookieStore.clear();
  process.env.COOKIE_SECRET = SECRET;
  // Keep tenant fallback deterministic for getActor assertions (real tenant is present anyway).
  // NODE_ENV is typed readonly; assign via index to unset it for the dev branch.
  (process.env as Record<string, string | undefined>).NODE_ENV = undefined;
});

afterEach(() => {
  cookieStore.clear();
  delete process.env.COOKIE_SECRET;
});

describe("session cookie integrity (F-01)", () => {
  it("round-trips a legitimately written session through getSession", async () => {
    await writeSession(legitSession);
    const back = await getSession();
    expect(back).not.toBeNull();
    expect(back!.userId).toBe("user-legit");
    expect(back!.role).toBe("parent");
    expect(back!.tenantId).toBe("tenant-real");
    expect(back!.email).toBe("legit@example.com");
    expect(back!.permissions).toEqual(["iep:read"]);
  });

  it("resolves the actor from a legitimately written session (getActor)", async () => {
    await writeSession(legitSession);
    const actor = await getActor();
    expect(actor).not.toBeNull();
    expect(actor!.id).toBe("user-legit");
    expect(actor!.role).toBe("parent");
    expect(actor!.tenantId).toBe("tenant-real");
  });

  it("never renders an opaque session id as the name or initials", async () => {
    await writeSession({ userId: "ppl-alvarez", role: "parent", name: "ppl-alvarez" });
    const user = await getCurrentUser();
    expect(user?.name).toBe("");
    expect(user?.initials).toBe("?");
  });

  it("derives a safe name and initials from email when the name is an id", async () => {
    await writeSession({
      userId: "usr-123",
      role: "parent",
      name: "550e8400-e29b-41d4-a716-446655440000",
      email: "sarah.k@x.org",
    });
    const user = await getCurrentUser();
    expect(user?.name).toBe("Sarah");
    expect(user?.initials).toBe("S");
  });

  it("rejects a forged base64(JSON) cookie — getSession returns null", async () => {
    // Exactly the old, unsigned format an attacker would hand-craft to become admin.
    const forged = Buffer.from(
      JSON.stringify({ userId: "attacker", role: "platform_admin", tenantId: "tenant-real" }),
    ).toString("base64");
    cookieStore.set(SESSION_COOKIE, forged);
    expect(await getSession()).toBeNull();
  });

  it("rejects a forged base64(JSON) cookie — getActor returns null", async () => {
    const forged = Buffer.from(
      JSON.stringify({ userId: "attacker", role: "platform_admin", tenantId: "tenant-real" }),
    ).toString("base64");
    cookieStore.set(SESSION_COOKIE, forged);
    expect(await getActor()).toBeNull();
  });

  it("rejects a tampered JWS whose payload was altered after signing", async () => {
    await writeSession(legitSession);
    const good = cookieStore.get(SESSION_COOKIE)!;
    const [h, , sig] = good.split(".");
    // Swap in an attacker-controlled body while keeping the original header + signature.
    const forgedBody = Buffer.from(JSON.stringify({ s: { userId: "attacker", role: "platform_admin" } }))
      .toString("base64url");
    cookieStore.set(SESSION_COOKIE, `${h}.${forgedBody}.${sig}`);
    expect(await getSession()).toBeNull();
    expect(await getActor()).toBeNull();
  });

  it("denies a tenant-less session in production (F-13, no demo fallback)", async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    // No tenantId on the session — signed legitimately, but unscopeable.
    await writeSession({ userId: "u", role: "parent" });
    expect(await getActor()).toBeNull();
    // getSession still returns the (verified) session; only getActor denies on missing tenant.
    expect(await getSession()).not.toBeNull();
  });

  it("allows a tenant-less session outside production (dev ergonomics, F-13)", async () => {
    // NODE_ENV is unset (see beforeEach) → dev; falls back to the demo tenant.
    await writeSession({ userId: "u", role: "parent" });
    const actor = await getActor();
    expect(actor).not.toBeNull();
    expect(actor!.tenantId).toBe("tenant-demo");
  });

  it("rejects a validly-signed cookie minted with a DIFFERENT key", async () => {
    // Prove verification actually checks the signature against OUR secret, not just structure.
    const otherKey = new TextEncoder().encode("some-other-secret-that-is-also-32-chars!!");
    const alien = await new jose.SignJWT({ s: { userId: "attacker", role: "platform_admin", tenantId: "t" } })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .sign(otherKey);
    cookieStore.set(SESSION_COOKIE, alien);
    expect(await getSession()).toBeNull();
    expect(await getActor()).toBeNull();
  });
});
