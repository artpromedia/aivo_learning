/**
 * constructed-response/v1: the Grade 10 revised project plan
 * (`aivo.executive-function.10.replan-on-constraint`).
 *
 * The objective: "Given a lost source or changed requirement, identify
 * which steps are affected, revise the plan while retaining the agreed goal,
 * and explain a new tradeoff; planning quality, not rapid replanning, is
 * assessed." A selection cannot show any of that. This definition reads
 * the learner's own goal statement, the tasks they name as affected, the
 * schedule they build and the trade-off they write.
 *
 * One definition per project. A project is a short list of tasks (one
 * capital letter each), what each task needs first, the old plan, and the
 * change. The schedule criteria are computed from that data, so every
 * feasible schedule is accepted, not one keyed order:
 *   1. `goal`             the goal in the learner's words names what the
 *                         project is for (read by keywords; any other
 *                         wording is kept for review, never a miss);
 *   2. `affected`         the tasks the change reaches, by letter;
 *   3. `tasks-kept`       every task the goal still needs is in the plan,
 *                         one task per box;
 *   4. `lost-source-unused` (lost-source projects only) no task that needs
 *                         the lost source is in the plan;
 *   5. `dependencies`     every task starts on a day after the tasks it
 *                         needs (a dependency and the task on one day is
 *                         not met);
 *   6. `deadline`         nothing is planned after the deadline;
 *   7. `tradeoff`         a written cost of the new plan.
 *
 * Grading is independent of speed and of how the learner communicates:
 * nothing is timed, letters are read in any case, spacing or separator, and
 * a response typed, dictated or given through AAC is read the same way.
 *
 * WHAT GOES TO REVIEW (never a miss):
 *   - a goal or a trade-off in words the keyword reading does not cover.
 *     Whether such a trade-off is reasonable is an educator's judgement;
 *   - a box that holds something other than a listed task letter (a new
 *     task, a source the list does not have): it may be a valid
 *     alternative plan;
 *   - one task written in two boxes (work split between two people);
 *   - an affected-task answer written in words instead of letters.
 *
 * Server-held: this module contains accepted values. Never import it from
 * `client.ts`. It imports nothing from `constructed-response-scoring.ts`
 * at run time (types only), because the registry there imports this module.
 */
import { CONSTRUCTED_RESPONSE_CONTRACT_VERSION } from "./constructed-response.js";
import type { ConstructedResponseDefinition, CriterionReading, FormReading } from "./constructed-response-scoring.js";
import { normalizeTokens } from "./task-support/rubric.js";

export interface ReplanTask {
  /** One capital letter, as the lesson prints it. */
  id: string;
  /** Learner-facing. */
  label: string;
  /** Tasks that must be finished on an earlier day. A need that is not in the plan is not waited for. */
  needs: readonly string[];
}

export interface ReplanProject {
  formId: string;
  /** Adult-facing name of the definition. */
  title: string;
  /** Learner-facing lines the lesson prints. */
  goal: string;
  change: string;
  tasks: readonly ReplanTask[];
  /** The old plan, day by day. */
  oldPlan: readonly (readonly string[])[];
  /** Days the schedule table offers (one row each). */
  days: number;
  /** The last day work may be planned on. */
  deadlineDay: number;
  /** People on the team: one column each, one task per person per day. */
  people: number;
  /** Tasks the goal still needs after the change. */
  required: readonly string[];
  /** Tasks that need the lost source. Empty when the change is not a lost source. */
  lostSource: readonly string[];
  /** The lost source in learner words (`the school kit`); null when nothing is lost. */
  lostNoun: string | null;
  /** The "affected" question, and its reading. */
  affected: {
    label: string;
    /** What every listed task has in common, in learner words, for the cues. */
    phrase: string;
    /** Letters the answer must hold. */
    required: readonly string[];
    /** Letters the answer may also hold (reached only through another task). */
    allowed: readonly string[];
  };
  /** Keyword reading of the goal: a statement is met when it holds a word of every set. */
  goalWords: readonly (readonly string[])[];
  /** Keyword readings of a trade-off: met when it holds a word of every set of any one reading. */
  tradeoffWords: readonly (readonly (readonly string[])[])[];
  /** For the reviewer: the change, and the schedules the author checked. */
  reviewerSummary: string;
}

