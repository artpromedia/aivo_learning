import { test, expect } from "@playwright/test";
import { A, B, checkpoint, control, empty, inbox, ledger, loading, ready, signIn } from "./helpers";

test("synthetic upstream: real read deadline, retry and late-response recovery (not identity switch)", async ({ page, request, baseURL }, info) => {
  await control(request, { reset: true, reads: { [A]: { mode: "empty", hold: true }, [B]: { mode: "empty", hold: true } } });
  await signIn(page, baseURL!);
  await page.goto("/parent/support-requests");
  const s = inbox(page);
  await expect(s.getByText(loading, { exact: true })).toBeVisible();
  await expect(s.getByText(empty, { exact: true })).toHaveCount(0);
  await expect.poll(async () => (await control(request)).held.length).toBeGreaterThanOrEqual(2);
  await checkpoint(page, info, "deadline-outstanding-loading");
  const started = Date.now();
  await expect(s.getByRole("alert")).toHaveCount(2, { timeout: 40_000 });
  // Actual deadlines, no fake clock: two 15s attempts, plus bounded jitter.
  expect(Date.now() - started).toBeGreaterThan(25_000);
  await expect(s.getByText(empty, { exact: true })).toHaveCount(0);
  await expect(s.getByText(loading, { exact: true })).toHaveCount(0);
  await checkpoint(page, info, "deadline-unavailable-not-empty");
  const old = (await control(request)).events.filter((e: any) => e.path.endsWith("/voice/shared"));
  expect(old.filter((e: any) => e.path.includes(A)).length).toBeGreaterThanOrEqual(2);
  expect(old.filter((e: any) => e.path.includes(B)).length).toBeGreaterThanOrEqual(2);
  expect(old.every((e: any) => e.completedAt === null && e.actor === "d10-parent-a")).toBe(true);
  await control(request, { reads: {} });
  await s.getByRole("button", { name: "Refresh", exact: true }).click();
  await ready(page);
  await control(request, { release: "read" });
  await expect.poll(async () => (await control(request)).held.length).toBe(0);
  // Renderer task boundary after upstream settles; old empty results must not publish.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await ready(page);
  await expect(s.getByText(empty, { exact: true })).toHaveCount(0);
  await checkpoint(page, info, "late-empty-cannot-replace-recovered-rows");
  await ledger(request, info);
});
