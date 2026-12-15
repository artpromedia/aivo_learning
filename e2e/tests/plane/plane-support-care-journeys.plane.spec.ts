import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { mintPlaneSession, PLANE_SESSION_COOKIE, type PlaneRole } from "../../utils/plane-session";

/**
 * D18 Phase B Step 1 — Hermetic Support & Customer Care journeys under `e2e/tests/plane`.
 *
 * Runs against the local fixture console (`plane` on :3200, zero external
 * services, zero staging, `--retries=0`) with a stateful in-memory BFF stub
 * over `/api/bff/admin/api/admin-svc/support/tickets/**` so the real
 * `SupportPage`, `StatStrip`, `AdminDataGrid`, `SupportClient`, and
 * `CaseDrawer` execute end-to-end in Chromium.
 *
 * Covers the live console journeys on `2e485fc6`:
 *   - Support: counts (`StatStrip`), open a case from the grid, assign to self
 *     (sending `assigneeId` + `expectedVersion`), post an internal note and see
 *     it render in the case activity timeline, and access `/platform/impersonation`.
 *   - Customer Care: the same counts, open, assign, and internal-note journey,
 *     PLUS zero support-view / impersonation control anywhere (sidebar, page,
 *     and open case drawer) and in-place HTTP 403 on `/platform/impersonation`.
 *
 * Note: Customer-visible reply, Finance hand-off creation, and Finance's
 * inbound hand-off queue extend this spec once Devin's Proposal 2 and Codex's
 * Phase B support/finance screens land on the branch.
 */

interface StubComment {
  id: string;
  authorEmail: string;
  authorRole: string;
  body: string;
  kind: "comment" | "event";
  createdAt: string;
}

interface StubTicket {
  id: string;
  subject: string;
  tenantId: string;
  priority: "low" | "normal" | "high" | "urgent";
  status: "open" | "in_progress" | "escalated" | "resolved" | "closed";
  assigneeId: string | null;
  body: string;
  resolution: string | null;
  userId: string;
  createdAt: string;
  updatedAt: string;
  version: string;
}

async function signInAs(context: BrowserContext, baseURL: string, role: PlaneRole): Promise<void> {
  await context.addCookies([
    {
      name: PLANE_SESSION_COOKIE,
      value: mintPlaneSession(role),
      url: baseURL,
      httpOnly: true,
      sameSite: "Strict" as const,
    },
  ]);
}

