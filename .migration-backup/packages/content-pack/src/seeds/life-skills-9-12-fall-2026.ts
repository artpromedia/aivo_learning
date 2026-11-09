/** Compass transition practice for Grades 9–12 and ADULT. All case records are fictional. */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

const GOAL = "cec.ls.sd.goals.9";
const PROGRAM = "cec.ls.pse.research.10";
const TRANSIT = "cec.ls.cp.transport.11";
const HANDOFF = "cec.ls.emp.workplace.12";
const DEVELOPMENT = "cec.ls.adult.career";
const DATE = "2026-11-06T00:00:00Z";

const SCHOOL = "context:school_classroom_and_campus";
const COMMUNITY = "context:community_places_library_clinic_gym";
const ONLINE = "context:online_forms_accounts_and_messages";
const TRANSPORT = "context:public_transit_and_streets";
const WORK = "context:workplace_and_volunteering";

function card(id: string, title: string, rows: string[], alt: string): Asset {
  const text = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const lines = rows.map((row, index) => {
    const y = 62 + index * 32;
    return `<rect x="20" y="${y - 21}" width="480" height="27" rx="4" fill="${index % 2 ? "#e8f1f7" : "#fff"}"/><text x="30" y="${y}">${text(row)}</text>`;
  }).join("");
  const height = 67 + 32 * rows.length;
  return {
    id,
    kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 ${height}"><rect x="5" y="5" width="510" height="${height - 10}" rx="10" fill="#f2f6f8" stroke="#30516c" stroke-width="2"/><g font-family="sans-serif" font-size="16" fill="#1a3147"><text x="30" y="32" font-weight="bold">${text(title)}</text>${lines}</g></svg>`,
    alt,
  };
}

type Criterion = [id: string, description: string, emerging: string, developing: string, secure: string];

function rubric(first: Criterion, second: Criterion): Rubric {
  return {
    criteria: [first, second].map(([id, description, emerging, developing, secure]) => ({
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

function choices(correct: number, ...labels: string[]): Activity["choices"] {
  return labels.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === correct }));
}

type Directions = [standard: string, supported: string, lowVerbal: string, nonVerbal: string, facilitator: string];

function accessible(
  activity: Omit<Activity, "prompt" | "adaptations">,
  record: string,
  [standard, supported, lowVerbal, nonVerbal, facilitator]: Directions,
): Activity {
  const prompt = (direction: string) => `${record} ${direction}`;
  const teachingExplanation = activity.type === "narration" ? `${standard}\n\n` : "";
  return {
    ...activity,
    prompt: prompt(standard),
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: { prompt: prompt(teachingExplanation + supported), responseMode: "selection", supports: ["present one comparison at a time", "retain all case facts"] },
        LOW_VERBAL: { prompt: prompt(teachingExplanation + lowVerbal), responseMode: "selection", supports: ["highlight labels rather than results", "offer replay on request"] },
        NON_VERBAL: { prompt: prompt(teachingExplanation + nonVerbal), responseMode: "selection", supports: ["use stable option positions", "accept the established selection signal"] },
        PRE_SYMBOLIC: { prompt: prompt(teachingExplanation + `Facilitator: ${facilitator}`), responseMode: "selection", supports: ["use large fixed or one-piece tactile markers", "pause for an intentional signal without guiding the choice"] },
      },
    },
  };
}

function construct(
  activity: Omit<Activity, "prompt" | "adaptations" | "evidenceClaim">,
  record: string,
  direction: string,
  supported: string,
): Activity {
  return {
    ...activity,
    prompt: `${record} ${direction}`,
    evidenceClaim: { demand: "independent_generation", note: "Score the learner's own annotated record or the record they direct a partner to make." },
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED"],
      variants: {
        SUPPORTED: {
          prompt: `${record} ${supported}`,
          responseMode: "drawing",
          supports: ["keep the original case record available", "use an empty organizer without completing it for the learner"],
        },
      },
    },
  };
}

