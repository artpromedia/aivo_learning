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
  type: "voice_response" | "choice_grid" | "scratchpad";
  prompt: string;
  accessibility: { altText: string; keyboardAlternative: boolean; reduceMotionSafe: boolean };
  choices?: Array<{ id: string; label: string }>;
  /** Scratchpad surfaces: ink capture is mandatory (validator contract). */
  scratchpad?: { enabled: boolean };
  capture?: { inkStrokes: boolean; captureInk: boolean; scratchPadMode?: string; scratchPadTemplate?: string };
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

  // Show-your-work scratch pad beat: subjects whose topics require visible
  // work (the validator's subject-derived surface requirements — math
  // computation always, science diagrams, ELA sentence work) get a durable
  // scratch pad interaction before the closing check. Mode/template come
  // from the shared @aivo/scratch-pad registry so every tutor behaves the
  // same. Skipped for reduced profiles only when narration was already cut
  // to the minimum? No — motor access is independent of verbal level; the
  // pad ships with keyboard/AAC alternatives, so it is always safe to offer.
  const scratchPad = scratchPadBeatFor(opts.subject, opts.topic ?? "");
  if (scratchPad) beats.push(scratchPad);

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

/** Subject/topic → scratch pad beat (mode + template from the shared registry). */
function scratchPadBeatFor(subject: string, topic: string): StagePlanBeat | null {
  const subj = subject.toLowerCase();
  const t = topic.toLowerCase();
  let mode: string | null = null;
  let template = "blank";
  let prompt = "Show your work here.";
  if (subj === "math") {
    mode = "math_grid";
    template = "math_grid";
    prompt = `Show your work for ${topic || "this problem"}.`;
    if (/geometry|shape|angle|polygon|circle/.test(t)) {
      mode = "geometry";
      template = "geometry_grid";
      prompt = `Draw the shapes for ${topic}.`;
    }
  } else if (subj === "science") {
    mode = "science_diagram";
    template = "science_diagram_blank";
    prompt = `Draw and label a diagram for ${topic || "what you observed"}.`;
  } else if (subj === "ela" && /writ|sentence|paragraph|letter|spell/.test(t)) {
    mode = "sentence_writing";
    template = "primary_lines";
    prompt = `Write your ideas about ${topic}.`;
  }
  if (!mode) return null;
  const narration = prompt;
  return {
    id: "scratch-pad-1",
    type: "interaction",
    narration,
    surface: {
      id: "surface-scratch-pad-1",
      type: "scratchpad",
      prompt,
      accessibility: {
        altText: `Scratch pad: ${prompt} A typed alternative is available.`,
        keyboardAlternative: true,
        reduceMotionSafe: true,
      },
      scratchpad: { enabled: true },
      capture: { inkStrokes: true, captureInk: true, scratchPadMode: mode, scratchPadTemplate: template },
    },
  };
}
