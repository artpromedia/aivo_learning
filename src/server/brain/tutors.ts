/**
 * Domain tutors (the 14: nova…muse) + the per-functioning-level action policy.
 * Ports the legacy packages/tutor-sdk TutorDefinition + agent-policy contracts: a portable,
 * JSON-serializable persona/capability/policy record with a level-gated action vocabulary
 * (e.g. `say` is forbidden at LOW_VERBAL/NON_VERBAL/PRE_SYMBOLIC).
 */
export type FunctioningLevel = "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC";
export const FUNCTIONING_LEVELS: FunctioningLevel[] = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"];

/** The action vocabulary the orchestrator may choose from (one per turn). */
export type AgentAction =
  | "advance" | "remediate" | "switch_modality" | "insert_scaffold"
  | "offer_break" | "end_early" | "present_surface" | "say";
export const AGENT_ACTIONS: AgentAction[] = [
  "advance", "remediate", "switch_modality", "insert_scaffold", "offer_break", "end_early", "present_surface", "say",
];

export type AgentTool =
  | "get_learner_snapshot" | "get_skill_position" | "get_subject_context"
  | "read_math_work" | "score_pronunciation" | "break_down_task"
  | "file_evidence" | "propose_recommendation" | "remember";

export interface TutorDefinition {
  id: string;          // name@semver
  key: TutorKey;
  name: string;
  subject: string;
  emoji: string;
  color: string;
  surface: string;
  voiceStyle: "warm" | "calm" | "playful" | "neutral";
  functioningLevels: FunctioningLevel[];
  toolset: AgentTool[];
}
export type TutorKey =
  | "nova" | "sage" | "spark" | "chrono" | "pixel" | "echo" | "harmony"
  | "atlas" | "cadence" | "vigor" | "lingua" | "forge" | "compass" | "muse";

const ALL_LEVELS = FUNCTIONING_LEVELS;
const def = (
  key: TutorKey, name: string, subject: string, emoji: string, color: string, surface: string,
  voiceStyle: TutorDefinition["voiceStyle"], extraTools: AgentTool[] = [],
): TutorDefinition => ({
  id: `${key}@1.0.0`, key, name, subject, emoji, color, surface, voiceStyle,
  functioningLevels: ALL_LEVELS,
  toolset: ["get_learner_snapshot", "get_skill_position", "get_subject_context", "file_evidence", "propose_recommendation", "remember", ...extraTools],
});

export const TUTORS: Record<TutorKey, TutorDefinition> = {
  nova: def("nova", "Nova", "math", "🔢", "#7C3AED", "number_line", "playful", ["read_math_work"]),
  sage: def("sage", "Sage", "ela", "📚", "#10B981", "word_match", "warm"),
  spark: def("spark", "Spark", "science", "🔬", "#F59E0B", "diagram", "playful"),
  chrono: def("chrono", "Chrono", "history", "🏛️", "#0EA5E9", "text", "neutral"),
  pixel: def("pixel", "Pixel", "coding", "💻", "#6366F1", "text", "playful"),
  echo: def("echo", "Echo", "speech", "🗣️", "#BE185D", "choice", "calm", ["score_pronunciation"]),
  harmony: def("harmony", "Harmony", "sel", "💗", "#EC4899", "emotion", "calm"),
  atlas: def("atlas", "Atlas", "geography", "🌍", "#0D9488", "diagram", "neutral"),
  cadence: def("cadence", "Cadence", "music", "🎵", "#8B5CF6", "choice", "playful"),
  vigor: def("vigor", "Vigor", "pe", "🏃", "#22C55E", "choice", "warm", ["break_down_task"]),
  lingua: def("lingua", "Lingua", "languages", "🗨️", "#F97316", "word_match", "warm"),
  forge: def("forge", "Forge", "stem", "⚙️", "#64748B", "diagram", "neutral"),
  compass: def("compass", "Compass", "life_skills", "🧭", "#14B8A6", "choice", "calm", ["break_down_task"]),
  muse: def("muse", "Muse", "creative", "🎨", "#D946EF", "text", "playful"),
};

/** Per-level allowed actions (agent-policy.ts standardActionPolicy). */
export function allowedActions(level: FunctioningLevel): AgentAction[] {
  switch (level) {
    case "STANDARD":
    case "SUPPORTED":
      return [...AGENT_ACTIONS]; // all 8
    case "LOW_VERBAL":
      return AGENT_ACTIONS.filter((a) => a !== "say"); // drop free-text speech
    case "NON_VERBAL":
    case "PRE_SYMBOLIC":
      return ["present_surface", "switch_modality", "insert_scaffold", "offer_break", "remediate"];
  }
}

/** Map a subject to its owning tutor (brain-svc domain_to_tutor). */
export function tutorForSubject(subject: string): TutorDefinition {
  const s = subject.toLowerCase();
  const hit = Object.values(TUTORS).find((t) => t.subject === s)
    ?? (s.includes("read") || s.includes("writ") ? TUTORS.sage
      : s.includes("math") ? TUTORS.nova
      : s.includes("speech") || s.includes("lang") ? TUTORS.echo
      : TUTORS.harmony);
  return hit;
}
