import {
  test,
  expect,
  request as apiRequest,
  type BrowserContext,
  type Page,
  type Route,
} from "@playwright/test";
import { mintCookie, type Role } from "../../utils/session";
import {
  TEACHER_PARITY_TEACHER,
  applyLocaleCacheCookie,
  describeLocaleState,
  harnessBaseURL,
  pinAccountLocale,
  type AccountLanguageState,
} from "../../utils/locale-fixture";

/**
 * WS5 — web teacher parity journeys (design boards 1b/1c/1d, AC-01..AC-13).
 *
 * Two evidence classes, both against the REAL apps/web build this harness
 * boots (PGlite BFF, minted sessions — the admin-journeys convention):
 *
 *   1. HONEST-HARNESS journeys (no interception): family-svc is not part of
 *      this harness, so the BFF answers 503 SERVICE_UNCONFIGURED — the
 *      teacher surfaces must render their honest, localized error states and
 *      a write must never fake success (no navigation, no invented rows).
 *      RBAC denial for non-teachers is asserted the same way.
 *
 *   2. CLIENT-CONTRACT journeys: the family-svc wire contract (documented in
 *      services/family-svc teacher routes + its own test suite, which runs
 *      the real service against Postgres) is served at the BFF seam via
 *      page.route, so the REAL pages/dialogs execute end to end in a
 *      browser: impact-gated deletion (blocked/two-stage/type-to-confirm),
 *      If-Match headers actually on the wire, 412 re-gating, 403 owner-only,
 *      resolver reseed, max-points ack, dirty guards. This pins the CLIENT
 *      side of the contract; the server side is pinned by
 *      services/family-svc/test/teacher-parity-concurrency.test.ts.
 *
 * Every assertion below names an ENGLISH string, so this suite OWNS its English
 * precondition rather than assuming it. `beforeAll` establishes `en` for the
 * teacher-parity actor through the real account-language contract and refuses to
 * continue unless the server itself reports `effective.uiLocale === "en"`; only
 * then does each context get the `aivo_locale=en` cache cookie. Before that gate
 * existed the suite inherited whatever the last locale test had written: the
 * account-language tier outranks the cookie in `EffectiveLanguageResolver`, so a
 * Spanish row six shards upstream rendered these pages in Spanish and ten of the
 * eleven tests failed on English selectors that were never wrong
 * (docs/e2e/teacher-locale-contamination-reproduction.md).
 *
 * The selectors stay English-only on purpose. Accepting either language would
 * make the suite pass while proving nothing about which language a teacher
 * actually sees.
 */

const SESSION = "aivo_session";

/**
 * The English precondition, proven once per worker before any navigation.
 *
 * Held as the SERVER's answer, not a boolean: `applyLocaleCacheCookie` re-checks it before
 * writing the cache cookie, so a cookie can never be minted against a record that says
 * something else.
 */
let englishPrecondition: AccountLanguageState | null = null;

test.beforeAll(async () => {
  const api = await apiRequest.newContext({ baseURL: harnessBaseURL() });
  try {
    englishPrecondition = await pinAccountLocale(
      api,
      TEACHER_PARITY_TEACHER,
      "en",
      "teacher-parity.ui",
    );
  } finally {
    await api.dispose();
  }
});

async function signInAs(
  context: BrowserContext,
  baseURL: string,
  role: Role,
): Promise<void> {
  // Explicit for the teacher: this suite's actor identity is the thing a locale-mutation
  // test must not share, so it is named here rather than defaulted from the seeded roster.
  const cookie =
    role === "teacher"
      ? mintCookie(role, TEACHER_PARITY_TEACHER.userId)
      : mintCookie(role);
  const [name, value] = cookie.split("=");
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const },
  ]);

  if (role !== "teacher") return;
  if (!englishPrecondition) {
    throw new Error(
      "teacher-parity ran without its English precondition — beforeAll did not complete",
    );
  }
  if (englishPrecondition.effectiveUiLocale !== "en") {
    // Redacted: actor id and locale codes only, never the cookie that was just minted.
    throw new Error(
      `teacher-parity precondition disagrees with canonical state — ` +
        describeLocaleState(TEACHER_PARITY_TEACHER, englishPrecondition),
    );
  }
  await applyLocaleCacheCookie(
    context,
    baseURL,
    "en",
    englishPrecondition,
    TEACHER_PARITY_TEACHER,
  );
}