/* --------------------------------- Reading -------------------------------- */

type Cell = { status: "blank" } | { status: "task"; id: string } | { status: "several" } | { status: "unlisted" };

const tidy = (text: string): string => text.normalize("NFKC").replace(/[“”"'`’‘]/g, "").trim();

/** One box of the schedule: blank, a listed task letter (`R`, `r`, `Task R`, `R - county data`), several letters, or something else. */
export function readTaskCell(text: string, project: Pick<ReplanProject, "tasks">): Cell {
  const cleaned = tidy(text);
  if (cleaned.length === 0 || /^[-–—.]+$/.test(cleaned)) return { status: "blank" };
  const ids = new Set(project.tasks.map((task) => task.id));
  const letters = listedLetters(cleaned, ids);
  if (letters === null) {
    // `R - download the county measurements`, `Task R county data`: a listed letter, marked as one, then words.
    // A bare word that starts with a letter (`A new photo shoot`) is never read as a task.
    const lead = /^task\s+([A-Za-z])(?![A-Za-z]).*$/is.exec(cleaned) ?? /^([A-Za-z])\s*[-:–—.)]\s*\S.*$/s.exec(cleaned);
    const id = lead?.[1]?.toUpperCase();
    return id && ids.has(id) ? { status: "task", id } : { status: "unlisted" };
  }
  if (letters.length === 0) return { status: "blank" };
  return letters.length === 1 ? { status: "task", id: letters[0]! } : { status: "several" };
}

/** `K, M`, `k and m`, `Task K & Task M`: the listed letters, in order. Null when anything else is written. */
export function listedLetters(text: string, ids: ReadonlySet<string>): string[] | null {
  const tokens = tidy(text)
    .replace(/[,;&/+]+/g, " ")
    .replace(/\b(and|tasks?|then)\b/gi, " ")
    .replace(/\.$/, "")
    .split(/\s+/)
    .filter((token) => token.length > 0);
  const out: string[] = [];
  for (const token of tokens) {
    const letter = token.replace(/[.)]$/, "").toUpperCase();
    if (!/^[A-Z]$/.test(letter) || !ids.has(letter)) return null;
    out.push(letter);
  }
  return out;
}

interface Placement {
  id: string;
  day: number;
}

interface Schedule {
  empty: boolean;
  placements: Placement[];
  several: boolean;
  unlisted: boolean;
  /** A day (1-based) holds a box with something in it after the deadline. */
  lateDays: number[];
}

function readSchedule(project: ReplanProject, reading: FormReading): Schedule {
  const rows = reading.table("schedule");
  const placements: Placement[] = [];
  let several = false;
  let unlisted = false;
  let filled = 0;
  const lateDays = new Set<number>();
  rows.forEach((cells, index) => {
    const day = index + 1;
    for (const text of cells) {
      const cell = readTaskCell(text, project);
      if (cell.status === "blank") continue;
      filled += 1;
      if (day > project.deadlineDay) lateDays.add(day);
      if (cell.status === "task") placements.push({ id: cell.id, day });
      else if (cell.status === "several") several = true;
      else unlisted = true;
    }
  });
  return { empty: filled === 0, placements, several, unlisted, lateDays: [...lateDays].sort((a, b) => a - b) };
}

const dayOf = (schedule: Schedule, id: string): number[] => schedule.placements.filter((p) => p.id === id).map((p) => p.day);

/* -------------------------------- Criteria -------------------------------- */

function readGoal(project: ReplanProject, reading: FormReading): CriterionReading {
  const typed = reading.text("goal");
  if (typed.length === 0) return { outcome: "blank" };
  return holdsEverySet(typed, project.goalWords) ? { outcome: "met" } : { outcome: "outside_rubric" };
}

function readAffected(project: ReplanProject, reading: FormReading): CriterionReading {
  const typed = reading.text("affected");
  if (typed.length === 0) return { outcome: "blank" };
  const letters = listedLetters(typed, new Set(project.tasks.map((task) => task.id)));
  if (letters === null || letters.length === 0) return { outcome: "outside_rubric", detail: "unreadable" };
  const named = new Set(letters);
  const may = new Set([...project.affected.required, ...project.affected.allowed]);
  if ([...named].some((id) => !may.has(id))) return { outcome: "not_met", detail: "unaffected_listed" };
  if (project.affected.required.some((id) => !named.has(id))) return { outcome: "not_met", detail: "affected_missing" };
  return { outcome: "met" };
}

