/**
 * Context-exchange client state machine (design contract screen X + §8,
 * exchange matrix 03): error-envelope → contract-state mapping, deterministic
 * faults (zero auto-retries), the single bounded rate-limit retry, the single
 * 401 refresh-retry, the capped exponential auto-retry, offline detection,
 * and success routing (server-authorized `next` preferred, same-site only).
 */
import { describe, it, expect, vi } from "vitest";
import {
  runContextExchange,
  nextRouteForExchange,
  destinationClass,
  type ExchangeSessionPayload,
} from "../clerk-exchange-client";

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

describe("default fetch binding (2026-08-21 outage class)", () => {
  it("never invokes global fetch with a foreign `this` (Illegal invocation)", async () => {
    // Native fetch brand-checks `this`: a method-style call (deps.fetchImpl(...))
    // throws SYNCHRONOUSLY in Chromium before any request dispatches — which the
    // runner then misreads as 4 silent network errors. Simulate the brand check
    // and run WITHOUT injecting fetchImpl so the default binding is exercised.
    const seen: unknown[] = [];
    const original = globalThis.fetch;
    function brandCheckedFetch(this: unknown, ...args: Parameters<typeof fetch>) {
      if (this !== undefined && this !== globalThis) {
        throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation");
      }
      seen.push(args[0]);
      return Promise.resolve(response(200, okBody()) as unknown as Response);
    }
    globalThis.fetch = brandCheckedFetch as typeof fetch;
    try {
      const result = await runContextExchange({}, { sleep: async () => {}, isOnline: () => true, timeoutMs: 50 });
      expect(seen).toEqual(["/api/auth/clerk/session"]);
      expect(result.ok).toBe(true);
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe("error mapping (terminal / user-state — never retried)", () => {
  it.each([
    [409, "identity_review", "collision", "identity_review", "user_state"],
    [403, "account_deactivated", "deactivated", "account_deactivated", "terminal"],
    [403, "tenant_suspended", "suspended", "tenant_suspended", "terminal"],
    [403, "tenant_legacy_only", "legacy_only", "tenant_legacy_only", "user_state"],
    [403, "signup_disabled", "signup_disabled", "signup_disabled", "user_state"],
    [403, "account_unavailable", "account_unavailable", "account_unavailable", "user_state"],
  ] as const)("%s %s → %s (reason + class + status populated)", async (status, error, kind, reason, klass) => {
    const fetchMock = vi.fn().mockResolvedValue(response(status, { error, ref: "AIVO-QVAB" }));
    const result = await runContextExchange({}, deps(fetchMock as unknown as typeof fetch));
    expect(result).toMatchObject({
      ok: false,
      kind,
      reason,
      class: klass,
      retryable: false,
      httpStatus: status,
      supportRef: "AIVO-QVAB",
    });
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
    expect(result).toMatchObject({
      ok: false,
      kind: "unauthorized",
      reason: "unauthorized",
      class: "user_state",
      retryable: false,
      httpStatus: 401,
    });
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
    expect(result).toMatchObject({ ok: false, kind: "offline", reason: "offline", class: "transient", retryable: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("deterministic faults (X.fault — ZERO auto-retries)", () => {
  it.each([
    [500, { error: "session_write_failed", ref: "AIVO-QVAB" }, "session_write_failed"],
    [500, { error: "bridge_failed", ref: "AIVO-QVAB" }, "bridge_failed"],
    [502, { error: "identity_unconfigured", ref: "AIVO-QVAB" }, "identity_unconfigured"],
    [500, { error: "exchange_failed", code: "schema_missing", ref: "AIVO-QVAB" }, "exchange_failed"],
    [500, { error: "exchange_failed", code: "db_permission", ref: "AIVO-QVAB" }, "exchange_failed"],
    // Revoked/foreign CLERK_SECRET_KEY — deterministic by CODE alone, so the
    // fault card shows even if a proxy strips the boolean flag.
    [500, { error: "exchange_failed", code: "clerk_key_invalid", ref: "AIVO-QVAB" }, "exchange_failed"],
    [500, { error: "exchange_failed", deterministic: true, ref: "AIVO-QVAB" }, "exchange_failed"],
  ] as const)("%s %o → fault, exactly one request", async (status, body, reason) => {
    const fetchMock = vi.fn().mockResolvedValue(response(status, body));
    const sleep = vi.fn(async () => {});
    const result = await runContextExchange({}, deps(fetchMock as unknown as typeof fetch, { sleep }));
    expect(result).toMatchObject({
      ok: false,
      kind: "fault",
      reason,
      class: "deterministic",
      retryable: false,
      retryCount: 0,
      httpStatus: status,
      supportRef: "AIVO-QVAB",
    });
    if ("code" in body) {
      expect(result).toMatchObject({ code: body.code });
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("surfaces the support ref from the envelope body verbatim", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(500, { error: "session_write_failed", ref: "AIVO-K4F7" }));
    const result = await runContextExchange({}, deps(fetchMock as unknown as typeof fetch));
    expect(result).toMatchObject({ ok: false, kind: "fault", supportRef: "AIVO-K4F7" });
  });
});

describe("429 rate limiting (exactly ONE bounded auto-retry)", () => {
  it("waits the body's retryAfterSeconds, retries once, then succeeds", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(429, { error: "rate_limited", retryAfterSeconds: 7 }))
      .mockResolvedValueOnce(response(200, okBody()));
    const waits: number[] = [];
    const onWait = vi.fn();
    const result = await runContextExchange(
      {},
      deps(fetchMock as unknown as typeof fetch, {
        sleep: async (ms: number) => {
          waits.push(ms);
        },
        onWait,
      }),
    );
    expect(result.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([7000]);
    expect(onWait).toHaveBeenCalledTimes(1);
    expect(onWait).toHaveBeenCalledWith(expect.objectContaining({ kind: "rate_limited", seconds: 7 }));
  });

  it("a second 429 lands the rate-limited card with retryAfterSeconds", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(429, { error: "rate_limited", retryAfterSeconds: 7 }));
    const waits: number[] = [];
    const result = await runContextExchange(
      {},
      deps(fetchMock as unknown as typeof fetch, {
        sleep: async (ms: number) => {
          waits.push(ms);
        },
      }),
    );
    // One wait, one auto-retry — never the 3-retry transient ladder.
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([7000]);
    expect(result).toMatchObject({
      ok: false,
      kind: "rate_limited",
      reason: "rate_limited",
      class: "transient",
      retryable: true,
      httpStatus: 429,
      retryAfterSeconds: 7,
    });
  });

  it("missing retryAfterSeconds defaults the wait to 5s", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response(429, { error: "rate_limited" }))
      .mockResolvedValueOnce(response(200, okBody()));
    const waits: number[] = [];
    const result = await runContextExchange(
      {},
      deps(fetchMock as unknown as typeof fetch, {
        sleep: async (ms: number) => {
          waits.push(ms);
        },
      }),
    );
    expect(result.ok).toBe(true);
    expect(waits).toEqual([5000]);
  });

  it("retryAfterSeconds beyond the bound → immediate rate_limited, zero retries", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(429, { error: "rate_limited", retryAfterSeconds: 999 }));
    const sleep = vi.fn(async () => {});
    const onWait = vi.fn();
    const result = await runContextExchange(
      {},
      deps(fetchMock as unknown as typeof fetch, { sleep, onWait }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
    expect(onWait).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      ok: false,
      kind: "rate_limited",
      reason: "rate_limited",
      retryCount: 0,
      httpStatus: 429,
      retryAfterSeconds: 999,
    });
  });
});

describe("transient failures (backoff ×2, max 3 auto-retries)", () => {
  it("503 auth_provider_unavailable → unavailable, NOT retried (closed door)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(503, { error: "auth_provider_unavailable" }));
    const result = await runContextExchange({}, deps(fetchMock as unknown as typeof fetch));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      ok: false,
      kind: "unavailable",
      reason: "auth_provider_unavailable",
      class: "terminal",
      retryable: false,
      httpStatus: 503,
    });
  });

  it.each(["identity_unreachable", "identity_temporarily_unavailable"] as const)(
    "persistent 502 %s → backoff, max 3 auto-retries, unavailable",
    async (error) => {
      const fetchMock = vi.fn().mockResolvedValue(response(502, { error }));
      const delays: number[] = [];
      const onWait = vi.fn();
      const result = await runContextExchange(
        {},
        deps(fetchMock as unknown as typeof fetch, {
          sleep: async (ms: number) => {
            delays.push(ms);
          },
          backoffBaseMs: 100,
          onWait,
        }),
      );
      expect(fetchMock).toHaveBeenCalledTimes(4); // 1 attempt + 3 auto-retries
      expect(delays).toEqual([100, 200, 400]); // ×2 backoff
      expect(onWait).toHaveBeenCalledTimes(3);
      expect(onWait).toHaveBeenCalledWith(expect.objectContaining({ kind: "backoff" }));
      expect(result).toMatchObject({
        ok: false,
        kind: "unavailable",
        reason: error,
        class: "transient",
        retryable: true,
        retryCount: 3,
        httpStatus: 502,
      });
    },
  );

  it("persistent network failure while online → failed card after retries", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    const result = await runContextExchange({}, deps(fetchMock as unknown as typeof fetch));
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(result).toMatchObject({
      ok: false,
      kind: "failed",
      reason: "exchange_failed",
      class: "transient",
      retryable: true,
      retryCount: 3,
    });
  });

  it("malformed 200 body → transient retries, then failed / exchange_failed", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, { unexpected: true }));
    const result = await runContextExchange({}, deps(fetchMock as unknown as typeof fetch));
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(result).toMatchObject({
      ok: false,
      kind: "failed",
      reason: "exchange_failed",
      class: "transient",
      retryable: true,
      retryCount: 3,
      httpStatus: 200,
    });
  });
});

