import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  assertSafeOutboundUrl,
  isBlockedAddress,
  UnsafeOutboundUrlError,
  type OutboundLookup,
} from "../src/outbound-url.js";

const publicLookup: OutboundLookup = async () => [{ address: "93.184.216.34", family: 4 }];
const noLookup: OutboundLookup = async () => {
  throw new Error("lookup must not be called for this input");
};

async function rejects(url: string, code: string, lookup: OutboundLookup = noLookup, opts = {}) {
  await assert.rejects(
    assertSafeOutboundUrl(url, { lookup, ...opts }),
    (err: unknown) => err instanceof UnsafeOutboundUrlError && err.code === code,
    `${url} should be rejected with ${code}`,
  );
}

describe("assertSafeOutboundUrl", () => {
  it("rejects loopback, RFC 1918, link-local metadata and IPv6 loopback literals", async () => {
    await rejects("https://127.0.0.1/x", "private_address");
    await rejects("https://10.0.0.1/x", "private_address");
    await rejects("https://172.16.4.2/x", "private_address");
    await rejects("https://192.168.1.10/x", "private_address");
    await rejects("https://169.254.169.254/latest/meta-data/", "private_address");
    await rejects("https://100.64.0.1/x", "private_address");
    await rejects("https://[::1]/x", "private_address");
    await rejects("https://[fd00::1]/x", "private_address");
    await rejects("https://[fe80::1]/x", "private_address");
    await rejects("https://[::ffff:127.0.0.1]/x", "private_address");
    await rejects("https://0.0.0.0/x", "private_address");
  });

  it("rejects numeric host encodings that normalize to loopback", async () => {
    await rejects("https://2130706433/x", "private_address");
    await rejects("https://0x7f.1/x", "private_address");
  });

  it("rejects cluster DNS names and single-label hosts without resolving them", async () => {
    await rejects("https://foo.svc.cluster.local/x", "internal_hostname");
    await rejects("https://identity-svc.aivo.svc/x", "internal_hostname");
    await rejects("https://metadata.google.internal/x", "internal_hostname");
    await rejects("https://localhost/x", "internal_hostname");
    await rejects("https://kubernetes/x", "internal_hostname");
  });

  it("rejects a public-looking name that resolves to a private address", async () => {
    await rejects("https://rebind.example.com/x", "private_address", async () => [
      { address: "10.1.2.3", family: 4 },
    ]);
    // One private record among public ones is enough to refuse.
    await rejects("https://mixed.example.com/x", "private_address", async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "fd12:3456::1", family: 6 },
    ]);
  });

  it("rejects unresolvable hosts, http, and userinfo", async () => {
    await rejects("https://nx.example.com/x", "unresolvable_host", async () => {
      throw Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" });
    });
    await rejects("http://lms.example.com/x", "scheme_not_allowed");
    await rejects("ftp://lms.example.com/x", "scheme_not_allowed");
    await rejects("https://user:pw@lms.example.com/x", "credentials_in_url");
    await rejects("not a url", "invalid_url");
  });

  it("enforces allowHosts (exact and .suffix)", async () => {
    await rejects("https://evil.example.com/x", "host_not_allowed", publicLookup, {
      allowHosts: ["lms.example.com", ".instructure.com"],
    });
    const exact = await assertSafeOutboundUrl("https://lms.example.com/a", {
      lookup: publicLookup,
      allowHosts: ["lms.example.com", ".instructure.com"],
    });
    assert.equal(exact.hostname, "lms.example.com");
    const suffix = await assertSafeOutboundUrl("https://district.instructure.com/a", {
      lookup: publicLookup,
      allowHosts: [".instructure.com"],
    });
    assert.equal(suffix.hostname, "district.instructure.com");
  });

  it("accepts a public https URL and allows http only when requireHttps is false", async () => {
    const ok = await assertSafeOutboundUrl("https://lms.example.com/api/lti/line_items/1", {
      lookup: publicLookup,
    });
    assert.equal(ok.origin, "https://lms.example.com");
    const http = await assertSafeOutboundUrl("http://lms.example.com/x", {
      lookup: publicLookup,
      requireHttps: false,
    });
    assert.equal(http.protocol, "http:");
  });
});

describe("isBlockedAddress", () => {
  it("classifies public and non-public addresses", () => {
    assert.equal(isBlockedAddress("8.8.8.8"), false);
    assert.equal(isBlockedAddress("2606:4700:4700::1111"), false);
    assert.equal(isBlockedAddress("169.254.169.254"), true);
    assert.equal(isBlockedAddress("::"), true);
    assert.equal(isBlockedAddress("64:ff9b::a00:1"), true);
    assert.equal(isBlockedAddress("2002:a00:1::"), true);
    assert.equal(isBlockedAddress("not-an-ip"), true);
  });
});
