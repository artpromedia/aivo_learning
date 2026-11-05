/**
 * Red team 4 Nov 2026 — platform admin console.
 *
 *   P1 #2  open redirect after sign-in: `next=/\evil.example` passed the old
 *          `startsWith("/") && !startsWith("//")` check and
 *          `new URL("/\\evil.example", origin)` lands on https://evil.example/.
 *   S5     with Cloudflare Access enforcement off, a client-sent
 *          `x-aivo-cf-access-email` reached route handlers and was written
 *          into audit records unchecked; production could run with
 *          enforcement off.
 *   CSRF   unsafe requests from another origin reached the routes.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const txCalls: { next: string }[] = [];
vi.mock("@/lib/auth/sso", async (orig) => {
  const real = (await orig()) as Record<string, unknown>;
  return {
    ...real,
    platformSsoConfigured: () => true,
    buildTxCookie: async (claims: { next: string }) => {
      txCalls.push(claims);
      return { name: "aivo_platform_sso_tx", value: "tx", options: { httpOnly: true, path: "/" } };
    },
  };
});

import { safeNextPath } from "@/lib/auth/safe-next";
import { productionPostureProblems } from "@/lib/env";
import { middleware } from "@/middleware";

const env = (o: Record<string, string>) => o as unknown as NodeJS.ProcessEnv;

describe("P1 #2: post-sign-in redirect stays on this origin", () => {
  it("refuses the backslash host-switch and other off-origin forms", () => {
    for (const bad of [
      "/\\evil.example",
      "/\\/evil.example",
      "//evil.example",
      "https://evil.example/",
      "javascript:alert(1)",
      "/\t/evil.example",
      "/\n/evil.example",
      "",
      "platform",
    ]) {
      expect(safeNextPath(bad), JSON.stringify(bad)).toBe("/platform");
    }
  });

  it("keeps a real in-app path, query and fragment", () => {
    expect(safeNextPath("/platform/tenants?filter=pending#top")).toBe("/platform/tenants?filter=pending#top");
    // An encoded backslash is a literal path character, not a separator.
    expect(new URL(safeNextPath("/%5Cevil.example"), "https://admin.aivolearning.com").host).toBe("admin.aivolearning.com");
  });

  it("the SSO start route stores only a safe next in the transaction", async () => {
    process.env.PLATFORM_SSO_AUTHORIZE_URL = "https://idp.example/authorize";
    process.env.PLATFORM_SSO_CLIENT_ID = "client";
    txCalls.length = 0;
    const { GET } = await import("@/app/api/auth/sso/start/route");
    await GET(
      new NextRequest("https://admin.aivolearning.com/api/auth/sso/start?next=%2F%5Cevil.example", {
        headers: { host: "admin.aivolearning.com" },
      }),
    );
    expect(txCalls).toHaveLength(1);
    expect(txCalls[0].next).toBe("/platform");
    const resolved = new URL(txCalls[0].next, "https://admin.aivolearning.com");
    expect(resolved.host).toBe("admin.aivolearning.com");
  });
});

describe("S5: edge identity headers come only from a verified Access assertion", () => {
  beforeEach(() => {
    delete process.env.CF_ACCESS_ENFORCE;
  });

  it("strips a client-sent x-aivo-cf-access-email while enforcement is off", async () => {
    const res = await middleware(
      new NextRequest("https://admin.aivolearning.com/platform", {
        headers: { host: "admin.aivolearning.com", "x-aivo-cf-access-email": "ceo@aivolearning.com", "x-aivo-cf-anything": "x" },
      }),
    );
    // Next.js encodes the forwarded request headers on the middleware response.
    // Without an override list the route would see the raw client headers,
    // spoofed email included (the old behaviour), so the list must exist.
    const overridden = (res.headers.get("x-middleware-override-headers") ?? "").split(",").filter(Boolean);
    expect(overridden).toContain("host");
    expect(overridden).not.toContain("x-aivo-cf-access-email");
    expect(overridden).not.toContain("x-aivo-cf-anything");
    expect(res.headers.get("x-middleware-request-x-aivo-cf-access-email")).toBeNull();
    expect(res.headers.get("x-middleware-request-x-aivo-cf-anything")).toBeNull();
  });

  it("strips it on health paths too", async () => {
    const res = await middleware(
      new NextRequest("http://10.0.0.5:3000/api/health", { headers: { host: "10.0.0.5:3000", "x-aivo-cf-access-email": "x@y.z" } }),
    );
    expect(res.headers.get("x-middleware-request-x-aivo-cf-access-email")).toBeNull();
    expect((res.headers.get("x-middleware-override-headers") ?? "").split(",")).toContain("host");
  });
});

describe("S5: production readiness requires Cloudflare Access enforcement", () => {
  it("a production pod with enforcement off is not ready", () => {
    expect(productionPostureProblems(env({ NODE_ENV: "production" }))).toEqual(["cf_access_enforcement_off"]);
    expect(productionPostureProblems(env({ NODE_ENV: "production", AIVO_DEPLOY_ENV: "production", CF_ACCESS_ENFORCE: "false" }))).toEqual([
      "cf_access_enforcement_off",
    ]);
  });

  it("enforcement on with a team domain is ready; staging and dev are exempt", () => {
    expect(
      productionPostureProblems(env({ NODE_ENV: "production", CF_ACCESS_ENFORCE: "true", CF_ACCESS_TEAM_DOMAIN: "aivo.cloudflareaccess.com" })),
    ).toEqual([]);
    expect(productionPostureProblems(env({ NODE_ENV: "production", AIVO_DEPLOY_ENV: "staging" }))).toEqual([]);
    expect(productionPostureProblems(env({ NODE_ENV: "development" }))).toEqual([]);
  });

  it("the /api/ready route answers 503 with the posture problem", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CF_ACCESS_ENFORCE", "false");
    const { GET } = await import("@/app/api/ready/route");
    const res = GET();
    expect(res.status).toBe(503);
    expect((await res.json()).problems).toContain("cf_access_enforcement_off");
    vi.unstubAllEnvs();
  });
});

describe("CSRF: unsafe requests must come from the console's own origin", () => {
  const post = (origin?: string, site?: string) =>
    middleware(
      new NextRequest("https://admin.aivolearning.com/api/auth/logout", {
        method: "POST",
        headers: {
          host: "admin.aivolearning.com",
          ...(origin ? { origin } : {}),
          ...(site ? { "sec-fetch-site": site } : {}),
        },
      }),
    );

  it("refuses another origin, including a same-site sibling", async () => {
    expect((await post("https://evil.example")).status).toBe(403);
    expect((await post("https://app.aivolearning.com", "same-site")).status).toBe(403);
    expect((await post("null")).status).toBe(403);
    expect((await post(undefined, "cross-site")).status).toBe(403);
  });

  it("lets the console's own origin through", async () => {
    expect((await post("https://admin.aivolearning.com", "same-origin")).status).not.toBe(403);
  });
});
