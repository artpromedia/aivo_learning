import { createHash } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import {
  createPkceMaterial,
  isAllowedOAuthRedirectUri,
  sha256Base64Url,
} from "../lib/oauth-transactions.js";

const originalAppUrl = process.env.APP_URL;
const originalCallback = process.env.INTEGRATION_OAUTH_CALLBACK_URL;
const originalAllowlist = process.env.INTEGRATION_OAUTH_REDIRECT_URIS;

afterEach(() => {
  if (originalAppUrl === undefined) delete process.env.APP_URL;
  else process.env.APP_URL = originalAppUrl;
  if (originalCallback === undefined) delete process.env.INTEGRATION_OAUTH_CALLBACK_URL;
  else process.env.INTEGRATION_OAUTH_CALLBACK_URL = originalCallback;
  if (originalAllowlist === undefined) delete process.env.INTEGRATION_OAUTH_REDIRECT_URIS;
  else process.env.INTEGRATION_OAUTH_REDIRECT_URIS = originalAllowlist;
});

describe("integration OAuth security primitives", () => {
  it("creates high-entropy, unique S256 PKCE material", () => {
    const first = createPkceMaterial();
    const second = createPkceMaterial();

    expect(first.verifier.length).toBeGreaterThanOrEqual(43);
    expect(first.verifier).not.toBe(second.verifier);
    expect(first.challenge).toBe(
      createHash("sha256").update(first.verifier).digest("base64url"),
    );
  });

  it("hashes opaque state without persisting the bearer value", () => {
    const state = "opaque-state-value-that-only-the-browser-knows";
    const hash = sha256Base64Url(state);

    expect(hash).toHaveLength(43);
    expect(hash).not.toContain(state);
  });

  it("accepts only exact configured callback URIs", () => {
    process.env.APP_URL = "https://app.aivo.example";
    process.env.INTEGRATION_OAUTH_REDIRECT_URIS =
      "https://gateway.aivo.example/api/integrations/oauth/callback";

    expect(
      isAllowedOAuthRedirectUri(
        "https://app.aivo.example/api/integrations/oauth/callback",
      ),
    ).toBe(true);
    expect(
      isAllowedOAuthRedirectUri(
        "https://gateway.aivo.example/api/integrations/oauth/callback",
      ),
    ).toBe(true);
    expect(
      isAllowedOAuthRedirectUri(
        "https://attacker.example/api/integrations/oauth/callback",
      ),
    ).toBe(false);
    expect(
      isAllowedOAuthRedirectUri(
        "https://app.aivo.example/api/integrations/oauth/callback?next=https://attacker.example",
      ),
    ).toBe(false);
  });
});
