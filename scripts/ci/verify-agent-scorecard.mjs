#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function die(message) {
  console.error(`verify-agent-scorecard: ${message}`);
  process.exit(1);
}
function parseArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index];
    const value = argv[index + 1];
    if (!key?.startsWith("--") || !value) die("usage: --scorecard <json> --manifest <json>");
    result[key.slice(2)] = value;
  }
  return result;
}
function sha(value) {
  return createHash("sha256").update(value).digest("hex");
}

const options = parseArgs(process.argv.slice(2));
const manifestRaw = readFileSync(resolve(options.manifest), "utf8");
const scorecardRaw = readFileSync(resolve(options.scorecard), "utf8");
const manifest = JSON.parse(manifestRaw);
const scorecard = JSON.parse(scorecardRaw);
const { sha256, ...body } = scorecard;
if (scorecard.schema !== "aivo.agent-eval-scorecard.v3" || sha(JSON.stringify(body)) !== sha256) {
  die("sealed scorecard schema or integrity hash is invalid");
}
const tutorDigest = manifest.images?.["tutor-svc"]?.digest;
if (scorecard.codeSha !== manifest.commit) die("scorecard commit does not match release manifest");
if (scorecard.imageDigest !== tutorDigest) die("scorecard image digest does not match tutor-svc");
if (scorecard.releaseManifestSha256 !== sha(manifestRaw)) die("scorecard manifest binding is invalid");
if (
  scorecard.verdict !== "pass" ||
  scorecard.results?.failed !== 0 ||
  scorecard.results?.unacceptableActions !== 0
) {
  die("scorecard is not a zero-failure live-model pass");
}
console.log(`verified sealed agent scorecard ${sha256} for ${manifest.commit} @ ${tutorDigest}`);
