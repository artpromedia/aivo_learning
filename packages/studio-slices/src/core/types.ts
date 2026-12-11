export const grades = [
  'Pre-K',
  'K',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  '11',
  '12',
] as const;
export type Grade = (typeof grades)[number];
export type Tool =
  | 'mark'
  | 'order'
  | 'model'
  | 'compose'
  | 'sketch'
  | 'board'
  | 'observe';
export interface Option {
  id: string;
  label: string;
}
export interface Visual {
  uri: string;
  alt: string;
  width: number;
  height: number;
}
export interface Studio {
  /** Host-verified identity for scoring and resume. */
  served?: import('./projectServedLesson').ServedLessonIdentity;
  instrument?: import('./instrument').Instrument;
  id: string;
  version: string;
  instanceKey?: string;
  grade: Grade;
  subject: string;
  slug: string;
  skill: string;
  title: string;
  goal: string;
  stimulus: string[];
  tool: Tool;
  label: string;
  options: Option[];
  hint: string;
  feedback: string;
  transfer: string;
  access: string;
  course?: string;
  visual?: Visual;
  table?: { caption: string; rows: string[][] };
  audio?: { label: string; text?: string; language?: string; uri?: string }[];
  transferAudio?: {
    label: string;
    text?: string;
    language?: string;
    uri?: string;
  }[];
}
export type Point = { x: number; y: number }; // normalized 0–1
export interface Work {
  /** Ordered AAC tiles used to construct text, keyed by response field. */
  aacSymbols?: Record<string, { id: string; label: string }[]>;
  sourceMarks?: {
    sourceIndex: number;
    start: number;
    end: number;
    quote: string;
    note: string;
  }[];
  selected: string[];
  ordered: string[];
  quantities: Record<string, number>;
  recordedCounts: boolean;
  fields: Record<string, string>;
  strokes: Point[][];
  cells: Record<string, string>;
  description: string;
  observation: string;
  support:
    | ''
    | 'independent'
    | 'prompted'
    | 'partner-assisted'
    | 'not-observed';
}
export interface Check {
  status: 'empty' | 'revise' | 'matched' | 'review';
  message: string;
}
export interface Attempt {
  work: Work;
  check: Check;
  hintUsed: boolean;
}
export interface Session {
  work: Work;
  hintUsed: boolean;
  first?: Attempt;
  last?: Attempt;
  check?: Check;
  transferOpen: boolean;
  transferText: string;
  transferWork?: Work;
  transferSaved: boolean;
}
export interface StudioPorts {
  load(key: string): Promise<Session | null>;
  save(key: string, session: Session): Promise<void>;
  check(
    studio: Studio,
    work: Work,
    context: { key: string; hintUsed: boolean },
  ): Promise<Check>;
}
export interface ScreenProps {
  catalog: Studio[];
  learnerKey: string;
  ports: StudioPorts;
  initialGrade?: Grade;
  speak?: (text: string, language?: string) => void | Promise<void>;
  playAudio?: (uri: string) => void | Promise<void>;
  stopAudio?: () => void;
}
// Generated work surfaces need the task, never a learner's placement.
export type WorkspaceStudio = Omit<Studio, 'grade'>;
export interface SurfaceProps {
  studio: WorkspaceStudio;
  work: Work;
  onChange: (work: Work) => void;
}