/* ------------------------------------------------------------------ */
/* Wire fixtures for the client-contract journeys                      */
/* ------------------------------------------------------------------ */

const V1 = "2026-07-30T10:00:00.000Z";
const V2 = "2026-07-31T09:00:00.000Z";

type Quiz = {
  id: string;
  title: string;
  subject: string | null;
  description: string | null;
  status: "draft" | "published" | "archived";
  questionCount: number;
  submissionCount: number;
  learnerCount: number;
  updatedAt: string;
};

function makeQuizzes(): Quiz[] {
  return [
    {
      id: "q-draft",
      title: "Fractions checkpoint",
      subject: "Math",
      description: null,
      status: "draft",
      questionCount: 2,
      submissionCount: 0,
      learnerCount: 0,
      updatedAt: V1,
    },
    {
      id: "q-pub",
      title: "Reading sprint",
      subject: "ELA",
      description: null,
      status: "published",
      questionCount: 2,
      submissionCount: 3,
      learnerCount: 2,
      updatedAt: V1,
    },
    {
      id: "q-arch",
      title: "Legacy quiz",
      subject: null,
      description: null,
      status: "archived",
      questionCount: 1,
      submissionCount: 2,
      learnerCount: 2,
      updatedAt: V1,
    },
  ];
}

function impactOf(q: Quiz) {
  return {
    canDelete: q.status !== "published",
    ...(q.status === "published" ? { reason: "published" } : {}),
    status: q.status,
    questionCount: q.questionCount,
    submissionCount: q.submissionCount,
    learnerCount: q.learnerCount,
    shareLinkActive: q.status === "published",
    updatedAt: q.updatedAt,
    version: q.updatedAt,
  };
}

interface StubState {
  quizzes: Quiz[];
  categories: {
    id: string;
    name: string;
    weight: number;
    sortOrder: number;
    updatedAt: string;
  }[];
  assignments: {
    id: string;
    title: string;
    categoryId: string | null;
    maxPoints: number;
    dueDate: string | null;
    status: string;
    scoredCount: number;
    updatedAt: string;
  }[];
  /** method+path → one-shot override responses (shifted per hit). */
  overrides: Map<string, { status: number; body: unknown }[]>;
  /** every mutating request seen: method, path, if-match header, parsed body. */
  writes: {
    method: string;
    path: string;
    ifMatch: string | null;
    body: unknown;
  }[];
}

function freshState(): StubState {
  return {
    quizzes: makeQuizzes(),
    categories: [
      { id: "c-hw", name: "Homework", weight: 1, sortOrder: 0, updatedAt: V1 },
      { id: "c-ex", name: "Exams", weight: 3, sortOrder: 1, updatedAt: V1 },
    ],
    assignments: [
      {
        id: "a-mid",
        title: "Midterm",
        categoryId: "c-ex",
        maxPoints: 20,
        dueDate: null,
        status: "published",
        scoredCount: 2,
        updatedAt: V1,
      },
    ],
    overrides: new Map(),
    writes: [],
  };
}

