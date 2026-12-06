import type { AgentReview } from "../../types.js";
import { buildIntervention, observe, type Routine } from "./build.js";

const aacAccessReview: AgentReview = {
  writer: "/root/video_runtime",
  reviewer: "/root/contracts",
  reviewedAt: "2026-12-06T22:21:46Z",
  batch: "cx7-aac-guided-2026-12-06",
};

function aacRoutines(setting: string, object: string): Routine[] {
  return [
    {
      id: "core-words",
      title: "Use a familiar core board",
      objective: "Communicate a preference or end a turn using the learner's existing communication system.",
      model: `During ${setting}, the partner models WANT, MORE, STOP and ALL DONE on their own board, then waits. Keep the learner's own board in reach and respond to any clear signal.`,
      visual: "WANT | MORE  ·  STOP | ALL DONE",
      guided: observe(`Want another turn with ${object}? Point, sign, select or use your board. Passing is fine.`, "More", "Stop", "All done"),
      nonSpeakingGuided: { review: aacAccessReview, prompt: "Request another turn or show that you are finished.", labels: ["More", "All done"] },
      independent: observe(`After a turn with ${object}, make a choice about another turn. Use your own communication method.`, "More", "All done"),
      check: observe("Choose whether to continue this turn.", "More", "Stop", "Pass"),
      reteach: "Let the partner model MORE or ALL DONE once on a separate board. Wait without requiring imitation. End the turn when the learner signals stop.",
      transfer: observe("At the next activity, say or show whether you want to continue. Your partner will respond to your choice."),
      assess: observe("Choose an activity or decline. During the turn, communicate whether to continue or stop."),
    },
    {
      id: "commenting",
      title: "Make a comment",
      objective: "Use a preferred communication mode to share an observation or preference.",
      model: `At ${setting}, the partner points to LIKE and THAT on their own board, says “I like that”, then pauses. They sit where the learner can access their own system.`,
      visual: "I  +  LIKE  +  THAT | A comment shares what you notice",
      guided: observe(`If you want to, comment on ${object} using your own board, pointing, signing or typing.`, "I like that", "I don't like that", "Pass"),
      nonSpeakingGuided: { review: aacAccessReview, prompt: "Show what you think about this item, or pass.", labels: ["I like it", "Not for me"] },
      independent: observe("Tell your partner one thing you noticed. You can also pass."),
      check: observe("Give a real comment about this turn. Use the words or signals you choose."),
      reteach: "Model two different true comments on a partner board. Show that a comment can be positive, negative or neutral. Leave time to respond.",
      transfer: observe("When a new object appears in the activity, share one observation with a different partner if you choose."),
      assess: observe("At a new station, make one genuine comment in any communication mode. Your partner checks what they understood."),
    },
    {
      id: "asking",
      title: "Ask for information or help",
      objective: "Ask for information or help in a practical situation without losing independent access to the board.",
      model: `At ${setting}, the partner models WHAT or HELP on their own board before asking about ${object}. They tell the answer or offer help right away.`,
      visual: "WHAT? | HELP | The partner gives useful information",
      guided: observe("A partner is holding a covered example. Would you like to ask what is there or pass?", "What?", "Pass"),
      nonSpeakingGuided: { review: aacAccessReview, prompt: "Ask what is under the cover, or pass.", labels: ["What?", "Pass"] },
      independent: observe(`If a step with ${object} is unclear, ask for the information you need. You can decline help.`),
      check: observe("Choose how to ask a partner to repeat one part of a demonstration, or say it is clear."),
      reteach: "Show WHAT and HELP in context on a separate board. Wait for the learner or continue if they pass. Do not move the learner's hands or controls.",
      transfer: observe("Ask a different partner for one useful detail during a new activity if you need it."),
      assess: observe("Ask for help or information in a new activity. Your partner will offer it and check whether it answers your question."),
    },
    {
      id: "repairing",
      title: "Repair a misunderstanding",
      objective: "Clarify an intended message using repetition, pointing, a changed wording or another communication mode.",
      model: "The partner says what they understood and takes responsibility for checking. They model NO and THAT on their own board, then offer more time or another way to show the message.",
      visual: "NO  ·  THAT | Point, repeat or change modes | Check the intended message",
      guided: observe(`The partner misunderstood which ${object} you meant. Show it again or try another way.`, "Try again", "Point", "Stop"),
      nonSpeakingGuided: { review: aacAccessReview, prompt: "The partner chose the wrong item. Show the one you meant, or stop.", labels: ["Try again", "Stop"] },
      independent: observe("The partner asks whether they have the right item. Confirm, clarify or end the turn."),
      check: observe("Show a way to fix a misunderstood message using your own system."),
      reteach: "The partner restates the message tentatively and leaves room to correct it. They accept no response and do not require another turn.",
      transfer: observe("With a second partner, practise a planned misunderstanding and choose how to clarify the message."),
      assess: observe("When a partner checks a new message, show a clarification or decline to continue. Record which access method the learner chose."),
    },
  ];
}

