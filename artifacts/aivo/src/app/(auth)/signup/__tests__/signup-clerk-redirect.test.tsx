/**
 * ADR 0022 Phase 6 route guard: with the Clerk rollout on (dual/clerk), the
 * legacy public /signup page redirects to the unified start's SIGNUP framing
 * (?intent=signup — the explicit create-account door) — preserving the plan +
 * validated returnTo context — while legacy mode still renders it.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const e = new Error("NEXT_REDIRECT") as Error & { digest?: string };
    e.digest = `NEXT_REDIRECT;replace;${url}`;
    throw e;
  },
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: async () => null,
}));
vi.mock("@/components/auth/SignupForm", () => ({ SignupForm: () => null }));
vi.mock("@/components/auth/AuthShell", () => ({
  AuthShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  AuthAside: () => null,
}));

import SignupPage from "../page";

const params = (v: { returnTo?: string; plan?: string } = {}) => Promise.resolve(v);

async function redirectTargetOf(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (e) {
    const digest = (e as { digest?: string }).digest ?? "";
    if (!digest.startsWith("NEXT_REDIRECT")) throw e;
    return digest.split(";")[2] ?? "";
  }
}

beforeEach(() => {
  delete process.env.AUTH_PROVIDER;
});
afterEach(() => {
  delete process.env.AUTH_PROVIDER;
});

describe("/signup under the Clerk rollout", () => {
  it("redirects to the signup-framed unified start in clerk mode", async () => {
    process.env.AUTH_PROVIDER = "clerk";
    expect(await redirectTargetOf(() => SignupPage({ searchParams: params() }))).toBe(
      "/signin?intent=signup",
    );
  });

  it("redirects in dual mode too (deterministic dual rule)", async () => {
    process.env.AUTH_PROVIDER = "dual";
    expect(await redirectTargetOf(() => SignupPage({ searchParams: params() }))).toBe(
      "/signin?intent=signup",
    );
  });

  it("preserves plan and a validated returnTo through the redirect", async () => {
    process.env.AUTH_PROVIDER = "clerk";
    const target = await redirectTargetOf(() =>
      SignupPage({ searchParams: params({ plan: "pro", returnTo: "/parent/home" }) }),
    );
    expect(target).toBe(
      `/signin?intent=signup&plan=pro&returnTo=${encodeURIComponent("/parent/home")}`,
    );
  });

  it("drops an unsafe returnTo from the redirect", async () => {
    process.env.AUTH_PROVIDER = "dual";
    const target = await redirectTargetOf(() =>
      SignupPage({ searchParams: params({ returnTo: "https://evil.example/x" }) }),
    );
    expect(target).toBe("/signin?intent=signup");
  });

  it("still renders the signup page in legacy mode", async () => {
    process.env.AUTH_PROVIDER = "legacy";
    const element = await SignupPage({ searchParams: params() });
    expect(element).toBeTruthy();
  });
});
