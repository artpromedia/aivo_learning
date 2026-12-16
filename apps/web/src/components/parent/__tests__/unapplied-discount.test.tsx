// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ALL_PLAN_IDS, FAMILY_OFFER_2026_11_VERSION } from "@aivo/billing-entitlements";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PlanStep } from "@/components/onboarding/PlanStep";
import { SIGNUP_PLAN_STORAGE_KEY } from "@/lib/api/signupPlan";
import { LearnerPlanManager } from "../LearnerPlanManager";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams("learnerId=learner-test&plan=pro"),
}));

const checkoutUrl = "https://checkout.stripe.test/cs_full_price";
const assign = vi.fn();
const location = window.location;
const locales = ["en", "ar", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh"];
function catalog(locale: string) {
  const path = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../messages", locale + ".json");
  return JSON.parse(readFileSync(path, "utf8"));
}

beforeEach(() => {
  assign.mockReset();
  Object.defineProperty(window, "location", { configurable: true, value: { ...location, assign } });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Object.defineProperty(window, "location", { configurable: true, value: location });
  sessionStorage.removeItem(SIGNUP_PLAN_STORAGE_KEY);
});

// Real plan components, checkout clients and message catalogs. Only the HTTP
// boundary and navigation are substituted. No coupon is typed after a reload.
function billing(unappliedDiscount: unknown, wrapped = false) {
  const checkout = vi.fn(() => {
    const data = { checkoutUrl, unappliedDiscount };
    return Response.json(wrapped ? { status: "success", data } : data);
  });
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/checkout/session")) return checkout();
    if (url.endsWith("/plans")) {
      return Response.json({ plans: ALL_PLAN_IDS.map((id) => ({ id, offerVersion: FAMILY_OFFER_2026_11_VERSION })) });
    }
    if (url.endsWith("/plan")) return Response.json({ planId: "free", canManagePlan: true, status: "active" });
    if (url.endsWith("/usage")) return Response.json({ weeklyLimitSeconds: 3600, usedSeconds: 600 });
    if (url.endsWith("/subjects")) return Response.json({ selectedSubjects: [] });
    if (url.includes("/focus/")) return Response.json({ entitled: false, status: "inactive" });
    return Response.json({}, { status: 404 });
  });
  return checkout;
}

async function upgrade(locale: string) {
  const messages = catalog(locale);
  const view = (learnerId: string) => (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
      <div dir={locale === "ar" ? "rtl" : "ltr"}>
        <LearnerPlanManager learnerId={learnerId} tenantId="tenant-test" />
      </div>
    </NextIntlClientProvider>
  );
  const { rerender } = render(view("learner-test"));
  const card = within(await screen.findByTestId("billing-plan-pro"));
  fireEvent.click(card.getByRole("checkbox"));
  fireEvent.click(card.getByRole("button", { name: "Upgrade to Pro" }));
  return { copy: messages.billing.checkout.unapplied, switchLearner: () => rerender(view("learner-other")) };
}

for (const locale of locales) {
  it.each(["checkout_already_in_progress", "unrecognized_wire_reason"])(
    locale + " explains %s before leaving the plan page and continues only on request",
    async (reason) => {
      const checkout = billing({ code: "SAVE20", reason });
      const { copy } = await upgrade(locale);
      const dialog = await screen.findByRole("alertdialog");
      expect(assign).not.toHaveBeenCalled();
      expect(dialog.textContent).toContain("SAVE20");
      expect(dialog.textContent).not.toContain(reason);
      expect(dialog.textContent).toContain(copy.fullPrice);
      expect(dialog.textContent).toContain(reason === "checkout_already_in_progress" ? copy.inProgress : copy.other);
      expect(copy.inProgress).not.toBe(copy.other);
      expect(within(dialog).getByRole("button", { name: copy.cancel })).toBeTruthy();
      fireEvent.click(within(dialog).getByRole("button", { name: copy.continue }));
      expect(assign).toHaveBeenCalledTimes(1);
      expect(assign).toHaveBeenCalledWith(checkoutUrl);
      expect(checkout).toHaveBeenCalledTimes(1);
    },
  );
}

