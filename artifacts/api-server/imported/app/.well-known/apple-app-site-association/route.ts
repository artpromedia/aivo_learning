/**
 * GET /.well-known/apple-app-site-association — iOS Universal Links (AASA).
 *
 * Apple requires this EXACT path with NO file extension and an
 * `application/json` content type, served with a 200 and no redirects
 * (Apple's CDN fetcher does not follow them). A static public/ file cannot
 * carry the extensionless name portably, so it is a route handler.
 *
 * The path allowlist deliberately has NO catch-all "/" — see
 * src/app/.well-known/app-links.ts and docs/mobile-app/19-app-links-and-aasa.md.
 *
 * Env: NEXT_PUBLIC_APPLE_TEAM_ID (Apple Developer Team ID). Unset → the
 * clearly-marked APPLETEAMID placeholder is served (fails Apple verification
 * by design) plus a top-level "warning" key and a server-side log line.
 */
import {
  APP_LINK_EXCLUDED_PATTERNS,
  APP_LINK_PATH_PREFIXES,
  APPLE_TEAM_ID_PLACEHOLDER,
  appleAppId,
  appleTeamId,
} from "../app-links";

// Always evaluated per-request so a runtime-injected Team ID (container env)
// is honored — never frozen into a build-time static response.
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const appId = appleAppId();

  // Exclusions first (Apple matches components in order, first match wins),
  // then, per native prefix, the exact path and everything under it.
  const components: Array<Record<string, unknown>> = [
    ...APP_LINK_EXCLUDED_PATTERNS.map((pattern) => ({
      "/": pattern,
      exclude: true,
      comment: "Browser-only surface — never opened in the mobile app.",
    })),
    ...APP_LINK_PATH_PREFIXES.flatMap((prefix) => [{ "/": prefix }, { "/": `${prefix}/*` }]),
  ];

  const body: Record<string, unknown> = {
    applinks: {
      apps: [],
      details: [{ appIDs: [appId], components }],
    },
    // Password/passkey autofill association (same app identity).
    webcredentials: { apps: [appId] },
  };

  if (appleTeamId() === APPLE_TEAM_ID_PLACEHOLDER) {
    body.warning =
      "NEXT_PUBLIC_APPLE_TEAM_ID is not set: appIDs use the APPLETEAMID placeholder and Apple will not verify this file until the real Team ID is deployed.";
    console.warn(
      "[.well-known/apple-app-site-association] NEXT_PUBLIC_APPLE_TEAM_ID is unset — serving the APPLETEAMID placeholder; Universal Links will NOT verify.",
    );
  }

  return new Response(JSON.stringify(body, null, 2), {
    status: 200,
    headers: {
      "content-type": "application/json",
      // Apple's CDN refetches on its own cadence; a short TTL keeps rotations fast.
      "cache-control": "public, max-age=300",
    },
  });
}
