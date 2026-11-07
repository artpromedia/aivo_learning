/** Vigor Grades 9–12. Four scenario-based lessons for curriculum-owner review. */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, ContentPack, Rubric } from "../types.js";

const RISKS = "aivo.physical-education.9.assess-activity-risks";
const INCLUDE = "aivo.physical-education.10.run-inclusive-session";
const CLAIMS = "aivo.physical-education.11.evaluate-fitness-claims";
const ACCESS = "aivo.physical-education.12.counter-activity-barriers";
const DATE = "2026-11-07T00:00:00Z";

type Phase = NonNullable<Activity["phase"]>;
type Directions = [standard: string, supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string];
type Criterion = [id: string, description: string, emerging: string, developing: string, secure: string];

function rubric(...criteria: [Criterion, Criterion]): Rubric {
  return {
    criteria: criteria.map(([id, description, emerging, developing, secure]) => ({
      id, description, levels: [
        { score: 0, label: "Emerging", descriptor: emerging },
        { score: 1, label: "Developing", descriptor: developing },
        { score: 2, label: "Secure", descriptor: secure },
      ],
    })),
  };
}

function lesson(
  id: string, title: string, skillId: string, phase: Phase, family: string,
  context: string, directions: Directions, assetRefs: string[] = [],
  assessment?: { type: "multiple_choice" | "tap"; choices: [string, string, string]; key: number; rubric?: Rubric },
): Activity {
  const [standard, supported, lowVerbal, nonVerbal, preSymbolic] = directions;
  const prompt = (instruction: string) => `${context} ${instruction}`;
  const adaptedPrompt = (cue: string) => prompt(assessment ? cue : `${standard}\n\n${cue}`);
  return {
    id: `vigor-912-${id}`, title, skillId, phase, tags: [`context:${family}`],
    difficulty: phase === "instruction" || phase === "guided_practice" || phase === "reteach"
      ? "intro" : phase === "transfer" || phase === "summative" ? "stretch" : "core",
    type: assessment?.type ?? "narration", prompt: prompt(standard), assetRefs,
    ...(assessment && {
      choices: assessment.choices.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === assessment.key })),
      evidenceClaim: { demand: "recognition" as const, note: "The response identifies a supported plan or evidence claim from supplied alternatives. Use the drawing for separately scored planning and simulation." },
      ...(assessment.rubric && { rubric: assessment.rubric }),
    }),
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: { prompt: adaptedPrompt(supported), responseMode: "selection", supports: ["show one step at a time", "keep source values available during comparison"] },
        LOW_VERBAL: { prompt: adaptedPrompt(lowVerbal), responseMode: "selection", supports: ["short cue with full scenario givens", "select without explaining aloud"] },
        NON_VERBAL: { prompt: adaptedPrompt(nonVerbal), responseMode: "selection", supports: ["fixed positions for visual or partner scanning", "accept the learner's established signal"] },
        PRE_SYMBOLIC: { prompt: adaptedPrompt(`Facilitator: ${preSymbolic}`), responseMode: "selection", supports: ["wide tactile strips, raised marks, or securely fixed tiles", "give equal time to each option and confirm the learner's signal"] },
      },
    },
  };
}

function draw(
  id: string, title: string, skillId: string, family: string, context: string,
  task: string, supported: string, score: Rubric, assetRefs: string[] = [],
): Activity {
  return {
    id: `vigor-912-${id}`, title, skillId, tags: [`context:${family}`],
    phase: "independent_practice", difficulty: "core", type: "draw", prompt: `${context} ${task}`,
    assetRefs, rubric: score,
    evidenceClaim: { demand: "independent_generation", note: "Use the learner's plan and simulation notes to score the result and its justification." },
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED"],
      variants: { SUPPORTED: {
        prompt: `${context} ${supported}`, responseMode: "drawing",
        supports: ["leave the problem visible", "use a blank organizer or learner-directed marks"],
      } },
    },
  };
}

