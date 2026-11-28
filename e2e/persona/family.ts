import { expect, type Browser, type Page } from "@playwright/test";
import { button, emailEntry, enterWork, visitWithSession, type PersonaData, type Work } from "./fixtures";

export async function createSeventhGrader(page: Page, name: string): Promise<{ id: string }> {
  await page.locator("#ln-name").fill(name);
  await page.locator("#ln-zip").fill("94110");
  const now = new Date();
  const schoolYear = now.getUTCFullYear() - Number(now.getUTCMonth() < 7);
  await page.locator("#ln-dob-day").fill("15");
  await page.locator("#ln-dob-month").selectOption("1");
  await page.locator("#ln-dob-year").fill(String(schoolYear - 12));
  await expect(page.getByTestId("grade-suggestion")).toContainText(/(?:grade|grado)\s*7/i);
  await page.getByTestId("grade-confirm").click();
  await button(page, /^No$/i).click();
  const created = page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/parent/learners");
  await button(page, /add learner and continue|añadir.*continuar|agregar.*continuar/i).click();
  const response = await created;
  expect(response.ok()).toBe(true);
  const { data } = await response.json();
  expect(data.id).toBeTruthy();
  return data;
}

export async function signupAndAssess(page: Page, cfg: PersonaData["p1"]) {
  await page.goto("/");
  await page.getByTestId("lp-trigger").filter({ visible: true }).first().click();
  await page.getByTestId("lp-option-es").click();
  await expect(page.locator("html")).toHaveAttribute("lang", /^es/);
  await emailEntry(page, cfg.signupEmail, cfg.signupPassword, cfg.emailCode, true);
  await page.goto("/onboarding/learner/new");
  const data = await createSeventhGrader(page, "Mateo Synthetic");
  const learner = encodeURIComponent(data.id);
  await page.goto(`/onboarding/baseline-adaptive?learnerId=${learner}&step=consent`);
  await page.getByRole("checkbox").first().check();
  await button(page, /I agree.*continue|acepto.*continuar/i).click();
  await expect(page.getByRole("checkbox").first()).toBeHidden();
  await page.goto(`/assessment/${learner}`);
  const submit = button(page, /^(submit assessment|enviar evaluación)$/i);
  for (let section = 0; section < 18; section++) {
    await expect(submit.or(button(page, /save.*continue|guardar.*continuar/i)).first()).toBeVisible();
    if (await submit.isVisible()) break;
    for (const choice of await button(page, /^(I.m not sure( yet)?|no (estoy segur[oa]|lo sé))$/i).all()) await choice.click();
    for (const choice of await button(page, /^yes.*confirm this is accurate|^sí.*confirmo|^(standard|estándar|soccer|fútbol)$/i).all()) await choice.click();
    for (const field of await page.getByRole("textbox").all()) {
      if (!(await field.inputValue())) await field.fill("Mateo Synthetic: soccer, read aloud, extra time.");
    }
    const heading = page.getByRole("heading", { level: 1 }).first();
    const title = await heading.innerText();
    await button(page, /save.*continue|guardar.*continuar/i).first().click();
    await expect.poll(async () => (await submit.isVisible()) || (await heading.innerText()) !== title).toBe(true);
  }
  await page.getByRole("checkbox").first().check();
  await submit.click();
  const sync = page.getByTestId("role-assessment-sync-status");
  const checkSync = page.getByTestId("role-assessment-check-sync");
  await expect(sync).toBeVisible();
  await expect.poll(async () => {
    if (await checkSync.isVisible() && await checkSync.isEnabled()) await checkSync.click();
    return sync.getAttribute("data-sync-status");
  }, { timeout: 60_000, intervals: [1000, 2500] }).toBe("synced");
  await page.goto(`/parent/learners/${learner}/learning-profile`);
  await expect(page.locator("main")).toContainText(/soccer|fútbol/i);
  await expect(page.locator("main")).toContainText(/standard|estándar/i);
  return data.id as string;
}

async function enterPin(page: Page, pin: string) {
  for (const digit of pin) {
    await page.getByRole("button", { name: digit, exact: true }).click();
  }
}

