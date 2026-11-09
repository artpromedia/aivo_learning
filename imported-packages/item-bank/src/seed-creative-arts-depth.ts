/**
 * Creative Arts item bank — K-12 depth seed (honest-coverage completion).
 *
 * Hand-authored, band-specific items for Muse layered over the generated
 * `CREATIVE_ARTS_PRODUCTION_ITEMS` baseline so every K-12 band clears the
 * >=3 authored-items bar of `curriculum-coverage-check`. Items cover the
 * elements and principles of art, critique vocabulary, art-history
 * basics, and media techniques. Every stem is fully readable as text (no
 * image assets required), and no item asks a learner to infer an
 * artist's mood or mental state from their artwork.
 *
 * Skill IDs follow the subject's existing `creative_arts.<grade>.<skill>`
 * convention so `gradeBandFromSkillId` attributes each item to the
 * intended band (first dot-separated `K`/`1`-`12` token wins).
 */
import type { Item, ItemVariant } from "./types.js";

const PUBLISHED = "2026-09-01T00:00:00Z";

function v(itemId: string, body: Record<string, unknown>): ItemVariant[] {
  return [
    {
      id: `${itemId}@1.0.0`,
      itemId,
      version: "1.0.0",
      status: "active",
      cohortWeight: 1,
      publishedAt: PUBLISHED,
      body,
      defectCount: 0,
      surfaceType: "choice_grid",
    },
  ];
}

