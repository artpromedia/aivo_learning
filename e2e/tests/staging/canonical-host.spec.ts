import { test, expect, type APIRequestContext } from "@playwright/test";

/**
 * WS-8 — canonical auth host discipline against the DEPLOYED marketing hosts
 * (design contract 02, workstream 4; apps/web/src/middleware.ts
 * authHostRedirect is the implementation, apps/web/src/lib/auth/__tests__/
 * canonical-host.test.ts its hermetic twin).
 *
 * app.aivolearning.com owns ALL adult auth + authenticated routes; the apex
 * (+www) is marketing only. This spec proves the live edge honours that:
 *
 *   (a/b) GET apex /signin | /welcome | /parent → ONE 308 to the app host,
 *         path preserved, ONLY allowlisted query params carried (plan,
 *         locale, returnTo, invite/invitation, org) — email STRIPPED;
 *   (c)   POST www /api/auth/clerk/session → 404, never a Location: a
 *         method-preserving 308 on a credential POST is a downgrade path,
 *         so the auth API is ABSENT on the marketing hosts, not redirected;
 *   (d)   fuzz — a probe request carrying email/phone/token/subject-shaped
 *         params is walked hop by hop and NO Location URL on any hop may
 *         contain any identifier or token-shaped substring (contract 02:
 *         "never in a URL — either host, any hop").
 *
 * GATES: E2E_APEX_URL and E2E_APEX_WWW_URL name operator-approved staging
 * marketing origins. Both are required in certification mode. The required
 * contract manifest also rejects missing/skipped rows; an advertised route
 * without deployed proof cannot mint a clean staging marker.
 */

const BASE = process.env.E2E_BASE_URL;
const APEX = process.env.E2E_APEX_URL?.replace(/\/+$/, "");
const APEX_WWW = process.env.E2E_APEX_WWW_URL?.replace(/\/+$/, "");
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";
test.use({ trace: "off", video: "off", screenshot: "off" });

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

function safeLocation(location: string, origin: string, journey: string) {
  try { return new URL(location, origin); }
  catch { throw new Error(`[${journey}] invalid redirect destination (value redacted)`); }
}

/** The app host every apex auth GET must land on. */
const APP_HOST = BASE ? new URL(BASE).host : "";

/**
 * Identifier/token probes for the fuzz leg. Values are synthetic by
 * construction; the assertion is that NONE of them (raw or URL-encoded)
 * survives into any redirect Location.
 */
const PII_PROBES = {
  email: "probe@example.com",
  phone: "+15555550123",
  token: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJwcm9iZSJ9.c2lnbmF0dXJl",
  subject: "user_2ProbeClerkSubject00",
} as const;

/** Substrings that must never appear in a hop URL, in any encoding. */
const FORBIDDEN_IN_LOCATION: Array<{ name: string; re: RegExp }> = [
  { name: "email (raw or encoded @)", re: /@|%40/i },
  { name: "phone digits", re: /5555550123/ },
  { name: "JWT/token shape", re: /eyJ[A-Za-z0-9_-]{8,}/ },
  { name: "Clerk subject shape", re: /user_2[A-Za-z0-9]{8,}/ },
];

/**
 * Follow the redirect chain manually (redirects DISABLED on every request so
 * each Location is observable) and return every absolute Location URL.
 */
async function walkHops(
  api: APIRequestContext,
  startUrl: string,
  journey: string,
): Promise<string[]> {
  const locations: string[] = [];
  let current = startUrl;
  for (let hop = 0; hop < 5; hop++) {
    const res = await api.get(current, { maxRedirects: 0 });
    if (res.status() < 300 || res.status() >= 400) break;
    const location = res.headers()["location"];
    expect(location, `[${journey}] hop ${hop} (${res.status()}) must carry a Location`).toBeTruthy();
    const absolute = safeLocation(location!, current, journey).toString();
    locations.push(absolute);
    for (const { name, re } of FORBIDDEN_IN_LOCATION) {
      expect(!re.test(absolute), `[${journey}] hop ${hop} must not contain ${name}`).toBe(true);
    }
    current = absolute;
    if (hop === 4) throw new Error(`[${journey}] redirect chain did not terminate within five hops`);
  }
  return locations;
}

