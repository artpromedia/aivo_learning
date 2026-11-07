/** Harmony Grades 9–12. Fictional scenarios support practice without personal disclosure. */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

const OPTIONS = "casel.rdm.evaluate.9";
const COLLABORATION = "casel.rs.collab.10";
const SYSTEMS = "casel.soa.systems.11";
const CIVIC = "casel.rdm.civic.12";
const DATE = "2026-11-07T00:00:00Z";
const PARTICIPATION = "This is fictional practice. You can pass, request a pause or ask to review the situation again.";
const CLASSROOM = "classroom_and_group_work";
const CLUB = "teams_clubs_and_performances";
const COMMUNITY = "community_and_public_places";
const ONLINE = "online_chats_and_games";

function board(id: string, title: string, headings: [string, string, string]): Asset {
  const columns = headings.map((heading, index) => {
    const x = 16 + index * 162;
    return `<rect x="${x}" y="49" width="150" height="102" rx="7" fill="#e6f0f5" stroke="#31566e" stroke-width="2"/><text x="${x + 75}" y="73">${heading}</text><path d="M${x + 14} 97h122m-122 23h122" stroke="#51758a" stroke-width="1.5"/>`;
  }).join("");
  return {
    id,
    kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 506 169"><rect width="506" height="169" fill="#fff"/><g font-family="sans-serif" fill="#203647" text-anchor="middle" font-size="13"><text x="253" y="28" font-size="18" font-weight="bold">${title}</text>${columns}</g></svg>`,
    alt: `${title}. Three blank fields labeled ${headings[0]}, ${headings[1]}, and ${headings[2]}.`,
  };
}

type Criterion = [id: string, measure: string, emerging: string, developing: string, secure: string];

function rubric(first: Criterion, second: Criterion): Rubric {
  return { criteria: [first, second].map(([id, description, emerging, developing, secure]) => ({
    id,
    description,
    levels: [
      { score: 0, label: "Emerging", descriptor: emerging },
      { score: 1, label: "Developing", descriptor: developing },
      { score: 2, label: "Secure", descriptor: secure },
    ],
  })) };
}

function choices(correct: number, ...labels: string[]): Activity["choices"] {
  return labels.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === correct }));
}

type Directions = [standard: string, supported: string, lowVerbal: string, nonVerbal: string, facilitator: string];

function accessible(
  activity: Omit<Activity, "prompt" | "adaptations" | "tags">,
  setting: string,
  facts: string,
  [standard, supported, lowVerbal, nonVerbal, facilitator]: Directions,
): Activity {
  const prompt = (task: string) => `${PARTICIPATION}\n\n${facts}\n\n${task}`;
  const teachingFacts = activity.type === "narration" ? `${facts}\n\n${standard}` : facts;
  const adaptedPrompt = (cue: string) => `${PARTICIPATION}\n\n${teachingFacts}\n\n${cue}`;
  return {
    ...activity,
    tags: [`context:${setting}`],
    prompt: prompt(standard),
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: { prompt: adaptedPrompt(supported), responseMode: "selection", supports: ["show one decision at a time", "keep the evidence visible"] },
        LOW_VERBAL: { prompt: adaptedPrompt(lowVerbal), responseMode: "selection", supports: ["offer concise cue cards", "accept a nonspoken choice"] },
        NON_VERBAL: { prompt: adaptedPrompt(nonVerbal), responseMode: "selection", supports: ["fixed choice locations", "use the agreed point, gaze or switch signal"] },
        PRE_SYMBOLIC: { prompt: adaptedPrompt(`Facilitator: ${facilitator}`), responseMode: "selection", supports: ["large one-piece tactile cards", "allow the learner to stop or replay before deciding"] },
      },
    },
  };
}

function construct(
  activity: Omit<Activity, "prompt" | "adaptations" | "evidenceClaim" | "tags">,
  setting: string,
  facts: string,
  standard: string,
  supported: string,
): Activity {
  const prompt = (task: string) => `${PARTICIPATION}\n\n${facts}\n\n${task}`;
  return {
    ...activity,
    tags: [`context:${setting}`],
    prompt: prompt(standard),
    evidenceClaim: { demand: "independent_generation", note: "Score the learner's own record in this fictional case." },
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED"],
      variants: {
        SUPPORTED: { prompt: prompt(supported), responseMode: "drawing", supports: ["use the blank organizer", "keep the scenario and all figures visible"] },
      },
    },
  };
}