// D22 A5 closes the eight remaining billing reasons. Each must have
// distinct, translated copy in addition to the in-progress and fallback text.
const additionalReasons = [
  ["inactive", "inactive"],
  ["not_active_yet", "notActiveYet"],
  ["expired", "expired"],
  ["exhausted", "exhausted"],
  ["customer_restricted", "customerRestricted"],
  ["plan_not_eligible", "planNotEligible"],
  ["channel_not_eligible", "channelNotEligible"],
  ["per_user_limit_reached", "perUserLimitReached"],
] as const;

for (const locale of locales) {
  it.each(additionalReasons)(locale + " explains the specific reason %s and lets the parent cancel", async (reason, key) => {
    const checkout = billing({ code: "SAVE20", reason });
    const { copy } = await upgrade(locale);
    const dialog = await screen.findByRole("alertdialog");
    expect(assign).not.toHaveBeenCalled();
    expect(dialog.textContent).not.toContain(copy.other);
    expect(dialog.textContent).toContain(copy[key]);
    expect(dialog.textContent).toContain(copy.fullPrice);
    expect(dialog.textContent).toContain("SAVE20");
    const messages = [copy.inProgress, copy.other, ...additionalReasons.map(([, field]) => copy[field])];
    expect(messages.every((text) => typeof text === "string" && text.trim())).toBe(true);
    expect(new Set(messages).size).toBe(10);
    fireEvent.click(within(dialog).getByRole("button", { name: copy.cancel }));
    expect(assign).not.toHaveBeenCalled();
    expect(checkout).toHaveBeenCalledTimes(1);
  });
}

it("keeps the family on the plan page if they decline the full price", async () => {
  const checkout = billing({ code: "SAVE20", reason: "checkout_already_in_progress" });
  const { copy } = await upgrade("en");
  const dialog = await screen.findByRole("alertdialog");
  expect(dialog.textContent).toContain("full price");
  expect(dialog.textContent).toContain("another checkout");
  fireEvent.click(within(dialog).getByRole("button", { name: copy.cancel }));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(assign).not.toHaveBeenCalled();
  expect(checkout).toHaveBeenCalledTimes(1);
  expect((screen.getByRole("button", { name: "Upgrade to Pro" }) as HTMLButtonElement).disabled).toBe(false);
});

it("discards a full-price session when the learner changes", async () => {
  billing({ code: "SAVE20", reason: "future_reason" });
  const { switchLearner } = await upgrade("en");
  await screen.findByRole("alertdialog");
  switchLearner();
  await screen.findByTestId("billing-plan-pro");
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(assign).not.toHaveBeenCalled();
});

it("preserves direct checkout when no discount failed", async () => {
  const checkout = billing(null);
  await upgrade("en");
  await waitFor(() => expect(assign).toHaveBeenCalledWith(checkoutUrl));
  expect(assign).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(checkout).toHaveBeenCalledTimes(1);
});

it.each(["cancel", "continue"] as const)("signup reads the wrapped response and waits for %s", async (choice) => {
  const checkout = billing({ code: "SAVE20", reason: "checkout_already_in_progress" }, true);
  const messages = catalog("en");
  sessionStorage.setItem(SIGNUP_PLAN_STORAGE_KEY, "pro");
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <PlanStep tenantId="tenant-test" />
    </NextIntlClientProvider>,
  );
  fireEvent.click(await screen.findByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: messages.onboarding.plan.paidCta }));
  const dialog = await screen.findByRole("alertdialog");
  expect(dialog.textContent).toContain("SAVE20");
  expect(assign).not.toHaveBeenCalled();
  expect(sessionStorage.getItem(SIGNUP_PLAN_STORAGE_KEY)).toBe("pro");
  fireEvent.click(within(dialog).getByRole("button", { name: messages.billing.checkout.unapplied[choice] }));
  expect(checkout).toHaveBeenCalledTimes(1);
  if (choice === "cancel") {
    expect(assign).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(SIGNUP_PLAN_STORAGE_KEY)).toBe("pro");
  } else {
    expect(assign).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith(checkoutUrl);
    expect(sessionStorage.getItem(SIGNUP_PLAN_STORAGE_KEY)).toBeNull();
  }
});
