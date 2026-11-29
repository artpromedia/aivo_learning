import { expect, type Page, type Response } from "@playwright/test";

/** A required synthetic fixture value; the error names the variable. */
export function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`The CC-1 Homework Helper journey requires ${name}`);
  return value;
}

/** These journeys write homework rows: staging or loopback only, never production. */
export function assertStagingTarget(baseURL: string): URL {
  const target = new URL(baseURL);
  if (!/^https?:$/.test(target.protocol) ||
      !["staging.aivolearning.com", "localhost", "127.0.0.1", "[::1]"].includes(target.hostname)) {
    throw new Error("The Homework Helper journeys write synthetic homework: use the Aivo staging host or loopback.");
  }
  return target;
}

const path = (response: Response) => new URL(response.url()).pathname;

export function capabilitiesResponse(page: Page) {
  return page.waitForResponse((r) => r.request().method() === "GET" && path(r).endsWith("/api/tutors/homework/capabilities"));
}

export function uploadResponse(page: Page) {
  return page.waitForResponse((r) => r.request().method() === "POST" && path(r).endsWith("/api/tutors/homework/upload"));
}

export function sessionStartResponse(page: Page) {
  return page.waitForResponse((r) => r.request().method() === "POST" && path(r).endsWith("/api/tutors/homework/session/start"));
}

export function chatResponse(page: Page) {
  return page.waitForResponse((r) =>
    r.request().method() === "POST" && /\/api\/tutors\/homework\/session\/[^/]+\/message$/.test(path(r)),
  );
}

/**
 * Collect uncaught page errors so a journey can assert "nothing errors".
 * Console "Failed to load resource" lines are not counted: a typed 503 the
 * page handles on purpose logs one in every browser.
 */
export function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) {
      errors.push(`console: ${message.text()}`);
    }
  });
  return errors;
}

/** Send one question through the open homework chat panel and return the tutor-svc response. */
export async function askHomeworkChat(page: Page, question: string) {
  const panel = page.getByTestId("homework-chat-panel");
  const composer = panel.getByRole("textbox");
  await composer.fill(question);
  const [response] = await Promise.all([chatResponse(page), composer.press("Enter")]);
  const body = await response.json().catch(() => null);
  // A 503 here is the typed unavailable state, not a pass: name its next step.
  expect(response.status(), `homework chat did not answer: ${JSON.stringify(body?.unavailable ?? body)}`).toBe(200);
  return body as {
    response: string;
    answerWithholding?: { outcome?: string } | null;
    stepPlan?: { contract?: string; steps?: Array<{ phase: string; status: string }> };
  };
}
