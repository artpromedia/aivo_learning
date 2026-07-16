#!/usr/bin/env node
/**
 * Assert `eas build --json` actually queued builds and returned identifiers,
 * then write mobile-build-evidence.json. Extracted from mobile-build.yml so
 * the workflow script stays shellcheck-clean (JS template literals inside a
 * single-quoted `node -e` trip SC2016) and the assertion is unit-testable.
 *
 * Usage: node assert-eas-builds.mjs <eas-build.json> [evidence-out.json]
 * Env:   PROFILE — the EAS build profile (recorded in the evidence).
 * Exit:  non-zero when EAS returned no builds or any build lacks an id.
 */
import fs from "node:fs";

const input = process.argv[2] ?? "eas-build.json";
const out = process.argv[3] ?? "mobile-build-evidence.json";

const parsed = JSON.parse(fs.readFileSync(input, "utf8"));
const list = Array.isArray(parsed) ? parsed : [parsed];

if (!list.length || list.some((b) => !b.id)) {
  console.error("eas build returned no build identifiers");
  process.exit(1);
}

for (const b of list) console.log(`EAS build queued: ${b.platform} ${b.id}`);

fs.writeFileSync(
  out,
  JSON.stringify(
    {
      profile: process.env.PROFILE,
      builds: list.map((b) => ({ id: b.id, platform: b.platform, status: b.status })),
    },
    null,
    2,
  ),
);

// Optional: append a markdown summary when GITHUB_STEP_SUMMARY is set.
if (process.env.GITHUB_STEP_SUMMARY) {
  const lines = [
    `### Mobile native build: SUBMITTED to EAS (profile ${process.env.PROFILE ?? "?"})`,
    ...list.map((b) => `- ${b.platform}: \`${b.id}\``),
    "",
  ];
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n"));
}
