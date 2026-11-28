#!/usr/bin/env node
/**
 * LJ wave staging personas (docs/redteam-learner-journeys-2026-11-28, README 6.6).
 *
 * The manifest (`seed-staging-personas.mjs`) carries them under
 * `learnerJourneyPersonas`, keyed:
 *   - `p1LjMathAtGrade5`: Persona 1, grade 7, math at grade 5, ELA on grade,
 *     IEP read-aloud + extended time, soccer interest, Spanish-speaking
 *     parent. Seeded on the WS1 branch, not in this module.
 *   - `p2LjMotorAccess`: Persona 2, below. A grade-4 learner with a physical
 *     disability who reads on grade level and uses a device with a partner's
 *     help. Discovery must run scored items in partner mode and produce a
 *     measured reading level (finding B-01). The family also has a non-parent
 *     caregiver (B-13: must not see diagnoses or professional notes) and a
 *     speech-language pathologist (B-02: the SLP form must reach Speech).
 *
 * The persona's intake answers (partner-assisted device use, the parent's
 * reported context, the SLP's focus areas) are NOT seeded: the acceptance
 * journeys enter them through the product forms, because the defects live on
 * that path. Re-seeding resets the learner row (functioning level STANDARD).
 *
 * Usage:
 *   node scripts/ops/seed-staging-personas-lj.mjs --self-test
 *   STAGING_PERSONA_PASSWORD=... node scripts/ops/seed-staging-personas-lj.mjs \
 *     --fixtures-out lj-fixtures.json [--sessions sessions.json] [--sign-in]
 *   node scripts/ops/seed-staging-personas-lj.mjs --dry-run --fixtures
 * The fixtures file is AIVO_LJ_FIXTURES_JSON for `e2e/playwright.lj-staging.config.ts`.
 * It holds session cookies: it is written with mode 0600 and stays out of git.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_DOMAIN = "staging.aivo.invalid";

/** The manifest keys of the LJ personas. Persona 1's seed lives on the WS1 branch. */
export const LJ_PERSONA_KEYS = Object.freeze({ persona1: "p1LjMathAtGrade5", persona2: "p2LjMotorAccess" });

/** Persona 2 ids. Segment `0b02` keeps them apart from the P1–P5 id ranges. */
export const LJ_P2_IDS = Object.freeze({
  tenant: "a1b00000-0b02-4000-8000-000000000001",
  guardian: "a1b00001-0b02-4000-8000-000000000001",
  learnerUser: "a1b00001-0b02-4000-8000-000000000002",
  caregiver: "a1b00001-0b02-4000-8000-000000000003",
  speechTherapist: "a1b00001-0b02-4000-8000-000000000004",
  learner: "a1b00003-0b02-4000-8000-000000000001",
});

export function buildP2LjMotorAccess() {
  return {
    id: LJ_PERSONA_KEYS.persona2,
    label: "LJ Persona 2: grade-4 learner with a physical disability, reads on grade level, answers through a partner",
    tenantId: LJ_P2_IDS.tenant,
    tenantSlug: "tenant-lj-p2-motor-access",
    planTier: "PRO_TRIAL",
    guardian: { userId: LJ_P2_IDS.guardian, slug: "lj-p2-guardian", email: `lj-p2-guardian@${EMAIL_DOMAIN}`, locale: "en" },
    // Not a parent: B-13 checks this account cannot read diagnoses or professional notes.
    caregiver: {
      userId: LJ_P2_IDS.caregiver, slug: "lj-p2-caregiver", email: `lj-p2-caregiver@${EMAIL_DOMAIN}`, role: "CAREGIVER", relationship: "grandparent",
    },
    speechTherapist: {
      userId: LJ_P2_IDS.speechTherapist, slug: "lj-p2-slp", email: `lj-p2-slp@${EMAIL_DOMAIN}`, role: "THERAPIST", specialty: "speech",
    },
    learner: {
      learnerId: LJ_P2_IDS.learner,
      userId: LJ_P2_IDS.learnerUser,
      email: `lj-p2-learner@${EMAIL_DOMAIN}`,
      slug: "persona-lj-p2-motor-access",
      displayName: "Rosa (Synthetic)",
      enrolledGrade: "grade_4",
      // What the persona can do, for the acceptance checks. Never seeded as a level.
      subjectLevels: { ela: "grade_4", math: "grade_4" },
      // Motor access is how she answers, not what she knows: she is STANDARD and verbal.
      functioningLevel: "STANDARD",
      communicationMode: "verbal",
      responseModes: ["partner"],
      // The intake answers the guardian gives in the acceptance journey (canonical enum values).
      accessIntake: { communicationMode: "verbal", deviceInteraction: "partner_assisted", responseMethod: "partner_response" },
      iep: { active: true, accommodations: ["scribe", "extended_time"] },
      thirdPartyAiConsent: true,
    },
  };
}

