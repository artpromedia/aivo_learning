import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { middleware } from "@/middleware";
import { dynamic as aliasDynamic, GET as getHealth } from "../../../health/route";
import { dynamic, GET } from "../route";

afterEach(() => {
  vi.unstubAllEnvs();
});

it.each([
  { gitSha: "a".repeat(40), agentSha: "b".repeat(40), expected: "a".repeat(40) },
  { gitSha: "", agentSha: "b".repeat(40), expected: "b".repeat(40) },
  { gitSha: undefined, agentSha: undefined, expected: null },
])("reports the build sha as $expected while remaining healthy", async ({ gitSha, agentSha, expected }) => {
  vi.stubEnv("GIT_SHA", gitSha);
  vi.stubEnv("AGENT_BUILD_SHA", agentSha);

  const response = await GET();
  const alias = await getHealth();
  const payload = { status: "ok", service: "help-center", sha: expected };

  expect(dynamic).toBe("force-dynamic");
  expect(aliasDynamic).toBe(dynamic);
  expect(getHealth).toBe(GET);
  expect(response.status).toBe(200);
  expect(alias.status).toBe(response.status);
  await expect(response.json()).resolves.toEqual(payload);
  await expect(alias.json()).resolves.toEqual(payload);
});

it("allows health probes on the pod host while redirecting visitor paths", () => {
  vi.stubEnv("HELP_CANONICAL_HOST", "help.example.test");
  const fromPod = (path: string) => new NextRequest(`http://help-pod:3100${path}`, { headers: { host: "help-pod:3100" } });

  for (const path of ["/health", "/api/health"]) {
    const response = middleware(fromPod(path));
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.has("location")).toBe(false);
  }

  const redirected = middleware(fromPod("/getting-started"));
  expect(redirected.status).toBe(308);
  expect(redirected.headers.get("location")).toBe("https://help.example.test/getting-started");
});
