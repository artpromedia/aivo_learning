import type {
  ExpandedExplainerDescriptor,
  LessonExplainerDescriptor,
} from "@aivo/lesson-media";

export type WelcomeExplainerOffer =
  | { kind: "overview"; descriptor: ExpandedExplainerDescriptor }
  | { kind: "preview"; descriptor: LessonExplainerDescriptor };

/** Read the server's offer with the short preview as the older-server default. */
export function welcomeExplainerOffer(
  explainer: LessonExplainerDescriptor | null | undefined,
): WelcomeExplainerOffer | null {
  if (!explainer) return null;
  if (explainer.firstOffer === "overview" && explainer.overview?.status === "ready") {
    return { kind: "overview", descriptor: explainer.overview };
  }
  return { kind: "preview", descriptor: explainer };
}
