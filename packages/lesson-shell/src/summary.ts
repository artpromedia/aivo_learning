/**
 * Session summary builder — one payload, five audiences (specs/05 §1).
 *
 * The same object renders on parent / teacher / caregiver / therapist /
 * district surfaces (audience trimming happens at the read layer, via
 * `projectSummaryForAudience` below — server-side, never hidden in the
 * client). Learner dignity rule: nothing here would embarrass the learner;
 * nothing on the learner's celebration screen hides struggle from adults.
 *
 * Spec 4 (adult session review): the builder additionally derives, from real
 * session state only, the per-session scaffold counts and the independent-
 * vs-supported split. Fields a topology cannot genuinely derive stay absent.
 */
import type { Lesson, LessonShellState, RenderProfile, SessionSummary, StepOutcome, SummaryAudience } from "./types.js";
import type { TutorShellDefinition } from "./registry.js";
import { activeMinutes } from "./machine.js";
import { rollupTaskEvidence, taskEvidenceFlags } from "./task-support/summary.js";

export interface BuildSummaryInput {
  learnerId: string;
  learnerName: string;
  shell: TutorShellDefinition;
  lesson: Lesson;
  state: LessonShellState;
  renderProfile: RenderProfile;
  now: Date;
  completed: boolean;
  /** Lesson source template id (provenance) — optional; absent = not stamped. */
  templateId?: string;
  /** LJ WS4 (C-B7): BCP-47 locale for localized summary lines (en default; es / es-* Spanish). */
  locale?: string;
}

function isSpanishLocale(locale: string | undefined): boolean {
  const base = (locale ?? "").trim().toLowerCase().split(/[-_]/)[0];
  return base === "es";
}

