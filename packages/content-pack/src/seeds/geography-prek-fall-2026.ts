/**
 * Geography, PreK — Fall 2026 (K12-5, Atlas).
 *
 * Our Room Map: photos of the rug, the door and the sink, a weather window
 * with three cards, and the helpers' workplaces. Three skills from
 * `k12w5-prek-geography`:
 *   1. aivo.geography.prek.go-to-shown-spot — move to or point toward the
 *      spot shown in a photo;
 *   2. aivo.geography.prek.show-todays-weather — pick the card that matches
 *      the weather outside;
 *   3. aivo.geography.prek.match-helper-workplace — match firefighter to
 *      fire station, doctor to clinic, teacher to school.
 *
 * Indicating the direction counts fully for learners who do not move
 * independently; weather checks are recorded only on unambiguous days.
 */
import type { Activity, Asset, ContentPack } from "../types.js";
import { PREK_DATE, choices, labeledCards, observationRubric, play, prekLevelAdaptations, sceneBoard, sealPreKPack } from "./prek-shared.js";

const goToSpot = "aivo.geography.prek.go-to-shown-spot";
const weather = "aivo.geography.prek.show-todays-weather";
const helpers = "aivo.geography.prek.match-helper-workplace";
const CTX = "our-room-map";

const assets: Asset[] = [
  sceneBoard("room-map", "Our room", [{ label: "Rug", fill: "#f7c5b8" }, { label: "Door", fill: "#e9d2b4" }, { label: "Sink", fill: "#cfe3f5" }], "A simple map of the classroom with three zones: the rug, the door and the sink."),
  labeledCards("spot-photos", [{ label: "Rug photo", fill: "#f7c5b8" }, { label: "Door photo", fill: "#e9d2b4" }, { label: "Sink photo", fill: "#cfe3f5" }], "Three photos of classroom spots: the rug, the door and the sink."),
  labeledCards("weather-cards", [{ label: "Sunny", fill: "#fff3b0" }, { label: "Rainy", fill: "#cfe3f5" }, { label: "Cloudy", fill: "#e8e8e8" }], "Three weather cards: a sun, rain drops, a grey cloud."),
  labeledCards("helper-cards", [{ label: "Firefighter", fill: "#f7c5b8" }, { label: "Doctor", fill: "#d4edda" }, { label: "Teacher", fill: "#e2c2f0" }], "Three helper cards: a firefighter, a doctor and a teacher."),
  labeledCards("place-cards", [{ label: "Fire station", fill: "#f7c5b8" }, { label: "Clinic", fill: "#d4edda" }, { label: "School", fill: "#e2c2f0" }], "Three workplace cards: a fire station, a clinic and a school."),
];

