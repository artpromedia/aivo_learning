import { createHmac, randomUUID } from "node:crypto";
import { test, expect, type Locator, type Page, type Response } from "@playwright/test";
import { mintPlaneSession, PLANE_SESSION_COOKIE } from "../utils/plane-session";
import { mintTenantCookie } from "../utils/session";
import { startPublicEnquiryStack, type PublicEnquiryStack } from "../utils/public-enquiry-stack";

type Enquiry = {
  kind: "discovery" | "partner";
  name: string;
  email: string;
  organization: string;
  role: string;
  message: string;
  idempotencyKey: string;
};
type Receipt = { reference: string; duplicate: boolean; status: string; appointment: null };
type Envelope = { status: string; data: Receipt; error?: { code: string; details: { reference: string } } };
type Lead = { id: string; reference: string; type: string; email: string; handoffStatus: string };

let stack: PublicEnquiryStack;
test.beforeAll(async () => {
  test.setTimeout(600_000);
  stack = await startPublicEnquiryStack();
});
test.afterAll(async () => { if (stack) await stack.stop(); });
test.afterEach(async ({}, info) => {
  if (stack && info.status !== info.expectedStatus) {
    await info.attach("public-enquiry-stack.log", { body: stack.logs(), contentType: "text/plain" });
  }
});

async function fillEnquiry(page: Page, kind: Enquiry["kind"], email: string) {
  await page.goto(`${stack.webUrl}${kind === "discovery" ? "/institutions/discovery" : "/partners/enquiry"}`);
  const form = page.getByTestId("intake-form");
  await form.locator("#intake-name").fill(`Browser ${kind} Journey`);
  await form.locator("#intake-email").fill(email);
  await form.locator("#intake-organization").fill("Synthetic Browser District");
  await form.locator("#intake-role").selectOption(kind === "discovery" ? "district" : "foundation");
  await form.locator("#intake-message").fill("Synthetic enquiry: please do not contact.");
  return form;
}

// The public pages show the visitor what will be sent before anything leaves
// the browser: the form's submit opens a review of the draft, and the review's
// primary action sends it. Nothing is posted until that second action.
async function sendEnquiry(page: Page, form: Locator) {
  await form.locator('button[type="submit"]').click();
  const review = page.locator('[role="region"][aria-labelledby="review-title"]');
  await expect(review).toBeVisible();
  await expect(review).toContainText("Synthetic Browser District");
  await review.locator("button").first().click();
}

