import { test, expect, type Locator } from "@playwright/test";
import { A, B, ackError, alex, blair, canonical, checkpoint, control, empty, inbox, ledger, loading, partial, ready, signIn, stale } from "./helpers";

test.beforeEach(async ({ page, request, baseURL }) => {
  await control(request, { reset: true });
  await signIn(page, baseURL!);
});
test.afterEach(async ({ request }, info) => { await ledger(request, info); });

async function visibleKeyboardOutline(action: Locator) {
  await expect(action).toBeFocused();
  const outline = await action.evaluate((node) => {
    const css = getComputedStyle(node);
    return { focusVisible: node.matches(":focus-visible"), style: css.outlineStyle, width: parseFloat(css.outlineWidth), color: css.outlineColor };
  });
  expect(outline.focusVisible).toBe(true);
  expect(outline.style).not.toBe("none");
  expect(outline.width).toBeGreaterThan(0);
  expect(outline.color).not.toBe("transparent");
  expect(outline.color).not.toMatch(/rgba\([^)]*,\s*0(?:\.0+)?\s*\)$/);
}

test("synthetic upstream: initial loading is not verified empty", async ({ page, request }, info) => {
  await control(request, { roster: { mode: "empty", hold: true } });
  await page.goto("/parent/support-requests");
  const s = inbox(page);
  await expect(s.getByText(loading, { exact: true })).toBeVisible();
  await expect(s.getByText(empty, { exact: true })).toHaveCount(0);
  await expect(s.getByRole("button", { name: "Refresh", exact: true })).toBeDisabled();
  await expect(s.getByRole("heading", { level: 2 })).toHaveCount(0);
  await expect.poll(async () => (await control(request)).held.length).toBeGreaterThan(0);
  await checkpoint(page, info, "01-roster-loading-not-empty");
  await control(request, { roster: { mode: "empty" }, release: "roster" });
  await expect(s.getByText(empty, { exact: true })).toBeVisible();
  await checkpoint(page, info, "02-verified-empty-roster");

  await control(request, { roster: { mode: "ready" }, reads: { [A]: { mode: "empty", hold: true }, [B]: { mode: "empty", hold: true } } });
  await page.reload();
  await expect.poll(async () => (await control(request)).events.filter((e: any) => e.path.endsWith("/voice/shared")).length).toBeGreaterThanOrEqual(2);
  await expect(s.getByText(loading, { exact: true })).toBeVisible();
  await expect(s.getByText(empty, { exact: true })).toHaveCount(0);
  await checkpoint(page, info, "03-learner-loading-not-empty");
  await control(request, { reads: { [A]: { mode: "empty" }, [B]: { mode: "empty" } }, release: "read" });
  await expect(s.getByText(empty, { exact: true })).toBeVisible();
  await expect(s.getByText(loading, { exact: true })).toHaveCount(0);
  await checkpoint(page, info, "04-verified-empty-shares");
});

test("synthetic upstream: roster errors never become an empty family and retry recovers", async ({ page, request }, info) => {
  for (const mode of ["error", "malformed", "denied"]) {
    await control(request, { roster: { mode } });
    await page.goto("/parent/support-requests");
    const s = inbox(page);
    await expect(s.getByRole("alert")).toHaveText(mode === "denied"
      ? "Access unavailable or ended. Refresh or select a permitted learner."
      : "Learner list unavailable. Retry before checking requests.");
    await expect(s.getByText(empty, { exact: true })).toHaveCount(0);
    await expect(s.getByRole("heading", { level: 2 })).toHaveCount(0);
    await checkpoint(page, info, `roster-${mode}`);
    await control(request, { roster: { mode: "ready" } });
    await s.getByRole("button", { name: "Refresh", exact: true }).click();
    await ready(page);
    await expect(s.getByRole("alert")).toHaveCount(0);
    await checkpoint(page, info, `roster-${mode}-retry-recovered`);
  }
  const events = await ledger(request, info);
  expect(events.length).toBeGreaterThan(0);
  expect(events.every((e) => e.actor === "d10-parent-a" && e.role === "parent")).toBe(true);
});

