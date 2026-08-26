// =============================================================================
// mobile-release-submit-contract.test.mjs
// -----------------------------------------------------------------------------
// Static assertions over the store-submission seam of mobile-release.yml.
//
// WHY THIS EXISTS — the failure it pins, root-caused from the run logs:
//
//   Runs 30728559396 and 30746372442 built SIGNED artifacts successfully and
//   then died at "EAS submit by EXACT build id" in ~2 seconds. Run
//   30746372442 (track=internal, platform=android) produced Android build
//   f87795bf-f934-40df-bd9b-558dc3519000 with a real .aab, and the entire
//   visible failure was:
//
//       Error: submit command failed.
//       ##[error]eas submit exited 1 for build f87795bf-…
//
//   Two independent defects combined:
//
//   1. THE CAUSE — the step passed `--json` to `eas submit`. That flag does
//      not exist on that command and never has: eas-cli 21.5.0's
//      `commands/submit.js` declares exactly platform, profile, latest, id,
//      path, url, what-to-test, verbose, wait, verbose-fastlane, groups and
//      non-interactive. oclif rejects the unknown flag before any work.
//
//   2. WHY NOBODY COULD SEE IT — eas-cli's EasCommand.catch() prints the
//      SPECIFIC error through `Log.error`, which is `console.log`, i.e.
//      STDOUT; only the generic "<command> command failed." reaches stderr.
//      The step redirected stdout into `eas-submit-<p>.json` and `cat`-ed
//      only the stderr log, so the real message was written to a file nobody
//      printed. A two-second, self-inflicted argument error looked like an
//      opaque store outage.
//
//   The fix is behavioural, so the guard has to be too: it is not enough that
//   `--json` is gone today. These tests pin (a) no nonexistent flag reaches
//   `eas submit`, (b) submission output always reaches the JOB LOG, and (c)
//   the exact-build-id contract that makes the evidence meaningful.
//
// Run: node --test scripts/ci/__tests__/mobile-release-submit-contract.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..", "..", "..");
const workflow = readFileSync(
  join(REPO_ROOT, ".github", "workflows", "mobile-release.yml"),
  "utf8",
).replaceAll("\r\n", "\n");

/**
 * Every flag `eas submit` accepts, from eas-cli 21.5.0
 * `build/commands/submit.js` `static flags`. Anything else oclif rejects
 * before the command runs.
 */
const EAS_SUBMIT_FLAGS = new Set([
  "platform", "p",
  "profile", "e",
  "latest",
  "id",
  "path",
  "url",
  "what-to-test",
  "verbose",
  "wait", "no-wait",
  "verbose-fastlane",
  "groups", "g",
  "non-interactive",
]);

/** Every `eas submit …` invocation in the workflow, as a flat token list. */
function easSubmitInvocations(text) {
  const out = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    // Match the command in COMMAND POSITION only — start of a shell line.
    // Two things would otherwise be mistaken for invocations: `eas
    // submit:view` / `submit:list`, which are different commands with their
    // own flags (submit:view DOES take --json), and prose inside echo/::error
    // strings, several of which legitimately mention `eas submit`.
    if (!/^\s*eas submit(\s|$)/.test(lines[i])) continue;
    // Follow backslash continuations so a flag on the next line still counts.
    let invocation = lines[i];
    let j = i;
    while (/\\\s*$/.test(lines[j]) && j + 1 < lines.length) {
      j += 1;
      invocation += " " + lines[j];
    }
    out.push({ line: i + 1, text: invocation });
  }
  return out;
}

test("no `eas submit` invocation passes a flag the command does not have", () => {
  const invocations = easSubmitInvocations(workflow);
  assert.ok(invocations.length > 0, "expected at least one `eas submit` invocation");

  for (const { line, text } of invocations) {
    for (const m of text.matchAll(/(?<![\w-])--([a-z][a-z-]*)/g)) {
      const flag = m[1];
      assert.ok(
        EAS_SUBMIT_FLAGS.has(flag),
        `mobile-release.yml:${line} passes --${flag} to \`eas submit\`, which has no such flag ` +
          "(eas-cli 21.5.0 accepts only: " +
          [...EAS_SUBMIT_FLAGS].join(", ") +
          "). oclif rejects it before the command runs, and the release dies in ~2s with a " +
          'generic "submit command failed." — exactly how runs 30728559396 / 30746372442 failed.',
      );
    }
  }
});

