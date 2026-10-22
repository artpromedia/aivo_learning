/**
 * Sage (ELA & writing) — draft supplements, PENDING HUMAN REVIEW.
 *
 * Sage already has several reviewed objectives at STANDARD and SUPPORTED.
 * These items extend the kindergarten writing pack to the higher-support
 * levels, following the reviewed pack's own pre-symbolic precedent
 * (opinion = an observed, consistent preference; narrative = ordering a
 * real experience with objects or photos):
 *   - K.W.1 (opinion): guided practice that also serves PRE_SYMBOLIC, and a
 *     transfer item for NON_VERBAL;
 *   - K.W.3 (narrative, one event in order): an independent item for
 *     NON_VERBAL / PRE_SYMBOLIC and a transfer item for LOW_VERBAL /
 *     PRE_SYMBOLIC.
 * Opinion and narrative writing are separate standards with no prerequisite
 * link in the writing graph.
 */
import type { DraftPackSupplement } from "../draft-supplements.js";
import { LEVELS_ALL, criterion, levels, rubric } from "./helpers.js";

const writingK: DraftPackSupplement = {
  packId: "writing-k-fall-2026",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "K.W.1 lacks a non-verbal transfer item and a pre-symbolic guided item; K.W.3 lacks non-verbal and pre-symbolic independent items and low-verbal and pre-symbolic transfer items. These four activities give Sage two unrelated writing objectives at every functioning level.",
  activities: [
    {
      id: "draft-writing-k-w1-guided-01",
      title: "Build an opinion together",
      skillId: "ccss-writing.K.W.1",
      type: "tap",
      phase: "guided_practice",
      freeForm: true,
      prompt:
        "Let's build an opinion together. There is no wrong answer — it is YOUR opinion. First tap the snack you like best. Then tap a reason word, 'crunchy' or 'sweet'. I'll read your whole opinion back: 'I like ___ because it is ___.'",
      difficulty: "intro",
      assetRefs: ["img-two-snacks", "img-opinion-frame"],
      choices: [
        { id: "apple", label: "Apple" },
        { id: "cookie", label: "Cookie" },
        { id: "crunchy", label: "crunchy" },
        { id: "sweet", label: "sweet" },
      ],
      rubric: rubric(
        criterion(
          "states-preference",
          "States a preference (the opinion) by choosing one snack",
          "Makes no choice, or chooses both without preferring one.",
          "Chooses one snack after the frame is modeled again.",
          "Chooses one snack on their own as 'I like ___'.",
        ),
        criterion(
          "gives-reason",
          "Adds a reason that fits the chosen snack",
          "Adds no reason.",
          "Adds a reason after a prompt ('why do you like it?').",
          "Adds a fitting reason on their own to complete 'because ___'.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the snack you like. Tap one reason.",
            responseMode: "selection",
            supports: ["choices read aloud on touch", "the finished frame is read aloud"],
          },
          NON_VERBAL: {
            prompt: "Tap your favorite snack picture, then tap a crunchy or sweet picture to give your reason.",
            responseMode: "selection",
            supports: ["picture reason cards replace words", "the finished frame is shown with pictures"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set a heart mat between a real apple slice and a real cookie. Observe which one the learner reaches for or looks at longest, then help the learner move that snack onto the heart mat and taste it while you narrate the opinion and its reason: 'You like the apple — it's crunchy!'",
            responseMode: "manipulation",
            supports: ["real two-snack tray with a heart mat", "facilitator narrates the observed preference and reason"],
          },
        },
      },
    },
    {
      id: "draft-writing-k-w1-trans-01",
      title: "Opinion for the class-pet vote",
      skillId: "ccss-writing.K.W.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Your class is voting on a class pet, and everyone gets to share an opinion first. Which sentence is an opinion WITH a reason, ready to share at the vote?",
      difficulty: "stretch",
      tags: ["context:class-vote"],
      choices: [
        { id: "opinion-reason", label: "I think a fish is the best pet because it is fun to watch.", correct: true },
        { id: "fact-water", label: "Fish live in water.", correct: false },
        { id: "fact-tank", label: "Our room has a tank on the shelf.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which one says 'best' AND 'because'? Tap it.",
            responseMode: "selection",
            supports: ["sentences read aloud on touch", "'best' and 'because' highlighted"],
          },
          NON_VERBAL: {
            prompt: "Tap the card with the heart AND the because-arrow — the opinion with a reason.",
            responseMode: "selection",
            supports: ["heart and because-arrow icons on the cards", "choices read aloud on touch"],
          },
        },
      },
    },
    {
      id: "draft-writing-k-w3-ind-01",
      title: "Snowman story in order",
      skillId: "ccss-writing.K.W.3",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Leo built a snowman. Put his story in order all by yourself: drag 'roll a big snowball' to FIRST, 'stack a smaller ball on top' to NEXT, and 'add a carrot nose' to LAST.",
      difficulty: "core",
      choices: [
        { id: "roll", label: "Roll a big snowball", value: "slot-first" },
        { id: "stack", label: "Stack a smaller ball on top", value: "slot-next" },
        { id: "nose", label: "Add a carrot nose", value: "slot-last" },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Snowman story: first, next, last. Drag the cards.",
            responseMode: "manipulation",
            supports: ["cards read aloud on touch", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag the snowman picture cards onto spots 1, 2, and 3 the way a snowman gets built.",
            responseMode: "manipulation",
            supports: ["numbered slots with snap assistance", "picture cards replace sentences"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: build a play-dough snowman WITH the learner — roll a big ball, press a small ball on top, push in an orange nose — and photograph each step. Hand the three photos over in mixed order and observe how the learner lines them up on a left-to-right strip; guide hand-under-hand if needed.",
            responseMode: "manipulation",
            supports: ["play-dough and step photos from the learner's own build", "raised-edge left-to-right strip"],
          },
        },
      },
    },
    {
      id: "draft-writing-k-w3-trans-01",
      title: "Tell the playground trip at home",
      skillId: "ccss-writing.K.W.3",
      type: "drag_drop",
      phase: "transfer",
      prompt:
        "You went to the playground today and want to tell your family the story at home. Drag the three pictures into story order: walking to the playground, going down the slide, walking home.",
      difficulty: "stretch",
      tags: ["context:family-outing"],
      choices: [
        { id: "walk-there", label: "Walking to the playground", value: "slot-first" },
        { id: "slide", label: "Going down the slide", value: "slot-next" },
        { id: "walk-home", label: "Walking home", value: "slot-last" },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Playground story: drag first, next, last. Then say one word for the best part.",
            responseMode: "manipulation",
            supports: ["slots speak 'first', 'next', 'last' on touch", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag the playground pictures onto spots 1, 2, and 3, then tap the picture you would show your family first.",
            responseMode: "manipulation",
            supports: ["numbered slots with snap assistance", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: after a real outing with the learner (to the playground, the mailbox, or the garden), print three photos of it. At home or in class, hand the photos over in mixed order and observe how the learner lines them up on the strip; read the story back in the learner's order.",
            responseMode: "manipulation",
            supports: ["photos of the learner's own outing", "facilitator reads the ordered story back"],
          },
        },
      },
    },
  ],
};

/** Sage supplements (one per pack version). */
export const SAGE_DRAFT_SUPPLEMENTS: readonly DraftPackSupplement[] = [writingK];