const activities: Activity[] = [
  play({
    id: "geo-prek-orient", title: "Our room map",
    skillId: goToSpot, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["room-map"],
    prompt: "Adult: show the room map. 'Here is our rug, our door, our sink.' Today you only watch: does the child go toward or point to a spot you show, pick the weather card after looking outside, and match a helper to where they work? Record independent, prompted, partner-assisted or not observed. Pointing the way counts fully for a child who does not move independently.",
  }, [
    "Adult: show the map. 'Rug, door, sink.' Today we only watch.",
    "Adult: 'Our room.' Point.",
    "Adult: map at eye level; nothing to answer yet.",
    "Bring the map and the three photos to the mat and name each once. Record engagement only.",
  ], CTX),

  // ── go to the shown spot ──
  play({
    id: "geo-prek-spot-instruction", title: "The photo shows where to go",
    skillId: goToSpot, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["spot-photos"],
    prompt: "Adult: hold up the rug photo. 'This is the rug. I go to the rug.' Walk there and touch it. Hold up the door photo. 'The door. I go to the door.' Go. 'When I show you a photo, you can go there, or point to show me the way.'",
  }, [
    "Adult: rug photo, walk to the rug. Door photo, walk to the door. 'Go there, or point the way.'",
    "Adult: 'Rug.' Go. 'Door.' Go.",
    "Adult: hold each photo, then move to the spot slowly and touch it.",
    "Hold each photo at eye level, then move to the spot and touch it. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "geo-prek-spot-guided", title: "Which spot is this?",
    skillId: goToSpot, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["spot-photos", "room-map"],
    prompt: "Adult: hold up the sink photo. 'Where is this? Show me.' Wait for a point, look or move toward the sink. Point toward it yourself only if needed and record prompted.",
    choices: choices(["Sink", "Rug", "Door"], 0),
  }, [
    "Adult: sink photo. 'Show me.' Wait. Point only if needed.",
    "Adult: 'Sink. Where?'",
    "Adult: photo in view; a look or reach toward the real sink is the answer.",
    "Hold the sink photo at eye level and wait for a gaze or reach toward the sink. Record the level.",
  ], CTX),
  play({
    id: "geo-prek-spot-independent", title: "Go to four spots",
    skillId: goToSpot, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["spot-photos"],
    prompt: "Adult: show four spot photos one at a time (rug, door, sink, shelf) with only 'Go.' Record independent when three of four spots are reached or clearly indicated from the photo alone.",
    choices: choices(["Three or four spots from the photo alone", "Reached after I pointed", "Did not move or point today"], 0),
  }, [
    "Adult: four photos, one at a time. 'Go.' Wait. Point only if needed.",
    "Adult: photo. 'Go.' Four times.",
    "Adult: show each photo; a gaze or reach toward the spot counts fully.",
    "Show each photo and wait for a move or a gaze toward the spot. Record each level.",
  ], CTX),
  play({
    id: "geo-prek-spot-independent-match", title: "Put the photo on the map",
    skillId: goToSpot, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["spot-photos", "room-map"],
    prompt: "Adult: lay the room map flat and hand over the three photos. 'Put each photo where it goes on our map.'",
    choices: [
      { id: "p-rug", label: "Rug photo", value: "Rug", correct: true },
      { id: "p-door", label: "Door photo", value: "Door", correct: true },
      { id: "p-sink", label: "Sink photo", value: "Sink", correct: true },
    ],
  }, [
    "Adult: 'Where does this photo go on the map?' One at a time.",
    "Adult: 'On the map.'",
    "Adult: the child drags or points photo-then-zone.",
    "Map flat, photos in reach; wait for reaches. Record the level.",
  ], CTX),
  play({
    id: "geo-prek-spot-formative", title: "From the photo alone?",
    skillId: goToSpot, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["spot-photos"],
    prompt: "Adult: show the door photo and wait. Reaching or indicating the door from the photo alone means carrying a photo to its place comes next. Needing your point means more photo-and-spot walks. Record the observation level.",
    choices: choices(["Went or pointed from the photo alone", "After I pointed", "Not today"], 0),
    rubric: observationRubric(
      ["goes to or indicates the spot in a photo", "Three of four spots reached or indicated from the photo alone", "After the adult points toward the spot."],
      ["spots", "Spots reached or indicated.", "Fewer than two of four.", "Two.", "Three or four."],
    ),
  }, [
    "Adult: door photo. Wait.",
    "Adult: 'Door.' Wait.",
    "Adult: photo in view; wait for gaze or reach.",
    "Show the door photo and wait. Record the level.",
  ], CTX),
  play({
    id: "geo-prek-spot-reteach", title: "Photo at the spot first",
    skillId: goToSpot, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["spot-photos"],
    prompt: "Adult: if the photo and the place are not connecting, tape a copy of each photo at its spot. Stand at the rug holding the rug photo and touch the taped copy: 'Same.' Then stand back a step and hold up the photo: 'Where is the same one?' Shorten the distance until the match is clear, then grow it.",
  }, [
    "Adult: tape photos at their spots. Match from close, then from further away.",
    "Adult: 'Same.' Touch. Step back.",
    "Adult: hold the photo near its taped twin, then from further away.",
    "Tape the photos at their spots; hold the rug photo beside its twin, then a step away; wait for a gaze. Record engagement.",
  ], CTX),
  play({
    id: "geo-prek-spot-transfer", title: "Go to the photo at home",
    skillId: goToSpot, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-room-photos"],
    assetRefs: ["spot-photos"],
    prompt: "Adult, at home: photos of the child's bed, the fridge and the bath. Show one. 'Go.' Wait.",
    choices: choices(["Went or pointed to the spot", "Needed my point"], 0),
  }, [
    "Adult: photo. 'Go.' Wait.",
    "Adult: 'Go.'",
    "Adult: a gaze or reach toward the spot counts.",
    "Show the photo and wait. Record the level.",
  ], CTX),
  play({
    id: "geo-prek-spot-summative", title: "Six spots around the room",
    skillId: goToSpot, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["spot-photos", "room-map"],
    prompt: "Adult: six spot photos across the session, one at a time, 'Go.' Five of six reached or indicated from the photo alone is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Five or six from the photo alone", "Three or four", "Needed my point each time"], 0),
    rubric: observationRubric(
      ["goes to or indicates photographed spots", "Five or six of six spots reached or indicated from the photo alone", "After the adult points toward the spot."],
      ["spots", "Spots reached or indicated.", "Fewer than three.", "Three or four.", "Five or six."],
    ),
  }, [
    "Adult: six photos, one at a time. Wait.",
    "Adult: 'Go.' Six times.",
    "Adult: gaze or reach counts each time.",
    "Six photos in turn; wait for a move or gaze; record each level. Stop when the learner signals done.",
  ], CTX),

  // ── show today's weather ──
  play({
    id: "geo-prek-weather-instruction", title: "Look outside, pick the card",
    skillId: weather, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["weather-cards"],
    prompt: "Adult, at the window: 'Let's look. I see the sun shining. Bright!' Hold up the sunny card. 'This card is the same as outside.' On another day: 'I see drops on the glass. Rainy.' Rainy card. 'Look first, then pick the card that is the same.' Only do this on a day the sky is clearly one thing.",
  }, [
    "Adult: look outside. 'Sun! Bright.' Sunny card. 'Look first, then pick.'",
    "Adult: 'Sun. This card.'",
    "Adult: look out together, then hold up the matching card beside the window.",
    "At the window, look together and hold the matching card against the glass. Let the learner watch or pass.",
  ], CTX),
  play({
    id: "geo-prek-weather-guided", title: "Which card is today?",
    skillId: weather, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["weather-cards"],
    prompt: "Adult: look outside together on a clearly sunny day. Hold out the three cards. 'Which card is today?' Wait. Name one thing you see only if needed and record prompted.",
    choices: choices(["Sunny", "Rainy", "Cloudy"], 0),
  }, [
    "Adult: look outside. Three cards. 'Which is today?' Wait.",
    "Adult: 'Today? Which?'",
    "Adult: cards in fixed places at the window; a look or reach is the answer.",
    "Look out together; hold the three cards steady; wait for a reach or gaze. Record the level.",
  ], CTX),
  play({
    id: "geo-prek-weather-independent", title: "Today's weather, four days",
    skillId: weather, type: "tap", phase: "independent_practice", difficulty: "core",
    assetRefs: ["weather-cards"],
    prompt: "Adult: on four days with clear weather, look outside together and hold out the cards with only 'Which card is today?' Record independent when three of four are right with no cue.",
    choices: choices(["Rainy", "Sunny", "Cloudy"], 0),
  }, [
    "Adult: four clear days. Look, cards, 'which is today?'. Wait.",
    "Adult: 'Today?' Four days.",
    "Adult: cards steady at the window each day.",
    "Four clear days at the window with the cards in reach; record each level.",
  ], CTX),
  play({
    id: "geo-prek-weather-independent-match", title: "Match the window to the card",
    skillId: weather, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["weather-cards"],
    prompt: "Adult: show three window photos (a sunny day, a rainy day, a cloudy day) and let the child place each weather card on the matching photo.",
    choices: [
      { id: "w-sun", label: "Window: bright sun", value: "Sunny", correct: true },
      { id: "w-rain", label: "Window: drops on glass", value: "Rainy", correct: true },
      { id: "w-cloud", label: "Window: grey sky", value: "Cloudy", correct: true },
    ],
  }, [
    "Adult: 'Which card is the same as this window?' One at a time.",
    "Adult: 'Same?'",
    "Adult: the child drags or points card-then-photo.",
    "Lay the three window photos and the three cards; wait for reaches. Record the level.",
  ], CTX),
  play({
    id: "geo-prek-weather-formative", title: "Looked, then picked?",
    skillId: weather, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["weather-cards"],
    prompt: "Adult: on a clear day, 'Which card is today?' A right card with no cue means weather-gear choices come next. Needing a hint means more window looks. Record the observation level.",
    choices: choices(["Right card alone", "Right after I named what I saw", "Not today"], 0),
    rubric: observationRubric(
      ["picks the card that matches today's weather", "Correct card on three of four clear days after the question alone", "Correct after the adult names one thing they see outside."],
      ["days", "Clear days with the right card.", "Fewer than two of four.", "Two.", "Three or four."],
    ),
  }, [
    "Adult: look outside. 'Which card?' Wait.",
    "Adult: 'Today?'",
    "Adult: cards steady; wait.",
    "At the window with the cards; wait. Record the level.",
  ], CTX),
  play({
    id: "geo-prek-weather-reteach", title: "Feel the weather",
    skillId: weather, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["weather-cards"],
    prompt: "Adult: if the window is too far away, step outside for a moment. 'Feel the sun on your arm. Warm!' Sunny card. On a rainy day under cover: 'Hear the rain. Feel a drop.' Rainy card. The body feels the weather before the card names it.",
  }, [
    "Adult: step outside. 'Sun on your arm. Warm.' Sunny card.",
    "Adult: 'Warm. Sun.'",
    "Adult: step out together, name what you feel, hold up the card.",
    "Step outside together; name the feeling; hold up the card. Record engagement.",
  ], CTX),
  play({
    id: "geo-prek-weather-transfer", title: "Weather at the bus stop",
    skillId: weather, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-bus-stop"],
    assetRefs: ["weather-cards"],
    prompt: "Adult, at the bus stop or in the car: 'Look up. Which card is today?' Hold out two cards.",
    choices: choices(["Cloudy", "Sunny"], 0),
  }, [
    "Adult: 'Look up. Which card?' Two cards.",
    "Adult: 'Which?'",
    "Adult: two cards steady; gaze counts.",
    "Hold two cards; wait. Record the level.",
  ], CTX),
  play({
    id: "geo-prek-weather-summative", title: "A week of weather",
    skillId: weather, type: "tap", phase: "summative", difficulty: "core",
    assetRefs: ["weather-cards"],
    prompt: "Adult: on five clear days, look outside together and offer the cards with only 'Which card is today?' Four of five correct with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: choices(["Four or five right alone", "Two or three", "Only after my hint"], 0),
    rubric: observationRubric(
      ["matches the weather card across a week", "Correct card on four or five of five clear days after the question alone", "After the adult names what they see."],
      ["days", "Days with the right card.", "Fewer than two.", "Two or three.", "Four or five."],
    ),
  }, [
    "Adult: five clear days. Look, cards, wait.",
    "Adult: 'Today?' Five days.",
    "Adult: cards steady each day.",
    "Five clear days at the window; record each level.",
  ], CTX),

  // ── match helpers to workplaces ──
  play({
    id: "geo-prek-helpers-instruction", title: "Where does the helper work?",
    skillId: helpers, type: "narration", phase: "instruction", difficulty: "intro",
    assetRefs: ["helper-cards", "place-cards"],
    prompt: "Adult: hold the firefighter card. 'The firefighter works at the fire station, where the big red truck lives.' Put the firefighter on the fire station. 'The doctor works at the clinic.' Place. 'The teacher works at school, like Ms. Lee.' Place. 'Each helper has a place.'",
  }, [
    "Adult: firefighter to fire station. Doctor to clinic. Teacher to school. 'Each helper has a place.'",
    "Adult: 'Firefighter. Fire station.'",
    "Adult: place each helper card on its workplace slowly.",
    "Lay the three workplaces and place each helper on it, naming both. Let the learner watch, reach or pass.",
  ], CTX),
  play({
    id: "geo-prek-helpers-guided", title: "Where does the doctor work?",
    skillId: helpers, type: "tap", phase: "guided_practice", difficulty: "intro",
    assetRefs: ["place-cards"],
    prompt: "Adult: hold up the doctor card. 'Where does the doctor work?' Wait for a point, look or tap on a place card.",
    choices: choices(["Clinic", "Fire station", "School"], 0),
  }, [
    "Adult: doctor card. 'Where does the doctor work?' Wait.",
    "Adult: 'Doctor. Where?'",
    "Adult: place cards fixed; a look or reach is the answer.",
    "Hold up the doctor card with the three places in reach; wait. Record the level.",
  ], CTX),
  play({
    id: "geo-prek-helpers-independent", title: "Match all three helpers",
    skillId: helpers, type: "match", phase: "independent_practice", difficulty: "core",
    assetRefs: ["helper-cards", "place-cards"],
    prompt: "Adult: lay out the three places and hand over the three helpers mixed. Say only 'Match them.' Record independent when all three land on the right place with no cue.",
    choices: [
      { id: "h-fire", label: "Firefighter", value: "Fire station", correct: true },
      { id: "h-doc", label: "Doctor", value: "Clinic", correct: true },
      { id: "h-teach", label: "Teacher", value: "School", correct: true },
    ],
  }, [
    "Adult: 'Match them.' Wait. Name what one helper does only if needed and record prompted.",
    "Adult: 'Match.'",
    "Adult: the child drags or points helper-then-place.",
    "Places laid out, helpers in reach; wait for reaches. Record the level.",
  ], CTX),
  play({
    id: "geo-prek-helpers-independent-choice", title: "Who works at the fire station?",
    skillId: helpers, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
    assetRefs: ["helper-cards"],
    prompt: "Adult: hold up the fire station card. 'Who works here?' Wait for a point, look or tap on a helper.",
    choices: choices(["Firefighter", "Teacher", "Doctor"], 0),
  }, [
    "Adult: fire station card. 'Who works here?' Wait.",
    "Adult: 'Fire station. Who?'",
    "Adult: helper cards fixed; a look or reach is the answer.",
    "Hold up the fire station card with the helpers in reach; wait. Record the level.",
  ], CTX),
  play({
    id: "geo-prek-helpers-formative", title: "Matched alone?",
    skillId: helpers, type: "multiple_choice", phase: "formative_check", difficulty: "core",
    assetRefs: ["helper-cards"],
    prompt: "Adult: watch the three matches. All three with no cue means job-props play comes next. Needing 'what does the doctor do?' means more helper visits and books. Record the observation level.",
    choices: choices(["All three alone", "After I named the jobs", "Not today"], 0),
    rubric: observationRubric(
      ["matches helpers to where they work", "All three helpers on the right workplace after 'match them' alone", "After the adult names what each helper does."],
      ["matches", "Correct helper-place pairs.", "None or one.", "Two.", "Three."],
    ),
  }, [
    "Adult: watch the matching.",
    "Adult: watch.",
    "Adult: watch the reaches.",
    "Watch the reaches; record the level.",
  ], CTX),
  play({
    id: "geo-prek-helpers-reteach", title: "Drive the truck home",
    skillId: helpers, type: "narration", phase: "reteach", difficulty: "intro",
    assetRefs: ["place-cards"],
    prompt: "Adult: if cards alone are flat, add the vehicle. Put a toy fire truck in the firefighter's hand and drive it to the fire station card: 'Home!' An ambulance to the clinic. A school bus to the school. The vehicle carries the helper to the place; then try the cards without the vehicles.",
  }, [
    "Adult: fire truck to the fire station, 'home!'. Ambulance to the clinic. Bus to the school. Then cards only.",
    "Adult: 'Truck. Fire station. Home!'",
    "Adult: drive each vehicle slowly to its place card.",
    "Drive the toy truck to the fire station card and park it; offer the ambulance. Record engagement.",
  ], CTX),
  play({
    id: "geo-prek-helpers-transfer", title: "Who works here?",
    skillId: helpers, type: "tap", phase: "transfer", difficulty: "stretch",
    tags: ["context:home-drive-past-clinic"],
    assetRefs: ["helper-cards"],
    prompt: "Adult, driving or walking past a clinic: 'Who works in there?' Hold out two helper cards and wait.",
    choices: choices(["Doctor", "Firefighter"], 0),
  }, [
    "Adult: 'Who works in there?' Two cards.",
    "Adult: 'Who?'",
    "Adult: two cards steady; gaze counts.",
    "Hold two cards; wait. Record the level.",
  ], CTX),
  play({
    id: "geo-prek-helpers-summative", title: "Four helpers, four places",
    skillId: helpers, type: "match", phase: "summative", difficulty: "core",
    assetRefs: ["helper-cards", "place-cards"],
    prompt: "Adult: add a fourth pair (mail carrier and post office). Four places out, four helpers mixed, 'Match them.' Three of four correct with no cue is the skill demonstrated. Record the observation level for the set.",
    choices: [
      { id: "s-fire", label: "Firefighter", value: "Fire station", correct: true },
      { id: "s-doc", label: "Doctor", value: "Clinic", correct: true },
      { id: "s-teach", label: "Teacher", value: "School", correct: true },
      { id: "s-mail", label: "Mail carrier", value: "Post office", correct: true },
    ],
    rubric: observationRubric(
      ["matches four helpers to their workplaces", "Three or four of four helpers on the right place after 'match them' alone", "After the adult names the jobs."],
      ["pairs", "Correct pairs.", "Fewer than two.", "Two.", "Three or four."],
    ),
  }, [
    "Adult: four and four. 'Match them.' Wait.",
    "Adult: 'Match.' Four.",
    "Adult: the child drags or points each pair.",
    "Four places out, helpers in reach; wait; record each level. Stop when the learner signals done.",
  ], CTX),
];

const draft: Omit<ContentPack, "review"> = {
  id: "geography-prek-fall-2026",
  title: "Geography · PreK · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "geography",
  gradeBand: "PRE_K",
  skillGraphRefs: ["k12w5-prek-geography"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: PREK_DATE,
  defaultAdaptations: { maxOnScreenChoices: 3, extraThinkingTimeMs: 12000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: prekLevelAdaptations("Our Room Map", "spot photos, the room map, weather cards, helper and workplace cards and toy vehicles"),
  assets,
  activities,
};

export const geographyPreKFall2026: ContentPack = sealPreKPack(draft, [goToSpot, weather, helpers],
  "K12-5: first PRE_K-labelled Atlas pack. Our Room Map: go to or indicate a photographed spot, match today's weather card after looking outside, match helpers to their workplaces; pointing the way counts fully, observation-ladder rubrics.");
