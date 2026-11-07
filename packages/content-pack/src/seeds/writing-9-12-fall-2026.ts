/** Sage high-school writing candidate. The curriculum owner's PR review is the review of record. */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, DifficultyLevel, Rubric } from "../types.js";

const argument = "ccss-writing.9.W.1";
const explain = "ccss-writing.10.W.2";
const revise = "ccss-writing.11.W.5";
const synthesize = "ccss-writing.12.W.8";
const date = "2026-11-06T00:00:00Z";

function plannerCard(
  id: string,
  title: string,
  labels: readonly [string, string, string],
  footer: string,
): Asset {
  const columns = labels.map((label, i) => {
    const left = 16 + i * 192;
    return `<rect x='${left}' y='41' width='176' height='83' rx='7' fill='#eef4f8' stroke='#2f5268'/>
      <text x='${left + 88}' y='64' text-anchor='middle' font-weight='bold'>${label}</text>
      <path d='M${left + 14} 84h148m-148 20h148' stroke='#61798a'/>`;
  }).join("");
  return {
    id,
    kind: "inline_svg",
    alt: `${title}. Three blank boxes from left to right: ${labels.join(", ")}. ${footer}`,
    src: `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 592 164'>
      <rect width='592' height='164' fill='#fafbfd'/>
      <g font-family='sans-serif' font-size='14' fill='#142d3e'>
        <text x='16' y='25' font-size='18' font-weight='bold'>${title}</text>
        ${columns}<text x='16' y='148'>${footer}</text>
      </g></svg>`,
  };
}

const argumentCard = plannerCard("hs-warrant", "Argument planner",
  ["Claim", "Evidence", "Reasoning"], "Which concern or limit changes the strength of the claim?");
const explanationCard = plannerCard("hs-explanation", "Explanation planner",
  ["Normal process", "Condition", "What changes"], "Use because, if, or when to show how the steps are related.");
const revisionCard = plannerCard("hs-audience", "Revision audit",
  ["Structure", "Evidence", "Style"], "After each change, note how the intended reader benefits.");
const sourceCard = plannerCard("hs-source-roles", "Source synthesis planner",
  ["Source A and limits", "Source B and limits", "Combined finding"], "Attribute each borrowed idea. Label your own inference.");

type Cues = readonly [
  supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string,
];
type Criterion = readonly [id: string, description: string, emerging: string, developing: string, secure: string];
type ReviewPhase = "guided_practice" | "independent_practice" | "formative_check" | "transfer" | "summative";

function rubric(...dimensions: Criterion[]): Rubric {
  return {
    criteria: dimensions.map(([id, description, emerging, developing, secure]) => ({
      id, description,
      levels: [
        { score: 0, label: "Emerging", descriptor: emerging },
        { score: 1, label: "Developing", descriptor: developing },
        { score: 2, label: "Secure", descriptor: secure },
      ],
    })),
  };
}

function sourcePrompt(source: string, cue: string): string {
  return `${source}\n\n${cue}`;
}

function access(source: string, [supported, low, nonverbal, tactile]: Cues): NonNullable<Activity["adaptations"]> {
  return {
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
    variants: {
      SUPPORTED: {
        prompt: sourcePrompt(source, supported), responseMode: "selection",
        supports: ["leave all source text available", "separate the decision into its component checks"],
      },
      LOW_VERBAL: {
        prompt: sourcePrompt(source, low), responseMode: "selection",
        supports: ["read source text in short chunks", "give time to review the full alternatives"],
      },
      NON_VERBAL: {
        prompt: sourcePrompt(source, nonverbal), responseMode: "selection",
        supports: ["fixed order and position for all options", "accept a deliberate point, gaze, or confirmed partner scan"],
      },
      PRE_SYMBOLIC: {
        prompt: sourcePrompt(source, `Facilitator: ${tactile}`), responseMode: "selection",
        supports: ["large sturdy mats with attached textures", "use the learner's established confirmation signal"],
      },
    },
  };
}

interface Content {
  id: string;
  skillId: string;
  title: string;
  asset: Asset;
  family: string;
  source: string;
  prompt: string;
}

function model(item: Content, phase: "instruction" | "guided_practice" | "reteach", cues: Cues): Activity {
  return {
    id: item.id, skillId: item.skillId, title: item.title, type: "narration", phase, difficulty: "intro",
    prompt: sourcePrompt(item.source, item.prompt),
    assetRefs: [item.asset.id], tags: [`context:${item.family}`],
    adaptations: access(sourcePrompt(item.source, item.prompt), cues),
    evidenceClaim: { demand: "unscored_expression", note: "Follow a worked writing decision and indicate which part to revisit." },
  };
}

interface Review extends Content {
  phase: ReviewPhase;
  options: readonly [string, string, string];
  key: 0 | 1 | 2;
  note: string;
  difficulty?: DifficultyLevel;
  rubric?: Rubric;
}

function check(item: Review, cues: Cues): Activity {
  return {
    id: item.id, skillId: item.skillId, title: item.title,
    type: item.phase === "summative" ? "tap" : "multiple_choice", phase: item.phase,
    difficulty: item.difficulty ?? "core", prompt: sourcePrompt(item.source, item.prompt),
    assetRefs: [item.asset.id], tags: [`context:${item.family}`],
    choices: item.options.map((label, i) => ({ id: `option-${i + 1}`, label, correct: i === item.key })),
    adaptations: access(item.source, cues),
    ...(item.rubric ? { rubric: item.rubric } : {}),
    evidenceClaim: { demand: "recognition", note: item.note },
  };
}

function compose(
  item: Content, phase: "independent_practice" | "summative", supported: string,
  scoring: Rubric, evidenceNote: string,
): Activity {
  return {
    id: item.id, skillId: item.skillId, title: item.title, type: "draw", phase, difficulty: "core",
    prompt: sourcePrompt(item.source, item.prompt),
    assetRefs: [item.asset.id], tags: [`context:${item.family}`], rubric: scoring,
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED"],
      variants: {
        SUPPORTED: {
          prompt: sourcePrompt(item.source, supported), responseMode: "drawing",
          supports: ["leave the source and empty planner available", "offer pauses between planning, drafting, and checking"],
        },
      },
    },
    evidenceClaim: { demand: "independent_generation", note: evidenceNote },
  };
}