function readTasksKept(project: ReplanProject, reading: FormReading): CriterionReading {
  const schedule = readSchedule(project, reading);
  if (schedule.empty) return { outcome: "blank" };
  if (schedule.several) return { outcome: "not_met", detail: "one_task_per_box" };
  const missing = project.required.filter((id) => dayOf(schedule, id).length === 0);
  // An unlisted box may be the missing task written another way: a person reads it.
  if (missing.length > 0) return schedule.unlisted ? { outcome: "outside_rubric", detail: "unlisted_task" } : { outcome: "not_met", detail: "task_missing" };
  if (project.tasks.some((task) => dayOf(schedule, task.id).length > 1)) return { outcome: "outside_rubric", detail: "task_split" };
  return schedule.unlisted ? { outcome: "outside_rubric", detail: "unlisted_task" } : { outcome: "met" };
}

function readLostSourceUnused(project: ReplanProject, reading: FormReading): CriterionReading {
  const schedule = readSchedule(project, reading);
  if (schedule.empty) return { outcome: "blank" };
  return project.lostSource.some((id) => dayOf(schedule, id).length > 0) ? { outcome: "not_met" } : { outcome: "met" };
}

function readDependencies(project: ReplanProject, reading: FormReading): CriterionReading {
  const schedule = readSchedule(project, reading);
  if (schedule.empty) return { outcome: "blank" };
  const needs = new Map(project.tasks.map((task) => [task.id, task.needs]));
  const ordered = [...schedule.placements].sort((a, b) => a.day - b.day);
  for (const placement of ordered) {
    for (const need of needs.get(placement.id) ?? []) {
      const at = dayOf(schedule, need);
      if (at.length > 0 && Math.max(...at) >= placement.day) return { outcome: "not_met", detail: `day_${placement.day}` };
    }
  }
  // A box the reader could not read may hold a task with needs of its own.
  return schedule.unlisted ? { outcome: "outside_rubric", detail: "unlisted_task" } : { outcome: "met" };
}

function readDeadline(project: ReplanProject, reading: FormReading): CriterionReading {
  const schedule = readSchedule(project, reading);
  if (schedule.empty) return { outcome: "blank" };
  return schedule.lateDays.length > 0 ? { outcome: "not_met" } : { outcome: "met" };
}

const NO_COST = /^(nothing|none|no|nope|n\/a|na|it is (the same|fine|ok|okay)|there is no (trade-?off|cost|downside|problem)|no (trade-?off|cost|downside|problem)|(it|this|the plan) (gives up|loses|costs) nothing|nothing is (lost|given up))\.?$/;

function readTradeoff(project: ReplanProject, reading: FormReading): CriterionReading {
  const typed = reading.text("tradeoff");
  if (typed.length === 0) return { outcome: "blank" };
  if (project.tradeoffWords.some((sets) => holdsEverySet(typed, sets))) return { outcome: "met" };
  if (NO_COST.test(normalizeTokens(typed, "en").join(" "))) return { outcome: "not_met" };
  // Any other trade-off may be a sound one: whether it is reasonable is a person's call.
  return { outcome: "outside_rubric" };
}

/** Does the text hold at least one word of every set? Words are compared after the rubric normaliser (case, punctuation, contractions). */
function holdsEverySet(text: string, sets: readonly (readonly string[])[]): boolean {
  const tokens = normalizeTokens(text, "en");
  const joined = ` ${tokens.join(" ")} `;
  return sets.every((set) => set.some((word) => joined.includes(` ${normalizeTokens(word, "en").join(" ")} `)));
}

/* ------------------------------- Definition ------------------------------- */

export const REPLAN_SCHEDULE_ROW_LABEL = (day: number): string => `Day ${day}`;

