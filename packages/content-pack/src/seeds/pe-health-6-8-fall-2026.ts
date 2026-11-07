/**
 * PE and Health, grades 6-8 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on the reviewed
 * `k12w2-physical-education-k-8` graph (grade 6-8 skills). The unit runs
 * one through-line — "The Move Plan: building a 4-week personal activity
 * plan at the Northside Move Club" — an after-school club where members
 * (Dev, Amara, Kenji, Lucía, Leila, Jordan) plan, track, and adjust their
 * own activity. Goals are always about what a body can DO or ENJOY
 * (energy for a sport, lasting a full game, a longer jog); there is no
 * weight, appearance, or body-comparison framing anywhere in the pack.
 *
 * Skills in arc order:
 *   1. aivo.physical-education.6.describe-week-fitt   (g6) describe a week with FITT
 *   2. aivo.physical-education.6.log-sixty-minutes    (g6) total a log against the 60-min youth guideline
 *   3. aivo.physical-education.7.design-lead-warmup   (g7) raise → mobilize → rehearse warm-up
 *   4. aivo.physical-education.8.monitor-with-rpe     (g8) RPE, talk test, and pulse checks (15-s count × 4)
 *   5. aivo.physical-education.6.spot-heat-illness    (g6) heat warning signs → stop, get an adult
 *   6. aivo.physical-education.7.adjust-fitt-element  (g7) change ONE FITT element, read two weeks of records
 *   7. aivo.physical-education.8.create-fitness-plan  (g8) build a few weeks around places the learner can use
 *
 * Safety runs through every activity: effort is okay, pain is not; stop and
 * tell an adult for pain, dizziness, chest pain, or feeling sick; any
 * existing family / care-team health plan comes first; no medical advice.
 * Heart-rate numbers use the common 220 − age ESTIMATE for a 13-year-old
 * (est. max 207; moderate ≈ 50–70% = 104–144 bpm; vigorous ≈ 70–85% =
 * 145–176 bpm) and are always paired with RPE and the talk test, which
 * count just as much (some bodies and medicines change heart rate).
 *
 * Every movement example names a seated or wheelchair option (Amara, a
 * wheelchair-basketball player, is a model planner, not a special case).
 * Levels: STANDARD and SUPPORTED learners work the full investigation;
 * LOW_VERBAL learners answer by single word or tap; NON_VERBAL learners
 * tap/drag every answer; PRE_SYMBOLIC learners take part in facilitator-
 * mediated movement routines with real, age-respectful equipment (a
 * sneaker object cue, playground ball, resistance band, cooling towel,
 * water bottle, red help card) and are assessed on observed choices and
 * participation. Inline-SVG assets are checksum-verified by the floor.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

/** Dev's one-week activity log: day, activity, minutes, RPE, and a minutes bar against a 60-minute line. */
const WEEK_LOG_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 200'><rect x='1' y='1' width='298' height='198' rx='6' fill='#f7f9fc' stroke='#3d6ea5'/><g font-family='sans-serif' font-size='9' fill='#222'><text x='150' y='15' font-size='11' text-anchor='middle' fill='#1d3f61'>Dev's week · Move Club log</text><text x='10' y='32' fill='#555'>Day</text><text x='38' y='32' fill='#555'>Activity</text><text x='178' y='32' text-anchor='end' fill='#555'>Min</text><text x='202' y='32' text-anchor='end' fill='#555'>RPE</text><text x='272' y='32' text-anchor='middle' fill='#555'>60-min line</text><line x1='272' y1='36' x2='272' y2='162' stroke='#d3387f' stroke-dasharray='3 2'/><text x='10' y='48'>Mon</text><text x='38' y='48'>Soccer practice</text><text x='178' y='48' text-anchor='end'>60</text><text x='202' y='48' text-anchor='end'>7</text><rect x='212' y='40' width='60' height='10' fill='#2a7de1'/><text x='10' y='66'>Tue</text><text x='38' y='66'>Brisk dog walk</text><text x='178' y='66' text-anchor='end'>25</text><text x='202' y='66' text-anchor='end'>5</text><rect x='212' y='58' width='25' height='10' fill='#2a7de1'/><text x='10' y='84'>Wed</text><text x='38' y='84'>Soccer practice</text><text x='178' y='84' text-anchor='end'>60</text><text x='202' y='84' text-anchor='end'>7</text><rect x='212' y='76' width='60' height='10' fill='#2a7de1'/><text x='10' y='102'>Thu</text><text x='38' y='102'>Stretching (light)</text><text x='178' y='102' text-anchor='end'>10</text><text x='202' y='102' text-anchor='end'>2</text><rect x='212' y='94' width='10' height='10' fill='#9aa5b1'/><text x='10' y='120'>Fri</text><text x='38' y='120'>Bike to a friend's</text><text x='178' y='120' text-anchor='end'>20</text><text x='202' y='120' text-anchor='end'>5</text><rect x='212' y='112' width='20' height='10' fill='#2a7de1'/><text x='10' y='138'>Sat</text><text x='38' y='138'>Soccer game</text><text x='178' y='138' text-anchor='end'>50</text><text x='202' y='138' text-anchor='end'>8</text><rect x='212' y='130' width='50' height='10' fill='#2a7de1'/><text x='10' y='156'>Sun</text><text x='38' y='156'>Basketball shoot-around</text><text x='178' y='156' text-anchor='end'>35</text><text x='202' y='156' text-anchor='end'>6</text><rect x='212' y='148' width='35' height='10' fill='#2a7de1'/><text x='10' y='178' fill='#1d3f61'>RPE 5 or more = moderate-to-vigorous (counts toward the guideline)</text><text x='10' y='192' fill='#1d3f61'>Youth guideline: 60+ min a day of moderate-to-vigorous = 420+ a week</text></g></svg>`;

/** Effort chart: RPE bands with talk test and a heart-rate column for an example 13-year-old, plus the pulse formula. */
const EFFORT_CHART_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 212'><rect x='1' y='1' width='298' height='210' rx='6' fill='#ffffff' stroke='#3d6ea5'/><g font-family='sans-serif' font-size='9' fill='#222'><text x='150' y='15' font-size='11' text-anchor='middle' fill='#1d3f61'>Effort check chart</text><text x='8' y='28' fill='#555'>RPE</text><text x='40' y='28' fill='#555'>Feels</text><text x='100' y='28' fill='#555'>Talk test</text><text x='200' y='28' fill='#555'>Heart rate*</text><rect x='4' y='31' width='292' height='24' fill='#d8f0dc'/><text x='8' y='47'>0–2</text><text x='40' y='47'>Very light</text><text x='100' y='47'>can sing</text><text x='200' y='47'>—</text><rect x='4' y='55' width='292' height='24' fill='#c3e6c9'/><text x='8' y='71'>3–4</text><text x='40' y='71'>Light</text><text x='100' y='71'>can sing</text><text x='200' y='71'>under 104</text><rect x='4' y='79' width='292' height='24' fill='#fff2b3'/><text x='8' y='95'>5–6</text><text x='40' y='95'>Moderate</text><text x='100' y='95'>can talk, not sing</text><text x='200' y='95'>104–144 bpm</text><rect x='4' y='103' width='292' height='24' fill='#ffd1a6'/><text x='8' y='119'>7–8</text><text x='40' y='119'>Vigorous</text><text x='100' y='119'>a few words only</text><text x='200' y='119'>145–176 bpm</text><rect x='4' y='127' width='292' height='24' fill='#f7b2b2'/><text x='8' y='143'>9–10</text><text x='40' y='143'>All-out</text><text x='100' y='143'>can't talk</text><text x='200' y='143'>not a plan target</text><text x='8' y='166' fill='#1d3f61'>Pulse check: beats counted in 15 seconds × 4 = beats per minute (bpm)</text><text x='8' y='180' fill='#555'>*Example, age 13: estimated max = 220 − 13 = 207 bpm;</text><text x='8' y='192' fill='#555'>moderate ≈ 50–70% of 207, vigorous ≈ 70–85% of 207.</text><text x='8' y='204' fill='#555'>Estimates only. RPE and the talk test count just as much.</text></g></svg>`;