export function buildSessionSummary(input: BuildSummaryInput): SessionSummary {
  const { state, lesson, shell } = input;
  const es = isSpanishLocale(input.locale);

  const flags: string[] = [];
  const supportSteps = state.outcomes.filter((o) => o.result === "support").length;
  // CR-A: a step the learner passed (the unscored alternative) is neither
  // attempted nor completed work, and a passed check is not a missed check.
  const skippedSteps = state.outcomes.filter((o) => o.skipped).length;
  // A gentle try records participation. Do not present it as a missed check.
  const checkOutcomes = state.outcomes.filter(
    (o) => o.isCheck && !o.skipped && o.responseInterpretation?.version !== "gentle-attempt/v1",
  );
  const checksRight = checkOutcomes.filter((o) => o.result === "correct").length;
  if (checkOutcomes.length > 0) {
    flags.push(
      es
        ? `Acertó ${checksRight} de ${checkOutcomes.length} comprobaciones de lo aprendido`
        : `Got ${checksRight} of ${checkOutcomes.length} show-what-you-know checks right`,
    );
  }
  if (state.hintsUsed > 0) {
    flags.push(
      es
        ? `Usó ${state.hintsUsed} pista${state.hintsUsed === 1 ? "" : "s"}`
        : `Used ${state.hintsUsed} hint${state.hintsUsed === 1 ? "" : "s"}`,
    );
  }
  if (supportSteps > 0) {
    flags.push(
      es
        ? `Resolvió ${supportSteps} paso${supportSteps === 1 ? "" : "s"} junto con ${shell.name}`
        : `Solved ${supportSteps} step${supportSteps === 1 ? "" : "s"} together with ${shell.name}`,
    );
  }
  if (state.breaks > 0) {
    flags.push(
      es
        ? `Tomó ${state.breaks} descanso${state.breaks === 1 ? "" : "s"} y regresó`
        : `Took ${state.breaks} break${state.breaks === 1 ? "" : "s"} and came back`,
    );
  }
  const spoke = state.outcomes.some((o) => o.kind === "speak");
  if (spoke) {
    flags.push(es ? "Explicó su razonamiento en voz alta" : "Explained thinking out loud");
  }
  // ADAPT/RETEACH evidence: adults see the branch AND how the reassessment
  // landed — struggle is never hidden, and neither is the recovery.
  for (const r of state.reteach?.entries ?? []) {
    flags.push(
      r.passed === true
        ? r.practice === "guided"
          ? // C03: the re-asked item is the one the explainer narrated — the
            // pass counts as guided practice, never as an independent check.
            es
              ? "Falló una comprobación, recibió otra explicación y la completó con apoyo del ejemplo resuelto"
              : "Missed a check, was retaught another way, then passed it with the worked example's support"
          : es
            ? "Falló una comprobación, recibió otra explicación y luego la resolvió de forma independiente"
            : "Missed a check, was retaught another way, then passed it independently"
        : r.passed === false
          ? es
            ? "Falló una comprobación y recibió otra explicación — sigue practicando"
            : "Missed a check and was retaught another way — still working on it"
          : es
            ? "Falló una comprobación y recibió otra explicación"
            : "Missed a check and was retaught another way",
    );
  }
  // task-support@v1: what each attempt evidenced (selection vs model
  // reconstruction vs own production), from the persisted receipts.
  flags.push(...taskEvidenceFlags(state.outcomes));
  if (skippedSteps > 0) {
    flags.push(
      es
        ? `Saltó ${skippedSteps} paso${skippedSteps === 1 ? "" : "s"} sin responder (sin calificación)`
        : `Skipped ${skippedSteps} step${skippedSteps === 1 ? "" : "s"} without answering (not scored)`,
    );
  }
  if (flags.length === 0) {
    flags.push(
      es ? "Trabajó toda la lección sin ayuda adicional" : "Worked straight through without extra help",
    );
  }

  // ---- Spec 4 panel (b): per-session scaffold counts from REAL state only.
  // No cross-week fading claim is derivable here, so none is fabricated —
  // the UI labels these as this-session counts.
  const reteachCount = state.reteach?.entries?.length ?? 0;
  const scaffoldsUsed: Array<{ name: string; count: number }> = [];
  if (state.hintsUsed > 0) scaffoldsUsed.push({ name: "hint", count: state.hintsUsed });
  if (supportSteps > 0) scaffoldsUsed.push({ name: "solve_together", count: supportSteps });
  if (reteachCount > 0) scaffoldsUsed.push({ name: "retaught_another_way", count: reteachCount });

  // ---- Spec 4 panel (c): independent vs supported over graded work.
  // Solo = solved correctly with no hints and no solve-together; supported =
  // solve-together steps, guided-kind steps (C-B2), plus correct answers that
  // needed hints. Supported work is "growing" on adult surfaces and never
  // credits independent mastery there.
  const graded = state.outcomes.filter(
    (o) => o.result === "correct" || o.result === "incorrect" || o.result === "support",
  );
  // C03 + LJ WS4 (C-B2): both narrated worked-example passes and authored
  // guidedWorkedExample steps land under `supported`, never `solo`.
  const stepById = new Map(lesson.steps.map((s) => [s.id, s]));
  const guided = (o: StepOutcome) =>
    o.practice === "guided" || Boolean(stepById.get(o.stepId)?.guidedWorkedExample);
  const solo = graded.filter((o) => o.result === "correct" && o.hintsUsed === 0 && !guided(o)).length;
  const supported = graded.filter(
    (o) => o.result === "support" || (o.result === "correct" && (o.hintsUsed > 0 || guided(o))),
  ).length;
  const workedExampleSteps = graded.filter(
    (o) => guided(o) && (o.practiceReason === "worked_example_narrated" || o.practiceReason === "worked_example_served"),
  ).length;
  if (workedExampleSteps > 0) scaffoldsUsed.push({ name: "worked_example", count: workedExampleSteps });
  // An adaptive action (worked example / try-with-me) modelled the item's
  // answer: the pass is supported practice and adults see that support.
  const answerExposedSteps = graded.filter((o) => guided(o) && o.practiceReason === "answer_exposed_by_support").length;
  if (answerExposedSteps > 0) scaffoldsUsed.push({ name: "answer_modelled", count: answerExposedSteps });
  const taskAssisted = graded.filter((o) => guided(o) && o.practiceReason === "task_support_assistance").length;
  if (taskAssisted > 0) scaffoldsUsed.push({ name: "task_support", count: taskAssisted });
  const taskEvidence = rollupTaskEvidence(state.outcomes);

  return {
    learnerId: input.learnerId,
    learner: input.learnerName,
    tutorSlug: shell.slug,
    tutorName: shell.name,
    subject: shell.subject,
    lesson: lesson.title,
    skillCode: lesson.skillCode,
    completed: input.completed,
    date: input.now.toISOString(),
    mins: activeMinutes(state, input.now),
    hintsUsed: state.hintsUsed,
    breaks: state.breaks,
    stars: state.stars,
    masteryFrom: state.masteryStart,
    masteryTo: state.masteryEst,
    confidence: {
      ...(state.confidenceStart ? { start: state.confidenceStart } : {}),
      ...(state.confidenceEnd ? { end: state.confidenceEnd } : {}),
    },
    flagsUsed: flags,
    supportsActive: input.renderProfile.supports,
    nextUp: lesson.nextUp,
    homeworkTie: lesson.homeworkTie,
    // P9 (D03): steps with a RECORDED outcome — real state, never the plan
    // length. `nextReview` stays absent until a real scheduler exists: a
    // review date is never inferred from elapsed time.
    attempted: state.outcomes.length - skippedSteps,
    ...(skippedSteps > 0 ? { skipped: skippedSteps } : {}),
    ...(scaffoldsUsed.length > 0 ? { scaffoldsUsed } : {}),
    // RT D1 S3: `scored` is the explicit discriminator between an ungradable
    // session (false — the UI shows the honest "not scored" card) and a
    // graded one (true, with the independent split). Its absence means a
    // legacy summary where the client must stay silent.
    scored: graded.length > 0,
    ...(graded.length > 0 ? { independent: { solo, supported } } : {}),
    ...(input.templateId ? { templateId: input.templateId } : {}),
    ...(taskEvidence ? { taskEvidence } : {}),
  };
}

// ---------------------------------------------------------------------------
// Server-side RBAC audience trimming (Spec 4)
// ---------------------------------------------------------------------------

