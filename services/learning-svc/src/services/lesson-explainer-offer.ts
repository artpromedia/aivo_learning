import type { ExplainerPresentationPreference } from "@aivo/aivo-intelligence-contracts";
import type {
  ExpandedExplainerDescriptor,
  ExplainerOfferFallbackReason,
  LessonExplainerDescriptor,
} from "@aivo/lesson-media";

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