export async function learnerBaseline(
  browser: Browser, parent: Page, baseURL: string, learnerId: string, responses: Work[], observeBuild: () => Promise<void>,
) {
  const pin = "2468";
  const handoff = new URLSearchParams({ learnerId, name: "Mateo" });
  await parent.goto(`/onboarding/create-pin?${handoff}`);
  await enterPin(parent, pin);
  await expect(parent.getByRole("heading", { name: /confirm the pin|confirma el pin/i })).toBeVisible();
  await enterPin(parent, pin);
  await expect(parent.getByRole("link", { name: /enter the learning stage|entrar al escenario de aprendizaje/i })).toBeVisible();

  // Signing in the child replaces the session cookie. Keep the parent page
  // signed in for the placement review and approval of this same learner.
  return visitWithSession(browser, baseURL, "fresh-p1-learner", await parent.context().storageState(), async learner => {
    handoff.set("returnTo", "/learner/baseline");
    await learner.goto(`/onboarding/pin-gate?${handoff}`);
    await enterPin(learner, pin);
    const done = button(learner, /^(?:done|listo|hecho|terminar)$/i);
    if (await done.isVisible()) await done.click();
    await expect(learner).toHaveURL(url => url.pathname === "/learner/baseline" && url.searchParams.get("learnerId") === learnerId);
    return runBaseline(learner, learnerId, responses, observeBuild);
  });
}

async function runBaseline(page: Page, learnerId: string, responses: Work[], observeBuild: () => Promise<void>) {
  expect(responses?.length, "supply choices for the canonical adaptive baseline in p1.discovery").toBeGreaterThan(1);
  await button(page, /i.m ready|estoy listo/i).click();
  await button(page, /yes, let.s go|sí, vamos/i).click();
  await page.getByTestId("baseline-mode-touch").click();
  const endpoint = `/api/bff/assessment/api/baseline/${encodeURIComponent(learnerId)}`;
  const [start] = await Promise.all([
    page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === `${endpoint}/start`),
    button(page, /let.s start|empezamos/i).click(),
  ]);
  expect(start.ok(), "the fresh learner must start a canonical adaptive baseline").toBe(true);
  const { sessionId } = await start.json() as { sessionId: string };
  expect(sessionId).toEqual(expect.any(String));
  expect(sessionId).not.toBe("");
  await answerBaseline(page, responses);
  const exit = page.getByTestId("baseline-exit-skip");
  await expect(exit, "legacy baseline did not finish after the supplied responses").toBeVisible();
  // Start observing just before finalization queues the clone so closing the
  // learner context and reviewing the proposals cannot consume the live window.
  const [finalized] = await Promise.all([
    page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === `${endpoint}/finalize`),
    observeBuild(),
    exit.click(),
  ]);
  expect(finalized.ok(), "the canonical adaptive baseline did not finalize").toBe(true);
  expect(await finalized.json()).toMatchObject({ learnerId, sessionId, alreadyFinalized: false, revisionMatchesSession: true });
  await expect(page.getByTestId("baseline-result")).toHaveAttribute("data-audience", "learner");
  return sessionId;
}

async function answerBaseline(page: Page, responses: Work[]) {
  const confirm = button(page, /that.s my answer|esa es mi respuesta/i);
  const breather = page.getByTestId("baseline-breather-continue").or(page.getByTestId("baseline-break-keep-going"));
  for (const answer of responses) {
    const prompt = page.getByText(answer.prompt, { exact: true }).first();
    await expect(prompt.or(breather).first()).toBeVisible();
    if (await breather.isVisible()) await breather.click();
    expect(answer.controls.map(control => control.kind), "legacy baseline items take a single choice").toEqual(["button"]);
    await enterWork(page, answer);
    await confirm.click();
  }
}

interface PlacementRecommendation {
  id: string;
  learnerId: string;
  title: string;
  status: string;
  proposedValue?: { subjectKey?: string; to?: string; policyVersion?: string };
  evidence?: Array<{ source?: string; metadata?: { baselineSessionId?: string } }>;
}

/** The placements the baseline must propose. README 6.6 Persona 1: math at grade 5, ELA on grade 7. */
export const PERSONA_ONE_PLACEMENTS: ReadonlyArray<readonly [string, string]> = [["math", "5"], ["reading", "7"]];

