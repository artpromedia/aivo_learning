/**
 * LTI launch target-origin allowlist.
 *
 * A launch id_token carries an attacker-influenceable target_link_uri, and the
 * launch appends a freshly-signed AIVO session to it. resolveLaunchTarget must
 * refuse any target not on LTI_TARGET_ORIGIN_ALLOWLIST (open-redirect +
 * session-token leak), and refuse the "/" dev default in production.
 */
import { afterEach, describe, expect, it } from "vitest";
import { resolveLaunchTarget } from "../src/routes/lti.js";

const APP = "https://app.aivolearning.com";
const ALLOW = ["https://lms.district.edu", "https://app.aivolearning.com"];

describe("resolveLaunchTarget (production)", () => {
  const prod = { appUrl: APP, allowlist: ALLOW, prod: true };

  it("allows an absolute target on the allowlist", () => {
    expect(resolveLaunchTarget("https://lms.district.edu/course/1", prod)).toBe(
      "https://lms.district.edu/course/1",
    );
  });

  it("resolves a relative target against APP_URL", () => {
    expect(resolveLaunchTarget("/learner/lesson/42", prod)).toBe(
      "https://app.aivolearning.com/learner/lesson/42",
    );
  });

  it("REJECTS a foreign origin", () => {
    expect(resolveLaunchTarget("https://evil.example.com/steal", prod)).toBeNull();
  });

  it("REJECTS a non-TLS target even if the host matches", () => {
    expect(resolveLaunchTarget("http://lms.district.edu/course/1", prod)).toBeNull();
  });

  it("REJECTS the bare '/' dev default when APP_URL is unset", () => {
    expect(resolveLaunchTarget("/", { appUrl: "", allowlist: ALLOW, prod: true })).toBeNull();
  });

  it("resolves '/' to the app root when APP_URL is set", () => {
    expect(resolveLaunchTarget("/", prod)).toBe("https://app.aivolearning.com/");
  });

  it("fails closed when no allowlist is configured", () => {
    expect(resolveLaunchTarget("https://lms.district.edu/x", { appUrl: APP, allowlist: [], prod: true })).toBeNull();
  });

  it("REJECTS a malformed target", () => {
    expect(resolveLaunchTarget("not a url at all ::://", prod)).toBeNull();
  });
});

describe("resolveLaunchTarget (development)", () => {
  const dev = { appUrl: "", allowlist: [], prod: false };
  it("allows the '/' dev default", () => {
    expect(resolveLaunchTarget("/", dev)).toBe("/");
  });
  it("allows any absolute target in dev", () => {
    expect(resolveLaunchTarget("http://localhost:3000/x", dev)).toBe("http://localhost:3000/x");
  });
});

afterEach(() => {
  /* resolveLaunchTarget is pure given explicit opts */
});
