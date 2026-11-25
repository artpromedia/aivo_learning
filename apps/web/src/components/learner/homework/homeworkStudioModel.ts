/**
 * Shared 16-Domain / 14-Tutor Homework Teaching Studio Model (Web + Mobile).
 *
 * Pure, platform-agnostic contract driving:
 *  - 16 canonical homework intake domains across all 14 AIVO tutors (HWI-04, MHW-01)
 *  - 3-Phase Tutor-Led Homework Studio (HWI-01, HWF-01, MHW-08):
 *      1. "model"   — Teach This Idea (parallel worked example + domain studio organizer;
 *                     NEVER computes or reveals the learner's own homework answer)
 *      2. "guided"  — Try Together (strategy checkpoints + hint ladder + contextual coaching)
 *      3. "attempt" — My Attempt & Check (domain-appropriate learner draft + server tutor review)
 */
import type { TutorKey } from "@aivo/billing-entitlements";
import type { HomeworkExampleCardReleasePayload } from "@aivo/ui-state-contracts";
import type { HomeworkProblem, HomeworkStudioPhase } from "@/lib/contracts/types";

export type HomeworkStudioDomainKey =
  | "math"
  | "reading"
  | "writing"
  | "science"
  | "history"
  | "geography"
  | "coding"
  | "engineering"
  | "art"
  | "music"
  | "speech"
  | "world_languages"
  | "sel"
  | "pe_health"
  | "life_skills"
  | "executive_function";

export interface HomeworkParallelModelCard {
  badge: string;
  parallelPrompt: string;
  steps: string[];
  integrityNote: string;
  disclosureVerified?: boolean;
  skillTags?: string[];
}

export interface HomeworkStudioDomainSpec {
  domainKey: HomeworkStudioDomainKey;
  subjectCode: string;
  label: string;
  shortLabel: string;
  tutorSlug: TutorKey;
  webIcon:
    | "numbers"
    | "book"
    | "pencil"
    | "microscope"
    | "clock"
    | "compass"
    | "zap"
    | "wrench"
    | "palette"
    | "music"
    | "microphone"
    | "language"
    | "heart"
    | "dumbbell"
    | "lifeBuoy"
    | "target";
  mobileIcon: string;
  studioTitle: string;
  representationTitle: string;
  representationPrompt: string;
  representationSteps: string[];
  guidedPrompts: string[];
  workNotesLabel: string;
  workNotesPlaceholder: string;
  coachPrompts: Array<{ label: string; message: string }>;
  parallelModel: HomeworkParallelModelCard;
}

export const HOMEWORK_STUDIO_PHASES: ReadonlyArray<{
  id: HomeworkStudioPhase;
  stepNumber: number;
  label: string;
  shortLabel: string;
}> = [
  { id: "model", stepNumber: 1, label: "1. Teach This Idea", shortLabel: "Teach" },
  { id: "guided", stepNumber: 2, label: "2. Try Together", shortLabel: "Guided" },
  { id: "attempt", stepNumber: 3, label: "3. My Attempt & Check", shortLabel: "Attempt" },
];

