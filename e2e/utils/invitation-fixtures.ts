import { test as base, type Page, type Request, type Response, type TestInfo } from "@playwright/test";
import { setTimeout as delay } from "node:timers/promises";
import {
  CONTROLLER_TIMEOUT_MS,
  leaseInvitation,
  redactTokens,
  safeApiPathname,
  type InvitationKind,
  type LeasedInvitation,
} from "./invitation-lease.ts";

type InvitationFixtures = {
  identityInvite: LeasedInvitation;
  collaborationInvite: LeasedInvitation;
  redactedPage: Page;
};
type RedactedPage = Page & {
  registerRedactionToken(token: string): void;
  finishInvitationDiagnostics(): Promise<void>;
};

/**
 * One invitation test = controller renew (setup) + the browser journey +
 * controller cleanup (teardown), all inside ONE Playwright test slot. The
 * config's 60 s default was sized for the journey alone; the controller's
 * bounded rate-limit recovery (CONTROLLER_TIMEOUT_MS, applied twice) plus a
 * journey budget is what this slot has to hold. Raised per test from the
 * fixture — the global timeout is unchanged for every other journey.
 */
const JOURNEY_BUDGET_MS = 60_000;
export const INVITATION_TEST_TIMEOUT_MS = 2 * CONTROLLER_TIMEOUT_MS + JOURNEY_BUDGET_MS;
const PREREQUISITES = ["E2E_BASE_URL", "JOURNEY_FIXTURE_MANIFEST", "FIXTURE_AUTH_TOKEN", "E2E_STAGING_PARENT_EMAIL", "E2E_STAGING_PARENT_PASSWORD"];
const runId = () => process.env.GITHUB_RUN_ID ?? `local-${process.pid}`;
const consumer = (title: string) => title.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 70) || "invitation";

function allowFixtureControllerRetryBudget(testInfo: TestInfo) {
  if (testInfo.timeout > 0 && testInfo.timeout < INVITATION_TEST_TIMEOUT_MS) {
    testInfo.setTimeout(INVITATION_TEST_TIMEOUT_MS);
  }
}

async function closeInvitePage(page: RedactedPage) {
  try {
    // The leased fixture tears down first, while the page is still open.
    await page.finishInvitationDiagnostics();
  } finally {
    // Playwright's automatic failure snapshot can include token-bearing link URLs.
    if (!page.isClosed()) await page.close();
  }
}

async function withLeasedInvitation(
  kind: InvitationKind,
  page: Page,
  testInfo: TestInfo,
  use: (lease: LeasedInvitation) => Promise<void>,
) {
  const missing = PREREQUISITES.filter((name) => !process.env[name]);
  if (missing.length && process.env.E2E_REQUIRE_STAGING_CREDS !== "1") {
    testInfo.skip(true, `missing staging prerequisites: ${missing.join(", ")}`);
  }
  allowFixtureControllerRetryBudget(testInfo);
  const lease = await leaseInvitation(kind, {
    consumer: consumer(testInfo.title),
    attempt: testInfo.retry,
    runId: runId(),
    // The controller's own output (request ledger, [http-retry] lines, lease
    // verdicts — templates and counts, never values) is the only record of
    // WHY a renew or cleanup was slow; tracing is off for these journeys.
    diagnostics: (name, body) => testInfo.attach(name, { body, contentType: "text/plain" }),
  });
  const redactedPage = page as RedactedPage;
  redactedPage.registerRedactionToken(lease.token());
  try {
    await use(lease);
  } finally {
    try {
      await closeInvitePage(redactedPage);
    } finally {
      await lease.release();
    }
  }
}

// The Playwright list reporter prints at most 300 characters per text attachment.
const LIST_REPORTER_ATTACHMENT_LIMIT = 300;
const DIAGNOSTIC_TIMEOUT_MS = 1_000;

type FailedResponse = { summary: string; code: string };

function printableErrorCode(body: unknown): string {
  const envelope = body as { code?: unknown; error?: { code?: unknown } } | null;
  return [envelope?.code, envelope?.error?.code].find(
    (code): code is string => typeof code === "string" && /^[a-zA-Z0-9_.-]{1,80}$/.test(code),
  ) ?? "none";
}

