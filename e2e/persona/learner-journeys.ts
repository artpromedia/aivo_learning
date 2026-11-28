import { expect, type Page } from "@playwright/test";
import { join } from "node:path";
import { openToday, button, enterWork, type PersonaData } from "./fixtures";
import { studioResponse } from "./family";

/** Traverse the published order. Moving a progress pill directly to a practice step
 * would bypass the learner's work and could make participation look better than it is. */
async function traverse(p: Page, cfg: PersonaData["p1"], stopAtRevision = false) {
  await openToday(p, cfg.lesson);
  const host = p.getByTestId("studio-envelope-host");
  await expect(host).toHaveAttribute("data-envelope-id", /.+/);
  await expect(host).toHaveAttribute("data-target-grade", "7");
  // The seeded P1 learner's math level (the Wave 4 seed places it at grade 4).
  await expect(host).toHaveAttribute("data-delivery-level", cfg.approvedLevel);
  await expect(host).toHaveAttribute("data-readability-status", "passed");
  const count = await host.getByTestId(/^studio-step-pill-/).count();
  expect(count).toBeGreaterThan(0);
  expect(cfg.lessonSteps.length).toBe(count);
  let practice = 0, constructed = 0, shuffled = 0;
  let soccer = false;
  for (const step of cfg.lessonSteps) {
    const active = host.getByTestId(`studio-step-${step.id}`);
    await expect(active).toBeVisible();
    await expect(host.getByRole("timer")).toHaveCount(0);
    await expect(host.getByTestId("studio-extra-wait-time")).toBeVisible();
    await expect(button(active, /read aloud|listen|leer en voz alta|escuchar/i).first()).toBeVisible();
    soccer ||= /soccer|fútbol/i.test(await active.innerText());
    if (stopAtRevision && await active.getByText(cfg.wrongWork.prompt, { exact: true }).isVisible()) return;
    const choices = active.getByTestId(/^studio-choice-/);
    if (await choices.count()) {
      const order = await choices.evaluateAll(items => items.map(i => i.getAttribute("data-testid")!.replace(/^studio-choice-/, "")));
      expect(order.length).toBeGreaterThan(1);
      expect(order).toEqual(step.shownChoices);
      expect([...order].sort()).toEqual([...(step.authoredChoices ?? [])].sort());
      if (order.some((id,i) => id !== step.authoredChoices![i])) shuffled++;
    }
    if (await active.getAttribute("data-step-stage") === "practice") {
      practice++;
      expect(step.work, "Every practice step requires actual learner input").toBeDefined();
      if (step.work?.controls.some(c => ["number","text","select"].includes(c.kind)) ||
          (await active.getAttribute("data-step-kind"))?.match(/draw|compose|build|sketch|order|model/)) constructed++;
    }
    if (step.work && step.check) {
      const verdict = await studioResponse(p, step.work);
      await expect(verdict).toHaveAttribute("data-status", /^(matched|correct|accepted|passed)$/);
    } else if (step.work) await enterWork(p, step.work);
    await host.getByTestId("studio-next-step-button").click();
    await expect(active).toBeHidden();
  }
  expect(stopAtRevision, "Never reached the seeded constructed-response step").toBe(false);
  expect(practice).toBeGreaterThan(0);
  expect(constructed / practice).toBeGreaterThanOrEqual(.4);
  expect(soccer).toBe(true);
  expect(shuffled, "fixture includes a nonidentity choice permutation").toBeGreaterThan(0);
}
export const firstLesson = (p: Page, cfg: PersonaData["p1"]) => traverse(p,cfg);

export async function reviseWork(p: Page, cfg: PersonaData["p1"]) {
  await traverse(p, cfg, true);
  const rejected = await studioResponse(p, cfg.wrongWork);
  await expect(rejected).toHaveAttribute("data-status", /incorrect|revise|retry|partial|needs/i);
  const feedback = (await rejected.innerText()).trim();
  expect(feedback).not.toMatch(/^(incorrect|try again|wrong)[.!]?$/i);
  expect(feedback.length).toBeGreaterThan(12);
  const revised = await studioResponse(p, cfg.revisedWork);
  await expect(revised).toHaveAttribute("data-status", /^(matched|correct|accepted|passed|mastered)$/i);
  await expect(revised).not.toHaveText(feedback);
}

export async function uploadHomework(p: Page) {
  await p.goto("/learner/homework");
  await p.getByTestId("hw-gallery-input").setInputFiles(join(__dirname, "../fixtures/persona-homework.png"));
  const recognized = p.getByTestId("homework-recognition-preview");
  await expect(recognized).toContainText(/14\s*\+\s*9/);
  await p.getByTestId("homework-review-start").click();
  await expect(p.getByTestId("homework-session-root")).toBeVisible();
  await button(p, /hint|pista/i).first().click();
  const hint = p.getByTestId("homework-hint-ladder").or(p.getByTestId("homework-studio-guided-prompts")).first();
  await expect(hint).toBeVisible();
  await expect(hint).not.toContainText(/\b23\b/);
  const id = new URL(p.url()).pathname.split("/").pop();
  expect(id).toBeTruthy();
  return id!;
}
export async function verifyHomework(p: Page, learner: string, id: string) {
  await p.goto(`/parent/learners/${encodeURIComponent(learner)}/homework`);
  const row = p.getByTestId(`parent-uploaded-homework-${id}`);
  await row.locator('button[aria-expanded="false"]').click();
  const review = row.getByRole("region").filter({ hasText: /14\s*\+\s*9/ });
  await expect(review.getByTestId("homework-minute-balance")).toHaveText(
    /^(?:Homework Helper minutes left this month\s*·\s*(?:\d+(?:\.\d+)?|Unlimited)|Minutos disponibles(?: este mes)?\s*·\s*(?:\d+(?:,\d+)?|Sin límite))$/i,
  );
  await expect(review.locator("ul li").first()).toBeVisible();
  await expect(review).toContainText(/No solution was shown|No se mostró ninguna solución/i);
  await button(review, /photo|foto/i).click();
  await expect(review.getByRole("img")).toBeVisible();
}

