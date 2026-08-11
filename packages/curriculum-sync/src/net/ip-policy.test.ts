import { describe, expect, it } from "vitest";
import { checkAddress } from "./ip-policy.js";

const blocked = (ip: string) => checkAddress(ip).blocked;
const range = (ip: string) => {
  const v = checkAddress(ip);
  return v.blocked ? v.range : null;
};

describe("address policy — default deny over non-public space", () => {
  it("blocks loopback", () => {
    expect(range("127.0.0.1")).toBe("loopback");
    expect(range("127.8.9.10")).toBe("loopback");
    expect(range("::1")).toBe("loopback");
  });

  it("blocks link-local incl. every cloud metadata endpoint", () => {
    expect(range("169.254.169.254")).toBe("link-local");
    expect(range("169.254.0.1")).toBe("link-local");
    expect(range("fe80::1")).toBe("link-local");
  });

  it("blocks RFC1918 private space", () => {
    expect(range("10.0.0.1")).toBe("rfc1918-private");
    expect(range("172.16.0.1")).toBe("rfc1918-private");
    expect(range("172.31.255.255")).toBe("rfc1918-private");
    expect(range("192.168.1.1")).toBe("rfc1918-private");
    expect(blocked("172.32.0.1")).toBe(false); // just outside 172.16/12
  });

  it("blocks carrier-grade NAT", () => {
    expect(range("100.64.0.1")).toBe("carrier-grade-nat");
    expect(range("100.127.255.255")).toBe("carrier-grade-nat");
    expect(blocked("100.128.0.1")).toBe(false);
  });

  it("blocks multicast, reserved, broadcast, this-network", () => {
    expect(range("224.0.0.251")).toBe("multicast");
    expect(range("240.0.0.1")).toBe("reserved");
    expect(range("255.255.255.255")).toBe("broadcast");
    expect(range("0.0.0.0")).toBe("this-network");
  });

  it("blocks test/benchmark/documentation ranges", () => {
    expect(range("192.0.2.55")).toBe("test-net");
    expect(range("198.51.100.1")).toBe("test-net");
    expect(range("203.0.113.9")).toBe("test-net");
    expect(range("198.18.0.1")).toBe("benchmarking");
    expect(range("2001:db8::1")).toBe("documentation");
  });

  it("blocks IPv6 unique-local, multicast, unspecified", () => {
    expect(range("fc00::1")).toBe("unique-local");
    expect(range("fd12:3456::1")).toBe("unique-local");
    expect(range("ff02::1")).toBe("multicast");
    expect(range("::")).toBe("unspecified");
  });

  it("applies the v4 policy through IPv4-mapped and NAT64 embeddings", () => {
    expect(range("::ffff:127.0.0.1")).toBe("v4-mapped:loopback");
    expect(range("::ffff:10.0.0.1")).toBe("v4-mapped:rfc1918-private");
    expect(range("::ffff:169.254.169.254")).toBe("v4-mapped:link-local");
    expect(range("64:ff9b::a00:1")).toBe("nat64:rfc1918-private"); // 10.0.0.1
    expect(blocked("::ffff:93.184.216.34")).toBe(false);
  });

  it("blocks the deprecated IPv4-compatible ::/96 form outright", () => {
    expect(range("::10.0.0.1")).toBe("v4-compatible-deprecated");
    expect(range("::169.254.169.254")).toBe("v4-compatible-deprecated");
    // Even a public embedded address is blocked — the form is deprecated.
    expect(range("::93.184.216.34")).toBe("v4-compatible-deprecated");
    expect(range("::2")).toBe("v4-compatible-deprecated");
  });

  it("blocks anything unparseable — never guesses", () => {
    expect(range("not-an-ip")).toBe("unparseable-address");
    expect(range("300.1.1.1")).toBe("unparseable-address");
    expect(range("1:2:3:4:5:6:7:8:9")).toBe("unparseable-address");
  });

  it("allows plain public unicast", () => {
    expect(blocked("93.184.216.34")).toBe(false);
    expect(blocked("151.101.0.204")).toBe(false);
    expect(blocked("2606:4700::6810:85e5")).toBe(false);
  });
});
