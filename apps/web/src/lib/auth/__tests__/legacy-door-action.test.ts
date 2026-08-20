/**
 * WS-5 — legacy-door sign-in action routing (design contract spec/05):
 *
 *  - failures from the /signin/legacy form return to /signin/legacy (never
 *    the Clerk start screen, where the error would silently vanish);
 *  - 403 clerk_required is a TYPED transition: the password was verified,
 *    NO legacy session is written, the user is redirected to the
 *    right-password-wrong-door notice, the org name rides the sealed cookie,
 *    and the raw email never appears in any URL;
 *  - the Clerk-start door keeps its existing /signin failure redirects.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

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

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const e = new Error("NEXT_REDIRECT") as Error & { digest?: string; url?: string };
    e.digest = `NEXT_REDIRECT;replace;${url}`;
    e.url = url;
    throw e;
  },
}));

vi.mock("@/server/db/client", () => ({
  getDb: async () => {
    throw new Error("db must not be touched by the sign-in action");
  },
}));

import { signInWithRole } from "../actions";
import { SESSION_COOKIE } from "../session";
import { LEGACY_NOTICE_COOKIE, readLegacyNotice } from "../legacy-notice";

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

function stubIdentity(status: number, body: Record<string, unknown>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    })),
  );
}

beforeEach(() => {
  cookieStore.clear();
  process.env.IDENTITY_SVC_URL = "http://identity.test";
  vi.unstubAllGlobals();
});

describe("legacy-door failure routing", () => {
  it("wrong password from /signin/legacy returns to /signin/legacy", async () => {
    stubIdentity(401, { error: "Invalid credentials" });
    const url = await redirectUrlOf(
      signInWithRole(
        undefined,
        form({ role: "parent", door: "legacy", email: "p@example.com", password: "wrong" }),
      ),
    );
    expect(url.startsWith("/signin/legacy?")).toBe(true);
    expect(url).toContain("error=login_failed");
    expect(url).not.toContain("example.com");
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
  });

  it("missing credentials from the legacy door stay on the legacy door, keeping returnTo", async () => {
    const url = await redirectUrlOf(
      signInWithRole(
        undefined,
        form({ role: "parent", door: "legacy", email: "", password: "", returnTo: "/dashboard" }),
      ),
    );
    expect(url.startsWith("/signin/legacy?")).toBe(true);
    expect(url).toContain("error=missing_credentials");
    expect(url).toContain("returnTo=%2Fdashboard");
  });

  it("the Clerk-start door keeps its /signin failure redirect", async () => {
    stubIdentity(401, { error: "Invalid credentials" });
    const url = await redirectUrlOf(
      signInWithRole(undefined, form({ role: "parent", email: "p@example.com", password: "x" })),
    );
    expect(url.startsWith("/signin?")).toBe(true);
    expect(url).toContain("error=login_failed");
  });
});

describe("403 clerk_required — right password, wrong door", () => {
  it("redirects to the typed notice, seals the org, writes no session, leaks no email", async () => {
    stubIdentity(403, {
      error: "clerk_required",
      message: "This account signs in with the new Aivo sign-in experience.",
      org: "Riverside Unified",
    });
    const url = await redirectUrlOf(
      signInWithRole(
        undefined,
        form({
          role: "teacher",
          door: "legacy",
          email: "teacher@riverside.example",
          password: "correct-password",
          returnTo: "/classes",
        }),
      ),
    );
    expect(url.startsWith("/signin/legacy?")).toBe(true);
    expect(url).toContain("notice=clerk_required");
    expect(url).toContain("returnTo=%2Fclasses");
    // The raw email never enters the URL.
    expect(url).not.toContain("riverside.example");
    expect(url).not.toContain("teacher%40");
    // No legacy session was issued.
    expect(cookieStore.has(SESSION_COOKIE)).toBe(false);
    // The org travels sealed, not in the URL — and reads back verbatim.
    expect(cookieStore.has(LEGACY_NOTICE_COOKIE)).toBe(true);
    const notice = await readLegacyNotice();
    expect(notice).not.toBeNull();
    expect(notice?.org).toBe("Riverside Unified");
  });

  it("clerk_required without an org still transitions (generic notice)", async () => {
    stubIdentity(403, { error: "clerk_required" });
    const url = await redirectUrlOf(
      signInWithRole(
        undefined,
        form({ role: "parent", door: "legacy", email: "p@example.com", password: "correct" }),
      ),
    );
    expect(url).toContain("notice=clerk_required");
    const notice = await readLegacyNotice();
    expect(notice?.org).toBeNull();
  });

  it("a non-clerk_required 403 does NOT transition — generic failure on the same door", async () => {
    stubIdentity(403, { error: "Account has been deactivated. Contact support." });
    const url = await redirectUrlOf(
      signInWithRole(
        undefined,
        form({ role: "parent", door: "legacy", email: "p@example.com", password: "correct" }),
      ),
    );
    expect(url.startsWith("/signin/legacy?")).toBe(true);
    expect(url).toContain("error=login_failed");
    expect(cookieStore.has(LEGACY_NOTICE_COOKIE)).toBe(false);
  });
});
