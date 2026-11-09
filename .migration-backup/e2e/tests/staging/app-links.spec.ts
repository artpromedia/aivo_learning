import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * WS8 — app-links association evidence against a DEPLOYED environment.
 *
 * Probes the two store-association endpoints the mobile release depends on:
 *
 *   GET /.well-known/apple-app-site-association   (iOS Universal Links)
 *   GET /.well-known/assetlinks.json              (Android App Links)
 *
 * Both providers fetch with NO redirect following and require a direct 200
 * with content-type application/json, so the probe uses maxRedirects: 0 and
 * treats any 3xx as failure. Content assertions are the store-submission
 * contract, and every one is a RELEASE BLOCKER by design:
 *
 *   - AASA appIDs must NOT carry the APPLETEAMID placeholder (i.e.
 *     NEXT_PUBLIC_APPLE_TEAM_ID is provisioned on the deployment) and every
 *     appID must end with the iOS bundle id;
 *   - assetlinks must state the canonical Android package with a NON-EMPTY
 *     sha256_cert_fingerprints list (ANDROID_SIGNING_FINGERPRINTS provisioned;
 *     colon-hex-32 shaped) and the handle_all_urls relation.
 *
 * A deployment still serving the placeholder/empty values FAILS this journey
 * on purpose — certification must not stamp a build whose app-links can never
 * verify on-device.
 *
 * Expected identities are PARSED from packages/mobile-store-contract (the one
 * typed registry) out of the same checkout this run certifies — no fresh
 * literals. Self-skips without E2E_BASE_URL exactly like
 * exact-sha-journeys.spec.ts; E2E_REQUIRE_STAGING_CREDS=1 turns that skip
 * into a hard failure (deploy-staging.yml certification mode).
 */

const BASE = process.env.E2E_BASE_URL;
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";

/** Fail closed in certification mode; skip only in ad-hoc local runs. */
function requireOrSkip(missing: boolean, what: string, how: string) {
  if (missing && REQUIRE_FULL_MATRIX) {
    throw new Error(
      `E2E_REQUIRE_STAGING_CREDS=1 but ${what} is not configured — refusing to certify ` +
        `a release whose ${what} journey never ran. Set ${how}.`,
    );
  }
  test.skip(missing, `set ${how} to enable this journey`);
}

// The staging project checks out the full repo (deploy-staging.yml journey-
// evidence job), so the canonical registry is readable from disk. e2e/ is a
// standalone npm package outside the pnpm workspace, hence source parsing
// rather than a workspace import.
const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");
function tsConst(name: string, src: string): string {
  const m = src.match(new RegExp(`^export const ${name} = "([^"]+)"`, "m"));
  if (!m) throw new Error(`cannot parse ${name} from canonical source`);
  return m[1];
}
const contractSrc = readFileSync(
  path.join(REPO_ROOT, "packages", "mobile-store-contract", "src", "index.ts"),
  "utf8",
);
const IOS_BUNDLE_ID = tsConst("IOS_BUNDLE_IDENTIFIER", contractSrc);
const ANDROID_PACKAGE = tsConst("ANDROID_PACKAGE_NAME", contractSrc);
const TEAM_PLACEHOLDER = tsConst(
  "APPLE_TEAM_ID_PLACEHOLDER",
  readFileSync(
    path.join(REPO_ROOT, "apps", "web", "src", "app", ".well-known", "app-links.ts"),
    "utf8",
  ),
);

const SHA256_FINGERPRINT_RE = /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/;

test.describe("app-links association files", () => {
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");

  test("AASA + assetlinks are live, redirect-free and store-verifiable", async ({ request }) => {
    // ── 1) apple-app-site-association ────────────────────────────────────────
    const aasaRes = await request.get("/.well-known/apple-app-site-association", {
      maxRedirects: 0,
    });
    expect(
      aasaRes.status(),
      "AASA must be a direct 200 (Apple's fetcher refuses redirects; a 3xx here is the failure)",
    ).toBe(200);
    expect(aasaRes.headers()["content-type"], "AASA content-type must be application/json").toMatch(
      /^application\/json\b/,
    );
    const aasa = (await aasaRes.json()) as {
      applinks?: { details?: Array<{ appIDs?: string[] }> };
      webcredentials?: { apps?: string[] };
      warning?: string;
    };
    const appIds = (aasa.applinks?.details ?? []).flatMap((d) => d.appIDs ?? []);
    expect(appIds.length, "AASA must serve at least one appID").toBeGreaterThan(0);
    for (const appId of appIds) {
      expect(
        appId,
        `appID '${appId}' still carries the ${TEAM_PLACEHOLDER} placeholder — ` +
          "NEXT_PUBLIC_APPLE_TEAM_ID is not provisioned on this deployment (release blocker)",
      ).not.toContain(TEAM_PLACEHOLDER);
      expect(
        appId.endsWith(`.${IOS_BUNDLE_ID}`),
        `appID '${appId}' must end with .${IOS_BUNDLE_ID} (mobile-store-contract iOS bundle id)`,
      ).toBe(true);
    }
    expect(
      aasa.warning,
      "AASA must not carry the misconfiguration warning key on a certified deployment",
    ).toBeUndefined();

    // ── 2) assetlinks.json ───────────────────────────────────────────────────
    const alRes = await request.get("/.well-known/assetlinks.json", { maxRedirects: 0 });
    expect(
      alRes.status(),
      "assetlinks must be a direct 200 (Google's verifier refuses redirects)",
    ).toBe(200);
    expect(
      alRes.headers()["content-type"],
      "assetlinks content-type must be application/json",
    ).toMatch(/^application\/json\b/);
    const statements = (await alRes.json()) as Array<{
      relation?: string[];
      target?: { namespace?: string; package_name?: string; sha256_cert_fingerprints?: string[] };
    }>;
    const androidStatements = statements.filter((s) => s.target?.namespace === "android_app");
    expect(androidStatements.length, "must serve an android_app statement").toBeGreaterThan(0);
    for (const s of androidStatements) {
      expect(
        s.target?.package_name,
        "package_name must be the mobile-store-contract Android package",
      ).toBe(ANDROID_PACKAGE);
      const fingerprints = s.target?.sha256_cert_fingerprints ?? [];
      expect(
        fingerprints.length,
        "sha256_cert_fingerprints must be NON-EMPTY — ANDROID_SIGNING_FINGERPRINTS is not " +
          "provisioned on this deployment; App Links autoVerify can never succeed (release blocker)",
      ).toBeGreaterThan(0);
      for (const fp of fingerprints) {
        expect(fp, `fingerprint '${fp}' must be colon-separated SHA-256 hex`).toMatch(
          SHA256_FINGERPRINT_RE,
        );
      }
      expect(
        s.relation ?? [],
        "relation must include delegate_permission/common.handle_all_urls",
      ).toContain("delegate_permission/common.handle_all_urls");
    }
  });
});
