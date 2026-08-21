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
 * GATES: E2E_APEX_URL (repo variable STAGING_APEX_URL) names the deployed
 * apex/marketing origin; E2E_APEX_WWW_URL optionally names the www variant
 * for (c). Apex DNS is OPTIONAL until it exists (deploy-staging.yml wires
 * the variable when provisioned), so unlike credential gates this one never
 * hard-fails under E2E_REQUIRE_STAGING_CREDS — an absent apex host is a
 * pending provisioning state, not a certifiable regression. The skip message
 * says PENDING so a skipped run can never read as a pass; this spec runs in
 * the staging-contract-chromium project, outside the zero-skip ran-count
 * gates, precisely so that honesty is possible.
 */

const BASE = process.env.E2E_BASE_URL;
const APEX = process.env.E2E_APEX_URL?.replace(/\/+$/, "");
const APEX_WWW = process.env.E2E_APEX_WWW_URL?.replace(/\/+$/, "");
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
    const absolute = new URL(location!, current).toString();
    locations.push(absolute);
    current = absolute;
  }
  return locations;
}

test.describe("canonical auth host — apex 308 discipline (contract 02)", () => {
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");
  test.skip(
    !APEX,
    "PENDING: apex host not provisioned — set E2E_APEX_URL (repo variable STAGING_APEX_URL) " +
      "once apex DNS exists; canonical-host journeys stay PENDING, not certified",
  );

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
      const url = new URL(location!, `${APEX}${path}`);
      expect(url.host, `[${journey}] the hop must land on the app host (E2E_BASE_URL)`).toBe(
        APP_HOST,
      );
      expect(url.pathname, `[${journey}] the path must be preserved across the hop`).toBe(path);
      expect(url.searchParams.get("plan"), `[${journey}] allowlisted plan must ride`).toBe("pro");
      expect(url.searchParams.get("locale"), `[${journey}] allowlisted locale must ride`).toBe("es");
      expect(
        url.searchParams.has("email"),
        `[${journey}] email must be STRIPPED — no identifier may ride a redirect URL`,
      ).toBe(false);
      expect(
        location!,
        `[${journey}] the Location must carry no email in ANY encoding`,
      ).not.toMatch(/@|%40/i);
      // The middleware's designed testability marker (E2E id auth-host-canonical).
      expect(
        res.headers()["x-auth-host-redirect"],
        `[${journey}] the app-owned redirect must stamp x-auth-host-redirect (middleware, not an unversioned edge rule)`,
      ).toMatch(/^(apex|www)$/);
    });
  }

  test("POST www /api/auth/clerk/session → 404, never a cross-host redirect", async ({ request }) => {
    test.skip(
      !APEX_WWW,
      "PENDING: www variant not provisioned — set E2E_APEX_WWW_URL (repo variable STAGING_APEX_WWW_URL) once www DNS exists",
    );
    const journey = "canonical-host www auth API";
    const res = await request.post(`${APEX_WWW}/api/auth/clerk/session`, {
      maxRedirects: 0,
      data: {},
    });
    expect(
      res.status(),
      `[${journey}] the auth API must be ABSENT on the marketing host — a 308 on a credential POST is a downgrade path`,
    ).toBe(404);
    expect(
      res.headers()["location"],
      `[${journey}] a refused credential POST must carry NO Location`,
    ).toBeUndefined();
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
            hop,
            `[${journey}] ${path}: hop URL must never carry ${name} (contract 02 — never in a URL, either host, any hop)`,
          ).not.toMatch(re);
        }
        // Raw + URL-encoded probe values, belt and braces over the shapes.
        for (const [probeName, value] of Object.entries(PII_PROBES)) {
          expect(hop, `[${journey}] ${path}: hop URL must not carry the ${probeName} probe`).not.toContain(
            encodeURIComponent(value),
          );
        }
      }
    }
  });
});