const draft: Omit<ContentPack, "review"> = {
  id: "life-skills-9-12-fall-2026",
  title: "Life Skills · Grades 9–12 and Adult · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "life_skills",
  gradeBand: "9",
  skillGraphRefs: ["cec-life-skills-9-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: DATE,
  defaultAdaptations: { extraThinkingTimeMs: 7000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: {
    STANDARD: { description: "Read transition case records, compare realistic alternatives and make annotated plans.", supports: ["full case records", "blank annotation space"], responseModes: ["selection", "drawing"] },
    SUPPORTED: { description: "Compare case evidence in shorter steps while keeping every constraint visible.", supports: ["stepwise directions", "blank comparison organizers"], responseModes: ["selection", "drawing"] },
    LOW_VERBAL: { description: "Use brief comparison cues, labels and response cards to weigh the same tradeoffs.", supports: ["short action cues", "visible source facts"], responseModes: ["selection"] },
    NON_VERBAL: { description: "Compare fixed-position records and select through the learner's usual access method.", supports: ["stable response positions", "neutral replay of full options"], responseModes: ["selection"] },
    PRE_SYMBOLIC: { description: "A facilitator presents age-respectful tactile or large-print records, with choices confirmed through an agreed intentional signal.", supports: ["one-piece records and fixed tactile marks", "neutral partner-assisted scanning"], responseModes: ["selection"] },
  },
  assets: [
    card("goal-log", "Audio editing practice log", ["Goal: sample audio editing this month", "Evidence: two clips saved with dates", "Week 1: one clip saved", "Check Friday: one more clip to save"], "A dated goal log shows one of two audio samples saved and one still to complete before Friday."),
    card("program-compare", "Training schedule comparison", ["Learner needs: Tuesday and live captions", "Maple: Tuesday · live captions", "Pier: Thursday · live captions", "Juniper: Tuesday · captions unconfirmed"], "The program comparison shows which options meet a Tuesday schedule and verified live captioning."),
    card("transit-compare", "Fictional station board", ["Central desk arrival needed by 10:00", "Line 7: 09:10 → 09:42 · step-free", "Line 9: 09:18 → 09:49 · stairs only", "Line 4: 09:25 → 10:07 · step-free"], "Three fictional lines list departure, arrival and boarding access. Line 7 is step-free and arrives at 09:42."),
    card("handoff-note", "Event desk handoff record", ["Shift check-in: 14:00", "Complete: tables 1 and 2 checked", "Open: table 3 still needs signs", "Owner: Noor · next check at 14:20"], "The event handoff distinguishes completed tables from an open sign task and names its next owner and check time."),
    card("development-map", "Illustration training options", ["Goal: prepare accessible exhibit labels", "Studio: captions · feedback · Wednesday", "Gallery: captions · no review · Wednesday", "Lab: feedback · Thursday only"], "The fictional adult-training comparison lists access, feedback and meeting-day differences for three options."),
    card("blank-plan", "Decision record", ["Goal or requested outcome: __________", "Evidence and limits from the case: __________", "Choice and next action: __________", "What will you verify and when? __________"], "A four-row blank record for stating a goal, gathering facts, choosing a next action and setting a verification step."),
  ],
  activities: [
    accessible({
      id: "life-912-goal-instruction", title: "Turn an interest into a checkable goal", skillId: GOAL,
      type: "narration", phase: "instruction", difficulty: "intro", tags: [SCHOOL], assetRefs: ["goal-log"],
    }, "Sam wants to find out whether audio editing is a good next step. Sam decides to save two practice clips with dates by Friday. The log shows one dated clip.", [
      "Notice the difference between the broad interest, the two observable samples and the date for checking. One sample is still due before Friday.",
      "Locate the goal. Match the first saved clip to the target of two. Read the check date and mark the remaining action.",
      "Target: two clips. Saved: one. Check: Friday. Follow one remaining step.",
      "Track the interest, target and dated evidence in separate rows. Use a signal to replay any row.",
      "Offer a broad goal card, two sample positions and a Friday marker. Place one dated marker in the first position and model how the empty position records what remains.",
    ]),
    accessible({
      id: "life-912-goal-worked-model", title: "Model a goal-evidence-review record", skillId: GOAL,
      type: "narration", phase: "guided_practice", difficulty: "intro", tags: [SCHOOL],
    }, "Toni wants to test whether caption writing is a suitable next step. Toni chooses three practice captions by April 20. The dated log contains one completed caption.", [
      "A usable goal names an action, a target and a review date. Here the action is practice captions, the target is three, and the check is April 20. Compare the target with the saved evidence: three minus one leaves two captions. Keep the dated first caption, plan two more before the review, and use the review to decide what Toni wants to try next.",
      "Follow the worked reasoning one step at a time. Keep the original case beside the model and pause to revisit any step.",
      "Follow each labeled step and its evidence. Replay a step when needed.",
      "Track the source fact and the next model step together. Use your established signal to revisit any relation.",
      "Read and model each reasoning step using large fixed case and action records. Follow the learner's signals for replay or a pause without turning this teaching example into a test.",
    ]),
    accessible({
      id: "life-912-goal-guided", title: "Choose evidence for a first check", skillId: GOAL,
      type: "multiple_choice", phase: "guided_practice", difficulty: "intro", tags: [SCHOOL], assetRefs: ["blank-plan"],
      choices: choices(0, "Dated draft", "Course title", "Interest only"),
    }, "Mika plans to try caption writing by creating two short captions by May 8. Mika has drafted the first caption.", [
      "Choose the strongest evidence that one part of the goal has happened.",
      "Match the goal's action to one available record. Choose the record that shows the work and when it happened.",
      "One caption made. Choose the record showing it.",
      "Place the goal beside the three record labels. Indicate which record shows a completed action.",
      "Present a caption draft card with a date, a course title card and an interest card. Read all options neutrally and record the learner's signal.",
    ]),
    accessible({
      id: "life-912-goal-independent", title: "Read a progress log on your own", skillId: GOAL,
      type: "multiple_choice", phase: "independent_practice", difficulty: "core", tags: [SCHOOL],
      choices: choices(2, "Three to do", "Target met", "One more trial"),
    }, "Kai wants three equipment setup trials before June 12. The dated log shows two completed trials and a reminder for June 11.", [
      "Choose the next action supported by the log.",
      "Compare the completed count with the target. Use the difference to choose a next action.",
      "Target three. Done two. Choose what remains.",
      "Point to the target and completed count. Signal the matching next action.",
      "Use three fixed target spaces and two completed markers. Leave the comparison to the learner and scan the choices without emphasizing one.",
    ]),
    construct({
      id: "life-912-goal-draw", title: "Make a checkable transition record", skillId: GOAL,
      type: "draw", phase: "independent_practice", difficulty: "core", tags: [SCHOOL], assetRefs: ["blank-plan"],
      rubric: rubric(
        ["target", "Write a measurable target and check date.", "Records an interest without an action.", "Includes an action but omits a count or date.", "States a feasible action count and a date for review."],
        ["progress", "Distinguish current evidence from a next action.", "Does not identify existing progress.", "Records progress or the next action without connecting them.", "Records one completed trial and a feasible next step toward the target."],
      ),
    }, "Dev wants to find out whether event sound setup is a good fit. The rehearsal room is available on Wednesday and Friday. Dev has already logged one setup trial.", "Make a record with a measurable target of at least two trials, a review date and one next action. Use the available room days.", "Fill the blank record one row at a time. Give a target of at least two trials and a review date. Mark the one completed trial and plan another using Wednesday or Friday."),
    accessible({
      id: "life-912-goal-check", title: "Separate a reminder from evidence", skillId: GOAL,
      type: "tap", phase: "formative_check", difficulty: "core", tags: [SCHOOL],
      choices: choices(1, "Calendar ping", "Saved poster", "Room number"),
    }, "Ren's goal is to complete one practice event poster before the check-in. The record contains a calendar reminder, a room number and a dated saved poster.", [
      "Choose which record demonstrates that the action happened.",
      "Look for evidence of completed work rather than information about a future action.",
      "Which record shows the poster exists?",
      "Compare the three record cards with the goal and select the evidence.",
      "Present all three cards at equal size. Ask the learner to match one to evidence of a finished poster and wait for the established signal.",
    ]),
    accessible({
      id: "life-912-goal-reteach", title: "Revise the action after a missed opportunity", skillId: GOAL,
      type: "narration", phase: "reteach", difficulty: "intro", tags: [SCHOOL], assetRefs: ["goal-log"],
    }, "In the audio goal log, one clip is saved and one remains. The practice room is unavailable on Thursday. Friday before the review is available.", [
      "Keep the same goal and logged evidence. Change the next action to a Friday session before review and record that change.",
      "Keep the first clip marked complete. Move the remaining session to Friday before the review.",
      "First clip stays done. Move the other session to Friday.",
      "Track the completed clip separately from the movable session marker.",
      "Model keeping the first dated clip in place while moving only the practice marker from Thursday to Friday.",
    ]),
    accessible({
      id: "life-912-goal-transfer", title: "Track a practice goal at a library studio", skillId: GOAL,
      type: "multiple_choice", phase: "transfer", difficulty: "stretch", tags: [COMMUNITY],
      choices: choices(1, "Restart both", "Log second tour", "Mark both done"),
    }, "At a fictional library studio, Bri wants to compare two accessible exhibit tours by Saturday. Bri has notes from one tour. The second tour is offered on Friday.", [
      "Choose a next action that preserves what is already known and produces evidence for review.",
      "Keep the first note. Compare the Friday option with the Saturday review date before choosing.",
      "One tour noted. Friday offers another. Pick an action.",
      "Follow the first note to the progress record and signal a plan that completes the comparison.",
      "Show the saved note marker, Friday tour marker and Saturday review marker. Scan all actions without moving a marker for the learner.",
    ]),
    accessible({
      id: "life-912-goal-summative", title: "Choose a review note grounded in evidence", skillId: GOAL,
      type: "tap", phase: "summative", difficulty: "core", tags: [SCHOOL],
      choices: choices(2, "One / book Thu", "Zero / book Wed", "One / book Wed"),
      evidenceClaim: { demand: "recognition", note: "Selects an accurate progress status and feasible next action from supplied alternatives." },
      rubric: rubric(
        ["status", "Recognize the actual progress toward the target.", "Selects a note reporting zero progress.", "A separately observed trace locates the saved sample without recording its count.", "Selects a note reporting one completed sample."],
        ["next-action", "Recognize a feasible next action before review.", "Selects a note with no viable follow-up.", "Recognizes another session is needed without locating a feasible time.", "Selects Wednesday, the available session before the Thursday check."],
      ),
    }, "Lee needs two dated portfolio samples by a Thursday review. One is saved. Studio space is available Wednesday only.", [
      "Choose the note that represents the completed work and the best next action.",
      "Check the saved count first. Check which action fits the remaining room time.",
      "One saved, two needed, Wednesday space. Choose a complete note.",
      "Match evidence and date separately, then select one note.",
      "Give the learner a saved-sample marker, room schedule and three decision cards. Read the notes in order and allow time to compare.",
    ]),

    accessible({
      id: "life-912-program-instruction", title: "Screen fictional training programs with two criteria", skillId: PROGRAM,
      type: "narration", phase: "instruction", difficulty: "intro", tags: [SCHOOL], assetRefs: ["program-compare"],
    }, "Ari needs Tuesday sessions and confirmed live captions. Maple has both. Pier has captions on Thursday. Juniper meets Tuesday, but caption access is unconfirmed.", [
      "Check schedule first and confirmed access second. Maple fits both. An unanswered access question is a reason to check, not evidence of a match.",
      "Mark Tuesday on the first pass. Then mark confirmed captions. Follow the row where both conditions are met.",
      "Tuesday and captions. Maple meets both. Juniper still needs checking.",
      "Follow both criterion columns. Mark the row with two confirmed matches.",
      "Offer three large program strips with two labeled positions for schedule and access. Model matching both positions for Maple and separating the unconfirmed marker for Juniper.",
    ]),
    accessible({
      id: "life-912-program-worked-model", title: "Model screening before investigating a program", skillId: PROGRAM,
      type: "narration", phase: "guided_practice", difficulty: "intro", tags: [SCHOOL],
    }, "A fictional training search requires an evening design certificate and confirmed step-free access. Harbor offers that certificate in the evening with step-free access. Hill offers an evening design club with step-free access. Elm offers the certificate in the evening but has no access confirmation.", [
      "Check the required credential before comparing convenience. Hill is a club, so it does not meet the certificate goal. Harbor and Elm meet the credential and schedule conditions. Next check access confirmation. Harbor has a confirmed match, while Elm needs a specific access question. Recommend investigating Harbor first and asking Elm to confirm its entrance before treating it as a match.",
      "Follow the worked reasoning one step at a time. Keep the original case beside the model and pause to revisit any step.",
      "Follow each labeled step and its evidence. Replay a step when needed.",
      "Track the source fact and the next model step together. Use your established signal to revisit any relation.",
      "Read and model each reasoning step using large fixed case and action records. Follow the learner's signals for replay or a pause without turning this teaching example into a test.",
    ]),
    accessible({
      id: "life-912-program-guided", title: "Match a credential goal and commute limit", skillId: PROGRAM,
      type: "multiple_choice", phase: "guided_practice", difficulty: "intro", tags: [SCHOOL], assetRefs: ["blank-plan"],
      choices: choices(2, "Haven", "Dune", "Oak"),
    }, "Zee wants a practice graphic-design certificate within 30 minutes of home. Haven is a design club 15 minutes away. Dune offers the certificate 45 minutes away. Oak offers the certificate 25 minutes away.", [
      "Choose which listed program meets both the credential and commute constraints.",
      "Compare the credential on the first pass. Compare only the qualifying rows with the commute limit.",
      "Certificate plus at most 30 minutes. Choose one option.",
      "Follow each program across both criteria, then indicate the match.",
      "Present each name with its credential and commute as paired markers. Read all three records and keep their positions fixed during the scan.",
    ]),
    accessible({
      id: "life-912-program-independent", title: "Use a confirmed schedule and access record", skillId: PROGRAM,
      type: "multiple_choice", phase: "independent_practice", difficulty: "core", tags: [SCHOOL],
      choices: choices(1, "North Studio", "East Lab", "South School"),
    }, "Rem can attend evenings and needs a confirmed step-free workshop entrance. North Studio is evenings with stairs only. East Lab is evenings and step-free. South School is step-free but meets in the morning.", [
      "Select a first program to investigate using both confirmed details.",
      "Keep the evening criterion and entrance criterion side by side. Mark only an option that meets both.",
      "Evening and step-free. Choose the confirmed match.",
      "Compare the schedule and entrance in each row before selecting.",
      "Offer labeled day and entrance markers on each strip. Read the two requirements and scan the program names without cueing a row.",
    ]),
    construct({
      id: "life-912-program-draw", title: "Build a two-program comparison", skillId: PROGRAM,
      type: "draw", phase: "independent_practice", difficulty: "core", tags: [SCHOOL], assetRefs: ["blank-plan"],
      rubric: rubric(
        ["criteria", "Compare both programs with both stated criteria.", "Records a program name without case evidence.", "Compares one criterion or omits one program.", "Accurately records schedule and live-caption status for both programs."],
        ["verification", "Propose a specific way to confirm unknown information.", "Treats the unknown as confirmed or records no question.", "Notes the gap without a specific question.", "Marks Alder as the confirmed fit and asks Coast's admissions contact whether live captions are available."],
      ),
    }, "Jo needs Monday sessions and live captions. Alder lists Monday and live captions. Coast lists Monday and says captioning is unconfirmed. Both have a fictional admissions contact.", "Draw a comparison with a row for each program. Circle the confirmed match and write one question to verify the other program's captioning.", "Create two blank rows. Compare Monday and caption status in each row. Mark the confirmed match and write what you would ask the other admissions contact."),
    accessible({
      id: "life-912-program-check", title: "Check a missing access detail", skillId: PROGRAM,
      type: "tap", phase: "formative_check", difficulty: "core", tags: [SCHOOL],
      choices: choices(0, "Ask about route", "Assume access", "Compare logos"),
    }, "A fictional workshop fits Yani's schedule. Its brochure has no information about the step-free route Yani needs. The coordinator's contact is listed.", [
      "Choose a useful next action before treating the workshop as a confirmed match.",
      "Name the missing detail and choose how to check it with the listed contact.",
      "Route unknown. Choose how to verify.",
      "Match the missing requirement to a relevant next action.",
      "Put the schedule and unknown access marker in separate places. Read the three actions and scan without treating the unknown as a match.",
    ]),
    accessible({
      id: "life-912-program-reteach", title: "Distinguish verified and unverified access", skillId: PROGRAM,
      type: "narration", phase: "reteach", difficulty: "intro", tags: [SCHOOL], assetRefs: ["program-compare"],
    }, "Maple confirms live captions. Juniper does not say. Both meet on Tuesday.", [
      "Mark Maple as confirmed and Juniper as unknown. Draft a question about live captions for Juniper rather than guessing.",
      "Keep the Tuesday marks the same. Change only the caption-status marks. Put a question marker beside Juniper.",
      "Same day. Caption evidence differs. Ask Juniper.",
      "Compare the access column without moving the schedule markers.",
      "Place identical Tuesday markers on both strips. Model a confirmed caption marker on Maple and a question marker on Juniper.",
    ]),
    accessible({
      id: "life-912-program-transfer", title: "Screen an online orientation option", skillId: PROGRAM,
      type: "multiple_choice", phase: "transfer", difficulty: "stretch", tags: [ONLINE],
      choices: choices(2, "Live 18:00", "Replay audio", "Replay captioned"),
    }, "A fictional orientation catalog lists a live 18:00 session with captions, an audio-only replay and a captioned replay. Morgan needs an asynchronous option with captions.", [
      "Compare delivery format and access. Choose a first option that meets both.",
      "Exclude the live time if the learner needs replay. Compare access on the remaining records.",
      "Replay plus captions. Choose the match.",
      "Follow the format and caption markers, then signal the option meeting both.",
      "Use three large strips for session format and caption status. Read each strip in order and wait for the learner to choose.",
    ]),
    accessible({
      id: "life-912-program-summative", title: "Choose the confirmed fit from a comparison", skillId: PROGRAM,
      type: "tap", phase: "summative", difficulty: "core", tags: [SCHOOL],
      choices: choices(1, "Pine mornings", "Birch afternoons", "Cedar unknown"),
      evidenceClaim: { demand: "recognition", note: "Selects the program that meets both fictional criteria. It does not establish completed program research." },
      rubric: rubric(
        ["time", "Select a program matching the time constraint.", "Selects the morning-only program.", "Identifies afternoon options without applying the other criterion.", "Selects a program listed for afternoons."],
        ["access", "Require confirmed access before classifying the match.", "Treats absent access information as confirmed.", "Identifies an access issue but does not distinguish confirmed from unknown.", "Selects Birch, with confirmed step-free access and afternoon sessions."],
      ),
    }, "Taylor can attend only afternoons and needs confirmed step-free access. Pine is mornings and step-free. Birch is afternoons and step-free. Cedar is afternoons with entrance access unconfirmed.", [
      "Choose which program the facts support as a confirmed fit.",
      "Check the time on each row. Check verified entrance access before choosing.",
      "Afternoons and confirmed step-free. Pick one row.",
      "Compare both labels on all three program cards and select a confirmed match.",
      "Present the schedule and entrance records as separate markers within each option. Read all entries neutrally and accept one intentional selection.",
    ]),

    accessible({
      id: "life-912-transit-instruction", title: "Work backward from the arrival requirement", skillId: TRANSIT,
      type: "narration", phase: "instruction", difficulty: "intro", tags: [TRANSPORT], assetRefs: ["transit-compare"],
    }, "At a fictional station, the central desk appointment is at 10:00. Line 7 arrives at 09:42 with step-free boarding. Line 9 arrives at 09:49 with stairs only. Line 4 arrives at 10:07 with step-free boarding.", [
      "First check whether each line meets the arrival time. Then check the boarding requirement. For a step-free trip, Line 7 meets both. Recheck any service notices before leaving.",
      "Mark the 10:00 deadline. Then compare boarding access on the trips arriving before it. Follow Line 7.",
      "Before 10:00 and step-free. Line 7 meets both.",
      "Track arrival and boarding as two columns. Trace the line that matches both.",
      "Use a broad timeline and separate boarding symbols. Model Line 7's time and access without mixing the two criteria.",
    ]),
    accessible({
      id: "life-912-transit-worked-model", title: "Model a transfer-time and arrival check", skillId: TRANSIT,
      type: "narration", phase: "guided_practice", difficulty: "intro", tags: [TRANSPORT],
    }, "A fictional trip requires a transfer wait of at least 8 minutes, step-free boarding on both legs and arrival by 11:00. Cedar reaches the transfer at 10:05, departs at 10:14, has step-free boarding on both legs and arrives at 10:45. Willow reaches it at 10:10, departs at 10:15, has step-free boarding on both legs and arrives at 10:40.", [
      "Find each wait by subtracting transfer arrival from departure. Cedar waits 9 minutes and Willow waits 5. Both arrive before 11:00 and offer the required access, but only Cedar meets the 8-minute connection buffer. Cedar is the supported plan from this record. Check current service notices before relying on a real trip plan.",
      "Follow the worked reasoning one step at a time. Keep the original case beside the model and pause to revisit any step.",
      "Follow each labeled step and its evidence. Replay a step when needed.",
      "Track the source fact and the next model step together. Use your established signal to revisit any relation.",
      "Read and model each reasoning step using large fixed case and action records. Follow the learner's signals for replay or a pause without turning this teaching example into a test.",
    ]),
    accessible({
      id: "life-912-transit-guided", title: "Compare a transfer with a connection buffer", skillId: TRANSIT,
      type: "multiple_choice", phase: "guided_practice", difficulty: "intro", tags: [TRANSPORT], assetRefs: ["blank-plan"],
      choices: choices(0, "Trip Silver", "Trip Amber", "Trip Blue"),
    }, "A fictional trip plan requires a transfer wait of at least 8 minutes and arrival by 12:00. Silver arrives at the transfer at 11:15, departs at 11:25 and arrives at 11:55. Amber transfers from 11:20 to 11:25 and arrives at 11:50. Blue transfers from 11:10 to 11:24 and arrives at 12:06.", [
      "Choose the plan that satisfies the transfer buffer and the final arrival time.",
      "Compare transfer arrival and departure to find the wait. Then compare the final arrival with 12:00.",
      "Wait at least 8 minutes. Arrive by 12:00. Choose the plan.",
      "Track the gap between the first two markers, then the last arrival marker. Indicate a matching row.",
      "Use large time markers at a consistent scale for each transfer. Leave comparison to the learner and read the final arrival for all three plans.",
    ]),
    accessible({
      id: "life-912-transit-independent", title: "Choose a route with an accessible entrance", skillId: TRANSIT,
      type: "multiple_choice", phase: "independent_practice", difficulty: "core", tags: [TRANSPORT],
      choices: choices(1, "Gate West", "Gate North", "Gate East"),
    }, "For a fictional station visit, the learner needs a step-free route and a 15:30 arrival or earlier. West arrives at 15:15 but requires stairs. North arrives at 15:25 on a step-free path. East is step-free but arrives at 15:42.", [
      "Choose the route that meets both the access and time constraints.",
      "Keep the step-free and arrival limits visible. Compare both for each entrance.",
      "Step-free and by 15:30. Pick a gate.",
      "Use separate markers for the time limit and boarding type. Signal a matching route.",
      "Read all three path descriptions at the same pace. Let the learner compare fixed time and access markers before scanning the gate names.",
    ]),
    construct({
      id: "life-912-transit-draw", title: "Annotate a route and a backup", skillId: TRANSIT,
      type: "draw", phase: "independent_practice", difficulty: "core", tags: [TRANSPORT], assetRefs: ["blank-plan"],
      rubric: rubric(
        ["route", "Record an on-time step-free route with its times.", "Selects a route that fails a stated constraint.", "Selects Harbor but leaves departure or arrival blank.", "Records Harbor departure at 09:00 and arrival at 09:35, with step-free access."],
        ["backup", "Identify a useful verification or backup step.", "Leaves no backup or guesses that an unavailable route works.", "Names a backup without explaining when to use it.", "Records a trigger for checking the fictional desk or confirming alternate step-free service if Harbor changes."],
      ),
    }, "A fictional visitor center asks for arrival by 09:45. Harbor departs 09:00 and arrives 09:35, step-free. Hill departs 09:05 and arrives 09:30, stairs only. Grove departs 09:15 and arrives 09:55, step-free. The station has a staffed information desk.", "Annotate a route card with departure, arrival, access and a way to verify a backup if the chosen route changes.", "Make four rows for departure, arrival, access and backup. Use the case board to fill each row, then mark when you would ask the desk about a change."),
    accessible({
      id: "life-912-transit-check", title: "Use a service notice before setting out", skillId: TRANSIT,
      type: "tap", phase: "formative_check", difficulty: "core", tags: [TRANSPORT],
      choices: choices(0, "Verify alternate", "Use old listing", "Assume lift works"),
    }, "A fictional route card says step-free. A newer notice says the planned station lift is unavailable. The station desk can confirm another accessible entrance.", [
      "Choose what to do before relying on the original route.",
      "Compare the old route card and the newer notice. Select a way to confirm an alternate.",
      "Lift unavailable. Choose the next check.",
      "Match the changed access marker to a verification action.",
      "Present the old card and newer notice separately, with dates in order. Read the three actions neutrally and record the selected check.",
    ]),
    accessible({
      id: "life-912-transit-reteach", title: "Check arrival and access separately", skillId: TRANSIT,
      type: "narration", phase: "reteach", difficulty: "intro", tags: [TRANSPORT], assetRefs: ["transit-compare"],
    }, "Line 9 arrives at 09:49, before 10:00, but uses stairs. Line 7 is step-free and arrives at 09:42.", [
      "A checkmark for time does not settle the access question. Record both columns and use Line 7 when both are required.",
      "Mark Line 9's time as a match. Mark its boarding as a mismatch. Compare both marks with Line 7.",
      "Line 9 fits time only. Line 7 fits time and access.",
      "Place a time marker and an access marker in separate columns. Trace the route with both matches.",
      "Model two independent checks on each row with large tactile indicators. Confirm that an early arrival alone does not show boarding access.",
    ]),
    accessible({
      id: "life-912-transit-transfer", title: "Select a route to a library event", skillId: TRANSIT,
      type: "multiple_choice", phase: "transfer", difficulty: "stretch", tags: [COMMUNITY],
      choices: choices(2, "Front steps", "Park loop", "Side entrance"),
    }, "A fictional library event starts at 18:00. From the drop-off, the front path arrives at 17:52 but has steps. The park loop is step-free and arrives at 18:05. The side entrance path is step-free and arrives at 17:58.", [
      "Choose a step-free arrival before the event using the venue's route board.",
      "Compare the arrival and step-free status on each venue path. Keep both conditions in view.",
      "Step-free before 18:00. Pick a path.",
      "Trace each labeled path and its arrival marker before selecting.",
      "Use a tactile route sketch with entrance names, arrival markers and access symbols. Read the options without emphasizing one entrance.",
    ]),
    accessible({
      id: "life-912-transit-summative", title: "Choose a route using three constraints", skillId: TRANSIT,
      type: "tap", phase: "summative", difficulty: "core", tags: [TRANSPORT],
      choices: choices(1, "Route Birch", "Route Fern", "Route Flint", "Route Reed"),
      evidenceClaim: { demand: "recognition", note: "Selects a feasible simulated route using stated arrival, boarding and connection conditions." },
      rubric: rubric(
        ["schedule", "Select a route meeting arrival time and connection buffer.", "Selects a late route or one with no workable connection.", "Selects a route that meets only one of the two schedule limits.", "Selects a route with at least eight minutes to transfer and arrival by 16:10."],
        ["boarding", "Keep step-free boarding as an independent constraint.", "Selects a route that requires stairs.", "Identifies access as relevant without a confirmed step-free route.", "Selects the confirmed step-free route that also satisfies both schedule limits."],
      ),
    }, "Arrival must be by 16:10, boarding step-free and transfer at least eight minutes. Birch arrives 16:02, waits 10 minutes and has stairs. Fern arrives 16:08, waits 9 minutes and is step-free. Flint arrives 16:04, waits 5 minutes and is step-free. Reed arrives 16:18, waits 11 minutes and is step-free.", [
      "Choose the record satisfying all three constraints.",
      "Check transfer and final arrival first. Then verify boarding for the remaining routes.",
      "By 16:10, 8 minutes or more, step-free. Choose the match.",
      "Compare the three fixed fields on each route record and signal the route meeting them all.",
      "Use three labeled spaces per route strip. Read all the values on each strip before scanning route names.",
    ]),

    accessible({
      id: "life-912-handoff-instruction", title: "Make a work handoff specific", skillId: HANDOFF,
      type: "narration", phase: "instruction", difficulty: "intro", tags: [WORK], assetRefs: ["handoff-note"],
    }, "At a mock event desk, the shift checks in at 14:00. Tables 1 and 2 are checked. Table 3 still needs signs. Noor will handle it and check back at 14:20.", [
      "A useful handoff says what is complete, what is open, who owns the next action and when to check. Say or show those four parts without implying the open task is finished.",
      "Point to completed tables, then the open task. Put the next owner and check time beside the open task.",
      "Done: 1 and 2. Open: signs for 3. Noor, check 14:20.",
      "Trace the completed row and open row. Then match the owner and check time.",
      "Use four large record areas for complete, open, owner and check time. Model moving only completed items to the done area.",
    ]),
    accessible({
      id: "life-912-handoff-worked-model", title: "Model a traceable handoff note", skillId: HANDOFF,
      type: "narration", phase: "guided_practice", difficulty: "intro", tags: [WORK],
    }, "A practice display has six caption cards. Rem has checked four cards and two still need a caption check. Sol has agreed to check those two by 14:30 and report in the shared log. Rem will be available if Sol finds an unreadable card.", [
      "A handoff connects the current status to a named next action, a time and a way to raise a problem. A complete note reads: four of six cards checked; Sol checks the remaining two by 14:30 and records the result in the shared log; ask Rem about any unreadable card. Each part comes from the agreement. The note records responsibility and a next check without assigning blame.",
      "Follow the worked reasoning one step at a time. Keep the original case beside the model and pause to revisit any step.",
      "Follow each labeled step and its evidence. Replay a step when needed.",
      "Track the source fact and the next model step together. Use your established signal to revisit any relation.",
      "Read and model each reasoning step using large fixed case and action records. Follow the learner's signals for replay or a pause without turning this teaching example into a test.",
    ]),
    accessible({
      id: "life-912-handoff-guided", title: "Choose a status update before the check-in", skillId: HANDOFF,
      type: "multiple_choice", phase: "guided_practice", difficulty: "intro", tags: [WORK], assetRefs: ["blank-plan"],
      choices: choices(1, "All done now", "Half done / 10:20", "Wait silently"),
    }, "At 10:05 in a mock workshop, five of ten kits are packed. A delivery delay affects the remaining kits. The group agreed to check progress at 10:20.", [
      "Choose an accurate update that keeps the team informed and preserves its check-in.",
      "State what is done before the reason for the delay. Keep the scheduled check time.",
      "Five of ten. Delayed. Check at 10:20. Pick an update.",
      "Match the completed count and planned check time to one response card.",
      "Offer two distinct count groups and a clock card. Read all update choices without moving any into a completed spot for the learner.",
    ]),
    accessible({
      id: "life-912-handoff-independent", title: "Hand off an open supply count", skillId: HANDOFF,
      type: "multiple_choice", phase: "independent_practice", difficulty: "core", tags: [WORK],
      choices: choices(2, "Dev: complete", "Rin: wait", "Dev: count 13:10"),
    }, "At a fictional supply station, the labels are finished. An open bin count remains. Dev agreed to count it and report by 13:10. Rin has already left the station.", [
      "Choose the handoff that accurately identifies the open task, owner and check time.",
      "Find the unfinished item. Match it to the person who agreed to do it and the check time.",
      "Count open. Dev agreed. Report 13:10. Choose the note.",
      "Trace the open item to the agreed owner and time before selecting.",
      "Use large markers for the label task and bin count. Present the owner and time record and scan the handoff notes neutrally.",
    ]),
    construct({
      id: "life-912-handoff-draw", title: "Build an update a teammate can use", skillId: HANDOFF,
      type: "draw", phase: "independent_practice", difficulty: "core", tags: [WORK], assetRefs: ["blank-plan"],
      rubric: rubric(
        ["status", "Distinguish the completed check and the open task.", "States that all work is complete or omits the status.", "Records one status accurately without separating both.", "Records the completed entrance count and the open map update accurately."],
        ["follow-through", "State a next owner and check time agreed by the group.", "Records neither an owner nor a check time.", "Names an owner or time without the other.", "Records Chen as the agreed owner and 16:20 as the follow-up time."],
      ),
    }, "In a mock visitor shift, the entrance count is complete. The map update remains. Chen agreed to update the map and check in at 16:20.", "Draw or annotate a handoff with completed and open work. Add the agreed owner and time for checking the map.", "Fill the completed and open boxes from the case. In a separate follow-up box, add the agreed owner and check time."),
    accessible({
      id: "life-912-handoff-check", title: "Notify the group when a handoff time changes", skillId: HANDOFF,
      type: "tap", phase: "formative_check", difficulty: "core", tags: [WORK],
      choices: choices(0, "Report revised ETA", "Hide the delay", "Say task finished"),
    }, "A fictional shift team agreed to a 09:40 delivery. At 09:25 you learn it can arrive only at 10:05. The teammate waiting at the receiving desk is available by the agreed message channel.", [
      "Choose what to do with the new time while the teammate can still adjust.",
      "Compare old and new times. Send the confirmed 10:05 change through the agreed channel.",
      "Delivery later. Choose an honest update.",
      "Keep the old and new times separate. Signal an update that gives the new time.",
      "Put 09:40 and 10:05 on separate clock cards. Scan the actions without instructing the learner which to choose.",
    ]),
    accessible({
      id: "life-912-handoff-reteach", title: "Separate responsibility from blame", skillId: HANDOFF,
      type: "narration", phase: "reteach", difficulty: "intro", tags: [WORK], assetRefs: ["handoff-note"],
    }, "The event desk record shows an open sign task. It records the next owner and a check time. The group has no evidence about why the signs are missing.", [
      "State the observable status and agreed next action. Leave guesses about another person's intent out of the record.",
      "Read the open task, then the next owner and check time. Keep the note about work rather than a person.",
      "Signs open. Owner and time. Use facts.",
      "Track the open task separately from the next-owner marker. Replay the evidence-only update.",
      "Model a card stating open signs, Noor and 14:20. Put an unlabeled guess card aside without assigning it to any person.",
    ]),
    accessible({
      id: "life-912-handoff-transfer", title: "Update a campus event crew", skillId: HANDOFF,
      type: "multiple_choice", phase: "transfer", difficulty: "stretch", tags: [SCHOOL],
      choices: choices(2, "All stations ready", "Close help desk", "Jules: caps 15:05"),
    }, "At a mock school exhibition, three demo stations are tested. A fourth needs a caption check. Jules volunteered to check captions and report back at 15:05.", [
      "Choose a concise status message the event crew can act on.",
      "Keep tested stations separate from the open caption check. Match the check to the volunteer and time.",
      "Caption check open. Jules, 15:05. Pick the update.",
      "Trace the open station to its volunteer and check time, then select a message.",
      "Use four fixed station spaces and two status textures. Read the three possible handoffs without completing the fourth station for the learner.",
    ]),
    accessible({
      id: "life-912-handoff-summative", title: "Select a complete handoff before leaving", skillId: HANDOFF,
      type: "tap", phase: "summative", difficulty: "core", tags: [WORK],
      choices: choices(1, "Note A · all done", "Note B · handoff", "Note C · no owner", "Note D · late"),
      evidenceClaim: { demand: "recognition", note: "Recognizes a complete status, next owner and check time in a supplied workplace handoff." },
      rubric: rubric(
        ["status", "Recognize a note that distinguishes complete and open work.", "Selects a note that declares all work complete.", "Recognizes the open task without an accurate completed-work record.", "Selects a note reporting both the shelved orders and the open label check accurately."],
        ["ownership", "Recognize the agreed owner and usable check time.", "Selects a note with no owner or follow-up.", "Selects a note naming the owner but using the wrong check time.", "Selects a note naming Omi and the 17:15 check."],
      ),
    }, "In a fictional stockroom, the orders are shelved. Label checking is open. Omi agreed to check labels at 17:15. Note A says all work is done. Note B says orders shelved, labels open, Omi checks at 17:15. Note C says orders shelved, labels open, no owner or time. Note D says orders shelved, labels open, Omi checks at 18:00.", [
      "Choose the note that reports the status and gives a usable handoff.",
      "Check which notes distinguish the two tasks. Check each remaining note's owner and time.",
      "Shelved, labels open, Omi, 17:15. Match one note.",
      "Compare the work status, owner and check time with the four note records, then signal a selection.",
      "Present all four notes in full with large task and time markers. Let the learner scan without placing the open task in the completed area.",
    ]),

    accessible({
      id: "life-912-development-instruction", title: "Connect further learning to an adult's stated goal", skillId: DEVELOPMENT,
      type: "narration", phase: "instruction", difficulty: "intro", tags: [WORK], assetRefs: ["development-map"],
    }, "An adult case character, Mara, wants to practice accessible exhibit labels with feedback. Mara is available Wednesday and needs captions. Studio has Wednesday, captions and feedback. Gallery has Wednesday and captions but no review. Lab gives feedback on Thursday only.", [
      "Compare each option with the goal, availability and access requirement. Studio is a possible first choice to investigate because all three are documented. Mara still decides whether to take that step.",
      "Find the feedback evidence first, then Wednesday and captions. Follow the row meeting all three.",
      "Goal practice plus feedback. Wednesday, captions. Studio fits the records.",
      "Track the goal and the three confirmed fields without replacing Mara's choice.",
      "Use a personal-goal card and three program strips with large labeled fields. Model finding the documented match, then pause at the choice point to show the person may accept, decline or ask a question.",
    ]),
    accessible({
      id: "life-912-development-worked-model", title: "Model choosing further learning from goal evidence", skillId: DEVELOPMENT,
      type: "narration", phase: "guided_practice", difficulty: "intro", tags: [WORK],
    }, "Ash wants to prepare captioned video demonstrations for work and needs live captions during training. A fictional planning record says Course Birch teaches caption editing, provides live captions and requires a portfolio sample. Course Pine teaches unrelated animation and provides captions. Ash has no portfolio sample yet.", [
      "Compare the course outcomes with Ash's goal first. Birch teaches the needed caption-editing skill; Pine's outcome does not establish that fit. Birch also confirms Ash's access need. The portfolio is an unmet entry requirement, so the next step is to prepare or ask about an acceptable sample before applying. Record the matched outcome, confirmed access, prerequisite and next check separately.",
      "Follow the worked reasoning one step at a time. Keep the original case beside the model and pause to revisit any step.",
      "Follow each labeled step and its evidence. Replay a step when needed.",
      "Track the source fact and the next model step together. Use your established signal to revisit any relation.",
      "Read and model each reasoning step using large fixed case and action records. Follow the learner's signals for replay or a pause without turning this teaching example into a test.",
    ]),
    accessible({
      id: "life-912-development-guided", title: "Check a prerequisite before planning an application", skillId: DEVELOPMENT,
      type: "multiple_choice", phase: "guided_practice", difficulty: "intro", tags: [WORK], assetRefs: ["blank-plan"],
      choices: choices(1, "Assume eligible", "Confirm criterion", "Send private ID"),
    }, "Adult case character Tavi wants a fictional equipment-planning course. The course page says an introductory workshop is required. Tavi completed a similarly named workshop, but the page does not say whether it qualifies. An admissions contact is listed.", [
      "Choose a next action that resolves the prerequisite question before treating eligibility as confirmed.",
      "Separate the known completed workshop from the unconfirmed equivalence. Choose a specific question for the contact.",
      "Workshop done. Match unconfirmed. Choose how to check.",
      "Compare the prerequisite and completion labels. Signal the next verification action.",
      "Offer a prerequisite card, a completion card and an unknown-equivalence marker. Read the three actions in order without presenting equivalence as established.",
    ]),
    accessible({
      id: "life-912-development-independent", title: "Compare three professional-development offers", skillId: DEVELOPMENT,
      type: "multiple_choice", phase: "independent_practice", difficulty: "core", tags: [WORK],
      choices: choices(2, "Offer Marina", "Offer Ridge", "Offer Vale"),
    }, "Adult case character Sol wants evening practice with portfolio feedback. Marina offers morning practice with feedback. Ridge is evening but has no feedback. Vale has evening practice and two feedback sessions.", [
      "Choose the first offer to investigate using the goal and availability.",
      "Match feedback and evening participation independently. Keep Sol's stated goal visible.",
      "Evening plus portfolio feedback. Choose the fit.",
      "Track the two requirement columns and select the documented match.",
      "Use a large evening symbol and a labeled feedback symbol on each offer strip. Read all offer records and wait for the learner's intentional choice.",
    ]),
    construct({
      id: "life-912-development-draw", title: "Outline a learner-controlled next step", skillId: DEVELOPMENT,
      type: "draw", phase: "independent_practice", difficulty: "core", tags: [WORK], assetRefs: ["blank-plan"],
      rubric: rubric(
        ["goal-fit", "Connect a development step to the person's stated goal and access requirement.", "Suggests a step unrelated to the case goal.", "Names relevant training without its access evidence.", "Links exhibit-label practice to a course with verified captions or a specific question about captions."],
        ["next-step", "Record one feasible action and a review point.", "Provides neither a next action nor a review point.", "Records an action or review point without connecting them.", "Records a feasible information request or trial, then a time to review the reply before deciding."],
      ),
    }, "Adult case character Ash wants to learn exhibit-label editing and needs captions. A fictional center offers a captioned trial on Tuesday and an unconfirmed-caption trial on Friday. Ash can attend either and wants to decide after trying a session.", "Draw or annotate a next-step record linked to Ash's goal. Include the access evidence, one information request or trial action, and when Ash will review the result.", "Use one blank row for the goal, one for caption evidence and one for an action. Finish with a review time after the proposed action. Keep the choice with Ash."),
    accessible({
      id: "life-912-development-check", title: "Use a response to update a plan", skillId: DEVELOPMENT,
      type: "tap", phase: "formative_check", difficulty: "core", tags: [WORK],
      choices: choices(0, "Record new date", "Keep old date", "Assume acceptance"),
    }, "An adult case character requested information about a fictional course. The coordinator confirms the trial moved from July 6 to July 9. It is still a trial request, not an admission offer.", [
      "Choose what the plan should update from that reply.",
      "Identify what the reply confirms and what it does not. Update the confirmed date without treating it as admission.",
      "New date July 9. Trial only. Choose the update.",
      "Compare the old and confirmed dates. Signal a plan change supported by the reply.",
      "Present two dated calendar cards and a trial-request label. Scan the possible updates without adding an admission marker.",
    ]),
    accessible({
      id: "life-912-development-reteach", title: "Compare the course evidence with the goal", skillId: DEVELOPMENT,
      type: "narration", phase: "reteach", difficulty: "intro", tags: [WORK], assetRefs: ["development-map"],
    }, "Mara's goal is practice with feedback. The Gallery title sounds relevant, but its record says there is no review. Studio confirms feedback, Wednesday and captions.", [
      "A promising title is a clue for research, not proof of fit. Compare the listed learning opportunity, access and schedule before deciding what to ask or try.",
      "Keep the goal at the top. Mark the feedback row separately from the title. Trace the option with evidence for all requirements.",
      "Title alone is not feedback. Check the record.",
      "Compare the promised activity and actual review field independently of the course name.",
      "Model covering the titles while comparing the three evidence columns. Uncover the titles only after finding the documented match.",
    ]),
    accessible({
      id: "life-912-development-transfer", title: "Plan a next step from an online training catalog", skillId: DEVELOPMENT,
      type: "multiple_choice", phase: "transfer", difficulty: "stretch", tags: [ONLINE],
      choices: choices(2, "Atlas live class", "Harbor video set", "Meadow with review"),
    }, "Adult case character Dani needs asynchronous learning and feedback on a project. The fictional catalog lists Atlas live classes with review, Harbor self-paced videos without review, and Meadow self-paced work with project review.", [
      "Choose an option that fits both delivery and feedback needs before requesting details.",
      "Match asynchronous access, then check for project review. Keep both conditions.",
      "Self-paced and project feedback. Choose the fit.",
      "Trace format and review markers for all three offers, then select.",
      "Offer fixed-format cards paired with separate feedback markers. Read each offer without turning the comparison into a recommendation for the learner's real situation.",
    ]),
    accessible({
      id: "life-912-development-summative", title: "Select a goal-linked adult development record", skillId: DEVELOPMENT,
      type: "tap", phase: "summative", difficulty: "core", tags: [WORK],
      choices: choices(2, "Cedar", "Harbor", "River", "Moss"),
      evidenceClaim: { demand: "recognition", note: "Identifies a feasible fictional development option; enrollment, career advancement and independent real-world decisions are not inferred." },
      rubric: rubric(
        ["learning", "Select the option offering the practice and feedback sought.", "Selects an option without the stated practice opportunity.", "Identifies practice but omits confirmed project feedback.", "Selects exhibit-label practice with confirmed project feedback."],
        ["participation", "Keep availability and access requirements in the decision.", "Selects an option that conflicts with the stated day.", "Matches the day but treats unconfirmed captions as verified.", "Selects Wednesday and confirmed captions alongside the learning criteria."],
      ),
    }, "Adult case character Rafi wants exhibit-label practice with project feedback, can attend Wednesday and needs confirmed captions. Cedar has Wednesday/captions/practice but no feedback. Harbor has Thursday/captions/practice/feedback. River has Wednesday/captions/practice/feedback. Moss has Wednesday/practice/feedback with captions unconfirmed.", [
      "Choose the documented option that fits the goal and both participation needs.",
      "Check practice and feedback first, then day and caption evidence. Choose a confirmed match.",
      "Practice, feedback, Wednesday, confirmed captions. Pick one.",
      "Compare four labeled fields for every offer before signaling the selected record.",
      "Use an age-respectful board with four fields per offer. Read all records, leave unknown access visibly unknown and scan the names neutrally.",
    ]),
  ],
};

// This candidate seal binds the bytes for validation. Approval is recorded on the slice PR.
export const lifeSkills912Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [GOAL, PROGRAM, TRANSIT, HANDOFF, DEVELOPMENT],
  releaseNotes: "AI-authored Compass high-school and adult candidate. Five fictional transition cases teach evidence-based goals, training comparison, accessible route planning, workplace handoffs and adult development choices. No enrollment, workplace competency or independent community performance is certified by selected responses.",
});
