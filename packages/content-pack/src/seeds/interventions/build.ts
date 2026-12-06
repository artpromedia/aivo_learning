import type { SkillGraph } from "@aivo/skill-graphs";
import { withInlineAssetChecksums } from "../../digest.js";
import type {
  Activity, ActivityType, AgentReview, ContentPack, GradeBand, InstructionalPhase,
  ResponseMode, Rubric, Subject,
} from "../../types.js";

export type InterventionFlag =
  | "structuredLiteracy" | "numberSense" | "aacCommunication" | "harmonySocialSkills"
  | "transition18To21" | "articulationPractice";

type Choice = { label: string; correct?: true };

export interface PracticeStep {
  prompt: string;
  choices?: readonly Choice[];
  representation?: "concrete" | "pictorial" | "symbolic";
  showModel?: true;
  facilitatorScript?: string;
  manipulatives?: InterventionManipulatives;
}

/** Serializable input for an accessible select-then-place drop zone. */
export interface InterventionManipulatives {
  items: { id: string; label: string }[];
  targets: { id: string; label: string }[];
  placements: Record<string, string | null>;
}

export interface Routine {
  id: string;
  title: string;
  objective: string;
  model: string;
  visual: string;
  guided: PracticeStep;
  nonSpeakingGuided?: { prompt: string; labels: readonly string[]; review: AgentReview };
  independent: PracticeStep;
  check: PracticeStep;
  reteach: string;
  transfer: PracticeStep;
  assess: PracticeStep;
}

export interface DraftIntervention {
  flag: InterventionFlag;
  band: string;
  grades: readonly GradeBand[];
  pack: ContentPack;
  graph: SkillGraph;
  facilitatorScripts: Readonly<Record<string, string>>;
  manipulatives: Readonly<Record<string, InterventionManipulatives>>;
}

interface Track {
  flag: InterventionFlag;
  title: string;
  band: string;
  grades: readonly [GradeBand, ...GradeBand[]];
  subject: Subject;
  routines: readonly Routine[];
  locale?: "es";
  /** Only skills with objectively correct keyed answers use accuracy. */
  keyed?: true;
  unclaimedPreSymbolic: string;
  orderedSkills?: true;
}

export const keyed = (prompt: string, answer: string, ...distractors: string[]): PracticeStep => ({
  prompt,
  choices: [...distractors.map(label => ({ label })), { label: answer, correct: true }],
});

export const observe = (prompt: string, ...labels: string[]): PracticeStep => ({
  prompt,
  ...(labels.length ? { choices: labels.map(label => ({ label })) } : {}),
});

const phases: readonly { id: InstructionalPhase; title: string; type: ActivityType }[] = [
  { id: "instruction", title: "Model", type: "narration" },
  { id: "guided_practice", title: "Practice together", type: "tap" },
  { id: "independent_practice", title: "Try it", type: "tap" },
  { id: "formative_check", title: "Check", type: "tap" },
  { id: "reteach", title: "Another model", type: "narration" },
  { id: "transfer", title: "Use it in a new situation", type: "voice" },
  { id: "summative", title: "Show what you can do", type: "draw" },
];

const spanishPhaseTitles: Readonly<Record<InstructionalPhase, string>> = {
  instruction: "Ejemplo",
  guided_practice: "Práctica guiada",
  independent_practice: "Tu turno",
  formative_check: "Revisión",
  reteach: "Otro ejemplo",
  transfer: "En otra situación",
  summative: "Muestra lo que aprendiste",
};

function stepFor(routine: Routine, phase: InstructionalPhase): PracticeStep {
  switch (phase) {
    case "instruction": return { prompt: routine.model, showModel: true };
    case "guided_practice": return routine.guided;
    case "independent_practice": return routine.independent;
    case "formative_check": return routine.check;
    case "reteach": return { prompt: routine.reteach, showModel: true };
    case "transfer": return routine.transfer;
    case "summative": return routine.assess;
  }
}

function observationRubric(objective: string): Rubric {
  return {
    criteria: [
      {
        id: "target", description: objective,
        levels: [
          { score: 0, label: "No observation", descriptor: "No evidence observed or the learner chose to pass." },
          { score: 1, label: "With a model", descriptor: "Evidence observed after a model or cue." },
          { score: 2, label: "Independent", descriptor: "Evidence observed without a teaching cue, using the learner's access supports." },
        ],
      },
      {
        id: "access", description: "Record how the learner chose to respond.",
        levels: [
          { score: 0, label: "No response recorded", descriptor: "No response was recorded in the learner's chosen mode." },
          { score: 1, label: "Response recorded", descriptor: "The response and any barrier were recorded." },
          { score: 2, label: "Mode and support recorded", descriptor: "The mode and access supports were recorded alongside the response." },
        ],
      },
    ],
  };
}

const levelAdaptations: NonNullable<ContentPack["levelAdaptations"]> = {
  STANDARD: {
    description: "Use the same learning objective with any accessible response mode.",
    supports: ["read-aloud", "untimed response"],
    responseModes: ["selection", "text", "aac_symbol"],
  },
  SUPPORTED: {
    description: "Keep the task and make access tools available.",
    supports: ["response mode choice", "replay instructions"],
    responseModes: ["selection", "text", "aac_symbol"],
  },
  LOW_VERBAL: {
    description: "Offer the task with short cues and no spoken-answer requirement.",
    supports: ["short cues", "wait time"],
    responseModes: ["selection", "aac_symbol"],
  },
  NON_VERBAL: {
    description: "Use a reviewed response pathway with choices or the learner's own communication system.",
    supports: ["AAC access", "untimed response"],
    responseModes: ["aac_symbol", "selection", "eye_gaze", "switch_scan"],
  },
  PRE_SYMBOLIC: {
    description: "Offer an accessible foundational activity when the target requires symbols or print.",
    supports: ["real objects", "partner support"],
    responseModes: ["pointing", "gesture"],
  },
};

