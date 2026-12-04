/**
 * LJ wave WS2: tie discovery to what caregivers report
 * (docs/redteam-learner-journeys-2026-11-28, README 4.2 and 6.6; evidence B).
 *
 * Persona 2 (`p2LjMotorAccess`, scripts/ops/seed-staging-personas-lj.mjs): a
 * grade-4 learner with a physical disability who reads on grade level and uses
 * a device with a partner's help, her guardian, a grandparent caregiver and a
 * speech-language pathologist. Synthetic accounts on staging only.
 *
 *   B-01  The guardian's intake says "With a partner's help". Discovery must
 *         still run scored items, in partner mode, and finalize with a
 *         measured reading level, never the PRE_SYMBOLIC observational path.
 *   B-02  The SLP's form (discipline and SVC-SLP-01 focus areas) must reach the
 *         Speech area of discovery.
 *   B-13  The grandparent caregiver must not read diagnoses or professional
 *         notes through parent insights. The guardian still can.
 *
 * GATED: these fail on today's code by design (Devin WS2 items 1 and 8, Codex
 * WS2 item 1). They run only with AIVO_LJ_ACCEPTANCE=1, through
 * playwright.lj-staging.config.ts, which no CI job runs.
 *
 * Prerequisites: re-seed the personas (platform seed, then
 * `node scripts/ops/seed-staging-personas-lj.mjs --fixtures-out lj-fixtures.json --sign-in`),
 * then AIVO_LJ_FIXTURES_JSON="$(cat lj-fixtures.json)". The tests run in order:
 * B-02 needs the discovery bundle B-01 creates, and B-13 needs both intakes.
 */
import { expect, test, type Page } from "@playwright/test";
import { ljGate, ljSection, visitAsLj } from "./lj-harness";

/** The fixture section this spec reads (buildLjFixtures in seed-staging-personas-lj.mjs). */
interface P2LjMotorAccessFixture {
  tenantId: string;
  learnerId: string;
  learnerName: string;
  enrolledGrade: string;
  guardianUserId: string;
  caregiverUserId: string;
  speechTherapistUserId: string;
}

/** A unique marker in the SLP's notes, so B-13 can tell whether professional notes leaked. */
const SLP_NOTE = "LJ synthetic SLP note: follows two-step directions with a visual cue";
/** The parent-reported context the guardian enters; the diagnosis B-13 checks. */
const REPORTED_CONTEXT = /^Occupational therapy$/;
const MEASURED = ["sufficient", "provisional", "placed"];

const bff = (learnerId: string, path: string) => `/api/bff/assessment/api/${path.replace(":id", encodeURIComponent(learnerId))}`;

/**
 * Walk the role assessment the way an adult does: "not sure" on every
 * question, then the named choices, notes in every empty text box, then
 * attest and submit, and wait until the submission has synced.
 */
async function completeRoleAssessment(page: Page, learnerId: string, picks: RegExp[], note: string): Promise<void> {
  await page.goto(`/assessment/${encodeURIComponent(learnerId)}`);
  const submit = page.getByRole("button", { name: /^(submit assessment|enviar evaluación)$/i });
  const next = page.getByRole("button", { name: /save.*continue|guardar.*continuar/i }).first();
  for (let section = 0; section < 20; section++) {
    await expect(submit.or(next).first()).toBeVisible();
    if (await submit.isVisible()) break;
    for (const unsure of await page.getByRole("button", { name: /^(I.m not sure( yet)?|no (estoy segur[oa]|lo sé))$/i }).all()) {
      if (await unsure.isVisible()) await unsure.click();
    }
    for (const pick of picks) {
      const choice = page.getByRole("button", { name: pick });
      for (const option of await choice.all()) {
        if ((await option.isVisible()) && (await option.getAttribute("aria-pressed")) !== "true") await option.click();
      }
    }
    const confirm = page.getByRole("button", { name: /^yes.*confirm this is accurate|^sí.*confirmo/i });
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
    for (const field of await page.getByRole("textbox").all()) {
      if ((await field.isVisible()) && !(await field.inputValue())) await field.fill(note);
    }
    const heading = page.getByRole("heading", { level: 1 }).first();
    const title = await heading.innerText();
    await next.click();
    await expect.poll(async () => (await submit.isVisible()) || (await heading.innerText()) !== title).toBe(true);
  }
  const attest = page.getByRole("checkbox").first();
  if (!(await attest.isChecked())) await attest.check();
  await submit.click();
  const sync = page.getByTestId("role-assessment-sync-status");
  const checkSync = page.getByTestId("role-assessment-check-sync");
  await expect(sync).toBeVisible();
  await expect.poll(async () => {
    if ((await checkSync.isVisible()) && (await checkSync.isEnabled())) await checkSync.click();
    return sync.getAttribute("data-sync-status");
  }, { timeout: 90_000, intervals: [1000, 2500] }).toBe("synced");
}

