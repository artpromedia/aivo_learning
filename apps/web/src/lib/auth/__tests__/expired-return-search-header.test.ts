/**
 * The middleware hands requireRole the page's query string in its own header
 * (x-aivo-search), so an expired session returns the user to
 * /onboarding/contributors?learnerId=… and not to a page that has lost its
 * learner. x-aivo-pathname stays the bare path: the teacher layout compares it
 * exactly. The header is always set, so a value sent by the client is replaced.
 */
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { coreMiddleware } from "@/middleware";

function forwarded(url: string, init?: ConstructorParameters<typeof NextRequest>[1]) {
  const res = coreMiddleware(new NextRequest(url, init));
  return {
    pathname: res.headers.get("x-middleware-request-x-aivo-pathname"),
    search: res.headers.get("x-middleware-request-x-aivo-search"),
  };
}

describe("x-aivo-search", () => {
  it("carries the query string beside the bare pathname", () => {
    expect(forwarded("http://localhost/onboarding/contributors?learnerId=L-1&name=Maya")).toEqual({
      pathname: "/onboarding/contributors",
      search: "?learnerId=L-1&name=Maya",
    });
  });

  it("is empty without a query string", () => {
    expect(forwarded("http://localhost/teacher/students")).toEqual({ pathname: "/teacher/students", search: "" });
  });

  it("replaces a value the client sent", () => {
    const got = forwarded("http://localhost/parent/home", { headers: { "x-aivo-search": "?evil=1" } });
    expect(got.search).toBe("");
  });

  it("is set on a locale-prefixed page too", () => {
    expect(forwarded("http://localhost/es/onboarding/contributors?learnerId=L-1")).toEqual({
      pathname: "/onboarding/contributors",
      search: "?learnerId=L-1",
    });
  });
});
