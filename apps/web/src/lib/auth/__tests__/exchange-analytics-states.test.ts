/**
 * Acceptance criterion 10 (analytics-allowlist) — the exchange machine is
 * driven through every contract failure state with HOSTILE server envelopes
 * (error strings shaped like emails/subjects/JWTs) and each emitted
 * auth_context_exchange_failed payload must stay inside the closed enum
 * vocabulary: `reason` is OUR 12-state enum (never a server-provided
 * string), `class` is the 4-value classification, retry_count/http_status
 * are small ints — and the whole payload must survive sanitizeAuthEvent
 * unchanged (proving the runtime allowlist agrees with what the machine
 * emits).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const tracked: Array<{ event: string; payload: Record<string, unknown> }> = [];
vi.mock("../analytics", async (importOriginal) => {
  const real = (await importOriginal()) as typeof import("../analytics");
  return {
    ...real,
    trackAuthEvent: (event: string, payload: Record<string, unknown> = {}) => {
      tracked.push({ event, payload });
    },
  };
});

import { runContextExchange, type ExchangeFailureReason } from "../clerk-exchange-client";
import { sanitizeAuthEvent, type AuthAnalyticsEvent } from "../analytics";

const REASONS: ReadonlySet<ExchangeFailureReason> = new Set([
  "exchange_failed",
  "identity_unreachable",
  "identity_temporarily_unavailable",
  "rate_limited",
  "offline",
  "session_write_failed",
  "bridge_failed",
  "identity_unconfigured",
  "identity_review",
  "tenant_legacy_only",
  "account_deactivated",
  "tenant_suspended",
  "signup_disabled",
  "platform_surface_required",
  "account_unavailable",
  "auth_provider_unavailable",
  "unauthorized",
]);
const CLASSES = new Set(["transient", "deterministic", "terminal", "user_state"]);

/** Hostile identifier-shaped strings a compromised/buggy server might emit. */
const HOSTILE_ERRORS = [
  "parent@example.com",
  "user_2abcDEFgh",
  "+16124269213",
  "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyXzJhYmMifQ.sig",
  "Tommy Smith",
];

/** One fetch stub returning a fixed envelope every time. */
const envelope = (status: number, body: unknown) =>
  (async () =>
    ({
      status,
      json: async () => body,
    }) as Response) as unknown as typeof fetch;

const fastDeps = {
  sleep: async () => {},
  isOnline: () => true,
  timeoutMs: 50,
};

/** The 12-state matrix as (status, body) rows, plus hostile-error variants. */
const STATE_ROWS: Array<[string, number, Record<string, unknown>]> = [
  ["exchange_failed", 500, { error: "exchange_failed", ref: "AIVO-QVAB" }],
  ["identity_unreachable", 502, { error: "identity_unreachable" }],
  ["identity_temporarily_unavailable", 502, { error: "identity_temporarily_unavailable" }],
  ["rate_limited", 429, { error: "rate_limited", retryAfterSeconds: 1 }],
  ["session_write_failed", 500, { error: "session_write_failed", ref: "AIVO-QVAB", deterministic: true }],
  ["bridge_failed", 500, { error: "bridge_failed", ref: "AIVO-QVAB", deterministic: true }],
  ["identity_unconfigured", 502, { error: "identity_unconfigured", ref: "AIVO-QVAB", deterministic: true }],
  ["identity_review", 409, { error: "identity_review", ref: "AIVO-QVAB" }],
  ["tenant_legacy_only", 403, { error: "tenant_legacy_only" }],
  ["account_deactivated", 403, { error: "account_deactivated", ref: "AIVO-QVAB" }],
  ["tenant_suspended", 403, { error: "tenant_suspended", ref: "AIVO-QVAB" }],
  [
    "platform_surface_required",
    403,
    // `next` is server-supplied and must never leak into analytics — the
    // payload stays reason/class/retry_count/http_status only.
    { error: "platform_surface_required", ref: "AIVO-QVAB", next: "https://admin.aivolearning.com/login" },
  ],
];

