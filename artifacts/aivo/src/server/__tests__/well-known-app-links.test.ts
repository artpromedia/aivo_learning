/**
 * /.well-known app-association endpoints (Phase 14 — universal/app links).
 *
 * Drives the real route handlers in src/app/.well-known/ and proves:
 *  - 200 + EXACT `application/json` content type, no redirect (Apple/Google
 *    fetchers refuse redirects and Apple requires the extensionless path);
 *  - AASA shape: appIDs from NEXT_PUBLIC_APPLE_TEAM_ID (placeholder clearly
 *    marked when unset), components mirror the native path prefixes, and
 *    /admin//api are never INCLUDED paths;
 *  - assetlinks shape: handle_all_urls relation, com.aivo.mobile target,
 *    fingerprints parsed from ANDROID_SIGNING_FINGERPRINTS — empty env serves
 *    an EMPTY list plus a server-side warning, never a fake fingerprint;
 *  - the web-side path allowlist stays in lockstep with the Android intent
 *    filters in apps/mobile/app.json (cross-artifact drift fails here).
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GET as getAasa } from "../../app/.well-known/apple-app-site-association/route";
import { GET as getAssetLinks } from "../../app/.well-known/assetlinks.json/route";
import {
  ANDROID_PACKAGE,
  APP_LINK_PATH_PREFIXES,
  APPLE_TEAM_ID_PLACEHOLDER,
  IOS_BUNDLE_ID,
} from "../../app/.well-known/app-links";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_APP_JSON = path.resolve(__dirname, "../../../..", "mobile", "app.json");
const STORE_CONTRACT_SRC = path.resolve(
  __dirname,
  "../../../../..",
  "packages",
  "mobile-store-contract",
  "src",
  "index.ts",
);

/** Parse an `export const NAME = "value"` literal out of the canonical
 * registry source — apps/web does not depend on @aivo/mobile-store-contract,
 * so the lock reads the source from disk (same pattern as MOBILE_APP_JSON). */
function contractConst(name: string): string {
  const src = readFileSync(STORE_CONTRACT_SRC, "utf8");
  const m = src.match(new RegExp(`^export const ${name} = "([^"]+)"`, "m"));
  if (!m) throw new Error(`cannot parse ${name} from ${STORE_CONTRACT_SRC}`);
  return m[1];
}

