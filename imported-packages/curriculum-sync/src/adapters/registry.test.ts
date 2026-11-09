import { describe, expect, it } from "vitest";
import { connectorForSource, registeredSourceIds } from "./registry.js";
import { CONNECTOR_KINDS } from "@aivo/curriculum-source-contract";
import { SOURCE_DESCRIPTOR_FIXTURES } from "@aivo/curriculum-source-contract/fixtures";

describe("adapter registry ↔ contract parity", () => {
  it("registers exactly the four launch adapters plus the (refusing) Texas state connector", () => {
    expect(registeredSourceIds()).toEqual([
      "ae-moe",
      "gb-national-curriculum",
      "ng-nerdc",
      "us-ccss-csp",
      "us-tx-tea",
    ]);
  });

  it("never registers the synthetic US-ZZ fixture connector", () => {
    expect(connectorForSource("us-zz-fixture")).toBeNull();
    expect(registeredSourceIds().some((id) => id.startsWith("us-zz"))).toBe(false);
  });

  it("every adapter's kind is a contract CONNECTOR_KINDS member", () => {
    for (const id of registeredSourceIds()) {
      const c = connectorForSource(id)!;
      expect(CONNECTOR_KINDS).toContain(c.kind);
    }
  });

  it("every shipped descriptor fixture has a registered adapter with a matching kind", () => {
    for (const [id, d] of Object.entries(SOURCE_DESCRIPTOR_FIXTURES)) {
      const c = connectorForSource(id);
      expect(c, id).not.toBeNull();
      expect(c!.kind).toBe(d.connectorKind);
    }
  });

  it("an unregistered sourceId resolves to null — callers must fail closed", () => {
    expect(connectorForSource("any-ministry-crawler")).toBeNull();
  });
});
