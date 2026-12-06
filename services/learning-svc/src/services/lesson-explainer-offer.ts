import type { ExplainerPresentationPreference } from "@aivo/aivo-intelligence-contracts";
import type {
  ExpandedExplainerDescriptor,
  ExplainerOfferFallbackReason,
  ExplainerUnavailableReason,
  LessonExplainerDescriptor,
} from "@aivo/lesson-media";
import { ensureExpandedExplanation, expandedExplanationOffer, renderInfoFor } from "./lesson-explanations.js";
import { ensureExplainerForSession, type EnsureExplainerArgs } from "./lesson-explainer.js";

export function generatedExplainerLanguageUnsupported(locale: string | null | undefined): boolean {
  return !/^en(?:-[a-z0-9]{2,8})*$/i.test(locale?.trim() ?? "");
}

export interface PreparedExplainerOffer {
  explainer?: LessonExplainerDescriptor;
  explainerUnavailableReason?: ExplainerUnavailableReason;
}

/** The preview and full overview use the same session ledgers on both lesson surfaces. */
export async function prepareSessionExplainerOffer(
  db: any,
  input: EnsureExplainerArgs & {
    generatedLesson: boolean;
    pacingSupport: boolean;
    preference?: ExplainerPresentationPreference;
  },
): Promise<PreparedExplainerOffer> {
  if (input.generatedLesson && generatedExplainerLanguageUnsupported(input.locale)) {
    return { explainerUnavailableReason: "language_unsupported" };
  }
  const descriptor = await ensureExplainerForSession(db, input);
  if (!descriptor) return {};
  if (descriptor.status !== "ready") return { explainer: descriptor };

  const preview = { ...descriptor, ...(await renderInfoFor(db, {
    lessonSessionId: input.lessonSessionId,
    assetId: descriptor.explainerId,
    tenantId: input.tenantId,
    request: true,
  })) };
  let overview: ExpandedExplainerDescriptor | null = null;
  try {
    const candidate = await ensureExpandedExplanation(db, {
      ...input,
      purpose: "preview",
      focusStepId: null,
      alreadyExposedStepIds: [],
      contentScope: input.contentScope ?? "global",
      audioDescriptionPreferred: Boolean(input.accessibility?.audioDescriptionPreferred),
    });
    overview = expandedExplanationOffer(candidate);
  } catch (err) {
    input.log.warn({ event: "lesson_overview.prepare_failed", err }, "overview unavailable on prepare");
  }
  return { explainer: lessonExplainerOffer(preview, overview, input) };
}

export function lessonExplainerOffer(
  preview: LessonExplainerDescriptor,
  candidate: ExpandedExplainerDescriptor | null,
  options: { pacingSupport: boolean; preference?: ExplainerPresentationPreference },
): LessonExplainerDescriptor {
  const overview = candidate?.contentHash === preview.contentHash ? candidate : null;
  let reason: ExplainerOfferFallbackReason | undefined;
  if (overview?.status === "not_applicable") reason = "overview_not_applicable";
  else if (overview?.status !== "ready") reason = "overview_unavailable";
  else if (overview.render?.pending) reason = "overview_render_pending";
  else if (overview.render && overview.render.status !== "ready") reason = "overview_render_unavailable";
  else if (options.pacingSupport) reason = "pacing_support";
  else if (options.preference?.firstOffer === "preview") reason = "presentation_preference";

  return {
    ...preview,
    ...(overview ? { overview } : {}),
    firstOffer: reason ? "preview" : "overview",
    ...(reason ? { firstOfferReason: reason } : {}),
    presentationPace: options.preference?.pace ?? "standard",
  };
}
