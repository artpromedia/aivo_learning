import type { DecisionState } from "./vigor-decision.js";

const reasons: Record<string, string> = {
  play_around_hazard: "Playing carefully nearby does not remove or report the hazard.",
  brief_activity_replaces_supervision: "Even a brief entry into water needs responsible adult supervision.",
  remove_all_recovery: "Removing all recovery leaves the body without planned rest.",
  same_portion_for_everyone: "Equal portions do not tell us each character’s appetite or needs.",
  pattern_proves_cause: "A repeated association does not prove that activity caused a feeling.",
  confidence_replaces_consensus: "One confident person cannot replace agreed safety and check-in arrangements.",
  quick_look_is_clear_view: "A quick look cannot remove something blocking the view.",
  peers_replace_emergency_help: "A friend's watching does not alert responsible emergency help.",
  video_replaces_qualified_help: "A video cannot assess this character's need for qualified help.",
  expected_feeling_is_required: "A feeling chart records the character's feeling, not the group's wish.",
  hide_feelings: "Hiding a feeling leaves the character without a way to ask for support.",
  access_without_consent: "A helpful change still needs the affected person's agreement.",
  fixed_character_label: "Labeling the person does not identify a useful next action.",
  old_plan_still_covers_roles: "An old plan may leave the changed group's jobs uncovered.",
  unchanged_routine_always_works: "A changed situation needs a fresh check of the routine.",
  agreement_requires_same_view: "Listening does not require making the other person share your view.",
  food_log_is_judgment: "A log notices patterns; it does not judge foods or the person.",
  more_scrolling_solves_discomfort: "More scrolling can continue the same uncomfortable pattern.",
  confidence_is_evidence: "A confident message is not a checkable source of evidence.",
  matching_others_over_comfort: "Matching others is not a reason to continue an uncomfortable activity.",
  gentle_activity_needs_no_meal: "Gentle activity does not remove the body's need for regular food.",
  copy_plan_without_context: "Another group's schedule may not fit these food and water needs.",
  child_clears_injury: "A player cannot replace responsible adult or qualified injury guidance.",
  no_agreed_jobs: "Without agreed jobs, each person may assume another is getting help.",
  wait_for_request: "Waiting for a request can delay help when the player needs support.",
  borrowed_fit_unchecked: "Borrowing equipment does not confirm that it fits or is safe to use.",
  low_height_replaces_supervision: "A lower height does not replace the required supervision.",
  move_hazard_elsewhere: "Moving a hazard into another path leaves someone else exposed.",
  stranger_is_private_support: "An unverified stranger is not a trusted private support route.",
  teammates_clear_return: "A teammate cannot replace qualified return-to-activity guidance.",
  wipe_replaces_hygiene: "A quick wipe may miss the hygiene steps that limit germ spread.",
  ignore_readiness: "Pressuring a return ignores the character's comfort and readiness.",
  others_choose_feeling: "Someone else cannot decide which feeling the character is noticing.",
  copy_other_groups: "Another group's choices do not replace this group's agreed role card.",
  confidence_covers_all_roles: "Confidence alone does not make one person available for every job.",
  all_or_nothing: "Dropping everything skips the chance to choose workable alternatives.",
  correction_without_consent: "Unwanted corrections can miss the support the teammate is asking for.",
  intent_excuses_error: "An unintended error can still need an honest call under the rules.",
  watching_is_access: "Watching is not the same as offering an accessible way to participate.",
  failed_tool_means_alone: "One unhelpful tool does not mean support or other choices are unavailable.",
  unfamiliar_is_bad: "An unfamiliar food is not a reason to reject the character's option.",
  one_food_covers_every_need: "One food does not have to supply every part of a balanced plan.",
  one_plan_fits_every_setting: "The setting can change what the food or drink plan needs.",
  personal_story_is_proof: "One confident personal story cannot prove the claim for everyone.",
  discomfort_removes_choice: "An uncomfortable attempt calls for alternatives, not removal of choice.",
  memory_replaces_reminders: "Remembering only after a problem occurs skips the planned prevention check.",
  follow_peers: "Following a friend does not check whether the way is clear.",
  wait_and_see: "Waiting for harm to become obvious can delay needed help.",
  handle_alone: "Handling this alone leaves out responsible adult help.",
  keep_secret: "Keeping this secret can prevent the character from getting help.",
  trust_popularity: "Likes show popularity, not whether evidence supports a claim.",
  advertising_is_guidance: "An advertisement sells something; it is not independent guidance.",
  appearance_is_enough: "Appearance alone cannot tell us which food fits the plan.",
  appearance_is_group: "Package color cannot tell us the food's nutrient group.",
  assume_someone_else: "Assuming someone called does not confirm help is on its way.",
  blame_self: "A feeling calls for care, not blame for having the feeling.",
  comparison_is_feedback: "Comparing players does not offer this player useful encouragement.",
  confidence_replaces_plan: "Feeling confident does not replace a check-in or support plan.",
  destination_only: "The destination alone does not tell us if the route is accessible.",
  diagnose_from_clues: "A child cannot diagnose a friend from these clues; seek adult help.",
  favorite_role_first: "Choosing favorites skips the agreed turn-taking plan.",
  feeling_ready_is_clearance: "Feeling ready does not replace qualified return guidance.",
  food_must_be_earned: "Food supports the body; it does not have to be earned by exercise.",
  ideal_plan_only: "A plan needs to work with the resources actually available.",
  leave_it_for_later: "Leaving the problem for later keeps the next group exposed to it.",
  looks_clean_means_clean: "Something can look clean and still carry germs.",
  one_courtesy_fits_all: "A polite choice still needs to respect the other person's wishes.",
  one_entry_proves_cause: "One entry cannot show a whole week's pattern or prove a cause.",
  one_food_one_job: "A food can supply several nutrients with different body jobs.",
  one_pattern_is_diagnosis: "A sample pattern is not a diagnosis of a person.",
  one_tool_fits_all: "A tool that helps someone else may not feel comfortable here.",
  only_one_helper: "If one helper is unavailable, another trusted route is needed.",
  others_set_body_cue: "Someone else's appetite does not tell us this character's needs.",
  package_sets_function: "A package picture does not explain what a nutrient does.",
  peers_replace_supervision: "Peer agreement cannot replace responsible adult supervision.",
  plan_details_later: "The missing check belongs in the plan before the activity starts.",
  push_through: "Pushing through discomfort ignores the body's request for support.",
  recovery_is_optional: "Leaving out recovery does not address the body's need for rest.",
  result_equals_conduct: "The result does not excuse ignoring an agreed rule.",
  same_means_fair: "An identical role can exclude someone who needs a different option.",
  short_activity_is_safe: "A brief activity can still need the missing protection.",
  tasting_is_required: "Learning about food does not require anyone to taste it.",
  unseen_does_not_count: "A risk can matter even when nobody has been hurt yet.",
  winning_first: "Winning does not replace the agreed order or safety checks.",
};
export function decisionOptionFeedback(s: DecisionState, id: string): string {
  const o = s.options.find(o => o.id === id);
  if (!o) throw new Error("Unknown feedback option");
  const cue = s.cues.find(c => c.critical && !o.handles.includes(c.id)) ?? s.cues.find(c => c.critical)!;
  if (cue.text.includes("van blocks")) {
    if (id === "follow_peers") return `${s.title}: Your friend can't see past the van either. Following someone doesn't give you a clear view, so wait with an adult.`;
    if (id === "quick_look_is_clear_view") return `${s.title}: A quick look can't see through the van. Wait with an adult at a spot where you can see clearly.`;
  }
  const reason = reasons[id];
  if (!reason) throw new Error("Missing misconception feedback");
  return `${s.title}: ${reason} Here, “${cue.text}”`;
}
export function decisionHints(s: DecisionState, focus: string): string[] {
  const c = s.cues.find(c => c.critical)!;
  const fragment = c.text.split(" ").slice(0, 3).join(" ");
  const lens = c.type === "needs_adult" ? "supervision or qualified help" : c.type === "source_selling" ? "selling versus evidence" : c.type === "feeling" ? "the character's comfort" : c.type === "body_signal" ? "what the body is communicating" : "what the current plan has not checked";
  const first = c.text.includes("van blocks") ? "Look at what the van does to your view." : `On “${s.title}”, look for a clue about ${lens}.`;
  return [first, `Look closely at “${fragment}…”. What might that change for the character?`, focus === "best_option" ? `Compare plans with “${fragment}…” in mind. Which one actually handles what the character needs?` : focus === "missing_cue" ? `The plan starts “${s.options[1]!.label.split(" ").slice(0, 3).join(" ")}…”. Check what it assumes is already taken care of.` : `Set aside “${s.cues.find(c => !c.critical)!.text}” and look for the clue about ${lens}.`];
}
