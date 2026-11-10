/**
 * Deterministic Homework Teaching Studio Program Compiler (`homework-program/v1`).
 *
 * Compiles a learner's confirmed homework task (`taskText`, optional `choices`,
 * `visualSupports`, `prerequisiteBridge`, and permitted `interestTheme`) into a
 * real six-stage `LessonTemplate` for the matched subject tutor across all 16
 * canonical domains and 14 tutors:
 *   1. `ready` (`welcome`): Verbatim homework question preview + studio goal.
 *   2. `learn` (`teach`, optional `bridge`): Neutral prerequisite warm-up when
 *      the learner's placement/mastery indicates missing prior-grade foundations
 *      (never claims prior Aivo lessons unless `hasPriorTutorEvidence === true`).
 *   3. `learn` (`teach`): Concept explanation + worked model on a DISTINCT
 *      parallel example (never solves the learner's exact operands/question;
 *      applies permitted learner interest only to the parallel model).
 *   4. `guided` (`guided`): Strategy handover connecting the parallel model to
 *      the structure of the learner's homework question.
 *   5. `practice` (`mcq` | `speak` | `move` | `reflect`): Learner's own attempt
 *      on their verbatim homework question. Preserves all choices; never
 *      fabricates a teacher answer key when unverified.
 *   6. `show` (`mcq`): Domain-authentic self-check / show-your-work verification.
 *   7. `reflect` (`exit`): Actionable plan for remaining assignment items.
 */
import type { TutorKey } from "@aivo/billing-entitlements";
import {
  detectHomeworkTutor,
  HOMEWORK_DOMAIN_DESCRIPTORS,
  TUTOR_SHELLS,
  type HomeworkDomainKey,
} from "./registry.js";
import type { Choice, DifficultyBand, LessonTemplate, Step, StepVisual } from "./types.js";

export const HOMEWORK_PROGRAM_VERSION = 1 as const;

export interface HomeworkPrerequisiteBridgeItem {
  skillId: string;
  title: string;
  gradeBand?: string | null;
  standardCode?: string | null;
}

export interface HomeworkProgramInput {
  tutorSlug: TutorKey;
  /** Explicit canonical domain when known; inferred from tutorSlug + taskText otherwise. */
  domainKey?: HomeworkDomainKey | null;
  /** Verbatim confirmed homework task/question text (untrusted learner/OCR data). */
  taskText: string;
  /** Optional short assignment/question title. */
  title?: string | null;
  /** Original answer choices when the source item is multiple-choice (never truncated). */
  choices?: readonly string[] | null;
  /**
   * Server-verified 0-based index into `choices` ONLY when a deterministic
   * server answer key proved it. Null/omitted = unkeyed (never guessed).
   */
  verifiedCorrectChoiceIndex?: number | null;
  /** Preserved visual/diagram/equation annotations from the source worksheet. */
  visualSupports?: readonly string[] | null;
  /** Preserved accommodation notes for the homework item. */
  accommodationNotes?: readonly string[] | null;
  /** Bounded prerequisite warm-up skills (e.g., Grade 5 foundation before Grade 6 task). */
  prerequisiteBridge?: readonly HomeworkPrerequisiteBridgeItem[] | null;
  /** Permitted learner interest label (applied ONLY to the parallel worked example). */
  interestTheme?: string | null;
  /** True ONLY when durable session evidence proves prior Aivo lessons with this tutor. */
  hasPriorTutorEvidence?: boolean;
  /** Optional BCP-47 target language for World Languages (`lingua`), e.g. `"es-ES"`. */
  targetLanguage?: string | null;
  difficultyBand?: DifficultyBand;
  gradeBand?: string;
}

function sanitizeUntrustedText(raw: string, maxLen = 4000): string {
  return raw.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, maxLen);
}