export const HOMEWORK_DOMAIN_CATALOG: ReadonlyArray<HomeworkStudioDomainSpec> = [
  {
    domainKey: "math",
    subjectCode: "MATH",
    label: "Math",
    shortLabel: "Math",
    tutorSlug: "nova",
    webIcon: "numbers",
    mobileIcon: "stages",
    studioTitle: "Math Visual & Step Studio",
    representationTitle: "Visual Model & Step Planner",
    representationPrompt: "Break the problem into known quantities, target unknown, and operation strategy.",
    representationSteps: ["What quantities are given?", "Which operation or relationship connects them?", "Estimate before computing to check reasonableness."],
    guidedPrompts: ["Name the first step in your own words.", "Write an intermediate setup or visual bar before simplifying."],
    workNotesLabel: "Show your math setup or steps",
    workNotesPlaceholder: "Write your setup, equation, or step-by-step reasoning here…",
    coachPrompts: [
      { label: "Help me start Step 1", message: "Can you help me figure out the first step without giving me the answer?" },
      { label: "Explain with a visual model", message: "Can you show me a parallel visual model for this kind of math problem?" },
    ],
    parallelModel: {
      badge: "Parallel Math Example (Practice Numbers)",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "Identify the units or denominators so both parts speak the same unit.",
        "Rewrite equivalent parts, perform the operation, and check if your result makes sense.",
      ],
      integrityNote: "This model uses practice numbers so your own homework answer stays yours.",
    },
  },
  {
    domainKey: "reading",
    subjectCode: "READING",
    label: "Reading",
    shortLabel: "Reading",
    tutorSlug: "sage",
    webIcon: "book",
    mobileIcon: "resources",
    studioTitle: "Close-Reading & Evidence Studio",
    representationTitle: "Passage Evidence Lens",
    representationPrompt: "Spot the key clue words in the question and match them to text details.",
    representationSteps: ["What is the question asking (main idea, detail, inference, vocabulary)?", "Which phrase or detail in the text gives a clue?", "Say what that detail shows in your own words."],
    guidedPrompts: ["Point to one clue word or sentence from the reading.", "Connect that clue back to what the question asks."],
    workNotesLabel: "Clue words & text evidence",
    workNotesPlaceholder: "Jot the detail or quote from the passage that supports your thinking…",
    coachPrompts: [
      { label: "What is this question asking?", message: "Can you help me break down what this reading question is asking me to find?" },
      { label: "How do I pick strong evidence?", message: "How can I check whether a detail from the passage really supports my answer?" },
    ],
    parallelModel: {
      badge: "Parallel Reading Example",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "Underline the action or clue words in the passage.",
        "Combine what the text says with what makes sense to explain why.",
      ],
      integrityNote: "Use this evidence-finding pattern on your own passage.",
    },
  },
  {
    domainKey: "writing",
    subjectCode: "WRITING",
    label: "Writing & Grammar",
    shortLabel: "Writing",
    tutorSlug: "sage",
    webIcon: "pencil",
    mobileIcon: "edit",
    studioTitle: "Claim, Evidence & Revision Studio",
    representationTitle: "Claim · Detail · Revision Frame",
    representationPrompt: "Plan your main point, supporting detail, and clear sentence structure before drafting.",
    representationSteps: ["My main idea / claim", "Supporting reason or example", "Check clarity, transitions, and punctuation"],
    guidedPrompts: ["Draft a starter idea in your own voice.", "Check whether each sentence connects clearly to the prompt."],
    workNotesLabel: "Outline / rough plan",
    workNotesPlaceholder: "Plan your main point and supporting details before polishing your response…",
    coachPrompts: [
      { label: "Help me organize my ideas", message: "Can you help me organize my ideas for this writing prompt without writing it for me?" },
      { label: "Give revision questions", message: "What revision questions should I ask about my draft to make it clearer?" },
    ],
    parallelModel: {
      badge: "Parallel Writing Frame",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "Open with a direct response to the prompt in your own words.",
        "Support it with specific details and read it aloud to test flow.",
      ],
      integrityNote: "You author every sentence — your tutor coaches structure and revision.",
    },
  },
  {
    domainKey: "science",
    subjectCode: "SCIENCE",
    label: "Science",
    shortLabel: "Science",
    tutorSlug: "spark",
    webIcon: "microscope",
    mobileIcon: "brain",
    studioTitle: "Phenomenon, Variables & CER Studio",
    representationTitle: "Cause · Mechanism · Evidence Organizer",
    representationPrompt: "Identify what changes, what is observed, and the scientific principle linking them.",
    representationSteps: ["What system, variable, or process is changing?", "What observation or data is given?", "Which science concept explains the cause-and-effect link?"],
    guidedPrompts: ["State your claim about what happens.", "Back it up with evidence from the prompt or diagram."],
    workNotesLabel: "Observations, variables & reasoning",
    workNotesPlaceholder: "List variables, observations, or cause-and-effect notes…",
    coachPrompts: [
      { label: "Unpack the science concept", message: "Can you explain the science concept behind this question using a parallel example?" },
      { label: "Check my CER reasoning", message: "Can you check if my claim connects clearly to scientific evidence?" },
    ],
    parallelModel: {
      badge: "Parallel Science CER Model",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "Name the observable change (what happened).",
        "Connect the data to the underlying scientific mechanism (why it happened).",
      ],
      integrityNote: "Apply Claim → Evidence → Reasoning to your own science question.",
    },
  },
  {
    domainKey: "history",
    subjectCode: "HISTORY",
    label: "History & Civics",
    shortLabel: "History",
    tutorSlug: "chrono",
    webIcon: "clock",
    mobileIcon: "calendar",
    studioTitle: "Source, Timeline & Perspective Studio",
    representationTitle: "Context · Source · Consequence Lens",
    representationPrompt: "Anchor when/where the event happened, whose perspective is shown, and cause → effect.",
    representationSteps: ["Time period / historical context", "Key actors or primary-source clues", "Cause and historical impact"],
    guidedPrompts: ["Identify one historical clue or cause in the prompt.", "Explain what changed as a result."],
    workNotesLabel: "Timeline & source notes",
    workNotesPlaceholder: "Note key dates, perspectives, causes, or effects…",
    coachPrompts: [
      { label: "Explain the historical context", message: "Can you give me background context for this historical topic without answering the question?" },
      { label: "Help connect cause and effect", message: "What questions help me connect cause and effect here?" },
    ],
    parallelModel: {
      badge: "Parallel Historical Analysis",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "Place the event or source in time and identify its purpose.",
        "Link specific evidence from the source to broader historical cause and effect.",
      ],
      integrityNote: "Use sourcing and cause-effect reasoning on your assignment.",
    },
  },
  {
    domainKey: "geography",
    subjectCode: "GEOGRAPHY",
    label: "Geography & Cultures",
    shortLabel: "Geography",
    tutorSlug: "atlas",
    webIcon: "compass",
    mobileIcon: "globe",
    studioTitle: "Map, Place & Human-Environment Studio",
    representationTitle: "Spatial & Region Analyzer",
    representationPrompt: "Look at location, landforms/climate, and how people interact with the environment.",
    representationSteps: ["Where is this place or region located?", "What physical or map features stand out?", "How do landforms, climate, or trade shape daily life?"],
    guidedPrompts: ["Spot the scale, legend, or region clues in the prompt.", "Connect physical geography to human activity."],
    workNotesLabel: "Map & region notes",
    workNotesPlaceholder: "Record map clues, direction/scale details, or region features…",
    coachPrompts: [
      { label: "Help read map/region clues", message: "How do I read the geographic clues in this question without getting the final answer?" },
      { label: "Connect climate & people", message: "How do physical features influence human settlement in a parallel region?" },
    ],
    parallelModel: {
      badge: "Parallel Geography Model",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "Observe physical features (water, elevation, latitude, resources).",
        "Explain how those features affect movement, settlement, or culture.",
      ],
      integrityNote: "Trace physical-to-human connections on your own geography task.",
    },
  },
  {
    domainKey: "coding",
    subjectCode: "CODING",
    label: "Coding & CS",
    shortLabel: "Coding",
    tutorSlug: "pixel",
    webIcon: "zap",
    mobileIcon: "code",
    studioTitle: "Algorithm & Dry-Run Trace Studio",
    representationTitle: "Input → Step Trace → Output Table",
    representationPrompt: "Trace variables line-by-line on a tiny sample input before writing or fixing logic.",
    representationSteps: ["What are the inputs and expected output?", "Trace how variables change on each step or loop", "Check edge cases (0, empty list, boundary)"],
    guidedPrompts: ["Dry-run one small test case by hand.", "Describe what condition or step controls the result."],
    workNotesLabel: "Pseudocode / variable trace",
    workNotesPlaceholder: "Trace variable values step-by-step or sketch pseudocode…",
    coachPrompts: [
      { label: "Walk through a dry-run trace", message: "Can you show me how to trace a parallel loop or condition step by step?" },
      { label: "Help me spot the bug pattern", message: "What question should I ask to find where my logic diverges?" },
    ],
    parallelModel: {
      badge: "Parallel Dry-Run Trace (Safe Static Walk)",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "Write starting variable values before the loop or branch.",
        "Update one line at a time on a tiny input — no code execution needed.",
      ],
      integrityNote: "Static dry-run tracing builds debugging skill while keeping your solution yours.",
    },
  },
  {
    domainKey: "engineering",
    subjectCode: "ENGINEERING",
    label: "Engineering & STEM",
    shortLabel: "Engineering",
    tutorSlug: "forge",
    webIcon: "wrench",
    mobileIcon: "settings",
    studioTitle: "Design Constraints & Tradeoff Studio",
    representationTitle: "Criteria · Constraints · Iteration Matrix",
    representationPrompt: "Separate what the design must achieve (criteria) from its limits (time, materials, cost).",
    representationSteps: ["Goal / success criteria", "Limits & constraints (materials, force, cost)", "Test & improve tradeoff"],
    guidedPrompts: ["Name the top constraint your design must satisfy.", "Explain one tradeoff between two design choices."],
    workNotesLabel: "Criteria, constraints & design notes",
    workNotesPlaceholder: "List design criteria, constraints, and how you would test your idea…",
    coachPrompts: [
      { label: "Separate criteria vs constraints", message: "Can you help me distinguish the criteria and constraints in this STEM problem?" },
      { label: "Evaluate a design tradeoff", message: "What questions help compare two engineering designs fairly?" },
    ],
    parallelModel: {
      badge: "Parallel Engineering Tradeoff Model",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "List measurable success criteria and hard constraints.",
        "Justify how your structure or mechanism meets both.",
      ],
      integrityNote: "Use criteria-and-constraint reasoning on your own STEM challenge.",
    },
  },
  {
    domainKey: "art",
    subjectCode: "ART",
    label: "Art & Design",
    shortLabel: "Art",
    tutorSlug: "muse",
    webIcon: "palette",
    mobileIcon: "sparkles",
    studioTitle: "Visual Elements & Critique Studio",
    representationTitle: "Observe · Elements · Mood Organizer",
    representationPrompt: "Notice line, color, value, space, and texture before interpreting meaning or planning your piece.",
    representationSteps: ["What visual elements stand out first?", "How are contrast, balance, or space arranged?", "What mood or idea does that choice communicate?"],
    guidedPrompts: ["Name two visual elements you notice or plan to use.", "Connect those elements to the viewer's focus or mood."],
    workNotesLabel: "Visual observations & sketch plan",
    workNotesPlaceholder: "Describe color, composition, contrast, or your creative plan…",
    coachPrompts: [
      { label: "Spot art elements", message: "What art elements (line, color, balance, contrast) should I look for in this prompt?" },
      { label: "Connect form to mood", message: "How can I explain how visual choices create mood in my own words?" },
    ],
    parallelModel: {
      badge: "Parallel Art Critique Lens",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "Describe concrete visual elements (color, line, shape, space).",
        "Explain how their arrangement guides attention or feeling.",
      ],
      integrityNote: "Your artistic eye and personal interpretation lead the response.",
    },
  },
  {
    domainKey: "music",
    subjectCode: "MUSIC",
    label: "Music",
    shortLabel: "Music",
    tutorSlug: "cadence",
    webIcon: "music",
    mobileIcon: "volume",
    studioTitle: "Rhythm, Pitch & Listening Studio",
    representationTitle: "Beat · Pattern · Expression Strip",
    representationPrompt: "Count steady beats, spot repeating rhythmic or melodic patterns, and check dynamics/tempo.",
    representationSteps: ["Meter / steady beat count", "Pitch, interval, or rhythm pattern", "Tempo & dynamics clues"],
    guidedPrompts: ["Count or clap the beat subdivisions first.", "Check how the pattern repeats or changes."],
    workNotesLabel: "Beat count & music theory notes",
    workNotesPlaceholder: "Write beat counts (1 + 2 +), note names, or listening observations…",
    coachPrompts: [
      { label: "Help count the rhythm/meter", message: "Can you explain how to count this kind of meter or note value on a parallel measure?" },
      { label: "Explain the music term", message: "What does the musical term in my question mean in simple words?" },
    ],
    parallelModel: {
      badge: "Parallel Rhythm & Theory Model",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "Check the time signature or key signature first.",
        "Add beat values or scale steps systematically.",
      ],
      integrityNote: "Count and verify your own measure or listening prompt step by step.",
    },
  },
  {
    domainKey: "speech",
    subjectCode: "SPEECH",
    label: "Speech & Communication",
    shortLabel: "Speech",
    tutorSlug: "echo",
    webIcon: "microphone",
    mobileIcon: "chat",
    studioTitle: "Communication & Rehearsal Cue Studio",
    representationTitle: "Pace · Key Message · Audience Cue Card",
    representationPrompt: "Plan your opening hook, clear key point, calm pacing, and supportive self-cue.",
    representationSteps: ["Who is my listener and what is my main point?", "Chunk sentences with natural pause marks ( / )", "Pick one clear example or transition"],
    guidedPrompts: ["Mark where you want to pause and breathe.", "Practice or write your message in clear, comfortable phrases."],
    workNotesLabel: "Speaking cue card / practice notes",
    workNotesPlaceholder: "Write your talking points with / pause markers…",
    coachPrompts: [
      { label: "Build a speaking cue card", message: "Can you help me turn my idea into 3 calm speaking bullet points?" },
      { label: "Practice clear phrasing", message: "How can I make this explanation clearer for my audience?" },
    ],
    parallelModel: {
      badge: "Parallel Speaking Cue Card",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "Keep each phrase short and mark natural breathing pauses.",
        "Use text or spoken rehearsal — no pronunciation score is ever fabricated.",
      ],
      integrityNote: "Rehearse at your own pace using speech, typing, or AAC choices.",
    },
  },
  {
    domainKey: "world_languages",
    subjectCode: "WORLD_LANGUAGES",
    label: "World Languages",
    shortLabel: "Languages",
    tutorSlug: "lingua",
    webIcon: "language",
    mobileIcon: "globe",
    studioTitle: "Meaning, Pattern & Phrase Builder Studio",
    representationTitle: "Subject · Verb Pattern · Context Frame",
    representationPrompt: "Spot cognates and context clues first, then match subject + verb ending + vocabulary.",
    representationSteps: ["Known words & cognates", "Who is doing the action & when (tense/person)?", "Word order & agreement check"],
    guidedPrompts: ["Translate or identify the words you already recognize.", "Match the verb form to the subject."],
    workNotesLabel: "Vocab clues & phrase builder",
    workNotesPlaceholder: "List known words, subject pronoun, and verb pattern…",
    coachPrompts: [
      { label: "Break down vocab & grammar", message: "Can you help me spot the vocabulary and verb pattern without translating the whole answer for me?" },
      { label: "Show a parallel phrase", message: "Can you show a parallel sentence using the same grammar rule?" },
    ],
    parallelModel: {
      badge: "Parallel Language Pattern",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "Use context and cognates to unlock meaning before guessing.",
        "Align subject, verb ending, and gender/number agreement.",
      ],
      integrityNote: "Build your own sentence using the pattern — never a blind full translation.",
    },
  },
  {
    domainKey: "sel",
    subjectCode: "SEL",
    label: "Feelings & SEL",
    shortLabel: "SEL",
    tutorSlug: "harmony",
    webIcon: "heart",
    mobileIcon: "heart",
    studioTitle: "Perspective, Feelings & Choices Studio",
    representationTitle: "Feelings · Perspective · Helpful Action",
    representationPrompt: "Notice how each person might feel, what matters to them, and compare respectful options.",
    representationSteps: ["What feelings or signals show up?", "How might the other person see the situation?", "Which choice keeps everyone safe and respected?"],
    guidedPrompts: ["Name one feeling and why it makes sense.", "Compare two choices and what happens next for each."],
    workNotesLabel: "Reflection & choice notes",
    workNotesPlaceholder: "Write what each person might feel and a helpful next step…",
    coachPrompts: [
      { label: "Explore both perspectives", message: "Can you help me think through how each person in this scenario might feel?" },
      { label: "Compare two choices", message: "What could happen next for two different ways of responding?" },
    ],
    parallelModel: {
      badge: "Parallel Reflection Walkthrough",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "Pause and name emotions without judgment.",
        "Choose a response that is respectful, clear, and constructive.",
      ],
      integrityNote: "Educational reflection coaching only — your own voice and values lead.",
    },
  },
  {
    domainKey: "pe_health",
    subjectCode: "PE_HEALTH",
    label: "PE & Health",
    shortLabel: "PE & Health",
    tutorSlug: "vigor",
    webIcon: "dumbbell",
    mobileIcon: "activity",
    studioTitle: "Wellness, Safety & Habit Plan Studio",
    representationTitle: "Body Cue · Safe Form · Healthy Habit",
    representationPrompt: "Connect the health or movement concept to safety, energy, hydration, or recovery.",
    representationSteps: ["What body system, skill, or habit is involved?", "What keeps movement safe and comfortable?", "How does this habit support energy or recovery?"],
    guidedPrompts: ["Identify the key safety or wellness cue.", "Connect the habit to how the body responds."],
    workNotesLabel: "Health & movement notes",
    workNotesPlaceholder: "Jot safety cues, body systems, or healthy routine steps…",
    coachPrompts: [
      { label: "Explain the wellness concept", message: "Can you explain the health or movement concept in this question in plain language?" },
      { label: "Check safety cues", message: "What safety or recovery factors matter most for this kind of activity?" },
    ],
    parallelModel: {
      badge: "Parallel Wellness & Movement Model",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "Check safety, space, and body signals first.",
        "Explain how the habit supports strength, focus, or recovery.",
      ],
      integrityNote: "Educational PE & health learning support — listen to your body and trusted adults.",
    },
  },
  {
    domainKey: "life_skills",
    subjectCode: "LIFE_SKILLS",
    label: "Life Skills",
    shortLabel: "Life Skills",
    tutorSlug: "compass",
    webIcon: "lifeBuoy",
    mobileIcon: "check",
    studioTitle: "Practical Step-by-Step Routine Studio",
    representationTitle: "Before · During · Check-Off Planner",
    representationPrompt: "Sequence real-world tasks into calm, concrete preparation, action, and safety checks.",
    representationSteps: ["What supplies or info do I need before starting?", "What happens first, next, and last?", "How do I check that I finished safely and completely?"],
    guidedPrompts: ["Put the first two actions in practical order.", "Check for any safety, budget, or time detail in the prompt."],
    workNotesLabel: "Step-by-step routine checklist",
    workNotesPlaceholder: "List Step 1, Step 2, Step 3 in practical order…",
    coachPrompts: [
      { label: "Help put steps in order", message: "Can you help me think about what needs to happen first in this real-world task?" },
      { label: "What safety/detail check matters?", message: "What practical detail should I double-check before finishing?" },
    ],
    parallelModel: {
      badge: "Parallel Everyday Task Sequence",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "Gather what you need before starting Step 1.",
        "Walk through each step in order and finish with a quick check.",
      ],
      integrityNote: "Build a clear, practical plan tailored to your assignment.",
    },
  },
  {
    domainKey: "executive_function",
    subjectCode: "EXECUTIVE_FUNCTION",
    label: "Study & Planning (EF)",
    shortLabel: "Planning",
    tutorSlug: "compass",
    webIcon: "target",
    mobileIcon: "flag",
    studioTitle: "Task Breakdown & Focus Sprint Studio",
    representationTitle: "Goal · Micro-Chunks · Done Criteria",
    representationPrompt: "Turn a big or overwhelming assignment into tiny 5-minute steps with a clear starting move.",
    representationSteps: ["What does 'done' look like for this assignment?", "What is the tiniest 2-minute starter step?", "What order and time check will keep me unstuck?"],
    guidedPrompts: ["Pick just ONE micro-step to do first.", "Name how you'll know this question or task is ready."],
    workNotesLabel: "Micro-step plan & checklist",
    workNotesPlaceholder: "Step 1 (2 min): …  Step 2: …  Done check: …",
    coachPrompts: [
      { label: "Break this into 3 tiny steps", message: "Can you help me break this task into 3 small, manageable steps?" },
      { label: "Help me get unstuck", message: "What is the easiest 2-minute starter move I can do right now?" },
    ],
    parallelModel: {
      badge: "Parallel Task-Chunking Plan",
      parallelPrompt: "Practice this skill with a different example and details from the assigned problem.",
      steps: [
        "Define what finished looks like in one short sentence.",
        "Shrink Step 1 until it feels easy to start right now.",
      ],
      integrityNote: "Chunking lowers overwhelm while keeping all the thinking yours.",
    },
  },
];