export function validateP2LjMotorAccess(p) {
  const errors = [];
  const checkUuid = (value, label) => {
    if (typeof value !== "string" || !UUID_RE.test(value)) errors.push(`${label} must be a valid UUIDv4 (got ${JSON.stringify(value)})`);
  };
  if (!p) return [`missing learnerJourneyPersonas.${LJ_PERSONA_KEYS.persona2}`];
  checkUuid(p.tenantId, "p2LjMotorAccess.tenantId");
  for (const k of ["guardian", "caregiver", "speechTherapist"]) checkUuid(p[k]?.userId, `p2LjMotorAccess.${k}.userId`);
  checkUuid(p.learner?.learnerId, "p2LjMotorAccess.learner.learnerId");
  checkUuid(p.learner?.userId, "p2LjMotorAccess.learner.userId");
  const l = p.learner ?? {};
  if (l.enrolledGrade !== "grade_4" || l.subjectLevels?.ela !== "grade_4") errors.push("p2LjMotorAccess learner must be grade_4 enrolled and read on grade level");
  // B-01: the persona exists to prove motor access never means pre-symbolic.
  if (l.functioningLevel !== "STANDARD" || l.communicationMode !== "verbal") errors.push("p2LjMotorAccess learner must be STANDARD and verbal");
  if (l.accessIntake?.deviceInteraction !== "partner_assisted") errors.push("p2LjMotorAccess intake must be partner_assisted device use");
  if (p.caregiver?.role !== "CAREGIVER" || p.caregiver?.relationship === "parent") errors.push("p2LjMotorAccess caregiver must be a non-parent CAREGIVER");
  if (p.speechTherapist?.role !== "THERAPIST" || p.speechTherapist?.specialty !== "speech") errors.push("p2LjMotorAccess needs a speech-language THERAPIST");
  return errors;
}

/** The LJ actors the staging journeys sign in as, and the persona address of each. */
export function ljPersonaActorEmails(manifest) {
  const p2 = manifest.learnerJourneyPersonas?.[LJ_PERSONA_KEYS.persona2];
  if (!p2) return {};
  return {
    p2LjGuardian: p2.guardian.email,
    p2LjLearner: p2.learner.email,
    p2LjCaregiver: p2.caregiver.email,
    p2LjSlp: p2.speechTherapist.email,
  };
}

/** AIVO_LJ_FIXTURES_JSON: seeded ids, plus sessions only from a real sign-in. Nothing is invented. */
export function buildLjFixtures(manifest, { sessions = {} } = {}) {
  const actors = Object.fromEntries(Object.keys(ljPersonaActorEmails(manifest)).map((a) => [a, sessions[a]]).filter(([, v]) => v));
  const p2 = manifest.learnerJourneyPersonas?.[LJ_PERSONA_KEYS.persona2];
  return {
    actors,
    ...(p2
      ? {
          [LJ_PERSONA_KEYS.persona2]: {
            tenantId: p2.tenantId,
            learnerId: p2.learner.learnerId,
            learnerName: p2.learner.displayName,
            enrolledGrade: p2.learner.enrolledGrade,
            guardianUserId: p2.guardian.userId,
            caregiverUserId: p2.caregiver.userId,
            speechTherapistUserId: p2.speechTherapist.userId,
          },
        }
      : {}),
  };
}