test.describe("canonical auth host — apex 308 discipline (contract 02)", () => {
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");
  requireOrSkip(!APEX, "the marketing apex", "E2E_APEX_URL (STAGING_APEX_URL)");
  requireOrSkip(!APEX_WWW, "the marketing www origin", "E2E_APEX_WWW_URL (STAGING_APEX_WWW_URL)");

  for (const path of ["/signin", "/welcome", "/parent"] as const) {
    test(`GET apex ${path} → single 308 to the app host, allowlist carried, email stripped`, async ({ request }) => {
      const journey = `canonical-host ${path}`;
      const res = await request.get(
        `${APEX}${path}?plan=pro&locale=es&email=${encodeURIComponent(PII_PROBES.email)}`,
        { maxRedirects: 0 },
      );
      expect(
        res.status(),
        `[${journey}] the apex must answer a PERMANENT method-preserving 308 (got ${res.status()})`,
      ).toBe(308);

      const location = res.headers()["location"];
      expect(location, `[${journey}] the 308 must carry a Location`).toBeTruthy();
      const url = safeLocation(location!, `${APEX}${path}`, journey);
      expect(url.host === APP_HOST && url.protocol === new URL(BASE!).protocol,
        `[${journey}] the hop must land on the approved app origin`).toBe(true);
      expect(url.pathname === path, `[${journey}] the path must be preserved across the hop`).toBe(true);
      expect(url.searchParams.get("plan") === "pro", `[${journey}] allowlisted plan must ride`).toBe(true);
      expect(url.searchParams.get("locale") === "es", `[${journey}] allowlisted locale must ride`).toBe(true);
      expect(
        url.searchParams.has("email"),
        `[${journey}] email must be STRIPPED — no identifier may ride a redirect URL`,
      ).toBe(false);
      expect(!/@|%40/i.test(location!), `[${journey}] Location must carry no email`).toBe(true);
      expect([...url.searchParams.keys()].every((key) => ["plan", "locale"].includes(key)),
        `[${journey}] only approved query fields survive`).toBe(true);
      // The middleware's designed testability marker (E2E id auth-host-canonical).
      expect(
        /^(apex|www)$/.test(res.headers()["x-auth-host-redirect"] ?? ""),
        `[${journey}] the app-owned redirect must stamp x-auth-host-redirect (middleware, not an unversioned edge rule)`,
      ).toBe(true);
    });
  }

  test("POST www /api/auth/clerk/session → 404, never a cross-host redirect", async ({ request }) => {
    const journey = "canonical-host www auth API";
    for (const origin of [APEX, APEX_WWW]) {
      const res = await request.post(`${origin}/api/auth/clerk/session`, {
        maxRedirects: 0,
        data: { token: "canonical-host-probe-not-a-token" },
      });
      expect(res.status(), `[${journey}] the auth API must refuse credential POSTs`).toBe(404);
      expect(res.headers()["location"] === undefined,
        `[${journey}] a refused credential POST must carry NO Location`).toBe(true);
    }
  });

  test("fuzz: no email/phone/token/subject-shaped substring in any hop's Location", async ({ request }) => {
    const journey = "canonical-host fuzz";
    for (const path of ["/signin", "/welcome", "/parent"] as const) {
      const probeQuery = new URLSearchParams({
        plan: "pro",
        locale: "es",
        email: PII_PROBES.email,
        phone: PII_PROBES.phone,
        token: PII_PROBES.token,
        clerk_subject: PII_PROBES.subject,
      });
      const hops = await walkHops(request, `${APEX}${path}?${probeQuery}`, journey);
      expect(hops.length, `[${journey}] ${path} must produce at least the apex→app hop`).toBeGreaterThan(0);
      for (const hop of hops) {
        for (const { name, re } of FORBIDDEN_IN_LOCATION) {
          expect(
            !re.test(hop),
            `[${journey}] ${path}: hop URL must never carry ${name} (contract 02 — never in a URL, either host, any hop)`,
          ).toBe(true);
        }
        // Raw + URL-encoded probe values, belt and braces over the shapes.
        for (const [probeName, value] of Object.entries(PII_PROBES)) {
          expect(!hop.includes(encodeURIComponent(value)),
            `[${journey}] ${path}: hop URL must not carry the ${probeName} probe`).toBe(true);
        }
      }
    }
  });
});