export const HOMEWORK_EXAMPLE_CARDS_REGISTRY = "homework-example-cards/3";

export interface HomeworkExampleCardAuthorization {
  fallbackText: string | null;
  exampleText: string | null;
  guidedAllowed: boolean;
  suggestedRepliesAllowed: boolean;
}

export function authorizeHomeworkExampleCard(
  payload: HomeworkExampleCardReleasePayload | undefined,
  itemNumber: number | string,
  domainKey: string | null,
): HomeworkExampleCardAuthorization {
  if (!payload) return { fallbackText: null, exampleText: null, guidedAllowed: false, suggestedRepliesAllowed: false };
  if (payload.registry !== HOMEWORK_EXAMPLE_CARDS_REGISTRY) {
    return { fallbackText: payload.fallback.text, exampleText: null, guidedAllowed: false, suggestedRepliesAllowed: false };
  }
  if (!domainKey) return { fallbackText: null, exampleText: null, guidedAllowed: false, suggestedRepliesAllowed: false };
  const item = payload.items[String(itemNumber)];
  if (!item) return { fallbackText: null, exampleText: null, guidedAllowed: false, suggestedRepliesAllowed: false };
  return {
    fallbackText: null,
    exampleText: item.examples.find((example) => example.exampleId === domainKey)?.text ?? null,
    guidedAllowed: item.guided.includes(domainKey),
    suggestedRepliesAllowed: item.suggestedReplies.includes(domainKey),
  };
}

