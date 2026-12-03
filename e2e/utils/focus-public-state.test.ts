import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FOCUS_PUBLIC_STATE_ENV, focusPublicState } from "./focus-public-state.ts";

describe("focusPublicState", () => {
  it("returns the declared state", () => {
    assert.equal(focusPublicState({ [FOCUS_PUBLIC_STATE_ENV]: "available" }), "available");
    assert.equal(focusPublicState({ [FOCUS_PUBLIC_STATE_ENV]: "unavailable" }), "unavailable");
  });

  it("accepts surrounding space and letter case, as a workflow input may carry them", () => {
    assert.equal(focusPublicState({ [FOCUS_PUBLIC_STATE_ENV]: " Available\n" }), "available");
    assert.equal(focusPublicState({ [FOCUS_PUBLIC_STATE_ENV]: "UNAVAILABLE" }), "unavailable");
  });

  it("refuses to pick a state when none was declared", () => {
    assert.throws(() => focusPublicState({}), /E2E_FOCUS_PUBLIC_STATE must be "available" or "unavailable".*It is not set\./s);
    assert.throws(() => focusPublicState({ [FOCUS_PUBLIC_STATE_ENV]: "" }), /It is not set\./);
    assert.throws(() => focusPublicState({ [FOCUS_PUBLIC_STATE_ENV]: "   " }), /It is not set\./);
  });

  it("refuses a value that is not one of the two states, without echoing it", () => {
    for (const value of ["true", "on", "1", "either", "available,unavailable"]) {
      assert.throws(
        () => focusPublicState({ [FOCUS_PUBLIC_STATE_ENV]: value }),
        (error: unknown) => {
          assert.ok(error instanceof Error);
          assert.match(error.message, /The value given is neither\./);
          assert.equal(error.message.includes(`"${value}"`), false);
          return true;
        },
      );
    }
  });

  it("reads the process environment by default", () => {
    const before = process.env[FOCUS_PUBLIC_STATE_ENV];
    try {
      process.env[FOCUS_PUBLIC_STATE_ENV] = "unavailable";
      assert.equal(focusPublicState(), "unavailable");
      delete process.env[FOCUS_PUBLIC_STATE_ENV];
      assert.throws(() => focusPublicState(), /It is not set\./);
    } finally {
      if (before === undefined) delete process.env[FOCUS_PUBLIC_STATE_ENV];
      else process.env[FOCUS_PUBLIC_STATE_ENV] = before;
    }
  });
});
