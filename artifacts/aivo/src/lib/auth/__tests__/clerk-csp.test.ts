/**
 * Clerk CSP derivation (design contract spec/03 boot gate + WS-A):
 *  - the Frontend API host is DERIVED from the publishable key exactly the way
 *    the ops verifier derives it (pk_(test|live)_ + base64("host$"));
 *  - a malformed key fails CLOSED: nothing is added, the policy stays valid,
 *    and the static allowlist (dev wildcard + staging + production custom
 *    domains) keeps the known instances working;
 *  - development, staging and production postures each produce a policy that
 *    admits their Clerk instance.
 */
import { describe, it, expect } from "vitest";
import {
  buildCsp,
  clerkCspOrigins,
  clerkIssuerHost,
  deriveClerkFrontendApiHost,
  CLERK_DEV_HOST_PATTERN,
  CLERK_PRODUCTION_HOST,
  CLERK_STAGING_HOST,
} from "../clerk-csp";

const b64 = (value: string) => Buffer.from(value, "utf8").toString("base64");
const pk = (host: string, mode: "test" | "live" = "live") =>
  // Clerk keys strip the base64 padding; the deriver must re-pad.
  `pk_${mode}_${b64(`${host}$`).replace(/=+$/, "")}`;

const PAY = {
  payScript: "https://js.stripe.com",
  payConnect: "https://api.stripe.com",
  payFrame: "https://js.stripe.com",
  siblingConnect: "https://help.aivolearning.com",
};

function cspFor(env: NodeJS.ProcessEnv, opts: { clerkEnabled?: boolean; dev?: boolean } = {}) {
  return buildCsp({
    clerkEnabled: opts.clerkEnabled ?? true,
    dev: opts.dev ?? false,
    clerk: clerkCspOrigins(env),
    ...PAY,
  });
}

describe("deriveClerkFrontendApiHost", () => {
  it("decodes the host from a live key (padding stripped, $ suffix)", () => {
    expect(deriveClerkFrontendApiHost(pk("clerk.aivolearning.com"))).toBe("clerk.aivolearning.com");
    expect(deriveClerkFrontendApiHost(pk("witty-osprey-12.clerk.accounts.dev", "test"))).toBe(
      "witty-osprey-12.clerk.accounts.dev",
    );
  });

  it("normalizes case and tolerates whitespace", () => {
    expect(deriveClerkFrontendApiHost(` ${pk("Clerk.Staging.Aivolearning.Com")} `)).toBe(
      "clerk.staging.aivolearning.com",
    );
  });

  it("fails closed on every malformed shape", () => {
    expect(deriveClerkFrontendApiHost(null)).toBeNull();
    expect(deriveClerkFrontendApiHost("")).toBeNull();
    expect(deriveClerkFrontendApiHost("sk_live_abc")).toBeNull(); // wrong prefix
    expect(deriveClerkFrontendApiHost("pk_live_")).toBeNull(); // empty payload
    expect(deriveClerkFrontendApiHost("pk_live_!!!not-base64!!!")).toBeNull();
    expect(deriveClerkFrontendApiHost(`pk_live_${b64("$")}`)).toBeNull(); // empty host
    expect(deriveClerkFrontendApiHost(`pk_live_${b64("no dots$")}`)).toBeNull(); // spaces
    expect(deriveClerkFrontendApiHost(`pk_live_${b64("single-label$")}`)).toBeNull();
    expect(deriveClerkFrontendApiHost(`pk_live_${b64("host:443$")}`)).toBeNull(); // port
    expect(deriveClerkFrontendApiHost(`pk_live_${b64("https://x.dev$")}`)).toBeNull(); // scheme
    // CSP-injection attempt: directive metacharacters never survive validation.
    expect(deriveClerkFrontendApiHost(`pk_live_${b64("evil.com; script-src *$")}`)).toBeNull();
    expect(deriveClerkFrontendApiHost(`pk_live_${b64("evil.com evil2.com$")}`)).toBeNull();
    expect(deriveClerkFrontendApiHost(`pk_live_${b64("*.evil.com$")}`)).toBeNull(); // wildcard
  });
});

describe("clerkIssuerHost", () => {
  it("extracts the issuer host and fails closed on malformed URLs", () => {
    expect(clerkIssuerHost({ CLERK_ISSUER: "https://clerk.aivolearning.com" } as never)).toBe(
      "clerk.aivolearning.com",
    );
    expect(
      clerkIssuerHost({ NEXT_PUBLIC_CLERK_ISSUER: "https://clerk.staging.aivolearning.com/" } as never),
    ).toBe("clerk.staging.aivolearning.com");
    expect(clerkIssuerHost({ CLERK_ISSUER: "not a url" } as never)).toBeNull();
    expect(clerkIssuerHost({} as never)).toBeNull();
  });
});