/**
 * Map a verified server identity role onto a summary audience. Accepts both
 * the service role vocabulary (@aivo/security `Role`, UPPER_SNAKE) and the
 * web session vocabulary (lower-case). Unknown roles get the MOST trimmed
 * projection (district) — never a fuller one by accident.
 *
 *  - family: parent / caregiver / the learner's own record / platform ops /
 *    trusted service principals (their downstream re-applies trimming).
 *  - teacher: class staff — full minus memories-adjacent fields, enforced by
 *    allowlist construction (no memory field can ever ride along unlisted).
 *  - therapist: gentle roll-up only — graded academics summarized, never
 *    itemized.
 *  - district: aggregate-safe — per-learner names and free-text observation
 *    strings absent from the payload itself.
 */
export function summaryAudienceForRole(role: string | null | undefined): SummaryAudience {
  switch ((role ?? "").toUpperCase()) {
    case "PARENT":
    case "CAREGIVER":
    case "LEARNER":
    case "PLATFORM_ADMIN":
    case "SERVICE":
      return "family";
    case "TEACHER":
    case "SCHOOL_ADMIN":
    case "SPED_LEAD":
    case "ADMIN":
      return "teacher";
    case "THERAPIST":
      return "therapist";
    case "DISTRICT_ADMIN":
    case "NONPROFIT_ADMIN":
    case "FOUNDATION_ADMIN":
    default:
      return "district";
  }
}

/**
 * Every SessionSummary key a TEACHER may see. Built as an explicit allowlist
 * (not a delete-list) so future memories-adjacent additions to the payload
 * stay invisible to non-family audiences unless deliberately listed here.
 * Includes the persisted serve-provenance extras (ADR 0014) that ride on
 * stored summary rows next to the schema fields.
 */
const TEACHER_KEYS: readonly string[] = [
  "learnerId", "learner", "tutorSlug", "tutorName", "subject", "lesson", "skillCode",
  "completed", "date", "mins", "hintsUsed", "breaks", "stars", "masteryFrom", "masteryTo",
  "confidence", "flagsUsed", "supportsActive", "nextUp", "homeworkTie",
  "explainerOffered", "explainerOutcome", "explainerSupports",
  "agentActionCount", "scaffoldsUsed", "scored", "independent", "skipped", "servedTier", "templateId", "profileVersion",
  "contentSource", "generationMode", "fallbackReason",
];

/**
 * Therapist: gentle roll-up only. Keeps regulation / confidence / supports /
 * breaks and honest counts; graded mastery numbers (masteryFrom/To, stars)
 * and itemized evidence strings (flagsUsed) are absent from the payload.
 */
const THERAPIST_KEYS: readonly string[] = [
  "learnerId", "learner", "tutorSlug", "tutorName", "subject", "lesson",
  "completed", "date", "mins", "hintsUsed", "breaks",
  "confidence", "supportsActive",
  "explainerOffered", "explainerOutcome", "explainerSupports",
  "agentActionCount", "scaffoldsUsed", "scored", "independent", "skipped", "servedTier", "templateId", "profileVersion",
  "contentSource", "generationMode", "fallbackReason",
];

/**
 * District: aggregate-safe. The learner's name and every free-text
 * observation string (flagsUsed, confidence check-in words) are absent from
 * the payload itself — server-side, not hidden client-side. Numbers and
 * closed-vocabulary fields remain for aggregation.
 */
const DISTRICT_KEYS: readonly string[] = [
  "learnerId", "tutorSlug", "tutorName", "subject", "lesson", "skillCode",
  "completed", "date", "mins", "hintsUsed", "breaks", "stars", "masteryFrom", "masteryTo",
  "supportsActive", "nextUp", "homeworkTie",
  "explainerOffered", "explainerOutcome", "explainerSupports",
  "agentActionCount", "scaffoldsUsed", "scored", "independent", "skipped", "servedTier", "templateId", "profileVersion",
  "contentSource", "generationMode", "fallbackReason",
];

function pickKeys(summary: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (key in summary && summary[key] !== undefined) out[key] = summary[key];
  }
  return out;
}

/**
 * Pure, shared audience projection for the ONE SessionSummary payload —
 * consumed by BOTH summary read paths (learning-svc routes and the web
 * in-process mirror), so the trim is identical everywhere. Family audiences
 * get the payload untouched; every other audience gets an allowlist
 * projection (by construction — unknown keys never leak). Tolerates the
 * loose stored shape (JSONB row) and returns a plain object; non-object
 * input is returned as-is so a corrupt row degrades to what it was.
 */
export function projectSummaryForAudience<T>(summary: T, audience: SummaryAudience): T {
  if (summary === null || typeof summary !== "object" || Array.isArray(summary)) return summary;
  const raw = summary as unknown as Record<string, unknown>;
  switch (audience) {
    case "family":
      return summary;
    case "teacher":
      return pickKeys(raw, TEACHER_KEYS) as unknown as T;
    case "therapist":
      return pickKeys(raw, THERAPIST_KEYS) as unknown as T;
    case "district":
    default:
      return pickKeys(raw, DISTRICT_KEYS) as unknown as T;
  }
}
