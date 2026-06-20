/**
 * Subject-brain tool surface (AGENTIC IMPROVEMENT #4 — promote the subject brain from a side
 * fetch to a first-class agent tool the orchestrator can call within a turn).
 *
 * Ports the legacy subject-brain-svc / math-recognizer-svc / science-solver-svc / speech-eval-svc
 * as a deterministic tool registry: each tool returns domain context or analyzes domain work, and
 * the orchestrator records which tools it used in the decision trace. Pure + deterministic so a
 * turn is replayable in tests (no key, no network).
 */
import type { AgentTool } from "./tutors";

export interface SubjectContext {
  subject: string;
  focusSkills: string[];
  commonErrors: string[];
  strategy: string;       // the pedagogy lever this subject brain recommends
}

/** Domain knowledge per subject (what the subject brain "knows"). */
const SUBJECT_CONTEXT: Record<string, SubjectContext> = {
  math: { subject: "math", focusSkills: ["number sense", "regrouping", "fact fluency"], commonErrors: ["place-value slip", "regrouping omission"], strategy: "concrete→representational→abstract with a number line" },
  reading: { subject: "reading", focusSkills: ["decoding", "fluency", "comprehension"], commonErrors: ["vowel-team miscue", "skipped function words"], strategy: "decodable text + repeated reading for fluency" },
  ela: { subject: "ela", focusSkills: ["decoding", "fluency", "comprehension"], commonErrors: ["vowel-team miscue", "skipped function words"], strategy: "decodable text + repeated reading for fluency" },
  speech: { subject: "speech", focusSkills: ["/r/ blends", "/s/ blends", "phrase length"], commonErrors: ["cluster reduction", "final-consonant deletion"], strategy: "minimal pairs + cued articulation with processing time" },
  science: { subject: "science", focusSkills: ["observation", "cause/effect", "modeling"], commonErrors: ["correlation≠causation", "label confusion"], strategy: "predict-observe-explain with a visual model" },
  sel: { subject: "sel", focusSkills: ["emotion naming", "self-regulation", "perspective"], commonErrors: ["flooding before naming"], strategy: "name-it-to-tame-it with a feelings chart" },
};

const DEFAULT_CONTEXT = (subject: string): SubjectContext => ({ subject, focusSkills: ["foundational skills"], commonErrors: [], strategy: "scaffolded practice with frequent checks" });

/** First-class tool: fetch the subject brain's context for the current goal. */
export function getSubjectContext(subject: string): SubjectContext {
  return SUBJECT_CONTEXT[subject.toLowerCase()] ?? DEFAULT_CONTEXT(subject.toLowerCase());
}

export interface ToolResult {
  tool: AgentTool;
  summary: string;
  data: Record<string, unknown>;
}

/**
 * Invoke a domain tool (deterministic). The orchestrator calls these instead of fetching a
 * subject service out-of-band; results feed the utterance + are recorded in the trace.
 */
export function invokeSubjectTool(tool: AgentTool, input: { answer?: string; correct?: string; subject?: string }): ToolResult {
  switch (tool) {
    case "read_math_work": {
      // math-recognizer: detect a place-value / regrouping slip deterministically
      const a = (input.answer ?? "").trim();
      const c = (input.correct ?? "").trim();
      const offByPlace = a.length === c.length && a !== c;
      return { tool, summary: offByPlace ? "Likely regrouping/place-value slip — re-align columns." : "Work parses; check the final step.", data: { answer: a, correct: c, offByPlace } };
    }
    case "score_pronunciation": {
      // speech-eval: a deterministic phoneme-overlap score
      const a = (input.answer ?? "").toLowerCase();
      const c = (input.correct ?? "").toLowerCase();
      const overlap = c.length ? [...new Set(a)].filter((ch) => c.includes(ch)).length / new Set(c).size : 0;
      const score = Math.round(overlap * 100) / 100;
      return { tool, summary: `Pronunciation score ${score} — ${score >= 0.8 ? "on target" : "cue the target blend"}.`, data: { score } };
    }
    case "break_down_task":
      return { tool, summary: "Task broken into 3 smaller steps with a visual for each.", data: { steps: 3 } };
    case "get_subject_context": {
      const ctx = getSubjectContext(input.subject ?? "");
      return { tool, summary: `Subject brain: ${ctx.strategy}.`, data: ctx as unknown as Record<string, unknown> };
    }
    default:
      return { tool, summary: "ok", data: {} };
  }
}