function escapeSvgText(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function modelCard(routine: Routine): ContentPack["assets"][number] {
  const lines = routine.visual.split(" | ");
  const text = lines.map((line, index) => `<text x="18" y="${36 + 25 * index}">${escapeSvgText(line)}</text>`).join("");
  const src = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 118"><rect width="460" height="118" fill="#edf5fb"/><g fill="#122a44" font-family="sans-serif" font-size="19">${text}</g></svg>`;
  return {
    id: `model-${routine.id}`, kind: "inline_svg", src, alt: lines.join(". "),
  };
}

function activity(
  track: Track,
  routine: Routine,
  packId: string,
  phase: typeof phases[number],
): Activity {
  const step = stepFor(routine, phase.id);
  const choices = step.choices?.map((choice, index) => ({ ...choice, id: `option-${index + 1}` }));
  const responseMode: ResponseMode = choices ? "selection" : "aac_symbol";
  const freeForm = phase.type === "voice";
  const scoring = track.keyed && choices?.some(choice => choice.correct) ? "accuracy" : "observational";
  const type = phase.type === "tap" && !choices ? "narration" : phase.type;
  const access = phase.id === "guided_practice" ? routine.nonSpeakingGuided : undefined;
  return {
    id: `${packId}-${routine.id}-${phase.id}`,
    title: `${track.locale === "es" ? spanishPhaseTitles[phase.id] : phase.title}: ${routine.title}`,
    skillId: `${packId}.${routine.id}`,
    type,
    phase: phase.id,
    prompt: step.prompt,
    choices,
    ...(step.showModel ? { assetRefs: [`model-${routine.id}`] } : {}),
    ...(step.representation ? { tags: [`representation:${step.representation}`] } : {}),
    ...(freeForm ? { freeForm: true } : {}),
    ...(freeForm || type === "draw" ? { rubric: observationRubric(routine.objective) } : {}),
    difficulty: phase.id === "instruction" || phase.id === "reteach" ? "intro" : "core",
    scoring,
    adaptations: {
      functioningLevels: access ? ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"] : ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
      variants: {
        LOW_VERBAL: {
          prompt: step.prompt,
          responseMode,
          responseModes: ["selection", "aac_symbol", "pointing"],
          supports: ["offer the learner's own access method", "provide wait time"],
          scoring,
          authoredBy: "template",
        },
        ...(access ? {
          NON_VERBAL: {
            prompt: access.prompt,
            type: "tap",
            responseMode: "aac_symbol",
            responseModes: ["aac_symbol", "pointing", "eye_gaze", "switch_scan"],
            supports: ["Keep the learner's existing symbol board available.", "Offer the real item or its photo and accept a response through the learner's own system or a pass."],
            choices: access.labels.map((label, index) => ({ id: `access-${index + 1}`, label })),
            scoring: "observational",
            authoredBy: "agent_checked",
            agentReview: access.review,
            evidenceClaim: { demand: "unscored_expression", note: routine.objective },
          },
        } : {}),
      },
    },
    evidenceClaim: {
      demand: choices ? "recognition" : "unscored_expression",
      note: routine.objective,
    },
  };
}

export function buildIntervention(track: Track): DraftIntervention {
  const id = `cx7-${track.flag.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)}-${track.band}`;
  const gradeBand = track.grades[0];
  const graph: SkillGraph = {
    id: `${id}-skills`,
    framework: "AIVO-Intervention",
    status: "draft",
    title: track.title,
    source: "AIVO-authored intervention material (CX7), held draft.",
    version: "0.1.0",
    subject: track.subject,
    gradeBand,
    skills: track.routines.map((routine, index) => ({
      id: `${id}.${routine.id}`,
      title: routine.title,
      description: routine.objective,
      subject: track.subject,
      gradeBand,
      frameworkRefs: [],
      prerequisites: track.orderedSkills && index > 0 ? [`${id}.${track.routines[index - 1]!.id}`] : [],
      entryPoint: !track.orderedSkills || index === 0,
      evidenceStatements: [routine.objective],
    })),
  };
  const pack: ContentPack = withInlineAssetChecksums({
    id,
    title: track.title,
    version: "0.1.0",
    schemaVersion: 1,
    subject: track.subject,
    gradeBand,
    skillGraphRefs: [graph.id],
    publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
    license: "Proprietary",
    publishedAt: "2026-12-06T00:00:00Z",
    assets: track.routines.map(modelCard),
    activities: phases.flatMap(phase => track.routines.map(routine => activity(track, routine, id, phase))),
    levelAdaptations,
    unclaimedLevels: {
      ...(track.routines.some(routine => routine.nonSpeakingGuided) ? {} : {
        NON_VERBAL: "No distinct checked NON_VERBAL variant is attached to this draft. Continue to offer non-speaking response modes on the standard task when appropriate.",
      }),
      PRE_SYMBOLIC: track.unclaimedPreSymbolic,
    },
  });
  const manipulatives = Object.fromEntries(track.routines.flatMap(routine => routine.guided.manipulatives
    ? [[`${id}-${routine.id}-guided_practice`, routine.guided.manipulatives] as const]
    : []));
  const facilitatorScripts = Object.fromEntries(phases.flatMap(({ id: phase }) => track.routines.flatMap(routine => {
    const script = stepFor(routine, phase).facilitatorScript;
    return script ? [[`${id}-${routine.id}-${phase}`, script] as const] : [];
  })));
  return { flag: track.flag, band: track.band, grades: track.grades, pack, graph, facilitatorScripts, manipulatives };
}
