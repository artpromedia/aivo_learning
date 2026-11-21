export type StageTheme = "light" | "dark" | "high-contrast";
export type StageBand = "early" | "middle" | "secondary";
export type FrameMode = "landscape" | "stacked" | "reflow";
export type StagePreferences = Readonly<{
  theme: StageTheme; band: StageBand; reducedMotion: boolean; quiet: boolean;
  soundEnabled: boolean; hapticsEnabled: boolean; dir: "ltr" | "rtl";
}>;
export type FrameSlots<Node> = Readonly<{
  prompt: Node; workspace: Node; coach?: Node; actions: Node; exit: Node; progress?: Node;
  /** Speaker/replay for the instruction, rendered beside it outside the disclosure. */
  promptAudio?: Node;
  /** Subject / topic breadcrumb rendered above the full-width question. */
  breadcrumb?: Node;
  /** Concise task instruction shown under the question headline. */
  instruction?: Node;
  /** Centered lesson phase orientation track (e.g. Learn — Practice — Check). */
  phaseTrack?: Node;
  /** Trailing header utilities (break affordance, settings) kept independent of centered phase track. */
  utilities?: Node;
}>;
export type FrameEvent =
  | { type: "EXIT_REQUESTED" }
  | { type: "HELP_REQUESTED"; actionId: string }
  | { type: "LOCAL_LAYOUT_CHANGED"; mode: FrameMode };
export type PressIntent = Readonly<{
  actionId: string; source: "touch" | "pen" | "mouse" | "keyboard" | "assistive" | "unknown";
}>;
export type FrameProps<Node> = Readonly<{
  slots: FrameSlots<Node>; preferences: StagePreferences; onEvent: (event: FrameEvent) => void;
}>;
export type StageActionProps<Node> = Readonly<{
  actionId: string; children: Node; label: string; primary?: boolean; disabled?: boolean; busy?: boolean; selected?: boolean;
  minimumTarget?: number; onPress: (intent: PressIntent) => void | Promise<void>;
  onFocus?: () => void; expanded?: boolean; controls?: string;
}>;