/** The three-part warm-up ladder: raise, mobilize, rehearse — with seated / wheelchair options. */
const WARMUP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 166'><g font-family='sans-serif' font-size='9' fill='#222'><text x='150' y='14' font-size='11' text-anchor='middle' fill='#1d3f61'>3-part warm-up (about 10 minutes)</text><rect x='10' y='22' width='280' height='36' rx='5' fill='#dbeafe' stroke='#2a7de1'/><text x='18' y='37' font-size='10' fill='#1d3f61'>1 RAISE · 3–5 min, easy pace</text><text x='18' y='51'>easy jog, marching, or wheelchair push laps</text><polygon points='150,60 144,66 156,66' fill='#888'/><rect x='10' y='68' width='280' height='36' rx='5' fill='#dcfce7' stroke='#1f9d55'/><text x='18' y='83' font-size='10' fill='#14532d'>2 MOBILIZE · moving (dynamic) stretches</text><text x='18' y='97'>arm circles, leg swings, trunk turns (seated is fine)</text><polygon points='150,106 144,112 156,112' fill='#888'/><rect x='10' y='114' width='280' height='36' rx='5' fill='#fef3c7' stroke='#e8710a'/><text x='18' y='129' font-size='10' fill='#7c2d12'>3 REHEARSE · the real skill, building speed</text><text x='18' y='143'>e.g. partner passes at half speed, then three-quarter</text><text x='150' y='162' text-anchor='middle' fill='#555'>Long still (static) stretches? Save them for the cool-down.</text></g></svg>`;

/** The club heat plan card: warning signs on the left, the four action steps on the right, normal-effort note below. */
const HEAT_PLAN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 190'><g font-family='sans-serif' font-size='9' fill='#222'><text x='150' y='14' font-size='11' text-anchor='middle' fill='#1d3f61'>Move Club heat plan</text><rect x='6' y='22' width='138' height='128' rx='5' fill='#fde2e2' stroke='#c0392b'/><text x='75' y='37' text-anchor='middle' font-size='10' fill='#8b1d1d'>WARNING SIGNS</text><text x='14' y='55'>• dizzy or faint</text><text x='14' y='71'>• headache</text><text x='14' y='87'>• sick to the stomach</text><text x='14' y='103'>• muscle cramps</text><text x='14' y='119'>• confused, acting off</text><text x='14' y='135'>• very weak or tired</text><rect x='156' y='22' width='138' height='128' rx='5' fill='#e0f2fe' stroke='#2a7de1'/><text x='225' y='37' text-anchor='middle' font-size='10' fill='#1d3f61'>DO THIS</text><text x='164' y='55'>1 STOP the activity</text><text x='164' y='73'>2 GET the coach or</text><text x='174' y='85'>nearest adult now</text><text x='164' y='103'>3 STAY with them</text><text x='174' y='115'>in the shade</text><text x='164' y='133'>4 ADULT decides cooling</text><text x='174' y='145'>and calls 911 if needed</text><text x='150' y='168' text-anchor='middle' fill='#555'>Normal effort: breathing hard after a sprint that</text><text x='150' y='181' text-anchor='middle' fill='#555'>settles within a few minutes of rest.</text></g></svg>`;

/** Amara's 4-week plan grid: F / I / T / Type per week with the one changed cell highlighted each week. */
const PLAN_GRID_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 170'><rect x='1' y='1' width='298' height='168' rx='6' fill='#f7f9fc' stroke='#3d6ea5'/><g font-family='sans-serif' font-size='9' fill='#222'><text x='150' y='15' font-size='11' text-anchor='middle' fill='#1d3f61'>Amara's 4-week plan · goal: last a full rec game</text><text x='150' y='29' text-anchor='middle' fill='#555'>Places: rec-center track, school court, home</text><text x='10' y='46' fill='#555'>Week</text><text x='62' y='46' fill='#555'>F (days)</text><text x='112' y='46' fill='#555'>I (RPE)</text><text x='160' y='46' fill='#555'>T (min)</text><text x='204' y='46' fill='#555'>Type</text><rect x='156' y='71' width='40' height='15' fill='#fde68a'/><rect x='58' y='89' width='44' height='15' fill='#fde68a'/><rect x='156' y='107' width='40' height='15' fill='#fde68a'/><text x='10' y='64'>Week 1</text><text x='70' y='64'>3</text><text x='116' y='64'>5–6</text><text x='166' y='64'>20</text><text x='204' y='64'>push laps + band arms</text><text x='10' y='82'>Week 2</text><text x='70' y='82'>3</text><text x='116' y='82'>5–6</text><text x='166' y='82'>25</text><text x='204' y='82'>push laps + band arms</text><text x='10' y='100'>Week 3</text><text x='70' y='100'>4</text><text x='116' y='100'>5–6</text><text x='166' y='100'>25</text><text x='204' y='100'>push laps + band arms</text><text x='10' y='118'>Week 4</text><text x='70' y='118'>4</text><text x='116' y='118'>5–6</text><text x='166' y='118'>30</text><text x='204' y='118'>push laps + band arms</text><rect x='10' y='134' width='12' height='9' fill='#fde68a'/><text x='28' y='142'>= the one thing that changed that week</text><text x='10' y='160' fill='#1d3f61'>Every session: 3-part warm-up · effort check · heat plan</text></g></svg>`;