function sanitizeShortLabel(raw: string | null | undefined, maxLen = 60): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f<>`]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
  return cleaned.length >= 2 ? cleaned : null;
}

function extractNumbers(text: string): Set<number> {
  const matches = text.match(/-?\d+(?:\.\d+)?/g) ?? [];
  const out = new Set<number>();
  for (const token of matches) {
    const n = Number(token);
    if (Number.isFinite(n)) out.add(Math.abs(Math.trunc(n)));
  }
  return out;
}

function pickSafeNumber(preferred: readonly number[], forbidden: ReadonlySet<number>, fallbackStart = 3): number {
  for (const candidate of preferred) {
    if (!forbidden.has(candidate)) return candidate;
  }
  let current = fallbackStart;
  while (forbidden.has(current)) current += 1;
  return current;
}

function inferDomainForTutor(tutorSlug: TutorKey, domainKey: HomeworkDomainKey | null | undefined, taskText: string): HomeworkDomainKey {
  if (domainKey && HOMEWORK_DOMAIN_DESCRIPTORS[domainKey]?.tutorSlug === tutorSlug) {
    return domainKey;
  }
  const detected = detectHomeworkTutor({ text: taskText });
  if (detected.tutorSlug === tutorSlug) {
    return detected.domainKey;
  }
  switch (tutorSlug) {
    case "nova":
      return "MATH";
    case "sage":
      return /\b(write|essay|paragraph|draft|revise|sentence|thesis|punctuation)\b/i.test(taskText) ? "WRITING" : "READING";
    case "spark":
      return "SCIENCE";
    case "chrono":
      return "SOCIAL_STUDIES";
    case "atlas":
      return "GEOGRAPHY";
    case "pixel":
      return "CODING";
    case "forge":
      return "ENGINEERING";
    case "muse":
      return "ART";
    case "cadence":
      return "MUSIC";
    case "echo":
      return "SPEECH";
    case "lingua":
      return "WORLD_LANGUAGES";
    case "harmony":
      return "SOCIAL";
    case "vigor":
      return "PHYSICAL_EDUCATION";
    case "compass":
      return /\b(grocery|cooking|hygiene|money|coins|transit|chore|daily living|safety)\b/i.test(taskText)
        ? "LIFE"
        : "EXECUTIVE_FUNCTION";
  }
}

interface DomainStudioBlueprint {
  parallelTitle: string;
  parallelPrompt: string;
  parallelChunks: string[];
  parallelVisual?: StepVisual;
  teachingSkillHint: string;
  guidedPrompt: string;
  guidedSimplePrompt: string;
  guidedChoices: Choice[];
  guidedHints: string[];
  guidedAnotherWay: string;
  checkPrompt: string;
  checkChoices: Choice[];
  checkHints: string[];
  checkAnotherWay: string;
}

function buildDomainBlueprint(
  domainKey: HomeworkDomainKey,
  taskText: string,
  interestNoun: string | null,
): DomainStudioBlueprint {
  const descriptor = HOMEWORK_DOMAIN_DESCRIPTORS[domainKey];
  const forbidden = extractNumbers(taskText);
  const themePhrase = interestNoun ? ` (${interestNoun} example)` : "";
  const hasNegation = /\b(not|never|except|least|false|incorrect)\b/i.test(taskText);
  const negationCue = hasNegation
    ? "Watch closely for words like NOT, EXCEPT, or LEAST so you pick what the question truly asks."
    : "Underline the action words and key details before choosing your answer.";

  switch (domainKey) {
    case "MATH": {
      const isFraction = /\d+\s*\/\s*\d+|\b(fraction|numerator|denominator|half|third|fourth|quarter|eighth|sixth)\b/i.test(taskText);
      const isRatioOrPercent = /\b(ratio|rate|unit rate|percent|%)\b/i.test(taskText);
      const isEquation = /\b(solve|equation|variable)\b|[a-z]\s*[+\-*/=]/i.test(taskText);
      if (isFraction) {
        const denA = pickSafeNumber([3, 5, 6, 8, 10, 12], forbidden, 7);
        const denB = pickSafeNumber([4, 6, 8, 10, 12], new Set([...forbidden, denA]), 9);
        const itemLabel = interestNoun ?? "granola bar";
        return {
          parallelTitle: `Worked example${themePhrase}: comparing equal parts`,
          parallelPrompt: `Let's model a different problem first so you solve yours yourself: compare 1/${denA} and 1/${denB} of the same ${itemLabel}.`,
          parallelChunks: [
            `Start with two same-size wholes (${itemLabel}s).`,
            `Splitting into ${denA} equal parts makes each piece larger than splitting into ${denB} equal parts when ${denA} < ${denB}.`,
            negationCue,
          ],
          parallelVisual: {
            type: "bars",
            bars: [
              { den: Math.min(24, denA), fill: 1, label: `1/${denA}` },
              { den: Math.min(24, denB), fill: 1, label: `1/${denB}` },
            ],
          },
          teachingSkillHint: "3.NF.A.1",
          guidedPrompt: "Before solving your homework question, which first step matches Nova's method?",
          guidedSimplePrompt: "What is our first math step?",
          guidedChoices: [
            { t: "Check the whole and compare the size or common unit of each part", correct: true },
            { t: "Guess from whichever number looks biggest without checking units" },
            { t: "Change the numbers in the homework problem" },
          ],
          guidedHints: ["Look at what each number represents (parts vs. size of parts).", "Keep the same whole before comparing or combining."],
          guidedAnotherWay: "Sketch two equal bars side by side and label each part before deciding.",
          checkPrompt: "How can you check and show your math work clearly on your assignment?",
          checkChoices: [
            { t: "Show a labeled bar/diagram or step-by-step calculation and re-read the question", correct: true },
            { t: "Write a number with no steps or units" },
            { t: "Skip checking whether the answer fits the question" },
          ],
          checkHints: ["Teachers look for the step or model that proves your answer."],
          checkAnotherWay: "Plug your answer back into the question and verify the units and comparison sign.",
        };
      }
      const a = pickSafeNumber([4, 6, 7, 9, 11], forbidden, 13);
      const b = pickSafeNumber([3, 5, 8, 12], new Set([...forbidden, a]), 14);
      const itemLabel = interestNoun ?? "notebook";
      const total = a * b;
      return {
        parallelTitle: `Worked example${themePhrase}: step-by-step math model`,
        parallelPrompt: isRatioOrPercent
          ? `Parallel example: if ${a} ${itemLabel}s cost $${total}, we find 1 unit by dividing ${total} ÷ ${a} = $${b} per ${itemLabel}.`
          : isEquation
            ? `Parallel example: to solve x + ${a} = ${a + b}, subtract ${a} from both sides so x = ${b}.`
            : `Parallel example: ${a} equal groups of ${b} ${itemLabel}s gives ${a} × ${b} = ${total}.`,
        parallelChunks: [
          "1. List what is given and what the question asks you to find.",
          isEquation
            ? `2. Keep both sides balanced: undo +${a} by subtracting ${a} on both sides.`
            : `2. Choose the operation that matches the relationship (${a} and ${b} → ${total}).`,
          `3. ${negationCue}`,
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🔢",
          caption: `Parallel model (${a} and ${b}) — your homework numbers stay yours to solve.`,
        },
        teachingSkillHint: isEquation ? "6.EE.B.7" : isRatioOrPercent ? "6.RP.A.1" : "3.OA.A.1",
        guidedPrompt: "Now look back at your homework question. What should you line up before calculating?",
        guidedSimplePrompt: "What do you check first?",
        guidedChoices: [
          { t: "Identify the given quantities, the operation/relationship, and what is asked", correct: true },
          { t: "Combine the first two numbers without reading the rest" },
          { t: "Skip units and qualifiers in the prompt" },
        ],
        guidedHints: ["Circle the quantities and underline the question phrase.", "Check whether you are combining, comparing, or finding a missing part."],
        guidedAnotherWay: "Write a Given → Asked → Operation mini-plan on your scratchpad.",
        checkPrompt: "How can you verify your math answer before writing it on your homework?",
        checkChoices: [
          { t: "Use the inverse operation and check that units and signs make sense", correct: true },
          { t: "Stop as soon as you get any number" },
          { t: "Erase your steps so only the final number shows" },
        ],
        checkHints: ["An inverse check (like addition for subtraction) catches arithmetic slips fast."],
        checkAnotherWay: "Estimate first, then confirm your exact answer is close to your estimate.",
      };
    }

    case "READING": {
      const topic = interestNoun ?? "migrating birds";
      return {
        parallelTitle: `Worked example${themePhrase}: finding text evidence`,
        parallelPrompt: "Let's practice Sage's evidence routine on a short sample passage first.",
        parallelChunks: [
          "1. Read the question stem first so you know what clue to hunt for.",
          "2. Point to the exact sentence or words in the text that support your idea.",
          `3. ${negationCue}`,
        ],
        parallelVisual: {
          type: "passage",
          sentences: [
            `Each autumn, ${topic} travel together along windy ridges to save energy.`,
            "Scientists track their routes to protect resting stops along the way.",
          ],
          narrated: [0, 1],
        },
        teachingSkillHint: "RL.3.1",
        guidedPrompt: "When you turn to your reading homework, how do you prove an answer fits the text?",
        guidedSimplePrompt: "How do we prove a reading answer?",
        guidedChoices: [
          { t: "Match the claim to specific words or details in the passage", correct: true },
          { t: "Pick an answer that sounds familiar even if the passage never says it" },
          { t: "Read only the first three words of the question" },
        ],
        guidedHints: ["Ask: 'Where in the text can I put my finger on the clue?'"],
        guidedAnotherWay: "Underline the key phrase in your passage before choosing or writing.",
        checkPrompt: "Before finalizing your reading response, what quick check makes it strong?",
        checkChoices: [
          { t: "Re-read the question and confirm my text clue directly answers it", correct: true },
          { t: "Guess from memory without checking the passage" },
          { t: "Ignore words like NOT, BEST, or MAINLY" },
        ],
        checkHints: ["Every strong reading answer connects back to a detail in the text."],
        checkAnotherWay: "Say 'I know this because the text says…' and check if it matches.",
      };
    }

    case "WRITING": {
      const topic = interestNoun ?? "school gardens";
      return {
        parallelTitle: `Worked example${themePhrase}: clear claim + supporting detail`,
        parallelPrompt: `Watch how Sage builds a strong paragraph on a sample topic (${topic}) without writing your assignment for you.`,
        parallelChunks: [
          `Model claim: "${topic[0]!.toUpperCase()}${topic.slice(1)} help learners observe nature firsthand."`,
          "Model detail: Add one concrete example or reason that explains WHY.",
          "Model polish: Check capital letters, transition words, and ending punctuation.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "✍️",
          caption: "Plan → Draft → Check details & punctuation",
        },
        teachingSkillHint: "W.3.1",
        guidedPrompt: "Before drafting your own homework response, what gives your writing a clear backbone?",
        guidedSimplePrompt: "What makes a draft clear?",
        guidedChoices: [
          { t: "Start with a clear main idea/sentence that answers the prompt, then add supporting details", correct: true },
          { t: "Write unrelated sentences without reading the prompt" },
          { t: "Skip examples and punctuation" },
        ],
        guidedHints: ["Check what the prompt asks you to explain, tell, or argue."],
        guidedAnotherWay: "Jot 3 quick bullets: Opening idea → Detail/example → Wrap-up.",
        checkPrompt: "Read your draft aloud (or use read-aloud). What should you check before turning it in?",
        checkChoices: [
          { t: "Does it answer every part of the prompt with complete, punctuated sentences?", correct: true },
          { t: "Did I use the longest words possible even if they don't fit?" },
          { t: "Can I turn in rough notes without checking?" },
        ],
        checkHints: ["Reading your sentence out loud helps you hear missing words right away."],
        checkAnotherWay: "Point to your main idea sentence and at least one supporting detail.",
      };
    }

    case "SCIENCE": {
      const context = interestNoun ?? "seedlings";
      return {
        parallelTitle: `Worked example${themePhrase}: observe → cause → explain`,
        parallelPrompt: `Spark models science thinking on a different setup (${context} under two light levels) so your homework discovery stays yours.`,
        parallelChunks: [
          `1. What changed (independent variable)? Amount of light on the ${context}.`,
          "2. What was measured (evidence)? Growth height over 7 days.",
          `3. ${negationCue}`,
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🔬",
          caption: "Question → Variables/Evidence → Scientific explanation",
        },
        teachingSkillHint: "3-PS2-1",
        guidedPrompt: "In your science homework question, what should connect your claim to your answer?",
        guidedSimplePrompt: "What backs up a science answer?",
        guidedChoices: [
          { t: "Observable data, diagram labels, or cause-and-effect science rules", correct: true },
          { t: "A random guess that ignores the data or diagram" },
          { t: "Changing two variables at once and hoping" },
        ],
        guidedHints: ["Check any table, diagram, or cause-and-effect clue in the prompt."],
        guidedAnotherWay: "Use 'When [cause] happens, [effect] follows because…' to test your reasoning.",
        checkPrompt: "How do you double-check a science homework answer?",
        checkChoices: [
          { t: "Verify units, labels/diagrams, and that the evidence supports the claim", correct: true },
          { t: "Leave off units and ignore the diagram" },
          { t: "Pick an answer that contradicts the observation" },
        ],
        checkHints: ["Diagrams and units carry half the clues in science questions."],
        checkAnotherWay: "Check each part of the diagram or data row against your answer.",
      };
    }

    case "SOCIAL_STUDIES": {
      return {
        parallelTitle: `Worked example${themePhrase}: time, source, and cause/effect`,
        parallelPrompt: "Chrono models how historians read a source on a parallel example: town hall rules in a frontier community.",
        parallelChunks: [
          "1. Who created or experienced the event, and WHEN?",
          "2. What problem or cause led to the decision or change?",
          `3. ${negationCue}`,
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🏛️",
          caption: "When & Who → Evidence in the source → Historical impact",
        },
        teachingSkillHint: "D2.His.1.3-5",
        guidedPrompt: "As you read your social studies homework, what keeps your answer grounded?",
        guidedSimplePrompt: "What grounds a history answer?",
        guidedChoices: [
          { t: "Check the time period, key people/groups, and evidence in the prompt or source", correct: true },
          { t: "Assume every era worked the exact same way as today" },
          { t: "Skip dates, timelines, and source captions" },
        ],
        guidedHints: ["Look at dates, titles, and cause-and-effect words like 'because' or 'led to'."],
        guidedAnotherWay: "Trace Before → Event → After on your scratchpad.",
        checkPrompt: "What final check strengthens your social studies work?",
        checkChoices: [
          { t: "Confirm my answer matches the historical period and answers the exact question asked", correct: true },
          { t: "Leave out the reason or evidence when asked 'why'" },
          { t: "Ignore source labels or captions" },
        ],
        checkHints: ["Check whether the prompt asks WHO, WHEN, WHY, or WHAT CHANGED."],
        checkAnotherWay: "Point to the clue in the source or timeline that backs your choice.",
      };
    }

    case "GEOGRAPHY": {
      return {
        parallelTitle: `Worked example${themePhrase}: map legend, scale, and place`,
        parallelPrompt: "Atlas models reading a sample island map first: check the compass rose, legend symbols, and water/land features.",
        parallelChunks: [
          "1. Orientation: use the compass rose (N, E, S, W) or latitude/longitude.",
          "2. Legend & scale: read what symbols, colors, and distances mean.",
          `3. ${negationCue}`,
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🌍",
          caption: "Compass rose → Map legend → Human & physical features",
        },
        teachingSkillHint: "D2.Geo.1.3-5",
        guidedPrompt: "Before answering your geography question, what should you check first?",
        guidedSimplePrompt: "What do we check first on a map/place question?",
        guidedChoices: [
          { t: "Check directions, map key/legend, region names, and physical features", correct: true },
          { t: "Guess directions without checking North/South/East/West" },
          { t: "Ignore map labels and climate clues" },
        ],
        guidedHints: ["Never trust 'up' without checking the compass rose or coordinates."],
        guidedAnotherWay: "Put your finger on the starting place, then trace the direction asked.",
        checkPrompt: "How can you verify your geography answer?",
        checkChoices: [
          { t: "Re-trace the direction, legend symbol, or region boundary against the prompt", correct: true },
          { t: "Swap East and West without checking" },
          { t: "Skip reading the map title" },
        ],
        checkHints: ["Remember Never Eat Soggy Waffles (N → E → S → W clockwise)."],
        checkAnotherWay: "Confirm both the feature name and direction match the question.",
      };
    }

    case "CODING": {
      const stepsCount = pickSafeNumber([3, 4, 5], forbidden, 6);
      return {
        parallelTitle: `Worked example${themePhrase}: trace one command at a time`,
        parallelPrompt: `Pixel traces a sample ${stepsCount}-step robot loop on a different script so you can trace your own code.`,
        parallelChunks: [
          "1. Track the starting value or position before line 1 runs.",
          `2. Step through each instruction in exact order (e.g., repeat ${stepsCount} times updates state ${stepsCount} times).`,
          `3. ${negationCue}`,
        ],
        parallelVisual: {
          type: "scene",
          emoji: "💻",
          caption: "Start state → Trace line by line → Output / bug check",
        },
        teachingSkillHint: "1B-AP-10",
        guidedPrompt: "How does a programmer test or solve a coding homework question reliably?",
        guidedSimplePrompt: "How do we trace code?",
        guidedChoices: [
          { t: "Write down the variable/state at the start and update it step by step", correct: true },
          { t: "Skip loops and conditionals and guess the final output" },
          { t: "Read lines from bottom to top" },
        ],
        guidedHints: ["Computers do exactly what each line says in sequence — no skipping!"],
        guidedAnotherWay: "Make a tiny trace table on the scratchpad: Step # | Value / Output.",
        checkPrompt: "How do you debug-check your coding answer before submitting?",
        checkChoices: [
          { t: "Dry-run with a test input (including edge cases like 0 or the last loop step)", correct: true },
          { t: "Assume the loop ran one extra time without counting" },
          { t: "Ignore syntax or indentation rules" },
        ],
        checkHints: ["Off-by-one counts in loops are the #1 bug — recount the loop turns!"],
        checkAnotherWay: "Trace your answer with one concrete input from start to finish.",
      };
    }

    case "ENGINEERING": {
      const subjectItem = interestNoun ?? "paper tower";
      return {
        parallelTitle: `Worked example${themePhrase}: criteria, constraints, and redesign`,
        parallelPrompt: `Forge models an engineering cycle on a sample ${subjectItem} challenge: hold weight (criterion) using only 6 cards and 20 cm of tape (constraints).`,
        parallelChunks: [
          "1. Criteria = what success looks like (goal to measure).",
          "2. Constraints = limits on materials, time, size, or budget.",
          "3. Test → spot the weak point → change ONE feature to improve it.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "⚙️",
          caption: "Criteria & Constraints → Prototype → Test & Iterate",
        },
        teachingSkillHint: "3-5-ETS1-1",
        guidedPrompt: "When solving your engineering homework, what must every design choice respect?",
        guidedSimplePrompt: "What guides an engineering choice?",
        guidedChoices: [
          { t: "Both the goal criteria AND the stated limits/constraints, backed by test evidence", correct: true },
          { t: "Ignore material/budget limits to make it bigger" },
          { t: "Change every part at once without testing why it bent" },
        ],
        guidedHints: ["Ask: 'Does this meet the goal AND stay inside the rules/limits?'"],
        guidedAnotherWay: "Split your notes into two boxes: Must Do (Criteria) | Must Stay Within (Constraints).",
        checkPrompt: "How do you check your engineering response before turning it in?",
        checkChoices: [
          { t: "Confirm my design/answer names the criterion met, respects constraints, and explains why", correct: true },
          { t: "Say 'it works better' without naming what changed or why" },
          { t: "Break one of the stated constraints" },
        ],
        checkHints: ["Engineers explain HOW a shape, material, or change solves the failure point."],
        checkAnotherWay: "Check every constraint number in the prompt against your solution.",
      };
    }

    case "ART": {
      const subjectItem = interestNoun ?? "sunset landscape";
      return {
        parallelTitle: `Worked example${themePhrase}: elements of art & creative intent`,
        parallelPrompt: `Muse models noticing line, color, contrast, and mood on a sample ${subjectItem} sketch — your creative choices stay 100% yours.`,
        parallelChunks: [
          "1. Notice elements: line, shape, color/value, texture, and space.",
          "2. Connect choices to mood or message (e.g., warm colors draw the eye first).",
          "3. There is no single 'right' artwork — thoughtful intention and effort shine.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🎨",
          caption: "Observe elements → Creative choice → Describe your intent",
        },
        teachingSkillHint: "VA:Cr1.1",
        guidedPrompt: "As you work on your art assignment, what helps organize your creative response?",
        guidedSimplePrompt: "How do we plan art work?",
        guidedChoices: [
          { t: "Check the assignment's prompt/medium and connect visual choices (line, color, space) to my idea", correct: true },
          { t: "Rush without reading what medium or elements the assignment asks for" },
          { t: "Worry that there is only one identical picture everyone must make" },
        ],
        guidedHints: ["Name at least two visual details (like color, shading, or foreground/background)."],
        guidedAnotherWay: "Try a quick thumbnail sketch on the scratchpad to test composition first.",
        checkPrompt: "Before finishing your art assignment, what gentle self-check helps?",
        checkChoices: [
          { t: "Check that I included all requested elements/parts and can describe my artistic choice", correct: true },
          { t: "Skip part of the prompt instructions" },
          { t: "Throw away my work instead of adding a finishing touch" },
        ],
        checkHints: ["Check the prompt checklist: materials, subject, and any written reflection."],
        checkAnotherWay: "Point to your favorite part of your work and name why it works.",
      };
    }

    case "MUSIC": {
      return {
        parallelTitle: `Worked example${themePhrase}: steady beat, rhythm, and pitch`,
        parallelPrompt: "Cadence models counting a 4-beat measure on a different rhythm pattern first (quarter, quarter, two eighths, quarter).",
        parallelChunks: [
          "1. Find the time signature / steady beat pulse first.",
          "2. Count how many beats each note or rest receives.",
          `3. ${negationCue}`,
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🎵",
          caption: "Steady pulse → Count note values → Clap or read in tempo",
        },
        teachingSkillHint: "MU:Pr4.2",
        guidedPrompt: "When solving your music homework question, what is the best first move?",
        guidedSimplePrompt: "What do we check first in music?",
        guidedChoices: [
          { t: "Check the beat/time signature, clef, or musical term and count steadily", correct: true },
          { t: "Guess note lengths without counting the measure" },
          { t: "Ignore rests because they are silent" },
        ],
        guidedHints: ["Rests take up real beats too — count silent beats just like played notes!"],
        guidedAnotherWay: "Tap a steady pulse on your desk (or count 1-2-3-4 visually) as you read each symbol.",
        checkPrompt: "How can you check your music homework answer?",
        checkChoices: [
          { t: "Add up the beats or re-read staff lines/spaces to confirm everything matches", correct: true },
          { t: "Skip checking rests or clef signs" },
          { t: "Guess without counting" },
        ],
        checkHints: ["Check treble vs. bass clef and total beats per measure."],
        checkAnotherWay: "Clap or tap through your answer once from start to finish.",
      };
    }

    case "SPEECH": {
      return {
        parallelTitle: `Worked example${themePhrase}: model → placement → unhurried practice`,
        parallelPrompt: "Echo models a calm speech routine on a practice phrase ('shiny shells on the shore') — no timer, and tap/type always works too.",
        parallelChunks: [
          "1. Listen to or read the target sound/word slowly.",
          "2. Notice mouth placement (lips, tongue, gentle airflow) or word chunks.",
          "3. Speak at your own pace — or use tap/type whenever you prefer.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🗣️",
          caption: "Calm breath → Mouth/word cue → Practice at your own speed",
        },
        teachingSkillHint: "SL.3.4",
        guidedPrompt: "Before practicing your speech & language assignment item, what helps most?",
        guidedSimplePrompt: "How do we start speech practice?",
        guidedChoices: [
          { t: "Break the word or sentence into calm chunks and notice the target sound/meaning", correct: true },
          { t: "Rush through as fast as possible without breathing" },
          { t: "Skip looking at the prompt words" },
        ],
        guidedHints: ["Slow and comfortable always beats fast."],
        guidedAnotherWay: "Clap the syllables first, then blend them smoothly (or tap/type your response).",
        checkPrompt: "After practicing your speech homework item, how can you reflect on your turn?",
        checkChoices: [
          { t: "Check that I practiced each target word/sentence calmly (aloud, with a partner, or by tap)", correct: true },
          { t: "Rush without checking the target words" },
          { t: "Skip the item completely" },
        ],
        checkHints: ["Every calm rep builds muscle memory and confidence."],
        checkAnotherWay: "Try one smooth repeat for a family member or on your own.",
      };
    }

    case "WORLD_LANGUAGES": {
      return {
        parallelTitle: `Worked example${themePhrase}: context, cognates, and listen-say-match`,
        parallelPrompt: "Lingua models decoding a parallel greeting & action phrase ('Buenos días — ¿Dónde está la biblioteca?') before you tackle your item.",
        parallelChunks: [
          "1. Spot familiar vocabulary, cognates, and who is speaking (subject pronoun).",
          "2. Check verb form / word order in the target language rather than translating word-by-word blindly.",
          "3. Listen/read aloud — or use tap/type anytime.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🌐",
          caption: "Meaning & clues → Grammar/word order → Speak or write clearly",
        },
        teachingSkillHint: "WL.NH.1",
        guidedPrompt: "What helps you solve a world-language homework question accurately?",
        guidedSimplePrompt: "What do we check in world languages?",
        guidedChoices: [
          { t: "Check context clues, vocabulary meaning, and subject-verb/gender agreement", correct: true },
          { t: "Ignore accents, endings, and who the sentence is about" },
          { t: "Guess from a single letter without reading the sentence" },
        ],
        guidedHints: ["Look at the subject (I, you, we, they) and match the verb ending or phrase."],
        guidedAnotherWay: "Circle the words you already know first, then use context for the rest.",
        checkPrompt: "How do you check your world-language response before finishing?",
        checkChoices: [
          { t: "Read the whole phrase back to confirm meaning, spelling/endings, and prompt instructions", correct: true },
          { t: "Leave half the prompt unanswered" },
          { t: "Ignore whether the prompt asked for target language or English" },
        ],
        checkHints: ["Double-check which language the teacher asked you to write or speak in!"],
        checkAnotherWay: "Say or read your completed sentence once to hear if it flows naturally.",
      };
    }

    case "SOCIAL": {
      return {
        parallelTitle: `Worked example${themePhrase}: notice feelings → pause → respectful choice`,
        parallelPrompt: "Harmony models a sample friendship scenario: two teammates both want the first turn at a game.",
        parallelChunks: [
          "1. Name the feelings on both sides (excited, frustrated, left out).",
          "2. Pause and take a calm breath so everyone feels heard.",
          "3. Pick a fair, kind next step (take turns, use an 'I feel…' statement).",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "💜",
          caption: "Name feelings → Calm pause → Fair & respectful action",
        },
        teachingSkillHint: "SEL.SA.1",
        guidedPrompt: "When thinking through an SEL or reflection prompt, what helps you see the whole picture?",
        guidedSimplePrompt: "What helps in a feelings/friendship prompt?",
        guidedChoices: [
          { t: "Notice how each person might feel and choose a safe, respectful response", correct: true },
          { t: "React right away without listening or pausing" },
          { t: "Ignore how actions affect others" },
        ],
        guidedHints: ["All feelings are okay; our goal is choosing a helpful action next."],
        guidedAnotherWay: "Ask: 'What would feel fair and respectful if I were in both shoes?'",
        checkPrompt: "Before wrapping up your reflection, what gentle check makes it complete?",
        checkChoices: [
          { t: "I named the feeling/situation honestly and shared a respectful tool or next step", correct: true },
          { t: "I left the prompt blank without reflecting" },
          { t: "I skipped part of the question" },
        ],
        checkHints: ["Honest reflection in your own words is always welcome here."],
        checkAnotherWay: "Share one sentence naming the feeling and one sentence naming the helpful choice.",
      };
    }

    case "PHYSICAL_EDUCATION": {
      return {
        parallelTitle: `Worked example${themePhrase}: safe space, steady form, healthy habits`,
        parallelPrompt: "Vigor models a gentle warm-up check: clear arm's-length space, steady breathing, and listening to your body (adapt any move seated or standing!).",
        parallelChunks: [
          "1. Safety first: check clear space and comfortable posture (seated or standing).",
          "2. Focus on smooth form and steady breathing — never a race.",
          "3. Connect movement, water, rest, and nutrition to how your body feels.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🏃",
          caption: "Safe space → Comfortable form (seated or standing) → Steady breath",
        },
        teachingSkillHint: "PE.S1.E1",
        guidedPrompt: "Whether your PE/Health homework is an activity log or a health question, what comes first?",
        guidedSimplePrompt: "What comes first in PE & Health?",
        guidedChoices: [
          { t: "Check safety/adaptations and connect the habit or movement to how the body works", correct: true },
          { t: "Hold your breath and rush without checking space" },
          { t: "Skip reading the health or movement instructions" },
        ],
        guidedHints: ["Every movement can be adapted to your body's comfort and motor plan."],
        guidedAnotherWay: "Count steady reps at your own pace, or describe the healthy habit step by step.",
        checkPrompt: "How do you wrap up and log your PE & Health homework?",
        checkChoices: [
          { t: "Record what I did or learned accurately and check every question on the log", correct: true },
          { t: "Leave the activity log or reflection unfinished" },
          { t: "Skip hydration or cool-down instructions" },
        ],
        checkHints: ["Honest logs help you and your teacher celebrate steady progress."],
        checkAnotherWay: "Take one slow cool-down breath and double-check your log entries.",
      };
    }

    case "LIFE": {
      return {
        parallelTitle: `Worked example${themePhrase}: practical everyday steps in order`,
        parallelPrompt: "Compass models a real-world routine on a sample task: checking a recipe & shopping list before making a snack.",
        parallelChunks: [
          "1. Gather what you need and check safety/cleanliness first.",
          "2. Do one step at a time in logical order (first → next → last).",
          "3. Check amounts, time, or change carefully.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "🧭",
          caption: "Prepare & safety → Step-by-step order → Clean check",
        },
        teachingSkillHint: "EF.LIFE.1",
        guidedPrompt: "When solving a life-skills homework task, what makes big tasks manageable?",
        guidedSimplePrompt: "How do we handle a life-skills task?",
        guidedChoices: [
          { t: "Check safety/materials first and follow the steps in order one at a time", correct: true },
          { t: "Do the last step before the first step" },
          { t: "Skip checking labels, prices, or safety signs" },
        ],
        guidedHints: ["Ask: 'What must be ready BEFORE the next step can happen?'"],
        guidedAnotherWay: "Number the steps 1, 2, 3 on your scratchpad before answering.",
        checkPrompt: "How do you verify your life-skills assignment response?",
        checkChoices: [
          { t: "Walk through my answer from start to finish to be sure every practical step works", correct: true },
          { t: "Leave out key safety or money/time details" },
          { t: "Guess without reading the scenario" },
        ],
        checkHints: ["Picture doing the steps in real life — did anything get skipped?"],
        checkAnotherWay: "Check off each requirement in the prompt one by one.",
      };
    }

    case "EXECUTIVE_FUNCTION": {
      return {
        parallelTitle: `Worked example${themePhrase}: break a big assignment into small doable steps`,
        parallelPrompt: "Compass models turning a multi-part project into 3 bite-sized steps with a clear starting action.",
        parallelChunks: [
          "1. Unpack the prompt: list every deliverable or requirement.",
          "2. Pick ONE tiny 5-minute starter step so getting started feels easy.",
          "3. Check off each piece as you finish it.",
        ],
        parallelVisual: {
          type: "scene",
          emoji: "📋",
          caption: "Unpack requirements → Tiny starter step → Check off in order",
        },
        teachingSkillHint: "EF.PLAN.1",
        guidedPrompt: "Looking at your assignment task, how do we keep it calm and doable?",
        guidedSimplePrompt: "How do we start a big task?",
        guidedChoices: [
          { t: "Break the prompt into a short checklist and tackle step 1 first", correct: true },
          { t: "Try to hold every part in your head at once" },
          { t: "Skip reading the directions and hope for the best" },
        ],
        guidedHints: ["Big assignments are just small steps lined up in a row."],
        guidedAnotherWay: "Write 'First → Next → Done check' on your scratchpad.",
        checkPrompt: "Before packing up your assignment, what is Compass's finish-line check?",
        checkChoices: [
          { t: "Every part of the directions is answered, checked, and ready to submit", correct: true },
          { t: "Close the notebook without checking if a back page or part B exists" },
          { t: "Leave my name or work steps off the page" },
        ],
        checkHints: ["Always check for two-part questions ('Answer AND explain why')!"],
        checkAnotherWay: "Count how many parts the prompt asked for and match each to your work.",
      };
    }
  }
}

