/**
 * Harmony Grades 3–5. Fictional scenarios elicit observable skills without
 * requiring personal disclosure. Curriculum-owner review is recorded in the PR.
 */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

const feelings = "casel.sa.feelings.3";
const listening = "casel.rs.communicate.4";
const decisions = "casel.rdm.choices.5";
const date = "2026-11-07T00:00:00Z";
const participation =
  "This is fictional practice. You can pass, indicate “not sure,” or ask to talk with a trusted adult.";

function board(id: string, title: string, headings: [string, string, string]): Asset {
  const [left, middle, right] = headings;
  return {
    id,
    kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 151">
  <rect width="420" height="151" fill="#fff"/>
  <g fill="#e8f3f4" stroke="#22535c" stroke-width="2">
    <rect x="8" y="40" width="128" height="98" rx="7"/>
    <rect x="146" y="40" width="128" height="98" rx="7"/>
    <rect x="284" y="40" width="128" height="98" rx="7"/>
  </g>
  <g fill="#152b36" text-anchor="middle" font-family="sans-serif">
    <text x="210" y="25" font-size="17" font-weight="bold">${title}</text>
    <text x="72" y="66" font-size="12">${left}</text>
    <text x="210" y="66" font-size="12">${middle}</text>
    <text x="348" y="66" font-size="12">${right}</text>
  </g>
  <path d="M23 91h98m-98 24h98m40-24h98m-98 24h98m40-24h98m-98 24h98" fill="none" stroke="#607b83"/>
</svg>`,
    alt: `${title}. Three blank columns labeled ${left}, ${middle}, and ${right}.`,
  };
}

const assets: Asset[] = [
  board("feeling-clues", "A person can tell us more", ["Feeling they name", "Body clue they notice", "Still unknown"]),
  board("two-feelings", "Two feelings can fit", ["First feeling", "Second feeling", "Body clue"]),
  board("listen-back", "Listen and check", ["Their message", "My listen-back", "My question"]),
  board("decision-check", "Check the plan before acting", ["Permission or rule", "Effect on others", "Workable next step"]),
];

const contextBySkill: Record<string, string> = {
  [feelings]: "fictional-in-person-scene",
  [listening]: "spoken-team-planning",
  [decisions]: "school-sharing-and-supplies",
};

type AccessCues = [supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string];

function withAccess(activity: Activity, situation: string, cues: AccessCues): Activity {
  const [supported, lowVerbal, nonVerbal, preSymbolic] = cues;
  const prompt = (task: string) => `${participation}\n\n${situation}\n\n${task}`;
  return {
    ...activity,
    tags: activity.tags ?? [`context:${contextBySkill[activity.skillId]}`],
    prompt: prompt(activity.prompt),
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: {
          prompt: prompt(supported),
          responseMode: "selection",
          supports: ["keep the whole situation available", "reread one line at a time if requested"],
        },
        LOW_VERBAL: {
          prompt: prompt(lowVerbal),
          responseMode: "selection",
          supports: ["give one action cue at a time", "accept selection without spoken explanation"],
        },
        NON_VERBAL: {
          prompt: prompt(nonVerbal),
          responseMode: "selection",
          supports: ["present options in stable positions", "accept the learner’s agreed point, gaze, or switch selection"],
        },
        PRE_SYMBOLIC: {
          prompt: prompt(`Facilitator: ${preSymbolic}`),
          responseMode: "selection",
          supports: [
            "read the entire fictional situation aloud in short chunks",
            "use large, fixed cards or safely sized objects with an agreed signal",
            "honor pass, uncertainty, or a request for an adult without scoring it",
          ],
        },
      },
    },
  };
}

function choices(labels: [string, string, string], correctIndex: 0 | 1 | 2): Activity["choices"] {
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

const draft: Omit<ContentPack, "review"> = {
  id: "sel-3-5-fall-2026",
  title: "Social and Emotional Learning · Grades 3–5 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "sel",
  gradeBand: "3",
  skillGraphRefs: ["casel-sel-3-12", "k12w1-sel-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: date,
  defaultAdaptations: { maxOnScreenChoices: 3, forceSubtitles: true, reducedMotion: true, extraThinkingTimeMs: 6000 },
  levelAdaptations: {
    STANDARD: {
      description: "Read fictional scenes and use clue, listening, and decision boards. Select a supported answer or draft a listen-back using drawing or short words. Participation is optional.",
      supports: ["keep scenario and choices available together", "offer pass, not sure, or a trusted adult separately from scored choices"],
      responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Work through a fictional situation in short parts and use the organizer to keep the details available. Select a response or draw a listen-back and a question.",
      supports: ["read the scenario one part at a time", "use the labeled organizer as a reference"],
      responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Keep the entire scenario and its answer set. Use short action cues and accept a selection without a spoken explanation.",
      supports: ["short action cues", "neutral read-aloud of the whole option set"],
      responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Present the same clues in fixed locations and honor the learner's established selection signal. Score the selected response rather than interpreting posture or movement.",
      supports: ["stable positions and partner-assisted scanning", "accessible pass and not-sure signals"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "Use safe, large objects and a short read-aloud to anchor the fictional situation. Accept a deliberate choice through the learner's established signal and record only the response to the scenario.",
      supports: ["neutral facilitated read-aloud and large, fixed props", "choice, pause and pass signals honored without pressure"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
  },
  assets,
  activities: [
    // Grade 3 · Identify feelings a person names and body clues they notice.
    withAccess({
      id: "sel-35-feelings-instruction", title: "Separate the feeling from the body clue",
      skillId: feelings, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["feeling-clues"],
      prompt: "I put excited and worried under Feeling they name. I put fidgety hands under Body clue they notice. The same body clue can go with more than one feeling. Inez's own words tell me which feelings Inez means.",
    }, "Before showing a model to the class, Inez says, “My hands feel fidgety. I'm excited to show it, and worried a piece might fall off.”", [
      "Read Inez's words once for the feelings and once for the body clue. Follow the model as it puts the two kinds of information in separate columns.",
      "Inez says excited and worried. Inez notices fidgety hands. Find the two different kinds of clues on the board.",
      "Follow the two feeling cards and the hand card as they move to different columns. Use your agreed signal to mark each column if you wish.",
      "Set down a large model-piece prop and two large blank mats. Read Inez's lines and use separate tokens to model named feelings and a noticed hand sensation. Pause so the learner can follow. Do not ask for personal examples.",
    ]),
    withAccess({
      id: "sel-35-feelings-guided", title: "Match the feeling and the noticed clue",
      skillId: feelings, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["feeling-clues"],
      prompt: "Which note records both the feeling Vic names and the clue Vic notices?",
      choices: choices(["Proud / jaw", "Proud / fingers", "Worried / fingers"], 1),
    }, "Vic's cardboard hinge works after two tries. Vic says, “I feel proud. My fingers keep tapping the table.”", [
      "Listen first for Vic's feeling word, then for what Vic notices in the body. Compare both parts of each note.",
      "Find Vic's feeling and body clue. Pick the note with both.",
      "Track Vic's two sentences. Scan each paired note from feeling to body clue. Select one if you wish.",
      "Show a large folding board for the hinge. Read both of Vic's sentences. Read each paired card as a whole in the original order and accept a deliberate selection, pass, or uncertainty.",
    ]),
    withAccess({
      id: "sel-35-feelings-independent", title: "Keep both of the named feelings",
      skillId: feelings, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["two-feelings"],
      prompt: "Which pair records both feelings Hana names?",
      choices: choices(["Eager + annoyed", "Proud + unsure", "Eager + unsure"], 2),
      evidenceClaim: { demand: "recognition", note: "Selects both feelings named in the fictional speaker's own words." },
    }, "Hana volunteers to introduce a new book at the reading club. Hana says, “My stomach flutters. I'm eager to start, and unsure how the group will react.”", [
      "Compare the sentence about Hana's body with the sentence that names feelings. Choose the pair the character gives.",
      "Two feelings. Match the pair to Hana's words.",
      "Keep Hana's words available while you scan the three cards. Indicate the card with both feelings Hana names.",
      "Set down a large closed book to represent the club. Read the whole scene, then scan the three paired feeling cards neutrally. Record only the learner's indicated pair.",
    ]),
    withAccess({
      id: "sel-35-feelings-formative", title: "Compare the same clue in two scenes",
      skillId: feelings, type: "tap", phase: "formative_check", difficulty: "core",
      assetRefs: ["feeling-clues"],
      prompt: "What can we learn by comparing the two statements?",
      choices: choices(["Clue isn't proof", "Both are nervous", "Both are relieved"], 0),
    }, "Jo notices shaky hands and says, “I'm relieved we found the spare battery.” Emil notices shaky hands and says, “I'm nervous about trying the sound check again.”", [
      "Compare the body detail first and the named feelings second. Select the conclusion that fits both speakers.",
      "Compare the hand clue and the feeling words. What do both statements show?",
      "Track Jo's sentence and then Emil's. Compare both statements as you scan the three conclusions.",
      "Use two different large speaker markers and the same hand-clue prop beside each one. Read what each character says. Scan all three conclusions without signaling a preferred answer.",
    ]),
    withAccess({
      id: "sel-35-feelings-reteach", title: "Check the person's words",
      skillId: feelings, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["feeling-clues"],
      prompt: "Watery eyes are the clue both people noticed. Rami calls the feeling disappointment. Sal calls it relief. If a person only tells me about the watery eyes, I can leave their feeling unknown until they choose to tell me.",
    }, "Rami notices watery eyes and says, “I'm disappointed my plan didn't work.” Sal notices watery eyes and says, “I'm relieved we fixed the cart.”", [
      "Put watery eyes in the body clue column. Use each person's own words for the feeling, and model leaving the unknown space open when words are missing.",
      "Same body clue. Two feeling words. Follow the words each person uses.",
      "Track the body clue and the two feeling words as they go to their columns. Leave a blank space for a feeling no one names.",
      "Use one repeated eyes card and two large speaker markers. Read the scenes, model placing the body clue first, then each person's stated feeling. Leave the unspoken feeling spot open and allow the learner to observe.",
    ]),
    withAccess({
      id: "sel-35-feelings-transfer", title: "Read a fictional audio diary transcript",
      skillId: feelings, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:fictional-audio-diary"],
      assetRefs: ["two-feelings"],
      prompt: "Which transcript note keeps both feelings the speaker names about the two garden sites?",
      choices: choices(["Hopeful + calm", "Hopeful + letdown", "Proud + letdown"], 1),
    }, "Audio diary transcript: “My chest feels tight. I'm disappointed that the shade garden won't go in the courtyard, but hopeful about the new site by the fence.” Here, letdown means disappointment.", [
      "Compare the two parts on either side of but. Choose the two feelings the speaker identifies.",
      "Pick the pair that matches the two feelings in the diary.",
      "Track the two feelings in the transcript. Scan the three pairs.",
      "Read the transcript and its vocabulary note. Use two large mats for the two sites without attaching a feeling to either. Scan the pairs in order.",
    ]),
    withAccess({
      id: "sel-35-feelings-summative", title: "Record what Ren reports",
      skillId: feelings, type: "multiple_choice", phase: "summative", difficulty: "core",
      assetRefs: ["feeling-clues"],
      prompt: "Which note records the feeling Ren names and the body clue Ren notices?",
      choices: choices(["Uneasy / shoulders", "Curious / knees", "Curious/shoulders"], 2),
      rubric: rubric(
        ["named-feeling", "Identify the feeling Ren names.", "Selects uneasy, which Ren does not name.",
          "Indicates Ren's feeling sentence but does not identify its feeling.", "Chooses a note naming curiosity."],
        ["noticed-clue", "Identify the body clue Ren reports.", "Selects knees, which Ren does not mention.",
          "Locates the body clue sentence but does not identify the body part.", "Chooses a note with the clue about Ren's shoulders."]),
    }, "At the makers' open house, Ren says, “My shoulders lift when I lean in. I'm curious about how that machine makes a pattern.”", [
      "Use Ren's own words for the feeling and for the body clue. Check both parts of each option against the scene.",
      "Find the named feeling. Find the noticed body clue. Pick the note with both.",
      "Track Ren's two sentences before scanning each paired answer in the listed order.",
      "Read Ren's words and show a large gear illustration to represent the machine. Leave feeling and body clue columns unfilled. Scan the paired cards neutrally and record only the response the learner signals.",
    ]),

    // Grade 4 · Listen back accurately and ask about what is still unclear.
    withAccess({
      id: "sel-35-listening-instruction", title: "Listen back, then ask a focused question",
      skillId: listening, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["listen-back"],
      prompt: "I can say, write, or show, “You want bigger labels, and the picture still needs room. Which labels should we enlarge first?” My first sentence checks I heard both needs. My question asks about the part we still need to decide.",
    }, "Ari says, “Two labels on the display are hard to read. Can we enlarge them and still leave space for the photograph?”", [
      "Put Ari's two needs in the first column. Model: ‘You want bigger labels and room for the picture. Which labels should we enlarge first?’ Track the listen-back in column two and the question in column three.",
      "Model: ‘Bigger labels and room for the picture. Which labels first?’ Follow the reply, then the question.",
      "Trace Ari's words, then the model: ‘You want bigger labels and room for the picture. Which labels first?’ A point or agreed signal is enough.",
      "Use a large mock display with removable picture and label cards. Read Ari's request, then model indicating both needs and asking which labels to start with. No eye contact or spoken answer is required.",
    ]),
    withAccess({
      id: "sel-35-listening-guided", title: "Choose a reply that checks both details",
      skillId: listening, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["listen-back"],
      prompt: "Which reply checks what Pavi said and asks about an undecided detail?",
      choices: choices(["Reply A", "Reply B", "Reply C"], 1),
    }, "Pavi says, “I'd like one more practice run, and we still need time to reset the room.”\n\nReply A: “You want one more run. Which audience should we invite?”\nReply B: “You want one more run with time to reset. How much reset time should we leave?”\nReply C: “You want a shorter reset. Which props are we using?”", [
      "Find both parts of Pavi's message. Compare each reply's listen-back and the detail its question checks.",
      "Match both needs. Pick a reply that checks a detail the group still needs.",
      "Use the columns to compare Pavi's message with each reply. Scan A, B, and C in order.",
      "Set out a large rehearsal marker and a reset marker. Read Pavi's message and then all three replies in order. Leave both props centered until the learner chooses or passes.",
    ]),
    withAccess({
      id: "sel-35-listening-independent", title: "Keep the teammate's reason accurate",
      skillId: listening, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["listen-back"],
      prompt: "Which listen-back correctly includes Nadi's proposed change and reason?",
      choices: choices(["Record A", "Record B", "Record C"], 0),
      evidenceClaim: { demand: "recognition", note: "Selects an accurate paraphrase of a teammate's proposal and reason." },
    }, "Nadi says, “Let's swap the first two stations so the sink is free before the paint group arrives.”\n\nRecord A: “Swap the first two stations so the sink is clear before the painters arrive.”\nRecord B: “Swap the first two stations so the paint group can go home early.”\nRecord C: “Close the first station so the sink is open for painters.”", [
      "Compare each record with what Nadi wants changed and why. Choose the one that keeps both ideas.",
      "Match Nadi's proposed change and reason. Choose A, B, or C.",
      "Track the change and the reason in Nadi's message. Scan all three records in order.",
      "Place two large station markers and one sink card. Read Nadi's message and each record without moving the stations. Accept the agreed response signal and record it before feedback.",
    ]),
    withAccess({
      id: "sel-35-listening-formative", title: "Ask about the part that is unclear",
      skillId: listening, type: "tap", phase: "formative_check", difficulty: "core",
      prompt: "Which question would clarify what Joss means by the side route?",
      choices: choices(["Which poster color", "Who brings boxes", "Which side path"], 2),
    }, "Joss says, “Let's use the side route to take the model outside.” The hallway has two side paths to the courtyard, one near the library and one by the office.", [
      "Find what Joss has already told the group. Choose the question that would resolve the remaining route ambiguity.",
      "Two side paths. Which question checks the one Joss meant?",
      "Keep both path locations visible. Scan the three questions and indicate the one that resolves the route detail.",
      "Set out two broad path strips, one beside a library marker and one beside an office marker. Read the message and scan the three question cards without touching either path.",
    ]),
    withAccess({
      id: "sel-35-listening-reteach", title: "Check the message before agreeing",
      skillId: listening, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["listen-back"],
      prompt: "‘I agree’ doesn't show which idea I heard. I can say, write, or show, ‘You want the blank pieces sorted before we count the sets. Which tray will hold the blank pieces?’ That lets Mo correct my listen-back or answer the question.",
    }, "Mo says, “Before we count the sets, let's pull out the blank pieces.” There are two empty trays nearby.", [
      "Follow the model: ‘Sort the blank pieces before counting. Which tray holds them?’ The question asks about the detail Mo did not say.",
      "Model: ‘Sort the blanks, then count. Which tray should hold the blanks?’",
      "Track the model reply: ‘Sort the blanks before counting. Which tray is for them?’ An agreed signal is enough.",
      "Use two large empty trays and a large blank piece card. Model the proposed order using the board, then indicate both trays and ask which one. Pause to model waiting for Mo's answer.",
    ]),
    withAccess({
      id: "sel-35-listening-transfer", title: "Listen back in a club message thread",
      skillId: listening, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:written-message-thread"],
      prompt: "Which draft reply accurately checks Kit's message and asks for the missing time detail?",
      choices: choices(["Message A", "Message B", "Message C"], 1),
    }, "Fictional club message from Kit: “I can meet before rehearsal if there's time to put the stands away afterward.”\n\nMessage A: “Before rehearsal works if the stands go away. Which stand is yours?”\nMessage B: “You can meet before rehearsal if there's time to put away the stands. When do you need to start putting them away?”\nMessage C: “You can meet after rehearsal. When should we put away the stands?”", [
      "Compare Kit's condition with the part each draft repeats. Then check whether its question resolves timing.",
      "Match Kit's condition. Pick the reply that also asks about time.",
      "Track what Kit says about meeting and the stands. Scan the three draft messages in order.",
      "Use large props for a message and a stand. Read Kit's text and the three reply drafts without marking any. Record the selection before discussing the message.",
    ]),
    withAccess({
      id: "sel-35-listening-summative", title: "Restate the request and check the unknown",
      skillId: listening, type: "multiple_choice", phase: "summative", difficulty: "core",
      assetRefs: ["listen-back"],
      prompt: "Which reply preserves Lee's request and asks about the missing location detail?",
      choices: choices(["Reply A", "Reply B", "Reply C"], 2),
      rubric: rubric(
        ["accurate-listen-back", "Recognize a listen-back that preserves the requested sequence.", "Chooses a reply that moves the charts after setup.",
          "Indicates Lee's request without choosing a reply that preserves its sequence.", "Chooses a reply that keeps moving the charts before setup."],
        ["focused-question", "Recognize a question that resolves where the charts go.", "Chooses a reply asking about chart color.",
          "Identifies that something is undecided but does not select a location question.", "Chooses a reply asking which wall space to use."]),
    }, "Lee says, “Move the charts off the center table before we set up the models. Put them on the wall.” The room has two available wall spaces.\n\nReply A: “Move the charts before setup. What color are they?”\nReply B: “Move the charts after setup. Which wall space should we use?”\nReply C: “Move the charts before setup. Which wall space should we use?”", [
      "Check the sequence in Lee's request. Compare each reply's question with the detail Lee did not settle.",
      "Match Lee's request. Pick a reply with a location question.",
      "Track the sequence and the unresolved wall space. Scan the three replies neutrally.",
      "Use a large chart card, a table mat, and two wall mats. Read Lee's message and each reply in order, leaving all props in place. Record the response before teaching feedback.",
    ]),

    // Grade 5 · Compare consequences, consent and shared rules before acting.
    withAccess({
      id: "sel-35-decisions-instruction", title: "Check permission and who is affected",
      skillId: decisions, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["decision-check"],
      prompt: "I write down two checks: keep Kai's name off the page, and send the draft to the teacher before posting. Leaving off the name respects what Kai agreed to. Review lets the group check the draft while there is time to change it. I can do both by preparing an unnamed draft for review.",
    }, "The design club is preparing a public exhibit page. Kai says the club may use Kai's drawing if no name appears. The club's teacher checks every public page before anyone posts it.", [
      "Put Kai's condition and the club rule on the decision board. Model making the draft without a name and giving it to the teacher to check before posting.",
      "Leave the name off Kai's drawing. Give the draft to the teacher before posting.",
      "Follow the model: put the name card aside and move the draft to the teacher's review space. The draft waits there before posting.",
      "Use a large drawing prop, a name card, and a review mat. Read Kai's condition and the club rule. Model leaving the name card apart and placing the drawing on the review mat. Explain each action and let the learner watch or pass.",
    ]),
    withAccess({
      id: "sel-35-decisions-guided", title: "Keep both limits on sharing",
      skillId: decisions, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["decision-check"],
      prompt: "Which plan respects Milo's permission and the display rule?",
      choices: choices(["Initial + print", "Initial + online", "Name + print"], 0),
    }, "Milo agrees to let the club share the poem with only Milo's first initial beside it. The school display rule says the poem can go on the hallway printout and cannot go online.", [
      "Check two details in each plan: how it identifies Milo and where it shares the poem.",
      "Check the name detail. Check where the poem goes. Pick a plan that meets both limits.",
      "Keep Milo's permission and the school rule visible. Scan the two-part plan cards in order.",
      "Use a large paper prop and a device picture for the two sharing places. Read the full situation and then each plan with equal emphasis. Keep every prop centered until the learner chooses or passes.",
    ]),
    withAccess({
      id: "sel-35-decisions-independent", title: "Plan around someone else's reservation",
      skillId: decisions, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["decision-check"],
      prompt: "Which plan could keep both groups on schedule and leave the reservation in place?",
      choices: choices(["Take booked cup", "Ask about jug", "Skip measuring"], 1),
      evidenceClaim: { demand: "recognition", note: "Selects a workable alternative by considering a shared reservation and the need to measure." },
    }, "The garden team reserved the only measuring cup until noon. The refill team must measure water at eleven. A marked jug is available if a staff member approves the loan.", [
      "Check each option against the reservation, the need to measure, and the loan condition.",
      "Both groups need to measure. Which plan keeps the reservation and follows the loan rule?",
      "Track the times and the loan condition. Scan the three next steps and indicate the workable one.",
      "Set out large cup and jug props beside a time strip. Read the whole scene without moving either object. Scan each option in order and record a deliberate choice or pass.",
    ]),
    withAccess({
      id: "sel-35-decisions-formative", title: "Notice who else will be affected",
      skillId: decisions, type: "tap", phase: "formative_check", difficulty: "core",
      assetRefs: ["decision-check"],
      prompt: "Which consequence of moving the cart should the team check before it decides?",
      choices: choices(["Cart paint color", "Length of poster", "Other team access"], 2),
    }, "At the project fair, both teams need tools from the same cart from 10:00 to 11:00. One team wants to move the cart into its workroom at 10:15. The other team cannot enter that room.", [
      "Use the time window and the room rule to predict how the move could affect the other team.",
      "Check what could change for the other team if the cart moves.",
      "Trace the time and room details, then scan the three possible consequences.",
      "Use a large cart marker and two room mats. Read the scene and scan the three consequence cards. Keep the cart in its starting place until the learner responds.",
    ]),
    withAccess({
      id: "sel-35-decisions-reteach", title: "Check the effect of a quick plan",
      skillId: decisions, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["decision-check"],
      prompt: "Keeping the crate for the whole session helps one team finish early. It leaves the second team without the guides they booked. The schedule allows both teams to use the crate if the first team brings it back at 2:20. I put that return time in the next-step column.",
    }, "At the guide-making workshop, the map team booked a crate of guides until 2:20. The route team booked it from 2:20. The map team wonders whether it can hold on to the crate for the rest of the session.", [
      "Use the timetable to compare what each team gains or loses. The model records returning the crate at 2:20 so the route team has it for its booking.",
      "One crate for two teams. Return it at 2:20 so the second team can use it.",
      "Track both bookings. Move the model crate at 2:20 from the map team to the route team so each team gets its booked time.",
      "Use one large crate marker and two work mats. Read both bookings. First show the effect of keeping the crate, then model returning it at 2:20 so the next group can use it. Offer the learner a chance to observe or pause.",
    ]),
    withAccess({
      id: "sel-35-decisions-transfer", title: "Compare display plans in a public hall",
      skillId: decisions, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:community-exhibit-layout"],
      assetRefs: ["decision-check"],
      prompt: "Which placement meets both the event's aisle rule and its viewing goal?",
      choices: choices(["Low wall board", "Aisle floor stand", "High wall board"], 0),
    }, "For a community exhibit, volunteers must keep the aisle clear and put posters where people can read them while seated. Both wall boards are outside the aisle. The high board is above seated reading height. The low board and floor stand are at seated reading height, but the stand would sit in the aisle.", [
      "Check each location against both conditions. Think about people moving through the hall and people reading while seated.",
      "Keep the aisle clear. Check seated viewing. Pick the place that meets both.",
      "Keep both exhibit conditions visible. Scan each placement against the two conditions.",
      "Use a wide aisle strip and three large markers for a low wall board, a floor stand, and a high wall board. Describe all three placements without moving or pointing to a preferred marker. Scan the cards in order.",
    ]),
    withAccess({
      id: "sel-35-decisions-summative", title: "Choose a submission that meets both conditions",
      skillId: decisions, type: "multiple_choice", phase: "summative", difficulty: "core",
      assetRefs: ["decision-check"],
      prompt: "Which plan meets Miro's sharing permission and the school's review rule?",
      choices: choices(["Diagram + upload", "Audio + review", "Diagram + review"], 2),
      rubric: rubric(
        ["permission-scope", "Recognize the form Miro gave permission to share.", "Chooses audio, for which Miro did not give permission.",
          "Identifies that permission is limited but does not select the permitted form.", "Chooses a plan using the permitted diagram."],
        ["review-consequence", "Recognize the review step required before sharing.", "Chooses direct upload, which bypasses review.",
          "Identifies that an adult has a role but does not select the review step.", "Chooses a plan that goes to the teacher for review before any upload."]),
    }, "For the class exhibition, Miro agrees to share Miro's diagram and asks the group to leave out Miro's audio explanation. The school requires the group to send its exhibition page to a teacher for review before uploading it. On the plan cards, upload means upload now and review means send to the teacher first.", [
      "Check the material named in each option and what it would do first. Choose the plan that meets both limits.",
      "Check what Miro agreed to share. Check what has to happen first. Pick a plan with both.",
      "Track Miro's permission and the school rule, then scan the three paired plans in order.",
      "Use a large diagram card, a sound card, a review mat, and an upload mat. Read the entire scene and the cards in order without placing either item on a mat. Record a deliberate selection before feedback.",
    ]),

    {
      id: "sel-35-listening-draw", title: "Make a listen-back and a question",
      skillId: listening, type: "draw", phase: "independent_practice", difficulty: "core",
      tags: ["context:spoken-team-planning"],
      assetRefs: ["listen-back"],
      evidenceClaim: { demand: "independent_generation", note: "The learner generates a listen-back that preserves the proposal and a focused question that addresses its unresolved location." },
      prompt: `${participation}

At a community model show, Eli says, “Please move the tall model away from the doorway before visitors arrive. There are two open spaces.”

Use drawings, arrows, symbols, or short words to show Eli's request in the first space and a listen-back in the second. In the third space, make a question that checks what the team still needs to decide.`,
      rubric: rubric(
        ["accurate-request", "Communicate the main action and timing in a listen-back.",
          "Records an unrelated action or leaves the request unrepresented.",
          "Shows moving the tall model away from the doorway but leaves out the timing.",
          "Shows moving the tall model away from the doorway before visitors arrive."],
        ["location-check", "Communicate a question that resolves the remaining location detail.",
          "Offers no question or asks about an unrelated detail.",
          "Signals uncertainty about the new location but does not ask which space to use.",
          "Asks or clearly signals which of the two available spaces Eli means."]),
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
        variants: {
          SUPPORTED: {
            prompt: `${participation}

At a community model show, Eli says, “Please move the tall model away from the doorway before visitors arrive. There are two open spaces.”

Work through the organizer one space at a time. Show Eli's message, then show it back with your own marks, symbols, or words. Make one question about a detail the team still needs.`,
            responseMode: "drawing",
            supports: ["keep Eli's full message available", "use the blank three-space organizer with extra time"],
          },
        },
      },
    },
  ],
};

export const sel35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: date,
  standards: [feelings, listening, decisions],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Fictional scenarios teach recognizing named feelings and reported body clues, listening back and clarifying, and checking consequences and permission before acting.",
});
