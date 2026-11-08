/**
 * Executive Function, grades 6-8 — Fall 2026 (K12-5, Compass).
 *
 * Closes the Compass grades 6-8 executive-function seed gap: before this
 * pack the band resolved only `life-skills-6-plus-fall-2026`, so the 42
 * reviewed grade 6-8 executive-function skills in `k12w2-executive-function-k-8`
 * had assessment items but no teaching at all. This pack teaches four of
 * them through complete loops (instruction → guided → independent →
 * formative check → reteach → transfer → summative), one from each of
 * three grades and four sub-domains, inside one through-line: the Harbor
 * Middle School Maker Fair, a fictional multi-week club project.
 *
 *   1. aivo.executive-function.6.map-weekly-milestones (planning) — put a
 *      multi-week project on a project map: one output and one resource per
 *      week, and a checkpoint placed where a delay would first show;
 *   2. aivo.executive-function.6.chunk-the-directions (working memory) —
 *      turn a six-step spoken direction into two or three labeled chunks
 *      that keep every action, then work from the record;
 *   3. aivo.executive-function.7.rank-with-grid (planning) — place tasks on
 *      an urgency/importance grid from dates and consequences and pick a
 *      first action that respects real dependencies, not the loudest ask;
 *   4. aivo.executive-function.8.self-assess-with-evidence (self-monitoring)
 *      — assign a rubric level only when a specific feature of the work
 *      supports it, and name the criterion that cannot be judged yet.
 *
 * Executive-function evidence here is about useful decisions on mock
 * projects: no activity scores speed, stillness, neatness, mood or
 * compliance, and every constructed response accepts more than one
 * well-reasoned answer. Timers and dates are information, never a race.
 *
 * Levels: STANDARD and SUPPORTED get the full project cards (SUPPORTED
 * with one decision at a time and the reference boards kept in view);
 * LOW_VERBAL answers by selection or one word; NON_VERBAL answers every
 * item by tap, drag, eye gaze or AAC; PRE_SYMBOLIC variants are facilitator
 * scripts with real, age-respectful materials (a wall week strip, a
 * clipboard with large task cards, a floor grid of two tape lines, an
 * actual display board) where the observable choice is recorded before any
 * modeling and a pass is always available.
 *
 * Provenance: AI-authored on the reviewed grade 6-8 skills; the seal below
 * is self-asserted and the curriculum owner's approval of the PR is the
 * review of record (same posture as the K12-4 waves).
 */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

const milestones = "aivo.executive-function.6.map-weekly-milestones";
const chunks = "aivo.executive-function.6.chunk-the-directions";
const grid = "aivo.executive-function.7.rank-with-grid";
const selfAssess = "aivo.executive-function.8.self-assess-with-evidence";
const date = "2026-11-08T00:00:00Z";
const participation =
  "This is a practice project. Take the time you need; you can pause, pass, or ask for a different way to respond.";

function board(id: string, title: string, columns: readonly string[], rows: readonly string[], alt: string): Asset {
  const width = 460;
  const left = 92;
  const colWidth = (width - left - 8) / columns.length;
  const rowHeight = 30;
  const top = 46;
  const header = columns
    .map((c, i) => `<text x="${left + i * colWidth + colWidth / 2}" y="${top - 10}" font-size="11" font-weight="bold" text-anchor="middle">${c}</text>`)
    .join("");
  const cells = rows
    .map((r, ri) => {
      const y = top + ri * rowHeight;
      const label = `<text x="8" y="${y + 19}" font-size="11" font-weight="bold">${r}</text>`;
      const boxes = columns
        .map((_, ci) => `<rect x="${left + ci * colWidth + 2}" y="${y}" width="${colWidth - 4}" height="${rowHeight - 4}" rx="4" fill="#eef4f1" stroke="#365846"/>`)
        .join("");
      return label + boxes;
    })
    .join("");
  const height = top + rows.length * rowHeight + 8;
  return {
    id,
    kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#fff"/><g font-family="sans-serif" fill="#17322a"><text x="${width / 2}" y="18" font-size="14" font-weight="bold" text-anchor="middle">${title}</text>${header}${cells}</g></svg>`,
    alt,
  };
}

const PRIORITY_GRID_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 300"><rect width="360" height="300" fill="#fff"/><g font-family="sans-serif" fill="#17322a"><text x="180" y="18" font-size="14" font-weight="bold" text-anchor="middle">Urgency and importance grid</text><text x="200" y="38" font-size="11" text-anchor="middle">Urgent (soon)</text><text x="200" y="292" font-size="11" text-anchor="middle">Not urgent (later)</text><text x="14" y="160" font-size="11" transform="rotate(-90 14 160)" text-anchor="middle">Important (matters)</text><text x="348" y="160" font-size="11" transform="rotate(90 348 160)" text-anchor="middle">Less important</text><rect x="40" y="46" width="160" height="116" fill="#fde7d9" stroke="#8a3b12" stroke-width="2"/><text x="120" y="68" font-size="11" font-weight="bold" text-anchor="middle">1 Do first</text><text x="120" y="84" font-size="9" text-anchor="middle">due soon AND matters</text><rect x="200" y="46" width="120" height="116" fill="#e6eef9" stroke="#1f3a68" stroke-width="2"/><text x="260" y="68" font-size="11" font-weight="bold" text-anchor="middle">2 Schedule</text><text x="260" y="84" font-size="9" text-anchor="middle">matters, not yet due</text><rect x="40" y="162" width="160" height="116" fill="#eef4f1" stroke="#365846" stroke-width="2"/><text x="120" y="184" font-size="11" font-weight="bold" text-anchor="middle">3 Quick or delegate</text><text x="120" y="200" font-size="9" text-anchor="middle">soon, low stakes</text><rect x="200" y="162" width="120" height="116" fill="#f4f4f4" stroke="#777" stroke-width="2"/><text x="260" y="184" font-size="11" font-weight="bold" text-anchor="middle">4 Later or drop</text><text x="260" y="200" font-size="9" text-anchor="middle">not soon, low stakes</text></g></svg>`;

const RUBRIC_EVIDENCE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 190"><rect width="460" height="190" fill="#fff"/><g font-family="sans-serif" fill="#17322a" font-size="10"><text x="230" y="18" font-size="14" font-weight="bold" text-anchor="middle">Display board rubric with an evidence column</text><rect x="8" y="30" width="444" height="22" fill="#dde6e1"/><text x="14" y="45" font-weight="bold">Criterion</text><text x="150" y="45" font-weight="bold">Level 1</text><text x="230" y="45" font-weight="bold">Level 2</text><text x="310" y="45" font-weight="bold">Level 3</text><text x="392" y="45" font-weight="bold">Evidence</text><rect x="8" y="52" width="444" height="44" fill="#fff" stroke="#365846"/><text x="14" y="70">Clear question</text><text x="150" y="70">missing</text><text x="230" y="70">present, vague</text><text x="310" y="70">one testable Q</text><text x="392" y="70">point to it</text><rect x="8" y="96" width="444" height="44" fill="#eef4f1" stroke="#365846"/><text x="14" y="114">Data shown</text><text x="150" y="114">none</text><text x="230" y="114">table only</text><text x="310" y="114">table + labeled graph</text><text x="392" y="114">point to it</text><rect x="8" y="140" width="444" height="44" fill="#fff" stroke="#365846"/><text x="14" y="158">Result explained</text><text x="150" y="158">no claim</text><text x="230" y="158">claim, no data link</text><text x="310" y="158">claim tied to data</text><text x="392" y="158">point to it</text></g></svg>`;

