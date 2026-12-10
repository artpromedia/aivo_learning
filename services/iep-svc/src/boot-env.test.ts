import { describe, expect, it } from "vitest";
import { resolveListenHost } from "./boot-env.js";

describe("IEP service listen address", () => {
  it("keeps the container default when no host is configured", () => {
    expect(resolveListenHost(undefined)).toBe("0.0.0.0");
    expect(resolveListenHost("  ")).toBe("0.0.0.0");
  });

  it("honors an explicit loopback address", () => {
    expect(resolveListenHost("127.0.0.1")).toBe("127.0.0.1");
  });
});
