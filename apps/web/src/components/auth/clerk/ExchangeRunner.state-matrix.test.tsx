// @vitest-environment jsdom
/**
 * ExchangeRunner never-stranded state matrix (design contract 01/03/06/07,
 * acceptance criteria 1/4/5/9 — HERMETIC halves).
 *
 * For EVERY row of the contract's failure taxonomy the runner must end in
 * either a navigation (router.replace) or a rendered card carrying the
 * state's contract testid with a focusable primary action — the loading
 * spinner may never stay mounted after the machine returns, and the Clerk
 * session is never discarded by the runner itself (clerk.signOut fires only
 * from an explicit user press, which these tests never make except where
 * asserted).
 *
 * runContextExchange's deps are not injectable through ExchangeRunner, so
 * the suite drives the REAL machine: fetch is mocked per row (every attempt
 * resolves immediately) and the real setTimeout backoff/rate-limit waits run
 * under vi.useFakeTimers + advanceTimersByTimeAsync.
 *
 * A11y HERMETIC half (criterion 9): announce semantics (role=alert for the
 * 03/06 assertive rows, role=status for the polite rows) and the h1 focus
 * landing per state entry are asserted here. The axe scan per state and the
 * >=44px touch-target measurement are the STAGING Playwright lane's half
 * (e2e acceptance/exchange.spec.ts) — they need a real layout engine, which
 * jsdom does not provide.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ExchangeSessionPayload } from "@/lib/auth/clerk-exchange-client";

vi.mock("next-intl", async () => {
  const base = (await import("../../../../messages/en.json")).default as Record<string, unknown>;
  const access = (await import("../../../../messages/access/en.json")).default as Record<string, unknown>;
  const messages: Record<string, unknown> = {
    ...base,
    auth: { ...(base.auth as Record<string, unknown>), access },
  };
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) =>
          acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
        messages,
      );
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_m, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const replace = vi.fn();
const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, push, refresh }) }));
// Full-document navigation seam (red-team §D): success leaves the auth flow
// via window.location.replace (jsdom cannot stub window.location, so the
// component routes it through documentNavigation).
const docReplace = vi.fn();
vi.mock("@/lib/auth/document-navigation", () => ({
  documentNavigation: { replace: (url: string) => docReplace(url) },
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));

const getToken = vi.fn().mockResolvedValue("tok");
const signOut = vi.fn().mockResolvedValue(undefined);
const startVerification = vi.fn();
const attemptSecondFactorVerification = vi.fn();
const createTOTP = vi.fn();
const verifyTOTP = vi.fn();
const clerkStepUp = {
  totpEnabled: true,
  factorVerificationAge: [0, 0] as [number, number] | null,
};
vi.mock("@clerk/nextjs", () => ({
  useClerk: () => ({ session: { getToken }, signOut }),
  useSession: () => ({
    session: {
      getToken,
      startVerification,
      attemptSecondFactorVerification,
      factorVerificationAge: clerkStepUp.factorVerificationAge,
    },
  }),
  useUser: () => ({
    user: {
      totpEnabled: clerkStepUp.totpEnabled,
      createTOTP,
      verifyTOTP,
    },
  }),
  useReverification: (action: unknown) => action,
}));

const tracked: Array<{ event: string; payload: Record<string, unknown> }> = [];
vi.mock("@/lib/auth/analytics", () => ({
  trackAuthEvent: (event: string, payload: Record<string, unknown> = {}) => {
    tracked.push({ event, payload });
  },
}));

// The full review screen needs its own providers/fetches — the matrix only
// asserts the ENTRY card hands over to it (C14), so a shallow stand-in is fine.
vi.mock("./IdentityReview", () => ({
  IdentityReview: ({ variant }: { variant?: string }) =>
    React.createElement("div", { "data-testid": "identity-review-screen", "data-variant": variant }),
}));

import { AccessFrame } from "../AccessFrame";
import { ExchangeRunner } from "./ExchangeRunner";

const REF = "AIVO-K4F7";

const okBody = (over: Partial<ExchangeSessionPayload> = {}): ExchangeSessionPayload => ({
  user: { id: "u1", email: "p@x.com", name: "Pat", role: "PARENT", tenantId: "t1" },
  availableRoles: ["PARENT"],
  activeContext: { tenantId: "t1", tenantType: "FAMILY", role: "PARENT" },
  contexts: { workspaces: [{ tenantId: "t1", tenantName: "Family", role: "PARENT", current: true }], learners: [] },
  onboarding: { state: "active", emailVerified: true, isNewUser: false, resolution: "link" },
  state: { returnTo: null, plan: null, invite: null },
  ...over,
});

type Envelope = { status: number; body: unknown } | "network_error";

const fetchMock = vi.fn();

/** Queue envelopes in order; the last one repeats for any further attempt. */
function respondWith(seq: Envelope[]) {
  let i = 0;
  fetchMock.mockImplementation(() => {
    const e = seq[Math.min(i, seq.length - 1)];
    i += 1;
    if (e === "network_error") return Promise.reject(new TypeError("fetch failed"));
    return Promise.resolve({ status: e.status, json: async () => e.body } as unknown as Response);
  });
}