test("public enquiry reaches one canonical platform lead and one signed CRM delivery, including a lost-response retry", async ({ browser, page, request }) => {
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": "203.0.113.121" });
  const submitted: Array<{ enquiry: Enquiry; receipt: Receipt }> = [];
  for (const kind of ["discovery", "partner"] as const) {
    const email = `browser-${randomUUID()}@example.test`;
    const form = await fillEnquiry(page, kind, email);
    const endpoint = `${stack.webUrl}/api/marketing/enquiry`;
    let lostReceipt: Receipt | undefined;
    if (kind === "partner") {
      // The real BFF commits the enquiry; only the reply to the browser is lost.
      await page.route(endpoint, async (route) => {
        const landed = await route.fetch();
        expect(landed.status()).toBe(200);
        lostReceipt = ((await landed.json()) as Envelope).data;
        await route.abort("failed");
      });
    }
    const sent = page.waitForRequest((r) => r.url() === endpoint && r.method() === "POST");
    const response = kind === "discovery" ? page.waitForResponse(endpoint) : undefined;
    await sendEnquiry(page, form);
    const enquiry = (await sent).postDataJSON() as Enquiry;
    let received: Response;
    if (kind === "partner") {
      await expect(page.getByTestId("intake-retry")).toBeVisible();
      await expect(form.locator("#intake-email")).toHaveValue(email);
      await expect(page.getByTestId("intake-received")).toHaveCount(0);
      await page.unroute(endpoint);
      const retriedRequest = page.waitForRequest(endpoint);
      const retriedResponse = page.waitForResponse(endpoint);
      await page.getByTestId("intake-retry").click();
      expect((await retriedRequest).postDataJSON()).toEqual(enquiry);
      received = await retriedResponse;
    } else {
      if (!response) throw new Error("The discovery response was not awaited");
      received = await response;
    }
    expect(received.status()).toBe(200);
    const receipt = ((await received.json()) as Envelope).data;
    expect(receipt).toMatchObject({ status: "received", appointment: null, duplicate: kind === "partner" });
    expect(receipt.reference).toMatch(/^AIVO-[0-9A-F]{8}$/);
    if (lostReceipt) expect(receipt.reference).toBe(lostReceipt.reference);
    await expect(page.getByTestId("intake-received")).toHaveAttribute("data-duplicate", String(receipt.duplicate));
    await expect(page.getByTestId("intake-reference")).toContainText(receipt.reference);
    submitted.push({ enquiry, receipt });
  }

  const drain = async () => {
    const response = await request.post(`${stack.adminUrl}/internal/jobs/admin.outbox-drain/run-now`, {
      headers: { "x-aivo-internal-secret": stack.internalSecret },
      data: {},
    });
    expect(response.status()).toBe(200);
    const result = await response.json() as { ok: boolean; ran: boolean; reason: string | null; outcome: { status: string } | null };
    expect(result.ok).toBe(true);
    if (!result.ran) expect(result.reason).toBe("not-leader");
    else expect(result.outcome?.status).toBe("ok");
    return result.ran;
  };
  await expect.poll(drain, { timeout: 60_000 }).toBe(true);

  const operator = await browser.newContext();
  try {
    await operator.addCookies([{
      name: PLANE_SESSION_COOKIE, value: mintPlaneSession("PLATFORM_ADMIN", await stack.signInOperator("PLATFORM_ADMIN")), url: stack.platformUrl,
      httpOnly: true, sameSite: "Strict",
    }]);
    const queue = await operator.newPage();
    await queue.goto(`${stack.platformUrl}/platform/leads`);
    await expect(queue.getByTestId("leads-inbox")).toHaveAttribute("data-list-state", "ready");
    for (const { enquiry, receipt } of submitted) {
      const row = queue.getByTestId("lead-row").filter({ has: queue.getByTestId("lead-reference").filter({ hasText: receipt.reference }) });
      await expect(row).toHaveCount(1);
      await expect(row.getByTestId("lead-name")).toHaveText(enquiry.name);
      await expect(row).toHaveAttribute("data-handoff", "delivered");
      const response = await operator.request.get(`${stack.platformUrl}/api/bff/admin/api/admin-svc/leads?reference=${receipt.reference}`);
      expect(response.status()).toBe(200);
      const canonical = await response.json() as { total: number; leads: Lead[] };
      expect(canonical.total).toBe(1);
      expect(canonical.leads).toHaveLength(1);
      const lead = canonical.leads[0];
      expect(lead).toMatchObject({ reference: receipt.reference, type: enquiry.kind, email: enquiry.email, handoffStatus: "delivered" });
      await expect(row).toHaveAttribute("data-lead-id", lead.id);
      const deliveries = stack.deliveries.filter((d) => d.body.lead.id === lead.id);
      expect(deliveries).toHaveLength(1);
      expect(deliveries[0].headers["x-aivo-signature"]).toBe(createHmac("sha256", stack.crmSecret).update(deliveries[0].raw).digest("hex"));
      expect(deliveries[0].headers["x-aivo-delivery-key"]).toBe(lead.id);
      expect(deliveries[0].body).toMatchObject({ event: "lead.created", lead: { id: lead.id, email: enquiry.email, type: enquiry.kind } });

      if (enquiry.kind === "discovery") {
        const replay = await page.request.post(`${stack.webUrl}/api/marketing/enquiry`, { data: enquiry });
        expect(replay.status()).toBe(200);
        expect(((await replay.json()) as Envelope).data).toMatchObject({ reference: receipt.reference, duplicate: true });
        const conflict = await page.request.post(`${stack.webUrl}/api/marketing/enquiry`, { data: { ...enquiry, message: "Edited replay" } });
        expect(conflict.status()).toBe(409);
        expect(((await conflict.json()) as Envelope).error).toMatchObject({
          code: "ENQUIRY_CONFLICT", details: { reference: receipt.reference },
        });
      }
      await expect.poll(drain, { timeout: 60_000 }).toBe(true);
      const afterReplay = await operator.request.get(`${stack.platformUrl}/api/bff/admin/api/admin-svc/leads?reference=${receipt.reference}`);
      expect(afterReplay.status()).toBe(200);
      expect((await afterReplay.json() as { total: number }).total).toBe(1);
      expect(stack.deliveries.filter((d) => d.body.lead.id === lead.id)).toHaveLength(1);
    }
  } finally {
    await operator.close();
  }

  const customer = await browser.newContext();
  try {
    const customerCookie = mintTenantCookie("district_admin", "synthetic-browser-district").split("=")[1];
    await customer.addCookies([{
      name: PLANE_SESSION_COOKIE, value: customerCookie, url: stack.platformUrl,
      httpOnly: true, sameSite: "Strict",
    }]);
    const denied = await customer.newPage();
    await denied.goto(`${stack.platformUrl}/platform/leads`);
    await expect(denied).toHaveURL(/\/login/);
    const response = await customer.request.get(`${stack.platformUrl}/api/bff/admin/api/admin-svc/leads`);
    expect(response.status()).toBe(401);
    const body = await response.text();
    for (const { enquiry, receipt } of submitted) {
      expect(body).not.toContain(enquiry.email);
      await expect(denied.locator("body")).not.toContainText(receipt.reference);
    }
  } finally {
    await customer.close();
  }
});

test("an intake outage keeps the visitor draft and shows the email fallback, never a receipt", async ({ page }) => {
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": "203.0.113.122" });
  await stack.stopComms();
  const email = `outage-${randomUUID()}@example.test`;
  const form = await fillEnquiry(page, "discovery", email);
  const response = page.waitForResponse(`${stack.webUrl}/api/marketing/enquiry`);
  await sendEnquiry(page, form);
  expect((await response).status()).toBe(502);
  await expect(page.getByTestId("intake-banner")).toHaveAttribute("data-state", "unavailable");
  await expect(page.getByTestId("intake-email-fallback")).toBeVisible();
  await expect(form.locator("#intake-email")).toHaveValue(email);
  await expect(form.locator("#intake-message")).toHaveValue("Synthetic enquiry: please do not contact.");
  await expect(page.getByTestId("intake-received")).toHaveCount(0);
});
