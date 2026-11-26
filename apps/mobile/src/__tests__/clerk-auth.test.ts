import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  AUTH_STORAGE_KEYS,
  createClerkExchangeClient,
  mapIdentityRoleToMobile,
  requestIdentityReview,
  type ClerkKeyValueStore,
} from "../clerkExchange.ts";
import { parseDeepLink } from "../linking.ts";
import { authProviderMode, clerkPublishableKey } from "../authProvider.ts";

/**
 * Clerk → AIVO exchange core (ADR 0022): outcome mapping for every branch of
 * the HTTP contract, the 401 refresh-once-retry-once rule, persistence under
 * the EXISTING session keys (with the legacy refresh token deleted), the
 * single-flight guard, and — via the same source-scan idiom as
 * contract.test.ts, since auth.ts imports React Native modules — the auth.ts
 * wiring: provider key, clerk branch of ensureFreshToken, and signOut cleanup.
 */

function memoryStore(): ClerkKeyValueStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    async getItem(k) {
      return map.get(k) ?? null;
    },
    async setItem(k, v) {
      map.set(k, v);
    },
    async deleteItem(k) {
      map.delete(k);
    },
  };
}

interface RecordedCall {
  url: string;
  headers: Record<string, string>;
  body: string;
}

/** Sequenced fake fetch: pops one scripted response (or throw) per call. */
function fakeFetch(script: ({ status: number; body?: unknown } | { throw: true })[]) {
  const calls: RecordedCall[] = [];
  const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(url),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: String(init?.body ?? ""),
    });
    const next = script.shift();
    if (!next) throw new Error("fake fetch script exhausted");
    if ("throw" in next) throw new TypeError("network request failed");
    return {
      status: next.status,
      ok: next.status >= 200 && next.status < 300,
      json: async () => next.body ?? null,
    } as Response;
  }) as typeof fetch;
  return { fetchFn, calls };
}

const EXCHANGE_URL = "https://app.test/api/auth/clerk/exchange";

function client(script: Parameters<typeof fakeFetch>[0], store = memoryStore()) {
  const { fetchFn, calls } = fakeFetch(script);
  return {
    store,
    calls,
    client: createClerkExchangeClient({ fetchFn, store, exchangeUrl: () => EXCHANGE_URL }),
  };
}

const OK_BODY = {
  accessToken: "aivo-token-1",
  expiresIn: 900,
  tokenType: "Bearer",
  user: { id: "u-1", email: "j@example.com", name: "Jane Doe", role: "PARENT", tenantId: "t-1" },
  availableRoles: ["PARENT", "TEACHER"],
  onboarding: { state: "parent_onboarding", emailVerified: true, isNewUser: true, resolution: "bootstrap" },
};

test("200 installs the session under the existing keys and deletes the legacy refresh token", async () => {
  const store = memoryStore();
  store.map.set(AUTH_STORAGE_KEYS.refreshToken, "stale-legacy-refresh");
  const { client: c, calls } = client([{ status: 200, body: OK_BODY }], store);

  const outcome = await c.exchange(async () => "clerk-token");
  assert.equal(outcome.status, "ok");
  if (outcome.status !== "ok") return;
  assert.equal(outcome.accessToken, "aivo-token-1");
  assert.equal(outcome.user.userId, "u-1");
  assert.equal(outcome.user.role, "parent"); // UPPERCASE → mobile lowercase
  assert.equal(outcome.user.tenantId, "t-1");
  assert.equal(outcome.user.name, "Jane Doe");
  assert.equal(outcome.user.firstName, "Jane");
  assert.deepEqual(outcome.user.availableRoles, ["parent", "teacher"]);
  assert.equal(outcome.parentOnboarding, true);
  assert.equal(outcome.isNewUser, true);
  assert.equal(outcome.resolution, "bootstrap");

  // Persistence: SAME keys the legacy paths use + the provider marker; the
  // refresh token key must be GONE (Clerk sessions never carry one).
  assert.equal(store.map.get(AUTH_STORAGE_KEYS.accessToken), "aivo-token-1");
  assert.equal(store.map.get(AUTH_STORAGE_KEYS.activeRole), "parent");
  assert.equal(store.map.get(AUTH_STORAGE_KEYS.authProvider), "clerk");
  assert.equal(store.map.has(AUTH_STORAGE_KEYS.refreshToken), false);
  const storedUser = JSON.parse(store.map.get(AUTH_STORAGE_KEYS.user) ?? "{}") as { userId: string; role: string };
  assert.equal(storedUser.userId, "u-1");
  assert.equal(storedUser.role, "parent");

  // Wire shape: Clerk token as Bearer, native marker, empty JSON body.
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, EXCHANGE_URL);
  assert.equal(calls[0].headers.Authorization, "Bearer clerk-token");
  assert.equal(calls[0].headers["x-aivo-client"], "native");
  assert.equal(calls[0].body, "{}");
});

