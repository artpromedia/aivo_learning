import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { writeFile } from "node:fs/promises";
const labels = {
  payment_pending: "Payment pending",
  held: "Deposit held",
  canceled: "Payment canceled",
  refund_pending: "Refund pending",
  refund_reconciling: "Refund reconciling",
  refund_failed: "Refund failed",
  refunded: "Refunded",
  refund_unverified: "Refund unverified",
  unknown: "Unknown status",
};
const row = (p: Page, id: string) =>
  p.locator("article").filter({ hasText: `RSV-D06-${id.toUpperCase()} ·` });
const dialog = (p: Page) => p.getByRole("dialog");
const control = async (r: APIRequestContext, body: any) => {
  expect((await r.post("/__control", { data: body })).ok()).toBeTruthy();
};
const evidence = (p: Page): Promise<any> =>
  p.evaluate(async () => (await fetch("/__evidence")).json());
async function login(p: Page, which: string, url: string) {
  // Select identity before opening a URL-selected modal: background is inert.
  await p.goto(url.split("?")[0]);
  await p.getByRole("button", { name: which, exact: true }).click();
  await expect(p.getByTestId("identity")).toContainText(which);
  expect((await evidence(p)).session.id).toBe(which);
  if (url.includes("?")) await p.goto(url);
}
async function heldStart(p: Page, id: string) {
  const e = await evidence(p),
    r = e.reservations.find((x: any) => x.id === id);
  expect(r).toMatchObject({
    status: "held",
    emailNorm: "depositor@example.com",
    amountCents: 10000,
    currency: "USD",
    gateway: "stripe",
    gatewayRef: `pi_d06_${id}`,
  });
  expect(e.canonical.find((x: any) => x.id === id).state).toBe("held");
}
async function beginParent(p: Page, id: string) {
  await row(p, id)
    .getByRole("button", { name: "Request refund", exact: true })
    .click();
  await expect(dialog(p)).toContainText(`RSV-D06-${id.toUpperCase()}`);
}
async function adminDetail(p: Page, id: string) {
  await p.goto(`/admin?reservation=${id}`);
  await expect(dialog(p)).toContainText(`Reservation reference: ${id}`);
}
async function canonical(p: Page, id: string, state: string) {
  await expect
    .poll(
      async () =>
        (await evidence(p)).canonical.find((x: any) => x.id === id)?.state,
    )
    .toBe(state);
}
async function visibleFocus(p: Page) {
  const state = await p.evaluate(() => {
    const el = document.activeElement;
    if (!el) return { visible: false };
    const s = getComputedStyle(el);
    const focusVisible = el.matches(":focus-visible");
    return {
      text: el.textContent,
      tag: el.tagName,
      focusVisible,
      outline: s.outline,
      boxShadow: s.boxShadow,
      visible:
        focusVisible &&
        ((s.outlineStyle !== "none" &&
          parseFloat(s.outlineWidth) > 0 &&
          !["transparent", "rgba(0, 0, 0, 0)"].includes(s.outlineColor)) ||
          s.boxShadow !== "none"),
    };
  });
  expect(state.visible, JSON.stringify(state)).toBeTruthy();
}
test.beforeEach(async ({ request }) => control(request, { reset: true }));
test.afterEach(async ({ page }, info) => {
  await writeFile(
    info.outputPath("service-evidence.json"),
    JSON.stringify(await evidence(page), null, 2),
  );
});