let container: HTMLDivElement;
let root: Root;
let onLineSpy: ReturnType<typeof vi.spyOn> | null = null;

async function renderRunner(inAccessFrame = false) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    const runner = <ExchangeRunner />;
    root.render(inAccessFrame ? <AccessFrame>{runner}</AccessFrame> : runner);
  });
}

const q = (testid: string) => container.querySelector(`[data-testid="${testid}"]`);
const buttons = () => Array.from(container.querySelectorAll<HTMLButtonElement>("button"));
const buttonByLabel = (label: string) =>
  buttons().find((b) => (b.textContent ?? "").includes(label));
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  replace.mockReset();
  push.mockReset();
  refresh.mockReset();
  docReplace.mockReset();
  getToken.mockClear();
  signOut.mockClear();
  startVerification.mockReset();
  attemptSecondFactorVerification.mockReset();
  createTOTP.mockReset();
  verifyTOTP.mockReset();
  clerkStepUp.totpEnabled = true;
  clerkStepUp.factorVerificationAge = [0, 0];
  tracked.length = 0;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  onLineSpy?.mockRestore();
  onLineSpy = null;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/**
 * The contract taxonomy (03), one row per failure reason. `advanceMs` covers
 * the machine's real backoff clock (1s/2s/4s transient ladder, Retry-After
 * for 429). `role` is the 06 announce column (alert=assertive,
 * status=polite); rows 06 leaves unspecified render no live region and are
 * marked null.
 */
