/**
 * Social Studies, grades 6-8 — Fall 2026.
 *
 * Complete authored C3-style inquiry anchored on the reviewed
 * `k12w1-social-studies-k-8` graph (grade 6-8 skills). The unit carries one
 * through-line: Harbor View Middle School (a classroom-created case) is
 * split over green "Save Miller Creek" and orange "Build the Skatepark"
 * cause wristbands, and after one cafeteria shouting match the principal
 * proposes banning cause wristbands. The civics club must advise the
 * student council on the compelling question "When should a school be
 * allowed to limit what students say?" — and investigates the real
 * landmark case Tinker v. Des Moines Independent Community School District
 * (armbands worn December 1965; decided 7-2 on February 24, 1969) and the
 * later student-speech cases (Fraser 1986, Hazelwood 1988, Morse 2007,
 * Mahanoy 2021) to answer it.
 *
 * Skills in arc order:
 *   1. c3.6.D1.Q1 (g6) — a compelling question that reaches the field's
 *      central ideas, and supporting questions answerable with sources
 *   2. aivo.social-studies.8.landmark-case-effects (g8) — Tinker's question,
 *      ruling, and what changed after
 *   3. c3.6.D2.His.6 (g6) — how a creator's seat shapes what a source
 *      includes and leaves out
 *   4. aivo.social-studies.7.first-amendment-scenarios (g7) — which First
 *      Amendment freedom a situation involves
 *   5. c3.6.D3.Src.1 (g6) — gathering and corroborating across sources
 *   6. c3.6.D2.His.15 (g6) — weighing the causes of the 1969 outcome
 *      with a remove-it (counterfactual) test
 *   7. c3.6.D2.His.2.continuity (g6) — continuity (Tinker's default rule)
 *      and change (later exceptions) across 1969-2021
 *   8. c3.6.D3.Evi.4 (g6) — claim meets honest counterclaim, using the
 *      Harbor View evidence
 *   9. c3.6.D4.Act.7 (g6) — taking informed action through the lever that
 *      can actually move the rule
 *
 * Accuracy notes for reviewers: the only verbatim quotations from the real
 * record are three phrases from Justice Fortas's majority opinion ("shed
 * their constitutional rights to freedom of speech or expression at the
 * schoolhouse gate"; "materially and substantially interfere", which
 * Fortas quotes from the 1966 Fifth Circuit case Burnside v. Byars; and
 * "undifferentiated fear or apprehension of disturbance is not enough").
 * Doc A is a labeled SUMMARY of the December 14, 1965 principals' policy,
 * not the original text. The quoted words on Docs B and D (an imagined
 * classmate and an imagined parent) and all Harbor View data are
 * CLASSROOM-CREATED and labeled as such on screen; the pack teaches that
 * they model viewpoints but are not historical evidence. Harbor View is a
 * PUBLIC middle school, because Tinker binds public (government) schools. The Vietnam War is
 * framed through the many perspectives Americans held, and the Court is
 * presented as judging the school's rule, never the war or the message.
 *
 * Levels: STANDARD and SUPPORTED learners work the full inquiry;
 * LOW_VERBAL variants accept one word or a tap; NON_VERBAL variants are
 * fully answerable by tap, drag, or AAC; PRE_SYMBOLIC variants are
 * facilitator scripts with age-respectful real materials (wide cloth
 * armband and wristbands with hook-and-loop closures, a school doorway, a
 * ballot box with palm-sized cards, a single-message talking switch), with
 * the observable evidence named in each script. Inline-SVG assets keep the
 * pack self-contained; sealAuthoredPack computes their checksums.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const INCIDENT_LOG_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 136'><g font-family='sans-serif'><rect x='2' y='2' width='296' height='132' rx='6' fill='#fbfaf6' stroke='#6b6b6b' stroke-width='2'/><text x='150' y='17' font-size='9' font-weight='bold' text-anchor='middle' fill='#222'>HARBOR VIEW MIDDLE SCHOOL · Office log, Oct 5-9</text><text x='150' y='28' font-size='7' font-style='italic' text-anchor='middle' fill='#666'>Classroom-created case data</text><rect x='8' y='34' width='284' height='18' fill='#e9eef5'/><rect x='8' y='74' width='284' height='18' fill='#e9eef5'/><g font-size='8' fill='#222'><text x='12' y='46'>Students wearing cause wristbands</text><text x='288' y='46' text-anchor='end'>140 of 620</text><text x='12' y='66'>Classes stopped by a wristband dispute</text><text x='288' y='66' text-anchor='end'>0</text><text x='12' y='86'>Cafeteria shouting matches</text><text x='288' y='86' text-anchor='end'>1 (staff ended it in 5 min)</text><text x='12' y='106'>Family emails about wristbands</text><text x='288' y='106' text-anchor='end'>4 (2 for a ban, 2 against)</text></g><line x1='8' y1='114' x2='292' y2='114' stroke='#bbb'/><text x='150' y='127' font-size='8' text-anchor='middle' fill='#a33333'>Proposed rule: no cause wristbands at school.</text></g></svg>`;

const CASE_PATH_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 106'><g font-family='sans-serif' text-anchor='middle'><text x='170' y='14' font-size='10' fill='#222'>Tinker v. Des Moines: the case's path</text><rect x='4' y='24' width='72' height='62' rx='5' fill='#fdeaea' stroke='#a33333'/><rect x='92' y='24' width='72' height='62' rx='5' fill='#eef0fb' stroke='#3b4aa0'/><rect x='180' y='24' width='72' height='62' rx='5' fill='#eef0fb' stroke='#3b4aa0'/><rect x='268' y='24' width='68' height='62' rx='5' fill='#e6f4ea' stroke='#2e7d4f'/><g stroke='#444' stroke-width='2' fill='#444'><line x1='76' y1='55' x2='88' y2='55'/><polygon points='88,51 92,55 88,59'/><line x1='164' y1='55' x2='176' y2='55'/><polygon points='176,51 180,55 176,59'/><line x1='252' y1='55' x2='264' y2='55'/><polygon points='264,51 268,55 264,59'/></g><g font-size='7' fill='#222'><text x='40' y='38' font-weight='bold'>Dec 1965</text><text x='40' y='50'>Students</text><text x='40' y='61'>suspended, incl.</text><text x='40' y='72'>the 3 who sued</text><text x='128' y='38' font-weight='bold'>1966</text><text x='128' y='50'>U.S. district</text><text x='128' y='61'>court rules</text><text x='128' y='72'>for the school</text><text x='216' y='38' font-weight='bold'>1967</text><text x='216' y='50'>Appeals court</text><text x='216' y='61'>evenly split:</text><text x='216' y='72'>school win stands</text><text x='302' y='38' font-weight='bold'>Feb 24, 1969</text><text x='302' y='50'>Supreme Court</text><text x='302' y='61'>rules 7-2</text><text x='302' y='72'>for students</text></g><text x='170' y='100' font-size='7' fill='#555'>Question: may a public school punish silent, non-disruptive protest?</text></g></svg>`;

const SOURCES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 346 150'><g font-family='sans-serif' text-anchor='middle'><rect x='3' y='6' width='82' height='138' rx='4' fill='#fff' stroke='#2a5d9f'/><rect x='3' y='6' width='82' height='26' rx='4' fill='#2a5d9f'/><rect x='89' y='6' width='82' height='138' rx='4' fill='#fff' stroke='#c0631b'/><rect x='89' y='6' width='82' height='26' rx='4' fill='#c0631b'/><rect x='175' y='6' width='82' height='138' rx='4' fill='#fff' stroke='#6a3d9a'/><rect x='175' y='6' width='82' height='26' rx='4' fill='#6a3d9a'/><rect x='261' y='6' width='82' height='138' rx='4' fill='#fff' stroke='#555'/><rect x='261' y='6' width='82' height='26' rx='4' fill='#555'/><g fill='#fff' font-size='8' font-weight='bold'><text x='44' y='17'>DOC A · 1965</text><text x='130' y='17'>DOC B</text><text x='216' y='17'>DOC C · 1969</text><text x='302' y='17'>DOC D</text></g><g fill='#fff' font-size='6.5'><text x='44' y='28'>Policy (summary)</text><text x='130' y='28'>Imagined classmate</text><text x='216' y='28'>Supreme Court</text><text x='302' y='28'>Letter to the editor</text></g><g fill='#222' font-size='6.6'><text x='44' y='48'>Wearing an armband?</text><text x='44' y='58'>You will be asked</text><text x='44' y='68'>to remove it.</text><text x='44' y='78'>Refuse, and you are</text><text x='44' y='88'>suspended until you</text><text x='44' y='98'>return without it.</text><text x='130' y='48'>‘My friends wore</text><text x='130' y='58'>black to protest the</text><text x='130' y='68'>war and mourn its</text><text x='130' y='78'>dead. I didn’t wear</text><text x='130' y='88'>one. I wasn’t sure.’</text><text x='216' y='48'>Students do not</text><text x='216' y='58'>‘shed their</text><text x='216' y='68'>constitutional rights</text><text x='216' y='78'>... at the</text><text x='216' y='88'>schoolhouse gate.’</text><text x='302' y='48'>‘School is for</text><text x='302' y='58'>lessons. Protests</text><text x='302' y='68'>belong outside the</text><text x='302' y='78'>classroom.’</text><text x='302' y='88'>— a parent</text></g><g font-size='6' fill='#444'><text x='44' y='136'>Des Moines principals</text><text x='130' y='136' font-weight='bold'>CLASSROOM-CREATED</text><text x='216' y='136'>Justice Fortas, majority</text><text x='302' y='136' font-weight='bold'>CLASSROOM-CREATED</text></g></g></svg>`;

const TIMELINE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 360 114'><g font-family='sans-serif' text-anchor='middle'><text x='180' y='14' font-size='10' fill='#222'>Student speech at the U.S. Supreme Court</text><line x1='10' y1='50' x2='352' y2='50' stroke='#333' stroke-width='3'/><polygon points='352,50 342,45 342,55' fill='#333'/><circle cx='30' cy='50' r='6' fill='#888'/><circle cx='90' cy='50' r='6' fill='#2e7d4f'/><circle cx='150' cy='50' r='6' fill='#d9822b'/><circle cx='210' cy='50' r='6' fill='#d9822b'/><circle cx='270' cy='50' r='6' fill='#d9822b'/><circle cx='330' cy='50' r='6' fill='#2e7d4f'/><g font-size='9' fill='#222' font-weight='bold'><text x='30' y='36'>1965</text><text x='90' y='36'>1969</text><text x='150' y='36'>1986</text><text x='210' y='36'>1988</text><text x='270' y='36'>2007</text><text x='330' y='36'>2021</text></g><g font-size='8' fill='#222'><text x='30' y='70'>Armbands</text><text x='90' y='70'>Tinker</text><text x='150' y='70'>Fraser</text><text x='210' y='70'>Hazelwood</text><text x='270' y='70'>Morse</text><text x='330' y='70'>Mahanoy</text></g><g font-size='7' fill='#444'><text x='30' y='81'>worn in Iowa</text><text x='90' y='81'>students win</text><text x='90' y='91'>7-2</text><text x='150' y='81'>school wins</text><text x='210' y='81'>school wins</text><text x='270' y='81'>school wins</text><text x='330' y='81'>student wins</text><text x='330' y='91'>8-1</text></g><circle cx='96' cy='106' r='4' fill='#2e7d4f'/><text x='146' y='109' font-size='7' fill='#333'>= student side wins</text><circle cx='206' cy='106' r='4' fill='#d9822b'/><text x='254' y='109' font-size='7' fill='#333'>= school side wins</text></g></svg>`;

const LEVERS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 142'><g font-family='sans-serif' text-anchor='middle'><text x='165' y='14' font-size='10' fill='#222'>Who can change Harbor View's wristband rule?</text><g stroke-width='1.5'><rect x='4' y='24' width='72' height='52' rx='5' fill='#fff7e0' stroke='#b8860b'/><rect x='88' y='24' width='72' height='52' rx='5' fill='#eef0fb' stroke='#3b4aa0'/><rect x='172' y='24' width='72' height='52' rx='5' fill='#eef0fb' stroke='#3b4aa0'/><rect x='256' y='24' width='70' height='52' rx='5' fill='#eef0fb' stroke='#3b4aa0'/><rect x='4' y='92' width='110' height='42' rx='5' fill='#f2f2f2' stroke='#888'/><rect x='126' y='92' width='200' height='42' rx='5' fill='#f3ebf8' stroke='#6a3d9a'/></g><g stroke='#444' stroke-width='2' fill='#444'><line x1='76' y1='50' x2='84' y2='50'/><polygon points='84,46 88,50 84,54'/><line x1='160' y1='50' x2='168' y2='50'/><polygon points='168,46 172,50 168,54'/><line x1='244' y1='50' x2='252' y2='50'/><polygon points='252,46 256,50 252,54'/></g><g font-size='7.5' font-weight='bold' fill='#222'><text x='40' y='37'>Students, clubs</text><text x='124' y='37'>Student council</text><text x='208' y='37'>Principal</text><text x='291' y='37'>School board</text><text x='59' y='105'>City council</text><text x='226' y='105'>Courts</text></g><g font-size='6.5' fill='#333'><text x='40' y='50'>research, petition,</text><text x='40' y='60'>speak at meetings</text><text x='124' y='50'>votes on a</text><text x='124' y='60'>recommendation</text><text x='208' y='50'>sets school rules</text><text x='208' y='60'>(within the law)</text><text x='291' y='50'>adopts district</text><text x='291' y='60'>policy in public</text><text x='59' y='117'>runs city land and parks,</text><text x='59' y='127'>not school rules</text><text x='226' y='117'>decide whether a rule violates rights,</text><text x='226' y='127'>only after someone files a lawsuit</text></g></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "social-studies-6-8-fall-2026",
  title: "Social Studies · Grades 6-8 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "social_studies",
  gradeBand: "6",
  skillGraphRefs: ["k12w1-social-studies-k-8"],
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
        "The full inquiry: learners read the Harbor View office log, the four labeled source cards, the case path, and the 1965-2021 timeline, then classify, corroborate, sequence, weigh causes, and argue claim and counterclaim in speech or writing before designing an informed-action plan.",
      supports: ["read-aloud prompt audio", "source cards and data table pinned beside every item"],
      responseModes: ["selection", "verbal", "text", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Each inquiry move is chunked — question, source, sourcing question, conclusion — with a modeled think-aloud before practice; choice sets stay at three, sentence frames are offered for claims and counterclaims, and extra thinking time is always on.",
      supports: ["modeled think-aloud before each new move", "claim/counterclaim sentence frames", "three-choice limit"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Short prompts carry the same historical and civic reasoning, answered with one key word (speech, petition, disruption, cafeteria) or a tap on a source card, log row, or choice card.",
      supports: ["key-word banks for each concept", "tappable source cards and log rows"],
      responseModes: ["single_word", "selection", "pointing"],
    },
    NON_VERBAL: {
      description:
        "Every task is answerable without speech: learners tap source cards and log rows, drag case-path and timeline cards into order, sort cards into MISSING or CONTINUITY/CHANGE zones, and build claims and action plans from tiles or AAC messages.",
      supports: ["drag-and-drop case-path, timeline, and plan boards", "AAC message bar with unit vocabulary (speech, rule, evidence, vote)"],
      responseModes: ["selection", "pointing", "manipulation", "aac_symbol"],
    },
    PRE_SYMBOLIC: {
      description:
        "Facilitator-mediated civic participation with age-respectful real materials: wearing or declining a wide cloth armband or wristband (hook-and-loop, no small parts), walking through the school doorway as the 'schoolhouse gate', comparing a quiet armband with a desk bell during work time, casting a palm-sized ballot card, and pressing a single-message talking switch to deliver the club's recommendation. Evidence is observed choice, refusal, attention, and participation, recorded across sessions.",
      supports: [
        "real-object kit: cloth armband, two cloth wristbands, ballot box with palm-sized cards, talking switch",
        "facilitator script with named observation points, every refusal honored",
      ],
      responseModes: ["manipulation", "gesture", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-incident-log",
      kind: "inline_svg",
      src: INCIDENT_LOG_SVG,
      alt: "A classroom-created Harbor View Middle School office log for October 5-9: 140 of 620 students wore cause wristbands; 0 classes were stopped by a wristband dispute; 1 cafeteria shouting match, ended by staff in 5 minutes; 4 family emails, 2 for a ban and 2 against. Below: Proposed rule: no cause wristbands at school.",
    },
    {
      id: "img-case-path",
      kind: "inline_svg",
      src: CASE_PATH_SVG,
      alt: "The path of Tinker v. Des Moines in four boxes: December 1965, students suspended for armbands, including the three who sued; 1966, a U.S. district court rules for the school; 1967, the appeals court is evenly split so the school's win stands; February 24, 1969, the Supreme Court rules 7-2 for the students. Caption: Question: may a public school punish silent, non-disruptive protest?",
    },
    {
      id: "img-sources",
      kind: "inline_svg",
      src: SOURCES_SVG,
      alt: "Four source cards. Doc A, 1965, a summary of the Des Moines principals' policy: a student wearing an armband is asked to remove it and, if they refuse, is suspended until they return without it. Doc B, a classroom-created imagined classmate: 'My friends wore black to protest the war and mourn its dead. I didn't wear one. I wasn't sure.' Doc C, 1969, Justice Fortas for the Supreme Court majority: students do not 'shed their constitutional rights ... at the schoolhouse gate.' Doc D, a classroom-created parent's letter to the editor: 'School is for lessons. Protests belong outside the classroom.'",
    },
    {
      id: "img-speech-timeline",
      kind: "inline_svg",
      src: TIMELINE_SVG,
      alt: "A timeline of student-speech cases at the U.S. Supreme Court: 1965 armbands worn in Iowa; 1969 Tinker, students win 7-2; 1986 Fraser, school wins; 1988 Hazelwood, school wins; 2007 Morse, school wins; 2021 Mahanoy, student wins 8-1. Green dots mark student-side wins and orange dots mark school-side wins.",
    },
    {
      id: "img-levers",
      kind: "inline_svg",
      src: LEVERS_SVG,
      alt: "A diagram titled Who can change Harbor View's wristband rule: arrows run from Students and clubs (research, petition, speak at meetings) to Student council (votes on a recommendation) to Principal (sets school rules within the law) to School board (adopts district policy in public). Separate boxes: City council runs city land and parks, not school rules; Courts decide whether a rule violates rights, only after someone files a lawsuit.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "ss-68-inst-01",
      title: "The Harbor View wristband dispute",
      skillId: "c3.6.D1.Q1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Case file: Harbor View Middle School, a public middle school, this October. The city is deciding whether the empty lot beside Miller Creek becomes a restored wetland or a skatepark, and students took sides — green 'Save Miller Creek' wristbands against orange 'Build the Skatepark' wristbands. After one shouting match in the cafeteria, the principal proposed a rule: no cause wristbands at school. Your civics club has been asked to advise the student council. Our COMPELLING question is: 'When should a school be allowed to limit what students say?' It is compelling because it reaches the central ideas of civics — rights, order, and who holds authority — and well-informed people still disagree about it. SUPPORTING questions are narrower and can be answered with sources, such as 'What did the Supreme Court decide when students wore protest armbands in 1965?' Start with the office log: it is our first piece of evidence, and it is classroom-created case data for this unit.",
      difficulty: "intro",
      assetRefs: ["img-incident-log"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Big question: when can a school limit what students say? The principal wants to ban wristbands. Look at the log. How many classes were stopped? Say the number.",
            responseMode: "single_word",
            supports: ["log row highlights as it is read aloud", "number word or digit accepted"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: show the learner two wide cloth wristbands with hook-and-loop closures, one green and one orange. Say, 'Students at a school wore these to show what they care about.' Let the learner feel both, then offer them side by side at chest height and wait. Fasten whichever one the learner reaches for or looks at longest; if the learner pushes both away, say 'You chose not to wear one' and honor it. Observe and record: reach, sustained gaze, push-away, and how long the learner keeps a chosen band on.",
            responseMode: "manipulation",
            supports: ["two cloth wristbands, no small parts", "choice offered at chest height with a 10-second wait", "refusal honored and recorded as a choice"],
          },
        },
      },
    },
    {
      id: "ss-68-inst-02",
      title: "Tinker v. Des Moines: question, ruling, what changed",
      skillId: "aivo.social-studies.8.landmark-case-effects",
      type: "narration",
      phase: "instruction",
      prompt:
        "Our main supporting case comes from Des Moines, Iowa. In December 1965 a group of adults and students meeting at the Eckhardt family's home planned for students to wear black armbands to express their objection to the Vietnam War, to mourn those killed in it, and to support a call for a holiday truce. Principals learned of the plan and on December 14 adopted a rule: a student wearing an armband would be asked to remove it, and a student who refused would be suspended until they returned without it. On December 16 and 17, Mary Beth Tinker (13), Christopher Eckhardt (16), and John Tinker (15) wore armbands anyway. They were among the students suspended, and these three, through their families, went to court. Follow the case path: a federal district court sided with the school in 1966; in 1967 the court of appeals split evenly, so that ruling stood; then on February 24, 1969, the Supreme Court ruled 7-2 for the students. Justice Abe Fortas wrote that students do not 'shed their constitutional rights to freedom of speech or expression at the schoolhouse gate.' Because public schools are part of government, the First Amendment limits them. To study any landmark case, track three things: the QUESTION the Court answered, the RULING, and what CHANGED after.",
      difficulty: "intro",
      assetRefs: ["img-case-path"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The case path lights up one box at a time: students suspended, a court sides with the school, the appeals court splits, the Supreme Court sides with the students. Tap each box as it lights. At the end, tap the box where the students finally won.",
            responseMode: "pointing",
            supports: ["box-by-box highlighting with narration", "winning box confirmed with a green outline"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: fasten a wide black cloth armband (hook-and-loop) on your own arm and offer a matching one to the learner; if declined, carry it for them. Walk together to the classroom doorway. Pause at the threshold and say, 'Rights come through the school door with you,' then walk through together. Repeat the walk twice. Observe and record: whether the learner accepts or explores the armband, orients toward the doorway, moves with you through it, or anticipates the pause on the second walk.",
            responseMode: "gesture",
            supports: ["real doorway as the 'schoolhouse gate'", "the same short phrase each walk for predictability", "armband fastened loosely, optional, never forced"],
          },
        },
      },
    },
    {
      id: "ss-68-inst-03",
      title: "Every source sits in a seat",
      skillId: "c3.6.D2.His.6",
      type: "narration",
      phase: "instruction",
      prompt:
        "Every source is created from a seat — a position and a purpose. Before trusting a source, ask four sourcing questions: WHO made it, WHEN, WHY, and for WHOM? Then ask what that seat would lead the creator to include or leave out. Doc A, the 1965 policy, was written by principals responsible for keeping order, so it states the rule and the penalty but not the students' reasons. Doc C, from 1969, was written by a justice explaining a legal decision to the whole country. A seat is not the same as a lie; it is a reason to read for what is missing. Remember that in 1965 most Americans still supported the war while a growing minority opposed it, and many families had relatives serving — so every account carries its author's stake. Doc A is a SUMMARY of the principals' policy, not its original wording, so a careful historian checks the original when possible. One more note: Docs B and D are CLASSROOM-CREATED — an imagined classmate and an imagined parent — that model viewpoints from the time. They help us think about perspectives, but they are not historical evidence and cannot prove what happened.",
      difficulty: "intro",
      assetRefs: ["img-sources"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Every source has a seat: who made it and why. Look at Doc A's bottom line. Who wrote Doc A? Say one word.",
            responseMode: "single_word",
            supports: ["WHO line on each card is highlighted", "word bank: principals, students, parent, justice"],
          },
          NON_VERBAL: {
            prompt:
              "Each card has a WHO line at the bottom. Tap the WHO line on all four cards. Then tap the two cards marked CLASSROOM-CREATED — the ones that are examples, not evidence.",
            responseMode: "pointing",
            supports: ["WHO lines enlarged as tap targets", "CLASSROOM-CREATED labels outlined after the first tap"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "ss-68-guided-01",
      title: "Which freedom did the armbands use?",
      skillId: "aivo.social-studies.7.first-amendment-scenarios",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's classify it together. The First Amendment protects five freedoms: religion, speech, press, assembly, and petition. Step 1 — what did the students DO? They wore a silent symbol to share a message. Step 2 — which freedom covers sharing a message, even one with no words? Step 3 — rule out the freedoms that describe something else: a newspaper publishing, or a formal request delivered to the government. Which freedom did the armbands mainly involve?",
      difficulty: "core",
      choices: [
        { id: "speech", label: "Freedom of speech — a symbol worn to share a message is expression", correct: true },
        { id: "press", label: "Freedom of the press — newspapers reported on the armbands", correct: false },
        { id: "petition", label: "Right to petition — the students hoped the government would call a truce", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The armband sends a message without words. Which freedom is that? Tap one card: speech, press, or petition.",
            responseMode: "selection",
            supports: ["three short word cards, one per answer choice", "picture icon on each card"],
          },
          NON_VERBAL: {
            prompt:
              "Three freedom cards: a speech bubble (speech), a newspaper (press), a signed sheet handed to an official (petition). Tap the card that matches wearing a silent armband to share a message.",
            responseMode: "selection",
            supports: ["icon cards with labels", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "ss-68-guided-02",
      title: "Read Doc A from its seat",
      skillId: "c3.6.D2.His.6",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's source Doc A step by step. WHO: Des Moines principals. WHEN: December 1965, before the protest. WHY: to stop a planned protest and keep order. For WHOM: students and families. With that seat in mind, which detail is Doc A LEAST likely to include?",
      difficulty: "core",
      assetRefs: ["img-sources"],
      choices: [
        { id: "reasons", label: "The students' reasons for wearing the armbands", correct: true },
        { id: "penalty", label: "What happens to a student who refuses to remove an armband", correct: false },
        { id: "date", label: "The year the rule was put in place", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Doc A comes from the principals' seat. Two cards: 'the penalty for refusing' and 'the students' reasons'. Drag the card Doc A leaves out into the MISSING box.",
            responseMode: "manipulation",
            supports: ["two-card drag with a MISSING drop zone", "Doc A text read aloud on touch"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place a clipboard with a school-letterhead page and a black cloth armband on the table. A staff member wearing a school lanyard sits on one side; a peer sits on the other. Say, 'The school wrote the rule. A student wore the armband.' Hand the learner the clipboard and say, 'Whose is this?' then do the same with the armband. Model once, then fade. Observe and record: whether the learner moves, pushes, or looks toward the matching person for each object.",
            responseMode: "manipulation",
            supports: ["real school clipboard and cloth armband", "model-once-then-fade routine", "gaze toward the right person counts"],
          },
        },
      },
    },
    {
      id: "ss-68-guided-03",
      title: "Corroborate Diego's claim",
      skillId: "c3.6.D3.Src.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Diego wants to write: 'In December 1965, Des Moines principals adopted a rule that students who refused to remove armbands would be suspended.' To corroborate a claim, check it against more than one source — the strongest are made by different creators for different purposes. Let's test each option. Doc A is only a modern SUMMARY of the principals' policy, so on its own it is one retelling. Doc C's full 1969 opinion, written by the Court, describes the same December 14 rule. Which option best corroborates Diego's claim?",
      difficulty: "core",
      assetRefs: ["img-sources"],
      choices: [
        {
          id: "opinion-and-original",
          label: "Doc C's full opinion, checked against the original 1965 policy that Doc A summarizes",
          correct: true,
        },
        { id: "b-and-d", label: "Doc B and Doc D — together they show both sides", correct: false },
        { id: "a-alone", label: "Doc A alone — it describes the rule clearly", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Diego says the principals made an armband rule in 1965. Tap the best check: 'the court opinion plus the original policy' or 'Docs B and D'.",
            responseMode: "selection",
            supports: ["two-choice cards tied to the real answer choices", "each source card read aloud on touch"],
          },
        },
      },
    },
    {
      id: "ss-68-guided-04",
      title: "Weigh the causes of the 1969 outcome",
      skillId: "c3.6.D2.His.15",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Historians weigh causes with a REMOVE-IT test: imagine a factor gone, then ask whether the outcome would likely change. Let's model one together. Factor: the Des Moines schools had allowed other political symbols, such as campaign buttons. Remove it — the students would still have had a record showing their silent armbands disrupted nothing, so that factor helped but probably did not decide the case. Now run the test yourself on the other two factors. Which factor mattered MOST to the students' 1969 win?",
      difficulty: "core",
      choices: [
        { id: "no-disruption-record", label: "The record showed no evidence the armbands disrupted school", correct: true },
        { id: "buttons-allowed", label: "The school had allowed other political symbols, such as campaign buttons", correct: false },
        { id: "opinion-shift", label: "By 1969, more Americans opposed the war than in 1965", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "The Court asked: would the armbands cause big problems at school? Which fact mattered most for the students' win? Tap one card: 'no proof of problems', 'buttons were allowed', or 'more people opposed the war'.",
            responseMode: "selection",
            supports: ["three short cards tied to the answer choices", "the remove-it test shown as a crossed-out card"],
          },
          NON_VERBAL: {
            prompt:
              "Three factor cards. Drag one card off the table at a time; after each, tap 'outcome likely flips' or 'outcome stays'. Then tap the card that mattered most.",
            responseMode: "manipulation",
            supports: ["remove-it board with a two-button prediction after each removal", "factor cards with icons"],
          },
        },
      },
    },
    {
      id: "ss-68-guided-05",
      title: "Model an honest counterclaim",
      skillId: "c3.6.D3.Evi.4",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's model an honest argument about 1965 before you build one about Harbor View. CLAIM: 'The Des Moines armband rule was not justified.' EVIDENCE: the armbands were silent, and the record showed no classes disrupted. A fair arguer now states the STRONGEST counterclaim — the best case for the other side, not a weak version that is easy to knock down — and then answers it. Which is the strongest honest counterclaim?",
      difficulty: "core",
      choices: [
        {
          id: "fear-of-conflict",
          label: "Officials feared that, with the war dividing the community, a protest at school could spark conflict, so they acted before trouble started",
          correct: true,
        },
        { id: "attention", label: "The students only wanted attention, so their message did not count", correct: false },
        { id: "fashion", label: "Black armbands do not match the school colors", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Our claim card says 'the armband rule was not justified.' Three OTHER SIDE cards: 'officials feared conflict', 'they wanted attention', 'wrong colors'. Drag the strongest other-side card into the COUNTERCLAIM box.",
            responseMode: "manipulation",
            supports: ["claim card pinned on the left", "COUNTERCLAIM drop box on the right"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "ss-68-indep-01",
      title: "Rebuild the case path",
      skillId: "aivo.social-studies.8.landmark-case-effects",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "On your own, rebuild how Tinker v. Des Moines moved through the courts. The cards have no dates. Drag them into order from first to last.",
      difficulty: "core",
      choices: [
        { id: "suspended", label: "Students, including the three who later sued, are suspended for wearing armbands", value: "slot-1" },
        { id: "district", label: "A federal district court rules for the school", value: "slot-2" },
        { id: "appeals", label: "The appeals court splits evenly, so the school's win stands", value: "slot-3" },
        { id: "supreme", label: "The Supreme Court rules 7-2 for the students", value: "slot-4" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Four picture cards: an armband with a 'suspended' slip, a courthouse with a school flag, a split scale, and the Supreme Court building with a student flag. Drag them onto the path, first to last.",
            responseMode: "manipulation",
            supports: ["picture cards with short captions", "snap-to-slot path board"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set up a two-part first-then board on the table. Place the black cloth armband on FIRST and say, 'First, students wore armbands.' Hold up a wooden gavel and say, 'Then, the court decided.' Model placing the gavel on THEN. On later trials, hand the learner the gavel and wait. Observe and record: whether the learner places, pushes, or looks toward the THEN side, and whether placement becomes more consistent across sessions.",
            responseMode: "manipulation",
            supports: ["first-then board with real armband and wooden gavel", "modeled trial, then wait-time trials"],
          },
        },
      },
    },
    {
      id: "ss-68-indep-02",
      title: "Match the later cases",
      skillId: "c3.6.D2.His.2.continuity",
      type: "match",
      phase: "independent_practice",
      prompt:
        "After 1969, the Supreme Court heard more student-speech cases. Use the timeline to see which side won each one, then match each case to what it decided.",
      difficulty: "stretch",
      assetRefs: ["img-speech-timeline"],
      choices: [
        { id: "fraser", label: "Bethel v. Fraser (1986)", value: "A lewd speech at a school assembly could be punished" },
        {
          id: "hazelwood",
          label: "Hazelwood v. Kuhlmeier (1988)",
          value: "A school could edit its own school-sponsored newspaper for legitimate teaching reasons",
        },
        {
          id: "morse",
          label: "Morse v. Frederick (2007)",
          value: "At a school-supervised event, a banner reasonably read as promoting illegal drug use could be banned",
        },
        { id: "mahanoy", label: "Mahanoy v. B.L. (2021)", value: "A cheerleader's weekend post, made off campus, was protected in her case" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Four case cards sit on the timeline. Four rule cards have pictures: a microphone at an assembly, a school newspaper with an editor's pen, a banner at a school-supervised event, a phone posting off campus on a weekend. Drag each rule card onto its case.",
            responseMode: "manipulation",
            supports: ["picture rule cards read aloud on touch", "drop zones on the timeline itself"],
          },
        },
      },
    },
    {
      id: "ss-68-indep-03",
      title: "Find the counterclaim's best evidence",
      skillId: "c3.6.D3.Evi.4",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Amara's claim: 'Under the Tinker test, Harbor View's wristband ban is not justified.' An honest argument states the strongest counterclaim, too — so find the best evidence for the OTHER side. Tap the one log row that most supports the principal's worry about disruption.",
      difficulty: "core",
      assetRefs: ["img-incident-log"],
      choices: [
        { id: "cafeteria", label: "Cafeteria shouting matches: 1 (staff ended it in 5 min)", correct: true },
        { id: "classes", label: "Classes stopped by a wristband dispute: 0", correct: false },
        { id: "wearing", label: "Students wearing cause wristbands: 140 of 620", correct: false },
        { id: "emails", label: "Family emails about wristbands: 4 (2 for a ban, 2 against)", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which log row shows trouble that helps the principal's side? Tap that row.",
            responseMode: "selection",
            supports: ["log rows read aloud one at a time", "each row is one large card"],
          },
          NON_VERBAL: {
            prompt:
              "The principal worries about disorder. Each log row has an icon: wristband, empty classroom, raised voices, envelope. Tap the row that shows disorder.",
            responseMode: "pointing",
            supports: ["icon beside each log row", "rows are large tap targets"],
          },
        },
      },
    },
    {
      id: "ss-68-indep-04",
      title: "Write your supporting questions",
      skillId: "c3.6.D1.Q1",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Draft TWO supporting questions for our compelling question, 'When should a school be allowed to limit what students say?' Make one about the 1965 Des Moines case and one about Harbor View today. Each must be answerable with a source you could actually find, so name that source after each question.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "supporting-fit",
            description: "Each question is narrower than the compelling question and helps answer it",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Repeats the compelling question, or asks something unrelated to school speech." },
              { score: 2, label: "Developing", descriptor: "One question is focused and relevant; the other is too broad, too trivial, or off topic." },
              { score: 3, label: "Secure", descriptor: "Both questions are focused, one per case, and each clearly feeds the compelling question." },
            ],
          },
          {
            id: "answerable-source",
            description: "Names a real, findable source that could answer each question",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names no source, or one that could not exist or would not answer the question." },
              { score: 2, label: "Developing", descriptor: "Names a fitting source for one question only." },
              { score: 3, label: "Secure", descriptor: "Names a fitting source for each question, such as the 1969 opinion or the school's office log." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Your word finishes a supporting question: 'What does the evidence show about ___ at Harbor View?' Say one word, like disruption, rules, or votes. Then say the source you would check: log, policy, or opinion.",
            responseMode: "single_word",
            supports: ["question frame shown and read aloud", "key-word bank with icons"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "ss-68-form-01",
      title: "Check: what could have flipped the outcome?",
      skillId: "c3.6.D2.His.15",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check your cause-weighing with the remove-it test turned around. Imagine ONE fact about the Des Moines case had been different. Which change would MOST likely have flipped the 1969 outcome to a win for the school?",
      difficulty: "stretch",
      choices: [
        {
          id: "evidence-of-disruption",
          label: "Officials had shown real evidence that the armbands were disrupting classes",
          correct: true,
        },
        { id: "war-popular", label: "More Americans had supported the war in 1969", correct: false },
        { id: "older-students", label: "All three students had been in high school instead of junior high", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "The Court asked: would the armbands cause big problems at school? What change would have helped the school win? Tap one card: 'proof the armbands were stopping classes', 'more people supporting the war', or 'older students'.",
            responseMode: "selection",
            supports: ["three short cards tied to the answer choices", "a stopped-class picture on the first card"],
          },
        },
      },
    },
    {
      id: "ss-68-form-02",
      title: "Check: the signatures for Miller Creek",
      skillId: "aivo.social-studies.7.first-amendment-scenarios",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Back at Harbor View, the Save Miller Creek group collects 300 signatures asking the city council to fund a creek cleanup and hands them to council members at a public meeting. Which First Amendment freedom does that action mainly use?",
      difficulty: "core",
      choices: [
        { id: "petition", label: "The right to petition the government", correct: true },
        { id: "assembly", label: "Freedom of assembly — they went to a meeting together", correct: false },
        { id: "religion", label: "Freedom of religion — they believe strongly in their cause", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Students hand signed requests to the city council. Which freedom? Tap one word card: petition, assembly, or religion.",
            responseMode: "selection",
            supports: ["three word cards tied to the answer choices", "picture of the signature sheet"],
          },
          NON_VERBAL: {
            prompt:
              "Picture: students handing a signed sheet to council members. Tap the matching freedom card: a signed sheet (petition), a crowd (assembly), or a place of worship (religion).",
            responseMode: "selection",
            supports: ["icon freedom cards", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "ss-68-form-03",
      title: "Check: what changed, what continued",
      skillId: "c3.6.D2.His.2.continuity",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Look across the whole timeline from 1969 to 2021. Which statement correctly separates the CONTINUITY from the CHANGE in student-speech law?",
      difficulty: "core",
      assetRefs: ["img-speech-timeline"],
      choices: [
        {
          id: "default-plus-exceptions",
          label: "Continuity: Tinker stayed the starting rule. Change: later cases added narrow exceptions",
          correct: true,
        },
        { id: "overturned", label: "Change: Hazelwood overturned Tinker, so students lost speech rights at school", correct: false },
        { id: "frozen", label: "Continuity only: nothing about the rules changed after 1969", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Two labels: CONTINUITY and CHANGE. Two idea cards: 'students keep speech rights at school' and 'new exceptions were added'. Drag each label onto its idea card.",
            responseMode: "manipulation",
            supports: ["two-label drag board", "timeline stays visible above the board"],
          },
        },
      },
    },
    {
      id: "ss-68-form-04",
      title: "Check: probe Doc D's seat",
      skillId: "c3.6.D2.His.6",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Doc D is a classroom-created letter written in the voice of a 1965 parent. Suppose a real letter like it turned up in an archive. Which sourcing question would best reveal how the writer's seat shapes the letter?",
      difficulty: "stretch",
      assetRefs: ["img-sources"],
      choices: [
        {
          id: "stake",
          label: "What did this parent stand to gain or lose, and whose views does the letter leave out?",
          correct: true,
        },
        { id: "printed", label: "Was it printed in a newspaper? If so, it must be accurate", correct: false },
        { id: "hindsight", label: "Does the letter agree with the Supreme Court's 1969 ruling?", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Doc D speaks from a parent's seat. Two people cards: a student who wore an armband, and the parent who wrote Doc D. Tap the person whose view Doc D leaves out.",
            responseMode: "pointing",
            supports: ["two picture cards", "Doc D read aloud on touch"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "ss-68-reteach-01",
      title: "Reteach: a rule plus exceptions",
      skillId: "c3.6.D2.His.2.continuity",
      type: "narration",
      phase: "reteach",
      prompt:
        "If you chose 'Hazelwood overturned Tinker,' try reading the timeline as a DEFAULT RULE plus EXCEPTIONS. Tinker set the default: public-school students keep their right to expression unless it would substantially disrupt school or invade the rights of others. Fraser, Hazelwood, and Morse each carved out one narrow exception for one kind of speech — lewd assembly speech, school-sponsored publications, and messages read as promoting illegal drug use at school-supervised events. None of them erased the default, and in 2021 Mahanoy sided with a cheerleader whose weekend post was made off campus, while saying schools keep some interest in off-campus speech. So the continuity is the default rule; the change is the growing list of exceptions. When you meet a later case, ask: did it replace the rule, or add a carve-out?",
      difficulty: "intro",
      assetRefs: ["img-speech-timeline"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Tinker is the main rule. Fraser, Hazelwood, and Morse are small exceptions. Did they erase the main rule? Say yes or no.",
            responseMode: "single_word",
            supports: ["main-rule card stays lit while exceptions appear", "yes/no word cards"],
          },
          NON_VERBAL: {
            prompt:
              "A big card says MAIN RULE: TINKER. Three small cards say EXCEPTION. Drag the three exception cards around the main rule card — the main rule stays in the middle.",
            responseMode: "manipulation",
            supports: ["hub-and-spoke drag board", "main-rule card locked in place"],
          },
        },
      },
    },
    {
      id: "ss-68-reteach-02",
      title: "Reteach: the decisive cause was the missing evidence",
      skillId: "c3.6.D2.His.15",
      type: "narration",
      phase: "reteach",
      prompt:
        "If you chose 'more Americans supporting the war' on the cause check, weigh the causes again by looking at what the Court was asked. It was not asked whether the war was right or popular. It was asked whether the SCHOOL's rule fit the Constitution, so the war's popularity was not a cause the ruling rested on. The decisive cause of the students' win was missing evidence: officials could not show that silent armbands would 'materially and substantially interfere' with schoolwork or discipline — a standard the Court borrowed from an earlier lower-court case — and Justice Fortas wrote that 'undifferentiated fear or apprehension of disturbance is not enough.' Remove that missing evidence — give the school proof of real disruption — and the outcome could flip. Picture a quiet cloth armband during a math lesson. Now picture a student ringing a bell during the same lesson. The bell interrupts; the armband does not. Because the decisive factor was disruption rather than the message or its popularity, the same reasoning protects a student wearing an armband that SUPPORTS a war.",
      difficulty: "intro",
      assetRefs: ["img-case-path"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Two short scenes play during a math lesson: a student wearing a quiet armband, and a student ringing a bell. Tap the scene where the lesson is interrupted.",
            responseMode: "pointing",
            supports: ["two side-by-side scene cards", "lesson-stopped icon appears after the choice"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: during a quiet work period, show a black cloth armband and a desk bell. Wear the armband and keep working: nothing stops. Then ring the bell once: stop, look up, and say 'The bell stops the lesson.' (Skip the bell for a sound-sensitive learner and use a light switched off and on instead.) Offer the learner both items for the next work period. Observe and record: which item the learner chooses, whether they anticipate the interruption, and their reaction to quiet versus interrupted work.",
            responseMode: "manipulation",
            supports: ["cloth armband and desk bell (or light-switch alternative)", "same contrast repeated across sessions"],
          },
        },
      },
    },
    {
      id: "ss-68-reteach-03",
      title: "Reteach: give every source a passport",
      skillId: "c3.6.D3.Src.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "If you treated 'printed in a newspaper' as proof, or used Docs B and D as evidence, try a different picture: every source needs a PASSPORT before it crosses into your argument. Stamp one: ORIGIN — is it a real document from the time, or classroom-created? Stamp two: SEAT — who made it, and what did they want? Stamp three: CORROBORATED BY — which independent source agrees? Doc A is a summary of a real 1965 policy, so its origin stamp says 'check the original if you can'; its seat is the principals'; and the 1969 opinion, written by the Court, describes the same rule. Doc D fails stamp one, so it can show a viewpoint but cannot prove anything. Publication alone is not a stamp; a newspaper can print a mistaken letter.",
      difficulty: "intro",
      assetRefs: ["img-sources"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "A source needs three stamps: real, seat, agrees. Doc D is classroom-created. Can it prove what happened? Say yes or no.",
            responseMode: "single_word",
            supports: ["three passport stamps shown as icons", "yes/no word cards"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "ss-68-trans-01",
      title: "The group-chat rumor",
      skillId: "c3.6.D3.Src.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New context, same skill. A Harbor View group chat says the cafeteria argument was 'a huge brawl with twenty kids.' Jonah wants to quote it in the club's recommendation. The office log lists one shouting match that staff ended in five minutes. What should the club do before using the group-chat claim?",
      difficulty: "stretch",
      assetRefs: ["img-incident-log"],
      choices: [
        {
          id: "corroborate",
          label: "Check it against the office log and an adult or student who saw it, and use only what independent sources agree on",
          correct: true,
        },
        { id: "popular", label: "Use it — so many students shared it that it must be true", correct: false },
        { id: "dismiss-all", label: "Ignore every student account, because students always take sides", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "The chat says 'huge brawl.' The log says one argument, five minutes. Before we trust the chat, what should we do? Tap one card: check it, share it, or ignore all students.",
            responseMode: "selection",
            supports: ["three cards tied to the answer choices", "chat and log shown side by side"],
          },
          NON_VERBAL: {
            prompt:
              "The chat says 'huge brawl.' The log says one short argument. Three buttons: 'check with the log and a witness', 'share it', 'delete all student accounts'. Tap what the club should do first.",
            responseMode: "selection",
            supports: ["chat bubble beside the log row", "three large picture buttons"],
          },
        },
      },
    },
    {
      id: "ss-68-trans-02",
      title: "Pull the lever that can move the rule",
      skillId: "c3.6.D4.Act.7",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Take informed action. The club wants Harbor View's proposed wristband ban changed. Use the diagram to decide who actually holds each lever. Which plan is realistic AND aimed at a lever that can move this rule?",
      difficulty: "stretch",
      assetRefs: ["img-levers"],
      choices: [
        {
          id: "council-principal-board",
          label: "Bring the log evidence and a written recommendation to the student council and the principal, then to public comment at a school board meeting if needed",
          correct: true,
        },
        {
          id: "city-council",
          label: "Ask the city council to overrule the principal, since it is already deciding the creek lot",
          correct: false,
        },
        { id: "supreme-court", label: "File the case directly with the U.S. Supreme Court this week", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Who sets school rules? Look at the diagram. Tap the box: principal, city council, or courts.",
            responseMode: "selection",
            supports: ["diagram boxes are tap targets", "one-line prompt audio"],
          },
          NON_VERBAL: {
            prompt:
              "Drag the club's recommendation folder along the arrows of the diagram: students, then student council, then principal, then school board. Leave out the boxes that cannot change a school rule.",
            responseMode: "manipulation",
            supports: ["folder token that snaps to diagram boxes", "arrows highlight as the folder moves"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner a sturdy folder holding the club's one-page recommendation. A staff member wearing a school lanyard, standing in for the principal, waits across the room with an open hand. Walk with the learner and say, 'This goes to the person who makes school rules.' Observe and record: whether the learner holds the folder, moves toward the staff member, and releases it into the open hand, with how much physical support.",
            responseMode: "manipulation",
            supports: ["real folder delivered to a real staff member", "support level recorded each session (hand-over-hand, touch, independent)"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "ss-68-summ-01",
      title: "Summarize the landmark case",
      skillId: "aivo.social-studies.8.landmark-case-effects",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "End-of-unit evidence. Which summary of Tinker v. Des Moines gets all three parts right — the QUESTION, the RULING, and what CHANGED after?",
      difficulty: "stretch",
      choices: [
        {
          id: "accurate",
          label: "Question: may a public school punish silent, non-disruptive political expression? Ruling: 7-2, no, unless officials can show substantial disruption or harm to others' rights. After: it became the main test for student speech, later narrowed by exceptions",
          correct: true,
        },
        {
          id: "overstated",
          label: "Question: may schools limit students at all? Ruling: 9-0, schools may never limit any student speech. After: every school rule about speech was struck down",
          correct: false,
        },
        {
          id: "reversed",
          label: "Question: was the Vietnam War legal? Ruling: 7-2 for the school. After: armbands were banned in schools nationwide",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "ruling-accuracy",
            description: "Which summary is chosen shows how accurately the learner holds the ruling (diagnostic by choice)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses the reversed summary: wrong winner and a question the Court never decided." },
              { score: 2, label: "Developing", descriptor: "Chooses the overstated summary: right winner, but wrong vote and an 'always protected' scope." },
              { score: 3, label: "Secure", descriptor: "Chooses the accurate summary with the 7-2 vote, the disruption limit, and the later exceptions." },
            ],
          },
          {
            id: "independence",
            description: "How much support the learner needs to reach the accurate summary",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Does not reach the accurate summary, even after the question/ruling/after frame is re-shown." },
              { score: 2, label: "Developing", descriptor: "Reaches the accurate summary on a second attempt after the frame is re-shown." },
              { score: 3, label: "Secure", descriptor: "Chooses the accurate summary on the first attempt with no reminders." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Build the case summary. Three slots: QUESTION, RULING, AFTER. For each slot, tap the correct card from two choices — for RULING, '7-2 for the students' or '7-2 for the school'.",
            responseMode: "selection",
            supports: ["slot-by-slot two-card choices", "completed summary read back aloud"],
          },
        },
      },
    },
    {
      id: "ss-68-summ-02",
      title: "Claim and counterclaim for Harbor View",
      skillId: "c3.6.D3.Evi.4",
      type: "voice",
      phase: "summative",
      prompt:
        "Answer the compelling question for Harbor View, a public school, so the First Amendment and the Tinker test apply. State your CLAIM: under the Tinker test, is the proposed wristband ban justified? Support it with at least two pieces of evidence from the office log or the cases. Then state the strongest honest COUNTERCLAIM and its evidence, and explain why your claim still holds — or where it is weakest. Finally, name one limit of the evidence: something the one-week log cannot tell us.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-incident-log"],
      rubric: {
        criteria: [
          {
            id: "claim-evidence",
            description: "States a clear claim tied to the Tinker test and supports it with accurate evidence",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives an opinion with no link to the disruption test, or misreads the log." },
              { score: 2, label: "Developing", descriptor: "States a claim linked to the test with one accurate piece of evidence." },
              { score: 3, label: "Secure", descriptor: "States a claim linked to the test with two or more accurate pieces of evidence, such as 0 classes stopped and the 5-minute incident." },
            ],
          },
          {
            id: "counterclaim-weighing",
            description: "States the strongest counterclaim fairly and weighs it against the claim",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no counterclaim, or a straw version no one would hold." },
              { score: 2, label: "Developing", descriptor: "States a fair counterclaim but does not weigh it against the claim." },
              { score: 3, label: "Secure", descriptor: "States the strongest counterclaim with its evidence and explains why the claim still holds or where it is weakest." },
            ],
          },
          {
            id: "evidence-limits",
            description: "Names a real limit of the evidence",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names no limit, or treats the log as complete." },
              { score: 2, label: "Developing", descriptor: "Names a vague limit, such as 'we need more information'." },
              { score: 3, label: "Secure", descriptor: "Names a specific limit, such as the single week covered or that the log does not record students who felt pressured." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Choose your claim card: 'ban justified' or 'ban not justified'. Then say one word from the log that backs it up and one word for the other side. Last, tap a limit card: 'only one week' or 'no student interviews'.",
            responseMode: "single_word",
            supports: ["two claim cards", "log key words highlighted: zero, cafeteria, emails"],
          },
          NON_VERBAL: {
            prompt:
              "Build your argument with tiles. Tap a claim tile (ban justified / ban not justified). Then drag one log row into MY EVIDENCE and one log row into OTHER SIDE. Last, tap a LIMIT tile: 'only one week', 'no student interviews', or 'emails are opinions'.",
            responseMode: "manipulation",
            supports: ["claim, evidence, and limit tile boards", "AAC message bar with argument words (because, but, limit)"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold the club's class vote at a real ballot box. Show two palm-sized ballot cards with photos: a green and an orange wristband on a wrist ('keep wristbands') and a bare wrist ('ban wristbands'). Read each option once, place both cards in front of the learner, and wait. Support the learner to drop the chosen card in the box; count the vote aloud with the class. Observe and record: whether the learner looks at both cards before choosing, which card is chosen, and whether the choice is consistent when the cards switch sides on a second trial.",
            responseMode: "manipulation",
            supports: ["real ballot box with palm-sized photo ballot cards", "card positions switched on a second trial to check intent", "vote counted with the class"],
          },
        },
      },
    },
    {
      id: "ss-68-summ-03",
      title: "Design the club's action plan",
      skillId: "c3.6.D4.Act.7",
      type: "draw",
      phase: "summative",
      prompt:
        "Design a one-page action plan the club could hand to the student council. Sketch four labeled panels: (1) our RECOMMENDATION about the wristband rule; (2) the EVIDENCE behind it, from the log and the cases; (3) the LEVER we will use — who decides, and when and where we can speak to them; (4) one thing we realistically CAN change this semester and one thing we cannot.",
      difficulty: "stretch",
      assetRefs: ["img-levers"],
      rubric: {
        criteria: [
          {
            id: "lever-fit",
            description: "Targets the decision-maker who actually holds the lever, with a real venue",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Targets a body that cannot change school rules, such as the city council, or names no venue." },
              { score: 2, label: "Developing", descriptor: "Names the right decision-maker but no concrete venue or timing." },
              { score: 3, label: "Secure", descriptor: "Names the student council, principal, or school board with a concrete venue such as a council meeting or school board public comment." },
            ],
          },
          {
            id: "evidence-recommendation",
            description: "Recommendation follows from accurately cited evidence",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Recommendation has no evidence, or cites evidence inaccurately." },
              { score: 2, label: "Developing", descriptor: "Cites one accurate piece of evidence that partly supports the recommendation." },
              { score: 3, label: "Secure", descriptor: "Cites accurate log data and the Tinker test, and the recommendation follows from them." },
            ],
          },
          {
            id: "realistic-scope",
            description: "Distinguishes what the club can realistically change from what it cannot",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Promises outcomes the club cannot control, such as a guaranteed court win." },
              { score: 2, label: "Developing", descriptor: "Names something the club can change but nothing it cannot." },
              { score: 3, label: "Secure", descriptor: "Names one realistic change and one real limit, such as 'we can present to the board; we cannot make the vote.'" },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Build the plan on a four-panel board. Drag a recommendation tile into panel 1, a log-row tile into panel 2, a decision-maker tile from the diagram plus a when-and-where tile (such as 'school board public comment, next meeting') into panel 3, and one CAN tile and one CANNOT tile into panel 4.",
            responseMode: "manipulation",
            supports: ["four-panel plan board with tile palette", "decision-maker tiles match the diagram's boxes"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: record the club's one-sentence recommendation onto a single-message talking switch. At the student council meeting (or a classroom rehearsal of it), place the switch within the learner's reach and say, 'Your turn to speak for the club.' Wait 10 seconds before any physical support. Observe and record: whether the learner presses the switch on the cue, presses it again when the council asks to hear it once more, and how they respond to the council's reply.",
            responseMode: "manipulation",
            supports: ["single-message talking switch with the club's recommendation", "10-second wait before support", "photo and note of the delivery for the portfolio"],
          },
        },
      },
    },
  ],
};

export const socialStudies68Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-07T00:00:00Z",
  standards: [
    "c3.6.D1.Q1",
    "aivo.social-studies.8.landmark-case-effects",
    "c3.6.D2.His.6",
    "aivo.social-studies.7.first-amendment-scenarios",
    "c3.6.D3.Src.1",
    "c3.6.D2.His.15",
    "c3.6.D2.His.2.continuity",
    "c3.6.D3.Evi.4",
    "c3.6.D4.Act.7",
    "D1.1.6-8",
    "D2.His.6.6-8",
    "D3.1.6-8",
    "D2.His.15.6-8",
    "D2.His.2.6-8",
    "D3.4.6-8",
    "D4.7.6-8",
  ],
  releaseNotes:
    "Version 1.0.0: first grades 6-8 pack for chrono (K12-4 Wave 4), a complete instruction-to-summative sequence on the k12w1 social-studies graph with five-level adaptations, authored low-communication variants, rubrics, and five inline-SVG assets. AI-authored; this sealed attestation is self-asserted — the curriculum owner's approval of the pack PR is the review of record. Content: a C3 inquiry asking 'When should a school be allowed to limit what students say?', carried by a classroom-created middle-school wristband dispute and answered with the real case Tinker v. Des Moines (1965-1969) and later student-speech rulings, moving from compelling and supporting questions through sourcing, corroboration, causation, continuity and change, and claim versus counterclaim to an informed-action plan.",
});
