/**
 * ELA (Reading), grades 6-8 — Fall 2026.
 *
 * Complete authored close-reading sequence for the sage tutor, anchored on
 * `k12w1-reading-k-8` (grade 6-8 skills). The unit carries one civic
 * question through every phase — "What should happen to the empty lot on
 * Fenwick Street?" — using a small ORIGINAL text set written for this
 * pack: eighth-grader Amara Osei's school-paper opinion piece "Grow
 * Something Better on Fenwick Street", the Harbor View Middle School
 * student survey, the short story "First Harvest" (narrated by
 * seventh-grader Mateo, set on the same lot), a rival skate-area petition
 * flyer, and Councilmember Dana Ruiz's reply letter.
 *
 * Skills, in arc order:
 *   1. central idea + objective summary          (ccss-ela.6.RI.2, grade 6)
 *   2. tracing claims that do / don't have backing (ccss-ela.6.RI.8, grade 6)
 *   3. how an author builds a narrator's voice    (ccss-ela.6.RL.6, grade 6)
 *   4. paragraph-wide context clues               (ccss-ela.7.L.4a, grade 7)
 *   5. word choice and tone in a fact text        (ccss-ela.7.RI.4, grade 7)
 *   6. how an author answers the other side       (ccss-ela.8.RI.6, grade 8)
 *   7. selecting the strongest evidence           (ccss-ela.8.RI.1, grade 8)
 *   8. flagging evidence that is beside the point (ccss-ela.8.RI.8, grade 8)
 *
 * Levels: STANDARD learners read and analyze the full texts; SUPPORTED
 * learners get chunked paragraphs, modeled think-alouds, two-choice sets
 * and sentence frames; LOW_VERBAL learners answer with one word or a tap;
 * NON_VERBAL learners answer every item by tapping, dragging or AAC; and
 * PRE_SYMBOLIC learners work through facilitator-mediated, age-respectful
 * real-object routines (a whole bell pepper for "food", a fair ribbon for
 * the off-topic detail, textured strips for the survey bars) where the
 * evidence is an observed choice. Because language is the construct in
 * ELA, every variant that narrows a sentence-producing or analytic task to
 * a word, selection or object choice declares the narrower evidenceClaim it
 * can actually support.
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor and read by the prompts that use it.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const PARA_TWO_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 480 170'><rect x='2' y='2' width='476' height='166' rx='6' fill='#fbfaf6' stroke='#556' stroke-width='2'/><g font-family='sans-serif'><text x='14' y='20' font-size='9' font-weight='bold' fill='#334'>Harbor View Herald · “Grow Something Better on Fenwick Street” · Paragraph 2</text><text x='14' y='33' font-size='9' fill='#667'>by Amara Osei, Grade 8</text><g font-size='10' fill='#222'><text x='14' y='56' font-weight='bold'>S1</text><text x='38' y='56'>A garden would help feed our neighborhood.</text><text x='14' y='80' font-weight='bold'>S2</text><text x='38' y='80'>The nearest full grocery store is 1.8 miles away, and many families</text><text x='38' y='93'>here do not have a car.</text><text x='14' y='117' font-weight='bold'>S3</text><text x='38' y='117'>Last year, the student garden at Lincoln Park Middle School grew</text><text x='38' y='130'>900 pounds of vegetables and donated most of them to a local food pantry.</text><text x='14' y='154' font-weight='bold'>S4</text><text x='38' y='154'>Lincoln Park’s garden club also won a ribbon at the regional science fair.</text></g></g></svg>`;

const SURVEY_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 420 165'><rect x='0' y='0' width='420' height='165' fill='#fff'/><g font-family='sans-serif'><text x='210' y='18' font-size='11' font-weight='bold' text-anchor='middle' fill='#223'>Student survey: What should the Fenwick lot become?</text><text x='210' y='32' font-size='9' text-anchor='middle' fill='#556'>Harbor View Middle School · 300 students responded</text><g font-size='10' fill='#222'><text x='10' y='59'>Community garden</text><text x='10' y='89'>Skate area</text><text x='10' y='119'>Parking</text><text x='10' y='149'>No opinion</text></g><rect x='120' y='46' width='230' height='18' fill='#4c9a5b'/><rect x='120' y='76' width='140' height='18' fill='#4a7fc1'/><rect x='120' y='106' width='90' height='18' fill='#8a8f99'/><rect x='120' y='136' width='40' height='18' fill='#c9ccd2'/><line x1='120' y1='42' x2='120' y2='158' stroke='#333' stroke-width='1.5'/><g font-size='10' fill='#222'><text x='356' y='59'>46% (138)</text><text x='266' y='89'>28% (84)</text><text x='216' y='119'>18% (54)</text><text x='166' y='149'>8% (24)</text></g></g></svg>`;

const CLAIM_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 460 200'><g font-family='sans-serif' text-anchor='middle'><rect x='30' y='6' width='400' height='32' rx='5' fill='#2f4f7f'/><text x='230' y='26' font-size='10' font-weight='bold' fill='#fff'>CLAIM: The Fenwick lot should become a community garden.</text><g stroke='#555' stroke-width='1.5'><line x1='230' y1='38' x2='80' y2='60'/><line x1='230' y1='38' x2='230' y2='60'/><line x1='230' y1='38' x2='380' y2='60'/><line x1='80' y1='106' x2='80' y2='126'/><line x1='230' y1='106' x2='230' y2='126'/><line x1='380' y1='106' x2='380' y2='126'/></g><g fill='#eef3fa' stroke='#2f4f7f'><rect x='10' y='60' width='140' height='46' rx='4'/><rect x='160' y='60' width='140' height='46' rx='4'/><rect x='310' y='60' width='140' height='46' rx='4'/></g><g font-size='9' fill='#223'><text x='80' y='74' font-weight='bold'>Reason 1</text><text x='80' y='87'>It would help feed</text><text x='80' y='99'>the neighborhood.</text><text x='230' y='74' font-weight='bold'>Reason 2</text><text x='230' y='87'>It would cool</text><text x='230' y='99'>the block.</text><text x='380' y='74' font-weight='bold'>Reason 3</text><text x='380' y='87'>Everyone loves</text><text x='380' y='99'>gardens.</text></g><g fill='#fffbe9' stroke='#a08a3c'><rect x='10' y='126' width='140' height='66' rx='4'/><rect x='160' y='126' width='140' height='66' rx='4'/><rect x='310' y='126' width='140' height='66' rx='4'/></g><g font-size='9' fill='#223'><text x='80' y='140' font-weight='bold'>Evidence</text><text x='80' y='154'>Lincoln Park garden grew</text><text x='80' y='166'>900 lb of vegetables,</text><text x='80' y='178'>most donated to a pantry</text><text x='230' y='140' font-weight='bold'>Evidence</text><text x='380' y='140' font-weight='bold'>Evidence</text></g><g font-size='24' fill='#a08a3c'><text x='230' y='178'>?</text><text x='380' y='178'>?</text></g></g></svg>`;

const TONE_DIAL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 420 130'><rect x='0' y='0' width='420' height='130' fill='#fff'/><g font-family='sans-serif' text-anchor='middle'><text x='210' y='16' font-size='11' font-weight='bold' fill='#223'>Same lot, three word choices (connotation)</text><g font-size='12' font-weight='bold' fill='#222'><text x='90' y='40'>eyesore</text><text x='210' y='40'>empty lot</text><text x='330' y='40'>open space</text></g><g fill='#333'><polygon points='84,44 96,44 90,52'/><polygon points='204,44 216,44 210,52'/><polygon points='324,44 336,44 330,52'/></g><rect x='30' y='54' width='120' height='16' fill='#e57373'/><rect x='150' y='54' width='120' height='16' fill='#bdbdbd'/><rect x='270' y='54' width='120' height='16' fill='#81c784'/><g font-size='9' fill='#333'><text x='90' y='86'>NEGATIVE</text><text x='210' y='86'>NEUTRAL</text><text x='330' y='86'>POSITIVE</text></g><text x='210' y='114' font-size='9' fill='#556'>All three phrases name the same fenced lot on Fenwick Street.</text></g></svg>`;

const STORY_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 470 186'><rect x='2' y='2' width='466' height='182' rx='6' fill='#fdf8f1' stroke='#8a6d3b' stroke-width='2'/><g font-family='sans-serif'><text x='14' y='20' font-size='10' font-weight='bold' fill='#5a4220'>from “First Harvest” · a short story narrated by Mateo, grade 7</text><g font-size='10' fill='#222'><text x='14' y='42'>I joined Garden Club for one reason: my service-hours form needed</text><text x='14' y='57'>a signature. The first Saturday, I stood at the fence with my hands</text><text x='14' y='72'>jammed in my hoodie while everyone else knelt in the dirt like it was</text><text x='14' y='87'>the most interesting thing on Earth. “It’s just weeds and broken glass,”</text><text x='14' y='102'>I told Priya. She handed me a trowel anyway.</text><text x='14' y='124'>By October, I was the one checking the tomato cages before school —</text><text x='14' y='139'>only because nobody else tied them right, I told myself. When the first</text><text x='14' y='154'>tomato split open in my hand, still warm from the sun, I didn’t say</text><text x='14' y='169'>anything. I just stood there longer than I needed to.</text></g></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "ela-6-8-fall-2026",
  title: "ELA · Grades 6-8 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "ela",
  gradeBand: "6",
  skillGraphRefs: ["k12w1-reading-k-8"],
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
        "Learners read the full Fenwick Street text set — Amara Osei's opinion piece, the student survey chart, the 'First Harvest' story excerpt, a rival petition flyer and a councilmember's reply — and respond by selecting, tapping text, sorting, matching, speaking an analysis, and sketching a claim map.",
      supports: ["read-aloud of every passage on request", "passage card or chart kept on screen beside each item"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Passages are chunked one paragraph or sentence at a time with a modeled think-aloud before each new skill; choice sets drop to two or three, summaries and citations use sentence frames, and extra thinking time is always on.",
      supports: ["paragraph-by-paragraph chunking", "modeled think-aloud before each new skill", "sentence frames for spoken answers"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Analysis questions are re-posed in short lines that accept one word ('reduce', 'dismissive', 'heat map') or a tap on a highlighted sentence; full spoken explanations are never required, and the narrower evidence each variant gathers is declared.",
      supports: ["one-line prompts with the key sentence highlighted", "single-word answers accepted and named in the evidence claim"],
      responseModes: ["single_word", "selection", "pointing"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable without speech: sentence cards are tapped, summary and claim-map cards are dragged into place, stance cards are selected, and passages are read aloud by the app on touch.",
      supports: ["tap-to-hear sentence and evidence cards", "drag-and-drop summary trays and claim-map board"],
      responseModes: ["selection", "pointing", "manipulation", "aac_symbol"],
    },
    PRE_SYMBOLIC: {
      description:
        "A facilitator turns the unit's ideas into age-respectful real-object routines — a whole bell pepper for 'food for the neighborhood', a fair ribbon rosette for the off-topic detail, textured foam strips for the survey bars, sandpaper and a smooth stone for harsh versus warm word choices. Evidence is the learner's observed reach, touch, gaze or placement, and each variant states that it evidences recognition or engagement, not text analysis.",
      supports: ["Fenwick real-object kit (bell pepper, ribbon rosette, seed packets, paper cups, textured strips)", "facilitator script with side-swap check for choice bias"],
      responseModes: ["manipulation", "gesture", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-para-two",
      kind: "inline_svg",
      src: PARA_TWO_SVG,
      alt: "Paragraph 2 of Amara Osei's Harbor View Herald article, four numbered sentences: S1 A garden would help feed our neighborhood. S2 The nearest full grocery store is 1.8 miles away, and many families here do not have a car. S3 Last year, the student garden at Lincoln Park Middle School grew 900 pounds of vegetables and donated most of them to a local food pantry. S4 Lincoln Park's garden club also won a ribbon at the regional science fair.",
    },
    {
      id: "img-survey-chart",
      kind: "inline_svg",
      src: SURVEY_SVG,
      alt: "Bar chart of a Harbor View Middle School survey of 300 students asking what the Fenwick lot should become: community garden 46 percent (138 students), skate area 28 percent (84), parking 18 percent (54), no opinion 8 percent (24).",
    },
    {
      id: "img-claim-map",
      kind: "inline_svg",
      src: CLAIM_MAP_SVG,
      alt: "A claim map of Amara's argument. Top box: CLAIM, the Fenwick lot should become a community garden. Three reason boxes below: Reason 1, it would help feed the neighborhood; Reason 2, it would cool the block; Reason 3, everyone loves gardens. Under Reason 1 the evidence box reads: Lincoln Park garden grew 900 pounds of vegetables, most donated to a pantry. The evidence boxes under Reasons 2 and 3 show only a question mark.",
    },
    {
      id: "img-tone-dial",
      kind: "inline_svg",
      src: TONE_DIAL_SVG,
      alt: "A connotation scale with three colored segments: eyesore sits over the red NEGATIVE segment, empty lot over the gray NEUTRAL segment, and open space over the green POSITIVE segment; a caption says all three phrases name the same fenced lot on Fenwick Street.",
    },
    {
      id: "img-story-card",
      kind: "inline_svg",
      src: STORY_SVG,
      alt: "An excerpt from the short story First Harvest, narrated by seventh-grader Mateo: he joined Garden Club only for a service-hours signature, stood at the fence with his hands in his hoodie while others knelt in the dirt 'like it was the most interesting thing on Earth', called the lot 'just weeds and broken glass', but by October was checking the tomato cages before school, and when the first tomato split open in his hand he 'stood there longer than I needed to.'",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "ela-68-inst-01",
      title: "The Fenwick Street question",
      skillId: "ccss-ela.6.RI.2",
      type: "narration",
      phase: "instruction",
      prompt:
        "This unit follows one neighborhood question: what should happen to the empty lot on Fenwick Street? The city council votes next month, and eighth-grader Amara Osei has written an opinion piece for her school paper, the Harbor View Herald. Read the whole article once. Paragraph 1: 'For six years, the lot at the corner of Fenwick Street and Ninth Avenue has been an eyesore. Ever since the old auto-repair garage was torn down, the lot has sat dormant: nothing has been built, planted, or used there, and a chain-link fence keeps everyone out. Next month the city council will vote on the lot's future. The council should turn it into a community garden run by students and neighbors.' Paragraph 2 is on the card. Paragraph 3: 'A garden would also cool the block. A 2024 city heat map showed that the paved lot is one of the hottest spots in our neighborhood on summer afternoons. Plants and shade trees could mitigate that heat, bringing the temperature down for everyone who walks by.' Paragraph 4: 'Some people argue that the city needs more parking near the school, and it is true that pickup traffic jams Fenwick Street every afternoon. But the traffic study the council paid for found that the jam comes mostly from cars waiting in a single lane, not from a lack of parking spaces. A new drop-off lane would fix the jam without paving over the lot.' Paragraph 5: 'In our school survey, more students chose the garden than any other option. Everyone loves gardens, and this one would make Harbor View the best neighborhood in the city. Let's grow something better on Fenwick Street.' Close readers start with the CENTRAL IDEA — the main point a passage is built to make — and the details that carry it. Look at paragraph 2. Sentence 1 states the point: a garden would help feed the neighborhood. Sentence 2 carries it: the nearest store is far away and many families have no car. Read the rest with one question: does each sentence push THIS point forward? Later you will write an OBJECTIVE summary — her ideas in your own words, with your own opinion left out. No 'I agree,' no 'great idea.'",
      difficulty: "intro",
      assetRefs: ["img-para-two"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Amara wants a garden on the empty lot. Paragraph 2's big point: a garden would help feed the neighborhood. Point to sentence 1 — the big-point sentence.",
            responseMode: "pointing",
            supports: ["each sentence highlights as it is read aloud", "one idea per screen"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place a printed photo of a fenced, empty city lot on the table and set a whole bell pepper beside it (large enough to be choke-safe; it is a prop, not a snack). Say 'This lot could grow food for the neighborhood' as you move the pepper onto the photo. Read sentence 1 aloud twice while the learner holds or touches the pepper. Observe whether the learner looks at, touches, or keeps contact with the pepper-on-lot pairing as the big idea is repeated.",
            responseMode: "eye_gaze",
            supports: ["lot photo plus bell-pepper object cue", "repeated read-aloud of the central-idea sentence"],
            evidenceClaim: {
              demand: "unscored_expression",
              note: "Shared attention to an object cue for the central idea; not scored, and not evidence of identifying a central idea in text.",
            },
          },
        },
      },
    },
    {
      id: "ela-68-inst-02",
      title: "The skeleton of an argument",
      skillId: "ccss-ela.6.RI.8",
      type: "narration",
      phase: "instruction",
      prompt:
        "An argument has a skeleton. The CLAIM is what the writer wants you to believe or do. A REASON says why. EVIDENCE — facts, numbers, studies, examples — shows the reason is true. Look at the claim map of Amara's article. Her claim sits at the top: the lot should become a community garden. Reason 1, 'it would help feed the neighborhood,' is backed by evidence: Lincoln Park's garden grew 900 pounds of vegetables and donated most of them. The other two evidence boxes are still question marks. Your job this unit is to trace every reason down and ask: is there real backing here, or just a confident sentence?",
      difficulty: "intro",
      assetRefs: ["img-claim-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The claim map lights up from top to bottom: claim, then reason, then evidence. Tap each box as it lights. Then tap one evidence box that still shows a question mark — a box we still have to check.",
            responseMode: "pointing",
            supports: ["top-to-bottom box highlighting", "each box read aloud on touch"],
          },
        },
      },
    },
    {
      id: "ela-68-inst-03",
      title: "A narrator who won't admit it",
      skillId: "ccss-ela.6.RL.6",
      type: "narration",
      phase: "instruction",
      prompt:
        "The Fenwick lot also shows up in fiction. In the short story 'First Harvest,' seventh-grader Mateo tells the story himself — a first-person narrator. An author builds a narrator's POINT OF VIEW with specific moves: what the narrator says about himself, the comparisons he chooses, and the actions he reports. Watch for gaps. Mateo SAYS he joined Garden Club 'for one reason' — a signature for his service hours. Now look at what he DOES by October. When a narrator's words and actions pull in different directions, the author is letting you see something the narrator will not say out loud.",
      difficulty: "intro",
      assetRefs: ["img-story-card"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Mateo tells his own story. He says he joined only for a signature. Now watch what he does. Point to the line that starts 'By October.'",
            responseMode: "pointing",
            supports: ["story lines highlight as read aloud", "says-versus-does icons beside the excerpt"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "ela-68-guided-01",
      title: "Test the central-idea candidates",
      skillId: "ccss-ela.6.RI.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's test central-idea candidates together. For each choice ask two questions: Does paragraph 2 actually say this? Do most of its sentences hold it up? Which statement is the central idea of paragraph 2?",
      difficulty: "core",
      assetRefs: ["img-para-two"],
      choices: [
        {
          id: "central",
          label: "A garden on the lot could help feed a neighborhood that is far from a grocery store.",
          correct: true,
        },
        { id: "detail", label: "Lincoln Park's garden club won a ribbon at the regional science fair.", correct: false },
        { id: "own-idea", label: "The city should build a new grocery store closer to Fenwick Street.", correct: false },
        { id: "opinion", label: "Community gardens are more fun than parking lots.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          SUPPORTED: {
            prompt:
              "Two choices only. Reread sentence 1, then pick the statement that most of the paragraph's sentences back up: 'A garden could help feed a neighborhood far from a grocery store' or 'Lincoln Park's club won a science fair ribbon.'",
            responseMode: "selection",
            supports: ["choice set reduced to two", "sentence 1 highlighted as the starting clue"],
          },
          NON_VERBAL: {
            prompt:
              "The four sentences of paragraph 2 appear as cards that read aloud when touched. Tap the card that states the big point the other sentences are there to hold up.",
            responseMode: "selection",
            supports: ["tap-to-hear sentence cards", "no spoken response required"],
            evidenceClaim: {
              demand: "recognition",
              note: "Locates the stated central-idea sentence; does not evidence restating the central idea in the learner's own words.",
            },
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold up two real items side by side — a whole bell pepper (stands for 'a garden that feeds people') and a fair ribbon rosette (stands for 'a ribbon the club won'). Read sentence 1 aloud, then say, 'Which one is the big idea — food?' Wait ten seconds. Observe which item the learner looks at, touches, or reaches for; then swap the items' sides and ask once more to check the choice is not a side preference.",
            responseMode: "eye_gaze",
            supports: ["two-object choice with side-swap check", "ten-second wait time"],
            evidenceClaim: {
              demand: "recognition",
              note: "Choosing the object paired with the spoken central idea evidences recognition of a modeled pairing, not identification of a central idea in text.",
            },
          },
        },
      },
    },
    {
      id: "ela-68-guided-02",
      title: "What does 'dormant' mean here?",
      skillId: "ccss-ela.7.L.4a",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Here is paragraph 1 of Amara's article: 'For six years, the lot at the corner of Fenwick Street and Ninth Avenue has been an eyesore. Ever since the old auto-repair garage was torn down, the lot has sat dormant: nothing has been built, planted, or used there, and a chain-link fence keeps everyone out. Next month the city council will vote on the lot's future.' Don't stop at the sentence with 'dormant' in it — read the whole paragraph's drift. Together, tap EVERY phrase that helps pin down what 'dormant' means.",
      difficulty: "core",
      choices: [
        { id: "nothing-used", label: "nothing has been built, planted, or used there", correct: true },
        { id: "fence", label: "a chain-link fence keeps everyone out", correct: true },
        { id: "corner", label: "at the corner of Fenwick Street and Ninth Avenue", correct: false },
        { id: "vote", label: "the city council will vote on the lot's future", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "The lot sat dormant: nothing built, nothing planted, nothing used, fence keeping people out. Say one word for what 'dormant' means here.",
            responseMode: "single_word",
            supports: ["clue phrases highlighted in the paragraph", "word bank on request: inactive / unused / busy"],
          },
        },
      },
    },
    {
      id: "ela-68-guided-03",
      title: "Fill in the claim map",
      skillId: "ccss-ela.6.RI.8",
      type: "match",
      phase: "guided_practice",
      prompt:
        "Let's fill in the claim map together. Match each statement from Amara's article to the backing she actually gives for it. Careful: one statement comes with no backing at all — match it to 'No evidence given.'",
      difficulty: "core",
      assetRefs: ["img-claim-map"],
      choices: [
        {
          id: "feed",
          label: "A garden would help feed our neighborhood.",
          value: "Lincoln Park's garden grew 900 pounds of vegetables, mostly donated to a food pantry",
        },
        {
          id: "cool",
          label: "A garden would also cool the block.",
          value: "A 2024 city heat map showed the paved lot is one of the neighborhood's hottest spots",
        },
        {
          id: "lane",
          label: "A new drop-off lane would fix the pickup jam.",
          value: "The council's traffic study found the jam comes from cars waiting in a single lane",
        },
        { id: "loves", label: "Everyone loves gardens.", value: "No evidence given" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag each statement card onto the evidence card that backs it up. One statement has nothing behind it — drag that one onto the 'No evidence given' card.",
            responseMode: "manipulation",
            supports: ["cards read aloud when picked up", "snap-to-target assistance"],
          },
        },
      },
    },
    {
      id: "ela-68-guided-04",
      title: "Why 'eyesore'?",
      skillId: "ccss-ela.7.RI.4",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Amara's very first sentence calls the lot 'an eyesore.' She could have written 'an empty lot' or 'open space.' Look at the word dial: all three name the same place, but they carry different feelings. Think it through with me — what does choosing 'eyesore' do for her argument?",
      difficulty: "core",
      assetRefs: ["img-tone-dial"],
      choices: [
        {
          id: "slant",
          label: "It makes the lot sound ugly and in need of fixing, nudging readers toward her plan to change it.",
          correct: true,
        },
        { id: "technical", label: "It is the official technical term city planners use for any vacant property.", correct: false },
        { id: "neutral", label: "It keeps her tone neutral so readers can decide for themselves.", correct: false },
        { id: "literal", label: "It means the lot is literally damaging people's eyesight.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Amara calls the lot an 'eyesore.' Does that word make the lot sound good or bad? Say one word.",
            responseMode: "single_word",
            supports: ["word dial colors shown beside the prompt", "good / bad picture cue cards"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer two textures as 'word feelings' — a square of coarse sandpaper (harsh) and a smooth polished stone (pleasant), both too large to mouth. Say 'eyesore' in a flat, disapproving voice while guiding the learner's hand over the sandpaper; say 'open space' warmly over the stone. Then say 'eyesore' once more and wait. Observe which texture the learner reaches for, touches, or looks at; repeat with the textures' sides swapped.",
            responseMode: "manipulation",
            supports: ["harsh/pleasant texture pair", "side-swap repeat to check for position bias"],
            evidenceClaim: {
              demand: "recognition",
              note: "Matches a disapproving spoken word to a harsh texture (feeling-tone association); does not evidence analyzing word choice or tone in a text.",
            },
          },
        },
      },
    },
    {
      id: "ela-68-guided-05",
      title: "Why bring up the other side?",
      skillId: "ccss-ela.8.RI.6",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Paragraph 4 begins: 'Some people argue that the city needs more parking near the school, and it is true that pickup traffic jams Fenwick Street every afternoon.' That is the OTHER side's view — inside Amara's own article. Let's reason it out: why would a writer bring up the opposing view on purpose?",
      difficulty: "core",
      choices: [
        {
          id: "answer-it",
          label: "To show she has taken the parking concern seriously, so she can answer it and make her case harder to dismiss.",
          correct: true,
        },
        { id: "switched", label: "Because she has changed her mind and now wants the lot to become parking.", correct: false },
        { id: "filler", label: "To fill space; the paragraph does not affect her argument.", correct: false },
        { id: "study-wrong", label: "To prove that the council's traffic study was wrong.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
        variants: {
          SUPPORTED: {
            prompt:
              "Read paragraph 4 in two chunks. Chunk 1, the 'Some people argue…' sentence, states the other side. Chunk 2, the sentences starting with 'But,' is Amara's reply. Now choose: she includes chunk 1 so she can answer it — or because she switched sides?",
            responseMode: "selection",
            supports: ["paragraph split into two labeled chunks", "choice set reduced to two"],
          },
        },
      },
    },
    {
      id: "ela-68-guided-06",
      title: "What Mateo's comparison gives away",
      skillId: "ccss-ela.6.RL.6",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Look at how Mateo describes the other club members on the first Saturday: they 'knelt in the dirt like it was the most interesting thing on Earth.' Authors build a narrator's voice through comparisons like this. Let's decide what this one reveals about Mateo's point of view at the START of the story.",
      difficulty: "core",
      assetRefs: ["img-story-card"],
      choices: [
        {
          id: "sarcastic",
          label: "He thinks they are overdoing it; the exaggeration is sarcastic and keeps him at a distance.",
          correct: true,
        },
        { id: "fascinated", label: "He finds the dirt fascinating and can't wait to join them.", correct: false },
        { id: "science", label: "He is stating a scientific fact about how interesting soil is.", correct: false },
        { id: "bored-others", label: "The other members are bored and wish they were somewhere else.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Mateo says the others knelt 'like it was the most interesting thing on Earth.' Is he impressed, or is he rolling his eyes at them? Tap the attitude card that matches: 'impressed' or 'rolling his eyes.'",
            responseMode: "selection",
            supports: ["line read aloud in a neutral voice", "two attitude cards with face icons"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "ela-68-indep-01",
      title: "Lead with the strongest proof",
      skillId: "ccss-ela.8.RI.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "On your own now. Amara claims a garden would help feed the neighborhood. Several sentences from her article could be cited near that claim, but strong readers lead with the evidence that most DIRECTLY proves it. Which should she lead with?",
      difficulty: "core",
      assetRefs: ["img-para-two"],
      choices: [
        {
          id: "900-lb",
          label: "Lincoln Park's student garden grew 900 pounds of vegetables and donated most of them to a food pantry.",
          correct: true,
        },
        { id: "ribbon", label: "Lincoln Park's garden club also won a ribbon at the regional science fair.", correct: false },
        { id: "popular", label: "More students chose the garden than any other option in the school survey.", correct: false },
        { id: "loves", label: "Everyone loves gardens.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          SUPPORTED: {
            prompt:
              "Ask one question of each choice: does it prove a garden can produce food for people? Only one does. Choose from three: the 900 pounds donated, the science fair ribbon, or the survey popularity.",
            responseMode: "selection",
            supports: ["test question modeled before choosing", "choice set reduced to three"],
          },
          LOW_VERBAL: {
            prompt: "Claim: a garden feeds people. Which proof shows real food? Tap '900 pounds of vegetables' or 'a science fair ribbon.'",
            responseMode: "selection",
            supports: ["two-card choice", "claim kept on screen above the cards"],
          },
          NON_VERBAL: {
            prompt:
              "Three evidence cards sit under the claim 'A garden would help feed our neighborhood': a vegetable crate (900 pounds donated), a ribbon (science fair), and a bar chart (survey). Tap the card that proves food was grown and given away.",
            responseMode: "selection",
            supports: ["icon on each evidence card", "cards read aloud on touch"],
          },
        },
      },
    },
    {
      id: "ela-68-indep-02",
      title: "Does the survey say 'most'?",
      skillId: "ccss-ela.6.RI.8",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Amara's first draft of paragraph 5 said: 'Most students want the lot to become a garden.' Her editor flagged that sentence. Use the survey chart to decide which version the evidence actually supports.",
      difficulty: "stretch",
      assetRefs: ["img-survey-chart"],
      choices: [
        {
          id: "plurality",
          label: "'More students chose the garden than any other option' — 46% is the largest share, but it is less than half.",
          correct: true,
        },
        { id: "most", label: "'Most students want a garden' — 46% is the biggest bar, so it counts as most.", correct: false },
        { id: "almost-none", label: "'Almost no students want a garden' — 54% of students chose something else.", correct: false },
        { id: "never", label: "Neither version — survey results can never be used as evidence.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The garden bar shows 138 of 300 students. Two label cards appear: 'MOST (more than half)' and 'MORE THAN ANY OTHER CHOICE.' Tap the one label that honestly fits the garden bar.",
            responseMode: "selection",
            supports: ["counts shown on every bar", "label cards read aloud on touch"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: make the chart touchable — glue four strips of textured craft foam to a board at the chart's lengths (garden longest, no-opinion shortest). Guide the learner's hand slowly along each strip while naming it. Ask, 'Which got the most votes?' and pause ten seconds. Observe whether the learner touches, gazes at, or stays with the longest strip.",
            responseMode: "manipulation",
            supports: ["tactile foam-strip bar chart", "hand-under-hand exploration, then a wait"],
            evidenceClaim: {
              demand: "recognition",
              note: "Recognizing the largest category on a tactile chart; does not evidence judging whether a claim of 'most' is supported (the plurality-versus-majority distinction).",
            },
          },
        },
      },
    },
    {
      id: "ela-68-indep-03",
      title: "Spot the sentence that doesn't belong",
      skillId: "ccss-ela.8.RI.8",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Paragraph 2 is supposed to prove one point: a garden would help feed the neighborhood. Read all four sentences on your own and tap any sentence that is beside the point — maybe true, but not evidence for THIS claim.",
      difficulty: "stretch",
      assetRefs: ["img-para-two"],
      choices: [
        { id: "s1", label: "S1: A garden would help feed our neighborhood.", correct: false },
        { id: "s2", label: "S2: The nearest full grocery store is 1.8 miles away, and many families here do not have a car.", correct: false },
        {
          id: "s3",
          label: "S3: Last year, the student garden at Lincoln Park Middle School grew 900 pounds of vegetables and donated most of them to a local food pantry.",
          correct: false,
        },
        { id: "s4", label: "S4: Lincoln Park's garden club also won a ribbon at the regional science fair.", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Each sentence card carries a small picture: S2 a car and a store, S3 a crate of vegetables, S4 a ribbon. Tap the card that has nothing to do with feeding people.",
            responseMode: "selection",
            supports: ["picture cue on each sentence card", "cards read aloud on touch"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay a mat labeled FOOD on the table. Place a reusable grocery bag (store far away) and a whole bell pepper (food grown) on it, naming each: 'This is about food.' Then hand the learner a fair ribbon rosette and ask, 'Does this belong with food?' Observe whether the learner places it on the mat, sets it apart, pushes it away, or looks to you; note the response without correcting it the first time.",
            responseMode: "manipulation",
            supports: ["FOOD mat with two modeled placements", "ribbon rosette as the off-topic object"],
            evidenceClaim: {
              demand: "recognition",
              note: "Sorting an object that does not match a modeled category; evidences category recognition, not judging the relevance of evidence in a written argument.",
            },
          },
        },
      },
    },
    {
      id: "ela-68-indep-04",
      title: "Sort an objective summary",
      skillId: "ccss-ela.6.RI.2",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Sort these sentences on your own to build an objective summary of Amara's whole article. Drag each sentence into SUMMARY if it fairly reports one of her main ideas, or into LEAVE OUT if it adds an opinion or a minor detail.",
      difficulty: "core",
      evidenceClaim: {
        demand: "recognition",
        note: "The summary sentences are supplied: evidences recognizing which statements belong in an objective summary (central, neutral), not composing one. The summative spoken summary (ela-68-summ-02) elicits the learner's own.",
      },
      choices: [
        { id: "claim", label: "An eighth-grader argues that the empty Fenwick Street lot should become a community garden.", value: "summary" },
        {
          id: "reasons",
          label: "She says a garden would help feed families far from a grocery store and would cool a hot, paved block.",
          value: "summary",
        },
        {
          id: "counter",
          label: "She answers the parking concern with a traffic study that points to a drop-off lane instead.",
          value: "summary",
        },
        { id: "opinion", label: "Honestly, her plan is the smartest idea anyone has had.", value: "leave-out" },
        { id: "minor", label: "Lincoln Park's garden club once won a science fair ribbon.", value: "leave-out" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag each sentence card to the green SUMMARY tray or the gray LEAVE OUT tray. Every card reads itself aloud when you touch it.",
            responseMode: "manipulation",
            supports: ["two color-coded trays", "tap-to-hear sentence cards"],
          },
        },
      },
    },
    {
      id: "ela-68-indep-05",
      title: "The line that gives Mateo away",
      skillId: "ccss-ela.6.RL.6",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Reread the 'First Harvest' excerpt on your own. Mateo insists all he cares about is a signature. Which detail does the author use to show readers that Mateo cares more than he admits?",
      difficulty: "core",
      assetRefs: ["img-story-card"],
      choices: [
        {
          id: "stood-longer",
          label: "When the first tomato split open in his hand, he 'stood there longer than I needed to.'",
          correct: true,
        },
        { id: "signature", label: "He joined Garden Club because his service-hours form needed a signature.", correct: false },
        { id: "weeds", label: "He called the lot 'just weeds and broken glass.'", correct: false },
        { id: "trowel", label: "Priya handed him a trowel anyway.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Mateo says he doesn't care. One line shows that he does. Tap the tomato line or the signature line.",
            responseMode: "selection",
            supports: ["two highlighted story lines", "lines read aloud on touch"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "ela-68-form-01",
      title: "Check: 'mitigate' in context",
      skillId: "ccss-ela.7.L.4a",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Quick check. Paragraph 3 says: 'A 2024 city heat map showed that the paved lot is one of the hottest spots in our neighborhood on summer afternoons. Plants and shade trees could mitigate that heat, bringing the temperature down for everyone who walks by.' Using the whole passage, what does 'mitigate' mean here?",
      difficulty: "core",
      choices: [
        { id: "reduce", label: "To make less severe; to reduce", correct: true },
        { id: "measure", label: "To measure carefully", correct: false },
        { id: "increase", label: "To increase or spread", correct: false },
        { id: "relocate", label: "To move to a different place", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Shade trees could mitigate the heat, bringing the temperature down. Does 'mitigate' mean reduce or increase? Say one word.",
            responseMode: "single_word",
            supports: ["clue phrase 'bringing the temperature down' highlighted", "two-word choice read aloud"],
          },
        },
      },
    },
    {
      id: "ela-68-form-02",
      title: "Check: answering the parking side",
      skillId: "ccss-ela.8.RI.6",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check your understanding of paragraph 4: 'But the traffic study the council paid for found that the jam comes mostly from cars waiting in a single lane, not from a lack of parking spaces. A new drop-off lane would fix the jam without paving over the lot.' After admitting that pickup traffic really does jam Fenwick Street, HOW does Amara answer the people who want parking?",
      difficulty: "core",
      choices: [
        {
          id: "study-lane",
          label: "She cites the council's traffic study on where the jam comes from, then proposes a drop-off lane instead of a parking lot.",
          correct: true,
        },
        { id: "attack", label: "She says people who want parking only care about themselves.", correct: false },
        { id: "compromise", label: "She agrees the lot should become parking but asks for a small garden on the side.", correct: false },
        { id: "ignore", label: "She ignores the parking argument and moves straight to her closing.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Paragraph 4 is read aloud in two parts: the other side, then Amara's answer. Tap the card that shows her answer: 'traffic study, then drop-off lane' or 'insult the other side.'",
            responseMode: "selection",
            supports: ["paragraph read aloud in two marked parts", "two answer cards"],
          },
        },
      },
    },
    {
      id: "ela-68-form-03",
      title: "Check: cite the cooling evidence",
      skillId: "ccss-ela.8.RI.1",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Amara claims that a garden would also cool the block. Reread paragraph 3 and say the specific evidence she gives for that claim: name the source and what it showed about the lot.",
      expectedAnswer: "heat map|city heat map|2024 heat map|hottest spot|hottest spots|hottest",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          SUPPORTED: {
            prompt:
              "Find the sentence in paragraph 3 that has a year in it. Read it again, then finish this frame out loud: 'Her evidence is a ___, which showed that the lot ___.'",
            responseMode: "verbal",
            supports: ["the target sentence is located by a year clue", "spoken sentence frame"],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Completes a supplied citation frame after a location cue; evidences identifying the evidence, not independently framing a citation.",
            },
          },
          LOW_VERBAL: {
            prompt: "Paragraph 3: what kind of map showed the lot is hot? Say the name of the map.",
            responseMode: "single_word",
            supports: ["paragraph 3 highlighted", "one- or two-word answer accepted"],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Names the evidence source in a word or two after a strong cue; does not evidence stating the evidence and what it shows in a full sentence.",
            },
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "ela-68-reteach-01",
      title: "Reteach: 'biggest' is not 'most'",
      skillId: "ccss-ela.6.RI.8",
      type: "narration",
      phase: "reteach",
      prompt:
        "On the survey item in independent practice, a common slip was treating '46 percent' as 'most.' Let's slow it down with a picture instead of a rule. Imagine the 300 survey-takers filling 300 seats in the school auditorium. 'Most' means MORE THAN HALF — more than 150 seats. The garden got 138 seats. That is the biggest single group, but 162 seats chose something else. So 'more students chose the garden than any other option' is supported, and 'most students want a garden' is not. And 'everyone loves gardens'? The survey itself argues against it. Whenever a claim sounds confident, set the number beside it and check the size of the word.",
      difficulty: "intro",
      assetRefs: ["img-survey-chart"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Watch the auditorium fill: 138 seats glow green for the garden, and 162 seats glow gray for every other choice. Tap the color that fills MORE seats.",
            responseMode: "pointing",
            supports: ["animated seat-fill picture of the survey", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: on the table, make two groups of real objects — 5 sealed seed packets for 'garden' and 6 paper cups for 'everything else.' Guide the learner's hands across each group as you name it. Push the two groups apart and say, 'The garden is the biggest single choice, but everything else together is bigger.' Then ask, 'Which group is bigger?' and observe the learner's touch, reach, or gaze.",
            responseMode: "manipulation",
            supports: ["seed-packet and paper-cup quantity groups", "hand-over-hand exploration before the question"],
            evidenceClaim: {
              demand: "recognition",
              note: "Comparing the size of two real-object groups; evidences attention to quantity, not the reasoning that a plurality is not a majority.",
            },
          },
        },
      },
    },
    {
      id: "ela-68-reteach-02",
      title: "Reteach: the swap test for word meaning",
      skillId: "ccss-ela.7.L.4a",
      type: "narration",
      phase: "reteach",
      prompt:
        "In the 'mitigate' check, a common pick was 'measure' — because the paragraph talks about a heat map, and maps measure things. That is choosing a word that fits the TOPIC instead of the SENTENCE. Try the swap test instead: put each candidate meaning into the sentence and reread the whole paragraph. 'Plants and shade trees could MEASURE that heat, bringing the temperature down' — trees do not measure anything, and measuring never brought a temperature down. 'Plants and shade trees could REDUCE that heat, bringing the temperature down' — the clue after the comma agrees. If your guess survives the swap test, trust it; if it doesn't, test the next one.",
      difficulty: "intro",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Swap test. Listen: 'Shade trees could MEASURE that heat, bringing the temperature down.' Does that make sense? Say yes or no.",
            responseMode: "single_word",
            supports: ["candidate word shown in bold inside the sentence", "yes / no answer cards"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "ela-68-trans-01",
      title: "A rival flyer's word choice",
      skillId: "ccss-ela.7.RI.4",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "A new text: seventh-grader Jonah Whitfield posts a petition flyer. 'Fenwick Street needs a skate area, not a few tomato plants for a handful of hobbyists. Twenty-eight percent of students in the school survey chose a skate area. Right now, riders have nowhere to go but the street.' Place 'a handful of hobbyists' on the word dial, then check it against the survey chart. What does that phrase do to the flyer's tone?",
      difficulty: "stretch",
      assetRefs: ["img-tone-dial", "img-survey-chart"],
      choices: [
        {
          id: "dismissive",
          label: "It shrinks garden supporters into a few unserious people — a dismissive tone — even though the garden was the survey's most popular choice.",
          correct: true,
        },
        { id: "exact-count", label: "It is a neutral, exact count of how many students joined the garden club.", correct: false },
        { id: "praise", label: "It praises the gardeners as dedicated experts.", correct: false },
        { id: "switched", label: "It shows Jonah has switched sides and now supports the garden.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Jonah calls garden fans 'a handful of hobbyists.' Is he being respectful or dismissive? Say one word.",
            responseMode: "single_word",
            supports: ["phrase shown on the word dial", "respectful / dismissive cue cards"],
          },
        },
      },
    },
    {
      id: "ela-68-trans-02",
      title: "Claim-check a message from your week",
      skillId: "ccss-ela.6.RI.8",
      type: "voice",
      phase: "transfer",
      prompt:
        "Take the claim-checking habit outside Fenwick Street. Think of a real message you saw this week — an ad, a team or club announcement, a post, a product review. Say (1) the claim it makes, (2) whether it gave a reason and real evidence or just a confident sentence, and (3) one question you would ask to check it.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "claim-identified",
            description: "States the message's claim accurately and in the learner's own words",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Describes the message's topic but names no claim, or retells it." },
              { score: 2, label: "Developing", descriptor: "Names a claim that is partly accurate or blurs claim with reason." },
              { score: 3, label: "Secure", descriptor: "States a clear, accurate claim the message wants the audience to believe or do." },
            ],
          },
          {
            id: "evidence-judged",
            description: "Judges whether the claim had reasons and evidence, with a specific reference",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no judgment, or treats a confident statement as proof." },
              { score: 2, label: "Developing", descriptor: "Says whether there was evidence but does not point to what it was or was missing." },
              { score: 3, label: "Secure", descriptor: "Names the evidence given (or what is missing) and says whether it actually backs the claim." },
            ],
          },
          {
            id: "checking-question",
            description: "Poses a question that would genuinely test the claim",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Asks no question, or one unrelated to the claim." },
              { score: 2, label: "Developing", descriptor: "Asks a general question ('is it true?') without a way to check." },
              { score: 3, label: "Secure", descriptor: "Asks a specific question naming what evidence or source would settle it." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Think of an ad or post you saw this week. Say what it wants you to believe in a few words. Then say 'proof' or 'no proof.'",
            responseMode: "single_word",
            supports: ["ad and post picture prompts", "proof / no-proof answer cards"],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Names a claim in a short phrase and judges evidence with one word; does not evidence a full spoken explanation or a checking question (criterion 3 is not scored at this level).",
            },
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "ela-68-summ-01",
      title: "The councilmember's reply",
      skillId: "ccss-ela.8.RI.6",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Final evidence, part 1. Councilmember Dana Ruiz answers Amara in a letter to the Herald: 'Ms. Osei makes a strong case, and I agree the lot should not sit empty. But the lot held an auto-repair garage for forty years, and sites like that can leave oil and metals in the soil. Before anyone grows food there, the city must test the soil. I will propose testing this winter; if the soil is safe, I will vote for the garden in the spring.' What is Ruiz's position, and how does she handle Amara's argument?",
      difficulty: "stretch",
      choices: [
        {
          id: "conditional",
          label: "She supports the garden in principle but adds a condition — test the soil first — based on evidence Amara did not address.",
          correct: true,
        },
        { id: "reject", label: "She rejects the garden completely and calls for a parking lot instead.", correct: false },
        { id: "full-yes", label: "She agrees with every point and promises to vote yes at next month's meeting.", correct: false },
        { id: "too-young", label: "She dismisses Amara as too young to have an opinion on city decisions.", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "stance",
            description: "Determines the author's stance, including its condition",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Reads the letter as a flat yes or a flat no." },
              { score: 2, label: "Developing", descriptor: "Sees that Ruiz is open to the garden but cannot state the soil-test condition." },
              { score: 3, label: "Secure", descriptor: "States Ruiz's position as support that depends on a safe soil test." },
            ],
          },
          {
            id: "response-move",
            description: "Explains how the author acknowledges and answers the other argument (follow-up talk turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot say what Ruiz agrees with or adds." },
              { score: 2, label: "Developing", descriptor: "Says Ruiz agrees 'partly' but does not name the new evidence she raises." },
              { score: 3, label: "Secure", descriptor: "Explains that Ruiz concedes Amara's point, then raises new evidence (the garage's possible soil contamination) Amara did not address." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The letter is read aloud. Three stance cards appear: 'Yes, no conditions,' 'Yes, but test the soil first,' and 'No, make it parking.' Tap the card that matches Councilmember Ruiz's letter.",
            responseMode: "selection",
            supports: ["letter read aloud sentence by sentence", "three stance cards"],
            evidenceClaim: {
              demand: "recognition",
              note: "Selects the matching stance card; evidences criterion 1 (stance) only — the follow-up explanation of how she answers the argument is not elicited at this level.",
            },
          },
        },
      },
    },
    {
      id: "ela-68-summ-02",
      title: "Your objective summary",
      skillId: "ccss-ela.6.RI.2",
      type: "voice",
      phase: "summative",
      prompt:
        "Final evidence, part 2. In three or four sentences, give an objective summary of Amara's whole article: her claim, her main reasons, and how she answers the other side. Use your own words and keep your own opinion out. Then name the ONE piece of evidence you think is her strongest and say why.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "central-content",
            description: "Summary captures the claim, both main reasons, and the answer to the parking concern",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Retells scattered details or names only the topic (the lot)." },
              { score: 2, label: "Developing", descriptor: "States the claim and one reason, or omits how she answers the other side." },
              { score: 3, label: "Secure", descriptor: "States the claim, the food and cooling reasons, and the drop-off-lane answer to the parking concern." },
            ],
          },
          {
            id: "objectivity",
            description: "Summary stays neutral and in the learner's own words",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Inserts the learner's opinion or copies the article's sentences." },
              { score: 2, label: "Developing", descriptor: "Mostly neutral, with one evaluative word or a copied phrase." },
              { score: 3, label: "Secure", descriptor: "Entirely neutral and paraphrased; no 'I think' or praise." },
            ],
          },
          {
            id: "strongest-evidence",
            description: "Selects strong evidence and justifies the choice",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names no evidence, or names an unsupported or off-topic statement (the ribbon, 'everyone loves gardens')." },
              { score: 2, label: "Developing", descriptor: "Names real evidence (the 900 pounds, the heat map, or the traffic study) without saying why it is strong." },
              { score: 3, label: "Secure", descriptor: "Names real evidence and explains how directly it proves the reason it supports." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          SUPPORTED: {
            prompt:
              "Use this frame, one sentence at a time: 'Amara Osei argues that ___. She supports this by saying ___ and ___. She answers people who want parking by ___. Her strongest evidence is ___ because ___.'",
            responseMode: "verbal",
            supports: ["four-slot spoken summary frame", "article paragraphs available one at a time"],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Fills a supplied summary frame; evidences selecting and paraphrasing the main ideas, not organizing a summary independently.",
            },
          },
          LOW_VERBAL: {
            prompt:
              "Fill each blank with one or two words. Amara wants a ___. Reason one: ___. Reason two: ___. Her strongest proof: ___.",
            responseMode: "single_word",
            supports: ["blanks shown one at a time", "article highlights available on request"],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Word-level cloze answers evidence recall of the claim, reasons and an evidence choice; they do not evidence an objective summary in the learner's own sentences or a justification (criterion 2 and the 'why' are not scored at this level).",
            },
          },
          NON_VERBAL: {
            prompt:
              "Build the summary on a four-slot board: claim, reason, reason, answer to the other side. Each slot offers three cards; drag in the card that reports Amara's idea fairly. Then tap the evidence card you think is strongest.",
            responseMode: "selection",
            supports: ["four-slot summary board with three cards per slot", "cards read aloud on touch"],
            evidenceClaim: {
              demand: "recognition",
              note: "Selecting supplied summary cards evidences recognizing the central content and neutral wording, not composing a summary; the 'why' for strongest evidence is not elicited.",
            },
          },
        },
      },
    },
    {
      id: "ela-68-summ-03",
      title: "Map and judge the argument",
      skillId: "ccss-ela.8.RI.8",
      type: "draw",
      phase: "summative",
      prompt:
        "Final evidence, part 3. Sketch your own complete claim map of Amara's article. Put her claim at the top, a box for each reason, and the evidence under each one. Then mark two problems: draw an X on the detail that is beside the point and a ? on the reason that has no backing. Finish with a one-line verdict under the map: overall, how well is her argument supported?",
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "structure",
            description: "Lays out claim, reasons, and matching evidence accurately",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Map is missing the claim or mixes reasons and evidence." },
              { score: 2, label: "Developing", descriptor: "Claim and reasons are correct, but some evidence is missing or under the wrong reason." },
              { score: 3, label: "Secure", descriptor: "Claim, the reasons, and each reason's evidence (900 pounds; heat map) are all placed correctly." },
            ],
          },
          {
            id: "flags",
            description: "Flags the irrelevant detail and the unsupported reason",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Flags neither problem, or flags sound evidence." },
              { score: 2, label: "Developing", descriptor: "Correctly flags one: the science-fair ribbon (X) or 'everyone loves gardens' (?)." },
              { score: 3, label: "Secure", descriptor: "Correctly flags both the ribbon as beside the point and 'everyone loves gardens' as unbacked." },
            ],
          },
          {
            id: "verdict",
            description: "Gives a reasoned overall judgment of the argument's support",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No verdict, or a verdict about gardens rather than the argument." },
              { score: 2, label: "Developing", descriptor: "Gives a verdict without connecting it to the strong and weak parts." },
              { score: 3, label: "Secure", descriptor: "Weighs the strong evidence against the flagged weaknesses in the verdict." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Build the claim map by dragging cards onto a blank board: the claim on top, the reasons in the middle, the evidence below each reason. Then drag the X stamp onto the card that is beside the point and the ? stamp onto the reason with no backing.",
            responseMode: "manipulation",
            supports: ["blank claim-map board with snap zones", "claim, reason and evidence cards read aloud on touch"],
            evidenceClaim: {
              demand: "reconstruction",
              note: "The argument parts are supplied as cards: evidences arranging and flagging them (criteria 1-2), not generating the map; the verdict (criterion 3) is not elicited.",
            },
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: bring back the unit's real objects — the bell pepper (the food reason), a folded paper fan (the cooling reason), and the fair ribbon rosette (the off-topic detail) — and a large mat labeled GARDEN. Place the pepper and the fan on the mat, naming each reason as you go. Offer the ribbon and wait. Observe whether the learner adds it to the mat or sets it apart, and photograph the final arrangement as the portfolio sample.",
            responseMode: "manipulation",
            supports: ["GARDEN mat with the unit's object kit", "photographed arrangement as the work sample"],
            evidenceClaim: {
              demand: "recognition",
              note: "Separating the odd object from a modeled group evidences category recognition with familiar unit objects; it does not evidence mapping or evaluating a written argument, and the rubric is not applied at this level.",
            },
          },
        },
      },
    },
  ],
};

export const ela68Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-07T00:00:00Z",
  standards: [
    "ccss-ela.6.RI.2",
    "ccss-ela.6.RI.8",
    "ccss-ela.6.RL.6",
    "ccss-ela.7.L.4a",
    "ccss-ela.7.RI.4",
    "ccss-ela.8.RI.6",
    "ccss-ela.8.RI.1",
    "ccss-ela.8.RI.8",
  ],
  releaseNotes:
    "Version 1.0.0: first grades 6-8 pack for sage (K12-4 Wave 4), reading/ELA strand. AI-authored; this sealed attestation is self-asserted — the curriculum owner's approval of the pack PR is the review of record. A 24-activity close-reading unit built on an original text set about the empty Fenwick Street lot (a student opinion piece, a survey chart, the short story 'First Harvest', a rival petition flyer, and a councilmember's reply) that teaches central idea and objective summary, tracing claims and their backing, narrator point of view, paragraph-wide context clues, word choice and tone, answering the other side, choosing the strongest evidence, and flagging irrelevant evidence, with five-level adaptations and declared evidence claims on every narrowed variant.",
});