const svgOpen = (width: number, height: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" rx="9" fill="#f5f8fc"/><g font-family="sans-serif" fill="#192e44" text-anchor="middle">`;
const svgClose = "</g></svg>";
const label = (x: number, y: number, value: string | number, size = 15) =>
  `<text x="${x}" y="${y}" font-size="${size}">${value}</text>`;

function table(title: string, rows: ReadonlyArray<ReadonlyArray<string | number>>): string {
  const left = 15;
  const columns = rows[0]!.length;
  const width = 430;
  const cellWidth = (width - left * 2) / columns;
  const height = 47 + rows.length * 28;
  const grid = rows.map((row, i) => row.map((entry, j) => {
    const x = left + cellWidth * j;
    const y = 34 + i * 28;
    return `<rect x="${x}" y="${y}" width="${cellWidth}" height="28" fill="${i === 0 ? "#dceaf5" : "#ffffff"}" stroke="#758da4"/>${label(x + cellWidth / 2, y + 19, entry, 14)}`;
  }).join("")).join("");
  return `${svgOpen(width, height)}${label(width / 2, 22, title)}${grid}${svgClose}`;
}

function court(): string {
  return `${svgOpen(430, 220)}${label(215, 23, "Model rolling station")}<rect x="22" y="51" width="386" height="143" rx="7" fill="#e5edf5" stroke="#344d66" stroke-width="2"/><path d="M63 126h281" stroke="#345c79" stroke-width="4" stroke-dasharray="10 6"/><path d="M215 62v120" stroke="#7b4a62" stroke-width="13"/><path d="M215 62v120" stroke="#f5f8fc" stroke-width="2" stroke-dasharray="7 5"/><circle cx="63" cy="126" r="13" fill="#406e65"/><rect x="347" y="94" width="37" height="63" fill="#d7e8cf" stroke="#365744" stroke-width="2"/>${label(66, 80, "Start", 13)}${label(278, 76, "Crossing path", 13)}${label(355, 181, "Target", 13)}${label(215, 210, "Dashed lane passes across the marked walking path.", 13)}${svgClose}`;
}

function roleMap(): string {
  const boxes = [[18, "Direct a roll"], [156, "Operate ramp"], [294, "Track turns"]] as const;
  const rendered = boxes.map(([x, text]) => `<rect x="${x}" y="46" width="119" height="65" rx="6" fill="#e5eef5" stroke="#425f79"/><circle cx="${x + 59}" cy="64" r="6" fill="#386e64"/>${label(x + 59, 95, text, 13)}`).join("");
  return `${svgOpen(430, 164)}${label(215, 24, "Ways to join the same round")}${rendered}${label(215, 136, "Ask each participant which role and input method fit.", 13)}${label(215, 155, "Confirm the choice before the round begins.", 13)}${svgClose}`;
}

const SAFE_MODEL = "The fictional rolling station has a foam ball with a torn cover, a target that must be secured, and a walking path across the lane. The event's agreed rule is to wait for a clear lane and a ready signal before release. A wet lane means pause until the supervisor changes the setup or cancels the station. All practice here can use a tabletop model.";
const ROLE_MODEL = "A fictional group is planning a target game. Ari prefers to direct a partner's roll by pointing. Bo wants to operate a ramp using a switch. Cam wants to track turns. Each role contributes to the same round. The layout must keep the approach clear, and roles are confirmed with each participant.";
const APP_MODEL = "A fictional app advertises that it doubles fitness in three weeks. Its report randomly assigned 40 volunteers to two groups of 20, both offered nine self-chosen activity opportunities. The app group averaged eight completed opportunities, and the comparison group averaged six. Fitness itself was not measured. The app costs $6 per month, with a 10-minute setup. These invented data support a lesson about claims.";
const ROOM_MODEL = "A fictional graduate has a $0 activity budget, no transport beyond the building, and time on Tuesday and Thursday after 6 pm. The building's free step-free common room is open then. A paid gym requires a bus. A free step-free lobby is an approved backup if the common room closes. The graduate can choose a familiar approved activity or direct an adapted activity role.";

const activities: Activity[] = [
  lesson("risk-model", "Link a safeguard to the hazard it controls", RISKS, "instruction", "rolling-station",
    SAFE_MODEL, [
      "Use a gear check, an operating rule, and a change-of-condition check. Replace the damaged ball with an inspected intact one and secure the target. Release only after the lane clears and the ready signal is given. If the lane becomes wet, pause and involve the supervisor before changing or cancelling the station.",
      "Check equipment first, then the release rule, then the condition that pauses the station. Trace which hazard each control addresses.",
      "Inspect gear. Wait for clear and ready. Wet lane means pause. Trace each control.",
      "Compare gear, lane use, and changing conditions separately. Indicate which part of the station each control changes.",
      "Use a wide raised lane with fixed crossing and target markers. Use cards for torn or intact gear and a wet surface. Demonstrate the three checks on the model, and let the learner choose one to replay. Keep every release on the model.",
    ], ["risk-court", "risk-checks"]),
  lesson("risk-worked", "Work through three controls before opening a model station", RISKS, "guided_practice", "rolling-station",
    "Separate worked tabletop case. A foam-disc station has a cracked guide rail, a walking route across the disc lane, and a wet patch beside the target. Its local rules require intact equipment, a clear lane plus a ready signal at release, and a dry setup. A supervisor can replace equipment and relocate or cancel the station.", [
      "Check each hazard against a control that can change it. A ready signal cannot repair the cracked rail, so pause and ask the supervisor to replace and inspect it. An intact rail cannot clear a crossing, so wait until the walking route is clear and confirm the ready signal before any modeled release. A signal cannot dry the wet patch, so keep the station paused while the supervisor arranges a dry setup or cancels it. Recheck all three conditions after a change. The worked opening decision is to stay paused until every local rule is met.",
      "Follow rail, crossing, and wet surface separately. Review why one passing check cannot substitute for another.",
      "Follow each hazard to its own control and the final paused-until-rechecked decision.",
      "Follow the complete worked control sequence on the fixed tabletop board. Indicate a hazard-control link to replay.",
      "Read the whole explanation and model the three checks using broad fixed markers. Keep every release on the tabletop and pause between controls so the learner can request a replay.",
    ], ["risk-court", "risk-checks"]),
  lesson("risk-guide", "Check the equipment before release", RISKS, "guided_practice", "rolling-station",
    "At a fictional rolling station, the lane is clear and the group is waiting for its ready signal. The foam ball's cover is torn. An inspected intact replacement is available. The station rule requires intact equipment.", [
      "Which action addresses the equipment hazard before the station continues?",
      "Keep the lane and ready-signal checks separate. Find the action that changes the damaged equipment.",
      "Cover torn. Intact spare available. Pick the gear action.",
      "Compare the gear cards and select a response to the torn cover.",
      "Offer large torn-cover and intact-cover model cards. Present all three action cards in screen order and wait for the learner's choice before replacing or retaining the model ball.",
    ], ["risk-checks"], { type: "multiple_choice", choices: ["Replace with spare", "Give ready signal", "Ignore the cover"], key: 0 }),
  draw("risk-draw", "Build a three-part risk-control plan", RISKS, "tabletop-course",
    "A fictional tabletop rolling course has a damaged ramp rail, a route used by other participants, and a target next to a spill. The supervisor can replace damaged equipment or move the station. The station's rule requires an intact ramp, a clear route, and a dry setup before a round begins.",
    "Draw a risk-control table. Include a gear check, an operating rule, and a condition that pauses or cancels play. Connect each to the hazard it addresses. Simulate the checks with drawings or a model and mark what must change before the round begins.",
    "Make three rows for gear, operating rule, and changing conditions. In each, pair a specific hazard with a control. Add a mark showing whether the fictional station can open now and what must happen first.",
    rubric(
      ["control-fit", "Match the three hazards to controls that address the source of the problem.", "No control matches a stated hazard.", "Two hazards have usable controls, or one control is vague.", "Includes intact or replaced ramp equipment, a clear-route release rule, and a pause or relocation for the spill."],
      ["decision", "Use the controls to make a reproducible opening decision.", "Allows immediate play without checking the hazards.", "Pauses play but leaves the recheck or responsibility unclear.", "Keeps play paused, assigns supervisor involvement for equipment or relocation, and rechecks intact gear, clear route, and dry setup before reopening."],
    )),
  lesson("risk-practice", "Respond to a change after setup", RISKS, "independent_practice", "crossing-lane",
    "The fictional station has inspected equipment and a secured target. A ready signal was given, but a person now enters the marked crossing path. The rule requires the lane to be clear at the moment of release.", [
      "Choose the response that keeps the release rule valid after the change.",
      "Check what changed since the signal. Compare each response against the rule at the moment of release.",
      "Someone enters the path. Pick the response before release.",
      "Track the new crossing marker and select a response that fits the release rule.",
      "Use the raised court and place a fixed person marker on the crossing. Let the learner inspect the updated layout. Scan the response cards equally and carry out their selected action only on the model.",
    ], ["risk-court"], { type: "tap", choices: ["Release on old cue", "Wait for clear lane", "Move the target"], key: 1 }),
  lesson("risk-check", "Separate a cue from a current condition", RISKS, "formative_check", "crossing-lane",
    "A station leader says the lane was clear one minute ago. The current map shows a person crossing it. The release rule requires a clear lane and a ready signal at release.", [
      "Which fact needs to govern the next release?",
      "Compare the old report with the current map. Select the information that applies at the moment of release.",
      "Old report or current crossing? Pick what matters now.",
      "Compare past and current condition cards and select the fact that determines whether release can proceed now.",
      "Offer two time cards for earlier and now. Put the person marker on the current lane card. Read all options in order without moving the marker or demonstrating a release.",
    ], [], { type: "multiple_choice", choices: ["The earlier clear", "The target color", "The person now"], key: 2 }),
  lesson("risk-reteach", "Test each control against its own hazard", RISKS, "reteach", "rolling-station",
    SAFE_MODEL, [
      "A ready signal does not repair a torn ball. An intact ball does not clear a crossing. Link each check to the specific problem it can change, and check again when the conditions change.",
      "Use three hazard cards and three control cards. Match gear to gear, crossing to the clear-lane rule, and a wet surface to pausing for a supervisor's setup decision.",
      "Each control has a job. Pair gear, route, and wet-surface controls with their hazards.",
      "Inspect one hazard at a time and track the control that changes it. Ask to replay any pair.",
      "Use a large three-row relief board with fixed cues for gear, crossing, and surface. Model one hazard-control match at a time. Let the learner direct which match to inspect again.",
    ], ["risk-checks"]),
  lesson("risk-transfer", "Apply a check to a different activity model", RISKS, "transfer", "indoor-shuffle",
    "A fictional tabletop shuffle station uses an intact soft puck. Its local rule requires the target base to be fixed and the receiving area to be clear. The base is loose even though the receiving area is clear. A supervisor can secure it before play.", [
      "Which change controls the remaining hazard?",
      "Use the new activity's supplied rule. Check the base separately from the receiving area.",
      "Loose base. Clear area. Pick the needed control.",
      "Track the target base and the open area on the model. Select the action that addresses the unmet rule.",
      "Use one fixed cue for the clear receiving area and one for the loose base. Read the action cards in order. Let the learner select a control before simulating it.",
    ], [], { type: "multiple_choice", choices: ["Secure the base", "Change puck color", "Keep playing"], key: 0 }),
  lesson("risk-summative", "Approve gear and a condition response", RISKS, "summative", "activity-fair",
    "A fictional activity fair has an inspected soft ball and a secured target. During setup a spill makes the lane wet. The event rule says to pause for a supervisor's decision whenever the lane becomes wet. The spill has not been cleared.", [
      "Choose a report that records the equipment state and the needed next decision. Options give the gear state first and the lane decision second.",
      "Check the gear evidence and the changed surface separately. Match both parts of the report.",
      "Gear first. Lane decision second. Pick both.",
      "Compare the gear check and wet-lane condition with each report in order. Select the report that fits both.",
      "Provide separate fixed gear and surface-state cards. Do not alter either during the scan. Read the three two-part reports and wait for a confirmed selection.",
    ], [], { type: "multiple_choice", choices: ["Gear ready, play", "Gear ready, pause", "Gear torn, pause"], key: 1, rubric: rubric(
      ["gear-status", "Read the supplied equipment check accurately.", "No equipment state is indicated.", "Treats the inspected equipment as damaged.", "Identifies the inspected ball and secured target as ready."],
      ["condition-control", "Apply the event's wet-lane rule.", "Allows play while the spill remains.", "Pauses without linking the action to the changed lane condition.", "Selects pausing for the supervisor's decision while the lane is wet."],
    ) }),

  lesson("include-model", "Offer meaningful ways to join the round", INCLUDE, "instruction", "target-group",
    ROLE_MODEL, [
      "Begin by asking each person how they want to join. Confirm Ari's directed-roll role, Bo's switch-operated ramp role, and Cam's turn-tracking role. Keep the approach clear and explain the same round goal to everyone. Simulate the round on a tabletop, then ask whether the setup or role needs changing.",
      "Link each preferred role to the shared game. Check the approach and confirm the choices before a model round. Check in again afterward.",
      "Ask. Confirm roles. Keep the route clear. Model one round and ask what to change.",
      "Track each participant's stated preference to a role that contributes to the round. Indicate the clear route and direct a model round.",
      "Use a large relief layout and three participant cards. Use pointing, a switch symbol, and a fixed turn counter to represent the stated choices. Model asking and confirming each role before replaying a short round at the learner's pace.",
    ], ["role-map", "role-preferences"]),
  lesson("include-worked", "Work through participant input and a revised round", INCLUDE, "guided_practice", "target-group",
    "Separate worked tabletop case. Ami wants to choose a route by gaze. Bela wants to move the model according to Ami's decisions. Dani wants to track checkpoints. A gaze board, reachable model, and large checkpoint counter are available. The front approach is clear. During a practice round Dani asks for the counter to be moved nearer.", [
      "Ask each person to confirm the role and input method before assigning anything. Link all three roles to the shared goal of completing the route. Check the clear front approach and model one short round. Then ask, ‘Does this position and cue work for you?’ Dani's request changes the counter position, not Dani's role. Move it to the participant's chosen reachable place, confirm it works, and replay the round. Inclusion here is an ask-confirm-test-check-in cycle, rather than the number of different roles offered.",
      "Follow the initial confirmations, shared round, feedback, and counter revision. Keep Dani's chosen contribution while changing the access feature.",
      "Confirm choices. Model the same round. Ask what works. Move the counter with Dani's input and check again.",
      "Follow the full cycle on fixed role and layout panels. Indicate the confirmation, feedback, or revision to revisit.",
      "Read the complete worked cycle. Model each requested role on a large tabletop and use a participant-request card to move the counter only after feedback. Recheck the chosen position before replaying.",
    ], ["role-map", "role-preferences"]),
  lesson("include-guide", "Keep a role linked to the participant's choice", INCLUDE, "guided_practice", "target-group",
    "In a fictional target game, Bo asks to control a ramp using a switch. An appropriate switch-operated ramp and a clear approach are available. Roles are chosen with participant input.", [
      "Which next step respects Bo's input and keeps a useful role in the game?",
      "Compare the requested role with the available equipment. Select the step that confirms the choice before the round.",
      "Bo chose ramp control. Equipment is ready. Pick the leader's next step.",
      "Match the participant's request to the available role. Select how the leader should respond.",
      "Show a Bo card, a switch cue, and the available ramp on a large model. Scan all leader-response cards in order without acting on Bo's behalf before a choice is made.",
    ], ["role-preferences"], { type: "multiple_choice", choices: ["Assign by age", "Confirm switch role", "Make Bo keep score"], key: 1 }),
  draw("include-draw", "Plan and simulate a participant-led round", INCLUDE, "group-layout",
    "Three fictional participants plan a target activity. Dee wants to direct a partner's release. Evan wants to operate an adapted ramp. Fran wants to track turns with large tactile markers. The available table has a clear front approach and a narrow side aisle that the group must keep unused.",
    "Sketch an accessible layout and a role plan that uses participant input. Add a cue for asking and confirming each role. Simulate one short round with drawings or model pieces, and record a check-in question and one possible change if a participant says the setup does not work.",
    "Draw the table, usable front approach, and unused side aisle. Place the three roles where the participants can use them. Mark the role confirmations, simulate one round, and add a change linked to a participant's feedback.",
    rubric(
      ["access-and-choice", "Use a clear layout and confirm meaningful roles with participants.", "Blocks the approach or assigns roles without reference to the stated choices.", "Provides the clear approach or the requested roles, but leaves the other part unclear.", "Keeps the front approach open and side aisle unused and confirms each participant's requested contribution."],
      ["simulation-response", "Use a model round and participant feedback to check the setup.", "No round or check-in is recorded.", "Shows a round or a check-in but no linked possible change.", "Shows a short round, records a participant check-in, and links a feasible setup or cue change to the feedback."],
    )),
  lesson("include-practice", "Respond when a participant changes the setup request", INCLUDE, "independent_practice", "turn-tracking",
    "A fictional participant, Cam, chose to track turns. During the model round Cam says the small printed numbers are difficult to use and asks for a large tactile turn marker. A large tactile counter is available, and the approach remains clear.", [
      "Which response keeps Cam's chosen contribution while addressing the access request?",
      "Keep the role and the equipment request separate. Compare the options with what Cam asked to change.",
      "Cam keeps the role and asks for a different counter. Pick the response.",
      "Track the stated role and new equipment request. Select a change that follows the participant's input.",
      "Use a fixed Cam role card and two counters, small-print and large-tactile. Read the three leader responses in order and let the learner confirm a choice before changing the model.",
    ], [], { type: "tap", choices: ["Offer tactile count", "Remove Cam's role", "Swap without asking"], key: 0 }),
  lesson("include-check", "Check whether a role is a real choice", INCLUDE, "formative_check", "turn-tracking",
    "A leader calls a session inclusive because it has three roles. The leader assigns all roles without asking participants, although there is time to ask and the equipment supports different input methods.", [
      "Which missing step would bring the process closer to the session's participant-input rule?",
      "Look beyond the number of roles. Select the step that lets participants shape how they join.",
      "Three roles, no input. Pick the missing step.",
      "Compare role availability with role choice. Select the action that supplies the missing participant input.",
      "Show three role symbols with a separate blank preference row. Describe the leader's assignment process neutrally. Read the three next steps in order without filling the preference row.",
    ], [], { type: "multiple_choice", choices: ["Count roles again", "Make one role only", "Ask preferences"], key: 2 }),
  lesson("include-reteach", "Separate an access check from an assumption", INCLUDE, "reteach", "target-group",
    ROLE_MODEL, [
      "A role is useful when the participant can use it and wants that contribution. Ask, confirm, test the model, and check in again. A leader can offer options without deciding a person's preference from appearance or from the equipment they use.",
      "Use three columns for preference, role, and access check. Fill them from the participants' stated requests, then model asking whether the setup works.",
      "Use what each person says. Confirm, model, and check again.",
      "Trace each stated preference to its role and input method. Direct a replay of the check-in when needed.",
      "Use three fixed participant cards and separate preference cues. Demonstrate an ask-and-confirm exchange using the learner's established signal. Let the learner direct a model round and choose a check-in to repeat.",
    ], ["role-map"]),
  lesson("include-transfer", "Keep participant input in a new activity", INCLUDE, "transfer", "route-challenge",
    "A fictional group switches from a target game to a tabletop route challenge. Imani wants to navigate by gaze, Jo wants to move the model according to Imani's directions, and Kai wants to track route checkpoints. A large gaze board and a reachable model are available.", [
      "Which setup keeps their chosen roles connected to the same challenge?",
      "Check each stated preference and the available access tools. Select the setup that preserves participant-directed decisions.",
      "Navigator chooses by gaze. Partner moves the model. Pick the setup.",
      "Track who decides the route and who carries out the move. Select a plan that respects all three requested contributions.",
      "Give each participant a large card and place the gaze board beside the model. Read the three setup descriptions without running a completed route. Let the learner choose how the roles will work.",
    ], [], { type: "multiple_choice", choices: ["Let mover decide", "Confirm chosen roles", "Make navigator watch"], key: 1 }),
  lesson("include-summative", "Check choice and layout before opening", INCLUDE, "summative", "community-round",
    "At a fictional community round, Sam asks to direct a partner's roll by pointing. The partner is available, but a bag blocks the designated clear approach. The session rule requires participant input on roles and an unobstructed approach. A leader can move the bag before the round.", [
      "Select the plan that addresses both role choice and layout. Options describe the role process first and the approach second.",
      "Check Sam's request and the blocked approach independently. Choose a plan that fits both rules.",
      "Role input first. Clear approach second. Pick both.",
      "Compare both parts of each plan with the participant request and current layout. Select the plan that addresses both.",
      "Use separate fixed cards for Sam's request and the blocked approach. Read every two-part plan in order. Keep both source cards visible and wait for the learner's confirmed selection.",
    ], [], { type: "multiple_choice", choices: ["Ask, keep blockage", "Assign, clear route", "Ask, clear route"], key: 2, rubric: rubric(
      ["participant-input", "Confirm a useful role through the participant's input.", "No role process is indicated.", "Assigns the role without participant input.", "Selects asking and confirming the requested role."],
      ["layout", "Address the obstacle in the designated approach.", "Leaves the approach blocked.", "Acknowledges the obstacle without selecting its removal.", "Selects clearing the approach before the round."],
    ) }),

  lesson("claims-model", "Separate an advertised outcome from a measured one", CLAIMS, "instruction", "reminder-app",
    APP_MODEL, [
      "The comparison concerns recorded activity opportunities completed, eight versus six. It does not measure a doubling of fitness. Four months would cost 4 × $6 = $24, plus the stated 10-minute setup. A decision should name the measured outcome, the cost, and the limit. A learner can analyze this fictional offer without using the product or doing an exercise test.",
      "Find the two comparison groups and the recorded outcome. Compare them with the headline claim. Then calculate the stated four-month cost and record the setup time.",
      "Measured completed opportunities. Not a fitness test. Four months cost $24. Trace claim, evidence, and cost.",
      "Track the claimed outcome, measured outcome, and comparison groups on separate cards. Replay a comparison before moving to cost if needed.",
      "Use a large claim-evidence-cost board. Set group markers beside the measured eight and six opportunities. Keep the advertised fitness claim in a separate row. Demonstrate the four-month cost calculation and let the learner choose which comparison to revisit.",
    ], ["app-evidence"]),
  lesson("claims-worked", "Work through the measured outcome and the full offer cost", CLAIMS, "guided_practice", "reminder-app",
    "Separate fictional worked offer. A reminder service claims to build strength. Its report compares two groups of ten volunteers and records six completed activity logs in one group and four in the other. It measures no strength outcome. The service costs $3 per month and takes 15 minutes to set up. A club is considering three months with a $10 budget.", [
      "Name the recorded outcome before comparing numbers: the report counts completed logs, not strength. Six versus four therefore describes logged completion, while the advertised strength claim remains untested. Next calculate the subscription, 3 months × $3 = $9, and keep the 15-minute setup separate from money. The offer fits the $10 budget, but affordability does not establish effectiveness. A defensible decision is to seek evidence for the strength claim or consider a limited logging trial while recording that evidence limit. No product use or activity test is needed for this analysis.",
      "Follow outcome label, comparison, evidence limit, $9 calculation, and the separate setup-time record.",
      "Logs are measured. Strength is not. Follow $9 plus 15 minutes into a budget-and-evidence decision.",
      "Follow the complete worked analysis across evidence and cost rows. Indicate a calculation or limit to review.",
      "Read the whole explanation. Keep six and four attached to log completion, an empty strength-measurement row, and separate $9 and 15-minute cards. Model the limited decision without asking the learner to try the product.",
    ], ["app-evidence"]),
  lesson("claims-guide", "Name what the report actually measured", CLAIMS, "guided_practice", "reminder-app",
    APP_MODEL, [
      "Which outcome is directly recorded in the report?",
      "Compare the data row with the advertisement. Select the outcome that was counted in both groups.",
      "Eight and six count what? Pick the measured outcome.",
      "Track the label of the recorded values and select the matching outcome card.",
      "Keep the claim and report on separate broad cards. Read the three outcome labels in order without combining the advertisement with the data label.",
    ], ["app-evidence"], { type: "multiple_choice", choices: ["Fitness doubled", "Injuries prevented", "Completions"], key: 2 }),
  draw("claims-draw", "Write a decision with costs and limits", CLAIMS, "activity-product-review",
    "A fictional reminder service costs $5 per month and takes 15 minutes to set up. A report compares two randomly assigned groups of 15 volunteers over two weeks. Both had six opportunities for a self-chosen activity. The service group averaged five completed opportunities and the comparison group averaged four. No fitness, strength, or injury outcome was measured. A fictional club can spend up to $20 for four months.",
    "Make a claim-evidence-cost note for the club. Identify the comparison and recorded outcome, calculate the four-month cost and setup time, and give a decision with one evidence limit. A supported decision can defer, seek more information, or consider a limited trial within the fictional budget.",
    "Make rows for what was measured, who was compared, money and time, and a decision. Keep the reported numbers beside the outcome. Link your decision to the $20 budget and state a limit of what the results show.",
    rubric(
      ["evidence", "Identify the comparison and match the conclusion to the measured outcome.", "Repeats an unmeasured fitness or injury claim.", "Identifies completion or the two groups but leaves the conclusion's limit unclear.", "Identifies five versus four completed opportunities in the two assigned groups and states that the report does not establish an unmeasured fitness or injury outcome."],
      ["tradeoff-decision", "Calculate the stated costs and use them with an evidence limit in the decision.", "No usable cost or decision is recorded.", "Has a justified decision but misses either money, time, or the evidence limit.", "Records $20 for four months and 15 minutes setup and links an affordable or deferred decision to a stated evidence limit."],
    )),
  lesson("claims-practice", "Check evidence and a subscription total", CLAIMS, "independent_practice", "practice-app",
    "A fictional app costs $5 per month. Its report describes 12 volunteers using it for one week, with no comparison group. They logged activity completion, and fitness was not measured. A reviewer is considering a three-month subscription. In the choices, Logs means the report concerns recorded completion, and Proven means the app has established a fitness improvement.", [
      "Select the report that gets both the evidence scope and three-month cost right.",
      "Identify what the report measured and what comparison is missing. Then calculate the three-month price. Match both results.",
      "Evidence first. Three-month cost second. Pick both.",
      "Compare the measured-outcome card and the price calculation with each report. Select the matching pair.",
      "Offer a fixed source card for logged completion without a comparison group. Let the learner direct 3 × $5 on a calculator. Read the three two-part reports in order without interpreting the missing comparison for them.",
    ], [], { type: "tap", choices: ["Logs, $15", "Proven, $15", "Logs, $10"], key: 0 }),
  lesson("claims-check", "Notice the missing comparison", CLAIMS, "formative_check", "practice-app",
    "A fictional device advertisement quotes three users who liked it. It gives no comparison group, no measured activity or fitness outcome, and no price. A reviewer wants to know whether the device improves a stated outcome compared with another option.", [
      "Which missing evidence directly addresses the reviewer's effectiveness question?",
      "Separate popularity from measured comparison. Select the evidence that could compare the stated outcome across options.",
      "Liked it is a testimonial. What evidence would compare outcomes?",
      "Track what the three testimonials contain and select a different kind of information that addresses the comparison question.",
      "Use three broad testimonial cards and a blank comparison row. Read all evidence-request cards in order. Keep the source cards available while the learner selects.",
    ], [], { type: "multiple_choice", choices: ["A brighter advert", "Outcome comparison", "More likes only"], key: 1 }),
  lesson("claims-reteach", "Keep the measured outcome attached to the numbers", CLAIMS, "reteach", "reminder-app",
    APP_MODEL, [
      "Place the words completed opportunities beside eight and six. Put the words fitness measurement beside an empty box because the report supplies none. A difference in logged participation does not supply an unmeasured fitness result. Keep the cost and setup time in separate rows so the decision can include both.",
      "Use one row for the headline, one for the counted outcome, and one for the missing measurement. Check cost and time after the evidence scope is clear.",
      "Attach eight and six to completion. Fitness row stays unmeasured. Trace the difference.",
      "Compare the data labels with the claim labels. Direct a replay of the evidence row or cost row without merging them.",
      "Use fixed outcome labels with distinct textures. Show eight and six only under recorded completion. Keep an unfilled measurement slot under fitness. Let the learner inspect each and choose a row to revisit.",
    ], ["app-evidence"]),
  lesson("claims-transfer", "Review a different product's promise", CLAIMS, "transfer", "activity-band-review",
    "A fictional activity band claims that reminders prevent injuries. Its supplied report compares reminder-on and reminder-off groups and counts whether they opened a daily activity checklist. It records no injuries. The band costs $18 once, with a 20-minute setup and no subscription fee.", [
      "Which decision note matches the evidence and the stated cost structure?",
      "Check whether checklist openings measure the advertised injury outcome. Then check whether the price repeats. Select the matching note.",
      "Measured checklist use. Price once. Pick the note that fits.",
      "Compare outcome labels and one-time cost with each decision note. Select the supported report.",
      "Provide a large source board with checklist openings, an unmeasured injury row, and a one-time price marker. Read the three report cards in order before the learner chooses.",
    ], [], { type: "multiple_choice", choices: ["Injury proof, $18", "Limited, $18/month", "Limited, $18 once"], key: 2 }),
  lesson("claims-summative", "Approve an evidence-limited budget note", CLAIMS, "summative", "club-service-review",
    "A fictional service claims to improve fitness. It costs $4 per month and takes 12 minutes to set up. Its report compares two assigned groups on activity-log entries, with no measured fitness outcome. A club plans three months. In the choices, Logs only means the result concerns recorded entries, and Proven means the unmeasured fitness claim has been established.", [
      "Choose a report with an accurate evidence limit and total subscription price. Setup time is separate from money cost.",
      "Check what was measured before calculating the three-month price. Select the report that gets both parts right.",
      "Evidence limit first. Three-month price second. Pick both.",
      "Track measured entries and the subscription length on separate cards. Select a report that preserves both facts.",
      "Offer the source report, price, and three-month duration as separate fixed cards. Let the learner direct any calculation and scan the three report cards at an even pace.",
    ], [], { type: "multiple_choice", choices: ["Logs only, $12", "Proven, $12", "Logs only, $8"], key: 0, rubric: rubric(
      ["evidence-limit", "Distinguish measured activity logs from an unmeasured fitness outcome.", "No evidence interpretation is indicated.", "Treats the report as proof of the unmeasured fitness outcome.", "Selects the interpretation limited to activity-log entries."],
      ["money-cost", "Calculate three subscription payments at $4 each.", "No money cost is indicated.", "Selects $8, counting only two months.", "Selects $12 for three months, with the setup time kept separate."],
    ) }),

  lesson("access-model", "Connect barriers to a plan and a backup", ACCESS, "instruction", "building-options",
    ROOM_MODEL, [
      "List the two barriers of cost and transport. The common room fits the stated budget, location, time, and approach. The lobby keeps those features if the room closes. A concrete first step is to prepare a request confirming the room hours and the participation options. Model that request before committing to the plan.",
      "Match each barrier to a feature of the room, then check the lobby as a backup. Draft one question that confirms the hours and desired participation method.",
      "Cost and travel are barriers. Room fits. Lobby is backup. Trace the first confirmation step.",
      "Compare the option cards on cost, travel, hours, and approach. Direct a model contact question and keep the backup card beside the chosen plan.",
      "Use a large four-column option board for cost, travel, time, and approach. Model the common-room choice and the lobby fallback, then let the learner select which confirmation question to rehearse. A partner can voice a learner-directed request in the simulation.",
    ], ["access-options"]),
  lesson("access-worked", "Work through a feasible plan, confirmation, and fallback", ACCESS, "guided_practice", "building-options",
    "Separate fictional worked plan. A graduate has a $0 budget, no off-site transport, and time from 6 to 7 pm on Wednesday. A free step-free common area in the building is available then but needs confirmation. A free step-free hall in the same building is an approved backup at the same time. A paid off-site class needs a bus. The graduate may choose a familiar approved activity or direct an adapted role.", [
      "List cost, travel, time, and approach as separate checks. The common area meets each stated constraint, while the paid class fails cost and travel. Prepare a concrete first request: ‘Can you confirm the common area is available Wednesday from 6 to 7, and that I can use my chosen approved activity or direct an adapted role?’ In the worked simulation the contact replies, ‘The common area is booked, but the approved hall is open then.’ Recheck the same four constraints for the hall and switch to that backup. This turns a general intention into a usable first action and a plan that survives a closure.",
      "Follow all four checks into the confirmation request, then use the contact's reply to recheck the backup.",
      "Check constraints. Rehearse the exact request. Use the reply and recheck the hall before switching.",
      "Follow the full worked request and reply on large fixed panels. Indicate a constraint, request, or backup decision to revisit.",
      "Read the complete worked plan and model the request with a partner or access signal. Keep primary and backup cards beside the same four constraints, then model the change after the supplied reply.",
    ], ["access-options"]),
  lesson("access-guide", "Name the two barriers before choosing an option", ACCESS, "guided_practice", "building-options",
    ROOM_MODEL, [
      "Which barrier pair rules out relying on the paid gym in this scenario?",
      "Compare the gym with the graduate's money and travel constraints. Choose the pair that explains those mismatches.",
      "Gym costs money and needs a bus. Pick the two barriers.",
      "Track the gym's cost and location against the source constraints. Select the matching barrier pair.",
      "Use fixed money and travel cards for the graduate and the gym. Read the three barrier pairs in order without removing any source facts.",
    ], ["access-options"], { type: "multiple_choice", choices: ["Weather and travel", "Cost and travel", "Skill and diet"], key: 1 }),
  draw("access-draw", "Make a feasible plan for a changing week", ACCESS, "transition-week",
    "A fictional graduate has a $0 budget, can stay only within the building, and is free after 6 pm on two changing weekdays. A step-free common room and a step-free lobby are free and open after 6. A paid off-site gym requires transport. The common room can be reserved, and the lobby is an approved alternative when reservations are full. The graduate may choose a familiar approved movement or direct an adapted activity role.",
    "Make a barrier-plan-backup map with at least two barriers. Choose a primary location and a backup that preserve the budget, travel, time, and approach constraints. Prepare a concrete first request to confirm a booking and the desired participation option. Simulate a reply that the common room is fully booked and show your next action.",
    "Make rows for cost, travel, and changing weekdays. Pair each with a usable strategy. Add a backup location and a first confirmation request. Mark what you would do if the common-room booking were full.",
    rubric(
      ["feasibility", "Pair at least two barriers with a plan satisfying the stated constraints.", "The plan depends on payment or off-site transport.", "Addresses two barriers but leaves hours or step-free approach unconfirmed.", "Chooses an in-building free step-free option after 6 and links it to at least two stated barriers."],
      ["fallback-action", "Prepare a first action and a usable fallback for a full booking.", "No first action or backup is included.", "Includes one or leaves the fallback response unclear.", "Prepares a specific booking and participation request and switches to the approved lobby when the common room is full."],
    )),
  lesson("access-practice", "Use the backup when the room is unavailable", ACCESS, "independent_practice", "reservation-change",
    "A fictional participant has a $0 budget and can use only the building after 6 pm. The free step-free common room is fully booked. The free step-free lobby is open after 6 and approved for the participant's familiar activity or a directed adapted role. A paid gym needs a bus, and an outdoor court is locked.", [
      "Which backup fits the stated barriers and availability?",
      "Check cost, travel, open hours, and approach for each backup. Choose one that keeps all the constraints.",
      "Room full. Check which backup fits the same constraints.",
      "Compare the three backups against the source board. Select the feasible option.",
      "Offer large location cards with fixed cost, travel, and open-status cues. Keep the full-booking cue on the common-room card. Scan the three backup locations in order.",
    ], [], { type: "tap", choices: ["Paid bus-trip gym", "Locked outdoor court", "Approved lobby"], key: 2 }),
  lesson("access-check", "Check what an online alternative requires", ACCESS, "formative_check", "reservation-change",
    "A fictional plan proposes a free online group as a backup. The participant has no internet access, and the plan offers no offline or in-building version. The participant's other constraints are already met.", [
      "Which access barrier remains unresolved?",
      "Check what the backup requires to work. Match that requirement with the participant's available resources.",
      "Online group needs a connection. Pick the unmet requirement.",
      "Compare the backup's connection requirement with the participant's resources. Select the remaining barrier.",
      "Use a large online-group card and a separate no-connection cue. Read the three requirement cards without filling in an alternative plan for the learner.",
    ], [], { type: "multiple_choice", choices: ["Internet access", "A gym membership", "A longer bus route"], key: 0 }),
  lesson("access-reteach", "Verify the feature that solves each barrier", ACCESS, "reteach", "building-options",
    ROOM_MODEL, [
      "Free solves the price barrier only. Check location for travel, posted hours for time, and the stated step-free approach for access. Pair the same four checks with the backup. Draft a confirmation question where a fact is missing instead of assuming every free option fits.",
      "Use one row per constraint. Mark the evidence beside the primary option and then beside the fallback. Rehearse a question for any empty evidence box.",
      "Check price, travel, hours, and approach. Keep a backup that passes the same checks.",
      "Follow each constraint to a confirmed feature. Direct a model question if a fact is absent.",
      "Use four textured constraint columns and two location rows. Model looking for one confirming fact in each cell, then let the learner indicate a row or question to replay.",
    ], ["access-options"]),
  lesson("access-transfer", "Keep an activity plan when shifts change", ACCESS, "transfer", "shift-change",
    "A fictional worker's shifts change weekly. The worker has no transport after work and a $0 activity budget. A free step-free staff room is available before the shift, and a free step-free lobby in the same building is available if that room is occupied. Both allow a familiar approved activity or directing an adapted role. The worker can confirm times with the building contact.", [
      "Which strategy and first action fit the changed work schedule and travel barrier?",
      "Keep the activity in the building. Select a plan that confirms a usable time instead of assuming last week's schedule still applies.",
      "New shifts. Stay in building. Pick a confirmation step.",
      "Compare the stated local options with each strategy. Select the action that verifies a time fitting the new shift.",
      "Use a changeable shift card and fixed room and lobby cards. Read all three first-action plans without placing a time marker for the learner. Let the learner choose a confirmation plan.",
    ], [], { type: "multiple_choice", choices: ["Book paid bus trip", "Confirm local time", "Reuse old shift time"], key: 1 }),
  lesson("access-summative", "Check the main plan and the fallback", ACCESS, "summative", "postschool-options",
    "A fictional graduate has a $0 budget, no off-site transport, and time after 6 pm. The free step-free common room fits those hours. The free step-free lobby is approved at the same time if the room is occupied. The gym requires payment and a bus. The participant can choose a familiar approved activity or direct an adapted role. Each option names a primary place followed by its backup.", [
      "Choose a pair that addresses cost and travel in both the main plan and the backup.",
      "Check the primary place against both barriers, then check the fallback against the same barriers.",
      "Main place first. Backup second. Both must fit cost and travel.",
      "Compare both locations in each pair with the stated constraints. Select the pair that stays feasible if the first place is occupied.",
      "Use separate primary and backup spaces on a large board. Provide the three fixed location cards and their source facts. Read all pairs in screen order before recording the learner's choice.",
    ], [], { type: "multiple_choice", choices: ["Gym, then lobby", "Room, then gym", "Room, then lobby"], key: 2, rubric: rubric(
      ["primary-fit", "Select a main option that meets the given cost and travel constraints.", "No primary place is identified.", "Selects the gym, which requires payment and off-site transport.", "Selects the free in-building common room with the supplied hours and access."],
      ["fallback-fit", "Keep the same constraints when the main place is unavailable.", "No backup is identified.", "Selects the gym as a backup despite the cost and transport barriers.", "Selects the free in-building approved lobby as the backup."],
    ) }),
];

const draft: Omit<ContentPack, "review"> = {
  id: "pe-health-9-12-fall-2026",
  title: "Physical Education & Health · Grades 9–12 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "pe_health",
  gradeBand: "9",
  skillGraphRefs: ["k12w2-physical-education-9-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: DATE,
  defaultAdaptations: { forceSubtitles: true, reducedMotion: true, extraThinkingTimeMs: 7000 },
  levelAdaptations: {
    STANDARD: {
      description: "Analyze fictional activity risks, inclusive leadership, fitness-product evidence, and access plans. Use drawings, decision records, and tabletop simulations.",
      supports: ["source cards and original diagrams", "choice of directing, simulating, or planning"], responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Keep the complete scenario and compare one condition at a time. Use blank control tables, role plans, or barrier maps to record decisions.",
      supports: ["one-step comparisons with source facts visible", "unfilled organizers for original plans"], responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Use short cues with full scenario facts. Select a control, role response, evidence claim, or plan without needing a spoken explanation.",
      supports: ["short cue beside the full scenario", "stable labeled response cards"], responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Use gaze, reach, pointing, or partner scanning to direct a model and choose a response. The same rules and constraints remain available.",
      supports: ["fixed scan order with the learner's confirmed signal", "static boards for layout and evidence comparisons"], responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "Explore facilitator-led relief models and fixed scenario cards. Intentional choices show recognition, while model actions can be carried out by a partner under the learner's direction.",
      supports: ["large whole-piece tactile boards with fixed parts", "equal scanning time and an established intentional signal"], responseModes: ["selection", "pointing", "eye_gaze"],
    },
  },
  assets: [
    { id: "risk-court", kind: "inline_svg", src: court(), alt: "A rectangular model station has a fixed start marker and a rolling lane toward the target. A separate vertical walking path crosses the lane halfway along. The scenario supplies the current traffic condition." },
    { id: "risk-checks", kind: "inline_svg", src: table("Three checks for the model station", [["Check", "Inspect"], ["Gear", "Ball and target"], ["Operating rule", "Clear and ready"], ["Conditions", "Dry lane"]]), alt: "Three check rows. Gear checks ball and target. The operating rule checks clear lane and ready signal. Conditions check a dry lane. Use the scenario for the actual condition of each." },
    { id: "role-map", kind: "inline_svg", src: roleMap(), alt: "Three equally weighted contribution boxes read Direct a roll, Operate ramp, and Track turns. The caption asks each participant which role and input method fit and confirms the choice before the round." },
    { id: "role-preferences", kind: "inline_svg", src: table("Stated preferences for the model round", [["Person", "Contribution", "Input"], ["Ari", "Direct roll", "Pointing"], ["Bo", "Operate ramp", "Switch"], ["Cam", "Track turns", "Chosen method"]]), alt: "Ari requests directing a roll by pointing. Bo requests operating a ramp by switch. Cam requests tracking turns, with an input method to confirm." },
    { id: "app-evidence", kind: "inline_svg", src: table("Fictional app report", [["Group", "Volunteers", "Mean completed"], ["App", 20, 8], ["Comparison", 20, 6], ["Outcome", "Completion", "9 offered"]]), alt: "The invented app and comparison groups each have 20 volunteers. They average eight and six completed opportunities, respectively, from nine offered. The table labels the measured outcome as completion." },
    { id: "access-options", kind: "inline_svg", src: table("Fictional building choices", [["Place", "Cost/travel", "After 6"], ["Room", "$0, local", "Open"], ["Lobby", "$0, local", "Backup"], ["Gym", "Paid, bus", "Not needed"]]), alt: "The common room is free, local, and open after 6. The lobby is free and local as an approved backup after 6. The gym is paid and requires a bus. Scenario text supplies the step-free approach." },
  ],
  activities,
};

export const peHealth912Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [RISKS, INCLUDE, CLAIMS, ACCESS],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Four high-school scenario lessons cover risk controls, inclusive activity leadership, fitness-claim evidence, and practical activity access plans. The queue seal binds the content pending curriculum-owner review.",
});
