/**
 * Lingua (world languages) — draft supplements, PENDING HUMAN REVIEW.
 *
 * Target language: SPANISH — both reviewed Lingua packs teach Spanish (the
 * "nl" in `lingua-world-languages-nl-starter` is ACTFL Novice Low, not a
 * language code), so every target-language word here is Spanish.
 *
 *   - Novice-Low starter (grade 6): `actfl.nl.com.greet` lacks only an
 *     independent item; `actfl.nl.cultures.product` (Cultures strand, no
 *     prerequisite link to the Interpersonal greeting strand) gets
 *     instruction, guided practice, transfer and a summative sort.
 *   - K pack: `K.communication` (recognize greetings) lacks an independent
 *     item and low-verbal reflection evidence; `2.communication` (familiar
 *     words) lacks transfer and low-verbal reflection evidence. These two sit
 *     on ONE prerequisite chain (the K–5 graph has a single communication
 *     strand), so they give K learners coverage but not an unrelated pair.
 */
import type { DraftPackSupplement } from "../draft-supplements.js";
import { LEVELS_STD_TO_NV, criterion, levels, rubric } from "./helpers.js";

const noviceLowStarter: DraftPackSupplement = {
  packId: "lingua-world-languages-nl-starter",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "Greetings (Interpersonal) lack only an independent item at every level; cultural products (Cultures strand) have one independent item and nothing else. These activities close both loops so Lingua has two unrelated Novice-Low objectives.",
  activities: [
    {
      id: "draft-lingua-greet-ind-01",
      title: "Afternoon hello to a new student",
      skillId: "actfl.nl.com.greet",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "It's 2:00 in the afternoon and you meet Diego, a new exchange student, in the hallway. Which is the best way to greet him AND introduce yourself?",
      difficulty: "core",
      assetRefs: ["img-greetings-chart"],
      choices: [
        { id: "tardes", label: "¡Buenas tardes! Me llamo Sam.", correct: true },
        { id: "noches", label: "¡Buenas noches! Me llamo Sam.", correct: false },
        { id: "adios", label: "¡Adiós! Me llamo Sam.", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "2:00 p.m. — afternoon. Tap the afternoon greeting.",
            responseMode: "selection",
            supports: ["afternoon panel of the chart highlighted", "choices spoken aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "The high afternoon sun is showing. Tap the card that greets for that sky.",
            responseMode: "selection",
            supports: ["chart panels beside the answer cards", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "draft-lingua-culture-inst-01",
      title: "Cultural products and practices",
      skillId: "actfl.nl.cultures.product",
      type: "narration",
      phase: "instruction",
      prompt:
        "Every culture has PRODUCTS — things people make and use — and PRACTICES — things people do. In Mexico, papel picado (pa-PEL pee-KA-do) is a product: thin tissue paper cut into detailed designs and strung over streets and patios for celebrations such as birthdays, weddings, and Día de Muertos. Maracas, the rattles in the fiesta picture, are products too. A practice is something people do: in many Spanish-speaking families, la sobremesa means staying at the table after a meal just to talk. Ask yourself: is it something made, or something done?",
      difficulty: "intro",
      assetRefs: ["img-fiesta"],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Papel picado: a thing people make. Point to the banners. Maracas: point to them too.",
            responseMode: "pointing",
            supports: ["one picture region highlighted at a time", "the words 'product' and 'practice' printed with icons"],
          },
          NON_VERBAL: {
            prompt: "The banners glow while 'papel picado' plays, then the maracas glow. Tap each part of the picture as it glows.",
            responseMode: "pointing",
            supports: ["tap-along picture highlighting", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "draft-lingua-culture-guided-01",
      title: "Made or done? Papel picado",
      skillId: "actfl.nl.cultures.product",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's decide together. Papel picado is cut from tissue paper by artisans and hung up for a fiesta. Is it something people make (a product) or something people do (a practice)?",
      difficulty: "intro",
      assetRefs: ["img-fiesta"],
      choices: [
        { id: "product", label: "A product — something people make and use", correct: true },
        { id: "practice", label: "A practice — something people do together", correct: false },
        { id: "greeting", label: "A greeting — something people say", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Papel picado is made from paper. Made or done? Tap one.",
            responseMode: "selection",
            supports: ["'made' and 'done' icons on the choices", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the scissors-and-paper icon if papel picado is something made, or the people icon if it is something done.",
            responseMode: "selection",
            supports: ["icon choices replace sentences", "large answer targets"],
          },
        },
      },
    },
    {
      id: "draft-lingua-culture-trans-01",
      title: "A pen pal's photo from Guatemala",
      skillId: "actfl.nl.cultures.product",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Your pen pal in Guatemala sends a photo and a message: 'This is a barrilete — a giant round kite made of tissue paper and bamboo. On November 1, families fly barriletes to remember loved ones.' Which part of the message names a cultural PRODUCT?",
      difficulty: "stretch",
      tags: ["context:pen-pal-guatemala"],
      choices: [
        { id: "kite", label: "The barrilete — the giant paper-and-bamboo kite", correct: true },
        { id: "flying", label: "Flying kites on November 1 to remember family", correct: false },
        { id: "date", label: "The date, November 1", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the thing people MAKE: the kite, the kite-flying, or the date.",
            responseMode: "selection",
            supports: ["photo cards for each choice", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture of the thing people make — not the people doing something.",
            responseMode: "selection",
            supports: ["picture choices replace sentences", "made/done icons on each card"],
          },
        },
      },
    },
    {
      id: "draft-lingua-culture-summ-01",
      title: "Sort products and practices",
      skillId: "actfl.nl.cultures.product",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know! Drag each card to PRODUCTS or PRACTICES: papel picado, maracas, la sobremesa (staying at the table to talk after a meal), and flying barriletes on November 1.",
      difficulty: "core",
      choices: [
        { id: "papel", label: "Papel picado", value: "zone-products" },
        { id: "maracas", label: "Maracas", value: "zone-products" },
        { id: "sobremesa", label: "La sobremesa", value: "zone-practices" },
        { id: "barriletes", label: "Flying barriletes on November 1", value: "zone-practices" },
      ],
      rubric: rubric(
        criterion(
          "product-vs-practice",
          "Distinguishes cultural products (made) from practices (done)",
          "Sorts one card or fewer correctly, or sorts only with full modeling.",
          "Sorts two or three cards correctly, or all four after one hint.",
          "Independently sorts all four cards correctly.",
        ),
        criterion(
          "cultural-context",
          "Connects a product or practice to when or why people use it (follow-up turn)",
          "Gives no context, or a context that does not fit.",
          "Gives a fitting context for one card with prompting (e.g., 'for a celebration').",
          "Independently explains when or why one product AND one practice are used.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Made or done? Drag each card to its side.",
            responseMode: "manipulation",
            supports: ["cards read aloud on touch", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each picture card onto the 'made' side (scissors icon) or the 'done' side (people icon).",
            responseMode: "manipulation",
            supports: ["icon-labelled sorting zones", "snap-to-zone assistance"],
          },
        },
      },
    },
  ],
};

const worldLanguagesK: DraftPackSupplement = {
  packId: "world-languages-k-fall-2026",
  packVersion: "2.0.0",
  status: "draft_pending_review",
  authoredBy: "agent",
  rationale:
    "K.communication (recognize greetings) lacks an independent item and low-verbal reflection evidence; 2.communication (familiar words) lacks a transfer item and low-verbal reflection evidence. Closing them gives kindergarten learners plannable Spanish objectives; both sit on the K–5 graph's single communication strand.",
  activities: [
    {
      id: "draft-wl-k-greet-ind-01",
      title: "Hello to Sofía",
      skillId: "actfl.world-languages.K.communication",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Morning at school! Your friend Sofía runs up to you and waves. Which Spanish word says hello back to her?",
      difficulty: "core",
      assetRefs: ["img-hola-wave"],
      choices: [
        { id: "hola", label: "¡Hola!", correct: true },
        { id: "adios", label: "¡Adiós!", correct: false },
        { id: "gato", label: "Gato", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Sofía says hi. Tap the hello word.",
            responseMode: "pointing",
            supports: ["each word plays on touch", "waving picture beside the hello word"],
          },
          NON_VERBAL: {
            prompt: "Sofía is arriving and waving. Tap the card with the welcoming wave.",
            responseMode: "selection",
            supports: ["wave-picture cards replace words", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "draft-wl-k-greet-summ-01",
      title: "Hello or goodbye?",
      skillId: "actfl.world-languages.K.communication",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know! Drag each picture to ¡Hola! or ¡Adiós!: Grandma coming in the door for a visit, a friend getting on the bus to go home, your teacher waving good morning, and a friend leaving the park.",
      difficulty: "core",
      choices: [
        { id: "grandma-arrives", label: "Grandma comes in the door", value: "zone-hola" },
        { id: "friend-bus", label: "Friend gets on the bus to go home", value: "zone-adios" },
        { id: "teacher-morning", label: "Teacher waves good morning", value: "zone-hola" },
        { id: "friend-park", label: "Friend leaves the park", value: "zone-adios" },
      ],
      rubric: rubric(
        criterion(
          "greeting-meaning",
          "Matches hola to arriving and adiós to leaving",
          "Places one picture or fewer correctly.",
          "Places two or three pictures correctly, or all four after one replay.",
          "Independently places all four pictures correctly.",
        ),
        criterion(
          "greeting-use",
          "Uses or signals the matching greeting (follow-up turn: say, wave, or tap the word card)",
          "Does not use or signal either greeting.",
          "Uses or signals one greeting with a model.",
          "Uses or signals both greetings to fit the moment without a model.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Coming or going? Drag to hola or adiós.",
            responseMode: "manipulation",
            supports: ["each zone plays its word on touch", "one picture offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each picture to the in-wave (hola) or the away-wave (adiós).",
            responseMode: "manipulation",
            supports: ["wave-gesture icons on each zone", "snap-to-zone assistance"],
          },
        },
      },
    },
    {
      id: "draft-wl-k-words-trans-01",
      title: "Red apples at the market",
      skillId: "actfl.world-languages.2.communication",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "You are at a farmers market. A sign above a basket of apples says 'manzanas rojas'. You know the word rojas sounds like rojo. What color are these apples?",
      difficulty: "stretch",
      tags: ["context:farmers-market"],
      choices: [
        { id: "red", label: "Red", correct: true },
        { id: "blue", label: "Blue", correct: false },
        { id: "yellow", label: "Yellow", correct: false },
      ],
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "The sign says 'rojas'. Tap the color.",
            responseMode: "pointing",
            supports: ["color swatches beside each choice", "sign word plays on touch"],
          },
          NON_VERBAL: {
            prompt: "Listen to the sign word, then tap the color swatch it names.",
            responseMode: "selection",
            supports: ["color swatches replace color words", "sign audio can be replayed"],
          },
        },
      },
    },
    {
      id: "draft-wl-k-words-summ-01",
      title: "Find azul",
      skillId: "actfl.world-languages.2.communication",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Last check on our words! Listen: AZUL. Which picture does azul name?",
      difficulty: "core",
      assetRefs: ["img-colors", "img-animals"],
      choices: [
        { id: "blue-circle", label: "The blue circle", correct: true },
        { id: "red-circle", label: "The red circle", correct: false },
        { id: "gray-cat", label: "The gray cat", correct: false },
      ],
      rubric: rubric(
        criterion(
          "word-meaning",
          "Identifies the picture a familiar Spanish word names",
          "Chooses a picture that does not match the word.",
          "Chooses the matching picture after hearing the word a second time.",
          "Chooses the matching picture on the first hearing.",
        ),
        criterion(
          "word-category",
          "Knows whether a familiar word is a color or an animal (follow-up turn)",
          "Cannot sort azul as a color word even with picture support.",
          "Sorts azul as a color word with one prompt.",
          "Sorts azul as a color word and names or taps one more color word.",
        ),
      ),
      adaptations: {
        functioningLevels: levels(LEVELS_STD_TO_NV),
        variants: {
          LOW_VERBAL: {
            prompt: "Azul. Tap the picture.",
            responseMode: "pointing",
            supports: ["word replays on request", "large picture targets"],
          },
          NON_VERBAL: {
            prompt: "Listen to the word, then tap the picture it names.",
            responseMode: "selection",
            supports: ["word replays on request", "no spoken response required"],
          },
        },
      },
    },
  ],
};

/** Lingua supplements (one per pack version). */
export const LINGUA_DRAFT_SUPPLEMENTS: readonly DraftPackSupplement[] = [noviceLowStarter, worldLanguagesK];