/** Serve the family-svc teacher wire contract at the BFF seam. */
async function stubFamily(page: Page, state: StubState): Promise<void> {
  await page.route("**/api/bff/family/**", async (route: Route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api\/bff\/family/, "");
    const method = req.method();
    const json = (status: number, body: unknown) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });

    if (method !== "GET") {
      state.writes.push({
        method,
        path,
        ifMatch: (await req.allHeaders())["if-match"] ?? null,
        body: req.postData() ? JSON.parse(req.postData()!) : null,
      });
    }
    const overrideKey = `${method} ${path}`;
    const queue = state.overrides.get(overrideKey);
    if (queue && queue.length > 0) {
      const next = queue.shift()!;
      return json(next.status, next.body);
    }

    // Quizzes
    if (method === "GET" && path === "/api/family/teacher/quizzes")
      return json(200, { quizzes: state.quizzes });
    let m = path.match(/^\/api\/family\/teacher\/quizzes\/([^/]+)\/impact$/);
    if (method === "GET" && m) {
      const q = state.quizzes.find((x) => x.id === m![1]);
      return q
        ? json(200, impactOf(q))
        : json(404, { error: "Quiz not found" });
    }
    m = path.match(/^\/api\/family\/teacher\/quizzes\/([^/]+)\/results$/);
    if (method === "GET" && m) return json(200, { submissions: [] });
    m = path.match(/^\/api\/family\/teacher\/quizzes\/([^/]+)$/);
    if (m) {
      const q = state.quizzes.find((x) => x.id === m![1]);
      if (!q) return json(404, { error: "Quiz not found" });
      if (method === "GET") return json(200, { quiz: q, questions: [] });
      if (method === "DELETE") {
        if (q.status === "published")
          return json(409, { error: "state_changed", status: "published" });
        state.quizzes = state.quizzes.filter((x) => x.id !== q.id);
        return json(200, { deleted: true });
      }
      if (method === "PATCH") {
        const body = JSON.parse(req.postData() ?? "{}");
        Object.assign(q, body, { updatedAt: V2 });
        return json(200, { quiz: q });
      }
    }

    // Gradebook
    if (method === "GET" && path === "/api/family/teacher/grade-policy")
      return json(200, { weightMode: "relative", source: "default" });
    if (method === "GET" && path === "/api/family/teacher/grade-categories")
      return json(200, { categories: state.categories });
    m = path.match(/^\/api\/family\/teacher\/grade-categories\/([^/]+)$/);
    if (method === "PATCH" && m) {
      const c = state.categories.find((x) => x.id === m![1]);
      if (!c) return json(404, { error: "Category not found" });
      Object.assign(c, JSON.parse(req.postData() ?? "{}"), { updatedAt: V2 });
      return json(200, { category: c });
    }
    if (method === "GET" && path === "/api/family/teacher/grade-assignments")
      return json(200, { assignments: state.assignments });
    m = path.match(/^\/api\/family\/teacher\/grade-assignments\/([^/]+)$/);
    if (method === "PATCH" && m) {
      const a = state.assignments.find((x) => x.id === m![1]);
      if (!a) return json(404, { error: "Assignment not found" });
      Object.assign(a, JSON.parse(req.postData() ?? "{}"), { updatedAt: V2 });
      return json(200, { assignment: a });
    }
    if (method === "GET" && path === "/api/family/teacher/grades")
      return json(200, { categories: [], learners: [] });

    return json(404, { error: `unstubbed ${method} ${path}` });
  });
}

async function teacherPage(
  browser: import("@playwright/test").Browser,
  baseURL: string,
  viewport = { width: 1280, height: 800 },
) {
  const context = await browser.newContext({ viewport });
  await signInAs(context, baseURL, "teacher");
  const page = await context.newPage();
  return { context, page };
}

/* ------------------------------------------------------------------ */
/* 1 · Honest-harness journeys (no interception)                       */
/* ------------------------------------------------------------------ */

