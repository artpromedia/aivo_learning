#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

function die(message) {
  console.error(`seal-agent-scorecard: ${message}`);
  process.exit(1);
}

function args(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!key.startsWith("--") || !argv[index + 1]) die(`invalid argument ${key}`);
    result[key.slice(2)] = argv[++index];
  }
  return result;
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(resolve(path), "utf8"));
  } catch (error) {
    die(`cannot read valid JSON from ${path}: ${error.message}`);
  }
}

function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}

const options = args(process.argv.slice(2));
if (!options.scorecard || !options.manifest || !options.out) {
  die("usage: --scorecard <unsealed.json> --manifest <release-manifest.json> --out <sealed.json>");
}

const scorecard = readJson(options.scorecard);
const manifestRaw = readFileSync(resolve(options.manifest), "utf8");
const manifest = JSON.parse(manifestRaw);
const { sha256: unsealedSha, ...unsealedBody } = scorecard ?? {};
if (
  scorecard.schema !== "aivo.agent-eval-scorecard.v3-unsealed" ||
  !unsealedSha ||
  digest(JSON.stringify(unsealedBody)) !== unsealedSha
) {
  die("unsealed behavioral scorecard integrity or schema is invalid");
}
if (scorecard.codeSha !== manifest.commit) {
  die(`scorecard commit ${scorecard.codeSha} does not match release ${manifest.commit}`);
}

const imageDigest = manifest.images?.["tutor-svc"]?.digest;
if (!/^sha256:[0-9a-f]{64}$/.test(imageDigest ?? "")) {
  die("release manifest has no immutable tutor-svc image digest");
}

const body = {
  ...unsealedBody,
  schema: "aivo.agent-eval-scorecard.v3",
  imageDigest,
  releaseManifestSha256: digest(manifestRaw),
  unsealedScorecardSha256: unsealedSha,
  sealedAt: new Date().toISOString(),
};
const sealed = { ...body, sha256: digest(JSON.stringify(body)) };
const output = resolve(options.out);
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, JSON.stringify(sealed, null, 2) + "\n");
console.log(`sealed live agent scorecard for ${manifest.commit} @ ${imageDigest}`);
