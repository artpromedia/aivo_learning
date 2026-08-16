/**
 * Context-exchange client state machine (design contract screen X + §8):
 * error-envelope → contract-state mapping, the single 401 refresh-retry, the
 * capped exponential auto-retry, offline detection, and success routing.
 */
import { describe, it, expect, vi } from "vitest";
import { runContextExchange, nextRouteForExchange, type ExchangeSessionPayload } from "../clerk-exchange-client";

const okBody = (over: Partial<ExchangeSessionPayload> = {}): ExchangeSessionPayload => ({
  user: { id: "u1", email: "p@x.com", name: "Pat", role: "PARENT", tenantId: "t1" },
  availableRoles: ["PARENT"],
  activeContext: { tenantId: "t1", tenantType: "FAMILY", role: "PARENT" },
  contexts: { workspaces: [{ tenantId: "t1", tenantName: "Family", role: "PARENT", current: true }], learners: [] },
  onboarding: { state: "active", emailVerified: true, isNewUser: false, resolution: "link" },
  state: { returnTo: null, plan: null, invite: null },
  ...over,
});

const response = (status: number, body: unknown) => ({
  status,
  json: async () => body,
});

const deps = (fetchImpl: typeof fetch, extra: Record<string, unknown> = {}) => ({
  fetchImpl,
  sleep: async () => {},
  isOnline: () => true,
  timeoutMs: 50,
  ...extra,
});

describe("error mapping", () => {
  it.each([
    [409, "identity_review", "collision"],
    [403, "account_deactivated", "deactivated"],
    [403, "tenant_suspended", "suspended"],
    [403, "tenant_legacy_only", "legacy_only"],
    [403, "signup_disabled", "signup_disabled"],
    [403, "account_unavailable", "account_unavailable"],
  ] as const)("%s %s → %s (terminal, no retries)", async (status, error, kind) => {
    const fetchMock = vi.fn().mockResolvedValue(response(status, { error }));
    const result = await runContextExchange({}, deps(fetchMock as unknown as typeof fetch));
    expect(result).toMatchObject({ ok: false, kind, retryable: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("401 → refresh clerk token once, retry once, then unauthorized", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(401, { error: "unauthorized" }));
    const refresh = vi.fn().mockResolvedValue(undefined);
    const result = await runContextExchange(
      {},
      deps(fetchMock as unknown as typeof fetch, { refreshClerkToken: refresh }),
    );
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ ok: false, kind: "unauthorized", retryable: false });
  });

  it("401 then 200 after refresh succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(401, { error: "unauthorized" }))
      .mockResolvedValueOnce(response(200, okBody()));
    const result = await runContextExchange(
      {},
      deps(fetchMock as unknown as typeof fetch, { refreshClerkToken: async () => {} }),
    );
    expect(result.ok).toBe(true);
  });

  it("network failure while offline → offline state, no auto-retry burn", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    const result = await runContextExchange(
      {},
      deps(fetchMock as unknown as typeof fetch, { isOnline: () => false }),
    );
    expect(result).toMatchObject({ ok: false, kind: "offline", retryable: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("persistent 502 → exponential backoff, max 3 auto-retries, unavailable", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(502, { error: "identity_temporarily_unavailable" }));
    const delays: number[] = [];
    const result = await runContextExchange(
      {},
      deps(fetchMock as unknown as typeof fetch, {
        sleep: async (ms: number) => {
          delays.push(ms);
        },
        backoffBaseMs: 100,
      }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(4); // 1 attempt + 3 auto-retries
    expect(delays).toEqual([100, 200, 400]); // ×2 backoff
    expect(result).toMatchObject({ ok: false, kind: "unavailable", retryable: true, retryCount: 3 });
  });

  it("persistent network failure while online → failed card after retries", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    const result = await runContextExchange({}, deps(fetchMock as unknown as typeof fetch));
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(result).toMatchObject({ ok: false, kind: "failed", retryable: true });
  });

  it("429 → rate_limited after retries", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(429, { error: "rate_limited" }));
    const result = await runContextExchange({}, deps(fetchMock as unknown as typeof fetch));
    expect(result).toMatchObject({ ok: false, kind: "rate_limited", retryable: true });
  });
});

describe("success routing (journey map)", () => {
  it("invite context resumes the invitation before anything else", () => {
    const next = nextRouteForExchange(
      okBody({
        state: { returnTo: "/x", plan: null, invite: "tok123" },
        onboarding: { state: "parent_onboarding", emailVerified: true, isNewUser: true, resolution: "bootstrap" },
      }),
    );
    expect(next).toBe("/invite/tok123");
  });

  it("parent_onboarding → /welcome, carrying the preserved plan", () => {
    expect(
      nextRouteForExchange(
        okBody({
          onboarding: { state: "parent_onboarding", emailVerified: true, isNewUser: true, resolution: "bootstrap" },
          state: { returnTo: null, plan: "pro", invite: null },
        }),
      ),
    ).toBe("/welcome?plan=pro");
  });

  it("multiple roles/workspaces/learners → /context", () => {
    expect(nextRouteForExchange(okBody({ availableRoles: ["PARENT", "TEACHER"] }))).toBe("/context");
    expect(
      nextRouteForExchange(
        okBody({
          contexts: {
            workspaces: [
              { tenantId: "t1", tenantName: "A", role: "PARENT", current: true },
              { tenantId: "t2", tenantName: "B", role: "TEACHER", current: false },
            ],
          },
        }),
      ),
    ).toBe("/context");
    expect(
      nextRouteForExchange(
        okBody({
          contexts: {
            workspaces: [{ tenantId: "t1", tenantName: "A", role: "PARENT", current: true }],
            learners: [
              { id: "l1", name: "Maya" },
              { id: "l2", name: "Eli" },
            ],
          },
        }),
      ),
    ).toBe("/context");
  });

  it("zero roles → /context (access pending)", () => {
    expect(nextRouteForExchange(okBody({ availableRoles: [] }))).toBe("/context");
  });

  it("single context honours a validated returnTo, else the role home", () => {
    expect(nextRouteForExchange(okBody({ state: { returnTo: "/parent/settings", plan: null, invite: null } }))).toBe(
      "/parent/settings",
    );
    expect(nextRouteForExchange(okBody({ state: { returnTo: "https://evil.example", plan: null, invite: null } }))).toBe(
      "/parent/home",
    );
    expect(nextRouteForExchange(okBody())).toBe("/parent/home");
    expect(
      nextRouteForExchange(
        okBody({
          user: { id: "u1", email: null, name: null, role: "TEACHER", tenantId: "t1" },
          availableRoles: ["TEACHER"],
        }),
      ),
    ).toBe("/teacher");
  });
});