function detectTargetLanguageTag(taskText: string, explicitTag?: string | null): string {
  if (explicitTag && /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/.test(explicitTag.trim())) {
    return explicitTag.trim();
  }
  if (/\b(french|français|bonjour|merci|comment)\b/i.test(taskText)) return "fr-FR";
  if (/\b(german|deutsch|guten tag|danke)\b/i.test(taskText)) return "de-DE";
  if (/\b(mandarin|chinese|ni hao|你好)\b/i.test(taskText)) return "zh-CN";
  return "es-ES";
}

function buildLearnerAttemptStep(args: {
  domainKey: HomeworkDomainKey;
  tutorSlug: TutorKey;
  taskText: string;
  choices: string[];
  verifiedCorrectChoiceIndex: number | null;
  visualSupports: string[];
  accommodationNotes: string[];
  targetLanguage?: string | null;
}): Step {
  const {
    domainKey,
    tutorSlug,
    taskText,
    choices,
    verifiedCorrectChoiceIndex,
    visualSupports,
    accommodationNotes,
  } = args;

  const supportChunks: string[] = [
    ...(visualSupports.length > 0 ? visualSupports.map((note) => `Diagram / visual note: ${note}`) : []),
    ...(accommodationNotes.length > 0 ? accommodationNotes.map((note) => `Helpful reminder: ${note}`) : []),
  ];

  // 1. Multiple-choice with a SERVER-VERIFIED answer key: preserve ALL choices
  //    verbatim (never slice to 2!) and attach `correct: true` ONLY on the
  //    server-verified index (stripped on wire; withheld until support reveal).
  if (
    choices.length >= 2 &&
    typeof verifiedCorrectChoiceIndex === "number" &&
    Number.isInteger(verifiedCorrectChoiceIndex) &&
    verifiedCorrectChoiceIndex >= 0 &&
    verifiedCorrectChoiceIndex < choices.length
  ) {
    return {
      id: "hw-attempt",
      stage: "practice",
      kind: "mcq",
      purpose: "practice",
      objectiveRole: "target",
      title: "Your turn on your homework question",
      prompt: `Your homework question: "${taskText}"`,
      simplePrompt: `Solve your homework question: "${taskText}"`,
      ...(supportChunks.length > 0 ? { chunks: supportChunks } : {}),
      choices: choices.map((label, idx) =>
        idx === verifiedCorrectChoiceIndex ? { t: label, correct: true } : { t: label },
      ),
      hints: [
        "Re-read the exact question words and apply the same first step from our parallel example.",
        "Eliminate choices that do not match the units, clues, or direction in the prompt.",
      ],
      anotherWay: "Open your scratchpad or re-check our parallel model, then test your choice against the prompt.",
      feedbackRight: "You worked that out yourself — great job applying the strategy to your homework!",
      brainWhy: "You solve your real assignment item yourself using the strategy we practiced.",
    };
  }

  // 2. Speech & Language (Echo): gentle speak step with mouth cue + tap/type support.
  if (domainKey === "SPEECH" || tutorSlug === "echo") {
    return {
      id: "hw-attempt",
      stage: "practice",
      kind: "speak",
      purpose: "practice",
      objectiveRole: "target",
      title: "Practice your homework prompt at your pace",
      prompt: `Your homework item: "${taskText}"`,
      simplePrompt: `Practice this item calmly: "${taskText}"`,
      ...(supportChunks.length > 0 ? { chunks: supportChunks } : {}),
      micSeed: taskText.slice(0, 140),
      micLabel: "Practice aloud (or switch to tap/type anytime)",
      mouthCue: {
        glyph: "🗣️",
        sound: "Calm pace",
        tip: "Take an easy breath, keep shoulders relaxed, and take each word at your own speed.",
      },
      hints: ["Break longer words into small beats first, then say or tap the whole line."],
      anotherWay: "Listen to Read Aloud first, then echo it back or type/tap your response.",
      feedbackRight: "Calm, steady practice — nicely done!",
      brainWhy: "Speech practice is never timed, and tap or type is always accepted.",
    };
  }

  // 3. World Languages (Lingua): target-language speak step with BCP-47 speechTarget + tap/type fallback.
  if (domainKey === "WORLD_LANGUAGES" || tutorSlug === "lingua") {
    const lang = detectTargetLanguageTag(taskText, args.targetLanguage);
    return {
      id: "hw-attempt",
      stage: "practice",
      kind: "speak",
      purpose: "practice",
      objectiveRole: "target",
      title: "Try your world-language homework item",
      prompt: `Your homework item: "${taskText}"`,
      simplePrompt: `Respond to your language item: "${taskText}"`,
      ...(choices.length > 0 || supportChunks.length > 0
        ? {
            chunks: [
              ...(choices.length > 0 ? [`Options on your worksheet: ${choices.join(" · ")}`] : []),
              ...supportChunks,
            ],
          }
        : {}),
      micSeed: taskText.slice(0, 140),
      micLabel: "Say or type your answer",
      speechTarget: { lang },
      hints: ["Check familiar words and who the sentence is talking about before answering."],
      anotherWay: "Say it slowly in chunks, or switch to typing/tapping your answer.",
      feedbackRight: "¡Muy bien! Strong effort on your language item.",
      brainWhy: "Audio uses the target language voice, and tap/type is always open.",
    };
  }

  // 4. Physical Education & Health (Vigor): learner-paced movement/habit step (never timed, never failed).
  if (domainKey === "PHYSICAL_EDUCATION" || tutorSlug === "vigor") {
    return {
      id: "hw-attempt",
      stage: "practice",
      kind: "move",
      purpose: "practice",
      objectiveRole: "target",
      title: "Try or log your PE & Health homework step",
      prompt: `Your homework task: "${taskText}" — count 4 calm, comfortable reps (seated or standing) or tap through each part of your health check.`,
      simplePrompt: `Do 4 comfortable reps or checks for: "${taskText}"`,
      ...(choices.length > 0 || supportChunks.length > 0
        ? {
            chunks: [
              ...(choices.length > 0 ? [`Options on your sheet: ${choices.join(" · ")}`] : []),
              ...supportChunks,
            ],
          }
        : {}),
      moves: 4,
      hints: ["Adapt any movement to feel safe and comfortable for your body — seated or standing both count!"],
      anotherWay: "Tap each step at your own pace while breathing steadily.",
      feedbackRight: "Way to move and check in at your own pace!",
      brainWhy: "Movement is adapted to your comfort and never timed.",
    };
  }

  // 5. Open-ended or unkeyed homework question (including unkeyed multiple-choice):
  //    NEVER fabricate a teacher answer key! Present the verbatim prompt + all
  //    original choices/visual notes in `chunks` so nothing is truncated or hidden,
  //    and record the learner's own reasoning/attempt honestly via `reflect`.
  const attemptChunks = [
    ...(choices.length > 0
      ? ["Choices on your assignment (all preserved):", ...choices.map((c, idx) => `${String.fromCharCode(65 + idx)}. ${c}`)]
      : []),
    ...supportChunks,
  ];
  return {
    id: "hw-attempt",
    stage: "practice",
    kind: "reflect",
    purpose: "practice",
    objectiveRole: "target",
    title: "Draft your own answer for your homework",
    prompt: `Now work out your homework question in your own words: "${taskText}"`,
    simplePrompt: `Write or share your answer for: "${taskText}"`,
    ...(attemptChunks.length > 0 ? { chunks: attemptChunks } : {}),
    hints: [
      "Use the same step-by-step method from our parallel example, but with your homework's exact details.",
    ],
    anotherWay: "Start with one short sentence or equation showing your first step, then finish your answer.",
    feedbackRight: "Saved! You put your own thinking on paper — next let's double-check it.",
    brainWhy: "Open and unkeyed homework items record your real work without guessing a fake grade.",
  };
}