function failingRequestAttachments(failures: FailedResponse[], tokens: readonly string[]): string[] {
  const attachments: string[] = [];
  let chunk = "";
  for (const failure of failures) {
    const summary = redactTokens(failure.summary, tokens);
    const suffix = redactTokens(` code=${failure.code}`, tokens);
    const summaryLimit = LIST_REPORTER_ATTACHMENT_LIMIT - suffix.length;
    const line = (summary.length <= summaryLimit ? summary : `${summary.slice(0, summaryLimit - 3)}...`) + suffix;
    if (chunk && chunk.length + line.length + 1 > LIST_REPORTER_ATTACHMENT_LIMIT) {
      attachments.push(chunk);
      chunk = "";
    }
    chunk = chunk ? `${chunk}\n${line}` : line;
  }
  if (chunk) attachments.push(chunk);
  return attachments;
}

export async function withInvitationDiagnostics(page: Page, use: (page: Page) => Promise<void>, testInfo: TestInfo) {
  const tokens: string[] = [];
  const redactedPage = page as RedactedPage;
  redactedPage.registerRedactionToken = (token) => {
    if (!tokens.includes(token)) tokens.push(token);
  };
  const attachPageText = async (timeout?: number) => {
    const body = await page.locator("body").innerText({ timeout }).catch(() => "");
    if (body) {
      await testInfo.attach("page-diagnostics", {
        body: redactTokens(body, tokens),
        contentType: "text/plain",
      });
    }
  };
  const originalGoto = page.goto.bind(page);
  page.goto = async (url, options) => {
    const result = await originalGoto(url, options);
    await attachPageText();
    return result;
  };
  page.on("console", (message) => {
    const text = redactTokens(message.text(), tokens);
    void testInfo.attach("console", { body: text, contentType: "text/plain" });
  });
  page.on("pageerror", (error) => {
    void testInfo.attach("page-error", {
      body: redactTokens(error.message, tokens),
      contentType: "text/plain",
    });
  });
  // Tracing would record token-bearing URLs and bodies verbatim. Keep the
  // redacted API summary plus a compact list of typed errors for the CI log.
  const network: string[] = [];
  const failures: FailedResponse[] = [];
  const pendingCodes: Promise<void>[] = [];
  const onResponse = (response: Response) => {
    const pathname = safeApiPathname(response.url(), tokens);
    if (!pathname) return;
    const status = response.status();
    const summary = `${status} ${response.request().method()} ${pathname}`;
    network.push(summary);
    if (status >= 200 && status < 300) return;

    const failure = { summary, code: "none" };
    failures.push(failure);
    const mediaType = response.headers()["content-type"]?.split(";", 1)[0]?.trim().toLowerCase();
    if (mediaType === "application/json" || mediaType?.endsWith("+json")) {
      const readCode = response.json()
        .then((body: unknown) => { failure.code = printableErrorCode(body); })
        .catch(() => {});
      pendingCodes.push(readCode);
    }
  };
  const onRequestFailed = (request: Request) => {
    const pathname = safeApiPathname(request.url(), tokens);
    if (pathname) network.push(`ERR ${request.method()} ${pathname} (${request.failure()?.errorText ?? "request failed"})`);
  };
  page.on("response", onResponse);
  page.on("requestfailed", onRequestFailed);

  let finished = false;
  redactedPage.finishInvitationDiagnostics = async () => {
    if (finished) return;
    finished = true;
    page.off("response", onResponse);
    page.off("requestfailed", onRequestFailed);
    if ((testInfo.status === "failed" || testInfo.status === "timedOut") && !page.isClosed()) {
      await attachPageText(DIAGNOSTIC_TIMEOUT_MS);
    }
    if (network.length) {
      await testInfo.attach("network-summary", {
        body: redactTokens(network.join("\n"), tokens),
        contentType: "text/plain",
      });
    }
    if (pendingCodes.length) {
      const timeout = new AbortController();
      try {
        await Promise.race([
          Promise.all(pendingCodes),
          delay(DIAGNOSTIC_TIMEOUT_MS, undefined, { signal: timeout.signal }),
        ]);
      } finally {
        timeout.abort();
      }
    }
    for (const body of failingRequestAttachments(failures, tokens)) {
      await testInfo.attach("failing-requests", { body, contentType: "text/plain" });
    }
  };
  try {
    await use(page);
  } finally {
    await redactedPage.finishInvitationDiagnostics();
  }
}

export const test = base.extend<InvitationFixtures>({
  identityInvite: async ({ redactedPage }, use, testInfo) => {
    await withLeasedInvitation("identity", redactedPage, testInfo, use);
  },
  collaborationInvite: async ({ redactedPage }, use, testInfo) => {
    await withLeasedInvitation("collaboration", redactedPage, testInfo, use);
  },
  redactedPage: ({ page }, use, testInfo) => withInvitationDiagnostics(page, use, testInfo),
});

export { expect } from "@playwright/test";