test("persisted canonical states render distinctly and protect unsafe actions", async ({
  page,
}, info) => {
  await login(page, "parent-a", "/parent");
  const e = await evidence(page);
  for (const [id, label] of Object.entries(labels)) {
    expect(e.canonical.find((x: any) => x.id === id)?.state).toBe(id);
    await expect(row(page, id)).toHaveAttribute("data-deposit-state", id);
    await expect(row(page, id).getByText(label, { exact: true })).toBeVisible();
    await expect(
      row(page, id).getByRole("button", {
        name: "Request refund",
        exact: true,
      }),
    ).toHaveCount(["held", "refund_failed"].includes(id) ? 1 : 0);
  }
  await page.screenshot({
    path: info.outputPath("parent-canonical-full.png"),
    fullPage: true,
  });
  await login(page, "operator-a", "/admin");
  await expect(
    page.getByText("Free sign-up", { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await expect(
    page.getByText(/This source does not support server-side search/),
  ).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveCount(0);
  for (const id of [
    "refund_unverified",
    "unknown",
    "canceled",
    "payment_pending",
  ]) {
    await adminDetail(page, id);
    await expect(
      dialog(page).getByRole("button", { name: "Request refund", exact: true }),
    ).toHaveCount(0);
  }
});

test("provider refusal stays held and failed; parent/admin share operation and drafts persist", async ({
  page,
  context,
  request,
}, info) => {
  await login(page, "parent-a", "/parent");
  await heldStart(page, "failure");
  await control(request, { modes: { pi_d06_failure: "failed" } });
  await beginParent(page, "failure");
  await dialog(page)
    .getByRole("button", { name: "Request refund", exact: true })
    .click();
  await canonical(page, "failure", "refund_failed");
  await expect(dialog(page)).toContainText(
    "The payment provider refused the refund.",
  );
  await expect(row(page, "failure")).toHaveAttribute(
    "data-deposit-state",
    "refund_failed",
  );
  let e = await evidence(page);
  const refundId = e.refunds.find((x: any) => x.reservationId === "failure").id;
  expect(e.ledger).toHaveLength(0);
  expect(e.reservations.find((x: any) => x.id === "failure").status).toBe(
    "held",
  );
  await page.screenshot({
    path: info.outputPath("parent-provider-failed.png"),
    fullPage: true,
  });
  const admin = await context.newPage();
  await login(admin, "operator-a", "/admin?reservation=failure");
  await expect(dialog(admin)).toContainText("Refund failed");
  await expect(dialog(admin)).toContainText("provider_declined");
  const reason = dialog(admin).getByRole("textbox", {
    name: "Audit reason (3–500 characters)",
  });
  const submit = dialog(admin).getByRole("button", {
    name: "Request refund",
    exact: true,
  });
  await expect(submit).toBeDisabled();
  await reason.fill("ab");
  await expect(submit).toBeDisabled();
  await reason.fill("abc");
  await expect(submit).toBeEnabled();
  await reason.fill("x".repeat(500));
  await expect(submit).toBeEnabled();
  await reason.press("End");
  await reason.press("x");
  await expect(reason).toHaveValue("x".repeat(500));
  await reason.fill("Parent requested a refund after provider refusal");
  await submit.click();
  await expect(dialog(admin)).toContainText(
    "The payment provider refused the refund.",
  );
  await expect(submit).toBeEnabled();
  e = await evidence(admin);
  expect(e.refunds.find((x: any) => x.reservationId === "failure").id).toBe(
    refundId,
  );
  expect(
    e.refunds.find((x: any) => x.reservationId === "failure").attemptCount,
  ).toBe(2);
  await dialog(admin)
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await adminDetail(admin, "failure");
  await expect(dialog(admin).getByRole("textbox")).toHaveValue(
    "Parent requested a refund after provider refusal",
  );
  await admin.reload();
  await expect(dialog(admin).getByRole("textbox")).toHaveValue(
    "Parent requested a refund after provider refusal",
  );
  expect((await evidence(admin)).ledger).toHaveLength(0);
  await admin.screenshot({
    path: info.outputPath("admin-provider-failed-draft.png"),
    fullPage: true,
  });
});

test("timeout remains reconciling until lookup confirms same refund; completion survives reload", async ({
  page,
  browser,
  request,
}, info) => {
  await login(page, "parent-a", "/parent");
  await heldStart(page, "timeout");
  await control(request, { modes: { pi_d06_timeout: "timeout" } });
  await beginParent(page, "timeout");
  await dialog(page)
    .getByRole("button", { name: "Request refund", exact: true })
    .click();
  await canonical(page, "timeout", "refund_reconciling");
  await expect(row(page, "timeout")).toHaveAttribute(
    "data-deposit-state",
    "refund_reconciling",
  );
  await expect(
    row(page, "timeout").getByRole("button", {
      name: "Request refund",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByText("The payment provider confirmed the deposit refund.", {
      exact: true,
    }),
  ).toHaveCount(0);
  let e = await evidence(page);
  const f = e.refunds.find((x: any) => x.reservationId === "timeout");
  expect(e.calls).toHaveLength(1);
  expect(e.ledger).toHaveLength(1);
  const ac = await browser.newContext(),
    admin = await ac.newPage();
  await login(admin, "operator-a", "/admin?reservation=timeout");
  await expect(dialog(admin)).toContainText("Refund reconciling");
  await expect(
    dialog(admin).getByRole("button", { name: "Request refund", exact: true }),
  ).toHaveCount(0);
  await admin.screenshot({
    path: info.outputPath("timeout-reconciling.png"),
    fullPage: true,
  });
  await dialog(admin)
    .getByRole("button", { name: "Check refund status", exact: true })
    .click();
  await canonical(admin, "timeout", "refunded");
  await expect(dialog(admin)).toContainText(
    "The payment provider confirmed the deposit refund.",
  );
  e = await evidence(admin);
  const done = e.refunds.find((x: any) => x.reservationId === "timeout");
  expect(done.id).toBe(f.id);
  expect(done.status).toBe("succeeded");
  expect(done.providerRefundId).toBe(e.ledger[0].id);
  expect(done.confirmedAt).toBeTruthy();
  expect(e.calls).toHaveLength(1);
  expect(e.ledger).toHaveLength(1);
  await admin.reload();
  await expect(dialog(admin)).toContainText(
    "The payment provider confirmed this refund.",
  );
  await page.reload();
  await expect(row(page, "timeout")).toHaveAttribute(
    "data-deposit-state",
    "refunded",
  );
  await ac.close();
});

test("concurrent parent and operator refund pays once with duplicate activation guarded", async ({
  page,
  browser,
  request,
}, info) => {
  await login(page, "parent-a", "/parent");
  await heldStart(page, "concurrent");
  const ac = await browser.newContext(),
    admin = await ac.newPage();
  await login(admin, "operator-a", "/admin?reservation=concurrent");
  await dialog(admin)
    .getByRole("textbox")
    .fill("Concurrent parent and operator request");
  await control(request, { modes: { pi_d06_concurrent: "hold" } });
  await beginParent(page, "concurrent");
  await dialog(page)
    .getByRole("button", { name: "Request refund", exact: true })
    .click();
  await expect
    .poll(async () => (await evidence(page)).held)
    .toContain("pi_d06_concurrent");
  await expect(
    dialog(page).getByRole("button", { name: "Checking…", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await dialog(admin)
    .getByRole("button", { name: "Request refund", exact: true })
    .click();
  await expect(dialog(admin)).toContainText("Refund pending");
  await expect(
    dialog(admin).getByRole("button", { name: "Request refund", exact: true }),
  ).toHaveCount(0);
  let e = await evidence(page);
  expect(e.calls).toHaveLength(1);
  expect(
    e.refunds.filter((x: any) => x.reservationId === "concurrent"),
  ).toHaveLength(1);
  expect(
    e.events.filter(
      (x: any) => x.method === "POST" && x.path.endsWith("/concurrent/refund"),
    ),
  ).toHaveLength(2);
  const id = e.refunds.find((x: any) => x.reservationId === "concurrent").id;
  await control(request, { release: ["pi_d06_concurrent"] });
  await canonical(page, "concurrent", "refunded");
  await expect(row(page, "concurrent")).toHaveAttribute(
    "data-deposit-state",
    "refunded",
  );
  await dialog(admin)
    .getByRole("button", { name: "Refresh status", exact: true })
    .click();
  await expect(dialog(admin)).toContainText(
    "The payment provider confirmed this refund.",
  );
  e = await evidence(page);
  expect(e.ledger).toHaveLength(1);
  expect(e.calls).toHaveLength(1);
  expect(e.refunds.find((x: any) => x.reservationId === "concurrent").id).toBe(
    id,
  );
  expect(
    e.refunds.find((x: any) => x.reservationId === "concurrent"),
  ).toMatchObject({
    amountCents: 10000,
    currency: "USD",
    status: "succeeded",
    providerRefundId: e.ledger[0].id,
  });
  await page.reload();
  await expect(row(page, "concurrent")).toHaveAttribute(
    "data-deposit-state",
    "refunded",
  );
  await admin.screenshot({
    path: info.outputPath("concurrent-confirmed.png"),
    fullPage: true,
  });
  await ac.close();
});

test("unauthorized operator cannot initiate a provider operation", async ({
  page,
}) => {
  await login(page, "operator-denied", "/admin?reservation=held");
  expect((await evidence(page)).session).toMatchObject({
    id: "operator-denied",
    manage: false,
    role: "support",
  });
  await expect(dialog(page)).toContainText("Deposit held");
  await expect(dialog(page).getByRole("textbox")).toHaveCount(0);
  await expect(
    dialog(page).getByRole("button", { name: "Request refund", exact: true }),
  ).toHaveCount(0);
  const status = await page.evaluate(
    async () =>
      (
        await fetch(
          "/api/bff/admin/api/admin-svc/pad-waitlist/reservations/held/refund",
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ reason: "Denied operator negative probe" }),
          },
        )
      ).status,
  );
  expect(status).toBe(403);
  const e = await evidence(page);
  expect(e.calls).toHaveLength(0);
  expect(e.ledger).toHaveLength(0);
  expect(e.refunds.filter((x: any) => x.reservationId === "held")).toHaveLength(
    0,
  );
});

test("late parent read cannot repaint parent A rows under B and operational failure is not empty", async ({
  page,
  request,
}) => {
  await login(page, "parent-a", "/parent");
  await expect(row(page, "completion")).toBeVisible();
  await control(request, { readHold: true });
  await page
    .getByRole("button", { name: "Refresh status", exact: true })
    .click();
  await expect
    .poll(async () => (await evidence(page)).heldReads)
    .toBeGreaterThan(0);
  const outstanding = (await evidence(page)).events.at(-1);
  expect(outstanding.actor).toBe("parent-a");
  await control(request, { readHold: false });
  await page.evaluate(() => {
    (window as any).__wrongPaints = [];
    new MutationObserver(() => {
      const actor =
        document.querySelector('[data-testid="identity"]')?.textContent ?? "";
      if (
        actor.startsWith("parent-b") &&
        Array.from(document.querySelectorAll("article")).some(
          (a) => !a.textContent?.includes("RSV-D06-OTHER ·"),
        )
      )
        (window as any).__wrongPaints.push(
          document.querySelector("main")?.textContent,
        );
    }).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  });
  await page.getByRole("button", { name: "parent-b", exact: true }).click();
  await expect(page.getByTestId("identity")).toContainText("parent-b");
  expect((await evidence(page)).session.email).toBe("other@example.com");
  await expect(row(page, "completion")).toHaveCount(0);
  await control(request, { releaseReads: true });
  await expect(row(page, "other")).toBeVisible();
  await expect(row(page, "completion")).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__wrongPaints)).toEqual([]);
  expect(
    (await evidence(page)).events.some(
      (x: any) => x.actor === "parent-b" && x.method === "GET",
    ),
  ).toBeTruthy();
  await control(request, { readMode: "failed" });
  await page
    .getByRole("button", { name: "Refresh status", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Deposit status unavailable",
  );
  await expect(page.getByText("No deposits yet", { exact: true })).toHaveCount(
    0,
  );
  await expect(page.locator("article")).toHaveCount(0);
  await control(request, { readMode: "ready" });
  await page
    .getByRole("button", { name: "Refresh status", exact: true })
    .click();
  await expect(row(page, "other")).toBeVisible();
});

test("late operator read cannot repaint another reservation or actor draft", async ({
  page,
  request,
}) => {
  await login(page, "operator-a", "/admin?reservation=held");
  await dialog(page).getByRole("textbox").fill("Operator A held-only draft");
  await control(request, { readHold: true });
  await dialog(page)
    .getByRole("button", { name: "Refresh status", exact: true })
    .click();
  await expect.poll(async () => (await evidence(page)).heldReads).toBe(1);
  expect((await evidence(page)).events.at(-1).actor).toBe("operator-a");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await control(request, { readHold: false });
  await page.getByRole("button", { name: "operator-b", exact: true }).click();
  await expect(page.getByTestId("identity")).toContainText("operator-b");
  expect((await evidence(page)).session.id).toBe("operator-b");
  await page
    .locator('tr[tabindex="0"]')
    .filter({ has: page.getByText("Refund failed", { exact: true }) })
    .click();
  await expect(page).toHaveURL(/reservation=refund_failed/);
  await expect(dialog(page)).not.toContainText("Operator A held-only draft");
  await control(request, { releaseReads: true });
  await expect(dialog(page)).toContainText(
    "Reservation reference: refund_failed",
  );
  await expect(dialog(page)).not.toContainText("Reservation reference: held");
  await expect(dialog(page).getByRole("textbox")).toHaveValue("");
});

test("admin 504 response fault rereads real reconciling operation and preserves scoped draft", async ({
  page,
  request,
}, info) => {
  await login(page, "operator-a", "/admin?reservation=timeout");
  await heldStart(page, "timeout");
  await control(request, { modes: { pi_d06_timeout: "timeout" } });
  // Only the proxy response is fault-injected: the real service runs and persists
  // first. This supplements, not replaces, the real-service acceptance tests.
  await page.route("**/reservations/timeout/refund", async (route) => {
    await route.fetch();
    await route.fulfill({
      status: 504,
      contentType: "application/json",
      body: JSON.stringify({ status: "unknown", reread: true }),
    });
  });
  const draft = "Provider uncertainty must preserve this audit draft";
  await dialog(page).getByRole("textbox").fill(draft);
  await dialog(page)
    .getByRole("button", { name: "Request refund", exact: true })
    .click();
  await canonical(page, "timeout", "refund_reconciling");
  await expect(dialog(page)).toContainText("Refund reconciling");
  await expect(
    dialog(page).getByRole("button", { name: "Request refund", exact: true }),
  ).toHaveCount(0);
  await expect(dialog(page).getByRole("textbox")).toHaveValue(draft);
  await expect(
    dialog(page).getByRole("button", {
      name: "Check refund status",
      exact: true,
    }),
  ).toBeEnabled();
  const e = await evidence(page);
  expect(e.calls).toHaveLength(1);
  const write = e.events.findIndex((x: any) => x.method === "POST");
  expect(
    e.events.slice(write + 1).some((x: any) => x.method === "GET"),
  ).toBeTruthy();
  await page.reload();
  await expect(dialog(page)).toContainText("Refund reconciling");
  await expect(dialog(page).getByRole("textbox")).toHaveValue(draft);
  await page.screenshot({
    path: info.outputPath("admin-504-reread-draft.png"),
    fullPage: true,
  });
});

for (const width of [390, 834, 1440])
  test(`responsive keyboard dialog and accessibility at ${width}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 1000 });
    await login(page, "parent-a", "/parent");
    await expect(row(page, "completion")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await page.screenshot({
      path: info.outputPath(`parent-${width}.png`),
      fullPage: true,
    });
    await row(page, "completion")
      .getByRole("button", { name: "Request refund", exact: true })
      .focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await visibleFocus(page);
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toBeVisible();
    const parentTargets = await page
      .locator(
        'section[aria-label="AIVO Pad deposits"] button, [role="dialog"] button',
      )
      .evaluateAll((es) =>
        es.map((e) => ({
          text: e.textContent || e.getAttribute("aria-label"),
          width: e.getBoundingClientRect().width,
          height: e.getBoundingClientRect().height,
        })),
      );
    await info.attach("parent-targets", {
      body: JSON.stringify(parentTargets),
      contentType: "application/json",
    });
    for (const target of parentTargets) {
      expect(target.width).toBeGreaterThanOrEqual(24);
      expect(target.height).toBeGreaterThanOrEqual(24);
    }
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press("Tab");
      expect(
        await dialog(page).evaluate((d) => d.contains(document.activeElement)),
      ).toBeTruthy();
      await visibleFocus(page);
    }
    const parentAxe = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .analyze();
    await info.attach("axe-parent-dialog", {
      body: JSON.stringify(parentAxe.violations, null, 2),
      contentType: "application/json",
    });
    expect(
      parentAxe.violations.filter((v) =>
        ["serious", "critical"].includes(v.impact ?? ""),
      ),
    ).toEqual([]);
    await page.screenshot({
      path: info.outputPath(`parent-modal-focus-${width}.png`),
    });
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(
      row(page, "completion").getByRole("button", {
        name: "Request refund",
        exact: true,
      }),
    ).toBeFocused();
    await page.evaluate(
      () => (document.documentElement.style.fontSize = "200%"),
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await page.screenshot({
      path: info.outputPath(`parent-text200-${width}.png`),
    });
    await page.evaluate(() => (document.documentElement.style.fontSize = ""));
    await login(page, "operator-a", "/admin");
    const held =
      width < 768
        ? page
            .getByRole("listitem")
            .filter({ has: page.getByText("Deposit held", { exact: true }) })
            .first()
            .getByRole("button", { name: /^Open / })
        : page
            .locator('tr[tabindex="0"]')
            .filter({ has: page.getByText("Deposit held", { exact: true }) })
            .filter({ visible: true })
            .first();
    await held.focus();
    await page.keyboard.press("Enter");
    await expect(dialog(page)).toContainText("Reservation reference: held");
    await expect(page).toHaveURL(/reservation=held/);
    const reason = dialog(page).getByRole("textbox");
    await reason.fill("Keyboard focus and dialog containment");
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press("Tab");
      expect(
        await dialog(page).evaluate((d) => d.contains(document.activeElement)),
      ).toBeTruthy();
      await visibleFocus(page);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    expect(
      await page.evaluate(
        () => matchMedia("(prefers-reduced-motion: reduce)").matches,
      ),
    ).toBeTruthy();
    const targets = await dialog(page)
      .getByRole("button")
      .evaluateAll((es) =>
        es.map((e) => ({
          text: e.textContent,
          ...{
            width: e.getBoundingClientRect().width,
            height: e.getBoundingClientRect().height,
          },
        })),
      );
    await info.attach("dialog-targets", {
      body: JSON.stringify(targets),
      contentType: "application/json",
    });
    for (const target of targets) {
      expect(target.width).toBeGreaterThanOrEqual(24);
      expect(target.height).toBeGreaterThanOrEqual(24);
    }
    const axe = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .analyze();
    await info.attach("axe-dialog", {
      body: JSON.stringify(axe.violations, null, 2),
      contentType: "application/json",
    });
    expect(
      axe.violations.filter((v) =>
        ["serious", "critical"].includes(v.impact ?? ""),
      ),
    ).toEqual([]);
    await page.screenshot({
      path: info.outputPath(`admin-dialog-${width}.png`),
      fullPage: true,
    });
    await page.evaluate(
      () => (document.documentElement.style.fontSize = "200%"),
    );
    const reflow = await page.evaluate(() => ({
      viewport: innerWidth,
      scroll: document.documentElement.scrollWidth,
      active: document.activeElement?.textContent,
      overflow: Array.from(document.querySelectorAll("body *"))
        .map((e) => ({
          tag: e.tagName,
          cls: e.className,
          right: e.getBoundingClientRect().right,
          width: e.getBoundingClientRect().width,
          height: e.getBoundingClientRect().height,
        }))
        .filter((x) => x.right > innerWidth + 1 && x.width > 0 && x.height > 0)
        .slice(0, 10),
    }));
    expect(reflow.scroll, JSON.stringify(reflow)).toBeLessThanOrEqual(
      reflow.viewport,
    );
    await reason.scrollIntoViewIfNeeded();
    await expect(reason).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`admin-text200-${width}.png`),
      fullPage: true,
    });
    await page.evaluate(() => (document.documentElement.style.fontSize = ""));
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(held).toBeFocused();
  });
