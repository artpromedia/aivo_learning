#!/usr/bin/env node
/**
 * Assert a production `eas build --json` run produced FINISHED, signed
 * builds for every required platform, and write
 * mobile-release-evidence.json (kept even on failure — red runs keep their
 * proof). Extracted from mobile-release.yml so the workflow script stays
 * shellcheck-clean and the assertions are unit-testable.
 *
 * Usage: node assert-eas-release.mjs <eas-release-build.json> [evidence-out.json]
 * Env:   PLATFORM ("all" | "ios" | "android"), TRACK, VERSION,
 *        GITHUB_OUTPUT (optional — receives build-ids=<csv>).
 * Exit:  non-zero when any required platform is missing, unfinished,
 *        id-less, or has no signed artifact URL.
 */
import fs from "node:fs";

const input = process.argv[2] ?? "eas-release-build.json";
const out = process.argv[3] ?? "mobile-release-evidence.json";

const raw = JSON.parse(fs.readFileSync(input, "utf8"));
const builds = Array.isArray(raw) ? raw : [raw];
const required = process.env.PLATFORM === "all" ? ["ios", "android"] : [process.env.PLATFORM];

const evidence = [];
const problems = [];
for (const want of required) {
  const b = builds.find((x) => String(x.platform ?? "").toLowerCase() === want);
  if (!b) {
    problems.push(`no ${want} build returned by EAS`);
    continue;
  }
  const artifact = b.artifacts?.applicationArchiveUrl ?? b.artifacts?.buildUrl ?? null;
  if (String(b.status).toUpperCase() !== "FINISHED") {
    problems.push(`${want} build ${b.id} status=${b.status} (expected FINISHED)`);
  }
  if (!b.id) problems.push(`${want} build has no id`);
  if (!artifact) problems.push(`${want} build ${b.id} has no signed artifact URL`);
  evidence.push({
    platform: want,
    buildId: b.id ?? null,
    status: b.status ?? null,
    appVersion: b.appVersion ?? process.env.VERSION,
    appBuildVersion: b.appBuildVersion ?? null,
    artifactUrl: artifact,
    distribution: b.distribution ?? null,
    channel: b.channel ?? null,
  });
}

fs.writeFileSync(
  out,
  JSON.stringify(
    {
      track: process.env.TRACK,
      version: process.env.VERSION,
      generatedAt: new Date().toISOString(),
      builds: evidence,
      result: problems.length ? "FAIL" : "PASS",
      problems,
    },
    null,
    2,
  ),
);

if (problems.length) {
  for (const p of problems) console.error("ASSERTION FAILED:", p);
  process.exit(1);
}

for (const e of evidence) {
  console.log(`signed artifact OK: ${e.platform} build ${e.buildId} -> ${e.artifactUrl}`);
}
const ids = evidence.map((e) => `${e.platform}:${e.buildId}`).join(",");
if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `build-ids=${ids}\n`);
}