const MATRIX: Array<{
  reason: string;
  responses: Envelope[];
  advanceMs: number;
  offline?: boolean;
  fetchCalls: number;
  endTestId: string;
  role: "alert" | "status" | null;
  primaryLabel: string;
  primaryDestination?: string;
  bodyText?: string[];
}> = [
  {
    reason: "exchange_failed (transient exhausted)",
    responses: [{ status: 500, body: { error: "exchange_failed" } }],
    advanceMs: 8_000,
    fetchCalls: 4, // 1 attempt + 3 auto-retries
    endTestId: "auth-exchange-failed",
    role: "alert",
    primaryLabel: "Try again",
    bodyText: ["Identity confirmed"],
  },
  {
    reason: "identity_unreachable",
    responses: [{ status: 502, body: { error: "identity_unreachable" } }],
    advanceMs: 8_000,
    fetchCalls: 4,
    endTestId: "auth-exchange-failed",
    role: "alert",
    primaryLabel: "Try again",
  },
  {
    reason: "identity_temporarily_unavailable",
    responses: [{ status: 502, body: { error: "identity_temporarily_unavailable" } }],
    advanceMs: 8_000,
    fetchCalls: 4,
    endTestId: "auth-exchange-failed",
    role: "alert",
    primaryLabel: "Try again",
  },
  {
    reason: "rate_limited (single bounded auto-retry exhausted)",
    responses: [{ status: 429, body: { error: "rate_limited", retryAfterSeconds: 2 } }],
    advanceMs: 3_000,
    fetchCalls: 2, // 1 attempt + exactly 1 rate-limit retry, never the 3-retry ladder
    endTestId: "auth-exchange-failed",
    role: "alert",
    primaryLabel: "Try again",
  },
  {
    reason: "offline",
    responses: ["network_error"],
    advanceMs: 0,
    offline: true,
    fetchCalls: 1, // offline pauses the clock; nothing consumed
    endTestId: "auth-exchange-offline",
    role: "status",
    primaryLabel: "Try now",
    bodyText: ["your code already worked"],
  },
  {
    reason: "session_write_failed",
    responses: [{ status: 500, body: { error: "session_write_failed", ref: REF } }],
    advanceMs: 0,
    fetchCalls: 1, // deterministic: ZERO auto-retries
    endTestId: "auth-exchange-fault",
    role: "alert",
    primaryLabel: "Try once more",
  },
  {
    reason: "bridge_failed",
    responses: [{ status: 500, body: { error: "bridge_failed", ref: REF } }],
    advanceMs: 0,
    fetchCalls: 1,
    endTestId: "auth-exchange-fault",
    role: "alert",
    primaryLabel: "Try once more",
  },
  {
    reason: "identity_unconfigured (as fault)",
    responses: [{ status: 502, body: { error: "identity_unconfigured", ref: REF } }],
    advanceMs: 0,
    fetchCalls: 1,
    endTestId: "auth-exchange-fault",
    role: "alert",
    primaryLabel: "Try once more",
  },
  {
    reason: "identity_review",
    responses: [{ status: 409, body: { error: "identity_review", ref: REF } }],
    advanceMs: 0,
    fetchCalls: 1,
    endTestId: "auth-review-entry",
    role: "alert",
    primaryLabel: "Start the review",
  },
  {
    reason: "tenant_legacy_only",
    responses: [{ status: 403, body: { error: "tenant_legacy_only" } }],
    advanceMs: 0,
    fetchCalls: 1,
    endTestId: "auth-legacy-door",
    role: "status",
    primaryLabel: "Go to school sign-in",
  },
  {
    reason: "account_deactivated",
    responses: [{ status: 403, body: { error: "account_deactivated", ref: REF } }],
    advanceMs: 0,
    fetchCalls: 1,
    endTestId: "auth-lifecycle-deactivated",
    role: "alert",
    primaryLabel: "Contact support",
    primaryDestination: "/contact?topic=account-access",
    bodyText: ["Nothing has been deleted", "Your learner can keep working", REF],
  },
  {
    reason: "tenant_suspended",
    responses: [{ status: 403, body: { error: "tenant_suspended", ref: REF } }],
    advanceMs: 0,
    fetchCalls: 1,
    endTestId: "auth-lifecycle-suspended",
    role: "alert",
    primaryLabel: "Notify my administrator",
    bodyText: ["Nothing has been deleted", REF],
  },
  {
    reason: "signup_disabled",
    responses: [{ status: 403, body: { error: "signup_disabled" } }],
    advanceMs: 0,
    fetchCalls: 1,
    endTestId: "auth-lifecycle-card",
    role: null, // 06 assigns no announce row; the card renders no live region
    primaryLabel: "Back to sign-in",
    bodyText: ["Sign-ups are paused"],
  },
  {
    reason: "account_unavailable",
    responses: [{ status: 403, body: { error: "account_unavailable" } }],
    advanceMs: 0,
    fetchCalls: 1,
    endTestId: "auth-lifecycle-card",
    role: null,
    primaryLabel: "Contact support",
    primaryDestination: "/contact?topic=account-access",
    bodyText: ["This account isn't available", "Nothing has been deleted"],
  },
  {
    reason: "platform_surface_required (platform-plane identity, controlled handoff)",
    responses: [
      {
        status: 403,
        body: { error: "platform_surface_required", ref: REF, next: "https://admin.aivolearning.com/login" },
      },
    ],
    advanceMs: 0,
    fetchCalls: 1, // terminal by design: no customer session exists to retry for
    endTestId: "auth-platform-handoff",
    role: "status",
    primaryLabel: "Continue to the Aivo control plane",
    bodyText: ["Aivo platform account"],
  },
  {
    reason: "unauthorized (401 persists past the single refresh retry)",
    responses: [{ status: 401, body: { error: "unauthorized" } }],
    advanceMs: 0,
    fetchCalls: 2, // refresh + single UNCOUNTED retry, then the expired card
    endTestId: "auth-lifecycle-card",
    role: null,
    primaryLabel: "Back to sign-in",
    bodyText: ["Your session expired"],
  },
  {
    reason: "auth_provider_unavailable (disabled provider, non-retryable)",
    responses: [{ status: 503, body: { error: "auth_provider_unavailable" } }],
    advanceMs: 0,
    fetchCalls: 1, // a retry cannot open a closed door
    endTestId: "auth-lifecycle-card",
    role: null,
    primaryLabel: "Back to sign-in",
  },
];

