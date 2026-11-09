/** Structural wire types only. StepActivity validates the segment in the shared schema. */
export interface Mark {
  type: "text" | "rect" | "circle" | "line" | "polyline" | "polygon";
  x: number; y: number; x2?: number; y2?: number; width?: number; height?: number;
  r?: number; points?: string; text?: string; fontSize?: number; colour: string; layer?: string; arrow?: boolean; rotation?: number;
}
export interface SceneState {
  rule?: { mode: "classify" | "sequence" };
  view?: "map" | "table" | "steps";
  inputLabels?: string[]; contextNotes?: string[];
  presentation: {
    result: string; marks: Mark[]; rows: string[][]; columns: number; steps: string[]; layers: string[]; schematic: boolean;
    cards: { id: string; label: string; description: string; colour: string; size: string }[];
    bins: { id: string; label: string }[];
  };
}
export interface Beat { id: string; caption: string; why?: string; state: SceneState }
export interface Task { id: string; prompt: string; state: SceneState; choices: { label: string }[]; correct: number; hints: string[]; right: string }
export interface AtlasSegment {
  segmentId: string; path?: string;
  model: { kind: string; construct: string; beats: Beat[]; guided: Task;
    variants?: { variant: string; label: string; beats: Beat[] }[];
    misconception: { prompt: string; state: SceneState; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: Beat[]; fresh: Task };
  };
}
