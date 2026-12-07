import type { ExpandedLessonSource } from "@aivo/lesson-media";
import type { TutorKey } from "@aivo/billing-entitlements";
import { getTutorShell } from "@aivo/lesson-shell";
import { readExplainerPresentationPreference } from "./explainer-presentation.js";
import { lessonExplainersEnabledForTenant, type EnsureExplainerArgs } from "./lesson-explainer.js";
import { generatedExplainerLanguageUnsupported, prepareSessionExplainerOffer, type PreparedExplainerOffer } from "./lesson-explainer-offer.js";
import type { StoredGeneratedLesson } from "./generated-studio-v1/index.js";
import type { StudioGenerationResult } from "./lesson-studio-generation.js";
import type { ResolvedStudioPlan } from "./lesson-studio-plan.js";

function speakableClauses(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).map((clause) => clause.trim())
    .filter((clause) => clause.length > 0 && clause.length <= 160);
}

/** Project only introduction and source material. This never copies work prompts, options, feedback or answer keys. */
export function studioOverviewLesson(stored: Pick<StoredGeneratedLesson, "lesson">): ExpandedLessonSource | null {
  const { title, steps } = stored.lesson;
  const ideas = steps.flatMap((step, index) => {
    const goal = speakableClauses(step.goal)[0];
    if (!goal) return [];
    return [{
      id: `studio-idea-${index + 1}`,
      stage: "learn",
      kind: "teach",
      title: step.title,
      prompt: goal,
      chunks: step.materials.flatMap(speakableClauses).slice(0, 3),
    }];
  });
  const introduction = ideas[0];
  if (!introduction) return null;
  const objective = introduction.prompt;
  const material = ideas.flatMap((step) => step.chunks).slice(0, 2);
  return {
    title,
    objective,
    why: "",
    already: [],
    byEnd: objective,
    skillCode: "studio",
    nextUp: ideas[1]?.prompt ?? objective,
    steps: [
      ...ideas,
      ...(material.length ? [{
        id: "studio-demonstration",
        stage: "guided",
        kind: "demonstration",
        prompt: material[0]!,
        chunks: material.slice(1),
      }] : []),
    ],
  };
}

export function studioOverviewIdentity(stored: Pick<StoredGeneratedLesson, "contentSha256">) {
  return {
    lessonTemplateId: `studio:${stored.contentSha256}`,
    lessonVersion: 1,
    lessonContentHash: `sha256:${stored.contentSha256}`,
  };
}

export async function prepareStudioExplainer(
  db: any,
  input: {
    tenantId: string;
    learnerId: string;
    tutorSlug: TutorKey;
    generation: StudioGenerationResult;
    resolved: ResolvedStudioPlan;
    log: EnsureExplainerArgs["log"];
  },
): Promise<PreparedExplainerOffer & { explainerSessionId?: string }> {
  const { generation, resolved } = input;
  if (!(await lessonExplainersEnabledForTenant(db, input.tenantId))) return {};
  if (generatedExplainerLanguageUnsupported(generation.contentLocale)) {
    return { explainerUnavailableReason: "language_unsupported" };
  }
  const lessonSessionId = generation.lessonSessionId;
  const tutor = getTutorShell(input.tutorSlug);
  const lesson = studioOverviewLesson(generation.stored);
  if (!lessonSessionId || !tutor || !lesson) return {};
  const chunking = resolved.executiveFunction.chunkingRequired;
  const readAloud = resolved.presentation.presentation.readAloud;
  const preference = await readExplainerPresentationPreference(db, { ...input, lessonSessionId }).catch(() => undefined);
  const response = await prepareSessionExplainerOffer(db, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    lessonSessionId,
    lesson,
    ...studioOverviewIdentity(generation.stored),
    generatedLesson: true,
    locale: generation.contentLocale!,
    overviewLevel: generation.overviewLevel,
    // Studio sources and reviewed generation context are tenant-authorized.
    contentScope: `tenant:${input.tenantId}`,
    tutor,
    renderProfile: {
      readAloudAuto: readAloud,
      chunking,
      reducedChoices: Boolean(resolved.presentation.maxChoices && resolved.presentation.maxChoices <= 3),
      largeText: false,
      visualsFirst: resolved.presentation.access.visualSupport !== "none",
      simplifiedCopy: false,
      breakReminders: false,
      confidenceGoal: false,
      voiceSupport: readAloud,
      extraWaitTime: false,
      reducedMotion: resolved.presentation.presentation.reducedMotion,
      highContrast: false,
      switchScan: false,
      supports: [],
      brainLine: "",
    },
    accessibility: { audioDescriptionPreferred: resolved.requiredAccommodations.includes("audio_description") },
    pacing: "moderate",
    pacingSupport: chunking,
    preference,
    log: input.log,
  });
  return response.explainer ? { ...response, explainerSessionId: lessonSessionId } : response;
}