async function installHermeticSupportBff(page: Page, actorRole: "SUPPORT" | "CUSTOMER_CARE") {
  let versionSeq = 1;
  let commentSeq = 1;
  const ticket: StubTicket = {
    id: "case-e2e-0001-0000-0000-000000000001",
    subject: "Parent cannot open homework tab",
    tenantId: "tenant-oak-family",
    priority: "high",
    status: "open",
    assigneeId: null,
    body: "Parent reports the homework screen stays blank after signing in.",
    resolution: null,
    userId: "parent-oak-1",
    createdAt: "2026-12-14T18:00:00.000Z",
    updatedAt: "2026-12-14T18:10:00.000Z",
    version: "v1",
  };
  const comments: StubComment[] = [
    {
      id: "evt-created-1",
      authorEmail: "system@aivo.internal",
      authorRole: "SYSTEM",
      body: "Case created from help center intake",
      kind: "event",
      createdAt: "2026-12-14T18:00:00.000Z",
    },
  ];
  const capturedPatches: Array<Record<string, unknown>> = [];
  const capturedComments: Array<Record<string, unknown>> = [];

  await page.route("**/api/bff/admin/api/admin-svc/support/tickets**", async (route) => {
    const req = route.request();
    const method = req.method().toUpperCase();
    const url = new URL(req.url());
    const pathname = url.pathname;

    // POST .../tickets/:id/comments
    if (method === "POST" && pathname.endsWith("/comments")) {
      const payload = req.postDataJSON() as { body?: string };
      capturedComments.push(payload);
      const created: StubComment = {
        id: `cmt-e2e-${commentSeq++}`,
        authorEmail: `${actorRole.toLowerCase()}@aivo.internal`,
        authorRole: actorRole,
        body: String(payload?.body ?? ""),
        kind: "comment",
        createdAt: "2026-12-14T20:15:00.000Z",
      };
      comments.push(created);
      versionSeq += 1;
      ticket.version = `v${versionSeq}`;
      ticket.updatedAt = created.createdAt;
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ comment: created }),
      });
      return;
    }

    // PATCH .../tickets/:id
    if (method === "PATCH" && pathname.includes(`/tickets/${ticket.id}`)) {
      const payload = req.postDataJSON() as Record<string, unknown>;
      capturedPatches.push(payload);
      if ("assigneeId" in payload) {
        ticket.assigneeId = (payload.assigneeId as string | null) ?? null;
      }
      if (typeof payload.status === "string") {
        ticket.status = payload.status as StubTicket["status"];
      }
      if (typeof payload.priority === "string") {
        ticket.priority = payload.priority as StubTicket["priority"];
      }
      versionSeq += 1;
      ticket.version = `v${versionSeq}`;
      ticket.updatedAt = "2026-12-14T20:12:00.000Z";
      comments.push({
        id: `evt-patch-${versionSeq}`,
        authorEmail: `${actorRole.toLowerCase()}@aivo.internal`,
        authorRole: actorRole,
        body: ticket.assigneeId ? `Assigned to ${ticket.assigneeId}` : "Unassigned",
        kind: "event",
        createdAt: ticket.updatedAt,
      });
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ticket }),
      });
      return;
    }

    // GET .../tickets/:id
    if (method === "GET" && pathname.endsWith(`/tickets/${ticket.id}`)) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ticket, comments }),
      });
      return;
    }

    // GET .../tickets (grid list)
    if (method === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          tickets: [ticket],
          items: [ticket],
          total: 1,
          nextCursor: null,
        }),
      });
      return;
    }

    await route.continue();
  });

  return { ticket, capturedPatches, capturedComments };
}

/** The four summary tiles of the support queue, by their `data-stat` key. */
const SUMMARY_TILES = ["open", "escalated", "urgent", "closed"] as const;

/**
 * A case in the queue, found by the fixture's own subject. A pointer opens the
 * case by clicking the row (its first cell here); the button inside that cell
 * is the keyboard and screen-reader control and sits under the cell's content,
 * so a pointer click aimed at it never lands.
 */
const caseRow = (page: Page, subject: string) => page.getByRole("row").filter({ hasText: subject });
const openCase = (page: Page, subject: string) => caseRow(page, subject).getByRole("cell").first().click();

