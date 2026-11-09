/** Compass high-school executive-function candidate. Cases and records are fictional. */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

const SHARED = "aivo.executive-function.9.organize-shared-work";
const REPLAN = "aivo.executive-function.10.replan-on-constraint";
const COMPARE = "aivo.executive-function.11.compare-two-plans";
const LINKS = "aivo.executive-function.12.integrated-memory-system";
const DATE = "2026-11-06T00:00:00Z";
const SCHOOL = "context:school_classroom_and_campus";
const COMMUNITY = "context:community_places_library_clinic_gym";
const WORK = "context:workplace_and_volunteering";
const HOME = "context:home_kitchen_and_household";

function board(id: string, title: string, rows: string[], alt: string): Asset {
  const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  const height = 72 + rows.length * 33;
  const content = rows.map((row, index) =>
    `<rect x="15" y="${48 + index * 33}" width="490" height="29" rx="4" fill="${index % 2 ? "#edf2e9" : "#fff"}"/><text x="28" y="${68 + index * 33}">${escape(row)}</text>`,
  ).join("");
  return {
    id, kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 ${height}"><rect x="5" y="5" width="510" height="${height - 10}" rx="10" fill="#f4f7f1" stroke="#35543f" stroke-width="2"/><g fill="#1d3529" font-family="sans-serif" font-size="16"><text x="28" y="32" font-weight="bold">${escape(title)}</text>${content}</g></svg>`,
    alt,
  };
}

type Row = [id: string, description: string, emerging: string, developing: string, secure: string];
function rubric(first: Row, second: Row): Rubric {
  return {
    criteria: [first, second].map(([id, description, emerging, developing, secure]) => ({
      id, description,
      levels: [
        { score: 0, label: "Emerging", descriptor: emerging },
        { score: 1, label: "Developing", descriptor: developing },
        { score: 2, label: "Secure", descriptor: secure },
      ],
    })),
  };
}
function options(correct: number, ...labels: string[]): Activity["choices"] {
  return labels.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === correct }));
}
type Cues = [standard: string, supported: string, low: string, non: string, facilitator: string];
function access(
  activity: Omit<Activity, "prompt" | "adaptations">,
  facts: string,
  [standard, supported, low, non, facilitator]: Cues,
): Activity {
  const prompt = (task: string) => `Use this practice case. You may pause, pass, or choose a different response method. ${facts} ${task}`;
  const teachingExplanation = activity.type === "narration" ? `${standard}\n\n` : "";
  return {
    ...activity, prompt: prompt(standard),
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: { prompt: prompt(teachingExplanation + supported), responseMode: "selection", supports: ["keep the full record visible", "reveal one comparison step at a time"] },
        LOW_VERBAL: { prompt: prompt(teachingExplanation + low), responseMode: "selection", supports: ["brief cues paired with record labels", "replay without changing the facts"] },
        NON_VERBAL: { prompt: prompt(teachingExplanation + non), responseMode: "selection", supports: ["stable positions for every complete option", "accept the learner's established signal"] },
        PRE_SYMBOLIC: { prompt: prompt(teachingExplanation + `Facilitator: ${facilitator}`), responseMode: "selection", supports: ["age-respectful large or tactile records", "neutral scanning with time for an intentional choice"] },
      },
    },
  };
}
function draftTask(
  activity: Omit<Activity, "prompt" | "adaptations" | "evidenceClaim">,
  facts: string,
  task: string,
  supported: string,
): Activity {
  return {
    ...activity,
    prompt: `${facts} ${task} Take the time you need and use the access tools you choose.`,
    evidenceClaim: { demand: "independent_generation", note: "Score the learner's own diagram or a diagram they direct, including its links and annotations." },
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED"],
      variants: {
        SUPPORTED: { prompt: `${facts} ${supported}`, responseMode: "drawing", supports: ["blank labeled organizer", "retain the complete case record"] },
      },
    },
  };
}

