import { describe, expect, it } from "vitest";
import { clientIpFromHeaders } from "./client-ip";

describe("clientIpFromHeaders", () => {
  it("uses the rightmost nonempty hop, not a spoofable prefix or x-real-ip", () => {
    expect(clientIpFromHeaders(new Headers({
      "x-forwarded-for": "192.0.2.1, 2001:db8::7, ",
      "x-real-ip": "192.0.2.2",
    }))).toBe("2001:db8::7");
  });

  it("keeps the same identity when the caller rotates the prefix", () => {
    for (const prefix of ["192.0.2.1", "198.51.100.2", "spoofed"]) {
      expect(clientIpFromHeaders(new Headers({
        "x-forwarded-for": `${prefix}, 203.0.113.7`,
      }))).toBe("203.0.113.7");
    }
  });

  it("uses x-real-ip when there is no forwarded hop", () => {
    expect(clientIpFromHeaders(new Headers({
      "x-forwarded-for": ", ",
      "x-real-ip": "203.0.113.8",
    }))).toBe("203.0.113.8");
  });

  it("uses a stable shared bucket when the edge supplies no identity", () => {
    expect(clientIpFromHeaders(new Headers())).toBe("unknown");
  });
});