/** The definition for one project. Every project has the same fields; criterion 4 is present only when a source is lost. */
export function replanDefinition(project: ReplanProject, version = 1): ConstructedResponseDefinition {
  const people = Array.from({ length: project.people }, (_, i) => `Person ${i + 1}`);
  const lost = project.lostSource.length > 0;
  const plan = (rows: readonly (readonly string[])[]) => rows.map((tasks, i) => `Day ${i + 1}: ${tasks.join(", ") || "-"}`).join("; ");
  return {
    contractVersion: CONSTRUCTED_RESPONSE_CONTRACT_VERSION,
    formId: project.formId,
    version,
    title: project.title,
    fields: [
      { id: "goal", kind: "text", label: "What is the project's goal? Write it in your own words." },
      { id: "affected", kind: "text", label: project.affected.label },
      {
        id: "schedule",
        kind: "table",
        label: "Write your new plan. Put one task letter in a box. Each person does one task a day, and a task starts only on a day after the tasks it needs are finished.",
        rows: project.days,
        cols: project.people,
        columns: people,
        rowLabels: Array.from({ length: project.days }, (_, i) => REPLAN_SCHEDULE_ROW_LABEL(i + 1)),
      },
      { id: "tradeoff", kind: "text", label: "What does your new plan give up, and why is it still worth doing?" },
    ],
    criteria: [
      {
        id: "goal",
        statement: `States the original goal. Read by keywords: met when the statement holds a word from each set ${project.goalWords.map((set) => `(${set.join(" | ")})`).join(" and ")}. Any other wording is kept for review, never a miss. Goal as printed: ${project.goal}`,
        check: { kind: "custom", fieldIds: ["goal"], evaluate: (reading) => readGoal(project, reading) },
        cue: "Read the goal again and write what the project is for.",
      },
      {
        id: "affected",
        statement: `Names the tasks the change reaches, by letter. Must name ${project.affected.required.join(", ")}; may also name ${project.affected.allowed.join(", ") || "nothing else"}. Naming any other task is not met (it treats unaffected work as affected). Letters in any case and with any separator; an answer in words is kept for review.`,
        check: { kind: "custom", fieldIds: ["affected"], evaluate: (reading) => readAffected(project, reading) },
        cue: `Look again at which tasks ${project.affected.phrase}.`,
        cues: {
          affected_missing: `Look at the old plan again. A task that ${project.affected.phrase} is not in your list yet.`,
          unaffected_listed: `One task in your list is not one that ${project.affected.phrase}. Check each letter against the old plan.`,
        },
      },
      {
        id: "tasks-kept",
        statement: `Keeps the goal: every task the goal still needs (${project.required.join(", ")}) is in the plan, one task per box. A box with several letters is not met. A box holding anything other than a listed letter, or one task in two boxes, is kept for review: it may be a valid alternative.`,
        check: { kind: "custom", fieldIds: ["schedule"], evaluate: (reading) => readTasksKept(project, reading) },
        cue: "Your plan leaves out a task the goal still needs. Check the task list again.",
        cues: {
          task_missing: "Your plan leaves out a task the goal still needs. Check the task list again.",
          one_task_per_box: "A box holds more than one task. Each box holds one letter: one person does one task in one day.",
        },
      },
      ...(lost
        ? [
            {
              id: "lost-source-unused",
              statement: `No task that needs the lost source (${project.lostSource.join(", ")}) is in the plan.`,
              check: { kind: "custom" as const, fieldIds: ["schedule"], evaluate: (reading: FormReading) => readLostSourceUnused(project, reading) },
              cue: `Your plan still has a task that needs ${project.lostNoun}. Plan around it.`,
            },
          ]
        : []),
      {
        id: "dependencies",
        statement: `Every planned task starts on a day after every task it needs (${project.tasks.filter((t) => t.needs.length > 0).map((t) => `${t.id} after ${t.needs.join(" and ")}`).join("; ")}). A need that is not in the plan is not waited for. Any order that respects these is accepted.`,
        check: { kind: "custom", fieldIds: ["schedule"], evaluate: (reading) => readDependencies(project, reading) },
        cue: "Check the order of your plan: a task starts on a day after the tasks it needs.",
        cues: Object.fromEntries(
          Array.from({ length: project.days }, (_, i) => [`day_${i + 1}`, `Look at Day ${i + 1}. Is every task it needs finished on an earlier day?`]),
        ),
      },
      {
        id: "deadline",
        statement: `Nothing is planned after Day ${project.deadlineDay}.`,
        check: { kind: "custom", fieldIds: ["schedule"], evaluate: (reading) => readDeadline(project, reading) },
        cue: "Part of your plan comes after the deadline. Check the last day you used.",
      },
      {
        id: "tradeoff",
        statement: `Writes a cost of the new plan. Read by keywords: met when the answer holds a word from each set of one reading: ${project.tradeoffWords.map((sets) => sets.map((set) => `(${set.join(" | ")})`).join(" and ")).join("; or ")}. "Nothing", "no trade-off" and the like are not met. Any other trade-off is kept for review: whether it is reasonable is an educator's judgement.`,
        check: { kind: "custom", fieldIds: ["tradeoff"], evaluate: (reading) => readTradeoff(project, reading) },
        cue: "Every change costs something. Write what your new plan gives up, and why it is still worth it.",
      },
    ],
    review: {
      route: "adult_review",
      reviewerNote: `Read (1) a trade-off or a goal in other words: is it a real cost of this plan, and is the goal the one printed; (2) a box with a task the list does not have, or one task in two boxes: check it against the needs and the deadline, and whether the goal is still met; (3) an affected-task answer in words. Planning quality is assessed, not speed or the way the learner answered. Old plan: ${plan(project.oldPlan)}. ${project.reviewerSummary}`,
    },
  };
}