const DOMAIN_BY_KEY = new Map<HomeworkStudioDomainKey, HomeworkStudioDomainSpec>(
  HOMEWORK_DOMAIN_CATALOG.map((d) => [d.domainKey, d]),
);

const ALIAS_TO_DOMAIN: Record<string, HomeworkStudioDomainKey> = {
  MATH: "math",
  MATHEMATICS: "math",
  ALGEBRA: "math",
  GEOMETRY: "math",
  ELA: "reading",
  READING: "reading",
  LITERATURE: "reading",
  PHONICS: "reading",
  WRITING: "writing",
  GRAMMAR: "writing",
  ESSAY: "writing",
  COMPOSITION: "writing",
  SCIENCE: "science",
  BIOLOGY: "science",
  CHEMISTRY: "science",
  PHYSICS: "science",
  EARTH_SCIENCE: "science",
  HISTORY: "history",
  SOCIAL_STUDIES: "history",
  SOCIALSTUDIES: "history",
  "SOCIAL-STUDIES": "history",
  CIVICS: "history",
  GEOGRAPHY: "geography",
  WORLD_CULTURES: "geography",
  CODING: "coding",
  COMPUTER_SCIENCE: "coding",
  COMPUTERSCIENCE: "coding",
  PROGRAMMING: "coding",
  CS: "coding",
  ENGINEERING: "engineering",
  STEM: "engineering",
  ROBOTICS: "engineering",
  ART: "art",
  VISUAL_ARTS: "art",
  CREATIVE: "art",
  DESIGN: "art",
  MUSIC: "music",
  BAND: "music",
  CHOIR: "music",
  SPEECH: "speech",
  SPEECH_LANGUAGE: "speech",
  COMMUNICATION: "speech",
  WORLD_LANGUAGES: "world_languages",
  WORLDLANGUAGES: "world_languages",
  "WORLD-LANGUAGES": "world_languages",
  LANGUAGES: "world_languages",
  FOREIGN_LANGUAGE: "world_languages",
  SPANISH: "world_languages",
  FRENCH: "world_languages",
  GERMAN: "world_languages",
  MANDARIN: "world_languages",
  SEL: "sel",
  SOCIAL: "sel",
  SOCIAL_EMOTIONAL: "sel",
  FEELINGS: "sel",
  PE_HEALTH: "pe_health",
  PE: "pe_health",
  HEALTH: "pe_health",
  PHYSICAL_EDUCATION: "pe_health",
  "PHYSICAL-EDUCATION": "pe_health",
  WELLNESS: "pe_health",
  LIFE_SKILLS: "life_skills",
  LIFESKILLS: "life_skills",
  LIFE: "life_skills",
  DAILY_LIVING: "life_skills",
  EXECUTIVE_FUNCTION: "executive_function",
  EXECUTIVEFUNCTION: "executive_function",
  "EXECUTIVE-FUNCTION": "executive_function",
  STUDY_SKILLS: "executive_function",
  PLANNING: "executive_function",
};