test("plan travels in the exchange body when provided", async () => {
  const { client: c, calls } = client([{ status: 200, body: OK_BODY }]);
  await c.exchange(async () => "clerk-token", { plan: "pro" });
  assert.deepEqual(JSON.parse(calls[0].body), { plan: "pro" });
});

test("sponsor-org admins map to district_admin (never a client-invented role)", async () => {
  assert.equal(mapIdentityRoleToMobile("NONPROFIT_ADMIN"), "district_admin");
  assert.equal(mapIdentityRoleToMobile("FOUNDATION_ADMIN"), "district_admin");
  assert.equal(mapIdentityRoleToMobile("PARENT"), "parent");
  const { client: c } = client([
    { status: 200, body: { ...OK_BODY, user: { ...OK_BODY.user, role: "FOUNDATION_ADMIN" }, availableRoles: ["FOUNDATION_ADMIN"] } },
  ]);
  const outcome = await c.exchange(async () => "clerk-token");
  assert.equal(outcome.status, "ok");
  if (outcome.status === "ok") {
    assert.equal(outcome.user.role, "district_admin");
    assert.deepEqual(outcome.user.availableRoles, ["district_admin"]);
  }
});

test("401 refreshes the Clerk token ONCE (skip-cache) and retries ONCE", async () => {
  const { client: c, calls } = client([{ status: 401 }, { status: 200, body: OK_BODY }]);
  const seen: ({ forceRefresh?: boolean } | undefined)[] = [];
  const outcome = await c.exchange(async (opts) => {
    seen.push(opts);
    return opts?.forceRefresh ? "clerk-token-fresh" : "clerk-token-stale";
  });
  assert.equal(outcome.status, "ok");
  assert.equal(seen.length, 2);
  assert.equal(seen[0]?.forceRefresh, undefined);
  assert.equal(seen[1]?.forceRefresh, true);
  assert.equal(calls[1].headers.Authorization, "Bearer clerk-token-fresh");
});

test("a second 401 is terminal (unauthorized) — never a retry loop", async () => {
  const store = memoryStore();
  const { client: c, calls } = client([{ status: 401 }, { status: 401 }], store);
  const outcome = await c.exchange(async () => "clerk-token");
  assert.deepEqual(outcome, { status: "terminal", reason: "unauthorized" });
  assert.equal(calls.length, 2);
  // Refusals persist NOTHING.
  assert.equal(store.map.size, 0);
});

test("no Clerk token (source null or throwing) → no-clerk-session, no request", async () => {
  const a = client([]);
  assert.deepEqual(await a.client.exchange(async () => null), { status: "no-clerk-session" });
  assert.equal(a.calls.length, 0);
  const b = client([]);
  assert.deepEqual(
    await b.client.exchange(async () => {
      throw new Error("clerk not loaded");
    }),
    { status: "no-clerk-session" },
  );
  // 401 whose refreshed token comes back null also ends as no-clerk-session.
  const d = client([{ status: 401 }]);
  assert.deepEqual(
    await d.client.exchange(async (opts) => (opts?.forceRefresh ? null : "stale")),
    { status: "no-clerk-session" },
  );
});

test("403 maps the contract reasons; unknown reasons collapse to forbidden", async () => {
  for (const reason of [
    "account_deactivated",
    "tenant_suspended",
    "tenant_legacy_only",
    "signup_disabled",
    "account_unavailable",
  ] as const) {
    const { client: c } = client([{ status: 403, body: { error: reason } }]);
    assert.deepEqual(await c.exchange(async () => "t"), { status: "terminal", reason });
  }
  const { client: c } = client([{ status: 403, body: { error: "something_else" } }]);
  assert.deepEqual(await c.exchange(async () => "t"), { status: "terminal", reason: "forbidden" });
});

