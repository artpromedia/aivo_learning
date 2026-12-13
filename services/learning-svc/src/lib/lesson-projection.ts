import type { SceneProjectionOptions } from "@aivo/lesson-shell";

export function projectionOptionsFor(
  renderProfile: SceneProjectionOptions | undefined,
  showWorkTurnIn: boolean,
): SceneProjectionOptions & { showWorkTurnIn: boolean } {
  return { ...(renderProfile ?? {}), showWorkTurnIn };
}
