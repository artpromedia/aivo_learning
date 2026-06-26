import { describe, it, expect } from "vitest";
import { evaluateHighRisk } from "@/lib/auth/step-up";
import type { PlatformActor } from "@/lib/auth/rbac";

const admin: PlatformActor = { id: "a", role: "PLATFORM_ADMIN" };
const support: PlatformActor = { id: "s", role: "SUPPORT" };
const NOW = 1_000_000;

describe("high-risk step-up gating (§12)", () => {
  it("blocks a high-risk op with no step-up proof, even for platform_admin", () => {
    const d = evaluateHighRisk("impersonation.start", admin, null, NOW);
    expect(d.allowed).toBe(false);
    if (!d.allowed) expect(d.reason).toBe("step-up-required");
  });

  it("allows a high-risk op with a fresh, scope-matched proof", () => {
    const d = evaluateHighRisk(
      "impersonation.start",
      admin,
      { scope: "user:impersonate", exp: NOW + 60 },
      NOW,
    );
    expect(d.allowed).toBe(true);
  });

  it("rejects an expired step-up proof", () => {
    const d = evaluateHighRisk(
      "tenant.suspend",
      admin,
      { scope: "tenant:suspend", exp: NOW - 1 },
      NOW,
    );
    expect(d.allowed).toBe(false);
    if (!d.allowed) expect(d.reason).toBe("step-up-expired");
  });

  it("rejects a proof minted for a different scope (no scope confusion)", () => {
    const d = evaluateHighRisk(
      "tenant.delete",
      admin,
      { scope: "user:impersonate", exp: NOW + 60 },
      NOW,
    );
    expect(d.allowed).toBe(false);
    if (!d.allowed) expect(d.reason).toBe("scope-mismatch");
  });

  it("blocks when the actor lacks the base permission, before considering step-up", () => {
    const d = evaluateHighRisk(
      "feature_flags.write",
      support,
      { scope: "config:update", exp: NOW + 60 },
      NOW,
    );
    expect(d.allowed).toBe(false);
    if (!d.allowed) expect(d.reason).toBe("missing-permission");
  });

  it("rejects unknown operations", () => {
    const d = evaluateHighRisk("not.a.real.op", admin, null, NOW);
    expect(d.allowed).toBe(false);
    if (!d.allowed) expect(d.reason).toBe("unknown-operation");
  });
});