export const CREATIVE_ARTS_DEPTH_ITEMS: readonly Item[] = [
  // ---- K (+1): elements of art — kinds of lines ----
  {
    id: "creative_arts.K.line.ocean-water",
    skillId: "creative_arts.K.line",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.K.line.ocean-water", {
      stem: "An artist wants to draw ocean water moving gently. Which kind of line fits best?",
      choices: [
        "A line that curves up and down softly",
        "A line that is perfectly straight",
        "A line made of sharp zigzag points",
      ],
      correctAnswer: "A line that curves up and down softly",
    }),
  },

  // ---- 1 (+1): media techniques — mixing paint colors ----
  {
    id: "creative_arts.1.color-mixing.make-green",
    skillId: "creative_arts.1.color-mixing",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.1.color-mixing.make-green", {
      stem: "A painter has red, yellow, and blue paint. Which two colors mix together to make green?",
      choices: ["Blue and yellow", "Red and yellow", "Blue and red"],
      correctAnswer: "Blue and yellow",
    }),
  },

  // ---- 2 (+1): principles of design — pattern ----
  {
    id: "creative_arts.2.pattern.what-comes-next",
    skillId: "creative_arts.2.pattern",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.2.pattern.what-comes-next", {
      stem: "An artist stamps shapes in a repeating pattern along a border: circle, square, circle, square, circle. Which shape should come next?",
      choices: ["Square", "Circle", "Triangle"],
      correctAnswer: "Square",
    }),
  },

  // ---- 3 (+1): media techniques — recognizing collage ----
  {
    id: "creative_arts.3.collage.cut-and-glue",
    skillId: "creative_arts.3.collage",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.3.collage.cut-and-glue", {
      stem: "An artist cuts pieces of colored paper and magazine photos, then glues them onto a board to make a picture. Which kind of artwork is the artist making?",
      choices: ["A collage", "A clay pot", "A watercolor painting"],
      correctAnswer: "A collage",
    }),
  },

  // ---- 4 (+1): elements of art — implied texture ----
  {
    id: "creative_arts.4.texture.bumpy-bark",
    skillId: "creative_arts.4.texture",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.4.texture.bumpy-bark", {
      stem: "A painter uses short, rough brushstrokes so tree bark looks bumpy to the eye, even though the canvas is smooth. Which element of art is the painter showing?",
      choices: ["Texture", "Value (lightness and darkness)", "Symmetry"],
      correctAnswer: "Texture",
    }),
  },

  // ---- 5 (+1): elements of art — space and depth ----
  {
    id: "creative_arts.5.space.faraway-mountain",
    skillId: "creative_arts.5.space",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.5.space.faraway-mountain", {
      stem: "In a landscape drawing, which technique makes a mountain look far away from the viewer?",
      choices: [
        "Draw it smaller, higher on the page, and partly behind closer objects",
        "Draw it larger than everything else with dark, bold outlines",
        "Draw it at the very bottom edge of the page in bright colors",
      ],
      correctAnswer: "Draw it smaller, higher on the page, and partly behind closer objects",
    }),
  },

  // ---- 6 (+1): critique vocabulary — the describe step ----
  {
    id: "creative_arts.6.critique.describe-step",
    skillId: "creative_arts.6.critique",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.6.critique.describe-step", {
      stem: "An art class uses four critique steps: describe, analyze, interpret, judge. What does a viewer do during the describe step?",
      choices: [
        "List what can actually be seen in the work, without judging it",
        "Decide whether the work is successful or not",
        "Explain what the work personally means to them",
      ],
      correctAnswer: "List what can actually be seen in the work, without judging it",
    }),
  },

  // ---- 7 (+2): media techniques — shading; color theory — complements ----
  {
    id: "creative_arts.7.shading.dots-technique",
    skillId: "creative_arts.7.shading",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.7.shading.dots-technique", {
      stem: "An artist shades a pen drawing by placing many small dots, packed close together in the dark areas and spread apart in the light areas. Which shading technique is this?",
      choices: ["Stippling", "Cross-hatching", "Blending with a smudging tool", "Contour drawing"],
      correctAnswer: "Stippling",
    }),
  },
  {
    id: "creative_arts.7.color-theory.complements",
    skillId: "creative_arts.7.color-theory",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.7.color-theory.complements", {
      stem: "Complementary colors sit directly opposite each other on the color wheel. Which pair is complementary?",
      choices: ["Red and green", "Blue and purple", "Yellow and orange", "Red and pink"],
      correctAnswer: "Red and green",
    }),
  },

  // ---- 8 (+2): art history — Impressionism; principles — emphasis ----
  {
    id: "creative_arts.8.art-history.impressionism",
    skillId: "creative_arts.8.art-history",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.8.art-history.impressionism", {
      stem: "Impressionist painters of the late 1800s, such as Claude Monet, are best known for which approach?",
      choices: [
        "Capturing changing light and color with quick, visible brushstrokes",
        "Creating photo-realistic portraits with invisible brushwork",
        "Carving large marble sculptures of Greek and Roman gods",
        "Designing stained-glass windows for medieval cathedrals",
      ],
      correctAnswer: "Capturing changing light and color with quick, visible brushstrokes",
    }),
  },
  {
    id: "creative_arts.8.emphasis.poster-title",
    skillId: "creative_arts.8.emphasis",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.8.emphasis.poster-title", {
      stem: "A designer wants the title of a concert poster to be the focal point. Which choice creates the strongest emphasis on the title?",
      choices: [
        "Set the title in a large size and a color that contrasts with the background",
        "Use the same size and color for the title as for all the other text",
        "Place the title in a corner in a pale color close to the background color",
        "Repeat the busy background pattern directly behind the title",
      ],
      correctAnswer: "Set the title in a large size and a color that contrasts with the background",
    }),
  },

  // ---- 9 (+2): media techniques — relief printmaking; principles — balance ----
  {
    id: "creative_arts.9.printmaking.relief-surfaces",
    skillId: "creative_arts.9.printmaking",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.9.printmaking.relief-surfaces", {
      stem: "In relief printmaking, such as a linocut, the artist carves away parts of the block, rolls ink over it, and presses paper onto it. Which parts of the block print the ink onto the paper?",
      choices: [
        "The raised surfaces left after carving",
        "The grooves cut away below the surface",
        "Only the outer border of the block",
        "The uncarved back of the block",
      ],
      correctAnswer: "The raised surfaces left after carving",
    }),
  },
  {
    id: "creative_arts.9.balance.large-vs-small",
    skillId: "creative_arts.9.balance",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.9.balance.large-vs-small", {
      stem: "A composition places one large dark shape on the left side, visually balanced by a cluster of several smaller bright shapes on the right. Which type of balance is this?",
      choices: ["Asymmetrical balance", "Symmetrical (formal) balance", "Radial balance"],
      correctAnswer: "Asymmetrical balance",
    }),
  },

  // ---- 10 (+2): art history — Renaissance perspective; critique — formal analysis ----
  {
    id: "creative_arts.10.art-history.renaissance-perspective",
    skillId: "creative_arts.10.art-history",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.10.art-history.renaissance-perspective", {
      stem: "Which innovation is most closely associated with Italian Renaissance painting of the 15th century?",
      choices: [
        "Linear perspective, which creates convincing depth on a flat surface",
        "Fully abstract compositions with no recognizable subject matter",
        "Mass-produced screen prints of consumer products",
        "Drip painting made on canvases laid flat on the floor",
      ],
      correctAnswer: "Linear perspective, which creates convincing depth on a flat surface",
    }),
  },
  {
    id: "creative_arts.10.formal-analysis.which-statement",
    skillId: "creative_arts.10.formal-analysis",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.10.formal-analysis.which-statement", {
      stem: "A formal analysis examines how a work's visual elements are organized. Which statement belongs in a formal analysis of a painting?",
      choices: [
        "The repeated diagonal lines guide the viewer's eye toward the brightly lit figure",
        "The artist's birthplace fully explains the choice of subject matter",
        "The work sold for a record price, so it must be successful",
        "Most visitors surveyed said the painting was their favorite in the museum",
      ],
      correctAnswer:
        "The repeated diagonal lines guide the viewer's eye toward the brightly lit figure",
    }),
  },

  // ---- 11 (+2): media techniques — photography exposure; critique — supporting interpretation ----
  {
    id: "creative_arts.11.photography.more-light",
    skillId: "creative_arts.11.photography",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.11.photography.more-light", {
      stem: "A photography student is shooting in a dim room and the images are coming out too dark. Which camera adjustment lets more light reach the sensor during each exposure?",
      choices: [
        "Opening the aperture to a lower f-number",
        "Choosing a faster shutter speed",
        "Lowering the ISO setting",
        "Zooming out to a wider angle of view",
      ],
      correctAnswer: "Opening the aperture to a lower f-number",
    }),
  },
  {
    id: "creative_arts.11.interpretation.supporting-evidence",
    skillId: "creative_arts.11.interpretation",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.11.interpretation.supporting-evidence", {
      stem: "A critic claims a sculpture 'creates tension between industrial materials and organic form.' Which support makes this interpretation most convincing?",
      choices: [
        "Specific evidence from the work itself, such as welded steel shaped into vine-like curves",
        "The critic's professional reputation and years of experience",
        "The high attendance numbers at the exhibition",
        "The sculpture's listed price in the gallery catalog",
      ],
      correctAnswer:
        "Specific evidence from the work itself, such as welded steel shaped into vine-like curves",
    }),
  },

  // ---- 12 (+2): art history — Cubism; professional practice — artist statement ----
  {
    id: "creative_arts.12.art-history.cubism",
    skillId: "creative_arts.12.art-history",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.12.art-history.cubism", {
      stem: "Which statement accurately distinguishes Cubism, pioneered by Picasso and Braque, from earlier representational painting?",
      choices: [
        "It fractures subjects into geometric planes seen from multiple viewpoints at once",
        "It pursues a single fixed viewpoint with mathematically exact linear perspective",
        "It eliminates every reference to recognizable subject matter entirely",
        "It applies only unmixed primary colors in small, uniform dots",
      ],
      correctAnswer:
        "It fractures subjects into geometric planes seen from multiple viewpoints at once",
    }),
  },
  {
    id: "creative_arts.12.portfolio.artist-statement",
    skillId: "creative_arts.12.portfolio",
    authoringMeta: { source: "AIVO K-12 depth authoring", reviewStatus: "engineering-authored" },
    variants: v("creative_arts.12.portfolio.artist-statement", {
      stem: "A senior is assembling a portfolio for college review. What is the primary purpose of the artist's statement that accompanies the work?",
      choices: [
        "To articulate the intent, influences, and choices that shape the body of work",
        "To serve as a full legal copyright contract for potential buyers",
        "To summarize the student's grades and standardized test scores",
        "To tell viewers the single correct way to interpret each piece",
      ],
      correctAnswer:
        "To articulate the intent, influences, and choices that shape the body of work",
    }),
  },
];