test("`--json` specifically is never passed to `eas submit`", () => {
  // Called out on its own because it is the flag that actually broke the
  // release, and because it looks plausible: `eas build` DOES take --json, and
  // so does `eas submit:view`. The sibling commands are the trap.
  for (const { line, text } of easSubmitInvocations(workflow)) {
    assert.ok(
      !/--json(\s|$)/.test(text),
      `mobile-release.yml:${line} passes --json to \`eas submit\`. \`eas build\` and ` +
        "`eas submit:view` accept it; `eas submit` never has. Use `eas submit:view <id> --json` " +
        "for the machine-readable record instead.",
    );
  }
});

test("submission output reaches the job log — stdout is never redirected into a file alone", () => {
  for (const { line, text } of easSubmitInvocations(workflow)) {
    // The specific error message travels on STDOUT (eas-cli Log.error ->
    // console.log); only the generic wrapper reaches stderr. Capturing stdout
    // to a file without printing it is what made the real cause invisible.
    const redirectsStdoutToFile = /(^|\s)>\s*\S/.test(text) && !/2>&1/.test(text);
    assert.ok(
      !redirectsStdoutToFile,
      `mobile-release.yml:${line} redirects \`eas submit\` stdout to a file. eas-cli prints the ` +
        "SPECIFIC failure via Log.error -> console.log (stdout) and only a generic " +
        '"<command> command failed." to stderr, so this hides the real cause — the second half ' +
        "of the 30746372442 failure. Merge the streams and tee to the job log.",
    );
    assert.ok(
      /\|\s*tee\s/.test(text) || /2>&1/.test(text),
      `mobile-release.yml:${line} must merge stderr into stdout and tee \`eas submit\` output to ` +
        "the job log, so a failure is diagnosable from the run page alone.",
    );
  }
});

test("submission is always by EXACT build id — `--latest` is banned", () => {
  for (const { line, text } of easSubmitInvocations(workflow)) {
    assert.ok(
      /--id\s/.test(text),
      `mobile-release.yml:${line} submits without --id. The release evidence binds a specific ` +
        "buildId; submitting anything else makes that evidence a lie.",
    );
    assert.ok(
      !/--latest(\s|$)/.test(text),
      `mobile-release.yml:${line} uses --latest, which can ship a DIFFERENT build than the one ` +
        "this run asserted (e.g. a parallel run's).",
    );
  }
});

test("the eas-cli version is pinned, not `latest`", () => {
  // `latest` resolved to 21.4.0 during run 30746372442 — a version with no
  // `submit:view` at all, so the machine-readable record the evidence depends
  // on could not have been fetched even once the --json bug was gone. Store
  // behaviour must not change because upstream published.
  const pin = /eas-version:\s*([^\s#]+)/.exec(workflow);
  assert.ok(pin, "mobile-release.yml must pin eas-version for expo/expo-github-action");
  assert.notEqual(pin[1], "latest", "eas-version must be an exact version, never `latest`");
  const [major, minor] = pin[1].split(".").map(Number);
  assert.ok(
    major > 21 || (major === 21 && minor >= 5),
    `eas-version ${pin[1]} predates 21.5.0, which is where \`eas submit:view\` ships — the ` +
      "submission-id binding step cannot work without it",
  );
});

test("a submission that printed no id is treated as FAILED, not as shipped", () => {
  // An untracked submission cannot be certified: if the details URL could not
  // be parsed there is nothing to poll and nothing to record.
  assert.match(
    workflow,
    /Submission id missing/,
    "mobile-release.yml must fail closed when no submission-details URL can be parsed",
  );
  assert.match(
    workflow,
    /eas submit:view\s+"\$\{sub_id\}"\s+--json|eas submit:view "\$\{sub_id\}" --json/,
    "mobile-release.yml must fetch the machine-readable submission record via `eas submit:view --json`",
  );
});

test("the first-release scope audit runs BEFORE the build, inspecting the real artifact", () => {
  const scopeStep = /check-release-scope\.mjs([^\n]*)/.exec(workflow);
  assert.ok(scopeStep, "mobile-release.yml must run the first-release scope audit");
  assert.match(
    scopeStep[1],
    /--require-native/,
    "the release gate must run check-release-scope.mjs with --require-native, so a missing " +
      "prebuilt project FAILS instead of silently skipping the artifact inspection",
  );
  assert.match(
    scopeStep[1],
    /--prebuild/,
    "the release gate must run check-release-scope.mjs with --prebuild so there IS an artifact to inspect",
  );
  assert.ok(
    workflow.indexOf("check-release-scope.mjs") < workflow.indexOf("eas build --platform"),
    "the scope audit must run BEFORE `eas build` — a scope violation should cost no build minutes",
  );
});
