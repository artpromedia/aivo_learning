import { describe, it, expect } from "vitest";
import { NextRequest, type NextResponse } from "next/server";
import { middleware, CANONICAL_APP_HOST } from "@/middleware";

const session = "00000000-0000-4000-8000-000000000001";
const run = (pathname: string, method = "POST") =>
  (middleware as unknown as (req: NextRequest) => NextResponse | Promise<NextResponse>)(new NextRequest(
    `https://${CANONICAL_APP_HOST}${pathname}?fixture=1`,
    { method, headers: { host: CANONICAL_APP_HOST, cookie: "aivo_session=synthetic-fixture" }, ...(method === "POST" ? { body: "{}" } : {}) },
  ));

describe("lesson-shell canonical HTTP cutover (not a qualification test)", () => {
  it.each(["prepare", "homework/intake", session, `${session}/answer`, `${session}/event`, `${session}/pause`,
    `${session}/response-method`, `${session}/complete`, `${session}/abandon`, `${session}/explainer`, `${session}/explainer/events`, `${session}/summary`])(
    "rewrites legacy %s to canonical authority without a local fallback",
    async (path) => {
      const res = await run(`/api/lesson-shell/${path}`);
      const rewritten = new URL(res.headers.get("x-middleware-rewrite")!);
      expect(rewritten.pathname).toBe(`/api/bff/learning/api/learning/lesson-shell/${path}`);
      expect(rewritten.searchParams.get("fixture")).toBe("1");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    },
  );

  it("also cuts over locale-prefixed session URLs, not just unprefixed URLs", async () => {
    const res = await run(`/es/api/lesson-shell/${session}/answer`);
    expect(new URL(res.headers.get("x-middleware-rewrite")!).pathname).toBe(`/api/bff/learning/api/learning/lesson-shell/${session}/answer`);
    expect(res.headers.get("x-middleware-request-x-aivo-locale")).toBe("es");
  });

  it.each(["/api/lesson-shell/tutors", `/api/lesson-shell/ledger/${session}`, `/api/lesson-shell/summaries/${session}`,
    `/api/bff/learning/api/learning/lesson-shell/${session}`, "/api/parent/home"])(
    "does not cut over historical roll-ups, static catalog or unrelated %s", async path => {
      expect((await run(path, "GET")).headers.get("x-middleware-rewrite")).toBeNull();
    },
  );
});
