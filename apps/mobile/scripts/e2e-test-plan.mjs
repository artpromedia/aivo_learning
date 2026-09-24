/**
 * The EXECUTED TEST PLAN of one Mobile E2E run, as a digest-bound record
 * (P06: "report the test-plan digest"; g4).
 *
 * e2e-plan.mjs builds the record from what it actually planned — the event,
 * suite, platform tags, the shard/lease matrices, the device-lane plans and
 * the smoke selections — plus the digests of the two inputs every number in
 * those matrices is derived from: the MEASURED timing baseline
 * (e2e-timing-baseline.json bytes) and the journey-group / mutation-domain
 * declarations (JOURNEY_GROUPS). The plan job publishes the record as an
 * artifact and its digest as the `plan_digest` output.
 *
 * scripts/ci/generate-e2e-certification.mjs embeds the record in every
 * certification manifest after checking it against the plan job's digest and
 * against the flows the lane actually certified; scripts/ci/verify-e2e-
 * certification.mjs (the P01 device-evidence validator) recomputes the digest
 * from the embedded record, so a manifest can neither drop a planned flow nor
 * claim a plan it did not run.
 *
 * Dependency-free on purpose: the P01 evaluation core imports it.
 */
import { createHash } from "node:crypto";

export const TEST_PLAN_SCHEMA = "aivo.mobile-e2e.test-plan/v1";

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** Deterministic JSON: sorted object keys, no whitespace, undefined members dropped. */
export function canonicalJson(value) {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("canonicalJson: non-finite number");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? "null" : canonicalJson(v))).join(",")}]`;
  if (isObject(value)) {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
  }
  throw new TypeError(`canonicalJson: unsupported ${typeof value}`);
}

export function sha256Hex(data) {
  return createHash("sha256").update(data).digest("hex");
}

/** The plan's digest: sha256 over the record's canonical JSON. */
export function testPlanDigest(record) {
  return sha256Hex(canonicalJson(record));
}

const splitFlows = (s) => String(s ?? "").split(/\s+/).filter(Boolean);

/**
 * The flows ONE lane of the plan executes, in plan order, or null when the
 * record has no such lane.
 *   "android" | "ios"                     — the sharded primary lane (every shard);
 *   "android-device:<label>" | "ios-device:<label>" — one device-matrix lane.
 */
export function laneFlows(record, lane) {
  if (!isObject(record)) return null;
  const m = /^(android|ios)(?:-device:(.+))?$/.exec(String(lane ?? ""));
  if (!m) return null;
  const [, platform, label] = m;
  if (!label) {
    const shards = record.shards?.[platform];
    return Array.isArray(shards) ? shards.flatMap((s) => splitFlows(s?.flows)) : null;
  }
  const lanes = record.deviceMatrix?.[platform];
  const device = Array.isArray(lanes) ? lanes.find((l) => l?.label === label) : null;
  return device ? splitFlows(device.flows) : null;
}

/** Order-free identity of a flow list (sorted canonical JSON). */
export function flowSetSha256(flows) {
  return sha256Hex(canonicalJson([...flows].map(String).sort()));
}