/** Actors still without a signed-in session. */
export function missingLjFixturePaths(data, manifest) {
  return Object.keys(ljPersonaActorEmails(manifest))
    .filter((actor) => !data.actors?.[actor]?.cookies?.length)
    .map((actor) => `actors.${actor}`);
}

/** Sign each actor in through the web sign-in form (same steps as signInPersonaActors). */
async function signInActors({ baseUrl, emails, password }) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  const sessions = {};
  const failures = [];
  try {
    for (const [actor, email] of Object.entries(emails)) {
      const context = await browser.newContext({ baseURL: baseUrl });
      const page = await context.newPage();
      try {
        await page.goto("/signin");
        if (await page.getByTestId("auth-clerk-start-screen").isVisible().catch(() => false)) {
          throw new Error("sign-in needs an email code (Clerk)");
        }
        await page.locator('input[name="email"]').fill(email);
        await page.locator('input[name="password"]').fill(password);
        await page.locator('button[type="submit"]').click();
        await page.waitForURL((url) => !/\/(?:signin|signup)(?:[/?#]|$)/.test(url.pathname), { timeout: 30_000 });
        sessions[actor] = await context.storageState();
      } catch (err) {
        failures.push(`${actor}: ${err?.message ?? err}`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  return { sessions, failures };
}

function argValue(argv, flag) {
  const i = argv.indexOf(flag);
  return i >= 0 ? argv[i + 1] : undefined;
}

async function main() {
  const argv = process.argv.slice(2);
  // Imported here, not at the top: the manifest module imports this one.
  const { buildStagingPersonasManifest, validatePersonasManifest } = await import("./seed-staging-personas.mjs");
  const manifest = buildStagingPersonasManifest();
  const errors = validatePersonasManifest(manifest);
  if (errors.length > 0) {
    console.error("Persona manifest validation FAILED:", errors);
    process.exit(1);
  }
  if (argv.includes("--self-test")) {
    const keys = Object.keys(manifest.learnerJourneyPersonas ?? {}).sort().join(",");
    console.log(`seed-staging-personas-lj --self-test PASSED (learnerJourneyPersonas=${keys}; actors=${Object.keys(ljPersonaActorEmails(manifest)).length})`);
    return;
  }
  const dryRun = argv.includes("--dry-run");
  const out = argValue(argv, "--fixtures-out");
  if (!out && !(dryRun && argv.includes("--fixtures"))) {
    console.error("Usage: --self-test | --fixtures-out FILE [--sessions FILE] [--sign-in] | --dry-run --fixtures");
    process.exit(2);
  }
  const { readFile, writeFile } = await import("node:fs/promises");
  const sessionsPath = argValue(argv, "--sessions");
  let sessions = sessionsPath ? JSON.parse(await readFile(sessionsPath, "utf8")) : {};
  let signInFailures = [];
  if (argv.includes("--sign-in") && !dryRun) {
    const password = process.env.STAGING_PERSONA_PASSWORD ?? "";
    if (password.length < 16) throw new Error("STAGING_PERSONA_PASSWORD (16+ characters) is required for --sign-in");
    const emails = Object.fromEntries(Object.entries(ljPersonaActorEmails(manifest)).filter(([a]) => !sessions[a]?.cookies?.length));
    const signed = await signInActors({ baseUrl: process.env.STAGING_BASE_URL ?? "https://staging.aivolearning.com", emails, password });
    sessions = { ...sessions, ...signed.sessions };
    signInFailures = signed.failures;
  }
  const data = buildLjFixtures(manifest, { sessions });
  const missing = missingLjFixturePaths(data, manifest);
  if (dryRun) {
    console.log(JSON.stringify({ mode: "dry-run", missing, fixtures: { ...data, actors: Object.keys(data.actors) } }, null, 2));
    return;
  }
  if (missing.length > 0) {
    console.error(JSON.stringify({ missing, signInFailures }, null, 2));
    throw new Error(`AIVO_LJ_FIXTURES_JSON is incomplete: ${missing.length} actor session(s) missing`);
  }
  await writeFile(out, JSON.stringify(data), { mode: 0o600 });
  console.log(`Wrote AIVO_LJ_FIXTURES_JSON to ${out} (${Object.keys(data.actors).length} actors)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
