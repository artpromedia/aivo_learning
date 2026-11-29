import { afterEach, describe, expect, it, vi } from "vitest";
import { releaseSha } from "@/lib/env";
import { GET as getHealth } from "../../../health/route";
import { GET } from "../route";

/** UX pack 2026-10-19 (Q01/Q17): admin health carries the exact build SHA. */
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("platform-admin health identity", () => {
  it("normalizes the build SHA; the Dockerfile default 'unknown' is null, never a match", () => {
    expect(releaseSha("04cd8e6f2dfb5291c75f00a80c9ad59fa45d6efe")).toBe("04cd8e6f2dfb5291c75f00a80c9ad59fa45d6efe");
    expect(releaseSha("unknown")).toBeNull();
    expect(releaseSha("")).toBeNull();
    expect(releaseSha(undefined)).toBeNull();
  });

  it.each([
    { gitSha: "abc123def456", agentSha: "789abc", expected: "abc123def456" },
    { gitSha: "unknown", agentSha: "789abc", expected: "789abc" },
    { gitSha: undefined, agentSha: undefined, expected: null },
  ])("serves sha $expected on both health routes", async ({ gitSha, agentSha, expected }) => {
    vi.stubEnv("GIT_SHA", gitSha);
    vi.stubEnv("AGENT_BUILD_SHA", agentSha);

    const api = GET();
    const mirror = getHealth();
    const body = await api.json();
    expect(api.status).toBe(200);
    expect(api.headers.get("cache-control")).toBe("no-store");
    expect(body).toMatchObject({ status: "ok", app: "platform-admin", sha: expected });
    expect(typeof body.marker).toBe("string");
    expect(mirror.status).toBe(api.status);
    expect(mirror.headers.get("cache-control")).toBe(api.headers.get("cache-control"));
    await expect(mirror.json()).resolves.toEqual(body);
  });
});
