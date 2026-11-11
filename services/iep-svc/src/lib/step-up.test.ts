import { afterEach, describe, expect, it } from "vitest";
import { buildIdentityStepUpVerifier, signingStepUpRequired } from "./step-up.js";

const caller = { sub: "person-1", tenantId: "tenant-1", role: "PARENT", sid: "session-1" };
const respond = (status: number, body?: unknown) => async () => new Response(body === undefined ? "not json" : JSON.stringify(body), { status });

afterEach(() => {
  delete process.env.IEP_SIGNATURE_STEP_UP_REQUIRED;
  delete process.env.IDENTITY_SVC_URL;
  delete process.env.INTERNAL_SERVICE_KEY;
  process.env.NODE_ENV = "test";
});

describe("identity step-up verifier", () => {
  it("asks identity to verify the iep:sign grant for exactly this caller and session", async () => {
    let seen: { url: string; headers: Record<string, string>; body: Record<string, unknown> } | null = null;
    const verify = buildIdentityStepUpVerifier((async (url: string, init: RequestInit) => {
      seen = { url, headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) };
      return new Response(JSON.stringify({ valid: true, jti: "grant-9", scope: "iep:sign" }), { status: 200 });
    }) as unknown as typeof fetch);
    expect(await verify("the-grant", caller)).toEqual({ status: "verified", jti: "grant-9" });
    expect(seen!.url).toMatch(/\/api\/auth\/step-up\/verify-internal$/);
    expect(seen!.headers["x-internal-key"]).toBeTruthy();
    expect(seen!.body).toEqual({ token: "the-grant", scope: "iep:sign", callerSub: "person-1", callerTenantId: "tenant-1", callerRole: "PARENT", callerSid: "session-1" });
  });

  it("treats a rollout-skipped answer as not verified", async () => {
    const verify = buildIdentityStepUpVerifier(respond(200, { valid: true, skipped: true }) as unknown as typeof fetch);
    expect(await verify("t", caller)).toEqual({ status: "refused", reason: "step_up_not_enforced" });
  });

  it("fails closed: a refusal, a malformed answer, a verifier error and an unreachable verifier never verify", async () => {
    const outcomes = await Promise.all([
      buildIdentityStepUpVerifier(respond(403, { error: "Forbidden" }) as unknown as typeof fetch)("t", caller),
      buildIdentityStepUpVerifier(respond(200) as unknown as typeof fetch)("t", caller),
      buildIdentityStepUpVerifier(respond(200, { valid: "true" }) as unknown as typeof fetch)("t", caller),
      buildIdentityStepUpVerifier(respond(502, { valid: true }) as unknown as typeof fetch)("t", caller),
      buildIdentityStepUpVerifier((async () => {
        throw new Error("connect ECONNREFUSED");
      }) as unknown as typeof fetch)("t", caller),
    ]);
    expect(outcomes).toEqual([
      { status: "refused", reason: "invalid" },
      { status: "refused", reason: "invalid" },
      { status: "refused", reason: "invalid" },
      { status: "refused", reason: "unavailable" },
      { status: "refused", reason: "unavailable" },
    ]);
  });

  it("in production, an unconfigured identity URL or internal key is unavailable — never a guess", async () => {
    process.env.NODE_ENV = "production";
    let called = false;
    const verify = buildIdentityStepUpVerifier((async () => {
      called = true;
      return new Response("{}", { status: 200 });
    }) as unknown as typeof fetch);
    expect(await verify("t", caller)).toEqual({ status: "refused", reason: "unavailable" });
    process.env.IDENTITY_SVC_URL = "http://identity-svc:3000";
    expect(await verify("t", caller)).toEqual({ status: "refused", reason: "unavailable" });
    expect(called).toBe(false);
  });

  it("requires a grant only when the deployment says so", () => {
    expect(signingStepUpRequired()).toBe(false);
    process.env.IEP_SIGNATURE_STEP_UP_REQUIRED = "true";
    expect(signingStepUpRequired()).toBe(true);
    process.env.IEP_SIGNATURE_STEP_UP_REQUIRED = "0";
    expect(signingStepUpRequired()).toBe(false);
  });
});