test("409 → collision, 429 → rate-limited, 5xx/network/malformed-200 → transient", async () => {
  const cases: [Parameters<typeof fakeFetch>[0][number], string][] = [
    [{ status: 409, body: { error: "identity_review" } }, "collision"],
    [{ status: 429, body: { error: "rate_limited" } }, "rate-limited"],
    [{ status: 502, body: { error: "identity_temporarily_unavailable" } }, "transient"],
    [{ status: 503, body: { error: "auth_provider_unavailable" } }, "transient"],
    [{ throw: true }, "transient"],
    [{ status: 200, body: { accessToken: "" } }, "transient"], // malformed 200
    [{ status: 200, body: { accessToken: "x", user: { id: "", role: "PARENT" } } }, "transient"],
  ];
  for (const [scripted, expected] of cases) {
    const store = memoryStore();
    const { client: c } = client([scripted], store);
    const outcome = await c.exchange(async () => "clerk-token");
    assert.equal(outcome.status, expected, JSON.stringify(scripted));
    assert.equal(store.map.size, 0, "non-ok outcomes must persist nothing");
  }
});

test("concurrent exchanges share ONE in-flight request (single-flight)", async () => {
  let release!: (r: Response) => void;
  let fetchCount = 0;
  const fetchFn = (async () => {
    fetchCount++;
    return new Promise<Response>((resolve) => {
      release = resolve;
    });
  }) as typeof fetch;
  const store = memoryStore();
  const c = createClerkExchangeClient({ fetchFn, store, exchangeUrl: () => EXCHANGE_URL });

  // The token source resolves in a microtask before fetch fires — flush.
  const settle = () => new Promise((r) => setImmediate(r));
  const first = c.exchange(async () => "clerk-token");
  const second = c.exchange(async () => "clerk-token");
  await settle();
  release({ status: 200, ok: true, json: async () => OK_BODY } as Response);
  const [a, b] = await Promise.all([first, second]);
  assert.equal(fetchCount, 1, "two concurrent callers must share one request");
  assert.equal(a.status, "ok");
  assert.equal(b.status, "ok");

  // …and the guard clears afterwards so the NEXT expiry can exchange again.
  const third = c.exchange(async () => "clerk-token");
  await settle();
  release({ status: 200, ok: true, json: async () => OK_BODY } as Response);
  assert.equal((await third).status, "ok");
  assert.equal(fetchCount, 2);
});

// ---------------------------------------------------------------------------
// Identity-review intake (spec/08 N1) — same transport discipline as the
// exchange: Bearer-only token travel, native marker, 401 refresh-once.
// ---------------------------------------------------------------------------

const REVIEW_URL = "https://app.test/api/auth/clerk/review";

function reviewDeps(script: Parameters<typeof fakeFetch>[0]) {
  const { fetchFn, calls } = fakeFetch(script);
  return {
    calls,
    deps: { fetchFn: fetchFn as (input: string, init?: RequestInit) => Promise<Response>, reviewUrl: () => REVIEW_URL },
  };
}

test("review intake: 200 returns the reference; token as Bearer, native marker, {surface} body", async () => {
  const { calls, deps } = reviewDeps([{ status: 200, body: { reference: "IR-2041-7318" } }]);
  const ref = await requestIdentityReview(async () => "clerk-token", "exchange", deps);
  assert.equal(ref, "IR-2041-7318");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, REVIEW_URL);
  assert.equal(calls[0].headers.Authorization, "Bearer clerk-token");
  assert.equal(calls[0].headers["x-aivo-client"], "native");
  assert.deepEqual(JSON.parse(calls[0].body), { surface: "exchange" });
});

test("review intake: 401 refreshes the Clerk token ONCE (skip-cache) and retries ONCE", async () => {
  const { calls, deps } = reviewDeps([{ status: 401 }, { status: 200, body: { reference: "IR-1" } }]);
  const seen: ({ forceRefresh?: boolean } | undefined)[] = [];
  const ref = await requestIdentityReview(
    async (opts) => {
      seen.push(opts);
      return opts?.forceRefresh ? "fresh" : "stale";
    },
    "exchange",
    deps,
  );
  assert.equal(ref, "IR-1");
  assert.equal(seen.length, 2);
  assert.equal(seen[1]?.forceRefresh, true);
  assert.equal(calls[1].headers.Authorization, "Bearer fresh");
});