function socialRoutines(setting: string): Routine[] {
  return [
    {
      id: "conversation",
      title: "Agree on a way to take turns",
      objective: "Agree on an accessible way to join, pause or leave a conversation.",
      model: `At ${setting}, two people agree on a card, signal or typed message to invite a turn. They also agree how to pass or pause.`,
      visual: "Invite a turn | Offer time to reply | Passing is an option",
      guided: observe("Choose a signal that could invite your partner's turn.", "Text", "Gesture", "AAC"),
      independent: observe("Invite a turn or pass in the way that works for you."),
      check: observe("Ask your partner which turn signal works for them."),
      reteach: "Show a typed invitation and a gesture invitation. Let each partner choose a signal and check that both signals are understood.",
      transfer: observe("Agree on a turn signal with a new partner who uses a different response mode."),
      assess: observe("Set up a two-turn conversation with an option to pass. Check that both people can use the signal."),
    },
    {
      id: "perspectives",
      title: "Check another person's perspective",
      objective: "Use available clues and ask respectfully to confirm a perspective instead of inferring it from appearance.",
      model: "One partner likes a busy room and the other wants quiet. Neither has to guess which. They ask which place works and share the reasons if they want to.",
      visual: "Name two possibilities | Ask what works | Accept the response",
      guided: observe("Your group may want quiet or background sound. Offer both choices without guessing.", "Quiet", "Background sound", "Different choice"),
      independent: observe(`At ${setting}, offer two ways to work and ask which the other person prefers.`),
      check: observe("Show a respectful way to ask about a preference. Give your partner an option to pass."),
      reteach: "Say one pair of plausible preferences. Then use a neutral question to check. Let the other person correct your summary.",
      transfer: observe("In a new group, ask what would help a partner take part and accept their answer without pressure."),
      assess: observe("Describe two possible preferences in a new situation. Check with the partner before choosing a plan."),
    },
    {
      id: "flexibility",
      title: "Choose an alternate plan",
      objective: "Choose an alternate plan or request a pause when a shared plan changes.",
      model: `At ${setting}, the original space is unavailable. The group can ask for another space, keep one familiar part of the plan or pause. They explain the change before deciding.`,
      visual: "Say what changed | Offer choices | Keep a pause available",
      guided: observe("A setup changes before a meeting. Offer a different setup or ask for time.", "Different setup", "Pause", "Ask for details"),
      independent: observe("A partner suggests a change. State what you want kept the same, or ask to pause."),
      check: observe("Show a next step after a planned activity changes."),
      reteach: "Use two plan cards. Place the changed part beside the original. Leave the familiar parts and the pause option where both partners can find them.",
      transfer: observe("In a new activity, propose an alternate plan that leaves room for both people's needs."),
      assess: observe("Your usual place is unavailable. Make and explain an alternate plan, with a pause option."),
    },
    {
      id: "advocacy",
      title: "Ask for an access change",
      objective: "Express an access need or a boundary in a preferred mode and check that the response meets it.",
      model: "A person says they need instructions in writing. The partner shares a written set and asks whether it is usable. The person can request a different format.",
      visual: "Name what helps | Ask for a change | Check whether it works",
      guided: observe("The instructions are hard to use. Choose what would make them easier for you.", "Written copy", "Repeat slowly", "Different help"),
      independent: observe(`At ${setting}, tell or show what change will make the activity accessible to you.`),
      check: observe("Choose how to redirect your partner when their first support does not help."),
      reteach: "Offer two ways to state the same request. The partner checks rather than assuming the first support is right.",
      transfer: observe("In another setting, communicate a boundary or access request to a person you choose."),
      assess: observe("Make a new access request and confirm whether it was met. Record the request and response without scoring posture or mode."),
    },
  ];
}

const bands = [
  { band: "3-5", grades: ["3", "4", "5"], aac: "a class design project", item: "template card", social: "a design team" },
  { band: "6-8", grades: ["6", "7", "8"], aac: "a media-club setup", item: "equipment tag", social: "a media club" },
  { band: "9-12", grades: ["9", "10", "11", "12"], aac: "a workshop inventory", item: "sample label", social: "a project planning meeting" },
] as const;

export const COMMUNICATION_INTERVENTIONS = bands.flatMap(({ band, grades, aac, item, social }) => [
  buildIntervention({
    flag: "aacCommunication", title: `AAC communication · Grades ${band}`, band, grades,
    subject: "speech", routines: aacRoutines(aac, item),
    unclaimedPreSymbolic: "Intentional symbolic messages are the target. Offer object-based requests and participation as a separate objective.",
  }),
  buildIntervention({
    flag: "harmonySocialSkills", title: `Harmony social skills · Grades ${band}`, band, grades,
    subject: "sel", routines: socialRoutines(social),
    unclaimedPreSymbolic: "The tasks assess explicit sharing of preferences or plans. Offer partner-supported turn routines as a separate objective.",
  }),
]);