describe("success routing prefers the server-authorized next", () => {
  it("uses body.next when it is a same-site absolute path", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(200, okBody({ next: "/teacher/overview" })));
    const result = await runContextExchange({}, deps(fetchMock as unknown as typeof fetch));
    expect(result).toMatchObject({ ok: true, next: "/teacher/overview" });
  });

  it.each(["https://evil.example/x", "//evil.example/x"])(
    "ignores a cross-origin next (%s) and falls back to the computed route",
    async (next) => {
      const fetchMock = vi.fn().mockResolvedValue(response(200, okBody({ next })));
      const result = await runContextExchange({}, deps(fetchMock as unknown as typeof fetch));
      expect(result).toMatchObject({ ok: true, next: "/parent/home" });
    },
  );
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

  it("resumes only a same-site recipient review before choosing a workspace or onboarding", () => {
    const state = { returnTo: "/accept-invite?token=recipient-token&review=recipient", invite: null };
    expect(nextRouteForExchange(okBody({ state, availableRoles: [] }))).toBe(state.returnTo);
    const onboarding = { state: "parent_onboarding", emailVerified: true, isNewUser: true, resolution: "bootstrap" } as const;
    expect(nextRouteForExchange(okBody({ state, onboarding }))).toBe(state.returnTo);
    for (const returnTo of ["/accept-invite?review=recipient", "/elsewhere?token=recipient-token&review=recipient",
        "https://other.example/accept-invite?token=recipient-token&review=recipient"]) {
      expect(nextRouteForExchange(okBody({ state: { returnTo }, onboarding }))).toBe("/welcome");
    }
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

  it("destinationClass maps the analytics enum (contract 08)", () => {
    expect(destinationClass("/context")).toBe("chooser");
    expect(destinationClass("/welcome?plan=pro")).toBe("welcome");
    expect(destinationClass("/invite/tok")).toBe("invite");
    expect(destinationClass("/parent/home")).toBe("dashboard");
  });
});
