import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { coreMiddleware } from "@/middleware";

describe("marketing surface middleware header", () => {
  it.each([
    ["/", "marketing"],
    ["/pricing", "marketing"],
    ["/es/institutions", "marketing"],
    ["/signup", "auth"],
    ["/signin/email/verify", "auth"],
    ["/context", "auth"],
    ["/learner/home", "app"],
  ])("sets the surface for %s", (pathname, expected) => {
    const response = coreMiddleware(new NextRequest(`http://localhost${pathname}`));
    expect(response.headers.get("x-middleware-request-x-aivo-surface")).toBe(expected);
  });
});
