#!/usr/bin/env node
/**
 * assert-eas-submission.mjs — fail-closed parsing of `eas submit --json`
 * output, binding store submission ids into mobile-release-evidence.json.
 *
 * Modes:
 *
 * 1) Bind mode (default):
 *      node assert-eas-submission.mjs --evidence <mobile-release-evidence.json>
 *           [--platform ios|android|all] [--track <track>]
 *           ios=<eas-submit-ios.json> android=<eas-submit-android.json>
 *    For every REQUIRED platform: parses the submit JSON, requires a
 *    submission id, and appends into the evidence file:
 *      iosSubmissionId / androidSubmissionId,
 *      submissionDashboardUrls (expo.dev per-submission pages),
 *      submissions[] ({platform, id, status, logsUrl}),
 *      ascAppId (from env ASC_APP_ID when exported), playTrack.
 *    Fails non-zero when a required platform has no parseable submission id
 *    or a submission is already in a terminal error state. Writes the merged
 *    evidence BEFORE exiting so red runs keep their proof.
 *    GITHUB_OUTPUT (optional) receives ios-submission-id / android-submission-id.
 *
 * 2) Status mode (used by the workflow poll loop):
 *      node assert-eas-submission.mjs --status-of <submission-id> <list.json>
 *    <list.json> is `eas submit:list --json` output (array or single object).
 *    Prints the submission's status (or UNKNOWN) to stdout and exits 0 —
 *    the CALLER decides pass/fail per status; this mode only reports.
 */
import fs from "node:fs";
import path from "node:path";

const TERMINAL_OK = new Set(["FINISHED"]);
const TERMINAL_BAD = new Set(["ERRORED", "CANCELED", "CANCELLED", "REJECTED"]);

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function flattenSubmissions(parsed) {
  const list = Array.isArray(parsed) ? parsed : [parsed];
  return list.filter((s) => s && typeof s === "object");
}

function normalizePlatform(value) {
  return String(value ?? "").toLowerCase();
}

function main() {
  const argv = process.argv.slice(2);

  // ---- status mode ---------------------------------------------------------
  const statusIdx = argv.indexOf("--status-of");
  if (statusIdx !== -1) {
    const wanted = argv[statusIdx + 1];
    const file = argv.find((a, i) => i > statusIdx + 1 && !a.startsWith("--"));
    if (!wanted || !file) {
      console.error("usage: assert-eas-submission.mjs --status-of <submission-id> <list.json>");
      process.exit(2);
    }
    let status = "UNKNOWN";
    try {
      const match = flattenSubmissions(readJson(file)).find((s) => s.id === wanted);
      if (match && typeof match.status === "string" && match.status) status = String(match.status).toUpperCase();
    } catch {
      status = "UNKNOWN";
    }
    process.stdout.write(`${status}\n`);
    return;
  }

  // ---- bind mode -----------------------------------------------------------
  const args = { evidence: null, platform: "all", track: null, files: {} };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--evidence") args.evidence = argv[++i];
    else if (argv[i] === "--platform") args.platform = argv[++i];
    else if (argv[i] === "--track") args.track = argv[++i];
    else if (/^(ios|android)=/.test(argv[i])) {
      const [platform, file] = argv[i].split(/=(.*)/s);
      args.files[platform] = file;
    }
  }
  if (!args.evidence) {
    console.error("missing --evidence <mobile-release-evidence.json>");
    process.exit(2);
  }

  let evidence;
  try {
    evidence = readJson(args.evidence);
  } catch (err) {
    console.error(`cannot read evidence file ${args.evidence}: ${err.message}`);
    process.exit(1);
  }

  const required = args.platform === "all" ? ["ios", "android"] : [args.platform];
  const problems = [];
  const submissions = [];
  const dashboardUrls = {};

  // Dashboard URL shape: expo.dev/accounts/<owner>/projects/<slug>/submissions/<id>.
  // owner + slug come from app.json in this checkout (never restated).
  let owner = null;
  let slug = null;
  try {
    const appJson = JSON.parse(
      fs.readFileSync(path.join(path.dirname(path.resolve(args.evidence)), "app.json"), "utf8"),
    ).expo;
    owner = appJson.owner ?? null;
    slug = appJson.slug ?? null;
  } catch {
    /* evidence not next to app.json (tests) — URLs fall back to logsUrl only */
  }

  for (const platform of required) {
    const file = args.files[platform];
    if (!file) {
      problems.push(`no submit JSON provided for required platform ${platform}`);
      continue;
    }
    let parsed;
    try {
      parsed = readJson(file);
    } catch (err) {
      problems.push(`${platform}: cannot parse submit output ${file}: ${err.message}`);
      continue;
    }
    const entry = flattenSubmissions(parsed).find(
      (s) => normalizePlatform(s.platform) === platform || !s.platform,
    );
    const id = entry?.id ?? null;
    const status = entry?.status ? String(entry.status).toUpperCase() : null;
    if (!id) {
      problems.push(`${platform}: eas submit returned no submission id — the store submission did not happen`);
      continue;
    }
    if (status && TERMINAL_BAD.has(status)) {
      problems.push(`${platform}: submission ${id} is in terminal error state ${status}`);
    }
    const logsUrl = entry?.logsUrl ?? entry?.submissionInfo?.logsUrl ?? null;
    const dashboardUrl =
      owner && slug ? `https://expo.dev/accounts/${owner}/projects/${slug}/submissions/${id}` : logsUrl;
    submissions.push({ platform, id, status, logsUrl });
    if (dashboardUrl) dashboardUrls[platform] = dashboardUrl;
  }

  const iosSubmissionId = submissions.find((s) => s.platform === "ios")?.id ?? null;
  const androidSubmissionId = submissions.find((s) => s.platform === "android")?.id ?? null;

  const merged = {
    ...evidence,
    iosSubmissionId,
    androidSubmissionId,
    submissionDashboardUrls: dashboardUrls,
    submissions,
    ascAppId: process.env.ASC_APP_ID || evidence.ascAppId || null,
    playTrack: required.includes("android") ? (args.track ?? evidence.track ?? null) : (evidence.playTrack ?? null),
    submitMode: "exact-id",
    usedLatestFlag: false,
    submissionRecordedAt: new Date().toISOString(),
  };
  if (problems.length) {
    merged.result = "FAIL";
    merged.problems = [...(evidence.problems ?? []), ...problems];
  }
  fs.writeFileSync(args.evidence, `${JSON.stringify(merged, null, 2)}\n`);

  if (problems.length) {
    for (const p of problems) console.error("SUBMISSION ASSERTION FAILED:", p);
    process.exit(1);
  }

  for (const s of submissions) {
    console.log(`store submission OK: ${s.platform} submission ${s.id} status=${s.status ?? "?"}`);
  }
  if (process.env.GITHUB_OUTPUT) {
    if (iosSubmissionId) fs.appendFileSync(process.env.GITHUB_OUTPUT, `ios-submission-id=${iosSubmissionId}\n`);
    if (androidSubmissionId)
      fs.appendFileSync(process.env.GITHUB_OUTPUT, `android-submission-id=${androidSubmissionId}\n`);
  }
}

main();
