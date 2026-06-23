/**
 * Role-picker demo-login config — when IDENTITY_DEMO_LOGINS is set, the role
 * picker performs a real identity-svc login; otherwise it falls back to the
 * demo session. Verifies the env parsing that gates that.
 */
import { describe, it, expect, afterEach } from "vitest";
import { demoLoginForRole } from "@/lib/auth/demo-login";

const ORIG = process.env.IDENTITY_DEMO_LOGINS;
afterEach(() => {
  if (ORIG === undefined) delete process.env.IDENTITY_DEMO_LOGINS;
  else process.env.IDENTITY_DEMO_LOGINS = ORIG;
});

describe("demoLoginForRole", () => {
  it("returns null when unconfigured (→ falls back to demo session)", () => {
    delete process.env.IDENTITY_DEMO_LOGINS;
    expect(demoLoginForRole("parent")).toBeNull();
  });
  it("returns credentials for a configured role and null for others", () => {
    process.env.IDENTITY_DEMO_LOGINS = JSON.stringify({ parent: { email: "p@x.io", password: "pw" } });
    expect(demoLoginForRole("parent")).toEqual({ email: "p@x.io", password: "pw" });
    expect(demoLoginForRole("teacher")).toBeNull();
  });
  it("tolerates malformed env (→ null, never throws)", () => {
    process.env.IDENTITY_DEMO_LOGINS = "{not json";
    expect(demoLoginForRole("parent")).toBeNull();
  });
});