test("review intake: every failure returns null (caller keeps the button for retry)", async () => {
  // Second 401 — the Clerk session itself is the problem; no loop.
  const a = reviewDeps([{ status: 401 }, { status: 401 }]);
  assert.equal(await requestIdentityReview(async () => "t", "exchange", a.deps), null);
  assert.equal(a.calls.length, 2);
  // Server-side refusal / outage.
  for (const status of [403, 429, 500, 502]) {
    const { deps } = reviewDeps([{ status }]);
    assert.equal(await requestIdentityReview(async () => "t", "exchange", deps), null, `status ${status}`);
  }
  // Network throw.
  const b = reviewDeps([{ throw: true }]);
  assert.equal(await requestIdentityReview(async () => "t", "exchange", b.deps), null);
  // 200 without the contract shape.
  const c = reviewDeps([{ status: 200, body: { reference: "" } }]);
  assert.equal(await requestIdentityReview(async () => "t", "exchange", c.deps), null);
  const d = reviewDeps([{ status: 200, body: {} }]);
  assert.equal(await requestIdentityReview(async () => "t", "exchange", d.deps), null);
});

test("review intake: no Clerk token (null or throwing source) → null, no request fired", async () => {
  const a = reviewDeps([]);
  assert.equal(await requestIdentityReview(async () => null, "exchange", a.deps), null);
  assert.equal(a.calls.length, 0);
  const b = reviewDeps([]);
  assert.equal(
    await requestIdentityReview(
      async () => {
        throw new Error("clerk not loaded");
      },
      "exchange",
      b.deps,
    ),
    null,
  );
  assert.equal(b.calls.length, 0);
  // A 401 whose refreshed token comes back null stops without a second call.
  const c = reviewDeps([{ status: 401 }]);
  assert.equal(
    await requestIdentityReview(async (opts) => (opts?.forceRefresh ? null : "stale"), "exchange", c.deps),
    null,
  );
  assert.equal(c.calls.length, 1);
});

