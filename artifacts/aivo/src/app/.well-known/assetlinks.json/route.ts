/**
 * GET /.well-known/assetlinks.json — Android App Links (Digital Asset Links).
 *
 * Android's autoVerify fetcher requires a direct 200 with content type
 * `application/json` and no redirects. The statement grants
 * `delegate_permission/common.handle_all_urls` to the release-signed mobile
 * app; WHICH https URLs actually open in the app is decided by the intent
 * filters in apps/mobile/app.json (no catch-all — see ../app-links.ts).
 *
 * Env: ANDROID_SIGNING_FINGERPRINTS — comma-separated SHA-256 cert
 * fingerprints (colon-hex, from Play Console -> Setup -> App signing). Unset
 * or empty → an EMPTY fingerprint list is served (verification fails closed)
 * and a server-side warning is logged. A fake fingerprint is never served.
 */
import { ANDROID_PACKAGE, androidCertFingerprints } from "../app-links";

// Per-request evaluation: fingerprint rotation via env must not require a rebuild.
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const fingerprints = androidCertFingerprints();

  if (fingerprints.length === 0) {
    console.warn(
      "[.well-known/assetlinks.json] ANDROID_SIGNING_FINGERPRINTS is unset/empty — serving an empty sha256_cert_fingerprints list; Android App Links will NOT verify until the real signing fingerprints are configured.",
    );
  }

  const body = [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: ANDROID_PACKAGE,
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ];

  return new Response(JSON.stringify(body, null, 2), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "cache-control": "public, max-age=300",
    },
  });
}
