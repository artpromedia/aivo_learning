import { lessonExplainersEnabledForTenant } from "./lesson-explainer.js";
import { generatedExplainerLanguageUnsupported } from "./lesson-explainer-offer.js";
import type { StoredGeneratedLesson } from "./generated-studio-v1/index.js";
import { readStoredOverviewLevel } from "./lesson-overview-level.js";
import { ensureGeneratedOverviewExtension } from "./lesson-overview-extensions.js";
import { generatedOverviewPreparationEnabled, prewarmNeutralOverview, queueOverviewPrewarm } from "./lesson-overview-prewarm.js";
import { effectiveLessonScriptModeForTenant } from "./lesson-script-mode.js";
import { studioOverviewIdentity, studioOverviewLesson } from "./lesson-studio-explainer.js";

/** Runs only after publication; the accepted Studio item texts are exclusions, never storyboard copy. */
export function queuePublishedStudioOverview(db: any, input: {
  tenantId: string;
  tutorSlug: string;
  stored: StoredGeneratedLesson;
  provenance: unknown;
}): boolean {
  if (!generatedOverviewPreparationEnabled()) return false;
  const provenance = input.provenance as { overviewLevel?: unknown; contentLocale?: string; overviewWriterMode?: unknown } | null;
  const mode = provenance?.overviewWriterMode;
  const locale = provenance?.contentLocale;
  const level = readStoredOverviewLevel(provenance?.overviewLevel);
  if ((mode !== "llm_required" && mode !== "llm_preferred") || mode !== effectiveLessonScriptModeForTenant(input.tenantId) ||
      !level || !locale || generatedExplainerLanguageUnsupported(locale)) return false;
  const lesson = studioOverviewLesson(input.stored);
  if (!lesson) return false;
  const identity = studioOverviewIdentity(input.stored);
  return queueOverviewPrewarm(`studio:${input.tenantId}:${identity.lessonContentHash}:${JSON.stringify(level)}:${locale}`, async () => {
    if (!(await lessonExplainersEnabledForTenant(db, input.tenantId))) return;
    const studioItems = input.stored.lesson.steps;
    const { objective, title } = lesson;
    const facts = lesson.steps.filter((step) => step.kind === "teach").flatMap((step) => [step.prompt, ...(step.chunks ?? [])]);
    await ensureGeneratedOverviewExtension(db, {
      reviewedStudioLesson: {
        title,
        objective,
        facts,
        item_prompts: studioItems.map((step) => step.prompt),
        // Options are all treated as exclusions because the Studio key is server-held.
        item_answers: studioItems.flatMap((step) => step.options),
      },
      tenantId: input.tenantId,
      ...identity,
      overviewLevel: level,
      locale,
      lessonScriptMode: mode,
    });
    await prewarmNeutralOverview(db, {
      ...identity,
      tenantId: input.tenantId,
      tutorSlug: input.tutorSlug,
      lesson,
      overviewLevel: level,
      locale,
      contentScope: `tenant:${input.tenantId}`,
    });
  });
}
