/**
 * helpers/learner-session.yaml lets a flow resume the learner session the
 * previous flow left instead of signing in again. That trades isolation for
 * time, so it is held to the flows where the trade is safe: ones that only
 * read as the learner. These tests pin who may use it and what it does.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const maestro = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.maestro");
const read = (rel: string) => readFileSync(path.join(maestro, rel), "utf8");
const body = (source: string) => source.slice(source.indexOf("\n---\n") + 5);
const code = (source: string) => source.split("\n").filter((line) => !/^\s*#/.test(line)).join("\n");

const RESUMING = [
  "deeplink-homework-assignment.yaml",
  "deeplink-homework-assignment-scheme.yaml",
  "deeplink-learner-quiz-cold.yaml",
  "deeplink-learner-quiz-cold-scheme.yaml",
  "deeplink-learner-quiz-warm.yaml",
  "deeplink-stage-homework-mode.yaml",
];

test("only the read-only learner deep-link checks resume a learner session", () => {
  const users = readdirSync(path.join(maestro, "flows"))
    .filter((file) => file.endsWith(".yaml") && code(read(`flows/${file}`)).includes("helpers/learner-session.yaml"))
    .sort();
  assert.deepEqual(users, [...RESUMING].sort());
  for (const file of RESUMING) {
    const flow = code(body(read(`flows/${file}`)));
    assert.equal(flow.match(/file: \.\.\/helpers\/learner-session\.yaml/g)?.length, 1, `${file} calls the helper once`);
    assert.ok(!flow.includes("helpers/learner-sign-in.yaml"), `${file} does not also sign in`);
    assert.match(flow.trimStart(), /^- runFlow:\s*\n\s*file: \.\.\/helpers\/learner-session\.yaml/, `${file} starts with the helper`);
    // Reads only: after the session it opens a link and looks. Nothing is typed, toggled or submitted.
    const after = flow.slice(flow.indexOf("PIN_D4"));
    assert.doesNotMatch(after, /^\s*- (?:tapOn|inputText|eraseText|longPressOn|doubleTapOn|pressKey|setAirplaneMode|toggleAirplaneMode|setLocation)\b/m, `${file} must not act as the learner`);
    assert.match(after, /^- openLink/m, `${file} is a deep-link check`);
  }
  // The flows whose subject is the sign-in, a clean device or the learner's own writes keep the full sign-in.
  for (const file of ["login-learner.yaml", "learner-lesson-complete.yaml", "learner-lesson-complete-recovery.yaml", "rbac-learner-denied-parent-billing.yaml", "deeplink-wrong-role-recovery.yaml"]) {
    const flow = code(read(`flows/${file}`));
    assert.ok(flow.includes("helpers/learner-sign-in.yaml"), `${file} signs in cleanly`);
  }
});

test("the helper relaunches without clearing state, waits for a root, and signs in cleanly unless the learner shell came up", () => {
  const helper = code(body(read("helpers/learner-session.yaml")));
  assert.match(read("helpers/learner-session.yaml"), /^appId: /m);
  // A plain relaunch: stored session kept, previous screen dropped.
  assert.match(helper, /^- launchApp\s*$/m);
  assert.doesNotMatch(helper, /clearState|clearKeychain|stopApp|inputText|tapOn/);
  // The wait outlasts a cold start and never fails the flow by itself.
  assert.match(helper, /- extendedWaitUntil:\s*\n\s*visible:\s*\n\s*id: "\(shell-body-learner\|auth-signed-out-root\|auth-signed-in-shell\|auth-legacy-screen\|auth-pin-screen\)"\s*\n\s*timeout: 45000\s*\n\s*optional: true/);
  // Resumed only on the learner's own shell…
  assert.match(helper, /- runFlow:\s*\n\s*when:\s*\n\s*visible:\s*\n\s*id: "shell-body-learner"\s*\n\s*commands:\s*\n\s*- evalScript: '\$\{output\.learnerResumed = true\}'/);
  // …and anything else is the full sign-in, which clears the device first.
  assert.match(helper, /- runFlow:\s*\n\s*when:\s*\n\s*true: '\$\{output\.learnerResumed != true\}'\s*\n\s*file: learner-sign-in\.yaml\s*$/);
  assert.match(helper.trimStart(), /^- evalScript: '\$\{output\.learnerResumed = false\}'/, "the flag starts false in every flow");
  const signIn = code(read("helpers/learner-sign-in.yaml"));
  assert.match(code(read("helpers/adult-sign-in.yaml")), /- launchApp:\s*\n\s*clearState: true\s*\n\s*clearKeychain: true/);
  assert.match(signIn, /file: adult-sign-in\.yaml/);
  // Every learner sign-in in the suite is the fixture learner, which is what makes a restored learner shell that learner's.
  for (const file of readdirSync(path.join(maestro, "flows")).filter((f) => f.endsWith(".yaml"))) {
    const flow = code(read(`flows/${file}`));
    for (const match of flow.matchAll(/auth-learner-profile-\$\{([A-Z_]+)\}/g)) assert.equal(match[1], "MAESTRO_LEARNER_ID", `${file} signs in a different learner`);
  }
  for (const match of signIn.matchAll(/auth-learner-profile-\$\{([A-Z_]+)\}/g)) assert.equal(match[1], "MAESTRO_LEARNER_ID");
});