const draft: Omit<ContentPack, "review"> = {
  id: "executive-function-9-12-fall-2026",
  title: "Executive Function · Grades 9–12 · Fall 2026",
  version: "1.0.0", schemaVersion: 1, subject: "executive_function", gradeBand: "9",
  skillGraphRefs: ["k12w2-executive-function-9-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0", publishedAt: DATE,
  defaultAdaptations: { extraThinkingTimeMs: 7000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: {
    STANDARD: { description: "Compare source records and construct traceable plans, revisions and information links.", supports: ["full fictional evidence packets", "blank drafting spaces"], responseModes: ["selection", "drawing"] },
    SUPPORTED: { description: "Break the same record comparison into steps while retaining every requirement.", supports: ["stepwise prompts", "empty organizers without filled solutions"], responseModes: ["selection", "drawing"] },
    LOW_VERBAL: { description: "Use compact cues and labeled records to choose an evidence-based plan.", supports: ["short directions", "the full case remains available"], responseModes: ["selection"] },
    NON_VERBAL: { description: "Compare complete alternatives and respond through an established selection method.", supports: ["fixed option positions", "learner-controlled replay"], responseModes: ["selection"] },
    PRE_SYMBOLIC: { description: "A facilitator presents fixed tactile or large-print plan records and waits for a learner-directed choice.", supports: ["one-piece markers and large records", "neutral partner-assisted scanning"], responseModes: ["selection"] },
  },
  assets: [
    board("version-board", "Shared poster folder", ["v1 · Jules · earlier draft", "v2 · Ren · agreed current draft", "v3 · Mika · experiment", "Current pointer: v2 · preserve all versions"], "A shared-folder record names three versions and authors. The group has marked v2 as current while retaining v1 and v3."),
    board("revision-board", "Change one affected part", ["Goal: six labeled images by Friday", "Camera unavailable Thursday", "Four images done · two remain", "Sketches are allowed · label review remains"], "A revision board keeps the six-image goal, shows four complete and two remaining, and records a camera change and the allowed sketch alternative."),
    board("compare-board", "Two feasible booklet routes", ["Both routes: booklet by Friday, 60 min work", "Route A: 3 × 20 min + peer check", "Route B: 2 × 30 min + self-check", "A depends on peer · B has one late check"], "Two feasible routes use sixty minutes in available blocks. A uses shorter blocks and a peer check, while B uses longer blocks and self-checking."),
    board("link-board", "Trace a commitment", ["Source note → calendar → reminder", "Source: workshop moved to Friday", "Calendar: Friday 16:00, with source link", "Reminder: prepare Thursday, link to file"], "A linked record connects a verified source note, Friday calendar event and Thursday preparation reminder with a file reference."),
    board("blank-review", "Decision and evidence record", ["Goal or obligation: __________", "Facts and dependencies: __________", "Choice or revision: __________", "Evidence that could change it: __________"], "An empty organizer for identifying a goal, facts, a revision and evidence that could change it."),
  ],
  activities: [
    access({
      id: "ef912-shared-instruction", title: "Use the group's current-version marker", skillId: SHARED,
      type: "narration", phase: "instruction", difficulty: "intro", tags: [SCHOOL], assetRefs: ["version-board"],
    }, "The shared poster folder holds v1 by Jules, v2 by Ren and v3 by Mika. The group marked v2 as current. Version 3 is an experiment.", [
      "A larger version number does not replace the group's agreement. Open v2 for current work, preserve the author labels and keep the other versions available for comparison.",
      "Find the agreed-current marker first. Follow it to v2. Keep v1 and v3 in their named places.",
      "Current pointer says v2. Open v2 and retain all authors.",
      "Trace the current pointer separately from the largest version number. Use the agreed signal to replay either record.",
      "Use three fixed version cards with author labels. Model the current pointer on v2 while leaving every card in the folder board.",
    ]),
    access({
      id: "ef912-shared-worked-model", title: "Model version retrieval without losing agreement", skillId: SHARED,
      type: "narration", phase: "guided_practice", difficulty: "intro", tags: [SCHOOL],
    }, "A practice folder contains v2 by Nia, v3 by Bo marked agreed current and v4 by Dev marked experiment. The team wants one sentence from Nia's earlier introduction for comparison.", [
      "Use the agreed-current marker to identify Bo's v3 for ongoing work. The largest version number is an experiment, so it does not change that agreement. Open Nia's v2, copy the requested sentence into a labeled comparison record and keep the original versions and contributor names. This retrieves useful earlier work while preserving the current pointer and authorship.",
      "Follow the worked reasoning one step at a time. Keep the original case beside the model and pause to revisit any step.",
      "Follow each labeled step and its evidence. Replay a step when needed.",
      "Track the source fact and the next model step together. Use your established signal to revisit any relation.",
      "Read and model each reasoning step using large fixed case and action records. Follow the learner's signals for replay or a pause without turning this teaching example into a test.",
    ]),
    access({
      id: "ef912-shared-guided", title: "Retrieve an older section without replacing current work", skillId: SHARED,
      type: "multiple_choice", phase: "guided_practice", difficulty: "intro", tags: [SCHOOL], assetRefs: ["version-board"],
      choices: options(0, "Copy v1; keep v2", "Replace v2 by v1", "Rename all final"),
    }, "The group wants to compare the first paragraph from Jules's v1 with the current poster v2 by Ren. Version 3 remains an experiment.", [
      "Choose an action that retrieves the older paragraph while preserving the agreed current file and authorship.",
      "Separate retrieving a comparison copy from replacing the working document. Keep both authors visible.",
      "Need old paragraph. Keep current v2. Choose a safe copy.",
      "Follow the v1 paragraph to comparison space and keep the current pointer in place before selecting.",
      "Offer a duplicate paragraph marker and the three complete action cards. Let the learner direct the comparison without moving or deleting the current-version marker.",
    ]),
    access({
      id: "ef912-shared-independent", title: "Identify a current script from a revision record", skillId: SHARED,
      type: "multiple_choice", phase: "independent_practice", difficulty: "core", tags: [SCHOOL],
      choices: options(1, "v5 because newest", "v4 as agreed", "v3 from archive"),
    }, "A shared audio-script folder has v3 archived, v4 approved as current and v5 labeled trial. The team needs the current script for rehearsal.", [
      "Select the file justified by the record.",
      "Read each status label before comparing version numbers. Choose the file marked for current use.",
      "Archive, current, trial. Pick the rehearsal version.",
      "Trace each version to its status field, then indicate the current file.",
      "Read three complete version/status pairs in fixed positions. Keep the rehearsal request visible and scan without emphasizing the highest number.",
    ]),
    draftTask({
      id: "ef912-shared-draft", title: "Diagram a recoverable shared workspace", skillId: SHARED,
      type: "draw", phase: "independent_practice", difficulty: "core", tags: [SCHOOL], assetRefs: ["blank-review"],
      rubric: rubric(
        ["current", "Show the agreed current file with its contributor.", "Leaves current work unidentified or selects the trial as current.", "Identifies the current file but omits contributor or status.", "Marks Sam's v2 as current with a consistent version/author naming convention."],
        ["recover", "Keep earlier work retrievable without overwriting the current file.", "Deletes or replaces current work to recover an old passage.", "Retains an earlier file without a clear retrieval path.", "Keeps Ali's v1 and a labeled comparison copy while retaining Sam's v2 and Jo's trial."],
      ),
    }, "The practice folder has v1 by Ali, v2 by Sam agreed current, and v3 by Jo marked trial. The team wants one v1 sentence for comparison.", "Draw a folder/version plan with a naming convention, a current pointer and a way to retrieve the earlier sentence while retaining contributors.", "Use separate spaces for stored versions and the comparison copy. Add authors and a current marker from the case, then show how to retrieve the sentence."),
    access({
      id: "ef912-shared-check", title: "Respond to a conflicting draft", skillId: SHARED,
      type: "tap", phase: "formative_check", difficulty: "core", tags: [SCHOOL],
      choices: options(2, "Overwrite theirs", "Erase both drafts", "Save branch copy"),
    }, "Two contributors edited the same earlier draft. Neither has checked the other's changes. The practice folder can keep both labeled versions.", [
      "Choose a next action that preserves the evidence for comparing changes.",
      "Avoid deciding which edits to keep before both are visible. Choose the action that keeps both contributors' work.",
      "Two edits. Keep both for comparison.",
      "Track each contributor's draft as a separate record and indicate an action preserving both.",
      "Present two named draft cards and an empty comparison area. Scan all action cards without removing either contributor's draft.",
    ]),
    access({
      id: "ef912-shared-reteach", title: "Separate latest from current", skillId: SHARED,
      type: "narration", phase: "reteach", difficulty: "intro", tags: [SCHOOL], assetRefs: ["version-board"],
    }, "In the poster folder, v3 is the newest file but it is labeled experiment. The agreed current pointer still identifies v2.", [
      "Use the current pointer for rehearsal and keep the experiment for later review. The labels serve different purposes.",
      "Read the newest number and current pointer separately. Model opening v2 while leaving v3 available.",
      "Newest is v3. Current is v2. The pointer decides rehearsal use.",
      "Place the newest and current indicators in separate columns and follow the current indicator.",
      "Model two distinct markers, one for time order and one for agreement, without removing the newer experiment.",
    ]),
    access({
      id: "ef912-shared-transfer", title: "Recover a source section for a volunteer handbook", skillId: SHARED,
      type: "multiple_choice", phase: "transfer", difficulty: "stretch", tags: [WORK],
      choices: options(1, "Replace B by A", "Copy A section", "Delete C trial"),
    }, "A volunteer handbook keeps A by Noor as an earlier version, B by Tess as agreed current and C by Ivo as a trial. The team asks to compare Noor's welcome section with the current section.", [
      "Choose the retrieval action that respects the current record and prior contribution.",
      "Keep B marked current while bringing the relevant A section into comparison space.",
      "Need Noor's section. Keep Tess's current file.",
      "Trace the requested contribution to a comparison copy and signal the matching action.",
      "Use three author/version cards and a separate comparison mat. Read the request and actions without moving the current marker.",
    ]),
    access({
      id: "ef912-shared-summative", title: "Check a current marker and recovery plan", skillId: SHARED,
      type: "tap", phase: "summative", difficulty: "core", tags: [SCHOOL],
      choices: options(2, "C current; copy A", "B current; erase A", "B current; copy A"),
      evidenceClaim: { demand: "recognition", note: "Recognizes a current version and a non-destructive recovery action from supplied records." },
      rubric: rubric(
        ["current", "Choose the file the group marked current.", "Selects C because it has the newest timestamp.", "Locates the current-status field in a separately observed trace but leaves the decision unresolved.", "Selects B as the agreed current file."],
        ["preservation", "Choose a retrieval method that preserves the earlier and current work.", "Chooses to erase A or replace B.", "Retains A without showing how to retrieve the needed section.", "Selects copying A's section while preserving A and B."],
      ),
    }, "The practice folder marks B by Mel as current, A by Cam as an earlier draft and C by Rae as a newer trial. The group needs an A section for comparison.", [
      "Choose the record that gets both current use and recovery right.",
      "Check the current pointer first, then whether the recovery action preserves the stored files.",
      "B is current. Compare an A section. Choose the plan that keeps both.",
      "Compare the current-status and recovery-action fields independently before selecting.",
      "Read each full paired plan. Let the learner compare the current and older-file markers without replacing either.",
    ]),

    access({
      id: "ef912-replan-instruction", title: "Keep the outcome while changing an affected step", skillId: REPLAN,
      type: "narration", phase: "instruction", difficulty: "intro", tags: [SCHOOL], assetRefs: ["revision-board"],
    }, "The project needs six labeled images by Friday. Photos or sketches are allowed. Four images are complete; two remain. The camera becomes unavailable Thursday, but drawing materials are available.", [
      "Keep the six-image goal and label review. Replace the two remaining photo steps with sketches, record that method change and tell the team that the new images will have drawn rather than photographic detail.",
      "Mark completed work first. Find the two affected image steps. Change only their method and preserve the label review and Friday deadline.",
      "Keep four completed images. Sketch two more. Keep labels and Friday.",
      "Trace the fixed goal separately from the changed camera resource. Follow the two revised image steps.",
      "Use six image slots with four completed markers. Model changing the method on the two open slots while leaving the target and review markers in place.",
    ]),
    access({
      id: "ef912-replan-worked-model", title: "Model revising an affected method", skillId: REPLAN,
      type: "narration", phase: "guided_practice", difficulty: "intro", tags: [SCHOOL],
    }, "A mock project needs eight labeled images by Thursday. Six are complete. Photographs or drawings from saved observations are permitted. The camera becomes unavailable, but drawing materials and Wednesday review time remain available.", [
      "Keep the outcome, completed evidence and deadline visible. Eight required minus six complete leaves two images. Change only the unavailable camera step: draw the two remaining images from the saved observations, then review their labels on Wednesday. Record the camera failure and discuss the change from photographic to drawn detail. The revision preserves eight labeled images by Thursday.",
      "Follow the worked reasoning one step at a time. Keep the original case beside the model and pause to revisit any step.",
      "Follow each labeled step and its evidence. Replay a step when needed.",
      "Track the source fact and the next model step together. Use your established signal to revisit any relation.",
      "Read and model each reasoning step using large fixed case and action records. Follow the learner's signals for replay or a pause without turning this teaching example into a test.",
    ]),
    access({
      id: "ef912-replan-guided", title: "Choose a resource change that preserves the target", skillId: REPLAN,
      type: "multiple_choice", phase: "guided_practice", difficulty: "intro", tags: [SCHOOL], assetRefs: ["blank-review"],
      choices: options(0, "Hand-cut six", "Reduce to four", "Wait past Friday"),
    }, "A practice display needs six cut labels by Friday. The powered cutter is unavailable. The teacher has approved safe hand-cut labels as an alternative, and a supervised session is available Thursday.", [
      "Choose a revision that keeps the number of labels and the deadline.",
      "Keep six and Friday as fixed markers. Compare the available alternative with each proposed revision.",
      "Six by Friday. Safe hand-cutting is allowed Thursday. Pick a revision.",
      "Compare target, approved method and completion day in each option.",
      "Offer the fixed target and deadline cards with the approved alternative record. Read each revision without moving a marker toward a choice.",
    ]),
    access({
      id: "ef912-replan-independent", title: "Respond to a failed presentation tool", skillId: REPLAN,
      type: "multiple_choice", phase: "independent_practice", difficulty: "core", tags: [SCHOOL],
      choices: options(2, "Cancel comparison", "Move goal to May", "Use print boards"),
    }, "A project must let visitors compare two design proposals with evidence at tomorrow's session. The projector fails. Both proposals can be printed in a readable format today, and the room has display boards.", [
      "Choose a new route that still gives visitors the required comparison and evidence.",
      "Identify what the projector failure affects. Check which alternative retains the two proposals and evidence at the same session.",
      "Comparison still due tomorrow. Printed evidence is available. Pick a route.",
      "Trace the failure to the presentation step, then compare each alternative with the goal.",
      "Use two proposal cards, the broken-projector symbol and the available print-board record. Scan the routes after reading the goal in full.",
    ]),
    draftTask({
      id: "ef912-replan-draft", title: "Make a revision with a stated tradeoff", skillId: REPLAN,
      type: "draw", phase: "independent_practice", difficulty: "core", tags: [SCHOOL], assetRefs: ["blank-review"],
      rubric: rubric(
        ["preserve-goal", "Retain the required outcome and revise the affected step.", "Changes the target without agreement or leaves the resource failure unresolved.", "Retains the target but leaves the alternative method unclear.", "Keeps six labeled images by Friday, the four completed images and a feasible method for the remaining two."],
        ["tradeoff", "Record why the method changed and a relevant tradeoff.", "Records no reason for the revision.", "Notes the camera loss without a consequence of the alternative.", "Records camera unavailability and a meaningful difference such as drawn versus photographic detail while preserving the review."],
      ),
    }, "A mock display needs six labeled images by Friday. Four are complete. Photos or sketches are permitted. The camera is unavailable Thursday; paper and drawing tools are available. Labels still need review.", "Draw or annotate a revised plan. Show what stays, which steps change, a feasible alternative and one tradeoff to discuss with the group.", "Use separate boxes for the fixed goal, completed work, affected steps and revision. Add why the method changed and one difference the group should know."),
    access({
      id: "ef912-replan-check", title: "Locate the step affected by a source loss", skillId: REPLAN,
      type: "tap", phase: "formative_check", difficulty: "core", tags: [SCHOOL],
      choices: options(1, "Erase observations", "Replace image step", "Drop all captions"),
    }, "The team's observations are saved and its captions have been reviewed. Only a planned new photo cannot be taken because the camera is unavailable. A drawing based on the saved observations is allowed.", [
      "Choose the part of the plan that needs a new route.",
      "Separate completed evidence and reviewed captions from the open photo step. Revise the affected part.",
      "Observations and captions are done. Which step changes?",
      "Track completed and open markers separately. Signal the step affected by the missing resource.",
      "Present saved observations, reviewed captions and the open photo as three distinct cards. Read the resource change and scan the revisions.",
    ]),
    access({
      id: "ef912-replan-reteach", title: "Explain a tradeoff instead of hiding it", skillId: REPLAN,
      type: "narration", phase: "reteach", difficulty: "intro", tags: [SCHOOL], assetRefs: ["revision-board"],
    }, "The camera is unavailable. The permitted sketch alternative keeps the six-image Friday target but changes the visual detail in two images.", [
      "Record the substitution and its reason. Let the group review whether the sketches carry the necessary evidence; do not label them as photographs.",
      "Keep the target visible. Show the revised method and record drawn rather than photographed detail for review.",
      "Sketches replace two photos. State the change and review the evidence.",
      "Trace original method, changed method and review as three separate fields.",
      "Model a revision note that names the camera loss and shows two sketch markers. Keep the evidence-review marker in the plan.",
    ]),
    access({
      id: "ef912-replan-transfer", title: "Adjust a community workshop plan", skillId: REPLAN,
      type: "multiple_choice", phase: "transfer", difficulty: "stretch", tags: [COMMUNITY],
      choices: options(2, "Cancel all access", "Remove one demo", "Use Room Cedar"),
    }, "A community workshop must offer two demonstrations and step-free access at 15:00. Its booked room closes unexpectedly. Room Cedar is available at 15:00, step-free and large enough for both demos. Room Ash has stairs. The team can move the materials before the session.", [
      "Choose the revision that keeps both demonstrations, access and session time.",
      "Keep the three requirements visible. Change the venue using the confirmed replacement record.",
      "Two demos, step-free, 15:00. Pick a feasible revision.",
      "Compare the affected venue field with all fixed requirements before choosing.",
      "Offer two room records and the original session requirements as large markers. Scan revisions without dropping any required access support.",
    ]),
    access({
      id: "ef912-replan-summative", title: "Choose a traceable revision after a changed source", skillId: REPLAN,
      type: "tap", phase: "summative", difficulty: "core", tags: [SCHOOL],
      choices: options(1, "Four images only", "Sketch two; review", "Two unlabeled", "Wait until Monday"),
      evidenceClaim: { demand: "recognition", note: "Selects a feasible revision; the choice does not establish that the project was carried out." },
      rubric: rubric(
        ["outcome", "Retain all required products and the deadline.", "Drops products, labels or the deadline.", "Recognizes the target but leaves one required output unresolved.", "Selects six labeled images by Friday with the four completed images retained."],
        ["revision", "Replace the affected method and keep its review visible.", "Waits for the unavailable tool without a feasible plan.", "Names the alternative without preserving review.", "Selects two permitted sketches and the existing evidence/label review."],
      ),
    }, "A Friday display needs six labeled images. Four are complete. The camera is unavailable until Monday. Sketches are allowed from the saved observations; the team must review the two remaining images and their labels.", [
      "Choose the revision that keeps the target and addresses the tool change.",
      "Check number, labels and Friday first. Then check the alternative method and review.",
      "Keep six labeled images Friday. Choose the revised method plus review.",
      "Compare the fixed outcome and affected method separately on each option card.",
      "Read every plan in full with separate markers for number, labels, deadline and review. Let the learner compare before selecting.",
    ]),

    access({
      id: "ef912-compare-instruction", title: "Weigh two feasible plans using the learner's priorities", skillId: COMPARE,
      type: "narration", phase: "instruction", difficulty: "intro", tags: [SCHOOL], assetRefs: ["compare-board"],
    }, "Both booklet plans finish by Friday in available time. A uses three 20-minute work blocks and a confirmed peer check. B uses two 30-minute blocks and a self-check. Both total 60 work minutes. Eli prefers shorter uninterrupted work blocks. A depends on the peer being present; B's check is late in the schedule.", [
      "A fits Eli's stated preference, with peer availability as a vulnerability. B is still feasible but has longer blocks. Record what could change the choice, such as the peer cancelling.",
      "Compare total work, block sizes and one vulnerability for each plan. Apply Eli's preference without calling either plan universally best.",
      "Both feasible. Eli prefers shorter blocks. A fits, but check peer availability.",
      "Trace both rows in the comparison grid, then mark the priority and its dependency.",
      "Use equal total-work strips with different block divisions. Model the preference marker next to the shorter blocks and a separate question marker for the peer dependency.",
    ]),
    access({
      id: "ef912-compare-worked-model", title: "Model a justified choice with a revision trigger", skillId: COMPARE,
      type: "narration", phase: "guided_practice", difficulty: "intro", tags: [SCHOOL],
    }, "Two plans fit the week. A uses three 20-minute blocks and a confirmed peer check Thursday. B uses two 30-minute blocks and a self-check Wednesday. Lee prefers shorter work blocks and needs a review by Friday.", [
      "Calculate total work before comparing preferences: both plans take 60 minutes. Both currently include a review before Friday. A better matches Lee's shorter-block preference, with peer availability as a dependency. B needs longer blocks but supplies a review without a peer. Choose A from the current record and name a trigger for reconsideration: if the peer cancels, compare the self-check route again.",
      "Follow the worked reasoning one step at a time. Keep the original case beside the model and pause to revisit any step.",
      "Follow each labeled step and its evidence. Replay a step when needed.",
      "Track the source fact and the next model step together. Use your established signal to revisit any relation.",
      "Read and model each reasoning step using large fixed case and action records. Follow the learner's signals for replay or a pause without turning this teaching example into a test.",
    ]),
    access({
      id: "ef912-compare-guided", title: "Select a justification rather than a plan name alone", skillId: COMPARE,
      type: "multiple_choice", phase: "guided_practice", difficulty: "intro", tags: [SCHOOL], assetRefs: ["compare-board"],
      choices: options(0, "Shorter + peer", "Less total work", "No risk at all"),
    }, "Plans A and B both need 60 minutes. A uses three 20-minute blocks and a confirmed peer check. B uses two 30-minute blocks and self-checking. Eli prefers shorter blocks.", [
      "Choose the justification that accurately supports A using the stated priority and its dependency.",
      "Compare the total work first so that a false time-saving claim does not decide the answer. Then read the block sizes and review arrangement.",
      "Same total. Shorter blocks plus peer check. Pick the accurate reason.",
      "Follow total, block size and reviewer fields separately before choosing a justification.",
      "Read the three complete reasons with the two plan strips visible. Keep the peer marker separate so it is not treated as risk-free.",
    ]),
    access({
      id: "ef912-compare-independent", title: "Use new evidence to reconsider the choice", skillId: COMPARE,
      type: "multiple_choice", phase: "independent_practice", difficulty: "core", tags: [SCHOOL],
      choices: options(2, "A unchanged", "Neither can work", "B with self-check"),
    }, "Two routes were planned to finish before Friday. A requires a peer review on Thursday; no substitute reviewer is available. B uses a complete self-check on Wednesday. The peer cancels. Priya's first priority is completing a review before Friday.", [
      "Choose the plan supported by the new evidence and Priya's priority.",
      "Identify the changed dependency. Keep the review requirement and deadline visible while reconsidering both routes.",
      "Peer cancelled. Review still needed before Friday. Choose the feasible route.",
      "Move the cancellation marker beside the affected dependency without changing the goal. Select the route still meeting the priority.",
      "Offer the original plan cards with the cancellation on a separate overlay. Read both review routes and allow the learner to compare.",
    ]),
    draftTask({
      id: "ef912-compare-draft", title: "Make a comparison that could change with evidence", skillId: COMPARE,
      type: "draw", phase: "independent_practice", difficulty: "core", tags: [SCHOOL], assetRefs: ["blank-review"],
      rubric: rubric(
        ["comparison", "Compare two feasible plans by workload, schedule and vulnerability.", "Records a plan name without relevant evidence.", "Compares some fields or omits one route's vulnerability.", "Accurately records both routes' workload, feasible schedule and one stated vulnerability for each."],
        ["justification", "Link a choice to a priority and a possible revision trigger.", "Gives a choice without a reason.", "Uses the priority or names new evidence without connecting both.", "Justifies a choice with the stated preference and identifies evidence that could change it."],
      ),
    }, "Both exhibit-label plans fit the available week. Route Vale uses four 15-minute work blocks plus a peer check Thursday, which could be cancelled. Route Cove uses two 30-minute blocks plus an independent checklist Wednesday, without another reader to notice errors. Niko prefers shorter blocks but requires a completed review by Friday.", "Build a comparison grid. Choose a route for Niko, explain the tradeoff and identify one change in evidence that would make you reconsider.", "Give each route rows for work blocks, review timing and vulnerability. Use Niko's preference to justify a choice, then add a specific event that would trigger a new comparison."),
    access({
      id: "ef912-compare-check", title: "Separate feasibility from preference", skillId: COMPARE,
      type: "tap", phase: "formative_check", difficulty: "core", tags: [SCHOOL],
      choices: options(1, "A has no drawback", "Both; choose by goal", "B is impossible"),
    }, "Two project routes meet the deadline and use resources that are confirmed available. A has shorter work blocks but needs a peer. B has longer blocks but can be completed without a peer.", [
      "Choose the statement that fits the evidence before a learner states a preference.",
      "Mark feasibility on both rows. Keep their tradeoffs separate from a preference that has not been supplied.",
      "Both fit. Different tradeoffs. Choose the evidence statement.",
      "Track confirmed resources and deadline in both records, then compare statements.",
      "Present the two feasible-plan cards with their different dependency markers. Read each statement without inventing a learner preference.",
    ]),
    access({
      id: "ef912-compare-reteach", title: "Record a vulnerability for each feasible route", skillId: COMPARE,
      type: "narration", phase: "reteach", difficulty: "intro", tags: [SCHOOL], assetRefs: ["compare-board"],
    }, "A's peer check depends on another person's availability. B's late self-check leaves less recovery time. Both routes are feasible with the current confirmed schedule.", [
      "Compare different vulnerabilities without turning either into certain failure. Record what to verify and what evidence would change the plan.",
      "Give A a peer-availability question and B a recovery-time question. Keep confirmed feasibility separate from each risk.",
      "A: verify peer. B: protect time to revise. Both can work.",
      "Place the vulnerability markers in different rows and keep the evidence-status markers visible.",
      "Model one verification question for each route. Avoid marking a possible issue as something that has already happened.",
    ]),
    access({
      id: "ef912-compare-transfer", title: "Compare two community-guide routes", skillId: COMPARE,
      type: "multiple_choice", phase: "transfer", difficulty: "stretch", tags: [COMMUNITY],
      choices: options(2, "Choose cheapest", "Assume no outage", "Offline route + check"),
    }, "In ordinary conditions, a fictional community guide can be produced by either route within budget and time. Online Route has automatic format checks but depends on a connection. Offline Route has a manual checklist and needs more formatting decisions. The team prioritizes working during a planned connection outage.", [
      "Choose the plan and justification supported by the stated priority while preserving a check.",
      "Both routes are feasible in ordinary conditions. Compare the known outage with each dependency and retain a verification step.",
      "Outage expected. Choose an offline plan that still checks format.",
      "Match the outage record to the route dependency before selecting the complete plan.",
      "Use two production-route cards and a separate outage notice. Read the verification step on each option and wait for an intentional choice.",
    ]),
    access({
      id: "ef912-compare-summative", title: "Choose a justified plan with a revision trigger", skillId: COMPARE,
      type: "tap", phase: "summative", difficulty: "core", tags: [SCHOOL],
      choices: options(1, "Cove: shortest", "Vale: peer check", "Vale: no risk", "Cove: impossible"),
      evidenceClaim: { demand: "recognition", note: "Selects an evidence-based justification from supplied plans. Generated comparisons are assessed in the drawing task." },
      rubric: rubric(
        ["priority", "Use the stated preference and verified plan facts.", "Selects a false statement about feasibility or time.", "Names a feasible route without linking it to the preference.", "Selects Vale because its shorter blocks fit the stated preference and its review is confirmed."],
        ["revision-trigger", "Keep a specific dependency visible as a reason to reconsider.", "Treats the chosen plan as risk-free.", "Notices a vulnerability without naming evidence that would change the choice.", "Selects the justification that calls for a new comparison if the peer cancels."],
      ),
    }, "Both Vale and Cove fit the week and use the same total work time. Vale has shorter blocks and a confirmed peer check; Cove uses longer blocks and a self-check. Quinn prefers shorter blocks. The Vale justification records that a peer cancellation would trigger reconsideration.", [
      "Choose the accurate plan justification that includes the evidence for choice and a reason to review it.",
      "Check the block preference and confirmed review first. Then check whether the note keeps a real dependency visible.",
      "Same total. Shorter preferred. Peer cancellation would change the evidence. Choose the supported note.",
      "Compare plan facts and the revision-trigger field independently before signaling.",
      "Read each justification in full with the plan grid visible. Keep the possible cancellation separate from the confirmed current booking.",
    ]),
    access({
      id: "ef912-links-instruction", title: "Give a commitment a traceable path", skillId: LINKS,
      type: "narration", phase: "instruction", difficulty: "intro", tags: [SCHOOL], assetRefs: ["link-board"],
    }, "A fictional workshop source note confirms Friday at 16:00. The learner wants a preparation cue one day before and needs a file named Workshop Notes. The calendar links to the source, and the Thursday reminder links to Workshop Notes.", [
      "Trace the source note to the Friday calendar event, then to the Thursday preparation cue and named file. The learner chooses whether these tools are useful; the links make the record checkable.",
      "Give each tool a job: source holds the confirmed details, calendar holds the commitment, reminder cues preparation and opens the needed file.",
      "Source: Friday 16:00. Calendar: that time. Reminder: Thursday and the file.",
      "Follow the source, event and preparation markers in order, then trace the reminder's file link back to Workshop Notes.",
      "Use three large or tactile record cards plus a file card. Model the connections and invite the learner to follow, replay or decline the route.",
    ]),
    access({
      id: "ef912-links-worked-model", title: "Model repairing linked dates and preparation cues", skillId: LINKS,
      type: "narration", phase: "guided_practice", difficulty: "intro", tags: [COMMUNITY],
    }, "Source K5 confirms a fictional workshop moved from Friday 15:00 to Saturday 15:00. The learner wants a preparation reminder one day before it and needs file K-Notes. The calendar still shows Friday and the reminder Thursday.", [
      "Begin with the verified source K5. Update the event to Saturday 15:00. Apply the learner's day-before rule to move the preparation cue to Friday. Link the event and reminder to K5 and K-Notes. Checking both the event and cue prevents the reminder from continuing to point to the old plan.",
      "Follow the worked reasoning one step at a time. Keep the original case beside the model and pause to revisit any step.",
      "Follow each labeled step and its evidence. Replay a step when needed.",
      "Track the source fact and the next model step together. Use your established signal to revisit any relation.",
      "Read and model each reasoning step using large fixed case and action records. Follow the learner's signals for replay or a pause without turning this teaching example into a test.",
    ]),
    access({
      id: "ef912-links-guided", title: "Repair linked records after a verified change", skillId: LINKS,
      type: "multiple_choice", phase: "guided_practice", difficulty: "intro", tags: [SCHOOL], assetRefs: ["link-board"],
      choices: options(0, "Event + cue; link", "Event only", "Delete source note"),
    }, "The workshop was Thursday but its source now confirms Friday at 16:00. The calendar still says Thursday and the preparation reminder still says Wednesday. The learner wants preparation one day before the event and a link to the verified source.", [
      "Choose the complete repair: update the event and preparation cue, and retain the source link.",
      "Compare old and new event days, then apply the learner's day-before cue rule. Check that the evidence remains reachable.",
      "Friday event. Thursday cue. Keep source link. Choose the full repair.",
      "Trace the changed date to both affected records and preserve the source connection before signaling an option.",
      "Present calendar, reminder and source cards separately. Read each complete repair and let the learner indicate which maintains all three connections.",
    ]),
    access({
      id: "ef912-links-independent", title: "Reconnect a preparation cue to the correct file", skillId: LINKS,
      type: "multiple_choice", phase: "independent_practice", difficulty: "core", tags: [WORK],
      choices: options(2, "Use any same title", "Erase commitment", "Link current ID W7"),
    }, "A fictional volunteer orientation is Saturday at 10:00. The learner's preparation reminder should open the confirmed source file with record ID W7. Two files share the title Orientation: W7 is current; W2 is archived. The reminder currently opens W2.", [
      "Choose the repair that lets the learner trace the reminder to the confirmed record.",
      "Match the record ID and current-status field, then preserve the orientation commitment while replacing the wrong file reference.",
      "Same title, different IDs. W7 is current. Repair the reminder link.",
      "Compare each title, ID and status as a group, then select the action linking to the confirmed group.",
      "Present both title/ID/status records in fixed positions and read the required source ID. Do not collapse the two files into one card because their titles match.",
    ]),
    draftTask({
      id: "ef912-links-draft", title: "Build and repair a linked commitment record", skillId: LINKS,
      type: "draw", phase: "independent_practice", difficulty: "core", tags: [SCHOOL, WORK, HOME], assetRefs: ["blank-review"],
      rubric: rubric(
        ["trace", "Connect each obligation to its verified record, scheduled action and chosen cue.", "Leaves obligations disconnected or points to unrelated records.", "Links some tools but leaves one obligation or its source untraceable.", "Shows a complete source-to-calendar-to-cue path for all three obligations, with the needed files reachable."],
        ["repair", "Repair a changed commitment across its affected links.", "Keeps the old workshop date or removes the source evidence.", "Updates the workshop event but leaves its preparation cue inconsistent.", "Moves the workshop event to Friday at 16:00 and its day-before cue to Thursday, retaining source W7 and file W-Notes."],
      ),
    }, "Three mock obligations are recorded: school project check Tuesday 14:00 in source S2, needing file S-Notes; volunteer workshop originally Thursday 16:00 in source W7, needing W-Notes; home seed exchange Sunday 11:00 in source H4, needing H-List. The learner wants a preparation cue one day before each. A verified update in W7 moves the workshop to Friday 16:00.", "Draw or direct a linked notes/calendar/reminder system for all three obligations. Name or label the source and file connections. Show the workshop date repair and which other records stay as recorded.", "Use one row for each obligation and empty spaces for source, calendar, cue and file. Fill and connect the records from the case, then mark the verified workshop change and repair its affected cue."),
    access({
      id: "ef912-links-check", title: "Repair a broken file reference", skillId: LINKS,
      type: "tap", phase: "formative_check", difficulty: "core", tags: [SCHOOL],
      choices: options(1, "Delete the event", "Repair file link", "Trust broken path"),
    }, "A project meeting remains Friday at 13:00 according to its source record. The learner's reminder opens a broken path because the file moved to a new folder. The same file ID P8 is verified in that folder; no meeting date changed.", [
      "Choose the repair that restores access to the needed record while keeping the confirmed commitment.",
      "Separate a moved file from a changed date. Repair the reference to P8 without changing the event.",
      "Date still valid. File moved. Repair P8 link.",
      "Follow the file ID to its verified new location, then select the action that restores that connection.",
      "Use separate event and file-location cards. Keep the confirmed Friday event visible while scanning the link-repair actions.",
    ]),
    access({
      id: "ef912-links-reteach", title: "Keep a cue connected to the full record", skillId: LINKS,
      type: "narration", phase: "reteach", difficulty: "intro", tags: [SCHOOL], assetRefs: ["link-board"],
    }, "The short reminder says Prepare for workshop. Its source note contains Friday 16:00, the workshop location and the needed file. A verified date change would affect the event and the day-before preparation cue.", [
      "A brief cue can open the fuller record rather than carrying every detail. Trace it to the source and calendar; after a verified change, check each affected link.",
      "Follow the reminder to details, then compare the event with the source. If the day changes, check the learner's preparation rule too.",
      "Cue opens details. Source checks date. A changed day may change the cue.",
      "Keep short cue, source details and calendar as distinct records joined by visible or tactile links.",
      "Model following the short cue to the source card, then the calendar. Ask the learner whether to replay a link before modeling a verified date-change repair.",
    ]),
    access({
      id: "ef912-links-transfer", title: "Connect a home board and a calendar after a change", skillId: LINKS,
      type: "multiple_choice", phase: "transfer", difficulty: "stretch", tags: [HOME],
      choices: options(2, "Board only", "Calendar only", "Both + prior cue"),
    }, "A fictional household seed-swap collection was Sunday. Source note H9 confirms it moved to Monday at 11:00. A paper board and phone calendar still say Sunday. The learner wants a preparation cue the day before collection and a way to find H9.", [
      "Choose a linked repair that reaches both schedule records and the learner's preparation cue.",
      "Check the paper and phone records against H9. Move both to Monday, set the cue to Sunday and keep a reference to H9.",
      "Monday collection. Sunday preparation. Repair both and keep H9 reachable.",
      "Trace H9 to the paper record, phone record and preparation cue before indicating the complete repair.",
      "Use separate paper-board and phone-calendar cards with a source marker. Read complete options in fixed positions and let the learner choose a consistent repair.",
    ]),
    access({
      id: "ef912-links-summative", title: "Choose a consistent commitment repair", skillId: LINKS,
      type: "tap", phase: "summative", difficulty: "core", tags: [WORK],
      choices: options(0, "Sat event; Fri cue", "Sat event; Thu cue", "Fri event; Fri cue", "Delete the source"),
      evidenceClaim: { demand: "recognition", note: "Recognizes a consistent repair in a supplied linked system. Designing a system and its repair is assessed only in the independent drawing task." },
      rubric: rubric(
        ["event-source", "Keep the calendar consistent with the verified source.", "Keeps Friday or deletes the verified source.", "Identifies the new date in a separately observed trace but leaves the event unresolved.", "Selects the Saturday 10:00 event connected to source V3."],
        ["preparation", "Apply the learner's stated cue rule after the event changes.", "Keeps the old Thursday preparation cue.", "Recognizes a cue needs checking but does not select its revised day.", "Selects Friday preparation, one day before the revised event, while retaining the file connection."],
      ),
    }, "Source V3 confirms a volunteer demonstration moved from Friday to Saturday at 10:00. The calendar still says Friday and the preparation cue says Thursday. The learner wants preparation one day before the demonstration. Every offered event-and-cue pair keeps source V3 and file Demo Notes linked.", [
      "Choose the event-and-cue repair consistent with the verified date and the learner's rule.",
      "Use V3 for the event day, then count back one day for preparation. Check that the source and file remain reachable.",
      "Saturday event. Prepare one day before. Choose the consistent pair.",
      "Trace each complete pair to the source date and day-before rule independently, then signal a choice.",
      "Present each complete event/cue pair with the same source and file links. Read all records neutrally and accept the learner's intentional selection.",
    ]),
  ],
};

export const executiveFunction912Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [SHARED, REPLAN, COMPARE, LINKS],
  releaseNotes: "AI-authored candidate for review, not human approval. Uses four actual reviewed Grade 9–12 executive-function nodes and their native framework references. Every objective has all seven lesson phases at five functioning levels. Supplied-choice checks claim recognition; optional standard/supported drawing tasks assess learner-generated diagrams and revisions. Scoring concerns traceability and planning evidence, never response speed, obedience or unaided performance.",
});