const WEEK_CALENDAR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 170"><rect width="460" height="170" fill="#fff"/><g font-family="sans-serif" fill="#17322a" font-size="10"><text x="230" y="18" font-size="14" font-weight="bold" text-anchor="middle">Three weeks before the Maker Fair</text><g font-weight="bold"><text x="60" y="38" text-anchor="middle">Mon</text><text x="140" y="38" text-anchor="middle">Tue</text><text x="220" y="38" text-anchor="middle">Wed</text><text x="300" y="38" text-anchor="middle">Thu</text><text x="380" y="38" text-anchor="middle">Fri</text></g><text x="12" y="62">Wk 1</text><rect x="28" y="46" width="64" height="26" fill="#eef4f1" stroke="#365846"/><rect x="108" y="46" width="64" height="26" fill="#eef4f1" stroke="#365846"/><rect x="188" y="46" width="64" height="26" fill="#f1d9d9" stroke="#8a3b12"/><text x="220" y="63" text-anchor="middle" font-size="8">dentist</text><rect x="268" y="46" width="64" height="26" fill="#eef4f1" stroke="#365846"/><rect x="348" y="46" width="64" height="26" fill="#eef4f1" stroke="#365846"/><text x="12" y="102">Wk 2</text><rect x="28" y="86" width="64" height="26" fill="#eef4f1" stroke="#365846"/><rect x="108" y="86" width="64" height="26" fill="#f1d9d9" stroke="#8a3b12"/><text x="140" y="103" text-anchor="middle" font-size="8">away game</text><rect x="188" y="86" width="64" height="26" fill="#f1d9d9" stroke="#8a3b12"/><text x="220" y="103" text-anchor="middle" font-size="8">away game</text><rect x="268" y="86" width="64" height="26" fill="#eef4f1" stroke="#365846"/><rect x="348" y="86" width="64" height="26" fill="#eef4f1" stroke="#365846"/><text x="12" y="142">Wk 3</text><rect x="28" y="126" width="64" height="26" fill="#eef4f1" stroke="#365846"/><rect x="108" y="126" width="64" height="26" fill="#eef4f1" stroke="#365846"/><rect x="188" y="126" width="64" height="26" fill="#eef4f1" stroke="#365846"/><rect x="268" y="126" width="64" height="26" fill="#eef4f1" stroke="#365846"/><rect x="348" y="126" width="64" height="26" fill="#fde7d9" stroke="#8a3b12" stroke-width="2"/><text x="380" y="143" text-anchor="middle" font-size="8" font-weight="bold">FAIR</text></g></svg>`;

const assets: Asset[] = [
  board(
    "project-map",
    "Four-week project map",
    ["Week 1", "Week 2", "Week 3", "Week 4"],
    ["Output", "Resource", "Checkpoint"],
    "Four-week project map: columns Week 1 to Week 4; rows for the output due that week, the resource needed, and a checkpoint space.",
  ),
  board(
    "chunk-organizer",
    "Direction chunks",
    ["Chunk A", "Chunk B", "Chunk C"],
    ["Label", "Actions"],
    "Direction-chunk organizer with three chunk columns and rows for a chunk label and the actions it holds.",
  ),
  { id: "priority-grid", kind: "inline_svg", src: PRIORITY_GRID_SVG, alt: "Two-by-two urgency and importance grid: 1 Do first (due soon and matters), 2 Schedule (matters, not yet due), 3 Quick or delegate (soon, low stakes), 4 Later or drop (not soon, low stakes)." },
  { id: "rubric-evidence", kind: "inline_svg", src: RUBRIC_EVIDENCE_SVG, alt: "A three-criterion display-board rubric (clear question, data shown, result explained) with three levels each and an evidence column that says 'point to it'." },
  { id: "week-calendar", kind: "inline_svg", src: WEEK_CALENDAR_SVG, alt: "Three-week calendar before the Maker Fair with blocked days marked: a dentist appointment in Week 1, two away-game days in Week 2, and the fair on the Friday of Week 3." },
];

const contextBySkill: Record<string, string> = {
  [milestones]: "maker-fair-marble-run",
  [chunks]: "maker-fair-video-directions",
  [grid]: "maker-fair-week-tasks",
  [selfAssess]: "maker-fair-display-board",
};

type AccessCues = [supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string];

function promptFor(situation: string, task: string): string {
  return `${participation}\n\n${situation}\n\n${task}`;
}

function withAccess(activity: Activity, situation: string, cues: AccessCues): Activity {
  const [supported, lowVerbal, nonVerbal, preSymbolic] = cues;
  const selectionMode = activity.type === "drag_drop" || activity.type === "match" ? "manipulation" : "selection";
  return {
    ...activity,
    tags: activity.tags ?? [`context:${contextBySkill[activity.skillId]}`],
    prompt: promptFor(situation, activity.prompt),
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: {
          prompt: promptFor(situation, supported),
          responseMode: selectionMode,
          supports: ["keep the project card and the board in view", "read one part at a time on request"],
        },
        LOW_VERBAL: {
          prompt: promptFor(situation, lowVerbal),
          responseMode: selectionMode,
          supports: ["one short cue at a time", "a tap or a single word is a complete answer"],
        },
        NON_VERBAL: {
          prompt: promptFor(situation, nonVerbal),
          responseMode: selectionMode,
          supports: ["fixed positions for every choice", "honor the learner's agreed point, gaze, switch or AAC selection"],
        },
        PRE_SYMBOLIC: {
          prompt: promptFor(situation, `Facilitator: ${preSymbolic}`),
          responseMode: selectionMode,
          supports: ["real, stable, age-respectful materials laid out before reading", "record the learner's selection or pass before modeling anything"],
        },
      },
    },
  };
}

function choices(labels: readonly string[], correctIndex: number): Activity["choices"] {
  return labels.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === correctIndex }));
}

type RubricRow = [id: string, description: string, emerging: string, developing: string, secure: string];

function rubric(...rows: RubricRow[]): Rubric {
  return {
    criteria: rows.map(([id, description, emerging, developing, secure]) => ({
      id,
      description,
      levels: [
        { score: 0, label: "Emerging", descriptor: emerging },
        { score: 1, label: "Developing", descriptor: developing },
        { score: 2, label: "Secure", descriptor: secure },
      ],
    })),
  };
}

interface Draft {
  id: string;
  title: string;
  skillId: string;
  phase: "independent_practice" | "transfer" | "summative";
  assetRefs: string[];
  situation: string;
  task: string;
  supported: string;
  evidence: string;
  rubric: Rubric;
}

/** A drawn or written plan at STANDARD / SUPPORTED: the generative form of the skill. */
function drawn(item: Draft): Activity {
  return {
    id: item.id,
    title: item.title,
    skillId: item.skillId,
    type: "draw",
    phase: item.phase,
    difficulty: item.phase === "transfer" ? "stretch" : "core",
    tags: [item.phase === "transfer" ? "context:home-practice-log" : `context:${contextBySkill[item.skillId]}`],
    assetRefs: item.assetRefs,
    prompt: promptFor(item.situation, item.task),
    evidenceClaim: { demand: item.phase === "transfer" ? "transfer" : "independent_generation", note: item.evidence },
    rubric: item.rubric,
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED"],
      variants: {
        SUPPORTED: {
          prompt: promptFor(item.situation, item.supported),
          responseMode: "drawing",
          supports: ["keep the project card in view", "fill the organizer one space at a time"],
        },
      },
    },
  };
}