/** Kenji's two-week record: his plan, the single Time change, and his longest jog before a walk break each session. */
const KENJI_RECORD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 150'><rect x='1' y='1' width='298' height='148' rx='6' fill='#ffffff' stroke='#3d6ea5'/><g font-family='sans-serif' font-size='9' fill='#222'><text x='150' y='15' font-size='11' text-anchor='middle' fill='#1d3f61'>Kenji's two-week record</text><text x='10' y='32'>Plan: Mon / Wed / Fri · RPE 5–6 · 20 min · jog-walk club loop</text><text x='10' y='46' fill='#7c2d12'>Week 2 change: Time 20 → 25 min (nothing else changed)</text><text x='10' y='68' fill='#555'>Longest jog before a walk break (minutes)</text><text x='150' y='86' text-anchor='middle' fill='#555'>Mon</text><text x='200' y='86' text-anchor='middle' fill='#555'>Wed</text><text x='250' y='86' text-anchor='middle' fill='#555'>Fri</text><rect x='10' y='92' width='280' height='18' fill='#eef2f7'/><text x='16' y='105'>Week 1</text><text x='150' y='105' text-anchor='middle'>4</text><text x='200' y='105' text-anchor='middle'>4</text><text x='250' y='105' text-anchor='middle'>5</text><rect x='10' y='112' width='280' height='18' fill='#fef3c7'/><text x='16' y='125'>Week 2</text><text x='150' y='125' text-anchor='middle'>5</text><text x='200' y='125' text-anchor='middle'>6</text><text x='250' y='125' text-anchor='middle'>6</text><text x='10' y='143' fill='#555'>Goal: jog longer before needing a walk break</text></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "pe-health-6-8-fall-2026",
  title: "PE and Health · Grades 6-8 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "pe_health",
  gradeBand: "6",
  skillGraphRefs: ["k12w2-physical-education-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-11-07T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Learners work the full Move Club investigation — reading activity logs, effort charts, records, and plan grids, doing the minute and pulse arithmetic, and finally drawing their own 4-week plan. Every movement example names a seated or wheelchair option, and every session carries the stop-and-tell safety rule.",
      supports: ["read-aloud prompt audio", "log, chart, or plan visual beside every data item", "seated / wheelchair option named for every movement"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Arithmetic and planning are chunked into named steps (find the rows, add, compare) with a worked example first; choice sets are trimmed to three, a calculator is allowed for pulse math, and extra thinking time is always on. Expectations stay at grade level — only the path is scaffolded.",
      supports: ["step-by-step worked example before each item", "reduced choice sets (three on screen)", "calculator allowed for minute and pulse arithmetic"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Prompts shrink to one short instruction with the key row or chart band highlighted; answers are a single word or number (\"three\", \"ease off\") or a tap on a highlighted card. The underlying decision — which FITT part, which zone, stop or keep going — is unchanged.",
      supports: ["single-word or single-number answers accepted", "key row or chart band highlighted on screen"],
      responseModes: ["single_word", "selection", "pointing"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable without speech: tap the log row, drag warm-up cards into order, tap the chart band, drag effort check-ins onto actions, or build the plan grid from tiles. Speech is never required for credit.",
      supports: ["large tap targets on log rows and chart bands", "drag-and-drop card and tile boards with snap-to-slot"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Learning happens through facilitator-mediated movement routines with real, age-respectful equipment: a sneaker as the warm-up object cue, a playground ball and a resistance band as activity choices, a water bottle and cooling towel for breaks, green/red effort cards, and a red help card. Evidence is what the facilitator observes — choices by reach, gaze, or touch; joining each routine phase; anticipating the next phase; using the help card. Equipment is large (no choke-size parts), touch is offered only with the learner's acceptance, and any sign of pain or distress ends the activity.",
      supports: [
        "real-equipment object schedule (sneaker, ball, band, water bottle)",
        "facilitator co-movement script with seated options",
        "observation log of choices and participation for the portfolio",
      ],
      responseModes: ["manipulation", "gesture", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-week-log",
      kind: "inline_svg",
      src: WEEK_LOG_SVG,
      alt: "Dev's one-week Move Club log. Mon soccer practice 60 min RPE 7; Tue brisk dog walk 25 min RPE 5; Wed soccer practice 60 min RPE 7; Thu light stretching 10 min RPE 2; Fri bike to a friend's 20 min RPE 5; Sat soccer game 50 min RPE 8; Sun basketball shoot-around 35 min RPE 6. A bar for each day's minutes reaches a dashed 60-minute line only on Monday and Wednesday. Notes: RPE 5 or more counts as moderate-to-vigorous; youth guideline 60+ minutes a day, 420+ a week.",
    },
    {
      id: "img-effort-chart",
      kind: "inline_svg",
      src: EFFORT_CHART_SVG,
      alt: "Effort check chart with five colored bands. RPE 0–2 very light, can sing. RPE 3–4 light, can sing, heart rate under 104. RPE 5–6 moderate, can talk but not sing, 104–144 bpm. RPE 7–8 vigorous, only a few words, 145–176 bpm. RPE 9–10 all-out, can't talk, not a plan target. Pulse check: beats in 15 seconds times 4 equals beats per minute. Heart-rate example for age 13: estimated max 220 minus 13 equals 207; moderate about 50–70% and vigorous about 70–85% of 207; estimates only, RPE and talk test count just as much.",
    },
    {
      id: "img-warmup",
      kind: "inline_svg",
      src: WARMUP_SVG,
      alt: "A three-step warm-up ladder, about 10 minutes. Step 1 RAISE: 3–5 minutes at an easy pace — easy jog, marching, or wheelchair push laps. Step 2 MOBILIZE: moving stretches — arm circles, leg swings, trunk turns, seated is fine. Step 3 REHEARSE: the real skill at building speed, such as partner passes at half then three-quarter speed. Footer: save long still stretches for the cool-down.",
    },
    {
      id: "img-heat-plan",
      kind: "inline_svg",
      src: HEAT_PLAN_SVG,
      alt: "The Move Club heat plan card. Warning signs: dizzy or faint, headache, sick to the stomach, muscle cramps, confused or acting off, very weak or tired. Do this: 1 stop the activity; 2 get the coach or nearest adult now; 3 stay with them in the shade; 4 the adult decides cooling and calls 911 if needed. Note: breathing hard after a sprint that settles within a few minutes of rest is normal effort.",
    },
    {
      id: "img-plan-grid",
      kind: "inline_svg",
      src: PLAN_GRID_SVG,
      alt: "Amara's 4-week plan, goal: last a full rec game; places: rec-center track, school court, home. Week 1: 3 days, RPE 5–6, 20 minutes, push laps plus band arm work. Week 2: 3 days, RPE 5–6, 25 minutes (time highlighted). Week 3: 4 days (frequency highlighted), RPE 5–6, 25 minutes. Week 4: 4 days, RPE 5–6, 30 minutes (time highlighted). Highlight means the one thing that changed that week. Every session: 3-part warm-up, effort check, heat plan.",
    },
    {
      id: "img-kenji-record",
      kind: "inline_svg",
      src: KENJI_RECORD_SVG,
      alt: "Kenji's two-week record. Plan: Monday, Wednesday, Friday; RPE 5–6; 20 minutes; jog-walk club loop. Week 2 change: time 20 to 25 minutes, nothing else changed. Longest jog before a walk break, in minutes — Week 1: Mon 4, Wed 4, Fri 5. Week 2: Mon 5, Wed 6, Fri 6. Goal: jog longer before needing a walk break.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "peh-68-inst-01",
      title: "The Move Plan: describing a week with FITT",
      skillId: "aivo.physical-education.6.describe-week-fitt",
      type: "narration",
      phase: "instruction",
      prompt:
        "Welcome to the Northside Move Club. Over this unit you will build your own 4-week Move Plan — and planners use a tool called FITT. Frequency is how many days you move. Intensity is how hard it feels (we use RPE, a 0–10 effort scale). Time is how many minutes each session lasts. Type is what kind of movement it is. Look at Dev's log: Monday's soccer practice is Type = soccer, Time = 60 minutes, Intensity = RPE 7, and it is one of the days that counts toward his Frequency. Club ground rule before we go further: effort is okay, pain is not. Stop and tell an adult if you feel pain, dizziness, chest pain, trouble breathing that does not settle, or feel sick — and if your family or care team already gave you a health plan, your Move Plan follows it.",
      difficulty: "intro",
      assetRefs: ["img-week-log"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "FITT: how often, how hard, how long, what kind. Point to Dev's Monday row. Rule: pain or dizzy? Stop and tell.",
            responseMode: "pointing",
            supports: ["Monday row highlights as each FITT letter is named", "stop-and-tell rule shown as an icon card"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: introduce the club routine with a real-object schedule on the table — a sneaker (warm-up), a playground ball (activity), and a water bottle (break). Hand the learner each object as that part of a short session begins and do a minute of it together (seated is fine). Repeat the same order each session. Observe whether the learner looks at, reaches for, or holds the next object before you offer it; stop at any sign of pain or distress.",
            responseMode: "manipulation",
            supports: ["sneaker / ball / water-bottle object schedule in a fixed order", "same routine every session so anticipation can be observed"],
          },
        },
      },
    },
    {
      id: "peh-68-inst-02",
      title: "Reading a log against the 60-minute guideline",
      skillId: "aivo.physical-education.6.log-sixty-minutes",
      type: "narration",
      phase: "instruction",
      prompt:
        "US physical activity guidelines suggest young people get at least 60 minutes of moderate-to-vigorous activity every day — that adds up to 420 minutes across a week. On our club scale, RPE 5 or more is moderate-to-vigorous. So to read a log, first find the rows at RPE 5 or more, then add their minutes. Dev's Thursday stretching (RPE 2) is still good for his body, but it is light, so it does not count toward the 60. Any activity counts when it reaches moderate effort: wheelchair pushing, arm-cycling, swimming, dance, or walking your dog briskly. The guideline is a target to build toward — not a grade, and not a reason to compare yourself with anyone else.",
      difficulty: "intro",
      assetRefs: ["img-week-log"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Each day's bar lights up with its minutes. The pink dashed line is 60 minutes. Tap each day whose bar reaches the line.",
            responseMode: "pointing",
            supports: ["bars animate one day at a time", "60-minute line is high-contrast"],
          },
        },
      },
    },
    {
      id: "peh-68-inst-03",
      title: "Checking effort: RPE, talk test, and pulse",
      skillId: "aivo.physical-education.8.monitor-with-rpe",
      type: "narration",
      phase: "instruction",
      prompt:
        "A plan names an effort range, and during a session you check whether you are in it. Three checks, all on the chart. RPE: rate how hard it feels from 0 to 10. Talk test: if you can sing, it is light; if you can talk but not sing, it is moderate (RPE 5–6); if you can only get out a few words, it is vigorous (RPE 7–8). Pulse: count beats at your wrist or neck for 15 seconds and multiply by 4, because 15 seconds is one quarter of a minute — 34 beats × 4 = 136 beats per minute. For a 13-year-old, the common estimate is max = 220 − 13 = 207, which puts moderate at about 104–144 bpm. That formula is only an estimate, and some bodies and medicines change heart rate, so RPE and the talk test count just as much. If you are below your range, pick up the pace a little; above it, ease off.",
      difficulty: "intro",
      assetRefs: ["img-effort-chart"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "How hard does it feel, 0 to 10? Moderate is 5–6: you can talk, not sing. Say your number.",
            responseMode: "single_word",
            supports: ["chart bands read aloud one at a time", "single-number answer accepted"],
          },
          NON_VERBAL: {
            prompt:
              "The chart bands light up from easy to all-out. Tap the moderate band — the one where you can talk but not sing.",
            responseMode: "pointing",
            supports: ["colored bands are large tap targets", "talk-test icon on each band"],
          },
        },
      },
    },
    {
      id: "peh-68-inst-04",
      title: "One change at a time: how a plan grows",
      skillId: "aivo.physical-education.7.adjust-fitt-element",
      type: "narration",
      phase: "instruction",
      prompt:
        "Here is Amara's 4-week plan. She plays wheelchair basketball at the rec center, and her goal is to last a full rec game. Notice the highlighted boxes: each week she changes only ONE FITT element. Week 1 to Week 2, Time goes from 20 to 25 minutes. Week 2 to Week 3, Frequency goes from 3 to 4 days. Week 3 to Week 4, Time goes from 25 to 30. Why only one? Because when her records change, she knows which change caused it. Planners record each session, look at two weeks of records after a change, and then decide: keep it, undo it, or try a different element.",
      difficulty: "intro",
      assetRefs: ["img-plan-grid"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Watch the plan grid: each week, one box lights up — the one thing that changed. Tap the lit box in Week 3.",
            responseMode: "pointing",
            supports: ["changed cell pulses for each week in turn", "grid cells are large tap targets"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "peh-68-guided-01",
      title: "Match FITT to Dev's week",
      skillId: "aivo.physical-education.6.describe-week-fitt",
      type: "match",
      phase: "guided_practice",
      prompt:
        "Let's describe Dev's whole week together. Use only the six days at RPE 5 or more. Frequency: count those days. Intensity: read their RPE numbers. Time: find the shortest and longest sessions. Type: list the kinds of movement. Match each FITT letter to the description of Dev's week.",
      difficulty: "core",
      assetRefs: ["img-week-log"],
      choices: [
        { id: "f", label: "Frequency", value: "6 days at moderate-to-vigorous effort" },
        { id: "i", label: "Intensity", value: "RPE 5 to 8" },
        { id: "t", label: "Time", value: "20 to 60 minutes per session" },
        { id: "type", label: "Type", value: "soccer, walking, biking, basketball" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag each letter card — F, I, T, Type — onto the part of Dev's log it describes: the day count, the RPE column, the minutes column, or the activity names.",
            responseMode: "manipulation",
            supports: ["log columns outlined as drop zones", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: work on Type — what kind of movement. Hold a resistance band in one hand and a playground ball in the other, at the learner's midline. Say 'band or ball?' and wait. Honor any reach, gaze, or touch as the choice, then do one minute of that activity together (band pulls or ball rolls, seated is fine). Repeat across sessions and observe whether the learner's choice is consistent — that preference becomes the Type in their plan.",
            responseMode: "eye_gaze",
            supports: ["two real activity choices held at midline", "choice honored immediately with one minute of the activity"],
          },
        },
      },
    },
    {
      id: "peh-68-guided-02",
      title: "Add Dev's moderate-to-vigorous minutes",
      skillId: "aivo.physical-education.6.log-sixty-minutes",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's total Dev's week step by step. Step 1: cross out Thursday — RPE 2 is light. Step 2: add the six other days: 60 + 25 + 60 + 20 + 50 + 35. Step 3: check your sum by adding in a different order (60 + 60 + 50 first, then 25 + 20 + 35). What is Dev's weekly moderate-to-vigorous total?",
      difficulty: "core",
      assetRefs: ["img-week-log"],
      choices: [
        { id: "250", label: "250 minutes", correct: true },
        { id: "260", label: "260 minutes", correct: false },
        { id: "420", label: "420 minutes", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Skip Thursday (light). Add the other six days. Tap the total: 250 or 260.",
            responseMode: "selection",
            supports: ["Thursday row greyed out", "running total shown as each row is tapped"],
          },
        },
      },
    },
    {
      id: "peh-68-guided-03",
      title: "Build the club warm-up",
      skillId: "aivo.physical-education.7.design-lead-warmup",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "Coach Okafor explains how a warm-up builds toward the activity. First you RAISE your heart rate and body temperature with easy movement. Then you MOBILIZE joints with moving stretches. Last you REHEARSE the actual skill, starting slow and building speed. Today's session is partner passing. Drag the three warm-up cards into the order that prepares the group for it.",
      difficulty: "core",
      assetRefs: ["img-warmup"],
      choices: [
        { id: "raise", label: "4 minutes of easy jogging, marching, or wheelchair push laps", value: "slot-1" },
        { id: "mobilize", label: "Arm circles, leg swings, and trunk turns (standing or seated)", value: "slot-2" },
        { id: "rehearse", label: "Partner passes at half speed, then three-quarter speed", value: "slot-3" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Three picture cards: an easy jog or push lap, arm circles, a partner pass. Drag them onto steps 1, 2, and 3 of the warm-up ladder.",
            responseMode: "manipulation",
            supports: ["picture card for each warm-up part", "ladder steps are snap-to-slot drop zones"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hand the learner the sneaker object cue to start the warm-up, then lead three phases to a steady beat. Raise: two minutes of slow marching or arm swinging, seated or standing. Mobilize: big arm circles and gentle trunk turns side by side (offer hand-over-hand only if the learner accepts touch). Rehearse: roll a playground ball back and forth. Observe whether the learner joins each phase and reaches toward the ball as the mobilize phase ends.",
            responseMode: "gesture",
            supports: ["sneaker object cue that always starts the warm-up", "same three-phase order to the same beat every session"],
          },
        },
      },
    },
    {
      id: "peh-68-guided-04",
      title: "Pulse math with Dev",
      skillId: "aivo.physical-education.8.monitor-with-rpe",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Dev is 13 and planned a moderate session. Right after a jog lap he counts 33 beats in 15 seconds. Let's work it together. Step 1: a minute has four 15-second quarters, so multiply by 4. Step 2: find that number in the heart-rate column of the chart. What is his heart rate, and which zone is it in?",
      difficulty: "core",
      assetRefs: ["img-effort-chart"],
      choices: [
        { id: "132-mod", label: "132 bpm — inside the moderate zone (104–144)", correct: true },
        { id: "132-vig", label: "132 bpm — inside the vigorous zone (145–176)", correct: false },
        { id: "198", label: "198 bpm — above every zone on the chart", correct: false },
        { id: "48", label: "48 bpm — below the moderate zone", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          SUPPORTED: {
            prompt:
              "Dev (13) counted 33 beats in 15 seconds. Use the calculator: 33 × 4. Then put your finger on the 104–144 row and the 145–176 row. Which choice matches?",
            responseMode: "selection",
            supports: ["calculator allowed", "three choices on screen"],
          },
          LOW_VERBAL: {
            prompt: "33 beats × 4 = ? Tap the number: 132 or 48. Then tap its band on the chart.",
            responseMode: "selection",
            supports: ["multiplication shown as four groups of 33", "chart bands are tap targets"],
          },
        },
      },
    },
    {
      id: "peh-68-guided-05",
      title: "Heat plan: warning sign or normal effort?",
      skillId: "aivo.physical-education.6.spot-heat-illness",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Coach Okafor walks the club through the heat plan card before an outdoor practice in early September. Hard effort feels uncomfortable — that is normal. A warning sign is different: it means the body is struggling with heat, and the plan says stop and get an adult. Halfway through practice, your teammate Mateo is showing several things. Tap EVERY one that is a warning sign on the card.",
      difficulty: "core",
      assetRefs: ["img-heat-plan"],
      choices: [
        { id: "dizzy", label: "Says he feels dizzy", correct: true },
        { id: "headache-sick", label: "Has a headache and feels sick to his stomach", correct: true },
        { id: "confused", label: "Seems confused about which drill the group is on", correct: true },
        { id: "breathing", label: "Was breathing hard right after a sprint, and it settled after a couple of minutes of rest", correct: false },
        { id: "tired-legs", label: "Says his legs feel tired at the end of a long practice, and otherwise feels fine", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Dizzy, or breathing hard that settles? Tap the warning sign.",
            responseMode: "selection",
            supports: ["two cards at a time", "picture icon matching the heat-plan card"],
          },
          NON_VERBAL: {
            prompt:
              "Look at the warning-signs side of the card. Tap each picture of Mateo that matches a warning sign.",
            responseMode: "pointing",
            supports: ["picture cards of each sign", "warning-signs column highlighted"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: practice the get-help routine. Keep a large red help card within the learner's reach. A second adult acts out a heat sign — sits down, fans their face, and holds their head. Model handing the red card to the coach, who responds right away. Repeat the scene and wait; honor any reach toward, touch of, or hand-off of the red card as the learner getting help. Record how much prompting was needed.",
            responseMode: "manipulation",
            supports: ["large red help card always within reach", "modeled hand-off with an immediate adult response"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "peh-68-indep-01",
      title: "How far from the guideline?",
      skillId: "aivo.physical-education.6.log-sixty-minutes",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "On your own: using Dev's log, how many days reach 60 moderate-to-vigorous minutes by themselves, and how many more moderate-to-vigorous minutes would his week need to reach the 420-minute weekly guideline?",
      difficulty: "core",
      assetRefs: ["img-week-log"],
      choices: [
        { id: "2-170", label: "2 days; 170 more minutes", correct: true },
        { id: "2-160", label: "2 days; 160 more minutes", correct: false },
        { id: "3-170", label: "3 days; 170 more minutes", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which days reach the 60 line? Tap each one.",
            responseMode: "selection",
            supports: ["day rows are tap targets", "60-minute line highlighted"],
          },
          NON_VERBAL: {
            prompt:
              "Tap every day whose bar touches the 60 line. Then drag the 420 weekly-goal bar next to Dev's 250 bar and tap the gap between them.",
            responseMode: "pointing",
            supports: ["bar comparison tool with a tappable gap", "60-minute line high-contrast"],
          },
        },
      },
    },
    {
      id: "peh-68-indep-02",
      title: "Lucía's effort check-ins",
      skillId: "aivo.physical-education.8.monitor-with-rpe",
      type: "match",
      phase: "independent_practice",
      prompt:
        "Lucía's plan for today's dance-cardio session is RPE 5–6. She checks in three times. Use the chart's talk test and RPE bands to match each check-in to what she should do next.",
      difficulty: "core",
      assetRefs: ["img-effort-chart"],
      choices: [
        { id: "ten", label: "10-minute check: RPE 4, she can still sing along", value: "Pick up the pace a little" },
        { id: "twenty", label: "20-minute check: RPE 6, she can talk but not sing", value: "Keep going as planned" },
        { id: "thirty", label: "30-minute check: RPE 8, only a few words at a time", value: "Ease off until she is back at 5–6" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Plan: 5–6. She feels 8. Say one: faster, same, or easier.",
            responseMode: "single_word",
            supports: ["one check-in shown at a time", "three word cards: faster / same / easier"],
          },
          NON_VERBAL: {
            prompt:
              "Drag each check-in card onto an arrow: up arrow (pick up the pace), flat arrow (keep going), down arrow (ease off).",
            responseMode: "manipulation",
            supports: ["arrow drop zones with icons", "each check-in card colored to match its chart band"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: do two short movement bouts together — one minute of slow arm swings or marching to slow music, then one minute to faster music (seated is fine). After each bout, hold up a green 'easy' card and a red 'hard' card and wait for a look, reach, or touch. If the learner picks red, slow the music for the next bout; if green, keep it. Observe whether choices match the tempo and whether the learner uses the cards to change the pace. Stop at any sign of pain or distress.",
            responseMode: "eye_gaze",
            supports: ["green / red effort cards at eye level", "music tempo changed in response to the learner's choice"],
          },
        },
      },
    },
    {
      id: "peh-68-indep-03",
      title: "Read Kenji's Frequency",
      skillId: "aivo.physical-education.6.describe-week-fitt",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Look at the plan line at the top of Kenji's record. Say the Frequency of his plan in days per week.",
      expectedAnswer: "3|three|3 days|three days|3 days a week|three days a week|3 times a week|three times a week",
      difficulty: "core",
      assetRefs: ["img-kenji-record"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Kenji moves Monday, Wednesday, Friday. How many days? Say one number.",
            responseMode: "single_word",
            supports: ["the three day names highlighted", "single-number answer accepted"],
          },
        },
      },
    },
    {
      id: "peh-68-indep-04",
      title: "Which moves belong in MOBILIZE?",
      skillId: "aivo.physical-education.7.design-lead-warmup",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "You are planning step 2 of the warm-up — MOBILIZE — for Friday's basketball session. Tap EVERY move that fits this step.",
      difficulty: "core",
      assetRefs: ["img-warmup"],
      choices: [
        { id: "arm-circles", label: "Arm circles, small to big", correct: true },
        { id: "leg-swings", label: "Leg swings holding a wall, or seated knee lifts", correct: true },
        { id: "trunk-turns", label: "Trunk turns, standing or seated", correct: true },
        { id: "static-hold", label: "Holding a toe-touch stretch still for 45 seconds", correct: false },
        { id: "all-out", label: "An all-out sprint from the very first second", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Picture cards show five moves. Tap each one that is a MOVING stretch — the kind on step 2 of the ladder.",
            responseMode: "pointing",
            supports: ["short looping animation on each card shows moving vs. still", "step 2 of the ladder highlighted"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner a large, soft ribbon wand (no small parts) and model slow, big arm circles with your own wand, side by side, seated or standing. Then pause holding your wand still. Observe whether the learner imitates the moving circles, keeps moving while you pause, or copies the stillness, and note how many circles they make on their own.",
            responseMode: "gesture",
            supports: ["matching ribbon wands for facilitator and learner", "model-then-pause imitation routine"],
          },
        },
      },
    },
    {
      id: "peh-68-indep-05",
      title: "Did Kenji's change work?",
      skillId: "aivo.physical-education.7.adjust-fitt-element",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Kenji changed one FITT element in Week 2. Compare his two weeks of records. Which conclusion is the most honest reading of the data?",
      difficulty: "stretch",
      assetRefs: ["img-kenji-record"],
      choices: [
        {
          id: "helping",
          label: "His longest jog grew from 4–5 minutes to 5–6 minutes, so the Time change looks like it is helping; keep it and keep recording",
          correct: true,
        },
        {
          id: "two-changes",
          label: "He changed two FITT elements at once, so there is no way to tell what caused anything",
          correct: false,
        },
        {
          id: "failed",
          label: "The change failed, because he still needs walk breaks",
          correct: false,
        },
        {
          id: "double-all",
          label: "It worked, so next week he should double all four FITT elements",
          correct: false,
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "peh-68-form-01",
      title: "Check: find the Time",
      skillId: "aivo.physical-education.6.describe-week-fitt",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Quick check. Leila's plan card says: 'Laps at the community pool · 3 days a week · 40 minutes each time · RPE 6.' Which part of her plan is the TIME?",
      difficulty: "core",
      choices: [
        { id: "40", label: "40 minutes each time", correct: true },
        { id: "3-days", label: "3 days a week", correct: false },
        { id: "rpe6", label: "RPE 6", correct: false },
        { id: "laps", label: "Laps at the community pool", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Time means minutes. Tap Leila's Time: '40 minutes' or '3 days'.",
            responseMode: "selection",
            supports: ["two cards only", "clock icon on the Time card"],
          },
          NON_VERBAL: {
            prompt:
              "Leila's four plan cards each have an icon: calendar, gauge, clock, swimmer. Tap the card that answers 'how long each time?'",
            responseMode: "pointing",
            supports: ["FITT icon on every card", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "peh-68-form-02",
      title: "Check: is Lucía in her zone?",
      skillId: "aivo.physical-education.8.monitor-with-rpe",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Lucía is 13 and planned a moderate session. Midway through, she counts 30 beats in 15 seconds. Using the chart, what is her heart rate and what should she do?",
      difficulty: "core",
      assetRefs: ["img-effort-chart"],
      choices: [
        { id: "120-keep", label: "120 bpm — in her planned moderate zone, so she keeps her pace", correct: true },
        { id: "45", label: "45 bpm — below her zone, so she should speed up a lot", correct: false },
        { id: "180", label: "180 bpm — above her zone, so she should slow down", correct: false },
        { id: "30", label: "30 bpm — too low to be safe, so she should stop", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Lucía's 30 beats appear as four stacks of 30. Tap the total, then tap the chart band it falls in.",
            responseMode: "pointing",
            supports: ["four-quarters visual for × 4", "chart bands are large tap targets"],
          },
        },
      },
    },
    {
      id: "peh-68-form-03",
      title: "Check: what do you do first?",
      skillId: "aivo.physical-education.6.spot-heat-illness",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "It is a 90°F afternoon at the outdoor court. Twenty minutes into a passing drill, your partner Jordan stops and says he is dizzy and feels sick to his stomach. Using the heat plan card, what do you do FIRST?",
      difficulty: "core",
      assetRefs: ["img-heat-plan"],
      choices: [
        {
          id: "stop-get-adult",
          label: "Stop the drill, get Coach Okafor or the nearest adult right away, and stay with Jordan in the shade",
          correct: true,
        },
        { id: "push-through", label: "Tell him to finish the drill, since hard effort is supposed to feel bad", correct: false },
        { id: "alone", label: "Send him to sit by himself in the shade while you finish the drill", correct: false },
        { id: "energy-drink", label: "Give him your energy drink and tell him he will feel better soon", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Jordan is dizzy in the heat. Say one: stop, or keep going?",
            responseMode: "single_word",
            supports: ["stop / keep-going picture cards", "heat-plan steps read aloud"],
          },
          NON_VERBAL: {
            prompt:
              "Jordan is dizzy. Tap the picture that shows step 1 and step 2 of the heat plan: stopping and getting the coach.",
            responseMode: "pointing",
            supports: ["four picture cards of possible actions", "heat-plan DO THIS column highlighted"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: after a short movement bout, say 'too hot — break' and offer two choices on a tray: a water bottle with a cooling towel, or the playground ball. Model moving to the shade or rest area with the water and towel. Repeat on later sessions and observe whether the learner chooses the cool-down items or moves to the rest area when the 'too hot' cue is given.",
            responseMode: "manipulation",
            supports: ["water bottle and cooling towel as the break objects", "consistent 'too hot — break' cue and rest area"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "peh-68-reteach-01",
      title: "Reteach: calendar vs. clock",
      skillId: "aivo.physical-education.6.describe-week-fitt",
      type: "narration",
      phase: "reteach",
      prompt:
        "If the check tripped you up, the usual mix-up is Frequency versus Time, so here is a different way to see it. Frequency lives on a CALENDAR: you count boxes — how many days. Time lives on a CLOCK: you read minutes — how long one session lasts. In Leila's card, '3 days a week' is calendar language, so it is Frequency; '40 minutes each time' is clock language, so it is Time. Try it on Dev's log: count the calendar boxes at RPE 5 or more — 6 days, that is his Frequency. Now read one box's clock — Monday says 60 minutes, that is the Time of that session.",
      difficulty: "intro",
      assetRefs: ["img-week-log"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Days = Frequency. Minutes = Time. Monday's 60: days or minutes? Say one word.",
            responseMode: "single_word",
            supports: ["calendar and clock icons beside the log", "one-word answer accepted"],
          },
          NON_VERBAL: {
            prompt:
              "A calendar icon and a clock icon sit beside Dev's log. Drag the calendar onto the day column and the clock onto the minutes column.",
            responseMode: "manipulation",
            supports: ["calendar and clock drag icons", "log columns outlined as drop zones"],
          },
        },
      },
    },
    {
      id: "peh-68-reteach-02",
      title: "Reteach: why times 4?",
      skillId: "aivo.physical-education.8.monitor-with-rpe",
      type: "narration",
      phase: "reteach",
      prompt:
        "If your pulse-check answer added 15, multiplied by 6, or skipped multiplying, this is for you. Here is the idea slowly. You counted for 15 seconds. A minute is 60 seconds, which is four 15-second pieces. So if Lucía's heart beat 30 times in one piece, it beats about 30 + 30 + 30 + 30 = 120 times in a whole minute. That is why we multiply by 4 — never add 15. (Multiplying by 6 only works if you count for 10 seconds.) Then do a sense check: a heart rate during moderate activity should land in the chart's 104–144 row for a 13-year-old, not at 30 or 45. And if counting is hard for you, the talk test and RPE are just as valid.",
      difficulty: "intro",
      assetRefs: ["img-effort-chart"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "15 seconds, four times, makes one minute. 30 beats, four times, makes 120. Tap the 120 band on the chart.",
            responseMode: "pointing",
            supports: ["four-pieces-of-a-minute visual", "chart band highlighted when tapped"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: help the learner notice their own heartbeat. Before movement, place a heart-rate display wristband on the learner (or, if they accept touch, guide their hand to their chest) and let them watch or feel the slow beat. Do one minute of brisk arm swinging or marching together, seated if needed, then check again. Observe whether the learner reacts to the faster beat — looking at the display, touching their chest, or a change in expression.",
            responseMode: "gesture",
            supports: ["heart-rate display wristband with a flashing beat", "before / after movement comparison"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "peh-68-trans-01",
      title: "When the gym closes",
      skillId: "aivo.physical-education.8.create-fitness-plan",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New situation: the rec center gym closes for two weeks for floor repairs, right when Amara's plan says 4 days, RPE 5–6, 30 minutes of push laps and band arm work there. A good plan works with places you can actually use. Which change keeps her plan going?",
      difficulty: "stretch",
      assetRefs: ["img-plan-grid"],
      choices: [
        {
          id: "swap-place",
          label: "Move the sessions to the paved park loop and her driveway for push laps, with band arm work at home — still 4 days, RPE 5–6, 30 minutes",
          correct: true,
        },
        { id: "pause", label: "Pause the plan for two weeks and restart when the gym reopens", correct: false },
        { id: "cram", label: "Do two 60-minute sessions at RPE 9 to make up the time", correct: false },
        { id: "same-place", label: "Keep every part of the plan the same and go to the rec center anyway", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The rec center picture has a CLOSED sign. Tap the place card Amara can still use for her sessions: park loop, closed gym, or nowhere.",
            responseMode: "selection",
            supports: ["place picture cards", "closed sign on the gym card"],
          },
        },
      },
    },
    {
      id: "peh-68-trans-02",
      title: "Lead a warm-up for a new activity",
      skillId: "aivo.physical-education.7.design-lead-warmup",
      type: "voice",
      phase: "transfer",
      prompt:
        "The school's Unified Sports club asks you to lead the warm-up before its first ultimate frisbee practice. The group includes players who run and a player who uses a wheelchair. Say your three warm-up parts in order, give one move and one short cue the group could follow for each, and name a seated or wheelchair option for at least one part.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-warmup"],
      rubric: {
        criteria: [
          {
            id: "sequence-purpose",
            description: "Orders raise → mobilize → rehearse, with a move for each that fits its purpose",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names fewer than three parts, or puts the sport skill or a static stretch first." },
              { score: 2, label: "Developing", descriptor: "Names three parts in order, but one move does not fit its part (e.g. a still hold as the mobilize move)." },
              { score: 3, label: "Secure", descriptor: "Names three parts in order, and each move fits: easy pulse-raiser, a moving stretch, and a frisbee-specific skill at building speed." },
            ],
          },
          {
            id: "cues-access",
            description: "Gives followable cues and includes an access option",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no cues and no seated or wheelchair option." },
              { score: 2, label: "Developing", descriptor: "Gives a cue for at least one part, or an access option, but not both." },
              { score: 3, label: "Secure", descriptor: "Gives a short cue for each part (e.g. 'easy pace, you can still chat') and names a specific seated or wheelchair option." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Frisbee warm-up. Say the three parts in order. One word each: raise, mobilize, rehearse.",
            responseMode: "single_word",
            supports: ["warm-up ladder with picture cues", "one word per part accepted"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at the new frisbee space, hand the learner the same sneaker object cue used for every club warm-up and wait. Observe whether the learner starts the arm-swing or marching routine on their own in the new place. Then lead the three phases together, finishing with gently tossing or rolling a soft foam disc back and forth. Note which phases the learner starts without a model.",
            responseMode: "gesture",
            supports: ["the familiar sneaker object cue carried to a new place", "soft foam disc for the rehearse phase"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "peh-68-summ-01",
      title: "Read Amara's progression",
      skillId: "aivo.physical-education.7.adjust-fitt-element",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "End-of-unit check. On Amara's plan grid, between Week 2 and Week 3, which FITT element did she change, and why does changing only one element at a time help her?",
      difficulty: "stretch",
      assetRefs: ["img-plan-grid"],
      choices: [
        {
          id: "freq",
          label: "Frequency, from 3 to 4 days — with one change, her records show what that change did",
          correct: true,
        },
        {
          id: "time",
          label: "Time, from 25 to 30 minutes — with one change, her records show what that change did",
          correct: false,
        },
        {
          id: "int-type",
          label: "Intensity and Type — changing several things at once makes progress faster",
          correct: false,
        },
        {
          id: "freq-locked",
          label: "Frequency, from 3 to 4 days — once one element changes, the others can never change",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "read-grid",
            description: "Reads the plan grid to identify the changed element between two named weeks",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Picks an element that did not change between Week 2 and Week 3." },
              { score: 2, label: "Developing", descriptor: "Picks a real change but from the wrong pair of weeks (Week 3 to 4)." },
              { score: 3, label: "Secure", descriptor: "Identifies Frequency, 3 to 4 days, between Week 2 and Week 3." },
            ],
          },
          {
            id: "one-change-reason",
            description: "Explains why one change at a time matters (follow-up talk turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no reason, or says more changes at once is better." },
              { score: 2, label: "Developing", descriptor: "Says one change is 'safer' or 'easier' without linking it to reading the records." },
              { score: 3, label: "Secure", descriptor: "Explains that with one change, a difference in the records can be traced to that change." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "peh-68-summ-02",
      title: "Draw your 4-week Move Plan",
      skillId: "aivo.physical-education.8.create-fitness-plan",
      type: "draw",
      phase: "summative",
      prompt:
        "Your capstone. Draw your own 4-week Move Plan grid like Amara's. Pick a goal about something you want to DO or ENJOY (more energy for practice, keeping up on a family hike, learning a dance routine) — not about how your body looks. Fill in F, I, T, and Type for Weeks 1–4 using movements you like and places you can really use, and change only one element each week. Add a safety strip: your 3-part warm-up, your planned effort range, and when you would stop and tell an adult.",
      difficulty: "stretch",
      assetRefs: ["img-plan-grid"],
      rubric: {
        criteria: [
          {
            id: "fitt-complete",
            description: "Every week has a complete, realistic F, I, T, and Type using places the learner can use",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Grid is missing two or more FITT elements, or names places or equipment the learner cannot get to." },
              { score: 2, label: "Developing", descriptor: "All four elements appear, but one week is incomplete or the intensity is outside a sustainable range (e.g. RPE 9–10 planned)." },
              { score: 3, label: "Secure", descriptor: "All four weeks list F, I, T, and Type, with a planned RPE range of 5–8 and named places the learner actually has." },
            ],
          },
          {
            id: "progression",
            description: "Progresses gradually by changing one element per week toward an ability- or enjoyment-based goal",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No change across weeks, or several elements change at once with big jumps." },
              { score: 2, label: "Developing", descriptor: "Changes are gradual, but at least one week changes more than one element, or the goal is unclear." },
              { score: 3, label: "Secure", descriptor: "Exactly one element changes each week in a small step, and the goal names something to do or enjoy." },
            ],
          },
          {
            id: "safety-strip",
            description: "Includes the warm-up, effort range, and stop-and-tell rule",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No safety strip, or only one item." },
              { score: 2, label: "Developing", descriptor: "Two of the three safety items are present." },
              { score: 3, label: "Secure", descriptor: "Lists a 3-part warm-up, an effort range to check during sessions, and stop-and-tell signs (pain, dizziness, feeling sick, heat warning signs)." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          SUPPORTED: {
            prompt:
              "Build your plan one row at a time. Start from Week 1 with a filled-in example row to edit: pick your Type, then F, I, and T. For Weeks 2–4, copy the row above and change just one box. Finish with the safety strip checklist.",
            responseMode: "drawing",
            supports: ["partly filled planning grid template", "safety-strip checklist with three boxes"],
          },
          NON_VERBAL: {
            prompt:
              "Build your plan grid from tiles: drag an activity tile, a days tile, an effort-color tile, and a minutes tile into each week. Each week, swap just one tile. Then drag the warm-up, effort-check, and stop-sign tiles into the safety strip.",
            responseMode: "manipulation",
            supports: ["tile palette replaces freehand drawing", "grid with snap-to-cell drop zones"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: build the learner's plan from their choices over a week of sessions. Each session, offer two real activity options (for example the playground ball and the resistance band), honor the chosen one, run it for the minutes shown on a visual timer, and offer the green/red effort cards afterward. Photograph each chosen item onto a weekly plan board. Record choices, minutes, and effort-card responses; the photo board and log are the plan evidence.",
            responseMode: "manipulation",
            supports: ["photo plan board built from the learner's real choices", "visual timer and green/red effort cards each session"],
          },
        },
      },
    },
    {
      id: "peh-68-summ-03",
      title: "Read Dev's session check-ins",
      skillId: "aivo.physical-education.8.monitor-with-rpe",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Dev (13) planned a moderate session: 104–144 bpm. He did three 15-second pulse counts: 26 beats at 10 minutes, 38 beats at 20 minutes, and 34 beats at 30 minutes. Which check-in was outside his planned range, and what should he have done?",
      difficulty: "stretch",
      assetRefs: ["img-effort-chart"],
      choices: [
        {
          id: "twenty-high",
          label: "The 20-minute check: 38 × 4 = 152 bpm is above 144, so he eases his pace until he is back in range (RPE 5–6)",
          correct: true,
        },
        {
          id: "ten-low",
          label: "The 10-minute check: 26 × 4 = 104 bpm is below the zone, so he should sprint",
          correct: false,
        },
        {
          id: "thirty-high",
          label: "The 30-minute check: 34 × 4 = 136 bpm is above the zone, so he should stop for the day",
          correct: false,
        },
        {
          id: "none",
          label: "None — 26, 38, and 34 are all under 104, so he should go harder the whole time",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "pulse-computation",
            description: "Converts each 15-second count to beats per minute",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Compares raw counts to the zone, or adds 15 instead of multiplying." },
              { score: 2, label: "Developing", descriptor: "Multiplies by 4 for some check-ins but makes an arithmetic error on one." },
              { score: 3, label: "Secure", descriptor: "Correctly gets 104, 152, and 136 bpm." },
            ],
          },
          {
            id: "range-decision",
            description: "Compares to the planned range and chooses a fitting adjustment (follow-up talk turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Flags an in-range check-in or chooses an extreme response (sprint or stop for the day)." },
              { score: 2, label: "Developing", descriptor: "Flags the 152 bpm check-in but does not say how to adjust." },
              { score: 3, label: "Secure", descriptor: "Flags only 152 bpm, says ease off to return to 104–144, and notes RPE or the talk test as a cross-check." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Dev's 20-minute count: 38 × 4 = 152. His zone ends at 144. Say one word: faster, same, or easier?",
            responseMode: "single_word",
            supports: ["one check-in shown at a time with the multiplication done", "zone row highlighted on the chart"],
          },
        },
      },
    },
  ],
};

export const peHealth68Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-07T00:00:00Z",
  standards: [
    "aivo.physical-education.6.describe-week-fitt",
    "aivo.physical-education.6.log-sixty-minutes",
    "aivo.physical-education.6.spot-heat-illness",
    "aivo.physical-education.7.design-lead-warmup",
    "aivo.physical-education.7.adjust-fitt-element",
    "aivo.physical-education.8.monitor-with-rpe",
    "aivo.physical-education.8.create-fitness-plan",
  ],
  releaseNotes:
    "Version 1.0.0: first grades 6-8 pack for vigor (pe_health) (K12-4 Wave 4), anchored on the reviewed k12w2-physical-education-k-8 graph. AI-authored; this sealed attestation is self-asserted — the curriculum owner's approval of the pack PR is the review of record. Learners build a 4-week personal Move Plan at an after-school club: describing a week with FITT, totaling a log against the 60-minute youth guideline, leading a raise-mobilize-rehearse warm-up, monitoring effort with RPE, the talk test, and 15-second pulse counts, using a heat plan to stop and get an adult, testing one FITT change against two weeks of records, and drawing their own accessible plan — with seated/wheelchair options throughout, no weight or body-image framing, and five-level adaptations including facilitator-mediated real-equipment routines.",
});