test.describe("D18 Phase B Step 1 — Hermetic Support & Customer Care journeys", () => {
  test("Support: sees counts, opens a case, assigns to self, adds an internal note, and reaches impersonation", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await signInAs(context, baseURL!, "SUPPORT");
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const bff = await installHermeticSupportBff(page, "SUPPORT");

    try {
      const res = await page.goto("/platform/support", { waitUntil: "domcontentloaded" });
      expect(res?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1, name: "Platform support" })).toBeVisible();

      // Counts strip renders all four support summary tiles, each qualified as
      // a count over the newest 50 cases (the sample, not the whole queue).
      for (const id of SUMMARY_TILES) {
        await expect(page.locator(`[data-stat="${id}"]`)).toBeVisible();
        await expect(page.locator(`[data-stat="${id}"] [data-stat-foot]`)).toContainText("50");
      }

      // Open the case from the grid into the drawer.
      await expect(caseRow(page, bff.ticket.subject)).toBeVisible();
      await openCase(page, bff.ticket.subject);

      const drawer = page.getByRole("dialog");
      await expect(drawer).toBeVisible();
      await expect(drawer.getByRole("heading", { name: bff.ticket.subject })).toBeVisible();
      await expect(drawer.locator('li[data-kind="request"]')).toContainText(bff.ticket.body);

      // Assign case to self and verify expectedVersion + disabled state after assignment.
      const assignBtn = drawer.getByRole("button", { name: "Assign to me" });
      await expect(assignBtn).toBeEnabled();
      await assignBtn.click();

      await expect(assignBtn).toBeDisabled();
      await expect(drawer.getByRole("button", { name: "Unassign" })).toBeEnabled();
      expect(bff.capturedPatches.length).toBeGreaterThanOrEqual(1);
      expect(bff.capturedPatches[0]).toMatchObject({
        assigneeId: expect.any(String),
        expectedVersion: "v1",
      });

      // Add an internal note and verify it renders in the case activity timeline.
      const noteText = "Verified learner session cookie; waiting on parent confirmation.";
      const commentBox = drawer.getByPlaceholder("Add an internal comment");
      await commentBox.fill(noteText);
      await drawer.getByRole("button", { name: "Post comment" }).click();

      await expect(drawer.locator('li[data-kind="note"]', { hasText: noteText })).toBeVisible();
      await expect(commentBox).toHaveValue("");
      expect(bff.capturedComments).toContainEqual({ body: noteText });

      // Support keeps access to the Impersonation console.
      const impRes = await page.goto("/platform/impersonation", { waitUntil: "domcontentloaded" });
      expect(impRes?.status()).toBe(200);
      await expect(page.getByTestId("platform-denied-state")).toHaveCount(0);

      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }
  });

  test("Customer Care: sees counts, opens/assigns/notes a case, and has zero support-view control anywhere", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await signInAs(context, baseURL!, "CUSTOMER_CARE");
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const bff = await installHermeticSupportBff(page, "CUSTOMER_CARE");

    try {
      const res = await page.goto("/platform/support", { waitUntil: "domcontentloaded" });
      expect(res?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1, name: "Platform support" })).toBeVisible();

      // Counts strip renders cleanly.
      for (const id of SUMMARY_TILES) {
        await expect(page.locator(`[data-stat="${id}"]`)).toBeVisible();
      }

      // Zero support-view or impersonation links/buttons anywhere on the page or sidebar.
      await expect(page.locator('a[href*="/platform/impersonation"]')).toHaveCount(0);
      await expect(page.getByRole("link", { name: /impersonat|support view|view as/i })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /impersonat|support view|view as/i })).toHaveCount(0);

      // Open the case, assign to self, and add an internal note.
      await openCase(page, bff.ticket.subject);
      const drawer = page.getByRole("dialog");
      await expect(drawer).toBeVisible();

      // Zero support-view controls inside the open case drawer either.
      await expect(drawer.getByRole("link", { name: /impersonat|support view|view as/i })).toHaveCount(0);
      await expect(drawer.getByRole("button", { name: /impersonat|support view|view as/i })).toHaveCount(0);

      const assignBtn = drawer.getByRole("button", { name: "Assign to me" });
      await assignBtn.click();
      await expect(assignBtn).toBeDisabled();

      const careNote = "Care agent reviewed onboarding state; no impersonation needed.";
      const commentBox = drawer.getByPlaceholder("Add an internal comment");
      await commentBox.fill(careNote);
      await drawer.getByRole("button", { name: "Post comment" }).click();
      await expect(drawer.locator('li[data-kind="note"]', { hasText: careNote })).toBeVisible();

      // Direct load of /platform/impersonation returns HTTP 403 in place.
      const impRes = await page.goto("/platform/impersonation", { waitUntil: "domcontentloaded" });
      expect(impRes?.status()).toBe(403);
      expect(new URL(page.url()).pathname).toBe("/platform/impersonation");
      await expect(page.getByTestId("platform-denied-state")).toBeVisible();

      expect(pageErrors).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
