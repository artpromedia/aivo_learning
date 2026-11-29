import { expect, test, type Browser, type BrowserContext, type Page, type Locator } from "@playwright/test";

type Actor = "p1Parent" | "p1Learner" | "p1LjLearner" | "p1Teacher" | "p1Caregiver" | "district" | "school" | "teacher" | "spedLead" | "therapist" | "districtGuardian" | "districtApprover" | "p4" | "p4DiscoveryGuardian" | "p4DiscoveryLearner" | "p3Parent" | "sponsor" | "p5Parent";
type Session = Awaited<ReturnType<BrowserContext["storageState"]>>;

/** Responses are written from the visible prompt and accessible control names of the seeded
 * activity. They contain no URLs, API methods, executable script, or answer-key lookups. */
export type Work = { prompt: string; controls: { label: string; kind: "button" | "check" | "text" | "number" | "select"; value?: string }[] };
export interface PersonaData {
  actors: Record<Actor, Session>;
  timedOnboarding: {
    email: string; password: string; emailCode: string;
    actions: { by: "label" | "button" | "link" | "testId"; name: string;
      action: "click" | "fill" | "select" | "check"; value?: string }[];
  };
  p1: { signupEmail: string; signupPassword: string; emailCode: string; learnerId: string; discovery: Work[]; lesson: string; wrongWork: Work; revisedWork: Work; masteryLessons: { name: string; steps: Work[] }[]; offlineLessons: string[]; explainer: { lesson: string; locale: "en" | "es"; caption: string }[]; difficultyTitle: string; followUpLesson: string; approvedLevel: string; lessonSteps: { id: string; work?: Work; check?: boolean; authoredChoices?: string[]; shownChoices?: string[] }[] };
  p2: { learnerId: string; s11LearnerId?: string; schoolName: string; districtInvite: string; newPassword: string; rosterCsv: string; teacherEmail: string; teacherPassword: string; emailCode: string; assignment: { classroomId: string; skillCode: string; standard: string; learnerId: string; subject: string }; badge: string; goal: string; meetingId: string; prescriptionId: string };
  p3: { learnerId: string; caregiverEmail: string; voucher: string; sponsorHome: string };
  p4: { stageLesson: string; lesson: string; scanSequence: string[] };
  p5: { learnerId: string; siblingId: string; deletionRequestId?: string };
  /** LJ Persona 1 (seed key p1LjMathAtGrade5): needed only when AIVO_LJ_ACCEPTANCE=1. */
  p1Lj?: LjPersonaOne;
  /** E2E-10: a fresh P4-shaped learner with no baseline yet. Needed only when AIVO_P4_DISCOVERY_ACCEPTANCE=1. */
  p4Discovery?: P4Discovery;
}
/**
 * E2E-10. A NON_VERBAL learner with an AAC symbol board and switch access in P2's district, with a
 * guardian on record, a completed parent assessment and consent, and no baseline. Synthetic data only.
 */