describe("clerkCspOrigins", () => {
  it("always ships the static allowlist (dev wildcard + staging + production)", () => {
    const origins = clerkCspOrigins({} as never);
    for (const list of [origins.script, origins.connect]) {
      expect(list).toContain(CLERK_DEV_HOST_PATTERN);
      expect(list).toContain(`https://${CLERK_STAGING_HOST}`);
      expect(list).toContain(`https://${CLERK_PRODUCTION_HOST}`);
    }
  });

  it("does not duplicate hosts already covered by the static allowlist", () => {
    for (const host of [
      CLERK_PRODUCTION_HOST,
      CLERK_STAGING_HOST,
      "witty-osprey-12.clerk.accounts.dev",
    ]) {
      const origins = clerkCspOrigins({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: pk(host) } as never);
      expect(origins.connect.filter((o) => o === `https://${host}`).length).toBeLessThanOrEqual(1);
      expect(origins.connect).toHaveLength(3); // nothing appended
    }
  });

  it("appends a novel derived host (future custom domain) to script+connect", () => {
    const env = { NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: pk("clerk.eu.aivolearning.com") } as never;
    const origins = clerkCspOrigins(env);
    expect(origins.script).toContain("https://clerk.eu.aivolearning.com");
    expect(origins.connect).toContain("https://clerk.eu.aivolearning.com");
  });

  it("drops a derived host that contradicts the configured issuer (fail closed)", () => {
    const env = {
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: pk("clerk.other-instance.dev"),
      CLERK_ISSUER: "https://clerk.aivolearning.com",
    } as never;
    const origins = clerkCspOrigins(env);
    expect(origins.connect).not.toContain("https://clerk.other-instance.dev");
    expect(origins.connect).toHaveLength(3); // static allowlist only
  });

  it("contributes nothing extra for a malformed key — policy never widens or breaks", () => {
    const origins = clerkCspOrigins({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_garbage!!" } as never);
    expect(origins.connect).toHaveLength(3);
    expect(origins.script).toHaveLength(4); // 3 hosts + Turnstile
  });
});

describe("CSP postures", () => {
  it("development: dev instance admitted via the wildcard, 'unsafe-eval' granted", () => {
    const csp = cspFor(
      { NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: pk("witty-osprey-12.clerk.accounts.dev", "test") } as never,
      { dev: true },
    );
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toMatch(/script-src [^;]*https:\/\/\*\.clerk\.accounts\.dev/);
    expect(csp).toMatch(/connect-src [^;]*https:\/\/\*\.clerk\.accounts\.dev/);
    expect(csp).toContain("worker-src 'self' blob:");
  });

  it("staging: clerk.staging.aivolearning.com admitted in script-src and connect-src", () => {
    const csp = cspFor({
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: pk(CLERK_STAGING_HOST),
      CLERK_ISSUER: `https://${CLERK_STAGING_HOST}`,
    } as never);
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toMatch(/script-src [^;]*https:\/\/clerk\.staging\.aivolearning\.com/);
    expect(csp).toMatch(/connect-src [^;]*https:\/\/clerk\.staging\.aivolearning\.com/);
  });

  it("production: clerk.aivolearning.com admitted; img/frame origins scoped per directive", () => {
    const csp = cspFor({
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: pk(CLERK_PRODUCTION_HOST),
      CLERK_ISSUER: `https://${CLERK_PRODUCTION_HOST}`,
    } as never);
    expect(csp).toMatch(/script-src [^;]*https:\/\/clerk\.aivolearning\.com/);
    expect(csp).toMatch(/connect-src [^;]*https:\/\/clerk\.aivolearning\.com/);
    expect(csp).toMatch(/img-src [^;]*https:\/\/img\.clerk\.com/);
    expect(csp).toMatch(/frame-src [^;]*https:\/\/challenges\.cloudflare\.com/);
    // Turnstile never leaks into connect-src; the image CDN never into script-src.
    expect(csp).not.toMatch(/connect-src [^;]*challenges\.cloudflare\.com/);
    expect(csp).not.toMatch(/script-src [^;]*img\.clerk\.com/);
  });

  it("malformed key: posture keeps the full static allowlist and stays parseable", () => {
    const csp = cspFor({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_%%%" } as never);
    expect(csp).toMatch(/script-src [^;]*https:\/\/clerk\.aivolearning\.com/);
    expect(csp).toMatch(/connect-src [^;]*https:\/\/clerk\.staging\.aivolearning\.com/);
    // Every directive still well-formed: "name value(s)" segments only.
    for (const directive of csp.split("; ")) {
      expect(directive).toMatch(/^[a-z-]+( [^;]+)?$/);
    }
  });

  it("legacy deployment (Clerk off): zero Clerk origins, no worker-src", () => {
    const csp = cspFor({} as never, { clerkEnabled: false });
    expect(csp).not.toContain("clerk");
    expect(csp).not.toContain("worker-src");
    expect(csp).not.toContain("challenges.cloudflare.com");
  });
});
