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
 *
 * HONESTY RULE: a tool that was not given real learner input says so — it never
 * claims analysis happened. The chat path has no audio and no plumbed learner
 * work today, so these summaries surface that truthfully instead of feeding
 * the prompt (and the decision trace) fabricated results.
 */
export function invokeSubjectTool(tool: AgentTool, input: { answer?: string; correct?: string; subject?: string; task?: string }): ToolResult {
  switch (tool) {
    case "read_math_work": {
      const a = (input.answer ?? "").trim();
      const c = (input.correct ?? "").trim();
      if (!a || !c) {
        return { tool, summary: "No written math work was provided — nothing analyzed.", data: { analyzed: false } };
      }
      // Deterministic same-length-different-digits heuristic only; this is
      // NOT the math-recognizer service and must not claim to be.
      const offByPlace = a.length === c.length && a !== c;
      return {
        tool,
        summary: offByPlace
          ? "Heuristic: answer differs from the target digit-wise — possible regrouping/place-value slip."
          : "Heuristic found no digit-alignment mismatch (full work analysis is not available in chat).",
        data: { answer: a, correct: c, offByPlace, analyzed: true, heuristic: true },
      };
    }
    case "score_pronunciation": {
      // There is NO audio path in chat. A typed-text similarity is not a
      // pronunciation score, and pretending otherwise fabricates assessment.
      const a = (input.answer ?? "").toLowerCase();
      const c = (input.correct ?? "").toLowerCase();
      if (!a || !c) {
        return { tool, summary: "Pronunciation scoring is unavailable in chat (no audio) — not scored.", data: { pronunciation_scored: false } };
      }
      const overlap = c.length ? [...new Set(a)].filter((ch) => c.includes(ch)).length / new Set(c).size : 0;
      const textSimilarity = Math.round(overlap * 100) / 100;
      return {
        tool,
        summary: `Typed-text similarity ${textSimilarity} (NOT a pronunciation score — no audio path in chat; use the lesson voice surface).`,
        data: { text_similarity: textSimilarity, pronunciation_scored: false },
      };
    }
    case "break_down_task": {
      const task = (input.task ?? "").trim();
      if (!task) {
        return { tool, summary: "No task text was provided — no breakdown produced.", data: { broken_down: false } };
      }
      // A real, if simple, breakdown of the provided task text.
      const steps = [
        `Read the task once: "${task.slice(0, 80)}"`,
        "Say or write what the task is asking for in your own words.",
        "Do the first small piece, then check it before moving on.",
      ];
      return { tool, summary: `Task broken into ${steps.length} steps.`, data: { broken_down: true, steps } };
    }
    case "get_subject_context": {
      const ctx = getSubjectContext(input.subject ?? "");
      return { tool, summary: `Subject brain: ${ctx.strategy}.`, data: ctx as unknown as Record<string, unknown> };
    }
    default:
      return { tool, summary: "ok", data: {} };
  }
}
