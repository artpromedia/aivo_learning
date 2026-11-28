import { expect, type Browser, type Page } from "@playwright/test";
import { button, visitAs, type PersonaData } from "./fixtures";

export async function voucherAndPrivacy(browser: Browser, base: string, cfg: PersonaData["p3"]) {
  await visitAs(browser, base, "p3Parent", async p => {
    await p.goto(`/parent/billing/upgrade?learnerId=${encodeURIComponent(cfg.learnerId)}`);
    await p.getByLabel(/sponsor voucher|vale de patrocinio/i).fill(cfg.voucher);
    await expect(p.getByText(/what your sponsor sees/i).first()).toBeVisible();
    const redeemed = p.waitForResponse(r => r.request().method() === "POST" &&
      new URL(r.url()).pathname.endsWith("/api/billing/sponsors/vouchers/redeem"));
    await button(p, /redeem|canjear/i).click();
    const response = await redeemed;
    expect(response.ok(), `Request failed with HTTP ${response.status()}`).toBe(true);
    expect(await response.json()).toMatchObject({ status: "redeemed", learnerId: cfg.learnerId, planId: expect.stringMatching(/pro/i) });
    await p.reload();
    await expect(p.getByTestId("sponsor-coverage-summary")).toContainText(/pro/i);
    await p.goto(`/parent/learners/${encodeURIComponent(cfg.learnerId)}/team`);
    await p.getByRole("link", { name: /choose this learner.s account/i }).click();
    const workspace = p.getByRole("button", { name: /open.*family/i });
    await expect(workspace).toHaveCount(1);
    await workspace.click();
    await p.getByRole("link", { name: /^learner team$/i }).first().click();
    await button(p, /invite someone/i).click();
    await p.getByLabel(/^relationship(?: \(required\))?$/i).selectOption("parent-caregiver");
    await p.getByLabel(/recipient.*email/i).fill(cfg.caregiverEmail);
    const invitation = p.waitForResponse(r => r.request().method() === "POST" &&
      new URL(r.url()).pathname.endsWith(`/adult-journeys/learners/${encodeURIComponent(cfg.learnerId)}/invitations`));
    await button(p, /^send invitation$/i).click();
    const saved = await invitation;
    expect(saved.ok(), `Request failed with HTTP ${saved.status()}`).toBe(true);
    const email = cfg.caregiverEmail.trim().toLowerCase();
    const request = saved.request().postDataJSON();
    expect(request).toMatchObject({ recipientEmail: email, flow: "parent-caregiver", source: "family" });
    expect(request.scopes.length).toBeGreaterThan(0);
    const { recordId, receipt } = await saved.json();
    expect(recordId).toEqual(expect.any(String));
    expect(receipt).toBe("created");
    await expect(p).toHaveURL(url => url.searchParams.get("screen") === "INV2" && url.searchParams.get("recordId") === recordId);
    await p.reload();
    const [local, domain] = email.split("@");
    const masked = `${local.slice(0, local.length <= 2 ? 1 : 2)}***@${domain}`;
    await expect(p.getByText(masked, { exact: true })).toBeVisible();
    await expect(p.getByText(/^pending$/i, { exact: true })).toBeVisible();
  });
  await visitAs(browser, base, "sponsor", async p => {
    const target = new URL(cfg.sponsorHome, base);
    expect(target.origin).toBe(new URL(base).origin);
    await p.goto(target.pathname);
    await expect(p.locator("main")).toContainText(/seats.*(allocated|assigned|active)/is);
    await expect(p.locator("main")).not.toContainText(/Amina \(Synthetic\)|p3-guardian@|p3-caregiver@/i);
    await expect(p.locator('main a[href*="/learners/"]')).toHaveCount(0);
    await p.goto(`/parent/learners/${encodeURIComponent(cfg.learnerId)}`);
    await expect(p.getByText(/access denied|permission|not authorized|don.t have access|couldn.t find/i).first()).toBeVisible();
  });
}