test("synthetic upstream: all-error, partial, stale and revoked preserve truthful privacy states", async ({ page, request }, info) => {
  await control(request, { reads: { [A]: { mode: "error" }, [B]: { mode: "error" } } });
  await page.goto("/parent/support-requests");
  const s = inbox(page);
  await expect(s.getByRole("alert")).toHaveCount(2);
  await expect(s).toContainText("Requests for Alex Example are unavailable. Retry.");
  await expect(s).toContainText("Requests for Blair Example are unavailable. Retry.");
  await expect(s.getByText(empty, { exact: true })).toHaveCount(0);
  await checkpoint(page, info, "all-get500-not-empty");

  await control(request, { reads: { [A]: { mode: "ready" }, [B]: { mode: "error" } } });
  await s.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(alex(page)).toBeVisible();
  await expect(alex(page).getByText("Alex enjoys creative problem solving.", { exact: true })).toBeVisible();
  await expect(blair(page)).toHaveCount(0);
  await expect(s.getByRole("alert")).toHaveText("Requests for Blair Example are unavailable. Retry.");
  await expect(s.getByText(partial, { exact: true })).toBeVisible();
  await checkpoint(page, info, "partial-healthy-alex-kept");

  await control(request, { reads: { [A]: { mode: "error" }, [B]: { mode: "error" } } });
  await s.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(s.getByRole("alert")).toHaveCount(2);
  await expect(alex(page).getByText(stale, { exact: true })).toBeVisible();
  await expect(alex(page).getByText("Alex enjoys creative problem solving.", { exact: true })).toBeVisible();
  await expect(alex(page).getByRole("button", { name: "Acknowledge", exact: true })).toBeDisabled();
  await expect(s.getByText(empty, { exact: true })).toHaveCount(0);
  await checkpoint(page, info, "stale-ack-disabled");

  await control(request, { reads: { [A]: { mode: "denied" }, [B]: { mode: "empty" } } });
  await s.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(s.getByRole("alert")).toHaveText("Access to requests for Alex Example is unavailable or ended.");
  await expect(s.getByRole("heading", { level: 2 })).toHaveCount(0);
  await expect(s.getByText("Alex enjoys creative problem solving.", { exact: true })).toHaveCount(0);
  await expect(s.getByText(empty, { exact: true })).toHaveCount(0);
  await checkpoint(page, info, "revoked-private-row-cleared");

  // A 403 authorization lookup outage is unavailable, not claimed revocation.
  await control(request, { reads: { [A]: { mode: "authorization_unavailable" }, [B]: { mode: "empty" } } });
  await s.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(s.getByRole("alert")).toHaveText("Requests for Alex Example are unavailable. Retry.");
  await expect(s.getByText(empty, { exact: true })).toHaveCount(0);
  await checkpoint(page, info, "authorization-outage-not-revocation");
});