const draft: Omit<ContentPack, "review"> = {
  id: "sel-9-12-fall-2026",
  title: "Social and Emotional Learning · Grades 9–12 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "sel",
  gradeBand: "9",
  skillGraphRefs: ["casel-sel-3-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: DATE,
  defaultAdaptations: { extraThinkingTimeMs: 8000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: {
    STANDARD: { description: "Weigh evidence and consequences in fictional decisions, and draw or write a decision record.", supports: ["visible scenario facts", "blank evidence boards"], responseModes: ["selection", "drawing"] },
    SUPPORTED: { description: "Use the same facts while evaluating one condition or writing one field at a time.", supports: ["stepwise cues", "unchanged records for rereading"], responseModes: ["selection", "drawing"] },
    LOW_VERBAL: { description: "Compare records using concise cue cards and select an answer without a spoken defense.", supports: ["short neutral cues", "option replay"], responseModes: ["selection"] },
    NON_VERBAL: { description: "Use fixed option locations and an agreed access signal to compare evidence and act on a choice.", supports: ["fixed option order", "independent wait time"], responseModes: ["selection"] },
    PRE_SYMBOLIC: { description: "Work with a facilitator who presents the scenario through large cards or tactile representations and follows the learner's signal.", supports: ["one-piece cards", "neutral partner scanning"], responseModes: ["selection"] },
  },
  assets: [
    board("option-review", "Weigh a decision", ["Limit or value", "Evidence from each option", "Effect or tradeoff"]),
    board("team-record", "Make a shared work plan", ["Contribution", "Access or timing", "Check with the team"]),
    board("opportunity-chain", "Trace an access barrier", ["Rule or resource", "Who can use it", "Evidence to check"]),
    board("pilot-record", "Design a small community trial", ["Action and owner", "Consent and access", "Measure and review"]),
  ],
  activities: [
    accessible({
      id: "sel-912-options-teach", title: "Apply a limit before choosing", skillId: OPTIONS,
      type: "narration", phase: "instruction", difficulty: "intro", assetRefs: ["option-review"],
    }, CLUB, "A club can spend up to $60. The group requires an entrance with a ramp so everyone can reach the room. The $45 room has a ramp and holds 18 members. The $40 courtyard holds 25 but has stairs only. The club expects 17.", [
      "Record the ramp and budget requirements, then the capacity. The room meets all three. The courtyard has extra space but excludes a member who needs the ramp.",
      "Check budget, route and capacity one at a time. The $45 room stays inside the limit, has the ramp and fits 17.",
      "Both cost under $60. Room has ramp and fits 17. Courtyard misses the route.",
      "Follow the model as each requirement is paired with a fact. The room meets the ramp, budget and capacity checks.",
      "Use large labeled price, ramp and capacity cards. Model matching all three requirements to the room card, then show the missing route on the courtyard card.",
    ]),
    accessible({
      id: "sel-912-options-worked", title: "Work through requirements before comparing preferences", skillId: OPTIONS,
      type: "narration", phase: "guided_practice", difficulty: "intro", assetRefs: ["option-review"],
    }, CLUB, "Separate worked case. A design club needs an indoor table for eight members and can spend $25. A bright outdoor patio is free and seats ten. An indoor room costs $20 and seats eight. An indoor lounge costs $30 and seats twelve.", [
      "First mark indoor space, eight seats, and the $25 ceiling as requirements. The patio fails the indoor requirement even though it is free. The lounge fails the budget even though it has extra seats. The room passes all three, leaving $5. Choose the room, then record the tradeoff: the group gives up the patio's brightness and extra space to keep every agreed requirement. A preference cannot compensate for a failed requirement.",
      "Follow each requirement to a specific fact and rejected option. Then review why the remaining room works despite its tradeoff.",
      "Check indoor, seats, and budget. Follow each rejection and the room's $5 margin.",
      "Follow the complete worked comparison on three fixed requirement panels. Indicate one rejection or tradeoff to revisit.",
      "Read the full worked explanation. Model matching each option to three large requirement cards, showing its pass or failure and the remaining room's stated tradeoff.",
    ]),
    accessible({
      id: "sel-912-options-guided", title: "Check cost and access together", skillId: OPTIONS,
      type: "multiple_choice", phase: "guided_practice", difficulty: "core", assetRefs: ["option-review"],
      choices: choices(1, "Late studio", "Lunch workshop", "Costly remote"),
    }, CLUB, "A group can spend $30 and must finish by 3:20 because members take the school bus. The late studio costs $20 and ends at 4:00. The lunch workshop costs $25 and ends at 12:40. Remote editing costs $40 and ends at 3:00.", [
      "Choose an option that respects both constraints. Identify which constraint each other option misses.",
      "Mark which options cost at most $30. Check the end times for those options before choosing.",
      "Budget $30. End by 3:20. Pick an option meeting both.",
      "Pair each choice with a price and time. Use your signal when both requirements are met.",
      "Offer three wide plan cards with the prices and end times. Compare each to the two requirement cards and scan the plans neutrally.",
    ]),
    accessible({
      id: "sel-912-options-practice", title: "Check the whole record", skillId: OPTIONS,
      type: "tap", phase: "independent_practice", difficulty: "core",
      choices: choices(2, "Gym only", "Indoor live only", "Recorded + room"),
    }, CLUB, "A student expo must include people who can attend only online and people who need a quiet indoor place. The gym is in person and loud. An indoor live-only booth is quiet but has no online access. A captioned recording is available online, and a quiet room is also available under the same budget.", [
      "Choose the option that includes both groups, using the stated facts rather than assumptions about attendance.",
      "Compare one group at a time. Choose a plan that works for both.",
      "Quiet room and online access. Pick the plan with both.",
      "Match each access request to the options before signaling one plan.",
      "Place large cards for online access and a quiet room beside the three plans. Let the learner compare each pair before scanning the choices.",
    ]),
    construct({
      id: "sel-912-options-record", title: "Write or draw a decision record", skillId: OPTIONS,
      type: "draw", phase: "independent_practice", difficulty: "core", assetRefs: ["option-review"],
      rubric: rubric(
        ["constraints", "Use both the budget and the participation constraint.", "Ignores the given constraints.", "Checks one constraint with a stated fact.", "Selects Room Q using both the cost and ramp facts."],
        ["tradeoff", "Explain a cost or capacity tradeoff using the facts.", "Gives no evidence about cost or capacity.", "Mentions prices or room sizes without linking them to the decision.", "Explains either that Q has fewer spare seats but still fits 16, or that it costs $5 more while meeting the ramp requirement."],
      ),
    }, CLUB, "A student group of 16 needs an entrance with a ramp and has $55. Room Q costs $50, has a ramp and seats 18. Room R costs $45, has stairs and seats 30.",
    "Create a decision record with the choice, both reasons it qualifies, and one real tradeoff.", "Fill one field at a time. Show the cost and entrance evidence, then compare the seat counts for the 16 attendees."),
    accessible({
      id: "sel-912-options-check", title: "Identify the unanswered condition", skillId: OPTIONS,
      type: "multiple_choice", phase: "formative_check", difficulty: "core",
      choices: choices(0, "Step-free route?", "Poster font?", "Logo color?"),
    }, CLUB, "A venue is within budget and holds the group. The event requires a step-free route. The booking page gives the price, seats, fonts and logo colors but says nothing about the route.", [
      "Choose which question must be answered before deciding.",
      "Compare what is known with the conditions. Pick the missing fact that could change the choice.",
      "Price and seats known. Which required fact is missing?",
      "Find the condition with no matching fact. Signal that question.",
      "Read the facts and requirements separately. Leave a blank place beside any missing fact for the learner to identify.",
    ]),
    accessible({
      id: "sel-912-options-reteach", title: "Separate a preference from a requirement", skillId: OPTIONS,
      type: "narration", phase: "reteach", difficulty: "intro", assetRefs: ["option-review"],
    }, CLUB, "A rehearsal room needs space for 12. A bright room seats 10. A plain room seats 14. Both are available and accessible.", [
      "Brightness is a preference here. Capacity is a requirement. The plain room works even if the group likes the other room.",
      "Place 12 in the requirement field. Only the plain room can seat the group.",
      "Need 12 seats. Plain room has 14. Bright room has 10.",
      "Track the required seats before comparing decorations. The model chooses the plain room.",
      "Offer 12 fixed places on a large board and the two room cards. Model checking capacity first, then naming brightness as a tradeoff.",
    ]),
    accessible({
      id: "sel-912-options-transfer", title: "Choose an available public meeting plan", skillId: OPTIONS,
      type: "tap", phase: "transfer", difficulty: "stretch", choices: choices(2, "Outdoor only", "Inside, $18 fee", "Library, free"),
    }, COMMUNITY, "A volunteer meeting needs indoor seating and has $10. The covered plaza is outdoors and free. A café has indoor seating and an $18 group fee. The library offers a free indoor table.", [
      "Choose a meeting plan using the two given requirements.",
      "Compare the location and cost of each meeting place. Choose one meeting both needs.",
      "Indoors. Up to $10. Choose one.",
      "Compare the location and price cards for every option. Signal the matching plan.",
      "Use large indoor and outdoor markers and read each fee. Keep the options stable while scanning.",
    ]),
    accessible({
      id: "sel-912-options-assess", title: "Select a justified recommendation", skillId: OPTIONS,
      type: "multiple_choice", phase: "summative", difficulty: "core", choices: choices(2, "U: ready, no rail", "T: rail, over", "S: rail, in range"),
      rubric: rubric(
        ["access", "Identify the option with the required handrail.", "Selects the option missing the handrail.", "Identifies the rail requirement in an observed comparison.", "Selects an option that includes the handrail."],
        ["budget", "Select an option within the $60 budget.", "Selects the $70 option.", "Identifies the spending limit in a separate comparison.", "Selects S with a handrail and the $55 price."],
      ),
    }, CLUB, "A team requires a handrail on the route and can spend $60. Route S has a handrail and costs $55. Route T has a handrail and costs $70. Route U costs $50 and has no handrail.", [
      "Choose the recommendation that satisfies both requirements.",
      "Check the rail column first. Check each qualifying price before selecting.",
      "Handrail and $60 limit. Pick a complete match.",
      "Compare the two requirements with each option. Signal the matching report.",
      "Read the rail and price evidence in neutral order. Let the learner check both and choose a report.",
    ]),

    accessible({
      id: "sel-912-team-teach", title: "Match roles to different ways of working", skillId: COLLABORATION,
      type: "narration", phase: "instruction", difficulty: "intro", assetRefs: ["team-record"],
    }, CLASSROOM, "Lee can check facts after school through shared notes. Kai can sketch during class. The group needs a fact-checked diagram by Friday.", [
      "A workable plan lets Kai sketch during class and Lee leave fact notes afterward. They agree on a Thursday draft so both can verify the Friday version.",
      "Match each person to an available contribution. Use the Thursday draft to connect both contributions.",
      "Kai sketches in class. Lee adds fact notes later. Check together by Thursday.",
      "Trace each contribution to the shared Thursday review. Both roles affect the final work.",
      "Use two large role cards and a shared calendar card. Model placing both contributions before the Thursday review point.",
    ]),
    accessible({
      id: "sel-912-team-worked", title: "Work through a shared handoff and review", skillId: COLLABORATION,
      type: "narration", phase: "guided_practice", difficulty: "intro", assetRefs: ["team-record"],
    }, CLASSROOM, "Separate worked case. A group must submit a display on Friday. Noor can take measurements Tuesday. Pat can draw from written measurements Wednesday. Both can use a shared text draft Thursday. A live Tuesday call would exclude Pat.", [
      "Begin by asking both people to confirm the contributions they can make. Agree that Noor records and shares measurements Tuesday and Pat draws Wednesday. Add a Thursday shared-text review so both can correct the same version before Friday. This handoff connects different schedules without dropping either contribution. If the text link fails, send a readable copy and confirm both can comment before keeping the review time. The plan includes roles, an accessible handoff, and a way to repair it.",
      "Follow the request for agreement, Tuesday-to-Wednesday handoff, and joint Thursday check. Review why the live call would miss a contribution.",
      "Confirm roles. Share measurements. Build the drawing. Review together in usable text before Friday.",
      "Follow both contributions into the same final draft and the access check. Indicate a handoff or repair to revisit.",
      "Read the full model and use large role, date, and draft cards. Model asking both people, passing the written measurements, and checking the shared version before the deadline.",
    ]),
    accessible({
      id: "sel-912-team-guided", title: "Keep two contributions in the plan", skillId: COLLABORATION,
      type: "multiple_choice", phase: "guided_practice", difficulty: "core", assetRefs: ["team-record"], choices: choices(1, "Voice call only", "Write then review", "One person works"),
    }, CLASSROOM, "Dana can draft in writing today. Jo can review tomorrow and prefers written notes. A short script is due Friday. Write then review means Dana writes today, Jo adds written notes tomorrow, and both confirm changes in the shared draft. Voice call only requires a live call today. One person works assigns everything to Dana.", [
      "Choose a plan that includes both contributions and a way to confirm changes.",
      "Find one step Dana can do today. Match a second step to Jo's time and preference.",
      "Dana writes today. Jo reviews tomorrow. Pick a shared plan.",
      "Pair both role and timing cards with a plan. Signal one that keeps both roles.",
      "Offer two large role cards, one today card and one tomorrow card. Read all plans and scan without moving either role into place.",
    ]),
    accessible({
      id: "sel-912-team-practice", title: "Respond to a conflicting preference", skillId: COLLABORATION,
      type: "tap", phase: "independent_practice", difficulty: "core", choices: choices(2, "Ignore text notes", "Assign by vote", "Ask then agree"),
    }, CLASSROOM, "One teammate prefers to explain changes in a voice note. Another can review text only while traveling. The assignment permits a transcript. Ask then agree means asking whether a transcript lets both review the voice note, then agreeing how to exchange changes. Ignore text notes keeps only the recording. Assign by vote picks a format without checking access.", [
      "Choose how to confirm that a shared review can include both teammates.",
      "Look for a way to preserve both contributions. Pick the option that checks agreement before assigning.",
      "Voice note and text review. Choose a way to include both.",
      "Compare both access needs with each response. Signal the plan that checks preferences.",
      "Use one recording card and one text card. Present the option records neutrally and let the learner indicate a shared response.",
    ]),
    construct({
      id: "sel-912-team-plan", title: "Create a shared role and review plan", skillId: COLLABORATION,
      type: "draw", phase: "independent_practice", difficulty: "core", assetRefs: ["team-record"],
      rubric: rubric(
        ["roles", "Offer roles that fit both people and the task.", "Excludes a teammate or ignores both stated availability windows.", "Offers one feasible role.", "Uses both drawing and fact notes in the group's timeline."],
        ["confirmation", "Give both teammates a way to agree or request a change.", "Assumes agreement.", "Names a check-in without a way both can use it.", "Proposes an accessible shared check and a way to revise responsibilities."],
      ),
    }, CLASSROOM, "A partner team needs a captioned poster Friday. Ari can draw Wednesday. Ren can add fact notes Thursday and reads shared text. Both can view the poster before submission.",
    "Design a role plan with a shared review and a way either partner can suggest a change.", "Place each contribution in the organizer. Then draw or write how both partners will check and change the plan before Friday."),
    accessible({
      id: "sel-912-team-check", title: "Find who is missing from the handoff", skillId: COLLABORATION,
      type: "multiple_choice", phase: "formative_check", difficulty: "core", choices: choices(0, "Invite final check", "Skip review", "Replace partner"),
    }, CLASSROOM, "Two partners split research and graphics. Only the person who made the graphic was given the draft link. Both had agreed to review before submission.", [
      "Choose the next action that restores the agreed review.",
      "Compare the planned review with who has access. Choose what to repair.",
      "Both agreed to review. One has the link. What next?",
      "Point to the missing handoff, then signal an action to restore it.",
      "Use two team markers and one draft link card. Explain who has the link and read all proposed next actions without changing the layout.",
    ]),
    accessible({
      id: "sel-912-team-reteach", title: "Build a usable review instead of assigning blame", skillId: COLLABORATION,
      type: "narration", phase: "reteach", difficulty: "intro", assetRefs: ["team-record"],
    }, CLASSROOM, "A teammate's draft is late because their edit link did not open. The other teammate can send a shared-text copy. Both still have time to check it.", [
      "Name the access barrier and agree on the new format. Send the text, then verify both can use it before setting the review time.",
      "First share the text copy. Then check both can read and comment before setting a review time.",
      "Link failed. Share text. Both check the draft.",
      "Track the new copy to both team cards. The model adds a shared check before choosing a deadline.",
      "Use one blocked-link card and one shared-text card. Model checking access with both teammates before making the schedule.",
    ]),
    accessible({
      id: "sel-912-team-transfer", title: "Coordinate a volunteer display", skillId: COLLABORATION,
      type: "tap", phase: "transfer", difficulty: "stretch", choices: choices(1, "Setup call only", "Notes + layout", "Leave one out"),
    }, COMMUNITY, "A volunteer can measure a table on Tuesday. A second volunteer can review a drawing Wednesday by text. The community center needs a layout on Thursday. Notes + layout records the Tuesday measurements, shares a drawing for Wednesday text review, and gives both people a final check before Thursday. Setup call only requires both on a Tuesday call. Leave one out omits the text reviewer.", [
      "Select a plan that uses both contributions and gives both people a way to check the final layout.",
      "Match the measurement and drawing review to their available days.",
      "Measure Tuesday. Review text Wednesday. Choose a usable plan.",
      "Compare both availability cards and the final deadline before choosing.",
      "Offer a measuring card, a drawing card and three date markers. Let the learner compare the proposed handoffs before scanning.",
    ]),
    accessible({
      id: "sel-912-team-assess", title: "Choose a role plan and a check", skillId: COLLABORATION,
      type: "multiple_choice", phase: "summative", difficulty: "core", choices: choices(2, "Roles, no review", "One role, review", "Two roles + check"),
      rubric: rubric(
        ["contributions", "Select a feasible plan using both contributions.", "Assigns work to one person only.", "Identifies both contributions in an observed comparison.", "Chooses a plan using both the script and illustration roles."],
        ["feedback", "Include a shared way to check and request changes.", "Chooses a plan with no shared check.", "Names a check in a separate response without both roles.", "Chooses the shared-text check open to both participants."],
      ),
    }, CLASSROOM, "Nico can draft a short script. Sal can illustrate it. Both can use shared text to check the draft and ask for changes before submission. Compare these records: Roles, no review uses both roles and submits immediately. One role, review assigns the whole task to Nico and shares a draft. Two roles + check uses both roles and a shared text review.", [
      "Select the record that includes both teammates' work and the way they agreed to verify it.",
      "Check both roles first. Then check who can see the draft and request changes.",
      "Two contributions and shared review. Which plan has both?",
      "Match two contribution cards and the review card to each record. Signal one complete record.",
      "Read each full record. Offer two role markers and a shared review marker for the learner to compare before scanning.",
    ]),

    accessible({
      id: "sel-912-systems-teach", title: "Trace a rule to an access outcome", skillId: SYSTEMS,
      type: "narration", phase: "instruction", difficulty: "intro", assetRefs: ["opportunity-chain"],
    }, CLASSROOM, "A workshop notice is posted only in a room used by one class. Twelve students use the room daily and 18 do not. Sign-ups are 8 of 12 from the first group and 3 of 18 from the second.", [
      "Trace how the posting rule changes who is likely to see the notice. The rates differ. They do not tell us why any individual decided whether to join.",
      "Separate rule, exposure and sign-ups. Posting in one room may make the notice harder to see for the other group.",
      "One room gets the notice. More students there sign up. Check who saw it.",
      "Compare both group cards and their access to the notice. Follow the model from the rule to possible exposure.",
      "Use two group markers and one notice card. Model placing the notice where only one group regularly goes. Read both counts and distinguish the possible barrier from individual motives.",
    ]),
    accessible({
      id: "sel-912-systems-worked", title: "Work through a rule-to-opportunity explanation", skillId: SYSTEMS,
      type: "narration", phase: "guided_practice", difficulty: "intro", assetRefs: ["opportunity-chain"],
    }, CLASSROOM, "Separate worked case. Ten students receive a club notice through an account they can open. Another ten are required to use accounts that are not active yet. Six of the first group and two of the second group sign up. The club can also send the same notice on paper.", [
      "Start with the account rule, not a judgment about the students. Trace the mechanism: an inactive account can block the notice, which can block a chance to sign up. With equal groups, 6 of 10 and 2 of 10 show different observed participation. They do not show any individual's interest or effort. Propose sending the same paper notice and checking who receives it before interpreting the sign-up difference as preference. This checks the possible access barrier while keeping the claim limited to the evidence.",
      "Follow the rule, possible blocked notice, and sign-up opportunity. Separate the observed counts from a claim about motives.",
      "Inactive accounts may block notice access. Follow the evidence and the paper-notice check before inferring interest.",
      "Follow the full rule-to-notice-to-opportunity chain. Indicate the evidence or limitation you want to review.",
      "Read the entire worked explanation. Use two large ten-place group panels and an account-access marker. Model the possible barrier and the paper check while stating that motives remain unknown.",
    ]),
    accessible({
      id: "sel-912-systems-guided", title: "Connect a schedule to participation", skillId: SYSTEMS,
      type: "multiple_choice", phase: "guided_practice", difficulty: "core", assetRefs: ["opportunity-chain"], choices: choices(1, "Attendance taste", "Bus time limits", "Equal access"),
    }, CLASSROOM, "A lab meeting ends at 4:20. The only school bus leaves at 4:05. Five of 20 students using the bus attend, compared with 12 of 20 who have another ride.", [
      "Choose the access explanation the schedule supports. Treat the rates as group evidence rather than individual motives.",
      "Compare the bus time with the meeting end. Identify which rule can limit attendance.",
      "Bus leaves first. Pick the access barrier.",
      "Put both time cards on a timeline and signal the explanation supported by their order.",
      "Use a wide timeline with one bus marker and one meeting-end marker. Read the counts and scan explanations without labeling any person.",
    ]),
    accessible({
      id: "sel-912-systems-practice", title: "Separate a mechanism from a claim about motives", skillId: SYSTEMS,
      type: "tap", phase: "independent_practice", difficulty: "core",
      choices: choices(2, "No interest", "Everyone saw it", "Notice gap likely"),
    }, CLASSROOM, "An equipment sign-up is shared through a class chat. Students outside the chat must hear about it from a classmate. Four of 16 outside the chat sign up, compared with 10 of 16 in it.", [
      "Choose a conclusion that links the notice channel to a possible access difference.",
      "Separate what the record says about who receives the notice from what it cannot tell you about interests.",
      "Chat gets notice. Others may miss it. Pick the supported conclusion.",
      "Compare the direct and indirect routes to the notice. Signal the conclusion that follows.",
      "Offer two large path cards, one labeled chat and one classmate. Read both rates and let the learner choose a conclusion without guessing any person's reason.",
    ]),
    construct({
      id: "sel-912-systems-map", title: "Map a possible barrier and a way to check it", skillId: SYSTEMS,
      type: "draw", phase: "independent_practice", difficulty: "core", assetRefs: ["opportunity-chain"],
      rubric: rubric(
        ["pathway", "Connect the booking rule to a possible access difference.", "Makes an unsupported claim about students' motives.", "Names the rule or participation difference without linking them.", "Connects the lunch-only desk to students unable to reach it."],
        ["evidence", "Propose evidence that would test the explanation.", "Treats the sign-up counts as proof of every student's reason.", "Asks for more information without specifying what.", "Proposes checking desk access or comparing sign-ups after a second booking window."],
      ),
    }, CLASSROOM, "A recording booth can be booked only at a desk open at lunch. Seven of 15 students with lunch on campus book it. Two of 15 students assigned lunch off campus book it.",
    "Build a three-part map showing the rule, a possible barrier and a check that could distinguish the explanation from other causes.", "Fill the rule, access and evidence fields in order. Keep both groups' counts and the desk hours in view."),
    accessible({
      id: "sel-912-systems-check", title: "Compare rates with different group sizes", skillId: SYSTEMS,
      type: "multiple_choice", phase: "formative_check", difficulty: "core", choices: choices(1, "8 is always more", "Both at half", "First at one-fourth"),
    }, CLASSROOM, "A signup site records 8 participants out of 16 who had a school device and 4 out of 8 who used a shared device.", [
      "Choose the comparison of participation rates supported by the counts.",
      "Compare each count to its own group size. Pick the record with the correct fractions.",
      "8 of 16. 4 of 8. Match the rates.",
      "Use the two denominators before selecting a comparison.",
      "Offer large 16-space and 8-space strips with the counted spaces marked. Read both groups and scan the rate claims.",
    ]),
    accessible({
      id: "sel-912-systems-reteach", title: "Check the rule before judging the person", skillId: SYSTEMS,
      type: "narration", phase: "reteach", difficulty: "intro", assetRefs: ["opportunity-chain"],
    }, CLASSROOM, "A portfolio is accepted only through a large upload. Some students use connections that time out before it finishes. The school considers accepting a smaller file or an offline copy.", [
      "The upload rule can block otherwise prepared students. A second submission route tests the barrier without assuming who worked harder.",
      "Start with the rule, then the timeout. The model adds a second route and checks whether more students can submit.",
      "Large upload times out. Offer smaller file or offline copy. Compare access.",
      "Track two submission routes to the same finished portfolio. Keep the task requirement separate from the upload method.",
      "Use a large file card and two route strips. Model the first route stopping at a timeout and the second route reaching the same submission point.",
    ]),
    accessible({
      id: "sel-912-systems-transfer", title: "Check who can see a digital announcement", skillId: SYSTEMS,
      type: "tap", phase: "transfer", difficulty: "stretch", choices: choices(0, "Check reach first", "Assume disinterest", "Count posts only"),
    }, ONLINE, "A game club posts event details in a moderator-only channel by mistake. Moderators reply. Regular members do not reply. The channel settings say regular members cannot see the post.", [
      "Choose the first action that tests the effect of the channel rule on participation.",
      "Check which group can read the announcement. Choose what to verify before comparing replies.",
      "Regular members cannot see it. Pick a useful first check.",
      "Follow the visibility setting to each group and signal the first step.",
      "Use two group cards and a visibility card. Read the rule and scan the proposed actions without guessing members' motives.",
    ]),
    accessible({
      id: "sel-912-systems-assess", title: "Choose a supported barrier hypothesis", skillId: SYSTEMS,
      type: "multiple_choice", phase: "summative", difficulty: "core", choices: choices(2, "Motives are known", "Rates match", "Test time barrier"),
      rubric: rubric(
        ["comparison", "Compare the rates and identify the rule that may affect access.", "Treats unequal rates as equal or guesses motives.", "Identifies the rate difference without using the time rule.", "Connects the deadline to a plausible barrier supported by the rates."],
        ["next-check", "Select a check that could test the barrier.", "Treats the first counts as final proof.", "Calls for more information without linking it to access.", "Selects testing an additional response time before claiming the cause."],
      ),
    }, CLASSROOM, "A survey closes at 2:00. One class is in an offsite placement until 2:20. Responses are 3 of 12 in that class and 9 of 12 in a class on campus. The 'Test time barrier' record proposes a second response window and comparing group rates.", [
      "Select the conclusion and next check that fit the evidence.",
      "Compare the deadlines and response rates. Choose a record that can test the reason for the difference.",
      "One class gets back after close. Choose a way to test the barrier.",
      "Match the two time cards and rates to a record. Signal one supported check.",
      "Offer a closing marker and a return marker. Read both rate cards, then scan each conclusion and next step.",
    ]),

    accessible({
      id: "sel-912-civic-teach", title: "Choose a small action and a check", skillId: CIVIC,
      type: "narration", phase: "instruction", difficulty: "intro", assetRefs: ["pilot-record"],
    }, COMMUNITY, "A center has quiet study space, but its schedule is hard to find. Students suggest a large-print sign and a text copy. The center can try both for one week.", [
      "Agree with the center on the signs and a review date. Ask visitors whether they found the schedule, with participation optional. Use the result to decide what to revise.",
      "Record the two formats and who places them. Add an optional way to ask whether the schedule was easy to find.",
      "Try large print and text for one week. Ask if visitors found the schedule.",
      "Track the action, access choice and review day. The model keeps visitor feedback optional.",
      "Use large sign and text cards and a one-week timeline. Model placing both, then show a separate optional feedback card.",
    ]),
    accessible({
      id: "sel-912-civic-worked", title: "Work through a small trial and a review decision", skillId: CIVIC,
      type: "narration", phase: "guided_practice", difficulty: "intro", assetRefs: ["pilot-record"],
    }, COMMUNITY, "Separate worked case. A youth center manager approves a one-week trial of clearer signs to a quiet room. A volunteer team can place one large-print sign and a text version on the center's page. The manager will review the trial with them Friday. Visitors may answer an anonymous optional question about whether they found the room.", [
      "Agree on the action and owner first: volunteers prepare the two versions and the manager approves placement. Ask the same optional question before and during the trial, ‘Did you find the quiet room without asking for directions?’ Suppose 2 of 5 respondents say yes before and 4 of 5 during the trial. That is an improvement among these small samples, not proof that every visitor benefited or that the signs alone caused the change. At Friday's review, keep useful features, ask about remaining barriers, and choose a revision with the manager. The measure fits the goal because it checks finding the room, rather than counting sign colors.",
      "Follow permission, assigned action, the goal-linked question, and the Friday review. Compare the two small samples without overgeneralizing.",
      "Approve the trial. Ask the finding-the-room question. Review 2 of 5 and 4 of 5, keep limits, and revise.",
      "Follow the trial and its exact feedback question through the review decision. Indicate the goal, sample limit, or next step to hear again.",
      "Read the complete worked trial. Model permission, two sign formats, optional anonymous feedback, and Friday review on large fixed panels. Use two five-place sample strips and explain the limit before showing the revision decision.",
    ]),
    accessible({
      id: "sel-912-civic-guided", title: "Plan feedback that fits the goal", skillId: CIVIC,
      type: "multiple_choice", phase: "guided_practice", difficulty: "core", assetRefs: ["pilot-record"], choices: choices(1, "Count ink colors", "Check found desk", "Collect names"),
    }, COMMUNITY, "A library posts directions in two formats for a week. The aim is to help visitors find a desk. The library wants anonymous optional feedback.", [
      "Choose a measure that fits the aim and the agreed feedback rules.",
      "Compare what each measure records. Choose one that checks finding the desk without requiring names.",
      "Did people find the desk? Keep feedback optional and anonymous.",
      "Pair the goal with each measurement card. Signal the matching measure.",
      "Offer one goal card and three measure cards. Read them all and let the learner compare their fit without collecting personal data.",
    ]),
    accessible({
      id: "sel-912-civic-practice", title: "Choose an action within the team's authority", skillId: CIVIC,
      type: "tap", phase: "independent_practice", difficulty: "core", choices: choices(0, "Ask for pilot", "Move furniture", "Post visitor IDs"),
    }, COMMUNITY, "A student group proposes marking a clearer route to a hall. The center manager controls fixtures and signs. The group may propose a temporary test and gather anonymous optional feedback with permission.", [
      "Choose the first action that fits the team's authority and the privacy agreement.",
      "Identify who can authorize changes. Select a feasible, reversible first step.",
      "Manager controls signs. Choose a first step the team can take.",
      "Compare the team's authority card to each action. Signal the allowed next step.",
      "Offer team and manager cards and a temporary sign model. Read all three actions without moving any actual fixture.",
    ]),
    construct({
      id: "sel-912-civic-trial", title: "Design a short community trial", skillId: CIVIC,
      type: "draw", phase: "independent_practice", difficulty: "core", assetRefs: ["pilot-record"],
      rubric: rubric(
        ["action", "Define a feasible action, owner and time window.", "Offers no workable action or assumes ungranted authority.", "Names a format or owner without a review time.", "Proposes both approved formats, a responsible person and a one-week trial."],
        ["measure", "Choose a check that fits the goal and protects participation.", "Uses names or a measure unrelated to finding the desk.", "Suggests feedback without a clear question or participation choice.", "Uses optional anonymous feedback on whether the desk was easy to find and names a review point."],
      ),
    }, COMMUNITY, "The center manager permits a one-week trial of a large-print arrow and a text direction. The goal is to make a help desk easier to find. Visitors may decline to answer any feedback request.",
    "Create a trial card with an action, owner, review date and one optional anonymous measure.", "Fill the action field first. Then show who will set it up, the review date, and one optional anonymous measure of whether visitors found the desk."),
    accessible({
      id: "sel-912-civic-check", title: "Read a pilot result with a limit", skillId: CIVIC,
      type: "multiple_choice", phase: "formative_check", difficulty: "core", choices: choices(2, "Proof for everyone", "No one benefited", "Small trial signal"),
    }, COMMUNITY, "At the same time of day, 6 of 10 respondents found the desk before a sign trial and 8 of 10 found it during the trial. Respondents were anonymous and may have been different people.", [
      "Choose a summary that reports what changed while preserving the study limit.",
      "Compare 6 of 10 with 8 of 10. Check whether these counts prove why the difference happened.",
      "6 of 10, then 8 of 10. Choose a careful report.",
      "Pair the two count records and the sample limit. Signal the matching summary.",
      "Use two wide ten-space strips, with six and eight spaces marked. Read the sample limit before scanning the three summaries.",
    ]),
    accessible({
      id: "sel-912-civic-reteach", title: "Use feedback to revise a trial", skillId: CIVIC,
      type: "narration", phase: "reteach", difficulty: "intro", assetRefs: ["pilot-record"],
    }, COMMUNITY, "Two anonymous visitors found the arrow. A third said glare made the text hard to read. The manager permits moving the sign within the same hallway.", [
      "Keep the arrow that helped, move it to reduce glare, and check again. The next review should include the reason for moving it.",
      "Record what helped and what still blocked access. The model moves the sign and schedules another check.",
      "Arrow helped two. Glare blocked one. Move sign and check again.",
      "Track the sign from a glare marker to a clearer location. The model adds a new review.",
      "Offer a wide hallway map, a glare marker and a sign card. Model moving the sign within the allowed area and show the next review card.",
    ]),
    accessible({
      id: "sel-912-civic-transfer", title: "Run a low-cost school trial", skillId: CIVIC,
      type: "tap", phase: "transfer", difficulty: "stretch", choices: choices(1, "Count poster size", "Check bin sorting", "Require names"),
    }, CLASSROOM, "A class wants clearer labels for two recycling bins. The teacher approves a one-week trial. The aim is to reduce items in the wrong bin. Counts can be taken without identifying students.", [
      "Choose what to measure during the trial and review with the teacher.",
      "Find the measure tied to the goal. Use a method that avoids tracking individual students.",
      "Goal: fewer items in wrong bin. Choose a matching measure.",
      "Compare the goal card to the proposed measures. Signal one that fits.",
      "Offer two large bin cards and anonymous count cards. Let the learner compare the three measures to the goal.",
    ]),
    accessible({
      id: "sel-912-civic-assess", title: "Select an approved trial with a useful measure", skillId: CIVIC,
      type: "multiple_choice", phase: "summative", difficulty: "core", choices: choices(0, "Board + find rate", "Board + names", "Cabinet + rate"),
      rubric: rubric(
        ["scope", "Select an action within the approved test.", "Changes an unapproved fixture.", "Identifies the approved board in a separate comparison.", "Selects the approved schedule board as the trial action."],
        ["measure", "Choose a goal-linked measure that protects privacy.", "Collects names or uses an unrelated measure.", "Recognizes the privacy condition separately.", "Selects the anonymous rate of people who found the schedule."],
      ),
    }, COMMUNITY, "A center approves a temporary schedule board. The aim is to help visitors find the schedule. Feedback must be optional and anonymous. Board + find rate tracks the share who report finding the schedule. Board + names requires a name. Cabinet + rate moves a fixture the center did not approve.", [
      "Select the plan with both an approved action and a fitting feedback measure.",
      "Check whether the action is authorized. Then compare the measures with the goal and privacy agreement.",
      "Temporary board. Anonymous optional check. Choose the record with both.",
      "Pair the authorization and privacy cards with each plan. Signal the complete match.",
      "Read all three records and their measures. Let the learner use the two requirement cards before making an intentional selection.",
    ]),
  ],
};

export const sel912Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [OPTIONS, COLLABORATION, SYSTEMS, CIVIC],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Four fictional lessons practice evidence-based decisions, accessible collaboration, analysis of participation barriers and community trial design.",
});
