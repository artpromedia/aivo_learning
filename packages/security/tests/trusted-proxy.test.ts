import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { TrustedProxyConfigError, trustedProxySetting } from "../src/trusted-proxy.js";

describe("trustedProxySetting", () => {
  it("trusts none when nothing is configured", () => {
    assert.equal(trustedProxySetting("IDENTITY_TRUSTED_PROXY_CIDRS", { NODE_ENV: "production" }), false);
    assert.equal(trustedProxySetting(undefined, {}), false);
  });

  it("uses the service-specific list, then the generic one", () => {
    assert.deepEqual(
      trustedProxySetting("IDENTITY_TRUSTED_PROXY_CIDRS", {
        IDENTITY_TRUSTED_PROXY_CIDRS: "10.0.0.0/8, 172.16.0.0/12",
        TRUSTED_PROXY_CIDRS: "192.168.0.0/16",
      }),
      ["10.0.0.0/8", "172.16.0.0/12"],
    );
    assert.deepEqual(trustedProxySetting("IDENTITY_TRUSTED_PROXY_CIDRS", { TRUSTED_PROXY_CIDRS: "192.168.0.0/16,fd00::/8" }), [
      "192.168.0.0/16",
      "fd00::/8",
    ]);
    // An explicitly empty service list opts out of the generic one.
    assert.equal(
      trustedProxySetting("IDENTITY_TRUSTED_PROXY_CIDRS", { IDENTITY_TRUSTED_PROXY_CIDRS: "", TRUSTED_PROXY_CIDRS: "10.0.0.0/8" }),
      false,
    );
  });

  it("refuses trust-everyone ranges in production and garbage everywhere", () => {
    assert.throws(() => trustedProxySetting(undefined, { NODE_ENV: "production", TRUSTED_PROXY_CIDRS: "0.0.0.0/0" }), TrustedProxyConfigError);
    assert.throws(() => trustedProxySetting(undefined, { NODE_ENV: "production", TRUSTED_PROXY_CIDRS: "::/0" }), TrustedProxyConfigError);
    assert.throws(() => trustedProxySetting(undefined, { TRUSTED_PROXY_CIDRS: "true" }), TrustedProxyConfigError);
    assert.deepEqual(trustedProxySetting(undefined, { TRUSTED_PROXY_CIDRS: "loopback" }), ["loopback"]);
  });
});
