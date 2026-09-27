import { test as base, type Page, type Request, type Response } from "@playwright/test";
import {
  leaseInvitation,
  redactTokens,
  safeApiPathname,
  type LeasedInvitation,
} from "./invitation-lease";

type InvitationFixtures = {
  identityInvite: LeasedInvitation;
  collaborationInvite: LeasedInvitation;
  redactedPage: Page;
};
type RedactedPage = Page & { registerRedactionToken(token: string): void };

const runId = () => process.env.GITHUB_RUN_ID ?? `local-${process.pid}`;
const consumer = (title: string) => title.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 70) || "invitation";

export const test = base.extend<InvitationFixtures>({
  identityInvite: async ({ redactedPage }, use, testInfo) => {
    const missing = ["E2E_BASE_URL", "JOURNEY_FIXTURE_MANIFEST", "FIXTURE_AUTH_TOKEN", "E2E_STAGING_PARENT_EMAIL", "E2E_STAGING_PARENT_PASSWORD"]
      .filter((name) => !process.env[name]);
    if (missing.length && process.env.E2E_REQUIRE_STAGING_CREDS !== "1") {
      testInfo.skip(true, `missing staging prerequisites: ${missing.join(", ")}`);
    }
    const lease = await leaseInvitation("identity", {
      consumer: consumer(testInfo.title),
      attempt: testInfo.retry,
      runId: runId(),
    });
    (redactedPage as RedactedPage).registerRedactionToken(lease.token());
    try {
      await use(lease);
    } finally {
      await lease.release();
    }
  },
  collaborationInvite: async ({ redactedPage }, use, testInfo) => {
    const missing = ["E2E_BASE_URL", "JOURNEY_FIXTURE_MANIFEST", "FIXTURE_AUTH_TOKEN", "E2E_STAGING_PARENT_EMAIL", "E2E_STAGING_PARENT_PASSWORD"]
      .filter((name) => !process.env[name]);
    if (missing.length && process.env.E2E_REQUIRE_STAGING_CREDS !== "1") {
      testInfo.skip(true, `missing staging prerequisites: ${missing.join(", ")}`);
    }
    const lease = await leaseInvitation("collaboration", {
      consumer: consumer(testInfo.title),
      attempt: testInfo.retry,
      runId: runId(),
    });
    (redactedPage as RedactedPage).registerRedactionToken(lease.token());
    try {
      await use(lease);
    } finally {
      await lease.release();
    }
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
