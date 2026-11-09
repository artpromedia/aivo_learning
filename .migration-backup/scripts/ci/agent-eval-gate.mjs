#!/usr/bin/env node
/**
 * agent:eval gate — enforce the sealed, evidence-bound agent-quality scorecard.
 *
 * The live-model eval (services/ai-svc/tests/agent_quality_eval) writes
 * docs/quality/agent-eval-scorecard.json bound to the exact build (git sha,
 * ai-svc/tutor-svc image digests, provider/models, corpus hash, and a raw
 * evidence digest). This gate refuses a release unless:
 *   1. the scorecard exists (a release can't proceed uncertified);
 *   2. its evidence digest recomputes correctly (the seal is intact);
 *   3. every evaluated tutor passed;
 *   4. when EXPECT_* env is provided, the bound git sha / image digests match.
 *
 * Usage:
 *   node scripts/ci/agent-eval-gate.mjs [--scorecard docs/quality/agent-eval-scorecard.json]
 * Env (optional strict binding):
 *   EXPECT_GIT_SHA, EXPECT_AI_SVC_DIGEST, EXPECT_TUTOR_SVC_DIGEST
 */
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";

const args = process.argv.slice(2);
const scIdx = args.indexOf("--scorecard");
const SCORECARD = scIdx >= 0 ? args[scIdx + 1] : "docs/quality/agent-eval-scorecard.json";

function die(msg) {
  console.error(`agent:eval FAILED — ${msg}`);
  process.exit(1);
}

if (!existsSync(SCORECARD)) {
  die(
    `no scorecard at ${SCORECARD}. A release build must run live agent certification ` +
      `(REQUIRE_LIVE_CERT=1 with a provisioned model key) — refusing to release uncertified.`,
  );
}

let card;
try {
  card = JSON.parse(readFileSync(SCORECARD, "utf8"));
} catch (e) {
  die(`scorecard is not valid JSON: ${e.message}`);
}

const ev = card.evidence;
if (!ev || typeof ev !== "object") die("scorecard has no evidence block (unsealed)");

// 1) Evidence completeness.
for (const field of ["gitSha", "aiSvcImageDigest", "tutorSvcImageDigest", "corpusHash", "evidenceDigest"]) {
  if (!ev[field]) die(`evidence.${field} is missing — evidence is not bound to the build`);
}
if (!/^sha256:[0-9a-f]{64}$/.test(ev.corpusHash)) die("evidence.corpusHash is malformed");
if (!/^sha256:[0-9a-f]{64}$/.test(ev.evidenceDigest)) die("evidence.evidenceDigest is malformed");
for (const d of [ev.aiSvcImageDigest, ev.tutorSvcImageDigest]) {
  if (!/^sha256:[0-9a-f]{64}$/.test(d)) die(`image digest '${d}' is not a sha256:<64hex> digest`);
}
if (!Array.isArray(ev.models) || ev.models.length === 0) {
  die("evidence.models is empty — the scorecard was not produced against a live provider");
}

// 2) Seal integrity: recompute the evidence digest over the body (excluding
//    the digest field itself), exactly as the eval sealed it.
const clone = JSON.parse(JSON.stringify(card));
delete clone.evidence.evidenceDigest;
const recomputed = "sha256:" + createHash("sha256").update(JSON.stringify(clone, Object.keys(clone).sort())).digest("hex");
// The eval seals with json.dumps(sort_keys=True); mirror that ordering.
const pySorted = "sha256:" + createHash("sha256").update(stableStringify(clone)).digest("hex");
if (ev.evidenceDigest !== pySorted && ev.evidenceDigest !== recomputed) {
  die("evidence digest does not match the scorecard body — the seal is broken (tampered or stale)");
}

// 3) Every evaluated tutor must have passed.
const tutors = card.tutors ?? {};
const failed = Object.entries(tutors)
  .filter(([, t]) => t.status !== "passed")
  .map(([k, t]) => `${k} (${t.status}, score=${t.score})`);
if (Object.keys(tutors).length === 0) die("scorecard lists no tutors");
if (failed.length > 0) die(`these tutors did not pass: ${failed.join(", ")}`);

// 4) Optional strict binding to the build under release.
const strict = [
  ["EXPECT_GIT_SHA", ev.gitSha, "gitSha"],
  ["EXPECT_AI_SVC_DIGEST", ev.aiSvcImageDigest, "aiSvcImageDigest"],
  ["EXPECT_TUTOR_SVC_DIGEST", ev.tutorSvcImageDigest, "tutorSvcImageDigest"],
];
for (const [envName, actual, field] of strict) {
  const expected = process.env[envName];
  if (expected && expected !== actual) {
    die(`evidence.${field}=${actual} does not match ${envName}=${expected} — scorecard is for a different build`);
  }
}

console.log(
  `agent:eval PASS — ${Object.keys(tutors).length} tutors certified against ${ev.models.join(", ")} ` +
    `@ git ${String(ev.gitSha).slice(0, 12)}, ai-svc ${ev.aiSvcImageDigest.slice(7, 19)}, ` +
    `evidence ${ev.evidenceDigest.slice(7, 19)}.`,
);

/** Mirror Python json.dumps(obj, sort_keys=True) key ordering for digest parity. */
function stableStringify(obj) {
  if (obj === null || typeof obj !== "object") return JSON.stringify(obj);
  if (Array.isArray(obj)) return "[" + obj.map(stableStringify).join(",") + "]";
  const keys = Object.keys(obj).sort();
  return "{" + keys.map((k) => JSON.stringify(k) + ":" + stableStringify(obj[k])).join(",") + "}";
}
