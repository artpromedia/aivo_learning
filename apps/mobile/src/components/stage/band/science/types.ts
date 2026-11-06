import type { ClientSceneSpec, SceneResponse } from "@aivo/lesson-shell/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";

export type NativeScienceActivity = NonNullable<ClientSceneSpec["scienceActivity"]>;
export type NativeScienceLevel =
  | "STANDARD"
  | "SUPPORTED"
  | "LOW_VERBAL"
  | "NON_VERBAL"
  | "PRE_SYMBOLIC";

export interface NativeScienceProps<K extends NativeScienceActivity["kind"]> {
  scene: ClientSceneSpec;
  activity: Extract<NativeScienceActivity, { kind: K }>;
  register: AgeBand;
  locked: boolean;
  reducedMotion: boolean;
  presentationLevel: NativeScienceLevel;
  onSubmit: (response: SceneResponse) => void;
}
