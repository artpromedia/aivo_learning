/**
 * Coding, grades 6-8 — Fall 2026.
 *
 * Complete authored instructional sequence for the `pixel` coding tutor,
 * anchored on the reviewed `k12w2-coding-k-8` graph (CSTA Level-2
 * skills, which that graph places at grade 6 as the entry point of the
 * 6-8 band). The arc is one project the learner builds and maintains
 * across the unit — ClubHub, the after-school club sign-up program
 * Lakeview Middle School's student council asked for:
 *
 *   1. divide the program into jobs with clear inputs and results
 *      (csta.2-AP-13.decomposition);
 *   2. give each value a clearly named variable of the right kind and
 *      trace how it changes (csta.2-AP-11);
 *   3. map the sign-up loop as a flowchart with a decision and a repeat
 *      (csta.2-AP-10);
 *   4. write one reply procedure with parameters and test it with
 *      different inputs (csta.2-AP-14);
 *   5. reason about a loop inside a loop and choices that depend on two
 *      conditions (csta.2-AP-12);
 *   6. clean the raw sign-up export so its columns are dependable
 *      (csta.2-DA-08);
 *   7. turn a failing test into a fix that keeps the old tests passing
 *      (csta.2-AP-17.repair);
 *   8. leave a hand-off trail so next year's council can run and check
 *      the program (csta.2-AP-19), modeled in guided practice before
 *      the summative hand-off card.
 *
 * Every trace, output, count, and test result in this pack was worked by
 * hand against the pseudocode shown in the inline SVGs (the reply
 * procedure, the nested meeting-week loops, the test table, and the
 * seven-row sign-up export).
 *
 * Levels: STANDARD and SUPPORTED learners trace real pseudocode;
 * LOW_VERBAL learners answer with one word or a tap on shortened prompts;
 * NON_VERBAL learners tap, point, and drag (code lines, job boxes, name
 * cards, number tiles) with no speech required; PRE_SYMBOLIC learners
 * work with a facilitator and an age-respectful ClubHub kit — palm-sized
 * laminated club badge cards, a sign-up clipboard, IN and WAITLIST trays,
 * a two-sided OPEN/FULL sign, and a large wireless switch button (no loose
 * cords) that runs the reply on a tablet — where sequence, decision, repetition, and
 * cause-and-effect are observed in reaching, placing, pressing, and
 * looking. Every LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC claim carries an
 * authored variant; inline-SVG checksums are computed at seal time.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const PLAN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 168'><rect x='100' y='4' width='100' height='24' rx='5' fill='#2a4d8f'/><text x='150' y='21' font-size='12' text-anchor='middle' fill='#fff' font-family='sans-serif'>ClubHub</text><path d='M150 28 V36 M77 36 H223 M77 36 V44 M223 36 V44 M150 36 V102 M77 102 H223 M77 102 V108 M223 102 V108' stroke='#555' stroke-width='2' fill='none'/><g fill='#eef3fb' stroke='#2a4d8f' stroke-width='1.5'><rect x='8' y='44' width='138' height='54' rx='5'/><rect x='154' y='44' width='138' height='54' rx='5'/><rect x='8' y='108' width='138' height='54' rx='5'/><rect x='154' y='108' width='138' height='54' rx='5'/></g><g font-family='sans-serif' font-size='8.5' fill='#1b2b4a'><text x='16' y='59' font-size='10' font-weight='bold'>1 getRequest</text><text x='16' y='75'>in: form answers</text><text x='16' y='90'>out: name, grade, club</text><text x='162' y='59' font-size='10' font-weight='bold'>2 checkSpace</text><text x='162' y='75'>in: club</text><text x='162' y='90'>out: true or false</text><text x='16' y='123' font-size='10' font-weight='bold'>3 addMember</text><text x='16' y='139'>in: name, club</text><text x='16' y='154'>out: roster, spotsLeft - 1</text><text x='162' y='123' font-size='10' font-weight='bold'>4 printRoster</text><text x='162' y='139'>in: club</text><text x='162' y='154'>out: list for the advisor</text></g></svg>`;

const VARS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 145'><g fill='#f4f8ff' stroke='#2a4d8f' stroke-width='1.5'><rect x='8' y='8' width='88' height='60' rx='6'/><rect x='106' y='8' width='88' height='60' rx='6'/><rect x='204' y='8' width='88' height='60' rx='6'/></g><g font-family='sans-serif' text-anchor='middle'><text x='52' y='24' font-size='10' font-weight='bold' fill='#1b2b4a'>clubName</text><text x='52' y='45' font-size='13' fill='#b3261e'>“Robotics”</text><text x='52' y='61' font-size='8' fill='#666'>text</text><text x='150' y='24' font-size='10' font-weight='bold' fill='#1b2b4a'>spotsLeft</text><text x='150' y='45' font-size='13' fill='#b3261e'>3</text><text x='150' y='61' font-size='8' fill='#666'>number</text><text x='248' y='24' font-size='10' font-weight='bold' fill='#1b2b4a'>isOpen</text><text x='248' y='45' font-size='13' fill='#b3261e'>true</text><text x='248' y='61' font-size='8' fill='#666'>true or false</text></g><text x='8' y='84' font-size='9' fill='#333' font-family='sans-serif'>Trace table (one row per step)</text><g fill='none' stroke='#888'><rect x='8' y='88' width='100' height='18' fill='#e6ecf7'/><rect x='108' y='88' width='96' height='18' fill='#e6ecf7'/><rect x='204' y='88' width='88' height='18' fill='#e6ecf7'/><rect x='8' y='106' width='100' height='18'/><rect x='108' y='106' width='96' height='18'/><rect x='204' y='106' width='88' height='18'/><rect x='8' y='124' width='100' height='18'/><rect x='108' y='124' width='96' height='18'/><rect x='204' y='124' width='88' height='18'/></g><g font-family='sans-serif' font-size='9' fill='#1b2b4a' text-anchor='middle'><text x='58' y='100'>step</text><text x='156' y='100'>spotsLeft</text><text x='248' y='100'>isOpen</text><text x='58' y='118'>start</text><text x='156' y='118'>3</text><text x='248' y='118'>true</text><text x='58' y='136' fill='#999'>next step...</text></g></svg>`;

const FLOW_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 190'><g stroke='#555' stroke-width='1.6' fill='none'><path d='M150 21 V33 M150 70 V85 M150 122 V137 M95 52 H68 M100 104 H84 M205 153 H282 V52 H207 M45 116 V182 H282 V153'/></g><g fill='#555'><polygon points='146,29 154,29 150,35'/><polygon points='146,81 154,81 150,87'/><polygon points='146,133 154,133 150,139'/><polygon points='71,48 71,56 65,52'/><polygon points='87,100 87,108 81,104'/><polygon points='211,48 211,56 205,52'/></g><ellipse cx='150' cy='12' rx='28' ry='9' fill='#e3f1e3' stroke='#2e7d32'/><polygon points='150,34 205,52 150,70 95,52' fill='#fff6d6' stroke='#8a6400' stroke-width='1.5'/><ellipse cx='36' cy='52' rx='30' ry='11' fill='#e3f1e3' stroke='#2e7d32'/><polygon points='150,86 200,104 150,122 100,104' fill='#fff6d6' stroke='#8a6400' stroke-width='1.5'/><rect x='95' y='138' width='110' height='30' rx='4' fill='#eef3fb' stroke='#2a4d8f' stroke-width='1.5'/><rect x='8' y='92' width='76' height='24' rx='4' fill='#fdecea' stroke='#b3261e' stroke-width='1.5'/><g font-family='sans-serif' font-size='8.5' text-anchor='middle' fill='#1b2b4a'><text x='150' y='15'>Start</text><text x='150' y='55'>Another request?</text><text x='36' y='55'>Show roster</text><text x='150' y='107'>spotsLeft &gt; 0?</text><text x='150' y='151'>Add to roster</text><text x='150' y='163'>spotsLeft - 1</text><text x='46' y='107'>Add to waitlist</text></g><g font-family='sans-serif' font-size='8' fill='#8a6400'><text x='76' y='47'>no</text><text x='156' y='81'>yes</text><text x='156' y='133'>yes</text><text x='88' y='99'>no</text><text x='238' y='147'>loop back</text></g></svg>`;

const PROC_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 120'><rect x='0' y='0' width='300' height='120' rx='6' fill='#1e2533'/><g font-family='sans-serif' font-size='9' fill='#7d8799'><text x='8' y='18'>1</text><text x='8' y='33'>2</text><text x='8' y='48'>3</text><text x='8' y='63'>4</text><text x='8' y='78'>5</text><text x='8' y='93'>6</text><text x='8' y='108'>7</text></g><g font-family='sans-serif' font-size='9.5' fill='#e8ecf3'><text x='22' y='18' fill='#ffd166'>procedure reply(name, spots, hasForm)</text><text x='34' y='33'>if hasForm and spots &gt; 0 then</text><text x='46' y='48'>show “You’re in, ” + name</text><text x='34' y='63'>else if hasForm then</text><text x='46' y='78'>show “Waitlist, ” + name</text><text x='34' y='93'>else</text><text x='46' y='108'>show “Bring your form, ” + name</text></g></svg>`;

const LOOPS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 92'><rect x='0' y='0' width='300' height='92' rx='6' fill='#1e2533'/><rect x='20' y='28' width='274' height='56' rx='4' fill='none' stroke='#f4a259' stroke-width='1.5'/><rect x='34' y='47' width='256' height='33' rx='4' fill='none' stroke='#5fa8ff' stroke-width='1.5'/><g font-family='sans-serif' font-size='9' fill='#7d8799'><text x='8' y='18'>1</text><text x='8' y='41'>2</text><text x='8' y='60'>3</text><text x='8' y='75'>4</text></g><g font-family='sans-serif' font-size='9.5' fill='#e8ecf3'><text x='24' y='18'>set clubs to [Robotics, Art, Chess]</text><text x='26' y='41'>for each club in clubs</text><text x='40' y='60'>for week from 1 to 2</text><text x='52' y='75'>show club + “ week ” + week</text></g><g font-family='sans-serif' font-size='8' text-anchor='end'><text x='288' y='41' fill='#f4a259'>outer loop</text><text x='284' y='60' fill='#5fa8ff'>inner loop</text></g></svg>`;

const TESTS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 150'><text x='4' y='11' font-size='9' fill='#333' font-family='sans-serif'>reply, line 2 after a teammate’s edit:</text><rect x='4' y='15' width='312' height='16' rx='3' fill='#1e2533'/><text x='10' y='26' font-size='9.5' fill='#ffd166' font-family='sans-serif'>2  if hasForm and spots &gt; 1 then</text><g fill='#fff' stroke='#999'><rect x='4' y='36' width='26' height='18' fill='#e6ecf7'/><rect x='30' y='36' width='88' height='18' fill='#e6ecf7'/><rect x='118' y='36' width='99' height='18' fill='#e6ecf7'/><rect x='217' y='36' width='99' height='18' fill='#e6ecf7'/><rect x='4' y='54' width='312' height='18'/><rect x='4' y='72' width='312' height='18'/><rect x='4' y='90' width='312' height='18'/><rect x='4' y='108' width='312' height='18'/><rect x='4' y='126' width='312' height='18'/></g><g font-family='sans-serif' font-size='8' fill='#1b2b4a'><text x='9' y='48'>Test</text><text x='34' y='48'>name, spots, hasForm</text><text x='122' y='48'>Expected</text><text x='221' y='48'>Actual</text><text x='13' y='66'>A</text><text x='34' y='66'>Mei, 2, true</text><text x='122' y='66'>You’re in, Mei</text><text x='221' y='66'>You’re in, Mei</text><text x='13' y='84'>B</text><text x='34' y='84'>Jordan, 0, true</text><text x='122' y='84'>Waitlist, Jordan</text><text x='221' y='84'>Waitlist, Jordan</text><text x='13' y='102'>C</text><text x='34' y='102'>Luis, 5, false</text><text x='122' y='102'>Bring your form, Luis</text><text x='221' y='102'>Bring your form, Luis</text><text x='13' y='120'>D</text><text x='34' y='120'>Ava, 1, true</text><text x='122' y='120'>You’re in, Ava</text><text x='221' y='120'>Waitlist, Ava</text><text x='13' y='138'>E</text><text x='34' y='138'>Noah, 1, true</text><text x='122' y='138'>You’re in, Noah</text><text x='221' y='138'>Waitlist, Noah</text></g></svg>`;

const TABLE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 166'><text x='4' y='12' font-size='9.5' fill='#333' font-family='sans-serif'>ClubHub sign-up form export (raw)</text><g stroke='#999'><rect x='4' y='18' width='292' height='18' fill='#e6ecf7'/><rect x='4' y='36' width='292' height='18' fill='#fff'/><rect x='4' y='54' width='292' height='18' fill='#f6f6f6'/><rect x='4' y='72' width='292' height='18' fill='#fff'/><rect x='4' y='90' width='292' height='18' fill='#f6f6f6'/><rect x='4' y='108' width='292' height='18' fill='#fff'/><rect x='4' y='126' width='292' height='18' fill='#f6f6f6'/><rect x='4' y='144' width='292' height='18' fill='#fff'/><path d='M26 18 V162 M136 18 V162 M206 18 V162'/></g><g font-family='sans-serif' font-size='9' fill='#1b2b4a'><text x='10' y='30' font-weight='bold'>#</text><text x='32' y='30' font-weight='bold'>Name</text><text x='142' y='30' font-weight='bold'>Grade</text><text x='212' y='30' font-weight='bold'>Club</text><text x='11' y='48'>1</text><text x='32' y='48'>Mei Chen</text><text x='142' y='48'>7</text><text x='212' y='48'>Robotics</text><text x='11' y='66'>2</text><text x='32' y='66'>Jordan Ellis</text><text x='142' y='66'>7th</text><text x='212' y='66'>robotics</text><text x='11' y='84'>3</text><text x='32' y='84'>Luis Ortega</text><text x='142' y='84'>eight</text><text x='212' y='84'>Art</text><text x='11' y='102'>4</text><text x='32' y='102'>Ava Patel</text><text x='142' y='102'>8</text><text x='212' y='102'>Chess</text><text x='11' y='120'>5</text><text x='32' y='120'>Kai Nakamura</text><text x='142' y='120'>6</text><text x='212' y='120'>Robotics</text><text x='11' y='138'>6</text><text x='32' y='138'>Ava Patel</text><text x='142' y='138'>8</text><text x='212' y='138'>Chess</text><text x='11' y='156'>7</text><text x='32' y='156'>Sam Okafor</text><text x='212' y='156'>Chess</text></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "coding-6-8-fall-2026",
  title: "Coding · Grades 6-8 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "coding",
  gradeBand: "6",
  skillGraphRefs: ["k12w2-coding-k-8"],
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
        "Full spoken and written prompts with the ClubHub pseudocode, flowchart, test table, or data export beside every item; learners trace code, predict output, choose fixes, explain designs aloud, and draw a hand-off card.",
      supports: ["read-aloud prompt audio", "pseudocode and diagrams beside every item", "scrap trace table on request"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Each trace is chunked one line or one loop pass at a time with a modeled first step; a blank trace table is pre-drawn, choice sets drop to three on request, and extra thinking time is always on.",
      supports: ["modeled first step of every trace", "pre-drawn trace tables", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Prompts shrink to the one value or decision that matters (a starting number, the two inputs to a condition); learners answer with a single word or number, or tap a card, and code lines highlight as they are named.",
      supports: ["one-line prompts with the key value in bold", "code lines highlight as they are read", "single-word or single-number answers accepted"],
      responseModes: ["single_word", "selection", "pointing"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable without speech: learners tap code lines, number tiles, and test rows, and drag name cards into roster or waitlist zones, messages onto job boxes, or note tiles onto a hand-off card.",
      supports: ["large tap targets on code lines and table rows", "drag zones with snap-to-target assistance", "no spoken response required"],
      responseModes: ["selection", "pointing", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Coding ideas reduce to facilitator-mediated routines with an age-respectful ClubHub kit: palm-sized laminated club badge cards (no small parts), a sign-up clipboard, IN and WAITLIST trays labeled with photos, a two-sided OPEN/FULL sign, and a large wireless switch button (no loose cords) that runs the reply on a tablet. Sequence, decision, repetition, and cause-and-effect are observed in the learner's reaching, placing, pressing, and looking.",
      supports: ["ClubHub real-object kit with photo-labeled trays", "facilitator script with model, pause, and wait", "observation notes recorded per trial"],
      responseModes: ["manipulation", "gesture", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-clubhub-plan",
      kind: "inline_svg",
      src: PLAN_SVG,
      alt: "ClubHub program plan: a top box labeled ClubHub branches into four job boxes. 1 getRequest — in: form answers, out: name, grade, club. 2 checkSpace — in: club, out: true or false. 3 addMember — in: name, club, out: roster, spotsLeft minus 1. 4 printRoster — in: club, out: list for the advisor.",
    },
    {
      id: "img-variables",
      kind: "inline_svg",
      src: VARS_SVG,
      alt: "Three variable boxes: clubName holds the text “Robotics”, spotsLeft holds the number 3, and isOpen holds the true-or-false value true. Below them a trace table has columns step, spotsLeft, and isOpen; the first row reads start, 3, true, and the next row is blank for the next step.",
    },
    {
      id: "img-signup-flowchart",
      kind: "inline_svg",
      src: FLOW_SVG,
      alt: "Flowchart of the ClubHub sign-up loop: Start leads to the decision Another request? If no, go to Show roster and end. If yes, go to the decision spotsLeft greater than 0? If yes, Add to roster and spotsLeft minus 1; if no, Add to waitlist. Both boxes have arrows that loop back to Another request?",
    },
    {
      id: "img-reply-procedure",
      kind: "inline_svg",
      src: PROC_SVG,
      alt: "Seven numbered lines of pseudocode. Line 1: procedure reply(name, spots, hasForm). Line 2: if hasForm and spots greater than 0 then. Line 3: show You're in, plus name. Line 4: else if hasForm then. Line 5: show Waitlist, plus name. Line 6: else. Line 7: show Bring your form, plus name.",
    },
    {
      id: "img-nested-loops",
      kind: "inline_svg",
      src: LOOPS_SVG,
      alt: "Four numbered lines of pseudocode with the outer loop outlined in orange and the inner loop in blue. Line 1: set clubs to [Robotics, Art, Chess]. Line 2 (outer loop): for each club in clubs. Line 3 (inner loop): for week from 1 to 2. Line 4: show club plus the word week plus week.",
    },
    {
      id: "img-reply-tests",
      kind: "inline_svg",
      src: TESTS_SVG,
      alt: "Line 2 of reply after a teammate's edit reads: if hasForm and spots greater than 1 then. A test table follows with columns Test, inputs (name, spots, hasForm), Expected, Actual. Test A: Mei, 2, true — expected You're in, Mei; actual You're in, Mei. Test B: Jordan, 0, true — expected Waitlist, Jordan; actual Waitlist, Jordan. Test C: Luis, 5, false — expected Bring your form, Luis; actual Bring your form, Luis. Test D: Ava, 1, true — expected You're in, Ava; actual Waitlist, Ava. Test E: Noah, 1, true — expected You're in, Noah; actual Waitlist, Noah.",
    },
    {
      id: "img-signup-export",
      kind: "inline_svg",
      src: TABLE_SVG,
      alt: "Raw ClubHub sign-up export with columns #, Name, Grade, Club. Row 1: Mei Chen, 7, Robotics. Row 2: Jordan Ellis, 7th, robotics (lowercase). Row 3: Luis Ortega, eight, Art. Row 4: Ava Patel, 8, Chess. Row 5: Kai Nakamura, 6, Robotics. Row 6: Ava Patel, 8, Chess (a repeat of row 4). Row 7: Sam Okafor, grade left blank, Chess.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "code-68-inst-01",
      title: "The ClubHub request",
      skillId: "csta.2-AP-13.decomposition",
      type: "narration",
      phase: "instruction",
      prompt:
        "This unit you are building ClubHub, the sign-up program Lakeview Middle School's student council asked for so students stop crowding around one paper sheet outside the office. A program this size is too big to write as one blob, so programmers divide it by RESPONSIBILITY: each job does one thing, takes clear inputs, and hands back a clear result. Look at the plan. getRequest reads the form and produces a name, grade, and club. checkSpace takes a club and answers true or false. addMember puts a name on the roster and lowers spotsLeft by 1. printRoster gives the club advisor a list. When something breaks later, this plan tells you exactly which job to open.",
      difficulty: "intro",
      assetRefs: ["img-clubhub-plan"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Big program, four jobs: get, check, add, print. Point to each job box as its name is read.",
            responseMode: "pointing",
            supports: ["job boxes highlight one at a time", "one-word job names printed and spoken"],
          },
          NON_VERBAL: {
            prompt:
              "The four ClubHub job boxes light up in order. Tap each box as it lights, then tap the box that hands the advisor a list.",
            responseMode: "pointing",
            supports: ["sequential box highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set four photo-labeled bins left to right — sign-up clipboard, a tray with one club badge card, the IN tray, and a printed roster. Walk one sign-up through all four bins hand-under-hand, naming each job in one word. On the second run, pause before each bin. Observe whether the learner reaches toward, looks at, or moves the card to the next bin.",
            responseMode: "manipulation",
            supports: ["four-bin ClubHub job line with photo labels", "model-then-pause routine with fading hand-under-hand"],
          },
        },
      },
    },
    {
      id: "code-68-inst-02",
      title: "Variables with a clear job",
      skillId: "csta.2-AP-11",
      type: "narration",
      phase: "instruction",
      prompt:
        "Every value ClubHub tracks lives in a VARIABLE — a named container that holds one value at a time. Name it for its job: spotsLeft beats s or x, because the next coder knows instantly what it means. Match the kind of value to the fact: clubName holds text, spotsLeft holds a number, and isOpen holds true or false. Variables change as the program runs: the line 'change spotsLeft by -1' reads the current value, subtracts 1, and stores the result; the old value is gone. To follow a variable, keep a trace table like the one in the picture: one row per step, one column per variable.",
      difficulty: "intro",
      assetRefs: ["img-variables"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "A variable is a named box. spotsLeft holds 3. Say the name of the box that holds true.",
            responseMode: "single_word",
            supports: ["variable boxes highlight as named", "single-word answer accepted (isOpen)"],
          },
          NON_VERBAL: {
            prompt:
              "Three variable boxes: text, number, true-or-false. Drag each kind tag (abc, 123, yes/no) onto the box that holds that kind of value.",
            responseMode: "manipulation",
            supports: ["kind tags with icons", "snap-to-box assistance"],
          },
        },
      },
    },
    {
      id: "code-68-inst-03",
      title: "Map every route first",
      skillId: "csta.2-AP-10",
      type: "narration",
      phase: "instruction",
      prompt:
        "Before writing ClubHub's sign-up loop in code, map it as a flowchart so anyone can follow every route. Ovals start and end. Diamonds are DECISIONS with a yes route and a no route. Arrows that point back up make a LOOP: here, 'Another request?' is asked again after every student. Trace one route: a request arrives (yes), spotsLeft > 0 (yes), so the student goes on the roster and spotsLeft drops by 1; then the arrow loops back for the next request. If spotsLeft is 0, the no route sends the student to the waitlist instead. When there are no more requests, the loop ends and the roster is shown.",
      difficulty: "intro",
      assetRefs: ["img-signup-flowchart"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Diamonds ask yes or no. Spots left? Yes: roster. No: waitlist. Point to the diamond that checks spots.",
            responseMode: "pointing",
            supports: ["routes animate as yes/no is spoken", "one decision shown at a time"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place the IN tray (club photo) and the WAITLIST tray side by side, with one badge card on the IN tray. Hand the learner a classmate's name card: while the badge is there, guide the card onto IN and take the badge away together. Hand a second name card with the IN tray now empty and guide it to WAITLIST. Repeat the pair; observe whether the learner looks at the badge spot before placing a card.",
            responseMode: "manipulation",
            supports: ["IN and WAITLIST trays with photo labels", "badge-present vs. badge-gone contrast trials"],
          },
        },
      },
    },
    {
      id: "code-68-inst-04",
      title: "One procedure, many inputs",
      skillId: "csta.2-AP-14",
      type: "narration",
      phase: "instruction",
      prompt:
        "ClubHub must answer every student, and copying the same if-else code for each one would be a mess. Instead, write ONE named procedure and pass it different values. reply(name, spots, hasForm) has three PARAMETERS: placeholders that get filled in at each call. Line 2 checks TWO conditions joined by 'and', so both must be true. Call reply(\"Mei\", 2, true): Mei has a form AND 2 > 0, so line 3 shows 'You're in, Mei'. Same procedure, different inputs, different result. To check a procedure, programmers keep TEST CASES: the inputs, the expected result, and the actual result after running it. When actual does not match expected, that test fails. The repair habit: change the code so the failing test passes, then rerun EVERY earlier test, because a fix that breaks an old test is not a fix.",
      difficulty: "intro",
      assetRefs: ["img-reply-procedure"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Watch reply run for Mei: her three input values slide into name, spots, and hasForm, and the lines that run glow. Tap the line that shows her message.",
            responseMode: "pointing",
            supports: ["animated parameter fill-in", "running lines glow in order"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set up the large wireless switch button (no loose cords) paired to the tablet, which runs reply and speaks the result. Show a name card with a green 'form' folder, then guide the learner's hand to press: the tablet says 'You're in.' Swap to a different name card and folder, wait, and let the learner press again. Observe whether the learner presses for each new card and turns toward the spoken reply.",
            responseMode: "manipulation",
            supports: ["wireless single-switch button running the reply", "same button, new input card each trial"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "code-68-guided-01",
      title: "Which job owns the fix?",
      skillId: "csta.2-AP-13.decomposition",
      type: "match",
      phase: "guided_practice",
      prompt:
        "Two weeks after launch, four messages land in the student council's inbox. Use the ClubHub plan with me: for each message, ask which job's input or result went wrong. Match each message to the ONE job responsible for fixing it.",
      difficulty: "core",
      assetRefs: ["img-clubhub-plan"],
      choices: [
        { id: "grade-typo", label: "The form accepts '7th' and 'seven' as grades, so the data is messy", value: "getRequest" },
        { id: "full-club", label: "Chess showed spotsLeft = 0, but the app still told students it had room", value: "checkSpace" },
        { id: "spots-stuck", label: "Kai joined Robotics, but spotsLeft never went down", value: "addMember" },
        { id: "abc-order", label: "The Art advisor wants her list in alphabetical order", value: "printRoster" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag each inbox message onto the job box that should fix it: getRequest, checkSpace, addMember, or printRoster.",
            responseMode: "manipulation",
            supports: ["job boxes from the plan are drop targets", "each message carries an icon: form, door, counter, printer"],
          },
        },
      },
    },
    {
      id: "code-68-guided-02",
      title: "Name the permission-form variable",
      skillId: "csta.2-AP-11",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "ClubHub needs one more variable: whether a student has turned in a signed permission form. Let's weigh it together. First, is this fact text, a number, or yes-or-no? It's yes-or-no. Second, would a teammate know the variable's job from its name alone? With both questions in mind, which choice is best?",
      difficulty: "core",
      choices: [
        { id: "good", label: "hasPermissionForm, holding true or false", correct: true },
        { id: "vague-name", label: "f, holding true or false", correct: false },
        { id: "text-value", label: "permissionForm, holding text such as 'Yes', 'yes', or 'Y'", correct: false },
        { id: "number-value", label: "formNumber, holding the number 1", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Yes-or-no fact: form turned in? Tap the clearest variable.",
            responseMode: "selection",
            supports: ["choices narrowed to hasPermissionForm and f", "value-kind icons (abc, 123, yes/no) on each card"],
          },
        },
      },
    },
    {
      id: "code-68-guided-03",
      title: "Trace spotsLeft together",
      skillId: "csta.2-AP-11",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's fill a trace table together. Robotics starts with spotsLeft = 3, as in the variable boxes. Step 1: Mei signs up, change spotsLeft by -1, so the row reads 2. Step 2: Kai signs up, change spotsLeft by -1. Step 3: Mei switches to Art, so Robotics runs change spotsLeft by 1. Finish rows 2 and 3 yourself. What value does spotsLeft hold at the end?",
      difficulty: "core",
      assetRefs: ["img-variables"],
      choices: [
        { id: "two", label: "2", correct: true },
        { id: "one", label: "1", correct: false },
        { id: "zero", label: "0", correct: false },
        { id: "six", label: "6", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Start: 3. Two join: minus 1, minus 1. One leaves: plus 1. Tap the number.",
            responseMode: "selection",
            supports: ["trace table fills one row per step", "number cards 0, 1, 2, 6 matching the answer choices"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: put three laminated Robotics badge cards in the clear 'spots left' tray. Read a classmate's name card and say 'joins', then move one badge out together. Do it again for a second name. Then say 'drops' and move one badge back in. On the next round, pause after 'joins' or 'drops'. Observe whether the learner moves a badge out on 'joins' and back in on 'drops'.",
            responseMode: "manipulation",
            supports: ["three palm-sized badge cards in a clear tray", "joins/drops spoken cue with pause-and-wait"],
          },
        },
      },
    },
    {
      id: "code-68-guided-04",
      title: "Unroll the nested loops",
      skillId: "csta.2-AP-12",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "ClubHub also prints the first two meeting weeks for each club. Let's unroll the nested loops together. Line 2, the outer loop, picks the first club: Robotics. Now line 3, the inner loop, runs COMPLETELY: week 1, then week 2, so line 4 shows 'Robotics week 1' and then 'Robotics week 2'. Only then does the outer loop move to the next club. Using that rule, which list shows the first THREE lines of output?",
      difficulty: "core",
      assetRefs: ["img-nested-loops"],
      choices: [
        { id: "correct-order", label: "Robotics week 1, Robotics week 2, Art week 1", correct: true },
        { id: "outer-first", label: "Robotics week 1, Art week 1, Chess week 1", correct: false },
        { id: "inner-overrun", label: "Robotics week 1, Robotics week 2, Robotics week 3", correct: false },
        { id: "clubs-only", label: "Robotics, Art, Chess", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Step through the loops: each tap on the step button runs one pass and adds an output line. After three taps, tap the list that matches the three lines you made.",
            responseMode: "selection",
            supports: ["step-through button that runs one loop pass per tap", "outer and inner loop outlines pulse when active"],
          },
        },
      },
    },
    {
      id: "code-68-guided-05",
      title: "Clean the export: the blank grade",
      skillId: "csta.2-DA-08",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Real data is messy, so let's clean the raw export together and keep a fix log. Row 2 says '7th' and row 3 says 'eight'; a program can't compare or sort those with real numbers, so we log 'row 2: 7th → 7' and 'row 3: eight → 8'. Row 2's club 'robotics' won't match 'Robotics' when ClubHub counts, so we log 'row 2: robotics → Robotics'. Rows 4 and 6 are the same student twice, so we log 'deleted row 6, duplicate of row 4'. One decision left: Sam's grade in row 7 is blank. What should a careful data manager do?",
      difficulty: "core",
      assetRefs: ["img-signup-export"],
      choices: [
        { id: "ask", label: "Keep Sam's sign-up, ask Sam for the grade, and log the fix once it is filled in", correct: true },
        { id: "delete-row", label: "Delete row 7 because it is incomplete", correct: false },
        { id: "guess", label: "Type 8, since 8 shows up most often in the grade column", correct: false },
        { id: "ignore", label: "Leave it blank and say nothing, since the club column is filled in", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Row 7: grade is blank. Tap what to do: ask Sam, or delete the row.",
            responseMode: "selection",
            supports: ["row 7 highlighted in the table", "two-card choice with icons (question mark, trash can)"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold up Sam's printed sign-up card with the empty grade box circled. Place a recycling bin on one side and a classmate (or a photo of Sam) on the other. Model once with a different incomplete card: hand it to the person and say 'ask'. Then offer Sam's card and wait. Observe whether the learner hands, reaches, or looks toward the person rather than the bin.",
            responseMode: "gesture",
            supports: ["printed sign-up card with the blank box circled", "person vs. recycling-bin choice with one modeled trial"],
          },
        },
      },
    },
    {
      id: "code-68-guided-06",
      title: "Write a note for the next coder",
      skillId: "csta.2-AP-19",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Next year's council will open reply without you there to explain it. A trail for the next person has two parts: a short 'how to run and check it' note (an example call plus the tests to rerun), and code notes that say WHY a line is written the way it is, not what it obviously says. Let's judge notes for line 2 together. For each one, ask: would a newcomer learn something the code alone doesn't tell them? Which note is most useful beside line 2?",
      difficulty: "core",
      assetRefs: ["img-reply-procedure"],
      choices: [
        { id: "why-note", label: "// Both must be true: a signed form is required, and at least one open spot must be left", correct: true },
        { id: "restates", label: "// this is an if statement", correct: false },
        { id: "history", label: "// fixed it!!", correct: false },
        { id: "warning", label: "// don't touch this line", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "A good note says WHY. Tap the note that tells a new coder why line 2 checks two things.",
            responseMode: "selection",
            supports: ["choices narrowed to the why-note and 'this is an if statement'", "line 2 highlighted beside the notes"],
          },
          NON_VERBAL: {
            prompt:
              "Drag each note tile next to line 2 to preview it, then tap the note that explains something the code alone does not.",
            responseMode: "selection",
            supports: ["note tiles preview beside the code line", "no spoken response required"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "code-68-indep-01",
      title: "Count the output lines",
      skillId: "csta.2-AP-12",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "On your own now. Read the nested loops in the picture: the outer loop visits each club in the list, and the inner loop runs completely for each one. How many lines does the program show in total?",
      difficulty: "core",
      assetRefs: ["img-nested-loops"],
      choices: [
        { id: "six", label: "6 lines", correct: true },
        { id: "five", label: "5 lines", correct: false },
        { id: "three", label: "3 lines", correct: false },
        { id: "two", label: "2 lines", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Tap each club in line 1, then tap each week the inner loop runs for it; every WEEK tap drops a counter. Tap the number tile that matches your counters: 2, 3, 5, or 6.",
            responseMode: "selection",
            supports: ["tap-to-count counters per loop pass", "number tiles as the answer"],
          },
        },
      },
    },
    {
      id: "code-68-indep-02",
      title: "Where does Kofi land?",
      skillId: "csta.2-AP-10",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Robotics has spotsLeft = 1. Ana's request arrives first, then Kofi's. Follow the flowchart for BOTH requests, updating spotsLeft as you go. Where does Kofi end up?",
      difficulty: "core",
      assetRefs: ["img-signup-flowchart"],
      choices: [
        { id: "waitlist", label: "On the waitlist, because by his turn 0 > 0 is false", correct: true },
        { id: "roster-asked", label: "On the roster, because he sent a request", correct: false },
        { id: "roster-negative", label: "On the roster, and spotsLeft becomes -1", correct: false },
        { id: "stops", label: "Nowhere: the program ends after Ana's request", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "1 spot. Ana asks first, then Kofi. Tap where Kofi ends up.",
            responseMode: "selection",
            supports: ["spotsLeft counter shown beside the flowchart", "choices narrowed to the roster card and the waitlist card"],
          },
          NON_VERBAL: {
            prompt:
              "Drag Ana's card through the flowchart first; spotsLeft updates. Then drag Kofi's card along his route and drop it where he ends up.",
            responseMode: "manipulation",
            supports: ["flowchart shapes are drag waypoints", "live spotsLeft counter"],
          },
        },
      },
    },
    {
      id: "code-68-indep-03",
      title: "Run reply for Jordan",
      skillId: "csta.2-AP-14",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Read the reply procedure. Fill in the parameters for this call and check line 2's two conditions yourself: reply(\"Jordan\", 0, true). What does ClubHub show?",
      difficulty: "core",
      assetRefs: ["img-reply-procedure"],
      choices: [
        { id: "waitlist", label: "Waitlist, Jordan", correct: true },
        { id: "in", label: "You're in, Jordan", correct: false },
        { id: "form", label: "Bring your form, Jordan", correct: false },
        { id: "literal", label: "Waitlist, name", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Jordan has a form but 0 spots. Tap the reply card ClubHub shows.",
            responseMode: "selection",
            supports: ["input values glow on the code lines that test them", "three reply cards to tap"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: show Jordan's name card with a green 'form' folder next to an EMPTY badge tray. Before the learner presses the switch, set the WAITLIST tray and the IN tray in front of them. After the press, the tablet says 'Waitlist.' Guide the card to WAITLIST, then repeat with a card and a full badge tray. Observe whether the learner starts placing the card in the matching tray after the reply.",
            responseMode: "manipulation",
            supports: ["switch-run reply with spoken result", "empty vs. full badge-tray contrast"],
          },
        },
      },
    },
    {
      id: "code-68-indep-04",
      title: "Make the call for Priya",
      skillId: "csta.2-AP-14",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Priya should see exactly this message: Bring your form, Priya. Which call to the SAME reply procedure produces it? Tap it.",
      difficulty: "stretch",
      assetRefs: ["img-reply-procedure"],
      choices: [
        { id: "correct-call", label: "reply(\"Priya\", 3, false)", correct: true },
        { id: "no-spots", label: "reply(\"Priya\", 0, true)", correct: false },
        { id: "has-form", label: "reply(\"Priya\", 3, true)", correct: false },
        { id: "message-as-name", label: "reply(\"Bring your form\", 3, false)", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Message: Bring your form, Priya. Tap the call that makes it.",
            responseMode: "selection",
            supports: ["choices narrowed to reply(\"Priya\", 3, false) and reply(\"Priya\", 3, true)", "hasForm value highlighted in each call"],
          },
          NON_VERBAL: {
            prompt:
              "Tap a call card to preview which code line it would reach. Then tap the call that ends on line 7 with Priya's name.",
            responseMode: "pointing",
            supports: ["preview highlights the line each call reaches", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "code-68-indep-05",
      title: "Find and trace the failing tests",
      skillId: "csta.2-AP-17.repair",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "A teammate edited line 2 of reply, and the tests were rerun. First compare Expected with Actual to find the failing tests. Then trace line 2 with a failing test's inputs to find out WHY it fails. Which statement is true?",
      difficulty: "core",
      assetRefs: ["img-reply-tests"],
      choices: [
        { id: "d-e-spots", label: "Tests D and E fail: with spots = 1, the check 1 > 1 is false", correct: true },
        { id: "b-spots", label: "Test B fails: with spots = 0, the check 0 > 1 is false", correct: false },
        { id: "d-e-form", label: "Tests D and E fail: hasForm is false for Ava and Noah", correct: false },
        { id: "none", label: "No test fails: every Actual is a real ClubHub message", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find the rows where Expected and Actual don't match. Ava has spots = 1. Tap why her test fails.",
            responseMode: "selection",
            supports: ["one test row highlighted at a time", "choices narrowed to the 1 > 1 card and the hasForm card"],
          },
          NON_VERBAL: {
            prompt: "Tap the Expected and Actual cells in each row to compare them. Then, for Ava's row, tap the part of line 2 that is false: hasForm or spots > 1. Finally tap the statement that matches.",
            responseMode: "pointing",
            supports: ["tapped cells enlarge side by side", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "code-68-form-01",
      title: "Check: run the Art club sign-ups",
      skillId: "csta.2-AP-10",
      type: "drag_drop",
      phase: "formative_check",
      prompt:
        "Check yourself. Art club opens with spotsLeft = 2. Requests arrive in this order: Luis, Priya, Dev. Run the flowchart once for each request, then drag each name to where ClubHub puts it: the roster or the waitlist.",
      difficulty: "core",
      assetRefs: ["img-signup-flowchart"],
      choices: [
        { id: "luis", label: "Luis (1st request)", value: "roster" },
        { id: "priya", label: "Priya (2nd request)", value: "roster" },
        { id: "dev", label: "Dev (3rd request)", value: "waitlist" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Art has 2 spots. Drag Luis, then Priya, then Dev into the ROSTER or WAITLIST zone.",
            responseMode: "manipulation",
            supports: ["name cards released one at a time in request order", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: put two Art badge cards in the badge tray and set the IN and WAITLIST trays out. Hand the learner three name cards one at a time. After each card goes to IN, remove one badge together. When the third card comes and the badge tray is empty, wait. Observe where the learner places each card, especially the third.",
            responseMode: "manipulation",
            supports: ["two-badge tray that visibly empties", "one name card handed at a time with wait time"],
          },
        },
      },
    },
    {
      id: "code-68-form-02",
      title: "Check: add the Garden club",
      skillId: "csta.2-AP-12",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Check yourself out loud. The student council adds a fourth club, Garden, to the list on line 1. Nothing else in the nested loops changes. How many lines will the program show now? Say the number.",
      expectedAnswer: "8|eight",
      difficulty: "core",
      assetRefs: ["img-nested-loops"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Four clubs. Two weeks each. How many lines? Say one number.",
            responseMode: "single_word",
            supports: ["four club cards shown in a row", "single-number answer accepted"],
          },
          NON_VERBAL: {
            prompt: "Four clubs, two weeks each. Tap the number tile for the total lines: 6, 7, 8, or 9.",
            responseMode: "selection",
            supports: ["number tiles", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "code-68-form-03",
      title: "Check: the club fills up",
      skillId: "csta.2-AP-11",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check yourself. Start from the variable boxes in the picture. ClubHub then runs these lines for Robotics, in order: change spotsLeft by -1 (Mei); change spotsLeft by -1 (Kai); change spotsLeft by -1 (Jordan); if spotsLeft = 0 then set isOpen to false. What do spotsLeft and isOpen hold at the end?",
      difficulty: "core",
      assetRefs: ["img-variables"],
      choices: [
        { id: "correct", label: "spotsLeft = 0, isOpen = false", correct: true },
        { id: "forgot-if", label: "spotsLeft = 0, isOpen = true", correct: false },
        { id: "no-change", label: "spotsLeft = 3, isOpen = true", correct: false },
        { id: "no-start", label: "spotsLeft = -3, isOpen = false", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "3 spots. Three students join. Then: if spotsLeft = 0, set isOpen to false. Tap the final values.",
            responseMode: "selection",
            supports: ["trace table fills as each line runs", "choices narrowed to the 0/false card and the 0/true card"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: stand the two-sided OPEN/FULL sign beside three Robotics badge cards. Move a badge out with the learner for each of three name cards. When the last badge leaves, flip the sign to FULL together. On the next round, stop after the last badge and wait. Observe whether the learner looks at, reaches for, or flips the sign.",
            responseMode: "manipulation",
            supports: ["two-sided OPEN/FULL sign", "three-badge tray with pause after the last badge"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "code-68-reteach-01",
      title: "Reteach: loops multiply, they don't add",
      skillId: "csta.2-AP-12",
      type: "narration",
      phase: "reteach",
      prompt:
        "If you said 7 for the Garden check, you added one line for the new club, and that is the most common nested-loop slip. Try unrolling instead. The inner loop is a whole job that runs start to finish every time the outer loop takes one step. Robotics: week 1, week 2. Art: week 1, week 2. Chess: week 1, week 2. That's three groups of two: 2 + 2 + 2 = 3 × 2 = 6. Adding Garden adds a whole group, 2 more lines, so 4 × 2 = 8. The rule: outer count × inner count.",
      difficulty: "intro",
      assetRefs: ["img-nested-loops"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The loops unroll into groups: one row per club, two week tiles per row. Drag a Garden row onto the bottom and tap the total that appears.",
            responseMode: "manipulation",
            supports: ["unrolled output shown as grouped tile rows", "drag-in Garden row"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay three club photo cards in a row. For each card, place two large sticky notes on it with the learner, saying 'week one, week two', before moving to the next card. Add a fourth card (Garden) and pause. Observe whether the learner places two notes on the new card before stopping.",
            responseMode: "manipulation",
            supports: ["club photo cards with large sticky notes", "two-per-card rhythm modeled, then paused"],
          },
        },
      },
    },
    {
      id: "code-68-reteach-02",
      title: "Reteach: one value at a time",
      skillId: "csta.2-AP-11",
      type: "narration",
      phase: "reteach",
      prompt:
        "If you chose isOpen = true, or kept spotsLeft at 3, the trace table fixes that. A variable holds ONE value; each new value replaces the old. Write a row for every line. Start: spotsLeft 3, isOpen true. Mei: 2, true. Kai: 1, true. Jordan: 0, true. Now the if line reads the CURRENT spotsLeft, 0, so its condition is true and it sets isOpen to false: last row 0, false. If you chose -3, you started counting from 0 instead of the starting value 3. Every trace starts from the start row.",
      difficulty: "intro",
      assetRefs: ["img-variables"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "One box, one value. 3, then 2, then 1, then 0. Point to the row where isOpen turns false.",
            responseMode: "pointing",
            supports: ["trace table rows appear one at a time", "changed cells flash"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use a clear box labeled 'spotsLeft' that fits only one large number card. Show 3 inside. Say 'Mei joins', take out the 3 together and put in the 2. Continue to 0. On the next change, hand the learner the new card and wait. Observe whether the learner removes the old card before putting in the new one.",
            responseMode: "manipulation",
            supports: ["one-card-only clear box", "large number cards 0 to 3"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "code-68-trans-01",
      title: "Food bank volunteer shifts",
      skillId: "csta.2-AP-12",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New program, same thinking. The Eastside Community Food Bank asks your coding club for a shift helper with this rule: if age >= 14 and shiftsOpen > 0 then show 'Shift booked'; else if age >= 14 then show 'Full, try Saturday'; else show 'Please sign up with an adult'. Rosa is 13 and asks for a shift when shiftsOpen = 4. What does the program show?",
      difficulty: "stretch",
      choices: [
        { id: "adult", label: "Please sign up with an adult", correct: true },
        { id: "booked", label: "Shift booked", correct: false },
        { id: "full", label: "Full, try Saturday", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Rosa is 13. Shifts open: 4. Rule needs 14 or older AND open shifts. Tap what she sees.",
            responseMode: "selection",
            supports: ["the two conditions shown as check boxes", "three reply cards"],
          },
          NON_VERBAL: {
            prompt:
              "Tap the age test, then the shifts test; each lights green (true) or red (false) for Rosa. Then tap the reply she sees.",
            responseMode: "pointing",
            supports: ["condition tests light green or red", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "code-68-trans-02",
      title: "Design a procedure for another program",
      skillId: "csta.2-AP-14",
      type: "voice",
      phase: "transfer",
      prompt:
        "Take the procedure idea to a program you'd actually use: a library book-hold alert, a gym-equipment checkout, a game-tournament bracket, or your own idea. Out loud, describe ONE procedure for it: give its name, at least two parameters, and what it does differently for two different sets of inputs.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "procedure-structure",
            description: "Names a procedure and at least two parameters that fit the chosen program",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Describes what the program does but names no procedure or parameters." },
              { score: 2, label: "Developing", descriptor: "Names a procedure with one parameter, or parameters that do not fit its job." },
              { score: 3, label: "Secure", descriptor: "Names a procedure with two or more parameters that clearly fit its job (e.g., holdAlert(title, copiesIn))." },
            ],
          },
          {
            id: "input-variation",
            description: "Explains how different input values lead to different results from the same procedure",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives one example only, or two examples with the same result and no reason." },
              { score: 2, label: "Developing", descriptor: "Gives two input sets with different results, but the link to the parameters is unclear." },
              { score: 3, label: "Secure", descriptor: "Gives two input sets and explains which parameter value causes each different result." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Pick a program card and tap its procedure's two parameter cards. Then two input sets appear. Drag each input set to the result it gives.",
            responseMode: "selection",
            supports: ["program, parameter, and input-set picture cards", "two result cards per program (e.g. holdAlert: 'Ready on the shelf' / 'On hold, we'll text you')"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "code-68-summ-01",
      title: "Repair reply without breaking it",
      skillId: "csta.2-AP-17.repair",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Final debug. Tests D and E in the table fail. Which change fixes them for EVERY student with one open spot (not just Ava or Noah) AND keeps Tests A, B, and C passing? Run all five tests against your choice before you pick. Then say aloud which earlier test the spots >= 0 change would break, and why.",
      difficulty: "stretch",
      assetRefs: ["img-reply-tests"],
      choices: [
        { id: "gt-zero", label: "Change line 2 to: if hasForm and spots > 0 then", correct: true },
        { id: "gte-zero", label: "Change line 2 to: if hasForm and spots >= 0 then", correct: false },
        { id: "drop-spots", label: "Change line 2 to: if hasForm then", correct: false },
        { id: "special-case", label: "Add a first line: if name is Ava then show You're in, Ava", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "repair-correctness",
            description: "Chooses the change that makes the failing case pass for any student, not just Ava",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses the Ava-only special case (Test E still fails) or removes the spots check." },
              { score: 2, label: "Developing", descriptor: "Chooses spots >= 0 (fixes D and E but breaks B), or picks the correct fix only after a hint." },
              { score: 3, label: "Secure", descriptor: "Chooses spots > 0 on the first attempt." },
            ],
          },
          {
            id: "regression-check",
            description: "Explains aloud, as the prompt asks, which earlier test a wrong fix (spots >= 0) would break",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Checks only the failing tests, or names no broken test." },
              { score: 2, label: "Developing", descriptor: "Re-checks some earlier tests, or says the fix 'should still work' without tracing one." },
              { score: 3, label: "Secure", descriptor: "Names Test B and explains that 0 >= 0 is true, so spots >= 0 would wrongly let Jordan in with 0 spots." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Tap a fix card to apply it; the test table reruns and each of the five rows turns green or red. Tap the fix that turns all five rows green. Then apply the spots >= 0 card and tap the row it turns red.",
            responseMode: "selection",
            supports: ["live test rerun with green/red rows", "fix cards can be tried and undone"],
          },
        },
      },
    },
    {
      id: "code-68-summ-02",
      title: "Clean and count the sign-ups",
      skillId: "csta.2-DA-08",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "End-of-unit data check. Clean the raw sign-up export the way a dependable table needs, then count each club. Which totals are correct for the cleaned table? After you choose, say your fix log aloud: each fix you made and why it makes the table dependable.",
      difficulty: "stretch",
      assetRefs: ["img-signup-export"],
      choices: [
        { id: "clean", label: "Robotics 3, Art 1, Chess 2", correct: true },
        { id: "raw", label: "Robotics 2, Art 1, Chess 3", correct: false },
        { id: "kept-duplicate", label: "Robotics 3, Art 1, Chess 3", correct: false },
        { id: "missed-case", label: "Robotics 2, Art 1, Chess 2", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "count-accuracy",
            description: "Counts each club correctly after merging spellings and removing the duplicate",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Counts the raw rows as written (Robotics 2, Chess 3)." },
              { score: 2, label: "Developing", descriptor: "Applies one fix but not the other (one club total is off)." },
              { score: 3, label: "Secure", descriptor: "Reports Robotics 3, Art 1, Chess 2." },
            ],
          },
          {
            id: "fix-log",
            description: "Reports the fix log the prompt asks for: each fix and why it makes the table dependable (tapped fix cards in the variants)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names no fixes, or deletes Sam's row as a fix." },
              { score: 2, label: "Developing", descriptor: "Names two or three of the fixes without reasons." },
              { score: 3, label: "Secure", descriptor: "Logs 7th → 7, eight → 8, robotics → Robotics, the removed duplicate row, and the follow-up for Sam's grade, each with a reason." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Clean the table. Count each club. Tap the right totals. Then tap each fix card you used.",
            responseMode: "selection",
            supports: ["cleaning steps listed as three icons", "rows can be tapped to mark as counted"],
          },
          NON_VERBAL: {
            prompt:
              "Drag each sign-up card into its club basket; drop an exact repeat into the duplicate tray. Then tap the totals that match your baskets, and tap each fix card you applied for your fix log.",
            responseMode: "manipulation",
            supports: ["club baskets with logos", "duplicate tray beside the baskets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner seven printed sign-up cards, each showing its club logo, and three baskets labeled with the same logos. Include the two identical Ava Patel cards. Sort the first card together, then hand over the rest one at a time. When the second Ava card comes, hold it beside the first and say 'same'. Observe each placement and whether the learner sets the matching card aside.",
            responseMode: "manipulation",
            supports: ["logo-matched baskets and cards", "side-by-side 'same' comparison for the duplicate"],
          },
        },
      },
    },
    {
      id: "code-68-summ-03",
      title: "Hand-off card for next year",
      skillId: "csta.2-AP-19",
      type: "draw",
      phase: "summative",
      prompt:
        "ClubHub passes to next year's student council. Make a hand-off card for the repaired reply procedure: (1) a 'How to run it' section with one example call and what it shows; (2) at least two code notes placed beside the lines they explain, including one that says why line 2 uses spots > 0; (3) a 'How to check it' section listing the five tests from the table so the next coder can rerun them.",
      difficulty: "stretch",
      assetRefs: ["img-reply-tests"],
      rubric: {
        criteria: [
          {
            id: "run-instructions",
            description: "Gives a call someone else could run and its correct result",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No example call, or a call with the wrong number of inputs." },
              { score: 2, label: "Developing", descriptor: "Gives a valid call but the stated result is wrong or missing." },
              { score: 3, label: "Secure", descriptor: "Gives a valid call and its correct message (e.g., reply(\"Ava\", 1, true) shows You're in, Ava)." },
            ],
          },
          {
            id: "code-notes",
            description: "Writes code notes that explain why, not just what",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Notes are missing or only restate the code ('this is an if')." },
              { score: 2, label: "Developing", descriptor: "Two notes placed on the right lines, but neither explains the spots > 0 choice." },
              { score: 3, label: "Secure", descriptor: "Two or more well-placed notes, one explaining that > 0 lets the last open spot count." },
            ],
          },
          {
            id: "check-plan",
            description: "Leaves tests the next person can rerun",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No tests listed." },
              { score: 2, label: "Developing", descriptor: "Lists some tests, or lists inputs without expected results." },
              { score: 3, label: "Secure", descriptor: "Lists all five tests with inputs and expected results." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Build the hand-off card by dragging tiles: drag each code-note tile to the line it explains, drag one example-call tile into 'How to run it', and drag the five test rows into 'How to check it'.",
            responseMode: "manipulation",
            supports: ["pre-written note, call, and test tiles", "card template with three labeled drop zones"],
          },
        },
      },
    },
  ],
};

export const coding68Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-07T00:00:00Z",
  standards: [
    "csta.2-AP-10",
    "csta.2-AP-11",
    "csta.2-AP-12",
    "csta.2-AP-13.decomposition",
    "csta.2-AP-14",
    "csta.2-AP-17.repair",
    "csta.2-AP-19",
    "csta.2-DA-08",
  ],
  releaseNotes:
    "Version 1.0.0: first grades 6-8 pack for pixel (K12-4 Wave 4). AI-authored; this sealed attestation is self-asserted — the curriculum owner's approval of the pack PR is the review of record. Learners build and maintain ClubHub, a middle-school club sign-up program, across 25 activities: decomposing it into jobs, naming and tracing variables, flowcharting the sign-up loop, writing and testing a parameterized reply procedure, reasoning about nested loops and two-condition choices, cleaning the raw sign-up export, repairing a failing test without breaking earlier ones, and writing a hand-off card — with five-level adaptations, facilitator-mediated real-object routines for pre-symbolic learners, rubrics on all constructed and summative evidence, and seven checksum-verified inline-SVG assets.",
});
