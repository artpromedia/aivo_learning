import { randomUUID } from "node:crypto";
import { test, expect, type Page, type Route } from "@playwright/test";
import { roleContext } from "../../utils/session";

/**
 * Journey therapist-authorized-learner-access (e2e/journeys/journey-manifest.yaml):
 * the therapist workspace lists only the learners a grant authorizes, reads
 * the session-note history, files a note — and a failed filing keeps the
 * draft, whose retry reuses the SAME idempotency key; a grant without the
 * clinical notes capability locks the composer; an empty caseload is honest;
 * a parent cannot open the workspace.
 *
 * Evidence class (the teacher-parity CLIENT-CONTRACT convention): the real
 * therapist shell, TherapistScopeProvider, caseload and notes pages run in a
 * browser; family-svc's access, caseload, session and session-note wires are
 * served at the BFF seam in the service's shapes. Server-side authorization
 * and note versioning are pinned by family-svc's own suites.
 */

const LEARNER = randomUUID();
const OTHER_LEARNER = randomUUID();
const SESSION = randomUUID();
const EXISTING_NOTE = "Worked on /s/ blends; strong carry-over at home.";

type Wire = { grantPerms: string[]; empty?: boolean; failFirstSave?: boolean };

async function serveTherapistWire(page: Page, wire: Wire) {
  const saves: Array<Record<string, unknown>> = [];
  let failNext = !!wire.failFirstSave;
  await page.route("**/api/bff/family/**", async (route: Route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const json = (status: number, body: unknown) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path.endsWith("/api/access/learners")) {
      return json(200, {
        learners: wire.empty ? [] : [{ learnerId: LEARNER, relationship: "parent_invited_therapist", status: "ACCEPTED" }],
      });
    }
    if (path.endsWith("/api/access/caseload/me")) return json(200, { caseload: [] });
    if (path.endsWith(`/api/access/learner/${LEARNER}/effective`)) {
      return json(200, {
        grants: [
          {
            id: randomUUID(),
            learnerId: LEARNER,
            relationship: "parent_invited_therapist",
            status: "ACCEPTED",
            organizationId: null,
            permissions: wire.grantPerms,
            grantedBy: "Sarah",
            userId: "ppl-reyes",
            effectiveAt: new Date().toISOString(),
            expiresAt: null,
          },
        ],
      });
    }
    if (path.endsWith("/api/family/therapist/caseload")) {
      // The caseload read names the client; the grant decides who is listed.
      return json(200, [
        { id: LEARNER, name: "Maya Rivera", initials: "MR", avatarColor: "#7C3AED", focus: "Articulation", hasIep: true, masteryPct: null, masteryLevel: null, provisioning: "parent", goalsCount: 2, nextSession: "Tue 10:00" },
        { id: OTHER_LEARNER, name: "Unlinked Child", initials: "UC", avatarColor: "#0D9488", focus: "Fluency", hasIep: false, masteryPct: null, masteryLevel: null, provisioning: "parent", goalsCount: 1, nextSession: "Wed 09:00" },
      ]);
    }
    if (path.endsWith("/api/family/therapist/sessions")) {
      const start = new Date(Date.now() - 3_600_000).toISOString();
      return json(200, [
        { id: SESSION, learnerId: LEARNER, title: "Speech session", kind: "therapy", discipline: "SLP", startsAt: start, endsAt: new Date().toISOString(), hasNote: true },
      ]);
    }
    if (path.endsWith("/api/family/therapist/session-notes") && req.method() === "GET") {
      if (url.searchParams.get("sessionId") !== SESSION) return json(200, []);
      const now = new Date().toISOString();
      return json(200, [
        { id: randomUUID(), sessionId: SESSION, learnerId: LEARNER, authorUserId: "ppl-reyes", authorLinkId: null, state: "final", visibility: "care_team", body: EXISTING_NOTE, structured: {}, version: 1, supersedesId: null, createdAt: now, updatedAt: now },
      ]);
    }
    if (path.endsWith("/api/family/therapist/session-notes") && req.method() === "POST") {
      const body = req.postDataJSON() as Record<string, unknown>;
      saves.push(body);
      if (failNext) {
        failNext = false;
        return json(503, { error: "family-svc unavailable" });
      }
      const now = new Date().toISOString();
      return json(201, {
        note: { id: randomUUID(), sessionId: SESSION, learnerId: LEARNER, authorUserId: "ppl-reyes", authorLinkId: null, state: body.state, visibility: "care_team", body: body.body, structured: {}, version: 2, supersedesId: null, createdAt: now, updatedAt: now },
        clearedNotesDue: false,
        deduped: false,
      });
    }
    return json(503, { error: `not served by this harness: ${req.method()} ${path}` });
  });
  return saves;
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

test("the caseload lists only the learner the grant authorizes", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "therapist");
  const page = await context.newPage();
  await serveTherapistWire(page, { grantPerms: ["therapist.notes.write"] });
  await page.goto("/therapist/caseload");
  await expect(page.getByRole("heading", { level: 1, name: "My caseload" })).toBeVisible();
  await expect(page.getByText("Maya Rivera")).toBeVisible();
  await expect(page.getByText("Unlinked Child")).toHaveCount(0);
  await context.close();
});

test("the notes workspace reads the session-note history; a failed filing keeps the draft and the retry reuses its key", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "therapist");
  const page = await context.newPage();
  const saves = await serveTherapistWire(page, { grantPerms: ["therapist.notes.write"], failFirstSave: true });
  await page.goto("/therapist/notes");
  await expect(page.getByText("For learner Maya Rivera")).toBeVisible();
  await expect(page.getByText("Note history")).toBeVisible();
  await expect(page.getByText(EXISTING_NOTE)).toBeVisible();

  const text = "Session 2: /s/ blends at word level, 80% accuracy.";
  const note = page.locator("#therapy-note");
  await note.fill(text);
  await page.getByRole("button", { name: "File amendment" }).click();
  await expect(page.locator("form").getByRole("alert")).toBeVisible();
  await expect(note).toHaveValue(text);

  await page.getByRole("button", { name: "File amendment" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  expect(saves).toHaveLength(2);
  expect(saves[1]).toMatchObject({ sessionId: SESSION, learnerId: LEARNER, body: text, state: "final", baseVersion: 1 });
  expect(saves[1].clientRequestId).toBe(saves[0].clientRequestId);
  await context.close();
});

test("a grant without the clinical notes capability locks the composer", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "therapist");
  const page = await context.newPage();
  const saves = await serveTherapistWire(page, { grantPerms: ["therapist.progress.view"] });
  await page.goto("/therapist/notes");
  await expect(page.getByText("Notes are not part of your current grant")).toBeVisible();
  await expect(page.locator("#therapy-note")).toHaveCount(0);
  expect(saves).toEqual([]);
  await context.close();
});

test("an empty caseload renders the honest no-caseload state", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "therapist");
  const page = await context.newPage();
  await serveTherapistWire(page, { grantPerms: [], empty: true });
  await page.goto("/therapist/caseload");
  await expect(page.getByText("No caseload yet")).toBeVisible();
  await expect(page.getByText("Maya Rivera")).toHaveCount(0);
  await context.close();
});

test("a parent session cannot open the therapist workspace", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "parent");
  const page = await context.newPage();
  await serveTherapistWire(page, { grantPerms: ["therapist.notes.write"] });
  await page.goto("/therapist/notes");
  await expect(page.getByText("You don’t have access to this area")).toBeVisible();
  await expect(page.locator("#therapy-note")).toHaveCount(0);
  await context.close();
});
