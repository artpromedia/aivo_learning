/**
 * Atlas (geography) — draft supplements, PENDING HUMAN REVIEW.
 *
 * In the ncge-geography-k2 graph every skill descends from S1.1 (use maps
 * and globes), so the reviewed S1.1 loop cannot be paired with an unrelated
 * objective. These supplements complete two SIBLING objectives that sit on
 * different branches — neither is a prerequisite of the other:
 *   - S3.1 (locate continents and oceans — The World in Spatial Terms) in
 *     the K–2 starter: transfer at every level, plus guided, independent and
 *     reflection items for LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC
 *     (pre-symbolic work is the reviewed pack's land/water contrast with
 *     real textures and toys);
 *   - S4.1 (physical and human features of a place — Places & Regions) in
 *     the K pack: guided practice at every level, plus instruction,
 *     independent, transfer and reflection items for the higher-support
 *     levels.
 */
import type { DraftPackSupplement } from "../draft-supplements.js";
import { LEVELS_ALL, LEVELS_STD_TO_NV, criterion, levels, rubric } from "./helpers.js";

const atlasStarter: DraftPackSupplement = {
  packId: "atlas-geography-k2-starter",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "S3.1 (continents and oceans) lacks a transfer item at every level and guided, independent and reflection items at LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC. These four activities complete the loop at every level.",
  activities: [
    {
      id: "draft-atlas-cont-guided-01",
      title: "What do we call a big piece of land?",
      skillId: "ncge.k2.S3.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's look at the world map together. I'll trace around one big green shape with my finger — all the way around, with blue water on every side. What is a huge piece of land like this called?",
      difficulty: "intro",
      assetRefs: ["img-world-map"],
      choices: [
        { id: "continent", label: "A continent", correct: true },
        { id: "ocean", label: "An ocean", correct: false },
        { id: "river", label: "A river", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Big green land. Tap its name: continent.",
            responseMode: "pointing",
            supports: ["the traced land shape stays highlighted", "names read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Watch the green shape get traced. Tap the land picture card, not the water card.",
            responseMode: "selection",
            supports: ["land/water picture cards replace words", "large answer targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: build a sand 'continent' in a shallow tray and pour a little water around it. Guide the learner's hands to pat the dry sand ('land') and then splash the water around it ('ocean').",
            responseMode: "manipulation",
            supports: ["sand-and-water tray", "hand-guided land/ocean naming"],
          },
        },
      },
    },
    {
      id: "draft-atlas-cont-ind-01",
      title: "Find an ocean on the globe",
      skillId: "ncge.k2.S3.1",
      type: "tap",
      phase: "independent_practice",
      prompt: "All by yourself: find an OCEAN on the globe. Tap the place where a ship could sail between the land shapes.",
      difficulty: "core",
      assetRefs: ["img-globe"],
      choices: [
        { id: "blue-water", label: "The blue water between the land shapes", correct: true },
        { id: "green-land", label: "A green land shape", correct: false },
        { id: "stand", label: "The wooden stand under the globe", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the ocean — the blue water.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "water regions outlined as targets"],
          },
          NON_VERBAL: {
            prompt: "Tap any blue water where a ship could sail.",
            responseMode: "pointing",
            supports: ["large water-region tap targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay a blue cloth (ocean) beside a green mat (land). Hand the learner a toy boat and wait; honor placing it on the blue cloth. Then offer a toy animal for the green mat.",
            responseMode: "manipulation",
            supports: ["blue cloth and green mat", "toy boat and toy animal"],
          },
        },
      },
    },
    {
      id: "draft-atlas-cont-trans-01",
      title: "Looking down from an airplane",
      skillId: "ncge.k2.S3.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New view: an airplane window! Your aunt flies from North America to Europe. For hours, all she sees below is deep blue water with no land at all. What is she flying over?",
      difficulty: "stretch",
      tags: ["context:airplane-trip"],
      choices: [
        { id: "atlantic", label: "An ocean — the Atlantic Ocean", correct: true },
        { id: "continent", label: "A continent full of cities", correct: false },
        { id: "pond", label: "A tiny pond", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Only blue water below. Tap: ocean or land?",
            responseMode: "pointing",
            supports: ["window view picture with the item", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "The airplane window shows only blue water. Tap the ocean picture card.",
            responseMode: "selection",
            supports: ["picture cards replace words", "large answer targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: 'fly' a toy airplane with the learner over a long blue cloth, saying 'ocean, ocean' all the way, then land it on a green mat with 'land!' Repeat and observe whether the learner lands the plane on the green mat.",
            responseMode: "manipulation",
            supports: ["toy airplane, blue cloth and green mat", "repeated fly-and-land routine"],
          },
        },
      },
    },
    {
      id: "draft-atlas-cont-summ-01",
      title: "Sort the world: land or water?",
      skillId: "ncge.k2.S3.1",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know! Drag each name to LAND (continent) or WATER (ocean): Africa, the Pacific Ocean, Asia, and the Atlantic Ocean.",
      difficulty: "core",
      assetRefs: ["img-world-map"],
      choices: [
        { id: "africa", label: "Africa", value: "zone-land" },
        { id: "pacific", label: "Pacific Ocean", value: "zone-water" },
        { id: "asia", label: "Asia", value: "zone-land" },
        { id: "atlantic", label: "Atlantic Ocean", value: "zone-water" },
      ],
      rubric: rubric(
        criterion(
          "land-water",
          "Classifies continents as land and oceans as water",
          "Sorts one name or fewer correctly.",
          "Sorts two or three names correctly, or all four after one hint.",
          "Independently sorts all four names correctly.",
        ),
        criterion(
          "locates",
          "Locates a continent and an ocean on the map or globe (follow-up turn: point or tap)",
          "Cannot locate either on the map.",
          "Locates one with a hint (e.g., 'look for blue').",
          "Locates a continent and an ocean without hints.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Land or water? Drag each name.",
            responseMode: "manipulation",
            supports: ["names read aloud on touch", "green and blue zones"],
          },
          NON_VERBAL: {
            prompt: "Drag each card to the green land zone or the blue water zone.",
            responseMode: "manipulation",
            supports: ["map-shape pictures on each card", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer toy animals and toy boats or fish one at a time beside a green mat and a blue cloth. Observe and record where the learner places each: animals on land, boats and fish on water.",
            responseMode: "manipulation",
            supports: ["green mat and blue cloth", "placement observation record"],
          },
        },
      },
    },
  ],
};

const geographyK: DraftPackSupplement = {
  packId: "geography-k-fall-2026",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "S4.1 (physical and human features) lacks guided practice at every level, and instruction, independent, transfer and reflection items at the higher-support levels. These five activities complete the loop at every level.",
  activities: [
    {
      id: "draft-geo-k-feat-inst-01",
      title: "Nature-made and people-built features",
      skillId: "ncge.k2.S4.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Geographers describe a place by its features. PHYSICAL features are made by nature: mountains, rivers, lakes, hills, and forests. HUMAN features are built by people: houses, schools, roads, bridges, and parks with slides. Look at our neighborhood map: the pond and the trees are nature-made; the school, the street, and the homes are people-built.",
      difficulty: "intro",
      assetRefs: ["img-neighborhood-map", "img-park-scene"],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Nature made: pond, trees. People built: school, street. Point to each one.",
            responseMode: "pointing",
            supports: ["features highlight one at a time", "nature and people icons"],
          },
          NON_VERBAL: {
            prompt: "Nature features glow green; people-built features glow orange. Tap each feature as it glows.",
            responseMode: "pointing",
            supports: ["color-coded glow cues", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "draft-geo-k-feat-guided-01",
      title: "The magic question about the street",
      skillId: "ncge.k2.S4.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's use the magic question together: 'Could this be here before any people came?' Look at the gray street on the neighborhood map. What do we decide?",
      difficulty: "intro",
      assetRefs: ["img-neighborhood-map"],
      choices: [
        { id: "people-built", label: "No — people built the street, so it is a human feature", correct: true },
        { id: "grows", label: "Yes — streets grow by themselves", correct: false },
        { id: "rain", label: "Yes — rain makes streets", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "The street: nature or people? Tap one.",
            responseMode: "pointing",
            supports: ["nature and people icons on the choices", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the people icon if people built the street, or the leaf icon if nature made it.",
            responseMode: "selection",
            supports: ["icon choices replace sentences", "the street glows on the map"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hand the learner a pinecone and then a toy house, naming 'nature made' and 'people built'. Guide each onto the matching tray (grass-paper tray, brick-pattern tray), then offer the next pair.",
            responseMode: "manipulation",
            supports: ["textured nature and people trays", "hand-under-hand placement guidance"],
          },
        },
      },
    },
    {
      id: "draft-geo-k-feat-ind-01",
      title: "Which feature did nature make?",
      skillId: "ncge.k2.S4.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "All by yourself: which of these is a feature that NATURE made?",
      difficulty: "core",
      choices: [
        { id: "mountain", label: "A mountain", correct: true },
        { id: "bridge", label: "A bridge", correct: false },
        { id: "parking-lot", label: "A parking lot", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the nature-made one.",
            responseMode: "pointing",
            supports: ["picture beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the feature nature made.",
            responseMode: "selection",
            supports: ["picture choices replace words", "large answer targets"],
          },
        },
      },
    },
    {
      id: "draft-geo-k-feat-trans-01",
      title: "Features at the lake",
      skillId: "ncge.k2.S4.1",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place: a lake! On your trip you see a wooden dock, tall pine trees, a sandy shore, and a lifeguard tower. Which two were built by people?",
      difficulty: "stretch",
      tags: ["context:lake-trip"],
      choices: [
        { id: "dock-tower", label: "The wooden dock and the lifeguard tower", correct: true },
        { id: "trees-shore", label: "The pine trees and the sandy shore", correct: false },
        { id: "shore-dock", label: "The sandy shore and the wooden dock", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "At the lake: tap the two people-built things.",
            responseMode: "pointing",
            supports: ["pictures beside each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the card that shows only people-built things.",
            responseMode: "selection",
            supports: ["picture pairs on each card", "people icon on built features"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: on a walk in a new outdoor place (schoolyard or park), guide the learner to touch a tree ('nature made') and then a fence or bench ('people built'). Repeat with two more features and observe which ones the learner reaches toward when each is named.",
            responseMode: "gesture",
            supports: ["real outdoor features", "touch-and-name walk routine"],
          },
        },
      },
    },
    {
      id: "draft-geo-k-feat-summ-01",
      title: "A place I love: nature and people features",
      skillId: "ncge.k2.S4.1",
      type: "draw",
      phase: "summative",
      freeForm: true,
      prompt:
        "Draw a place you love. Include ONE feature nature made and ONE feature people built, then point to each one and tell which is which.",
      difficulty: "core",
      rubric: rubric(
        criterion(
          "physical-feature",
          "Includes and identifies a nature-made (physical) feature",
          "No physical feature shown or identified.",
          "Shows a physical feature but identifies it only with a prompt.",
          "Shows and correctly identifies a physical feature on their own.",
        ),
        criterion(
          "human-feature",
          "Includes and identifies a people-built (human) feature",
          "No human feature shown or identified.",
          "Shows a human feature but identifies it only with a prompt.",
          "Shows and correctly identifies a human feature on their own.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_ALL),
        variants: {
          LOW_VERBAL: {
            prompt: "Draw your place. Draw one nature thing and one people thing. Point to each.",
            responseMode: "drawing",
            supports: ["two-part drawing template", "nature and people picture models"],
          },
          NON_VERBAL: {
            prompt: "Build your place with stickers: add one nature sticker and one people-built sticker, then tap each.",
            responseMode: "manipulation",
            supports: ["feature sticker palette", "nature and people icon zones"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer a basket of natural objects (leaf, rock) and built objects (toy house, toy car). Invite the learner to place one of each on a 'my place' mat; photograph the mat as portfolio evidence.",
            responseMode: "manipulation",
            supports: ["nature and built object basket", "photographed portfolio evidence"],
          },
        },
      },
    },
  ],
};

/** Atlas supplements (one per pack version). */
export const ATLAS_DRAFT_SUPPLEMENTS: readonly DraftPackSupplement[] = [atlasStarter, geographyK];