export interface P4Discovery {
  learnerId: string;
  /** Text the guardian's learning-profile page must show (regular-expression sources, case-insensitive). */
  profileFacts: string[];
  /** Discovery prompts and the single choice to give for each, in the order the staging bank serves them. */
  discovery: Work[];
  /** Text the built brain must show: the functioning level, each support and each interest (regular-expression sources). */
  brainFacts: string[];
  /** The Today name of the first lesson: a studio task that takes a symbol-board answer. */
  firstLesson: string;
  /** The interest the first lesson's scenario should use, when the task is a generated one. */
  firstLessonTheme?: string;
  /** Accessible names of the scan targets to select, in order, to complete the first lesson with one switch. */
  scanSequence: string[];
}
/** The grade-5 math-load band the lesson's numbers must stay inside (content-pack band table). */
export interface MathLoadBand {
  deliveryLevel: string;
  maxOperand?: number;
  allowedDenominators?: number[];
  maxDecimalPlaces?: number;
}
export interface LjPersonaOne {
  learnerId: string;
  /** Baseline answers that place math at grade 5 and ELA at grade 7. */
  discovery: Work[];
  /** The Today card name of the learner's first math lesson. */
  mathLesson: string;
  mathLoadBand: MathLoadBand;
  /** True when the parent gave the onboarding placement pre-consent (LJ-D1), so no approval card is expected. */
  preConsented?: boolean;
  expected?: { targetGrade: string; deliveryLevel: string; readabilityCeilingFk: number };
}
/** LJ wave acceptance runs only when asked for: it asserts contract fields other lanes are still building. */
export const ljAcceptance = () => process.env.AIVO_LJ_ACCEPTANCE === "1";
/** E2E-10: the P4 discovery journey runs only when asked for; it needs the `p4Discovery` fixture. */
export const p4DiscoveryAcceptance = () => process.env.AIVO_P4_DISCOVERY_ACCEPTANCE === "1";
function assertFixtureHost(baseURL: string) {
  const url = new URL(baseURL);
  if (!["staging.aivolearning.com", "localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw Error("Persona writes require the AIVO staging host or loopback.");
  }
}
export function fixtures(baseURL: string): PersonaData {
  assertFixtureHost(baseURL);
  const value = process.env.E2E_PERSONA_FIXTURES_JSON;
  if (!value) throw Error("Missing E2E_PERSONA_FIXTURES_JSON for the synthetic staging personas");
  return JSON.parse(value);
}
export async function visitAs(browser: Browser, baseURL: string, actor: Actor, run: (page: Page) => Promise<void>) {
  const session = fixtures(baseURL).actors[actor];
  if (!session?.cookies?.length) throw Error(`Missing UI sign-in state for ${actor}`);
  await visitWithSession(browser, baseURL, actor, session, run);
}
export async function visitWithSession<T>(
  browser: Browser, baseURL: string, actor: string, session: Session, run: (page: Page) => Promise<T>,
) {
  const info = test.info();
  const context = await browser.newContext({
    baseURL,
    storageState: session,
    recordVideo: { dir: info.outputPath("actor-videos") },
  });
  const page = await context.newPage();
  try {
    return await run(page);
  } finally {
    await context.close();
    const video = page.video();
    if (video) await info.attach(`${actor}-video`, { path: await video.path(), contentType: "video/webm" });
  }
}
export const button = (p: Page | Locator, name: RegExp) => p.getByRole("button", { name });
export async function enterWork(p: Page, work: Work) {
  await expect(p.getByText(work.prompt, { exact: true }).first()).toBeVisible();
  expect(work.controls.length).toBeGreaterThan(0);
  for (const control of work.controls) {
    const { label, kind, value } = control;
    if (kind === "button") await p.getByRole("button", { name: label, exact: true }).click();
    else if (kind === "check") await p.getByLabel(label, { exact: true }).check();
    else if (kind === "select") await p.getByLabel(label, { exact: true }).selectOption({ label: value! });
    else await p.getByLabel(label, { exact: true }).fill(value!);
  }
}
export async function openToday(p: Page, name: string) {
  await p.goto("/learner");
  const card = p.getByTestId(/^plan-card-/).filter({ has: p.getByText(name, { exact: true }) }).getByRole("link");
  const stage = p.getByTestId(/^today-start-/).and(p.getByRole("button", {
    name: new RegExp(": " + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$"),
  }));
  const entry = card.or(stage);
  await expect(entry).toHaveCount(1);
  await entry.click();
}
export async function emailEntry(p: Page, email: string, password: string, code: string, signup: boolean, plan: "pro" | "free" = "pro") {
  await p.goto(signup ? "/signup?plan=" + plan : "/signin");
  const clerk = p.getByTestId("auth-clerk-start-screen");
  await expect(clerk.or(p.locator('input[name="password"]')).first()).toBeVisible();
  if (await clerk.isVisible()) {
    await p.locator("#auth-start-email").fill(email);
    await p.getByTestId("auth-clerk-email-method").click();
    await p.locator("#email-entry").fill(email);
    await p.locator("form").filter({ has: p.locator("#email-entry") }).getByRole("button", { name: /continue|code|continuar|código/i }).click();
    await p.locator('input[autocomplete="one-time-code"]').fill(code);
    await expect(p.locator('input[autocomplete="one-time-code"]')).toBeHidden();
    if (signup) {
      await expect(p.getByTestId("auth-welcome")).toBeVisible();
      await button(p.getByTestId("auth-welcome"), /continue|continuar/i).click();
    }
  } else {
    if (signup) await p.locator("#su-name").fill("Familia Sintética");
    await p.locator('input[name="email"]').fill(email);
    await p.locator('input[name="password"]').fill(password);
    await p.locator('button[type="submit"]').click();
  }
  await expect(p).not.toHaveURL(/\/(?:signin|signup)(?:[/?#]|$)/);
}
