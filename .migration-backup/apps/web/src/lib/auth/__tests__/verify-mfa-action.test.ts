/**
 * MFA sign-in server actions — the challenge step is fail-closed end to end:
 *
 *  - `signInWithRole` returns the challenge (mfaToken/mfaMethod) WITHOUT
 *    writing a session cookie and WITHOUT echoing the password;
 *  - `verifyMfaAction` writes the session (same fields as a normal login) and
 *    redirects ONLY when identity-svc accepts the code; every failure
 *    (wrong code / lockout / expired challenge) leaves the cookie jar empty;
 *  - `returnTo` is re-validated so the post-verify redirect can't leave the site.
 *
 * next/headers + next/navigation are mocked as in sign-in-learner.test.ts;
 * identity-svc is a stubbed global fetch.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

// In-memory cookie jar standing in for next/headers cookies().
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

// redirect() throws in Next; preserve that so the success path is observable.
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const e = new Error("NEXT_REDIRECT") as Error & { digest?: string; url?: string };
    e.digest = `NEXT_REDIRECT;replace;${url}`;
    e.url = url;
    throw e;
  },
}));

// The learner-PIN path (unused here) pulls in the real db client; stub it so
// importing the actions module never boots PGlite.
vi.mock("@/server/db/client", () => ({
  getDb: async () => {
    throw new Error("db must not be touched by the MFA actions");
  },
}));

import { signInWithRole, verifyMfaAction } from "../actions";
import { SESSION_COOKIE } from "../session";
import { openSession } from "../cookie-crypto";
import { PLATFORM_NOTICE_COOKIE } from "../platform-notice";

/** Compose a fake identity JWT whose payload carries a permissions claim. */
function fakeJwt(claims: Record<string, unknown>): string {
  return `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
}

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

async function redirectUrlOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const err = e as Error & { url?: string };
    if (err.message === "NEXT_REDIRECT" && err.url) return err.url;
    throw e;
  }
  throw new Error("expected a redirect");
}

beforeEach(() => {
  cookieStore.clear();
  process.env.IDENTITY_SVC_URL = "http://identity.test";
  vi.unstubAllGlobals();
});

describe("signInWithRole → mfaPending", () => {
  it("returns the challenge state and writes NO session cookie", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ mfaPending: true, mfaToken: "challenge.jwt", mfaMethod: "email" }), { status: 200 }),
      ),
    );
    const state = await signInWithRole(undefined, form({ role: "parent", email: "p@demo", password: "pw" }));
    expect(state).toEqual({ mfaPending: true, mfaToken: "challenge.jwt", mfaMethod: "email" });
    // The password must never ride along in the challenge state.
    expect(JSON.stringify(state)).not.toContain("pw");
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
  });
});

describe("verifyMfaAction", () => {
  const okBody = {
    user: { id: "u1", email: "p@demo", name: "Pat", role: "PARENT", tenantId: "11111111-1111-1111-1111-111111111111" },
    accessToken: fakeJwt({ sub: "u1", permissions: ["family:read"] }),
  };

  it("writes the session (same fields as login) and redirects to the role home", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(okBody), { status: 200 })));
    const url = await redirectUrlOf(verifyMfaAction("challenge.jwt", "123456"));
    expect(url).toBe("/parent/home");
    const session = await openSession<Record<string, unknown>>(cookieStore.get(SESSION_COOKIE));
    expect(session).toMatchObject({
      userId: "u1",
      role: "parent",
      tenantId: "11111111-1111-1111-1111-111111111111",
      accessToken: okBody.accessToken,
      email: "p@demo",
      permissions: ["family:read"],
    });
  });

  it("honors a same-site returnTo but refuses off-site/protocol-relative ones", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(okBody), { status: 200 })));
    expect(await redirectUrlOf(verifyMfaAction("challenge.jwt", "123456", "/parent/reports"))).toBe("/parent/reports");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(okBody), { status: 200 })));
    expect(await redirectUrlOf(verifyMfaAction("challenge.jwt", "123456", "https://evil.example"))).toBe("/parent/home");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(okBody), { status: 200 })));
    expect(await redirectUrlOf(verifyMfaAction("challenge.jwt", "123456", "//evil.example"))).toBe("/parent/home");
  });

  it("maps a wrong code to invalid_code (with attempts) and writes NO session", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "Invalid code", attemptsRemaining: 2 }), { status: 400 })),
    );
    const r = await verifyMfaAction("challenge.jwt", "000000");
    expect(r).toEqual({ ok: false, code: "invalid_code", attemptsRemaining: 2 });
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
  });

  it("maps a lockout to locked with retry-after seconds and writes NO session", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "locked", retryAfterSeconds: 900 }), { status: 429 }),
      ),
    );
    const r = await verifyMfaAction("challenge.jwt", "000000");
    expect(r).toEqual({ ok: false, code: "locked", retryAfterSeconds: 900 });
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
  });

  it("maps an expired challenge (401) to expired and writes NO session", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "MFA session expired. Please login again." }), { status: 401 })),
    );
    const r = await verifyMfaAction("stale.jwt", "123456");
    expect(r).toEqual({ ok: false, code: "expired" });
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
  });

  it("rejects malformed input locally without calling identity-svc", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await verifyMfaAction("", "123456")).toEqual({ ok: false, code: "expired" });
    expect(await verifyMfaAction("challenge.jwt", "12")).toEqual({ ok: false, code: "invalid_code" });
    expect(await verifyMfaAction("challenge.jwt", "x".repeat(33))).toEqual({ ok: false, code: "invalid_code" });
    expect(f).not.toHaveBeenCalled();
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
  });
});

describe("platform-plane containment (red-team close-out): no customer session, ever", () => {
  const platformBody = (role: string) => ({
    user: { id: "op1", email: "ops@aivolearning.com", name: "Ops", role, tenantId: "22222222-2222-2222-2222-222222222222" },
    accessToken: fakeJwt({ sub: "op1", permissions: ["*"] }),
  });

  it("verifyMfaAction: a PLATFORM_ADMIN result writes NO session and redirects to the handoff (with the sealed §17 notice)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify(platformBody("PLATFORM_ADMIN")), { status: 200 })),
    );
    const url = await redirectUrlOf(verifyMfaAction("challenge.jwt", "123456"));
    expect(url).toBe("/platform-handoff");
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
    expect(cookieStore.has(PLATFORM_NOTICE_COOKIE)).toBe(true);
  });

  it("verifyMfaAction: a scoped staff role (SUPPORT) is refused on the RAW role — the web mapping would disguise it as parent", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify(platformBody("SUPPORT")), { status: 200 })),
    );
    const url = await redirectUrlOf(verifyMfaAction("challenge.jwt", "123456"));
    expect(url).toBe("/platform-handoff");
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
  });

  it("signInWithRole: identity-svc's typed district-door refusal lands on the handoff, session-less", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ error: "platform_surface_required", next: "https://admin.aivolearning.com/login" }),
          { status: 403 },
        ),
      ),
    );
    const url = await redirectUrlOf(
      signInWithRole(undefined, form({ role: "district_admin", email: "ops@aivolearning.com", password: "pw" })),
    );
    expect(url).toBe("/platform-handoff");
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
    expect(cookieStore.has(PLATFORM_NOTICE_COOKIE)).toBe(true);
  });
});