beforeEach(() => {
  tracked.length = 0;
});

describe("exchange analytics stay inside the closed allowlist for every state", () => {
  it("offline emits enum-only properties that survive sanitization", async () => {
    await runContextExchange({}, {
      ...fastDeps,
      isOnline: () => false,
      fetchImpl: (async () => { throw new TypeError("offline"); }) as typeof fetch,
    });
    const failed = tracked.filter((t) => t.event === "auth_context_exchange_failed");
    expect(failed).toHaveLength(1);
    expect(failed[0]!.payload).toMatchObject({ reason: "offline", class: "transient", retry_count: 0 });
    expect(sanitizeAuthEvent("auth_context_exchange_failed", failed[0]!.payload).payload).toEqual(failed[0]!.payload);
  });

  for (const [label, status, body] of STATE_ROWS) {
    it(`${label} emits enum-only properties that survive sanitization`, async () => {
      await runContextExchange({}, { ...fastDeps, fetchImpl: envelope(status, body) });
      const failed = tracked.filter((t) => t.event === "auth_context_exchange_failed");
      expect(failed.length).toBe(1);
      const p = failed[0]!.payload;
      expect(REASONS.has(p.reason as ExchangeFailureReason), `reason=${String(p.reason)}`).toBe(true);
      expect(CLASSES.has(p.class as string)).toBe(true);
      expect(typeof p.retry_count).toBe("number");
      expect(typeof p.http_status).toBe("number");
      // The runtime allowlist must agree: nothing stripped, nothing extra.
      const sanitized = sanitizeAuthEvent(
        failed[0]!.event as AuthAnalyticsEvent,
        p,
      );
      expect(sanitized.payload).toEqual(p);
    });
  }

  it("a hostile server error string can NEVER become the reason", async () => {
    for (const hostile of HOSTILE_ERRORS) {
      for (const status of [400, 403, 500, 502]) {
        tracked.length = 0;
        await runContextExchange(
          {},
          { ...fastDeps, fetchImpl: envelope(status, { error: hostile }) },
        );
        const failed = tracked.filter((t) => t.event === "auth_context_exchange_failed");
        expect(failed.length).toBe(1);
        const p = failed[0]!.payload;
        expect(REASONS.has(p.reason as ExchangeFailureReason), `status=${status}`).toBe(true);
        expect(JSON.stringify(p)).not.toContain(hostile);
      }
    }
  });

  it("started/succeeded events also emit enum-only payloads", async () => {
    const session = {
      user: { id: "u", email: null, name: null, role: "PARENT", tenantId: "t" },
      availableRoles: ["PARENT"],
      activeContext: { tenantId: "t", tenantType: "B2C_FAMILY", role: "PARENT" },
      contexts: { workspaces: [{ tenantId: "t", role: "PARENT" }], learners: [], schools: [] },
      onboarding: { state: "active", emailVerified: true, isNewUser: false, resolution: "linked" },
      state: {},
      next: "/parent/home",
    };
    await runContextExchange({}, { ...fastDeps, fetchImpl: envelope(200, session) });
    const started = tracked.find((t) => t.event === "auth_context_exchange_started");
    expect(started).toBeTruthy();
    expect(["web", "mobile_web"]).toContain(started!.payload.surface);
    const succeeded = tracked.find((t) => t.event === "auth_context_exchange_succeeded");
    expect(succeeded).toBeTruthy();
    expect(["dashboard", "chooser", "welcome", "invite"]).toContain(
      succeeded!.payload.destination_class,
    );
    expect(["lt1s", "lt3s", "lt10s", "gte10s"]).toContain(succeeded!.payload.duration_bucket);
    for (const t of tracked) {
      const sanitized = sanitizeAuthEvent(t.event as AuthAnalyticsEvent, t.payload);
      expect(sanitized.payload, t.event).toEqual(t.payload);
    }
  });
});