export async function waitForPlacementRecommendations(
  parent: Page, learnerId: string, sessionId: string, expected: ReadonlyArray<readonly [string, string]> = PERSONA_ONE_PLACEMENTS,
) {
  const encoded = encodeURIComponent(learnerId);
  const path = `/api/bff/recommendations/api/recommendations/learner/${encoded}`;
  let recommendations: PlacementRecommendation[] = [];
  await expect(async () => {
    const [response] = await Promise.all([
      parent.waitForResponse(r => r.request().method() === "GET" && new URL(r.url()).pathname === path, { timeout: 10_000 }),
      parent.goto(`/parent/learners/${encoded}`, { waitUntil: "domcontentloaded", timeout: 10_000 }),
    ]);
    expect(response.ok(), "The learner review must load recommendations").toBe(true);
    const data = await response.json() as { recommendations: PlacementRecommendation[] };
    recommendations = data.recommendations.filter(({ learnerId: candidateId, status, proposedValue, evidence }) =>
      candidateId === learnerId && status === "PENDING" &&
      proposedValue?.policyVersion === "delivery-policy/2" &&
      evidence?.some(item => item.source === "baseline" && item.metadata?.baselineSessionId === sessionId),
    );
    expect(recommendations.map(({ proposedValue }) => [proposedValue?.subjectKey, proposedValue?.to]))
      .toEqual(expect.arrayContaining(expected.map(([subject, level]) => [subject, level])));
  }, `the fresh baseline must propose ${expected.map(([subject, level]) => `${subject} at grade ${level}`).join(" and ")}`)
    .toPass({ timeout: 60_000, intervals: [1000, 2500, 5000] });

  const placements = recommendations.filter(({ proposedValue }) =>
    proposedValue?.subjectKey === "math" || proposedValue?.subjectKey === "reading",
  );
  for (const { title } of placements) {
    await expect(parent.getByText(title, { exact: true })).toBeVisible();
  }
  return placements;
}

export async function approveMathPlacement(parent: Page, recommendations: PlacementRecommendation[]) {
  const math = recommendations.find(({ proposedValue }) => proposedValue?.subjectKey === "math");
  if (!math) throw Error("The fresh learner's math placement recommendation is missing");
  const card = parent.getByRole("listitem").filter({ has: parent.getByText(math.title, { exact: true }) });
  const path = `/api/bff/recommendations/api/recommendations/${encodeURIComponent(math.id)}/accept`;
  const [approved] = await Promise.all([
    parent.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === path),
    button(card, /approve|accept|aprobar|aceptar/i).click(),
  ]);
  expect(approved.ok(), "the math placement approval was rejected").toBe(true);
  expect(await approved.json()).toMatchObject({
    recommendation: { id: math.id, learnerId: math.learnerId, status: "APPLIED" },
    result: { status: "APPLIED" },
  });
  await expect(card).toContainText(/approved|applied|aprobada|aplicad/i);
}

export async function observeLiveBrain(page: Page, learnerId: string) {
  const learner = encodeURIComponent(learnerId);
  const readiness = `/api/brain/${learner}/readiness`;
  const path = `/parent/learners/${learner}/brain-clone-watch`;
  const inFlight = /^(?:queued|collecting_evidence|validating_evidence|resolving_conflicts|identifying_strengths|estimating_starting_points|selecting_supports|configuring_tutors|generating_profile)$/;
  const watch = page.getByTestId("brain-clone-watch");
  // The authenticated readiness route reads brain-svc's latest clone job.
  // A local mirrored profile or a completed replay cannot satisfy S3.
  await expect(async () => {
    const [response] = await Promise.all([
      page.waitForResponse(r => r.request().method() === "GET" && new URL(r.url()).pathname === readiness, { timeout: 10_000 }),
      page.goto(path, { waitUntil: "domcontentloaded", timeout: 10_000 }),
    ]);
    expect(response.ok()).toBe(true);
    const { data } = await response.json();
    expect(data).toMatchObject({ learnerId, status: expect.stringMatching(inFlight) });
    await expect(watch).toHaveAttribute("data-watch-mode", "live", { timeout: 3_000 });
    await expect(watch).toHaveAttribute("data-brain-status", inFlight, { timeout: 3_000 });
  }, "S3 requires a live brain-svc clone job; replay does not count").toPass({ timeout: 90_000 });
}

export async function verifyBuiltBrain(page: Page, learnerId: string) {
  await expect(page).toHaveURL(url => url.pathname.endsWith(`/parent/learners/${encodeURIComponent(learnerId)}/brain-clone-watch`));
  await expect(page.getByTestId("brain-clone-watch"), "the observed clone job must finish building this learner's brain")
    .toHaveAttribute("data-brain-status", /^(?:review_required|approved|amended)$/, { timeout: 90_000 });
  await page.reload();
  const main = page.locator("main");
  for (const fact of [/soccer|fútbol/i, /read.aloud|lectura en voz alta/i, /extended time|tiempo adicional/i, /standard|estándar/i]) {
    await expect(main).toContainText(fact, { timeout: 30_000 });
  }
}

export async function studioResponse(page: Page, work: Work) {
  await enterWork(page, work);
  const verdict = page.locator('[data-status][role="status"]');
  await button(page, /(check|review) (my )?work|comprobar|revisar mi trabajo/i).click();
  await expect(verdict).toBeVisible();
  return verdict;
}
