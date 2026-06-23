/**
 * StagePlan builder — turns the AI-generated lesson *content* (prose/markdown
 * from ai-svc) into the structured `stagePlan.beats` the Tutor Stage runtime
 * renders. Without this, `generatedContent.raw` is stored as a string the stage
 * runner cannot render, so every lesson failed closed with EMPTY_STAGE_PLAN.
 *
 * The builder is deterministic and pure (no IO) so it is unit-testable and
 * produces a plan that passes `validateStagePlan`: a `title` + `objective`, a
 * sequence of "teach" beats carrying the real generated narration, and
 * dignity-first "check" beats (voice + non-punitive choice) that capture a
 * learning signal without grading. Surfaces use the supported renderer types
 * (`voice_response`, `choice_grid`) and always declare `accessibility.altText`.
 *
 * Functioning-level guards: low/non-verbal/pre-symbolic learners get shorter
 * narration and fewer beats, and the plan records the applied accommodations so
 * the validator's profile-adaptation check passes.
 */

export interface StagePlanBeatSurface {
  id: string;
  type: "voice_response" | "choice_grid";
  prompt: string;
  accessibility: { altText: string; keyboardAlternative: boolean; reduceMotionSafe: boolean };
  choices?: Array<{ id: string; label: string }>;
}

export interface StagePlanBeat {
  id: string;
  type: "teach" | "interaction";
  narration: string;
  surface: StagePlanBeatSurface;
}

export interface BuiltStagePlan {
  title: string;
  objective: string;
  beats: StagePlanBeat[];
  accommodationsApplied: string[];
  generatedFrom: "lesson_content";
}

const REDUCED_PROFILES = new Set(["LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"]);

/** Strip markdown ornamentation and collapse whitespace to readable narration. */
function clean(block: string): string {
  return block
    .replace(/```[\s\S]*?```/g, " ") // code fences
    .replace(/^[#>\s]+/gm, "")        // header / quote markers
    .replace(/^[-*+]\s+/gm, "")       // bullet markers
    .replace(/[*_`]+/g, "")            // emphasis markers
    .replace(/\s+/g, " ")
    .trim();
}

/** Break content into readable segments by blank lines / markdown headers. */
function segments(content: string): string[] {
  const blocks = content
    .split(/\n\s*\n|\n(?=#{1,6}\s)/g)
    .map(clean)
    .filter((b) => b.length > 0);
  return blocks;
}

/** Cap a segment to a sentence boundary under `max` characters. */
function cap(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const lastStop = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));
  return (lastStop > max * 0.5 ? slice.slice(0, lastStop + 1) : slice.trimEnd()) + "…";
}

export function buildStagePlan(
  content: string,
  opts: { subject: string; topic?: string; functioningLevel?: string },
): BuiltStagePlan {
  const reduced = REDUCED_PROFILES.has(opts.functioningLevel ?? "");
  const maxTeach = reduced ? 3 : 5;
  const maxLen = reduced ? 200 : 360;
  const topic = (opts.topic && opts.topic.trim()) || `Introduction to ${opts.subject}`;

  const raw = segments(content || "");
  // Fall back to a single intro segment if the model returned nothing usable, so
  // the stage always has at least one teach beat to render.
  const teachSegments = (raw.length ? raw : [`Let's explore ${topic}.`]).slice(0, maxTeach);

  const beats: StagePlanBeat[] = teachSegments.map((seg, i) => {
    const narration = cap(seg, maxLen);
    const last = i === teachSegments.length - 1;
    return {
      id: `teach-${i + 1}`,
      type: "teach",
      narration,
      surface: {
        id: `surface-teach-${i + 1}`,
        type: "voice_response",
        prompt: last ? "Say or tap what stood out to you." : "Ready to keep going? Say “next” or tap continue.",
        accessibility: {
          altText: narration,
          keyboardAlternative: true,
          reduceMotionSafe: true,
        },
      },
    };
  });

  // Dignity-first closing check — captures a self-rating signal, never graded.
  beats.push({
    id: "check-1",
    type: "interaction",
    narration: `How did ${topic} feel?`,
    surface: {
      id: "surface-check-1",
      type: "choice_grid",
      prompt: "How did that feel?",
      accessibility: {
        altText: "Choose how the lesson felt: I've got it, a little tricky, or show me again.",
        keyboardAlternative: true,
        reduceMotionSafe: true,
      },
      choices: [
        { id: "got_it", label: "I’ve got it!" },
        { id: "a_little_tricky", label: "A little tricky" },
        { id: "show_again", label: "Show me again" },
      ],
    },
  });

  return {
    title: topic,
    objective: `Build understanding of ${topic} in ${opts.subject}.`,
    beats,
    accommodationsApplied: reduced
      ? ["shortened_narration", "reduced_beat_count", "voice_and_choice_parity"]
      : ["voice_and_choice_parity"],
    generatedFrom: "lesson_content",
  };
}