const TUTOR_TO_DEFAULT_DOMAIN: Record<TutorKey, HomeworkStudioDomainKey> = {
  nova: "math",
  sage: "reading",
  spark: "science",
  chrono: "history",
  atlas: "geography",
  pixel: "coding",
  forge: "engineering",
  muse: "art",
  cadence: "music",
  echo: "speech",
  lingua: "world_languages",
  harmony: "sel",
  vigor: "pe_health",
  compass: "executive_function",
};

export const DETECTED_SUBJECT_TO_TUTOR_ALL: Record<string, TutorKey> = Object.fromEntries(
  Object.entries(ALIAS_TO_DOMAIN).map(([alias, domainKey]) => [
    alias,
    DOMAIN_BY_KEY.get(domainKey)!.tutorSlug,
  ]),
);

function normalizeSubjectToken(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.trim().toUpperCase().replace(/[\s\-/]+/g, "_");
}

/**
 * Resolve the canonical 16-domain Homework Teaching Studio spec from any
 * combination of assignment subject, OCR detectedSubject, tutorSlug, or prompt text.
 */
type HomeworkStudioDomainArgs = {
  subject?: string | null;
  detectedSubject?: string | null;
  tutorSlug?: string | null;
  problemText?: string | null;
};

export function resolveHomeworkStudioDomainStrict(
  args: HomeworkStudioDomainArgs,
): HomeworkStudioDomainSpec | null {
  const candidates = [args.detectedSubject, args.subject];
  for (const raw of candidates) {
    const token = normalizeSubjectToken(raw);
    if (!token) continue;
    const direct = ALIAS_TO_DOMAIN[token];
    if (direct) {
      // Disambiguate generic ELA into writing when the prompt asks for composition/grammar.
      if (
        token === "ELA" &&
        /\b(write|writing|essay|grammar|thesis|draft|revise|compose)\b/i.test(
          `${args.subject ?? ""} ${args.problemText ?? ""}`,
        )
      ) {
        return DOMAIN_BY_KEY.get("writing")!;
      }
      return DOMAIN_BY_KEY.get(direct)!;
    }
  }
  if (args.tutorSlug && args.tutorSlug in TUTOR_TO_DEFAULT_DOMAIN) {
    const slug = args.tutorSlug as TutorKey;
    if (
      slug === "sage" &&
      /\b(write|writing|essay|grammar|thesis|draft|revise|compose)\b/i.test(args.problemText ?? "")
    ) {
      return DOMAIN_BY_KEY.get("writing")!;
    }
    if (
      slug === "compass" &&
      /\b(cook|recipe|budget|laundry|grocery|bus|chore|hygiene|kitchen|money|errand)\b/i.test(args.problemText ?? "")
    ) {
      return DOMAIN_BY_KEY.get("life_skills")!;
    }
    return DOMAIN_BY_KEY.get(TUTOR_TO_DEFAULT_DOMAIN[slug])!;
  }
  return null;
}