test("synthetic upstream: ACK duplicate suppression, same-identity retry and canonical readback", async ({ page, request }, info) => {
  await page.goto("/parent/support-requests");
  await ready(page);
  const s = inbox(page);
  await control(request, { ack: { mode: "error", hold: true } });
  await alex(page).getByRole("button", { name: "Acknowledge", exact: true }).click();
  const pending = alex(page).getByRole("button", { name: "Acknowledging…", exact: true });
  await expect(pending).toBeDisabled();
  await expect(s.getByRole("button", { name: "Refresh", exact: true })).toBeDisabled();
  await expect.poll(async () => (await control(request)).held.length).toBeGreaterThan(0);
  const bounds = await pending.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.click(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2, { clickCount: 2 });
  await page.keyboard.press("Enter");
  let posts = (await control(request)).events.filter((e: any) => e.method === "POST");
  expect(posts).toHaveLength(1);
  const readsBefore = (await control(request)).events.filter((e: any) => e.path.endsWith("/voice/shared")).length;
  const refreshBounds = await s.getByRole("button", { name: "Refresh", exact: true }).boundingBox();
  await page.mouse.click(refreshBounds!.x + refreshBounds!.width / 2, refreshBounds!.y + refreshBounds!.height / 2);
  await page.keyboard.press("Enter");
  expect((await control(request)).events.filter((e: any) => e.path.endsWith("/voice/shared")).length).toBe(readsBefore);
  await expect(alex(page).getByText("Status: New", { exact: true })).toBeVisible();
  await checkpoint(page, info, "ack-pending-one-post");
  await control(request, { release: "ack" });
  await expect(alex(page).getByRole("alert")).toHaveText(ackError);
  await expect(alex(page).getByText("Status: New", { exact: true })).toBeVisible();
  await checkpoint(page, info, "ack-error-unconfirmed-not-success");

  await control(request, { ack: { mode: "ready", hold: true } });
  await alex(page).getByRole("button", { name: "Acknowledge", exact: true }).click();
  await expect(pending).toBeDisabled();
  await expect.poll(async () => (await control(request)).events.filter((e: any) => e.method === "POST").length).toBe(2);
  posts = (await control(request)).events.filter((e: any) => e.method === "POST");
  expect(posts.map((e: any) => ({ actor: e.actor, path: e.path, body: e.body }))).toEqual([
    { actor: "d10-parent-a", path: `/api/family/learners/${A}/voice/shares/share-${A}/acknowledge`, body: { status: "acknowledged" } },
    { actor: "d10-parent-a", path: `/api/family/learners/${A}/voice/shares/share-${A}/acknowledge`, body: { status: "acknowledged" } },
  ]);
  await control(request, { release: "ack" });
  await expect(alex(page).getByText("Status: Acknowledged", { exact: true })).toBeVisible();
  await expect(alex(page).getByText(canonical, { exact: true })).toBeVisible();
  await expect(alex(page).getByRole("button")).toHaveCount(0);
  await expect(alex(page).getByRole("alert")).toHaveCount(0);
  await expect(blair(page).getByText("Status: New", { exact: true })).toBeVisible();
  await checkpoint(page, info, "canonical-ack-not-inferred");
  await page.reload();
  await ready(page);
  await expect(alex(page).getByText(canonical, { exact: true })).toBeVisible();
  await expect(alex(page).getByText("Status: Acknowledged", { exact: true })).toBeVisible();
  await checkpoint(page, info, "canonical-ack-reloaded");
});

test("synthetic upstream: reduced-motion reflow, keyboard focus and touch targets", async ({ page, request }, info) => {
  await page.goto("/parent/support-requests");
  await ready(page);
  const s = inbox(page);
  expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const metrics = await s.locator("button, a").evaluateAll((nodes) => nodes.map((node) => {
    const rect = node.getBoundingClientRect();
    return { name: node.textContent, width: rect.width, height: rect.height, left: rect.left, right: rect.right };
  }));
  for (const metric of metrics) {
    expect(metric.height, `${metric.name} height`).toBeGreaterThanOrEqual(44);
    expect(metric.left, `${metric.name} left`).toBeGreaterThanOrEqual(0);
    expect(metric.right, `${metric.name} right`).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
  // Real keyboard traversal; no programmatic focus substitution.
  const refresh = s.getByRole("button", { name: "Refresh", exact: true });
  for (let i = 0; i < 45 && !(await refresh.evaluate((node) => node === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(refresh).toBeFocused();
  await visibleKeyboardOutline(refresh);
  await checkpoint(page, info, "keyboard-refresh-focus-responsive");
  await control(request, { reads: { [A]: { mode: "ready", hold: true }, [B]: { mode: "ready", hold: true } } });
  const before = (await control(request)).events.filter((e: any) => e.path.endsWith("/voice/shared")).length;
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await control(request)).events.filter((e: any) => e.path.endsWith("/voice/shared")).length).toBe(before + 2);
  await expect(refresh).toBeDisabled();
  await expect(refresh).toBeFocused();
  await visibleKeyboardOutline(refresh);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  expect((await control(request)).events.filter((e: any) => e.path.endsWith("/voice/shared")).length).toBe(before + 2);
  await checkpoint(page, info, "keyboard-refresh-busy-focus-retained");
  await control(request, { reads: {}, release: "read" });
  await ready(page);
  await expect(refresh).toBeFocused();
  await visibleKeyboardOutline(refresh);
  await page.keyboard.press("Tab");
  await visibleKeyboardOutline(s.getByRole("link", { name: "Go back", exact: true }));
  await checkpoint(page, info, "keyboard-go-back-focus");
  await page.keyboard.press("Tab");
  await visibleKeyboardOutline(alex(page).getByRole("button", { name: "Acknowledge", exact: true }));
  await checkpoint(page, info, "keyboard-first-ack-focus");
});