/* -------------------------------- Projects -------------------------------- */

/** Words that mark a cost. Spellings without an apostrophe (`dont`, `cant`) count: dictated and AAC text often has none. */
const LOSS = ["without", "no", "not", "dont", "doesnt", "wont", "cant", "lack", "lacks", "lose", "losing", "lost", "miss", "missing", "skip", "skipping", "less", "fewer", "only", "older", "old", "outdated", "rely", "relying", "depend", "depending", "cannot", "gives up", "give up", "giving up"];

/** Independent check: one source of evidence is lost. */
export const RIVER_BRIEFING: ReplanProject = {
  formId: "compass.replan-schedule",
  title: "Grade 10 planning: revise a project plan after losing one source (river safety briefing)",
  goal: "Goal: give the town council a short briefing on whether the river is safe for the summer swim program, backed by river measurements and by a local expert.",
  change: "Change: the school's water-testing kit is out on loan all week, so the team cannot use it.",
  tasks: [
    { id: "Q", label: "Agree the question the briefing answers", needs: [] },
    { id: "K", label: "Test river samples with the school kit", needs: ["Q"] },
    { id: "R", label: "Download the county's river measurements", needs: ["Q"] },
    { id: "I", label: "Interview the park ranger", needs: ["Q"] },
    { id: "M", label: "Make the evidence chart from the measurements", needs: ["K", "R"] },
    { id: "B", label: "Build the briefing slides", needs: ["M", "I"] },
    { id: "P", label: "Practise the briefing", needs: ["B"] },
  ],
  oldPlan: [["Q"], ["K", "R"], ["M", "I"], ["B"], ["P"]],
  days: 6,
  deadlineDay: 5,
  people: 2,
  required: ["Q", "R", "I", "M", "B", "P"],
  lostSource: ["K"],
  lostNoun: "the school kit",
  affected: { label: "Which tasks used the school kit, or used results from it? Write their letters.", phrase: "used the school kit or its results", required: ["K", "M"], allowed: ["B", "P"] },
  goalWords: [["river", "water", "swim", "swimming", "swimmers"], ["safe", "safety", "unsafe", "council", "briefing", "brief", "presentation", "present"]],
  tradeoffWords: [
    [["own", "first-hand", "firsthand", "fresh", "sample", "samples", "measure", "measurements", "test", "tests", "testing", "readings", "kit", "lab"], LOSS],
    [["county", "records", "downloaded", "online"], ["older", "old", "outdated", "different", "not ours", "someone else", "only", "rely", "relying", "less", "trust"]],
  ],
  reviewerSummary: "Change: task K (the kit) cannot happen. Checked feasible: Day 1 Q; Day 2 R, I; Day 3 M; Day 4 B; Day 5 P. Also Day 1 Q; Day 2 R; Day 3 M, I; Day 4 B; Day 5 P. Infeasible: any plan with K; I on the same day as B.",
};

