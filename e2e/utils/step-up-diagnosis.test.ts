import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  STEP_UP_DIAGNOSTIC_TIMEOUT_MS,
  collectStepUpStartDiagnostics,
  readBoundedRefusalText,
} from "./step-up-diagnosis.ts";

describe("step-up start diagnostics", () => {
  it("passes an explicit 1 s bound to every waiting locator read and records data-step and visible h1", async () => {
    const seenTimeouts: Array<{ call: string; timeout: number | undefined }> = [];
    const snapshot = await collectStepUpStartDiagnostics({
      journey: "J10 staff controlled pre-link",
      form: {
        isVisible: async () => true,
        getAttribute: async (name, opts) => {
          seenTimeouts.push({ call: `form.getAttribute(${name})`, timeout: opts?.timeout });
          return name === "data-step" ? "enroll" : null;
        },
      },
      codeInput: { count: async () => 1 },
      setupKey: { count: async () => 1 },
      refusal: { isVisible: async () => false },
      proceed: {
        count: async () => 1,
        isDisabled: async (opts) => {
          seenTimeouts.push({ call: "proceed.isDisabled", timeout: opts?.timeout });
          return true;
        },
        getAttribute: async (name, opts) => {
          seenTimeouts.push({ call: `proceed.getAttribute(${name})`, timeout: opts?.timeout });
          return name === "aria-busy" ? "false" : null;
        },
      },
      visibleHeading: {
        count: async () => 1,
        innerText: async (opts) => {
          seenTimeouts.push({ call: "visibleHeading.innerText", timeout: opts?.timeout });
          return "  Set up your authenticator  ";
        },
      },
      clerkDialog: { count: async () => 0 },
      exchangeStatusesAfterClick: [403],
    });

    assert.equal(snapshot.formVisible, true);
    assert.equal(snapshot.dataStep, "enroll");
    assert.equal(snapshot.visibleHeading, "Set up your authenticator");
    assert.equal(snapshot.step, "enroll");
    assert.equal(snapshot.continueButton.disabled, true);
    assert.equal(snapshot.continueButton.ariaBusy, "false");
    assert.deepEqual(snapshot.exchangeResponsesAfterClick, { count: 1, statuses: [403] });
    assert.deepEqual(seenTimeouts, [
      { call: "visibleHeading.innerText", timeout: STEP_UP_DIAGNOSTIC_TIMEOUT_MS },
      { call: "form.getAttribute(data-step)", timeout: STEP_UP_DIAGNOSTIC_TIMEOUT_MS },
      { call: "proceed.isDisabled", timeout: STEP_UP_DIAGNOSTIC_TIMEOUT_MS },
      { call: "proceed.getAttribute(aria-busy)", timeout: STEP_UP_DIAGNOSTIC_TIMEOUT_MS },
    ]);
  });

  it("terminates immediately when every locator is absent and waiting reads reject on timeout", async () => {
    const start = Date.now();
    const rejectMissing = async (opts?: { timeout?: number }): Promise<never> => {
      assert.equal(opts?.timeout, STEP_UP_DIAGNOSTIC_TIMEOUT_MS);
      throw new Error("locator timeout");
    };
    const snapshot = await collectStepUpStartDiagnostics({
      journey: "J10 staff controlled pre-link",
      form: {
        isVisible: async () => false,
        getAttribute: (_name, opts) => rejectMissing(opts),
      },
      codeInput: { count: async () => 0 },
      setupKey: { count: async () => 0 },
      refusal: { isVisible: async () => false },
      proceed: {
        count: async () => 0,
        isDisabled: (opts) => rejectMissing(opts),
        getAttribute: (_name, opts) => rejectMissing(opts),
      },
      visibleHeading: {
        count: async () => 0,
        innerText: (opts) => rejectMissing(opts),
      },
      clerkDialog: { count: async () => 0 },
      exchangeStatusesAfterClick: [],
    });

    assert.ok(Date.now() - start < 500);
    assert.equal(snapshot.formVisible, false);
    assert.equal(snapshot.dataStep, null);
    assert.equal(snapshot.visibleHeading, null);
    assert.equal(snapshot.continueButton.present, false);
    assert.equal(snapshot.continueButton.disabled, null);
    assert.equal(snapshot.continueButton.ariaBusy, null);
  });

  it("bounds refusal banner innerText with the 1 s timeout and returns empty string on failure", async () => {
    let seenTimeout: number | undefined;
    const text = await readBoundedRefusalText({
      innerText: async (opts) => {
        seenTimeout = opts?.timeout;
        return "  Two-step authenticator setup isn't available  ";
      },
    });
    assert.equal(seenTimeout, STEP_UP_DIAGNOSTIC_TIMEOUT_MS);
    assert.equal(text, "Two-step authenticator setup isn't available");

    const fallback = await readBoundedRefusalText({
      innerText: async (opts) => {
        assert.equal(opts?.timeout, STEP_UP_DIAGNOSTIC_TIMEOUT_MS);
        throw new Error("detached");
      },
    });
    assert.equal(fallback, "");
  });
});
