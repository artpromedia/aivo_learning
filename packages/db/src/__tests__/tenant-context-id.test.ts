import { describe, expect, it } from "vitest";
import { isTenantContextId, withTenantContext } from "../tenant-context.js";

describe("isTenantContextId", () => {
  it("accepts legacy non-RFC uuids stored by Postgres", () => {
    expect(isTenantContextId("00000000-0000-0000-0000-000000000001")).toBe(true);
    expect(isTenantContextId("6F1C2B9A-1D2E-4F3A-9B8C-7D6E5F4A3B2C")).toBe(true);
  });

  it("rejects anything that could escape the SET LOCAL literal", () => {
    for (const bad of ["", "not-a-uuid", "00000000-0000-0000-0000-00000000000g", "00000000-0000-0000-0000-000000000001'; --", 42]) {
      expect(isTenantContextId(bad)).toBe(false);
    }
  });

  it("withTenantContext still throws before touching the db for a malformed id", async () => {
    await expect(withTenantContext({} as never, "x'; DROP TABLE t; --", async () => 1)).rejects.toThrow(/must be a UUID/);
  });
});
