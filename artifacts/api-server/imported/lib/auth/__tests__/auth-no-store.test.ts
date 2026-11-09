/**
 * /signin cache posture (red-team §E defense-in-depth): every auth-wizard
 * document is served private/no-store so no HTTP or client cache can ever
 * satisfy a /signin navigation after sign-in without consulting the server
 * guard. (BFCache is a separate vector — owned by AuthRouteReentryGuard —
 * so this header is necessary but deliberately not sufficient.)
 */
import { describe, it, expect } from "vitest";
import { NextRequest, type NextResponse } from "next/server";
import { middleware, CANONICAL_APP_HOST } from "@/middleware";

const req = (url: string) => {
  const host = new URL(url).host;
  return new NextRequest(url, { method: "GET", headers: { host } });
};

const runMiddleware = async (r: NextRequest): Promise<NextResponse> =>
  (middleware as unknown as (r: NextRequest) => NextResponse | Promise<NextResponse>)(r);

const NO_STORE = "private, no-store, max-age=0, must-revalidate";

describe("auth-wizard no-store headers", () => {
  it.each(["/signin", "/signin/email", "/signin/email/verify", "/signin/password", "/signin/verify"])(
    "GET %s is served private/no-store",
    async (path) => {
      const res = await runMiddleware(req(`https://${CANONICAL_APP_HOST}${path}`));
      expect(res.headers.get("cache-control")).toBe(NO_STORE);
    },
  );

  it("a locale-prefixed auth path keeps the posture through the rewrite", async () => {
    const res = await runMiddleware(req(`https://${CANONICAL_APP_HOST}/es/signin/email`));
    expect(res.headers.get("cache-control")).toBe(NO_STORE);
  });

  it("non-auth surfaces are not blanket-no-stored by the middleware", async () => {
    for (const path of ["/parent/home", "/", "/welcome"]) {
      const res = await runMiddleware(req(`https://${CANONICAL_APP_HOST}${path}`));
      expect(res.headers.get("cache-control")).not.toBe(NO_STORE);
    }
  });
});
