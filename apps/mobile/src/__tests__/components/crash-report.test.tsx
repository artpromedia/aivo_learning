import * as React from "react";
import { Text } from "react-native";
import { render } from "@testing-library/react-native";

/**
 * First-party crash reporter — the client half of the /api/client-errors
 * pipeline. Pins the four properties the design leans on:
 *
 *   1. ANONYMITY: the POST never carries an Authorization header, even when
 *      the app's auth-header provider is installed — the report must not be
 *      linkable to a user (store declaration: crash data NOT linked to
 *      identity).
 *   2. PII scrubbing happens ON DEVICE (shared sanitizer), before send.
 *   3. Repeats coalesce: the same error in the same minute is one report; the
 *      suppressed repeats surface as `count` on the next send.
 *   4. The ErrorBoundary reports its catch with its scope, so a screen-scoped
 *      failure is attributed to the screen it broke.
 */

const sent: Array<{ url: string; headers: Record<string, string>; body: import("@/lib/client-errors").ClientErrorReport }> = [];
let fetchImpl: (url: string, init: RequestInit) => Promise<{ ok: boolean; status: number }>;

beforeAll(() => {
  global.fetch = jest.fn((url: string, init: RequestInit) => fetchImpl(url, init)) as unknown as typeof fetch;
});

// eslint-disable-next-line @typescript-eslint/no-var-requires
const base = require("@/lib/api/wire/base");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const crash = require("@mobile/crashReport");

beforeEach(() => {
  sent.length = 0;
  fetchImpl = async (url, init) => {
    sent.push({
      url,
      headers: (init.headers ?? {}) as Record<string, string>,
      body: JSON.parse(String(init.body)),
    });
    return { ok: true, status: 200 };
  };
  crash._resetCrashReporter();
  // A signed-in session's Bearer provider is ACTIVE — the reporter must ignore it.
  base.setAuthHeaderProvider(() => ({ Authorization: "Bearer secret-token" }));
  jest.clearAllMocks();
});

afterEach(() => {
  base.setAuthHeaderProvider(() => ({}));
});

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve, 0));

test("reports are anonymous: no Authorization header, ever", async () => {
  crash.reportError(new Error("boom at testparent@aivolearning.com"), { scope: "home" });
  await flushMicrotasks();
  expect(sent).toHaveLength(1);
  expect(sent[0].url).toContain("/api/client-errors");
  expect(Object.keys(sent[0].headers).map((k) => k.toLowerCase())).not.toContain("authorization");
  // PII scrubbed on device, before the network ever sees it.
  expect(JSON.stringify(sent[0].body)).not.toContain("testparent@aivolearning.com");
  expect(sent[0].body.message).toContain("[email]");
});

test("identical errors within the window coalesce into a count", async () => {
  const boom = () => crash.reportError(new Error("same failure"), { scope: "home" });
  boom();
  boom();
  boom();
  await flushMicrotasks();
  expect(sent).toHaveLength(1); // two repeats suppressed
  // After the dedupe window, the next occurrence carries the suppressed count.
  const realNow = Date.now;
  try {
    const later = realNow() + 61_000;
    Date.now = () => later;
    boom();
    await flushMicrotasks();
  } finally {
    Date.now = realNow;
  }
  expect(sent).toHaveLength(2);
  expect(sent[1].body.count).toBe(3); // 1 + the 2 suppressed repeats
});

test("a 429 keeps the report for a later retry instead of discarding it", async () => {
  let calls = 0;
  fetchImpl = async (url, init) => {
    calls += 1;
    if (calls === 1) return { ok: false, status: 429 };
    sent.push({ url, headers: (init.headers ?? {}) as Record<string, string>, body: JSON.parse(String(init.body)) });
    return { ok: true, status: 200 };
  };
  crash.reportError(new Error("rate limited once"), { scope: "home" });
  await flushMicrotasks();
  expect(sent).toHaveLength(0); // first attempt hit 429 — retained, not lost
  crash.reportError(new Error("second error"), { scope: "billing" });
  await flushMicrotasks();
  // Retry preserved order: the 429'd report first, then the new one.
  expect(sent.map((s) => s.body.message)).toEqual(["rate limited once", "second error"]);
});

test("reports persisted by a dying session are restored and delivered on the next launch", async () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const FS = require("expo-file-system/legacy");
  FS.__store.clear();

  // Session 1 crashes fatally while offline: the fetch never completes, but
  // the queue is mirrored to disk.
  fetchImpl = async () => {
    throw new Error("process died");
  };
  crash.reportError(new Error("fatal on launch"), { scope: "global", fatal: true });
  await flushMicrotasks();
  expect(sent).toHaveLength(0);
  expect(FS.__store.size).toBe(1);

  // Session 2 (fresh module state): restore + deliver.
  crash._resetCrashReporter();
  fetchImpl = async (url, init) => {
    sent.push({ url, headers: (init.headers ?? {}) as Record<string, string>, body: JSON.parse(String(init.body)) });
    return { ok: true, status: 200 };
  };
  await crash.restorePersistedReports();
  await flushMicrotasks();
  expect(sent).toHaveLength(1);
  expect(sent[0].body.message).toContain("fatal on launch");
  expect(sent[0].body.fatal).toBe(true);
  // Delivered → the persisted file is gone; a third launch restores nothing.
  expect(FS.__store.size).toBe(0);
});

test("offline reports queue and flush on the next attempt", async () => {
  fetchImpl = async () => {
    throw new Error("offline");
  };
  crash.reportError(new Error("first while offline"), { scope: "settings" });
  await flushMicrotasks();
  expect(sent).toHaveLength(0);

  // Back online: the next report flushes the queued one too.
  fetchImpl = async (url, init) => {
    sent.push({ url, headers: (init.headers ?? {}) as Record<string, string>, body: JSON.parse(String(init.body)) });
    return { ok: true, status: 200 };
  };
  crash.reportError(new Error("second while online"), { scope: "billing" });
  await flushMicrotasks();
  expect(sent.map((s) => s.body.message)).toEqual(["first while offline", "second while online"]);
});

test("the ErrorBoundary reports its catch with its scope and screen context", async () => {
  crash.noteScreenContext("home", "parent");
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { ErrorBoundary } = require("@mobile/components/ErrorBoundary");
  const Bomb = () => {
    throw new Error("render exploded");
  };
  // React logs the caught error loudly — silence just for this render.
  const quiet = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    render(
      <ErrorBoundary scope="quizzes">
        <Bomb />
        <Text>never</Text>
      </ErrorBoundary>,
    );
  } finally {
    quiet.mockRestore();
  }
  await flushMicrotasks();
  expect(sent).toHaveLength(1);
  expect(sent[0].body.scope).toBe("quizzes");
  expect(sent[0].body.screen).toBe("home");
  expect(sent[0].body.role).toBe("parent");
  expect(sent[0].body.message).toContain("render exploded");
  expect(sent[0].body.stack).toContain("componentStack");
});