test("auth.ts wires the review intake over the SAME transport (apiUrl + fetch thunk)", () => {
  const start = authSrc.indexOf("export async function requestClerkIdentityReview");
  assert.notEqual(start, -1, "requestClerkIdentityReview missing from auth.ts");
  // The function BODY only — stop at its closing brace, before the next
  // declaration's docstring (which legitimately discusses signOut semantics).
  const review = authSrc.slice(start, authSrc.indexOf("\n}\n", start));
  assert.match(review, /requestIdentityReview\(/);
  assert.match(review, /apiUrl\("\/api\/auth\/clerk\/review"\)/);
  // The Clerk session is KEPT — the intake never signs anyone out.
  assert.doesNotMatch(review, /signOut/);
});

// ---------------------------------------------------------------------------
// Deep links + provider config (ADR 0022 contract routes)
// ---------------------------------------------------------------------------

test("aivo://invite/:token routes to the invitation surface (custom scheme + universal link)", () => {
  assert.deepEqual(parseDeepLink("aivo://invite/tok-123"), { kind: "accept-invite", token: "tok-123" });
  assert.deepEqual(parseDeepLink("https://app.aivolearning.com/invite/tok-123"), {
    kind: "accept-invite",
    token: "tok-123",
  });
  assert.deepEqual(parseDeepLink("/invite/tok-123"), { kind: "accept-invite", token: "tok-123" });
  // No token → not an invite; falls through as a plain path (fail-safe).
  assert.deepEqual(parseDeepLink("aivo://invite"), {
    kind: "path",
    segments: ["invite"],
    query: {},
    fragment: null,
  });
});

test("aivo://signin parses as a path link the shell intercepts with its context intact", () => {
  const link = parseDeepLink("aivo://signin?plan=pro&method=legacy");
  assert.ok(link && link.kind === "path");
  if (link.kind !== "path") return;
  assert.deepEqual(link.segments, ["signin"]);
  assert.equal(link.query.plan, "pro");
  assert.equal(link.query.method, "legacy");
});

test("auth provider mode fails safe: typo/absent → legacy; secret keys are refused", () => {
  // Env is not set in this test runner → both fall back safe.
  assert.equal(authProviderMode(), "legacy");
  assert.equal(clerkPublishableKey(), null);
  process.env.EXPO_PUBLIC_AUTH_PROVIDER = "clurk"; // typo
  process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY = "sk_test_never-ship-a-secret";
  try {
    assert.equal(authProviderMode(), "legacy", "typos must resolve to legacy");
    assert.equal(clerkPublishableKey(), null, "an sk_ value must be refused");
    process.env.EXPO_PUBLIC_AUTH_PROVIDER = "dual";
    process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_abc";
    assert.equal(authProviderMode(), "dual");
    assert.equal(clerkPublishableKey(), "pk_test_abc");
  } finally {
    delete process.env.EXPO_PUBLIC_AUTH_PROVIDER;
    delete process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
  }
});

// ---------------------------------------------------------------------------
// auth.ts wiring (source scan — auth.ts imports RN modules, same idiom as
// contract.test.ts)
// ---------------------------------------------------------------------------

const here = path.dirname(fileURLToPath(import.meta.url));
const authSrc = readFileSync(path.join(here, "..", "auth.ts"), "utf8");
const exchangeSrc = readFileSync(path.join(here, "..", "clerkExchange.ts"), "utf8");
const appSrc = readFileSync(path.join(here, "..", "..", "App.tsx"), "utf8");

test("auth.ts and clerkExchange.ts use the SAME storage-key literals (no drift)", () => {
  for (const key of ["aivo.accessToken", "aivo.refreshToken", "aivo.user", "aivo.activeRole", "aivo.authProvider"]) {
    assert.ok(authSrc.includes(`"${key}"`) || exchangeSrc.includes(`"${key}"`), `${key} missing everywhere`);
  }
  // The provider key literal exists in BOTH files — the contract this test pins.
  assert.match(authSrc, /"aivo\.authProvider"/);
  assert.match(exchangeSrc, /"aivo\.authProvider"/);
});

test("ensureFreshToken re-exchanges for clerk sessions instead of POSTing /api/auth/refresh", () => {
  // The clerk branch exists and converges on runClerkRefresh…
  assert.match(authSrc, /sessionProvider === "clerk" \? await runClerkRefresh\(\) : await runRefresh\(\)/);
  // …which goes through the single-flight exchange client, never the legacy
  // refresh endpoint.
  const clerkRefresh = authSrc.slice(authSrc.indexOf("async function runClerkRefresh"), authSrc.indexOf("export async function refreshAccessToken"));
  assert.match(clerkRefresh, /exchangeClerkSession/);
  assert.doesNotMatch(clerkRefresh, /bff\/identity\/api\/auth\/refresh/);
  // refreshAccessToken branches the same way.
  assert.match(authSrc, /if \(sessionProvider === "clerk"\) return \(await runClerkRefresh\(\)\) === "refreshed";/);
  // restoreSession reads the provider key BEFORE ensureFreshToken decides.
  assert.match(authSrc, /getItemAsync\(AUTH_PROVIDER_KEY\)/);
});

test("the React layer injects the token source + clerk sign-out (setClerkTokenSource/setClerkSignOut)", () => {
  assert.match(authSrc, /export function setClerkTokenSource/);
  assert.match(authSrc, /export function setClerkSignOut/);
  const bridge = readFileSync(path.join(here, "..", "components", "ClerkBridge.tsx"), "utf8");
  assert.match(bridge, /setClerkTokenSource\(/);
  assert.match(bridge, /setClerkSignOut\(/);
  assert.match(bridge, /skipCache: true/); // forceRefresh → Clerk skip-cache
});

test("signOut clears the provider key and ends the Clerk session; legacy keys still cleared", () => {
  const signOutSrc = authSrc.slice(authSrc.indexOf("export async function signOut"));
  for (const key of ["TOKEN_KEY", "REFRESH_TOKEN_KEY", "USER_KEY", "ACTIVE_ROLE_KEY", "AUTH_PROVIDER_KEY"]) {
    assert.match(signOutSrc, new RegExp(`deleteItemAsync\\(${key}\\)`), `signOut must delete ${key}`);
  }
  assert.match(signOutSrc, /clerkSignOutCallback/);
});

test("clerk sessions never store a refresh token; the exchange core deletes any leftover", () => {
  assert.match(exchangeSrc, /deleteItem\(AUTH_STORAGE_KEYS\.refreshToken\)/);
  // exchangeClerkSession installs memory with refreshToken = null.
  assert.match(authSrc, /refreshToken = null; \/\/ Clerk sessions never carry one/);
});

test("learner PIN flow is untouched by the Clerk work (byte-level guard on pinLogin)", () => {
  const pin = authSrc.slice(authSrc.indexOf("export async function pinLogin"), authSrc.indexOf("export interface InvitePreview"));
  assert.match(pin, /api\/bff\/identity\/api\/auth\/pin-login/);
  assert.doesNotMatch(pin, /clerk/i);
});

test("ClerkProvider mounts gated on mode + publishable key, with the official secure token cache", () => {
  assert.match(appSrc, /clerkEnabled\(\)/);
  assert.match(appSrc, /@clerk\/expo\/token-cache/);
  assert.match(appSrc, /publishableKey=\{publishableKey\}/);
  // The secret key must never appear anywhere in the app.
  assert.doesNotMatch(appSrc, /sk_(live|test)/);
  assert.doesNotMatch(authSrc, /sk_(live|test)/);
});

// ---------------------------------------------------------------------------
// ClerkAuth screen — no useCallback may call ITSELF.
//
// showError once read `showError(error)` in its own body: unbounded recursion,
// so the RangeError escaped whichever async auth handler had called it and
// took that handler's `setBusy(false)` with it. Every Clerk error on every
// screen therefore left the CTA spinning forever with no banner — the exact
// hierarchy Mobile E2E run #90 captured for clerk-email-wrong-code on BOTH
// platforms (auth-error-code-api_response_error present, CTA "busy", no
// auth-error-banner), because the setErrorCode above it still ran.
//
// The screen imports React Native, so this is the source-scan idiom used
// above rather than a render test. It is deliberately general: any
// self-calling callback in this file is the same bug.
// ---------------------------------------------------------------------------
test("ClerkAuth: no useCallback in the screen calls itself synchronously", () => {
  const src = readFileSync(path.join(here, "..", "screens", "ClerkAuth.tsx"), "utf8");
  const decl = /const (\w+) = React\.useCallback\(/g;
  const offenders: string[] = [];
  for (let m = decl.exec(src); m !== null; m = decl.exec(src)) {
    const name = m[1]!;
    // Paren-match the useCallback CALL, not the first `{` after it: several
    // of these have brace-less arrow bodies (`() => signUp.status === ...`),
    // and a brace scan walks straight past them into the next declaration.
    const open = m.index + m[0].length - 1;
    let depth = 0;
    let close = -1;
    for (let j = open; j < src.length; j += 1) {
      if (src[j] === "(") depth += 1;
      else if (src[j] === ")") {
        depth -= 1;
        if (depth === 0) {
          close = j;
          break;
        }
      }
    }
    assert.notEqual(close, -1, `unbalanced useCallback for ${name}`);
    const body = src.slice(open, close + 1);
    // Scheduling yourself is fine — the exchange's `run` re-arms itself
    // through setTimeout for its bounded backoff, which has a base case.
    // Calling yourself outright has none, so it is always unbounded.
    const selfCall = new RegExp(`(?<![.\\w])${name}\\s*\\(`);
    const synchronous = body
      .split("\n")
      .some((line) => selfCall.test(line) && !/set(Timeout|Interval)\(/.test(line));
    if (synchronous) offenders.push(name);
  }
  assert.deepEqual(offenders, [], `self-calling callback(s): ${offenders.join(", ")}`);
  // Sanity: the scan actually walked the file (guards against a silent no-op).
  assert.ok(/const showError = React\.useCallback\(/.test(src));
});

test("ClerkAuth: showError sets BOTH the diagnostic code and the banner text", () => {
  const src = readFileSync(path.join(here, "..", "screens", "ClerkAuth.tsx"), "utf8");
  const body = src.slice(src.indexOf("const showError = React.useCallback("));
  const decl = body.slice(0, body.indexOf("// ── Social"));
  assert.match(decl, /setErrorCode\(/, "the machine code feeds the diagnostic node");
  assert.match(decl, /setError\(errorMessage\(/, "the banner gets the enumeration-safe copy");
});

// ---------------------------------------------------------------------------
// familyDevice keeps an in-memory mirror, like auth.ts does for the token.
//
// SecureStore is not guaranteed. auth.ts survives a refusing keychain because
// every write is `try { setItemAsync } catch { /* keep in memory */ }` with a
// module-level mirror; familyDevice was the one module without one, and it is
// the one that costs a child their profile picker when a write fails. Mobile
// E2E showed iOS reporting auth-learner-empty-none on every run — not even the
// REASON survived — while the adult sign-in in the same flow worked throughout,
// because its token was in memory.
//
// Source-scan, not behavioural: the module imports expo-secure-store, so it
// cannot be imported here (same reason the auth.ts checks above are scans).
// The behavioural proof is an iOS run where the picker is no longer empty.
// ---------------------------------------------------------------------------
test("familyDevice mirrors the family in memory and falls back to it", () => {
  const src = readFileSync(path.join(here, "..", "familyDevice.ts"), "utf8");

  // The mirror exists and is module-level, not per-call.
  assert.match(src, /^let memoryFamily: DeviceFamily \| null = null;$/m);
  assert.match(src, /^let memoryOutcome: FamilyMemoryOutcome = "none";$/m);

  // Memory is written BEFORE the durable write, so a throw cannot lose it.
  const remember = src.slice(src.indexOf("export async function rememberDeviceFamily"));
  const body = remember.slice(0, remember.indexOf("\n}\n"));
  const memAt = body.indexOf("memoryFamily = family");
  const storeAt = body.indexOf("SecureStore.setItemAsync(FAMILY_KEY");
  assert.ok(memAt !== -1 && storeAt !== -1, "both writes present");
  assert.ok(memAt < storeAt, "the mirror is set before the keychain write is attempted");
  assert.match(body, /try \{\s*await SecureStore\.setItemAsync\(FAMILY_KEY/, "durable write is best-effort");

  // Both readers fall back to the mirror rather than returning empty.
  const load = src.slice(src.indexOf("export async function loadDeviceFamily("));
  assert.match(load.slice(0, load.indexOf("\n}\n")), /return memoryFamily;/);
  const outcome = src.slice(src.indexOf("export async function loadDeviceFamilyOutcome("));
  assert.match(outcome.slice(0, outcome.indexOf("\n}\n")), /return memoryOutcome;/);

  // Clearing forgets the mirror too — otherwise "not my family" would not.
  const clear = src.slice(src.indexOf("export async function clearDeviceFamily("));
  const clearBody = clear.slice(0, clear.indexOf("\n}\n"));
  assert.match(clearBody, /memoryFamily = null;/);
  assert.match(clearBody, /memoryOutcome = "none";/);
});


test("migration defers all session persistence until the provider confirms the required password", async () => {
  const required = { ...OK_BODY, onboarding: { ...OK_BODY.onboarding, requiredActions: ["set_migrated_password"] } };
  const { client: c, calls, store } = client([{ status: 200, body: required }, { status: 200, body: OK_BODY }]);
  assert.deepEqual(await c.exchange(async () => "proof", { intent: "sign_in" }), { status: "password-required" });
  assert.equal(store.map.size, 0);
  assert.equal((await c.exchange(async () => "fresh", { intent: "sign_in" })).status, "ok");
  assert.equal(JSON.parse(calls[0].body).intent, "sign_in");
  assert.equal(calls[1].headers.Authorization, "Bearer fresh");
});

test("intentional family creation forwards its intent, and a missing privileged factor never installs a session", async () => {
  const { client: c, calls, store } = client([{ status: 403, body: { error: "mfa_required" } }]);
  assert.deepEqual(await c.exchange(async () => "proof", { intent: "family_signup" }), { status: "terminal", reason: "mfa_required" });
  assert.deepEqual(JSON.parse(calls[0].body), { intent: "family_signup" });
  assert.equal(store.map.size, 0);
});
