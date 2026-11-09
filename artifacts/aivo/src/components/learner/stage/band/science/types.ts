import type { SceneResponse } from "@aivo/content-pack/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import type { BandActivityProps } from "../index";

export type ScienceScene = BandActivityProps["scene"];
export type ScienceActivity = NonNullable<ScienceScene["scienceActivity"]>;
export type ScienceKind = ScienceActivity["kind"];
export type ScienceLevel =
  | "STANDARD"
  | "SUPPORTED"
  | "LOW_VERBAL"
  | "NON_VERBAL"
  | "PRE_SYMBOLIC";

export interface SciencePatternProps<K extends ScienceKind = ScienceKind> {
  scene: ScienceScene;
  activity: Extract<ScienceActivity, { kind: K }>;
  register: AgeBand;
  locked: boolean;
  reducedMotion: boolean;
  presentationLevel: ScienceLevel;
  hideModelSelector?: boolean;
  onSubmit: (response: SceneResponse) => void;
}