export function resolveHomeworkStudioDomain(
  args: HomeworkStudioDomainArgs,
): HomeworkStudioDomainSpec {
  return resolveHomeworkStudioDomainStrict(args) ?? DOMAIN_BY_KEY.get("math")!;
}

const HOMEWORK_MODEL_NEUTRAL_CUE = "Which part can you start?";
const NON_CONTENT_WORDS = new Set([
  "about", "after", "again", "also", "before", "could", "every", "first",
  "from", "have", "into", "might", "other", "should", "their", "there",
  "these", "those", "through", "under", "until", "which", "while", "would",
]);

function modelTextTokens(value: string): Set<string> {
  return new Set(value.toLocaleLowerCase().match(/[\p{L}\p{N}]+(?:\/[\p{L}\p{N}]+)?/gu) ?? []);
}

function sharesProblemContent(card: HomeworkParallelModelCard, problemText: string): boolean {
  const cardText = [card.badge, card.parallelPrompt, card.integrityNote, ...card.steps].join(" ");
  const problemTokens = modelTextTokens(problemText);
  const cardTokens = modelTextTokens(cardText);
  const numberPattern = /\d+(?:\s*\/\s*\d+)?/g;
  const problemNumbers = [...problemText.matchAll(numberPattern)].map((match) => match[0].replace(/\s/g, ""));
  const cardNumbers = [...cardText.matchAll(numberPattern)].map((match) => match[0].replace(/\s/g, ""));
  if (problemNumbers.some((token) => cardNumbers.includes(token))) return true;
  return [...problemTokens].some((token) =>
    token.length >= 5 && !NON_CONTENT_WORDS.has(token) && cardTokens.has(token),
  );
}