type AasaComponent = { "/": string; exclude?: boolean };
type AasaBody = {
  applinks: { apps: unknown[]; details: Array<{ appIDs: string[]; components: AasaComponent[] }> };
  webcredentials: { apps: string[] };
  warning?: string;
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("GET /.well-known/apple-app-site-association", () => {
  it("returns 200, exact application/json, no redirect", async () => {
    const res = await getAasa();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(res.headers.get("location")).toBeNull();
  });

  it("uses NEXT_PUBLIC_APPLE_TEAM_ID for appIDs when set (no placeholder, no warning)", async () => {
    vi.stubEnv("NEXT_PUBLIC_APPLE_TEAM_ID", "TEAM1234XY");
    const body = (await (await getAasa()).json()) as AasaBody;
    expect(body.applinks.details[0].appIDs).toEqual([`TEAM1234XY.${IOS_BUNDLE_ID}`]);
    expect(body.webcredentials.apps).toEqual([`TEAM1234XY.${IOS_BUNDLE_ID}`]);
    expect(body.warning).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain(APPLE_TEAM_ID_PLACEHOLDER);
  });

  it("serves the clearly-marked placeholder + warning when the Team ID env is unset", async () => {
    vi.stubEnv("NEXT_PUBLIC_APPLE_TEAM_ID", "");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const body = (await (await getAasa()).json()) as AasaBody;
    expect(body.applinks.details[0].appIDs).toEqual([`${APPLE_TEAM_ID_PLACEHOLDER}.${IOS_BUNDLE_ID}`]);
    expect(body.warning).toContain("NEXT_PUBLIC_APPLE_TEAM_ID");
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("components mirror every native path prefix (exact + subtree), and /admin//api are never included", async () => {
    const body = (await (await getAasa()).json()) as AasaBody;
    const components = body.applinks.details[0].components;
    const included = components.filter((c) => !c.exclude).map((c) => c["/"]);
    const excluded = components.filter((c) => c.exclude === true).map((c) => c["/"]);

    for (const prefix of APP_LINK_PATH_PREFIXES) {
      expect(included).toContain(prefix);
      expect(included).toContain(`${prefix}/*`);
    }
    // No catch-all, and admin/API surfaces are exclusion-listed, never included.
    expect(included).not.toContain("/");
    expect(included).not.toContain("/*");
    expect(included.some((p) => p.startsWith("/admin"))).toBe(false);
    expect(included.some((p) => p.startsWith("/api"))).toBe(false);
    expect(excluded).toContain("/admin/*");
    expect(excluded).toContain("/api/*");
    // Exclusions come first: Apple evaluates components in order.
    const firstIncludeIdx = components.findIndex((c) => !c.exclude);
    const lastExcludeIdx = components.map((c) => c.exclude === true).lastIndexOf(true);
    expect(lastExcludeIdx).toBeLessThan(firstIncludeIdx);
  });
});

describe("GET /.well-known/assetlinks.json", () => {
  it("returns 200, exact application/json, no redirect, handle_all_urls for com.aivo.mobile", async () => {
    const res = await getAssetLinks();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json");
    expect(res.headers.get("location")).toBeNull();
    const body = (await res.json()) as Array<{
      relation: string[];
      target: { namespace: string; package_name: string; sha256_cert_fingerprints: string[] };
    }>;
    expect(body).toHaveLength(1);
    expect(body[0].relation).toEqual(["delegate_permission/common.handle_all_urls"]);
    expect(body[0].target.namespace).toBe("android_app");
    expect(body[0].target.package_name).toBe(ANDROID_PACKAGE);
  });

  it("parses comma-separated fingerprints from ANDROID_SIGNING_FINGERPRINTS (trimmed, uppercased)", async () => {
    const fp1 = "14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5";
    const fp2 = "aa:bb:cc:dd:ee:ff:00:11:22:33:44:55:66:77:88:99:aa:bb:cc:dd:ee:ff:00:11:22:33:44:55:66:77:88:99";
    vi.stubEnv("ANDROID_SIGNING_FINGERPRINTS", ` ${fp1} , ${fp2} `);
    const body = (await (await getAssetLinks()).json()) as Array<{
      target: { sha256_cert_fingerprints: string[] };
    }>;
    expect(body[0].target.sha256_cert_fingerprints).toEqual([fp1, fp2.toUpperCase()]);
  });

  it("empty env → EMPTY fingerprint list (never fabricated) + a server-side warning", async () => {
    vi.stubEnv("ANDROID_SIGNING_FINGERPRINTS", "");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const body = (await (await getAssetLinks()).json()) as Array<{
      target: { sha256_cert_fingerprints: string[] };
    }>;
    expect(body[0].target.sha256_cert_fingerprints).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain("ANDROID_SIGNING_FINGERPRINTS");
  });
});

describe("cross-artifact parity with apps/mobile/app.json", () => {
  it("web APP_LINK_PATH_PREFIXES === android intentFilters pathPrefix set", () => {
    const appJson = JSON.parse(readFileSync(MOBILE_APP_JSON, "utf8")) as {
      expo: {
        android: {
          package: string;
          intentFilters: Array<{
            autoVerify?: boolean;
            data: Array<{ scheme: string; host: string; pathPrefix: string }>;
          }>;
        };
        ios: { bundleIdentifier: string; associatedDomains: string[] };
      };
    };
    const filters = appJson.expo.android.intentFilters;
    expect(filters).toHaveLength(1);
    expect(filters[0].autoVerify).toBe(true);
    const nativePrefixes = filters[0].data.map((d) => d.pathPrefix);
    for (const d of filters[0].data) {
      expect(d.scheme).toBe("https");
      expect(d.host).toBe("app.aivolearning.com");
    }
    expect([...nativePrefixes].sort()).toEqual([...APP_LINK_PATH_PREFIXES].sort());
    // Platform identities stay aligned with what the web endpoints serve.
    // They are intentionally DIFFERENT values (see app-links.ts): the AASA
    // must carry the iOS bundle id, assetlinks the Android package.
    expect(appJson.expo.android.package).toBe(ANDROID_PACKAGE);
    expect(appJson.expo.ios.bundleIdentifier).toBe(IOS_BUNDLE_ID);
    expect(appJson.expo.ios.associatedDomains).toContain("applinks:app.aivolearning.com");
  });
});

/**
 * Store-submission readiness checks (WS8/WS9). What the routes serve once the
 * two operator env vars are provisioned must be EXACTLY what the canonical
 * registry (@aivo/mobile-store-contract) declares — the same shapes the live
 * smoke gate (scripts/smoke/smoke-host-routing.sh app-links section) and the
 * staging journey (e2e/tests/staging/app-links.spec.ts) assert against the
 * deployed environment.
 */
describe("store-submission readiness (contract-locked)", () => {
  const SHA256_FINGERPRINT_RE = /^[0-9A-F]{2}(:[0-9A-F]{2}){31}$/;

  it("web identity constants equal the canonical mobile-store-contract values", () => {
    expect(IOS_BUNDLE_ID).toBe(contractConst("IOS_BUNDLE_IDENTIFIER"));
    expect(ANDROID_PACKAGE).toBe(contractConst("ANDROID_PACKAGE_NAME"));
  });

  it("with NEXT_PUBLIC_APPLE_TEAM_ID set, every served appID is exactly TEAMID.<contract iOS bundle id>", async () => {
    const teamId = "TEAM1234XY";
    vi.stubEnv("NEXT_PUBLIC_APPLE_TEAM_ID", teamId);
    const body = (await (await getAasa()).json()) as AasaBody;
    const expected = `${teamId}.${contractConst("IOS_BUNDLE_IDENTIFIER")}`;
    for (const detail of body.applinks.details) {
      expect(detail.appIDs).toEqual([expected]);
    }
    expect(body.webcredentials.apps).toEqual([expected]);
    expect(body.warning).toBeUndefined();
  });

  it("with ANDROID_SIGNING_FINGERPRINTS set, every served fingerprint parses as colon-hex-32 SHA-256", async () => {
    const fp1 =
      "14:6D:E9:83:C5:73:06:50:D8:EE:B9:95:2F:34:FC:64:16:A0:83:42:E6:1D:BE:A8:8A:04:96:B2:3F:CF:44:E5";
    const fp2 =
      "aa:bb:cc:dd:ee:ff:00:11:22:33:44:55:66:77:88:99:aa:bb:cc:dd:ee:ff:00:11:22:33:44:55:66:77:88:99";
    vi.stubEnv("ANDROID_SIGNING_FINGERPRINTS", `${fp1},${fp2}`);
    const body = (await (await getAssetLinks()).json()) as Array<{
      target: { package_name: string; sha256_cert_fingerprints: string[] };
    }>;
    expect(body[0].target.package_name).toBe(contractConst("ANDROID_PACKAGE_NAME"));
    expect(body[0].target.sha256_cert_fingerprints).toHaveLength(2);
    for (const fp of body[0].target.sha256_cert_fingerprints) {
      expect(fp).toMatch(SHA256_FINGERPRINT_RE);
    }
  });
});