test.describe("honest states without family-svc (no stubs)", () => {
  test("quizzes page renders localized chrome + the honest error state; create never fakes success", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await teacherPage(browser, baseURL!);
    await page.goto("/teacher/quizzes");
    await expect(
      page.getByRole("heading", { name: "Quizzes", level: 1 }),
    ).toBeVisible();
    // family-svc unreachable → the area root is UNAVAILABLE (5xx/network split,
    // never denied) with its id-addressed retry — asserted by state, not copy.
    // Budget: this is the shard's FIRST hit of the BFF catch-all route, which a
    // cold dev server compiles on demand (~12s in CI after the page's own
    // ~17s compile — run 2242's shard 8 saw 16.8s); the default 15s expect
    // window started before that compile and the honest state arrived late.
    await expect(
      page.getByTestId("teacher-quizzes-root-unavailable"),
    ).toHaveAttribute("data-state", "unavailable", { timeout: 45_000 });
    await expect(page.getByTestId("teacher-quizzes-retry")).toBeVisible();

    // The create WRITE fails honestly: the dialog re-gates to save-failed with
    // the values preserved — no navigation, no fabricated quiz.
    await page.getByTestId("teacher-quizzes-new").click();
    await page.getByTestId("teacher-quiz-form-title").fill("Will not exist");
    await page.getByTestId("teacher-quiz-form-submit").click();
    await expect(page.getByTestId("teacher-quiz-form-dialog")).toHaveAttribute(
      "data-state",
      "save-failed",
    );
    await expect(page.getByTestId("teacher-quiz-form-title")).toHaveValue(
      "Will not exist",
    );
    expect(page.url()).toContain("/teacher/quizzes");
    await context.close();
  });

  test("assignments page renders its translated shell and honest panel states", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await teacherPage(browser, baseURL!);
    await page.goto("/teacher/assignments");
    await expect(
      page.getByRole("heading", { name: "Assignments & grades", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByTestId("teacher-assignments-root-unavailable"),
    ).toHaveAttribute("data-state", "unavailable");
    await expect(page.getByTestId("teacher-assignments-retry")).toBeVisible();
    await context.close();
  });

  test("negative RBAC: a learner deep-linking the teacher surfaces gets an explained denial, no teacher UI", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    await signInAs(context, baseURL!, "learner");
    const page = await context.newPage();
    await page.goto("/teacher/quizzes");
    await expect(
      page.getByRole("heading", { name: "You don’t have access to this area" }),
    ).toBeVisible();
    await expect(page.getByTestId("teacher-quizzes-new")).toHaveCount(0);
    await context.close();
  });
});

/* ------------------------------------------------------------------ */
/* 2 · Client-contract journeys (family wire served at the BFF seam)   */
/* ------------------------------------------------------------------ */