export function selectHomeworkModelCard(args: {
  domain: HomeworkStudioDomainSpec | null;
  problemText: string;
}): { kind: "neutral"; cue: string } | { kind: "example"; card: HomeworkParallelModelCard } {
  const card = args.domain?.parallelModel;
  const problemTokens = modelTextTokens(args.problemText);
  const relevantSkill = card?.skillTags?.some((tag) => {
    const skillTokens = modelTextTokens(tag);
    return skillTokens.size > 0 && [...skillTokens].every((token) => problemTokens.has(token));
  });
  if (card?.disclosureVerified === true && relevantSkill && !sharesProblemContent(card, args.problemText)) {
    return { kind: "example", card };
  }
  return { kind: "neutral", cue: HOMEWORK_MODEL_NEUTRAL_CUE };
}

export function extractOriginalVsAdaptedProblem(
  problem: HomeworkProblem | undefined,
  rawFallback?: HomeworkProblem | undefined,
): {
  displayAdapted: string;
  originalText: string | null;
  hasDistinctOriginal: boolean;
  visualSupports: string[];
  accommodationNotes: string | null;
} {
  if (!problem) {
    return {
      displayAdapted: "",
      originalText: null,
      hasDistinctOriginal: false,
      visualSupports: [],
      accommodationNotes: null,
    };
  }
  if (typeof problem === "string") {
    return {
      displayAdapted: problem,
      originalText: null,
      hasDistinctOriginal: false,
      visualSupports: [],
      accommodationNotes: null,
    };
  }
  const adapted = (problem.adapted || problem.problem_text || problem.original || problem.text || "").trim();
  const rawOriginal = (
    problem.original ||
    problem.problem_text ||
    (rawFallback && typeof rawFallback === "object"
      ? rawFallback.problem_text || rawFallback.original || rawFallback.text
      : typeof rawFallback === "string"
        ? rawFallback
        : "") ||
    ""
  ).trim();
  const hasDistinctOriginal = Boolean(rawOriginal && adapted && rawOriginal !== adapted);
  const visualSupports = [
    ...(Array.isArray(problem.visual_supports) ? problem.visual_supports.filter((v) => typeof v === "string" && v.trim()) : []),
    ...(Array.isArray(rawFallback?.visual_supports)
      ? rawFallback.visual_supports.filter((v) => typeof v === "string" && v.trim())
      : []),
    ...(problem.diagram_description ? [`Diagram: ${problem.diagram_description}`] : []),
  ];
  const dedupedVisuals = [...new Set(visualSupports)];
  const accommodationNotes = problem.accommodation_notes?.trim() || null;
  return {
    displayAdapted: adapted,
    originalText: rawOriginal || null,
    hasDistinctOriginal,
    visualSupports: dedupedVisuals,
    accommodationNotes,
  };
}

