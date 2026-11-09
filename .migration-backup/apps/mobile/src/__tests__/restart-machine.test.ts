import { test } from "node:test";
import assert from "node:assert/strict";
import {
  pendingFlagStillRelevant,
  pendingFlagValue,
  performRestart,
  planRestart,
} from "../restartMachine.ts";

/**
 * The RTL/LTR restart state machine (unified-i18n Wave 8). The component only
 * renders these decisions; the machine itself is proven here: direction
 * detection both ways, persist-before-reload ordering, the honest dev path
 * when automatic reload is unavailable or fails, and the "later" reminder
 * flag's lifecycle.
 */

test("LTR → RTL: committing Arabic on an LTR layout needs a restart with RTL copy", () => {
  const plan = planRestart("ar", false);
  assert.equal(plan.needed, true);
  assert.equal(plan.targetDirection, "rtl");
  assert.equal(plan.bodyKey, "bodyToRtl");
});

test("RTL → LTR: committing Spanish on an RTL layout needs a restart with LTR copy", () => {
  const plan = planRestart("es", true);
  assert.equal(plan.needed, true);
  assert.equal(plan.targetDirection, "ltr");
  assert.equal(plan.bodyKey, "bodyToLtr");
});

test("no restart when the direction already matches", () => {
  assert.equal(planRestart("ar", true).needed, false);
  assert.equal(planRestart("en", false).needed, false);
  assert.equal(planRestart("hi", false).needed, false);
});

test("restart-now: resume flag is written BEFORE the reload, then reload succeeds", async () => {
  const order: string[] = [];
  const outcome = await performRestart({
    reload: async () => {
      order.push("reload");
    },
    updatesEnabled: true,
    isDev: false,
    setResumeFlag: async () => {
      order.push("flag");
    },
  });
  assert.equal(outcome, "reloaded");
  assert.deepEqual(order, ["flag", "reload"]);
});

test("reloadAsync throwing falls back to the honest dev instruction", async () => {
  const outcome = await performRestart({
    reload: async () => {
      throw new Error("ERR_UPDATES_DISABLED");
    },
    updatesEnabled: true,
    isDev: false,
    setResumeFlag: async () => {},
  });
  assert.equal(outcome, "dev-instruction");
});

test("dev bundles and disabled updates never pretend to restart", async () => {
  let reloaded = 0;
  const reload = async () => {
    reloaded += 1;
  };
  assert.equal(
    await performRestart({ reload, updatesEnabled: true, isDev: true, setResumeFlag: async () => {} }),
    "dev-instruction",
  );
  assert.equal(
    await performRestart({ reload, updatesEnabled: false, isDev: false, setResumeFlag: async () => {} }),
    "dev-instruction",
  );
  assert.equal(reloaded, 0, "reloadAsync must not be called on the dev path");
});

test("a failing resume-flag write never blocks the restart", async () => {
  const outcome = await performRestart({
    reload: async () => {},
    updatesEnabled: true,
    isDev: false,
    setResumeFlag: async () => {
      throw new Error("storage unavailable");
    },
  });
  assert.equal(outcome, "reloaded");
});

test("later → the pending flag stores the direction still waiting to apply", () => {
  assert.equal(pendingFlagValue(planRestart("ar", false)), "rtl");
  assert.equal(pendingFlagValue(planRestart("en", true)), "ltr");
});

test("the pending flag goes stale once the native direction matches", () => {
  // Waiting to flip TO rtl, still on ltr — live.
  assert.equal(pendingFlagStillRelevant("rtl", false), true);
  // The restart happened (native is rtl now) — stale.
  assert.equal(pendingFlagStillRelevant("rtl", true), false);
  assert.equal(pendingFlagStillRelevant("ltr", true), true);
  assert.equal(pendingFlagStillRelevant("ltr", false), false);
  // Garbage never counts as a live reminder.
  assert.equal(pendingFlagStillRelevant("sideways", false), false);
  assert.equal(pendingFlagStillRelevant(null, false), false);
});
