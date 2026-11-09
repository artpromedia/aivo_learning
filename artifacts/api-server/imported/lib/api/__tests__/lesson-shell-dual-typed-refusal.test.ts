/**
 * Profile Visibility & Recap pack §1 — a learning-svc TYPED refusal that
 * travels as a 502/503 (profile_temporarily_unavailable,
 * lesson_generation_unavailable, …) is the configured service declining, not
 * a lost response: the web-local mirror (which plans without the governing
 * profile) must never answer it. An untyped upstream 503 and the BFF's own
 * SERVICE_UNCONFIGURED still reach the mirror as before.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { prepareLessonShell, typedServiceRefusalCode } from "../lesson-shell";

const BFF_PREPARE = "/api/bff/learning/api/learning/lesson-shell/prepare";
const LOCAL_PREPARE = "/api/lesson-shell/prepare";
const routes = new Map<string, { status: number; body: unknown }>();
const hits: string[] = [];

beforeEach(() => {
  routes.clear();
  hits.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const path = url.replace(/^https?:\/\/[^/]+/, "");
      hits.push(path);
      const stub = routes.get(path);
      if (!stub) throw new Error(`unexpected fetch ${path}`);
      return { ok: stub.status >= 200 && stub.status < 300, status: stub.status, json: async () => stub.body };
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const LOCAL_READY = { status: 200, body: { status: "success", data: { status: "ready", sessionId: "local-1" } } };

describe("dual(): typed service refusals never fall back to the mirror", () => {
  it("returns learning-svc's typed 503 (profile_temporarily_unavailable) to the caller", async () => {
    routes.set(BFF_PREPARE, { status: 503, body: { error: "profile_temporarily_unavailable", code: "profile_temporarily_unavailable", retryable: true } });
    routes.set(LOCAL_PREPARE, LOCAL_READY);
    const r = await prepareLessonShell({ learnerId: "l-1", tutorSlug: "nova" } as never);
    expect(r.status).toBe("error");
    expect(r.status === "error" && r.error!.code).toBe("SVC_503");
    expect(r.status === "error" && (r.error!.details as { code?: string }).code).toBe("profile_temporarily_unavailable");
    expect(hits).not.toContain(LOCAL_PREPARE);
  });

  it("returns the learning-experience envelope refusal ({ error: { code } }) too", async () => {
    routes.set(BFF_PREPARE, { status: 503, body: { error: { code: "lesson_generation_unavailable", message: "x", retryable: true } } });
    routes.set(LOCAL_PREPARE, LOCAL_READY);
    const r = await prepareLessonShell({ learnerId: "l-1", tutorSlug: "nova" } as never);
    expect(r.status).toBe("error");
    expect(hits).not.toContain(LOCAL_PREPARE);
  });

  it("still lets an untyped upstream 503 and the BFF's own SERVICE_UNCONFIGURED reach the mirror", async () => {
    routes.set(BFF_PREPARE, { status: 503, body: { error: "upstream unavailable" } });
    routes.set(LOCAL_PREPARE, LOCAL_READY);
    expect((await prepareLessonShell({ learnerId: "l-1", tutorSlug: "nova" } as never)).status).toBe("success");
    routes.set(BFF_PREPARE, { status: 503, body: { status: "error", error: { code: "SERVICE_UNCONFIGURED", message: "n/a", ref: "AIVO-BFF-503" } } });
    expect((await prepareLessonShell({ learnerId: "l-1", tutorSlug: "nova" } as never)).status).toBe("success");
  });

  it("classifies bodies", () => {
    expect(typedServiceRefusalCode({ code: "profile_authority_withdrawn" })).toBe("profile_authority_withdrawn");
    expect(typedServiceRefusalCode({ error: { code: "x" } })).toBe("x");
    expect(typedServiceRefusalCode({ status: "error", error: { code: "SERVICE_UNREACHABLE" } })).toBeNull();
    expect(typedServiceRefusalCode({ error: "bare" })).toBeNull();
    expect(typedServiceRefusalCode(null)).toBeNull();
  });
});
