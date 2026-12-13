import { learnerProjectors, type ClientProjectionOptions, type Step } from "@aivo/lesson-shell";
import { projectionOptionsFor } from "../lib/lesson-projection.js";

/** Apply the new presentation once. The server retains the scoring key and
 * the receipt uses the same choice accommodations as the original lesson. */
export function representationSteps(
  original: Step,
  presentation: { prompt: string; visual: unknown; narration: { text: string } },
  renderProfile: ClientProjectionOptions | undefined,
  learnerExperienceV2: boolean,
  showWorkTurnIn: boolean,
) {
  const serverStep: Step = {
    ...original,
    prompt: presentation.prompt,
    ...(presentation.visual ? { visual: presentation.visual as Step["visual"] } : {}),
    readAloud: presentation.narration.text,
  };
  return {
    serverStep,
    replacementStep: learnerProjectors(learnerExperienceV2).step(
      serverStep,
      projectionOptionsFor(renderProfile, showWorkTurnIn),
    ),
  };
}
