import { randomUUID } from "node:crypto";
import { test, expect, type Page, type Route } from "@playwright/test";
import { roleContext } from "../../utils/session";

/**
 * Journey caregiver-restricted-section (e2e/journeys/journey-manifest.yaml):
 * a caregiver's access to /caregiver/reports is decided by the parent's
 * grant. With caregiver.reports.view the reports render; without it direct
 * navigation lands on the grant-boundary explanation and the reports are
 * never fetched; a failed grant check fails CLOSED; parent-only surfaces stay
 * out of reach.
 *
 * Evidence class (the teacher-parity CLIENT-CONTRACT convention): the real
 * caregiver shell, CaregiverScopeProvider and PermissionGuarded run in a
 * browser; family-svc's access wire (GET /api/access/learners,
 * /api/access/learner/:id/effective) and learner reads are served at the BFF
 * seam in the service's shapes. Grant issuance and enforcement server-side
 * are pinned by family-svc's own access-grant suite.
 */

const LEARNER = randomUUID();
const REPORT_TITLE = "Autumn progress report";

function grant(permissions: string[]) {
  return {
    id: randomUUID(),
    learnerId: LEARNER,
    relationship: "caregiver",
    status: "ACCEPTED",
    organizationId: null,
    permissions,
    grantedBy: "Sarah",
    userId: "ppl-lee",
    effectiveAt: new Date().toISOString(),
    expiresAt: null,
  };
}

async function serveCaregiverWire(page: Page, effective: "granted" | "withheld" | "fails") {
  const reportReads: string[] = [];
  await page.route("**/api/bff/family/**", async (route: Route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const json = (status: number, body: unknown) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path.endsWith("/api/access/learners")) {
      return json(200, { learners: [{ learnerId: LEARNER, relationship: "caregiver", status: "ACCEPTED" }] });
    }
    if (path.endsWith(`/api/access/learner/${LEARNER}/effective`)) {
      if (effective === "fails") return json(500, { error: "grant check failed" });
      const perms = ["caregiver.dashboard.view", ...(effective === "granted" ? ["caregiver.reports.view"] : [])];
      return json(200, { grants: [grant(perms)] });
    }
    if (path.endsWith(`/api/family/learners/${LEARNER}/detail`)) {
      return json(200, { id: LEARNER, name: "Maya Rivera", firstName: "Maya", lastName: "Rivera" });
    }
    if (path.endsWith(`/api/family/learners/${LEARNER}/reports`)) {
      reportReads.push(path);
      return json(200, [
        { id: randomUUID(), learnerId: LEARNER, title: REPORT_TITLE, type: "progress", generatedAt: new Date().toISOString() },
      ]);
    }
    return json(503, { error: `not served by this harness: ${req.method()} ${path}` });
  });
  return reportReads;
}

let appUp = false;
test.beforeAll(async ({ request }) => {
  try {
    appUp = (await request.get("/api/health")).ok();
  } catch {
    appUp = false;
  }
});
test.beforeEach(() => {
  test.skip(!appUp, "apps/web not reachable (webServer not booted / E2E_BASE_URL down)");
});

test("a grant that carries caregiver.reports.view renders the reports section", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "caregiver");
  const page = await context.newPage();
  const reads = await serveCaregiverWire(page, "granted");
  await page.goto("/caregiver/reports");
  await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
  await expect(page.getByText(REPORT_TITLE)).toBeVisible();
  await expect(page.getByText("This isn’t shared with you")).toHaveCount(0);
  expect(reads.length).toBeGreaterThan(0);
  await context.close();
});

test("direct navigation to the withheld section explains the grant boundary and never reads the reports", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "caregiver");
  const page = await context.newPage();
  const reads = await serveCaregiverWire(page, "withheld");
  await page.goto("/caregiver/reports");
  await expect(page.getByRole("status").filter({ hasText: "This isn’t shared with you" })).toBeVisible();
  await expect(page.getByText("The parent who invited you hasn’t granted you access to this.")).toBeVisible();
  await expect(page.getByText(REPORT_TITLE)).toHaveCount(0);
  expect(reads).toEqual([]);
  await context.close();
});

test("a failed grant check fails CLOSED — the withheld section never renders", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "caregiver");
  const page = await context.newPage();
  const reads = await serveCaregiverWire(page, "fails");
  await page.goto("/caregiver/reports");
  await expect(page.getByText("This isn’t shared with you")).toBeVisible();
  await expect(page.getByText(REPORT_TITLE)).toHaveCount(0);
  expect(reads).toEqual([]);
  await context.close();
});

test("the caregiver cannot reach parent-only management surfaces", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "caregiver");
  const page = await context.newPage();
  await serveCaregiverWire(page, "granted");
  for (const path of ["/parent/team", "/parent/billing"]) {
    await page.goto(path);
    await expect(page.getByText("You don’t have access to this area")).toBeVisible();
  }
  await context.close();
});
