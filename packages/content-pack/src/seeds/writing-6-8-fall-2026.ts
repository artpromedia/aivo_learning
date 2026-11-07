/**
 * Writing, grades 6-8 — Fall 2026.
 *
 * Complete authored argument-writing unit anchored on the reviewed
 * `k12w1-writing-k-8` graph (grade 6-8 skills). The whole arc runs one
 * authentic issue: the Harbor View Middle School board votes on December 9
 * on moving first bell from 7:50 to 8:45 a.m., and the student council is
 * collecting written arguments from students. Learners build the argument
 * the board will read, in arc order:
 *   1. stake a claim and order the case            (ccss-writing.6.W.1a, g6)
 *   2. choose evidence from credible sources       (ccss-writing.6.W.1b, g6)
 *   3. write reasoning that links evidence to claim (ccss-writing.7.W.1b, g7)
 *   4. acknowledge and answer a counterclaim       (ccss-writing.8.W.1a, g8)
 *   5. use transitions that show relationships     (ccss-writing.6.W.1c, g6)
 *   6. connect counterclaim, claim and reason      (ccss-writing.8.W.1c, g8)
 *   7. establish a formal arguing voice            (ccss-writing.6.W.1d, g6)
 *   8. stay formal and respectful while disagreeing (ccss-writing.7.W.1d, g7)
 *   9. cut wordiness for precision and concision   (ccss-writing.7.L.3a, g7)
 *  10. revise a draft for purpose and audience     (ccss-writing.7.W.5, g7)
 *  11. compose a complete two-sided argument       (ccss-writing.8.W.1, g8)
 * A classmate's flawed draft (Mateo's letter, for the change) is revised in
 * practice; the summative revision check uses an unseen draft from the other
 * side (Lina's letter). Transfer moves the same tools to a city-park issue and
 * to a learner-chosen issue. Evidence cards cite real findings (AAP 2014
 * start-time policy; AASM sleep guidance by age — 9-12 h for ages 6-12, 8-10 h
 * for 13-18; the 2018 Seattle high-school start-time study) plus fictional
 * local data on both sides (Harbor View student survey, bus-cost estimate,
 * family child-care survey, bell schedule).
 *
 * Levels: STANDARD composes and revises; SUPPORTED gets modeled think-alouds
 * and paragraph frames; LOW_VERBAL answers in single words inside supplied
 * frames; NON_VERBAL taps, drags and uses an AAC argument board; PRE_SYMBOLIC
 * runs age-respectful, facilitator-mediated real-object choice routines
 * (taking a position, holding it when the other side is offered, refusing
 * respectfully, directing it to a decision-maker). Because language is the
 * construct in writing, every variant that narrows sentence production
 * declares what it elicits instead (cued formulation, recognition,
 * reconstruction, or unscored expression) — never independent generation.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const BELL_SCHEDULE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 128'><rect width='300' height='128' fill='#fff'/><g font-family='sans-serif' fill='#223'><text x='150' y='15' font-size='10' text-anchor='middle' font-weight='bold'>Harbor View Middle School: move first bell?</text><text x='150' y='27' font-size='7.5' text-anchor='middle' fill='#555'>Board vote December 9 · proposed times are 55 min later</text><rect x='10' y='34' width='280' height='16' fill='#e3e9f3'/><g font-size='8' font-weight='bold'><text x='16' y='45'>Event</text><text x='150' y='45' text-anchor='middle'>NOW</text><text x='240' y='45' text-anchor='middle'>PROPOSED</text></g><g font-size='8'><text x='16' y='64'>Bus pickup</text><text x='150' y='64' text-anchor='middle'>6:55 a.m.</text><text x='240' y='64' text-anchor='middle'>7:50 a.m.</text><text x='16' y='82'>First bell</text><text x='150' y='82' text-anchor='middle'>7:50 a.m.</text><text x='240' y='82' text-anchor='middle'>8:45 a.m.</text><text x='16' y='100'>Dismissal</text><text x='150' y='100' text-anchor='middle'>2:35 p.m.</text><text x='240' y='100' text-anchor='middle'>3:30 p.m.</text><text x='16' y='118'>Practice ends</text><text x='150' y='118' text-anchor='middle'>4:45 p.m.</text><text x='240' y='118' text-anchor='middle'>5:40 p.m.</text></g></g><g stroke='#c5cede'><line x1='10' y1='70' x2='290' y2='70'/><line x1='10' y1='88' x2='290' y2='88'/><line x1='10' y1='106' x2='290' y2='106'/><line x1='10' y1='124' x2='290' y2='124'/><line x1='100' y1='34' x2='100' y2='124'/><line x1='195' y1='34' x2='195' y2='124'/></g></svg>`;

const EVIDENCE_CARDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 260'><rect width='300' height='260' fill='#f6f6f2'/><g fill='#fff' stroke='#8a8f99'><rect x='5' y='6' width='94' height='80' rx='4'/><rect x='103' y='6' width='94' height='80' rx='4'/><rect x='201' y='6' width='94' height='80' rx='4'/><rect x='5' y='90' width='94' height='80' rx='4'/><rect x='103' y='90' width='94' height='80' rx='4'/><rect x='201' y='90' width='94' height='80' rx='4'/><rect x='54' y='174' width='94' height='80' rx='4'/><rect x='152' y='174' width='94' height='80' rx='4'/></g><g font-family='sans-serif' font-size='6.5' fill='#222'><g font-weight='bold' font-size='6.2'><text x='10' y='18'>A · American Academy</text><text x='10' y='27'>of Pediatrics, 2014</text><text x='108' y='18'>B · American Academy</text><text x='108' y='27'>of Sleep Medicine</text><text x='206' y='18'>C · Seattle study, 2018</text><text x='206' y='27'>(Science Advances)</text><text x='10' y='102'>D · Harbor View survey</text><text x='10' y='111'>(2026, 500 students)</text><text x='108' y='102'>E · Anonymous post</text><text x='108' y='111'>(online forum)</text><text x='206' y='102'>F · Mattress Mart ad</text><text x='206' y='111'>(a mattress store)</text><text x='59' y='186'>G · Harbor View district</text><text x='59' y='195'>(local data, 2026)</text><text x='157' y='186'>H · Harbor View family</text><text x='157' y='195'>survey (local, 2026)</text></g><text x='10' y='44'>Middle and high schools</text><text x='10' y='53'>should start at 8:30 a.m.</text><text x='10' y='62'>or later.</text><text x='108' y='44'>Sleep a night: ages 6</text><text x='108' y='53'>to 12 need 9 to 12 h;</text><text x='108' y='62'>ages 13 to 18 need 8 to</text><text x='108' y='71'>10 h.</text><text x='206' y='44'>High schools moved first</text><text x='206' y='53'>bell 7:50 to 8:45; median</text><text x='206' y='62'>sleep rose 34 minutes.</text><text x='10' y='128'>62% sleep under 8 hours</text><text x='10' y='137'>on school nights.</text><text x='108' y='128'>‘Kids are just lazy.</text><text x='108' y='137'>Make them go to bed.’</text><text x='206' y='128'>‘Teens sleep better on</text><text x='206' y='137'>OUR mattresses!’</text><text x='59' y='212'>New bus routes for an</text><text x='59' y='221'>8:45 start would cost</text><text x='59' y='230'>about $180,000 a year.</text><text x='157' y='212'>Of 400 families, 27% say</text><text x='157' y='221'>a 3:30 dismissal would</text><text x='157' y='230'>disrupt after-school care</text><text x='157' y='239'>for younger children.</text></g></svg>`;

const SLEEP_SURVEY_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 172'><rect width='300' height='172' fill='#fff'/><g font-family='sans-serif' fill='#223' text-anchor='middle'><text x='150' y='13' font-size='9' font-weight='bold'>Harbor View survey, Oct. 2026 (500 students)</text><text x='150' y='24' font-size='7.5' fill='#555'>Hours of sleep on a school night</text><rect x='45' y='45' width='40' height='85' fill='#d9822b'/><rect x='105' y='60' width='40' height='70' fill='#d9822b'/><rect x='165' y='65' width='40' height='65' fill='#3d7cc9'/><rect x='225' y='100' width='40' height='30' fill='#3d7cc9'/><g font-size='8' font-weight='bold'><text x='65' y='41'>34%</text><text x='125' y='56'>28%</text><text x='185' y='61'>26%</text><text x='245' y='96'>12%</text></g><g font-size='7.5'><text x='65' y='142'>Under 7 h</text><text x='125' y='142'>7 to 8 h</text><text x='185' y='142'>8 to 9 h</text><text x='245' y='142'>9 h or more</text></g><g font-size='7'><text x='150' y='156' fill='#a85d16'>Orange bars: under 8 h, below expert advice at every age 6 to 18</text><text x='150' y='167' fill='#2b5d9c'>Experts (AASM): ages 6-12 need 9 to 12 h; ages 13-18 need 8 to 10 h</text></g></g><line x1='30' y1='130' x2='280' y2='130' stroke='#333' stroke-width='1.5'/></svg>`;

const ARGUMENT_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 186'><rect width='300' height='186' fill='#fff'/><text x='150' y='14' font-size='9' text-anchor='middle' font-family='sans-serif' font-weight='bold' fill='#223'>Argument map: every sentence has a job</text><g stroke='#fff' stroke-width='1'><rect x='8' y='22' width='84' height='24' rx='4' fill='#2b5d9c'/><rect x='8' y='50' width='84' height='24' rx='4' fill='#3d7cc9'/><rect x='8' y='78' width='84' height='24' rx='4' fill='#5a93d6'/><rect x='8' y='106' width='84' height='24' rx='4' fill='#b4561e'/><rect x='8' y='134' width='84' height='24' rx='4' fill='#d9822b'/><rect x='8' y='162' width='84' height='22' rx='4' fill='#2e7d4f'/></g><g font-family='sans-serif' font-size='8' font-weight='bold' fill='#fff' text-anchor='middle'><text x='50' y='37'>CLAIM</text><text x='50' y='65'>EVIDENCE</text><text x='50' y='93'>REASONING</text><text x='50' y='121'>COUNTERCLAIM</text><text x='50' y='149'>REBUTTAL</text><text x='50' y='176'>CONCLUSION</text></g><g font-family='sans-serif' font-size='7.5' fill='#222'><text x='100' y='37'>Harbor View should …</text><text x='100' y='65'>According to … / The survey found …</text><text x='100' y='93'>This shows that … / As a result, …</text><text x='100' y='121'>Admittedly, … / Some families argue …</text><text x='100' y='149'>However, … / Even so, …</text><text x='100' y='176'>For these reasons, … / Therefore, …</text></g></svg>`;

const MATEO_DRAFT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 136'><rect width='320' height='136' fill='#fffdf5' stroke='#c9b98a'/><line x1='8' y1='22' x2='312' y2='22' stroke='#c9b98a'/><g font-family='sans-serif' fill='#222'><text x='12' y='16' font-size='8.5' font-weight='bold'>Mateo’s draft: letter to the Harbor View school board</text><g font-size='7'><text x='12' y='34'>(1) Honestly, starting at 7:50 is totally ridiculous and everyone hates it.</text><text x='12' y='48'>(2) According to the Harbor View survey, 62% of students sleep under</text><text x='24' y='57'>8 hours on school nights.</text><text x='12' y='71'>(3) Sleep is important.</text><text x='12' y='85'>(4) Some families worry that practices would end later in the evening.</text><text x='12' y='99'>(5) That is just wrong, and they are being dramatic.</text><text x='12' y='113'>(6) In conclusion, due to the fact that it is the case that we are tired,</text><text x='24' y='122'>we should start later.</text></g></g></svg>`;
const LINA_DRAFT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 134'><rect width='320' height='134' fill='#fffdf5' stroke='#c9b98a'/><line x1='8' y1='22' x2='312' y2='22' stroke='#c9b98a'/><g font-family='sans-serif' fill='#222'><text x='12' y='16' font-size='8.5' font-weight='bold'>Lina’s draft: letter to the Harbor View school board</text><g font-size='7'><text x='12' y='34'>(1) Harbor View should keep first bell at 7:50 a.m.</text><text x='12' y='46'>(2) Moving it is a dumb idea that literally nobody asked for.</text><text x='12' y='58'>(3) According to the district transportation office, new bus routes would</text><text x='24' y='67'>cost about $180,000 a year.</text><text x='12' y='79'>(4) That is a lot of money.</text><text x='12' y='91'>(5) Admittedly, many students sleep under 8 hours on school nights.</text><text x='12' y='103'>(6) But anyone who complains about being tired should just put down their phone.</text><text x='12' y='115'>(7) In my personal opinion, I think that the board should, at the end of the day,</text><text x='24' y='124'>keep the schedule the way that it currently is right now.</text></g></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "writing-6-8-fall-2026",
  title: "Writing · Grades 6-8 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "writing",
  gradeBand: "6",
  skillGraphRefs: ["k12w1-writing-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-11-07T00:00:00Z",
  defaultAdaptations: {
    maxOnScreenChoices: 4,
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "A full argument-writing workshop around the Harbor View start-time vote: learners read the evidence cards, survey graph and bell schedule, then select, order, speak, revise and finally compose their own two-sided argument paragraph on the writing canvas.",
      supports: ["read-aloud prompt audio", "evidence cards, survey graph and schedule on screen beside every item"],
      responseModes: ["text", "verbal", "selection", "manipulation"],
    },
    SUPPORTED: {
      description:
        "Each argument move is chunked — claim, then evidence, then reasoning, then counterclaim — with a modeled think-aloud before practice, choice sets of three or fewer, the argument map pinned on screen, and an eight-box paragraph frame (claim, two evidence-and-reasoning pairs, counterclaim, rebuttal, conclusion) with one sentence starter per box for composing.",
      supports: ["modeled think-aloud before each item", "argument map pinned on screen", "eight-box paragraph frame with sentence starters"],
      responseModes: ["text", "verbal", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Argument moves are answered with a single word or short phrase inside a supplied frame ('Harbor View ___ move first bell'), or by tapping; whenever a sentence task is narrowed this way the item records cued formulation or recognition, not independent writing.",
      supports: ["fill-one-blank sentence frames", "two-choice tap cards read aloud on touch"],
      responseModes: ["single_word", "selection", "pointing"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable without speech: evidence cards and draft sentences are tap targets, paragraphs are built by dragging sentence tiles into role slots, and positions are stated on an AAC argument board (SHOULD / SHOULD NOT, reason, evidence, other side, HOWEVER) that speaks the assembled argument.",
      supports: ["AAC argument board with claim, reason, other-side and connector buttons", "drag-to-slot paragraph builder with read-aloud on touch"],
      responseModes: ["selection", "pointing", "aac_symbol", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items become dignified, facilitator-mediated real-object routines that build the roots of argument: choosing a position between two real options (a folded hoodie = rest longer, the learner's own backpack = start now), holding or changing it when the other side is offered, refusing calmly and being honored, and directing a choice to the adult who decides. Evidence is observed and recorded as unscored expression, never scored as argument writing.",
      supports: ["age-respectful, choke-safe real-object choice kit (hoodie, backpack, break activities — nothing small enough to mouth)", "facilitator observation record of choice, persistence and support level"],
      responseModes: ["gesture", "manipulation", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-bell-schedule",
      kind: "inline_svg",
      src: BELL_SCHEDULE_SVG,
      alt: "Harbor View Middle School schedule table for the December 9 board vote. Now versus proposed (55 minutes later): bus pickup 6:55 a.m. to 7:50 a.m., first bell 7:50 a.m. to 8:45 a.m., dismissal 2:35 p.m. to 3:30 p.m., practice ends 4:45 p.m. to 5:40 p.m.",
    },
    {
      id: "img-evidence-cards",
      kind: "inline_svg",
      src: EVIDENCE_CARDS_SVG,
      alt: "Eight evidence cards. A: American Academy of Pediatrics (2014) — middle and high schools should start at 8:30 a.m. or later. B: American Academy of Sleep Medicine — sleep a night: ages 6 to 12 need 9 to 12 hours; ages 13 to 18 need 8 to 10 hours. C: Seattle study, 2018 (Science Advances) — high schools moved first bell from 7:50 to 8:45 and median sleep rose 34 minutes. D: Harbor View survey (2026, 500 students) — 62% sleep under 8 hours on school nights. E: anonymous post on an online forum — 'Kids are just lazy. Make them go to bed.' F: Mattress Mart ad from a mattress store — 'Teens sleep better on OUR mattresses!' G: Harbor View district, local data (2026) — new bus routes for an 8:45 start would cost about $180,000 a year. H: Harbor View family survey, local (2026) — of 400 families, 27% say a 3:30 dismissal would disrupt after-school care for younger children.",
    },
    {
      id: "img-sleep-survey",
      kind: "inline_svg",
      src: SLEEP_SURVEY_SVG,
      alt: "Bar graph of the Harbor View survey of 500 students, hours of sleep on a school night: under 7 hours 34%, 7 to 8 hours 28%, 8 to 9 hours 26%, 9 hours or more 12%. The two under-8-hour bars are orange and the two 8-hours-or-more bars are blue. A note under the graph reads 'Orange bars: under 8 h, below expert advice at every age 6 to 18', and a second note reads 'Experts (AASM): ages 6-12 need 9 to 12 h; ages 13-18 need 8 to 10 h'.",
    },
    {
      id: "img-argument-map",
      kind: "inline_svg",
      src: ARGUMENT_MAP_SVG,
      alt: "Argument map with six stacked jobs and their connectors: CLAIM (Harbor View should …), EVIDENCE (According to … / The survey found …), REASONING (This shows that … / As a result, …), COUNTERCLAIM (Admittedly, … / Some families argue …), REBUTTAL (However, … / Even so, …), CONCLUSION (For these reasons, … / Therefore, …).",
    },
    {
      id: "img-mateo-draft",
      kind: "inline_svg",
      src: MATEO_DRAFT_SVG,
      alt: "Mateo's draft letter to the Harbor View school board, six numbered sentences: (1) Honestly, starting at 7:50 is totally ridiculous and everyone hates it. (2) According to the Harbor View survey, 62% of students sleep under 8 hours on school nights. (3) Sleep is important. (4) Some families worry that practices would end later in the evening. (5) That is just wrong, and they are being dramatic. (6) In conclusion, due to the fact that it is the case that we are tired, we should start later.",
    },
    {
      id: "img-lina-draft",
      kind: "inline_svg",
      src: LINA_DRAFT_SVG,
      alt: "Lina's draft letter to the Harbor View school board, seven numbered sentences: (1) Harbor View should keep first bell at 7:50 a.m. (2) Moving it is a dumb idea that literally nobody asked for. (3) According to the district transportation office, new bus routes would cost about $180,000 a year. (4) That is a lot of money. (5) Admittedly, many students sleep under 8 hours on school nights. (6) But anyone who complains about being tired should just put down their phone. (7) In my personal opinion, I think that the board should, at the end of the day, keep the schedule the way that it currently is right now.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "writing-68-inst-01",
      title: "The vote, and what makes a claim",
      skillId: "ccss-writing.6.W.1a",
      type: "narration",
      phase: "instruction",
      prompt:
        "This unit has a real job attached. On December 9 the Harbor View Middle School board votes on moving first bell from 7:50 to 8:45 a.m., and the student council is collecting written arguments from students. Look at the schedule: every proposed time is 55 minutes later, from the bus pickup to the end of practice. An argument starts with a CLAIM — a position a reasonable person could disagree with, stated so evidence can back it. 'First bell rings at 7:50' is a fact; no one can argue with it. 'This letter is about start times' is only a topic. 'Harbor View should move first bell to 8:45 a.m. so students start the day rested' is a claim: it takes a side and previews its reason. You may argue for OR against the change — what counts is that you can support it and lay out your reasons in an order a reader can follow.",
      difficulty: "intro",
      assetRefs: ["img-bell-schedule"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "The board will vote: first bell at 7:50 or at 8:45? A claim takes a side. Point to the first-bell time you would vote for.",
            responseMode: "pointing",
            supports: ["schedule rows highlight as they are read", "one idea per screen"],
          },
          NON_VERBAL: {
            prompt:
              "The NOW column and the PROPOSED column light up in turn. Tap the column you would vote for — that choice is where your claim begins.",
            responseMode: "pointing",
            supports: ["whole columns are large tap targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at the start of the school day, place two real objects well apart at the learner's midline — a soft hoodie folded like a pillow ('rest longer') and the learner's own backpack ('start now'). Name each once while touching it. Wait up to 15 seconds and observe any reach, touch, sustained gaze, or lean toward one object. Honor it at once by handing that object over and saying, 'Your choice: rest longer' (or 'start now'). Choosing a side is the first act of any argument.",
            responseMode: "gesture",
            supports: ["two-object choice at midline with wide spacing", "immediate honoring of the indicated choice"],
            evidenceClaim: {
              demand: "unscored_expression",
              note: "Observes position-taking (a preference between two real options) as a precursor to stating a claim; it is not evidence of writing a claim.",
            },
          },
        },
      },
    },
    {
      id: "writing-68-inst-02",
      title: "Evidence, and the reasoning that links it",
      skillId: "ccss-writing.7.W.1b",
      type: "narration",
      phase: "instruction",
      prompt:
        "A claim needs two kinds of support. EVIDENCE is the fact you can point to: in the Harbor View survey of 500 students, the two orange bars — 34% plus 28% — show that 62% sleep under 8 hours on school nights. REASONING is the sentence that explains why that fact supports your claim: 'Card B says students our age need at least 8 hours a night — 9 or more for anyone under 13 — so most of us start school already short on sleep, and an early bell makes that gap harder to close.' Evidence without reasoning leaves the reader to do your thinking for you. Check every source, too: card B comes from doctors who study sleep, while card E is an unnamed comment with no data behind it. Credible evidence tells you who found it and how. And read the whole set: cards G and H are local figures that support KEEPING 7:50, so whichever side you argue, you will have evidence to use and evidence to answer.",
      difficulty: "intro",
      assetRefs: ["img-sleep-survey", "img-evidence-cards"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Evidence is a fact. Reasoning says why the fact matters. Point to the bar for 'under 7 hours' — 34% of Harbor View students.",
            responseMode: "pointing",
            supports: ["bars highlight one at a time", "one-line prompt audio"],
          },
          NON_VERBAL: {
            prompt:
              "The survey bars light up one at a time. Tap the two bars that show students sleeping under 8 hours. Then watch the experts' note under the graph light up — the gap between the bars and that advice is what reasoning explains.",
            responseMode: "pointing",
            supports: ["bars are enlarged tap targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "writing-68-inst-03",
      title: "Bring up the other side, then answer it",
      skillId: "ccss-writing.8.W.1a",
      type: "narration",
      phase: "instruction",
      prompt:
        "Strong arguers do something that sounds risky: they raise the other side themselves. A COUNTERCLAIM is the best point someone could make against you — for example, 'Some families argue that a 3:30 dismissal would push practices and after-school responsibilities, like watching younger siblings, almost an hour later.' State it fairly, the way its own supporters would. Then give a REBUTTAL that answers it with a reason or evidence. Connectors tell the reader which job each sentence is doing — follow the argument map: 'Admittedly' and 'Some families argue' introduce the counterclaim; 'However' and 'Even so' turn back to your claim; 'For these reasons' signals the conclusion. Keep a formal, respectful voice while you disagree: argue with the idea, never with the person.",
      difficulty: "intro",
      assetRefs: ["img-argument-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The argument map lights up one row at a time as each job is explained. Tap the COUNTERCLAIM row, then tap the row that answers it.",
            responseMode: "pointing",
            supports: ["map rows are large tap targets", "connector phrases read aloud on touch"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: after the learner has chosen between the hoodie and the backpack, hold up the object they did NOT choose and say calmly, 'Some people choose this.' Wait about 10 seconds. Observe whether the learner keeps their choice (re-reaches for it, pushes the other object away, looks back to their choice) or switches. Honor the final choice either way. Meeting the other side and then holding or changing a position is the root of answering a counterclaim.",
            responseMode: "gesture",
            supports: ["same two-object kit as the first lesson", "10-second wait with the alternative offered once"],
            evidenceClaim: {
              demand: "unscored_expression",
              note: "Observes whether a position persists when an alternative is offered; a precursor to counterclaim reasoning, not evidence of writing one.",
            },
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "writing-68-guided-01",
      title: "Test the claims together",
      skillId: "ccss-writing.6.W.1a",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's test some possible claims together. For each option, ask two questions: Could a reasonable person disagree with it? Could evidence support it? Which sentence works as the claim for a letter to the Harbor View board?",
      difficulty: "core",
      choices: [
        {
          id: "claim",
          label: "Harbor View should keep first bell at 7:50 a.m. so families' afternoon schedules are not pushed later.",
          correct: true,
        },
        { id: "fact", label: "Harbor View's first bell currently rings at 7:50 a.m.", correct: false },
        { id: "topic", label: "This letter is about school start times.", correct: false },
        { id: "preference", label: "Mornings are the worst part of the day.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "A claim takes a side the board can vote on. Tap the claim: 'Harbor View should keep first bell at 7:50' or 'First bell rings at 7:50 now.'",
            responseMode: "selection",
            supports: ["two-choice set (claim vs. fact)", "each choice read aloud on touch"],
          },
          NON_VERBAL: {
            prompt:
              "Each sentence shows an agree/disagree icon you can test it with. Tap the one sentence a reasonable person could disagree with AND support with evidence.",
            responseMode: "selection",
            supports: ["agree/disagree icon beside each choice", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "writing-68-guided-02",
      title: "Which sources are worth citing?",
      skillId: "ccss-writing.6.W.1b",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Your letter goes to adults who will check your facts. Work through the eight evidence cards with me, asking three questions of each: Who made it? Do they have data or expertise? Do they gain anything if I believe them? Tap EVERY card credible enough to cite in your letter.",
      difficulty: "core",
      assetRefs: ["img-evidence-cards"],
      choices: [
        { id: "aap", label: "A · American Academy of Pediatrics recommendation", correct: true },
        { id: "aasm", label: "B · American Academy of Sleep Medicine guideline", correct: true },
        { id: "seattle", label: "C · Seattle study of a 7:50-to-8:45 change", correct: true },
        { id: "survey", label: "D · Harbor View survey of 500 students", correct: true },
        { id: "anon", label: "E · Anonymous online post", correct: false },
        { id: "ad", label: "F · Mattress Mart advertisement", correct: false },
        { id: "bus-cost", label: "G · Harbor View district bus-cost estimate", correct: true },
        { id: "family-survey", label: "H · Harbor View survey of 400 families", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "One card at a time: can we trust it? Tap YES or NO for each card.",
            responseMode: "selection",
            supports: ["one card shown at a time with YES/NO buttons", "who-made-it line read aloud"],
          },
          NON_VERBAL: {
            prompt:
              "Each card shows a 'who made it?' badge. Ask the same three questions of each card — who made it, do they have data or expertise, do they gain anything if you believe them? — and tap every card that passes.",
            responseMode: "pointing",
            supports: ["source badges enlarged on each card", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "writing-68-guided-03",
      title: "Build the bridges",
      skillId: "ccss-writing.7.W.1b",
      type: "match",
      phase: "guided_practice",
      prompt:
        "Evidence needs a bridge to the claim 'Harbor View should move first bell to 8:45 a.m.' With me, read each card and ask: what does this fact prove? Then match each piece of evidence to the reasoning sentence that explains how it supports the claim.",
      difficulty: "core",
      assetRefs: ["img-evidence-cards"],
      choices: [
        {
          id: "card-a",
          label: "Card A: the doctors' group recommends a start of 8:30 a.m. or later",
          value: "Our 7:50 bell is 40 minutes earlier than doctors recommend, so the current schedule falls short.",
        },
        {
          id: "card-c",
          label: "Card C: Seattle high schoolers' median sleep rose 34 minutes",
          value: "The same 7:50-to-8:45 change gave high school students more sleep, which suggests it could help Harbor View students too.",
        },
        {
          id: "card-d",
          label: "Card D: 62% of Harbor View students sleep under 8 hours",
          value: "Most of us are missing the sleep experts recommend, so the problem is happening here, not only in studies.",
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Card D says 62% of our students sleep under 8 hours. Point to the reasoning sentence that says why that matters.",
            responseMode: "pointing",
            supports: ["one card and three reasoning sentences at a time", "sentences read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Drag each evidence card onto the reasoning sentence it supports. Touch any sentence to hear it read aloud.",
            responseMode: "manipulation",
            supports: ["snap-to-target matching", "read-aloud on touch"],
          },
        },
      },
    },
    {
      id: "writing-68-guided-04",
      title: "Revise Mateo's opening together",
      skillId: "ccss-writing.6.W.1d",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Mateo is drafting his letter to the board. Let's revise his sentence 1 together. Think aloud with me: the readers are board members, so the opening should state a position in a formal voice — no slang, no exaggeration like 'everyone hates it', no exclamation points doing the arguing. Which revision keeps Mateo's position but sounds like a formal argument?",
      difficulty: "core",
      assetRefs: ["img-mateo-draft"],
      choices: [
        { id: "formal", label: "Harbor View should move first bell from 7:50 to 8:45 a.m.", correct: true },
        { id: "still-slang", label: "Starting at 7:50 is seriously the worst, and everyone hates it.", correct: false },
        { id: "hedged", label: "I feel like maybe the start time could possibly change, I guess.", correct: false },
        { id: "shouting", label: "Starting at 7:50 is ridiculous!!!", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Board members will read this. Tap the formal sentence: 'Harbor View should move first bell from 7:50 to 8:45 a.m.' or 'Starting at 7:50 is ridiculous!!!'",
            responseMode: "selection",
            supports: ["two-choice set", "formal/informal model pair read aloud first"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "writing-68-indep-01",
      title: "Put Ana's paragraph in order",
      skillId: "ccss-writing.6.W.1a",
      type: "drag_drop",
      phase: "independent_practice",
      evidenceClaim: {
        demand: "reconstruction",
        note: "Orders six supplied sentences: evidences knowing the jobs and sequence of an argument paragraph, not composing one (summative 03 elicits composition).",
      },
      prompt:
        "On your own: Ana's argument paragraph got shuffled. Drag her six sentences into the order that lets a board member follow her case from start to finish.",
      difficulty: "core",
      choices: [
        { id: "claim", label: "Harbor View should move first bell to 8:45 a.m. so students can start the day rested.", value: "slot-1" },
        { id: "evidence", label: "A survey of 500 Harbor View students found that 62% sleep under 8 hours on school nights.", value: "slot-2" },
        { id: "reasoning", label: "Since sleep experts say students our age need at least 8 hours, most of us begin every school day short on sleep.", value: "slot-3" },
        { id: "counterclaim", label: "Admittedly, a later dismissal would push practices and clubs almost an hour later.", value: "slot-4" },
        { id: "rebuttal", label: "However, a 55-minute shift is a manageable trade-off when most students lose sleep every school night.", value: "slot-5" },
        { id: "conclusion", label: "For these reasons, the board should vote for the 8:45 a.m. start.", value: "slot-6" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which of Ana's sentences goes FIRST — the one that takes a side? Tap it. Then tap the sentence that goes LAST.",
            responseMode: "selection",
            supports: ["sentences read aloud on touch", "two decisions instead of six"],
            evidenceClaim: {
              demand: "recognition",
              note: "Identifies the claim and the conclusion among supplied sentences; it does not evidence ordering the full paragraph or writing any sentence.",
            },
          },
          NON_VERBAL: {
            prompt:
              "Six empty slots are labeled with their jobs: CLAIM, EVIDENCE, REASONING, COUNTERCLAIM, REBUTTAL, CONCLUSION. Drag each of Ana's sentences into the slot whose job it does.",
            responseMode: "manipulation",
            supports: ["job-labeled slots", "snap-to-slot with read-aloud on touch"],
            evidenceClaim: {
              demand: "recognition",
              note: "With job labels on the slots, this evidences recognizing each sentence's role, not recalling the paragraph order or composing.",
            },
          },
        },
      },
    },
    {
      id: "writing-68-indep-02",
      title: "Priya's next sentence",
      skillId: "ccss-writing.7.W.1b",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Priya has written her evidence: 'In the Harbor View survey, 62% of students reported sleeping under 8 hours on school nights.' Which sentence works best as her NEXT sentence — the reasoning that connects this evidence to her claim that first bell should move to 8:45?",
      difficulty: "core",
      assetRefs: ["img-sleep-survey"],
      choices: [
        {
          id: "links",
          label: "Because experts recommend at least 8 hours for anyone our age, and more for students under 13, most of us start school short on sleep, and a later bell would give us time to close that gap.",
          correct: true,
        },
        { id: "restates", label: "In other words, 62% of students reported sleeping under 8 hours on school nights.", correct: false },
        { id: "overclaims", label: "This proves that a later start would give every student straight A's.", correct: false },
        { id: "vague", label: "Sleep is really important for everyone, so that is something to think about.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Evidence: 62% sleep under 8 hours. Tap the sentence that says WHY that matters, not the one that just repeats the number.",
            responseMode: "selection",
            supports: ["two-choice set (reasoning vs. restatement)", "experts' note highlighted under the graph"],
          },
          NON_VERBAL: {
            prompt: "Touch each sentence to hear it. Tap the one that connects the survey to the experts' sleep advice.",
            responseMode: "selection",
            supports: ["read-aloud on touch", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "writing-68-indep-03",
      title: "Write the Seattle bridge yourself",
      skillId: "ccss-writing.7.W.1b",
      type: "voice",
      phase: "independent_practice",
      freeForm: true,
      evidenceClaim: {
        demand: "independent_generation",
        note: "The card supplies a fact, not a sentence; the learner composes the reasoning and names a limit of the evidence aloud.",
      },
      prompt:
        "Now build a bridge on your own, out loud. Use card C, the Seattle study. Say one or two sentences of reasoning that explain how that evidence supports moving Harbor View's first bell to 8:45 a.m. Go beyond repeating the number: say what the result suggests for Harbor View. Then name one limit of this evidence — a reason the board should not treat it as a guarantee for a middle school.",
      difficulty: "stretch",
      assetRefs: ["img-evidence-cards"],
      rubric: {
        criteria: [
          {
            id: "links-to-claim",
            description: "Reasoning explains how the Seattle evidence supports the Harbor View claim",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Repeats the evidence or gives an opinion with no link to the claim." },
              { score: 2, label: "Developing", descriptor: "States a link ('so a later start helps') without saying what the result suggests for Harbor View." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains that the same 7:50-to-8:45 change gave high schoolers more sleep, which suggests it could help Harbor View students too.",
              },
            ],
          },
          {
            id: "accurate-limited-use",
            description: "Uses the evidence accurately and states its limit",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Misstates the evidence (wrong times or a wrong amount of sleep) or names no limit." },
              {
                score: 2,
                label: "Developing",
                descriptor: "States the 34-minute median gain accurately but stretches it ('this proves every Harbor View student will be rested'), or names a vague limit ('it might not work').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States the 34-minute median gain accurately, keeps the conclusion to 'could help', and names a real limit — for example, the study was of high school students, not middle schoolers.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Card C: Seattle high schools moved first bell from 7:50 to 8:45, and students slept a median 34 minutes more. Finish the bridge by tapping one word card — 'This suggests a later start could give Harbor View students more ___': SLEEP, HOMEWORK, or PRACTICE.",
            responseMode: "selection",
            supports: ["three authored word cards read aloud on touch", "card C enlarged and read aloud"],
            evidenceClaim: {
              demand: "recognition",
              note: "Keyed check (SLEEP) inside a supplied reasoning frame: evidences grasping what the Seattle result shows. Not scored by the sentence rubric and does not evidence composing reasoning or naming a limit.",
            },
          },
          NON_VERBAL: {
            prompt:
              "Touch each bridge to hear it, then tap the one that explains what card C means for Harbor View: (a) 'Seattle moved first bell from 7:50 to 8:45.' (b) 'Because the same change gave high schoolers a median 34 more minutes of sleep, it could help Harbor View students sleep more too.' (c) 'This proves every Harbor View student will sleep an hour more.'",
            responseMode: "selection",
            supports: ["three authored reasoning options read aloud on touch", "no spoken response required"],
            evidenceClaim: {
              demand: "recognition",
              note: "Keyed check (option b) among supplied reasoning sentences: evidences recognizing linked, proportional reasoning over restatement (a) and overclaim (c). Not scored by the sentence rubric; does not evidence generating reasoning.",
            },
          },
        },
      },
    },
    {
      id: "writing-68-indep-04",
      title: "Pick the transition",
      skillId: "ccss-writing.6.W.1c",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Transitions tell the reader how two ideas connect. Read Jamal's sentences: 'Most Harbor View students sleep under 8 hours on school nights. ____, many of them begin first period already tired.' Which transition shows the right relationship between the two sentences?",
      difficulty: "core",
      choices: [
        { id: "cause", label: "As a result", correct: true },
        { id: "contrast", label: "However", correct: false },
        { id: "example", label: "For example", correct: false },
        { id: "similar", label: "Similarly", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "How do Jamal's two sentences connect? Tap the word that fits the blank: 'As a result' or 'However'.",
            responseMode: "selection",
            supports: ["two-choice set", "cause and contrast icons on the two words"],
          },
        },
      },
    },
    {
      id: "writing-68-indep-05",
      title: "Cut Mateo's padding",
      skillId: "ccss-writing.7.L.3a",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Revise for your audience: board members read dozens of letters, so every word should earn its place. Mateo's sentence 6 is padded — phrases like 'due to the fact that' and 'it is the case that' take up space without adding meaning. Which revision says what he means most precisely and concisely?",
      difficulty: "core",
      assetRefs: ["img-mateo-draft"],
      choices: [
        { id: "concise", label: "In conclusion, because students are tired, Harbor View should start later.", correct: true },
        { id: "half-cut", label: "In conclusion, due to the fact that we are tired, we should start later.", correct: false },
        { id: "repadded", label: "In conclusion, it is the case that, because we are tired, we should start school at a later time than now.", correct: false },
        { id: "too-short", label: "Start later.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the shorter sentence that still keeps Mateo's reason: 'In conclusion, because students are tired, Harbor View should start later.' or 'Start later.'",
            responseMode: "selection",
            supports: ["two-choice set", "padding phrases shown crossed out in sentence 6"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "writing-68-form-01",
      title: "Check: evidence that fits the reason",
      skillId: "ccss-writing.6.W.1b",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Quick check. Aisha's reason is: 'Many Harbor View students are not getting enough sleep.' Which evidence card supports THAT reason most directly?",
      difficulty: "core",
      assetRefs: ["img-evidence-cards"],
      choices: [
        { id: "survey", label: "Card D: the Harbor View survey of 500 students", correct: true },
        { id: "aap", label: "Card A: the doctors' group start-time recommendation", correct: false },
        { id: "anon", label: "Card E: the anonymous online post", correct: false },
        { id: "ad", label: "Card F: the Mattress Mart ad", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Reason: our students are short on sleep. Which card proves it? Tap card D or card E.",
            responseMode: "selection",
            supports: ["two-choice set", "cards read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Cards A, D, and E appear with their source badges. Tap the card whose data shows how much Harbor View students sleep.",
            responseMode: "selection",
            supports: ["three enlarged card targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "writing-68-form-02",
      title: "Check: state the other side fairly",
      skillId: "ccss-writing.8.W.1a",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check yourself. Darius wants his letter to acknowledge the strongest counterclaim, stated fairly and accurately. Use the schedule. Which sentence does that?",
      difficulty: "core",
      assetRefs: ["img-bell-schedule"],
      choices: [
        {
          id: "fair",
          label: "Some families argue that a 3:30 dismissal would push practices to 5:40 p.m. and leave less time for jobs like watching younger siblings.",
          correct: true,
        },
        { id: "strawman", label: "Some people just want students to suffer through early mornings.", correct: false },
        { id: "same-side", label: "A later start would give students almost an hour more time to sleep in the morning.", correct: false },
        { id: "misread", label: "Some families argue that a later start would make practices end at 9:00 p.m.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Touch each sentence to hear it. Tap the one that states the other side's worry fairly AND matches the times on the schedule.",
            responseMode: "selection",
            supports: ["schedule rows highlight when a time is mentioned", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: with the hoodie and backpack in front of the learner, have a peer or staff member sit beside you and state the other side in a friendly voice while touching the object the learner did not choose: 'I'd pick this one — I like getting home earlier.' Then wait. Observe whether the learner orients to the speaker (turns, looks, stills) and then indicates their own choice again. Honor that choice.",
            responseMode: "gesture",
            supports: ["second person voices the other side with the real object", "wait time before re-offering the choice"],
            evidenceClaim: {
              demand: "unscored_expression",
              note: "Observes attending to another person's position and re-indicating one's own; a precursor to acknowledging a counterclaim, not a check of stating one.",
            },
          },
        },
      },
    },
    {
      id: "writing-68-form-03",
      title: "Check: disagree formally",
      skillId: "ccss-writing.7.W.1d",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Mateo's sentence 5 answers the families' worry like this: 'That is just wrong, and they are being dramatic.' The board will read it. Which revision disagrees respectfully, in a formal voice, AND gives a reason?",
      difficulty: "core",
      assetRefs: ["img-mateo-draft"],
      choices: [
        {
          id: "formal-reasoned",
          label: "This concern deserves attention; however, losing sleep every school night costs students more than moving practice 55 minutes later.",
          correct: true,
        },
        { id: "informal", label: "Those families are being way too dramatic about practice, honestly.", correct: false },
        { id: "no-answer", label: "This concern is reasonable.", correct: false },
        { id: "dismissive", label: "Whatever — practice ending later is not a big deal.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which answer is respectful AND gives a reason? Tap one: 'This concern deserves attention; however, …' or 'Whatever — not a big deal.'",
            responseMode: "selection",
            supports: ["two-choice set", "tone icons (formal / casual) beside each choice"],
          },
          NON_VERBAL: {
            prompt: "Touch each revision to hear it. Tap the one a board member would take seriously: respectful, formal, and with a reason.",
            responseMode: "selection",
            supports: ["read-aloud on touch", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "writing-68-reteach-01",
      title: "Reteach: the 'So what?' test",
      skillId: "ccss-writing.7.W.1b",
      type: "narration",
      phase: "reteach",
      prompt:
        "If you chose a sentence that only repeated the number, or a trustworthy card that did not fit the reason, try the 'So what?' test. Read your evidence, then ask: 'So what? What does this prove about MY claim?' Evidence: 62% of us sleep under 8 hours. So what? Experts say students our age need at least 8 hours — 9 or more under age 13 — so most of us are short. So what? An early bell cuts into the time left for sleep, so moving it later answers a problem the board can see in its own survey. Each 'so what' moves you one step closer to the claim — that chain is your reasoning. And remember: a source can be credible but off-target. Card A is solid, but it is about start times, not about how much Harbor View students sleep.",
      difficulty: "intro",
      assetRefs: ["img-sleep-survey"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Fact: 62% of us sleep under 8 hours. Ask: so what? Point to the experts' note under the graph — that is why the fact matters.",
            responseMode: "pointing",
            supports: ["'so what?' card shown after each fact", "graph features highlight as named"],
          },
          NON_VERBAL: {
            prompt: "Tap the two orange bars (our evidence), then tap the experts' note under the graph. The bridge between them is your reasoning.",
            responseMode: "pointing",
            supports: ["evidence-then-advice tap sequence", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "writing-68-reteach-02",
      title: "Reteach: steelman, don't strawman",
      skillId: "ccss-writing.8.W.1a",
      type: "narration",
      phase: "reteach",
      prompt:
        "Some counterclaim answers turned the other side into a cartoon: 'they just want us to suffer.' That is a strawman — easy to knock down, and it tells the board you did not listen. Try a steelman instead. Picture the strongest person on the other side: a parent who works until 5:00 and counts on her eighth grader to be home soon after the 2:35 dismissal to watch a younger brother. Find her concern on the schedule: dismissal moves to 3:30 and practice to 5:40. State that concern the way she would ('Admittedly, …'), then answer it ('However, …'). A rebuttal that respects the best version of the other side is far more convincing than one that beats a weak version.",
      difficulty: "intro",
      assetRefs: ["img-bell-schedule"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Two counterclaim cards appear: 'They want us to suffer' and 'A 3:30 dismissal leaves less time to watch a younger brother.' Tap the one the parent would actually say.",
            responseMode: "pointing",
            supports: ["two large cards read aloud on touch", "dismissal row highlighted on the schedule"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: during the day's natural choice moments (such as the start-of-day hoodie-or-backpack choice), whenever the learner declines something — turning away, pushing it back, or vocalizing — respond calmly, 'You don't want this. Thank you for telling me,' and remove it right away. Never re-offer a declined item just to test the response. Across the week, observe whether refusals become calmer and clearer (a push or head turn) as they are reliably honored.",
            responseMode: "gesture",
            supports: ["refusal honored immediately every time; no item re-offered to provoke a refusal", "calm, adult-to-teen acknowledgment script"],
            evidenceClaim: {
              demand: "unscored_expression",
              note: "Observes respectful refusal being honored; a self-advocacy precursor to disagreeing without attacking, not evidence of writing a rebuttal.",
            },
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "writing-68-trans-01",
      title: "New issue: the Riverside Park skate area",
      skillId: "ccss-writing.8.W.1c",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New issue, same tools. The city of Harbor View plans to replace the skate area at Riverside Park with 40 parking spaces, and the city council is taking public comments. Which sentence uses connectors that correctly show how the counterclaim, the claim, and the reason relate?",
      difficulty: "stretch",
      choices: [
        {
          id: "although",
          label: "Although the new lot would add 40 parking spaces, the city should keep the skate area because it is the only free place within two miles where teens can skate.",
          correct: true,
        },
        { id: "because-flip", label: "Because the new lot would add 40 parking spaces, the city should keep the skate area.", correct: false },
        {
          id: "and-chain",
          label: "The new lot would add 40 parking spaces, and the city should keep the skate area, and teens skate there.",
          correct: false,
        },
        { id: "example", label: "For example, the new lot would add 40 parking spaces, so the city should keep the skate area.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The other side says: more parking. You say: keep the skate area. Tap the word that sets up the other side before your claim: 'Although' or 'Because'.",
            responseMode: "selection",
            supports: ["two connector cards", "other-side and my-side halves shown in different colors"],
          },
          NON_VERBAL: {
            prompt: "Touch each sentence to hear it. Tap the one where the other side comes first and the claim clearly answers it.",
            responseMode: "selection",
            supports: ["read-aloud on touch", "connector word highlighted in each sentence"],
          },
        },
      },
    },
    {
      id: "writing-68-trans-02",
      title: "Your issue, your argument",
      skillId: "ccss-writing.8.W.1a",
      type: "voice",
      phase: "transfer",
      freeForm: true,
      evidenceClaim: {
        demand: "transfer",
        note: "Learner-chosen issue outside the Harbor View vote; the learner composes the claim, evidence, counterclaim and rebuttal aloud.",
      },
      prompt:
        "Take the method to an issue you care about — phones in class, a later lunch period, the skate area, a four-day school week, or one of your own. Out loud: (1) state your claim, (2) give one reason with a piece of evidence someone could check, (3) acknowledge the strongest counterclaim fairly, and (4) answer it, using a connector such as 'however' or 'even so.' Aim for four or five sentences in a formal voice.",
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "claim-evidence",
            description: "States an arguable claim and supports it with a reason and checkable evidence",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names a topic or preference but no arguable claim, or gives no reason." },
              { score: 2, label: "Developing", descriptor: "States a claim with a reason, but the evidence is vague or not checkable ('everyone knows')." },
              { score: 3, label: "Secure", descriptor: "States an arguable claim, a reason, and specific evidence a listener could verify." },
            ],
          },
          {
            id: "counterclaim-rebuttal",
            description: "Acknowledges the strongest counterclaim fairly and answers it",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Omits the other side or states it as a strawman." },
              { score: 2, label: "Developing", descriptor: "States a fair counterclaim but the rebuttal only repeats the claim." },
              { score: 3, label: "Secure", descriptor: "States a fair counterclaim and answers it with a reason, using a connector that marks the turn." },
            ],
          },
          {
            id: "formal-voice",
            description: "Keeps a formal, respectful voice",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Uses slang, insults, or exaggeration in most sentences." },
              { score: 2, label: "Developing", descriptor: "Mostly formal, with one or two casual or dismissive slips." },
              { score: 3, label: "Secure", descriptor: "Formal and respectful throughout, including toward the other side." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Pick an issue card: phones, lunch, or skate area. Answer each frame with one word or a short phrase: 'We should ___.' 'Because ___.' 'The other side worries about ___.' 'However, ___.'",
            responseMode: "single_word",
            supports: ["four-part argument frame shown one blank at a time", "issue picture cards"],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "The frame supplies the structure and connectors; the teacher records whether each fill fits its blank (a position, a reason for it, a worry from the other side, an answer to that worry). Not scored by the sentence rubric, and it does not evidence composing the argument.",
            },
          },
          NON_VERBAL: {
            prompt:
              "New issue on the AAC argument board: phones in class. Build your argument in four taps. CLAIM: 'Students SHOULD be allowed to use phones in class' or 'Students SHOULD NOT be allowed to use phones in class.' REASON: 'Phones let students look up facts and use learning apps quickly' or 'Phone alerts pull students' attention away from the lesson.' OTHER SIDE: 'Some families want students to reach them in an emergency' or 'Some students may use phones to play games during class.' ANSWER (after HOWEVER): 'teachers can set phone-free times for tests and lessons' or 'phones can stay in a front basket and still be reached in an emergency.' The board speaks your four parts with HOWEVER before your answer; replay and swap any part.",
            responseMode: "aac_symbol",
            supports: ["AAC argument board with the authored claim, reason, other-side and answer buttons above", "speak-and-revise playback"],
            evidenceClaim: {
              demand: "reconstruction",
              note: "Assembles supplied parts on a new issue. Scored only on the counterclaim-rebuttal criterion, read as consistency: the reason matches the claim, the other-side card opposes it, and the answer addresses that other side. Claim-evidence and formal-voice are not scored at this level; it does not evidence composing sentences.",
            },
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: in a new setting — the school courtyard at break — offer two real activities within reach, such as a basketball and headphones playing the learner's music at a low, comfortable volume. After the learner shows a choice, walk together to the staff member who decides break plans, hand the learner the chosen object, and pause so they can give or show it to that adult. Observe whether the learner chooses, and whether they direct the object or their gaze to the decision-maker. Honor the choice.",
            responseMode: "manipulation",
            supports: ["real break-activity objects in a new setting", "walk-to-the-decision-maker routine with a planned pause"],
            evidenceClaim: {
              demand: "unscored_expression",
              note: "Observes making and delivering a choice to a decision-maker in a new setting; a self-advocacy precursor to argument, not scored as argument.",
            },
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "writing-68-summ-01",
      title: "Final check: reasoning for the other side",
      skillId: "ccss-writing.7.W.1b",
      type: "multiple_choice",
      phase: "summative",
      evidenceClaim: {
        demand: "recognition",
        note: "Choosing the reasoning sentence (with attempts logged) evidences recognizing reasoning that links evidence to claim on new evidence; composing reasoning is evidenced by independent 03 and summative 03.",
      },
      prompt:
        "End-of-unit check 1. Kenji is arguing that Harbor View should KEEP first bell at 7:50. His evidence is card H: 'Of 400 families, 27% say a 3:30 dismissal would disrupt after-school care for younger children.' Which sentence should come next — the reasoning that links this evidence to his claim?",
      difficulty: "stretch",
      assetRefs: ["img-evidence-cards"],
      choices: [
        {
          id: "links",
          label: "That means more than one in four families would have to rearrange child care, a real cost the board should weigh against the benefits of a later start.",
          correct: true,
        },
        { id: "restates", label: "In other words, 27% of families said a 3:30 dismissal would disrupt their after-school care.", correct: false },
        { id: "most-families", label: "This proves that most Harbor View families are against a later start.", correct: false },
        { id: "vague", label: "Families are important, so the board should think about them.", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "selects-reasoning",
            description: "Reaches the reasoning that links the evidence to the claim (from the logged attempts)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Final answer is the restatement or the vague option." },
              { score: 2, label: "Developing", descriptor: "Reaches the linking sentence on a second attempt." },
              { score: 3, label: "Secure", descriptor: "Chooses the linking sentence on the first attempt." },
            ],
          },
          {
            id: "proportional-claim",
            description: "Keeps the conclusion proportional to the evidence — 27% is not 'most families' (from the logged attempts; not scored on the two-choice LOW_VERBAL version, which omits the overclaim)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Final answer is the 'most families' overclaim." },
              { score: 2, label: "Developing", descriptor: "Chooses the overclaim first, then moves off it." },
              { score: 3, label: "Secure", descriptor: "Never chooses the overclaim." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Card H: 27% of families say a 3:30 dismissal would disrupt child care. Tap the sentence that explains why that matters to the board: 'That means more than one in four families would have to rearrange child care…' or 'In other words, 27% of families said…'",
            responseMode: "selection",
            supports: ["two-choice set (reasoning vs. restatement)", "card H enlarged and read aloud"],
          },
          NON_VERBAL: {
            prompt: "Touch each of the four sentences to hear it. Tap the one that explains why card H matters to the board without claiming more than the number shows.",
            responseMode: "selection",
            supports: ["read-aloud on touch", "attempts logged for the rubric; no spoken response required"],
          },
        },
      },
    },
    {
      id: "writing-68-summ-02",
      title: "Final check: revise Lina's draft",
      skillId: "ccss-writing.7.W.5",
      type: "tap",
      phase: "summative",
      evidenceClaim: {
        demand: "recognition",
        note: "Flagging sentences in an unseen draft evidences judging writing against purpose and audience; producing revisions is evidenced by summative 03's revise step.",
      },
      prompt:
        "End-of-unit check 2. Lina, a new writer, argues the other side: keep first bell at 7:50. Read her whole draft as a board member deciding the vote. Tap EVERY sentence that should be revised before the letter is sent — because of tone, missing reasoning, a disrespectful or reason-free rebuttal, or wordiness. Leave the sentences that already do their job, even though you may disagree with her side.",
      difficulty: "stretch",
      assetRefs: ["img-lina-draft"],
      choices: [
        { id: "s1", label: "Sentence 1", correct: false },
        { id: "s2", label: "Sentence 2", correct: true },
        { id: "s3", label: "Sentence 3", correct: false },
        { id: "s4", label: "Sentence 4", correct: true },
        { id: "s5", label: "Sentence 5", correct: false },
        { id: "s6", label: "Sentence 6", correct: true },
        { id: "s7", label: "Sentence 7", correct: true },
      ],
      rubric: {
        criteria: [
          {
            id: "coverage",
            description: "Finds the four sentences that need revision: 2 (tone and exaggeration), 4 (no reasoning), 6 (disrespectful, reason-free rebuttal), 7 (wordy)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Flags two or fewer of sentences 2, 4, 6 and 7." },
              { score: 2, label: "Developing", descriptor: "Flags three of the four." },
              { score: 3, label: "Secure", descriptor: "Flags all four." },
            ],
          },
          {
            id: "precision",
            description: "Leaves the sentences that work unflagged: 1 (claim), 3 (credible evidence), 5 (fair counterclaim)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Flags two or more of sentences 1, 3 and 5." },
              { score: 2, label: "Developing", descriptor: "Flags one of sentences 1, 3 and 5." },
              { score: 3, label: "Secure", descriptor: "Flags none of sentences 1, 3 and 5." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Each of Lina's seven sentences is a tap target and is read aloud when touched. Tap every sentence a board member would want fixed; leave the ones that already work.",
            responseMode: "pointing",
            supports: ["sentence-level tap targets with read-aloud", "no spoken response required"],
            evidenceClaim: {
              demand: "recognition",
              note: "Same judging-the-draft demand as the base item, accessed by pointing; both rubric criteria apply. It does not evidence writing revisions.",
            },
          },
        },
      },
    },
    {
      id: "writing-68-summ-03",
      title: "Your letter to the board",
      skillId: "ccss-writing.8.W.1",
      type: "draw",
      phase: "summative",
      evidenceClaim: {
        demand: "independent_generation",
        note: "Composed on a blank writing canvas; the cards and schedule supply facts, not sentences.",
      },
      prompt:
        "Final task: write your own argument paragraph to the Harbor View board on the writing canvas — type or handwrite it. You may argue FOR or AGAINST the 8:45 start. Include a clear claim; at least two pieces of evidence from the cards or the schedule, each followed by reasoning; the strongest counterclaim, stated fairly; a rebuttal; connectors that show how the parts relate; a formal voice; and a concluding sentence that follows from what you argued. Then reread it as a board member would and revise one sentence for clarity.",
      difficulty: "stretch",
      assetRefs: ["img-evidence-cards", "img-bell-schedule"],
      rubric: {
        criteria: [
          {
            id: "claim-organization",
            description:
              "Claim and organization. STANDARD: all of it. SUPPORTED: the frame supplies the order, so score the arguable claim and whether the conclusion follows. LOW_VERBAL and NON_VERBAL: score only whether the claim and conclusion take the same side.",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No arguable claim, sentences in an order the reader cannot follow, or a conclusion on the opposite side from the claim." },
              { score: 2, label: "Developing", descriptor: "Arguable claim stated; parts present but out of order, or the conclusion does not follow from the argument." },
              { score: 3, label: "Secure", descriptor: "Arguable claim first, parts in a followable order, and a conclusion that follows from the argument (side-consistent claim and conclusion at LOW_VERBAL / NON_VERBAL)." },
            ],
          },
          {
            id: "evidence-reasoning",
            description:
              "Credible, accurate evidence with reasoning that links it to the claim (all levels except PRE_SYMBOLIC; at NON_VERBAL, read as choosing two cards that support the chosen side and the reasoning tile that fits each).",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No evidence, uncredible evidence (cards E or F), misstated facts, or evidence that supports the other side." },
              { score: 2, label: "Developing", descriptor: "Two accurate, credible pieces of evidence, but reasoning only restates them, is missing for one, or does not fit the card." },
              { score: 3, label: "Secure", descriptor: "Two or more accurate, credible pieces of evidence, each followed by reasoning that explains how it supports the claim." },
            ],
          },
          {
            id: "counterclaim-rebuttal",
            description:
              "Counterclaim acknowledged fairly and answered, with connectors marking the relationships (all levels except PRE_SYMBOLIC; at NON_VERBAL, read as choosing the other-side tile and the rebuttal that answers it).",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No counterclaim, a strawman, or a 'counterclaim' that supports the writer's own side." },
              { score: 2, label: "Developing", descriptor: "Fair counterclaim, but the rebuttal gives no reason, does not answer it, or the connector misstates the relationship." },
              { score: 3, label: "Secure", descriptor: "Fair counterclaim answered with a reason, introduced and turned with accurate connectors (e.g., 'Admittedly … However …')." },
            ],
          },
          {
            id: "style-revision",
            description:
              "Formal voice and a revision that improves clarity (STANDARD and SUPPORTED only; the LOW_VERBAL frame and NON_VERBAL tiles supply the wording).",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Casual or disrespectful voice; no revision made." },
              { score: 2, label: "Developing", descriptor: "Mostly formal; a revision was made but does not clearly improve the sentence." },
              { score: 3, label: "Secure", descriptor: "Formal and respectful throughout; the revised sentence is clearer or more concise than the original." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          SUPPORTED: {
            prompt:
              "Write your letter in the eight-box frame — CLAIM, EVIDENCE 1, REASONING 1, EVIDENCE 2, REASONING 2, COUNTERCLAIM, REBUTTAL, CONCLUSION. Each box has one sentence starter you may use or replace ('Harbor View should …', 'According to card …', 'This shows that …', 'Card … also shows …', 'As a result, …', 'Admittedly, …', 'However, …', 'For these reasons, …'). Then revise one box for clarity.",
            responseMode: "text",
            supports: ["eight-box paragraph frame with sentence starters", "argument map pinned beside the canvas"],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Starters and job-labeled boxes cue the structure; the learner composes each sentence. All four rubric criteria apply (claim-organization judged on the claim and conclusion, since the frame supplies the order).",
            },
          },
          LOW_VERBAL: {
            prompt:
              "Build your letter one blank at a time with a word or short phrase: 'Harbor View ___ (should / should not) move first bell to 8:45. According to card ___, ___. This shows ___. Card ___ also shows ___, which means ___. Admittedly, ___. However, ___. For these reasons, the board should ___.'",
            responseMode: "single_word",
            supports: ["argument frame shown one blank at a time", "evidence cards enlarged and read aloud"],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "The frame supplies the sentences, order and connectors. Scored on evidence-reasoning, counterclaim-rebuttal, and side consistency for claim-organization, judged from the fills; style-revision is not scored. It does not evidence composing the paragraph.",
            },
          },
          NON_VERBAL: {
            prompt:
              "On the paragraph board, fill eight job boxes by dragging tiles; touch any tile to hear it. CLAIM: 'Harbor View should move first bell to 8:45 a.m.' or 'Harbor View should keep first bell at 7:50 a.m.' EVIDENCE 1 and EVIDENCE 2: any two of cards A, C, D, G and H. REASONING (one after each card), from these tiles: 'Our 7:50 bell is 40 minutes earlier than doctors recommend.' 'The same change gave Seattle high schoolers more sleep, so it could help us too.' 'Most of us sleep less than experts advise for our age.' 'That money would have to come from other school programs.' 'More than one in four families would have to change child-care plans.' COUNTERCLAIM: 'Admittedly, a later start would push practice to 5:40 p.m.' or 'Admittedly, most of our students sleep under 8 hours.' REBUTTAL: 'However, losing sleep every night costs students more than a later practice.' or 'However, the school could teach healthy sleep habits without paying for new bus routes.' CONCLUSION: 'For these reasons, the board should vote for the 8:45 start.' or 'For these reasons, the board should keep the 7:50 start.' The board reads your letter aloud; swap any tile to revise.",
            responseMode: "manipulation",
            supports: ["drag-to-box paragraph builder with the authored tiles above for both sides", "read-aloud of the assembled letter for revision"],
            evidenceClaim: {
              demand: "reconstruction",
              note: "Assembles the authored tiles. Scored on side consistency (claim-organization), cards that support the chosen side each paired with the reasoning tile that fits it (evidence-reasoning), and the opposing counterclaim tile paired with the rebuttal that answers it (counterclaim-rebuttal); style-revision is not scored. It does not evidence composing sentences.",
            },
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: across three short sessions, run this unit's choice routine with real objects (the hoodie and backpack, or two preferred break activities): offer the choice, offer the alternative once ('Some people choose this'), then walk together to a staff member who makes the decision. Record for each session the choice shown and how (reach, gaze, push away), whether it held when the alternative was offered, whether the learner directed it to the decision-maker, and the support level used. File the record and a photo of the set-up (not of the learner) in the portfolio.",
            responseMode: "manipulation",
            supports: ["three-session observation record", "photographed set-up for the portfolio"],
            evidenceClaim: {
              demand: "unscored_expression",
              note: "Documents position-taking, persistence and self-advocacy precursors; none of the argument-writing rubric criteria are scored at this level.",
            },
          },
        },
      },
    },
  ],
};

export const writing68Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-07T00:00:00Z",
  standards: [
    "ccss-writing.6.W.1a",
    "ccss-writing.6.W.1b",
    "ccss-writing.6.W.1c",
    "ccss-writing.6.W.1d",
    "ccss-writing.7.L.3a",
    "ccss-writing.7.W.1b",
    "ccss-writing.7.W.1d",
    "ccss-writing.7.W.5",
    "ccss-writing.8.W.1a",
    "ccss-writing.8.W.1c",
    "ccss-writing.8.W.1",
  ],
  releaseNotes:
    "Version 1.0.0: first grades 6-8 pack for Sage (K12-4 Wave 4), replacing the fail-closed 'still being checked' card for writing in grades 6-8. AI-authored; this sealed attestation is self-asserted — the curriculum owner's approval of the pack PR is the review of record. A 22-activity argument-writing unit built around one authentic issue — the Harbor View Middle School board's vote on moving first bell from 7:50 to 8:45 a.m. — teaching claims, credible evidence for both sides, reasoning that links evidence to claim, counterclaims and rebuttals, connectors, formal voice, concision and revision for audience, with transfer to a city-park issue and a learner-chosen issue, a composed summative letter, five-level adaptations with declared evidence claims, and six checksum-verified inline-SVG assets.",
});
