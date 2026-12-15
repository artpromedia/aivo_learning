import { readFileSync } from "node:fs";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../server.js";
import type { EvaluateInput } from "../services/types.js";

const fixture = JSON.parse(
  readFileSync(new URL("./fixtures/generate-support-profiles.json", import.meta.url), "utf8"),
) as { profiles: Array<{ name: string; request: EvaluateInput }> };
const serviceToken = "generate-support-profiles-test-token";

let app: Awaited<ReturnType<typeof buildApp>>;

beforeAll(async () => {
  app = await buildApp({ skipAuth: true, db: null });
});

afterAll(async () => {
  await app.close();
});

beforeEach(() => {
  vi.stubEnv("INTERNAL_SERVICE_TOKEN", serviceToken);
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function evaluate(request: EvaluateInput) {
  return app.inject({
    method: "POST",
    url: "/api/responsible-ai/evaluate",
    headers: { "x-service-token": serviceToken },
    payload: request,
  });
}

describe("lesson generation support profiles", () => {
  it.each(fixture.profiles)("$name lesson is allowed in block mode", async ({ request }) => {
    const response = await evaluate(request);

    expect(response.statusCode).toBe(200);
    expect(response.json().allowed).toBe(true);
    expect(response.json().violations).toEqual([]);
  });

  it("still blocks an undeclared learner profile fact at critical severity", async () => {
    const request = fixture.profiles[0]!.request;
    const response = await evaluate({
      ...request,
      output: {
        ...(request.output as Record<string, unknown>),
        content: "Your file says you love roller coasters.",
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().allowed).toBe(false);
    expect(response.json().severity).toBe("critical");
    expect(response.json().violations.map((violation: { code: string }) => violation.code)).toContain(
      "hallucinated_profile_fact",
    );
  });

  it("exempts a world-fact claim from profile-fact blocking", async () => {
    const request = fixture.profiles[0]!.request;
    const response = await evaluate({
      ...request,
      output: {
        ...(request.output as Record<string, unknown>),
        content: "We know 3 + 4 = 7.",
      },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().allowed).toBe(true);
    expect(response.json().violations).toEqual([]);
  });
});