/**
 * Deterministically compiles a confirmed homework item into a six-stage
 * `LessonTemplate` for `input.tutorSlug`.
 */
export function compileHomeworkProgramTemplate(input: HomeworkProgramInput): LessonTemplate {
  const cleanTaskText = sanitizeUntrustedText(input.taskText, 4000) || "Tonight's homework question";
  const domainKey = inferDomainForTutor(input.tutorSlug, input.domainKey ?? null, cleanTaskText);
  const descriptor = HOMEWORK_DOMAIN_DESCRIPTORS[domainKey];
  const shell = TUTOR_SHELLS[input.tutorSlug];
  const interestNoun = sanitizeShortLabel(input.interestTheme, 40);
  const blueprint = buildDomainBlueprint(domainKey, cleanTaskText, interestNoun);

  const cleanChoices = (input.choices ?? [])
    .map((c) => sanitizeUntrustedText(String(c), 500))
    .filter((c) => c.length > 0);
  const cleanVisuals = (input.visualSupports ?? [])
    .map((v) => sanitizeUntrustedText(String(v), 500))
    .filter((v) => v.length > 0);
  const cleanAccommodations = (input.accommodationNotes ?? [])
    .map((n) => sanitizeUntrustedText(String(n), 300))
    .filter((n) => n.length > 0);
  const bridges = (input.prerequisiteBridge ?? []).slice(0, 2);

  const readyChunks = [
    `Your homework question: "${cleanTaskText}"`,
    ...(cleanChoices.length > 0 ? [`Choices on your sheet: ${cleanChoices.join(" · ")}`] : []),
    ...cleanVisuals.map((v) => `Diagram / visual detail: ${v}`),
  ];

  const bridgeStep: Step | null =
    bridges.length > 0
      ? {
          id: "hw-bridge",
          stage: "ready",
          kind: "teach",
          purpose: "teaching",
          objectiveRole: "bridge",
          title: `Quick warm-up: ${bridges[0]!.title}`,
          prompt: input.hasPriorTutorEvidence
            ? `Before we tackle your homework question, let's warm up with ${bridges[0]!.title} — a foundation from ${shell.name}'s shelf.`
            : `Before we tackle your homework question, let's warm up with the foundation it builds on: ${bridges[0]!.title}.`,
          chunks: bridges.map(
            (b) => `Foundation step: ${b.title} — we review the building block first so your homework feels clear and doable.`,
          ),
          visual: {
            type: "scene",
            emoji: descriptor.emoji,
            caption: `Warm-up foundation: ${bridges.map((b) => b.title).join(" → ")}`,
          },
          hints: [],
          brainWhy: "Warming up with the building-block idea makes multi-step homework much smoother.",
        }
      : null;

  const modelStep: Step = {
    id: "hw-model",
    stage: "learn",
    kind: "teach",
    purpose: "teaching",
    objectiveRole: "target",
    title: blueprint.parallelTitle,
    prompt: blueprint.parallelPrompt,
    chunks: blueprint.parallelChunks,
    ...(blueprint.parallelVisual ? { visual: blueprint.parallelVisual } : {}),
    hints: [],
    brainWhy: interestNoun
      ? `Modeled on a separate ${interestNoun} example so we never give away your homework answer.`
      : "Modeled on a separate example so you learn the method without losing the chance to solve yours.",
  };

  const guidedStep: Step = {
    id: "hw-guided",
    stage: "guided",
    kind: "guided",
    purpose: "practice",
    objectiveRole: "target",
    title: "Try the strategy together",
    prompt: blueprint.guidedPrompt,
    simplePrompt: blueprint.guidedSimplePrompt,
    choices: blueprint.guidedChoices,
    reduced: [0, 1],
    hints: blueprint.guidedHints,
    anotherWay: blueprint.guidedAnotherWay,
    feedbackRight: `Spot on — that's ${shell.name}'s strategy in action.`,
    brainWhy: "We check the strategy step together before you try your own homework item.",
  };

  const attemptStep = buildLearnerAttemptStep({
    domainKey,
    tutorSlug: input.tutorSlug,
    taskText: cleanTaskText,
    choices: cleanChoices,
    verifiedCorrectChoiceIndex: input.verifiedCorrectChoiceIndex ?? null,
    visualSupports: cleanVisuals,
    accommodationNotes: cleanAccommodations,
    targetLanguage: input.targetLanguage ?? null,
  });

  const checkStep: Step = {
    id: "hw-check",
    stage: "show",
    kind: "mcq",
    purpose: "practice",
    objectiveRole: "target",
    title: "Check & show your work",
    prompt: blueprint.checkPrompt,
    simplePrompt: "How can you check your homework work?",
    choices: blueprint.checkChoices,
    reduced: [0, 1],
    hints: blueprint.checkHints,
    anotherWay: blueprint.checkAnotherWay,
    feedbackRight: "Strong check — showing clear reasoning helps your teacher see everything you know.",
    brainWhy: "Checking your work turns a good try into confident homework.",
  };

  const exitStep: Step = {
    id: "hw-exit",
    stage: "reflect",
    kind: "exit",
    purpose: "reflection",
    title: "Homework studio wrap-up",
    prompt: "Nice work tackling your question! What is your plan for the rest of your assignment?",
    choices: [
      { t: "I'm ready to write my work and try the next question", e: "💪", correct: true },
      { t: "I'd like to review one more question with coaching", e: "🤝", correct: true },
    ],
    hints: [],
    feedbackRight: `You've got a plan — ${shell.name} is right here whenever another question comes up.`,
    brainWhy: "Ending with a clear next step helps you finish your assignment calmly.",
  };

  const steps: Step[] = [
    {
      id: "hw-ready",
      stage: "ready",
      kind: "welcome",
      purpose: "entry_check",
      title: sanitizeShortLabel(input.title, 120) ?? `${descriptor.label} Homework Studio`,
      prompt: `We'll learn the method on a separate example first, then you'll work through your ${descriptor.label.toLowerCase()} question yourself.`,
      chunks: readyChunks,
      hints: [],
      brainWhy: `${shell.name} coaches you step by step and keeps your original homework question intact.`,
    },
    ...(bridgeStep ? [bridgeStep] : []),
    modelStep,
    guidedStep,
    attemptStep,
    checkStep,
    exitStep,
  ];

  const shortTitle = sanitizeShortLabel(input.title, 120) ?? `${descriptor.label} homework studio`;

  return {
    id: `homework.studio.${input.tutorSlug}.${domainKey.toLowerCase()}.v${HOMEWORK_PROGRAM_VERSION}`,
    tutorSlug: input.tutorSlug,
    version: HOMEWORK_PROGRAM_VERSION,
    skillCode: `HW.${domainKey}`,
    teachingSkillHint: blueprint.teachingSkillHint,
    // Homework studio completions NEVER claim curriculum graph mastery or level movement (T03).
    graphSkillIds: [],
    evidenceRole: "practice_only",
    difficultyBand: input.difficultyBand ?? "on_grade",
    gradeBand: input.gradeBand ?? "K-12",
    lesson: {
      title: shortTitle,
      objective: `Understand the ${descriptor.label.toLowerCase()} strategy on a parallel example, then solve and check your own homework question.`,
      why: `${shell.name} won't do your homework for you — we model a parallel example so YOU own the solution.`,
      already: bridges.length > 0
        ? bridges.map((b) => `Foundation warm-up: ${b.title}`)
        : [`${descriptor.label} step-by-step problem solving`],
      byEnd: "By the end you'll understand the method, complete your own attempt, and know how to show your proof.",
      skillCode: `HW.${domainKey}`,
      steps,
      nextUp: `Apply ${shell.name}'s steps to your remaining ${descriptor.label.toLowerCase()} questions`,
      homeworkTie: cleanTaskText.slice(0, 240),
    },
  };
}