const draft: Omit<ContentPack, "review"> = {
  id: "executive-function-6-8-fall-2026",
  title: "Executive Function · Grades 6-8 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "executive_function",
  gradeBand: "6",
  skillGraphRefs: ["k12w2-executive-function-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: date,
  defaultAdaptations: { maxOnScreenChoices: 4, extraThinkingTimeMs: 8000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: {
    STANDARD: {
      description:
        "Use the Maker Fair project cards, the project map, the chunk organizer, the priority grid and the rubric board to choose, draft or revise a plan and to cite evidence for a judgment. Drafts can be marks, arrows and short labels; constructed responses are scored on the reasoning shown, and more than one justified answer is accepted.",
      supports: ["every board stays visible beside its item", "untimed selection, drawing or typed reasoning"],
      responseModes: ["selection", "manipulation", "drawing", "verbal"],
    },
    SUPPORTED: {
      description:
        "Read the same project one part at a time with one decision per screen; the first item of each new task type is worked aloud, and the project map, grid and rubric stay on screen as reference cards.",
      supports: ["worked first item for each new task type", "one decision per screen with the reference board pinned"],
      responseModes: ["selection", "manipulation", "drawing"],
    },
    LOW_VERBAL: {
      description:
        "Each item becomes one short cue and a small set of choices; a tap or one word (a week number, a chunk label, a grid square, a criterion name) is a complete answer, and reasoning is shown by selecting rather than explaining.",
      supports: ["one cue at a time with the full givens kept available", "answer cards with icons for week, chunk, square and criterion"],
      responseModes: ["selection", "single_word", "pointing"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable by tap, drag, eye gaze, switch scan or AAC: milestones and steps drag onto fixed board spaces, grid squares and rubric cells are large fixed targets, and nothing requires speech or handwriting.",
      supports: ["fixed choice positions and snap-to-slot boards", "AAC phrase cards: first, next, missing, not enough evidence"],
      responseModes: ["selection", "manipulation", "pointing", "eye_gaze", "aac_symbol"],
    },
    PRE_SYMBOLIC: {
      description:
        "A facilitator anchors each mock project with real, age-respectful materials: a wall week strip with four large week cards, a clipboard of large task cards, a floor grid made with two tape lines, and an actual display board with a three-row rubric card. Every option is read neutrally and laid out before the learner responds; the learner's established selection signal (reach, gaze, switch, hand-over) is recorded before any modeling, and a pass is always available. Nothing is scored for speed, stillness or mood.",
      supports: ["large stable objects in fixed places, read neutrally before any choice", "the learner's established selection signal, with a pass card in reach"],
      responseModes: ["selection", "pointing", "eye_gaze", "gesture", "manipulation"],
    },
  },
  assets,
  activities: [
    // ── Grade 6 · planning · map a multi-week project to weekly milestones ──
    withAccess({
      id: "ef-68-milestones-instruction", title: "Put a four-week project on the map",
      skillId: milestones, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["project-map"],
      prompt: "I start from the fair date and work back. Week 4 output: the run is on its stand with a label card. Week 3 output: the run has been tested with marbles and fixed; the marbles come from the science closet, which opens to clubs in Week 3. Week 2 output: the base and two ramps are glued; the hot-glue station is booked for Week 2. Week 1 output: a measured sketch; the cardboard arrives from the art room in Week 1. Now the checkpoint. If the base is not standing by the end of Week 2, the Week 3 test cannot happen, so I write 'base stands?' in the Week 2 checkpoint space. That is the earliest place a delay would show while there is still time to fix it.",
    }, "The Maker Fair is in four weeks. The team is building a cardboard marble run that must stand on its own with a label card. Cardboard arrives in Week 1, the hot-glue station is booked for Week 2, and the science closet with marbles opens to clubs in Week 3.", [
      "Follow the model from the fair date backward. Watch where each resource lands and why the checkpoint sits at the end of Week 2.",
      "Watch the four outputs fill the map. Notice the checkpoint goes where a delay would first show.",
      "Track each output card to its week and each resource to its row. Watch where the checkpoint marker is placed.",
      "Set out the four week cards on the wall strip with the sketch, glue, marbles and label-card tokens. Read the plan from Week 4 back to Week 1 while placing each token, then place the checkpoint marker at Week 2 and say why. The learner can watch, pause or pass.",
    ]),
    withAccess({
      id: "ef-68-milestones-guided", title: "Place the checkpoint where a delay shows first",
      skillId: milestones, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["project-map"],
      prompt: "The map is filled in. Where should the checkpoint go so a missing interview is caught while it can still be fixed?",
      choices: choices(["End of Week 1: interview recorded?", "End of Week 2: pages drafted?", "End of Week 3: zine printed?"], 0),
    }, "A three-week zine about the fair needs one recorded interview (Week 1, the interviewee is only free that week), two drafted pages (Week 2, the layout laptop is available), and a printed copy (Week 3, library print slot).\n\nThe interview is the only source for the two pages.", [
      "Find the one output that everything after it depends on. Pick the checkpoint right after it.",
      "Which output must exist before the pages? Check right after that week.",
      "Scan the three checkpoint cards in order. Choose the one that sits right after the output the others depend on.",
      "Lay the interview, pages and print tokens on the three week cards. Read each checkpoint card neutrally. Record the learner's selection or pass before pointing out the dependency.",
    ]),
    withAccess({
      id: "ef-68-milestones-independent", title: "Match each week to its output and resource",
      skillId: milestones, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["project-map"],
      prompt: "Which map lines up every output with the week its resource is actually available?",
      choices: choices([
        "Wk1 record audio (mic) · Wk2 edit (editing laptop) · Wk3 add captions (caption tool) · Wk4 publish (club page)",
        "Wk1 edit (editing laptop) · Wk2 record audio (mic) · Wk3 publish (club page) · Wk4 add captions (caption tool)",
        "Wk1 add captions (caption tool) · Wk2 record audio (mic) · Wk3 edit (editing laptop) · Wk4 publish (club page)",
      ], 0),
      evidenceClaim: { demand: "recognition", note: "Selects the only map whose outputs follow the order the resources allow and that the work requires." },
    }, "A four-week podcast episode about the fair: the recording mic is on loan in Week 1 only; the editing laptop is free from Week 2; the caption tool is available in Week 3; the club web page opens for posts in Week 4. Captions can only be added to an edited file, and a file can only be edited after it is recorded.", [
      "Check each week: is the resource there, and does the output come after what it needs?",
      "Find the map where recording comes first and publishing comes last.",
      "Keep the resource weeks in view. Scan each map line by line before choosing.",
      "Place mic, laptop, caption-tool and web-page tokens on the week strip. Read each of the three maps slowly without moving tokens. Record the selection or pass.",
    ]),
    drawn({
      id: "ef-68-milestones-draw", title: "Draft your own three-week project map",
      skillId: milestones, phase: "independent_practice", assetRefs: ["project-map", "week-calendar"],
      situation: "Plan a three-week accessible recipe video for the fair. Outputs needed: a tested recipe with step photos, a recorded voice-over, and a captioned video. The kitchen room is free in Week 1 only; the recording booth is free in Week 2; the caption tool is available in Week 3. The calendar shows a dentist day in Week 1 and two away-game days in Week 2.",
      task: "Fill the map with one output and one resource per week, then mark one checkpoint and write or draw what it checks. Arrows, marks and short labels all count.",
      supported: "Start with Week 3 (the video) and work back. Put one output in each week and the resource under it. Then choose the week where a missing piece would first show and mark the checkpoint there.",
      evidence: "Generates a resource-aligned weekly plan and places a checkpoint where a delay is detectable.",
      rubric: rubric(
        ["alignment", "Each week's output matches the week its resource is available and comes after what it depends on.", "Outputs are placed without regard to the resource weeks.",
          "Most outputs align, but one output is placed before its resource or its dependency.", "Every output sits in a week where its resource is available and after the outputs it depends on."],
        ["checkpoint", "A checkpoint is placed where a delay would first show, with what it checks named.", "No checkpoint, or a checkpoint at the very end.",
          "A checkpoint is placed early but what it checks is unclear or unrelated to the next week's need.", "The checkpoint sits right after the output later weeks depend on and names what it checks."]),
    }),
    withAccess({
      id: "ef-68-milestones-formative", title: "Find the week that cannot work",
      skillId: milestones, type: "tap", phase: "formative_check", difficulty: "core",
      assetRefs: ["project-map"],
      prompt: "Which week on this map asks for something before its resource exists?",
      choices: choices(["Week 1: test the run with marbles", "Week 2: glue the base", "Week 3: write the label card", "Week 4: put the run on the stand"], 0),
    }, "A teammate's marble-run map: Week 1 test the run with marbles; Week 2 glue the base; Week 3 write the label card; Week 4 put the run on the stand. The marbles are only available in Week 3, and there is nothing to test before the base is glued.", [
      "Check each week against two things: is the resource available yet, and does the output it depends on exist yet?",
      "Find the week that needs something that is not there yet.",
      "Keep the resource weeks in view. Scan the four week cards in order and select the one that cannot happen.",
      "Place the four week cards and the marble token on Week 3. Read each week card neutrally. Record the learner's selection or pass before pointing to the marble token.",
    ]),
    withAccess({
      id: "ef-68-milestones-reteach", title: "Start from what cannot move",
      skillId: milestones, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["week-calendar", "project-map"],
      prompt: "Another way to build the map: first mark the things that cannot move. The fair date cannot move, so it goes on the calendar first. The hot-glue booking cannot move, so it is pinned to Week 2. The blocked days cannot move, so I cross them out. Only now do I slide the outputs into the free days around those fixed points, each one after the output it needs. The checkpoint goes right after the output that the most later work depends on. Fixed points first, flexible work second, checkpoint third.",
    }, "The marble-run team wants to redo its map after the first version put the test before the base. The calendar shows the fair date, a dentist day and two away-game days; the hot-glue booking is fixed in Week 2.", [
      "Follow the three moves in order: fixed points, flexible outputs, then the checkpoint.",
      "Watch: fixed things first, then the outputs, then the checkpoint.",
      "Track the fixed-point markers going down first, then the output cards, then the checkpoint marker.",
      "On the wall strip, pin the fair card and the glue card first, cross out the blocked days with a card, then place the output tokens and finally the checkpoint marker, narrating each move slowly. The learner can watch or pause.",
    ]),
    withAccess({
      id: "ef-68-milestones-transfer", title: "Plan a garden bed over three weeks",
      skillId: milestones, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:community-garden-bed"],
      assetRefs: ["project-map"],
      prompt: "Which plan puts each step where its resource is available and checks the one step the others depend on?",
      choices: choices([
        "Wk1 clear and measure the bed (tape measure at home) · Wk2 fill with soil (delivery) · Wk3 plant seedlings (nursery pickup) · checkpoint end of Wk2: bed filled?",
        "Wk1 plant seedlings (nursery pickup) · Wk2 fill with soil (delivery) · Wk3 clear and measure the bed (tape measure) · checkpoint end of Wk3: planted?",
        "Wk1 fill with soil (delivery) · Wk2 clear and measure the bed (tape measure) · Wk3 plant seedlings (nursery pickup) · checkpoint end of Wk1: soil arrived?",
      ], 0),
    }, "Outside school: a family is planning a community garden bed in three weeks. The soil delivery is booked for Week 2, the nursery has seedlings for pickup in Week 3, and a tape measure is at home now. Seedlings need filled soil, and soil needs a cleared, measured bed.", [
      "Check the order the garden needs: clear, then fill, then plant. Then check that the checkpoint comes before planting depends on the soil.",
      "Find the plan where clearing comes first and planting comes last.",
      "Keep the three resource weeks in view. Scan each plan from Week 1 to the checkpoint.",
      "Use a tape-measure token, a soil bag token and a seedling tray token on three week cards. Read each plan neutrally and record the selection or pass.",
    ]),
    drawn({
      id: "ef-68-milestones-summative", title: "Map a four-week fair booth",
      skillId: milestones, phase: "summative", assetRefs: ["project-map"],
      situation: "Plan the team's fair booth in four weeks. Outputs needed: a booth design sketch, a built table display, a printed sign, and a rehearsed two-minute talk. The design laptop is shared and free in Week 1; the woodshop display frames are available in Week 2; the poster printer is bookable in Week 3; the practice room is free in Week 4. The sign text comes from the finished sketch, and the talk describes the built display.",
      task: "Fill all four weeks with one output and one resource each, mark one checkpoint, and write or draw what the checkpoint verifies.",
      supported: "Work back from Week 4. Put the output whose resource is only there that week first, then fill the rest. Mark the checkpoint right after the output the sign and the talk both need.",
      evidence: "Independently produces a complete four-week map with aligned resources and a justified checkpoint.",
      rubric: rubric(
        ["alignment", "Every output is placed in a week where its resource is available and after what it depends on.", "Two or more outputs are placed where their resource or their dependency is missing.",
          "One output is misplaced against its resource or dependency.", "All four outputs align with their resource weeks and dependencies."],
        ["checkpoint", "A checkpoint is placed early enough to catch a plausible delay and names what it checks.", "No checkpoint or a final-week checkpoint.",
          "An early checkpoint that does not name a checkable output.", "A checkpoint right after the display (or the sketch) that names the output later weeks need."]),
    }),
    withAccess({
      id: "ef-68-milestones-summative-select", title: "Choose the booth map that holds together",
      skillId: milestones, type: "multiple_choice", phase: "summative", difficulty: "core",
      assetRefs: ["project-map"],
      prompt: "Which four-week booth map puts every output with its resource week and checks the output the sign and the talk both need?",
      choices: choices([
        "Wk1 design sketch (shared laptop) · Wk2 built display (woodshop frames) · Wk3 printed sign (poster printer) · Wk4 rehearsed talk (practice room) · checkpoint end of Wk2: display built?",
        "Wk1 printed sign (poster printer) · Wk2 design sketch (shared laptop) · Wk3 built display (woodshop frames) · Wk4 rehearsed talk (practice room) · checkpoint end of Wk4: talk ready?",
        "Wk1 design sketch (shared laptop) · Wk2 rehearsed talk (practice room) · Wk3 built display (woodshop frames) · Wk4 printed sign (poster printer) · checkpoint end of Wk1: sketch done?",
      ], 0),
      rubric: rubric(
        ["alignment", "Recognizes the map where each output sits in its resource week and after its dependency.", "Chooses a map that prints the sign before the sketch exists or rehearses before the display is built.",
          "In a separate map trace, aligns the resources but misses one dependency.", "Chooses the map with sketch, display, sign and talk in resource order."],
        ["checkpoint", "Recognizes the checkpoint placed right after the output later weeks depend on.", "Chooses a final-week checkpoint.",
          "In a separate trace, places an early checkpoint on an output nothing depends on.", "Chooses the checkpoint after the built display."]),
    }, "The booth plan: a design sketch (shared laptop free in Week 1), a built display (woodshop frames in Week 2), a printed sign (poster printer in Week 3) and a rehearsed talk (practice room in Week 4). The sign text comes from the sketch; the talk describes the built display.", [
      "Check each map week by week: resource present, dependency done? Then check where the checkpoint sits.",
      "Find the map where the sketch comes first, the talk last, and the checkpoint is after the display.",
      "Keep the four resource weeks in view. Scan each map in order and select the one that holds together.",
      "Place laptop, frame, printer and practice-room tokens on the four week cards. Read each map neutrally without moving tokens. Record the selection or pass.",
    ]),

    // ── Grade 6 · working memory · chunk a long direction into labeled parts ──
    withAccess({
      id: "ef-68-chunks-instruction", title: "Turn six steps into three labeled chunks",
      skillId: chunks, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["chunk-organizer"],
      prompt: "Six spoken steps are hard to hold, so I group them by what they are for. 'Open the shared folder, duplicate the template' are both about getting ready, so Chunk A is Prepare: open, duplicate. 'Add the three photos, write a one-line caption under each' are both about making the slide, so Chunk B is Build: photos, captions. 'Export as PDF, drop it in the hand-in folder' are both about finishing, so Chunk C is Hand in: export, drop. Three labels, six actions, nothing dropped. Now I work from my chunk record, not from memory, and I check each chunk off as I finish it.",
    }, "The club advisor says, in one breath: 'Open the shared folder, duplicate the slide template, add the three photos, write a one-line caption under each, export it as a PDF, and drop it in the hand-in folder.'", [
      "Follow how each pair of steps gets a label for what it is for. Count the six actions at the end.",
      "Watch the six steps become three labeled groups with nothing missing.",
      "Track each step card moving into one of three labeled columns. Watch the count stay at six.",
      "Set out six large step cards and three labeled chunk trays. Read the whole direction once, then move each card into a tray while saying its label. Count the cards at the end. The learner can watch, pause or pass.",
    ]),
    withAccess({
      id: "ef-68-chunks-guided", title: "Sort the steps into their chunks",
      skillId: chunks, type: "drag_drop", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["chunk-organizer"],
      prompt: "Drag each step into the chunk it belongs to: Set up, Record, or Share.",
      choices: [
        { id: "step-1", label: "Plug in the microphone", value: "setup", correct: true },
        { id: "step-2", label: "Open a new recording file", value: "setup", correct: true },
        { id: "step-3", label: "Read the two-minute script", value: "record", correct: true },
        { id: "step-4", label: "Stop and save the recording", value: "record", correct: true },
        { id: "step-5", label: "Name the file with today's date", value: "share", correct: true },
        { id: "step-6", label: "Upload it to the team folder", value: "share", correct: true },
      ],
    }, "The direction: 'Plug in the microphone, open a new recording file, read the two-minute script, stop and save the recording, name the file with today's date, and upload it to the team folder.' The chunk labels Set up, Record and Share are already on the board.", [
      "Ask of each step: is it getting ready, doing the recording, or passing it on? Put it in that column.",
      "Set up, Record, Share. Move each step to its column.",
      "Drag or direct each step card to one of the three fixed columns. All six steps must land.",
      "Use six large step cards and three labeled trays. Read each step once and let the learner place or direct it; record each placement before helping.",
    ]),
    withAccess({
      id: "ef-68-chunks-independent", title: "Pick the record that keeps every step",
      skillId: chunks, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["chunk-organizer"],
      prompt: "Which chunk record keeps all six actions and their order?",
      choices: choices([
        "Gather: tape measure, cardboard · Mark: two ramp lines, cut on them · Fix: glue both ramps, hold 30 seconds",
        "Gather: tape measure, cardboard · Mark: two ramp lines · Fix: glue both ramps, hold 30 seconds",
        "Gather: tape measure · Mark: cut on the lines, two ramp lines · Fix: glue both ramps, hold 30 seconds, cardboard",
      ], 0),
      evidenceClaim: { demand: "recognition", note: "Identifies the chunked record that drops no action and keeps dependencies in order." },
    }, "The direction: 'Get the tape measure and the cardboard, mark two ramp lines, cut on the lines, glue both ramps to the base, and hold them for thirty seconds.'", [
      "Count the actions in each record (there should be six) and check that cutting comes after marking.",
      "Find the record with six actions in the right order.",
      "Scan each record slowly. Select the one with every action and marking before cutting.",
      "Lay six step cards in a row as the reference. Read each record neutrally while pointing along the cards. Record the selection or pass.",
    ]),
    drawn({
      id: "ef-68-chunks-draw", title: "Make your own chunk record",
      skillId: chunks, phase: "independent_practice", assetRefs: ["chunk-organizer"],
      situation: "The advisor's direction for the fair video: 'Charge the camera, clear the memory card, set up the tripod at the booth, film the thirty-second demo twice, copy both clips to the laptop, and label them Take 1 and Take 2.'",
      task: "Write or draw two or three labeled chunks that hold all six actions in a workable order. You may pause the direction and replay it as often as you like.",
      supported: "First decide what each pair of steps is for (getting ready, filming, saving). Write one label per column, then put each step under its label. Count to six at the end.",
      evidence: "Produces a labeled chunk record that retains every action and its dependencies.",
      rubric: rubric(
        ["completeness", "All six actions appear in the record.", "Three or more actions are missing.",
          "One or two actions are missing or merged so a step would be skipped.", "All six actions are present."],
        ["grouping", "Chunks have meaningful labels and keep dependent actions in order.", "No labels, or steps scattered without grouping.",
          "Labels exist but an action sits in a chunk where it would be done before what it needs.", "Two or three labeled chunks, each action in a chunk that fits its purpose, order preserved."]),
    }),
    withAccess({
      id: "ef-68-chunks-formative", title: "Spot the dropped action",
      skillId: chunks, type: "tap", phase: "formative_check", difficulty: "core",
      assetRefs: ["chunk-organizer"],
      prompt: "A teammate's record is 'Prep: open folder, duplicate template · Build: add photos · Hand in: export PDF, drop in folder.' Which action did the record drop?",
      choices: choices(["Write a caption under each photo", "Open the shared folder", "Export as a PDF", "Duplicate the template"], 0),
    }, "The original direction had six actions: open the shared folder, duplicate the template, add the three photos, write a one-line caption under each, export as PDF, drop it in the hand-in folder.", [
      "Count the actions in the record (five) against the direction (six). Find the one that is not there.",
      "Which of the six is missing from the record?",
      "Keep the six-step direction in view. Scan the four candidate cards and select the one absent from the record.",
      "Lay the six original step cards out and the five recorded cards beneath them. Read each candidate neutrally. Record the selection or pass before pointing to the gap.",
    ]),
    withAccess({
      id: "ef-68-chunks-reteach", title: "Group by the tool in your hand",
      skillId: chunks, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["chunk-organizer"],
      prompt: "If labels like Prepare and Build feel abstract, group by the tool you are holding. Steps you do with the laptop open: open folder, duplicate template, add photos, write captions. Steps you do with the PDF: export it, drop it in the hand-in folder. Two chunks, named Laptop and PDF. Then I say the record back to myself once, touching each step, before I start. If a step is missing I hear the gap.",
    }, "A teammate found three abstract labels hard to remember and kept losing the caption step.", [
      "Follow the two-tool grouping and the say-it-back check at the end.",
      "Watch: group by tool, then say it back once.",
      "Track the step cards moving into two tool columns, then the finger touching each card during the say-back.",
      "Use the six step cards with a laptop picture and a PDF picture as tray labels. Move the cards by tool, then touch each card while saying the record back. The learner can watch or pause.",
    ]),
    withAccess({
      id: "ef-68-chunks-transfer", title: "Chunk a direction at home",
      skillId: chunks, type: "drag_drop", phase: "transfer", difficulty: "stretch",
      tags: ["context:home-first-aid-restock"],
      assetRefs: ["chunk-organizer"],
      prompt: "Drag each step into Check, Replace, or Put away.",
      choices: [
        { id: "home-1", label: "Open the first-aid kit and read the list", value: "check", correct: true },
        { id: "home-2", label: "Tick what is already there", value: "check", correct: true },
        { id: "home-3", label: "Get new bandages from the hall cupboard", value: "replace", correct: true },
        { id: "home-4", label: "Swap the expired cold pack", value: "replace", correct: true },
        { id: "home-5", label: "Close the kit and zip it", value: "putaway", correct: true },
        { id: "home-6", label: "Return it to the kitchen shelf", value: "putaway", correct: true },
      ],
    }, "Outside school: a family member asks, 'Open the first-aid kit and read the list, tick what is already there, get new bandages from the hall cupboard, swap the expired cold pack, close the kit and zip it, and put it back on the kitchen shelf.'", [
      "Ask of each step: checking, replacing, or putting away? Place it there.",
      "Check, Replace, Put away. Move each step.",
      "Drag or direct each step card to a fixed column; all six must land.",
      "Use a real zipped pouch, a list card and six step cards with three trays. Read each step once and record the learner's placement or pass before helping.",
    ]),
    drawn({
      id: "ef-68-chunks-summative", title: "Record a seven-step direction in chunks",
      skillId: chunks, phase: "summative", assetRefs: ["chunk-organizer"],
      situation: "The advisor's final direction before the fair: 'Collect the display board from the art room, check both hinges, attach the printed sign at the top, pin the three data cards below it, test that the marble run sits level on the table, pack the spare marbles in the labeled bag, and leave the whole kit by the club door.'",
      task: "Make two or three labeled chunks that hold all seven actions in a workable order. Replay the direction as often as you need.",
      supported: "Decide what each group of steps is for (getting the board, dressing the board, packing up). One label per column; put each step under one label; count to seven at the end.",
      evidence: "Independently produces a complete, ordered chunk record for a seven-action direction.",
      rubric: rubric(
        ["completeness", "All seven actions appear.", "Three or more actions missing.",
          "One or two actions missing or merged so a step would be skipped.", "All seven actions present."],
        ["grouping", "Labels fit their actions and dependencies stay in order.", "No grouping, or labels that do not describe their actions.",
          "Grouping exists but an action sits where it would be done before what it needs (pinning cards before attaching the sign is acceptable; testing before collecting the board is not).", "Two or three meaningful chunks with every dependency respected."]),
    }),
    withAccess({
      id: "ef-68-chunks-summative-sort", title: "Sort the kit direction into its chunks",
      skillId: chunks, type: "drag_drop", phase: "summative", difficulty: "core",
      assetRefs: ["chunk-organizer"],
      prompt: "Drag all seven steps into Get the board, Dress the board, or Pack up, keeping every step.",
      choices: [
        { id: "kit-1", label: "Collect the display board from the art room", value: "get", correct: true },
        { id: "kit-2", label: "Check both hinges", value: "get", correct: true },
        { id: "kit-3", label: "Attach the printed sign at the top", value: "dress", correct: true },
        { id: "kit-4", label: "Pin the three data cards below the sign", value: "dress", correct: true },
        { id: "kit-5", label: "Test that the marble run sits level", value: "pack", correct: true },
        { id: "kit-6", label: "Pack the spare marbles in the labeled bag", value: "pack", correct: true },
        { id: "kit-7", label: "Leave the whole kit by the club door", value: "pack", correct: true },
      ],
      rubric: rubric(
        ["completeness", "Every step lands in a chunk; none is left out.", "Three or more steps left unplaced.",
          "One or two steps left unplaced.", "All seven steps placed."],
        ["grouping", "Steps land in the chunk that matches their purpose and keeps order.", "Steps scattered with no regard to purpose.",
          "One step placed in a chunk where it would be done before what it needs.", "All seven steps in purpose-matched chunks with dependencies kept."]),
    }, "The advisor's final direction: 'Collect the display board from the art room, check both hinges, attach the printed sign at the top, pin the three data cards below it, test that the marble run sits level on the table, pack the spare marbles in the labeled bag, and leave the whole kit by the club door.' The three chunk labels are already on the board.", [
      "Ask of each step: getting the board, dressing it, or packing up? Place it, then count to seven.",
      "Get, Dress, Pack. Move each step; count to seven.",
      "Drag or direct each step card to a fixed column; all seven must land.",
      "Use seven large step cards and three labeled trays. Read each step once and record the learner's placement or pass before helping.",
    ]),

    // ── Grade 7 · planning · rank a day's tasks by urgency and importance ──
    withAccess({
      id: "ef-68-grid-instruction", title: "Sort four tasks onto the grid",
      skillId: grid, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["priority-grid"],
      prompt: "Four tasks, one evening. I ask two questions about each: when is it due, and what happens if it slips? The lab report is due tomorrow and it is a graded assignment, so it is urgent and important: square 1. The fair sign text is due in a week and the booth depends on it, so it is important but not yet urgent: square 2. The group chat wants a meme now, but nothing breaks if it waits: square 3. Reorganizing the game shelf has no date and nothing depends on it: square 4. My first action is the lab report, and not because the chat is the loudest. Loudness is not urgency.",
    }, "Evening tasks: a lab report due tomorrow; the fair sign text due in a week (the booth needs it); a group chat asking for a meme right now; reorganizing the game shelf (no date).", [
      "Follow the two questions for each task: when is it due, and what breaks if it slips? Watch where each one lands.",
      "Watch each task go into a square using due date and consequence.",
      "Track each task card moving to one of the four fixed squares. Notice the first action is square 1.",
      "Lay a floor grid with two tape lines and four large task cards. Read each task and place it while saying the two questions. Point to square 1 as the first action. The learner can watch, pause or pass.",
    ]),
    withAccess({
      id: "ef-68-grid-guided", title: "Match each task to its square",
      skillId: grid, type: "match", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["priority-grid"],
      prompt: "Match each task to the grid square it belongs in.",
      choices: [
        { id: "task-a", label: "Permission slip due tomorrow morning (no slip, no field trip)", value: "1 Do first", correct: true },
        { id: "task-b", label: "Pick a topic for the history project due in three weeks", value: "2 Schedule", correct: true },
        { id: "task-c", label: "Reply to a teammate asking which color the sign should be", value: "3 Quick or delegate", correct: true },
        { id: "task-d", label: "Rewatch a video the team already finished discussing", value: "4 Later or drop", correct: true },
      ],
    }, "Use the two questions: when is it due, and what happens if it slips?", [
      "Ask both questions about each task before matching. The slip is due soonest and matters most.",
      "Due soon and matters: square 1. Matters, not soon: square 2. Soon, low stakes: square 3. Neither: square 4.",
      "Drag or direct each task card to its fixed square; every card must land.",
      "Use the floor grid and four large task cards. Read each task neutrally and record the learner's placement or pass before helping.",
    ]),
    withAccess({
      id: "ef-68-grid-independent", title: "Choose the first action for the evening",
      skillId: grid, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["priority-grid"],
      prompt: "Which task should be the first action, and why?",
      choices: choices([
        "Email the science teacher the data-table question: the report due Friday depends on the answer and the teacher stops replying at 6 p.m.",
        "Answer the group chat about the booth playlist: it has 14 new messages",
        "Start the report draft from memory: it is the biggest task",
        "Sort the marble collection by color: it has been bugging you all week",
      ], 0),
    }, "It is 5:15 p.m. Tasks: a data-table question for the science teacher (the Friday report depends on the answer; the teacher stops replying at 6 p.m.); a group chat about the booth playlist with 14 new messages; starting the report draft; sorting the marble collection by color.", [
      "Check which task has a real deadline in the next hour AND blocks other work. Ignore how many messages a task has.",
      "Which task has a deadline soon and blocks the report?",
      "Keep the two questions in view. Scan each option and select the one that is due soon and that other work depends on.",
      "Place four large task cards on the floor grid area without sorting them. Read each neutrally. Record the learner's selection or pass before any sorting.",
    ]),
    drawn({
      id: "ef-68-grid-draw", title: "Place five tasks and mark your first action",
      skillId: grid, phase: "independent_practice", assetRefs: ["priority-grid", "week-calendar"],
      situation: "Five tasks for Monday of Week 3 (the fair is Friday): print the booth sign (printer bookable today and Wednesday only); text a friend back about weekend plans; finish the math worksheet due Tuesday; buy a birthday card for a cousin whose birthday is in two weeks; rehearse the two-minute talk (practice room free Thursday).",
      task: "Place all five tasks on the grid using due dates and consequences, then circle your first action and write or draw one reason that mentions a date or a dependency.",
      supported: "Take one task at a time: when is it due, what breaks if it slips? Place it. When all five are placed, pick the first action from square 1 and give one reason.",
      evidence: "Generates a justified placement of five tasks and a first action tied to dates and dependencies.",
      rubric: rubric(
        ["placement", "Tasks are placed using due dates and consequences, not volume or appeal.", "Placement ignores dates and consequences.",
          "Most placements fit; one task is placed by loudness or preference rather than by date or stakes.", "All five placements are defensible from the dates and consequences given."],
        ["first-action", "The first action is a square-1 task with a reason naming a date or dependency.", "First action is from square 3 or 4, or no reason is given.",
          "First action is defensible but the reason names neither a date nor a dependency.", "First action is the sign print or the worksheet with a reason that names the printer days or the Tuesday due date."]),
    }),
    withAccess({
      id: "ef-68-grid-formative", title: "Loud is not the same as urgent",
      skillId: grid, type: "tap", phase: "formative_check", difficulty: "core",
      assetRefs: ["priority-grid"],
      prompt: "A teammate put the buzzing group chat in square 1 and the permission slip due tomorrow in square 3. Which single change fixes the grid?",
      choices: choices([
        "Swap them: the slip is due soon and matters; the chat is soon but low stakes",
        "Move both to square 2 so neither is forgotten",
        "Leave the grid; the chat has the most messages",
        "Move the slip to square 4 because it only takes a minute",
      ], 0),
    }, "The permission slip is due tomorrow morning and without it there is no field trip. The group chat has 20 unread messages about a meme.", [
      "Check each task against the two questions, then look for the one swap that puts each in its right square.",
      "Which task is due soon AND matters? That one goes to square 1.",
      "Scan the four fix cards in order. Select the one that moves the slip up and the chat down.",
      "Place the slip card in square 3 and the chat card in square 1 on the floor grid. Read each fix card neutrally. Record the selection or pass before touching the cards.",
    ]),
    withAccess({
      id: "ef-68-grid-reteach", title: "Two questions instead of four squares",
      skillId: grid, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["priority-grid"],
      prompt: "If the four squares blur together, use two questions and two piles. Question one: what breaks if this waits until tomorrow? If something breaks, it goes in the Today pile. Question two, for the Today pile only: does anything else depend on it? The task that others depend on goes on top. The lab report breaks tomorrow and the teacher's answer unblocks it, so the question to the teacher is on top, then the report. Everything that breaks nothing by tomorrow goes in the Later pile, however many messages it has.",
    }, "A teammate says the grid feels like too many boxes at once.", [
      "Follow the two questions and watch each task land in Today or Later, with the blocking task on top.",
      "Two piles: Today and Later. What breaks tomorrow goes in Today.",
      "Track each task card going to one of two trays, then one card moving to the top of the Today tray.",
      "Use two labeled trays and four task cards. Read each task, ask the first question aloud and place it; then move the blocking card to the top. The learner can watch or pause.",
    ]),
    withAccess({
      id: "ef-68-grid-transfer", title: "Pick the first action at home",
      skillId: grid, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:home-evening-tasks"],
      assetRefs: ["priority-grid"],
      prompt: "Which should be the first action tonight?",
      choices: choices([
        "Give the dog its medication at 6 p.m.: it is time-fixed and skipping it affects the dog's health",
        "Download the new game: friends are online now",
        "Fill in the field-trip form due Friday: it needs a signature tonight or Thursday",
        "Reorganize the bookshelf: it has been messy for weeks",
      ], 0),
    }, "Outside school, 5:50 p.m.: the dog's medication is due at 6 p.m.; friends are online now for a new game download; a field-trip form is due Friday and needs a signature from an adult who is home tonight and Thursday; the bookshelf is messy.", [
      "Check which task has a fixed time in the next minutes and a real consequence if it slips.",
      "Which task is due in minutes and matters?",
      "Keep the two questions in view. Scan each option and select the one due in minutes with a real consequence.",
      "Use four large task cards and a clock card showing 5:50. Read each option neutrally and record the selection or pass.",
    ]),
    drawn({
      id: "ef-68-grid-summative", title: "Rank the fair-week tasks",
      skillId: grid, phase: "summative", assetRefs: ["priority-grid", "week-calendar"],
      situation: "Wednesday of fair week (fair is Friday). Tasks: book the poster printer (today is the last bookable day); answer a chat thread voting on a team T-shirt color; return a library book due next Monday; confirm with the advisor that the booth table is reserved (if not, there is no booth); plan a summer robotics camp application due in June.",
      task: "Place all five tasks on the grid, mark your first action, and write or draw a reason that names a date or a dependency for your first and second choices.",
      supported: "One task at a time: when is it due, what breaks if it slips, does anything depend on it? Place it, then pick the first action from square 1 and give a dated reason.",
      evidence: "Independently ranks five tasks with justified placement and a dependency-aware first action.",
      rubric: rubric(
        ["placement", "All five tasks are placed defensibly from dates and consequences.", "Two or more placements contradict the dates or consequences.",
          "One placement is driven by volume or preference.", "All five placements are defensible; the T-shirt vote is not in square 1."],
        ["first-action", "First and second actions are square-1 tasks with reasons naming a date or dependency.", "First action is a low-stakes task or has no reason.",
          "First action is defensible but one reason names neither a date nor a dependency.", "Printer booking and table confirmation lead, in either order, each with a reason naming today's deadline or the booth dependency."]),
    }),
    withAccess({
      id: "ef-68-grid-summative-match", title: "Match fair-week tasks to their squares",
      skillId: grid, type: "match", phase: "summative", difficulty: "core",
      assetRefs: ["priority-grid"],
      prompt: "Match each Wednesday task to the square its date and consequence put it in.",
      choices: [
        { id: "fw-printer", label: "Book the poster printer (today is the last bookable day)", value: "1 Do first", correct: true },
        { id: "fw-camp", label: "Plan a summer robotics camp application due in June", value: "2 Schedule", correct: true },
        { id: "fw-vote", label: "Answer the chat thread voting on a team T-shirt color", value: "3 Quick or delegate", correct: true },
        { id: "fw-rewatch", label: "Rewatch last year's fair video for fun", value: "4 Later or drop", correct: true },
      ],
      rubric: rubric(
        ["placement", "Each task is matched by date and consequence, not by volume or appeal.", "Two or more tasks matched by loudness or preference.",
          "One task placed by appeal rather than by date or stakes.", "All four tasks matched defensibly; the printer booking is in square 1."],
        ["dependency", "Recognizes the task that blocks the booth as the first-action square.", "Puts the T-shirt vote in square 1.",
          "Puts the printer booking in square 2 or 3.", "Places the printer booking, the only task with a same-day deadline that the sign depends on, in square 1."]),
    }, "Wednesday of fair week. The fair is Friday and the sign needs the printer.", [
      "Two questions per task: when is it due, what breaks if it slips? Match it to the square.",
      "Due soon and matters: square 1. Match each task.",
      "Drag or direct each task card to its fixed square; all four must land.",
      "Use the floor grid and four large task cards. Read each task neutrally and record the learner's placement or pass before helping.",
    ]),

    // ── Grade 8 · self-monitoring · self-assess with evidence from the work ──
    withAccess({
      id: "ef-68-selfassess-instruction", title: "Point to the evidence before you pick a level",
      skillId: selfAssess, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["rubric-evidence"],
      prompt: "Before the judges see the board, I assess it myself, one criterion at a time, and I only pick a level I can point to. Clear question: the top banner reads 'Does ramp angle change marble speed?' That is one testable question, so Level 3, and the evidence is the banner. Data shown: I have a table of five trials but no graph, so Level 2, and the evidence is the table in the middle panel. Result explained: my conclusion says 'steeper was faster' but does not mention any numbers from the table, so Level 2, evidence the conclusion panel. Then I ask whether there is a criterion I cannot judge yet. The rubric also asks whether the demo runs reliably, and I have not run it on the fair table, so for that criterion I write 'not enough evidence yet' instead of guessing a level.",
    }, "The team's display board is finished. The rubric has three criteria on the board (clear question, data shown, result explained) and a fourth, demo runs reliably, that can only be checked on the fair table.", [
      "Follow the pattern for each criterion: find the feature, then pick the level it supports. Notice the one marked 'not enough evidence'.",
      "Watch: point to the feature, then choose the level. One criterion gets 'not yet'.",
      "Track the pointer moving from each rubric row to a place on the board before a level is marked. One row gets the 'not enough evidence' card.",
      "Set out an actual display board (or three large panels) and the three-row rubric card with large level tokens. For each row, touch the board feature, then place the level token; place the 'not enough evidence' card on the fourth row. The learner can watch, pause or pass.",
    ]),
    withAccess({
      id: "ef-68-selfassess-guided", title: "Which self-assessment cites evidence?",
      skillId: selfAssess, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["rubric-evidence"],
      prompt: "For the criterion 'data shown', which statement is a self-assessment with evidence?",
      choices: choices([
        "Level 2: the middle panel has a five-trial table but there is no graph",
        "Level 3: I worked really hard on the data",
        "Level 3: it looks pretty complete to me",
        "Level 1: I am not good at graphs",
      ], 0),
    }, "The board's middle panel shows a table of five trials. There is no graph.", [
      "Find the statement that names a specific feature on the board and matches it to the level description.",
      "Which statement points to something on the board?",
      "Scan the four statements in order. Select the one that names a feature of the board.",
      "Lay the three board panels and four statement cards. Read each statement neutrally and record the selection or pass before pointing at the table.",
    ]),
    withAccess({
      id: "ef-68-selfassess-independent", title: "Assess the conclusion panel",
      skillId: selfAssess, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["rubric-evidence"],
      prompt: "For 'result explained', which level and evidence fit this conclusion panel?",
      choices: choices([
        "Level 3: the claim 'steeper was faster' is tied to the table (2.1 s at 20°, 1.4 s at 40°)",
        "Level 1: there is no claim on the board",
        "Level 2: the claim is there but no numbers are cited",
        "Level 3: the title is in large letters",
      ], 0),
      evidenceClaim: { demand: "recognition", note: "Matches a rubric level to a cited, specific feature of the work rather than to a feeling or an unrelated feature." },
    }, "The conclusion panel reads: 'Steeper was faster. At 20 degrees the marble took 2.1 seconds on average; at 40 degrees it took 1.4 seconds.'", [
      "Read the panel, then the three level descriptions for 'result explained'. Pick the level whose description matches what the panel actually contains, with the evidence named.",
      "Does the claim use numbers from the table? Pick the level that says so.",
      "Keep the rubric row in view. Scan the four options and select the one whose evidence matches the panel text.",
      "Lay the conclusion panel card and the rubric row with three level tokens. Read each option neutrally and record the selection or pass.",
    ]),
    {
      id: "ef-68-selfassess-explain", title: "Talk through your own self-assessment",
      skillId: selfAssess, type: "voice", phase: "independent_practice", difficulty: "core",
      freeForm: true,
      tags: [`context:${contextBySkill[selfAssess]}`],
      assetRefs: ["rubric-evidence"],
      prompt: promptFor(
        "A sample board: banner 'How does ramp angle affect marble speed?'; a middle panel with a five-trial table and a labeled bar graph; a conclusion panel that says 'The steeper ramp was faster' with no numbers; the demo has not yet been run on a fair table.",
        "Say (or type, sign or build with your phrase cards) a level for each of the three rubric criteria, point to the feature that supports each level, and name the criterion you cannot judge yet and why.",
      ),
      evidenceClaim: { demand: "independent_generation", note: "Produces three evidence-cited level judgments and identifies an unjudgeable criterion." },
      rubric: rubric(
        ["evidence-cited", "Each level is supported by a named feature of the board.", "Levels are given without pointing to any feature, or justified by effort or feeling.",
          "Two of three levels cite a feature; one is unsupported.", "All three levels cite a specific feature (banner, table and graph, conclusion wording)."],
        ["insufficient-evidence", "Names the criterion that cannot be judged and why.", "Assigns a level to every criterion including the demo.",
          "Says something is uncertain without naming which criterion or why.", "Names 'demo runs reliably' as not judgeable until it has run on a fair table."]),
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          SUPPORTED: {
            prompt: promptFor("Sample board: banner with a question; middle panel with a table and a labeled bar graph; conclusion with no numbers; demo not yet run on the fair table.", "Take one criterion at a time: say the level, then say what on the board shows it. At the end, say which criterion you cannot judge yet."),
            responseMode: "verbal",
            supports: ["one criterion at a time", "sentence starter: 'Level ... because the board shows ...'"],
          },
          LOW_VERBAL: {
            prompt: promptFor("Sample board: banner with a question; table and labeled graph; conclusion with no numbers; demo not run yet.", "For each criterion, tap a level and then tap the board feature that shows it. Tap 'not yet' for the criterion you cannot judge."),
            responseMode: "selection",
            supports: ["level cards and board-feature cards side by side", "a 'not yet' card in reach"],
            evidenceClaim: { demand: "reconstruction", note: "Pairs levels with board features by selection rather than generating the justification." },
          },
          NON_VERBAL: {
            prompt: promptFor("Sample board: banner with a question; table and labeled graph; conclusion with no numbers; demo not run yet.", "Build each judgment on the AAC bar: a level card plus a board-feature card. Use the 'not enough evidence' card for the criterion that cannot be judged."),
            responseMode: "aac_symbol",
            supports: ["AAC bar with level, feature and 'not enough evidence' cards", "fixed order of the three criteria"],
            evidenceClaim: { demand: "reconstruction", note: "Composes level-plus-evidence pairs from fixed cards; does not generate wording." },
          },
        },
      },
    },
    withAccess({
      id: "ef-68-selfassess-formative", title: "Evidence or not?",
      skillId: selfAssess, type: "tap", phase: "formative_check", difficulty: "core",
      assetRefs: ["rubric-evidence"],
      prompt: "Which of these is NOT evidence for a rubric level?",
      choices: choices([
        "I feel like the board is a Level 3 overall",
        "The banner states one testable question",
        "The middle panel has a five-trial table and a labeled graph",
        "The conclusion cites 2.1 seconds and 1.4 seconds from the table",
      ], 0),
    }, "A teammate is checking which statements can go in the evidence column.", [
      "Evidence points to a place on the board. Find the statement that points nowhere.",
      "Which statement is a feeling, not a feature?",
      "Scan the four statements. Select the one that names no feature of the board.",
      "Lay four statement cards beside the board panels. Read each neutrally and record the selection or pass.",
    ]),
    withAccess({
      id: "ef-68-selfassess-reteach", title: "The point-to-it rule",
      skillId: selfAssess, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["rubric-evidence"],
      prompt: "A simpler rule when levels feel like guesses: every level I claim must have a finger on it. I read a criterion, I put my finger on the board, and I only write the level my finger is touching. Data shown: my finger is on a table, and the Level 3 description needs a graph too, so my finger says Level 2. If my finger has nowhere to go, like the demo that has not run yet, the finger stays off the board and I write 'not enough evidence'. No finger, no level.",
    }, "A teammate keeps writing Level 3 everywhere because the project felt like a lot of work.", [
      "Follow the finger: criterion, board feature, level. Notice the criterion where the finger has nowhere to go.",
      "Finger on the board first, then the level. No finger, no level.",
      "Track the pointer landing on a board feature before each level token is placed; one row gets no pointer and the 'not enough evidence' card.",
      "Use the display board and rubric card. Touch a feature, then place the level token, row by row; leave the demo row with the 'not enough evidence' card. The learner can watch or pause.",
    ]),
    drawn({
      id: "ef-68-selfassess-transfer", title: "Self-assess something outside school",
      skillId: selfAssess, phase: "transfer", assetRefs: ["rubric-evidence"],
      situation: "Outside school: you kept a two-week practice log for a skateboard trick (or an instrument piece, or a recipe). The criteria you agreed with a coach: practiced at least four days a week; tried the hardest part on its own at least once a week; wrote one note after each session on what to change.",
      task: "For each criterion, write or draw a level and point to the exact log entries that support it. Name any criterion the log cannot show yet and say why.",
      supported: "One criterion at a time: find the log entries, count them, then pick the level. If the log does not record something, write 'not enough evidence' instead of a level.",
      evidence: "Transfers evidence-cited self-assessment to a personal artifact and flags unjudgeable criteria.",
      rubric: rubric(
        ["evidence-cited", "Each level points to specific log entries.", "Levels given with no reference to the log.",
          "Two of three levels cite entries; one is a feeling.", "All three levels cite specific entries or counts from the log."],
        ["insufficient-evidence", "Identifies what the log cannot show.", "Assigns levels to everything.",
          "Mentions uncertainty without naming the criterion.", "Names the criterion the log cannot show (for example, no notes were written) and says why."]),
    }),
    withAccess({
      id: "ef-68-selfassess-transfer-select", title: "Which log judgment points to evidence?",
      skillId: selfAssess, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:home-practice-log"],
      assetRefs: ["rubric-evidence"],
      prompt: "For the criterion 'practiced at least four days a week', which self-assessment points to evidence in the log?",
      choices: choices([
        "Level 2: the log shows four days in week one but only two days in week two",
        "Level 3: I practiced a lot and it felt like every day",
        "Level 3: my coach said I was doing great",
        "Level 1: I am bad at keeping logs",
      ], 0),
    }, "Outside school: a two-week skateboard practice log. Week one has entries on Monday, Tuesday, Thursday and Saturday. Week two has entries on Monday and Friday.", [
      "Find the statement that counts entries in the log and matches them to the level description.",
      "Which statement counts the days in the log?",
      "Keep the log in view. Scan the four statements and select the one that names what the log shows.",
      "Lay a two-week log card with the entry days marked and four statement cards. Read each neutrally and record the selection or pass.",
    ]),
    withAccess({
      id: "ef-68-selfassess-summative", title: "Complete the evidence column for a new board",
      skillId: selfAssess, type: "match", phase: "summative", difficulty: "core",
      assetRefs: ["rubric-evidence"],
      prompt: "Match each criterion to the evidence-based judgment that fits this board.",
      choices: [
        { id: "crit-question", label: "Clear question", value: "Level 2: the banner asks 'Is our bridge strong?' which is not yet testable", correct: true },
        { id: "crit-data", label: "Data shown", value: "Level 3: the side panel has a load table and a labeled line graph", correct: true },
        { id: "crit-result", label: "Result explained", value: "Level 1: there is no claim anywhere on the board", correct: true },
        { id: "crit-demo", label: "Demo runs reliably", value: "Not enough evidence: the bridge has not been loaded on the fair table", correct: true },
      ],
      rubric: rubric(
        ["evidence-match", "Each criterion is paired with the judgment whose evidence is actually on the board.", "Two or more pairings cite features the board does not have.",
          "One pairing is driven by overall impression rather than the named feature.", "All four pairings match the board's actual features."],
        ["insufficient-evidence", "The unjudgeable criterion gets 'not enough evidence' rather than a guessed level.", "A level is assigned to the untested demo.",
          "The demo is marked uncertain but a level is still attached.", "The demo criterion is paired with 'not enough evidence'."]),
    }, "A different team's board: banner 'Is our bridge strong?'; a side panel with a load table and a labeled line graph; no conclusion panel at all; the bridge has not yet been loaded on the fair table.", [
      "For each criterion, find the board feature first, then pick the judgment that names that feature. One criterion has no evidence yet.",
      "Point to the feature, then match the judgment. One gets 'not enough evidence'.",
      "Drag or direct each criterion card to its fixed judgment slot; all four must land.",
      "Use three large board panels and four criterion cards with four judgment cards. Read each judgment neutrally and record each pairing or pass before helping.",
    ]),
  ],
};

export const executiveFunction68Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: date,
  standards: [milestones, chunks, grid, selfAssess],
  releaseNotes:
    "K12-5: first Compass executive-function pack for grades 6-8, closing the band's seed gap. Four reviewed k12w2-executive-function-k-8 skills (grade 6 planning and working memory, grade 7 planning, grade 8 self-monitoring) each taught through a complete loop inside the Maker Fair through-line, with all five functioning levels and constructed-response rubrics that score reasoning, never speed or compliance.",
});
