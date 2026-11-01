import { expect, type APIRequestContext, type Page, type TestInfo } from "@playwright/test";
import { mintCookie } from "../utils/session";

export const A = "d10-learner-a";
export const B = "d10-learner-b";
export const fixtureURL = `http://127.0.0.1:${process.env.D10_FIXTURE_PORT ?? "4311"}`;
export const empty = "No support requests to review right now.";
export const loading = "Loading support requests…";
export const stale = "Previously loaded information. Refresh before acknowledging.";
export const partial = "Some requests could not be checked. This inbox is incomplete.";
export const ackError = "Acknowledgement unconfirmed. Refresh to check, or retry the same request.";
export const canonical = "Canonical receipt: quiet thinking time acknowledged.";
export const inbox = (page: Page) => page.getByTestId("adult-support-requests");
export const alex = (page: Page) => inbox(page).getByRole("heading", { name: "Alex Example shared a support card", exact: true }).locator("..");
export const blair = (page: Page) => inbox(page).getByRole("heading", { name: "Blair Example shared a support card", exact: true }).locator("..");
export async function control(request: APIRequestContext, state?: Record<string, unknown>) {
  const response = state
    ? await request.post(`${fixtureURL}/__control`, { data: state })
    : await request.get(`${fixtureURL}/__control`);
  expect(response.ok()).toBeTruthy();
  return response.json();
}
export async function signIn(page: Page, baseURL: string) {
  const [name, value] = mintCookie("parent", "d10-parent-a").split("=");
  await page.context().addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" }]);
}
export async function ready(page: Page) {
  await expect(alex(page)).toBeVisible();
  await expect(blair(page)).toBeVisible();
  await expect(inbox(page).getByRole("button", { name: "Refresh", exact: true })).toBeEnabled();
  await expect(inbox(page).getByText(loading, { exact: true })).toHaveCount(0);
}
export async function checkpoint(page: Page, info: TestInfo, label: string) {
  const path = info.outputPath(`${label}.png`);
  await page.screenshot({ path, fullPage: true, animations: "disabled" });
  await info.attach(label, { path, contentType: "image/png" });
}
export async function ledger(request: APIRequestContext, info: TestInfo) {
  const data = await control(request);
  await info.attach("synthetic-family-request-ledger", { body: JSON.stringify(data, null, 2), contentType: "application/json" });
  return data.events as Array<{ method: string; path: string; actor: string; role: string; body: unknown; completedAt: number | null }>;
}
