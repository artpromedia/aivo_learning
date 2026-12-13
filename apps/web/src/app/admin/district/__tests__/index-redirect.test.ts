import { describe, expect, it } from "vitest";
import nextConfig from "../../../../../next.config.mjs";

describe("the district index", () => {
  it("redirects to the district overview, where the district breadcrumbs lead", async () => {
    const redirects = (await nextConfig.redirects?.()) ?? [];
    expect(redirects).toContainEqual(expect.objectContaining({
      source: "/admin/district",
      destination: "/admin/district/overview",
      permanent: false,
    }));
  });
});
