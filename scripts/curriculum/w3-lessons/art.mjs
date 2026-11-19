/**
 * Wave 3 bespoke skill-lesson source for shard `art` (51 Grades 6–8 NCAS
 * creative-arts skills).
 *
 * Compiled by `scripts/curriculum/k12-9-wave3-lesson-packs.mjs` into:
 *   - `creative-arts-g6-lessons-fall-2026.ts` (17 Grade 6 skills)
 *   - `creative-arts-g7-lessons-fall-2026.ts` (17 Grade 7 skills)
 *   - `creative-arts-g8-lessons-fall-2026.ts` (17 Grade 8 skills)
 */

export const lessons = {
  // =========================================================================
  // GRADE 6 (17 skills)
  // =========================================================================

  "aivo.art.6.animate-short-loop": {
    materials:
      "index-card flipbook stack or stop-motion camera stand, registration pegs, onion-skinning light pad, and 12-frame loop storyboard grid",
    teach:
      "A convincing animation loop of twelve or more frames hides the seam where the last frame returns to frame 1. Animators plan the motion along a closed path—such as a pendulum swing, bouncing lantern, or spinning paper pinwheel—and divide the full cycle into even spatial increments so frame 12 sits exactly one step before frame 1 rather than duplicating it. Duplicating frame 1 at frame 12 creates a brief stutter on playback, whereas ending too far away causes a jarring jump. Keeping camera position or paper registration locked lets the viewer focus solely on the cycling motion.",
    guided: {
      prompt:
        "A student animates a 12-frame stop-motion loop of a clay jellyfish rising and falling. When the clip repeats, the jellyfish pauses awkwardly for a double beat at the very top of its arc. Which planning revision fixes that stutter?",
      choices: [
        "Replace frame 12 so it sits one increment below frame 1 rather than repeating the exact pose of frame 1.",
        "Delete frames 6 through 9 so the jellyfish reverses direction halfway through the planned cycle.",
        "Shift the tripod two inches to the left between frame 11 and frame 12 to hide the transition.",
      ],
      correct: 0,
      hint: "Think about what happens when the final pose is identical to the opening pose during continuous playback.",
    },
    practice: {
      prompt:
        "You are checking a peer's 14-frame flipbook storyboard showing a paper origami crane flapping through one complete wingbeat. On frame 1 the wingtips are fully raised, and on frame 14 the wingtips are still tucked flat at the bottom. What will viewers notice when the flipbook loops?",
      choices: [
        "The crane will appear to glide seamlessly with even wing intervals across the loop boundary.",
        "The wings will snap abruptly from the lowest position straight back to the highest position.",
        "The animation will slow down smoothly at frame 14 because every cycle needs a resting hold.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each animation loop symptom during playback review to the frame-planning cause behind it.",
      pairs: [
        [
          "Brief freeze every time the cycle restarts",
          "Frame 12 duplicates frame 1 identically",
        ],
        [
          "Sudden teleport across the seam between last and first frames",
          "Ending pose stops far short of the return path",
        ],
        [
          "Background scenery jitters while the character moves",
          "Camera or paper registration shifted between shots",
        ],
        [
          "Subject accelerates sharply only in the last three frames",
          "Spacing increments widened unevenly near the close",
        ],
      ],
    },
    check: {
      prompt:
        "An animator plans a 12-frame cyclic drawing of a bicycle wheel with a single red spoke marker turning clockwise one full revolution. If frame 1 places the red spoke at 12 o'clock, where should frame 12 place the red spoke for smooth continuous rotation?",
      choices: [
        "Directly at 12 o'clock so the ending frame matches the opening frame precisely.",
        "At 6 o'clock so the second half of the circle stays open for viewer imagination.",
        "At 11 o'clock so the next step forward lands naturally back on 12 o'clock.",
      ],
      correct: 2,
    },
    reteach:
      "Imagine walking around a twelve-stone circular garden path so your footsteps never stall or leap. Stone 1 is where you start, and each photograph or flipbook page records your foot landing on the next stone in order around the ring. When you reach Stone 12, you are standing just one normal step behind Stone 1—not standing on Stone 1 twice and not stranded across the yard at Stone 7. Checking frames 11, 12, and 1 side by side on a light pad or onion-skin preview reveals right away whether that final bridge matches the rhythm of the rest of the sequence.",
    transfer: {
      setting: "for a school gallery display screen",
      prompt:
        "Your art class is looping silent 16-frame GIF animations on a hallway monitor during parent night. You review a teammate's rotating geometric kaleidoscope and spot a harsh flicker every second. Which diagnostic check is most useful first?",
      choices: [
        "Inspect frame 16 beside frame 1 to confirm the rotation spacing and lighting exposure stay continuous.",
        "Reduce the total clip to five frames so the monitor finishes each rotation with fewer drawings.",
        "Insert a solid black title card after frame 16 so viewers never see the shapes meet again.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two sixth-grade animators critique their 12-frame bouncing-drop loops before exporting. Sam made frame 1 and frame 12 match at the top edge; Priya placed frame 12 just below the top edge, ascending by the same gap used between frames 10 and 11. Which analysis accurately evaluates their loop seams?",
      choices: [
        "Sam's seam loops smoothly because matching endpoints confirm that the motion completed a full cycle.",
        "Priya's seam loops smoothly because frame 12 leads directly into frame 1 without duplicating a beat.",
        "Both seams will stutter equally because twelve frames cannot divide an up-and-down motion cleanly.",
      ],
      correct: 1,
      rubric: {
        what: "planning and evaluating a continuous 12-frame animation loop",
        notYet:
          "Produces fewer than twelve frames or ends the sequence abruptly without planning how the closing pose returns to frame 1.",
        partly:
          "Completes twelve or more frames along a repeating path, though uneven spacing or a duplicated endpoint creates a visible hitch at the seam.",
        yes:
          "Plans and evaluates a registered loop of at least twelve frames whose final pose bridges cleanly into frame 1 with consistent motion spacing.",
      },
    },
  },

  "aivo.art.6.compare-choices-first": {
    materials:
      "paired artwork reproductions on a shared subject, two-column observation chart, color-coded highlighters, and critique discussion stems",
    stimulus:
      "Comparison Brief — Subject: Night City Street. Artwork A (oil on canvas): steep diagonal street receding into deep indigo shadows, bright amber streetlights rendered with thick impasto dabs, solitary small figure near the lower edge. Artwork B (linocut print): flat horizontal storefront elevation, high-contrast black ink and stark white paper with carved parallel lines for rain, crowded silhouettes filling the sidewalk.",
    teach:
      "Disciplined art critique begins with visual description and comparison before anyone announces a personal favorite. When two artists interpret the same subject, comparing concrete artistic choices—such as medium, viewpoint, value contrast, texture, and composition—reveals how each piece constructs a distinct mood and meaning. Jumping straight to 'I like Artwork A better' shuts down careful looking and hides the visual evidence behind our reactions. Listing observable similarities and differences first gives your eventual preference real analytical weight.",
    guided: {
      prompt:
        "Using the Night City Street comparison brief, which opening statement properly compares artistic choices before stating a personal preference?",
      choices: [
        "Artwork A is far more impressive than Artwork B because oil paintings always look more realistic than black-and-white prints.",
        "Artwork A builds deep space with diagonal lines and thick amber highlights, while Artwork B flattens the street into crisp black-and-white silhouettes.",
        "I prefer Artwork B right away since I enjoy rainy evenings and do not really care for dark blue shadows.",
      ],
      correct: 1,
      hint: "Look for observable differences in medium, line, space, or contrast without declaring one piece superior.",
    },
    practice: {
      prompt:
        "Two classmates examine a carved wooden mask and a glazed ceramic vessel that both depict ocean waves. Before voting on which piece fits the showcase theme, what analytical step should the pair complete?",
      choices: [
        "Rank the two artworks from strongest to weakest based on whichever took longer to construct.",
        "Ask the teacher which piece follows traditional museum standards more closely before discussing it.",
        "Inventory how each artist handles rhythm, surface texture, and form to represent moving water.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each critique remark about the Night City Street works to whether it describes an artistic choice or states a personal preference.",
      pairs: [
        [
          "Artwork A leaves wide dark sky above a small figure to emphasize solitude.",
          "Observable choice comparison",
        ],
        [
          "Artwork B relies on crisp carved diagonal dashes to suggest driving rain.",
          "Observable choice comparison",
        ],
        [
          "I would rather hang Artwork A in my bedroom because warm streetlamps feel cozy.",
          "Personal preference statement",
        ],
        [
          "Artwork B feels cooler to me since I enjoy graphic novel ink styles.",
          "Personal preference statement",
        ],
      ],
    },
    check: {
      prompt:
        "During a written critique of two portraits of musicians—one painted in muted earth tones with soft blurred edges and one collaged from bright geometric paper—Elena begins her essay by writing, 'Both artists show brass instruments, yet the painter softens the background with muted grays while the collagist energizes the frame with jagged yellow triangles.' Why is this a strong opening?",
      choices: [
        "It grounds the comparison in verifiable color, shape, and edge decisions before introducing taste.",
        "It proves that geometric collage conveys musical energy better than oil portraiture ever could.",
        "It avoids naming any specific art elements so readers can invent their own interpretation.",
      ],
      correct: 0,
    },
    reteach:
      "Think of comparing two artworks like reviewing game footage before picking a favorite play. First, you play detective and record only what is undeniably visible on screen: what materials were used, how the frame is arranged, where the eye travels, and how light or color behaves in each piece. Only after laying both sets of visual decisions side by side do you step back and share which approach resonated with you—and why. That sequence keeps studio conversations fair, curious, and anchored in what the artists actually made.",
    transfer: {
      setting: "at a local museum gallery walk",
      prompt:
        "Your group visits an exhibition featuring two interpretations of a winter orchard: a silver gelatin photograph and an embroidered textile wall hanging. Your partner immediately says, 'The textile wins because photographs are plain.' Which response steers the discussion back to comparing choices first?",
      choices: [
        "I disagree because black-and-white photography is much harder to expose accurately in winter snow.",
        "Let us skip discussing the photograph altogether and move straight to the next gallery room.",
        "Before choosing a favorite, let us compare how the photograph uses stark value contrast while the textile layers raised stitched threads.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review two student journal entries comparing Artwork A and Artwork B from the Night City Street brief. Entry 1 states: 'Artwork A creates isolation through a deep receding diagonal and one small figure, whereas Artwork B creates urgency with dense silhouetted crowds and carved rain marks; personally, Artwork B resonates more with my city commute.' Entry 2 states: 'Artwork A looks nicer because it has color and better painting skills, while Artwork B looks too flat.' Which evaluation accurately identifies the stronger critique?",
      choices: [
        "Entry 1 models the target skill by contrasting specific formal decisions before voicing a grounded preference.",
        "Entry 2 models the target skill because stating an immediate verdict makes an argument clearer.",
        "Both entries meet the goal equally since each writer clearly identifies which artwork they enjoyed.",
      ],
      correct: 0,
      rubric: {
        what: "comparing specific visual choices across two works before stating personal preference",
        notYet:
          "Opens directly with liking or disliking one work without documenting concrete visual differences between the pair.",
        partly:
          "Notes one or two general differences between the artworks, yet mixes opinion words into the initial description.",
        yes:
          "Compares specific observable artistic choices—such as medium, composition, value, or texture—across both works before stating and explaining any personal preference.",
      },
    },
  },

  "aivo.art.6.compare-texture-kinds": {
    materials:
      "drawing pencils (2B, 6B), fine-liner pens, corrugated cardboard, sandpaper, woven burlap scraps, glue stick, cardstock mount, and taxonomy labels",
    teach:
      "Artists work with two distinct categories of texture: implied (visual) texture and actual (tactile) texture. Implied texture lives on a flat surface—a drawer uses repeated curved strokes, stippled dots, and sharp light-and-shadow shifts to trick the viewer's eye into sensing rough tree bark or knitted wool without changing how the paper feels to the fingertips. Actual texture exists physically in three dimensions through raised materials like torn paper fibers, corrugated ribs, fabric weave, or heavy impasto paint that you could identify even with your eyes closed. Pairing both versions of the same surface side by side makes the boundary between optical illusion and physical relief unmistakable.",
    guided: {
      prompt:
        "A student is preparing a side-by-side study of corrugated metal roofing: one square drawn in graphite on smooth Bristol paper and one square assembled from peeled cardboard ridges painted silver. Which label pair correctly identifies each square?",
      choices: [
        "Graphite drawing = actual texture; cardboard relief = implied texture.",
        "Both squares = actual texture because graphite and paint both rest on top of paper.",
        "Graphite drawing = implied texture; cardboard relief = actual texture.",
      ],
      correct: 2,
      hint: "Ask which square would still feel ribbed if you ran your fingers gently over it without looking.",
    },
    practice: {
      prompt:
        "During a studio study of pine bark, Marcus rubs white tissue paper over a rough log with crayon and glues crumpled brown kraft paper onto a second board. How should a viewer classify the smooth crayon rubbing versus the crumpled kraft paper collage?",
      choices: [
        "The crayon rubbing creates implied texture visually on a flat sheet, while the crumpled kraft paper builds actual physical relief.",
        "The crayon rubbing creates actual texture because it touched real bark, while the kraft paper is implied because paper is manufactured.",
        "Both squares demonstrate implied texture because neither square contains a genuine piece of pine wood.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each studio surface study to whether it produces implied (visual) texture or actual (tactile) texture.",
      pairs: [
        [
          "Ink cross-hatching and tiny highlights drawn on smooth cardstock to suggest braided rope",
          "Implied (visual) texture",
        ],
        [
          "Short glued strands of sisal twine twisted onto mat board",
          "Actual (tactile) texture",
        ],
        [
          "Watercolor wet-on-wet blooms simulating porous limestone on flat cold-press paper",
          "Implied (visual) texture",
        ],
        [
          "Pumice modeling paste troweled onto panel to form gritty stone ridges",
          "Actual (tactile) texture",
        ],
      ],
    },
    check: {
      prompt:
        "You inspect a peer's two-panel study of knitted sweater fabric. Panel 1 uses colored pencil loops and cast shadows on flat drawing paper; Panel 2 glues real yarn rows in alternating ridges. Which caption accurately explains the difference for an exhibition label?",
      choices: [
        "Panel 1 shows real fiber construction through pressure, while Panel 2 shows a stylized diagram.",
        "Panel 1 suggests woven loops optically through value and line, while Panel 2 creates physical ridges detectable by touch.",
        "Panel 1 relies on three-dimensional height to cast real shadows, while Panel 2 flattens yarn into a smooth pattern.",
      ],
      correct: 1,
    },
    reteach:
      "Run the quick 'closed-eyes test' whenever you want to tell implied texture from actual texture. Suppose you close your eyes and sweep your fingertips lightly across two squares representing gravel: one drawn carefully with fine ink pebbles and shadows on smooth paper, and the other made by gluing fine sand onto cardstock. Under your fingertips, the ink square still feels completely flat—that is implied texture, built entirely for the eye. The sanded square feels unmistakably gritty—that is actual texture, built physically into the surface itself.",
    transfer: {
      setting: "in a set-design materials board",
      prompt:
        "The school theater crew needs lightweight brick walls for a stage backdrop that will be viewed from thirty feet away, plus one textured doorway frame that actors actually touch onstage. Which pairing applies implied and actual texture purposefully?",
      choices: [
        "Glue real fired clay bricks across the entire hanging backdrop and paint smooth stripes on the doorway.",
        "Paint shaded brick patterns on flat muslin for the distant backdrop and apply raised foam masonry along the handled doorway.",
        "Leave both the backdrop and the doorway blank flat gray so stage lighting supplies every surface cue.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A classmate submits two panels representing rusted iron: Panel A is a graphite-and-charcoal drawing with mottled values on smooth paper labeled 'Actual Texture,' and Panel B is a glued layer of sandpaper and folded foil labeled 'Implied Texture.' Which critique identifies what needs revision?",
      choices: [
        "Panel A should be replaced with colored ink because graphite cannot depict metallic surfaces accurately.",
        "Both panels need heavier glue layers so the entire presentation becomes a three-dimensional sculpture.",
        "The labels are swapped: the flat shaded drawing illustrates implied texture, while the raised foil and sandpaper create actual texture.",
      ],
      correct: 2,
      rubric: {
        what: "creating and accurately distinguishing implied and actual texture samples of one surface",
        notYet:
          "Produces only one sample or applies labels inconsistently without connecting implied texture to flat visual illusion and actual texture to physical surface.",
        partly:
          "Produces both a drawn and a collaged surface sample, though the written explanation blurs how the eye and touch experience them differently.",
        yes:
          "Creates both a drawn implied sample and a collaged actual sample of the same surface and accurately labels the optical versus tactile distinction.",
      },
    },
  },

  "aivo.art.6.draw-one-point": {
    materials:
      "18-inch metal ruler, T-square or triangle, 2H and HB graphite pencils, kneaded eraser, and 11x14 drawing paper",
    teach:
      "One-point perspective builds the illusion of a realistic interior—like a hallway, classroom, or gallery—by organizing depth around one horizon line (the viewer's eye level) and a single vanishing point seated on that line. Every edge that travels straight away from the viewer into depth—such as ceiling beams, floor tile seams, baseboard moldings, and locker tops—must align along straight orthogonal lines converging to that exact vanishing point. Meanwhile, edges parallel to the picture plane remain strictly vertical (doorframes, wall corners) or strictly horizontal (back-wall ceiling line, steps facing the viewer). Keeping verticals plumb and orthogonals locked to one vanishing point makes the room feel structurally sound.",
    guided: {
      prompt:
        "You are checking a classmate's one-point perspective hallway drawing. The back wall is a centered rectangle, the floor seams converge cleanly to a single dot at eye level, and the left ceiling corner aims upward toward a spot two inches above that dot. What revision restores accurate perspective?",
      choices: [
        "Re-angle the left ceiling corner so its orthogonal line aligns directly to the same single vanishing point.",
        "Add a second horizon line near the top border exclusively for ceiling edges and light fixtures.",
        "Tilt the vertical doorframes slightly inward to meet the stray ceiling line near the top edge.",
      ],
      correct: 0,
      hint: "In a one-point interior, all receding depth edges—floor, ceiling, and side walls—must aim toward one shared dot.",
    },
    practice: {
      prompt:
        "In a one-point perspective drawing of a school library, you add a tall rectangular bookcase flush against the right-hand wall. Which alignment rule governs the vertical upright edges and the receding top and bottom shelf edges of that bookcase?",
      choices: [
        "The upright edges slant toward the vanishing point, while the top and bottom shelf edges stay horizontal.",
        "The upright edges stay strictly vertical, while the receding shelf edges aim straight to the vanishing point.",
        "Both the upright edges and the receding shelf edges remain parallel to the paper's outer borders.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each architectural feature in a one-point perspective hallway drawing to its geometric orientation on the page.",
      pairs: [
        [
          "Side-wall baseboard running deeper down the hall",
          "Orthogonal receding to the vanishing point",
        ],
        [
          "Vertical jambs on the classroom doors along both walls",
          "Strictly vertical line parallel to page sides",
        ],
        [
          "Top edge of the flat wall directly facing the viewer",
          "Strictly horizontal line parallel to horizon",
        ],
        [
          "Viewer's eye level across the interior space",
          "Horizon line holding the vanishing point",
        ],
      ],
    },
    check: {
      prompt:
        "A student draws a row of square floor tiles receding down a one-point corridor. The side seams converge correctly to the vanishing point, yet the horizontal seams between rows are spaced exactly one inch apart all the way to the back wall. How does that affect the spatial illusion?",
      choices: [
        "The tiles look persuasively deep because real floor tiles never change physical dimensions.",
        "The hallway walls will appear to tilt sideways because horizontal lines belong only on ceilings.",
        "The distant floor flattens out because receding horizontal intervals must compress closer together toward the horizon.",
      ],
      correct: 2,
    },
    reteach:
      "Picture standing in the middle of a straight train tunnel looking toward the distant exit: your eyes set the horizon line, and the exact spot straight ahead is your single vanishing point. Every track rail, overhead wire, and wall stripe heading away from you aims like an arrow straight at that single pinprick. By contrast, any upright post standing straight up stays perfectly vertical, and any crossbar facing you head-on stays perfectly horizontal. Laying your ruler on the vanishing point before drawing every receding line prevents walls from warping or floating.",
    transfer: {
      setting: "when storyboarding an architectural scene",
      prompt:
        "A classmate is sketching a comic-book panel looking straight down a subway station platform from a seated passenger's point of view. Where should the horizon line and vanishing point sit to convey that lower eye level?",
      choices: [
        "Lower on the page so standing passengers' heads rise above the horizon and the ceiling dominates overhead.",
        "Along the very top edge of the panel so viewers look sharply downward onto the subway roof.",
        "Outside the bottom edge with tilted verticals so the platform appears to spin sideways.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Review a student's one-point room interior containing a window on the left wall, a rug on the floor, and a framed poster on the back wall. The back poster's edges are horizontal and vertical, the left window's top and bottom edges converge to the single vanishing point, and the rug's left and right edges stay parallel to the vertical page edges. Which element breaks one-point perspective?",
      choices: [
        "The framed poster on the back wall, because every object inside a room must angle toward the vanishing point.",
        "The rug's receding side edges, because depth edges on the floor must converge toward the vanishing point instead of staying vertical.",
        "The left wall's window frame, because window sills above eye level should slope upward away from the horizon.",
      ],
      correct: 1,
      rubric: {
        what: "constructing and verifying one-point perspective alignment in an interior drawing",
        notYet:
          "Draws receding room edges at arbitrary angles without anchoring them to a shared horizon line and single vanishing point.",
        partly:
          "Aligns major wall and ceiling orthogonals to one vanishing point, though interior furniture, doors, or tiles drift off perspective.",
        yes:
          "Constructs or diagnoses a one-point interior where all receding edges converge consistently to one vanishing point while verticals and facing horizontals stay plumb.",
      },
    },
  },

  "aivo.art.6.fix-edge-tangents": {
    materials:
      "tracing-paper revision overlays, red checking pencils, viewfinder frame, graphite pencils, and composition thumbnail sheets",
    teach:
      "A visual tangent occurs whenever two edges barely kiss without overlapping or cleanly separating—such as a tree branch grazing the exact top border of the frame, a distant mountain peak touching the tip of someone's nose, or two foreground objects sharing one unbroken outline. Tangents flatten perceived depth and trap the viewer's eye in an awkward pinch point because the brain cannot instantly decide which form sits in front. Artists scan rough thumbnails specifically for border tangents and fused edges, then resolve each one deliberately by either pushing a decisive overlap or opening unmistakable breathing room.",
    guided: {
      prompt:
        "In a still-life sketch, the curved handle of a ceramic pitcher barely touches the outer contour of a pear behind it, making the two objects appear glued together. Which compositional fix cleanly resolves this tangent?",
      choices: [
        "Trace both contours with an identical dark marker so the shared edge reads as one bold graphic icon.",
        "Shift the pear slightly inward so the pitcher handle clearly overlaps it, or slide the pear outward to leave open space.",
        "Shrink the entire still life to a tiny cluster at the center so nothing approaches the background.",
      ],
      correct: 1,
      hint: "Tangents vanish when you commit decisively to either clear overlap or unmistakable separation.",
    },
    practice: {
      prompt:
        "While reviewing a landscape thumbnail, you notice the pointed roof of a barn just kisses the upper margin of the picture frame with zero sky showing above it and zero cropping of the roof. Why does this border tangent weaken the composition?",
      choices: [
        "It adds dynamic tension by hiding half the barn outside the viewer's sightline.",
        "It establishes balanced symmetry between the barn roof and the lower foreground meadow.",
        "It pinches the roof tightly against the edge, creating visual discomfort and flattening space.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each compositional edge situation to whether it creates an awkward tangent or demonstrates a clear spatial relationship.",
      pairs: [
        [
          "A lamppost pole rises directly out of the exact center of a walker's head",
          "Awkward tangent needing revision",
        ],
        [
          "The corner of a wooden table just kisses the right border of the canvas",
          "Awkward tangent needing revision",
        ],
        [
          "A foreground teacup cuts decisively across the lower third of a distant teapot",
          "Clear overlap establishing depth",
        ],
        [
          "A generous band of sky frames the top of a lighthouse well inside the upper edge",
          "Clear separation giving breathing room",
        ],
      ],
    },
    check: {
      prompt:
        "You lay tracing paper over a student's graphite portrait sketch and circle two trouble spots: a bookshelf edge lining up seamlessly with the top of the sitter's shoulder, and the sitter's elbow grazing the left margin. Which revision plan resolves both spots cleanly?",
      choices: [
        "Lower the bookshelf line behind the sitter's torso for crisp overlap and either crop firmly into the elbow or widen the left margin.",
        "Erase the bookshelf entirely and redraw the sitter facing away so elbows never appear in the picture.",
        "Darken the margin line around the whole page so the touching elbow blends naturally into the border.",
      ],
      correct: 0,
    },
    reteach:
      "Think of tangents as visual traffic bottlenecks where two lines collide by accident and confuse the eye. When two shapes barely kiss—like a basketball resting right on a fence rail or a head touching the top frame—the viewer pauses to untangle whether they are connected in three-dimensional space. Fixing a tangent takes only a tiny nudge on your tracing overlay: either commit to overlap (bring one shape boldly across the other) or commit to air (open a clear gap). Even a quarter-inch adjustment immediately restores depth and calm.",
    transfer: {
      setting: "during a photography framing review",
      prompt:
        "Before submitting a portrait photograph to the school literary magazine, you zoom in and spot a dark tree trunk rising straight out of your subject's cap right where the background meets the silhouette. How can you prevent that tangent on a reshoot?",
      choices: [
        "Ask your subject to tilt their chin slightly downward while keeping the exact same camera spot.",
        "Switch the camera to black-and-white mode so the tree bark blends seamlessly into the hat.",
        "Step two paces sideways so the tree trunk separates cleanly into the background away from the head.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two revision overlays for a bicycle illustration whose front tire barely kisses the right edge of the frame and whose handlebar tip touches a distant storefront roofline. Overlay A crops one-third of the front tire boldly off the right edge and lowers the storefront roofline well behind the handlebars. Overlay B shrinks the bicycle by one millimeter so the tire hovers almost invisibly near the edge and thickens the roofline. Which overlay truly solves both tangents?",
      choices: [
        "Overlay A, because decisive cropping and clear overlap eliminate both pinch points cleanly.",
        "Overlay B, because keeping the entire tire inside the border always preserves better balance.",
        "Neither overlay, because bicycles cannot be drawn near buildings without producing visual tangents.",
      ],
      correct: 0,
      rubric: {
        what: "identifying and correcting border and contour tangents in a composition",
        notYet:
          "Leaves kissing edges along the frame or between overlapping forms unaddressed, flattening the spatial reading.",
        partly:
          "Spots one obvious tangent and adjusts it slightly, yet leaves a subtle fused edge or tight border pinch unresolved.",
        yes:
          "Identifies frame and shape tangents accurately and resolves each through unmistakable overlap, purposeful cropping, or clear open separation.",
      },
    },
  },

  "aivo.art.6.identify-movement-traits": {
    materials:
      "unlabeled art-history mystery image cards, visual-trait matrix chart (Impressionism, Cubism, Ukiyo-e, Harlem Renaissance), magnifying loupe, and evidence-claim sticky notes",
    stimulus:
      "Mystery Image Dossiers — Work 1: Loose, visible short dabs of unblended turquoise, violet, and gold paint capturing shifting sunlight on a river bridge; shadows painted in cool blues rather than black. Work 2: A tabletop violin and newspaper fractured into overlapping angular facets seen simultaneously from front and side in muted ochre, gray, and brown. Work 3: Bold black woodblock outlines enclosing flat areas of Prussian blue and vermilion, asymmetrical crop of pine branches over a distant mountain peak.",
    teach:
      "Recognizing a studied artistic movement in an unlabeled image is not about memorizing titles—it is visual detective work grounded in converging clues. Impressionist works typically feature visible broken brushwork, shimmering outdoor light, and colored shadows; Analytic Cubism fractures solid forms into interlocking geometric planes from multiple viewpoints using a restrained palette; Japanese Ukiyo-e woodblock prints showcase crisp linear outlines, flat unmodeled color planes, and daring asymmetrical crops; Harlem Renaissance painting frequently weaves rhythmic angular stylization, vibrant saturated tones, and celebratory scenes of community life and music. Requiring at least two or three matching visual traits prevents hasty guesses based on a single surface feature.",
    guided: {
      prompt:
        "Inspect Work 2 in the Mystery Image Dossiers. Which movement does the evidence best support, and which visual traits confirm it?",
      choices: [
        "Impressionism, confirmed by shimmering sunlight reflections and thick exterior brushwork.",
        "Ukiyo-e woodblock tradition, confirmed by flat vermilion color blocks and asymmetrical branches.",
        "Cubism, confirmed by fractured geometric planes showing multiple viewpoints in a muted earthy palette.",
      ],
      correct: 2,
      hint: "Match the angular facets, simultaneous viewpoints, and restrained brown-and-gray palette to the studied traits.",
    },
    practice: {
      prompt:
        "An unlabeled canvas depicts jazz musicians and dancers in a crowded neighborhood hall using dynamic diagonal beams of emerald and gold, bold rhythmic silhouettes, and flattened overlapping profiles. Which studied movement matches this cluster of clues?",
      choices: [
        "Harlem Renaissance modernism, uniting rhythmic geometric stylization with vibrant community narrative.",
        "Analytic Cubism, restricting the palette to monochrome grays while dissolving recognizable figures.",
        "Traditional Ukiyo-e printmaking, carving woodblock outlines around serene mountain landscapes.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each cluster of visual clues from unlabeled images to the studied artistic movement or tradition it most strongly indicates.",
      pairs: [
        [
          "Broken unblended strokes, dappled outdoor light, and violet-blue shadows",
          "Impressionism",
        ],
        [
          "Faceted overlapping planes, shifted perspectives, and subdued ochre-gray tones",
          "Cubism",
        ],
        [
          "Crisp black linear contours, flat graduated color planes, and bold asymmetrical cropping",
          "Ukiyo-e woodblock prints",
        ],
        [
          "Vibrant saturated palette, rhythmic simplified figures, and dynamic scenes of urban cultural life",
          "Harlem Renaissance",
        ],
      ],
    },
    check: {
      prompt:
        "Why is it risky to classify an unlabeled painting as Impressionism solely because it portrays a garden bridge outdoors?",
      choices: [
        "Because Impressionist painters strictly painted indoor still lifes rather than outdoor scenery.",
        "Because subject matter alone appears across many eras; attribution requires stylistic evidence like brushwork, light handling, and color choices.",
        "Because bridges were invented after the Impressionist period ended in Europe.",
      ],
      correct: 1,
    },
    reteach:
      "When you face an unlabeled artwork, treat it like reading an artist's visual fingerprint made of three layers: how marks are put down (broken dabs, crisp carved outlines, faceted edges), how space is organized (deep outdoor atmosphere, flat layered patterns, fractured multiple angles), and how color behaves (bright spectral light, muted earth tones, flat bold blocks). One clue by itself can mislead you—a blue sky shows up in almost every century—but when three visual traits point in the same direction, you can name the studied tradition with confidence and cite exact evidence.",
    transfer: {
      setting: "when curating a digital museum slideshow",
      prompt:
        "Your class curates unlabeled slides for a school exhibition quiz. You uncover Work 3 from the Mystery Image Dossiers—crisp black carved contours, flat Prussian blue water, and pine boughs cropped tightly at the corner. Which wall clue guides visitors toward the right tradition without giving away the answer?",
      choices: [
        "Look closely at the thick impasto oil brushstrokes blending shadows into velvety darkness.",
        "Notice how bold linear outlines, flat unshaded color zones, and asymmetrical framing work together.",
        "Focus on the multiple fractured perspectives breaking a single musical instrument into gray cubes.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Examining Work 1 in the Mystery Image Dossiers, Jordan says, 'This is Ukiyo-e because there is a river and blue paint.' Maya says, 'This points to Impressionism because short visible strokes of unblended turquoise and gold capture shifting outdoor light, and the shadows use cool blues instead of black.' Why is Maya's attribution stronger?",
      choices: [
        "Maya recognizes that only European artists ever painted bridges across rivers.",
        "Maya avoids mentioning color so her classification depends strictly on the artwork's date.",
        "Maya synthesizes multiple signature stylistic traits—brushwork, light handling, and colored shadows—rather than one common subject.",
      ],
      correct: 2,
      rubric: {
        what: "inferring studied artistic movements from multiple converging visual traits in unlabeled works",
        notYet:
          "Guesses a period or movement from a single generic subject detail without citing visual style traits.",
        partly:
          "Identifies a studied movement accurately for one or two works, though relies on only one surface trait to support the claim.",
        yes:
          "Identifies signature traits of three or more studied movements in unlabeled images by combining multiple observable clues in brushwork, space, color, and composition.",
      },
    },
  },

  "aivo.art.6.iterate-three-stages": {
    materials:
      "sketchbook process pages, dated revision tags, thumbnail grids, material test strips, and three-stage studio tracker sheet",
    teach:
      "Strong studio work rarely appears fully formed on the first attempt; instead, artists move one central idea through documented iterations, letting each version solve a distinct visual problem. Stage 1 might explore basic composition and focal placement in quick thumbnails; Stage 2 might test value contrast, proportion, or material texture on a mid-scale study; Stage 3 integrates what succeeded into a refined final piece while keeping dated artifacts from every stage. Preserving earlier drafts is not clutter—it proves how intentional diagnosis and revision strengthened your finished artwork.",
    guided: {
      prompt:
        "Devon is designing a linocut bookplate featuring an owl perched on stacked volumes. Version 1 sketches three rough layouts to place the owl off-center; Version 2 tests bold black-and-white contrast so the feathers stay readable when carved; Version 3 refines clean line weights on the final block. What makes Devon's sequence genuine three-stage iteration?",
      choices: [
        "Each preserved stage tackles a specific visual challenge that directly informs the next version.",
        "Devon drew three completely unrelated animals before picking the easiest outline to carve.",
        "Devon discarded Versions 1 and 2 immediately so viewers only see polished work.",
      ],
      correct: 0,
      hint: "Look at how each version builds on the previous one by addressing a distinct artistic problem.",
    },
    practice: {
      prompt:
        "A student is creating a collage about urban pollinators. For Version 1, they sketch a bee on a rooftop flower. For Version 2, they neatly trace the exact same sketch onto cleaner paper with no compositional, value, or material change. Why does Version 2 fall short as a true iteration?",
      choices: [
        "Tracing paper should never be used during any phase of middle-school studio planning.",
        "Redrawing the same image cleanly repeats the original solution without testing or solving a new artistic problem.",
        "Version 2 should have switched to a sculpture about ocean coral to prove creative flexibility.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each preserved studio artifact to the iterative stage it best documents.",
      pairs: [
        [
          "Four small pencil thumbnails comparing centered versus diagonal subject placement",
          "Stage 1: Compositional concept exploration",
        ],
        [
          "Torn-paper color and value mock-up testing whether the foreground pops off the sky",
          "Stage 2: Contrast and material problem-solving",
        ],
        [
          "Finished mounted artwork incorporating the sharpest layout and tested palette",
          "Stage 3: Resolved final execution",
        ],
        [
          "Dated reflection sticky notes explaining why one draft layout was rejected",
          "Process documentation bridging stages",
        ],
      ],
    },
    check: {
      prompt:
        "During a mid-unit studio check, you review a classmate's process folder for a clay lantern project. Inside are three dated artifacts: an initial silhouette sketch, a paper folding mock-up testing light-cutout spacing, and a leather-hard clay test tile checking wall stability around cutouts. What does keeping all three artifacts demonstrate?",
      choices: [
        "That the student took longer than expected and ran out of room for final glazing.",
        "That three unrelated projects were accidentally filed inside the same studio portfolio.",
        "That one central concept evolved through distinct problem-solving trials backed by tangible evidence.",
      ],
      correct: 2,
    },
    reteach:
      "Think of three-stage iteration like refining a skateboard ramp design rather than photocopying one blueprint three times. Version 1 asks, 'Where do the big shapes belong?' Version 2 asks, 'How do light, color, or materials behave when I push them?' Version 3 brings the winning discoveries together with full craft. Keep every version dated and labeled—even the messy test strip that revealed a flaw—because those footprints let both you and your viewers trace how your thinking sharpened along the way.",
    transfer: {
      setting: "in a graphic poster design commission",
      prompt:
        "The middle-school robotics club asks you to design an event flyer. After sketching three layouts (Stage 1), you realize the event date disappears against your dark gears. What is the strongest Stage 2 iteration before producing the final print?",
      choices: [
        "Create a targeted value-and-typography study testing light panels and font weights until the date reads clearly.",
        "Send the first rough layout directly to the printer so the club receives posters earlier.",
        "Throw away the Stage 1 sketches and invent a brand-new flyer theme with no gears.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare two students' three-stage process folders for a watercolor botanical print. Folder X holds: (1) gesture layout studies, (2) a scrap swatch testing wet-on-wet leaf washes versus crisp dry edges, and (3) a finished piece uniting the strongest crop and wash control, each dated with one-line notes. Folder Y holds three separate paintings of three different flowers with no notes. Which folder fulfills iterative development?",
      choices: [
        "Folder Y, because finishing three independent paintings proves greater studio productivity.",
        "Folder X, because it documents one evolving idea solving distinct layout and technical problems across three stages.",
        "Both folders equally, because each student turned in exactly three sheets of watercolor paper.",
      ],
      correct: 1,
      rubric: {
        what: "developing one artistic idea through three documented problem-solving iterations",
        notYet:
          "Submits only a single final piece or switches to unrelated ideas without keeping dated evidence of earlier stages.",
        partly:
          "Keeps three versions of an idea, though the middle step repeats the first lightly without addressing a clear visual or technical revision.",
        yes:
          "Carries one concept across three dated stages where each artifact solves a specific visual problem and visibly informs the finished work.",
      },
    },
  },

  "aivo.art.6.label-store-work": {
    materials:
      "acid-free portfolio sleeves, pencil or archival labeling tags, digital folder hierarchy template, and artwork metadata checklist",
    teach:
      "Finished artwork is easy to misplace or misidentify months later unless every piece is archived with clear, consistent metadata. Whether you maintain a physical flat portfolio or a cloud folder, every finished work needs three essential identifiers: its title, the date it was completed, and the exact media used (for example, 'Harbor Fog — 2026-10-14 — watercolor and ink on cold-press paper'). Physical works should be labeled lightly in pencil on the back corner or on an attached tag—never written across the front image—while digital files use clean, searchable filenames so you or an instructor can retrieve any piece immediately without guessing.",
    guided: {
      prompt:
        "You just finished a charcoal-and-chalk still life and want to store it safely in the classroom flat-file drawer and upload a photo to your digital portfolio. Which archival practice keeps both copies retrievable and intact?",
      choices: [
        "Write your name across the front sky in heavy marker and upload the photo as 'IMG_4821.jpg'.",
        "Label the back corner lightly in pencil with title, date, and media, slip it into a flat sleeve, and name the digital file with matching details.",
        "Fold the charcoal sheet in quarters to fit a spiral notebook and leave the media blank until grading day.",
      ],
      correct: 1,
      hint: "Protect the artwork's front surface while ensuring title, date, and media are easy to read in both physical and digital storage.",
    },
    practice: {
      prompt:
        "Review four digital portfolio filenames from a sixth-grade term archive. Which filename gives an exhibition curator all three required pieces of identifying information at a glance?",
      choices: [
        "art_project_final_final2.png",
        "2026-11-02_Untitled_BestOne.jpg",
        "2026-11-02_CourtyardShadow_GraphiteInk.jpg",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each studio archiving action to the preservation or retrieval problem it prevents.",
      pairs: [
        [
          "Record exact media such as 'linocut ink on cotton rag'",
          "Prevents forgetting techniques when writing exhibition labels later",
        ],
        [
          "Use YYYY-MM-DD dates in digital filenames",
          "Keeps chronological growth order clear automatically",
        ],
        [
          "Place a tissue interleaf over dry pastel or charcoal sheets",
          "Stops chalk or graphite from smudging onto neighboring work",
        ],
        [
          "Label gently on the back corner with soft pencil",
          "Avoids ink bleed-through or distracting marks on the front image",
        ],
      ],
    },
    check: {
      prompt:
        "At semester's end, Nadia opens her studio portfolio folder and finds six loose drawings with no titles, dates, or medium notes, plus a digital drive containing files named 'photo1' through 'photo6'. What immediate hurdle will she face when assembling a retrospective display?",
      choices: [
        "She cannot verify the sequence in which the works were made or list accurate media without inspecting and reconstructing every record.",
        "She will have to repaint all six artworks because unlabeled paper cannot be mounted on display boards.",
        "Her digital photographs will lose color saturation automatically if filenames omit the completion date.",
      ],
      correct: 0,
    },
    reteach:
      "Treat your art archive like a miniature museum vault where every piece wears a reliable ID badge. Before a finished work goes into a folder or gets photographed, check off three facts: What is it called? When was it finished? What materials built it? Putting those three details lightly on the back of physical pieces—and mirroring them in clear folder names and filenames digitally—protects your surfaces and saves you from hunting through unlabeled stacks when exhibition or portfolio selection arrives.",
    transfer: {
      setting: "when preparing a community art fair submission",
      prompt:
        "A regional youth art fair requests digital entries labeled with artist initials, title, year, and medium, plus flat physical pieces ready for matting. Which preparation step matches archival best practice?",
      choices: [
        "Tape a sticky note directly onto the painted surface so judges notice the title immediately.",
        "Rename only the folder with the fair's name while keeping individual image files named 'scan01' and 'scan02'.",
        "Attach a clean back-side label with title, completion date, and medium, and upload a matching descriptive filename.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Inspect two physical-and-digital archive records for a mixed-media collage completed in October. Record A stores the flat work in a clear sleeve labeled on the back corner 'Rooftop Echoes | Oct 18, 2026 | torn paper, acrylic, graphite' and saves the scan under '2026-10-18_RooftopEchoes_MixedMedia.jpg'. Record B stores the folded collage in a binder pocket labeled 'Art #4' and saves the scan as 'collage_new.jpg'. Which statement accurately evaluates Record A?",
      choices: [
        "Record A protects the piece physically while capturing title, date, and media consistently for quick retrieval.",
        "Record A includes excessive technical details that belong strictly in museum catalogs rather than student folders.",
        "Record A risks losing the artwork because including dates in filenames confuses cloud storage folders.",
      ],
      correct: 0,
      rubric: {
        what: "labeling and archiving finished artwork with title, date, and media in retrievable storage",
        notYet:
          "Leaves finished work loose, unlabeled, or stored under generic names missing title, date, or media.",
        partly:
          "Stores work neatly in a folder, yet omits one or more identifying fields or applies labels in ways that mark the front surface.",
        yes:
          "Stores physical or digital work safely and consistently labels each piece with title, completion date, and exact media for immediate retrieval.",
      },
    },
  },

  "aivo.art.6.pull-relief-edition": {
    materials:
      "carved linoleum or printing foam block, soft rubber brayer, water-based block-printing ink, acrylic inking slab, cardstock registration jig, wooden baren, and five pre-cut printmaking sheets",
    teach:
      "In relief printmaking, pulling a consistent edition of five impressions requires disciplined control over both ink load and paper placement. Roll ink across the slab until it forms a thin, velvety sheen that makes a subtle whisper sound—too little ink leaves pale, patchy dry spots, while excessive ink floods carved grooves and creates glossy orange-peel blobs. Use a simple L-shaped cardboard registration jig or corner guide marks so every sheet lands in the exact same margins on the inked block, burnish evenly from center to corners with a baren, and number matching prints in pencil beneath the image from 1/5 through 5/5.",
    guided: {
      prompt:
        "Your first trial proof shows clean outer edges, yet the finest carved lines in the center are completely clogged with shiny black ink and tiny puddles appear along the solid shapes. What adjustment should you make before pulling Print 1/5?",
      choices: [
        "Press twice as hard with the baren so the thick puddles flatten smoothly across the entire page.",
        "Add extra water directly onto the ink slab until the ink runs freely into every carved groove.",
        "Wipe the block clean, roll out a thinner even veil of ink on the slab, and avoid overloading the brayer.",
      ],
      correct: 2,
      hint: "Look closely at what caused the fine carved grooves to clog: excessive ink volume rather than weak pressure.",
    },
    practice: {
      prompt:
        "During an edition of five botanical prints, Prints 1 through 4 share clean one-inch margins all around, while Print 5 sits tilted half an inch toward the upper-right corner because the artist eyeballed the drop. Which tool prevents this alignment drift?",
      choices: [
        "A taped L-corner registration jig holding both the block and each paper sheet in fixed alignment.",
        "A wider rubber brayer capable of coating the entire carved block in a single downward pass.",
        "A heavier paper stock so the sheet resists curling while drying on the studio rack.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each relief-print defect on an edition proof to the studio correction that solves it.",
      pairs: [
        [
          "Pale, grainy center while outer borders look rich black",
          "Apply firmer, even baren burnishing across the middle of the block",
        ],
        [
          "Fine carved details filled in with sticky ink blobs",
          "Reduce ink thickness on the slab until the brayer sounds crisp and velvety",
        ],
        [
          "Image borders shift up and sideways from print to print",
          "Seat both block and paper tightly into a taped registration guide",
        ],
        [
          "Smudged fingerprints inside the clean white border",
          "Fold paper pinch-tabs or wash hands before lifting each sheet",
        ],
      ],
    },
    check: {
      prompt:
        "After pulling seven impressions from one carved fish block, Mateo compares them on the drying rack. Five impressions have crisp lines, uniform dark coverage, and centered borders; two early pulls are faint and crooked. How should Mateo assemble and number his official edition of five?",
      choices: [
        "Number all seven prints 1/7 through 7/7 so every sheet of paper used in class counts equally.",
        "Set aside the two inconsistent pulls as artist proofs or test sheets and pencil-number the five consistent prints 1/5 through 5/5.",
        "Rewrite the block title in black ink across the center of each print and skip numbering altogether.",
      ],
      correct: 1,
    },
    reteach:
      "Think of pulling a five-print relief edition like conducting a repeatable studio recipe with three checks before every pull: ink, place, press. First, listen to your brayer on the slab—a soft tacky hiss signals a thin velvet ink coat, whereas a loud sticky slap warns you there is too much ink. Second, tuck both your block and fresh sheet snugly against a taped corner jig so every border matches. Third, glide the baren in overlapping circles across corners and center alike so each impression matches the rest of the edition.",
    transfer: {
      setting: "for a school concert program cover",
      prompt:
        "Your printmaking team agrees to hand-print a consistent mini-edition of five keepsake covers for guest conductors. Halfway through the run, Print 3 comes off noticeably lighter gray than Prints 1 and 2 because the ink on the slab dried slightly. What keeps Prints 3 through 5 matching the edition standard?",
      choices: [
        "Leave Print 3 light gray and tell viewers that random fading is the mark of hand printmaking.",
        "Refresh a pea-sized dab of ink onto the slab, re-roll to the same velvety sheen, and pull a replacement for Print 3.",
        "Switch from black ink to dark blue ink for the final three covers to hide the value shift.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Examine a student's five-print edition laid out in a row: Prints 1/5 through 5/5 show even matte black solids, open un-clogged carved textures, clean white margins, and consistent centered placement. Which critique cites the strongest technical evidence for meeting the edition goal?",
      choices: [
        "The prints succeed because the student carved a recognizable animal shape without slipping.",
        "The prints succeed because the artist used expensive cotton paper instead of studio cardstock.",
        "The prints succeed because ink density, crisp carved detail, and registered border placement remain uniform across all five impressions.",
      ],
      correct: 2,
      rubric: {
        what: "pulling and evaluating a consistent five-print relief edition with even inking and registration",
        notYet:
          "Pulls fewer than five prints or shows wide swings in blotchy/faint inking and crooked margins across the group.",
        partly:
          "Completes five impressions with mostly clear imagery, though one or two prints show uneven ink density or drifted border alignment.",
        yes:
          "Produces or verifies an edition of five clean relief prints showing consistent velvety ink coverage, crisp open grooves, uniform registered margins, and accurate 1/5–5/5 numbering.",
      },
    },
  },

  "aivo.art.6.read-work-context": {
    materials:
      "historical artwork case folders, primary-source date and location cards, visual-to-context t-chart, and regional historical timeline strips",
    stimulus:
      "Context Brief — Jacob Lawrence, 'The Migration Series' (1940–1941), painted in Harlem, New York. Lawrence painted sixty small 12×18-inch tempera panels simultaneously using a unified palette of earthy browns, deep blacks, and sharp primary accents. Between 1910 and 1970, millions of African Americans moved from the rural South to Northern and Midwestern industrial cities seeking factory jobs, voting rights, and safety from Jim Crow laws.",
    teach:
      "An artwork never emerges inside a vacuum; analyzing a work in context means connecting specific visual choices directly to the historical events, social conditions, and available materials of its time and place. Instead of reciting disconnected textbook facts beside a painting, strong contextual analysis builds an explicit bridge: 'Because X was happening where and when the artist worked, we see visual choice Y in the piece.' Examining patronage, audience, materials, and local events transforms formal details—like format size, color unity, or simplified storytelling—into windows on lived history.",
    guided: {
      prompt:
        "Using the Context Brief on Jacob Lawrence's 'The Migration Series', which analysis best links an artistic decision directly to its historical circumstances?",
      choices: [
        "Lawrence painted sixty small panels sharing one limited tempera palette so the full multi-chapter story of the Great Migration could read like a continuous visual chronicle.",
        "Lawrence lived in New York City in 1940, and his panels are twelve inches tall because small paintings cost less to frame.",
        "Lawrence used tempera paint strictly because oil paint had not been invented anywhere in the United States yet.",
      ],
      correct: 0,
      hint: "Look for a statement that explains how a specific visual feature (serial panels and unified palette) serves the historical story being told.",
    },
    practice: {
      prompt:
        "During the Great Depression of the 1930s, federal public-art programs commissioned murals for post offices and schools across the United States depicting local farmers, builders, and mail carriers in sturdy, readable forms. Which contextual observation connects those visual choices to their era?",
      choices: [
        "The murals avoided showing ordinary workers because government patrons preferred abstract floating lines.",
        "The large public walls and heroic depictions of everyday labor reflected a national effort to affirm community resilience during economic hardship.",
        "The artists painted inside post offices strictly because museums had closed permanently across the country.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each contextual factor surrounding an artwork's creation to the concrete artistic decision it helps explain.",
      pairs: [
        [
          "Public mural painted on an exterior neighborhood wall for daily passersby",
          "Oversized readable silhouettes and high-contrast color visible from across the street",
        ],
        [
          "Portable folding screen built for candlelit indoor rooms in Edo-period Japan",
          "Luminous gold-leaf backgrounds reflecting warm flickering candlelight",
        ],
        [
          "Wartime ration limits restricting costly imported pigments",
          "Resourceful limited palette mixed from earth tones and salvaged paper collage",
        ],
        [
          "Woodblock posters printed rapidly to announce civic marches",
          "Bold carved text and single-pass high-contrast graphics reproducible in large runs",
        ],
      ],
    },
    check: {
      prompt:
        "A sixth grader writes a paragraph about Dorothea Lange's 1936 Dust Bowl photographs: 'In the 1930s there was a severe drought on the Great Plains. Dorothea Lange used a camera and took black-and-white pictures.' What revision turns this summary into true contextual analysis?",
      choices: [
        "Add Lange's exact birth date, training background, and three other western cities where she opened portrait studios later.",
        "Remove the mention of drought so the paragraph focuses solely on the camera's lens brand, film speed, and shutter aperture.",
        "Link tight framing on weathered faces and stark dusty skies directly to her goal of documenting displaced families for federal relief.",
      ],
      correct: 2,
    },
    reteach:
      "Picture contextual analysis as building a sturdy two-bank bridge: on the left bank sits what you actually observe inside the artwork (color, scale, material, pose, sequence), and on the right bank sits a documented historical or cultural condition from when and where it was made. Simply parking a history sentence beside an art sentence leaves a gap in the water. Use linking verbs like 'echoes,' 'responds to,' 'was shaped by,' or 'communicates for' to snap both banks together into one clear insight.",
    transfer: {
      setting: "when writing a museum audio-guide script",
      prompt:
        "You are drafting a 45-second audio-guide segment on Gee's Bend quilts made in rural Alabama using pieced denim workwear and bold improvised geometry. Which line connects material context to visual design most effectively?",
      choices: [
        "By stitching faded work-denim scraps into dynamic asymmetric stripes, the quiltmakers transformed everyday family garments into resilient, expressive abstractions.",
        "The quiltmakers lived in Alabama and used sewing needles to connect cotton cloth squares together cleanly.",
        "Improvised geometric stripes look modern today even though no one knows what fabrics the makers actually owned.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Read two responses connecting Jacob Lawrence's 'Migration Series' to 1940s Harlem. Response 1 notes that Lawrence painted sharp angular crowds boarding trains in unified earthy tones to convey the collective momentum and dignity of families relocating north during Jim Crow. Response 2 notes that Lawrence painted sixty panels in 1941 and that World War II started for the United States later that year. Why does Response 1 better fulfill contextual analysis?",
      choices: [
        "Response 1 lists a broader number of global military events from the early 1940s.",
        "Response 1 explicitly bridges observable formal choices in the panels to the documented social conditions shaping the artist's purpose.",
        "Response 2 is actually stronger because it keeps visual commentary separate from historical dates.",
      ],
      correct: 1,
      rubric: {
        what: "connecting specific visual choices in an artwork to documented historical and cultural context",
        notYet:
          "Lists historical facts or visual details separately without explaining how circumstances shaped artistic decisions.",
        partly:
          "Mentions both the setting of the work and one artistic choice, though the causal link between them remains vague.",
        yes:
          "Links concrete observable choices in an artwork directly to documented events, materials, or cultural conditions of its time and place.",
      },
    },
  },

  "aivo.art.6.repaint-mood-palettes": {
    materials:
      "identical paired line-drawing transfers of one scene, tempera or acrylic primaries plus neutrals, mixing tray, flat and round brushes, and color-mood observation sheet",
    teach:
      "Color temperature and saturation can transform the emotional reading of a scene even when every line, building, and figure stays completely unchanged. A warm, high-saturation palette—anchored in vivid vermilion, cadmium yellow, and rich burnt orange—radiates heat, energy, urgency, or celebration. Repainting that exact same drawing in a cool, muted palette—blue-grays, dusty sage, desaturated lavender, and slate—lowers visual arousal toward stillness, melancholy, fog, or quiet reflection. Keeping the underlying composition identical isolates color as the active expressive lever.",
    guided: {
      prompt:
        "A student transfers the exact same harbor pier line drawing onto two canvases to compare moods. Canvas 1 uses blazing orange sky, sunlit crimson boat hulls, and vivid gold water ripples. Which palette choice for Canvas 2 creates the clearest cool, muted contrast?",
      choices: [
        "Neon cyan sky, electric lime boat hulls, and blazing magenta water ripples.",
        "Desaturated slate-blue sky, misty sage-gray hulls, and muted indigo-violet water ripples.",
        "Deep scarlet sky, dark burgundy hulls, and warm ochre ripples toned down with yellow.",
      ],
      correct: 1,
      hint: "Remember both halves of the contrast: cool temperatures (blues, blue-greens, violets) and muted saturation softened with complements or gray.",
    },
    practice: {
      prompt:
        "Why do art teachers ask students to keep the exact same subject, shapes, and brushwork when painting one scene in two contrasting mood palettes?",
      choices: [
        "Because changing the shapes halfway through would require buying larger brushes for the second canvas.",
        "Because students are not allowed to invent original landscapes until seventh grade.",
        "Because holding composition constant proves that the shift in mood comes directly from color temperature and saturation.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each color mixing recipe to the expressive palette category it belongs in.",
      pairs: [
        [
          "Pure cadmium orange paired with bright golden yellow and warm crimson",
          "Warm and saturated palette",
        ],
        [
          "Ultramarine blue softened with a touch of burnt sienna and white",
          "Cool and muted palette",
        ],
        [
          "Teal green grayed down with a speck of its red-orange complement",
          "Cool and muted palette",
        ],
        [
          "Vivid magenta-red set beside glowing amber and sunlit coral",
          "Warm and saturated palette",
        ],
      ],
    },
    check: {
      prompt:
        "Inspecting a classmate's 'cool and muted' version of a desert canyon scene, you notice the sky is bright pure cyan straight from the tube and the rocks are vivid neon purple. What palette adjustment makes it genuinely muted?",
      choices: [
        "Mix a tiny touch of each hue's warm complement or soft neutral gray into the cyan and purple to lower their chroma.",
        "Add bright yellow straight into the cyan so the entire canyon glows fluorescent green.",
        "Leave both colors at full tube intensity and outline every canyon rim in thick black paint.",
      ],
      correct: 0,
    },
    reteach:
      "Think of color as having two separate sliders on a studio mixing board: Temperature (Warm ↔ Cool) and Intensity (Saturated ↔ Muted). Sliding both knobs to Warm + High Saturation turns a quiet porch drawing into a crackling midsummer festival; sliding both knobs to Cool + Muted turns that exact same porch into a misty, hushed dawn after rain. If your 'muted' painting still looks loud and neon, you moved the temperature slider without turning down the saturation slider—mixing a tiny dab of a color's opposite (complement) softens its volume without losing its hue.",
    transfer: {
      setting: "for a theatrical lighting storyboard",
      prompt:
        "You storyboard two moments set in the exact same bedroom for a school play: Act I opens with exciting reunion news, while Act II ends in quiet uncertainty. How should you plan the two color studies of that single set?",
      choices: [
        "Rearrange the furniture completely between acts while keeping neutral beige walls identical.",
        "Use pure black ink silhouettes for Act I and blank white line art for Act II.",
        "Paint Act I in glowing warm, saturated ambers and corals, then shift Act II to muted cool steel-blues and dusty violets.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student paints two versions of an identical city intersection. Version A uses vibrant crimson brick, sunny ochre awnings, and warm tangerine windows; Version B uses grayed blue-violet walls, dusty teal awnings, and soft periwinkle reflections. Which analysis best explains how the pair demonstrates color's expressive power?",
      choices: [
        "Keeping the architecture identical highlights how shifting from warm high-chroma hues to cool muted mixtures moves the mood from lively heat to calm solitude.",
        "Version A reads as more artistic because vibrant warm colors are always more pleasing to middle-school viewers than grayed cool hues.",
        "Version B succeeds mainly because cool muted mixtures dry faster on watercolor paper than warm pigments.",
      ],
      correct: 0,
      rubric: {
        what: "shifting a single scene's mood by contrasting a warm-saturated palette against a cool-muted palette",
        notYet:
          "Changes the drawing itself or mixes both paintings with similar temperatures and brightness so the mood barely shifts.",
        partly:
          "Shifts hue temperature between warm and cool versions, though leaves the cool palette overly bright or omits articulating the mood shift.",
        yes:
          "Paints or analyzes the same scene in both a warm-saturated palette and a cool-muted palette and clearly explains how temperature and chroma reshape emotional mood.",
      },
    },
  },

  "aivo.art.6.reserve-negative-space": {
    materials:
      "black and white cut-paper sheets, viewfinder framing cards, charcoal sticks, erasers, and figure-ground balance sketches",
    teach:
      "Positive space is the subject itself; negative space is the open area surrounding and threading between those forms. Many developing artists feel tempted to pack every inch of paper with extra clouds, patterns, and decorative borders, yet visual crowding makes the main subject fight for attention and exhausts the eye. Leaving deliberate zones of quiet negative space creates visual rest areas that frame the focal point, sharpen silhouette readability, and shape the mood—whether serene, dramatic, or spacious. Negative space is not leftover blank paper; it is an active compositional shape you design on purpose.",
    guided: {
      prompt:
        "A classmate paints a detailed silver heron wading among reeds, then adds swirling rainbow clouds, twelve flying ducks, a patterned sun, and decorative corner vines until no open sky remains. What compositional critique addresses the root readability problem?",
      choices: [
        "Outline every duck and vine in silver paint so all shapes share a matching metallic border.",
        "Make the heron slightly smaller so even more flying birds fit across the upper half.",
        "Simplify or open quiet negative space around the heron so its silhouette reads instantly without competing clutter.",
      ],
      correct: 2,
      hint: "Consider what the viewer's eye needs around a detailed focal point in order to spot it immediately.",
    },
    practice: {
      prompt:
        "In a minimalist poster for a library poetry reading, a single crisp black silhouette of an open book sits in the lower-left third while two-thirds of the poster stays calm, uninterrupted cream paper with one neat column of text. What function does that large cream expanse serve?",
      choices: [
        "It acts as deliberate visual rest space that draws attention directly to the book and text.",
        "It signals that the designer forgot to illustrate the remaining stanzas of the poem.",
        "It reduces printing costs solely without influencing how viewers read the graphic layout.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each compositional choice to whether it protects purposeful negative space or creates visual overcrowding.",
      pairs: [
        [
          "Leaving a calm, softly graded sky behind a detailed silhouette of bare winter branches",
          "Protects purposeful negative space",
        ],
        [
          "Adding loud checkerboard wallpaper directly behind a complex bowl of patterned fruit",
          "Creates visual overcrowding",
        ],
        [
          "Opening generous clean margins around an asymmetrically placed ceramic vase",
          "Protects purposeful negative space",
        ],
        [
          "Filling every gap between portrait shoulders with dense unrelated doodles and logos",
          "Creates visual overcrowding",
        ],
      ],
    },
    check: {
      prompt:
        "During a black-and-white cut-paper study of a bicycle, why does checking the trapped shapes of white background inside the wheels and frame improve the whole composition?",
      choices: [
        "Because white paper should always cover exactly ninety percent of any collage layout.",
        "Because negative spaces form interlocking shapes whose clarity directly makes the positive bicycle silhouette unmistakable.",
        "Because cutting around wheel spokes requires eliminating all positive black shapes.",
      ],
      correct: 1,
    },
    reteach:
      "Think of negative space in visual art the same way musicians use rests in a melody. If every instrument played loudly on every single beat without a pause, the tune would dissolve into noise. Likewise, if every square inch of a canvas shouts with sharp textures and bright objects, your focal point disappears into visual static. Squint at your sketch from arm's length: you should see at least one calm, uncluttered zone where your eyes can breathe and immediately rebound back to the subject.",
    transfer: {
      setting: "when laying out a yearbook spread",
      prompt:
        "The yearbook editor hands you a rough music-club page packed edge to edge with fourteen overlapping snapshots, neon starburst stickers, and text captions squeezing every gap. Which layout edit applies negative-space design effectively?",
      choices: [
        "Shrink all fourteen photos slightly so you can squeeze in four more snapshots plus a wider border.",
        "Select four high-impact photos, align them cleanly, and open calm white-space alleys around the headline and focal image.",
        "Cover the entire background in a busy sheet-music wallpaper pattern at full black contrast.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two charcoal studies of a lantern hanging on a wooden post. Study 1 places crisp dark details on the lantern against a broad, softly toned swath of open dusk sky occupying half the frame. Study 2 surrounds the lantern with tightly packed brick patterns, swirling smoke curls, and heavy border stripes filling every corner. Which critique accurately evaluates how negative space serves Study 1?",
      choices: [
        "Study 1 leaves too much empty area, making the composition look unfinished compared with Study 2.",
        "Study 1 relies on symmetry to force the lantern directly into the exact geometric center.",
        "Study 1 uses quiet open sky as an active rest zone that clarifies the lantern's form and heightens stillness.",
      ],
      correct: 2,
      rubric: {
        what: "reserving deliberate negative space so the focal subject reads clearly",
        notYet:
          "Fills almost every corner with competing textures or decorative details that obscure the main subject.",
        partly:
          "Leaves some open background space, though secondary details still crowd the focal silhouette unevenly.",
        yes:
          "Designs intentional negative-space rest areas whose shape and proportion frame the subject cleanly and strengthen visual readability.",
      },
    },
  },

  "aivo.art.6.risk-and-record": {
    materials:
      "studio experiment log sheet, scrap material test panels, unconventional mark-making tools (cardboard squeegee, salt, string, masking fluid), and reflection checklist",
    teach:
      "Creative growth stalls when artists repeat only safe techniques they already control effortlessly. Taking a documented studio risk means choosing an uncertain material, composition, or tool trial—knowing it might smear, crack, resist, or surprise you—and treating the result as data rather than a verdict on your talent. Before beginning, record your hypothesis ('What might happen if I scrape thick acrylic across damp gesso with a notched gift card?'); afterward, document both what actually happened and one concrete lesson you can carry into future studio work.",
    guided: {
      prompt:
        "Before starting a watercolor landscape, Tariq decides to sprinkle coarse kosher salt and drop rubbing alcohol onto a wet indigo wash to see if it creates frosty starry textures, even though it might turn muddy. Which journal setup best fulfills a documented creative risk?",
      choices: [
        "Record the planned trial beforehand, save the resulting swatch even if it blooms unpredictably, and write what worked and what to adjust next time.",
        "Test the technique secretly on scratch paper and throw the paper away immediately if the texture looks unexpected.",
        "Skip the salt and alcohol entirely and paint plain flat blue sky so the piece stays predictable and tidy.",
      ],
      correct: 0,
      hint: "A true studio risk pairs genuine experimentation with an honest record of both the outcome and the takeaway.",
    },
    practice: {
      prompt:
        "Maya attempts a cardboard-edge ink print over damp rice paper to evoke foggy river ripples. The ink bleeds much farther than she predicted, softening all crisp landmarks into blurry gray bands. Which reflection turns this unplanned result into valuable artistic learning?",
      choices: [
        "Concluding that ink never works on rice paper and refusing to touch printmaking tools again.",
        "Noting how dampness accelerated ink spread and recording that drier paper holds crisp foreground edges while damp zones work well for distant mist.",
        "Hiding the test sheet and claiming in her log that she intentionally designed a solid gray study.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each studio experiment log excerpt to the documentation element it fulfills.",
      pairs: [
        [
          "Hypothesis: Dragging dry charcoal over torn masking tape may leave jagged cliff edges.",
          "Stated uncertain trial before making",
        ],
        [
          "Observation: Tape lifted tiny paper fibers cleanly along half the ridge but tore a corner on thin stock.",
          "Honest record of actual outcome",
        ],
        [
          "Takeaway: Use heavier cold-press paper and press painter's tape lightly on cloth first to reduce tack.",
          "Actionable studio lesson learned",
        ],
        [
          "Control choice: Kept standard pencil outline I already mastered last semester.",
          "Safe familiar routine, not an experiment",
        ],
      ],
    },
    check: {
      prompt:
        "Why is preserving an unsuccessful experimental swatch inside your sketchbook often more instructive than keeping only polished final pieces?",
      choices: [
        "Because messy pages prove you spent a longer amount of studio class working on the assignment.",
        "Because teachers automatically raise scores whenever a sketchbook includes torn or smudged paper.",
        "Because concrete material evidence reminds you exactly how tools behaved under specific conditions so future choices are sharper.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a documented studio risk like an artist's laboratory test rather than a high-stakes performance. Scientists do not erase an experiment just because a mixture bubbled differently than expected—they photograph the beaker, record the temperature, and figure out what the surprise just taught them. In the art room, trying an unfamiliar brush angle, non-traditional surface, or risky crop on purpose expands your visual vocabulary whether the first outcome looks gallery-ready or gloriously messy, as long as you write down what happened and why.",
    transfer: {
      setting: "during an independent sketchbook challenge",
      prompt:
        "For an independent weekend sketchbook prompt on 'Motion,' you decide to draw a moving bus exclusively with your non-dominant hand using charcoal dipped lightly in water—a trial that feels genuinely uncertain. After the drawing turns out wild and distorted, what completes the risk-and-record cycle?",
      choices: [
        "Annotate what the loose line quality unexpectedly communicated about vibration and note when that looser grip could energize future gesture studies.",
        "Tear the page out of your sketchbook and trace a neat ruler-drawn bus on a fresh page instead.",
        "Write only 'Did not work' across the bottom margin without examining any mark qualities.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare two seventh-week process entries. Entry A describes testing acrylic pouring medium mixed with coffee grounds for gritty bark; when the mixture cracked slightly while drying, the artist kept the test tile and recorded that thinner layers over primed board prevented flaking while preserving texture. Entry B states, 'I tried shading a sphere the exact way we practiced in fifth grade and it turned out fine.' Which entry demonstrates the skill?",
      choices: [
        "Entry B, because achieving a neat outcome with zero cracking demonstrates stronger technical control.",
        "Entry A, because the artist undertook a genuine material uncertainty, recorded the real outcome honestly, and extracted a transferable lesson.",
        "Neither entry, because studio experiments only count when the first trial succeeds without cracking.",
      ],
      correct: 1,
      rubric: {
        what: "attempting a safe uncertain studio trial and recording the outcome and lesson learned",
        notYet:
          "Sticks exclusively to familiar predictable methods or discards unexpected trials without recording what occurred.",
        partly:
          "Attempts an unfamiliar technique and keeps the artifact, though notes only whether it looked pleasing without analyzing why or what transfers forward.",
        yes:
          "Plans and carries out a documented creative risk, records concrete observable outcomes honestly, and articulates a specific studio insight gained from the trial.",
      },
    },
  },

  "aivo.art.6.sample-hatching-techniques": {
    materials:
      "fine-liner archival ink pens (0.1 mm, 0.3 mm, 0.5 mm), sharpened HB/2B pencils, three-panel shading sampler template, and heavy drawing paper",
    teach:
      "Pen-and-ink and fine-pencil artists build smooth tonal gradations without smudging by controlling mark density across three distinct methods: hatching, cross-hatching, and stippling. Hatching lays down parallel lines spaced widely for light tones and packed tightly for dark shadow; cross-hatching layers a second or third set of angled parallel strokes over the first to deepen shadow and curve across rounded form; stippling builds tone exclusively from dots whose closeness—not messy dashes—controls brightness. Creating a controlled sampler of all three lets you choose the mark language that best fits your finished subject's texture and mood.",
    guided: {
      prompt:
        "On a three-strip ink sampler, your stippling strip moves from open white on the left to dark shadow on the right, yet near the dark end you began dragging the pen into short squiggly commas instead of crisp dots. What technique adjustment restores authentic stippling?",
      choices: [
        "Switch to a wide chisel marker to color the right third solid black in one sweeping stroke.",
        "Lift the pen nib vertically between every tap and pack clean individual dots closer together for deep tones.",
        "Cross long diagonal lines directly over the dots so the strip turns dark with fewer pen taps.",
      ],
      correct: 1,
      hint: "True stippling controls darkness strictly by dot density and clean vertical placement rather than slashes or strokes.",
    },
    practice: {
      prompt:
        "You finished a sampler comparing hatching, cross-hatching, and stippling and now plan a finished ink drawing of a smooth curved ceramic bowl resting under dramatic side light. Why might curved cross-hatching serve the shadowed side of the bowl effectively?",
      choices: [
        "Cross-hatching requires fewer pen marks than leaving the bowl completely unshaded.",
        "Straight vertical hatching lines automatically flatten every rounded object into a geometric cube.",
        "Overlapping curved strokes build deep, rich shadow values while echoing the bowl's three-dimensional contour.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pen-and-ink mark strategy to the drawn shading method it represents.",
      pairs: [
        [
          "Single direction of parallel strokes packed tighter inside cast shadows",
          "Hatching",
        ],
        [
          "Layered sets of strokes intersecting at angles to build deep velvet darks",
          "Cross-hatching",
        ],
        [
          "Clustered micro-dots varying purely in spacing to build soft atmospheric grain",
          "Stippling",
        ],
        [
          "Parallel strokes bending smoothly around a cylinder's curved surface",
          "Contour hatching",
        ],
      ],
    },
    check: {
      prompt:
        "Comparing two pen drawings of a cactus from the same studio unit, Drawing A uses tightly packed stippling to evoke porous skin and bright sunlit highlights; Drawing B randomly mixes scribbled loops, smudge-rubbed pencil, and disconnected cross-hatches across every ridge. Why does Drawing A show stronger mark discipline?",
      choices: [
        "Drawing A applies one chosen mark system intentionally, controlling spacing to model light and surface consistently.",
        "Drawing A avoids ink outlines completely, whereas cross-hatching can never appear in botanical illustration.",
        "Drawing B relies on pen marks alone without adding watercolor washes over the paper.",
      ],
      correct: 0,
    },
    reteach:
      "Think of hatching, cross-hatching, and stippling like three different knit stitches built from one spool of ink. Hatching is a single row of parallel lines—close together for dark, wide apart for light. Cross-hatching weaves a second angled layer over the first wherever you need deeper shadow, like stacking two window screens. Stippling trades lines altogether for point-by-point dots—airy constellations in the light, dense crowds in the shadow. Practicing all three in a controlled sampler trains your hand before you commit one unified mark language to a finished artwork.",
    transfer: {
      setting: "for a field-guide scientific illustration",
      prompt:
        "A science teacher asks you to contribute a black-and-white ink illustration of a speckled sand-dollar shell for a printable nature pamphlet that will be photocopied in crisp monochrome. Which shading method fits both the grainy surface and clean photocopy reproduction?",
      choices: [
        "Softly rubbed pencil smudging that turns into muddy gray blobs on high-contrast copiers.",
        "Random watercolor splatter across the shell contour without controlled light direction.",
        "Deliberate ink stippling packed densely along the recessed star grooves and spaced lightly across raised ridges.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student presents a three-row sampler (hatching, cross-hatching, stippling) each stepping smoothly from bright light to rich dark, accompanied by a finished ink drawing of an old leather hiking boot modeled consistently in contour cross-hatching. Which evaluation cites the strongest evidence of skill mastery?",
      choices: [
        "The student controlled mark density across all three sampler methods and purposefully transferred one unified shading method into a finished dimensional drawing.",
        "The student finished the drawing in ink rather than pencil, proving readiness for professional printmaking.",
        "The student packed the entire boot surface in solid black ink so no bright paper highlights distract the viewer.",
      ],
      correct: 0,
      rubric: {
        what: "sampling hatching, cross-hatching, and stippling and applying one method consistently in a finished drawing",
        notYet:
          "Produces scribbled or uneven marks with little value gradation across the sampler or mixes shading methods inconsistently in the final piece.",
        partly:
          "Completes a readable three-method sampler, though value jumps remain abrupt or the finished drawing drifts off the chosen technique.",
        yes:
          "Demonstrates controlled light-to-dark density in hatching, cross-hatching, and stippling samplers and applies one chosen method purposefully to model form in a finished drawing.",
      },
    },
  },

  "aivo.art.6.select-best-three": {
    materials:
      "term artwork archive, curation criteria checklist (craft, concept clarity, visual impact, risk/growth), three-slot presentation mat, and curator justification cards",
    stimulus:
      "Term Portfolio Inventory — Piece 1: One-point library hallway drawing with accurate vanishing-point alignment and crisp value depth. Piece 2: Relief print edition (3/5) showing crisp carved botanical rhythm and uniform velvety ink. Piece 3: Unfinished watercolor sky test with torn corner kept from a warmup. Piece 4: Simultaneous-contrast color study demonstrating dramatic warm/cool swatch illusion with tidy mounted edges. Piece 5: Cartoon character doodle sketched on lined notebook paper during lunch.",
    teach:
      "Curating a focused three-piece portfolio is an editorial decision, not an attempt to stuff every sheet from the semester into one folder. Strong selectors judge their body of work against transparent studio criteria—such as technical craft, compositional control, clear expressive intent, and meaningful growth—rather than choosing solely by habit or sentiment. Selecting your strongest three works and writing a concise evidence-based rationale for each piece explains to viewers why those specific artworks earn their spot together.",
    guided: {
      prompt:
        "Review the Term Portfolio Inventory above. Which three-piece selection best represents technical craft, variety, and finished presentation across the term?",
      choices: [
        "Pieces 3, 4, and 5 so viewers see a casual lunch doodle alongside a torn warmup test.",
        "Pieces 1, 3, and 5 so every piece stays exclusively within pencil-and-paper drawing.",
        "Pieces 1, 2, and 4 because all three are resolved works demonstrating distinct studio skills with strong craft.",
      ],
      correct: 2,
      hint: "Choose three completed works that showcase varied technical control rather than unfinished scraps or casual doodles.",
    },
    practice: {
      prompt:
        "After selecting three strongest works for an end-of-term review, Mateo writes next to his relief print: 'I picked this one because it is my favorite and everyone at my table said it looked cool.' How should Mateo revise his curator note?",
      choices: [
        "Cite concrete studio evidence, such as consistent velvety ink coverage, balanced negative space, and crisp registered borders.",
        "Replace the note with the exact date he bought the linoleum carving tool at the store.",
        "Write only the print's title and remove all explanation so the audience invents its own criteria.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each portfolio-selection rationale to whether it uses strong curatorial evidence or weak non-criteria reasoning.",
      pairs: [
        [
          "Selected because the warm/cool repaint clearly shifts mood while preserving clean edge control",
          "Strong curatorial justification",
        ],
        [
          "Selected because I resolved two edge tangents between drafts and strengthened the focal path",
          "Strong curatorial justification",
        ],
        [
          "Selected because it was the very last sheet sitting on top of my locker shelf",
          "Weak non-criteria reasoning",
        ],
        [
          "Selected simply because blue happens to be my favorite color",
          "Weak non-criteria reasoning",
        ],
      ],
    },
    check: {
      prompt:
        "You have four strong finished pieces from the semester: two nearly identical charcoal sphere studies, one nuanced color-mood landscape, and one carved relief print. When narrowing down to the best three, which editorial consideration is most strategic?",
      choices: [
        "Include both identical charcoal spheres and drop the relief print so the whole folder stays grayscale.",
        "Keep the stronger of the two charcoal spheres alongside the color landscape and relief print to showcase peak range without redundancy.",
        "Cut one piece in half and mount four fragments so all four projects squeeze onto three mats.",
      ],
      correct: 1,
    },
    reteach:
      "Imagine being invited to curate a three-work mini-exhibition that introduces your artistic voice to someone who has never met you. Every slot is precious real estate. Lay your entire term's work out on a table, step back, and ask three crisp questions: Which pieces demonstrate my sharpest craft? Which ones communicate an idea unmistakably? Together, do these three show my strengths without repeating the exact same trick twice? Once you pick your three, back each selection with two specific visual facts anyone standing beside you can verify.",
    transfer: {
      setting: "for a middle-school arts magnet application",
      prompt:
        "A summer visual-arts intensive asks applicants to submit exactly three digital portfolio slides with a two-sentence justification per work. How should you approach that three-work cap?",
      choices: [
        "Combine nine tiny thumbnails onto each slide so reviewers look at twenty-seven pieces at once.",
        "Select three resolved pieces that highlight distinct strengths and tie each justification to observable craft and compositional choices.",
        "Submit three early warm-up grids showing basic supplies rather than completed expressive work.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two students' three-piece curation statements. Student 1 chooses three finished pieces across drawing, color study, and printmaking, citing vanishing-point accuracy, simultaneous-contrast evidence, and crisp registration for each. Student 2 chooses three pieces solely because 'they were the quickest to pull from my folder and felt neat.' Which evaluation distinguishes Student 1's portfolio curation?",
      choices: [
        "Student 1 included more total media categories than middle-school portfolios usually allow.",
        "Student 2's method is more authentic because spontaneous choices reveal natural artistic instinct.",
        "Student 1 applied transparent artistic criteria and linked every selection to verifiable visual evidence.",
      ],
      correct: 2,
      rubric: {
        what: "curating three strongest term works and recording evidence-based reasons each belongs",
        notYet:
          "Selects works at random or justifies choices only with vague phrases like 'I liked it' without pointing to visual evidence.",
        partly:
          "Chooses three generally strong finished pieces, though justifications rely partly on convenience or omit concrete craft details.",
        yes:
          "Selects three resolved works demonstrating peak strengths and documents specific visual, technical, or expressive evidence explaining why each belongs.",
      },
    },
  },

  "aivo.art.6.test-simultaneous-contrast": {
    materials:
      "matched neutral gray and medium teal paper swatches, large contrasting background papers (charcoal black, crisp white, bright orange, deep blue), cutting mat, and color-perception observation log",
    teach:
      "Color never behaves in isolation; our eyes constantly judge every swatch in comparison with the colors directly surrounding it—a phenomenon Josef Albers famously studied as simultaneous contrast. Place two identical medium-gray squares on separate backgrounds, one crisp white and one charcoal black: the square on black appears noticeably lighter while the square on white appears darker. The same perceptual shift happens with hue and saturation: an identical muted teal swatch looks brighter and cooler against warm rust-orange, yet duller and warmer against vivid cyan. Testing identical cut swatches on two distinct grounds lets you witness and document how neighbors rewrite color perception.",
    guided: {
      prompt:
        "You cut two identical small squares from one sheet of medium-gray construction paper. You glue Square A in the center of a jet-black mat and Square B in the center of a bright white mat. What visual shift should your observation log predict and check?",
      choices: [
        "Square A on black appears lighter in value, while Square B on white appears darker in value.",
        "Square A on black turns dark charcoal to match its ground, while Square B turns bright white.",
        "Both squares look strictly identical under every viewing distance because their pigment did not change.",
      ],
      correct: 0,
      hint: "Our eyes exaggerate the contrast between a center swatch and its surrounding field—pushing the swatch away from its background.",
    },
    practice: {
      prompt:
        "To prove that simultaneous contrast is an optical effect rather than a pigment difference, why is cutting both center swatches from the exact same piece of paper essential?",
      choices: [
        "Because two different sheets of paper always weigh different amounts when glued flat.",
        "Because matching center swatches guarantee that any perceived shift in lightness, hue, or brightness comes solely from the surrounding backgrounds.",
        "Because simultaneous contrast only works on thin construction paper and disappears in acrylic paint.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each center swatch and background pairing to the optical shift simultaneous contrast produces.",
      pairs: [
        [
          "Identical medium-gray square placed on a deep black background",
          "Appears lighter and brighter than on white",
        ],
        [
          "Identical medium-gray square placed on a stark white background",
          "Appears darker and heavier than on black",
        ],
        [
          "Identical muted orange swatch placed on a saturated blue background",
          "Appears warmer and more vibrant by complementary contrast",
        ],
        [
          "Identical muted orange swatch placed on a blazing pure vermilion background",
          "Appears duller and slightly cooler by comparison",
        ],
      ],
    },
    check: {
      prompt:
        "A student lays an identical warm chartreuse-green strip across two adjacent fields: vivid lemon yellow on the left and deep forest pine green on the right. How will the strip appear to shift as the eye follows it across the seam?",
      choices: [
        "It will appear identical across both sides because yellow and green sit close on the color wheel.",
        "It will appear noticeably brighter and yellower on the lemon-yellow field and darker on the forest-green field.",
        "It will appear cooler and darker on the bright lemon-yellow side, yet lighter and warmer on the deep forest-green side.",
      ],
      correct: 2,
    },
    reteach:
      "Think of simultaneous contrast like stepping from bright outdoor sunlight into a dim hallway—your eyes constantly recalibrate based on what surrounds you. A medium-gray patch sitting inside a black frame feels luminous because it is the brightest thing in sight; that exact same gray patch sitting inside a bright white frame feels dark and heavy because white overpowers it. When designing a poster, painting, or textile, you do not always have to remix your subject's paint to make it pop—sometimes changing the background neighbor transforms the subject dramatically all by itself.",
    transfer: {
      setting: "when selecting mat boards for an art display",
      prompt:
        "You painted a subtle lavender-gray fog study whose delicate pale highlights disappear when tested against a stark snow-white gallery mat. Applying simultaneous contrast, which framing experiment could help those pale highlights glow again?",
      choices: [
        "Test a deeper slate-gray or muted charcoal mat board so the subtle pale tones inside the painting read noticeably brighter.",
        "Repaint the entire foggy sky pure neon yellow so it overpowers the bright white mat.",
        "Trim off the foggy edges of the painting and display the center without any framing border.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Examine a student's simultaneous-contrast study board: two identical muted-coral squares cut from one painted strip are centered on a deep teal square and a bright scarlet square, paired with a note observing that the coral appears glowing and orange-bright on teal yet subdued and pale pink on scarlet. Which assessment explains why this study succeeds?",
      choices: [
        "The student mixed two slightly different coral hues carefully to match each background.",
        "The student controlled the center swatch identically across two contrasting grounds and accurately documented the perceived hue and intensity shift.",
        "The student proved that coral pigment chemically fades when glued onto red cardstock.",
      ],
      correct: 1,
      rubric: {
        what: "testing and documenting simultaneous contrast with one identical swatch on two different backgrounds",
        notYet:
          "Uses two visibly different center colors or omits recording how the backgrounds altered the swatch's appearance.",
        partly:
          "Mounts identical swatches on two backgrounds, though the recorded comparison names only the background colors rather than how the center swatch shifted.",
        yes:
          "Presents one identical swatch on two contrasting grounds and accurately documents how surrounding hue, value, or saturation shifted the perceived color.",
      },
    },
  },

  "aivo.art.6.unify-with-repeats": {
    materials:
      "mixed-media collage kit (textured paper, fabric scraps, foil, magazine clippings, paint markers, string), sturdy Bristol board, glue medium, and unity planning checklist",
    teach:
      "Mixed-media art thrives on surprising material contrast—pairing rough burlap, shiny foil, torn book pages, and smooth acrylic washes on one board—yet without a unifying thread, unrelated scraps quickly feel like a scattered junk drawer. Artists create visual unity across unlike materials by repeating a disciplined, limited set of elements throughout the composition: echoing one recurring geometric motif (such as circles or diagonal strips), carrying two or three signature colors across every material type, or repeating a rhythmic stitch or line texture from corner to corner. Repetition signals to the viewer's eye that diverse materials belong to one cohesive visual family.",
    guided: {
      prompt:
        "A student assembles a mixed-media piece from newspaper text, crumpled tin foil, green felt, orange yarn, purple glitter tape, and watercolor florals, and notices the board feels chaotic and fragmented. Which revision applies disciplined repetition to unify the work?",
      choices: [
        "Glue three additional textures—feathers, pasta, and buttons—so every zone feels equally crowded.",
        "Carry a limited palette of teal and ochre paint washes plus repeating circular punch-outs across the paper, fabric, and foil zones.",
        "Paint solid opaque black across the entire surface so none of the original mixed materials remain visible.",
      ],
      correct: 1,
      hint: "Keep the rich variety of materials while weaving a shared visual cue—limited color or recurring shape—through all of them.",
    },
    practice: {
      prompt:
        "In a mixed-media portrait made of torn sheet music, painted canvas strips, and corrugated cardboard, the artist repeats thin vermilion stitched lines across the hair, background corner, and collar. How does that recurring stitched motif affect the viewer's experience?",
      choices: [
        "It flattens all three surfaces into identical smooth textures so no material differences remain.",
        "It distracts viewers from the portrait by introducing a fourth unrelated craft hobby.",
        "It links three dissimilar materials into one visual rhythm, guiding the eye smoothly across the whole piece.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each mixed-media studio decision to the unifying strategy it demonstrates.",
      pairs: [
        [
          "Echoing crisp triangular cutouts in metallic paper, denim cloth, and painted woodgrain",
          "Unity through repeated shape motif",
        ],
        [
          "Glazing translucent indigo and gold accents over cardboard, lace, and magazine pages",
          "Unity through limited color echo",
        ],
        [
          "Pressing identical corrugated ink stripes onto paper, fabric, and painted ground",
          "Unity through repeated surface texture",
        ],
        [
          "Adding a single isolated neon sticker that matches no other shape or hue on the board",
          "Unconnected element disrupting unity",
        ],
      ],
    },
    check: {
      prompt:
        "Why does limiting a mixed-media composition to two or three repeating visual motifs work better than trying to match every material identically?",
      choices: [
        "It balances lively material variety with recognizable echoes, creating cohesion without becoming monotonous.",
        "It eliminates the need to glue heavier scraps down securely onto the backing board.",
        "It guarantees that viewers cannot tell the difference between fabric, metal foil, and drawing paper.",
      ],
      correct: 0,
    },
    reteach:
      "Think of visual unity in mixed media like dressing an ensemble cast for a stage play. Every actor wears a different costume cut and fabric—velvet, linen, wool—so each character stays interesting and distinct, yet the costume designer threads one repeating accent hue (say, burnished copper and slate blue) and one recurring collar line across the entire cast. The moment the curtain rises, your brain instantly feels they inhabit one shared world. Repeating a tight family of shapes, colors, or marks across dissimilar studio materials produces that exact same visual harmony.",
    transfer: {
      setting: "when designing a hallway mural panel series",
      prompt:
        "Three sixth-grade pods each build one mixed-media panel for a hallway triptych using different scrap supplies (wood tiles, recycled fabrics, and painted magazines). Before hanging the three panels side by side, what single design rule will unify the whole wall?",
      choices: [
        "Assign each pod an unrelated theme and completely different color palette to maximize surprise.",
        "Hang the three panels in separate hallways so viewers never compare their materials directly.",
        "Have all three panels repeat one flowing diagonal band and two shared accent colors linking seamlessly across the gaps.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review a student's mixed-media cityscape combining sandpaper rooftops, torn map fragments, and brushed aluminum strips. To tie the materials together, the student repeats tall vertical window rectangles and touches of burnt sienna and deep navy across all three material types. Which critique accurately evaluates this solution?",
      choices: [
        "Repeating the vertical window motif and a two-color echo creates strong visual unity while celebrating distinct material textures.",
        "Using three dissimilar materials inherently prevents unity until the entire board is coated in clear glitter.",
        "The student should remove the sandpaper and aluminum so the cityscape uses only paper maps.",
      ],
      correct: 0,
      rubric: {
        what: "creating visual unity across unlike mixed-media materials through disciplined repetition",
        notYet:
          "Combines disconnected scraps, colors, and motifs with no recurring visual feature tying the composition together.",
        partly:
          "Repeats one visual cue in part of the piece, though one material zone remains visually isolated from the rest.",
        yes:
          "Unifies contrasting mixed-media materials intentionally by carrying a limited set of recurring shapes, colors, or textures coherently across the whole work.",
      },
    },
  },

  // =========================================================================
  // GRADE 7 (17 skills)
  // =========================================================================

  "aivo.art.7.build-functional-clay": {
    materials:
      "earthenware clay, serrated scoring rib, slip cup, wooden modeling knife, canvas mat, damp cloth, and plastic slow-drying tent",
    teach:
      "Clay shrinks roughly five to ten percent as water evaporates during drying, so any handle, spout, lid flange, or decorative lug attached carelessly will crack right off the vessel body. Reliable ceramic engineering depends on four disciplined steps: join parts when both pieces match at leather-hard moisture, deeply score both contact surfaces into rough cross-hatches, apply creamy slip as binder, and weld the seam firmly with a thin reinforcing coil smoothed into the joint. Drying the finished piece slowly under loosely draped plastic prevents thin handles or lid rims from shrinking faster than thicker walls.",
    guided: {
      prompt:
        "A classmate pulls a soft, wet clay mug handle and presses it smoothly against a bone-dry ceramic cup without scratching the surfaces, then leaves the mug on a sunny windowsill. What is the likeliest structural result as it dries?",
      choices: [
        "The wet handle will pull moisture back into the cup and fuse into one seamless ceramic wall.",
        "Uneven shrinkage and an unscored dry seam will cause the handle to crack cleanly away from the cup.",
        "Sunlight will bake the clay hard immediately so the joint no longer needs kiln firing.",
      ],
      correct: 1,
      hint: "Consider what happens when wet clay shrinks around a rigid dry wall with zero scored mechanical bond.",
    },
    practice: {
      prompt:
        "You are designing a ceramic storage jar with a removable lid that should not slide off when the jar tilts slightly. Which functional feature keeps a clay lid seated securely on the rim?",
      choices: [
        "Cutting the lid into a completely flat pancake resting loosely on top of the jar mouth.",
        "Gluing the lid permanently to the vessel walls with extra slip before drying.",
        "Building an inner flange ring on the underside of the lid that drops neatly inside the jar's mouth with small clearance.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each ceramic construction step to the drying or functional failure it prevents.",
      pairs: [
        [
          "Deeply scoring both contact areas and brushing thick slip between them",
          "Prevents joined handles or spouts from snapping cleanly off at the seam",
        ],
        [
          "Matching vessel body and handle to the same leather-hard moisture level",
          "Prevents differential shrinkage stress tearing joints apart",
        ],
        [
          "Pressing a thin reinforcing coil neatly into the inside of an elbow joint",
          "Strengthens load-bearing seams against lifting stress",
        ],
        [
          "Draping loose plastic over the piece for gradual multi-day drying",
          "Stops thin rims and appendages from cracking ahead of thicker bases",
        ],
      ],
    },
    check: {
      prompt:
        "Inspecting a leather-hard teapot on the studio shelf, you spot a hairline fissure opening right where the spout meets the curved belly. Which diagnostic explanation best accounts for this crack?",
      choices: [
        "Either the contact surfaces were under-scored, the clay stages differed in moisture, or the spout dried faster than the thicker belly.",
        "Ceramic teapots can only survive drying when molded from solid clay without hollow interior walls.",
        "Slip weakens stoneware clay chemically and should always be replaced with clear tap water.",
      ],
      correct: 0,
    },
    reteach:
      "Think of clay joinery like Velcro dipped in glue, followed by slow climate control. Smooth clay pressed against smooth clay is just two slippery boards touching—the moment moisture leaves and the clay contracts, they part ways. Scratching deep ridges into both sides creates mechanical teeth; slip fills every groove to weld the teeth into one continuous clay body; tucking a slender coil along the seam adds bridge strength; and wrapping the piece loosely in plastic slows drying so thin handles and sturdy walls shrink together in step.",
    transfer: {
      setting: "for a community ceramics sale bowl",
      prompt:
        "Your middle-school studio prepares functional pinch-and-coil soup mugs with ergonomic handles for an empty-bowls fundraiser. Before releasing a handle join for slow drying, what quick inspection confirms structural readiness?",
      choices: [
        "Lift the wet mug briskly by the freshly attached handle to see whether it stretches longer.",
        "Check that wall thickness is even, no air gaps hide along the welded seam, and the clay moisture matches across cup and handle.",
        "Place a desktop space heater beside the rack so the handles stiffen fully before the next bell rings.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two students' construction logs for a lidded ceramic keepsake box. Maya joined leather-hard slab walls and a flanged lid by scoring, slipping, welding interior coils, and tenting the box under plastic to dry evenly. Devon pressed soft slab walls together with wet fingers, skipped interior coils, and set the uncovered box by a drafty vent. Which analysis accurately evaluates Maya's ceramic engineering?",
      choices: [
        "Maya added unnecessary steps because soft clay sticks reliably on its own whenever walls are thicker than one inch.",
        "Devon's method produces sturdier corners because fast moving air locks slabs upright before they slump.",
        "Maya controlled moisture matching, mechanical scoring-and-slip bonding, seam reinforcement, and gradual drying so joined parts survive intact.",
      ],
      correct: 2,
      rubric: {
        what: "engineering a ceramic lid, handle, or joined assembly that stays intact through drying",
        notYet:
          "Attaches parts at mismatched clay stages without scoring and slip, leaving gaps or detached seams as the clay dries.",
        partly:
          "Scores and slips major joints, though uneven wall thickness or rapid uncovered drying causes minor hairline cracking at seams.",
        yes:
          "Constructs or evaluates leather-hard ceramic connections using thorough scoring, slip, welded reinforcement, functional clearances, and slow controlled drying.",
      },
    },
  },

  "aivo.art.7.combine-depth-cues": {
    materials:
      "landscape reference photographs, graphite pencils, ink pens, watercolor wash pan, and four-cue spatial checklist (overlap, scale, vertical placement, detail fade)",
    teach:
      "Persuasive pictorial depth rarely rests on one trick alone; middle-school artists coordinate four mutually reinforcing distance signals inside a single scene. First, overlap places closer silhouettes decisively in front of farther ones. Second, size diminution shrinks repeated elements—like fence posts, trees, or boats—as they recede. Third, vertical placement lifts distant ground-plane objects higher toward the horizon line while anchoring nearer ones lower on the page. Fourth, atmospheric and detail fade softens value contrast, edges, and fine texture as air accumulates between viewer and distance. When all four cues agree, flat paper opens into believable three-dimensional space.",
    guided: {
      prompt:
        "In a student's mountain valley landscape, nearby pine trees sit near the bottom edge and overlap the river, yet the distant alpine peaks on the horizon are painted with sharper black outlines and darker ink contrast than the foreground boulders. Which depth cue is contradicting the others?",
      choices: [
        "Overlap, because foreground pine trees should never block any section of a moving river.",
        "Vertical placement, because tall mountains belong along the very bottom margin below the valley floor.",
        "Detail and contrast fade, because distant peaks should lose crisp detail and soften in contrast rather than shouting louder than foreground rocks.",
      ],
      correct: 2,
      hint: "Ask how thick layers of air affect edge sharpness, texture detail, and dark contrast on faraway landforms.",
    },
    practice: {
      prompt:
        "You sketch three sailboats on a calm bay receding toward a high horizon line. Boat 1 sits near the bottom edge; Boat 2 sits mid-bay; Boat 3 approaches the distant shore. How should size, vertical placement, and detail work together from Boat 1 to Boat 3?",
      choices: [
        "Each farther boat shrinks in scale, rises higher toward the horizon, and displays softer contrast and simpler rigging.",
        "Each farther boat grows taller to stay visible, drops lower on the sheet, and adds crisper black plank lines.",
        "All three boats stay identical in size and contrast while only their hull colors shift from red to yellow.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each specific visual choice in a coastal pier drawing to the spatial depth cue it supplies.",
      pairs: [
        [
          "A foreground wooden piling cuts cleanly across the middle of a moored fishing skiff",
          "Overlap",
        ],
        [
          "Identical harbor lanterns grow steadily smaller along the curving boardwalk",
          "Relative size diminution",
        ],
        [
          "Bases of nearer beach umbrellas sit lower on the page while distant umbrellas sit higher near the horizon",
          "Vertical ground placement",
        ],
        [
          "Far headland cliffs shift into pale blue-gray washes with zero sharp rock cracks",
          "Atmospheric and detail fade",
        ],
      ],
    },
    check: {
      prompt:
        "A classmate draws a row of lampposts descending down a park path: each farther lamppost gets smaller and higher toward the horizon, yet the student draws the distant park bench sitting in front of the nearest tree trunk. Why does the space immediately feel confusing?",
      choices: [
        "Park paths should always be drawn strictly in abstract geometry rather than realistic scenery.",
        "Contradictory overlap sends a stronger nearness signal that fights the scale and placement cues.",
        "Distant benches automatically appear blurry whenever trees stand beside a paved walkway.",
      ],
      correct: 1,
    },
    reteach:
      "Think of staging pictorial depth like directing four musicians to play in the same key. Overlap says who stands in front; scale change shrinks objects consistently with distance; vertical placement climbs objects upward on the ground plane toward eye level; and atmospheric fade dials back crisp lines, dark shadows, and warm intensity far away. If three musicians play 'deep space' while the fourth shouts with razor-sharp black lines on a distant hill, the illusion snaps flat. Running a quick four-cue check across foreground, midground, and background makes all four cues pull together.",
    transfer: {
      setting: "for a video-game background concept sheet",
      prompt:
        "You design a scrolling side-view forest environment for a middle-school game club where players need to distinguish walkable foreground ledges from far background scenery instantly. How do coordinated depth cues help gameplay clarity?",
      choices: [
        "Give foreground ledges bold dark values, sharp bark texture, and large scale while pushing distant forest ridges higher, smaller, overlapped, and softened in hazy contrast.",
        "Outline every foreground branch and distant cloud in identical heavy black ink so the entire level feels graphic.",
        "Keep every tree trunk the exact same width and vertical position from front to back while rotating the leaves.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Examine a peer's watercolor desert canyon scene: large foreground cacti sit low on the sheet with crisp spines overlapping the winding trail; mid-distance mesas shrink and climb higher; far mesas dissolve into pale muted lavender washes with soft edges. Which critique explains why the depth reads convincingly?",
      choices: [
        "The painter relied exclusively on bright warm colors across the entire composition to suggest heat.",
        "All four depth signals—overlap, size reduction, upward vertical placement, and atmospheric detail fade—align consistently across foreground, midground, and background.",
        "The painter avoided placing any natural forms inside the midground so viewers jump straight to the sky.",
      ],
      correct: 1,
      rubric: {
        what: "coordinating overlap, size change, vertical placement, and detail fade to build believable depth",
        notYet:
          "Uses isolated or conflicting cues—such as placing crisp high-contrast details on distant forms or stacking objects flatly.",
        partly:
          "Applies two or three depth cues effectively, though one conflicting signal flattens the transition between midground and distance.",
        yes:
          "Integrates overlap, relative scale, vertical ground placement, and atmospheric detail fade harmoniously across foreground, midground, and background.",
      },
    },
  },

  "aivo.art.7.design-for-use": {
    materials:
      "digital layout canvas or graph paper mock-up, typography legibility scale chart, print-bleed and resolution guide (300 PPI print vs. 72–150 PPI screen), and viewing-distance test sheet",
    teach:
      "Functional graphic design answers directly to where and how an audience will actually encounter it—not just how it looks zoomed in two inches from your laptop screen. Before placing a single letter or icon, designers verify final physical dimensions and resolution (typically 300 pixels per inch for sharp print posters, versus exact pixel ratios for hallway screens or slides), leave safe margins or print bleed so edges are never accidentally sliced off, and build clear typographic hierarchy so headlines read cleanly from across a hallway while date, time, and location stay legible up close.",
    guided: {
      prompt:
        "A student designs an 11x17-inch hallway print poster for the winter art showcase on a tiny 400x600-pixel digital canvas using delicate 9-point script text for the event date. What practical breakdown will occur once it prints at full poster size?",
      choices: [
        "Stretching a low-resolution file to 11x17 inches produces blocky pixelation, and tiny ornate script becomes unreadable from hallway distance.",
        "The printer will automatically redraw the pixels at 300 PPI and enlarge the script font for hallway viewers.",
        "The colors will convert automatically to grayscale unless the canvas is saved as a square icon.",
      ],
      correct: 0,
      hint: "Check both file pixel density for full-scale printing and how letter size behaves when viewed from several feet away.",
    },
    practice: {
      prompt:
        "You are laying out a vertical flyer for a school book swap that will be trimmed on a paper cutter and pinned to crowded bulletin boards. Why do designers keep essential text at least half an inch inside the trim edge while extending background colors slightly past the trim line (bleed)?",
      choices: [
        "So readers have blank white borders around the text for writing shopping lists.",
        "So tiny cutting shifts never chop off important words or leave unintended white slivers along colored edges.",
        "So digital monitors display the flyer in wide horizontal cinema dimensions automatically.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each real-world graphic destination to the technical setup choice that ensures clean display.",
      pairs: [
        [
          "11x17-inch printed hallway poster viewed from ten feet away",
          "300 PPI document size with bold high-contrast headline hierarchy",
        ],
        [
          "16:9 auditorium projection slide introducing a guest artist",
          "Landscape widescreen ratio with concise large sans-serif captions",
        ],
        [
          "Printed postcard with full-color edge-to-edge background artwork",
          "Safe inner text margin plus outer bleed extension past trim",
        ],
        [
          "2-inch circular club sticker worn on binders and water bottles",
          "Simplified bold vector-style icon with minimal fine hairline detail",
        ],
      ],
    },
    check: {
      prompt:
        "Before sending a concert poster file to the print shop, Jordan tests it by taping a full-size draft on the classroom wall and stepping back eight feet. From that distance, the intricate title lettering blends into the busy watercolor background, and the ticket price disappears completely. What design revision best improves functional use?",
      choices: [
        "Add two more decorative script fonts and drop the ticket price into the corner margin.",
        "Reduce the document resolution to 72 PPI so the background textures turn softer and blurrier.",
        "Increase figure-ground value contrast behind the title, simplify the headline typeface, and scale key details into a clear hierarchy.",
      ],
      correct: 2,
    },
    reteach:
      "Think of designing for real use like packing gear for a specific destination: hiking boots belong on a mountain trail, not a swimming pool. A poster pinned in a bright corridor needs high print resolution (300 PPI at final dimensions), crisp margins, and punchy contrast readable across ten feet; a widescreen digital slide needs landscape proportions and concise scannable lines; a tiny sticker needs thick bold shapes that survive shrinking down to two inches. Always test your draft at actual viewing size and distance before declaring the file finished.",
    transfer: {
      setting: "for a school garden informational sign",
      prompt:
        "The environmental club asks you to create an 18x24-inch weatherproof outdoor trail sign identifying native pollinator plants along a sunny walkway. Which file-and-layout specification prepares the sign cleanly for its destination?",
      choices: [
        "Design at 300 pixels wide using thin light-yellow lettering over pale cream sketches.",
        "Fill every inch with dense six-paragraph essays in tiny italics so hikers linger longer.",
        "Build at full 18x24 print resolution with generous margins, high dark-on-light contrast for sunlight glare, and bold scannable plant names.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two student submissions for a printed 8.5x11-inch Robotics Open House flyer. File A is sized 8.5x11 inches at 300 PPI with 0.5-inch safe margins, a bold readable title, clear subheadings for date/room, and crisp vector icons. File B is a 500-pixel-wide square screenshot packed with pale gray cursive text touching the very outer edges. Why does File A meet design-for-use standards?",
      choices: [
        "File A matches the physical print dimensions, resolution, margin safety, and reading hierarchy required by its real-world output.",
        "File A uses fewer colors than File B, which is mandatory for every printed flyer in middle school.",
        "File B is equally effective because any modern printer stretches 500-pixel squares cleanly onto tall sheets.",
      ],
      correct: 0,
      rubric: {
        what: "designing a graphic at proper size, resolution, margins, and visual hierarchy for its real destination",
        notYet:
          "Ignores final output dimensions, resolution, or reading distance, causing pixelation, cropped edges, or illegible text.",
        partly:
          "Matches basic page dimensions or aspect ratio, though cramped margins, low contrast, or weak typography hierarchy impede clear reading.",
        yes:
          "Prepares a purposeful graphic matched to its print or screen dimensions, clean resolution, safe margins, and legible distance-tested visual hierarchy.",
      },
    },
  },

  "aivo.art.7.draw-two-point": {
    materials:
      "18-inch transparent ruler, set square, 2H and HB graphite pencils, kneaded eraser, and 11x14 drawing paper",
    teach:
      "Two-point perspective depicts objects or buildings turned at an angle so that a vertical corner edge faces the viewer closest, while its left and right wall planes recede simultaneously in two directions. Both the left vanishing point (VP1) and the right vanishing point (VP2) must sit along one shared horizontal horizon line—placing them fairly wide apart near the paper's edges prevents awkward pinched distortion. Every upright edge (building corners, window frames, doorways) stays strictly vertical; every receding horizontal edge on the left-facing plane aligns strictly to VP1, and every receding horizontal edge on the right-facing plane aligns strictly to VP2.",
    guided: {
      prompt:
        "You are building a two-point perspective sketch of a street-corner bookstore. After establishing one horizon line with VP1 on the far left and VP2 on the far right, you draw the nearest vertical corner rising above and below the horizon. Where must the top and bottom roofline edges of the right-facing brick wall aim?",
      choices: [
        "Directly to the left vanishing point (VP1) so the storefront stays balanced symmetrically.",
        "Directly to the right vanishing point (VP2) seated on the exact same horizon line.",
        "Straight across horizontally parallel to the bottom margin of the drawing paper.",
      ],
      correct: 1,
      hint: "In two-point perspective, each angled wall plane sends all of its receding top, bottom, and window edges to the vanishing point on its own side.",
    },
    practice: {
      prompt:
        "Inspecting a classmate's two-point perspective wooden crate sitting below the horizon line, you notice the front vertical corner and the left and right outer vertical edges all lean outward like an upside-down trapezoid. What rule corrects the crate's structure?",
      choices: [
        "Add a third vanishing point in the middle of the box so the crate leans inward symmetrically.",
        "Shift VP1 two inches higher than VP2 so the horizon line slopes along with the crate's tilt.",
        "Keep every upright corner edge strictly vertical—parallel to the paper's side edges—while aiming only receding plane edges to VP1 and VP2.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each structural element of a two-point perspective corner building to its geometric rule.",
      pairs: [
        [
          "Closest vertical corner where the two exterior walls meet",
          "Strictly vertical line anchored across or beside the horizon",
        ],
        [
          "Top cornice and base sidewalk line along the left-facing facade",
          "Orthogonals converging cleanly to the left vanishing point (VP1)",
        ],
        [
          "Window sills and roof eaves along the right-facing facade",
          "Orthogonals converging cleanly to the right vanishing point (VP2)",
        ],
        [
          "Left and right vanishing points controlling both angled faces",
          "Seated wide apart along one shared level horizon line",
        ],
      ],
    },
    check: {
      prompt:
        "Why does placing VP1 and VP2 only three inches apart in the middle of an 11x14 sheet make a two-point perspective box look warped and unnaturally pinched?",
      choices: [
        "Crowded vanishing points force extreme sharp corner angles that mimic standing impossibly close with a wide-angle distortion.",
        "Two-point perspective requires placing VP1 on the top edge and VP2 on the bottom edge instead of side to side.",
        "Tightly spaced vanishing points prevent vertical lines from touching the horizon line cleanly.",
      ],
      correct: 0,
    },
    reteach:
      "Picture standing at a crosswalk looking at the sharp front corner of a brick library building. One straight vertical corner edge splits the building into two retreating wings: the left street wall slides away toward your left vanishing point (VP1), and the right street wall slides away toward your right vanishing point (VP2). Notice that your eyes can only sit at ONE eye level at a time—so VP1 and VP2 always share one level horizon line. Every window sill on the left wing obeys VP1, every window sill on the right wing obeys VP2, and every vertical doorframe stands straight up toward the sky.",
    transfer: {
      setting: "when drafting an interior stage set",
      prompt:
        "A drama-club teammate draws an angled wooden podium sitting on the stage floor below the audience's eye level in two-point perspective. Because the podium sits completely below the horizon line, how do you construct its visible flat top surface?",
      choices: [
        "Draw a flat horizontal triangle resting across the upper corners without using either vanishing point.",
        "Send the upper-left corner edge backward toward VP2 and the upper-right corner edge backward toward VP1 until the two lines cross at the far back corner.",
        "Connect both upper corners straight down to a dot below the floor so the top tilts forward.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review a student's two-point drawing of a corner bakery sitting straddling eye level: VP1 and VP2 sit on opposite sides of one straight horizon line, all wall corners and door jambs stand plumb vertical, the left awning recedes to VP1, and the right second-story windows mistakenly recede to VP1 as well. What exact correction fixes the drawing?",
      choices: [
        "Erase the horizon line and move VP2 three inches higher to match the height of the second-story windows.",
        "Tilt the right vertical corner edge sharply rightward so the windows no longer need vanishing guidelines.",
        "Re-align the top and bottom sills of the right-facade windows so they converge to VP2 on the right side of the horizon.",
      ],
      correct: 2,
      rubric: {
        what: "constructing a box or corner building in accurate two-point perspective on one horizon line",
        notYet:
          "Places vanishing points on uneven levels, draws receding side edges horizontally, or angles upright corners off vertical.",
        partly:
          "Aligns main outer walls to left and right vanishing points on one horizon, though secondary features like roofs, windows, or back top planes drift off target.",
        yes:
          "Constructs or checks a two-point corner form with both vanishing points spaced wide on one level horizon, plumb verticals, and consistent face-to-VP orthogonals.",
      },
    },
  },

  "aivo.art.7.extend-value-range": {
    materials:
      "graded graphite set (2H, HB, 2B, 4B, 6B, 8B) or compressed charcoal sticks, 7-step value scale card, kneaded eraser, chamois cloth, and medium-tooth drawing paper",
    teach:
      "Beginning drawings often live entirely inside pale grays—Steps 1 through 4—making objects look washed out and flat. Extending your tonal range across at least seven distinct steps unlocks dramatic volume and crisp light: Step 1 (pure bare paper white) is reserved exclusively for the tiniest direct specular highlights; Steps 2 through 5 map subtle light halftones, midtones, and reflected light; and Steps 6 through 7 plunge into rich core shadows and dark occlusion crevices using soft 4B–8B graphite or charcoal. Protecting pure white exclusively for true highlights makes light appear to glow off the page.",
    guided: {
      prompt:
        "Inspecting your classmate's charcoal still life of a glossy black mug and a pale ceramic egg, you notice half the tabletop, the entire egg, and the entire background remain untouched bright white paper, while the mug never gets darker than medium gray. Which two adjustments push the drawing into a convincing seven-step range?",
      choices: [
        "Erase more graphite across the mug and tabletop until both objects read as crisp white contours against an open paper ground.",
        "Keep every surface evenly balanced between Step 3 and Step 4 gray so no sudden dark shadows interrupt the soft studio lighting.",
        "Tone down background planes to Steps 2–4, push shadows to Steps 6–7, and save pure Step 1 white strictly for small highlights.",
      ],
      correct: 2,
      hint: "Think about what happens to a highlight's brilliance when untouched paper covers half the drawing versus only the sharpest reflections.",
    },
    practice: {
      prompt:
        "You have graded pencils from 2H through 6B for a seven-step value portrait study. Why does pressing hard with a single hard 2H pencil rarely produce a velvety Step 7 dark?",
      choices: [
        "Hard graphite leaves pale, shiny grooves that burnish the paper tooth instead of depositing deep matte darkness achievable with softer 4B–6B leads.",
        "Hard 2H pencils cannot draw curved strokes and only function along straight ruler edges.",
        "Step 7 dark values can only be achieved using black acrylic paint rather than dry drawing media.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each lit-object anatomy zone on a seven-step sphere study to the value band it belongs in.",
      pairs: [
        [
          "Pinpoint bright gleam on a glazed ceramic apple directly facing the lamp",
          "Step 1: Pure untouched paper highlight",
        ],
        [
          "Broad lit cheek turning gently away from the lamp before the shadow edge",
          "Steps 2–3: Light halftone transitions",
        ],
        [
          "Soft bounce glow along the lower shaded underside catching tabletop light",
          "Step 4–5: Reflected light inside shadow",
        ],
        [
          "Deep crevice directly underneath where the apple touches the table",
          "Step 7: Richest occlusion dark",
        ],
      ],
    },
    check: {
      prompt:
        "In a graphite still life of a silver spoon resting on white linen, why should the white linen cloth itself be lightly toned to Step 2 or Step 3 in most areas rather than left totally blank Step 1 paper?",
      choices: [
        "Because white cloth turns dark black automatically whenever metal sits near it.",
        "Because reserving pure Step 1 white strictly for the gleaming highlights on the spoon and brightest fold crest makes light pop convincingly.",
        "Because seventh-grade studio rules forbid leaving any bare paper anywhere inside a drawing.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a seven-step value scale like lighting a theater stage. If every house light in the auditorium stays blazing bright (untouched Step 1 white paper everywhere), turning on a spotlight on the main actor barely registers. Once you dim the surrounding room into Steps 2 through 5 and deepen the backstage curtains into Steps 6 and 7, one tiny pinpoint of pure Step 1 white suddenly sparkles like real sunlight on glass. Hold your finished drawing six feet away and squint: you should instantly spot rich velvet darks, nuanced middle steps, and tiny protected jewels of pure white.",
    transfer: {
      setting: "when sketching a metallic instrument in charcoal",
      prompt:
        "You draw a brass trumpet under a bright studio lamp using vine and compressed charcoal on toned paper. After laying in midtones (Steps 3–5) and deep darks (Steps 6–7), how do you establish crisp Step 1 highlights accurately?",
      choices: [
        "Lift sharp, restrained highlights with a pinched kneaded eraser strictly along the brightest curved reflections on the bell and valves.",
        "Wipe the entire trumpet clean back to bare paper so the whole instrument reads as one solid bright glare.",
        "Cover every reflection with thick dark charcoal so metal looks soft and matte.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two students compare seven-step value studies of a glass pitcher. Study A uses subtle light grays on the lit tabletop, deep 6B darks inside the cast shadow and rim reflections, smoothly graduated midtones across the glass, and reserves bare Step 1 paper strictly for pinpoint glints. Study B leaves 70 percent of the page bare Step 1 white and shades the cast shadow in light Step 3 gray. Which analysis accurately evaluates Study A?",
      choices: [
        "Study A compresses value contrast too narrowly by darkening the white tablecloth away from Step 1.",
        "Study A deploys all seven steps deliberately, anchoring deep darks while reserving pure paper white strictly for true highlights.",
        "Study B feels brighter and therefore communicates stronger three-dimensional lighting than Study A.",
      ],
      correct: 1,
      rubric: {
        what: "extending drawing values across seven distinct steps while reserving pure white strictly for highlights",
        notYet:
          "Stays compressed within three or four pale midtones or leaves large background zones bare paper white.",
        partly:
          "Builds dark accents and middle grays, though misses clear separation among intermediate steps or leaves overly wide unshaded white patches.",
        yes:
          "Establishes at least seven readable value steps from rich deepest darks through calibrated midtones, protecting pure white strictly for focal highlights.",
      },
    },
  },

  "aivo.art.7.flag-taste-judgment": {
    materials:
      "sample critique transcripts, two-color sorting flags (Personal Taste vs. Goal-Based Judgment), artist intent cards, and studio critique protocol chart",
    stimulus:
      "Critique Transcript — Artist Goal: Create a crowded, claustrophobic linocut poster showing rush-hour subway stress using high-contrast black-and-white angles. Comment 1: 'I personally prefer cheerful pastel landscapes, so dark crowded posters are not my style.' Comment 2: 'The tightly stacked diagonal commuters and narrow white gaps immediately build tension that matches your stated claustrophobic goal.' Comment 3: 'The event date in the lower corner blends into the dark coats, which gets in the way of reading the poster quickly.' Comment 4: 'Honestly, black-and-white art bores me compared to shiny acrylic paint.'",
    teach:
      "Mature studio critique separates two very different kinds of statements: personal taste and goal-based evaluation. Personal taste reports your private preferences ('I do not love dark colors,' 'I enjoy calm floral scenes')—preferences are valid feelings, yet they do not measure whether an artwork succeeded on its own terms. Goal-based judgment tests concrete visible evidence directly against what the artist aimed to accomplish ('Does the tight diagonal framing actually convey claustrophobia? Is the poster's date readable?'). Labeling taste apart from goal-based evaluation protects artists from confusing one viewer's stylistic preference with a genuine craft or communication issue.",
    guided: {
      prompt:
        "Review the Critique Transcript above. Which pair of comments correctly classifies as goal-based judgments tested against the artist's stated objective?",
      choices: [
        "Comments 2 and 3, because both check observable visual evidence directly against the rush-hour tension and poster-readability goals.",
        "Comments 1 and 4, because naming what a viewer likes or dislikes gives the artist the clearest revision roadmap.",
        "Comments 1 and 2, because both acknowledge the dark, crowded appearance of the subway scene.",
      ],
      correct: 0,
      hint: "Ask which comments measure visible choices against what the artist actually set out to make, rather than reporting the reviewer's personal style preference.",
    },
    practice: {
      prompt:
        "During a ceramic sculpture critique, the sculptor states their goal: 'Build an asymmetrical, jagged volcanic vessel that feels unstable and rugged.' A reviewer responds: 'I usually like smooth, tidy round bowls better, so I think you should sand all the ridges flat.' How should the critique facilitator label and respond to that comment?",
      choices: [
        "Label it as an essential structural critique and require the sculptor to smooth the vessel immediately.",
        "Label it as personal taste, thank the speaker for naming their preference, and refocus feedback on whether the jagged forms achieve the sculptor's rugged intent.",
        "Tell the reviewer that personal feelings are forbidden to mention during any art class discussion.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each studio feedback remark to whether it expresses personal taste or a goal-based evaluation.",
      pairs: [
        [
          "I rarely hang orange paintings in my room because warm tones feel intense to me.",
          "Personal taste statement",
        ],
        [
          "Since your goal was serene stillness, those spiky crimson zigzags pull against the calm mood.",
          "Goal-based evaluation",
        ],
        [
          "Your two-point street corner meets the spatial goal because both facades align cleanly to the horizon.",
          "Goal-based evaluation",
        ],
        [
          "Cartoons are way more fun to look at than serious charcoal architecture studies.",
          "Personal taste statement",
        ],
      ],
    },
    check: {
      prompt:
        "Why is it helpful—rather than rude—for a reviewer to explicitly tag their own remark with 'This is personal taste, not a flaw against your goal'?",
      choices: [
        "It lets the reviewer ignore the artist's stated purpose and rewrite the assignment freely.",
        "It proves that objective visual evidence never matters as much as individual emotional reactions.",
        "It helps the artist separate optional stylistic opinions from actionable feedback tied directly to their artistic intent.",
      ],
      correct: 2,
    },
    reteach:
      "Imagine judging a horror film using the criteria for a slapstick comedy: saying 'I did not laugh once, so it failed' misses the filmmaker's goal completely. In studio art, taste says 'What do I personally enjoy?' while evaluation asks 'How well do these visible choices deliver what the artist intended?' You are always allowed to have personal tastes—just put a clear label on them so the artist knows which comments reflect your personal style and which comments spotlight real opportunities to sharpen their piece's own purpose.",
    transfer: {
      setting: "during a student exhibition jury meeting",
      prompt:
        "Three seventh graders serve on a hallway gallery jury reviewing submissions meant to communicate 'Urban Resilience.' One juror tries to reject a stark charcoal drawing of cracked sidewalk weeds solely because 'it looks gloomy and I prefer upbeat sunset colors.' Which intervention upholds fair evaluation?",
      choices: [
        "Agree with the juror and limit the entire resilience showcase strictly to warm sunset palettes.",
        "Skip discussion and select entries solely by pulling student names randomly from a jar.",
        "Flag the preference for cheerful colors as personal taste, then judge how effectively the stark charcoal cracks and growing stems express resilience.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Inspect two written peer critiques of the rush-hour linocut from the Critique Transcript. Peer A writes: 'Taste: I usually gravitate toward softer pastel work. Goal judgment: Your compressed black silhouettes build claustrophobia effectively, though raising contrast behind the date will strengthen poster legibility.' Peer B writes: 'This poster looks way too stressful and dark, so you should repaint it with calm blue waves instead.' Which analysis correctly evaluates Peer A's feedback?",
      choices: [
        "Peer A transparently flags personal taste separately from evidence-based evaluation anchored to the artist's actual poster goals.",
        "Peer A weakens the critique by admitting a personal preference instead of hiding it completely.",
        "Peer B offers stronger guidance because suggesting calm waves improves every artwork's public appeal.",
      ],
      correct: 0,
      rubric: {
        what: "separating and labeling personal taste statements distinct from goal-based art judgments",
        notYet:
          "Treats personal dislikes as artwork flaws without testing visible choices against the artist's stated goals.",
        partly:
          "Offers both preference remarks and goal-related comments, though leaves them unlabeled or blends them into a single judgment.",
        yes:
          "Clearly separates and labels statements of personal preference from evidence-based evaluations measured directly against the artwork's own goals.",
      },
    },
  },

  "aivo.art.7.layer-acrylic-stages": {
    materials:
      "heavyweight acrylic canvas pad, flat and filbert synthetic brushes, acrylic paints, acrylic matte glazing medium, palette knife, water rinse jars, and four-stage layer map",
    teach:
      "Because acrylic paint dries quickly into a permanent, water-resistant film, strong painters build an image systematically in four purposeful stages rather than trying to render tiny highlights on blank white canvas right away. Stage 1 (block-in) establishes big compositional masses and general value territories rapidly with thinned paint, eliminating stark bare canvas. Stage 2 (midtones) models core volumes, local color shifts, and soft plane transitions cleanly over the dried block-in. Stage 3 (details) sharpens crisp edges, focal textures, and bright specular accents last. Stage 4 (finish) unifies atmosphere or surface texture with either a thin translucent glaze (paint thinned with acrylic medium) or controlled dry-brush scumbling.",
    guided: {
      prompt:
        "A student begins an acrylic painting of an autumn lantern in a misty orchard by spending twenty-five minutes painting microscopic brass rivets on the lantern while the surrounding orchard, sky, and lantern body remain completely blank white canvas. Which workflow adjustment follows layered acrylic practice?",
      choices: [
        "Switch to an even smaller detail brush so the rivets dry completely before sketching the orchard.",
        "Block in the large background sky, orchard mass, and overall lantern tones first, saving crisp rivets for Stage 3 details.",
        "Cover the whole blank canvas in heavy glossy glazing medium before mapping any shapes or colors.",
      ],
      correct: 1,
      hint: "In staged acrylic painting, big compositional and value masses come before fine crisp details.",
    },
    practice: {
      prompt:
        "After letting the blocked-in layers, modeled midtones, and crisp highlights of a nocturnal alleyway painting dry completely, Aria mixes a tiny drop of ultramarine acrylic into clear matte glazing medium and brushes a transparent veil over the shadowed brick wall. What does this Stage 4 glaze accomplish?",
      choices: [
        "It erases all previously painted brick lines completely into solid opaque midnight blue.",
        "It slows drying for three weeks so the canvas stays wet like traditional oil paint.",
        "It optically deepens shadow harmony and cools atmospheric mood while letting underlying painted textures glow through.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each studio acrylic action to the painting stage it belongs in.",
      pairs: [
        [
          "Mapping major sky, ground, and focal silhouettes quickly with broad flat-brush washes",
          "Stage 1: Block-in",
        ],
        [
          "Building rounded cylinder forms, shadow transitions, and balanced local color planes",
          "Stage 2: Midtone modeling",
        ],
        [
          "Placing razor-sharp window mullions, leaf veins, and tiny light gleams with a round brush",
          "Stage 3: Crisp details",
        ],
        [
          "Skimming an almost-dry bristled brush lightly over rough canvas grain to suggest weathered frost",
          "Stage 4: Dry-brush finish",
        ],
      ],
    },
    check: {
      prompt:
        "Why does rushing to brush a transparent glaze over damp, half-cured acrylic midtones instead of waiting for the underlayer to dry completely cause frustration?",
      choices: [
        "Wet underlying acrylic lifts and mixes into the glaze, turning crisp luminous transparency into cloudy mud.",
        "Dried acrylic repels matte glazing medium and forces paint beads to roll off the board.",
        "Glazing medium only bonds chemically when stirred directly into unthinned wet chalk pastel.",
      ],
      correct: 0,
    },
    reteach:
      "Picture staged acrylic painting like building and dressing a house from frame to finish. Stage 1 pours the foundation and raises big walls (large color-and-value block-ins covering the white canvas). Stage 2 hangs the drywall and paints balanced room colors (sculpted midtones and core forms). Stage 3 installs the crisp trim and hardware (sharp focal details and highlights). Stage 4 adjusts the final mood lighting or weathered patina (a transparent glaze veil or subtle dry-brush skimming). Skipping straight to trim before raising walls forces constant repainting around tiny islands.",
    transfer: {
      setting: "when painting a textured theater prop panel",
      prompt:
        "Your scenic crew paints flat plywood flats to resemble mossy carved stone arches for a middle-school play. After blocking in dark slate gray (Stage 1), modeling stone blocks in warm/cool mid-grays (Stage 2), and painting crisp crack edges (Stage 3), which Stage 4 finish adds convincing aged grit quickly?",
      choices: [
        "Repaint the entire plywood panel solid flat white and start redrawing cracks in pencil.",
        "Lightly skim a nearly dry bristle brush loaded with pale dusty ochre and muted moss green across the surface grain.",
        "Pour thick unthinned black acrylic down the flat until every carved stone line disappears.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review a student's four sequential progress photos of an acrylic seascape: Photo 1 shows broad thinned indigo sea and pale ochre sky masses; Photo 2 models rolling wave swells and foam shadows; Photo 3 adds crisp sunlit spray and distant gull accents; Photo 4 lays a luminous warm-amber transparent glaze across the upper clouds. Which critique identifies why each stage strengthens the next?",
      choices: [
        "The painter worked backwards by putting clouds last instead of painting fine sea spray first.",
        "Photo 4 should be omitted because transparent glazes only belong on monochrome drawings.",
        "Each dried layer established a stable optical and structural foundation—from broad masses to modeled volume, crisp accents, and atmospheric unification.",
      ],
      correct: 2,
      rubric: {
        what: "developing an acrylic painting sequentially through block-in, midtones, details, and glaze or dry-brush finish",
        notYet:
          "Jumps immediately into isolated tiny details on raw canvas or mixes all stages together into one flat muddy pass.",
        partly:
          "Separates initial block-in from later detail work, though rushes wet-over-wet layers or omits a deliberate midtone or surface-finish stage.",
        yes:
          "Builds an acrylic painting through clear dried stages—broad block-in, modeled midtones, refined details, and controlled glaze or dry-brush finish.",
      },
    },
  },

  "aivo.art.7.limit-mixing-palette": {
    materials:
      "restricted four-tube acrylic or tempera set (one red, one yellow, one blue, plus titanium white), palette knife, mixing swatch grid, flat brushes, and primed painting board",
    teach:
      "Working from a limited palette of just three chromatic pigments plus white—for instance, cadmium red, yellow ochre, ultramarine blue, and titanium white—forces intentional color mixing and automatically builds rich visual harmony across an entire painting. Instead of grabbing twelve pre-mixed tubes that clash awkwardly, you mix secondaries (oranges, greens, violets), adjust tints with white, and create luminous chromatic neutrals and deep darks by blending all three primaries together in shifting proportions. Because every color on the canvas shares the same three parent pigments, even vibrant accents feel organically connected.",
    guided: {
      prompt:
        "You are painting an indoor still life using only three pigments plus white: crimson red, warm yellow, ultramarine blue, and titanium white. You need a deep velvety dark for the shadowed corner behind a ceramic bowl—without using a tube of black. How do you mix it from your restricted palette?",
      choices: [
        "Mix generous titanium white with bright yellow until the paint turns opaque and dense.",
        "Use pure crimson straight from the tube since red is the boldest pigment on the tray.",
        "Blend ultramarine blue with crimson and a controlled touch of warm yellow until the three primaries neutralize into a rich chromatic dark.",
      ],
      correct: 2,
      hint: "Combining complementary or all three parent primaries cancels pure brightness and drops the value into a deep dark neutral.",
    },
    practice: {
      prompt:
        "During a restricted-palette landscape painted strictly from vermilion red, ochre yellow, Prussian blue, and white, you mix bright green from blue and yellow—yet the pine needles look far too electric for a misty hillside. How do you soften that green without reaching for a new tube?",
      choices: [
        "Stir in a tiny speck of vermilion red (green's opposite on your palette) to mute the intensity into realistic forest olive.",
        "Add extra pure Prussian blue until the pine needles turn neon turquoise.",
        "Squeeze out a fifth tube of pre-mixed metallic silver to dull the sheen.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each desired paint tone to the mixing combination that builds it from a red-yellow-blue-plus-white restricted palette.",
      pairs: [
        [
          "Soft dusty lavender for distant twilight clouds",
          "Red + blue + white + tiny speck of yellow to mute",
        ],
        [
          "Warm terracotta earth tone for clay flowerpots",
          "Red + yellow + tiny touch of blue to deepen warmth",
        ],
        [
          "Deep chromatic near-black for cast shadows under furniture",
          "Heavy blue + red + controlled touch of yellow with no white",
        ],
        [
          "Pale sunlit buttercream for highlight walls",
          "Generous white tinted with small amount of yellow",
        ],
      ],
    },
    check: {
      prompt:
        "Why do paintings completed from a three-color-plus-white palette often look noticeably more unified than paintings dabbed straight from fifteen separate factory-mixed paint tubes?",
      choices: [
        "Because three pigments cannot produce warm colors, keeping the whole picture cool and quiet.",
        "Because every green, gray, earth tone, and dark shares common parent pigments, creating natural color kinship throughout the image.",
        "Because factory-mixed tubes dry with bumpy ridges whereas hand-mixed paints turn glossy automatically.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a restricted palette like cooking a whole meal from three staple spices plus salt: every dish tastes distinct—spicy, savory, mellow, bright—yet the entire table belongs together harmoniously. With just one red, one yellow, one blue, and white, you already own the entire wheel: pairs give you oranges, greens, and violets; white unlocks airy light tints; and mixing all three primaries together gives you warm browns, cool grays, and luminous deep darks without ever touching black paint. Building a quick mixing map before painting reveals dozens of colors hiding inside four tubes.",
    transfer: {
      setting: "while packing a travel plein-air kit",
      prompt:
        "You pack a lightweight pocket gouache set for an outdoor courtyard sketch with room for only four small paint pans: burnt sienna (red-earth), yellow ochre, ultramarine blue, and titanium white. Can this four-pan kit convincingly depict mossy limestone walls, terracotta roof tiles, blue sky, and shadowed doorways?",
      choices: [
        "Yes—blue plus ochre yields muted moss greens, burnt sienna plus ochre yields terracotta, blue plus white yields sky, and blue plus burnt sienna builds deep shadowed doorways.",
        "No—you cannot paint any doorway shadows or stone grays without adding tubes of pure black and premixed gray.",
        "No—mossy greens are impossible to mix unless you carry a dedicated tube of bright emerald green.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Evaluate two students' swatch charts and paintings created under the three-color-plus-white challenge (crimson, lemon yellow, ultramarine, white). Student A mixes sixteen distinct swatches—including muted sage, warm rust, cool slate, pale peach, and deep plum-black—and uses them to paint a lively corner cafe. Student B uses unmixed red, yellow, and blue patches directly from the palette plus pure white clouds. Why does Student A better demonstrate extending a restricted palette?",
      choices: [
        "Student B followed the rule more strictly because mixing colors creates extra hues outside the original three.",
        "Student A unlocked the full chromatic, neutral, and tonal range available through deliberate intermixing while maintaining cohesive harmony.",
        "Student A succeeded mainly because cafes look more sophisticated than landscapes in seventh grade.",
      ],
      correct: 1,
      rubric: {
        what: "mixing a full harmonious range of hues, neutrals, and darks from a limited three-color-plus-white palette",
        notYet:
          "Uses the three starting pigments largely unmixed straight from the tray or relies on extra outside tubes to build basic tones.",
        partly:
          "Mixes basic secondaries and light tints with white, though struggles to produce muted neutrals or deep shadow values from the restricted set.",
        yes:
          "Extends a three-color-plus-white palette skillfully across clean secondaries, subtle muted neutrals, tints, and rich chromatic darks to complete a unified painting.",
      },
    },
  },

  "aivo.art.7.model-within-hue": {
    materials:
      "warm and cool pigment pairs within single hue families (e.g., cadmium yellow + lemon yellow, alizarin crimson + vermilion, ultramarine + phthalo blue), matte mixing board, round brushes, and cylindrical still-life forms",
    teach:
      "Adding tube black directly into a bright hue to paint shadows often turns rich forms chalky, muddy, or lifeless—for example, black plus yellow turns murky olive-green instead of glowing shaded gold. Skilled painters turn rounded surfaces within one hue family by shifting color temperature alongside value: under warm sunlight, the lit side leans slightly warmer within the hue while the shadowed side cools down (such as sunlit yellow-orange turning into cool shaded ochre-violet, or warm vermilion red shifting into cool deep crimson-burgundy). Temperature shift keeps shadowed forms breathing with believable reflected light and optical depth.",
    guided: {
      prompt:
        "You are painting a glossy red apple lit by a warm sunlit window and want to model its rounded volume within the red hue family without touching tube black. Which warm-to-cool transition turns the apple convincingly from bright highlight side into core shadow?",
      choices: [
        "Move from warm orange-tinted vermilion red on the sunlit cheek through true medium red into cool deep alizarin-plum red on the shadowed side.",
        "Keep identical flat red across the whole apple and scrub pure black straight over the shadow half.",
        "Paint the sunlit cheek bright neon blue and the shadowed side bright canary yellow.",
      ],
      correct: 0,
      hint: "Stay inside the red family while shifting subtly from warm yellow-leaning red in the light toward cool blue-leaning red in the shadow.",
    },
    practice: {
      prompt:
        "While painting a leafy green pear under warm afternoon sun, Luis adds pure black to his bright green to create the shadowed underside, and notices the shadow looks dead, sooty, and flat. What color-temperature mix produces a richer, lively green shadow instead?",
      choices: [
        "Add bright titanium white to the shadow so the dark side looks cleaner and brighter.",
        "Shift the green cooler and deeper using cool blue-green (viridian or ultramarine) tempered with a tiny touch of deep red-violet.",
        "Outline the pear's shadow side in thick silver marker so the contour stays crisp.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each single-hue subject to the temperature-shifted light-to-shadow progression that models form without black.",
      pairs: [
        [
          "Sunlit lemon resting on a cool studio table",
          "Warm golden yellow highlight turning into cooler shaded ochre-violet",
        ],
        [
          "Red terracotta vase catching warm afternoon window light",
          "Warm sunlit coral-vermilion turning into cool deep crimson-maroon",
        ],
        [
          "Cobalt blue glazed pitcher under cool skylight",
          "Cool crisp cerulean light turning into warmer deep ultramarine-indigo shadow",
        ],
        [
          "Flat green cylinder shaded exclusively by stirring heavy tube black into one green",
          "Deadened chalky shade lacking temperature vitality",
        ],
      ],
    },
    check: {
      prompt:
        "Suppose an artist paints a blue ceramic mug lit by a cool north-facing overcast window instead of warm yellow sunlight. Following the principle of warm-cool reciprocity, how can shifting temperature turn the mug's rounded form convincingly?",
      choices: [
        "Keep both the lit side and shadow side identically icy cyan so cool skylight stays uniform across the curved ceramic wall.",
        "Paint the entire shadowed flank bright vermilion orange because cool light sources always create vivid red cast shadows.",
        "Use crisp cool cerulean tints on the skylight side and shift gently toward deeper, slightly warmer indigo-violet in shadow.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a single hue—like red, blue, or green—not as one flat crayon, but as a neighborhood with a sunny warm street on one edge and a breezy cool street on the other. Warm red leans slightly toward orange; cool red leans slightly toward violet. Warm blue leans toward teal; cool blue leans toward deep violet-indigo. When light wraps around a curved object, your eye reads both a drop in brightness AND a shift across that warm-to-cool street. Steering between warm and cool cousins inside the same hue makes shadows glow with depth instead of collapsing into flat soot.",
    transfer: {
      setting: "in a digital character-shading workshop",
      prompt:
        "While digitally painting folded emerald-green drapery on a tablet, you notice that dragging the color picker straight down toward pure black makes the cloth folds look dirty and lifeless. How do digital illustrators apply hue-temperature modeling on the color wheel?",
      choices: [
        "Drag the picker strictly rightward to maximum saturation inside the deepest folds while keeping the exact starting hue angle.",
        "Leave all fabric folds identical flat emerald green and lower the whole cloth layer's opacity to 40 percent over gray.",
        "Nudge hue cooler toward blue-green while darkening shadow troughs, and warmer toward yellow-green across sunlit fold crests.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two monochromatic green botanical paintings of a folded agave leaf. Painting 1 models the curved blades from warm sunlit chartreuse-green through rich emerald midtones into cool deep blue-spruce shadows without using black. Painting 2 adds progressive drops of tube black to one middle green across every shadow. Why does Painting 1 achieve stronger volumetric modeling?",
      choices: [
        "Shifting temperature between warm sunlit greens and cool deep blue-greens preserves chromatic life while turning the curved surface persuasively.",
        "Painting 1 avoided dark values altogether so the leaf stays airy and pastel from tip to base.",
        "Painting 2 is actually more accurate because real outdoor shadows contain pure colorless black pigment.",
      ],
      correct: 0,
      rubric: {
        what: "modeling light and shadow within one hue family through warm and cool temperature shifts instead of black",
        notYet:
          "Darkens shadows flatly with black paint or leaves the form unmodeled in a single unchanging hue temperature.",
        partly:
          "Varies light and dark values within one hue family without black, though warm-versus-cool temperature transitions remain faint or inconsistent.",
        yes:
          "Turns three-dimensional form convincingly within one hue family by coordinating value steps with deliberate warm-to-cool color-temperature shifts.",
      },
    },
  },

  "aivo.art.7.notice-whos-missing": {
    materials:
      "curated 12-work historical collection packets (portraits, civic murals, and genre paintings), representation audit table, museum label cards, and primary-source patronage notes",
    stimulus:
      "Collection Audit Packet — '18th- and 19th-Century European Salon Survey' (12 paintings displayed in one textbook chapter): 9 oil portraits of wealthy landowners, monarchs, and military commanders; 2 mythologies featuring aristocratic patrons; 1 estate landscape with unnamed field laborers painted as tiny silhouettes near the back fence. Every credited artist in the twelve-work packet is a European man trained in royal academies.",
    teach:
      "Every historical art collection, textbook survey, or museum gallery is the result of human choices—who held wealth to commission portraits, who was admitted to academies, whose works survived preservation, and what curators chose to hang. Examining representation means conducting an evidence-based audit: tally who appears at center stage, how they are portrayed, who stands at the margins or goes unnamed, and whose daily lives, communities, and artistic voices are omitted completely. Asking 'Who is visible here, and who is missing—and why?' deepens art-historical literacy without reducing works to simplistic stereotypes.",
    guided: {
      prompt:
        "Examine the Collection Audit Packet above. Which observation accurately reports both who is centered and who is missing, backed directly by evidence in the twelve-work set?",
      choices: [
        "The packet proves that women and working-class families did not live in Europe during the 18th and 19th centuries.",
        "The packet centers wealthy male patrons and academy-trained male artists while relegating laborers to unnamed background figures and omitting women artists and non-European creators.",
        "The packet gives balanced equal representation because one landscape includes small silhouettes near a fence.",
      ],
      correct: 1,
      hint: "Tally both the subjects depicted prominently and the credited makers listed across all twelve works.",
    },
    practice: {
      prompt:
        "During a class audit of twenty historic city monuments built between 1880 and 1930, students tally eighteen sculptures of male generals and governors, one allegorical winged figure, and one unnamed mother-and-child relief. What historical question follows most productively from this visual evidence?",
      choices: [
        "Did nineteenth-century sculptors lack the stone-carving tools needed to depict everyday civic workers?",
        "Should modern audiences stop studying older bronze sculpture techniques altogether?",
        "Who funded and approved public monuments during that era, and which Indigenous leaders, women organizers, and local laborers were left uncommemorated?",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each museum-collection audit finding to the historical or curatorial factor that helps explain it.",
      pairs: [
        [
          "Oil portraits overwhelmingly depict titled landowners in silk attire",
          "Patronage wealth determined who could afford formal oil commissions",
        ],
        [
          "Few nineteenth-century women appear among credited academic history painters",
          "Institutional guild and academy rules barred women from life-drawing classes",
        ],
        [
          "Everyday household textiles and ceramics appear rarely in fine-art painting halls",
          "Historical hierarchies separated domestic craft from gallery fine art",
        ],
        [
          "A new contemporary wing pairs classical portraits with newly researched community archives",
          "Curatorial expansion actively widens whose stories are visible",
        ],
      ],
    },
    check: {
      prompt:
        "Why is counting specific roles, naming status, and creator credits in an art survey more reliable than making a quick general impression after flipping past two pages?",
      choices: [
        "Systematic inventory uncovers verifiable patterns of visibility, marginalization, and omission that casual glances easily miss.",
        "Counting portraits eliminates any need to analyze brushwork, symbolism, or historical setting.",
        "Audits guarantee that every historical museum collection was designed with identical political intentions.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a museum gallery or textbook chapter like a class photo taken with a narrow lens: whoever stands right in front of the camera becomes the whole story people remember, while everyone standing outside the frame disappears unless someone asks to widen the shot. When you audit a group of historical artworks, keep two columns open—'Who is shown (and how)?' and 'Who is absent or unnamed?' Looking closely at patronage, access to training, and curatorial choices explains how those gaps formed and inspires fuller, more truthful exhibitions today.",
    transfer: {
      setting: "when curating a school hallway art history wall",
      prompt:
        "Your grade team checks the draft lineup of ten famous artists featured on the art room's permanent timeline poster and discovers all ten lived in Western Europe before 1950. How can students apply representation-audit thinking constructively?",
      choices: [
        "Take down all portraits and hang blank color wheels so no human history appears on the wall.",
        "Document the geographic, gender, and era gaps in the current poster and research influential global, Indigenous, women, and contemporary artists to expand the timeline.",
        "Keep the exact ten names unchanged because older textbooks already selected the only influential artists.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review two student audit reports on the Collection Audit Packet. Report A tallies 9 aristocratic portraits, 2 mythologies, 1 landscape with unnamed laborers, and 12 male academic artists, concluding that wealth and academy barriers centered elite men while omitting working communities' perspectives and women artists. Report B writes only, 'Old paintings are unfair because everybody looks rich.' Why is Report A a stronger historical analysis?",
      choices: [
        "Report A dismisses the technical skill of historical painters completely in favor of modern photography.",
        "Report B is stronger because concise emotional reactions carry more weight in museum reviews.",
        "Report A grounds its claims in concrete counts of both subjects and creators and ties visibility patterns to patronage and access.",
      ],
      correct: 2,
      rubric: {
        what: "examining a historical artwork set to report with evidence who is represented and who is omitted",
        notYet:
          "Makes sweeping generalizations or focuses only on surface plot without tallying who is depicted, how they appear, or who is absent.",
        partly:
          "Identifies one obvious visible group or missing group, though relies on partial counts or omits context around patronage and curation.",
        yes:
          "Conducts an evidence-based representation audit reporting who is centered, how peripheral figures appear, and whose voices or communities are missing—linked to historical conditions.",
      },
    },
  },

  "aivo.art.7.photograph-work-cleanly": {
    materials:
      "smartphone or digital camera, tripod or steady book stack, neutral foam-core display board, diffused natural window light or paired angled lamps, grid overlay enabled, and digital cropping checklist",
    teach:
      "Even extraordinary studio work loses credibility in a digital portfolio if a sloppy snapshot distorts its proportions, washes out values in harsh flash glare, or cuts off corners on a cluttered kitchen table. Clean artwork documentation relies on four straightforward habits: mount flat work vertically on a neutral wall or lay it flat on a clean surface, illuminate it evenly with soft diffused side light (such as indirect daylight near a window, avoiding direct camera flash that causes shiny glare on graphite or acrylic), align the camera lens strictly parallel to the artwork's center using an on-screen grid to prevent keystone tilt, and lock crisp focus before trimming cleanly to the artwork's true edges.",
    guided: {
      prompt:
        "You photograph a finished acrylic portrait laying flat on a desk by standing beside the table and aiming your phone down at a steep angle with the camera flash turned on. What two flaws immediately degrade the resulting digital portfolio image?",
      choices: [
        "The image turns blurry strictly because acrylic paint cannot reflect digital camera sensors accurately.",
        "The camera lens shrinks the file size automatically into monochrome grayscale.",
        "Angled shooting warps the rectangle into a tilted trapezoid (keystoning), and direct flash blasts shiny white glare spots across glossy brushwork.",
      ],
      correct: 2,
      hint: "Look closely at what happens to rectangular edges when shot from an angle and what direct flash does to glossy acrylic paint.",
    },
    practice: {
      prompt:
        "You need to photograph a delicate charcoal drawing on 18x24 paper for an online scholarship submission. Which lighting setup delivers the cleanest, glare-free tonal accuracy?",
      choices: [
        "Indirect, even natural light coming from a side window or open shaded doorway with overhead ceiling spotlights and camera flash switched off.",
        "A single bare desk lamp pressed six inches from the top-left corner so the surface gleams brightly.",
        "Standing outdoors in blazing noon sunlight while casting your own shadow across the bottom half of the drawing.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each portfolio-photograph flaw to the camera or lighting adjustment that prevents it.",
      pairs: [
        [
          "Rectangular painting looks wider at the bottom edge than the top (keystone distortion)",
          "Square camera plane strictly parallel to artwork center using the grid overlay",
        ],
        [
          "Bright blown-out glossy patch obscures shaded pencil or acrylic darks",
          "Turn off direct flash and use soft diffused light angled from the side",
        ],
        [
          "Soft fuzzy graphite lines and smeared fine ink textures",
          "Brace camera steadily and tap directly on the artwork surface to lock focus",
        ],
        [
          "Messy studio desk, tape strips, and sneakers distract around the edges",
          "Mount against a neutral surface and crop neatly right along the artwork's true border",
        ],
      ],
    },
    check: {
      prompt:
        "When documenting a three-dimensional glazed ceramic vessel instead of a flat painting, what backdrop and focus setup displays the sculpture most faithfully?",
      choices: [
        "Set the vessel on a busy patterned cafeteria table and shoot straight down from above the rim.",
        "Place the vessel on a seamless neutral paper sweep under soft diffused light at eye level, shooting clean sharp views from key angles.",
        "Hold the vessel in one hand while snapping a close-up against a bright sunlit window behind it.",
      ],
      correct: 1,
    },
    reteach:
      "Think of photographing your artwork like acting as an invisible museum camera—your job is to deliver the viewer straight to the art without calling attention to the photo itself. Run the four-point clean-shot check every time: (1) Even light (soft indirect daylight, zero harsh flash), (2) Square geometry (camera lens dead-level and parallel to the center of the artwork, checked with your gridlines), (3) Tack-sharp focus (brace your elbows or use a stand), and (4) Clean crop (show the complete artwork neatly with zero distracting table clutter or clipped edges).",
    transfer: {
      setting: "when submitting digital art to an online contest",
      prompt:
        "Before uploading your relief print to a regional digital competition, you zoom in on your test photo: the borders are straight and lighting is even, yet one corner of the print is cropped slightly off and a bright yellow marker lies beside the edge. What final step readies the file?",
      choices: [
        "Step back slightly keeping the camera strictly parallel, reshoot so all four clean margins appear completely against a neutral ground, and crop tidily outside any clutter.",
        "Apply a heavy neon vintage filter over the snapshot so judges focus on the colors rather than the yellow marker.",
        "Shrink the photo file down to thumbnail size so the clipped corner looks less obvious.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare two portfolio snapshots of the exact same watercolor landscape. Photo A is evenly illuminated by soft window light, aligned squarely with all four true borders parallel to the frame, razor-sharp in focus, and cropped neatly against neutral mat board. Photo B is angled sharply from below with a bright ceiling-bulb hotspot across the sky and soft motion blur. Which statement evaluates Photo A accurately?",
      choices: [
        "Photo B is preferable because dramatic camera tilt makes flat paintings look more energetic online.",
        "Photo A represents the artwork faithfully by eliminating glare, keystoning distortion, focus blur, and background distractions.",
        "Photo A distorts the original painting because even lighting flattens all intentional brush shadows.",
      ],
      correct: 1,
      rubric: {
        what: "photographing artwork evenly lit, squared, in sharp focus, and cleanly framed for a digital portfolio",
        notYet:
          "Submits snapshots with strong keystone tilt, harsh flash glare, fuzzy focus, clipped artwork corners, or cluttered backgrounds.",
        partly:
          "Captures the full piece cleanly in focus, though minor uneven shadows or slight angle tilt remain visible along the borders.",
        yes:
          "Documents two- or three-dimensional artwork with even diffused lighting, parallel squared geometry, crisp focus, and faithful clean framing.",
      },
    },
  },

  "aivo.art.7.plan-structure-armature": {
    materials:
      "clear acetate or tracing-paper overlays, fine dry-erase or red diagramming markers, historical composition prints, graphite pencils, and thumbnail armature templates (Triangle, L, S-Curve)",
    teach:
      "Beneath memorable paintings and photographs lies a hidden skeleton called a compositional armature—a clean geometric pathway that organizes weight and leads the viewer's eye through the frame. A triangular (or pyramidal) armature anchors stability, calm, and dignity by grounding a broad base up toward a clear apex; an L-shaped armature frames an open asymmetric vista along one vertical and one horizontal edge while letting the focal point breathe; an S-curve armature carries the gaze gracefully along a winding path from foreground into deep space. Planning your sketch on a chosen armature—and verifying it by tracing the skeleton onto a transparent overlay—turns scattered objects into a unified visual journey.",
    guided: {
      prompt:
        "You want to design a calm, monumental still life of stacked ceramics and folded linen that communicates rock-solid stability and timeless balance. Which compositional armature naturally reinforces that grounded feeling?",
      choices: [
        "A triangular (pyramidal) armature rising cleanly from a broad stable base to a single centered apex.",
        "Scattered floating dots drifting independently toward all four outer corners of the frame.",
        "A jagged vertical wall splitting the painting straight down the middle into two disconnected halves.",
      ],
      correct: 0,
      hint: "Think of which classic geometric shape physically resists tipping over and concentrates attention smoothly toward a clear peak.",
    },
    practice: {
      prompt:
        "In a countryside oil painting, a winding dirt creek enters from the lower-left corner, bends gently right around a grove of birches, and curves back leftward toward a sunlit barn in the distance. If you place tracing paper over this painting to diagram its underlying armature, what shape emerges?",
      choices: [
        "A rigid rectangular border frame.",
        "A flowing S-curve guiding the eye smoothly from foreground into depth.",
        "A flat horizontal stripe blocking movement toward the horizon.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each compositional arrangement to the underlying structural armature it uses.",
      pairs: [
        [
          "Tall lighthouse standing near the left edge anchored onto a low rocky shoreline running across the bottom",
          "L-shaped armature",
        ],
        [
          "Three seated musicians arranged wide at the base with the lead violinist's head forming the peak",
          "Triangular (pyramidal) armature",
        ],
        [
          "Curving cobblestone path sweeping back and forth up a hillside village toward a distant tower",
          "S-curve armature",
        ],
        [
          "Random unrelated props placed evenly apart like stamps on a sheet with zero visual pathway",
          "No governing armature",
        ],
      ],
    },
    check: {
      prompt:
        "Why is drawing a simple bold armature line onto a clear tracing-paper overlay after sketching your rough composition such an effective diagnostic test?",
      choices: [
        "Because acetate overlays transfer permanent ink onto watercolor paper automatically.",
        "Because tracing paper erases shading mistakes without damaging graphite edges.",
        "Because isolating the main visual spine immediately exposes whether key shapes truly align along the intended route or break the flow.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a compositional armature like the steel skeleton inside a skyscraper or the trail map winding through a national park. Viewers do not stare at bare steel beams—they admire the windows, light, and textures—yet without that clear internal spine, the building collapses into visual clutter. Pick your trail before drawing detailed objects: choose a Triangle when you want poise and grounded focus, an L when you want a strong vertical-horizontal frame opening onto airy space, or an S-curve when you want viewers to linger along a graceful meandering journey.",
    transfer: {
      setting: "when designing a book-cover illustration",
      prompt:
        "A publisher asks for a middle-grade mystery cover featuring a tall shadowed iron gate on the left margin and a low stone garden wall stretching across the bottom, leaving open twilight space on the upper right for the book's title and a glowing attic window. Which armature structures this cover cleanly?",
      choices: [
        "A centered pyramid filling the entire upper-right title zone with dark brick.",
        "Four tiny identical boxes lined across the middle leaving zero breathing room.",
        "An L-shaped armature anchoring the left gate and bottom wall while framing the open upper-right focal and title area.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student lays a tracing-paper overlay across their landscape drawing of a coastal headland and traces one fluid continuous ribbon linking a foreground driftwood log, curving tide-pool edge, and sweeping cliff path up to a distant sailboat. Which critique accurately evaluates this armature diagram?",
      choices: [
        "The overlay confirms an intentional S-curve armature that connects foreground, midground, and focal destination along one cohesive path.",
        "The overlay reveals an accidental mistake because landscapes should strictly follow symmetrical triangle rules.",
        "The student should paint thick red S-shaped lines directly over the finished watercolor so viewers notice the diagram.",
      ],
      correct: 0,
      rubric: {
        what: "planning a composition on a chosen armature and diagramming its visual spine on an overlay",
        notYet:
          "Places objects loosely across the page with no clear structural spine or draws an overlay that contradicts where the visual weight sits.",
        partly:
          "Establishes part of a triangle, L, or S-curve layout, though secondary elements pull the eye off the main armature route.",
        yes:
          "Organizes a cohesive composition around an intentional triangle, L, or S-curve armature and diagrams the underlying pathway accurately on a tracing overlay.",
      },
    },
  },

  "aivo.art.7.reflect-on-meaning": {
    materials:
      "in-progress artwork on easel or desk, midway meaning-check journal prompt sheet, audio-recording tablet option, AAC reflection sentence stems, and artist-intent sticky flags",
    teach:
      "Halfway through a complex artwork, it is easy to become completely absorbed in technical surface fixes—smoothing a brush line, sharpening a pencil tip, straightening a margin—while forgetting to ask the deeper studio question: 'What is this piece actually coming to mean?' A midway meaning reflection pauses production long enough to step back and inspect what emotional tone, story, or question your visual choices are sending out right now. Recording your reflection in writing, voice memo, or AAC symbols reveals whether your evolving materials still align with your central idea—or whether a surprising new meaning deserves to take the lead before final finishing.",
    guided: {
      prompt:
        "Midway through assembling a mixed-media collage about neighborhood change, Keiko pauses to write a reflection. Which journal entry truly examines meaning rather than only surface appearance?",
      choices: [
        "I glued seventeen blue paper squares neatly on the left side and plan to use sharper scissors along the right border tomorrow.",
        "Right now the crisp new glass skyscrapers crowd out the faded brick corner store, which makes the collage feel less like celebration and more like a quiet warning about losing community memory.",
        "My acrylic paint dried slightly darker than expected on the upper corner, so I will mix two more drops of white paint next period.",
      ],
      correct: 1,
      hint: "Separate technical tool updates from an honest reading of the story, message, or emotional tension emerging in the piece.",
    },
    practice: {
      prompt:
        "Why is reflecting on an artwork's emerging meaning midway through studio work more powerful than waiting until the final piece is framed and hung on the wall?",
      choices: [
        "Because waiting until the end violates school grading calendars for middle-school studios.",
        "Because midway reflections replace the need to complete technical craftsmanship during final studio sessions.",
        "Because discovering a gap or unexpected shift in meaning midway still leaves room to steer color, framing, or symbolism intentionally before finishing.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each midway studio reflection excerpt to whether it focuses on emerging meaning or strictly on surface craft logistics.",
      pairs: [
        [
          "Leaving the empty chair oversized makes the room feel haunted by someone's absence rather than cozy.",
          "Reflection on emerging meaning",
        ],
        [
          "Pairing soft torn family letters with cold steel wire speaks to resilience holding tender memories together.",
          "Reflection on emerging meaning",
        ],
        [
          "I need a finer number-2 round brush tomorrow so the stripes stay straighter.",
          "Surface craft logistics only",
        ],
        [
          "I finished shading sixty percent of the page and put my pencils back in the tin.",
          "Surface craft logistics only",
        ],
      ],
    },
    check: {
      prompt:
        "Midway through painting a portrait of her grandmother's hands shelling peas, Sofia records a short audio memo: 'I started wanting to show neat botanical details, yet cropping tightly on her scarred knuckles and bright green pods has turned this into a tribute to quiet daily care—so I am softening the background clutter to keep viewers focused on her hands.' What makes Sofia's reflection exemplary?",
      choices: [
        "She reads what the emerging piece actually communicates and translates that conceptual insight into a purposeful studio adjustment.",
        "She ignores her original botanical interest entirely because good artists always abandon their opening plans.",
        "She uses an audio recording instead of paper, which automatically reveals deeper meaning than written notes.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a midway meaning pause like checking your compass halfway up a mountain trail instead of staring nonstop at your shoelaces. Staring at your shoelaces (checking smooth blending, clean cutting, neat outlines) keeps you from tripping, yet only lifting your head lets you verify where the journey is actually heading. Step six feet back from your in-progress piece and ask: 'If a stranger walked in right now knowing nothing about me, what emotion or idea would these shapes, colors, and contrasts whisper to them?' Write, speak, or tap your honest answer—then decide how the second half of making should deepen it.",
    transfer: {
      setting: "during an independent sculpture studio check-in",
      prompt:
        "Halfway through constructing a recycled cardboard bird mobile meant to express freedom, a peer notices the thick dark twine cords look more like tight prison bars trapping the birds. What productive midway action follows that conceptual insight?",
      choices: [
        "Ignore the tangled impression and spray extra glitter across the heavy twine.",
        "Record how the dark cords unintentionally shifted the message toward confinement, then switch to fine clear fishing line or embrace the tension deliberately.",
        "Throw the cardboard birds into the recycling bin immediately without documenting why the visual message clashed.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two seventh-grade midway reflections on an unfinished watercolor of an abandoned greenhouse. Reflection 1 writes: 'I finished painting the roof glass and will add green leaves next Tuesday.' Reflection 2 records: 'Seeing wild vines burst through broken panes shifted my piece from sadness about decay toward quiet hope about nature reclaiming space—so I will brighten the sunlit leaf tips while keeping the rusted frame muted.' Which analysis distinguishes Reflection 2?",
      choices: [
        "Reflection 1 is clearer because concise schedules keep studio work moving steadily without overthinking.",
        "Both reflections show equal conceptual depth because each mentions vines and glass panes.",
        "Reflection 2 interprets the evolving central idea beneath the visual details and uses that meaning to guide the next artistic choices.",
      ],
      correct: 2,
      rubric: {
        what: "reflecting midway through studio production on an artwork's emerging meaning and intent",
        notYet:
          "Describes only task progress or neatness ('I painted the sky blue') without examining what the work communicates.",
        partly:
          "Names a general topic or mood word midway, though does not connect specific emerging visual choices to the central idea or next steps.",
        yes:
          "Pauses midway in writing, audio, or AAC format to analyze what emerging visual choices communicate and decides how remaining studio steps will deepen that meaning.",
      },
    },
  },

  "aivo.art.7.score-against-criteria": {
    materials:
      "class co-created three-level studio rubric (perspective accuracy, value contrast, clean edge craft), evidence-citation critique sheet, anonymous sample artworks, and highlight sticky tabs",
    stimulus:
      "Agreed Class Rubric — Still-Life Charcoal Study. Criterion 1 (Value Range): Developing = fewer than 5 steps; Proficient = 5–6 readable steps; Advanced = 7+ distinct steps with bare white saved solely for highlights. Criterion 2 (Spatial Depth): Developing = flat floating shapes; Proficient = clear overlap and ground shadows; Advanced = consistent overlap, scale, ground shadows, and receding contrast fade. Criterion 3 (Craft & Edges): Developing = unplanned smudges obscuring contours; Proficient = mostly clean margins and controlled edges; Advanced = crisp intentional hard/soft edges with spotless borders.",
    teach:
      "Fair, trustworthy critique does not invent secret rules after the art is already on the wall; it evaluates every work transparently against criteria agreed on in advance, pairing every rubric rating with concrete observable evidence. Saying 'Proficient on Value Range because it looks pretty good' gives the artist nothing actionable. Saying 'Proficient on Value Range because five clear tones appear from mid-light cup to deep cast shadow, though pure white still covers half the background cloth' shows exactly where the work stands and why—making evaluation objective, respectful, and immediately useful for revision.",
    guided: {
      prompt:
        "Using the Agreed Class Rubric above, you inspect a charcoal still life showing seven distinct tonal steps with pure white saved only for a sharp glint on a wineglass, consistent overlap and receding table shadows, and one large accidental thumbprint smearing across the clean white outer border. Which rubric evaluation cites accurate evidence?",
      choices: [
        "Developing across all three criteria because one visible thumbprint compromises overall value contrast, overlap cues, and neatness together.",
        "Advanced on every single criterion because achieving seven clear value steps automatically outweighs a minor border smudge in final scoring.",
        "Advanced on Value Range and Spatial Depth from the seven steps and receding cues; Developing/Proficient on Craft due to the border thumbprint.",
      ],
      correct: 2,
      hint: "Score each agreed criterion independently using only the visual evidence that applies directly to that specific row.",
    },
    practice: {
      prompt:
        "During a peer critique using the Agreed Class Rubric, a classmate writes 'Developing on Spatial Depth because I do not really like glass bottles as still-life subjects.' Why does this judgment break criterion-referenced critique?",
      choices: [
        "It substitutes personal subject preference instead of citing observable depth evidence defined in Criterion 2.",
        "It places the critique in writing instead of announcing the rating aloud to the whole class.",
        "It omits a comment about what brand of charcoal pencil the artist bought.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each critique statement to the agreed rubric criterion it provides direct visual evidence for.",
      pairs: [
        [
          "Bare paper white appears only as two tiny glints on the ceramic spout while the base crevice reaches Step 7 dark.",
          "Criterion 1: Value Range",
        ],
        [
          "The foreground pear cleanly overlaps the distant pitcher and the back tabletop edge softens into lighter haze.",
          "Criterion 2: Spatial Depth",
        ],
        [
          "Intentional crisp edges separate the sunlit rim while borders stay free of stray charcoal smears.",
          "Criterion 3: Craft & Edges",
        ],
        [
          "This piece reminds me of my aunt's kitchen last summer.",
          "Personal association outside rubric criteria",
        ],
      ],
    },
    check: {
      prompt:
        "Why do middle-school art studios establish and share rubric criteria before studio making begins rather than unveiling them only on critique day?",
      choices: [
        "So every student copies the exact same picture instead of exploring personal imagery.",
        "So makers and reviewers share clear, objective targets from day one and can diagnose revisions fairly using matching evidence.",
        "So teachers never have to discuss individual artwork strengths during one-on-one studio check-ins.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a shared art rubric like the official checklist at an architectural inspection. An inspector does not score electrical wiring lower just because they dislike blue front doors—they inspect each criterion row separately, point straight to physical proof ('grounded outlet installed cleanly,' 'door frame slightly out of level'), and keep every judgment transparent. In studio critique, anchor every score to two things: the exact agreed criterion row and the exact visible spot on the artwork that proves your rating.",
    transfer: {
      setting: "when peer-reviewing school yearbook covers",
      prompt:
        "The yearbook committee agrees in advance on three cover criteria: (1) readable school name from six feet away, (2) balanced negative space, and (3) clean bleed-ready margins. When reviewing Draft 3—which features striking artwork yet places thin pale text right on the trim edge—what is the fairest criterion-based critique?",
      choices: [
        "Praise the balanced negative space with visual proof while rating readability and margin safety lower because the pale title sits directly on the cut edge.",
        "Reject the whole design immediately without naming which criteria succeeded or which fell short.",
        "Rate all three criteria Advanced so the designer feels encouraged not to make any edits before printing.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Review two peer evaluations of a student's charcoal bowl drawing scored against the Agreed Class Rubric. Critique X writes: 'Value Range: Proficient—shows five clean steps from soft light rim to dark shadow, though the white tablecloth stays untouched Step 1. Spatial Depth: Proficient—clear overlap and cast shadow anchor the bowl on the table.' Critique Y writes: 'Great shading overall! Solid A-minus effort!' Why does Critique X demonstrate criterion-based evaluation?",
      choices: [
        "Critique Y is more helpful because giving a quick letter grade respects the artist's confidence.",
        "Critique X maps each distinct criterion to specific observable features in the drawing, clarifying both strengths and next steps.",
        "Critique X uses harsher language to make sure the artist redraws the bowl completely.",
      ],
      correct: 1,
      rubric: {
        what: "critiquing an artwork against agreed criteria while citing concrete visual evidence for every judgment",
        notYet:
          "Offers general praise, personal taste, or unsupported ratings without referencing the agreed rubric rows or specific visual proof.",
        partly:
          "Uses the rubric level names, though cites vague evidence or lets one criterion spill over and bias unrelated rows.",
        yes:
          "Evaluates each agreed rubric criterion independently and supports every judgment with concrete, verifiable visual evidence from the artwork.",
      },
    },
  },

  "aivo.art.7.set-own-constraints": {
    materials:
      "self-contract project brief sheet, studio material swatch cards, dimension/format ruler, limited-palette card, and constraint reflection log",
    teach:
      "Unlimited freedom—'make anything you want at any size in any medium'—often triggers creative paralysis or scattered, unfocused work. Experienced artists deliberately set personal constraints before beginning, such as limiting dimensions to a 6x6-inch square, restricting color to indigo and burnt sienna, or building an entire sculpture strictly from corrugated cardboard and paper fasteners without glue. Rather than boxing creativity in, clear self-chosen boundaries eliminate endless trivial decisions and push you to invent clever, unified solutions within your rules.",
    guided: {
      prompt:
        "For an open-ended seventh-grade studio inquiry on 'Shelter,' Maya feels overwhelmed staring at twenty shelves of supplies. Which personal constraint brief best gives her project purposeful focus without dictating one rigid copy-cat outcome?",
      choices: [
        "Commit to three clear boundaries: 9x12-inch toned gray paper, black-and-white charcoal only, and every scene framed looking outward from inside a shelter.",
        "Write down 'I will use whatever supplies look fun each day and keep switching topics if I get bored.'",
        "Trace an exact published photograph of a wooden cabin without changing its framing or lighting.",
      ],
      correct: 0,
      hint: "Strong artistic constraints narrow format, materials, or viewpoint so deeper inventive choices flourish inside those walls.",
    },
    practice: {
      prompt:
        "Halfway through completing a painting under his own self-chosen constraint of 'only geometric straight edges—zero curved lines,' Malik feels tempted to add freehand curly clouds because straight-edged clouds take extra problem-solving. Why is honoring his constraint—or formally revising it with justification—so instructive?",
      choices: [
        "Breaking a self-chosen rule mid-project damages bristles and interferes with how flat acrylic layers bond to paper.",
        "Working through the friction of a chosen limit sparks inventive visual solutions—like layered angular sky planes—otherwise missed.",
        "Straight geometric lines are universally stronger and more expressive than curved shapes across every landscape tradition.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each self-imposed studio constraint to the creative category it defines.",
      pairs: [
        [
          "Complete all four studies strictly inside 5x5-inch square formats",
          "Scale and format constraint",
        ],
        [
          "Paint exclusively with ultramarine blue, yellow ochre, and white",
          "Palette constraint",
        ],
        [
          "Construct a freestanding vessel using solely folded scrap paper—zero glue or tape",
          "Material and joinery constraint",
        ],
        [
          "Draw all five portraits exclusively from a dramatic worm's-eye view below chin level",
          "Compositional viewpoint constraint",
        ],
      ],
    },
    check: {
      prompt:
        "Which studio reflection best demonstrates authentic understanding of how personal constraints support artistic growth?",
      choices: [
        "Constraints exist primarily for early beginners who have not yet learned to organize a full paint tray cleanly.",
        "Once a personal limit makes a visual problem tricky, dropping all rules immediately yields stronger finished artwork.",
        "Limiting my collage to transit maps and red thread pushed me to build bold contrast through layering instead of bright markers.",
      ],
      correct: 2,
    },
    reteach:
      "Think of creative constraints like the lines painted on a basketball court or the 14-line structure of a sonnet. The boundary lines do not ruin the game—they create the game, giving every move meaning and sparking inventive plays right up against the edge. Before starting an open studio project, write a crisp three-rule contract for yourself covering format, medium/palette, or viewpoint, then stick faithfully inside those guardrails and notice how sharply your problem-solving awakens.",
    transfer: {
      setting: "for a 30-day personal sketchbook series",
      prompt:
        "You decide to launch an independent autumn sketchbook series documenting neighborhood trees. Which self-set constraint makes the series cohesive and achievable while stretching your visual thinking?",
      choices: [
        "Plan to paint giant oil murals of a different continent's forest every afternoon with unlimited supplies.",
        "Draw totally random objects whenever you remember, changing mediums and page layouts constantly.",
        "Commit to 4x6-inch fountain-pen-and-one-wash studies limited to close-up bark and branch intersections using only sepia ink and muted green.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two students' open-studio project proposals and finished pieces. Student A wrote a self-contract: 'Format: 8x10 vertical; Materials: torn brown grocery bags, white chalk, black ink; Subject: school staircase light,' and resolved the entire piece powerfully within those exact rules. Student B wrote 'No limits—anything goes' and glued unrelated glitter, clay, marker doodles, and magazine cutouts onto a drooping poster board. Why does Student A better demonstrate working within chosen boundaries?",
      choices: [
        "Student A designed intentional constraints upfront and solved visual light and texture problems inventively inside those limits.",
        "Student A saved money on classroom art supplies, which is the primary reason artists choose constraints.",
        "Student B showed broader creativity because unlimited materials always produce stronger artistic voices.",
      ],
      correct: 0,
      rubric: {
        what: "establishing purposeful personal studio constraints and resolving an artwork coherently within them",
        notYet:
          "Begins without stated boundaries or abandons chosen limits midway whenever a technical challenge appears.",
        partly:
          "States clear constraints beforehand and follows most of them, though slips outside one boundary or leaves the connection between limits and visual results unexamined.",
        yes:
          "Establishes purposeful personal constraints (size, palette, medium, or viewpoint), completes the work faithfully within them, and explains how those boundaries sharpened decisions.",
      },
    },
  },

  "aivo.art.7.trace-influence-chain": {
    materials:
      "three-step visual lineage cards (older source tradition -> transitional bridge -> contemporary or later artwork), comparative detail callout strips, world art map, and arrow-connector notes",
    stimulus:
      "Visual Lineage Case — Step 1: 19th-Century Japanese Ukiyo-e woodblock prints (e.g., Hiroshige's 'Plum Estate, Kameido', 1857) featuring daring foreground tree cropping, flattened color planes, and crisp dark contours. Step 2: Late 1880s Post-Impressionist canvases in France (e.g., Vincent van Gogh's 'Flowering Plum Orchard', 1887), explicitly copying Hiroshige's cropped branches and bold outlined planes in oil paint. Step 3: Contemporary graphic-novel environmental panels using asymmetrical foreground silhouettes framing flat-colored misty cityscapes.",
    teach:
      "Artistic ideas rarely appear out of thin air; they travel across centuries, trade routes, exhibitions, and studios in traceable influence chains. Mapping an influence chain step by step means moving beyond vague claims like 'both artworks show trees' to pinpointing exact visual mechanics—such as asymmetric edge cropping, stylized sculptural geometry, narrative mural rhythm, or color-plane flattening—and showing both what the newer artist borrowed and how they transformed it with new materials or cultural purpose.",
    guided: {
      prompt:
        "Using the Visual Lineage Case above, which step-by-step analysis most accurately traces how Hiroshige's woodblock design travels into Van Gogh's oil painting and modern graphic panels?",
      choices: [
        "Both Van Gogh and contemporary illustrators painted outdoors in Tokyo during spring plum-blossom festivals to capture matching skies.",
        "Hiroshige's cropped branches and flat color planes were studied by Van Gogh in oil and later adapted into crisp graphic-novel framing.",
        "Woodblock printmaking vanished completely after 1857, forcing later European and modern comic artists to invent asymmetrical crops separately.",
      ],
      correct: 1,
      hint: "Track the specific compositional mechanisms—cropping, flattened color planes, bold contours—step by step from source to transformation.",
    },
    practice: {
      prompt:
        "In the 1930s, Mexican muralists like Diego Rivera and José Clemente Orozco painted monumental narrative frescoes celebrating workers and civic history on public walls. Later, 1960s and 1970s Chicano neighborhood muralists in Chicago and Los Angeles painted bold outdoor community walls honoring local heritage. What evidence proves a genuine influence chain rather than mere coincidence?",
      choices: [
        "Both groups mixed commercial wall paints inside metal buckets using wide bristle brushes and tall wooden ladders.",
        "Both groups restricted their exterior neighborhood walls exclusively to monochrome black-and-white charcoal sketches.",
        "Shared public-wall scale, heroic stylized community figures, historical narrative structure, and documented mentorship connect both eras.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each older artistic source to the specific visual feature traced into a documented later tradition.",
      pairs: [
        [
          "19th-century Japanese Ukiyo-e prints arriving in Europe",
          "Asymmetrical foreground cropping and bold outlined flat color zones in Post-Impressionism",
        ],
        [
          "Traditional West and Central African carved masks with geometric planar facets",
          "Simplified angular facial planes and expressive distortion in early 20th-century Modernism",
        ],
        [
          "Mexican public narrative frescoes of the 1920s–1930s",
          "Monumental exterior community murals celebrating cultural identity and social justice",
        ],
        [
          "Mid-century Swiss grid-based typographic posters",
          "Clean asymmetrical column grids and bold sans-serif hierarchy in modern digital interfaces",
        ],
      ],
    },
    check: {
      prompt:
        "A student traces an influence chain from classical Greek marble drapery to a contemporary ceramic vessel draped in folded porcelain ribbons. Alongside naming what carried forward (flowing rhythmic folds catching light and shadow), what second analytical half makes the chain truly complete?",
      choices: [
        "Explaining how the newer artist transformed the idea—shifting from monumental carved stone figures into delicate translucent hollow porcelain.",
        "Proving that the contemporary ceramicist copied a Greek statue down to the exact millimeter.",
        "Listing ten unrelated museums located in Athens without examining the ceramic piece.",
      ],
      correct: 0,
    },
    reteach:
      "Think of tracing an influence chain like tracking a melody sample across three eras of music: first you spot the recognizable hook (the specific visual device—like cropped branches, geometric mask planes, or bold poster grids), then you check the bridge showing how the later artist encountered it, and finally you note how the newer maker remixed it into fresh materials and new meaning. Listing 'old work -> shared visual DNA -> documented bridge -> fresh transformation' turns art history into a living conversation across time.",
    transfer: {
      setting: "for a museum wall-label exhibition map",
      prompt:
        "You curate a three-panel display connecting traditional Gee's Bend improvisational cotton quilts (mid-20th century) to a contemporary mixed-media painter building bold asymmetric color blocks from salvaged denim and canvas. Which connector card maps the lineage clearly?",
      choices: [
        "Card text: Both artists used deep blue fabrics and lived in North America, showing a shared taste for bright cotton.",
        "Card text: The painter echoes the quilts' improvised stripes and salvaged denim while shifting them onto glazed gallery panels.",
        "Card text: Contemporary studio painters avoid studying historic quilts so their canvas compositions remain fully independent.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Examine two students' lineage diagrams linking 19th-century Ukiyo-e prints to a modern animated film background. Diagram A draws two arrows showing: (1) crisp foreground foliage cropping + flat layered color planes in woodblock prints -> (2) European poster and Post-Impressionist adoption -> (3) digital animation staging moody depth through silhouetted foreground branches and flat color gradients. Diagram B connects the two images simply because 'both include dark tree leaves.' Why does Diagram A demonstrate tracing an influence chain?",
      choices: [
        "Diagram B is better because spotting shared nature subjects proves artistic inspiration automatically.",
        "Diagram A assumes modern digital animators still carve every film frame from cherry-wood blocks.",
        "Diagram A maps concrete visual techniques step by step across historical bridges and notes how the newer medium transforms them.",
      ],
      correct: 2,
      rubric: {
        what: "tracing step by step how visual ideas from an older work or tradition appear and transform in newer artwork",
        notYet:
          "Links two works solely by vague subject overlap without identifying specific visual techniques or transitional steps.",
        partly:
          "Identifies one shared visual feature between an older source and a newer piece, though omits intermediate links or how the newer artist transformed the idea.",
        yes:
          "Maps a clear step-by-step lineage citing concrete visual mechanics carried forward, documented bridges, and intentional transformations in the newer work.",
      },
    },
  },

  "aivo.art.7.vary-rhythm-types": {
    materials:
      "cut-paper geometric strips, relief stamps, ink pens, three-rhythm layout guide (Regular, Alternating, Progressive), and sketchbook thumbnails",
    teach:
      "Visual rhythm creates a palpable sensation of movement across a still image by controlling how repeated shapes, lines, or colors return across space—much like tempo and beat in music. Artists intentionally choose among three distinct rhythm types to match their mood: regular rhythm repeats nearly identical elements at uniform intervals for steady, architectural order; alternating rhythm switches back and forth between two contrasting motifs (such as wide dark bars and narrow bright triangles) for lively pulse; progressive rhythm steadily transforms an element step by step—growing larger, turning steeper, shifting color, or tightening spacing—to build accelerating visual momentum.",
    guided: {
      prompt:
        "A printmaker designs an abstract composition of flying paper cranes where each successive crane across the diagonal grows slightly larger, tilts steeper upward, and brightens from cool slate blue to vivid orange. Which type of visual rhythm drives this accelerating sense of flight?",
      choices: [
        "Regular rhythm, because every crane stays anchored inside the same rectangular paper border.",
        "Alternating rhythm, because blue and orange sit across from one another on the color wheel.",
        "Progressive rhythm, because the repeated motif changes steadily step by step in scale, angle, and color.",
      ],
      correct: 2,
      hint: "Notice that the repeating bird shape does not repeat identically or flip back and forth A-B-A-B—it evolves continuously in one direction.",
    },
    practice: {
      prompt:
        "Looking along a classical stone aqueduct, identical semicircular arches repeat at exact, unwavering widths from left edge to right edge across the valley. What mood and rhythm category does this steady visual beat create?",
      choices: [
        "Regular rhythm, evoking measured stability, order, and calm structural march.",
        "Progressive rhythm, suggesting erratic collapse and chaotic swirling motion.",
        "Alternating rhythm, swinging unpredictably between five unrelated architectural shapes.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each repeating visual design to the rhythm type it demonstrates.",
      pairs: [
        [
          "Identical evenly spaced white fence pickets running across a flat meadow",
          "Regular rhythm",
        ],
        [
          "Ceramic tile border cycling Tall Cobalt Diamond -> Small Gold Circle -> Tall Cobalt Diamond -> Small Gold Circle",
          "Alternating rhythm",
        ],
        [
          "Concentric ripples expanding wider and paler outward from a dropped pebble",
          "Progressive rhythm",
        ],
        [
          "Row of stamped leaves stepping smoothly from tiny crisp buds on the left to broad fanned silhouettes on the right",
          "Progressive rhythm",
        ],
      ],
    },
    check: {
      prompt:
        "You want to design a cut-paper concert poster for a jazz percussion night that feels syncopated, lively, and back-and-forth without flying off one edge of the frame. Which rhythmic arrangement fits best?",
      choices: [
        "One single centered square with zero repeated forms anywhere around it.",
        "Alternating rhythm pairing bold slanted black drum-bars with nimble ochre triangles in a recurring A-B-A-B beat.",
        "Identical pale gray dots placed in a monotonous uniform spreadsheet grid.",
      ],
      correct: 1,
    },
    reteach:
      "Hear visual rhythm with your eyes the way you clap along to music. Regular rhythm is a metronome: tick-tick-tick-tick—identical shapes marching at equal spacing. Alternating rhythm is a dance beat: clap-snap-clap-snap—two contrasting motifs trading places in steady dialogue. Progressive rhythm is a rising crescendo: soft-medium-louder-loudest—the same shape steadily growing, rotating, crowding closer, or shifting hue across the canvas. Choosing the right beat turns static repeated marks into directed visual energy.",
    transfer: {
      setting: "when designing a hallway textile banner",
      prompt:
        "The school's main stairwell climbs three flights upward, and your art team designs a vertical fabric banner hanging beside the steps to echo the upward climb. Which visual rhythm naturally pulls viewers' eyes upward along the stairwell?",
      choices: [
        "Progressive rhythm stacking narrow dark chevron bands at the bottom that steadily widen, brighten, and open upward toward the top skylight.",
        "Regular horizontal bars in identical gray tones stacked evenly so the eye stops dead at eye level.",
        "Random unconnected fabric patches glued with no repeating interval or directional path.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare three student relief-stamp strips created for the visual-rhythm unit: Strip 1 stamps the same square at exact one-inch gaps; Strip 2 cycles tall dark pillar -> low pale arch -> tall dark pillar -> low pale arch; Strip 3 steps a spinning fan from tight cramped dark wedges on the left to wide airy light wedges on the right. Which identification matches all three strips accurately?",
      choices: [
        "Strip 1 = progressive, Strip 2 = regular, Strip 3 = alternating.",
        "Strip 1 = regular, Strip 2 = alternating, Strip 3 = progressive.",
        "All three strips illustrate regular rhythm because each one reuses hand-carved stamps.",
      ],
      correct: 1,
      rubric: {
        what: "designing and distinguishing regular, alternating, and progressive visual rhythms to create movement",
        notYet:
          "Repeats marks inconsistently or places shapes randomly without establishing a readable rhythmic beat or directional movement.",
        partly:
          "Creates a readable repeating pattern, though blurs boundaries between alternating and progressive variation or loses directional flow.",
        yes:
          "Designs or classifies regular, alternating, and progressive visual rhythms intentionally so repeated elements generate purposeful visual movement.",
      },
    },
  },

  // =========================================================================
  // GRADE 8 (17 skills)
  // =========================================================================

  "aivo.art.8.abstract-with-elements": {
    materials:
      "compressed charcoal, black India ink, bamboo nibs, flat washes, gray cut-paper tonal swatches, and 12x16 heavy drawing paper",
    teach:
      "Nonrepresentational abstraction removes every recognizable object—no faces, clouds, hearts, or lightning bolts—so pure visual elements carry the entire emotional charge. Using strictly line, shape, and value, artists evoke unmistakable moods: jagged, colliding diagonal lines, sharp crowded triangles, and stark black-against-white value jumps communicate agitation or urgency; sweeping horizontal curves, buoyant rounded silhouettes, and gentle close-keyed light-gray transitions convey quiet serenity or relief. Because no familiar symbol tells the viewer what to feel, every edge weight, spacing interval, and tonal contrast must work cohesively toward one clear emotional direction.",
    guided: {
      prompt:
        "An eighth grader sets out to build a nonrepresentational charcoal-and-ink composition expressing 'Sudden Anxiety' using only line, shape, and value. Which formal combination communicates that emotion without smuggling in recognizable pictures?",
      choices: [
        "A detailed graphite cartoon of a worried student staring at a ticking wall clock surrounded by storm clouds.",
        "Smooth horizontal pale-gray bands floating symmetrically with generous open cream borders.",
        "Splintered, sharply angled dark wedges crowding inward along jagged intersecting lines against stark blinding-white slivers.",
      ],
      correct: 2,
      hint: "Exclude any recognizable literal objects and look for angular tension, crowded diagonals, and jarring light-dark value shocks.",
    },
    practice: {
      prompt:
        "You inspect a classmate's nonrepresentational value study intended to evoke 'Deep Calm.' The page displays wide, softly graded light-to-mid-gray curved bands drifting smoothly horizontally with feathered edges and zero harsh black corners. Why does this visual grammar align cleanly with the intended emotion?",
      choices: [
        "Gentle horizontal flow, rounded organic forms, and soft low-contrast value transitions naturally slow visual scanning and quiet physical tension.",
        "Omitting dark ink proves the artist followed middle-school shading rules against pressing firmly on charcoal.",
        "Viewers automatically associate every curved gray line with calm ocean horizons even when no water appears.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each nonrepresentational combination of line, shape, and value to the emotion it most effectively conveys.",
      pairs: [
        [
          "Heavy looming dark rectangles stacked densely near the top pressing down on a cramped pale slit below",
          "Oppressive dread or claustrophobia",
        ],
        [
          "Buoyant curved upward arcs expanding from tight mid-grays into airy luminous whites",
          "Lifting relief or joyful release",
        ],
        [
          "Fractured razor-sharp spikes crashing off-balance across stark jet-black and blinding-white contrasts",
          "Sharp agitation or sudden shock",
        ],
        [
          "Even, gently breathing horizontal bands separated by soft muted gray transitions",
          "Quiet stillness or calm contemplation",
        ],
      ],
    },
    check: {
      prompt:
        "Midway through an abstract study meant to communicate 'Quiet Grief,' a student draws tiny realistic teardrops falling across a shaded broken heart in the center. What conceptual feedback gets the piece back onto the nonrepresentational target?",
      choices: [
        "Color the teardrops bright cyan so the emotion becomes unmistakable from across the studio.",
        "Remove literal teardrop and heart icons and instead translate heaviness into drooping downward lines, muted deep mid-dark values, and quiet weighted shapes.",
        "Leave the broken heart intact and add written poetry underneath to explain the grief verbally.",
      ],
      correct: 1,
    },
    reteach:
      "Think of nonrepresentational visual art like instrumental music with no lyrics: a cello playing slow, sustained low notes conveys solemn sorrow without ever singing the word 'sad,' while screeching staccato violins signal sudden suspense. Line is your melody's contour (jagged vs. flowing, vertical vs. horizontal), shape is your rhythm and weight (spiky wedges vs. cushioned ovals, cramped vs. spacious), and value is your dynamic volume (whispered close grays vs. thunderous black-and-white collisions). Keep every pictured object out of the frame so those pure formal levers do all the expressive work.",
    transfer: {
      setting: "for a literary magazine chapter divider",
      prompt:
        "The school literary journal needs a nonrepresentational black-and-white graphic header to open its suspense section without giving away any specific story plot. Which formal plan sets a tense mood strictly through line, shape, and value?",
      choices: [
        "Sketch a spooky haunted house with bats flying across a glowing full moon.",
        "Print a neat symmetrical checkerboard of equal mid-gray tiles across the top margin.",
        "Compose leaning dark vertical slabs narrowing around an off-center jagged fissure of bright white light.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Evaluate two students' nonrepresentational ink-and-wash studies aimed at 'Joyful Momentum.' Piece A deploys leaping diagonal ribbons that thicken and curl upward in crisp rhythmic curves, moving from rich charcoal anchors into sparkling high-key whites with zero recognizable objects. Piece B sketches smiling stick figures jumping over stars. Why does Piece A demonstrate the Grade 8 target?",
      choices: [
        "Piece A translates buoyant energy strictly through ascending line direction, dynamic curving shapes, and lively value contrast without literal symbols.",
        "Piece B communicates happiness more clearly because recognizable faces always outperform abstract design.",
        "Piece A avoids black ink completely so the white paper supplies the entire emotional effect.",
      ],
      correct: 0,
      rubric: {
        what: "creating a nonrepresentational composition communicating one emotion solely via line, shape, and value",
        notYet:
          "Relies on recognizable literal symbols (faces, hearts, weather icons) or mixes contradictory line and value energies with no unified emotion.",
        partly:
          "Stays nonrepresentational using line, shape, and value, though one visual element works against the target mood.",
        yes:
          "Builds a cohesive nonrepresentational piece where line quality, shape character, and value key work together seamlessly to communicate one clear emotion.",
      },
    },
  },

  "aivo.art.8.annotate-elements-mood": {
    materials:
      "finished studio work or high-resolution study print, tracing-paper callout overlay, numbered leader-line tags, three-element annotation chart (Line, Value, Texture), and fine pigment pens",
    teach:
      "Creating an evocative artwork is half the craft; articulating how separate formal choices lock together to produce that feeling turns intuition into repeatable artistic command. Effective visual annotation pairs direct physical callouts on an overlay or margin diagram with precise cause-and-effect explanations covering line, value, and texture simultaneously. Rather than listing elements mechanically ('I used dark value and rough texture'), strong annotations link every choice to viewer impact: 'Cracked dry-brush texture across the slumped charcoal contour slows the eye and evokes weathered exhaustion, while deep low-key shadows isolate the solitary beam of light.'",
    guided: {
      prompt:
        "A student finishes a moody charcoal-and-ink drawing of an abandoned wooden pier in fog and attaches three numbered callout annotations. Which annotation note best links line, value, and texture directly to the intended lonely atmosphere?",
      choices: [
        "Callout 1 (Line): Sagging horizontal plank lines pull the gaze slowly toward empty water; Callout 2 (Value): Low-key misty mid-grays swallow crisp far edges; Callout 3 (Texture): Splintered dry-brush grain emphasizes decay and time passing.",
        "Callout 1 (Line): I used an HB pencil for straight edges; Callout 2 (Value): I shaded the water gray; Callout 3 (Texture): Paper feels bumpy underneath the ink.",
        "Callout 1 (Line): Piers are usually built of timber; Callout 2 (Value): Fog happens in early morning; Callout 3 (Texture): I enjoyed drawing splinters the most.",
      ],
      correct: 0,
      hint: "Look for callouts that tie each named visual element—line, value, and texture—directly to the specific emotional response it creates.",
    },
    practice: {
      prompt:
        "Inspecting a peer's annotated mixed-media portrait intended to feel 'Electrifying and Restless,' you notice sharp angular ink lines and stark black-white value flashes, yet the background is filled with velvety, softly blended cotton-ball clouds. What constructive insight should surface during annotation?",
      choices: [
        "Erase the annotation overlay completely so viewers overlook any tonal clash between the foreground portrait and the sky.",
        "Note that velvety clouds soften the angular line and stark value energy, and either coarsen the sky texture or explain the contrast.",
        "Replace all angular contours with soft pastel smudges because restless moods feel tiring across large gallery walls.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each studio annotation note to the formal element it ties to expressive mood.",
      pairs: [
        [
          "Tightly wound, overlapping scratchy contours compress the figure to heighten nervous claustrophobia",
          "Line supporting mood",
        ],
        [
          "Restricting ninety percent of the room to deep charcoal shadows makes the solitary bright doorway feel fragile and tense",
          "Value supporting mood",
        ],
        [
          "Coarse sand-mixed gesso pitted across the concrete wall makes the shelter feel unforgiving and stark",
          "Texture supporting mood",
        ],
        [
          "Using an expensive German eraser kept my desk tidy during third period",
          "Tool comment unrelated to mood",
        ],
      ],
    },
    check: {
      prompt:
        "Why does placing numbered callout arrows onto a clear tracing overlay over your own finished artwork sharpen mood annotation better than writing a vague paragraph from memory?",
      choices: [
        "Overlays hide uneven brushwork so reviewers focus strictly on neat handwriting.",
        "Numbered tags replace the need to name specific art vocabulary like line, value, or texture.",
        "Anchoring every explanation to exact spots on the piece forces concrete evidence showing how specific line, value, and texture zones collaborate.",
      ],
      correct: 2,
    },
    reteach:
      "Think of annotating an artwork's mood like being a film director recording a behind-the-scenes commentary track. Instead of saying 'This scene feels suspenseful,' you pause the frame and point straight to three synchronized mechanisms: 'Notice the steep diagonal shadows (line), the sudden drop into pitch dark (value), and the gritty concrete wall scraping behind the character (texture)—all three conspire to tighten the viewer's chest.' Linking Element + Exact Location + Mood Effect makes your creative reasoning crystal clear.",
    transfer: {
      setting: "for a museum teen-curator wall diagram",
      prompt:
        "A local museum invites eighth graders to write interactive callout cards beside a stormy seascape woodcut to help younger visitors decode its dramatic tension. Which three-part callout set models strong expressive annotation?",
      choices: [
        "List the woodcut's frame dimensions, the carved cherry-wood plank origin, and the gallery wall lighting wattage.",
        "Link whipping diagonal wave grooves (line), stark black-white spray (value), and splintered hull gouges (texture) to danger.",
        "Ask visiting students strictly whether they prefer ocean vacations, mountain camping trips, or quiet indoor museums.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two students' annotated charcoal-and-collage studies titled 'After the Storm' (intended mood: fragile quiet). Student A's overlay connects horizontal sweeping lines across calm water, pale high-key value washes opening above receding clouds, and delicate translucent torn tissue layers to the feeling of gentle exhale. Student B writes one sentence at the bottom: 'I used line, value, and texture to make a storm picture.' Which critique explains Student A's mastery?",
      choices: [
        "Student B wrote more concisely so gallery visitors finish reading the label quickly.",
        "Student A proved that torn tissue paper always produces calmer paintings than charcoal alone.",
        "Student A mapped concrete line, value, and texture choices to exact zones and explained how all three collaborate to shape fragile stillness.",
      ],
      correct: 2,
      rubric: {
        what: "combining line, value, and texture purposefully in one work and annotating how each supports the intended mood",
        notYet:
          "Lists art terms vaguely or describes supplies without linking concrete line, value, and texture choices to emotional mood.",
        partly:
          "Annotates one or two elements clearly, though leaves the third element disconnected from how the overall mood functions.",
        yes:
          "Coordinates line, value, and texture deliberately toward an intended mood and annotates concrete visual locations explaining how each element reinforces that feeling.",
      },
    },
  },

  "aivo.art.8.choose-medium-fit": {
    materials:
      "medium comparison matrix (charcoal, watercolor, acrylic, linocut print, clay, digital vector, collage), material test swatches, concept brief sheet, and decision justification card",
    teach:
      "Every artistic medium has a built-in physical temperament—its drying rate, whether it shines transparent or covers opaque, whether it reproduces cleanly in multiples, or whether it carves bold edges versus soft smoky transitions. Choosing the best medium for a stated concept means auditing at least three plausible options against your communicative goal rather than defaulting out of habit to whatever sits nearest. Defending your final selection cites concrete material behaviors—for instance, selecting translucent watercolor over heavy acrylic to capture fleeting mist, or bold carved linocut over delicate graphite for twenty repeatable protest posters.",
    guided: {
      prompt:
        "An artist wants to create an edition of fifteen matching neighborhood flyers urging residents to protect a local creek, featuring bold high-contrast graphics readable from across a street. Comparing delicate colored pencil, translucent watercolor, and relief linocut, which choice and defense fits best?",
      choices: [
        "Colored pencil, because fine layered wax shading can be hand-drawn identically fifteen times with crisp bold street visibility.",
        "Relief linocut, because one carved matrix prints crisp high-contrast ink shapes consistently across an entire repeatable edition.",
        "Translucent watercolor, because delicate wet-on-wet washes naturally copy exact typography cleanly across fifteen posters.",
      ],
      correct: 1,
      hint: "Match the practical need—bold contrast plus fifteen identical multiples—to the physical behavior of each candidate medium.",
    },
    practice: {
      prompt:
        "You plan a delicate, luminous memory portrait of sunlight filtering through sheer bedroom curtains where overlapping ghostly layers remain visible beneath each other. Weighing opaque heavy-body acrylic, transparent watercolor glazes, and thick modeling clay, which material defense is strongest?",
      choices: [
        "Modeling clay, because solid opaque stoneware walls convey airy light beams more transparently than paper.",
        "Heavy-body acrylic applied straight from the tube, because thick opaque strokes hide every underlying layer automatically.",
        "Transparent watercolor glazes on cold-press paper, because translucent pigment lets bright paper glow through overlapping soft wet-on-wet veils.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each artistic project goal to the medium whose physical properties best serve it.",
      pairs: [
        [
          "Dramatic smoky nocturnal portrait built through rapid erasing, velvety blacks, and soft atmospheric halos",
          "Vine and compressed charcoal",
        ],
        [
          "Crisp scalable emblem that must print cleanly both on a tiny laptop icon and a six-foot gym banner",
          "Digital vector illustration",
        ],
        [
          "Tactile narrative vessel viewers walk around to inspect carved reliefs and functional form from every side",
          "Hand-built fired ceramic clay",
        ],
        [
          "Layered social commentary directly juxtaposing salvaged newspaper headlines, vintage fabrics, and painted glazes",
          "Mixed-media collage",
        ],
      ],
    },
    check: {
      prompt:
        "During a concept pitch, a classmate says, 'I chose watercolor instead of charcoal or digital illustration for my comic strip about heavy steel machinery simply because watercolor brushes are easier to rinse.' Why does this defense miss the mark?",
      choices: [
        "It justifies the choice by clean-up convenience instead of evaluating which medium's visual and physical qualities best serve the rugged metallic concept.",
        "Watercolor is strictly forbidden in narrative illustration regardless of artistic purpose.",
        "Good medium selection requires choosing the messiest material in the art room to prove dedication.",
      ],
      correct: 0,
    },
    reteach:
      "Think of choosing an art medium like a chef choosing a cooking tool—you would not try to grill crusty flatbread inside a soup ladle just because the ladle was sitting on the counter. Before committing to a project, line up three real studio contenders side by side and test one question against each: 'What does this material naturally love doing—crisp multiples, smoky blending, glowing transparency, sculptural volume, tactile layering—and does that physical behavior amplify my exact idea?' When medium and message pull in the same direction, the artwork feels effortless and inevitable.",
    transfer: {
      setting: "when proposing a public-installation artwork",
      prompt:
        "Your middle school commissions a weather-resistant outdoor courtyard artwork celebrating native prairie grasses that students will walk beside rain or shine. Weighing unvarnished chalk pastel, fired glazed ceramic mosaic tiles, and loose newsprint collage, which defense aligns medium with setting?",
      choices: [
        "Fired glazed ceramic mosaic tiles withstand outdoor rain, sun, and touch while echoing natural mineral color and tactile texture.",
        "Unvarnished chalk pastel allows quick bright blending and stays vibrant indefinitely on exterior brick in winter rain.",
        "Loose newsprint collage offers the strongest outdoor durability against wind and moisture across school seasons.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Review Jordan's medium-selection memo for a project titled 'Fragile Urban History' combining faded local transit maps with raw weathered brickwork. Jordan compared graphite drawing, pure digital flat color, and mixed-media collage with acrylic washes, selecting mixed-media collage because actual salvaged ephemera carry literal historical wear while translucent acrylic unifies contrast. Why does Jordan's memo meet the Grade 8 standard?",
      choices: [
        "Jordan selected the single medium requiring the fewest drawing measurements.",
        "Jordan weighed three distinct options against the concept and defended the winner through specific physical and communicative affordances.",
        "Jordan rejected digital art solely because electronic screens never belong in middle-school art portfolios.",
      ],
      correct: 1,
      rubric: {
        what: "comparing at least three media against a stated concept and defending the best fit via material properties",
        notYet:
          "Picks a medium strictly from habit or convenience without comparing alternatives or linking material behavior to the idea.",
        partly:
          "Compares three media briefly and names a plausible choice, though relies on vague reasons rather than concrete physical or expressive affordances.",
        yes:
          "Evaluates at least three distinct media against a stated concept and defends the chosen medium with specific material behaviors and communicative trade-offs.",
      },
    },
  },

  "aivo.art.8.compare-growth-yearly": {
    materials:
      "dated September baseline portfolio piece and May capstone portfolio piece, side-by-side comparison rubric, magnifying callout flags, and longitudinal growth evidence worksheet",
    stimulus:
      "Year-Long Portfolio Pair — Piece A (September 12, Grade 8): Graphite street sketch; receding rooflines drift toward three scattered spots, values stay pale Steps 1–4, and the left lamppost kisses the outer border awkwardly. Piece B (May 14, Grade 8): Charcoal-and-ink corner storefront; both angled facades converge cleanly to two vanishing points on one level horizon, tonal values span seven full steps with pure white saved strictly for glass reflections, and a foreground awning overlaps cleanly past the frame edge.",
    teach:
      "Claiming 'I got much better at art this year' sounds encouraging, yet convincing portfolio reflection backs every growth claim with concrete side-by-side visual proof from your earliest and latest dated work. Instead of relying on broad adjectives ('neater,' 'cooler,' 'more artistic'), strong self-evaluators examine both works directly and pinpoint at least two specific technical or conceptual shifts—such as perspective accuracy, tonal range, compositional tangent control, color temperature modeling, or conceptual risk-taking—citing exact spots on both the early and late pieces to verify the change.",
    guided: {
      prompt:
        "Compare Piece A (September) and Piece B (May) in the Year-Long Portfolio Pair above. Which statement names two specific, verifiable areas of artistic growth grounded in both pieces?",
      choices: [
        "Piece B looks much neater overall and reflects far more patient classroom time spent revising outlines than September's sketch.",
        "Piece B demonstrates artistic growth mainly because dark ink pens are more advanced eighth-grade tools than graphite pencils.",
        "Perspective improved from drifting angles to true two-point alignment, and value expanded from four pale steps to seven full steps.",
      ],
      correct: 2,
      hint: "Look for two distinct technical criteria backed directly by contrasting details visible in both the September and May works.",
    },
    practice: {
      prompt:
        "At an eighth-grade portfolio conference, Elena compares her October self-portrait with her April self-portrait. She notes that in October she darkened shadows with flat tube black and centered her head tightly with zero breathing room, whereas in April she modeled skin tones using warm-cool temperature shifts and opened deliberate negative space along the direction of her gaze. What makes Elena's claim persuasive?",
      choices: [
        "She pairs two named studio competencies—temperature modeling and negative-space framing—with concrete before-and-after evidence from both portraits.",
        "She criticizes her October drawing harshly so reviewers focus exclusively on her April artwork.",
        "She proves that every student should paint strictly portraits from September through May.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each portfolio-reflection excerpt to whether it offers verifiable longitudinal growth evidence or vague unsupported praise.",
      pairs: [
        [
          "In fall my clay mug handle cracked off from weak scoring; by spring my flanged teapot lid survived drying intact through matched moisture and welded coils.",
          "Specific evidence-based growth claim",
        ],
        [
          "Comparing October's flat sky against May's piece shows I learned to coordinate overlap, scale drop, and atmospheric haze together.",
          "Specific evidence-based growth claim",
        ],
        [
          "My latest work is way better because my artistic talent increased a ton over eighth grade.",
          "Vague unsupported general claim",
        ],
        [
          "I feel proud of my spring painting because my friends all said it looked awesome.",
          "Vague unsupported general claim",
        ],
      ],
    },
    check: {
      prompt:
        "Why is preserving an authentic, unedited early-year baseline piece essential—even if you feel mildly embarrassed by it in May?",
      choices: [
        "Because school rules require hanging every September draft permanently in the main hallway.",
        "Because an honest early benchmark lets both you and reviewers see measurable leaps in visual problem-solving, craft, and intentionality.",
        "Because redrawing an early work secretly in May produces cleaner comparison portfolios.",
      ],
      correct: 1,
    },
    reteach:
      "Think of supporting an artistic growth claim like presenting a science before-and-after trial. Nobody accepts 'my bridge got better' without seeing Bridge #1 beside Bridge #2 and hearing two exact measurable upgrades—say, 'added triangular trusses' and 'eliminated wobble at the center span.' Lay your earliest dated work from September right next to your May capstone and point straight to two visible changes anyone can verify with their own eyes: 'In September I did X; by May I solved that with Y.'",
    transfer: {
      setting: "during a high-school art placement interview",
      prompt:
        "A high-school studio arts panel asks you to bring one early piece and one recent piece and describe how your artistic practice evolved over eighth grade. Which preparation plan serves you best in that interview?",
      choices: [
        "Bring two finished May works completed within the same week so your portfolio looks polished and uniform across every slide.",
        "Apologize repeatedly for your early piece's awkward sections and move quickly past it without pointing to specific details.",
        "Bring a dated September-to-May pair and point to two clear upgrades—such as stronger compositional armatures and tonal range.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Inspect two student growth summaries comparing Piece A (September) and Piece B (May) from the Year-Long Portfolio Pair. Summary 1 notes two verifiable leaps: replacing kissing border tangents with confident foreground overlap, and advancing from drifting orthogonals to consistent two-point perspective on one horizon. Summary 2 states: 'In September I was still getting used to middle school, and by May my art became way smoother and prettier.' Which critique evaluates Summary 1 accurately?",
      choices: [
        "Summary 1 substantiates artistic growth by citing two concrete observable technical upgrades verifiable across both dated artworks.",
        "Summary 2 is stronger because mentioning personal comfort captures emotional growth better than citing visual evidence.",
        "Summary 1 overlooks growth because it focuses strictly on perspective rather than mentioning how many hours each drawing took.",
      ],
      correct: 0,
      rubric: {
        what: "comparing earliest and latest yearly works to substantiate two specific areas of artistic growth",
        notYet:
          "Makes broad unsupported claims ('my art got better') without comparing dated early and late artifacts side by side.",
        partly:
          "Compares early and late pieces and identifies one concrete technical shift, though leaves the second area vague or unsupported by visible proof.",
        yes:
          "Compares dated earliest and latest works rigorously and cites concrete visual evidence substantiating at least two distinct areas of technical or conceptual growth.",
      },
    },
  },

  "aivo.art.8.curate-theme-timeline": {
    materials:
      "global art-history archive cards with dates, regions, and media, horizontal timeline rail, thematic inquiry prompt card, and wall-caption template",
    stimulus:
      "Curatorial Theme — 'Representing Water and Movement Across Time.' Draft Timeline: (1) Bronze Age Minoan 'Dolphin Fresco', Knossos, Crete (c. 1500 BCE); (2) Song Dynasty ink scroll 'Twelve Views of Landscape' (Xia Gui, China, c. 1200 CE); (3) Edo-period woodblock 'Under the Wave off Kanagawa' (Katsushika Hokusai, Japan, c. 1831); (4) Impressionist oil 'The Seine at Bougival' (Claude Monet, France, 1872); (5) Contemporary site-specific plastic-bottle ocean sculpture (Aurora Robson, USA, 2010s).",
    teach:
      "Curating a thematic five-work timeline spanning at least three eras or cultures is far more than placing five famous paintings in numerical year order. A strong exhibition timeline centers on one sharp guiding question—such as 'How have artists across eras depicted human labor, shelter, water, or civic protest?'—and selects chronologically ordered works from genuinely distinct historical moments and cultural traditions. Every entry earns its slot by illuminating how changing materials, beliefs, and visual strategies reshaped that shared theme from one era to the next.",
    guided: {
      prompt:
        "Evaluate the Draft Timeline in the Curatorial Theme stimulus above. Why does this five-work sequence fulfill the curation standard effectively?",
      choices: [
        "It orders five chronological works across distinct eras and cultures, showing how shifting materials explore water and motion.",
        "It focuses exclusively on European oil paintings made within one narrow fifty-year period so every visual technique matches.",
        "It arranges artworks strictly by overall physical dimensions from smallest scroll to largest wall installation regardless of date.",
      ],
      correct: 0,
      hint: "Check all three requirements: five works, chronological order, one unifying theme, and span across at least three distinct eras or cultures.",
    },
    practice: {
      prompt:
        "A student proposes a five-work timeline on the theme 'Portraits of Power' consisting of five Italian Renaissance oil paintings all painted between 1495 and 1515 in Florence. What curatorial revision is required to meet the timeline brief?",
      choices: [
        "Remove the museum titles and completion dates so gallery visitors test their art-history memory across the five panels.",
        "Expand chronological and cultural scope across three or more traditions—such as ancient Egypt, Benin bronzes, Mughal miniatures, and modern photography.",
        "Add two more Italian Renaissance oil landscapes so seven artworks hang together across that same twenty-year Florentine window.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each curatorial quality check on a five-work thematic timeline to the exhibition flaw it catches.",
      pairs: [
        [
          "Verify dates run strictly earliest to latest along the display rail",
          "Catches broken chronological order",
        ],
        [
          "Confirm at least three distinct historical eras or cultural regions appear",
          "Catches narrow single-era or single-culture bias",
        ],
        [
          "Check that each caption ties visual choices directly to the shared guiding theme",
          "Catches random famous works disconnected from the unifying question",
        ],
        [
          "Contrast how shifting materials (stone, ink scroll, photography, recycled sculpture) transform the theme",
          "Reveals conceptual evolution across time rather than flat repetition",
        ],
      ],
    },
    check: {
      prompt:
        "You assemble five chronologically ordered artworks spanning Mesopotamia, Medieval West Africa, Baroque Spain, 1930s Mexico, and contemporary Canada, yet Work 1 is a carved chariot, Work 2 is a gold weight, Work 3 is a fruit still life, Work 4 is a mural of teachers, and Work 5 is an abstract neon sign—with no shared thematic thread linking them. What is the core weakness of this timeline?",
      choices: [
        "The five chosen artworks span too many separate continents and centuries for middle-school viewers to absorb on one wall.",
        "Contemporary neon installations use electric wiring and should never be displayed beside ancient stone carvings in one room.",
        "Without a shared guiding theme connecting the five works, the display reads as a random list rather than a curated inquiry.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a curated five-work timeline like hosting a dinner-table conversation across five centuries and multiple corners of the globe. Every guest brings a different cultural background, era, and artistic medium—fresco, ink scroll, woven textile, woodblock, video—yet all five guests are answering the exact same fascinating question (like 'How do we honor memory?' or 'How do artists visualize movement?'). Put them in crisp chronological seats and write brief captions showing how each voice builds on or breaks from the era before.",
    transfer: {
      setting: "for a school library heritage exhibition",
      prompt:
        "The school librarian asks your team to design a five-panel digital timeline answering 'How Have Artists Used Textiles to Tell Stories?' spanning at least three cultures or eras. Which candidate lineup fulfills every requirement cleanly?",
      choices: [
        "Five machine-printed synthetic jersey designs manufactured in 2024 representing neighboring regional youth soccer leagues.",
        "Chronological works spanning Andean Paracas textiles, Medieval tapestries, West African cloth, Gee's Bend quilts, and contemporary fiber art.",
        "Four European oil paintings featuring sheep in pastures paired with one vintage photograph of a tailor's sewing machine.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two students' five-work timelines on 'Architecture and Sacred Light.' Timeline A progresses chronologically across Ancient Roman Pantheon oculus (c. 125 CE), Gothic stained glass at Sainte-Chapelle (1248), Safavid tilework domes in Isfahan (1619), Tadao Ando's 'Church of the Light' in Japan (1989), and Olafur Eliasson's light installation (2003), with captions linking light handling to each era's materials. Timeline B lists five photographs of Gothic cathedrals built in France around 1250. Why does Timeline A demonstrate thematic timeline curation?",
      choices: [
        "Timeline B is tighter because keeping one architectural style makes visual comparisons simpler.",
        "Timeline A excludes painting and drawing, which makes architectural curation faster to write.",
        "Timeline A illuminates one unifying question in chronological order across five distinct eras and global cultures while showing how materials reshape the theme.",
      ],
      correct: 2,
      rubric: {
        what: "curating a chronological five-work timeline on one theme spanning at least three eras or cultures",
        notYet:
          "Assembles fewer than five works, mixes dates out of sequence, omits a unifying theme, or stays confined within one single era and culture.",
        partly:
          "Orders five works chronologically across multiple eras or cultures, though thematic links between captions remain thin or surface-level.",
        yes:
          "Curates a chronological five-work timeline spanning at least three distinct eras or cultures whose captions clearly trace how materials and contexts illuminate one shared theme.",
      },
    },
  },

  "aivo.art.8.distort-proportion-meaning": {
    materials:
      "proportional reference sketches, distorted thumbnail grid, tracing overlays, graphite and charcoal sticks, and comparative examples (El Greco, ancient hierarchical reliefs, Alberto Giacometti, editorial caricature)",
    teach:
      "Accurate observational proportion is a vital studio skill—and once you know how familiar proportions behave, deliberately exaggerating or shrinking them becomes a potent expressive tool. Unlike accidental drawing errors caused by careless measuring, intentional distortion bends scale to broadcast meaning: ancient royal reliefs enlarged rulers above attendants (hierarchical scale) to assert authority; Alberto Giacometti stretched human figures into paper-thin elongated bronze silhouettes to evoke existential fragility and isolation; enlarging a musician's hands while shrinking the surrounding room spotlights devotion to craft. Effective distortion reads unmistakably purposeful because every surrounding formal choice supports the altered message.",
    guided: {
      prompt:
        "An eighth-grade sculptor wants to portray a tired commuter carrying the weight of an exhausting week, using intentional proportional distortion to communicate emotional burden. Which distortion aligns directly with that meaning?",
      choices: [
        "Measure every limb with strict anatomical calipers so no proportion departs from textbook averages.",
        "Dramatically enlarge the hunched shoulders and heavy satchel while compressing the figure's legs and narrowing the posture inward.",
        "Accidentally draw one arm shorter than the other because the figure ran near the edge of the paper.",
      ],
      correct: 1,
      hint: "Choose a deliberate exaggeration that physically embodies heavy burden rather than neutral accuracy or an unplanned margin squeeze.",
    },
    practice: {
      prompt:
        "Comparing two portraits of a concert pianist: Portrait 1 uses realistic classical proportions throughout; Portrait 2 dramatically enlarges the pianist's arched hands across the glowing keyboard while shrinking the head and torso smoothly into shadowed background space. How does Portrait 2's proportional choice shift the meaning?",
      choices: [
        "It reveals that the artist forgot how to measure human head-to-hand ratios accurately.",
        "It signals that the pianist prefers shorter benches inside smaller recital halls.",
        "It redirects viewer focus entirely onto manual mastery, expressive touch, and the physical act of making music.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each intentional proportional distortion to the expressive meaning it creates.",
      pairs: [
        [
          "Drawing a towering parent figure twice as tall as surrounding buildings while a child stands tiny beside them",
          "Hierarchical scale signaling awe, protection, or authority",
        ],
        [
          "Stretching a solitary walker into an ultra-slender, attenuated vertical silhouette",
          "Elongation evoking fragility, longing, or solitude",
        ],
        [
          "Enlarging a loudspeaker megaphone five times larger than the tiny crowd beneath it",
          "Symbolic exaggeration critiquing overwhelming noise or propaganda",
        ],
        [
          "Squeezing a person's feet abruptly flat solely because the paper ended too soon",
          "Accidental margin error rather than expressive intent",
        ],
      ],
    },
    check: {
      prompt:
        "How can a studio viewer usually distinguish deliberate expressive distortion from an unintended anatomical mistake in a middle-school artwork?",
      choices: [
        "Deliberate distortion pushes the exaggeration boldly and consistently—backed by framing, value, and posture that reinforce one clear idea—rather than drifting slightly off by accident.",
        "Deliberate distortion only happens in bright oil paint, whereas graphite sketches are always accidental errors.",
        "Unintended mistakes always shrink body parts, while deliberate distortions always make limbs thicker.",
      ],
      correct: 0,
    },
    reteach:
      "Think of proportion like the tuning pegs on a guitar: once you know standard tuning (natural observed proportions), twisting one peg deliberately creates an unforgettable dramatic chord—whereas slipping off pitch by accident just sounds out of tune. Ask yourself what emotional truth you want to spotlight about a familiar subject—vulnerability, overwhelming authority, obsessive focus, playful whimsy—then push one proportional relationship boldly enough that viewers immediately sense, 'The artist altered this on purpose to make me feel something exact.'",
    transfer: {
      setting: "for a school newspaper editorial illustration",
      prompt:
        "The school paper runs an opinion essay warning that smartphone notifications crowd out face-to-face lunch conversations. How can your editorial illustration use intentional proportional distortion to deliver that argument without a single caption?",
      choices: [
        "Draw a towering monolithic glowing smartphone looming over a tiny lunch table where miniature friends sit isolated behind its shadow.",
        "Draw a realistic cafeteria tray with an accurately scaled phone resting neatly beside a sandwich.",
        "Draw five colorful smartphones floating randomly across an abstract polka-dot background.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Review two student sculptures based on the subject 'A Guard Dog.' Piece A renders a faithful scale model of a golden retriever sitting politely. Piece B shrinks the dog's body into a tiny compact base while massively enlarging its alert pricked ears and watchful eyes facing the doorway, with an artist statement connecting the distortion to constant vigilance. Which evaluation accurately identifies how Piece B meets the Grade 8 target?",
      choices: [
        "Piece A is more expressive because realistic proportion always conveys stronger personality than distortion.",
        "Piece B intentionally alters specific proportions—enlarging ears and eyes while compacting the body—to transform a familiar animal into an emblem of hyper-vigilance.",
        "Piece B weakens the sculpture because audiences prefer accurate canine anatomy over symbolic emphasis.",
      ],
      correct: 1,
      rubric: {
        what: "intentionally exaggerating or shrinking proportions of a familiar subject to transform meaning",
        notYet:
          "Keeps standard literal proportions unchanged or displays unplanned sizing errors disconnected from any expressive intent.",
        partly:
          "Alters proportions modestly in one zone, though hesitation makes the shift look accidental or weakly linked to the stated meaning.",
        yes:
          "Commits decisively to intentional proportional exaggeration or reduction integrated with framing and mood so the subject's meaning clearly shifts.",
      },
    },
  },

  "aivo.art.8.facilitate-small-critique": {
    materials:
      "four-person critique protocol agenda (Describe -> Analyze -> Interpret -> Suggest), timer-free turn tokens, evidence-stem desk cards, AAC/written participation cards, and facilitator checklist",
    stimulus:
      "Small-Group Critique Excerpt — Artist shares an acrylic portrait painted in sharp green and violet angles. Speaker 1: 'This is awesome, great job!' Speaker 2: 'I don't really like green faces, maybe paint normal tan skin next time.' Speaker 3 hasn't spoken yet and is holding an AAC/note card ready to contribute. Facilitator's role: guide all three voices toward specific, evidence-anchored, equitable feedback.",
    teach:
      "Facilitating a productive small-group art critique is an active leadership skill, not simply watching classmates take random turns saying 'I like it.' An effective student facilitator opens by confirming the artist's stated goals and preferred questions, sequences discussion from visual description before jumping to advice, gently redirects vague praise ('cool!') or personal taste ('I hate green') back to concrete evidence visible in the work, and ensures quieter or non-speaking peers using written notes, sketches, or AAC cards hold equal floor space. Good facilitation protects psychological safety while raising analytical depth.",
    guided: {
      prompt:
        "Read the Small-Group Critique Excerpt above. Which facilitator intervention best redirects Speakers 1 and 2 while opening equitable space for Speaker 3?",
      choices: [
        "Agree with Speaker 2 that realistic skin tones read more clearly, thank Speaker 1 for being kind, and wrap up the table's turn.",
        "Ask Speakers 1 and 2 to stay silent for the rest of the session so the artist explains their color choices without peer input.",
        "Ask Speaker 1 for a concrete detail, tag Speaker 2's comment as personal taste beside the artist's goal, and invite Speaker 3's card.",
      ],
      correct: 2,
      hint: "A strong facilitator probes vague praise for evidence, separates taste from artistic goals, and actively invites every participant's mode of communication.",
    },
    practice: {
      prompt:
        "During a small-group critique of a clay sculpture, one talkative student dominates four straight minutes listing six things they would sculpt differently if the piece were theirs. How should the facilitator steer the conversation back on track respectfully?",
      choices: [
        "Thank them for engaging, summarize one specific observation they made tied to the piece, and pass the floor to another group member using the artist's own question.",
        "Let them continue until the period ends because passionate opinions prove strong artistic commitment.",
        "Cancel the critique silently and ask everyone to pack away their studio portfolios early.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each common small-group critique snag to the facilitator prompt that resolves it constructively.",
      pairs: [
        [
          "Reviewer offers only vague praise ('Looks really nice!')",
          "Which exact spot in the composition or value contrast made that impression for you?",
        ],
        [
          "Reviewer imposes personal taste as a command ('Change the background to pink')",
          "Let's note that as personal taste—how does the current color interact with the artist's stated mood?",
        ],
        [
          "One voice dominates while quieter peers or AAC users wait",
          "Let's pause there and hear from someone who hasn't shared yet—feel free to read, point, or share your card.",
        ],
        [
          "Group launches into fixes before understanding what the artist intended",
          "Before suggesting revisions, let's describe what we see and ask the artist what question they want feedback on.",
        ],
      ],
    },
    check: {
      prompt:
        "Why does starting a facilitated critique with the artist naming one specific question they want help with—such as 'Does the foreground figure separate clearly from the tiled floor?'—improve group focus?",
      choices: [
        "It prevents reviewers from looking at any colors or lines anywhere else in the painting.",
        "It centers the artist's agency and channels peers toward concrete, evidence-based observations directly useful for revision.",
        "It reduces the length of critique so students can skip writing artist statements altogether.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a critique facilitator like a skilled podcast moderator sitting at a round table with four thinkers. You are not the sole judge delivering verdicts—you are the host keeping the conversation sharp, generous, and anchored to visible proof. Whenever a remark floats too vague ('cool!'), ask 'Where do you see that?' Whenever it drifts into taste ('I hate purple'), anchor it back to the artist's goal. And keep scanning the table so speakers, writers, and AAC users alike all get unhurried space to contribute.",
    transfer: {
      setting: "in a peer design review for a school mural",
      prompt:
        "You facilitate a four-student feedback huddle reviewing rough sketches for a hallway mural on community science. After two teammates say only 'I love it!' and 'Maybe make it brighter,' which facilitator move raises the group's visual evidence?",
      choices: [
        "Take a quick hand-raise vote on whether everyone approves the sketch so painting starts immediately.",
        "Rewrite the mural sketch yourself while the other three teammates watch quietly.",
        "Prompt each teammate to point to one element supporting readability from hallway distance and one spot where figure-ground contrast could strengthen.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Evaluate two eighth-grade critique facilitators leading four-person tables. Facilitator A asks the artist's opening question, nudges vague praise toward concrete visual evidence ('Point to where the rhythm speeds up'), distinguishes taste comments calmly, and invites a quieter classmate to share written notes. Facilitator B reads their own three-minute personal opinion first and checks off participation without redirecting off-topic chatter. Why does Facilitator A model effective small-group facilitation?",
      choices: [
        "Facilitator A protects artist agency, anchors every comment to observable visual evidence, and ensures inclusive participation across communication styles.",
        "Facilitator B models stronger leadership by setting clear personal taste benchmarks before classmates speak.",
        "Facilitator A spends less time talking strictly because facilitators are never allowed to ask follow-up questions.",
      ],
      correct: 0,
      rubric: {
        what: "facilitating an equitable small-group art critique anchored in specific visual evidence",
        notYet:
          "Dominates discussion with personal verdicts or lets vague praise and taste commands pass unguided while excluding quieter peers.",
        partly:
          "Keeps turns moving respectfully around the group, though occasionally lets unsupported opinions stand without probing for concrete visual proof.",
        yes:
          "Facilitates a structured, inclusive critique honoring spoken, written, and AAC input while consistently steering remarks toward specific observable evidence tied to the artwork's goals.",
      },
    },
  },

  "aivo.art.8.jump-scale-drama": {
    materials:
      "wide-angle reference photographs, viewfinder frame, graphite pencils, ink pens, foreground-background scale contrast thumbnails, and tracing revision sheets",
    teach:
      "Standard balanced perspective creates calm, believable space—whereas an extreme scale jump between the nearest foreground form and the farthest distant element electrifies a composition with immediate cinematic drama. Pushing a tiny foreground object (like a hand reaching forward, a single wildflower, or a bicycle handlebar) huge and cropped boldly against the front picture plane while shrinking massive distant structures (mountains, skyscrapers, crowds) tiny far below plunges the viewer physically into the scene. Skipping much of the middle ground heightens vertigo, urgency, or awe.",
    guided: {
      prompt:
        "You want to illustrate a rock climber pausing near the summit of a sheer cliff to dramatize breathtaking height and open air. Which scale arrangement exploits an extreme near-to-far jump most powerfully?",
      choices: [
        "Fill one-third of the foreground edge with a huge, sharply detailed climbing boot and chalked hand cropping past the border while tiny winding river ribbons and miniature pine forests sit miles below.",
        "Draw the entire mountain evenly from a calm medium distance across the valley with the climber shown as one medium-sized stick figure halfway up.",
        "Center the climber symmetrically against a flat solid blue sky leaving out both foreground rock edges and distant terrain.",
      ],
      correct: 0,
      hint: "Maximize the size leap directly between what sits inches from the viewer's lens and what lies far away across open space.",
    },
    practice: {
      prompt:
        "In Katsushika Hokusai's famous woodblock compositions—and modern cinema wide-angle shots—an enormous foreground barrel hoop, wave crest, or tree branch frames a tiny distant mountain peak cleanly across open space. Why does minimizing gradual middle-ground steps intensify spatial drama?",
      choices: [
        "Eliminating gradual middle-ground steps makes the painting look completely flat like a wallpaper repeat.",
        "Colliding an oversized near silhouette directly against a miniature distant landmark shocks the eye across vast sudden depth.",
        "Middle-ground objects are technically impossible to draw whenever mountains appear near the horizon.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each compositional scale setup to the spatial impact it produces.",
      pairs: [
        [
          "Giant cropped foreground dragonfly wing framing tiny distant rowboats across a vast lake",
          "Extreme scale jump creating cinematic depth drama",
        ],
        [
          "Evenly spaced row of trees stepping gently smaller from front to mid to back across a flat lawn",
          "Gradual conventional recession creating calm order",
        ],
        [
          "Oversized outstretched hand reaching toward the picture plane while the rest of the hallway shrinks rapidly behind",
          "Foreshortened extreme scale thrusting viewer into action",
        ],
        [
          "Foreground teacup and distant mountain drawn at identical middle heights with matching crisp outlines",
          "Flattened spatial ambiguity lacking depth contrast",
        ],
      ],
    },
    check: {
      prompt:
        "A student tries to dramatize a crowded city marathon by drawing a runner's shoe large in the foreground and distant skyscrapers behind, yet makes the shoe only twenty percent taller than the skyscrapers and leaves a thick band of neutral sidewalks between them. What revision unleashes true extreme scale drama?",
      choices: [
        "Shrink the runner's shoe slightly smaller so its proportions harmonize evenly beside the wide paved sidewalks and building facades.",
        "Erase the distant city towers altogether so the runner's detailed shoe sits centered alone against a calm blank white paper ground.",
        "Crop the foreground shoe boldly huge across the lower border while compressing the distant skyline much smaller and softer behind it.",
      ],
      correct: 2,
    },
    reteach:
      "Think of an extreme scale jump like looking through a camera held two inches from a dandelion while an entire city skyline stretches across the horizon behind it. Your brain knows a city tower is thousands of times bigger than a flower, yet because the flower looms huge right at your nose—filling half the frame and cropping boldly off the edge—while the skyscrapers shrink to tiny toothpicks in the distance, the leap of space hits you viscerally. Commit boldly to BOTH extremes: push near forms huge and sharp, and pull far forms miniature and atmospheric.",
    transfer: {
      setting: "for a graphic novel cover illustration",
      prompt:
        "You sketch the cover of an adventure story about a lone kayaker crossing a vast glacial bay. How can an extreme foreground-to-background scale jump grab readers instantly on a crowded bookshelf?",
      choices: [
        "Draw the kayaker and distant glacier at matching medium heights centered cleanly in the middle of the jacket for calm symmetry.",
        "Crop an oversized dripping paddle and kayak bow boldly across the front corner while tiny distant ice cliffs sit far across the bay.",
        "Fill the entire book jacket strictly with an overhead flat nautical chart marking shoreline curves and compass bearings.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two ink landscapes of a desert canyon trail. Drawing 1 places an enormous, sharply textured prickly-pear paddle cropping across the left foreground edge while tiny switchback hikers wind far down a pale miniature canyon floor below. Drawing 2 places medium-sized cacti, medium rocks, and medium hikers spaced politely at gradual steps across the sheet. Which critique explains why Drawing 1 creates stronger spatial drama?",
      choices: [
        "Drawing 2 actually delivers more drama because even pacing prevents foreground objects from blocking the trail.",
        "Drawing 1 relies strictly on thicker ink markers rather than altering relative proportions across depth.",
        "Drawing 1 pairs an oversized, boldly cropped foreground form directly against miniature distant elements, jolting the viewer into steep dramatic space.",
      ],
      correct: 2,
      rubric: {
        what: "dramatizing pictorial space through an extreme scale jump between nearest and farthest elements",
        notYet:
          "Keeps foreground and background elements close in visual scale or flattens space without decisive size disparity.",
        partly:
          "Enlarges a foreground subject modestly over distant forms, though hesitates to crop boldly or compress the far background enough to build drama.",
        yes:
          "Stages a bold, unmistakable scale leap pairing oversized crisp foreground forms against miniature softened distant landmarks to dramatize depth.",
      },
    },
  },

  "aivo.art.8.manage-multistep-process": {
    materials:
      "multi-stage studio process checklist (e.g., ceramic bisque-glaze workflow or multi-color reduction print log), drying/firing stage tags, registration tools, tool-care checklist, and independent studio tracker",
    teach:
      "Complex studio media—such as pulling a registered multi-stage relief print edition or taking a hand-built ceramic vessel from wet clay through drying, bisque firing, glazing, and glaze firing—cannot be improvised in one sitting. Independently directing a multi-step process requires tracking irreversible stage gates: in ceramics, wet greenware must dry bone-dry before bisque firing, glazed bases must be wiped dry-foot before kiln loading so molten glaze never fuses the pot to the shelf; in printmaking, blocks must be proofed, registration locked, editions pulled cleanly, prints dried flat on racks, and editions signed/numbered after curing. Managing each stage thoughtfully protects weeks of studio labor.",
    guided: {
      prompt:
        "A student managing an independent ceramic bowl project reaches the glazing stage after bisque firing. Eager to finish, they dip the entire bowl—including the flat bottom foot—into glossy cobalt glaze and carry it directly to the glaze-firing shelf without wiping the base. What process step did they overlook, and why does it matter?",
      choices: [
        "They forgot to wet the bowl with clay slip so the bisqueware returns to soft greenware.",
        "They skipped wiping the bottom foot cleanly (dry-footing); molten glaze will fuse the bowl permanently onto the kiln shelf during firing.",
        "They should have glazed the bowl while still wet leather-hard before bisque firing occurred.",
      ],
      correct: 1,
      hint: "Remember what happens to ceramic glaze at high kiln temperatures wherever glazed clay touches a kiln shelf directly.",
    },
    practice: {
      prompt:
        "You are independently running a two-color reduction linocut edition of six prints (light ochre layer first, dark indigo layer carved and printed second over the exact same sheets). Why must you pull ALL six light-ochre prints—plus two extra test sheets—before carving away the ochre areas for the dark indigo pass?",
      choices: [
        "Because dark indigo ink will not stick to linoleum until six prints have dried for two months.",
        "Because edition prints are always numbered in reverse order from 6/6 down to 1/6.",
        "Because reduction carving permanently destroys the first block areas; once carved away for layer two, you can never reprint missed layer-one sheets.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each studio stage in a ceramic fired-vessel workflow to its exact sequence role and readiness condition.",
      pairs: [
        [
          "Join handles or lids, smooth seams, and refine rim thickness",
          "Stage 1: Leather-hard construction",
        ],
        [
          "Evaporate all remaining moisture slowly until clay feels room-temperature dry and chalky",
          "Stage 2: Bone-dry greenware ready for bisque",
        ],
        [
          "First kiln firing turning fragile raw clay into porous permanent ceramic",
          "Stage 3: Bisque firing",
        ],
        [
          "Brush measured glaze coats, wipe bottom foot clean, and load for final vitrifying fire",
          "Stage 4: Glazing and glaze firing",
        ],
      ],
    },
    check: {
      prompt:
        "During an independent printmaking edition, Maya logs each step on her studio tracker: (1) carved block proofed and revised, (2) taped registration jig verified, (3) eight impressions pulled cleanly to drying rack, (4) ink slab and brayer cleaned thoroughly, (5) six consistent dry prints curated, titled, signed, and numbered in pencil. Why did Maya pull eight impressions for a final edition of six?",
      choices: [
        "Pulling a small buffer of extra impressions accounts for slight ink or registration hiccups so the final numbered edition of six stays spotless.",
        "Edition rules require throwing away exactly two prints from every block even if all eight are flawless.",
        "Pulling extra sheets softens the carved rubber grooves before numbering begins.",
      ],
      correct: 0,
    },
    reteach:
      "Think of directing a multi-step studio process like running a flight pre-launch checklist—skipping step 2 cannot always be undone once step 4 fires. Whether you are guiding clay through leather-hard -> bone-dry -> bisque -> dry-footed glaze fire, or guiding a print edition through proof -> registration -> clean pulls -> flat drying -> signing/numbering, map every irreversible gate upfront, verify readiness before crossing each boundary, and care for shared tools between sessions so your work—and your studio—runs like clockwork.",
    transfer: {
      setting: "when producing a handmade stitched zine run",
      prompt:
        "You independently direct a ten-copy hand-bound artist zine combining relief-printed covers with folded interior ink pages. Which stage sequence prevents smudged spreads and misaligned pages?",
      choices: [
        "Print and fully dry all cover sheets first, verify page imposition and fold order on one dummy mock-up, fold and align interior signatures cleanly, then stitch bindings last.",
        "Staple blank unfolded sheets together first, then try pressing wet linocut ink onto the thick lumpy spine.",
        "Skip creating a folded dummy mock-up and photocopy all pages immediately hoping page numbers land right-side-up.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Inspect two eighth graders' independent ceramic process logs. Student A tracked balanced wall thickness, scored/slipped leather-hard attachments, slow covered drying until completely bone-dry before bisque, three even glaze coats with a wiped dry-foot base, and clean tool storage—producing an intact finished mug. Student B rushed a damp clay piece straight toward the bisque cart, left stray glaze drips on the bottom foot, and needed emergency teacher rescue at every gate. What distinguishes Student A's studio management?",
      choices: [
        "Student A avoided structural risk completely by rolling out only flat solid coasters without curved vessel walls.",
        "Student A tracked readiness gates independently across drying, firing, and glazing to protect clay survival and craft.",
        "Student B showed stronger creative momentum by skipping slow moisture checks and handing off kiln safety to staff.",
      ],
      correct: 1,
      rubric: {
        what: "independently directing a multi-step studio process through every sequential gate to completion",
        notYet:
          "Skips readiness checks, crosses irreversible stages prematurely, or depends continuously on step-by-step prompting to avoid studio failures.",
        partly:
          "Completes most process stages in logical order, though overlooks one readiness check such as wiping a glaze foot, testing registration, or drying thoroughly.",
        yes:
          "Independently tracks and executes every sequential stage of a complex process—honoring material readiness gates, clean studio care, and finished craft standards.",
      },
    },
  },

  "aivo.art.8.recrop-shift-meaning": {
    materials:
      "pair of cardboard L-shaped cropping viewfinders, high-resolution master photograph or classical painting print (three identical copies), mounting board, and three-crop narrative comparison chart",
    teach:
      "What an artist chooses to exclude outside the border shapes meaning just as powerfully as what sits inside it. Placing two L-shaped cropping brackets over a single photograph or historical painting reveals how radically framing rewrites the story: a wide full frame establishes social context and environment; a tight vertical close-up on two hands or one facial expression shifts the narrative into private psychological intensity; an off-center asymmetrical crop leaving empty shadowed space ahead of a figure builds suspense or loneliness. Comparing three distinct crops of one master image proves that framing is an active act of interpretation.",
    guided: {
      prompt:
        "You hold a master photograph of a crowded train platform where a young traveler stands holding a worn suitcase, smiling faintly while waving toward a departing conductor amidst bustling commuters. You test three crops with L-brackets: Crop 1 keeps the full bustling station; Crop 2 isolates tightly strictly on the traveler's clenched hand gripping the battered suitcase handle; Crop 3 frames the traveler far left staring across an empty stretch of steel tracks on the right. How does Crop 2 transform the meaning compared with Crop 1?",
      choices: [
        "Crop 2 keeps the exact same cheerful public farewell mood because the photograph itself did not change.",
        "Crop 2 ruins the photograph automatically because cropping out a person's face breaks every rule of visual storytelling.",
        "Crop 2 strips away the cheering crowd and smile, shifting the emotional reading from public farewell to quiet tension, heaviness, and departure anxiety.",
      ],
      correct: 2,
      hint: "Notice what emotional clues disappear when you exclude the smile and crowd, leaving only clenched fingers on a worn handle.",
    },
    practice: {
      prompt:
        "Studying Pieter Bruegel's sprawling genre painting of a bustling winter village, a student uses L-brackets to isolate solely one tiny dark figure trudging alone across an empty frozen pond in the upper corner. What interpretive shift does this radical crop demonstrate?",
      choices: [
        "Reframing turns a lively collective community panorama into an intimate meditation on winter solitude.",
        "Reframing proves Bruegel accidentally painted too many extra villagers around the rest of his panel.",
        "Reframing alters the painting's historical creation date from the Renaissance to contemporary minimalism.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each cropping strategy applied to one source photograph of a busy street musician to the story shift it produces.",
      pairs: [
        [
          "Wide horizontal frame capturing musician, open instrument case, laughing listeners, and glowing cafe storefronts",
          "Emphasizes vibrant neighborhood connection and shared street life",
        ],
        [
          "Tight square close-up strictly on rosined violin strings, bow hairs, and calloused fingertips",
          "Focuses on tactile craft, intense physical focus, and musical texture",
        ],
        [
          "Tall narrow slice showing only the musician's silhouette beside passing blurred coat hems with zero eye contact",
          "Evokes urban anonymity and isolation inside a hurried crowd",
        ],
        [
          "Trimming off one millimeter evenly from all four outer borders",
          "Negligible tidy trim with zero shift in interpretive meaning",
        ],
      ],
    },
    check: {
      prompt:
        "Why does testing three genuinely contrasting crops—varying scale (wide vs. tight), orientation (tall vertical vs. wide panoramic), and focal placement—teach more than trimming three nearly identical rectangles around the center subject?",
      choices: [
        "Because rectangular frames cannot hold visual interest unless turned diagonally.",
        "Because bold variations in what is included and excluded reveal how framing actively constructs different narratives, moods, and viewer relationships.",
        "Because photo editors strictly require every student image to become a narrow vertical banner.",
      ],
      correct: 1,
    },
    reteach:
      "Think of your two L-shaped cropping brackets like a film editor's camera lens sliding across a single stage play. Pull wide and the audience reads the whole social setting; zoom tight onto trembling hands and the exact same moment turns suspenseful; slide the actor to the extreme left edge facing vast empty shadow and suddenly the play feels lonely or uncertain. Whenever you test three distinct crops on one image, ask: 'What clues did I hide outside the cardboard frame—and what brand-new story took over inside it?'",
    transfer: {
      setting: "when editing school journalism photographs",
      prompt:
        "A classmate submits a single wide photo of a muddy varsity soccer match for two different school-paper sections: the Sports front page (emphasizing team strategy across the field) and a Personal Profile feature (spotlighting the goalkeeper's grit). How can purposeful cropping serve both stories honestly?",
      choices: [
        "Publish the exact identical wide uncropped frame twice because re-cropping any news image alters documentary reality unfairly.",
        "Apply stylized neon graphic filters across the duplicate copy so both sections look distinct without shifting the border edges.",
        "Run a wide horizontal crop showing team spacing for Sports, and a tight vertical crop on the goalkeeper's grit for the Profile.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Evaluate a student's three-crop study made from one documentary photograph of a community garden harvest. Crop A (wide horizontal) highlights collaborative rows of neighbors passing baskets; Crop B (tight close-up on soil-dusted hands cradling ripe tomatoes) celebrates earthy abundance and tenderness; Crop C (asymmetrical tall vertical framing one quiet gardener against towering apartment windows) contrasts small urban greenery with dense city scale. Why does this study achieve mastery?",
      choices: [
        "Each crop alters scale, orientation, and excluded context deliberately, accompanied by clear notes explaining how every frame generates a distinct interpretation.",
        "Crop B is the only successful frame because close-ups are universally more emotional than wide compositions.",
        "The student should have photographed three completely different gardens instead of reusing one image.",
      ],
      correct: 0,
      rubric: {
        what: "cropping one image three distinct ways and explaining how each framing shifts visual meaning",
        notYet:
          "Makes tiny nearly identical trims around the same center or omits explaining how different crops change the viewer's interpretation.",
        partly:
          "Produces three noticeably varied crops of one image, though notes describe only what objects remain visible rather than how emotional or narrative meaning shifted.",
        yes:
          "Constructs three dramatically distinct crops from one image and articulates persuasively how inclusion, exclusion, scale, and edge tension transform the story.",
      },
    },
  },

  "aivo.art.8.reverse-engineer-palette": {
    materials:
      "target artwork reproduction or editorial advertisement, proportional swatch strip template (60% Dominant / 30% Secondary / 10% Accent), acrylic or gouache mixing primaries + neutrals, palette knife, and value-chroma comparison mask",
    stimulus:
      "Target Design Analysis — Vintage National Park Travel Poster: Broad misty dusty slate-blue sky and distant cliffs occupy roughly 60% of the surface; muted warm pine-olive forest ridges and dark brown timber silhouettes occupy roughly 30%; a crisp vivid burnt-orange camp lantern and bold golden-ochre title letters occupy under 10% yet anchor the focal point immediately.",
    teach:
      "Color schemes in memorable artworks and persuasive advertisements rarely distribute hues in equal slices; instead, designers assign strict proportional jobs—often following a hierarchy of dominant ground (roughly 60%), supporting secondary tones (roughly 30%), and small high-impact focal accents (roughly 10% or less). Reverse-engineering a work's palette means visually isolating its key colors, mixing painted paper swatches until each matches the source's exact hue, value, and muted or bright chroma under neutral light, and mounting those swatches in accurate area proportion labeled by their compositional roles.",
    guided: {
      prompt:
        "Examine the Vintage National Park Travel Poster in the Target Design Analysis above. When mounting mixed swatch strips to represent its palette honestly, which proportion and role labeling reflects how the poster actually works?",
      choices: [
        "Large dominant strip of dusty slate-blue (~60%), medium secondary strips of muted pine-olive and deep timber brown (~30%), and small vibrant burnt-orange and golden-ochre accent chips (~10%).",
        "Five equal 20% strips of pure bright blue, bright green, pure orange, bright yellow, and pure black lined up identically.",
        "A massive 80% strip of vivid burnt orange since the glowing lantern and title letters grab the viewer's eye first.",
      ],
      correct: 0,
      hint: "Separate visual attention (what pops sharpest) from surface proportion (what covers the most canvas area), and match exact mutedness rather than pure tube hues.",
    },
    practice: {
      prompt:
        "While reverse-engineering the subtle palette of a Dutch Golden Age interior painting, Marcus holds his freshly mixed yellow swatch directly over the printed reproduction and notices his swatch screams far too neon bright compared with the quiet sunlit wall in the painting. What adjustment brings his swatch into faithful match?",
      choices: [
        "Stir in extra bright lemon yellow straight from the tube so the hand-mixed gouache matches the glossy print's surface brightness.",
        "Mute the yellow subtly with a touch of violet-earth complement and adjust lightness with white until it blends onto the wall.",
        "Discard the yellow mixture completely and paint a flat neutral mid-gray swatch so zero warm chroma stays visible on the strip.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each color-plan role uncovered during palette reverse-engineering to its visual job inside an artwork or advertisement.",
      pairs: [
        [
          "Quiet desaturated slate-blue field spanning over half the poster",
          "Dominant color establishing overarching atmosphere",
        ],
        [
          "Deep pine-olive and earthy brown ridges shaping midground structure",
          "Secondary supporting tones building form and contrast",
        ],
        [
          "Small crisp dab of pure vivid vermilion on the focal figure's scarf",
          "Accent color commanding instant focal attention",
        ],
        [
          "Mounting swatches strictly in equal squares ignoring surface coverage",
          "Distorts the actual proportional balance of the original color plan",
        ],
      ],
    },
    check: {
      prompt:
        "Why is holding a small punched-hole white-or-gray isolation card directly over one spot of a target advertisement helpful when matching its exact mixed swatch?",
      choices: [
        "A thick cardstock barrier keeps wet brush bristles from accidentally smearing pigment onto glossy magazine paper.",
        "Peering through a small round hole magnifies printed ink dot patterns into clear measurable geometric grids.",
        "Blocking neighboring hues cancels simultaneous contrast so your eye judges the patch's true hue, value, and chroma.",
      ],
      correct: 2,
    },
    reteach:
      "Think of reverse-engineering an artwork's palette like decoding a chef's secret soup recipe by tasting and measuring exact proportions—not just listing 'water, broth, hot sauce' in equal cups! If you dump equal cups of hot sauce (your blazing accent color) and broth (your quiet dominant atmosphere), the recipe explodes. First isolate and match each exact muted or bright color until your painted swatch nearly vanishes when laid directly on top of the source; then size each mounted swatch to mirror how much canvas territory it controls—Dominant, Secondary, and sharp Accent.",
    transfer: {
      setting: "when building a brand palette for a school film festival",
      prompt:
        "Your design committee loves the restrained moody color plan of a classic Hitchcock movie poster—dominant charcoal-teal, secondary warm cream parchment, and tiny razor-sharp scarlet accents—and wants to adapt that proportional system for the school film festival graphics. How should you apply the reconstructed color plan?",
      choices: [
        "Cover sixty percent of the festival posters in blazing scarlet so the boldest focal accent attracts hallway viewers first.",
        "Keep muted charcoal-teal dominant, warm cream secondary for readable text zones, and tiny scarlet accents strictly for focal cues.",
        "Drop both the muted teal and warm cream grounds entirely and print crisp black typography strictly on plain white copy paper.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two students' reverse-engineered swatch boards of the National Park Travel Poster. Board 1 displays accurately muted hand-mixed gouache chips scaled proportionally (wide dusty slate-blue dominant, medium muted olive/brown secondaries, petite bright burnt-orange/ochre accents) with clear role labels. Board 2 glues five equal squares of unmixed neon construction paper (bright blue, lime green, orange, yellow, brown) with no role notes. Why does Board 1 prove deeper color analysis?",
      choices: [
        "Board 2 is cleaner because cut construction paper creates crisper edges than hand-mixed gouache swatches.",
        "Board 1 shows the student prefers cool colors over bright saturated advertising palettes.",
        "Board 1 accurately matches both the muted saturation/values of the source pigments and the proportional dominant-secondary-accent hierarchy powering the design.",
      ],
      correct: 2,
      rubric: {
        what: "reproducing an existing work's palette as mixed swatches and documenting dominant, secondary, and accent roles",
        notYet:
          "Matches hues loosely with unmixed bright tubes or treats every hue as equal without distinguishing dominant and accent roles.",
        partly:
          "Mixes close approximations of key hues, though either misjudges muted chroma/value or omits accurate proportional area and role labels.",
        yes:
          "Accurately mixes faithful hue, value, and chroma swatches from a target work and maps their proportional dominant, supporting, and accent roles clearly.",
      },
    },
  },

  "aivo.art.8.schedule-backwards-deadline": {
    materials:
      "project calendar strip, backward-planning milestone board, sticky date tabs, drying/curing buffer guide, and studio checkpoint tracker",
    teach:
      "Ambitious multi-week studio projects collapse in the final two days when artists plan forward vaguely ('I'll sketch for a while and see how long painting takes'). Working backward from the fixed exhibition or submission deadline eliminates last-minute panic and respects real physical studio constraints—like acrylic varnish curing, ceramic slow drying plus kiln schedules, or print drying overnight before signing. Start on the final due date and anchor dated checkpoints in reverse order—exhibition mount/documentation, final refinements, drying buffer, core studio execution, midway critique, material tests, and concept thumbnails—so every stage owns a realistic, protected slot.",
    guided: {
      prompt:
        "Your framed acrylic-and-collage capstone is due for hallway hanging on Friday, May 22. Acrylic varnish needs 24 hours to dry before framing, and you want two class days for final touch-ups after peer critique. Working backward from May 22, where should final varnishing and peer critique sit?",
      choices: [
        "Schedule peer critique on May 21 afternoon and apply wet varnish on the morning of May 22 right before hanging.",
        "Anchor framing/hanging on May 22, varnish drying on May 20–21, final touch-ups on May 18–19, and peer critique no later than May 15.",
        "Spend May 1 through May 20 testing rough thumbnail sketches and paint the entire final board on May 21.",
      ],
      correct: 1,
      hint: "Count backward from May 22 leaving non-negotiable dry time before framing and real revision sessions after peer critique.",
    },
    practice: {
      prompt:
        "While backward-scheduling a ceramic sculpture due on October 30, Sam checks the kiln calendar: glaze firing takes 2 days, bisque firing takes 2 days, and bone-dry greenware drying takes 5 days. What is the latest realistic date Sam must finish all wet clay construction?",
      choices: [
        "October 29, leaving one full evening for drying, bisque firing, glazing, and final glaze firing.",
        "October 27, assuming a desktop fan dries thick slabs safely inside twelve hours.",
        "No later than October 20–21 so slow covered drying, bisque, glazing session, and glaze firing all fit safely without cracking.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each backward-planned studio checkpoint to its practical timing safeguard.",
      pairs: [
        [
          "Place framing, archival labeling, and portfolio photography one full day before exhibition opening",
          "Prevents wet paint smudges or rushed crooked crops on deadline morning",
        ],
        [
          "Schedule peer critique at least three work sessions prior to final finish",
          "Leaves genuine studio time to act on useful feedback",
        ],
        [
          "Build explicit drying, curing, or kiln-firing buffer days into the calendar",
          "Honors physical material timelines that cannot be compressed",
        ],
        [
          "Lock thumbnail approval and material tests during Week 1",
          "Prevents endless concept switching from swallowing execution weeks",
        ],
      ],
    },
    check: {
      prompt:
        "Halfway through a four-week project, an illness causes you to miss two studio days right before your midway checkpoint. How does having a dated backward schedule help you respond calmly instead of abandoning quality?",
      choices: [
        "Seeing the remaining fixed buffers and checkpoints lets you adjust scope realistically—such as simplifying a repetitive background border—while still protecting critique and drying gates.",
        "A missed checkpoint cancels the entire calendar, meaning you should stop tracking dates until submission day.",
        "You should skip the drying buffer and pack wet artwork straight into presentation sleeves to recover two days.",
      ],
      correct: 0,
    },
    reteach:
      "Think of backward scheduling like planning an airport departure: you do not leave your house whenever you feel ready and hope the plane waits—you start at takeoff time and subtract boarding, security, check-in, and drive time in reverse until your front-door departure time pops out unmistakably. In the art studio, takeoff is exhibition day, and security lines are non-negotiable physical waits like clay drying, print curing, kiln firing, and peer critique. Counting backward turns vague wishful timing into calm, achievable checkpoints.",
    transfer: {
      setting: "when coordinating a collaborative hallway mural",
      prompt:
        "Four eighth graders must unveil a painted hallway mural panel at the Spring Arts Assembly on Thursday, April 16. Primer needs 1 day to dry, grid transfer takes 1 day, layered painting takes 5 school days, critique/adjustments take 2 days, and protective matte sealing needs 1 day. Working backward, which launch plan keeps the unveiling stress-free?",
      choices: [
        "Work back at least ten full school days from April 16—priming by April 2, transferring grid April 3, painting April 6–10, critiquing/refining April 13–14, and sealing April 15.",
        "Start priming the mural board on Monday, April 13 and ask all four teammates to skip drying intervals between coats.",
        "Spend ten full days painting fine background details first and apply white primer on April 15 evening.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Compare two eighth-grade project schedules for a five-print relief edition due Friday, November 13. Plan A counts backward from Nov 13: Nov 12 sign/number/archive dry prints; Nov 10–11 pull edition + dry flat overnight; Nov 9 proof block & refine registration jig; Nov 4–6 carve linoleum safely; Nov 2–3 finalize high-contrast transfer sketch. Plan B writes: 'Nov 2–11 work on art; Nov 12 print everything and turn in.' Why does Plan A demonstrate sound backward scheduling?",
      choices: [
        "Plan B offers better creative spontaneity by avoiding rigid dated expectations.",
        "Plan A anchors realistic dated milestones backward from the deadline, honoring proofing, drying, and editioning gates while tracking steady progress.",
        "Plan A spends excessive time on carving because linoleum blocks require only twenty minutes total.",
      ],
      correct: 1,
      rubric: {
        what: "working backward from a deadline to set realistic dated studio checkpoints and meet them",
        notYet:
          "Works without dated milestones or packs proofing, drying, critique, and final execution into the final studio session.",
        partly:
          "Lists sequential steps with dates, though omits physical material buffers (drying, firing, critique revision) or misses checkpoints without adjusting plan.",
        yes:
          "Maps realistic dated checkpoints backward from the finish date—incorporating proofing, critique, and material drying buffers—and monitors progress to meet each gate.",
      },
    },
  },

  "aivo.art.8.shift-emotional-register": {
    materials:
      "digital image editor (saturation and contrast/curves sliders) or paired painted studies, identical source cityscape or portrait image, tonal histogram reference card, and emotional-register documentation log",
    teach:
      "Even without altering hue family or drawing a single new line, tuning just two optical levers—saturation (color intensity/purity) and contrast (the spread between brightest lights and deepest darks)—radically transforms an image's emotional register. High saturation paired with punchy high contrast radiates kinetic spectacle, confrontation, or vibrant pop energy; low desaturated color paired with low soft contrast produces dreamy nostalgia, hushed fog, or quiet resignation; near-desaturated tones paired with stark noir high contrast evoke gritty tension and psychological drama. Documenting exact adjustments beside side-by-side variations turns intuitive tweaking into deliberate visual storytelling.",
    guided: {
      prompt:
        "Using one identical photograph of a rain-slicked neighborhood basketball court at dusk, a student creates Version B by pulling saturation down by 70 percent (leaving faint dusty color) while pushing contrast strongly upward so deep blacks crunch against gleaming wet highlights. How does Version B shift the emotional register compared with a balanced natural original?",
      choices: [
        "It transforms the court into a lighthearted, sunny carnival atmosphere bursting with playful energy.",
        "It dissolves all dramatic depth into a gentle pastel nursery illustration.",
        "It steers the mood into stark, moody film-noir tension—gritty, solitary, and cinematically charged.",
      ],
      correct: 2,
      hint: "Pair what low desaturated color does (draining cheerfulness) with what high punchy contrast does (heightening stark dramatic tension).",
    },
    practice: {
      prompt:
        "You paint two acrylic variations of the same coastal lighthouse. Variation 1 compresses all tones into soft mid-values (low contrast) and grays every hue gently with its complement (low saturation). Variation 2 pairs crisp bright highlights against deep shadows (high contrast) using pure vivid cadmiums and ultramarines (high saturation). Which emotional pairing accurately matches Variations 1 and 2?",
      choices: [
        "Variation 1 evokes quiet, hazy reminiscence and calm stillness; Variation 2 radiates crisp vigor, urgency, and electric immediacy.",
        "Variation 1 evokes explosive alarm and fierce danger; Variation 2 evokes sleepy winter boredom.",
        "Both variations convey the exact same emotional register because the lighthouse silhouette remained identical.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each saturation-and-contrast adjustment profile applied to one baseline portrait to its resulting emotional register.",
      pairs: [
        [
          "Low saturation + Low soft contrast",
          "Quiet, nostalgic, hushed, or dreamlike melancholy",
        ],
        [
          "Low saturation + High stark contrast",
          "Gritty, austere, suspenseful noir drama",
        ],
        [
          "High saturation + High crisp contrast",
          "Electric, bold, celebratory, or confrontational energy",
        ],
        [
          "High saturation + Low flat contrast",
          "Playful graphic pop or stylized poster flatness",
        ],
      ],
    },
    check: {
      prompt:
        "A classmate wants to shift a cheerful midday subway photograph into a quiet, wistful memory of leaving home, so they drag both the saturation slider and the contrast slider all the way up to +100%. Why does the resulting edit fight their intended wistful mood?",
      choices: [
        "Digital contrast sliders cannot adjust photographs exposed indoors beneath overhead fluorescent subway lights.",
        "Maxing saturation and contrast delivers loud visual punch rather than the muted hues and soft compression of quiet memory.",
        "Wistful scenes rely on rotating the frame upside down rather than adjusting tonal contrast or color purity.",
      ],
      correct: 1,
    },
    reteach:
      "Picture saturation and contrast as two independent audio dials shaping one photograph or painting: Saturation is 'Color Volume' (whisper-muted grays ↔ shouting neon purity), and Contrast is 'Dramatic Punch' (soft dreamy mist ↔ razor-sharp light-and-dark shock). Turning both dials down wraps an image in quiet fog and memory; turning color volume down while cranking dramatic punch up gives you classic detective-film suspense; turning both dials up turns the exact same street corner into an electric graphic poster. Log exact before-and-after recipes so you can summon any emotional register on command.",
    transfer: {
      setting: "when color-grading a student short film still",
      prompt:
        "Your media-arts group shoots a flashback scene in the school courtyard that needs to feel distinctly distant and bittersweet compared with the crisp, present-day scenes. Which saturation-and-contrast adjustment visually separates the flashback immediately?",
      choices: [
        "Push saturation to maximum neon green and add harsh razor-sharp pure black shadows across every face.",
        "Leave saturation and contrast completely untouched and add giant flashing text reading 'FLASHBACK' over every frame.",
        "Lower saturation gently toward muted dusty tones and soften contrast slightly so harsh shadows lift into airy, faded memory.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Examine a student's three-panel digital/painted series using one identical bicycle-in-alleyway composition: Panel 1 (Baseline neutral); Panel 2 (Saturation -65%, Contrast -40%) documented as 'hazy stillness and fading nostalgia'; Panel 3 (Saturation -75%, Contrast +60%) documented as 'sharp urban suspense and isolation.' Which critique evaluates the series accurately?",
      choices: [
        "Holding composition fixed while independently varying saturation and contrast clearly demonstrates and documents how each optical combination reshapes emotional register.",
        "Panels 2 and 3 look too similar because both lowered saturation, proving contrast has zero effect on emotional mood.",
        "The student should have replaced the bicycle with a roaring storm cloud in Panel 3 to communicate suspense properly.",
      ],
      correct: 0,
      rubric: {
        what: "adjusting saturation and contrast on one image and documenting how emotional register changes",
        notYet:
          "Alters random elements or applies uncontrolled sliders without noticing or documenting clear differences in mood.",
        partly:
          "Produces visible saturation or contrast variations on one image, though documentation names only the slider setting without analyzing the shifted emotional register.",
        yes:
          "Deliberately tunes saturation and contrast across controlled variations of one image and documents clearly how each combination reshapes viewer emotion.",
      },
    },
  },

  "aivo.art.8.show-range-sequence": {
    materials:
      "curated 6-to-8-work capstone portfolio archive, mini thumbnail storyboard index cards, portfolio pacing map (Opener -> Breadth & Dialogue -> Closer), and viewer-journey reflection card",
    teach:
      "An eighth-grade capstone portfolio does two curatorial jobs at once: demonstrating genuine range across media, subjects, or approaches, and guiding the viewer through a deliberate sequence rather than dumping pieces in random pile order. Experienced curators choreograph a portfolio like an album tracklist or exhibition gallery—opening with an unmistakable attention-grabbing work that sets your voice, pairing contrasting media or moods smoothly in the middle so pieces converse without clashing awkwardly, and closing on a resonant, memorable capstone that lingers after the viewer turns the last page.",
    guided: {
      prompt:
        "You select six strong eighth-grade works showing breadth across graphite perspective, ceramic joinery, vibrant acrylic color study, stark charcoal abstraction, relief printmaking, and digital typography. Which sequencing strategy creates the strongest intentional viewer journey?",
      choices: [
        "Open with a commanding anchor piece, alternate contrasting media thoughtfully through the middle, and close on your most resonant capstone.",
        "Place your weakest experimental warmup first so every subsequent artwork looks progressively smoother by comparison across the slides.",
        "Arrange all six finished artworks strictly in alphabetical order by digital filename regardless of visual pacing or emotional flow.",
      ],
      correct: 0,
      hint: "Think about how an audience experiences first impressions, visual variety through the middle, and the final lasting note.",
    },
    practice: {
      prompt:
        "A student assembles an eight-piece eighth-grade portfolio showcasing breadth: seven nearly identical graphite manga headshots plus one charcoal sphere. Why does this selection fall short of showing portfolio range?",
      choices: [
        "Graphite figure sketches and stylized portraits are excluded from middle-school capstone reviews under gallery policy.",
        "Seven nearly identical headshots in one medium repeat one habit instead of proving versatility across media and problems.",
        "Eight resolved pieces is far too narrow a count to represent a student's studio range across a full school year.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each portfolio-sequencing decision to its curatorial impact on the viewer.",
      pairs: [
        [
          "Lead slide featuring a commanding, crisp high-craft piece",
          "Establishes immediate artistic authority and draws reviewers in",
        ],
        [
          "Alternating intimate monochrome drawings with luminous color paintings and tactile 3D sculpture photos",
          "Demonstrates breadth while keeping visual rhythm lively across turns",
        ],
        [
          "Placing two related thematic works side by side in contrasting media (linocut beside clay)",
          "Highlights conceptual depth and material versatility in dialogue",
        ],
        [
          "Ending with a resonant, resolved capstone piece",
          "Leaves a lasting, cohesive final impression as the portfolio closes",
        ],
      ],
    },
    check: {
      prompt:
        "Before finalizing a digital slide portfolio, why is laying printed mini-thumbnails out on a single tabletop and physically shuffling their order so valuable?",
      choices: [
        "Shuffling thumbnails automatically increases the pixel resolution of every digital photograph.",
        "Printing miniature copies guarantees every piece converts smoothly into identical vertical rectangles.",
        "Seeing the full arc simultaneously exposes abrupt visual clashes, repetitive stretches, and stronger pairing rhythms before locking the final sequence.",
      ],
      correct: 2,
    },
    reteach:
      "Think of sequencing a capstone portfolio like designing a museum tour—you never hide the most exciting hall behind a janitor's closet or force visitors through five identical gray rooms in a row. First gather works that prove your breadth across distinct media, subjects, and visual problems. Then arrange miniature thumbnails on your desk and test the viewer's emotional walk: Does Piece 1 hook attention immediately? Do middle pairings spark fresh visual contrasts instead of repeating? Does the final work land like a confident closing chord?",
    transfer: {
      setting: "when hanging a class end-of-year showcase wall",
      prompt:
        "Your art pod hangs six varied artworks—two quiet monochrome ink landscapes, two bright expressive acrylic portraits, one relief print edition, and one sculptural relief—along one continuous library gallery wall. Which wall sequence uses deliberate visual pacing?",
      choices: [
        "Cluster both quiet ink pieces tightly together on the far left and crowd all bright acrylic paintings onto the right corner.",
        "Open with a striking portrait, weave quiet ink and relief works across the center for rhythm, and close with the bold sculpture.",
        "Tape each work straight onto the wall in whichever accidental order students arrive through the library doorway that morning.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two students' six-slide capstone portfolios and curatorial notes. Portfolio 1 spans charcoal abstraction, ceramic form, two-point ink interior, relief print, color-shifted digital study, and mixed-media portrait—sequenced deliberately from a punchy tonal opener through lively media contrasts to a conceptually rich closing piece, with brief notes explaining the planned arc. Portfolio 2 stacks six unsequenced watercolor flowers photographed in arbitrary folder order. Why does Portfolio 1 meet the Grade 8 benchmark?",
      choices: [
        "Portfolio 2 demonstrates stronger discipline because focusing exclusively on watercolor flowers eliminates media distraction.",
        "Portfolio 1 includes digital slides, which always score higher than traditional watercolor paintings.",
        "Portfolio 1 demonstrates genuine range across media and visual problems while sequencing viewer encounters intentionally from strong opener to resonant closer.",
      ],
      correct: 2,
      rubric: {
        what: "curating works that demonstrate artistic range and sequencing them purposefully for the viewer",
        notYet:
          "Collects repetitive works in one narrow mode or orders pieces randomly with no attention to viewer pacing or arc.",
        partly:
          "Includes varied media or subjects, though sequence order feels arbitrary or lacks a clear opening, middle rhythm, and closing intent.",
        yes:
          "Selects resolved works demonstrating genuine breadth across media or subjects and sequences them deliberately—articulating how the planned order shapes the viewer's journey.",
      },
    },
  },

  "aivo.art.8.vary-concept-approaches": {
    materials:
      "three-column concept ideation sheet, divergent brainstorming cards (literal narrative, symbolic metaphor, formal abstraction), varied format thumbnails, and material pairing notes",
    teach:
      "Most artists fall in love with the very first visual idea that pops into their head—yet the first idea is usually the most predictable cliché shared by half the room. Generating three visually distinct planned approaches to one theme or inquiry question breaks autopilot thinking and expands creative ownership. For a single theme like 'Belonging,' Approach 1 might be an intimate realistic interior scene (narrative observation); Approach 2 might be an oversized ceramic vessel woven from contrasting mismatched clay ribbons (tactile symbolic sculpture); Approach 3 might be an abstract print series of interlocking geometric shapes shifting from isolated clusters to unified rhythm (nonrepresentational graphic design). Divergent planning ensures you choose your strongest visual vehicle rather than settling for your first reflex.",
    guided: {
      prompt:
        "Your guiding studio inquiry question is: 'How does technology reshape human attention?' A classmate sketches three thumbnails: Thumbnail 1 draws a teenager holding a glowing smartphone in a bedroom; Thumbnail 2 draws the exact same teenager holding the exact same smartphone sitting on a park bench; Thumbnail 3 changes the phone case color from blue to red. Why do these three thumbnails fail to represent three visually different conceptual approaches?",
      choices: [
        "Contemporary smartphones and handheld screens are off-limits subjects inside middle-school fine-art portfolios.",
        "All three repeat the same literal phone-holding image with minor tweaks instead of testing distinct visual strategies.",
        "Divergent studio planning strictly requires inventing three completely unrelated inquiry questions on separate topics.",
      ],
      correct: 1,
      hint: "Real conceptual divergence changes the visual language itself—such as narrative staging, symbolic distortion, sculptural metaphor, or nonrepresentational pattern—not just a shirt or wall color.",
    },
    practice: {
      prompt:
        "To answer the single thematic prompt 'Borders and Bridges,' Sofia plans: (1) a dramatic two-point perspective charcoal drawing looking down a misty pedestrian footbridge; (2) a suspended paper-cutout shadow sculpture casting overlapping bridge shadows across two separate gallery walls; and (3) a nonrepresentational triptych of fractured dark ink grids gradually linking through warm gold thread. What does Sofia's trio demonstrate?",
      choices: [
        "Conceptual indecision caused by switching her central inquiry theme across three disconnected assignments before starting.",
        "Over-reliance on traditional charcoal architectural sketching at the expense of expressive color painting and illustration.",
        "True divergent planning—translating one shared question into realistic drawing, shadow sculpture, and abstract stitched metaphor.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each planned visual approach to the inquiry theme 'Urban Nature Surviving in Concrete' with its conceptual mode.",
      pairs: [
        [
          "Close-up realistic watercolor documenting dandelion roots splitting a weathered sidewalk curb",
          "Direct observational realism",
        ],
        [
          "Ceramic sculpture of a cracked gray concrete sneaker overflowing with glazed emerald fern fronds",
          "Symbolic surrealist metaphor",
        ],
        [
          "Nonrepresentational linocut pitting rigid cold dark geometric grids against bursting organic curved lines",
          "Pure formal abstraction",
        ],
        [
          "Redrawing the same sidewalk dandelion three times with green, yellow, and orange markers",
          "Minor color variation rather than distinct conceptual approach",
        ],
      ],
    },
    check: {
      prompt:
        "Why do professional illustrators, architects, and studio artists regularly sketch three radically different conceptual routes before investing weeks in final fabrication?",
      choices: [
        "Comparing distinct lenses exposes clichéd first impulses and reveals which visual vehicle communicates the idea strongest.",
        "Commercial clients routinely purchase and exhibit all three finished full-scale artworks regardless of studio budget limits.",
        "Splitting studio hours across three unrelated themes simultaneously guarantees every sculpture finishes ahead of exhibition day.",
      ],
      correct: 0,
    },
    reteach:
      "Think of translating one theme into three distinct approaches like answering one big question through three totally different lenses: Lens 1 (Literal Witness—what real-world moment shows this plainly?), Lens 2 (Symbolic Metaphor—what unexpected object, scale distortion, or material pairing captures this poetically?), and Lens 3 (Pure Visual Structure—how could abstract rhythm, space, or sculptural form embody this without recognizable scenery?). Moving through all three lenses pushes past the obvious cliché so your chosen final direction carries genuine surprise.",
    transfer: {
      setting: "for a community climate-awareness campaign",
      prompt:
        "A youth climate showcase invites proposals answering the theme 'Rising Tides.' Your team wants three genuinely distinct visual proposals before voting on the mural concept. Which trio offers true conceptual breadth?",
      choices: [
        "A: street-level watercolor of flooded stoops; B: driftwood-and-resin relief map; C: graphic poster with a tiny paper house atop a giant geometric wave.",
        "A: bright cerulean ocean wave painted in wide horizontal landscape; B: identical wave rotated vertically; C: pale teal wave angled across a diagonal.",
        "A: realistic portrait of a humpback whale diving; B: realistic portrait of an Arctic polar bear on ice; C: realistic painting of a smoky mountain fire.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Inspect two students' concept boards for the single question 'What makes a space feel safe?' Student X plans: (1) a warm-lit charcoal interior looking out a rain-streaked window, (2) a hand-built protective ceramic cocoon vessel opening softly at the center, and (3) a mixed-media textile quilt combining family garment swatches in gentle concentric arcs. Student Y draws three nearly identical cartoons of a padlock on a bedroom door. Which evaluation identifies Student X's conceptual skill?",
      choices: [
        "Student Y stays better focused because repeating a familiar padlock keeps the safety message uniform across drafts.",
        "Student X translates one question across three distinct visual modes: observational drawing, 3D form, and textile metaphor.",
        "Student X drifted off the prompt because physical security can only be communicated cleanly through locks and doors.",
      ],
      correct: 1,
      rubric: {
        what: "translating one theme or inquiry question into three visually distinct planned conceptual approaches",
        notYet:
          "Repeats one cliché image with tiny cosmetic tweaks or abandons the central theme altogether across unrelated doodles.",
        partly:
          "Generates two noticeably distinct visual approaches to the theme, though the third repeats an earlier layout or visual strategy closely.",
        yes:
          "Develops three genuinely divergent, coherent visual approaches (varying framing, metaphor, medium, or abstraction) that each illuminate one shared theme powerfully.",
      },
    },
  },

  "aivo.art.8.weigh-inspiration-appropriation": {
    materials:
      "four historical and contemporary borrowing case dossiers, ethics evaluation criteria chart (Permission & Attribution, Cultural Context & Sacredness, Power & Reciprocity, Creative Transformation), and structured deliberation sheet",
    stimulus:
      "Borrowing Ethics Case Dossiers — Case 1: A non-Indigenous fast-fashion brand prints sacred ceremonial regalia motifs from a specific Native nation onto mass-produced novelty sneakers with zero permission, zero attribution, and zero benefit to the originating community. Case 2: A middle-school ceramicist studies historical Japanese kintsugi gold-lacquer repair philosophy through documented museum essays and an invited local ceramic artist's workshop, credits the tradition openly in their artist statement, and creates an original stoneware bowl exploring personal healing without claiming traditional mastery.",
    teach:
      "Artists across history have always learned from one another, yet not all artistic borrowing is ethically equivalent. Middle-school artists distinguish respectful inspiration from harmful cultural appropriation using clear, stated criteria rather than guesswork: (1) Context and significance—is the source an open shared technique or a sacred, restricted ceremonial emblem belonging to a specific community? (2) Attribution and consent—does the maker credit the originating culture honestly and honor community protocols? (3) Power and reciprocity—is an outsider profiting from or flattening a marginalized community's heritage without dialogue or respect? (4) Authentic transformation—does the new work genuinely study and engage the idea thoughtfully rather than copying exoticized stereotypes?",
    guided: {
      prompt:
        "Compare Case 1 and Case 2 in the Borrowing Ethics Case Dossiers above using stated ethical criteria. Which analysis accurately distinguishes the two cases?",
      choices: [
        "Both cases are equally unethical because studio artists must never engage visual traditions originating outside their immediate household.",
        "Both cases count as harmless inspiration because historical motifs enter the open public domain whenever a new maker redraws them.",
        "Case 1 appropriates sacred motifs for profit without consent or credit, while Case 2 shows respectful inspiration via study, credit, and original work.",
      ],
      correct: 2,
      hint: "Weigh all four criteria across both dossiers: sacredness/context, consent/attribution, power/profit, and genuine learning.",
    },
    practice: {
      prompt:
        "An eighth grader admires traditional West African Adinkra stamped cloth symbols while researching geometric printmaking and wants to engage the tradition respectfully in a school textile project. Which studio approach upholds ethical inspiration criteria?",
      choices: [
        "Research Adinkra history, credit Akan artisans openly, and invent original personal stamps inspired by visual proverbs rather than copying sacred signs.",
        "Copy sacred royal funeral emblems directly onto decorative party napkins without researching their meaning or crediting where the symbols originated.",
        "Redraw traditional Adinkra motifs neatly on linoleum blocks and claim in the exhibition statement that they invented every geometric sign from scratch.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each artistic borrowing criterion to the ethical question it guides a studio artist to ask.",
      pairs: [
        [
          "Is this motif a sacred ceremonial symbol restricted to specific elders or an open shared studio technique?",
          "Cultural context and sacredness",
        ],
        [
          "Did I research the originating community accurately and credit the artists or tradition transparently?",
          "Attribution and honest acknowledgment",
        ],
        [
          "Who benefits—and could an outsider commercializing this imagery exploit or stereotype a marginalized community?",
          "Power dynamics and reciprocity",
        ],
        [
          "Am I deeply studying underlying visual principles to build something original rather than pasting superficial costume tropes?",
          "Meaningful study and transformation",
        ],
      ],
    },
    check: {
      prompt:
        "Why is applying stated, transparent ethical criteria more constructive during art-history discussions than relying on a snap 'never borrow anything' or 'everything is fair game' rule?",
      choices: [
        "Stated criteria keep cultural discussions brief enough to finish during studio cleanup without reading primary artist essays.",
        "Stated criteria navigate nuance—honoring cross-cultural learning and attribution while spotting when decontextualized copying harms.",
        "Stated criteria verify that only museum curators possess enough historical authority to weigh artistic borrowing choices.",
      ],
      correct: 1,
    },
    reteach:
      "Think of the line between respectful inspiration and appropriation like the difference between being an invited, attentive guest at someone's table versus sneaking into their family heirloom chest to sell souvenirs. Respectful inspiration listens deeply, learns the history and boundaries (knowing when something is sacred or off-limits), names and honors the source openly, and translates broad artistic principles into honest original work. Appropriation strips away context, erases credit, flattens living culture into trend costume, or profits off heritage that isn't yours to take. Checking four calm questions—Context, Credit, Consent/Power, and Transformation—keeps your creative practice both curious and accountable.",
    transfer: {
      setting: "when designing a school theater poster",
      prompt:
        "The school drama club stages a contemporary adaptation of a folk tale originating in Oaxaca, Mexico, and asks you to design the hallway poster. How can you apply borrowing ethics responsibly in your poster research and design?",
      choices: [
        "Paste generic tourist clip-art found on an uncredited template site so hallway passersby recognize a stereotype right away.",
        "Remove every reference to Oaxaca from the poster credits so audiences assume the middle-school club invented the folk tale.",
        "Study authentic Oaxacan printmakers respectfully, consult primary sources, credit the tradition accurately, and design original art.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Examine a student's case-study verdict on two mural proposals: Proposal A hires local Diné (Navajo) weaver-artists as paid co-designers and credits community stories on a civic mural; Proposal B lets an outside ad agency slap sacred sandpainting imagery onto a soda billboard with zero consultation or attribution. The student concludes Proposal A exemplifies respectful collaboration/inspiration while Proposal B exemplifies harmful appropriation—citing consent, sacred context, attribution, and reciprocity. Why is this assessment rigorous?",
      choices: [
        "It applies explicit, consistent ethical criteria—sacredness, permission, credit, and community reciprocity—rather than vague guesswork.",
        "It argues that murals are always ethical while commercial billboards are always inappropriate regardless of imagery.",
        "It dismisses all cross-cultural artistic exchange as impossible in modern public spaces.",
      ],
      correct: 0,
      rubric: {
        what: "distinguishing respectful inspiration from cultural appropriation using case studies and stated criteria",
        notYet:
          "Treats all artistic borrowing identically or relies on snap assumptions without applying explicit cultural, attribution, or context criteria.",
        partly:
          "Identifies clear cases of inspiration versus appropriation intuitively, though cites only one partial criterion such as credit while overlooking sacred context or power.",
        yes:
          "Evaluates borrowing case studies thoughtfully against stated criteria—cultural context/sacredness, attribution, consent/reciprocity, and genuine transformation.",
      },
    },
  },

  "aivo.art.8.write-formal-analysis": {
    materials:
      "unfamiliar museum artwork reproduction (label withheld initially), four-stage Feldman formal-analysis scaffold (Description -> Analysis -> Interpretation -> Evaluation), visual-evidence checklist, and editing guide",
    stimulus:
      "Unfamiliar Work Prompt — 'Nocturne Courtyard' (oil on panel, 24×30 in.): Deep indigo brick walls enclose three sides of a narrow alley; a lone slanted rectangle of warm amber light falls across wet cobblestones from an unseen upper window on the left; a single empty wooden chair sits angled squarely inside that golden patch, casting a stretched dark shadow toward the shadowed doorway on the right; smooth thin glazes build translucent dusk sky while thick textured strokes crust the sunlit brick.",
    teach:
      "A structured formal analysis—often modeled on Edmund Feldman's four-stage framework—guides a reader logically through an unfamiliar artwork without skipping steps or leaping blindly to unsupported opinions. Stage 1 (Description) inventories strictly verifiable facts: subject, medium, scale, shapes, colors, and placement. Stage 2 (Analysis) examines how those elements interact through principles like focal emphasis, contrast, spatial recession, and texture hierarchy. Stage 3 (Interpretation) synthesizes that visual evidence into a plausible reading of mood, theme, or narrative meaning. Stage 4 (Evaluation) delivers a reasoned judgment of how effectively the formal construction achieves its expressive impact.",
    guided: {
      prompt:
        "Using the 'Nocturne Courtyard' stimulus above, which excerpt correctly models Stage 1 (Description) cleanly before moving into analysis or interpretation?",
      choices: [
        "Indigo brick walls frame a wet alley where slanted amber light hits an empty chair, casting a long shadow toward a dark doorway.",
        "This unforgettable nocturnal masterpiece brilliantly exposes how cold modern architecture abandons city residents in silent despair.",
        "The artist's sharp warm-cool complementary contrast and heavy impasto glazing skillfully force attention onto the poignant chair.",
      ],
      correct: 0,
      hint: "Stage 1 Description sticks strictly to neutral, undeniable visual inventory—saving contrast mechanics for Analysis, symbolism for Interpretation, and verdicts for Evaluation.",
    },
    practice: {
      prompt:
        "In an essay analyzing 'Nocturne Courtyard', Maya has just finished Stage 1 Description. Which paragraph properly executes Stage 2 (Analysis) by examining how visual elements and design principles operate together?",
      choices: [
        "I would rate this panel nine out of ten overall because moody midnight-blue courtyard scenes always look striking in museum galleries.",
        "Warm thickly painted amber light against smooth indigo shadows isolates the chair as focal point while its stretched shadow points right.",
        "Perhaps the empty wooden chair belonged to an elderly watchmaker who hurried upstairs after hearing mysterious footsteps down the wet street.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each excerpt from a formal analysis of 'Nocturne Courtyard' to its exact Feldman stage.",
      pairs: [
        [
          "An oil-on-panel scene showing dark indigo walls, wet cobblestones, an empty chair, and an unseen upper-left light source.",
          "Stage 1: Description",
        ],
        [
          "Complementary warm amber against cool indigo plus thick-versus-thin brushwork lock focal emphasis onto the lit chair.",
          "Stage 2: Analysis",
        ],
        [
          "The empty chair poised inside fading light beside an open shadowy doorway evokes quiet anticipation or recent departure.",
          "Stage 3: Interpretation",
        ],
        [
          "The painting succeeds powerfully because restrained color temperature and crisp light geometry sustain emotional tension without melodrama.",
          "Stage 4: Evaluation",
        ],
      ],
    },
    check: {
      prompt:
        "Why does moving sequentially from Description -> Analysis -> Interpretation -> Evaluation make an evaluation of an unfamiliar artwork dramatically more credible than opening immediately with your final verdict?",
      choices: [
        "Art historians strictly prohibit middle-school writers from stating personal interpretive readings until college seminars.",
        "Four-stage essays automatically reach triple the paragraph length required for professional museum exhibition catalogs.",
        "Grounding interpretation and evaluation in prior visual facts and formal mechanics proves every claim grows from the work.",
      ],
      correct: 2,
    },
    reteach:
      "Think of formal analysis as climbing four sturdy studio steps in order without leaping over the middle two. Step 1 (Description): 'What is literally in front of my eyes?' (pure inventory). Step 2 (Analysis): 'How are the parts engineered to steer my eye?' (contrast, balance, rhythm, brushwork, space). Step 3 (Interpretation): 'Given that visual machinery, what mood, story, or question does the work evoke?' Step 4 (Evaluation): 'How compellingly do those choices carry out the piece's power?' Climbing all four steps in order transforms a hunch about an unfamiliar work into an airtight visual essay.",
    transfer: {
      setting: "when reviewing an unfamiliar exhibition piece",
      prompt:
        "On a field trip, you stand before a striking contemporary sculpture with its wall plaque temporarily missing: twisted blackened steel beams cradle a glowing, paper-thin translucent porcelain bowl suspended inches above the concrete floor. Which note sequence builds a complete formal analysis?",
      choices: [
        "Record a decisive verdict immediately—'This expresses fragile hope and deserves a perfect ten!'—then photograph the gallery room.",
        "Inventory steel and porcelain placement (Description), analyze dark-weight vs. glow contrast (Analysis), infer vulnerability (Interpretation), and judge impact (Evaluation).",
        "Skip close visual note-taking during the gallery visit and look up the sculptor's recent auction prices and biography online afterward.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two eighth-grade formal analyses of 'Nocturne Courtyard'. Essay A opens with an objective inventory of walls, wet cobbles, amber light, and empty chair; next analyzes warm-cool contrast, diagonal shadow lines, and impasto-versus-glaze texture; next interprets quiet anticipation of an absent figure; and closes by evaluating how disciplined light control achieves poignant atmosphere. Essay B opens 'This painting is depressing and amazing,' guesses a long fictional detective plot about a missing jewel, and never mentions brushwork or light contrast. Why does Essay A fulfill formal analysis?",
      choices: [
        "Essay B shows stronger creative range by inventing an engaging fictional mystery extending beyond the painted alleyway borders.",
        "Essay A avoids forming any interpretive claim or final verdict so the essay stays strictly inside neutral visual description.",
        "Essay A moves cleanly from Description through Analysis and Interpretation to Evaluation, anchoring every claim in visual proof.",
      ],
      correct: 2,
      rubric: {
        what: "composing a structured formal analysis of an unfamiliar artwork moving from description to evaluation",
        notYet:
          "Jumps straight to unsupported opinion or fictional storytelling without describing observable features or analyzing formal mechanics.",
        partly:
          "Includes two or three analysis stages clearly, though blends subjective guesses into initial description or omits linking evaluation back to visual evidence.",
        yes:
          "Progresses logically through Description, Analysis, Interpretation, and Evaluation of an unfamiliar work, anchoring every interpretive and evaluative claim in concrete visual evidence.",
      },
    },
  },
};