export async function leaving(p: Page, cfg: PersonaData["p5"]) {
  await p.goto("/parent/billing");
  const target = p.getByRole("row").filter({ has: p.getByText("Synthetic Child To Delete", { exact: true }) });
  await expect(target).toContainText(/premium/i);
  await target.getByRole("link").filter({ hasText: /manage|change|upgrade/i }).click();
  await expect(p).toHaveURL(url => url.searchParams.get("learnerId") === cfg.learnerId);
  await expect(p.locator("main")).toContainText(/previous work|progress.*kept/i);
  await button(p, /review switch to pro/i).click();
  await p.waitForURL(url => url.hostname === "billing.stripe.com" || !url.pathname.endsWith("/upgrade"));
  const portal = new URL(p.url());
  let scheduled = false;
  if (portal.hostname === "billing.stripe.com") {
    await expect(p.getByText(/test mode|sandbox/i).first()).toBeVisible();
    await button(p, /confirm|update subscription/i).click();
    const returnLink = p.getByRole("link", { name: /return/i });
    await expect(returnLink).toBeVisible();
    // A test subscription can keep Premium until the boundary shown by its provider.
    const schedule = p.getByText(/(?:switch to pro|pro plan).{0,100}(?:scheduled for|takes effect on|starts on)\s+\S+/i);
    scheduled = await schedule.first().isVisible();
    await returnLink.click();
  } else {
    expect(portal.origin).toBe(new URL(process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000").origin);
    await button(p, /confirm.*pro|confirm.*change/i).click();
  }
  await p.goto("/parent/billing");
  const row = p.locator('section,article,tr').filter({ has: p.getByText("Synthetic Child To Delete", { exact: true }) }).filter({ has: button(p, /cancel/i) }).last();
  await expect(row).toContainText(scheduled ? /\b(?:premium|pro)\b/i : /\bpro\b/i);
  await button(row, /cancel/i).click();
  const modal = p.getByRole("dialog");
  await expect(modal).toContainText(/data|records|work|progress/i);
  await expect(modal).toContainText(/access|until|end of/i);
  await button(modal, /cancel at period end/i).click();
  await expect(modal).toBeHidden();
  await expect(row).toContainText(/ends|cancel.*scheduled|cancel.*period/i);
  await p.goto("/parent/privacy/delete");
  await p.locator("#deletion-learner").selectOption(cfg.learnerId);
  await expect(p.locator("#deletion-learner option:checked")).toContainText("Synthetic Child To Delete");
  await p.locator("#deletion-intent").fill("DELETE");
  const requested = p.waitForResponse(r => r.request().method() === "POST" &&
    new URL(r.url()).pathname === `/api/parent/learners/${encodeURIComponent(cfg.learnerId)}/deletion-request`);
  await button(p, /request deletion for this learner/i).click();
  const response = await requested;
  expect(response.ok(), `Request failed with HTTP ${response.status()}`).toBe(true);
  const { data } = await response.json();
  expect(data).toMatchObject({ id: expect.any(String), learnerId: cfg.learnerId, scope: "learner", status: "pending" });
  expect(Date.parse(data.eligibleAt)).toBeGreaterThanOrEqual(Date.parse(data.requestedAt));
  return data.id as string;
}

// The deletion worker can defer its next check by five minutes even with zero grace.
export const erasureReceiptTimeoutMs = 11 * 60_000;

export async function erasureReceipt(p: Page, requestId: string, siblingId: string) {
  const request = p.getByTestId(`learner-deletion-${requestId}`);
  const refresh = button(p, /^refresh request status$/i);
  await expect(async () => {
    await refresh.click({ timeout: 10_000 });
    await expect(request).toContainText(/the request is complete/i, { timeout: 5_000 });
    await expect(request).toContainText(/receipt:\s*[\da-f]{64}\b/i, { timeout: 5_000 });
  }, `The same child deletion must have a final receipt after the grace period and every owner's confirmation (request ${requestId})`)
    .toPass({ timeout: erasureReceiptTimeoutMs, intervals: [2_000, 5_000, 15_000] });

  // Reopen the page so the sibling check uses a fresh roster after erasure.
  await p.reload();
  await p.locator("#deletion-learner").selectOption(siblingId);
  await expect(p.locator("#deletion-learner option:checked")).toHaveText(/Synthetic Child Kept/i);
}

export async function publicTruth(p: Page) {
  await p.goto("/families/pricing");
  const content = p.locator("main");
  await expect(content).toContainText(/\bFree\b/);
  await expect(content).toContainText(/\bPro\b/);
  await expect(content).toContainText(/\bPremium\b/);
  await expect(content).toContainText(/\$119(?:\.00)?\b/);
  await expect(content).toContainText(/\$149\.99\b/);
  await p.goto("/tutors");
  await expect(content).toContainText(/authored.*English|English.*authored/is);
  await expect(content).toContainText(/speech recording.*(unavailable|not available)|does not record/is);
  await p.goto("/focus");
  await expect(content).toContainText(/not (yet )?available|unavailable|coming soon/i);
  await p.goto("/for-iep-integration");
  await expect(content).toContainText(/evidence.*team.*recorded.*goal/i);
  await p.goto("/aivo-pad/reserve?plan=deposit");
  await expect(content).toContainText(/waitlist|wait list/i);
  await expect(content.getByRole("button", { name: /pay.*deposit|buy now|checkout/i })).toHaveCount(0);
  await expect(content.locator('a[href*="checkout.stripe.com"]')).toHaveCount(0);
}
