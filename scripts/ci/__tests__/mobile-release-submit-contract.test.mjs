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
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, "..", "..", "..");
const workflow = readFileSync(
  join(REPO_ROOT, ".github", "workflows", "mobile-release.yml"),
  "utf8",
).replaceAll("\r\n", "\n");

test("every v1 CI build disables Apple capability synchronization in the CLI environment", () => {
  for (const [file, stepName] of [
    ["mobile-release.yml", "EAS build (production profile"],
    ["mobile.yml", "EAS build (cloud"],
    ["mobile-build.yml", "EAS native build (both platforms"],
  ]) {
    const text = readFileSync(join(REPO_ROOT, ".github", "workflows", file), "utf8");
    const start = text.indexOf(`      - name: ${stepName}`);
    assert.ok(start >= 0, `${file}: expected v1 build step`);
    const end = text.indexOf("\n      - ", start + 1);
    const step = text.slice(start, end < 0 ? undefined : end);
    const env = step.slice(step.indexOf("\n        env:"), step.indexOf("\n        run:"));
    assert.match(env, /\n          EXPO_NO_CAPABILITY_SYNC: "1"\s*(?:\n|$)/, file);
  }
});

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

test("a failed store submission is retried at most once, with the same build id", () => {
  const submitStart = workflow.indexOf("      - name: EAS submit by EXACT build id");
  const submitEnd = workflow.indexOf(
    "\n      - name: Assert submission ids + bind into evidence",
    submitStart,
  );
  assert.ok(submitStart >= 0 && submitEnd > submitStart, "expected the EAS submit step");
  const submitStep = workflow.slice(submitStart, submitEnd);
  assert.match(submitStep, /if \[ "\$\{attempt\}" -ge 2 \]; then/);
  assert.match(
    submitStep,
    /::warning title=Store submission failed — retrying once/,
  );

  const invocations = easSubmitInvocations(workflow);
  assert.equal(invocations.length, 1);
  assert.match(invocations[0].text, /--id\s+"\$\{build_id\}"/);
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

// ── P01 release-DAG liveness: release_sha ────────────────────────────────────

/** Parsed workflow (python3 + PyYAML, the repo's test toolchain). */
function parsedWorkflow() {
  const res = spawnSync(process.platform === "win32" ? "python" : "python3", ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(REPO_ROOT, ".github", "workflows", "mobile-release.yml")], { encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
  const doc = JSON.parse(res.stdout);
  doc.on = doc.on ?? doc.true;
  return doc;
}

test("release_sha: one resolved SHA is certified, checked out, built and recorded as gitSha", () => {
  const wf = parsedWorkflow();
  const input = wf.on.workflow_dispatch.inputs.release_sha;
  assert.equal(input.type, "string");
  assert.equal(input.required, false);
  assert.equal(wf["run-name"], "Mobile Release ${{ inputs.track }} — ${{ inputs.release_sha || github.sha }}");
  const gate = wf.jobs["certification-gate"];
  assert.equal(gate.outputs.sha, "${{ steps.resolve.outputs.sha }}");
  const resolveIdx = gate.steps.findIndex((s) => s.id === "resolve");
  assert.ok(resolveIdx >= 0 && resolveIdx < gate.steps.findIndex((s) => /Locate the newest Mobile E2E run/.test(s.name ?? "")), "the SHA is resolved before the certification lookup");
  for (const s of gate.steps.filter((x) => x.env?.SHA)) assert.equal(s.env.SHA, "${{ steps.resolve.outputs.sha }}", `${s.name} judges the resolved SHA, not github.sha`);
  const locate = String(gate.steps.find((s) => /Locate the newest Mobile E2E run/.test(s.name ?? "")).run);
  assert.match(locate, /head_sha=\$SHA/);
  assert.match(locate, /Mobile E2E — exact-release lane: \$SHA/, "the exact-release lane dispatched for the SHA at a newer HEAD counts");
  const release = wf.jobs.release;
  const checkout = release.steps.find((s) => String(s.uses ?? "").startsWith("actions/checkout"));
  assert.equal(checkout.with.ref, "${{ needs.certification-gate.outputs.sha }}");
  const verify = release.steps.find((s) => /Verify the checkout is the release SHA/.test(s.name ?? ""));
  assert.ok(verify && release.steps.indexOf(verify) === release.steps.indexOf(checkout) + 1, "the checkout is verified right after it");
  assert.equal(verify.env.RELEASE_SHA, "${{ needs.certification-gate.outputs.sha }}");
  assert.equal(verify.if, undefined);
  const assertStep = release.steps.find((s) => s.id === "assert");
  assert.equal(assertStep.env.RELEASE_SHA, "${{ needs.certification-gate.outputs.sha }}", "the evidence records the built SHA");
  // Evidence is uploaded even for red runs: a failed release of the SHA binds to it.
  const upload = release.steps.find((s) => s.with?.name === "mobile-release-evidence");
  assert.equal(upload.if, "always()");
});

test("release_sha resolution executes fail closed: malformed or off-history SHAs never release", () => {
  const step = parsedWorkflow().jobs["certification-gate"].steps.find((s) => s.id === "resolve");
  const dir = mkdtempSync(join(tmpdir(), "mobile-release-resolve-"));
  writeFileSync(join(dir, "gh"), '#!/bin/sh\nprintf "%s\\n" "${FAKE_COMPARE_STATUS}"\n', { mode: 0o755 });
  const HEAD = "b".repeat(40);
  const exec = (input, status) => {
    const out = join(dir, `out-${Math.random()}`);
    writeFileSync(out, "");
    const r = spawnSync("bash", ["-c", String(step.run)], { encoding: "utf8", env: { PATH: `${dir}:${process.env.PATH}`, INPUT_SHA: input, HEAD_SHA: HEAD, GH_REPO: "o/r", FAKE_COMPARE_STATUS: status, GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: join(dir, "summary") } });
    return { status: r.status, output: readFileSync(out, "utf8") };
  };
  assert.deepEqual(exec("", "diverged"), { status: 0, output: `sha=${HEAD}\n` }, "no release_sha: the dispatched head");
  assert.deepEqual(exec("a".repeat(40), "ahead"), { status: 0, output: `sha=${"a".repeat(40)}\n` }, "an ancestor of the head");
  assert.equal(exec("c".repeat(40), "identical").status, 0);
  // Refused, never normalized: the run title carries the RAW input, and the
  // policy binds a run that fails before writing its evidence to the SHA its
  // title names — so the SHA that runs must be byte-identical to the title's.
  for (const [input, status, why] of [["A".repeat(40), "ahead", "upper case (the title would name A…, the run a…)"], [` ${"c".repeat(40)}`, "ahead", "padded"], ["c".repeat(12), "ahead", "short"],["z".repeat(40), "ahead", "not hex"], ["c".repeat(40), "behind", "newer than the head"], ["c".repeat(40), "diverged", "off the branch"], ["c".repeat(40), "", "compare unreadable"]]) {
    assert.equal(exec(input, status).status, 1, why);
  }
  rmSync(dir, { recursive: true, force: true });
});

test("assert-eas-release records RELEASE_SHA as gitSha only when it IS the checked-out commit", () => {
  const head = execFileSync("git", ["-C", REPO_ROOT, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const dir = mkdtempSync(join(tmpdir(), "assert-eas-release-"));
  const buildJson = join(dir, "eas-release-build.json");
  const build = (platform) => ({ id: `${platform}-build-1`, platform: platform.toUpperCase(), status: "FINISHED", appVersion: "1.0.0", appBuildVersion: "7", runtimeVersion: "fp", gitCommitHash: head, artifacts: { applicationArchiveUrl: `https://example.test/${platform}` } });
  writeFileSync(buildJson, JSON.stringify([build("ios"), build("android")]));
  const run = (env) => {
    const out = join(dir, `evidence-${Math.random()}.json`);
    const r = spawnSync(process.execPath, [join(REPO_ROOT, "scripts", "ci", "assert-eas-release.mjs"), buildJson, out], { encoding: "utf8", env: { PATH: process.env.PATH, PLATFORM: "all", TRACK: "production", VERSION: "1.0.0", GITHUB_SHA: "d".repeat(40), ...env } });
    return { status: r.status, evidence: JSON.parse(readFileSync(out, "utf8")) };
  };
  let r = run({ RELEASE_SHA: head });
  assert.equal(r.evidence.gitSha, head, JSON.stringify(r.evidence.problems));
  assert.equal(r.evidence.result, "PASS", JSON.stringify(r.evidence.problems));
  assert.equal(r.status, 0);
  r = run({ RELEASE_SHA: "e".repeat(40) });
  assert.equal(r.evidence.result, "FAIL");
  assert.ok(r.evidence.problems.some((p) => /RELEASE_SHA e{40} is not the checked-out commit/.test(p)), JSON.stringify(r.evidence.problems));
  // Without RELEASE_SHA the dispatched head is recorded (and a build of another commit refused).
  r = run({});
  assert.equal(r.evidence.gitSha, "d".repeat(40));
  assert.ok(r.evidence.problems.some((p) => /gitCommitHash .* != workflow commit d{40}/.test(p)));
  rmSync(dir, { recursive: true, force: true });
});

test("the evidence consumers find a release_sha store release by the title mobile-release.yml gives it", () => {
  // run-name "Mobile Release ${{ inputs.track }} — ${{ inputs.release_sha || github.sha }}"
  // renders "Mobile Release production — <sha>" for a production release of <sha>.
  const title = "Mobile Release production — ${SHA}";
  for (const file of ["deploy-production.yml", "build-artifacts.yml"]) {
    const text = readFileSync(join(REPO_ROOT, ".github", "workflows", file), "utf8");
    assert.ok(text.includes('gh run list --workflow "Mobile Release" --commit "${SHA}"'), `${file}: a release run AT the SHA still counts`);
    assert.ok(text.includes(`jq --arg t "${title}" '[.[] | select(.displayTitle == $t)]'`), `${file}: a release_sha dispatch titled for the SHA counts`);
  }
  // ...and whatever is found is re-verified against the commit: the manifest
  // build refuses foreign evidence, the promotion gate verifies its binding.
  assert.match(readFileSync(join(REPO_ROOT, "scripts", "ci", "build-release-manifest.mjs"), "utf8"), /mobile evidence gitSha \$\{ev\.gitSha\} != manifest commit/);
  assert.match(readFileSync(join(REPO_ROOT, "scripts", "ci", "verify-release-manifest.mjs"), "utf8"), /--mobile-evidence gitSha \$\{ev\.gitSha\} != manifest commit/);
});