/** Transfer: a different constraint. The deadline moves one day earlier, and one task no longer fits. */
export const FOOD_DRIVE_VIDEO: ReplanProject = {
  formId: "compass.replan-schedule.transfer",
  title: "Grade 10 planning transfer: revise a project plan after the deadline moves earlier (food drive video)",
  goal: "Goal: make a short video that asks students to bring cans to the school food drive.",
  change: "Change: the video must now be shown at the end of Day 4, one day earlier than planned.",
  tasks: [
    { id: "G", label: "Agree the message of the video", needs: [] },
    { id: "S", label: "Write the script", needs: ["G"] },
    { id: "B", label: "Film the background shots", needs: ["G"] },
    { id: "F", label: "Film the interviews", needs: ["S"] },
    { id: "M", label: "Make the music", needs: ["G"] },
    { id: "E", label: "Edit the video", needs: ["F", "B", "M"] },
    { id: "T", label: "Show it to a test group and fix it", needs: ["E"] },
  ],
  oldPlan: [["G"], ["S", "B"], ["F", "M"], ["E"], ["T"]],
  days: 5,
  deadlineDay: 4,
  people: 2,
  required: ["G", "S", "B", "F", "E"],
  lostSource: [],
  lostNoun: null,
  affected: { label: "In the old plan, which tasks come after the new deadline? Write their letters.", phrase: "come after the new deadline in the old plan", required: ["T"], allowed: [] },
  goalWords: [["video", "film", "clip"], ["food", "drive", "can", "cans", "donate", "donations", "donating", "bring", "pantry"]],
  tradeoffWords: [[["test", "tested", "testing", "group", "feedback", "fix", "fixes", "fixing", "check", "checked", "checking", "audience", "viewers"], LOSS]],
  reviewerSummary: "Change: the chain G, S, F, E needs four days, so T no longer fits; M may stay or go. Checked feasible: Day 1 G; Day 2 S, B; Day 3 F, M; Day 4 E. Also Day 1 G; Day 2 S, M; Day 3 F, B; Day 4 E. Infeasible: anything on Day 5; T on Day 4 with E.",
};

/** Reserve recheck: the same family as the independent check, a new project. */
export const CLUB_YEARBOOK: ReplanProject = {
  formId: "compass.replan-schedule.recheck",
  title: "Grade 10 planning recheck: revise a project plan after losing one source (robotics club yearbook pages)",
  goal: "Goal: publish two yearbook pages about the robotics club, with photos and a quote from a member.",
  change: "Change: the club camera's memory card is lost, and the photos on it are gone.",
  tasks: [
    { id: "Q", label: "Agree what the pages show", needs: [] },
    { id: "C", label: "Choose photos from the memory card", needs: ["Q"] },
    { id: "A", label: "Choose photos from the club's online album", needs: ["Q"] },
    { id: "W", label: "Interview a member for the quote", needs: ["Q"] },
    { id: "L", label: "Lay out the pages with the photos", needs: ["C", "A"] },
    { id: "X", label: "Write the captions", needs: ["L", "W"] },
    { id: "F", label: "Final check with the editor", needs: ["X"] },
  ],
  oldPlan: [["Q"], ["C", "A"], ["L", "W"], ["X"], ["F"]],
  days: 6,
  deadlineDay: 5,
  people: 2,
  required: ["Q", "A", "W", "L", "X", "F"],
  lostSource: ["C"],
  lostNoun: "the memory card",
  affected: { label: "Which tasks used the memory card, or used results from it? Write their letters.", phrase: "used the memory card or its results", required: ["C", "L"], allowed: ["X", "F"] },
  goalWords: [["yearbook", "pages", "page", "spread"], ["club", "robotics", "photos", "pictures", "quote", "member"]],
  tradeoffWords: [
    [["photos", "pictures", "card", "candid", "shots", "own", "new"], LOSS],
    [["album", "online"], ["older", "old", "fewer", "less", "not", "only", "rely", "relying", "different"]],
  ],
  reviewerSummary: "Change: task C (the memory card) cannot happen. Checked feasible: Day 1 Q; Day 2 A, W; Day 3 L; Day 4 X; Day 5 F. Also Day 1 Q; Day 2 A; Day 3 L, W; Day 4 X; Day 5 F.",
};

