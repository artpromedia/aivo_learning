import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../workspace-theme/route";

describe("GET /api/public/workspace-theme", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("returns only the versioned theme and is publicly cacheable", async () => {
    vi.stubEnv("AIVO_WORKSPACE_THEME", "warm");
    const response = GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=60");
    expect(await response.json()).toEqual({ version: 1, theme: "warm" });
  });

  it("supports the classic runtime rollback", async () => {
    vi.stubEnv("AIVO_WORKSPACE_THEME", "classic");
    expect(await GET().json()).toEqual({ version: 1, theme: "classic" });
  });
});
