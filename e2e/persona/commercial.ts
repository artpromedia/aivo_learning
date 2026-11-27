import { expect, type Browser, type Page } from "@playwright/test";
import { button, visitAs, type PersonaData } from "./fixtures";

export async function voucherAndPrivacy(browser: Browser, base: string, cfg: PersonaData["p3"]) {
  await visitAs(browser, base, "p3Parent", async p => {
    await p.goto(`/parent/billing/upgrade?learnerId=${encodeURIComponent(cfg.learnerId)}`);
    await p.getByLabel(/sponsor voucher|vale de patrocinio/i).fill(cfg.voucher);
    await expect(p.getByText(/what your sponsor sees/i).first()).toBeVisible();
    await button(p, /redeem/i).click();
    await p.reload();
    await expect(p.getByTestId("sponsor-coverage-summary")).toContainText(/pro/i);
    await p.goto(`/parent/learners/${encodeURIComponent(cfg.learnerId)}/team`);
    await button(p, /invite.*caregiver|add.*caregiver/i).click();
    await p.getByRole("textbox", { name: /email/i }).fill(cfg.caregiverEmail);
    await button(p, /send invit/i).click();
    await p.reload();
    await expect(p.locator("main")).toContainText(cfg.caregiverEmail);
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
  await button(p, /request deletion for this learner/i).click();
  const pending = p.locator('[data-testid^="learner-deletion-"]').filter({ hasText: "Synthetic Child To Delete" });
  await expect(pending).toHaveCount(1);
  const receiptId = await pending.getAttribute("data-testid");
  expect(receiptId).toBeTruthy();
  return receiptId!.slice("learner-deletion-".length);
}

export async function erasureReceipt(p: Page, requestId: string, siblingId: string) {
  await p.goto("/parent/privacy/delete");
  const request = p.getByTestId(`learner-deletion-${requestId}`);
  await expect(async () => {
    await button(p, /refresh/i).click();
    await expect(request).toContainText(/receipt:\s*\S+/i, { timeout: 1200 });
  }, "The same child deletion must have a final receipt after the grace period and every owner's confirmation").toPass({ timeout: 30_000, intervals: [2000, 5000] });
  await expect(p.locator(`#deletion-learner option[value="${siblingId}"]`)).toHaveText(/Synthetic Child Kept/i);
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