/** Reserve delayed form: the same family, a third project. */
export const GARDEN_BOARD: ReplanProject = {
  formId: "compass.replan-schedule.delayed",
  title: "Grade 10 planning delayed check: revise a project plan after losing one source (community garden board)",
  goal: "Goal: put up a board at the community garden that shows which plants grow best there, using growing records and a gardener's advice.",
  change: "Change: the garden's notebook of planting records got soaked and cannot be read.",
  tasks: [
    { id: "Q", label: "Agree what the board must show", needs: [] },
    { id: "N", label: "Copy results from the garden notebook", needs: ["Q"] },
    { id: "G", label: "Look up the seed company's growing guide", needs: ["Q"] },
    { id: "V", label: "Ask a gardener for advice", needs: ["Q"] },
    { id: "T", label: "Make the table of best plants", needs: ["N", "G"] },
    { id: "D", label: "Design the board", needs: ["T", "V"] },
    { id: "H", label: "Hang the board and check it", needs: ["D"] },
  ],
  oldPlan: [["Q"], ["N", "G"], ["T", "V"], ["D"], ["H"]],
  days: 6,
  deadlineDay: 5,
  people: 2,
  required: ["Q", "G", "V", "T", "D", "H"],
  lostSource: ["N"],
  lostNoun: "the garden notebook",
  affected: { label: "Which tasks used the garden notebook, or used results from it? Write their letters.", phrase: "used the garden notebook or its results", required: ["N", "T"], allowed: ["D", "H"] },
  goalWords: [["board", "sign", "garden"], ["plants", "plant", "grow", "grows", "best", "advice", "gardener"]],
  tradeoffWords: [
    [["notebook", "records", "own", "local", "garden's"], LOSS],
    [["guide", "company", "online"], ["general", "not", "older", "different", "less", "only", "rely", "relying"]],
  ],
  reviewerSummary: "Change: task N (the notebook) cannot happen. Checked feasible: Day 1 Q; Day 2 G, V; Day 3 T; Day 4 D; Day 5 H. Also Day 1 Q; Day 2 G; Day 3 T, V; Day 4 D; Day 5 H.",
};

/** The lines a lesson step prints for a project: goal, change, the tasks two to a line, the old plan and the rule. Learner-facing. */
export function replanStimulus(project: ReplanProject): string[] {
  const task = (t: ReplanTask) => `${t.id}: ${t.label} (needs ${t.needs.length === 0 ? "nothing" : t.needs.join(" and ")}).`;
  const pairs: string[] = [];
  for (let i = 0; i < project.tasks.length; i += 2) pairs.push(project.tasks.slice(i, i + 2).map(task).join(" "));
  const old = `Old plan: ${project.oldPlan.map((tasks, i) => `Day ${i + 1} ${tasks.join(" and ")}`).join("; ")}.`;
  const rule = `Each task takes one person one day. There are ${project.people} people. Everything must be finished by the end of Day ${project.deadlineDay}.`;
  return [project.goal, project.change, ...pairs, old, rule];
}

export const COMPASS_REPLAN_SCHEDULE = replanDefinition(RIVER_BRIEFING);
export const COMPASS_REPLAN_SCHEDULE_TRANSFER = replanDefinition(FOOD_DRIVE_VIDEO);
export const COMPASS_REPLAN_SCHEDULE_RECHECK = replanDefinition(CLUB_YEARBOOK);
export const COMPASS_REPLAN_SCHEDULE_DELAYED = replanDefinition(GARDEN_BOARD);

/** Every version of the revised-plan form a lesson may serve. */
export const REPLAN_DEFINITIONS: readonly ConstructedResponseDefinition[] = [
  COMPASS_REPLAN_SCHEDULE,
  COMPASS_REPLAN_SCHEDULE_TRANSFER,
  COMPASS_REPLAN_SCHEDULE_RECHECK,
  COMPASS_REPLAN_SCHEDULE_DELAYED,
];

/** The project a registered planning form is about, for the lesson step that prints it. */
export const REPLAN_PROJECTS: Readonly<Record<string, ReplanProject>> = Object.fromEntries(
  [RIVER_BRIEFING, FOOD_DRIVE_VIDEO, CLUB_YEARBOOK, GARDEN_BOARD].map((project) => [project.formId, project]),
);