/**
 * Normalize unmetered recognition payloads across tutor-svc GET /recognition
 * (`normalizedQuestions`), POST /correction (`recognition.questions`), and
 * test fixtures (`questions` / `recognition.questions`) into a single canonical
 * array of `HomeworkRecognizedQuestion`.
 */
export function normalizeRecognitionQuestions(payload: unknown): import("@/lib/contracts/types").HomeworkRecognizedQuestion[] {
  if (!payload || typeof payload !== "object") return [];
  const obj = payload as Record<string, unknown>;
  const nestedRec = obj.recognition && typeof obj.recognition === "object" ? (obj.recognition as Record<string, unknown>) : null;
  const confirmation = obj.confirmation && typeof obj.confirmation === "object"
    ? (obj.confirmation as Record<string, unknown>)
    : null;
  const confirmationItems = Array.isArray(confirmation?.items) ? confirmation.items : null;
  const rawList = Array.isArray(obj.normalizedQuestions)
    ? obj.normalizedQuestions
    : confirmationItems
      ? confirmationItems
      : Array.isArray(nestedRec?.questions)
      ? (nestedRec.questions as unknown[])
      : Array.isArray(obj.questions)
        ? obj.questions
        : [];
  const out: import("@/lib/contracts/types").HomeworkRecognizedQuestion[] = [];
  rawList.forEach((entry, idx) => {
    if (typeof entry === "string") {
      const clean = entry.trim();
      if (!clean) return;
      out.push({
        index: idx,
        number: idx + 1,
        questionNumber: idx + 1,
        text: clean,
        promptText: clean,
        choices: [],
        visualSupports: [],
        confidence: null,
        needsConfirmation: false,
        corrected: false,
        editedByLearner: false,
      });
      return;
    }
    if (!entry || typeof entry !== "object") return;
    const q = entry as Record<string, unknown>;
    const qIdx = typeof q.questionIndex === "number" ? q.questionIndex : typeof q.index === "number" ? q.index : idx;
    const question = q.question && typeof q.question === "object"
      ? q.question as Record<string, unknown>
      : null;
    const qNum =
      typeof q.number === "number"
        ? q.number
        : typeof q.questionNumber === "number"
          ? q.questionNumber
          : typeof q.problem_number === "number"
            ? q.problem_number
            : typeof q.itemNumber === "string" && Number.isFinite(Number(q.itemNumber))
              ? Number(q.itemNumber)
              : qIdx + 1;
    const textValue = q.promptText ?? q.text ?? question?.text ?? q.problem_text ?? q.adapted ?? q.original ?? "";
    const text = typeof textValue === "string" ? textValue : String(textValue);
    if (!text && !confirmationItems) return;
    const rawChoices = Array.isArray(q.choices)
      ? q.choices
      : Array.isArray(question?.choices)
        ? question.choices
      : Array.isArray(q.extracted_choices)
        ? q.extracted_choices
        : [];
    const choices = rawChoices.map((c) => String(c));
    const rawVisuals = Array.isArray(q.visualSupports)
      ? q.visualSupports
      : Array.isArray(question?.visualSupports)
        ? question.visualSupports
      : Array.isArray(q.visual_supports)
        ? q.visual_supports
        : [];
    const visualSupports = rawVisuals.map((v) => String(v));
    const corrected = Boolean(q.corrected ?? q.editedByLearner ?? q.reason === "corrected_since_confirmation");
    out.push({
      index: qIdx,
      number: qNum,
      questionNumber: qNum,
      ...(typeof q.itemNumber === "string" ? { itemNumber: q.itemNumber } : {}),
      ...(typeof q.questionId === "string" ? { questionId: q.questionId } : {}),
      ...(typeof q.questionRevision === "number" ? { questionRevision: q.questionRevision } : {}),
      text,
      promptText: text,
      choices,
      visualSupports,
      confidence: typeof q.confidence === "number" ? q.confidence : null,
      needsConfirmation: Boolean(q.needsConfirmation ?? q.needs_confirmation),
      corrected,
      ...(typeof q.status === "string" ? { status: q.status as import("@/lib/contracts/types").HomeworkRecognitionStatus } : {}),
      ...(typeof q.reason === "string" || q.reason === null
        ? { reason: q.reason as import("@/lib/contracts/types").HomeworkRecognitionReason | null }
        : {}),
      ...(typeof q.coachingBlocked === "boolean" ? { coachingBlocked: q.coachingBlocked } : {}),
      ...(q.uncertainSpansAvailable === false ? { uncertainSpansAvailable: false as const } : {}),
      editedByLearner: corrected,
    });
  });
  return out;
}