const studioPilot = "Practice case. The student publication asks whether the media lab should test a later closing on Tuesdays. In a four-Tuesday trial, 18 students used the extra half hour. Eleven checked in after the usual closing time. A supervisor was scheduled and the lab closed at the posted time on all four dates. The lab's new wall color is blue. The trial does not give data for other days.";
const studioRecords = studioPilot + " Draft A: ‘Continue Tuesdays for another month. Eleven students arrived after the old cutoff, so that added time reached students who would otherwise have found the lab closed. One more month lets us check whether that pattern lasts.’ Draft B: ‘Extend every weekday permanently. Eleven arrived late on Tuesdays, so demand must be the same every day.’ Draft C: ‘Continue Tuesdays. The blue walls show students need more time.’";
const booking = "Practice case. A community tool library receives an online request. Its calendar creates a 20-minute hold that blocks other requests for the same kit and time. Staff check eligibility. If staff approve before the deadline, the hold becomes a reservation. An unapproved hold expires and releases the slot. A confirmed reservation stays booked until the borrower cancels.";
const bookingPlans = booking + " Plan A: ‘Approval confirms a slot. A request becomes a hold first. Some requests expire.’ Plan B: ‘Request → temporary hold. Approval before the deadline confirms the slot. Without timely approval, expiration makes the slot available.’ Plan C: ‘Request → confirmed slot. Eligibility is checked only after the slot has been released.’";
const repairBrief = "Practice case. A theater manager writes to ticket holders about the lift for the upper balcony. Facilities reports it will be out of service on Friday. Ground-level seats are available, with exchanges at the ticket desk before 6 p.m. The draft reads: ‘Our infrastructure update is experiencing service impacts. Contact us at some point. By the way, Friday balcony access by lift is affected.’ Readers need to decide whether to exchange their tickets before arriving.";
const repairOptions = repairBrief + " Version A: ‘Balcony infrastructure will be operationally impaired. We value your patience.’ Version B: ‘On Friday the balcony lift is unavailable. Exchange balcony tickets for ground-level seats at the ticket desk before 6 p.m.’ Version C: ‘The balcony will be closed Friday. All tickets must be exchanged immediately.’";
const refillSources = "Practice research packet. Question: What does the refill station pilot tell the student council? Source A: Facilities staff logged every refill recorded by the hallway station during the first ten school days. The counter registered 240 refills. It did not track unique users or changes in bottle purchases. Source B: A student newspaper interviewed eight lunchtime users. Five said the water fountain nearest their classrooms often had a line. Only lunchtime volunteers were interviewed.";
const refillPassages = refillSources + " Passage A: ‘The pilot eliminated 240 bottle purchases and solved hallway congestion, according to both sources.’ Passage B: ‘Facilities recorded 240 uses in ten school days, so every student used the station. The interviews were unnecessary.’ Passage C: ‘Facilities recorded 240 refills over ten school days. Five of eight volunteers interviewed at lunch mentioned lines at their nearest fountain. The station saw use, and those interviews suggest one reason it might be convenient. Neither source shows how many bottles were saved.’";

