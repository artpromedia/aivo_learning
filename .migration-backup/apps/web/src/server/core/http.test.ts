import { describe, it, expect } from "vitest";
import { NextResponse } from "next/server";
import { guard, HttpDomainError } from "./http";

class FakeTypedError extends HttpDomainError {
  toResponse(): NextResponse {
    return NextResponse.json({ error: "fake-typed-error", detail: "test" }, { status: 418 });
  }
}

describe("guard() + HttpDomainError", () => {
  it("passes a successful handler's response through unchanged", async () => {
    const res = await guard(async () => NextResponse.json({ status: "success", data: 1 }));
    expect(res.status).toBe(200);
  });

  it("a plain thrown Error still maps to the generic 500 (unchanged behavior)", async () => {
    const res = await guard(async () => {
      throw new Error("boom");
    });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error.code).toBe("INTERNAL");
  });

  it("honors a thrown HttpDomainError's OWN response/status, from any call depth", async () => {
    async function nestedThreeDeep(): Promise<never> {
      const helper = async (): Promise<never> => {
        throw new FakeTypedError("nested");
      };
      return helper();
    }
    const res = await guard(async () => {
      await nestedThreeDeep();
      return NextResponse.json({ status: "success" }); // unreachable
    });
    expect(res.status).toBe(418);
    const body = await res.json();
    expect(body).toEqual({ error: "fake-typed-error", detail: "test" });
    // guard() still tags the correlation header, exactly like the 500 path.
    expect(res.headers.get("x-correlation-id")).toBeTruthy();
  });
});
