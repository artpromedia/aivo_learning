/**
 * The AIVO learner assessment — the single, shared instrument.
 *
 * This is the ONE source of truth for the 6-section intake (focus, interests,
 * sensory, energy, comfort, goals). The parent fills it out during onboarding,
 * and an invited teacher, caregiver, or therapist fills out the EXACT same
 * instrument for the same child (see app/assessment/[learnerId]). Keeping the
 * questions here — instead of inline in one page — is what guarantees every role
 * is served the same assessment, so AIVO builds the child's brain from
 * consistent, comparable multi-rater input.
 *
 * Visible strings are next-intl keys under `onboarding.assessment.*` so the same
 * questions render identically everywhere.
 */
import {
  Calculator, BookOpen, PenLine, FlaskConical, Users, Code2, Blocks, Palette, Music, Rocket,
  Trophy, Volume2, Sun, Hand, Wind, Activity, VolumeX, ListChecks, Timer, Circle, Star, Target,
  type LucideIcon,
} from "lucide-react";

export const ASSESSMENT_ICONS: Record<string, LucideIcon> = {
  math: Calculator, reading: BookOpen, writing: PenLine, science: FlaskConical, social: Users, coding: Code2,
  booksStories: BookOpen, building: Blocks, artDrawing: Palette, music: Music, space: Rocket, sports: Trophy,
  loudNoises: Volume2, brightLights: Sun, crowds: Users, textures: Hand, smells: Wind, touch: Hand,
  movementBreaks: Activity, quietSpace: VolumeX, shortTasks: ListChecks, visualTimer: Timer, fidgetToy: Circle, rewards: Star,
  readingConfidence: BookOpen, stayingFocused: Target, enjoyingMath: Calculator, writingSpelling: PenLine, makingFriends: Users, independence: Star,
};

export interface AssessmentQuestion {
  id: string;
  labelKey: string;
  helper: "selectAll" | "pickClosest";
  multi: boolean;
  opts: string[];
  icons: boolean;
}
export interface AssessmentSection {
  key: string;
  questions: AssessmentQuestion[];
}

export const ASSESSMENT_SECTIONS: AssessmentSection[] = [
  { key: "focus", questions: [{ id: "subjects", labelKey: "q", helper: "selectAll", multi: true, icons: true, opts: ["math", "reading", "writing", "science", "social", "coding"] }] },
  { key: "interests", questions: [{ id: "interests", labelKey: "q", helper: "selectAll", multi: true, icons: true, opts: ["booksStories", "building", "artDrawing", "music", "space", "sports"] }] },
  { key: "sensory", questions: [
    { id: "sensory", labelKey: "q", helper: "selectAll", multi: true, icons: true, opts: ["loudNoises", "brightLights", "crowds", "textures", "smells", "touch"] },
    { id: "change", labelKey: "q2", helper: "pickClosest", multi: false, icons: false, opts: ["calm", "headsUp", "tricky", "depends"] },
  ] },
  { key: "energy", questions: [{ id: "focus", labelKey: "q", helper: "selectAll", multi: true, icons: true, opts: ["movementBreaks", "quietSpace", "shortTasks", "visualTimer", "fidgetToy", "rewards"] }] },
  { key: "comfort", questions: [
    { id: "reading_comfort", labelKey: "qReading", helper: "pickClosest", multi: false, icons: false, opts: ["new", "buildingLevel", "ongrade", "loves"] },
    { id: "math_comfort", labelKey: "qMath", helper: "pickClosest", multi: false, icons: false, opts: ["new", "buildingLevel", "ongrade", "loves"] },
  ] },
  { key: "goals", questions: [{ id: "goals", labelKey: "q", helper: "selectAll", multi: true, icons: true, opts: ["readingConfidence", "stayingFocused", "enjoyingMath", "writingSpelling", "makingFriends", "independence"] }] },
];

export const ASSESSMENT_TOTAL = ASSESSMENT_SECTIONS.length;

export type AssessmentAnswers = Record<string, string | string[]>;

/** True when a question has at least one answer (multi → non-empty array; single → a value). */
export function isQuestionAnswered(q: AssessmentQuestion, answers: AssessmentAnswers): boolean {
  const v = answers[q.id];
  return q.multi ? Array.isArray(v) && v.length > 0 : typeof v === "string" && !!v;
}
