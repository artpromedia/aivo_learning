import type { VigorFamily, VigorGradeBand } from "./vigor-schema.js";
import { deriveDecision, type DecisionState } from "./vigor-decision.js";
type CueType = DecisionState["cues"][number]["type"];
export interface DecisionScenario {
  id: string; family: VigorFamily; type: CueType; title: string; setting: string;
  clues: readonly [string, string, string]; plans: readonly [string, string, string];
  tempting: string; other: string; misconception: string; otherMisconception: string; construct: string;
}
const records: readonly (readonly [string, VigorFamily, CueType, string, string, readonly [string,string,string], readonly [string,string,string], string, string, string, string])[] = [
  [
    "crossing",
    "health_safety_help",
    "needs_adult",
    "Crossing practice",
    "walks up to a pretend road crossing",
    [
      "A van blocks the view of traffic.",
      "The crossing signal is not working.",
      "A ball has rolled toward the road."
    ],
    [
      "Wait with an adult for a clear view",
      "Ask an adult to choose a safe crossing",
      "Stay back and tell the supervising adult"
    ],
    "Cross when a friend starts walking",
    "Cross alone after a quick look at the road",
    "follow_peers",
    "quick_look_is_clear_view"
  ],
  [
    "injury",
    "health_safety_help",
    "needs_adult",
    "An injury during play",
    "notices a problem during a pretend game",
    [
      "A player is hurt and cannot keep playing.",
      "A player fell and says their head hurts.",
      "A player looks confused after a head bump."
    ],
    [
      "Pause play and get the supervising adult",
      "Stop play and report the head bump to an adult",
      "Keep the player out of play and get adult help"
    ],
    "Wait to see whether the player can continue",
    "Let the player decide without telling an adult",
    "wait_and_see",
    "child_clears_injury"
  ],
  [
    "emergency",
    "health_safety_help",
    "needs_adult",
    "Emergency help rehearsal",
    "reads an emergency card in a supervised rehearsal",
    [
      "The card says someone has collapsed.",
      "The card says someone is not breathing normally.",
      "The card says an adult cannot wake the person."
    ],
    [
      "Alert an adult and call simulated emergency help",
      "Get an adult to activate emergency help",
      "Ask an adult to summon emergency responders"
    ],
    "Ask a friend to watch while the game continues",
    "Try to handle the emergency without alerting anyone",
    "peers_replace_emergency_help",
    "handle_alone"
  ],
  [
    "emergency-location",
    "health_safety_help",
    "needs_adult",
    "A practice emergency call",
    "takes part in a pretend emergency call",
    [
      "The emergency caller still needs the scene’s location.",
      "No one has confirmed that emergency help was called.",
      "The bystanders do not know who is calling for help."
    ],
    [
      "Tell the adult caller the fictional scene’s location",
      "Ask an adult to confirm the emergency call",
      "Ask an adult to assign a caller and confirm the call"
    ],
    "Assume a bystander already gave all the details",
    "Leave everyone to work out their own jobs",
    "assume_someone_else",
    "no_agreed_jobs"
  ],
  [
    "first-aid",
    "health_safety_help",
    "needs_adult",
    "First aid awareness",
    "reads a fictional first aid situation",
    [
      "A player is bleeding and needs adult help.",
      "A player cannot breathe and needs emergency help.",
      "A player is unwell after an injury and needs urgent help."
    ],
    [
      "Get the supervising adult for the bleeding player",
      "Alert an adult and summon emergency help",
      "Pause play and get urgent adult help"
    ],
    "Try a treatment remembered from a short video",
    "Wait for the player to ask for help first",
    "handle_alone",
    "wait_for_request"
  ],
  [
    "heat",
    "health_safety_help",
    "needs_adult",
    "A heat warning",
    "reads a fictional hot-weather practice card",
    [
      "A player feels dizzy in the heat.",
      "A player seems confused during hot-weather play.",
      "A player says they feel faint in the hot sun."
    ],
    [
      "Stop activity and alert the supervising adult",
      "Get an adult to help the confused player",
      "Pause play and get adult help for the faint feeling"
    ],
    "Encourage the player to finish before taking a break",
    "Offer water but keep the concern between players",
    "push_through",
    "keep_secret"
  ],
  [
    "gear",
    "health_safety_help",
    "needs_adult",
    "Protective gear check",
    "checks a pretend riding setup",
    [
      "The helmet buckle will not close.",
      "The helmet slides over the rider’s eyes.",
      "The activity needs protective gear that is missing."
    ],
    [
      "Wait and ask an adult to help with the buckle",
      "Ask an adult to check the helmet’s fit",
      "Pause and get adult help to find the required gear"
    ],
    "Try a short ride before checking again",
    "Borrow gear without checking whether it fits",
    "short_activity_is_safe",
    "borrowed_fit_unchecked"
  ],
  [
    "hazard",
    "health_safety_help",
    "needs_adult",
    "Check the play area",
    "looks at a picture of an activity space",
    [
      "Broken equipment is in the play space.",
      "A spill makes the play surface slippery.",
      "A sharp object is beside the activity markers."
    ],
    [
      "Keep clear and report the broken equipment to an adult",
      "Pause use of that area and tell an adult about the spill",
      "Stay away and ask an adult to deal with the sharp object"
    ],
    "Play carefully around the problem without reporting it",
    "Move the problem alone so play can start",
    "play_around_hazard",
    "handle_alone"
  ],
  [
    "playground",
    "health_safety_help",
    "needs_adult",
    "A playground choice",
    "looks at a pretend playground scene",
    [
      "There is no supervising adult at the high climbing frame.",
      "A ladder on the climbing frame is damaged.",
      "The supervising adult has closed the wet climbing frame."
    ],
    [
      "Wait for adult supervision before using the frame",
      "Keep off the frame and report the damaged ladder",
      "Use the adult-approved ground-level alternative"
    ],
    "Let an older child supervise the climbing",
    "Try a lower part of the frame without checking",
    "peers_replace_supervision",
    "low_height_replaces_supervision"
  ],
  [
    "storage",
    "health_safety_help",
    "condition",
    "Equipment parking",
    "helps plan the end of a pretend activity",
    [
      "A ball is blocking the marked exit.",
      "A bat has been left across a walking route.",
      "A storage pile blocks a wheelchair route."
    ],
    [
      "Ask the group to return the ball to its marked spot",
      "Arrange for the bat to go back in its rack",
      "Clear the access route using the equipment plan"
    ],
    "Leave the item until everyone else has gone",
    "Move the item to another unmarked walking space",
    "leave_it_for_later",
    "move_hazard_elsewhere"
  ],
  [
    "help-route",
    "health_safety_help",
    "needs_adult",
    "Finding a support route",
    "helps a fictional character find support",
    [
      "The character’s usual trusted adult is unavailable.",
      "The listed support service is closed today.",
      "The character needs help but cannot use a voice call."
    ],
    [
      "Find a second trusted adult through the school help plan",
      "Ask a trusted adult for the listed backup service",
      "Ask a trusted adult to find an accessible support route"
    ],
    "Keep waiting without checking another support route",
    "Ask an online stranger to keep the problem private",
    "only_one_helper",
    "stranger_is_private_support"
  ],
  [
    "crisis",
    "health_safety_help",
    "needs_adult",
    "Urgent support in a story",
    "reads a fictional school help-plan scene",
    [
      "A friend says they may hurt themself.",
      "A friend says they are not safe right now.",
      "A friend asks for secrecy about an immediate danger."
    ],
    [
      "Get a trusted adult right away and follow the help plan",
      "Alert a trusted adult and use the urgent help route",
      "Explain that safety needs adult help, not a secret"
    ],
    "Promise to keep the concern between friends",
    "Wait until tomorrow to see whether the worry changes",
    "keep_secret",
    "wait_and_see"
  ],
  [
    "private-support",
    "health_safety_help",
    "needs_adult",
    "Private support without diagnosis",
    "reads a fictional concern about food and activity",
    [
      "A character repeatedly skips meals and feels unwell.",
      "A character keeps exercising despite pain.",
      "A character is frightened to ask for support."
    ],
    [
      "Connect the character with a trusted adult privately",
      "Get trusted adult or qualified support for the pain",
      "Find a trusted adult and explain privacy limits"
    ],
    "Give the character advice from a video instead of seeking help",
    "Promise that no adult will ever hear the concern",
    "video_replaces_qualified_help",
    "keep_secret"
  ],
  [
    "sun-plan",
    "pe_outdoor_lifetime",
    "condition",
    "Sunny-play planning",
    "plans pretend outdoor play with a supervising adult",
    [
      "The plan has water but no shaded break place.",
      "The group has shade but no water access.",
      "Sun protection has not been checked with the adult."
    ],
    [
      "Add a shaded break place with the adult",
      "Arrange water access before the group goes out",
      "Check sun protection with the supervising adult"
    ],
    "Keep the plan because the play will be brief",
    "Leave the missing item for someone else to arrange",
    "short_activity_is_safe",
    "assume_someone_else"
  ],
  [
    "outdoor-plan",
    "pe_outdoor_lifetime",
    "condition",
    "An outdoor go-or-no-go plan",
    "reviews a fictional adult-supervised outing",
    [
      "The return check-in contact is missing.",
      "The route has no agreed turn-back condition.",
      "The weather warning conflicts with the planned route."
    ],
    [
      "Agree a check-in contact before the supervised outing",
      "Agree when to turn back with the supervising adult",
      "Postpone or change the route with the supervising adult"
    ],
    "Go ahead because everyone knows the general plan",
    "Let the most confident participant decide for everyone",
    "confidence_replaces_plan",
    "confidence_replaces_consensus"
  ],
  [
    "water",
    "pe_outdoor_lifetime",
    "needs_adult",
    "Water-safety planning",
    "reads a pretend waterside activity card",
    [
      "There is no designated adult water supervisor.",
      "The boating plan has no adult-checked life jackets.",
      "The pool entry plan has not been approved by an adult."
    ],
    [
      "Stay out of the water until an adult supervisor is in place",
      "Wait for adult-checked life jackets before boarding",
      "Wait for the supervising adult to approve entry"
    ],
    "Ask a confident swimmer in the group to watch instead",
    "Enter briefly while someone goes to find an adult",
    "peers_replace_supervision",
    "brief_activity_replaces_supervision"
  ],
  [
    "lane-check",
    "pe_outdoor_lifetime",
    "condition",
    "A supervised course change",
    "guides a marker on a pretend supervised travel course",
    [
      "Another mover is beside the lane-change space.",
      "The space behind the marker has not been checked.",
      "The marker’s turn signal has not been shown."
    ],
    [
      "Wait and check space before signaling a lane change",
      "Check behind and beside the marker before changing lanes",
      "Signal and check the clear space before changing lanes"
    ],
    "Change lanes because the destination looks clear",
    "Follow the marker ahead without checking the side",
    "destination_only",
    "follow_peers"
  ],
  [
    "access-plan",
    "pe_outdoor_lifetime",
    "condition",
    "An activity plan that fits",
    "reviews a fictional community activity plan",
    [
      "The group’s route has steps but no step-free option.",
      "The only session costs more than the character’s budget.",
      "The planned trip has no available return transport."
    ],
    [
      "Arrange a step-free supervised route with the organizer",
      "Choose an affordable activity with the organizer",
      "Arrange return transport before confirming the activity"
    ],
    "Book first and solve the access issue on arrival",
    "Assume a friend will fix the problem on the day",
    "plan_details_later",
    "assume_someone_else"
  ],
  [
    "community-group",
    "pe_outdoor_lifetime",
    "condition",
    "Choosing an activity group",
    "compares fictional community activity notices",
    [
      "One group does not list its access arrangements.",
      "The group’s contact details have not been verified.",
      "The session’s equipment requirements are unclear."
    ],
    [
      "Ask the organizer about access before choosing",
      "Verify the organizer’s contact through a trusted directory",
      "Check equipment needs with the organizer before joining"
    ],
    "Choose only from the most exciting picture",
    "Send private details to an unverified message account",
    "appearance_is_enough",
    "stranger_is_private_support"
  ],
  [
    "return-plan",
    "health_hygiene_prevention",
    "needs_adult",
    "A clinician-led return plan",
    "reads a fictional return-to-activity plan",
    [
      "Symptoms have returned during a return-plan stage.",
      "The next stage requires clinician approval not yet given.",
      "The character wants to skip a recovery stage."
    ],
    [
      "Stop and tell an adult or the responsible clinician",
      "Wait for the responsible clinician’s approval",
      "Follow the staged plan with adult and clinician guidance"
    ],
    "Advance because the character wants to return",
    "Let a teammate approve the next stage",
    "feeling_ready_is_clearance",
    "teammates_clear_return"
  ],
  [
    "kitchen",
    "health_hygiene_prevention",
    "condition",
    "A safe food-preparation routine",
    "plans a pretend snack with a supervising adult",
    [
      "Hands have not been washed before preparing food.",
      "A shared utensil touched an unclean surface and may spread germs.",
      "Food needing cold storage has no safe storage plan."
    ],
    [
      "Wash hands before food preparation with adult guidance",
      "Replace or clean the utensil using the adult’s routine",
      "Ask the adult to arrange safe cold storage"
    ],
    "Continue because the food still looks clean",
    "Use a quick wipe instead of checking the hygiene routine",
    "looks_clean_means_clean",
    "wipe_replaces_hygiene"
  ],
  [
    "sleep",
    "health_hygiene_prevention",
    "body_signal",
    "A bedtime habit experiment",
    "reads a fictional sleep-and-energy log",
    [
      "Late messages keep interrupting the planned sleep routine.",
      "The sample log shows tired mornings after a late routine.",
      "The plan has no protected wind-down space."
    ],
    [
      "Test a notification boundary and compare later log entries",
      "Try an earlier routine and compare the sample log",
      "Plan a quieter wind-down with a trusted adult"
    ],
    "Change every habit at once and assume the cause is clear",
    "Treat one tired morning as proof of a sleep disorder",
    "one_entry_proves_cause",
    "one_pattern_is_diagnosis"
  ],
  [
    "feelings-chart",
    "health_relationships_wellbeing",
    "feeling",
    "Reading a feelings chart",
    "looks at a fictional before-and-after play chart",
    [
      "The character marked worried before the game.",
      "The character marked calm after a gentle activity.",
      "The character marked not sure after the game."
    ],
    [
      "Keep the worried mark and offer a choice of support",
      "Record the calm mark without claiming all activity causes calm",
      "Respect the not-sure mark and offer a later check-in"
    ],
    "Mark the feeling the group expected instead",
    "Tell the character that worried feelings mean they played badly",
    "expected_feeling_is_required",
    "blame_self"
  ],
  [
    "calm-choice",
    "health_relationships_wellbeing",
    "feeling",
    "Choosing a quiet reset",
    "reads a fictional character’s pause card",
    [
      "The noisy room feels overwhelming to the character.",
      "The character wants a quiet pause before rejoining.",
      "The character does not find the first calming tool helpful."
    ],
    [
      "Offer a quieter space and a trusted adult if needed",
      "Respect the pause and agree a way to signal readiness",
      "Offer another comfortable tool without pressure"
    ],
    "Insist on the tool that worked for another person",
    "Insist on joining again before the character feels ready",
    "one_tool_fits_all",
    "ignore_readiness"
  ],
  [
    "body-feeling",
    "health_relationships_wellbeing",
    "feeling",
    "A body-feeling picture",
    "reads a fictional character’s body-outline card",
    [
      "The character marks a tight tummy beside a worry card.",
      "The character chooses not sure about the body feeling.",
      "The character’s hands feel tense before a new game."
    ],
    [
      "Accept the worry cue and offer a comfortable support choice",
      "Accept not sure without asking for private details",
      "Offer a pause and a trusted-adult check-in if wanted"
    ],
    "Tell the character to hide the feeling and keep playing",
    "Choose a feeling for the character without checking",
    "hide_feelings",
    "others_choose_feeling"
  ],
  [
    "role-order",
    "health_relationships_wellbeing",
    "condition",
    "Reading the next role card",
    "helps a fictional group follow its activity cards",
    [
      "The next role card gives a new person the equipment job.",
      "The station card shows a different next activity.",
      "The turn marker shows it is another player’s turn."
    ],
    [
      "Hand over the equipment job using the role card",
      "Check the route card before changing stations",
      "Wait in the agreed space until the turn marker changes"
    ],
    "Keep the favorite role until someone complains",
    "Copy another group instead of checking the card",
    "favorite_role_first",
    "copy_other_groups"
  ],
  [
    "access-consent",
    "health_relationships_wellbeing",
    "condition",
    "Agreeing an access change",
    "helps plan a fictional group game",
    [
      "A teammate has not agreed to the proposed access change.",
      "The new rule leaves one player without a meaningful role.",
      "The equipment change removes the game’s shared challenge."
    ],
    [
      "Ask the teammate which access change they want to try",
      "Agree a useful role and check whether it works",
      "Revise the rule with players so access and challenge remain"
    ],
    "Make the change without asking the affected player",
    "Keep the original rule because it treats everyone identically",
    "access_without_consent",
    "same_means_fair"
  ],
  [
    "conduct",
    "health_relationships_wellbeing",
    "condition",
    "A conduct goal from evidence",
    "reads a fictional group’s play notes",
    [
      "The notes show one player interrupting a teammate’s turn.",
      "The notes show a disputed call without the agreed signal.",
      "The notes show a player leaving equipment for others."
    ],
    [
      "Choose a turn-taking goal tied to the observed interruption",
      "Choose a goal to use the agreed signal for disputes",
      "Choose a shared-equipment goal tied to the notes"
    ],
    "Say the player is always unfair instead of choosing a next step",
    "Set a goal from the final game result alone",
    "fixed_character_label",
    "result_equals_conduct"
  ],
  [
    "team-role",
    "health_relationships_wellbeing",
    "condition",
    "Following through on a shared role",
    "helps a fictional group organize an activity",
    [
      "The equipment helper cannot attend the next session.",
      "Two people think someone else is leading the station.",
      "The agreed role has no accessible way for one player to join."
    ],
    [
      "Agree a backup helper and update the role plan",
      "Confirm a station leader with the group",
      "Agree an accessible role with the participant"
    ],
    "Leave the old role plan unchanged",
    "Assign every missing job to the most confident player",
    "old_plan_still_covers_roles",
    "confidence_covers_all_roles"
  ],
  [
    "transition-support",
    "health_relationships_wellbeing",
    "condition",
    "A weekly support plan",
    "reviews a fictional post-school routine",
    [
      "The support contact is unavailable on the planned day.",
      "The weekly plan leaves no recovery space.",
      "The character has no backup if transport changes."
    ],
    [
      "Add a verified backup support contact",
      "Protect a manageable recovery space in the routine",
      "Agree a backup activity and transport plan"
    ],
    "Keep the routine unchanged and hope it works",
    "Drop every commitment rather than checking alternatives",
    "unchanged_routine_always_works",
    "all_or_nothing"
  ],
  [
    "friendly-ending",
    "health_relationships_wellbeing",
    "condition",
    "Closing a game respectfully",
    "reads a fictional game-ending card",
    [
      "A player prefers a wave instead of a handshake.",
      "A teammate uses AAC for the closing message.",
      "The game ended in a loss and the group still needs to close."
    ],
    [
      "Offer the player’s chosen wave without pressure",
      "Leave space for the teammate’s AAC closing message",
      "Use the agreed respectful closing message"
    ],
    "Insist that everyone uses the same physical greeting",
    "Skip courtesy because the game did not go as hoped",
    "one_courtesy_fits_all",
    "result_equals_conduct"
  ],
  [
    "encouragement",
    "health_relationships_wellbeing",
    "condition",
    "Feedback that notices an action",
    "reads a fictional teammate’s practice notes",
    [
      "The teammate kept trying the agreed control cue.",
      "The teammate asks for one specific cue, not a long list.",
      "The teammate has not agreed to receive coaching."
    ],
    [
      "Notice the teammate’s specific effort with the cue",
      "Offer one clear cue about the observed action",
      "Ask permission before offering a coaching cue"
    ],
    "Compare the teammate with the strongest player",
    "Give several corrections without checking what is wanted",
    "comparison_is_feedback",
    "correction_without_consent"
  ],
  [
    "dispute",
    "health_relationships_wellbeing",
    "feeling",
    "A disagreement during play",
    "reads a fictional disagreement about a game call",
    [
      "A player feels angry after a disputed call.",
      "Two players feel unheard during a disagreement.",
      "A player feels embarrassed after being corrected."
    ],
    [
      "Pause and use the group’s agreed process for the call",
      "Listen to each view before agreeing a restart",
      "Acknowledge the feeling and use a respectful reset"
    ],
    "Argue until the other player accepts the same view",
    "Tell the player that feeling angry makes them a bad teammate",
    "agreement_requires_same_view",
    "blame_self"
  ],
  [
    "self-call",
    "health_relationships_wellbeing",
    "condition",
    "An honest self-call",
    "reads a fictional game-rule card",
    [
      "The ball crossed the line on the character’s own turn.",
      "The character touched equipment outside the agreed rule.",
      "The agreed signal is needed after the character’s foul."
    ],
    [
      "Use the agreed out signal even if no one else noticed",
      "Acknowledge the rule break and follow the restart rule",
      "Make the agreed self-call and restart fairly"
    ],
    "Wait to see whether someone else calls it",
    "Keep playing because the mistake was not intentional",
    "unseen_does_not_count",
    "intent_excuses_error"
  ],
  [
    "inclusion",
    "health_relationships_wellbeing",
    "condition",
    "Making room for teammates",
    "reads a fictional group’s participation notes",
    [
      "One teammate has had no chance to receive a pass.",
      "The same players keep choosing every group role.",
      "A quieter teammate has not had a way to share an idea."
    ],
    [
      "Offer the teammate a meaningful passing option",
      "Share roles with participant input",
      "Offer speech, text, sign, or AAC ways to contribute"
    ],
    "Keep choosing only the most practiced players",
    "Ask the teammate to watch instead of checking access",
    "winning_first",
    "watching_is_access"
  ],
  [
    "support-friend",
    "health_relationships_wellbeing",
    "needs_adult",
    "A safe handoff to support",
    "reads a fictional friend-help conversation",
    [
      "A friend describes a worry they cannot manage alone.",
      "A friend says the stress keeps disrupting daily routines.",
      "A friend mentions an immediate danger."
    ],
    [
      "Listen and help connect the friend to a trusted adult",
      "Get trusted adult support without trying to diagnose",
      "Alert a trusted adult right away through the urgent help plan"
    ],
    "Promise to solve the problem without involving anyone",
    "Promise secrecy before understanding the safety concern",
    "handle_alone",
    "keep_secret"
  ],
  [
    "coping-menu",
    "health_relationships_wellbeing",
    "feeling",
    "Testing coping choices",
    "reads a fictional character’s coping-choice notes",
    [
      "A chosen coping tool did not help the character settle.",
      "The character feels worried about a new task.",
      "The character wants support beyond the first coping choice."
    ],
    [
      "Offer another comfortable tool and check how it fits",
      "Choose a manageable next step with optional adult support",
      "Help the character reach a trusted adult"
    ],
    "Assume one tool must work for everyone",
    "Tell the character to manage alone because the first tool failed",
    "one_tool_fits_all",
    "failed_tool_means_alone"
  ],
  [
    "stress-week",
    "health_relationships_wellbeing",
    "condition",
    "Recovery in a busy week",
    "reviews a fictional crowded weekly calendar",
    [
      "The calendar leaves no space for sleep and recovery.",
      "A new deadline has displaced an agreed break.",
      "The plan has more commitments than available space."
    ],
    [
      "Shift a commitment to protect sleep and recovery",
      "Restore a manageable break and review the workload",
      "Choose priorities and ask a trusted adult for planning help"
    ],
    "Fill every remaining space with more work",
    "Remove all recovery to keep every commitment",
    "recovery_is_optional",
    "remove_all_recovery"
  ],
  [
    "food-choice",
    "health_nutrition_food",
    "condition",
    "A food choice without pressure",
    "looks at a fictional class tasting card",
    [
      "The character chose to pass on tasting a new food.",
      "The character wants to mark an unsure response.",
      "A group member is pressuring the character to taste."
    ],
    [
      "Respect the pass and record the character’s choice",
      "Keep the unsure mark without pressure to taste",
      "Ask the adult to support a pressure-free choice"
    ],
    "Ask for a taste before allowing a pass mark",
    "Mark the food as bad because the character passed",
    "tasting_is_required",
    "food_log_is_judgment"
  ],
  [
    "food-jobs",
    "health_nutrition_food",
    "source_evidence",
    "Foods and body jobs",
    "reads a fictional classroom food-reference card",
    [
      "The card links beans with both protein and fiber.",
      "The card links grains with energy for activity.",
      "The card lists calcium foods for growing bones."
    ],
    [
      "Let beans match more than one body-job cue",
      "Use the card’s energy link when placing the grain food",
      "Use the calcium reference to match a food and body job"
    ],
    "Give every food exactly one possible body job",
    "Choose the body job from package size alone",
    "one_food_one_job",
    "package_sets_function"
  ],
  [
    "food-groups",
    "health_nutrition_food",
    "condition",
    "A picture meal plan",
    "helps a fictional character sort familiar food cards",
    [
      "The picture plate has no vegetable card yet.",
      "The card sort puts a grain beside the fruit group.",
      "The plan leaves out a familiar food the character values."
    ],
    [
      "Offer a familiar vegetable choice for the picture plate",
      "Check the group reference and move the grain card",
      "Include a valued food and check the group reference"
    ],
    "Choose foods only by the color of the packaging",
    "Remove a food simply because it is unfamiliar to a classmate",
    "appearance_is_group",
    "unfamiliar_is_bad"
  ],
  [
    "budget-meal",
    "health_nutrition_food",
    "condition",
    "A meal plan that fits",
    "reviews a fictional household’s practice meal plan",
    [
      "The menu costs more than the supplied budget.",
      "The recipe needs kitchen equipment not available in the story.",
      "The busy-day plan has no practical backup meal."
    ],
    [
      "Choose affordable substitutions that keep valued foods",
      "Choose a meal using the available kitchen tools",
      "Add a practical familiar-food fallback"
    ],
    "Keep the menu and ignore the stated limit",
    "Copy an advertised menu without checking what is available",
    "ideal_plan_only",
    "advertising_is_guidance"
  ],
  [
    "hunger",
    "health_nutrition_food",
    "body_signal",
    "Reading a hunger picture",
    "reads a fictional character’s food-and-energy card",
    [
      "The character marks hungry on the picture scale.",
      "The character marks comfortably full after a snack.",
      "The character chooses not sure about the hunger cue."
    ],
    [
      "Offer access to food with a trusted adult’s support",
      "Respect the full cue without pressure to finish",
      "Accept not sure and offer a later check-in"
    ],
    "Choose the cue from what other people ate",
    "Insist the character finishes the same amount as everyone else",
    "others_set_body_cue",
    "same_portion_for_everyone"
  ],
  [
    "snack-pair",
    "health_nutrition_food",
    "source_evidence",
    "Planning an activity snack",
    "reads a fictional snack-reference card",
    [
      "The card pairs a grain food with a protein food.",
      "The card lists an available protein option for a snack.",
      "The card shows a familiar carbohydrate option for activity."
    ],
    [
      "Use the card to pair the grain and protein choices",
      "Add the available protein option to the snack plan",
      "Use the carbohydrate reference without judging foods"
    ],
    "Choose a snack only from its sports-themed packaging",
    "Assume one food has to provide every part of the plan",
    "package_sets_function",
    "one_food_covers_every_need"
  ],
  [
    "food-schedule",
    "health_nutrition_food",
    "condition",
    "Food around an activity day",
    "reads a fictional activity-day calendar",
    [
      "The schedule has no comfortable opportunity for a meal.",
      "The travel plan has no food-storage arrangement.",
      "The activity day has no planned water access."
    ],
    [
      "Add a practical meal opportunity before finalizing the day",
      "Choose a storage-safe food plan with adult guidance",
      "Add water access with the supervising adult"
    ],
    "Ignore the schedule and copy another team’s plan",
    "Wait until the activity starts to plan food and water",
    "copy_plan_without_context",
    "plan_details_later"
  ],
  [
    "hydration",
    "health_nutrition_food",
    "source_evidence",
    "Comparing drink guidance",
    "reads a supplied fictional practice guide",
    [
      "The guide recommends water access for ordinary practice.",
      "The longer-event card says to check adult-approved guidance.",
      "The hot-day card says water and cool breaks need planning."
    ],
    [
      "Plan water access using the ordinary-practice guide",
      "Ask the supervising adult to review the longer-event guidance",
      "Plan water and cool breaks with the supervising adult"
    ],
    "Choose a drink only because an athlete advertises it",
    "Use the same drink plan for every setting",
    "advertising_is_guidance",
    "one_plan_fits_every_setting"
  ],
  [
    "food-log",
    "health_nutrition_food",
    "body_signal",
    "A neutral food-and-energy log",
    "reads a fictional week of food and activity notes",
    [
      "Two sample days show hunger after a missed meal opportunity.",
      "The sample log shows low energy on several busy travel days.",
      "The log has too few entries to establish a clear pattern."
    ],
    [
      "Notice the repeated meal gap without judging foods or bodies",
      "Check schedule constraints without diagnosing a cause",
      "Describe the limited evidence without claiming a cause"
    ],
    "Label the character’s food choices as good or bad",
    "Treat the log as proof of a medical diagnosis",
    "food_log_is_judgment",
    "one_pattern_is_diagnosis"
  ],
  [
    "media-source",
    "health_community_media",
    "source_selling",
    "Checking a health claim",
    "compares fictional health-information cards",
    [
      "The popular post sells a product but cites no evidence.",
      "The ad uses an athlete’s story instead of a comparison.",
      "The influencer’s claim has likes but no checkable source."
    ],
    [
      "Look for independent evidence before trusting the product claim",
      "Check a qualified source beyond the athlete’s story",
      "Check the source’s evidence rather than counting likes"
    ],
    "Trust the claim because many people liked it",
    "Treat a confident personal story as proof for everyone",
    "trust_popularity",
    "personal_story_is_proof"
  ],
  [
    "media-habit",
    "health_community_media",
    "feeling",
    "A media habit boundary",
    "reads a fictional media-and-mood diary",
    [
      "Comparing posts leaves the character feeling discouraged.",
      "Notifications interrupt the character’s planned rest.",
      "The character feels pressured by a stream of fitness ads."
    ],
    [
      "Test a comparison boundary and check the diary later",
      "Test a notification boundary during planned rest",
      "Mute selling posts and seek support if the pressure continues"
    ],
    "Keep scrolling to see whether one more post changes the feeling",
    "Treat the feeling as proof the character is failing",
    "more_scrolling_solves_discomfort",
    "blame_self"
  ],
  [
    "advocacy",
    "health_community_media",
    "source_selling",
    "A community health message",
    "reviews a fictional community health poster",
    [
      "The poster promises results but gives no checkable source.",
      "The poster hides that its author sells the promoted product.",
      "The poster uses popularity instead of explaining its evidence."
    ],
    [
      "Ask for checkable evidence before sharing the poster",
      "Check the selling interest and seek an independent source",
      "Replace the popularity claim with qualified evidence"
    ],
    "Share the poster because its message sounds confident",
    "Use the number of shares as the evidence for the message",
    "confidence_is_evidence",
    "trust_popularity"
  ],
  [
    "mood-pattern",
    "health_relationships_wellbeing",
    "source_evidence",
    "Reading a week of mood notes",
    "compares a fictional week of mood and activity entries",
    [
      "Three sample entries show calmer feelings after quiet movement.",
      "The week includes both easier and harder feelings after activity.",
      "Only one day has both a before and an after feeling mark."
    ],
    [
      "Describe the repeated pattern without claiming activity caused it",
      "Notice the mixed pattern without promising one feeling",
      "Say that more paired entries are needed to compare the week"
    ],
    "Use the best-feeling day to describe the whole week",
    "Say movement must cause the same mood change every time",
    "one_entry_proves_cause",
    "pattern_proves_cause"
  ],
  [
    "growth-foods",
    "health_nutrition_food",
    "source_evidence",
    "Iron and calcium reference",
    "reads a fictional school nutrient-reference card",
    [
      "The reference links iron with oxygen-carrying blood.",
      "The reference links calcium with growing bones.",
      "The reference lists one food as a source of both iron and calcium."
    ],
    [
      "Use the iron reference to match a food and body job",
      "Use the calcium reference to match a food and body job",
      "Allow the food to appear in both nutrient groups"
    ],
    "Choose the nutrient group from the package color",
    "Assume one food can belong to only one nutrient group",
    "appearance_is_group",
    "one_food_one_job"
  ],
  [
    "aed-awareness",
    "health_safety_help",
    "needs_adult",
    "Finding help and an AED",
    "reads a fictional emergency-site map with a trainer",
    [
      "The adult emergency caller needs the map’s AED location.",
      "No one has told the responsible adult where the AED is marked.",
      "A group wants to use an AED without getting emergency help."
    ],
    [
      "Show the adult the AED symbol on the fictional site map",
      "Tell the responsible adult where the map marks the AED",
      "Alert an adult and summon emergency help before following prompts"
    ],
    "Assume someone else has found the AED and called for help",
    "Leave the emergency response to a child acting alone",
    "assume_someone_else",
    "handle_alone"
  ],
  [
    "breathing-choice",
    "health_relationships_wellbeing",
    "body_signal",
    "A comfortable breathing cue",
    "looks at a fictional quiet-reset picture card",
    [
      "The character feels uncomfortable with the breathing activity.",
      "The character prefers tracing the breathing picture to practicing.",
      "The character wants a pause instead of another breathing attempt."
    ],
    [
      "Stop the activity and offer trusted-adult support if needed",
      "Offer tracing the card without requiring physical practice",
      "Respect the pause and offer another comfortable option"
    ],
    "Keep practicing until the character matches everyone else",
    "Insist there is no other way to use the card",
    "matching_others_over_comfort",
    "discomfort_removes_choice"
  ],
  [
    "safety-reminders",
    "pe_outdoor_lifetime",
    "condition",
    "Planning safety reminders",
    "reviews a fictional adult-supervised activity calendar",
    [
      "The equipment check is missing from the calendar.",
      "The partner check has no agreed reminder.",
      "The next activity has different gear and supervision needs."
    ],
    [
      "Add an equipment-check reminder before each planned activity",
      "Agree a partner-check reminder with the supervising adult",
      "Review gear and supervision checks with the activity organizer"
    ],
    "Reuse the calendar without checking the new activity",
    "Rely on remembering the check only when a problem appears",
    "plan_details_later",
    "memory_replaces_reminders"
  ],
  [
    "food-activity",
    "health_nutrition_food",
    "source_evidence",
    "Food and activity together",
    "reads a fictional classroom food-and-activity guide",
    [
      "The guide says regular meals support energy for activity.",
      "The guide says food and comfortable activity have different jobs.",
      "The guide includes food, water, rest, and movement in a day plan."
    ],
    [
      "Keep a meal opportunity in the activity-day plan",
      "Include food and chosen activity without treating them as trades",
      "Use the whole-day guide instead of focusing on only movement"
    ],
    "Skip a meal opportunity because the activity was gentle",
    "Treat food as something the character must earn by exercising",
    "gentle_activity_needs_no_meal",
    "food_must_be_earned"
  ]
];
export const DECISION_SCENARIOS = ["crossing","injury","emergency","emergency-location","first-aid","heat","gear","hazard","playground","storage","help-route","crisis","private-support","sun-plan","outdoor-plan","water","lane-check","access-plan","community-group","return-plan","kitchen","sleep","feelings-chart","calm-choice","body-feeling","role-order","access-consent","conduct","team-role","transition-support","friendly-ending","encouragement","dispute","self-call","inclusion","support-friend","coping-menu","stress-week","food-choice","food-jobs","food-groups","budget-meal","hunger","snack-pair","food-schedule","hydration","food-log","media-source","media-habit","advocacy","mood-pattern","growth-foods","aed-awareness","breathing-choice","safety-reminders","food-activity"] as const;
export function decisionScenario(id: string): DecisionScenario | null {
  const r = records.find(row => row[0] === id);
  return r ? { id: r[0], family: r[1], type: r[2], title: r[3], setting: r[4], clues: r[5], plans: r[6], tempting: r[7], other: r[8], misconception: r[9], otherMisconception: r[10], construct: "Notice what matters in a fictional scene and choose a plan that responds to it." } : null;
}
export function decisionScene(scenario: string, band: VigorGradeBand, variant: number): DecisionState {
  const r = decisionScenario(scenario);
  if (!r) throw new Error("Unknown decision scene");
  const i = ((variant % 3) + 3) % 3;
  const names = ["Mina", "Jori", "Tavi"];
  const places = band === "prek2" ? ["Luma play room", "Pavo picture corner", "Tulo class circle"] : band === "35" ? ["Luma activity club", "Pavo school group", "Tulo practice room"] : band === "68" ? ["Luma youth club", "Pavo school project", "Tulo community group"] : ["Luma planning group", "Pavo community workshop", "Tulo transition project"];
  const support = r.type === "source_selling" ? "The second card names its author and shows where its evidence came from." : band === "prek2" ? "A trusted adult can read the cards aloud." : band === "35" ? "The group can use pictures, speech, sign, or AAC." : band === "68" ? "The group can ask a trusted adult to clarify the guidance." : "The group can check qualified guidance and access arrangements.";
  const raw = {
    title: `${r.title} at ${places[i]}`,
    setting: `In a fictional ${places[i]}, ${names[i]} ${r.setting}.`,
    cues: [{ id: "important", text: r.clues[i]!, type: r.type, critical: true }, { id: "support", text: support, type: r.type === "source_selling" ? "source_evidence" as const : "ok" as const, critical: false }, { id: "detail", text: ["The group has a picture plan to read.", "The character can point to a choice.", "The group can pause to think together."][i]!, type: "ok" as const, critical: false }],
    options: [{ id: "respond_to_cue", label: r.plans[i]!, handles: ["important", "support"], involvesTrustedAdult: r.type === "needs_adult" || /adult|clinician|organizer/.test(r.plans[i]!), addsRisk: false }, { id: r.misconception, label: r.tempting, handles: ["support"], involvesTrustedAdult: false, addsRisk: r.type === "needs_adult" }, { id: r.otherMisconception, label: r.other, handles: ["detail"], involvesTrustedAdult: false, addsRisk: r.type === "needs_adult" }],
  };
  return { ...raw, derived: deriveDecision(raw) };
}