const draft: Omit<ContentPack, "review"> = {
  id: "writing-9-12-fall-2026",
  title: "Sage Writing: Grades 9–12",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "writing",
  gradeBand: "9",
  skillGraphRefs: ["ccss-writing-9-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: date,
  defaultAdaptations: { forceSubtitles: true, reducedMotion: true, extraThinkingTimeMs: 8000 },
  levelAdaptations: {
    STANDARD: {
      description: "Analyze supplied source records and produce original arguments, explanations, revisions, or syntheses.",
      supports: ["complete source records", "blank planners for drafting and comparison"], responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Use a blank planner and tackle one writing decision at a time. The learner supplies the wording and reasoning.",
      supports: ["separate planning and drafting", "pause and reread the unchanged source"], responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Use brief action cues to choose among complete draft passages. Record the resulting evidence as recognition.",
      supports: ["optional neutral read-aloud", "short choice labels keyed to full candidate drafts"], responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Compare writing choices through pointing, gaze, or a confirmed partner scan without requiring speech.",
      supports: ["stable choice locations", "paired read-aloud and print with unhurried review"], responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "Use full-size tactile planners and a facilitator's read-aloud of each candidate. Record intentional choices separately from authored writing.",
      supports: ["fixed textured dividers on a large board", "individual access signals without hand-over-hand prompting"], responseModes: ["selection", "pointing", "eye_gaze"],
    },
  },
  assets: [argumentCard, explanationCard, revisionCard, sourceCard],
  activities: [
    // Grade 9: make a claim, select relevant evidence, and warrant the scope.
    model({
      id: "w912-arg-model", skillId: argument, title: "Connect a claim to what the record supports",
      asset: argumentCard, family: "campus-access-trial", source: studioPilot,
      prompt: "Put a narrow claim in the first box: keep the Tuesday trial running for another month. Put the eleven after-cutoff arrivals in Evidence. Now add the link: those students arrived at a time the lab would normally have been closed. Four Tuesdays cannot show what would happen on other days. The wall color is accurate but irrelevant.",
    }, "instruction", [
      "Place the Tuesday-only claim, the eleven late arrivals, and the link to the usual cutoff in separate boxes. Then circle the limit on other days.",
      "Claim: extend the Tuesday trial. Evidence: eleven arrived after closing. Link: the extra time gave them access. Other days are unknown.",
      "Follow the three boxes as the partner places the claim, the late-arrival count, and the link. Indicate which part to hear again.",
      "Model the three parts on a full-size textured board. Read the claim, then the count and its link to the cutoff. Pause for the learner to signal a part to revisit.",
    ]),
    model({
      id: "w912-arg-worked", skillId: argument, title: "Work through a bounded claim and its warrant",
      asset: argumentCard, family: "campus-access-trial",
      source: "Separate worked case. A school print desk tried an extra hour after its usual Friday closing time for two weeks. Nine students arrived during that hour. The desk also received a new sign. No other weekdays were observed.",
      prompt: "First state a bounded claim: test the extra Friday hour for another month. Choose the nine arrivals as evidence, because they occurred after the old closing time. Write the warrant: those arrivals show that this window reached students the old schedule would have missed. The new sign is unrelated to whether the extra hour was used. Two Fridays do not establish demand on every weekday, so the conclusion calls for another Friday trial rather than a permanent daily extension. Now follow claim, evidence, and warrant in the empty planner.",
    }, "guided_practice", [
      "Pause after the claim, chosen fact, and warrant. Connect each to the worked case and review why the sign is irrelevant.",
      "Follow the nine arrivals into the Friday-only claim. Revisit why the next step stays a trial.",
      "Follow each stated link on three fixed panels. Signal the claim, fact, or warrant you want to revisit.",
      "Read the complete worked explanation in short portions. Model its three parts on a large fixed planner, including the limit on other days. Accept a request to replay any part.",
    ]),
    check({
      id: "w912-arg-guided", skillId: argument, title: "Select evidence that tests a claim",
      asset: argumentCard, family: "campus-access-trial", phase: "guided_practice", difficulty: "intro",
      source: studioPilot + " Target claim: the extra time reached students who could not enter at their arrival time under the old schedule.", prompt: "Which fact most directly tests the target claim?",
      options: ["Blue walls", "Eleven late arrivals", "Scheduled supervisor"], key: 1,
      note: "Recognizes evidence about access. The staffing detail could matter to a separate claim about feasibility.",
    }, [
      "Look at what the claim says about when students arrived. Choose the fact that directly addresses arrival relative to the cutoff.",
      "Claim: the extra time gave late arrivals access. Pick the fact that tests access.",
      "Ask which fact tests access for students arriving after the cutoff. Keep claim and options available during a neutral scan.",
      "Use full-size labeled claim and evidence mats. Read the claim about access for late arrivals and scan all three facts equally. Do not point to a preferred fact.",
    ]),
    check({
      id: "w912-arg-practice", skillId: argument, title: "Identify a claim with a warranted scope",
      asset: argumentCard, family: "campus-access-trial", phase: "independent_practice", source: studioRecords,
      prompt: "Which draft connects a relevant detail to a recommendation whose scope the trial can support?",
      options: ["Draft A", "Draft B", "Draft C"], key: 0,
      note: "Recognizes the combination of a relevant fact, a stated warrant, and a limited recommendation.",
    }, [
      "For each draft, find the recommendation and the reason. Check whether the reason supports all the days or only the day studied.",
      "Pick the draft that uses the relevant fact and stays within the trial's scope.",
      "Ask which draft connects a fact to a claim limited to what the trial can show. Scan each complete draft before accepting one choice.",
      "Read the three entire drafts on large fixed cards. Ask which connects evidence to a recommendation the trial supports. Give each draft equal time and let the learner select.",
    ]),
    compose({
      id: "w912-arg-compose", skillId: argument, title: "Write a limited recommendation",
      asset: argumentCard, family: "campus-access-trial",
      source: "Practice case. The student council is considering an extra bus stop for students finishing after-school activities. During a three-Thursday trial, 24 rides began at the new stop. Nineteen riders had checked out of an activity after the usual bus left. The extra stop added eight minutes to the route on each trial day. The bus signs were printed on waterproof paper. No rides were counted on other days.",
      prompt: "Write 100–150 words for the student council. Take a position on extending the Thursday trial. Use a relevant record and explain why it supports your position. Address the extra time on the route and state a limit on what the trial shows.",
    }, "independent_practice",
      "Use the empty planner for a position, a relevant record, and your explanation of their link. Write 100–150 words. Address the route time and say what the Thursday data cannot tell the council.",
      rubric(
        ["warrant", "Use a relevant fact and explain how it supports a clear claim.", "No position or relevant evidence is stated.", "A relevant fact accompanies a position but the link is implied or inaccurate.", "The position is clear and reasoning links the after-activity ridership or eight-minute cost to the recommendation."],
        ["qualification", "Weigh the cost and limit the conclusion.", "Leaves out both the route cost and the trial boundary.", "Addresses one or mentions both without explaining the implication.", "Addresses the eight-minute route cost and explains what a Thursday-only trial can support."],
      ), "The learner authors the reasoning and wording from the supplied record."),
    check({
      id: "w912-arg-check", skillId: argument, title: "Evaluate a fair reply to a counterclaim",
      asset: argumentCard, family: "campus-access-trial", phase: "formative_check",
      source: studioPilot + " A critic asks whether the later closing leaves the lab unsupervised. Reply A: ‘It can never cause staffing problems because students want more time.’ Reply B: ‘A supervisor covered the four trial dates. Continuing would still require confirmed staffing.’ Reply C: ‘Most after-cutoff users wanted the lab, so supervision is irrelevant.’",
      prompt: "Which reply addresses the critic with relevant evidence and keeps the conclusion within what was observed?",
      options: ["Reply A", "Reply B", "Reply C"], key: 1,
      note: "Recognizes a supported reply to a staffing objection rather than reasoning from student interest.",
    }, [
      "Find the critic's specific concern. Compare what each reply says about the four dates and about future coverage.",
      "Concern: supervision. Pick the reply that uses the staffing record and limits its claim.",
      "Read the critic's concern first. Scan the three complete replies and wait for a deliberate selection.",
      "Put the concern on one large card. Read the three replies with equal pauses. Ask which uses the record and stays within it.",
    ]),
    model({
      id: "w912-arg-reteach", skillId: argument, title: "Repair a claim that outruns the evidence",
      asset: argumentCard, family: "campus-access-trial", source: studioPilot,
      prompt: "The statement ‘Extend every weekday forever’ makes two jumps from the record: it changes the day and assumes the pattern will last. Underline the trial's four Tuesdays. Revise to ‘Continue the Tuesday trial next month while tracking demand and confirming staffing.’ Explain why that change makes the claim defensible.",
    }, "reteach", [
      "Mark the day and the number of weeks in the record. Compare the broad claim with a Tuesday-only trial extension.",
      "Four Tuesdays. Narrow the claim to Tuesdays. Keep collecting data before expanding.",
      "Follow the original claim and its narrower version on two fixed panels. Indicate the day or the time limit to revisit.",
      "Read the original and revised claims on large fixed cards. Trace the observed four Tuesdays and model how narrowing the claim changes what it asks for.",
    ]),
    check({
      id: "w912-arg-transfer", skillId: argument, title: "Judge a recommendation for a cooling station",
      asset: argumentCard, family: "market-cooling-pilot", phase: "transfer", difficulty: "stretch",
      source: "Practice case. A market tested a shaded water station for three hot Saturdays. Sixty visitors used it. The organizer did not count ordinary Saturdays. The station blocked a loading lane during setup. Plan A: make it permanent in the lane because the 60 uses prove all visitors need it. Plan B: stop the pilot because the lane was blocked once each setup. Plan C: repeat on hot Saturdays in a spot outside the loading lane and record use on ordinary days before expanding.",
      prompt: "Which plan uses the strongest available evidence, responds to the setup concern, and avoids an unsupported generalization?",
      options: ["Plan A", "Plan B", "Plan C"], key: 2,
      note: "Recognizes warranted scope and a response to practical counterevidence in a new context.",
    }, [
      "Check what the use count shows, then check the setup problem and the missing comparison. Choose the plan that addresses all three.",
      "Hot days only. Loading lane blocked. Pick a plan that uses both facts and checks the gap.",
      "Ask which plan uses the observed demand and responds to the lane problem without generalizing. Scan each complete plan.",
      "Use large fixed cards for observed use, lane access, and missing data. Read all three plans in order and wait for the learner to choose one.",
    ]),
    compose({
      id: "w912-arg-write-assessment", skillId: argument, title: "Write a position for the student publication",
      asset: argumentCard, family: "campus-access-trial",
      source: "Practice case. A school tested a quiet study room on three Wednesdays. Fourteen students used it across the trial. Nine completed a feedback card and seven of those nine said the room helped them finish work. A staff member missed a usual planning period to cover it. The feedback form did not reach students who never used the room.",
      prompt: "Write 120–160 words for the student publication. Recommend one next step for the room, support it with a specific record and a clear warrant, and address staffing and one limitation of the feedback.",
    }, "summative",
      "Record your proposed next step. Write 120–160 words connecting a specific fact to that step. Include the staffing concern and what the feedback sample cannot establish.",
      rubric(
        ["argument", "Make a recommendation and connect exact evidence to it.", "No clear recommendation or accurate relevant fact.", "Includes a recommendation and fact but leaves the reasoning implicit or overstates the record.", "Gives a clear recommendation and explains how an accurate count or feedback finding warrants it."],
        ["scope-and-objection", "Address staffing and qualify the feedback.", "Ignores both staffing and who responded.", "Addresses staffing or states a sampling limit.", "Weighs the planning-period cost and states why feedback from nine users cannot describe nonusers or the whole school."],
      ), "The learner produces an original argument. The record supplies facts and leaves the position and reasoning open."),
    check({
      id: "w912-arg-recognition", skillId: argument, title: "Recognize the most defensible editorial",
      asset: argumentCard, family: "campus-access-trial", phase: "summative",
      source: "Practice case. During a two-Friday trial, the media lab stayed open an extra 20 minutes. Thirteen students arrived after the old cutoff. The existing staff schedule covered both sessions. The lab floor was repainted. No other weekdays were tested. Editorial A: continue the Friday trial for another month, because the thirteen arrivals show that this window reached students who would otherwise have found the lab closed. Editorial B: extend every weekday permanently, because Friday arrivals prove daily demand. Editorial C: continue Fridays, because repainting the floor proves students need more time.",
      prompt: "Which editorial uses relevant evidence and states a claim whose scope it can defend?",
      options: ["Editorial A", "Editorial B", "Editorial C"], key: 0,
      note: "Recognition of a warranted argument. Independent wording and reasoning are evidenced in the separate writing task.",
      rubric: rubric(
        ["relevance", "Identify the draft that connects pertinent data to access.", "Selects repainting as evidence of demand or provides no usable choice.", "Selects arrival data but applies it to unobserved days.", "Chooses a draft that connects thirteen after-cutoff arrivals to Friday access."],
        ["scope", "Identify the bounded next step.", "The draft does not give a trial-based reason.", "The draft makes a permanent or weekday-wide change on Friday-only data.", "The draft recommends another month on Fridays."],
      ),
    }, [
      "Check that the fact bears on student access. Then check that the recommendation stays within the trial evidence.",
      "Pick the editorial with an access fact and a limited next step.",
      "Scan each editorial in full. Ask which links a relevant fact to a defensible recommendation.",
      "Read each complete draft evenly and offer three large neutral labels in order. Ask which uses evidence within the trial's scope.",
    ]),

    // Grade 10: plan and write an explanation of a process with a branch.
    model({
      id: "w912-exp-model", skillId: explain, title: "Organize a process around the decision point",
      asset: explanationCard, family: "reservation-workflow", source: booking,
      prompt: "Use the planner to separate the ordinary first step, the decision, and its two consequences. A request starts a hold, which keeps the slot temporarily unavailable. Next show the condition: if staff approve on time, the hold becomes a reservation. Otherwise the hold expires and the slot reopens. Explain how the same temporary hold can lead to different outcomes.",
    }, "instruction", [
      "Record the shared first step. Then compare the outcomes for approval on time and no approval before the deadline.",
      "Request makes a hold. Timely approval confirms. No approval before the deadline releases it.",
      "Follow the three boxes and the two results. Indicate which branch to hear again.",
      "On a full-size textured planner, model the shared hold in the first box and the approval decision in the middle. Read both outcomes in the last box and pause for a revisit signal.",
    ]),
    model({
      id: "w912-exp-worked", skillId: explain, title: "Work through a shared start and two outcomes",
      asset: explanationCard, family: "reservation-workflow",
      source: "Separate worked case. A recording booth request creates a fifteen-minute hold. The hold blocks another request for that time. A staff approval before the deadline confirms the booking. Without approval by the deadline, the hold expires and the time reopens.",
      prompt: "Put request and temporary hold in the first box, because both outcomes start there. Put approval before the deadline in the condition box. Draw one branch to confirmed booking and another to expiry without approval. Draft the explanation: ‘A request temporarily blocks the time so staff can check it. If approval arrives within fifteen minutes, the booking is confirmed. Otherwise the hold expires and the time becomes available again.’ The words if and otherwise connect the different outcomes to their conditions, so the reader does not assume every request passes through both endings.",
    }, "guided_practice", [
      "Follow the shared start, the approval condition, and each branch. Read the connected explanation after tracing both paths.",
      "One shared hold. Two possible endings. Follow if and otherwise in the worked explanation.",
      "Keep both branches visible while the partner reads the entire explanation. Indicate a condition or outcome to revisit.",
      "Read the full explanation and model its branches on a broad board. Keep both outcomes attached to the same hold and pause between the two conditions.",
    ]),
    check({
      id: "w912-exp-guided", skillId: explain, title: "Select a plan that links the steps",
      asset: explanationCard, family: "reservation-workflow", phase: "guided_practice", difficulty: "intro",
      source: bookingPlans, prompt: "Which plan follows the process in order and explains why the slot ends up reserved or open?",
      options: ["Plan A", "Plan B", "Plan C"], key: 1,
      note: "Recognizes a coherent sequence and explicitly connected branches.",
    }, [
      "Find the common starting step in each plan. Then check whether both outcomes have the condition that causes them.",
      "Look for the shared start, the decision, and both results. Pick a plan.",
      "Ask which plan gives the sequence and explains both endings. Scan each entire plan in a stable order.",
      "Trace the three blank planner sections. Read all three plans equally and ask which explains both outcomes in the correct sequence.",
    ]),
    check({
      id: "w912-exp-practice", skillId: explain, title: "Connect an exception to the right condition",
      asset: explanationCard, family: "reservation-workflow", phase: "independent_practice",
      source: "Practice case. At a school event, the check-in scanner confirms a registered name and prints a badge. If it cannot find the name, a clerk compares the confirmation message with the registration list. A confirmed match permits a manual badge. If the clerk finds no match, the visitor is directed to the registration desk. Line A: A failed scan prints a badge automatically. Line B: A failed scan always sends a visitor away. Line C: A failed scan starts a manual check. The result of that check decides whether the clerk issues a badge or sends the visitor to registration.",
      prompt: "Which sentence connects a failed scan to the two possible outcomes in the right order?",
      options: ["Line A", "Line B", "Line C"], key: 2,
      note: "Recognizes a sentence that distinguishes the initial exception from the subsequent decision.",
    }, [
      "Separate the failed scan from the clerk's check. Choose the line that connects both possible results to that second step.",
      "Scan fails. What happens next? Which line connects the check to both outcomes?",
      "Ask which line correctly connects a failed scan and the manual check to the outcomes. Scan all lines in full.",
      "Use two large fixed labels for scan and manual check. Read all three lines without gesturing at one answer. Wait for the learner's choice.",
    ]),
    compose({
      id: "w912-exp-compose", skillId: explain, title: "Explain why a booking changes state",
      asset: explanationCard, family: "reservation-workflow", source: booking,
      prompt: "Sketch a plan in the three boxes. Then write 120–170 words for a first-time borrower. Introduce the purpose of the hold, explain both paths from the request, and distinguish an expired hold from a canceled reservation. Use a condition or cause connector where it clarifies the process.",
    }, "independent_practice",
      "Fill the blank planner with the common first step and the two paths. Write 120–170 words for a first-time borrower explaining why the hold exists, when the paths divide, and how expiration differs from cancellation.",
      rubric(
        ["sequence-and-branches", "Present the common steps and branch at the correct decision.", "The explanation lacks a shared beginning or misstates both outcomes.", "The common steps are accurate but one outcome or condition is missing.", "Introduces the hold, explains why it blocks another request, and describes confirmation and expiration in the right order."],
        ["connections", "Make the causal and conditional links clear to the borrower.", "Lists terms without showing their relationship.", "Uses one accurate link but confuses expiration with cancellation.", "Uses accurate links to explain both outcomes and distinguishes expiration of a hold from cancellation of a reservation."],
      ), "The learner plans the structure and authors a connected explanation. The case provides process facts."),
    check({
      id: "w912-exp-check", skillId: explain, title: "Repair a transition that changes the meaning",
      asset: explanationCard, family: "reservation-workflow", phase: "formative_check",
      source: booking + " Draft line: ‘The library blocks the slot during a hold, therefore the borrower has a confirmed reservation.’ Revision A: ‘The library blocks the slot during a hold, but approval before the deadline is required to confirm it.’ Revision B: ‘The library confirms the slot so a hold expires.’ Revision C: ‘The library blocks the slot after it expires.’",
      prompt: "Which replacement uses a transition that makes the relationship between hold and confirmation accurate?",
      options: ["Revision A", "Revision B", "Revision C"], key: 0,
      note: "Recognizes wording that marks a necessary condition rather than implying automatic confirmation.",
    }, [
      "Check whether the draft promises confirmation too early. Choose a transition that separates the hold from the approval requirement.",
      "A hold and confirmation are different stages. Pick the line that shows the condition.",
      "Ask which replacement shows the correct relationship. Read the complete lines with their connectors and let the learner select.",
      "Keep full-size hold and reservation labels separate. Read the draft and all three revisions at the same pace. Wait for a choice.",
    ]),
    model({
      id: "w912-exp-reteach", skillId: explain, title: "Build the branch before drafting",
      asset: explanationCard, family: "reservation-workflow", source: booking,
      prompt: "A draft says ‘A hold begins. It expires. Staff approve it.’ The facts appear in a line as if every request follows all three. Rewrite the plan: a hold begins. If staff approve in time, it becomes a reservation. If the deadline passes without approval, it expires. The two conditional clauses show the alternatives.",
    }, "reteach", [
      "Move the approval outcome and the expiration outcome to separate spaces. Say which condition goes with each outcome.",
      "One shared start. Two possible endings. Put each ending with its own if clause.",
      "Follow the two modeled branches and request a replay of either condition.",
      "Use one broad hold label and two outcome zones. Model the two routes aloud from the same hold, then pause so the learner can request either route again.",
    ]),
    check({
      id: "w912-exp-transfer", skillId: explain, title: "Plan an explanation of a library return",
      asset: explanationCard, family: "equipment-return-triage", phase: "transfer", difficulty: "stretch",
      source: "Practice case. Staff check every camera returned to a lending desk. A camera that works goes back on the shelf. A camera that fails is tagged for repair and stays out of circulation. After repair, staff test it again. Only a passing camera returns to the shelf. Outline A: list repairs, then say cameras are returned, without describing checks. Outline B: start with the return check, show the pass and fail paths, and explain how the retest reunites them if a repair succeeds. Outline C: start with the return check, then say all repaired cameras return automatically.",
      prompt: "Which outline preserves the sequence and explains why some returned cameras remain unavailable?",
      options: ["Outline A", "Outline B", "Outline C"], key: 1,
      note: "Recognizes the conditional structure and retest in a new explanatory context.",
    }, [
      "Trace a camera that passes and one that fails. Choose the outline that keeps both paths and the condition for a return.",
      "Return check, repair, retest. Pick the outline that connects these steps.",
      "Ask which outline explains both paths and the condition for going back on the shelf. Read the entire outlines.",
      "Use a large outline with three fixed sections. Read all candidate outlines equally. Ask which explains when a camera is available again.",
    ]),
    compose({
      id: "w912-exp-write-assessment", skillId: explain, title: "Explain how the equipment waitlist moves",
      asset: explanationCard, family: "reservation-workflow",
      source: "Practice case. Students may join a waitlist for a loan laptop. When one comes back, it first goes through an inspection. A failed inspection sends it to repair and makes no offer. A passing inspection triggers an offer to the first student on the list. That student has one school day to accept. If the offer expires, the next student receives it. An acceptance ends that offer sequence.",
      prompt: "Sketch the normal sequence and decision points. Write 130–180 words for a student joining the waitlist. Explain how inspection changes availability and how an expired offer moves to the next person. Make the sequence and relationships clear.",
    }, "summative",
      "Use the empty boxes to plan the return and inspection first, then the offer and response. Write 130–180 words. Explain what changes after a failed inspection, an acceptance, or a deadline missed.",
      rubric(
        ["organization", "Explain the laptop's path from return to offer and response.", "Omits the inspection or makes an offer before inspection.", "Starts in a coherent order but leaves out a major branch or how the offer moves.", "Starts at return and inspection, then accurately organizes repair, offer, acceptance, and expiration."],
        ["connections", "Use clear conditions and causes to explain the outcomes.", "Lists outcomes without linking them to conditions.", "Links one outcome accurately but misses another key relationship.", "Connects failed inspection to no offer, acceptance to an end, and expiration to the next person."],
      ), "The learner produces a written explanation from a blank plan and an original case description."),
    check({
      id: "w912-exp-recognition", skillId: explain, title: "Identify an explanation that serves its reader",
      asset: explanationCard, family: "reservation-workflow", phase: "summative",
      source: "Practice case. A venue opens free tickets at noon. A selected time is held for five minutes while the visitor enters a contact address. A successful submission confirms it. If five minutes pass without submission, the held spot returns to the list. Guide A: choose a time, submit within five minutes to confirm, and explain that an expired hold returns the slot to the list. Guide B: choose a time to confirm immediately and enter the address whenever convenient. Guide C: describe what happens on expiration first, then say all address submissions confirm a slot even after it returns to the list.",
      prompt: "Which guide orders the steps and explains both the confirmation and expiration conditions accurately?",
      options: ["Guide A", "Guide B", "Guide C"], key: 0,
      note: "Recognizes a sequence and accurately linked alternatives. Written explanation is assessed in a separate task.",
      rubric: rubric(
        ["sequence", "Recognize a guide with the correct process order.", "No guide is selected.", "Selects a guide that includes relevant events but presents the sequence incorrectly.", "Chooses a guide that starts with choosing a time and then explains submission and confirmation."],
        ["conditions", "Recognize the conditions for both outcomes.", "The guide omits or contradicts both time conditions.", "Recognizes one outcome while implying automatic or late confirmation.", "The guide ties confirmation to timely submission and reopening to the hold expiring."],
      ),
    }, [
      "Check the order first. Then compare what each guide says about submitting in time and missing the deadline.",
      "Pick the guide with the right order and both deadline outcomes.",
      "Ask for the guide with the correct sequence and conditions. Scan each guide in full before accepting a selection.",
      "Read all three guides on large fixed cards. Pause after each. Let the learner choose the one that explains the order and both conditions.",
    ]),

    // Grade 11: revise structure, evidence, and style for a specific reader.
    model({
      id: "w912-rev-model", skillId: revise, title: "Revise in the order the audience needs",
      asset: revisionCard, family: "public-access-notice", source: repairBrief,
      prompt: "First move the Friday lift outage into the lead, because readers need it to decide whether to change tickets. Add the confirmed exchange place and deadline so they can act. Replace ‘service impacts’ with ‘the lift is out of service’ so the reader knows exactly what is unavailable. Note each change in the corresponding audit box.",
    }, "instruction", [
      "Mark the reader's decision. Model moving the outage first, adding confirmed exchange details, and replacing the vague phrase.",
      "Lead with the outage. Add where and when to exchange. Name the lift clearly.",
      "Follow the lead, added detail, and plain wording on the audit board. Indicate a change to hear again.",
      "Read the draft and model changes using three full-size audit sections. In each, tell how the change helps the ticket holder decide or act.",
    ]),
    model({
      id: "w912-rev-worked", skillId: revise, title: "Work through an audience-centered rewrite",
      asset: revisionCard, family: "public-access-notice",
      source: "Separate worked case. Gallery visitors need to enter on Saturday between 2 and 4 p.m. The west entrance is closed during those hours, while the east entrance remains open. Draft: ‘A facilities development is in progress. Visitor circulation may be impacted. We welcome everyone as usual.’",
      prompt: "The visitors' immediate decision is where to enter. Move that action first: ‘Use the east entrance on Saturday from 2 to 4 p.m. The west entrance is closed during those hours.’ Annotate structure: the usable entrance leads, so readers can act. Annotate evidence: the exact day and hours prevent a claim that the entrance is closed all day. Annotate style: naming both entrances replaces vague ‘circulation’ language. Each edit has a stated effect for the same audience.",
    }, "guided_practice", [
      "Compare the original and revised notice. Follow the structure, evidence, and style annotations in separate boxes.",
      "Lead with the action. Preserve the exact hours. Name the entrances. Follow how each edit helps the reader.",
      "Read the two notices and each annotation in order. Indicate the edit or reader benefit to revisit.",
      "Read the entire worked rewrite and its three annotations. Use full-size paired panels for original and revised wording, then the audit board for each reader benefit.",
    ]),
    check({
      id: "w912-rev-guided", skillId: revise, title: "Choose a revision ticket holders can act on",
      asset: revisionCard, family: "public-access-notice", phase: "guided_practice", difficulty: "intro",
      source: repairOptions, prompt: "Which revision leads with the confirmed problem and gives an accurate action in direct language?",
      options: ["Version A", "Version B", "Version C"], key: 1,
      note: "Recognizes a revision that improves order, uses verified details, and names the action plainly.",
    }, [
      "Check the first sentence and then the exchange details. Compare the wording with what facilities actually confirmed.",
      "Pick the notice that names the outage, then gives the verified exchange instructions.",
      "Ask which notice helps ticket holders act on the confirmed information. Scan the complete options.",
      "Use three full-size candidate cards. Read each version without evaluating it. Ask which gives the confirmed issue and usable action.",
    ]),
    check({
      id: "w912-rev-practice", skillId: revise, title: "Match the revision note to the audience",
      asset: revisionCard, family: "public-access-notice", phase: "independent_practice",
      source: repairOptions + " The writer chose Version B. Note A: ‘I put the lift outage first so readers can decide about an exchange, added the confirmed desk and deadline so they can act, and named the lift to avoid vague language.’ Note B: ‘I added detail so facilities staff can plan the repair.’ Note C: ‘I used stronger words so readers will enjoy the show.’",
      prompt: "Which annotation explains how the actual changes help ticket holders make their decision?",
      options: ["Note A", "Note B", "Note C"], key: 0,
      note: "Recognizes an audience-based explanation of the structural, evidence, and wording changes.",
    }, [
      "Compare the original draft and Version B. Choose an annotation that names actual changes and explains their effect for these readers.",
      "Pick the note that links actual edits to what ticket holders need.",
      "Ask which annotation links the changes in Version B to the audience's decision. Read each annotation in full.",
      "Keep the original and revised notices accessible on separate boards. Read each note in order. Let the learner identify the one that fits the changes and reader.",
    ]),
    compose({
      id: "w912-rev-compose", skillId: revise, title: "Rewrite a notice for first-time participants",
      asset: revisionCard, family: "public-access-notice",
      source: "Practice case. The makerspace writes to students attending their first training. The loading entrance is closed during Monday's session. Participants should check in at the east desk by 4:15 p.m. Check-in staff will walk the group to the lab. Draft: ‘Due to site logistics, usual protocols are superseded. The session remains scheduled. People should make alternate arrangements and come to the facility.’ First-time participants need to know where to go, when, and what happens next.",
      prompt: "Revise the notice for first-time participants. Then annotate one structural change, one change that adds or corrects evidence, and one style change. Explain how each helps those readers. Keep the details the organizers confirmed.",
    }, "independent_practice",
      "Read the audience needs first. Write the revised notice. Use the three audit boxes to name a change in structure, evidence, and style and show how each helps first-time participants.",
      rubric(
        ["structure", "Put the needed action and sequence where first-time readers can find them.", "The notice gives no usable first action.", "Gives the check-in action but leaves its place in the sequence unclear.", "Leads with how to check in and tells what happens after arrival."],
        ["evidence", "Use the confirmed closure, desk, deadline, and guide information accurately.", "Omits or misstates most action details.", "Gives several accurate details but omits an important one.", "Accurately uses the closure, east desk, 4:15 deadline, and staff escort."],
        ["audience-style", "Use direct language and annotate all three kinds of changes for the audience.", "Keeps vague wording and gives no audience-based annotation.", "Makes the wording clearer or annotates some changes, but not all three.", "Uses direct wording and connects each of the three changes to a need of first-time participants."],
      ), "The learner revises the supplied draft and generates original audience-based annotations."),
    check({
      id: "w912-rev-check", skillId: revise, title: "Keep a verified fact when you shorten",
      asset: revisionCard, family: "public-access-notice", phase: "formative_check",
      source: repairBrief + " Three shortened first lines: A: ‘All balcony access has been canceled Friday.’ B: ‘Operational impacts are anticipated.’ C: ‘The balcony lift will be out of service Friday.’",
      prompt: "Which opening is concise without changing what facilities confirmed?",
      options: ["Opening A", "Opening B", "Opening C"], key: 2,
      note: "Recognizes plain wording that preserves the exact scope of the factual report.",
    }, [
      "Mark the exact equipment and day in the source. Choose an opening that keeps both without widening the claim.",
      "Pick the clear opening that keeps the exact fact.",
      "Ask which opening preserves the confirmed equipment and day. Scan all three without stressing a choice.",
      "Offer the facilities report and three large candidate cards. Read the source, then every opening neutrally. Wait for the learner's choice.",
    ]),
    model({
      id: "w912-rev-reteach", skillId: revise, title: "Separate the edit from its effect",
      asset: revisionCard, family: "public-access-notice", source: repairOptions,
      prompt: "An annotation says ‘I changed the opening because it sounds better.’ Name the specific edit and reader benefit: ‘I moved the lift outage into the opening so ticket holders can decide whether they need an exchange before arriving.’ Use the same pattern to explain why the confirmed deadline or direct wording helps.",
    }, "reteach", [
      "Compare ‘sounds better’ with the annotation that names an edit and the reader's decision. Model that pairing for the deadline.",
      "Name what moved. Name what the reader can do because of the move.",
      "Follow the vague note and the specific note. Indicate whether to hear the edit or the reader benefit again.",
      "Use two attached zones labeled Change and Reader benefit. Model the moved opening and its effect. Pause for the learner to choose which to revisit.",
    ]),
    check({
      id: "w912-rev-transfer", skillId: revise, title: "Edit an advisory for riders on the move",
      asset: revisionCard, family: "transit-advisory-edit", phase: "transfer", difficulty: "stretch",
      source: "Practice case. Route 18 riders need to find a temporary stop. The eastbound stop at Elm and Park is closed from 7 a.m. to noon. The temporary eastbound stop is one block east at Elm and Pine. Westbound stops are unchanged. Draft: ‘Operating changes apply today. Please be advised there may be alternate boarding in the area.’ Advisory A: put the affected direction, closure times, and replacement corner first using the street names. Advisory B: use the phrase ‘routing disruption’ and leave the replacement corner for staff. Advisory C: announce all stops at Elm and Park will close for the day.",
      prompt: "Which revision plan best helps riders find the right stop without overstating the closure?",
      options: ["Advisory A", "Advisory B", "Advisory C"], key: 0,
      note: "Recognizes a plan that changes organization, factual detail, and wording for a new audience.",
    }, [
      "Think of a rider deciding where to wait. Compare the first detail, the directions, and the scope in each plan.",
      "Pick the plan with clear action, exact time, and the correct stop.",
      "Ask which plan gives a rider enough confirmed information to find the stop. Scan the full plans.",
      "Read the route notice and each candidate plan with the same pacing. Ask which helps riders find the stop while keeping the exact closure.",
    ]),
    compose({
      id: "w912-rev-write-assessment", skillId: revise, title: "Revise a handoff for the next shift",
      asset: revisionCard, family: "public-access-notice",
      source: "Practice case. Staff at a community event use a handoff note during a shift change. At 5 p.m. the west check-in table closes. Arriving visitors should go to the east desk. Unclaimed name badges stay at the west table until a staff member carries them over at 5:15. Draft: ‘The activation timeline is nearing transition. Badges and arrivals require follow-up. The desk will operate as usual elsewhere.’ The incoming shift needs to direct arrivals immediately and tell people where their badges are.",
      prompt: "Rewrite the handoff for the incoming shift. Then write three short annotations that name one change each to structure, evidence, and style and explain how each helps those staff.",
    }, "summative",
      "Rewrite the handoff so the incoming shift can act. Use one audit box per annotation. Identify a change to structure, evidence, and style and link each to the staff's needs.",
      rubric(
        ["sequence", "Order the handoff by what the incoming shift must do.", "Gives no clear action or leads with unrelated text.", "Names the replacement desk but leaves the order of actions hard to follow.", "Leads with redirecting arrivals and then explains what happens to badges."],
        ["factual-precision", "Preserve the two locations and their distinct times.", "Misstates or omits most confirmed details.", "Uses both locations but confuses or omits a time or the badge movement.", "Accurately distinguishes 5 p.m. redirection to the east desk from the 5:15 badge transfer from the west table."],
        ["style-and-annotation", "Use direct wording and connect the three edits to staff needs.", "Keeps ambiguous wording or gives no audience-based annotations.", "Uses clearer wording but explains fewer than three relevant changes.", "Uses direct language and explains how a structure, evidence, and style change each helps staff act."],
      ), "The learner supplies a revised text and original annotations of the audience effects."),
    check({
      id: "w912-rev-recognition", skillId: revise, title: "Recognize a revision for deadline-focused readers",
      asset: revisionCard, family: "public-access-notice", phase: "summative",
      source: "Practice case. A message goes to applicants who need the last date and method for submitting a portfolio. The coordinator confirms applications are due Friday at 4 p.m. through the school portal. The draft opens with last year's participation numbers and says ‘complete delivery soon.’ Revision A: Keep the participation lead and add ‘deadline approaching.’ Revision B: Lead with the Friday 4 p.m. deadline and school portal, using the verb submit. Revision C: Lead with Friday at 4 p.m. and direct applicants to email the portfolio.",
      prompt: "Which plan makes the deadline easy to find and gives the correct, clear submission method?",
      options: ["Revision A", "Revision B", "Revision C"], key: 1,
      note: "Recognizes an audience-centered revision. Independent revision and annotation are evidenced separately.",
      rubric: rubric(
        ["lead", "Recognize an opening that prioritizes the applicant's deadline.", "No usable revision is selected.", "The selected plan mentions an approaching deadline but does not make it actionable.", "The selected plan leads with Friday at 4 p.m."],
        ["accuracy-and-style", "Recognize accurate submission details in direct wording.", "The selected plan gives no method.", "The selected plan gives a method but changes it to email.", "The selected plan tells applicants to submit through the school portal."],
      ),
    }, [
      "Check the location of the deadline, then check the submission method against the coordinator's information.",
      "Pick the plan with a clear deadline first and the correct submission method.",
      "Ask which plan makes the deadline and correct method easy to find. Read each full plan in order.",
      "Read the applicant's goal and three full candidate cards. Ask which gives both verified facts in an actionable order.",
    ]),

    // Grade 12: assess two sources, attribute paraphrases, and mark inference.
    model({
      id: "w912-src-model", skillId: synthesize, title: "Give each source an appropriate job",
      asset: sourceCard, family: "student-council-source-review", source: refillSources,
      prompt: "Use Source A to describe how much the station was used, because its counter covered every recorded refill during the period. Its limitation is that a refill is neither a unique person nor a measured bottle saving. Use Source B for reported user experience, because those students spoke about their reasons. Its small volunteer sample cannot describe all students. Combine the findings with attribution and label any explanation of convenience as an inference.",
    }, "instruction", [
      "Give each source a strength and a limit in its box. Then model a two-source statement that separates measured use from a possible reason.",
      "A measures refills. B gives eight users' accounts. Mark each limit before combining.",
      "Follow the source boxes and the combined finding. Indicate whether to hear a source strength, its limit, or the inference again.",
      "Model both sources on large fixed textured panels. Read a strength and limit for each before modeling an attributed combined statement.",
    ]),
    model({
      id: "w912-src-worked", skillId: synthesize, title: "Work through source roles and a qualified synthesis",
      asset: sourceCard, family: "student-council-source-review",
      source: "Separate worked packet. Question: what should a campus repair desk investigate next? Source A is a desk log covering all four trial days. It records 36 equipment checks and does not record whether repaired items kept working afterward. Source B contains six volunteer interviews, of which five mention convenient opening hours. It contains no interviews with nonusers.",
      prompt: "Evaluate A first: complete trial coverage makes its count useful for describing recorded checks, but it cannot establish lasting repair success. Evaluate B: it reports reasons named by interviewed users, but six volunteers cannot stand for all users or nonusers. Synthesize with attribution: ‘The desk log records 36 checks across four trial days. Five of six interviewed volunteers mentioned convenient hours. These findings suggest asking whether the hours also suit nonusers and whether repairs last.’ The first two sentences paraphrase source findings. The last sentence is the writer's proposed investigation, so it is marked as an inference rather than a measured result.",
    }, "guided_practice", [
      "Follow one strength and one limit for each source, then distinguish the two attributed findings from the proposed next question.",
      "Count from A. User accounts from B. Limits on both. Follow the marked inference.",
      "Keep the source cards and synthesis visible. Signal a source role, limit, or inference to hear again.",
      "Read the full evaluation and synthesis on large fixed panels. Point to the relevant source while modeling attribution, then use a separate inference panel for the final sentence.",
    ]),
    check({
      id: "w912-src-guided", skillId: synthesize, title: "Choose what the refill counter can establish",
      asset: sourceCard, family: "student-council-source-review", phase: "guided_practice", difficulty: "intro",
      source: refillSources + " Use A: cite 240 logged refills to describe recorded station use, while saying the counter cannot measure bottle savings. Use B: cite 240 to count distinct students. Use C: cite 240 to prove that bottle purchases fell by 240.",
      prompt: "Which proposed use fits the source's method and its limit?",
      options: ["Use A", "Use B", "Use C"], key: 0,
      note: "Recognizes the proper evidentiary role and limit of the facilities counter.",
    }, [
      "Check exactly what the counter recorded. Compare the proposed unit of each conclusion with that measure.",
      "What was counted? Pick the use with the same measure and a stated limit.",
      "Ask which use matches what the counter measured. Scan the three complete proposals without narrowing the choices.",
      "Use a full-size counter-record card. Read each proposed use, including its limit or conclusion, and wait for the learner's selection.",
    ]),
    check({
      id: "w912-src-practice", skillId: synthesize, title: "Identify an attributed synthesis",
      asset: sourceCard, family: "student-council-source-review", phase: "independent_practice", source: refillPassages,
      prompt: "Which passage accurately combines the two sources, attributes borrowed findings, and separates a possible explanation from a measured result?",
      options: ["Passage A", "Passage B", "Passage C"], key: 2,
      note: "Recognizes accurate integration, attribution, and a qualified inference. It does not elicit an original synthesis.",
    }, [
      "Check each count and who collected it. Then check whether the writer labels the proposed reason as an inference and keeps the limit.",
      "Pick the passage with both sources, clear attribution, and a qualified conclusion.",
      "Ask which passage accurately combines both sources and labels the inference. Scan each complete passage before recording a choice.",
      "Read both source cards and all three passage cards without adding emphasis. Ask which passage keeps the findings and limits accurate.",
    ]),
    compose({
      id: "w912-src-compose", skillId: synthesize, title: "Write a two-source report with explicit limits",
      asset: sourceCard, family: "student-council-source-review",
      source: "Practice research packet. Question: should the council continue the laptop loan trial? Source A: the library's checkout log covers all six weeks of the trial. It records 68 loans and 12 loans returned after the deadline. It does not track who used each laptop or why a return was late. Source B: a counselor collected anonymous comments from 15 volunteers who had borrowed a laptop. Nine mentioned unreliable home computer access. The comments were collected only from volunteers and were not matched to the late-return records.",
      prompt: "Before writing, note one strength and one limitation of each source. Write a 140–190-word synthesis for the council. Use both sources in your own wording with attribution. Explain how the findings relate to a possible next step, mark your inference, and avoid treating comments as proof of why loans were late.",
    }, "independent_practice",
      "Use each source box for a strength and a limit. Then write 140–190 words for the council with attributed paraphrases from both sources. State a possible next step as your reasoning and keep it separate from the measured findings.",
      rubric(
        ["source-evaluation", "Evaluate both sources for the question and method.", "Gives no usable evaluation or treats the records as interchangeable.", "Gives a valid strength or limit for each source but misses one side of the evaluation.", "Names the log's complete trial coverage and missing reasons, and the comments' reported experiences and volunteer sampling limit."],
        ["integration", "Combine accurate findings with attribution and faithful paraphrase.", "Copies unmarked wording or misrepresents the central findings.", "Uses accurate material from one source or gives incomplete attribution.", "Paraphrases relevant findings from both sources accurately and attributes them to the library log and volunteer comments."],
        ["inference", "Distinguish a supported next step from an unmeasured causal claim.", "Says home computer problems caused late returns or presents an inference as measured.", "Suggests a next step but leaves its basis or limits unclear.", "Labels a plausible next step as the writer's inference and acknowledges the sources cannot connect individual reasons to late loans."],
      ), "The learner evaluates both supplied sources and authors an original synthesis with explicit attribution."),
    check({
      id: "w912-src-check", skillId: synthesize, title: "Spot a paraphrase that changes the evidence",
      asset: sourceCard, family: "student-council-source-review", phase: "formative_check",
      source: refillSources + " Paraphrase A: ‘The newspaper proved most students dislike fountains.’ Paraphrase B: ‘Five of eight lunchtime volunteers told the student newspaper that their nearest classroom fountain often had a line.’ Paraphrase C: ‘Facilities interviewed eight students and found the station saved money.’",
      prompt: "Which paraphrase preserves who collected the information, who responded, and what they reported?",
      options: ["Paraphrase A", "Paraphrase B", "Paraphrase C"], key: 1,
      note: "Recognizes a faithful attributed paraphrase with its sample boundary.",
    }, [
      "Check the source identity, the sample, and the reported detail. Choose the paraphrase that keeps all three.",
      "Who asked? Who answered? What did they say? Pick the accurate paraphrase.",
      "Ask which paraphrase preserves the source, sample, and reported finding. Read all three neutrally.",
      "Place the interview record on a large fixed card and read it aloud. Read each paraphrase equally and let the learner choose.",
    ]),
    model({
      id: "w912-src-reteach", skillId: synthesize, title: "Keep the writer's inference distinct",
      asset: sourceCard, family: "student-council-source-review", source: refillSources,
      prompt: "The sentence ‘The station reduced bottle sales by 240’ replaces a refill count with a claim the source did not measure. Revise it to ‘Facilities counted 240 refills in ten school days.’ Then add your own inference with a signal: ‘This use suggests a reason to keep testing the station.’ The interviews can help suggest convenience, but they cannot turn the count into bottle savings.",
    }, "reteach", [
      "Separate the measured count from the writer's proposed next step. Model an attributed paraphrase first and an inference sentence second.",
      "Refills were measured. Bottle sales were not. Attribute the count and label your next-step reasoning.",
      "Follow the measured statement and inference in separate boxes. Signal which part to hear again.",
      "Use separate large panels for Source finding and Writer inference. Read the erroneous sentence, then model the accurate count and a labeled inference.",
    ]),
    check({
      id: "w912-src-transfer", skillId: synthesize, title: "Evaluate evidence for a repair event report",
      asset: sourceCard, family: "community-repair-source-review", phase: "transfer", difficulty: "stretch",
      source: "Practice research packet. A repair event log lists 30 items brought in and 18 items working at the end of the event. It records no long-term follow-up. A local sponsor's advertisement says the event ‘keeps everything out of landfill’ but provides no method or figures. Report A: the ad and log prove all 30 items were saved permanently. Report B: cite the ad as a measured outcome and omit the log. Report C: use the event log for the documented end-of-day outcome, note the missing follow-up, and identify the ad as a promotional claim that needs verification.",
      prompt: "Which report assigns the sources appropriate evidentiary roles and keeps the outcome within what was measured?",
      options: ["Report A", "Report B", "Report C"], key: 2,
      note: "Recognizes a method-based source evaluation in a new community context.",
    }, [
      "Compare the records' methods and purposes. Choose a report that separates an observed result from the sponsor's unsupported claim.",
      "Log has counts. Ad has a claim without a method. Pick the report that uses and qualifies both.",
      "Ask which report gives each source a defensible role. Scan the full reports, leaving the original source descriptions available.",
      "Use large fixed cards for the event log and advertisement. Read their purposes and limits neutrally, then read each candidate report and wait for a choice.",
    ]),
    compose({
      id: "w912-src-write-assessment", skillId: synthesize, title: "Synthesize a service record and user accounts",
      asset: sourceCard, family: "student-council-source-review",
      source: "Practice research packet. Question: what should the youth center investigate before changing evening bus service? Source A: the transit office counted boardings on all 12 trial evenings and recorded 96 boardings. Counts were not linked to unique riders or reasons for travel. Source B: the youth center interviewed six volunteers who attended its late program. Four reported leaving before the program ended to catch the usual bus. No nonparticipants were interviewed, and their accounts were not linked to the transit counts.",
      prompt: "Evaluate a strength and a limit of each source. Then write 150–200 words using both sources to identify a useful next question for the center. Paraphrase in your own wording, attribute each finding, and distinguish the proposed investigation from a result already established.",
    }, "summative",
      "Use the blank planner to record a strength and limit for each source. Write 150–200 words, attribute a faithful paraphrase from each, and explain the next question as your own reasoning. Keep counts and individual accounts distinct.",
      rubric(
        ["evaluation", "Evaluate the strength and limitation of both supplied methods.", "No valid evaluation of either source.", "Evaluates one source fully or gives only strengths or only limits.", "Notes full trial coverage and repeat-rider uncertainty for A, and relevant participant experience plus volunteer/nonparticipant limitations for B."],
        ["synthesis-and-attribution", "Combine relevant, accurately attributed paraphrases.", "Copies unmarked language or confuses the sources and measures.", "Includes accurate findings but omits one source or its attribution.", "Accurately combines 96 boardings over 12 evenings with four of six volunteers' reports, attributing each to its own source."],
        ["question-and-inference", "Use both findings to propose an investigation without inventing a causal result.", "Claims the records establish unique riders, causes, or all users' needs.", "Proposes a relevant question but leaves its relationship to the findings or uncertainty unclear.", "Explains a relevant next question as the writer's inference and preserves the unlinked and limited samples."],
      ), "The learner evaluates sources and produces an original, attributed synthesis from the research packet."),
    check({
      id: "w912-src-recognition", skillId: synthesize, title: "Recognize an appropriately sourced recommendation",
      asset: sourceCard, family: "student-council-source-review", phase: "summative",
      source: "Practice research packet. A library log records 50 study-room bookings in a month, but not attendance or user purpose. An anonymous survey of ten volunteers who booked a room says seven wanted a quieter place. It excludes people who did not book. Summary A: ‘The library logged 50 bookings. Seven of ten volunteer respondents reported wanting quiet. These findings suggest checking how many booked rooms were used and whether nonbookers also need quiet space.’ Summary B: ‘Fifty students attended and seven in ten students at the school need quiet rooms, so the school must expand.’ Summary C: ‘The survey proves why all 50 bookings occurred, making attendance records unnecessary.’",
      prompt: "Which summary accurately combines attributed findings and frames the next step as an inference that needs more evidence?",
      options: ["Summary A", "Summary B", "Summary C"], key: 0,
      note: "Recognizes accurate source integration and a qualified inference. Source evaluation and original synthesis are assessed in the separate writing task.",
      rubric: rubric(
        ["faithfulness", "Recognize the sources' actual measures and sample.", "Selects a summary that conflates purpose and every booking.", "Selects a summary that treats bookings as attended students or generalizes the volunteers to the whole school.", "Chooses a summary preserving 50 bookings and seven of ten volunteer reports."],
        ["attribution-and-limit", "Recognize attribution and the boundary of the conclusion.", "The summary treats an unmeasured claim as proven.", "It indicates a source but overstates the scope.", "It attributes both findings and proposes checking attendance and nonbookers rather than claiming those outcomes."],
      ),
    }, [
      "Check the unit in the log and the survey's sample. Then check how each summary labels the proposed next step.",
      "Pick the summary that preserves measures, names sources, and keeps the next step as an inference.",
      "Ask which summary accurately combines the findings and marks a next step that needs evidence. Scan each full summary.",
      "Read the log, survey description, and all three summaries equally. Give time to revisit any source before accepting a deliberate choice.",
    ]),
  ],
};

export const writing912Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: date,
  standards: [argument, explain, revise, synthesize],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Four grade-specific writing sequences teach warranted argument, conditional explanation, audience-based revision, and credible-source synthesis. Practice records are fictional instructional material.",
});
