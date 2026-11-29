import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import type { Page, TestInfo } from "@playwright/test";
import { withInvitationDiagnostics } from "./invitation-fixtures.ts";

function diagnosticsHarness(status: TestInfo["status"]) {
  let screen = "initial screen";
  let closed = false;
  const attachments: { name: string; body: string }[] = [];
  const events = new EventEmitter();
  const page = Object.assign(events, {
    goto: async () => null,
    isClosed: () => closed,
    locator: () => ({
      innerText: async () => {
        assert.equal(closed, false);
        return screen;
      },
    }),
  }) as unknown as Page & {
    registerRedactionToken(token: string): void;
    finishInvitationDiagnostics(): Promise<void>;
  };
  const testInfo = {
    status,
    attach: async (name: string, { body }: { body: string }) => {
      attachments.push({ name, body });
    },
  } as unknown as TestInfo;
  return {
    page,
    testInfo,
    capture: (name: string) => attachments.filter((entry) => entry.name === name).map((entry) => entry.body),
    setScreen: (value: string) => { screen = value; },
    closePage: () => { closed = true; },
    respond: (statusCode: number, path: string, json: () => Promise<unknown>, contentType = "application/json") => {
      events.emit("response", {
        url: () => `https://staging.example${path}`,
        status: () => statusCode,
        request: () => ({ method: () => "POST" }),
        headers: () => ({ "content-type": contentType }),
        json,
      });
    },
  };
}

test("prints every redacted non-2xx API response and typed code within the list reporter limit", async () => {
  const fixture = diagnosticsHarness("failed");
  const syntheticToken = "synthetic-invitation-token-123456789";
  let reads = 0;
  const body = (value: unknown) => async () => {
    reads += 1;
    return value;
  };
  await withInvitationDiagnostics(fixture.page, async () => {
    fixture.page.registerRedactionToken(syntheticToken);
    fixture.respond(200, "/api/success", body({ code: "IGNORED_SUCCESS" }));
    fixture.respond(403, `/api/invitation/${syntheticToken}?token=${syntheticToken}`, body({
      code: "policy.denied_email_unverified",
      error: { code: "IGNORED_NESTED", message: "IGNORED_MESSAGE" },
    }));
    fixture.respond(404, "/api/bff/identity/api/auth/invite/unknown", body({ code: 123, error: { code: "NOT_IDENTITY_INVITE" } }));
    fixture.respond(502, "/api/bff/family/api/access/invitations/resolve", body({ error: "IGNORED_TEXT" }));
    fixture.respond(307, "/api/redirect", body({ code: "IGNORED_NON_JSON" }), "text/html");
    fixture.respond(401, "/api/registered-code", body({ code: syntheticToken }), "application/problem+json; charset=utf-8");
    fixture.respond(503, "/api/bff/family/api/family/adult-journeys/invitations/resolve", body({ code: "SERVICE_UNREACHABLE" }));
  }, fixture.testInfo);

  const attachments = fixture.capture("failing-requests");
  assert.ok(attachments.length > 1);
  assert.ok(attachments.every((body) => body.length <= 300));
  assert.deepEqual(attachments.flatMap((body) => body.split("\n")), [
    "403 POST /api/invitation/[REDACTED] code=policy.denied_email_unverified",
    "404 POST /api/bff/identity/api/auth/invite/unknown code=NOT_IDENTITY_INVITE",
    "502 POST /api/bff/family/api/access/invitations/resolve code=none",
    "307 POST /api/redirect code=none",
    "401 POST /api/registered-code code=[REDACTED]",
    "503 POST /api/bff/family/api/family/adult-journeys/invitations/resolve code=SERVICE_UNREACHABLE",
  ]);
  assert.equal(reads, 5);
  const [summary] = fixture.capture("network-summary");
  assert.match(summary, /^200 POST \/api\/success\n/);
  assert.ok(!summary.includes(syntheticToken));
});

test("captures the failed screen before closing a leased page and attaches it only once", async () => {
  const fixture = diagnosticsHarness("failed");
  const syntheticToken = "synthetic-failure-screen-token";
  await withInvitationDiagnostics(fixture.page, async (page) => {
    fixture.page.registerRedactionToken(syntheticToken);
    await page.goto("/accept-invite");
    fixture.setScreen(`final screen ${syntheticToken}`);
    await fixture.page.finishInvitationDiagnostics();
    fixture.closePage();
  }, fixture.testInfo);

  assert.deepEqual(fixture.capture("page-diagnostics"), ["initial screen", "final screen [REDACTED]"]);
});

test("keeps navigation diagnostics without a final snapshot when the test passes", async () => {
  const fixture = diagnosticsHarness("passed");
  await withInvitationDiagnostics(fixture.page, async (page) => {
    await page.goto("/accept-invite");
    fixture.setScreen("completed screen");
  }, fixture.testInfo);

  assert.deepEqual(fixture.capture("page-diagnostics"), ["initial screen"]);
});