describe("never-stranded: every taxonomy row ends in navigation or an actionable card (criterion 1)", () => {
  it.each(MATRIX.map((row) => [row.reason, row] as const))("%s", async (_name, row) => {
    if (row.offline) {
      onLineSpy = vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    }
    respondWith(row.responses);
    await renderRunner();
    if (row.advanceMs > 0) await advance(row.advanceMs);

    expect(fetchMock).toHaveBeenCalledTimes(row.fetchCalls);
    // The machine returned: the spinner must be unmounted…
    expect(q("auth-exchange-loading")).toBeNull();
    // …and since no row here succeeds, no navigation happened; a typed card did.
    expect(replace).not.toHaveBeenCalled();
    expect(docReplace).not.toHaveBeenCalled();
    const card = q(row.endTestId);
    expect(card).not.toBeNull();

    // A11y hermetic half (criterion 9): announce semantics per 06…
    if (row.role === "alert") {
      expect(container.querySelector('[role="alert"]')).not.toBeNull();
      expect(container.querySelector('[role="status"]')).toBeNull();
    } else if (row.role === "status") {
      expect(container.querySelector('[role="status"]')).not.toBeNull();
      expect(container.querySelector('[role="alert"]')).toBeNull();
    }
    // …and the h1 receives focus on state entry (FocusHeading).
    expect(document.activeElement?.tagName).toBe("H1");
    expect(container.contains(document.activeElement)).toBe(true);

    // Focusable primary action — no state strands the user.
    const primary = buttonByLabel(row.primaryLabel);
    expect(primary).toBeTruthy();
    expect(primary!.disabled).toBe(false);
    primary!.focus();
    expect(document.activeElement).toBe(primary);

    if (row.primaryDestination) {
      await act(async () => primary!.click());
      expect(push).toHaveBeenCalledWith(row.primaryDestination);
    }

    for (const text of row.bodyText ?? []) {
      expect(container.textContent).toContain(text);
    }

    // The Clerk session is KEPT on every exchange failure (01): the runner
    // never signs out on its own.
    expect(signOut).not.toHaveBeenCalled();
  });

  it.each(["account_deactivated", "tenant_suspended", "account_unavailable", "platform_surface_required"])(
    "names Aivo Learning on the access card without retrying %s",
    async (error) => {
      respondWith([{ status: 403, body: { error, ref: REF, next: "https://admin.aivolearning.com/login" } }]);
      await renderRunner(true);
      expect(container.textContent).toContain("Aivo Learning");
      expect(container.textContent).not.toMatch(/\bAivo\b(?! Learning)/);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(signOut).not.toHaveBeenCalled();
    },
  );

  it("401 refresh retry goes through the Clerk token, uncached, exactly once", async () => {
    respondWith([{ status: 401, body: { error: "unauthorized" } }]);
    await renderRunner();
    expect(getToken).toHaveBeenCalledTimes(1);
    expect(getToken).toHaveBeenCalledWith({ skipCache: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("deterministic faults — zero auto-retries, one fault card (criterion 4)", () => {
  it.each([
    ["session_write_failed", { error: "session_write_failed", ref: REF }],
    ["bridge_failed", { error: "bridge_failed", ref: REF }],
    ["identity_unconfigured", { error: "identity_unconfigured", ref: REF }],
    ["exchange_failed + code=schema_missing", { error: "exchange_failed", code: "schema_missing", ref: REF }],
  ] as const)("%s → exactly one request, immediate fault card, alert once", async (_name, body) => {
    respondWith([{ status: 500, body }]);
    await renderRunner();
    // No timer advance at all: the card is IMMEDIATE — a missing secret or
    // schema does not heal between backoffs.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(q("auth-exchange-loading")).toBeNull();
    expect(q("auth-exchange-fault")).not.toBeNull();
    expect(q("auth-exchange-fault-status")).not.toBeNull();

    // Support reference rendered verbatim + copyable.
    expect(q("auth-exchange-fault-ref")?.textContent).toContain(REF);
    expect(buttonByLabel("Copy")).toBeTruthy();

    // Client mirror of the operator alert — exactly once.
    const alerts = tracked.filter((e) => e.event === "auth_exchange_fault_alerted");
    expect(alerts).toHaveLength(1);
    expect(alerts[0].payload).toEqual({
      reason: body.error === "exchange_failed" ? "exchange_failed" : body.error,
    });

    // Contract 03: internal operator codes never render — not as text, not
    // in any attribute.
    if ("code" in body) {
      expect(container.innerHTML).not.toContain("schema_missing");
    }
    expect(signOut).not.toHaveBeenCalled();
  });
});

describe("transient backoff (criterion 5)", () => {
  it("3× 502 then 200 → auto-retries on the 1s/2s/4s clock, then replaces to the session's next", async () => {
    respondWith([
      { status: 502, body: { error: "identity_temporarily_unavailable" } },
      { status: 502, body: { error: "identity_temporarily_unavailable" } },
      { status: 502, body: { error: "identity_temporarily_unavailable" } },
      { status: 200, body: okBody() },
    ]);
    await renderRunner();
    // Attempts land at t=0/1s/3s/7s — just before the last backoff elapses
    // nothing has succeeded yet.
    await advance(6_900);
    expect(docReplace).not.toHaveBeenCalled();
    await advance(200);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(docReplace).toHaveBeenCalledTimes(1);
    expect(docReplace).toHaveBeenCalledWith("/parent/home");
    // Full-document replacement: the fresh request re-renders the server
    // tree, so no router.refresh — and never a push.
    expect(refresh).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("4× 502 → manual card with the truthful attempt caption; retry issues exactly one more fetch", async () => {
    respondWith([
      { status: 502, body: { error: "identity_temporarily_unavailable" } },
      { status: 502, body: { error: "identity_temporarily_unavailable" } },
      { status: 502, body: { error: "identity_temporarily_unavailable" } },
      { status: 502, body: { error: "identity_temporarily_unavailable" } },
      { status: 200, body: okBody() },
    ]);
    await renderRunner();
    await advance(8_000);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(q("auth-exchange-failed")).not.toBeNull();
    // Truthful count: "Attempt 4 of 4 — we retried 3 times…" (06).
    expect(q("auth-exchange-attempts")?.textContent).toContain("Attempt 4 of 4");
    // The Clerk session is untouched — only the exchange retries.
    expect(signOut).not.toHaveBeenCalled();

    const retry = buttonByLabel("Try again");
    expect(retry).toBeTruthy();
    await act(async () => {
      retry!.click();
    });
    // Exactly one more request (it succeeds, so the ladder never restarts).
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(docReplace).toHaveBeenCalledWith("/parent/home");
    expect(signOut).not.toHaveBeenCalled();
  });
});

describe("success handoff (criterion 1 navigation arm + history scrub)", () => {
  it("200 → FULL document replacement (never push, never a client-cache refresh), history scrub tracked with destination_class only", async () => {
    respondWith([{ status: 200, body: okBody() }]);
    await renderRunner();
    expect(docReplace).toHaveBeenCalledTimes(1);
    expect(docReplace).toHaveBeenCalledWith("/parent/home");
    // window.location.replace makes a fresh document request: router.replace
    // + router.refresh must NOT run (a stale auth tree must not survive the
    // client router cache — red-team §D).
    expect(replace).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    const scrubbed = tracked.filter((e) => e.event === "auth_history_scrubbed");
    expect(scrubbed).toHaveLength(1);
    // Exact payload: destination_class and NOTHING else may ride the event.
    expect(scrubbed[0].payload).toEqual({ destination_class: "dashboard" });
  });
});

describe("409 review entry (C14)", () => {
  it("renders the entry card; the auth.review.cta press hands over to the review screen", async () => {
    respondWith([{ status: 409, body: { error: "identity_review", ref: REF } }]);
    await renderRunner();
    expect(q("auth-review-entry")).not.toBeNull();
    expect(q("identity-review-screen")).toBeNull();

    const cta = buttonByLabel("Start the review");
    expect(cta).toBeTruthy();
    await act(async () => {
      cta!.click();
    });
    expect(q("auth-review-entry")).toBeNull();
    const review = q("identity-review-screen");
    expect(review).not.toBeNull();
    expect(review?.getAttribute("data-variant")).toBe("adopt");
    // Session kept; nothing was created and nothing was signed out.
    expect(signOut).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("offline auto-resume (contract 01)", () => {
  it("network error while offline → offline card; the window online event re-runs the exchange", async () => {
    onLineSpy = vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    respondWith(["network_error", { status: 200, body: okBody() }]);
    await renderRunner();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(q("auth-exchange-offline")).not.toBeNull();
    expect(docReplace).not.toHaveBeenCalled();

    onLineSpy.mockReturnValue(true);
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(docReplace).toHaveBeenCalledWith("/parent/home");
  });
});

describe("rate-limited countdown (visible single bounded retry)", () => {
  it("shows the polite countdown while waiting, then the manual card after the one retry", async () => {
    respondWith([{ status: 429, body: { error: "rate_limited", retryAfterSeconds: 3 } }]);
    await renderRunner();
    const wait = q("auth-exchange-rate-limited");
    expect(wait).not.toBeNull();
    expect(wait?.getAttribute("aria-live")).toBe("polite");
    expect(container.textContent).toContain("3 seconds");

    await advance(1_000);
    expect(container.textContent).toContain("2 seconds");

    await advance(3_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(q("auth-exchange-rate-limited")).toBeNull();
    expect(q("auth-exchange-failed")).not.toBeNull();
  });
});

describe("loading state a11y (criterion 9 hermetic half)", () => {
  it("polite + busy while the exchange runs, with focus on the h1", async () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    await renderRunner();
    const loading = q("auth-exchange-loading");
    expect(loading).not.toBeNull();
    expect(loading?.getAttribute("aria-live")).toBe("polite");
    expect(loading?.getAttribute("aria-busy")).toBe("true");
    expect(document.activeElement?.tagName).toBe("H1");
    expect(container.contains(document.activeElement)).toBe(true);
  });
});

describe("mfa_required step-up re-entry guard (A-2)", () => {
  it("shows the error banner with a retry when the exchange answers mfa_required again after onVerified", async () => {
    respondWith([
      { status: 403, body: { error: "mfa_required" } },
      { status: 403, body: { error: "mfa_required" } },
      { status: 200, body: okBody() },
    ]);
    startVerification.mockResolvedValue({
      status: "complete",
      session: { factorVerificationAge: [0, 0] },
    });

    await renderRunner();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(q("auth-error-banner")).toBeNull();

    const firstContinue = buttonByLabel("Continue");
    expect(firstContinue).toBeTruthy();
    await act(async () => {
      firstContinue!.click();
    });

    // The exchange ran again after onVerified and returned mfa_required a second time:
    // the screen must surface the error banner instead of a pristine first step.
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(docReplace).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
    const banner = q("auth-error-banner");
    expect(banner).not.toBeNull();
    expect(banner?.getAttribute("role")).toBe("alert");

    // The user can still retry from the error state and succeed once the exchange accepts the session.
    const retryContinue = buttonByLabel("Continue");
    expect(retryContinue).toBeTruthy();
    expect(retryContinue!.disabled).toBe(false);
    await act(async () => {
      retryContinue!.click();
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(docReplace).toHaveBeenCalledWith("/parent/home");
  });
});