test.describe("quiz deletion — F1 gate (AC-01..AC-05)", () => {
  test("AC-01/AC-02/AC-04: Delete is visible for every quiz; published shows the blocked reason card from server counts", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await teacherPage(browser, baseURL!);
    const state = freshState();
    await stubFamily(page, state);
    await page.goto("/teacher/quizzes");
    await expect(
      page.getByTestId("teacher-quizzes-root-ready"),
    ).toHaveAttribute("data-state", "ready");
    await expect(
      page.locator('[data-testid="teacher-quiz-row"][data-id="q-draft"]'),
    ).toBeVisible();

    // Every row exposes the overflow menu with a Delete item (never hidden).
    await page
      .getByRole("button", { name: "Actions for “Reading sprint”" })
      .click();
    await page.getByRole("menuitem", { name: "Delete quiz" }).click();

    // Published → the machine-readable BLOCKED state: amber reason card from
    // the server impact payload; the confirm control does not exist at all.
    const dialog = page.getByTestId("teacher-quiz-delete-dialog");
    await expect(dialog).toHaveAttribute("data-state", "blocked");
    await expect(page.getByTestId("teacher-quiz-delete-blocked")).toBeVisible();
    await expect(page.getByTestId("teacher-quiz-delete-confirm")).toHaveCount(
      0,
    );
    await page.getByRole("button", { name: "Close" }).click();
    await context.close();
  });

  test("AC-03/AC-05: draft with 0 submissions → two-stage arm → DELETE carries If-Match → banner + heading focus only after 200", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await teacherPage(browser, baseURL!);
    const state = freshState();
    await stubFamily(page, state);
    await page.goto("/teacher/quizzes");
    await page
      .getByRole("button", { name: "Actions for “Fractions checkpoint”" })
      .click();
    await page.getByRole("menuitem", { name: "Delete quiz" }).click();

    const dialog = page.getByTestId("teacher-quiz-delete-dialog");
    await expect(dialog).toHaveAttribute("data-state", "confirmable");
    const confirm = page.getByTestId("teacher-quiz-delete-confirm");
    await confirm.click(); // first activation only ARMS
    await expect(dialog).toHaveAttribute("data-state", "armed");
    await expect(confirm).toHaveAttribute("data-armed", "true");
    expect(state.writes.length).toBe(0); // nothing deleted yet
    await confirm.click(); // second activation deletes

    // Success ONLY after the 200: banner, list re-read (row gone), focus on the heading.
    await expect(page.getByTestId("teacher-quiz-deleted-banner")).toBeVisible();
    await expect(
      page.locator('[data-testid="teacher-quiz-row"][data-id="q-draft"]'),
    ).toHaveCount(0);
    const del = state.writes.find((w) => w.method === "DELETE");
    expect(del?.path).toBe("/api/family/teacher/quizzes/q-draft");
    expect(del?.ifMatch).toBe(V1); // the impact read's version rode If-Match
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.tagName))
      .toBe("H1");
    await context.close();
  });

  test("AC-03/AC-05: archived quiz needs the exact title (case-sensitive); 5xx keeps the typed text and retries; 403 explains owner-only", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await teacherPage(browser, baseURL!);
    const state = freshState();
    await stubFamily(page, state);
    await page.goto("/teacher/quizzes");
    await page
      .getByRole("button", { name: "Actions for “Legacy quiz”" })
      .click();
    await page.getByRole("menuitem", { name: "Delete quiz" }).click();

    const dialog = page.getByTestId("teacher-quiz-delete-dialog");
    const input = page.getByTestId("teacher-quiz-delete-type");
    const confirm = page.getByTestId("teacher-quiz-delete-confirm");
    await input.fill("legacy quiz"); // wrong case
    await expect(confirm).toBeDisabled();
    await input.fill("  Legacy quiz  "); // trimmed exact enables
    await expect(confirm).toBeEnabled();

    // First attempt: server envelope failure → message + typed text intact.
    state.overrides.set("DELETE /api/family/teacher/quizzes/q-arch", [
      { status: 500, body: { error: "storage exploded" } },
      { status: 403, body: { error: "Teacher access required" } },
    ]);
    await confirm.click();
    await expect(
      dialog.getByRole("alert").filter({ hasText: "storage exploded" }),
    ).toBeVisible();
    await expect(input).toHaveValue("  Legacy quiz  ");

    // Second attempt: 403 → FORBIDDEN, a distinct state from a conflict —
    // the dialog stays open with the context preserved.
    await confirm.click();
    await expect(dialog).toHaveAttribute("data-state", "forbidden");
    await expect(dialog).toBeVisible();

    // Third attempt (no override left): real 200 → gone.
    await confirm.click();
    await expect(page.getByTestId("teacher-quiz-deleted-banner")).toBeVisible();
    await context.close();
  });

  test("AC-05: a 409/412 refreshes the impact and re-runs the gate instead of deleting", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await teacherPage(browser, baseURL!);
    const state = freshState();
    await stubFamily(page, state);
    await page.goto("/teacher/quizzes");
    await page
      .getByRole("button", { name: "Actions for “Fractions checkpoint”" })
      .click();
    await page.getByRole("menuitem", { name: "Delete quiz" }).click();
    const dialog = page.getByTestId("teacher-quiz-delete-dialog");
    const confirm = page.getByTestId("teacher-quiz-delete-confirm");

    // Someone published it since the impact read: DELETE → 409 state_changed,
    // and the refreshed impact now reports published → the blocked card.
    state.overrides.set("DELETE /api/family/teacher/quizzes/q-draft", [
      { status: 409, body: { error: "state_changed", status: "published" } },
    ]);
    state.quizzes.find((q) => q.id === "q-draft")!.status = "published";
    state.quizzes.find((q) => q.id === "q-draft")!.updatedAt = V2;

    await confirm.click(); // arm
    await confirm.click(); // fire → 409 → re-gate on fresh truth
    await expect(dialog).toHaveAttribute("data-state", "blocked");
    await expect(page.getByTestId("teacher-quiz-delete-blocked")).toBeVisible();
    await expect(page.getByTestId("teacher-quiz-deleted-banner")).toHaveCount(
      0,
    ); // nothing pretended success
    await context.close();
  });
});

