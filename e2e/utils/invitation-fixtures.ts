import { test as base, type Page, type Request, type Response, type TestInfo } from "@playwright/test";
import {
  CONTROLLER_TIMEOUT_MS,
  leaseInvitation,
  redactTokens,
  safeApiPathname,
  type InvitationKind,
  type LeasedInvitation,
} from "./invitation-lease";

type InvitationFixtures = {
  identityInvite: LeasedInvitation;
  collaborationInvite: LeasedInvitation;
  redactedPage: Page;
};
type RedactedPage = Page & { registerRedactionToken(token: string): void };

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

async function closeInvitePage(page: Page) {
  // Playwright's automatic failure snapshot can include token-bearing link URLs.
  if (!page.isClosed()) await page.close();
}

async function withLeasedInvitation(
  kind: InvitationKind,
  redactedPage: Page,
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
  (redactedPage as RedactedPage).registerRedactionToken(lease.token());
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

export const test = base.extend<InvitationFixtures>({
  identityInvite: async ({ redactedPage }, use, testInfo) => {
    await withLeasedInvitation("identity", redactedPage, testInfo, use);
  },
  collaborationInvite: async ({ redactedPage }, use, testInfo) => {
    await withLeasedInvitation("collaboration", redactedPage, testInfo, use);
  },
  redactedPage: async ({ page }, use, testInfo) => {
    const tokens: string[] = [];
    (page as RedactedPage).registerRedactionToken = (token: string) => {
      if (!tokens.includes(token)) tokens.push(token);
    };
    const originalGoto = page.goto.bind(page);
    page.goto = async (url, options) => {
      const result = await originalGoto(url, options);
      const body = await page.locator("body").innerText().catch(() => "");
      if (body) {
        await testInfo.attach("page-diagnostics", {
          body: redactTokens(body, tokens),
          contentType: "text/plain",
        });
      }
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
    // Token-safe network summary: `<status> <method> <api pathname>` per API
    // response, in completion order. Tracing is off for these journeys (it
    // would record token-bearing URLs and bodies verbatim), so this is the
    // only record of WHICH request answered 4xx/5xx — a bare "Failed to load
    // resource: 500" console line cannot say (Deploy — Staging #928).
    const network: string[] = [];
    const onResponse = (response: Response) => {
      const pathname = safeApiPathname(response.url(), tokens);
      if (pathname) network.push(`${response.status()} ${response.request().method()} ${pathname}`);
    };
    const onRequestFailed = (request: Request) => {
      const pathname = safeApiPathname(request.url(), tokens);
      if (pathname) network.push(`ERR ${request.method()} ${pathname} (${request.failure()?.errorText ?? "request failed"})`);
    };
    page.on("response", onResponse);
    page.on("requestfailed", onRequestFailed);
    try {
      await use(page);
    } finally {
      page.off("response", onResponse);
      page.off("requestfailed", onRequestFailed);
      if (network.length) {
        await testInfo.attach("network-summary", {
          body: redactTokens(network.join("\n"), tokens),
          contentType: "text/plain",
        });
      }
    }
  },
});

export { expect } from "@playwright/test";