/** Guardian consent for discovery, when it is not on file yet. */
async function ensureDiscoveryConsent(page: Page, learnerId: string): Promise<void> {
  await page.goto(`/onboarding/baseline-adaptive?learnerId=${encodeURIComponent(learnerId)}&step=consent`);
  const consent = page.getByRole("checkbox").first();
  if (await consent.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await consent.check();
    await page.getByRole("button", { name: /I agree.*continue|acepto.*continuar/i }).click();
    await expect(consent).toBeHidden();
  }
}

test.describe.serial("LJ WS2 Persona 2 and caregiver evidence @lj-acceptance", () => {
  ljGate();
  test.setTimeout(420_000);

  test("B-01: a partner-assisted grade-4 reader gets scored items in partner mode and a measured reading level", async ({ browser, baseURL }) => {
    const p2 = ljSection<P2LjMotorAccessFixture>(baseURL!, "p2LjMotorAccess");
    expect(p2.enrolledGrade).toBe("grade_4");

    // The guardian's intake: speaks in sentences, uses the device with a partner's help, answers through a partner.
    await visitAsLj(browser, baseURL!, "p2LjGuardian", async (page) => {
      await completeRoleAssessment(page, p2.learnerId, [
        /^Speaks in words & sentences$/,
        /^With a partner.s help$/,
        /^Through a partner$/,
        REPORTED_CONTEXT,
      ], "Rosa answers by pointing; her partner taps what she points to.");
      await ensureDiscoveryConsent(page, p2.learnerId);
    });

    // Discovery, with the partner beside her.
    await visitAsLj(browser, baseURL!, "p2LjLearner", async (page) => {
      await page.goto(`/learner/baseline?learnerId=${encodeURIComponent(p2.learnerId)}`);
      await page.getByRole("button", { name: /i.m ready|estoy listo/i }).click();
      await page.getByRole("button", { name: /yes, let.s go|sí, vamos/i }).click();
      await page.getByTestId("baseline-mode-partner").click();
      const endpoint = `/api/bff/assessment/api/baseline/${encodeURIComponent(p2.learnerId)}`;
      const [start] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === `${endpoint}/start`),
        page.getByRole("button", { name: /let.s start|empezamos/i }).click(),
      ]);
      expect(start.ok(), `discovery start returned HTTP ${start.status()}`).toBe(true);
      const started = (await start.json()) as { done: boolean; item: { sourceMode?: string; choices: unknown[] } | null };
      expect(started.done, "B-01: the run must not complete at start on the observational path").toBe(false);
      expect(started.item, "B-01: a scored item is served").not.toBeNull();
      expect(started.item!.sourceMode).not.toBe("observational");
      expect(started.item!.choices.length).toBeGreaterThan(1);

      // Answer every item (the partner taps the choice she points to). Correctness is irrelevant here.
      const exit = page.getByTestId("baseline-exit-skip");
      const breather = page.getByTestId("baseline-breather-continue").or(page.getByTestId("baseline-break-keep-going"));
      const confirm = page.getByRole("button", { name: /that.s my answer|esa es mi respuesta/i });
      let answered = 0;
      for (let i = 0; i < 40 && !(await exit.isVisible()); i++) {
        // Discovery choices are radios since the shared choice layout; the
        // aria-pressed form stays until staging serves that build.
        const choice = page.locator('main [role="radiogroup"] [role="radio"], main button[aria-pressed]').first();
        await expect(choice.or(breather).or(exit).first()).toBeVisible({ timeout: 60_000 });
        if (await exit.isVisible()) break;
        if (await breather.isVisible()) {
          await breather.click();
          continue;
        }
        await choice.click();
        const [responded] = await Promise.all([
          page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === `${endpoint}/respond`),
          confirm.click(),
        ]);
        expect(responded.ok(), `respond returned HTTP ${responded.status()}`).toBe(true);
        expect(((await responded.json()) as { skipped?: boolean }).skipped ?? false).toBe(false);
        answered++;
      }
      expect(answered, "a measured run answers at least the minimum item count").toBeGreaterThanOrEqual(6);
      const [finalized] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname === `${endpoint}/finalize`),
        exit.click(),
      ]);
      expect(finalized.ok(), "discovery finalizes").toBe(true);
    });

    // The guardian sees a measured reading placement, not "not measured" everywhere.
    await visitAsLj(browser, baseURL!, "p2LjGuardian", async (page) => {
      const res = await page.request.get(bff(p2.learnerId, "baseline/:id/placements"));
      expect(res.ok(), `placements returned HTTP ${res.status()}`).toBe(true);
      const body = (await res.json()) as { placements: Array<{ subjectKey: string; status: string; deliveryBand: string | null; itemsSeen: number }>; placementSource: string | null };
      const reading = body.placements.find((p) => /^(ela|reading)/i.test(p.subjectKey));
      expect(reading, "a reading/ELA placement exists").toBeDefined();
      expect(MEASURED, `B-01: reading must be measured, got ${reading!.status}`).toContain(reading!.status);
      expect(reading!.deliveryBand).not.toBeNull();
      expect(reading!.itemsSeen).toBeGreaterThan(0);
      expect(body.placementSource ?? "").not.toMatch(/observational|pre_symbolic/i);
    });
  });

  test("B-02: the SLP's focus areas reach the Speech area of discovery", async ({ browser, baseURL }) => {
    const p2 = ljSection<P2LjMotorAccessFixture>(baseURL!, "p2LjMotorAccess");
    await visitAsLj(browser, baseURL!, "p2LjSlp", async (page) => {
      await completeRoleAssessment(page, p2.learnerId, [
        /^Speech-language$/,
        /^Receptive language & multi-step directions$/,
        /^Phonological awareness & speech sound production$/,
      ], SLP_NOTE);
    });
    await visitAsLj(browser, baseURL!, "p2LjGuardian", async (page) => {
      await expect.poll(async () => {
        const res = await page.request.get(bff(p2.learnerId, "baseline/:id/discovery"));
        if (!res.ok()) return `HTTP ${res.status()}`;
        const { discovery } = (await res.json()) as { discovery: { areas: Array<{ key: string; state: string; reason: string }> } };
        const speech = discovery.areas.find((a) => a.key === "speech");
        return speech ? `${speech.state}/${speech.reason}` : "no speech area";
      }, { message: "B-02: the Speech area must be filled by the SLP's governed record", timeout: 90_000, intervals: [2000, 5000] })
        .toMatch(/^(provisional|sufficient)\/(?!awaiting_external_evidence)/);
    });
  });

  test("B-13: a grandparent caregiver cannot read diagnoses or professional notes in parent insights", async ({ browser, baseURL }) => {
    const p2 = ljSection<P2LjMotorAccessFixture>(baseURL!, "p2LjMotorAccess");
    const insights = bff(p2.learnerId, "assessments/parent/:id/insights");
    // Control: the guardian's own insights carry the reported context, so the data exists.
    await visitAsLj(browser, baseURL!, "p2LjGuardian", async (page) => {
      const res = await page.request.get(insights);
      expect(res.ok(), `guardian insights returned HTTP ${res.status()}`).toBe(true);
      const { profile } = (await res.json()) as { profile: { documentedConditions?: unknown[] } };
      expect(profile.documentedConditions?.length ?? 0, "the guardian's reported context is on file").toBeGreaterThan(0);
    });
    await visitAsLj(browser, baseURL!, "p2LjCaregiver", async (page) => {
      const res = await page.request.get(insights);
      if (res.status() === 403 || res.status() === 404) return; // refused outright: nothing leaks
      expect(res.ok(), `caregiver insights returned HTTP ${res.status()}`).toBe(true);
      const body = (await res.json()) as { profile?: { documentedConditions?: unknown[] } };
      const raw = JSON.stringify(body);
      expect(body.profile?.documentedConditions ?? [], "B-13: no diagnoses for a non-parent caregiver").toEqual([]);
      expect(raw, "B-13: no parent-reported diagnosis labels").not.toMatch(/occupational[_ ]therapy/i);
      expect(raw, "B-13: no professional notes").not.toContain(SLP_NOTE);
    });
  });
});
