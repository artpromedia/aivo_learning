/**
 * ELA (Reading), grades 6-8 — Fall 2026.
 *
 * Complete authored close-reading sequence for the sage tutor, anchored on
 * `k12w1-reading-k-8` (grade 6-8 skills). The unit carries one civic
 * question through every phase — "What should happen to the empty lot on
 * Fenwick Street?" — using a small ORIGINAL text set written for this
 * pack: eighth-grader Amara Osei's school-paper opinion piece "Grow
 * Something Better on Fenwick Street" (printed in full on two article
 * pages), the Harbor View Middle School student survey chart, a Herald
 * news brief on the council meeting and its quick neighbor poll, the short
 * story "First Harvest" (narrated by seventh-grader Mateo, set on the same
 * lot), Councilmember Dana Ruiz's reply letter, and seventh-grader Jonah
 * Whitfield's rival skate-area flyer. The transfer items leave Fenwick
 * Street entirely (a student-council statement on a school phone rule;
 * a message from the learner's own week).
 *
 * Skills, in arc order:
 *   1. central idea + objective summary          (ccss-ela.6.RI.2, grade 6)
 *   2. tracing claims and what backs them         (ccss-ela.6.RI.8, grade 6)
 *   3. how an author builds a narrator's voice    (ccss-ela.6.RL.6, grade 6)
 *   4. paragraph-wide context clues               (ccss-ela.7.L.4a, grade 7)
 *   5. weighing the strongest evidence            (ccss-ela.8.RI.1, grade 8)
 *   6. word choice and tone in a fact text        (ccss-ela.7.RI.4, grade 7)
 *   7. how an author answers the other side       (ccss-ela.8.RI.6, grade 8)
 *   8. flagging evidence that is beside the point (ccss-ela.8.RI.8, grade 8)
 *   9. citing evidence: source + what it shows    (ccss-ela.6.RI.1, grade 6)
 * Evidence is treated by KIND, not just presence: direct proof, a
 * comparison case (another school's garden), proof of the problem only
 * (the heat map), partial backing (a 46% survey share), or none.
 *
 * Levels: STANDARD learners read and analyze the full texts; SUPPORTED
 * learners get chunked paragraphs, modeled think-alouds, two-choice sets
 * and sentence frames; LOW_VERBAL learners answer with a tap on cards tied
 * to the item's real choices (or one word on spoken items); NON_VERBAL
 * learners answer every item by tapping, dragging or AAC; and PRE_SYMBOLIC
 * learners work through supervised, choke-safe, age-respectful real-object
 * routines (a whole bell pepper for "food", a pin-free ribbon rosette for
 * the off-topic detail, rigid textured sticks for survey bars) where the
 * evidence is an observed choice. Because language is the construct in
 * ELA, every LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC variant of an assessed
 * item, and every narrowed spoken task, declares the narrower evidenceClaim
 * it can actually support.
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor and read by the prompts that use it.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const ARTICLE_P1_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 480 230'><rect x='2' y='2' width='476' height='226' rx='6' fill='#fbfaf6' stroke='#556' stroke-width='2'/><g font-family='sans-serif'><text x='14' y='19' font-size='9' font-weight='bold' fill='#334'>Harbor View Herald · “Grow Something Better on Fenwick Street” · page 1</text><text x='14' y='31' font-size='9' fill='#667'>by Amara Osei, Grade 8</text><g font-size='9.5' fill='#222'><text x='14' y='52' font-weight='bold'>¶1</text><text x='34' y='52'>For six years, the lot at the corner of Fenwick Street and Ninth Avenue has</text><text x='34' y='65'>been an eyesore. Ever since the old auto-repair garage was torn down, the lot</text><text x='34' y='78'>has sat dormant. Weeds push through the cracked pavement. No one has built,</text><text x='34' y='91'>planted, or held an event there, and a chain-link fence keeps everyone out.</text><text x='34' y='104'>Next month the city council will vote on the lot’s future. The council should</text><text x='34' y='117'>turn it into a community garden run by students and neighbors.</text><text x='14' y='140' font-weight='bold'>¶2</text><text x='34' y='140' font-weight='bold'>S1</text><text x='54' y='140'>A garden would help feed our neighborhood.</text><text x='34' y='156' font-weight='bold'>S2</text><text x='54' y='156'>The nearest full grocery store is 1.8 miles away, and many families here</text><text x='54' y='169'>do not have a car.</text><text x='34' y='185' font-weight='bold'>S3</text><text x='54' y='185'>Last year, the student garden at Lincoln Park Middle School grew 900 pounds</text><text x='54' y='198'>of vegetables and donated most of them to a local food pantry.</text><text x='34' y='214' font-weight='bold'>S4</text><text x='54' y='214'>Lincoln Park’s garden club also won a ribbon at the regional science fair.</text></g></g></svg>`;

const ARTICLE_P2_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 480 228'><rect x='2' y='2' width='476' height='224' rx='6' fill='#fbfaf6' stroke='#556' stroke-width='2'/><g font-family='sans-serif'><text x='14' y='19' font-size='9' font-weight='bold' fill='#334'>Harbor View Herald · “Grow Something Better on Fenwick Street” · page 2</text><g font-size='9' fill='#222'><text x='14' y='40' font-weight='bold'>¶3</text><text x='34' y='40'>A garden could also cool the block. A 2024 city heat map showed that the paved</text><text x='34' y='52'>lot is one of the hottest spots in our neighborhood on summer afternoons. Asphalt</text><text x='34' y='64'>soaks up sunlight all day and gives the heat back long after sunset. Shade trees</text><text x='34' y='76'>and plants could mitigate that problem. They would not make summer disappear,</text><text x='34' y='88'>but the corner would no longer be the hottest stop on the walk home.</text><text x='14' y='110' font-weight='bold'>¶4</text><text x='34' y='110'>Some people argue that the city needs more parking near the school, and it is</text><text x='34' y='122'>true that pickup traffic jams Fenwick Street every afternoon. But the traffic study</text><text x='34' y='134'>the council paid for found that the jam comes mostly from cars waiting in a single</text><text x='34' y='146'>lane, not from a lack of parking spaces. A new drop-off lane would fix the jam</text><text x='34' y='158'>without paving over the lot.</text><text x='14' y='180' font-weight='bold'>¶5</text><text x='34' y='180'>In our school survey, more students chose the garden than any other option.</text><text x='34' y='192'>Everyone loves gardens, and this one would make Harbor View the best</text><text x='34' y='204'>neighborhood in the city. Let’s grow something better on Fenwick Street.</text></g></g></svg>`;

const SURVEY_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 420 165'><rect x='0' y='0' width='420' height='165' fill='#fff'/><g font-family='sans-serif'><text x='210' y='18' font-size='11' font-weight='bold' text-anchor='middle' fill='#223'>Student survey: What should the Fenwick lot become?</text><text x='210' y='32' font-size='9' text-anchor='middle' fill='#556'>Harbor View Middle School · 300 students responded</text><g font-size='10' fill='#222'><text x='10' y='59'>Community garden</text><text x='10' y='89'>Skate area</text><text x='10' y='119'>Parking</text><text x='10' y='149'>No opinion</text></g><rect x='120' y='46' width='230' height='18' fill='#4c9a5b'/><rect x='120' y='76' width='140' height='18' fill='#4a7fc1'/><rect x='120' y='106' width='90' height='18' fill='#8a8f99'/><rect x='120' y='136' width='40' height='18' fill='#c9ccd2'/><line x1='120' y1='42' x2='120' y2='158' stroke='#333' stroke-width='1.5'/><g font-size='10' fill='#222'><text x='356' y='59'>46% (138)</text><text x='266' y='89'>28% (84)</text><text x='216' y='119'>18% (54)</text><text x='166' y='149'>8% (24)</text></g></g></svg>`;

const CLAIM_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 460 200'><g font-family='sans-serif' text-anchor='middle'><rect x='30' y='6' width='400' height='32' rx='5' fill='#2f4f7f'/><text x='230' y='26' font-size='10' font-weight='bold' fill='#fff'>CLAIM: The Fenwick lot should become a community garden.</text><g stroke='#555' stroke-width='1.5'><line x1='230' y1='38' x2='80' y2='60'/><line x1='230' y1='38' x2='230' y2='60'/><line x1='230' y1='38' x2='380' y2='60'/><line x1='80' y1='106' x2='80' y2='126'/><line x1='230' y1='106' x2='230' y2='126'/><line x1='380' y1='106' x2='380' y2='126'/></g><g fill='#eef3fa' stroke='#2f4f7f'><rect x='10' y='60' width='140' height='46' rx='4'/><rect x='160' y='60' width='140' height='46' rx='4'/><rect x='310' y='60' width='140' height='46' rx='4'/></g><g font-size='9' fill='#223'><text x='80' y='74' font-weight='bold'>Reason 1</text><text x='80' y='87'>It would help feed</text><text x='80' y='99'>the neighborhood.</text><text x='230' y='74' font-weight='bold'>Reason 2</text><text x='230' y='87'>It could cool</text><text x='230' y='99'>the block.</text><text x='380' y='74' font-weight='bold'>Reason 3</text><text x='380' y='87'>Everyone loves</text><text x='380' y='99'>gardens.</text></g><g fill='#fffbe9' stroke='#a08a3c'><rect x='10' y='126' width='140' height='66' rx='4'/><rect x='160' y='126' width='140' height='66' rx='4'/><rect x='310' y='126' width='140' height='66' rx='4'/></g><g font-size='9' fill='#223'><text x='80' y='140' font-weight='bold'>Evidence</text><text x='80' y='154'>Lincoln Park garden grew</text><text x='80' y='166'>900 lb of vegetables,</text><text x='80' y='178'>most donated to a pantry</text><text x='230' y='140' font-weight='bold'>Evidence</text><text x='380' y='140' font-weight='bold'>Evidence</text></g><g font-size='24' fill='#a08a3c'><text x='230' y='178'>?</text><text x='380' y='178'>?</text></g></g></svg>`;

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
        "Learners read the full Fenwick Street text set — Amara Osei's two-page opinion piece, the student survey chart, a council-meeting news brief, the 'First Harvest' story excerpt, a councilmember's reply and a rival petition flyer — with the relevant article page, chart or story card on screen beside each item, and respond by selecting, tapping text, sorting, matching, speaking an analysis, and sketching claim maps and charts.",
      supports: ["read-aloud of every passage on request", "article page, chart or story card kept on screen beside each item"],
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
        "Choice items are re-posed as short lines with two tappable cards drawn from the item's real answer choices; spoken items accept one or two key words. Full spoken explanations are never required, and every variant declares the narrower evidence it gathers.",
      supports: ["one-line prompts with the key sentence highlighted", "two-card choice sets tied to the real answer key"],
      responseModes: ["selection", "pointing", "single_word"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable without speech: sentence cards are tapped, summary and claim-map cards are dragged into place, stance and response cards are selected slot by slot, and passages are read aloud by the app on touch.",
      supports: ["tap-to-hear sentence and evidence cards", "drag-and-drop summary trays, claim-map board and slot boards"],
      responseModes: ["selection", "pointing", "manipulation", "aac_symbol"],
    },
    PRE_SYMBOLIC: {
      description:
        "A facilitator turns the unit's ideas into supervised, choke-safe, age-respectful real-object routines — a whole bell pepper for 'food for the neighborhood', a pin-free ribbon rosette for the off-topic detail, rigid textured sticks for the survey bars, a large sandpaper square and a smooth stone for harsh versus warm word choices. Nothing is eaten or mouthed, every communication bid is honored, and evidence is the learner's observed reach, touch, gaze or placement; each variant states that it evidences recognition or engagement, not text analysis.",
      supports: ["Fenwick real-object kit (bell pepper, pin-free rosette, flattened empty seed packets, paper cups, rigid textured sticks)", "facilitator script with a side-swap check for choice bias"],
      responseModes: ["manipulation", "gesture", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-article-p1",
      kind: "inline_svg",
      src: ARTICLE_P1_SVG,
      alt: "Page 1 of Amara Osei's Harbor View Herald article 'Grow Something Better on Fenwick Street'. Paragraph 1: For six years, the lot at the corner of Fenwick Street and Ninth Avenue has been an eyesore. Ever since the old auto-repair garage was torn down, the lot has sat dormant. Weeds push through the cracked pavement. No one has built, planted, or held an event there, and a chain-link fence keeps everyone out. Next month the city council will vote on the lot's future. The council should turn it into a community garden run by students and neighbors. Paragraph 2, four numbered sentences: S1 A garden would help feed our neighborhood. S2 The nearest full grocery store is 1.8 miles away, and many families here do not have a car. S3 Last year, the student garden at Lincoln Park Middle School grew 900 pounds of vegetables and donated most of them to a local food pantry. S4 Lincoln Park's garden club also won a ribbon at the regional science fair.",
    },
    {
      id: "img-article-p2",
      kind: "inline_svg",
      src: ARTICLE_P2_SVG,
      alt: "Page 2 of Amara Osei's article. Paragraph 3: A garden could also cool the block. A 2024 city heat map showed that the paved lot is one of the hottest spots in our neighborhood on summer afternoons. Asphalt soaks up sunlight all day and gives the heat back long after sunset. Shade trees and plants could mitigate that problem. They would not make summer disappear, but the corner would no longer be the hottest stop on the walk home. Paragraph 4: Some people argue that the city needs more parking near the school, and it is true that pickup traffic jams Fenwick Street every afternoon. But the traffic study the council paid for found that the jam comes mostly from cars waiting in a single lane, not from a lack of parking spaces. A new drop-off lane would fix the jam without paving over the lot. Paragraph 5: In our school survey, more students chose the garden than any other option. Everyone loves gardens, and this one would make Harbor View the best neighborhood in the city. Let's grow something better on Fenwick Street.",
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
      alt: "A claim map of Amara's argument. Top box: CLAIM, the Fenwick lot should become a community garden. Three reason boxes below: Reason 1, it would help feed the neighborhood; Reason 2, it could cool the block; Reason 3, everyone loves gardens. Under Reason 1 the evidence box reads: Lincoln Park garden grew 900 pounds of vegetables, most donated to a pantry. The evidence boxes under Reasons 2 and 3 show only a question mark.",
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
      alt: "An excerpt from the short story First Harvest, narrated by seventh-grader Mateo: he joined Garden Club only for a service-hours signature, stood at the fence with his hands in his hoodie while others knelt in the dirt 'like it was the most interesting thing on Earth', called the lot 'just weeds and broken glass', but by October was checking the tomato cages before school 'only because nobody else tied them right, I told myself', and when the first tomato split open in his hand he 'stood there longer than I needed to.'",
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
        "This unit follows one neighborhood question: what should happen to the empty lot on Fenwick Street? The city council votes next month, and eighth-grader Amara Osei has written an opinion piece for her school paper, the Harbor View Herald. Read the whole article first — paragraphs 1 and 2 are on page 1, paragraphs 3 to 5 on page 2. Then close readers look for the CENTRAL IDEA: the main point a passage is built to make, plus the details that carry it. In paragraph 2, sentence 1 states the point — a garden would help feed the neighborhood — and sentence 2 carries it: the nearest store is far away and many families have no car. Keep reading with one question: does each sentence push THIS point forward? Later you will give an OBJECTIVE summary — the writer's ideas in your own words, with your own opinion left out. No 'I agree,' no 'great idea.'",
      difficulty: "intro",
      assetRefs: ["img-article-p1", "img-article-p2"],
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
              "Facilitator: place a printed photo of a fenced, empty city lot on the table and set a whole bell pepper beside it (a supervised prop — large enough to be choke-safe and not for eating). Say 'This lot could grow food for the neighborhood' as you move the pepper onto the photo. Read sentence 1 aloud twice while the learner holds or touches the pepper. Observe whether the learner looks at, touches, or keeps contact with the pepper-on-lot pairing as the big idea is repeated.",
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
      title: "What does the evidence actually prove?",
      skillId: "ccss-ela.6.RI.8",
      type: "narration",
      phase: "instruction",
      prompt:
        "An argument has a skeleton. The CLAIM is what the writer wants you to believe or do. A REASON says why. EVIDENCE — facts, numbers, studies, examples — backs the reason. But evidence comes in different strengths, so ask what each piece actually PROVES. Try a made-up example: a flyer says the town pool should open in May. 'Last May had nine days above 85 degrees' proves the PROBLEM — it gets hot — but not that opening early would work. 'The Westside pool opened in May last year and 2,000 people swam there' is a COMPARISON CASE — the plan worked somewhere similar, which is good but not a guarantee here. 'Only some voters picked May in a poll' is PARTIAL backing for 'everyone wants it.' And 'Everybody wants this!' alone is a confident sentence with NO backing. Now look at the claim map of Amara's article: Reason 1 is filled in with her evidence, and the other evidence boxes are question marks. Your job: trace every reason down and decide what kind of backing it really gets. When you cite evidence, name the source AND say exactly what it shows.",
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
      assetRefs: ["img-article-p1"],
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
              "Facilitator: hold up two real items side by side — a whole bell pepper (stands for 'a garden that feeds people') and a pin-free fair ribbon rosette (stands for 'a ribbon the club won'). Read sentence 1 aloud, then ask, 'Which one is the big idea?' Wait ten seconds. Observe which item the learner looks at, touches, or reaches for; then swap the items' sides and ask once more to check the choice is not a side preference. Both items stay supervised and are put away after the routine.",
            responseMode: "eye_gaze",
            supports: ["two-object choice with side-swap check", "ten-second wait time"],
            evidenceClaim: {
              demand: "recognition",
              note: "Choosing the object paired with the read-aloud central idea evidences recognition of a modeled pairing, not identification of a central idea in text.",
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
        "Paragraph 1 says the lot 'has sat dormant' — and then that sentence ends. The meaning is built by the sentences AROUND it, so read the whole paragraph's drift on page 1. Together, tap EVERY phrase from paragraph 1 that helps pin down what 'dormant' means.",
      difficulty: "core",
      assetRefs: ["img-article-p1"],
      choices: [
        { id: "nothing-used", label: "No one has built, planted, or held an event there", correct: true },
        { id: "fence", label: "a chain-link fence keeps everyone out", correct: true },
        { id: "corner", label: "at the corner of Fenwick Street and Ninth Avenue", correct: false },
        { id: "vote", label: "the city council will vote on the lot's future", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "'Dormant' — which phrase is a clue to its meaning? Tap one card: 'No one has built, planted, or held an event there' or 'at the corner of Fenwick Street and Ninth Avenue.'",
            responseMode: "selection",
            supports: ["two cards drawn from the item's real choices", "paragraph 1 read aloud on request"],
            evidenceClaim: {
              demand: "recognition",
              note: "Picks one clue from two supplied phrases; evidences recognizing a cross-sentence clue, not gathering every clue or stating the word's meaning.",
            },
          },
        },
      },
    },
    {
      id: "ela-68-guided-03",
      title: "Weigh two pieces of evidence",
      skillId: "ccss-ela.8.RI.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's weigh two pieces of evidence together. In her first draft, Amara backed 'A garden could also cool the block' with: 'My friends say the corner feels like an oven.' Her final draft, paragraph 3 on page 2, uses the 2024 city heat map instead. Think it through with me: which is the STRONGER evidence that the lot is unusually hot — and for the right reason?",
      difficulty: "core",
      assetRefs: ["img-article-p2"],
      choices: [
        {
          id: "measured",
          label: "The heat map, because it measured temperatures across the neighborhood and shows this lot is one of the hottest spots, not just how it feels to a few people.",
          correct: true,
        },
        { id: "vivid", label: "The friends' quote, because vivid words like 'oven' make evidence stronger.", correct: false },
        { id: "equal", label: "They are equally strong, because both are about heat.", correct: false },
        { id: "year", label: "The heat map, because anything with a year in it is automatically true.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          SUPPORTED: {
            prompt:
              "Ask one question of each source: was it MEASURED, or is it how a few people feel? Then choose from two: 'the heat map — it measured temperatures across the neighborhood' or 'the friends' quote — vivid words like oven make it stronger.'",
            responseMode: "selection",
            supports: ["measured-or-feeling test modeled first", "choice set reduced to two"],
          },
          LOW_VERBAL: {
            prompt:
              "Which proves better that the lot is hot? Tap one card: 'the heat map — it measured temperatures' or 'the friends' quote — vivid words make it stronger.'",
            responseMode: "selection",
            supports: ["two cards drawn from the item's real choices", "heat-map sentence highlighted on page 2"],
            evidenceClaim: {
              demand: "recognition",
              note: "Selects the stronger source from two supplied reasons; evidences recognizing measured over anecdotal evidence, not explaining the comparison.",
            },
          },
        },
      },
    },
    {
      id: "ela-68-guided-04",
      title: "What kind of backing?",
      skillId: "ccss-ela.6.RI.8",
      type: "match",
      phase: "guided_practice",
      prompt:
        "Let's fill in the claim map together, using the kinds of backing from the pool example. Match each statement from Amara's article to the backing it actually gets. Read closely: some statements are only partly backed, and one gets nothing at all. The survey chart shows the numbers behind paragraph 5.",
      difficulty: "core",
      assetRefs: ["img-claim-map", "img-article-p2", "img-survey-chart"],
      choices: [
        {
          id: "feed",
          label: "A garden would help feed our neighborhood.",
          value: "A comparison case: a different school's garden grew and donated 900 pounds of vegetables",
        },
        {
          id: "cool",
          label: "A garden could also cool the block.",
          value: "Proof of the problem only: a heat map shows the lot is one of the hottest spots",
        },
        {
          id: "lane",
          label: "A new drop-off lane would fix the pickup jam.",
          value: "A study of the cause: the council's traffic study found cars waiting in a single lane",
        },
        {
          id: "loves",
          label: "Everyone loves gardens.",
          value: "Partial backing: a survey where 46% chose the garden, which is not everyone",
        },
        {
          id: "best",
          label: "This garden would make Harbor View the best neighborhood in the city.",
          value: "No evidence given",
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag each statement card onto the backing card it actually gets: comparison case, problem only, study of the cause, partial backing, or no evidence given.",
            responseMode: "manipulation",
            supports: ["cards read aloud when picked up", "snap-to-target assistance"],
            evidenceClaim: {
              demand: "recognition",
              note: "Pairs supplied statement and backing cards; evidences classifying the kind of support, not explaining why each kind is stronger or weaker.",
            },
          },
        },
      },
    },
    {
      id: "ela-68-guided-05",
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
            prompt:
              "Amara calls the lot an 'eyesore.' What does that word do? Tap one card: 'makes the lot sound ugly, pushing readers to fix it' or 'keeps her tone neutral.'",
            responseMode: "selection",
            supports: ["two cards drawn from the item's real choices", "word dial colors shown beside the prompt"],
            evidenceClaim: {
              demand: "recognition",
              note: "Selects the connotation effect from two supplied options; evidences recognizing a negative word choice, not analyzing how it serves the argument.",
            },
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer two textures as 'word feelings' — a large square of coarse sandpaper glued to card (harsh) and a smooth palm-sized polished stone (pleasant), both too big to mouth and kept supervised. Say 'eyesore' in a flat, disapproving voice while the learner explores the sandpaper; say 'open space' warmly over the stone. Then say 'eyesore' once more and wait. Observe which texture the learner reaches for, touches, or looks at; repeat once with the textures' sides swapped. If the learner pulls away from a texture, remove it and honor that.",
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
      id: "ela-68-guided-06",
      title: "Why bring up the other side?",
      skillId: "ccss-ela.8.RI.6",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Paragraph 4 on page 2 begins: 'Some people argue that the city needs more parking near the school, and it is true that pickup traffic jams Fenwick Street every afternoon.' That is the OTHER side's view — inside Amara's own article, and she even admits part of it is true. Let's reason it out: why would a writer bring up the opposing view on purpose?",
      difficulty: "core",
      assetRefs: ["img-article-p2"],
      choices: [
        {
          id: "answer-it",
          label: "To show she has taken the parking concern seriously, so she can answer it and make her case harder to dismiss.",
          correct: true,
        },
        { id: "split", label: "To show both sides are equally right, so the council should split the lot in half.", correct: false },
        { id: "filler", label: "To fill space; the paragraph does not affect her argument.", correct: false },
        { id: "study-wrong", label: "To prove that the council's traffic study was wrong.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
        variants: {
          SUPPORTED: {
            prompt:
              "Read paragraph 4 in two chunks. Chunk 1, the 'Some people argue…' sentence, states the other side. Chunk 2, the sentences starting with 'But,' is Amara's reply. Now choose: she includes chunk 1 so she can answer it — or so the council will split the lot in half?",
            responseMode: "selection",
            supports: ["paragraph split into two labeled chunks", "choice set reduced to two"],
          },
        },
      },
    },
    {
      id: "ela-68-guided-07",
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
            evidenceClaim: {
              demand: "recognition",
              note: "Selects the narrator's attitude from two cards; evidences recognizing sarcasm, not explaining how the comparison builds point of view.",
            },
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "ela-68-indep-01",
      title: "Which proof should lead?",
      skillId: "ccss-ela.8.RI.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "On your own. Amara claims a garden would help feed the neighborhood, and paragraph 2 offers two relevant sentences: S2 (the nearest full grocery store is 1.8 miles away, and many families have no car) and S3 (Lincoln Park's garden grew 900 pounds of vegetables and donated most of them). Which should she lead with as her strongest evidence, and for what reason?",
      difficulty: "stretch",
      assetRefs: ["img-article-p1"],
      choices: [
        {
          id: "s3-reason",
          label: "S3, because it shows a similar student garden actually producing food that reached families; S2 shows only that the neighborhood has a need.",
          correct: true,
        },
        { id: "s2-overclaim", label: "S2, because it proves a garden on the lot would feed every family without a car.", correct: false },
        { id: "s3-same-school", label: "S3, because Lincoln Park is Harbor View's own garden, so the result is guaranteed to repeat.", correct: false },
        { id: "equal", label: "Neither is stronger; any true sentence placed near a claim counts equally as evidence.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          SUPPORTED: {
            prompt:
              "Ask of each sentence: does it show a garden feeding people, or only that people need food? Then choose from three: 'S3 — a similar garden really fed families; S2 shows only the need', 'S2 — it proves the garden would feed every family', or 'S3 — Lincoln Park is Harbor View's own garden.'",
            responseMode: "selection",
            supports: ["test question modeled before choosing", "choice set reduced to three"],
          },
          LOW_VERBAL: {
            prompt:
              "Strongest proof that a garden can feed people? Tap one card: 'S3 — a similar garden really fed families' or 'S2 — it proves the garden would feed every family.'",
            responseMode: "selection",
            supports: ["two cards drawn from the item's real choices", "S2 and S3 highlighted on page 1"],
            evidenceClaim: {
              demand: "recognition",
              note: "Selects the stronger evidence from two supplied justifications; evidences recognizing direct versus need-only evidence, not weighing all four options.",
            },
          },
          NON_VERBAL: {
            prompt:
              "Three cards sit under the claim 'A garden would help feed our neighborhood': 'S3 — a similar garden really fed families', 'S2 — proves the garden would feed every family', 'S3 — Lincoln Park is Harbor View's own garden.' Tap the card with the right evidence AND the right reason.",
            responseMode: "selection",
            supports: ["cards read aloud on touch", "S2 and S3 highlighted on page 1"],
            evidenceClaim: {
              demand: "recognition",
              note: "Selects a supplied evidence-and-reason card; evidences recognizing the stronger evidence, not producing the justification.",
            },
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
            evidenceClaim: {
              demand: "recognition",
              note: "Selects the label that fits a given count; evidences recognizing plurality versus majority, not explaining it.",
            },
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: make the chart touchable with four rigid wooden paint-stirrer sticks cut to the chart's lengths (garden longest, no-opinion shortest), each wrapped in a different texture tape and screwed or firmly glued to a board so nothing comes loose. Guide the learner's hand slowly along each stick while naming it. Ask, 'Which got the most votes?' and pause ten seconds. Observe whether the learner touches, gazes at, or stays with the longest stick. Supervise throughout.",
            responseMode: "manipulation",
            supports: ["fixed tactile stick bar chart", "hand-under-hand exploration, then a wait"],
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
        "Paragraph 2's claim is sentence 1: a garden would help feed the neighborhood. Read sentences 2, 3, and 4 on your own and tap any sentence that is beside the point — maybe true, but not evidence for THIS claim.",
      difficulty: "stretch",
      assetRefs: ["img-article-p1"],
      choices: [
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
            evidenceClaim: {
              demand: "recognition",
              note: "Picture cues narrow the judgment; evidences recognizing the off-topic sentence, not judging relevance unaided.",
            },
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay a mat labeled FOOD on the table. Place a reusable cloth grocery bag (store far away) and a whole bell pepper (food grown) on it, naming each: 'This is about food.' Then offer the learner a pin-free fair ribbon rosette and ask, 'Does this belong with food?' Observe whether the learner places it on the mat, sets it apart, pushes it away, or looks to you; record the response without correcting it the first time. All items are supervised and put away afterward.",
            responseMode: "manipulation",
            supports: ["FOOD mat with two modeled placements", "pin-free ribbon rosette as the off-topic object"],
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
      title: "Sort an objective summary of the news brief",
      skillId: "ccss-ela.6.RI.2",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "On your own. The Herald ran this news brief after the council meeting: 'On Tuesday night, about 80 neighbors packed the city council meeting to talk about the Fenwick Street lot. Some people stood along the back wall. Garden supporters described the long walk to the nearest grocery store. Parents who drive described the afternoon pickup jam, and a parks official said skaters already use the Fenwick curb. The council made no decision and set a vote for December 9.' Build an objective summary of the brief: drag each sentence into SUMMARY if it fairly reports a main point, or LEAVE OUT if it adds an opinion or a minor detail.",
      difficulty: "core",
      evidenceClaim: {
        demand: "recognition",
        note: "The summary sentences are supplied: evidences recognizing which statements belong in an objective summary (central, neutral), not composing one. The summative spoken summary of Amara's article (ela-68-summ-02) elicits the learner's own.",
      },
      choices: [
        {
          id: "main",
          label: "Neighbors at a packed council meeting debated the Fenwick Street lot, raising food access, pickup traffic, and skating.",
          value: "summary",
        },
        { id: "outcome", label: "The council made no decision and scheduled a vote for December 9.", value: "summary" },
        { id: "opinion", label: "The garden supporters clearly had the best arguments.", value: "leave-out" },
        { id: "minor", label: "Some people had to stand along the back wall.", value: "leave-out" },
        { id: "aside", label: "Honestly, meetings like this are a waste of a Tuesday night.", value: "leave-out" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag each sentence card to the green SUMMARY tray or the gray LEAVE OUT tray. The news brief and every card read themselves aloud when you touch them.",
            responseMode: "manipulation",
            supports: ["two color-coded trays", "tap-to-hear brief and sentence cards"],
            evidenceClaim: {
              demand: "recognition",
              note: "Sorts supplied sentences; evidences recognizing summary-worthy content, not composing a summary.",
            },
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
            evidenceClaim: {
              demand: "recognition",
              note: "Selects between two supplied lines; evidences recognizing the revealing action, not explaining how it builds point of view.",
            },
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "ela-68-form-01",
      title: "Check: 'mitigate' across sentences",
      skillId: "ccss-ela.7.L.4a",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Quick check. In paragraph 3 on page 2, Amara writes that shade trees and plants 'could mitigate that problem.' That sentence alone won't settle the meaning — read the sentences before and after it. What does 'mitigate' mean here?",
      difficulty: "core",
      assetRefs: ["img-article-p2"],
      choices: [
        { id: "lessen", label: "To make less severe, without removing it completely", correct: true },
        { id: "eliminate", label: "To get rid of completely", correct: false },
        { id: "measure", label: "To measure carefully", correct: false },
        { id: "worsen", label: "To make worse", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Read the sentence after 'mitigate': 'They would not make summer disappear…' Then tap one card for 'mitigate': 'make less severe' or 'get rid of completely.'",
            responseMode: "selection",
            supports: ["two cards drawn from the item's real choices", "the following sentence highlighted"],
            evidenceClaim: {
              demand: "recognition",
              note: "Chooses between the two closest meanings with the deciding sentence highlighted; evidences using a cued cross-sentence clue, not finding it unaided.",
            },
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
        "Check your understanding of paragraph 4 on page 2. After admitting that pickup traffic really does jam Fenwick Street, HOW does Amara answer the people who want parking?",
      difficulty: "core",
      assetRefs: ["img-article-p2"],
      choices: [
        {
          id: "study-lane",
          label: "She uses the council's traffic study to show the jam comes from cars waiting in one lane, so a drop-off lane can fix it without paving the lot.",
          correct: true,
        },
        {
          id: "share-lot",
          label: "She agrees a small parking area is needed and proposes it share the lot with the garden.",
          correct: false,
        },
        {
          id: "deny",
          label: "She argues the jam isn't a real problem because pickup only lasts a few minutes.",
          correct: false,
        },
        {
          id: "walkers",
          label: "She uses the traffic study to show most families walk to school, so no one needs parking.",
          correct: false,
        },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Paragraph 4 is read aloud in two parts: the other side, then Amara's answer. Tap the card that matches her answer: 'traffic study shows one waiting lane, so build a drop-off lane' or 'agree to share the lot with a small parking area.'",
            responseMode: "selection",
            supports: ["paragraph read aloud in two marked parts", "two answer cards drawn from the real choices"],
            evidenceClaim: {
              demand: "recognition",
              note: "Selects the author's rebuttal from two plausible supplied options; evidences recognizing how she answers the other side, not explaining it.",
            },
          },
        },
      },
    },
    {
      id: "ela-68-form-03",
      title: "Check: cite the source and what it shows",
      skillId: "ccss-ela.6.RI.1",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Amara claims a garden could also cool the block. Using paragraph 3 on page 2, cite her evidence out loud in two parts: name the SOURCE she uses, and say what it SHOWED about the lot.",
      expectedAnswer:
        "heat map hottest|heat map hot|heat map hotter|heat map warmest|heatmap hottest|heatmap hot",
      difficulty: "core",
      assetRefs: ["img-article-p2"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          SUPPORTED: {
            prompt:
              "Find the sentence in paragraph 3 that has a year in it. Read it again, then finish this frame out loud: 'Her source is a ___, and it showed that the lot ___.'",
            responseMode: "verbal",
            supports: ["the target sentence is located by a year clue", "spoken two-part citation frame"],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Completes a supplied citation frame after a location cue; evidences identifying the source and its finding, not independently framing a citation.",
            },
          },
          LOW_VERBAL: {
            prompt:
              "Paragraph 3 is highlighted. Say a few key words for each part: the source, then what it showed about the lot.",
            responseMode: "single_word",
            supports: ["paragraph 3 highlighted", "two short spoken parts accepted"],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Key words for source and finding after a strong location cue; evidences locating the evidence, not stating a citation in a full sentence.",
            },
          },
        },
      },
    },
    {
      id: "ela-68-form-04",
      title: "Check: 'most' with new numbers",
      skillId: "ccss-ela.6.RI.8",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check, with new numbers. At the end of Tuesday's council meeting, the 80 neighbors there each picked ONE option in a quick poll: community garden 34, drop-off lane 30, parking 16. The next day a garden supporter's flyer said: 'Most neighbors at the meeting chose the garden.' Is that claim supported?",
      difficulty: "core",
      choices: [
        {
          id: "largest-not-most",
          label: "No: 34 of 80 is the largest group but less than half (40), so the poll supports only 'more neighbors chose the garden than either other option.'",
          correct: true,
        },
        { id: "biggest-is-most", label: "Yes: 34 is the biggest number in the poll, so it counts as most.", correct: false },
        { id: "combine", label: "Yes: the garden and the drop-off lane add up to 64, and both are Amara's ideas.", correct: false },
        { id: "almost-none", label: "No: 34 is under half, so almost nobody at the meeting wanted the garden.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "34 of 80 neighbors chose the garden. Is that 'most'? Tap one card: 'No — the largest group, but less than half' or 'Yes — 34 is the biggest number, so it is most.'",
            responseMode: "selection",
            supports: ["two cards drawn from the item's real choices", "poll numbers shown as a three-bar picture"],
            evidenceClaim: {
              demand: "recognition",
              note: "Selects between plurality and majority readings of a given count; evidences recognition, not computing half or explaining the distinction.",
            },
          },
          NON_VERBAL: {
            prompt:
              "The poll is shown as 80 chairs: 34 green (garden), 30 blue (drop-off lane), 16 gray (parking). Tap the label that honestly fits the green chairs: 'MOST (more than half)' or 'LARGEST GROUP, BUT LESS THAN HALF.'",
            responseMode: "selection",
            supports: ["80-chair picture of the poll", "label cards read aloud on touch"],
            evidenceClaim: {
              demand: "recognition",
              note: "Selects the label that fits a pictured count; evidences recognizing plurality versus majority, not explaining it.",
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
        "In the block-meeting poll check, the most common slip was calling 34 out of 80 'most.' Let's use a picture instead of a rule. Picture the 80 neighbors in 80 chairs. 'Most' means MORE THAN HALF — more than 40 chairs. The garden filled 34. That is the biggest single group, but 46 chairs chose something else. The student survey chart tells the same story: the garden's 138 of 300 is the longest bar, yet 162 students chose something else. So 'more people chose the garden than any other option' is supported, and 'most people want a garden' is not. The other slip was adding the garden and the drop-off lane together — but each neighbor picked ONE option, so the garden's own count is 34. Whenever a claim sounds confident, set the number beside it and check the size of the word.",
      difficulty: "intro",
      assetRefs: ["img-survey-chart"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Watch the chairs fill: 34 glow green for the garden, and 46 glow gray for every other choice. Tap the color that fills MORE chairs.",
            responseMode: "pointing",
            supports: ["animated chair-fill picture of the poll", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: on the table, make two groups of real objects — 5 flattened, empty seed packets for 'garden' and 6 large paper cups for 'everything else' (nothing small enough to mouth; supervise throughout). Guide the learner's hands across each group as you name it. Slide the two groups apart and say, 'The garden is the biggest single choice, but everything else together is bigger.' Then ask, 'Which group is bigger?' and observe the learner's touch, reach, or gaze.",
            responseMode: "manipulation",
            supports: ["seed-packet and paper-cup quantity groups", "hand-under-hand exploration before the question"],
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
      title: "Reteach: the swap test across sentences",
      skillId: "ccss-ela.7.L.4a",
      type: "narration",
      phase: "reteach",
      prompt:
        "In the 'mitigate' check, two picks pulled readers off course. Some chose 'measure,' because paragraph 3 mentions a heat map and maps measure things — that fits the TOPIC, not the sentence. Others chose 'get rid of completely,' because they read only one sentence. Try the swap test: put a candidate meaning into the sentence, then keep reading. 'Shade trees and plants could get rid of that problem completely. They would not make summer disappear…' — the next sentence contradicts it. 'Shade trees and plants could make that problem less severe. They would not make summer disappear, but the corner would no longer be the hottest stop on the walk home' — the whole passage agrees. A meaning has to survive the swap test across the paragraph, not just inside one sentence.",
      difficulty: "intro",
      assetRefs: ["img-article-p2"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Swap test. Listen: 'Shade trees could get rid of the heat completely. They would not make summer disappear.' Do those two sentences agree? Say yes or no.",
            responseMode: "single_word",
            supports: ["candidate meaning shown in bold inside the sentence", "yes / no answer cards"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "ela-68-trans-01",
      title: "Word choice in a different debate",
      skillId: "ccss-ela.7.RI.4",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "A different issue entirely. A school district announced that, starting in January, students' phones will be locked in pouches from first bell to last bell. The student council posted this response: 'The district's phone crackdown treats every student like a suspect.' Picture where 'crackdown' and 'suspect' would sit on a word dial like the one from the Fenwick unit. What do those two word choices do to the statement's tone?",
      difficulty: "stretch",
      assetRefs: ["img-tone-dial"],
      choices: [
        {
          id: "harsh",
          label: "They frame the rule as harsh punishment and students as wrongly accused, a resentful tone that pushes readers to oppose it.",
          correct: true,
        },
        { id: "official", label: "'Crackdown' is the district's official, neutral name for the new rule.", correct: false },
        { id: "praise", label: "They praise the rule as fair and carefully planned.", correct: false },
        { id: "literal", label: "'Suspect' means students are literally under police investigation.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "'Phone crackdown… treats every student like a suspect.' What do those words do? Tap one card: 'make the rule sound harsh and students wrongly accused' or 'give the rule's neutral, official name.'",
            responseMode: "selection",
            supports: ["two cards drawn from the item's real choices", "loaded words highlighted"],
            evidenceClaim: {
              demand: "recognition",
              note: "Selects the tone effect from two supplied options in a new text; evidences recognizing negative connotation, not analyzing it.",
            },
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
        "Take the claim-checking habit beyond Fenwick Street. Think of a real message you saw this week — an ad, a team or club announcement, a post, a product review. Say (1) the claim it makes, (2) what kind of backing it gave — real evidence, partial backing, proof of the problem only, or just a confident sentence — and (3) one question you would ask to check it.",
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
            description: "Judges what kind of backing the claim had, with a specific reference",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no judgment, or treats a confident statement as proof." },
              { score: 2, label: "Developing", descriptor: "Says whether there was evidence but does not point to what it was or was missing." },
              { score: 3, label: "Secure", descriptor: "Names the evidence given (or what is missing) and says how fully it backs the claim." },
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
            prompt:
              "Think of an ad or post you saw this week. Say what it wants you to believe in a few words. Then say 'proof' or 'no proof.'",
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
      type: "voice",
      phase: "summative",
      prompt:
        "Final evidence, part 1 — a new text. Councilmember Dana Ruiz answered Amara in a letter to the Herald: 'Ms. Osei makes a strong case, and I agree the lot should not sit empty. But the lot held an auto-repair garage for forty years, and sites like that can leave oil and metals in the soil. Before anyone grows food there, the city must test the soil. On December 9, I will propose testing this winter; if the soil is safe, I will vote for the garden in the spring.' Answer in three parts, out loud: (1) What does Ruiz concede — what does she agree with? (2) What new point does she raise that Amara's article never addressed? (3) So what is her position on the garden?",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "concession",
            description: "Identifies what the author concedes to the other writer (part 1)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Says Ruiz agrees with nothing, or names something she does not say." },
              { score: 2, label: "Developing", descriptor: "Says Ruiz 'agrees partly' without naming what she agrees with." },
              { score: 3, label: "Secure", descriptor: "Names the concession: Amara makes a strong case and the lot should not sit empty." },
            ],
          },
          {
            id: "new-point",
            description: "Identifies the new evidence or concern the author raises (part 2)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names no new point, or repeats one of Amara's points." },
              { score: 2, label: "Developing", descriptor: "Mentions 'the soil' or 'testing' without saying why it matters." },
              { score: 3, label: "Secure", descriptor: "Explains that the old auto-repair garage may have left oil and metals in the soil, which matters before growing food." },
            ],
          },
          {
            id: "position",
            description: "States the author's overall position, including its condition (part 3)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Calls the position a flat yes or a flat no." },
              { score: 2, label: "Developing", descriptor: "Says Ruiz is open to the garden but leaves out the condition." },
              { score: 3, label: "Secure", descriptor: "States that Ruiz will support the garden only if a soil test shows it is safe." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          SUPPORTED: {
            prompt:
              "The letter is read aloud one sentence at a time. Then answer with this frame: 'Ruiz agrees that ___. Her new point is that ___. So her position is ___.'",
            responseMode: "verbal",
            supports: ["letter chunked sentence by sentence", "three-part spoken frame"],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Fills a supplied three-part frame; evidences identifying concession, new point and position with structure provided.",
            },
          },
          NON_VERBAL: {
            prompt:
              "The letter is read aloud. A three-slot board appears — CONCEDES, NEW POINT, POSITION — with three cards per slot. Concedes: 'the lot should not sit empty' / 'parking is the bigger need' / 'the traffic study was wrong.' New point: 'the old garage may have left oil and metals in the soil' / 'gardens cost too much to run' / 'students are too busy to garden.' Position: 'yes to the garden, if the soil test is safe' / 'yes, with no conditions' / 'no, make it parking.' Drag one card into each slot.",
            responseMode: "selection",
            supports: ["letter read aloud sentence by sentence", "three-slot board with three plausible cards each"],
            evidenceClaim: {
              demand: "recognition",
              note: "Selects supplied cards for each rubric part; evidences recognizing the concession, new point and conditional position, not explaining them.",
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
        "Final evidence, part 2. Using both pages of Amara's article, give an objective summary in three or four sentences: her claim, her main reasons, and how she answers the other side. Use your own words and keep your own opinion out. Then name the ONE piece of evidence you think is her strongest and say what it actually proves.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-article-p1", "img-article-p2"],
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
            description: "Selects real evidence and states accurately what it proves",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names no evidence, or names an unbacked or off-topic statement (the ribbon, 'everyone loves gardens')." },
              { score: 2, label: "Developing", descriptor: "Names real evidence (the 900 pounds, the heat map, or the traffic study) without saying what it proves." },
              { score: 3, label: "Secure", descriptor: "Names real evidence and states what it proves, including any limit — e.g. the 900 pounds is a comparison case from another school, or the heat map shows the problem rather than the fix." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          SUPPORTED: {
            prompt:
              "Use this frame, one sentence at a time: 'Amara Osei argues that ___. She supports this by saying ___ and ___. She answers people who want parking by ___. Her strongest evidence is ___, which proves ___.'",
            responseMode: "verbal",
            supports: ["five-slot spoken summary frame", "article paragraphs available one at a time"],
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
              note: "Word-level cloze answers evidence recall of the claim, reasons and an evidence choice; they do not evidence an objective summary in the learner's own sentences or what the evidence proves (criterion 2 and the 'proves' half of criterion 3 are not scored at this level).",
            },
          },
          NON_VERBAL: {
            prompt:
              "Build the summary on a four-slot board: claim, reason, reason, answer to the other side. Each slot offers three cards; drag in the card that reports Amara's idea fairly. Then tap the evidence card you think is strongest.",
            responseMode: "selection",
            supports: ["four-slot summary board with three cards per slot", "cards read aloud on touch"],
            evidenceClaim: {
              demand: "recognition",
              note: "Selecting supplied summary cards evidences recognizing the central content and neutral wording, not composing a summary; what the evidence proves is not elicited.",
            },
          },
        },
      },
    },
    {
      id: "ela-68-summ-03",
      title: "Map and judge a new argument",
      skillId: "ccss-ela.8.RI.8",
      type: "draw",
      phase: "summative",
      prompt:
        "Final evidence, part 3 — a new text. Seventh-grader Jonah Whitfield posted this petition flyer: '(1) Fenwick Street needs a skate area, not a few tomato plants for a handful of hobbyists. (2) Right now, riders practice in the street, sharing space with cars. (3) A city parks department count last spring found about 60 skaters a week using the Fenwick Street curb. (4) Twenty-eight percent of students in the school survey chose a skate area. (5) Skateboarding has been an Olympic sport since the Tokyo Games in 2021. (6) A skate area would make Harbor View the coolest neighborhood in the state.' Sketch a claim map of Jonah's argument: his claim on top, his reason, and the evidence under it. Mark an X on any sentence that is beside the point and a ? on any statement with no backing. Then write a one-line verdict: how well is his argument supported, and what is its weakest link?",
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "structure",
            description: "Lays out claim, reason, and matching evidence accurately",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Map is missing the claim or mixes reasons and evidence." },
              { score: 2, label: "Developing", descriptor: "Claim (skate area) and reason (riders share the street with cars) are correct, but evidence is missing or misplaced." },
              { score: 3, label: "Secure", descriptor: "Claim, reason, and evidence (the parks count; the 28% survey share) are all placed correctly." },
            ],
          },
          {
            id: "flags",
            description: "Flags the irrelevant sentence and the unbacked statement",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Flags neither, or flags the parks count as beside the point." },
              { score: 2, label: "Developing", descriptor: "Correctly flags one: the Olympic sentence (X) or 'coolest neighborhood in the state' (?)." },
              { score: 3, label: "Secure", descriptor: "Flags the Olympic sentence as beside the point and 'coolest neighborhood' as unbacked; also flagging the 28% as only partial backing, or 'a handful of hobbyists' as loaded rather than evidence, is credited, not penalized." },
            ],
          },
          {
            id: "verdict",
            description: "Gives a reasoned overall judgment and names a weakest link",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No verdict, or a verdict about skating rather than the argument." },
              { score: 2, label: "Developing", descriptor: "Gives a verdict without naming a specific weak link." },
              { score: 3, label: "Secure", descriptor: "Weighs the solid evidence (the parks count) against a named weak link (the Olympic fact, the unbacked boast, or the modest 28%)." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          SUPPORTED: {
            prompt:
              "The flyer is shown one numbered sentence at a time. A partly drawn map gives you the boxes: CLAIM, REASON, EVIDENCE, EVIDENCE. Write each sentence number in its box, put X and ? on the problem sentences, and finish the verdict frame: 'His argument is ___ supported; the weakest link is ___.'",
            responseMode: "drawing",
            supports: ["pre-drawn map boxes", "numbered sentences shown one at a time", "verdict frame"],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Map structure and verdict frame are supplied; evidences placing and flagging the parts and completing a framed verdict, not building the map unaided.",
            },
          },
          NON_VERBAL: {
            prompt:
              "Build the claim map by dragging the flyer's sentence cards onto a blank board: claim on top, reason in the middle, evidence below. Then drag the X stamp onto the card that is beside the point and the ? stamp onto the card with no backing.",
            responseMode: "manipulation",
            supports: ["blank claim-map board with snap zones", "sentence cards read aloud on touch"],
            evidenceClaim: {
              demand: "reconstruction",
              note: "The argument parts are supplied as cards: evidences arranging and flagging them (criteria 1-2), not generating the map; the verdict (criterion 3) is not elicited.",
            },
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place a large mat labeled SKATE AREA on the table. Set a skate helmet on it ('riders need a safe place') and a printed photo of skaters at a street curb ('skaters already ride here'), naming each. Then offer a large cardboard medal cut-out with no cord or ribbon ('an Olympic sport') and wait. Observe whether the learner adds it to the mat or sets it apart, and photograph the arrangement — not the learner's face — as the portfolio sample.",
            responseMode: "manipulation",
            supports: ["SKATE AREA mat with two modeled placements", "cordless cardboard medal as the off-topic object"],
            evidenceClaim: {
              demand: "recognition",
              note: "Separating the odd object from a modeled group evidences category recognition; it does not evidence mapping or evaluating a written argument, and the rubric is not applied at this level.",
            },
          },
        },
      },
    },
    {
      id: "ela-68-summ-04",
      title: "Is 'a handful of hobbyists' fair?",
      skillId: "ccss-ela.7.RI.4",
      type: "voice",
      phase: "summative",
      prompt:
        "Final evidence, part 4. Jonah's flyer opens by calling the garden plan 'a few tomato plants for a handful of hobbyists.' Explain out loud (1) what those word choices do to the flyer's tone and to how readers see garden supporters, and (2) whether the description is fair — check it against the survey chart and give the number.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-survey-chart", "img-tone-dial"],
      rubric: {
        criteria: [
          {
            id: "tone-effect",
            description: "Explains the effect of the word choices on tone and on the audience's view (part 1)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Restates the phrase or reads it literally ('there are only a few plants')." },
              { score: 2, label: "Developing", descriptor: "Calls the tone negative or rude without saying how it shapes the view of garden supporters." },
              { score: 3, label: "Secure", descriptor: "Explains that 'a few' and 'a handful of hobbyists' make supporters seem few and unserious, a dismissive tone that tilts readers toward the skate area." },
            ],
          },
          {
            id: "fairness-check",
            description: "Tests the description against data (part 2)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no judgment of fairness, or no number." },
              { score: 2, label: "Developing", descriptor: "Says it is unfair but cites no number, or cites a wrong one." },
              { score: 3, label: "Secure", descriptor: "Cites the chart (138 students, 46%, the most-chosen option) to show 'a handful' misrepresents garden support." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          SUPPORTED: {
            prompt:
              "Two steps. First finish: 'The words a handful of hobbyists make garden supporters sound ___, so the tone is ___.' Then find the garden bar on the survey chart and finish: 'That is ___ fair, because the chart shows ___ students chose the garden.'",
            responseMode: "verbal",
            supports: ["two spoken frames", "garden bar highlighted on the chart"],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "Completes supplied frames; evidences naming the tone effect and the data check with structure provided.",
            },
          },
          LOW_VERBAL: {
            prompt:
              "'A handful of hobbyists.' Say one word for the tone. Then look at the garden bar and say how many students chose the garden.",
            responseMode: "single_word",
            supports: ["phrase shown on the word dial", "garden bar highlighted on the chart"],
            evidenceClaim: {
              demand: "cued_formulation",
              note: "One tone word plus one number; evidences recognizing the negative tone and reading the data, not explaining the effect on readers or the fairness judgment in full.",
            },
          },
        },
      },
    },
    {
      id: "ela-68-summ-05",
      title: "Mateo: says versus does",
      skillId: "ccss-ela.6.RL.6",
      type: "draw",
      phase: "summative",
      prompt:
        "Final evidence, part 5. Make a two-column chart for Mateo in 'First Harvest.' Label the columns SAYS and DOES. Under SAYS, copy one line where Mateo tells us how he feels about Garden Club. Under DOES, copy one action that tells a different story. Below the chart, write one or two sentences explaining how the author uses that gap to show Mateo's real point of view, and how it changes from the first Saturday to October.",
      difficulty: "stretch",
      assetRefs: ["img-story-card"],
      rubric: {
        criteria: [
          {
            id: "says-evidence",
            description: "Quotes an accurate SAYS line showing Mateo's stated attitude",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No quote, or a line that is not Mateo's stated attitude." },
              { score: 2, label: "Developing", descriptor: "Paraphrases a stated attitude without quoting it accurately." },
              { score: 3, label: "Secure", descriptor: "Quotes a stated attitude accurately (e.g. 'for one reason', 'just weeds and broken glass', 'I told myself')." },
            ],
          },
          {
            id: "does-evidence",
            description: "Quotes an accurate DOES line that contrasts with the stated attitude",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No action, or an action that matches what he says." },
              { score: 2, label: "Developing", descriptor: "Names a contrasting action without quoting it accurately." },
              { score: 3, label: "Secure", descriptor: "Quotes a contrasting action (checking the tomato cages before school, or standing there longer than he needed to)." },
            ],
          },
          {
            id: "pov-explanation",
            description: "Explains how the gap reveals point of view and its change",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No explanation, or a plot retelling." },
              { score: 2, label: "Developing", descriptor: "Says Mateo secretly cares, without linking it to the gap or to the change over time." },
              { score: 3, label: "Secure", descriptor: "Explains that the author lets actions contradict Mateo's words, revealing he has come to care while he still won't admit it." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag story-line cards into a SAYS column and a DOES column — four cards, two belong in each. Then tap the sentence that best explains the gap: 'His actions show he has come to care, even though he won't say so,' 'He hates the garden more by October,' or 'He only checks the cages because Ms. Adeyemi makes him.'",
            responseMode: "manipulation",
            supports: ["four story-line cards read aloud on touch", "two-column board plus three explanation cards"],
            evidenceClaim: {
              demand: "reconstruction",
              note: "Sorts supplied story lines and selects a supplied explanation; evidences recognizing the says/does gap, not quoting or explaining it independently.",
            },
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: read Mateo's line 'I joined for one reason: a signature' in a flat, shrugging voice while setting down a signed paper form. Then read 'I just stood there longer than I needed to' slowly and warmly while setting down a whole tomato (a supervised prop, not for eating). Offer both items within easy reach and wait. Observe which item the learner reaches for, holds, or looks at longer, and record the response as engagement only.",
            responseMode: "gesture",
            supports: ["paired voice-tone readings with real objects", "unhurried wait for the learner's response"],
            evidenceClaim: {
              demand: "unscored_expression",
              note: "Engagement with two read-aloud lines and paired objects is recorded but not scored; it does not evidence analyzing a narrator's point of view, and the rubric is not applied at this level.",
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
    "ccss-ela.6.RI.1",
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
    "Version 1.0.0: first grades 6-8 pack for sage (K12-4 Wave 4), reading/ELA strand. AI-authored; this sealed attestation is self-asserted — the curriculum owner's approval of the pack PR is the review of record. A 28-activity close-reading unit built on an original text set about the empty Fenwick Street lot (a two-page student opinion piece, a survey chart, a council news brief and poll, the short story 'First Harvest', a councilmember's reply and a rival skate-area flyer) that teaches central idea and objective summary, judging what kind of backing a claim gets, citing evidence, narrator point of view, cross-sentence context clues, weighing the strongest evidence, word choice and tone, answering the other side, and flagging irrelevant evidence, with transfer to a school phone-rule debate, five summative tasks, five-level adaptations and declared evidence claims on every narrowed variant.",
});
