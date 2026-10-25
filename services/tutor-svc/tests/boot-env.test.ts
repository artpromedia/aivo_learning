/**
 * IX03 item 1 — tutor-svc refuses to boot in production/staging when the
 * aivo-enterprise-flags ConfigMap never mounted (AIVO_FEATURE_RESPONSIBLE_AI_
 * GUARDRAILS absent or not boolean-shaped). An explicit "false" is a legal
 * operator kill-switch and boots. Env is injected — process.env is untouched.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  GUARDRAIL_FLAG_ENV,
  TutorBootEnvError,
  assertTutorBootEnv,
} from "../src/boot-env.js";

describe("assertTutorBootEnv (guardrail flag mount proof)", () => {
  it("production + flag unset -> refuses", () => {
    assert.throws(
      () => assertTutorBootEnv({ NODE_ENV: "production" }),
      (err: unknown) => {
        assert.ok(err instanceof TutorBootEnvError);
        assert.match(
          err.message,
          /aivo-enterprise-flags ConfigMap never mounted/,
        );
        return true;
      },
    );
  });

  it("ENV=production + flag unset -> refuses", () => {
    assert.throws(
      () => assertTutorBootEnv({ ENV: "production" }),
      TutorBootEnvError,
    );
  });

  it("staging + flag unset -> refuses", () => {
    assert.throws(
      () => assertTutorBootEnv({ NODE_ENV: "staging" }),
      TutorBootEnvError,
    );
  });

  it("production + blank flag -> refuses", () => {
    assert.throws(
      () =>
        assertTutorBootEnv({
          NODE_ENV: "production",
          [GUARDRAIL_FLAG_ENV]: "  ",
        }),
      /is not set/,
    );
  });

  it('production + "true" -> boots', () => {
    assert.doesNotThrow(() =>
      assertTutorBootEnv({
        NODE_ENV: "production",
        [GUARDRAIL_FLAG_ENV]: "true",
      }),
    );
  });

  for (const value of ["false", "FALSE", "0", "no", "off", " False "]) {
    it(`production + explicit kill-switch ${JSON.stringify(value)} -> boots`, () => {
      assert.doesNotThrow(() =>
        assertTutorBootEnv({
          NODE_ENV: "production",
          [GUARDRAIL_FLAG_ENV]: value,
        }),
      );
    });
  }

  for (const value of ["1", "yes", "on", "TRUE"]) {
    it(`staging + truthy spelling ${JSON.stringify(value)} -> boots`, () => {
      assert.doesNotThrow(() =>
        assertTutorBootEnv({ ENV: "staging", [GUARDRAIL_FLAG_ENV]: value }),
      );
    });
  }

  for (const value of ["maybe", "enabled", "2", "tru"]) {
    it(`production + non-boolean ${JSON.stringify(value)} -> refuses`, () => {
      assert.throws(
        () =>
          assertTutorBootEnv({
            NODE_ENV: "production",
            [GUARDRAIL_FLAG_ENV]: value,
          }),
        /is not a boolean/,
      );
    });
  }

  it("dev/test + flag unset -> boots", () => {
    assert.doesNotThrow(() => assertTutorBootEnv({}));
    assert.doesNotThrow(() => assertTutorBootEnv({ NODE_ENV: "development" }));
    assert.doesNotThrow(() => assertTutorBootEnv({ NODE_ENV: "test" }));
  });

  it("dev + garbage value -> boots (only prod-like pods prove the mount)", () => {
    assert.doesNotThrow(() =>
      assertTutorBootEnv({
        NODE_ENV: "development",
        [GUARDRAIL_FLAG_ENV]: "maybe",
      }),
    );
  });
});
