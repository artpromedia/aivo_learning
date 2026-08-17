/**
 * ADR 0022 Phase 6 — auth-provider rollout switch matrix. The parse must fail
 * toward legacy (a typo can never dark-launch Clerk) and the web gate must
 * require BOTH the rollout switch and the publishable key.
 */
import { describe, it, expect } from "vitest";
import { authProviderMode, clientAuthMode, clerkSmsEnabled, clerkWebEnabled, isClerkUiMode } from "../provider-mode";

const env = (vars: Record<string, string | undefined>): NodeJS.ProcessEnv =>
  vars as NodeJS.ProcessEnv;

describe("authProviderMode", () => {
  it.each([
    [undefined, "legacy"],
    ["", "legacy"],
    ["legacy", "legacy"],
    ["dual", "dual"],
    ["clerk", "clerk"],
    ["CLERK", "clerk"],
    [" Dual ", "dual"],
  ] as const)("AUTH_PROVIDER=%j → %s", (raw, expected) => {
    expect(authProviderMode(env({ AUTH_PROVIDER: raw }))).toBe(expected);
  });

  it.each(["clerc", "duel", "legasy", "on", "true", "1", "clerk,dual"])(
    "typo %j falls back to legacy (never dark-launches)",
    (raw) => {
      expect(authProviderMode(env({ AUTH_PROVIDER: raw }))).toBe("legacy");
    },
  );
});

describe("clientAuthMode", () => {
  const saved = process.env.NEXT_PUBLIC_AUTH_PROVIDER;
  it("parses NEXT_PUBLIC_AUTH_PROVIDER with the same rules", () => {
    try {
      process.env.NEXT_PUBLIC_AUTH_PROVIDER = "dual";
      expect(clientAuthMode()).toBe("dual");
      process.env.NEXT_PUBLIC_AUTH_PROVIDER = "clerkk";
      expect(clientAuthMode()).toBe("legacy");
      delete process.env.NEXT_PUBLIC_AUTH_PROVIDER;
      expect(clientAuthMode()).toBe("legacy");
    } finally {
      if (saved === undefined) delete process.env.NEXT_PUBLIC_AUTH_PROVIDER;
      else process.env.NEXT_PUBLIC_AUTH_PROVIDER = saved;
    }
  });
});

describe("clerkWebEnabled", () => {
  it("requires BOTH a non-legacy mode and the publishable key", () => {
    expect(clerkWebEnabled(env({ AUTH_PROVIDER: "clerk" }))).toBe(false);
    expect(clerkWebEnabled(env({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x" }))).toBe(false);
    expect(
      clerkWebEnabled(env({ AUTH_PROVIDER: "legacy", NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x" })),
    ).toBe(false);
    expect(
      clerkWebEnabled(env({ AUTH_PROVIDER: "dual", NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_x" })),
    ).toBe(true);
    expect(
      clerkWebEnabled(env({ AUTH_PROVIDER: "clerk", NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_y" })),
    ).toBe(true);
  });
});

describe("isClerkUiMode", () => {
  it("is on for dual and clerk only", () => {
    expect(isClerkUiMode("legacy")).toBe(false);
    expect(isClerkUiMode("dual")).toBe(true);
    expect(isClerkUiMode("clerk")).toBe(true);
  });
});

describe("clerkSmsEnabled", () => {
  const env = (vars: Record<string, string | undefined>) => vars as NodeJS.ProcessEnv;
  it("is an explicit opt-in — absent, empty, or anything but 'true' stays OFF", () => {
    expect(clerkSmsEnabled(env({}))).toBe(false);
    expect(clerkSmsEnabled(env({ CLERK_SMS_ENABLED: "" }))).toBe(false);
    expect(clerkSmsEnabled(env({ CLERK_SMS_ENABLED: "false" }))).toBe(false);
    expect(clerkSmsEnabled(env({ CLERK_SMS_ENABLED: "1" }))).toBe(false);
    expect(clerkSmsEnabled(env({ CLERK_SMS_ENABLED: "true" }))).toBe(true);
    expect(clerkSmsEnabled(env({ CLERK_SMS_ENABLED: " TRUE " }))).toBe(true);
  });
});
