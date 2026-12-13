import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../server.js";

const DEV_TOKEN = "aivo-internal-dev-token";
let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
  delete process.env.MATH_RECOGNIZER_PROVIDER;
});

describe("GET /api/math-recognizer/capabilities", () => {
  it("requires the service token", async () => {
    app = await buildApp({ skipAuth: true });
    const response = await app.inject({
      method: "GET",
      url: "/api/math-recognizer/capabilities",
    });
    expect(response.statusCode).toBe(401);
  });

  it("reports the bound provider and honest input-mode truth", async () => {
    app = await buildApp({ skipAuth: true });
    const response = await app.inject({
      method: "GET",
      url: "/api/math-recognizer/capabilities",
      headers: { "x-service-token": DEV_TOKEN },
    });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.service).toBe("math-recognizer-svc");
    expect(body.selection.env).toBe("MATH_RECOGNIZER_PROVIDER");
    expect(body.selection.bound).toBe(true);
    expect(body.selection.registered).toEqual(["rule-based"]);
    expect(body.provider.id).toBe("rule-based");
    expect(body.provider.kind).toBe("deterministic-rule-based");
    // Honest capability truth: typed work is recognized, ink is features
    // only, images are not accepted, and no ML/vision provider exists.
    expect(body.inputModes.typedWork).toBe("live");
    expect(body.inputModes.strokes).toBe("degraded");
    expect(body.inputModes.image).toBe("unavailable");
    expect(body.recognition.mlVision).toBe("unavailable");
  });

  it("reports the deterministic verifier's expression-class states", async () => {
    app = await buildApp({ skipAuth: true });
    const response = await app.inject({
      method: "GET",
      url: "/api/math-recognizer/capabilities",
      headers: { "x-service-token": DEV_TOKEN },
    });
    const body = response.json();
    expect(body.verification.verifier.id).toBe("deterministic-math-verifier");
    expect(body.verification.classes["fraction-equivalence"]).toBe("live");
    expect(body.verification.classes["decimal-fraction-equivalence"]).toBe("live");
    expect(body.verification.classes["first-divergence-detection"]).toBe("live");
    expect(body.verification.classes["nonlinear-equations"]).toBe("unsupported");
    expect(body.verification.contracts["work-analysis/1"]).toBe("live");
  });

  it("tells the truth when the selected provider is not registered", async () => {
    process.env.MATH_RECOGNIZER_PROVIDER = "ml-vision";
    app = await buildApp({ skipAuth: true });
    const response = await app.inject({
      method: "GET",
      url: "/api/math-recognizer/capabilities",
      headers: { "x-service-token": DEV_TOKEN },
    });
    const body = response.json();
    expect(body.selection.requested).toBe("ml-vision");
    expect(body.selection.bound).toBe(false);
    expect(body.provider).toBeNull();
    expect(body.state).toBe("unavailable");
  });
});

describe("unbound provider fail-closed", () => {
  it("responds 503 from recognize instead of silently using the fallback", async () => {
    process.env.MATH_RECOGNIZER_PROVIDER = "ml-vision";
    app = await buildApp({ skipAuth: true });
    const response = await app.inject({
      method: "POST",
      url: "/api/math-recognizer/recognize",
      headers: { "x-service-token": DEV_TOKEN },
      payload: { learnerId: "l1", subject: "math", typedWork: "8 * 4", finalAnswer: 32 },
    });
    expect(response.statusCode).toBe(503);
    const body = response.json();
    expect(body.degraded).toBe(true);
    expect(body.state).toBe("unavailable");
    expect(body.error).toContain("ml-vision");
    expect(body.recognizedSteps).toBeUndefined();
    expect(body.correctness).toBeUndefined();
  });
});