export async function openPreparedStudio(p: Page, lesson: string) {
  const [prepared] = await Promise.all([
    p.waitForResponse(response => response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/api/bff/learning/api/learning/lesson-studio/prepare"),
    openToday(p, lesson),
  ]);
  expect(prepared.ok(), `Studio preparation for "${lesson}" returned HTTP ${prepared.status()}`).toBe(true);
  const { envelope } = await prepared.json() as {
    envelope: { envelopeId: string; deliveryLevel: string; renderProfile: { chunking: boolean } };
  };
  expect(envelope, `Studio preparation for "${lesson}" must include a served envelope`).toBeDefined();
  await expect(p.getByTestId("studio-envelope-host")).toHaveAttribute("data-envelope-id", envelope.envelopeId);
  return envelope;
}

export async function offline(p: Page, titles: string[]) {
  expect(titles).toHaveLength(3);
  expect(new Set(titles).size).toBe(3);
  await p.goto("/learner");
  const start = p.getByTestId("studio-offline-reserve-start");
  await expect(start).toBeVisible({ timeout: 60_000 });
  await p.context().setOffline(true);
  try {
    const seen = new Set<string>();
    const servedTitles: string[] = [];
    for (let index = 0; index < titles.length; index++) {
      if (index > 0) await p.goto("/learner");
      await start.click();
      await expect(p.getByTestId("studio-offline-reserve-banner")).toBeVisible();
      const host = p.getByTestId("studio-envelope-host");
      await expect(host).toHaveAttribute("data-envelope-id", /.+/);
      const id = (await host.getAttribute("data-envelope-id"))!;
      expect(seen.has(id), "Each offline open must claim a different reserve envelope").toBe(false);
      seen.add(id);
      const title = await host.getByRole("heading", { level: 1 }).innerText();
      servedTitles.push(title);
    }
    expect(servedTitles.sort()).toEqual([...titles].sort());
  } finally {
    await p.context().setOffline(false);
  }
}
export async function captions(p: Page, cfg: PersonaData["p1"]) {
  expect(cfg.explainer.map(x => x.locale).sort()).toEqual(["en", "es"]);
  for (const x of cfg.explainer) {
    expect(x.caption.trim(), `Expected caption text for ${x.locale}`).not.toBe("");
    await openToday(p, x.lesson);
    await p.getByTestId("expanded-offer").getByRole("button").click();
    const video = p.getByTestId("expanded-video");
    await expect(video).toBeVisible();
    await expect(video).toHaveAttribute("src", /\S/);
    const caption = video.locator(`track[kind="captions"][srclang="${x.locale}"]`);
    await expect(caption).toHaveAttribute("src", /\S/);
    await video.focus();
    await video.press("Space");
    await expect.poll(() => video.evaluate(el => el instanceof HTMLVideoElement &&
      el.currentSrc !== "" && el.error === null && el.readyState >= el.HAVE_CURRENT_DATA &&
      !el.paused && el.currentTime > 0)).toBe(true);
    await expect.poll(() => video.evaluate((el, lang) =>
      Array.from((el as HTMLVideoElement).textTracks).filter(t => t.language === lang && t.mode === "showing")
        .flatMap(t => Array.from(t.activeCues ?? [], c => (c as VTTCue).text)).join(" "), x.locale)).toContain(x.caption);
  }
}

export async function scanLesson(p: Page, cfg: PersonaData["p4"]) {
  await openToday(p, cfg.lesson);
  const host = p.locator("[data-studio-access]").first();
  await expect(p.locator('[data-functioning-level="NON_VERBAL"]').first()).toBeVisible();
  await expect(host.getByRole("group", { name: "Communication symbols" }).first()).toBeVisible();
  await expect(host).toHaveAttribute("data-switch-method", "switch_1");
  expect(new Set(cfg.scanSequence).size).toBeGreaterThan(2);
  let symbols = 0;
  for (const name of cfg.scanSequence) {
    const highlighted = host.locator('[data-scan-highlighted="true"]');
    await expect(async () => {
      await expect(highlighted).toHaveAccessibleName(name, { timeout: 75 });
    }).toPass({ intervals: [30, 50], timeout: 90_000 });
    if (await highlighted.getAttribute("data-aac-symbol-id")) symbols++;
    await p.keyboard.press("Space");
  }
  expect(symbols).toBeGreaterThan(0);
  await expect(p.getByRole("heading", { name: /lesson work recorded|lesson complete/i })).toBeVisible();
}
