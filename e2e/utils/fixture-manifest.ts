/**
 * Journey-fixture manifest consumption for Playwright suites
 * (AIVO-DR-0021-C · Prompt 2/4 — web and mobile consume the SAME fixture
 * revision).
 *
 * The deterministic staging fixture controller
 * (scripts/ops/staging-fixture-controller.mts) emits a manifest validated by
 * e2e/fixtures/journey-fixture.schema.json. A staging-lane Playwright run
 * receives its path through JOURNEY_FIXTURE_MANIFEST; hermetic lanes
 * (in-process PGlite) simply leave it unset.
 *
 * A manifest NEVER carries secrets — resolved IDs and sha256 fingerprints
 * only — so nothing read here can leak credentials into a report.
 */
import { readFileSync } from "node:fs";
import { FIXTURE_SCHEMA_VERSION } from "../fixtures/schema.ts";

export interface FixtureManifestEntry {
  alias: string;
  resolvedIds: Record<string, string>;
  expectedState: Record<string, string | number | boolean>;
  fingerprints: Record<string, string>;
  verification:
    | { status: "verified"; detail: string }
    | { status: "failed"; detail: string }
    | { status: "not-selected"; reason: string };
  action: "reused" | "created" | "repaired" | "reset" | "renewed";
}

export interface FixtureManifest {
  schemaVersion: typeof FIXTURE_SCHEMA_VERSION;
  fixtureRevision: string;
  environment: "staging" | "local" | "ci-ephemeral";
  lease: { namespace: string; platform: "android" | "ios" | "web" | "shared"; createdAt: string; expiresAt: string };
  owner: string;
  generatedAt: string;
  entries: FixtureManifestEntry[];
  readiness: { status: "ready" | "not-ready"; failedAliases: string[]; failedPostconditions: string[] };
  cleanup: { status: string; detail?: string };
}

let cached: FixtureManifest | null | undefined;

/** The manifest for this run, or null when the lane runs without one. */
export function fixtureManifest(): FixtureManifest | null {
  if (cached !== undefined) return cached;
  const path = process.env.JOURNEY_FIXTURE_MANIFEST;
  if (!path) {
    cached = null;
    return cached;
  }
  const parsed = JSON.parse(readFileSync(path, "utf8")) as FixtureManifest;
  if (parsed.schemaVersion !== FIXTURE_SCHEMA_VERSION) {
    throw new Error(`journey-fixture manifest at ${path} has schemaVersion ${String(parsed.schemaVersion)}, expected ${FIXTURE_SCHEMA_VERSION}`);
  }
  if (parsed.readiness?.status !== "ready") {
    throw new Error(`journey-fixture manifest at ${path} is not ready (${parsed.readiness?.status ?? "no readiness verdict"}) — a suite never runs against a fixture set its controller could not establish`);
  }
  if (Date.parse(parsed.lease.expiresAt) <= Date.now()) {
    throw new Error(
      `journey-fixture manifest lease ${parsed.lease.namespace} expired at ${parsed.lease.expiresAt} — renew fixtures before running (stale fixtures must fail, not silently run)`,
    );
  }
  cached = parsed;
  return cached;
}

/**
 * A resolved id for `alias` (e.g. resolvedId("learner.beta", "learnerId")).
 * Throws when the manifest is present but the alias is missing or failed
 * verification — a suite must never run against a fixture the controller
 * could not verify.
 */
export function resolvedId(alias: string, key: string): string | null {
  const m = fixtureManifest();
  if (!m) return null;
  const entry = m.entries.find((e) => e.alias === alias);
  if (!entry) throw new Error(`journey-fixture manifest has no entry for alias "${alias}"`);
  const verification = entry.verification;
  if (verification.status !== "verified") {
    const why = verification.status === "failed" ? verification.detail : verification.reason;
    throw new Error(`fixture alias "${alias}" is not verified (${why}) — refusing to run against it`);
  }
  const value = entry.resolvedIds[key];
  if (!value) throw new Error(`fixture alias "${alias}" resolves no id named "${key}"`);
  return value;
}