test.describe("gradebook editing — F2/F3 (AC-06..AC-13)", () => {
  test("AC-06/AC-07/AC-10: inline category edit — weight>0 validation, relative shares, If-Match on PATCH, 412 → resolver → take theirs reseeds", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await teacherPage(browser, baseURL!);
    const state = freshState();
    await stubFamily(page, state);
    await page.goto("/teacher/assignments");

    // Relative policy: every row shows its effective share; nothing blocks.
    await expect(page.getByText("25% of the grade")).toBeVisible(); // Homework 1/4
    await expect(page.getByText("75% of the grade")).toBeVisible(); // Exams 3/4
    await expect(page.getByText("Weights are relative")).toBeVisible();

    await page.getByRole("button", { name: "Edit Homework" }).click();
    // Two "Weight" labels exist (edit row + add form); DOM order puts the
    // editing row first.
    const weightInput = page.getByLabel("Weight", { exact: true }).first();
    await weightInput.fill("0");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      page.getByText("Weight must be a number greater than 0."),
    ).toBeVisible();
    expect(state.writes.length).toBe(0); // invalid input never reaches the wire

    // Stale version → 412 with the server record → resolver.
    state.overrides.set("PATCH /api/family/teacher/grade-categories/c-hw", [
      {
        status: 412,
        body: {
          error: "version_conflict",
          serverRecord: {
            category: {
              id: "c-hw",
              name: "Homework",
              weight: 5,
              sortOrder: 0,
              updatedAt: V2,
            },
          },
          serverUpdatedAt: V2,
        },
      },
    ]);
    await weightInput.fill("2");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByTestId("conflict-resolver")).toBeVisible();
    await expect(
      page.getByTestId("conflict-resolver").getByText("5", { exact: true }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Take theirs" }).click();
    await expect(weightInput).toHaveValue("5"); // reseeded from serverRecord
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByTestId("conflict-resolver")).toHaveCount(0);
    const patches = state.writes.filter((w) => w.method === "PATCH");
    expect(patches.length).toBe(2); // the 412'd attempt + the successful one
    expect(patches[0].ifMatch).toBe(V1);
    expect(patches[1].ifMatch).toBe(V2); // fresh token after take-theirs
    await context.close();
  });

  test("AC-08/AC-09/AC-12: assignment edit modal — status select, max-points ack, changed-fields-only PATCH with If-Match", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await teacherPage(browser, baseURL!);
    const state = freshState();
    await stubFamily(page, state);
    await page.goto("/teacher/assignments");
    await page.getByRole("button", { name: "Edit Midterm" }).click();

    const dialog = page.getByRole("dialog");
    // Status select exists with the two honest states (endpoint is live).
    await expect(dialog.getByLabel("Status")).toBeVisible();
    await expect(dialog.getByLabel("Status")).toHaveValue("published");

    // Max-points change with 2 scored → warning + required ack; Save blocked until acked.
    await dialog.getByLabel("Max points").fill("40");
    await expect(dialog.getByTestId("max-points-warning")).toBeVisible();
    await expect(
      dialog.getByText("Entered points are never re-scaled"),
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Save", exact: true }),
    ).toBeDisabled();
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Save", exact: true }).click();

    await expect(dialog).toHaveCount(0); // closed ONLY on the success envelope
    const patch = state.writes.find((w) => w.method === "PATCH");
    expect(patch?.path).toBe("/api/family/teacher/grade-assignments/a-mid");
    expect(patch?.ifMatch).toBe(V1);
    expect(patch?.body).toEqual({ maxPoints: 40 }); // changed fields ONLY — scores untouched
    await context.close();
  });

  test("AC-11: dirty edit modal guards Esc — Keep editing (default-focused) keeps the draft, Discard closes", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await teacherPage(browser, baseURL!);
    const state = freshState();
    await stubFamily(page, state);
    await page.goto("/teacher/assignments");
    await page.getByRole("button", { name: "Edit Midterm" }).click();
    const dialog = page
      .getByRole("dialog")
      .filter({ has: page.getByLabel("Title") });
    await dialog.getByLabel("Title").fill("Midterm v2");

    await page.keyboard.press("Escape");
    // The guard is an alertdialog (state-contracts doc 05) — role "dialog"
    // matches only the edit modal behind it. Address it by its contract id.
    const guard = page.getByTestId("teacher-form-discard-dialog");
    await expect(guard).toBeVisible();
    await expect(guard).toContainText("Discard unsaved changes?");
    await expect
      .poll(() =>
        page.evaluate(() => document.activeElement?.textContent?.trim()),
      )
      .toBe("Keep editing");
    await guard.getByRole("button", { name: "Keep editing" }).click();
    await expect(page.getByLabel("Title")).toHaveValue("Midterm v2"); // draft intact

    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Discard" }).click();
    await expect(page.getByLabel("Title")).toHaveCount(0); // modal closed, nothing saved
    expect(state.writes.length).toBe(0);
    await context.close();
  });

  test("AC-13: at 390px the edit modal presents as a bottom sheet and stays fully usable", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await teacherPage(browser, baseURL!, {
      width: 390,
      height: 844,
    });
    const state = freshState();
    await stubFamily(page, state);
    await page.goto("/teacher/assignments");
    await page.getByRole("button", { name: "Edit Midterm" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    // Sheet: anchored to the bottom edge, full width. The sheet slides up and
    // scales in, and `toBeVisible()` resolves on its FIRST frame — measuring
    // straight away reads a mid-animation box, which is what made this flaky
    // (sampled 385px and 2.66px bottom gaps on consecutive attempts, from a
    // sheet that settles on exactly 844). Poll until the geometry stops
    // moving, which makes the anchor assertion EXACT instead of a tolerance.
    await expect
      .poll(
        async () => {
          const b = await dialog.boundingBox();
          return b ? Math.round(b.y + b.height) : null;
        },
        { message: "the sheet must settle anchored to the viewport bottom" },
      )
      .toBe(844);
    const box = await dialog.boundingBox();
    expect(box, "dialog must lay out").toBeTruthy();
    // The width tolerance stays 4px, not 2: runners rasterize at sub-pixel
    // offsets, and main run #1608 (2026-08-20) measured 387.497 for a
    // visually full-bleed sheet — the horizontal-overflow assertion below is
    // the real usability gate.
    expect(box!.width).toBeGreaterThanOrEqual(390 - 4);
    // All functions keyboard-reachable inside the sheet: the modal's focus
    // trap owns Tab, and the primary/secondary actions are visible.
    await expect(
      dialog.getByRole("button", { name: "Save", exact: true }),
    ).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeVisible();
    // The SHEET itself never scrolls horizontally (the page behind it is
    // scroll-locked by the modal).
    const sheetOverflow = await dialog.evaluate(
      (el) => el.scrollWidth - el.clientWidth,
    );
    expect(sheetOverflow).toBeLessThanOrEqual(1);
    await context.close();
  });
});
