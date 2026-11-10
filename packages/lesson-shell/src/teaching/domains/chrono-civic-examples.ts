import type { ChronoCivicExample, ChronoCivicState } from "./chrono-civic-process.js";

export const CHRONO_FIRST_AMENDMENT = "Congress shall make no law respecting an establishment of religion, or prohibiting the free exercise thereof; or abridging the freedom of speech, or of the press; or the right of the people peaceably to assemble, and to petition the Government for a redress of grievances.";
export const CHRONO_PREAMBLE = "We the People of the United States, in Order to form a more perfect Union, establish Justice, insure domestic Tranquility, provide for the common defence, promote the general Welfare, and secure the Blessings of Liberty to ourselves and our Posterity, do ordain and establish this Constitution for the United States of America.";

type Actor = readonly [string, readonly string[], readonly string[]];
const roles: Record<string, readonly Actor[]> = {
  school: [["School nurse", ["Helps with illness or injury at school"], ["Does not drive the school bus"]], ["Bus driver", ["Drives the school bus safely"], ["Does not diagnose an illness"]], ["Teacher", ["Organises classroom learning and support"], ["Does not replace emergency medical care"]]],
  helpers: [["Fire and rescue service", ["Responds to fire emergencies"], ["Does not deliver letters"]], ["Mail carrier", ["Delivers addressed mail"], ["Does not put out fires"]], ["Librarian", ["Helps people find and borrow books"], ["Does not run the fire service"]]],
  leaders: [["Teacher", ["Organises the class's learning and routines"], ["Does not set road traffic signals"]], ["Principal", ["Coordinates the school's operations"], ["Does not replace a crossing guard at the road"]], ["Crossing guard", ["Helps people cross at the assigned crossing"], ["Does not decide classroom assignments"]]],
  services: [["Fire service", ["Responds to fire emergencies"], ["Does not collect household waste"]], ["Waste collection service", ["Collects waste under the supplied town schedule"], ["Does not lend library books"]], ["Public library", ["Provides shared access to books and information"], ["Does not issue road traffic rules"]]],
  town: [["Fictional town council", ["Debates and decides this town's stated local policy"], ["Cannot skip the public process stated in this scenario"]], ["Fictional public works team", ["Carries out the approved local work"], ["Cannot pass a policy merely by starting work"]], ["Fictional town review panel", ["Checks whether the stated procedure was followed"], ["Does not choose a policy just because a reviewer prefers it"]]],
  us: [["US Congress", ["Passes federal legislation through both chambers"], ["One chamber alone cannot complete passage of an ordinary bill"]], ["US President and executive agencies", ["Carries out federal laws; the President signs or vetoes bills"], ["A veto can be overridden by the required votes in both chambers"]], ["US federal courts", ["Decide cases within their jurisdiction and review legal questions"], ["Do not enact an ordinary bill in place of Congress"]]],
  state: [["State legislature in this US example", ["Passes state legislation"], ["Does not enact federal legislation"]], ["State governor in this US example", ["Heads the state executive and signs or vetoes state bills under the stated rules"], ["Does not replace the state legislature's vote"]], ["State courts in this US example", ["Decide cases within their jurisdiction"], ["Do not enact a state bill"]]],
  forms: [["Hereditary monarch in fictional Alder", ["Takes the throne by the succession rule supplied here"], ["This fictional case does not represent every present-day monarchy"]], ["Elected assembly in fictional Birch", ["Chooses policy through the supplied representative procedure"], ["Representatives must follow the stated election and rights rules"]], ["Residents of fictional Birch", ["Choose representatives under the stated eligibility rules"], ["A personal preference is not itself an enacted policy"]]],
};
export type ChronoCivicRecipe = "school" | "helpers" | "leaders" | "services" | "town" | "us" | "state" | "forms";
const participation: NonNullable<ChronoCivicState["participation"]> = [
  { id: "accessible-record", label: "Offer speech, writing, symbols or AAC; record reasons, dissent and the decision", accessible: true, publicRecord: true, acceptsDissent: true },
  { id: "loudest", label: "Let the loudest speaker choose without recording other views", accessible: false, publicRecord: false, acceptsDissent: false },
  { id: "silence-dissent", label: "Take written comments but remove objections from the record", accessible: true, publicRecord: false, acceptsDissent: false },
];
export function chronoCivicExample(construct: string, point: string, recipe: ChronoCivicRecipe, action: ChronoCivicState["action"], cases: readonly [string, string, string], primaryPurpose: NonNullable<ChronoCivicState["scenario"]["primaryPurpose"]> = "fairness", early = false): ChronoCivicExample {
  const states = cases.map((description, phase): ChronoCivicState => {
    const actors = roles[recipe]!.map(([label, powers, limits], index) => ({ id: `actor-${index}`, label, powers: [...powers], limits: [...limits] }));
    const procedure = [
      { id: "proposal", label: "State the problem and proposal", actorId: actors[0]!.id, reason: "Describe the public problem and a proposal before making the decision.", prerequisiteMet: true, needsApproval: false },
      { id: "discussion", label: "Hear options and reasons", actorId: actors[0]!.id, reason: "The stated procedure allows accessible contributions and records different reasons before a decision.", prerequisiteMet: true, needsApproval: false },
      { id: "decision", label: "Make the decision under the supplied rule", actorId: actors[0]!.id, reason: "A majority means more than half, not exactly half. A failed proposal cannot move straight to implementation.", prerequisiteMet: true, needsApproval: true },
      { id: "implementation", label: "Carry out the approved plan", actorId: actors[1]!.id, reason: "The implementer carries out an approved decision; implementing is not the same power as deciding.", prerequisiteMet: true, needsApproval: false },
      { id: "review", label: "Review the procedure and outcome", actorId: actors[2]!.id, reason: "A review checks the stated procedure and the result; it is not evidence that every objective was achieved.", prerequisiteMet: true, needsApproval: false },
    ];
    let target = ["proposal", "implementation", "review"][phase]!;
    if (["school", "helpers", "leaders", "services", "forms"].includes(recipe)) {
      for (let index = 0; index < 3; index++) { procedure[index]!.actorId = actors[index]!.id; procedure[index]!.label = actors[index]!.powers[0]!; procedure[index]!.reason = `${actors[index]!.powers[0]}. ${actors[index]!.limits[0]}.`; procedure[index]!.needsApproval = false; }
      target = procedure[phase]!.id;
    }
    if (action === "next-step") target = phase === 0 ? "proposal" : "discussion";
    if (recipe === "us" || recipe === "state") {
      procedure[0]!.label = "A legislator introduces the bill";
      procedure[1]!.label = "The legislature considers the bill under its rules";
      procedure[2]!.label = recipe === "us" ? "Both chambers pass identical text" : "The state legislature passes the bill under its rules";
      procedure[2]!.needsApproval = false;
      procedure[2]!.prerequisiteMet = action !== "find-block" || phase === 1;
      procedure[2]!.reason = recipe === "us" ? "House and Senate must each pass the same text; this is not a combined vote of both chambers." : "Apply this state's supplied legislative rule; state procedures are not identical everywhere.";
      procedure[3]!.label = "The executive signs the bill or takes the stated next action";
      procedure[3]!.reason = recipe === "us" ? "For this ordinary signature path, the President signs after passage. Veto, override and no-signature paths need their own stated conditions." : "The governor's action follows this state's supplied rules, not an assumed universal procedure.";
      if (phase === 2 && action === "find-block") { procedure[1]!.prerequisiteMet = false; procedure[1]!.reason = "The supplied case says the committee has not advanced the proposal."; }
    }
    const provisionLabels = ["Freedom of speech", "Freedom of the press", "Free exercise of religion"];
    const provisions = provisionLabels.map((label, index) => ({ id: `freedom-${index}`, label, original: CHRONO_FIRST_AMENDMENT, citation: "United States Constitution, First Amendment (1791); National Archives, Bill of Rights transcript", provenance: "public-domain" as const }));
    if (action === "match-provision") { target = "proposal"; procedure[0]!.reason = "This example concerns a government restriction. The First Amendment is not a promise that every private disagreement or every harmful action is protected."; }
    return { title: `${construct}: ${["worked case", "another case", "new case"][phase]}`, context: recipe === "us" || recipe === "state" ? "The proposal and people are fictional; the named US institutional roles are teaching summaries, not quotations or a complete legal procedure." : "A made-up practice community. The roles and procedure below are the rules of this example, not rules for every country or town.",
      jurisdiction: recipe === "us" ? "United States federal example" : recipe === "state" ? "Supplied US state-government example" : "Fictional practice community with supplied rules",
      action, languageStyle: early ? "early" : "standard", actors, steps: procedure, scenario: { description, stepId: target, primaryPurpose, ...(action === "match-provision" ? { provisionId: `freedom-${phase}` } : {}) },
      vote: { method: early ? "plurality" : phase === 1 ? "majority" : "plurality", eligible: early ? 5 + phase : 15 + phase * 3, options: [{ id: "approve", label: phase === 0 ? "Garden plan" : phase === 1 ? "Reading-space plan" : "Play-space plan", votes: early ? 3 : 8 + phase }, { id: "reject", label: "Keep the current arrangement", votes: early ? 2 + phase : 5 + phase * 2 }] },
      policy: { budget: 400 + phase * 50, maxWaitDays: 30, proposals: [{ id: "access-plan", label: "Step-free route within the stated budget", cost: 380 + phase * 50, waitDays: 25, accessible: true }, { id: "stairs-plan", label: "Cheaper stair-only route", cost: 240 + phase * 30, waitDays: 12, accessible: false }, { id: "late-plan", label: "Step-free route after a longer delay", cost: 350 + phase * 50, waitDays: 60, accessible: true }] },
      ...(action === "match-provision" ? { provisions } : {}), participation: early ? participation.map((entry, index) => ({ ...entry, label: ["Give everyone a turn. Keep a note of ideas, even when people disagree.", "Let only the loudest person choose.", "Write down ideas, but hide the ones we do not like."][index]! })) : participation,
      actions: [{ id: "wait-turn", label: "Wait for a turn and let the other person finish", followsRule: true, reason: "The rule gives each person a turn; waiting keeps that turn available." }, { id: "interrupt", label: "Interrupt and take someone else's turn", followsRule: false, reason: "Taking the turn away breaks the stated turn-taking rule." }], view: "setup",
    };
  });
  return { construct, point, demo: states[0]!, guided: states[1]!, fresh: states[2]! };
}
