/**
 * Wave 2 bespoke skill-lesson source for shard `art` (51 Grades 3–5 NCAS
 * creative-arts skills).
 *
 * Compiled by `scripts/curriculum/k12-9-wave2-lesson-packs.mjs` into:
 *   - `creative-arts-g3-lessons-fall-2026.ts` (18 Grade 3 skills)
 *   - `creative-arts-g4-lessons-fall-2026.ts` (17 Grade 4 skills)
 *   - `creative-arts-g5-lessons-fall-2026.ts` (16 Grade 5 skills)
 */

export const lessons = {
  // =========================================================================
  // GRADE 3 (18 skills)
  // =========================================================================

  "aivo.art.3.ask-wondering-question": {
    materials:
      "peer artwork display mats, two-part critique sentence frames, sticky notes, and AAC question-starter cards",
    teach:
      "Respectful studio critique helps a fellow artist think more deeply about their own work instead of telling them what to change. Start with one specific compliment tied to a visible choice—such as bold brush texture, layered shapes, or clear color contrast—so the artist knows what stood out. Then follow with an open 'I wonder' question that invites the artist's intention without steering them toward one preferred answer. Students can share both parts aloud, in writing, with sticky notes, or using AAC question cards.",
    guided: {
      prompt:
        "Your partner painted a nocturnal fox standing under a tall pine tree using dark indigo washes and bright white speckles for stars. Which comment combines a specific visible compliment with an open wondering question?",
      choices: [
        "Your white speckled stars make the indigo sky feel deep, and I wonder what mood you want the fox to show in this scene?",
        "Your painting looks super neat, and you should erase the pine tree to paint a sunny meadow instead.",
        "I like your picture a lot, and I wonder why you did not outline the fox in thick neon marker?",
      ],
      correct: 0,
      hint: "Look for a comment that names a visible detail first and then asks an open question that leaves creative decisions up to the artist.",
    },
    practice: {
      prompt:
        "During a gallery walk, you inspect a classmate's cardboard relief of a coral reef built with corrugated strips and painted turquoise ridges. Which response offers a grounded observation and a respectful open inquiry?",
      choices: [
        "That sculpture is cool, and I think you need to glue glitter across every shell before display.",
        "The corrugated cardboard ridges add crisp depth to the coral, and I wonder how you plan to treat the open water space around it?",
        "Your coral reef looks fine, and I wonder if you can start over using modeling clay so it feels heavier?",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each studio comment card to the critique category that accurately describes it.",
      pairs: [
        [
          "The curved chalk lines around the bicycle wheels create a lively sense of motion.",
          "Specific compliment",
        ],
        [
          "I wonder what time of day you imagined when you picked those pale peach clouds?",
          "Open wondering question",
        ],
        [
          "I think you should cover the whole background in bright orange paint right now.",
          "Prescriptive command",
        ],
        [
          "Your work is nice and pretty.",
          "Vague praise without visual detail",
        ],
      ],
    },
    check: {
      prompt:
        "A peer shares an ink-and-watercolor study of a desert tortoise via their display board and invites feedback. Which AAC card pairing follows the compliment-plus-wondering protocol?",
      choices: [
        "Card 1: This looks great! Card 2: Could you add two palm trees beside the rocks?",
        "Card 1: I like turtles too. Card 2: Why did you leave so much empty sand on the left?",
        "Card 1: The patterned hexagons on the shell draw my eye right away. Card 2: I wonder what story you see happening just outside the frame?",
      ],
      correct: 2,
    },
    reteach:
      "Think of a helpful peer critique like two studio tools working side by side: a spotlight and a doorway. The spotlight shines on one exact detail you can point to—like crisp cut edges, repeating dots, or layered paper colors—instead of saying only 'good job.' The doorway is an 'I wonder' question that opens conversation about the artist's ideas, rather than sneaking in a bossy command disguised as a question. Whether you speak, write, or select symbol cards, keeping both tools respectful lets the artist stay in charge of their artwork.",
    transfer: {
      setting: "at a hallway exhibition critique",
      prompt:
        "Another third-grade class hangs paper-collage self-portraits along the library corridor with sticky-note feedback boards beside each piece. You notice one portrait uses torn magazine strips to build dramatic shadow along one cheek. Which note belongs on their board?",
      choices: [
        "The torn paper strips build clear shading along your cheek, and I wonder what kinds of patterned paper you explored while choosing the background?",
        "Your portrait is awesome, and I wonder if you would switch the green shirt to purple so it matches the frame?",
        "I noticed you used magazine paper, and next time you ought to trim every piece with scissors instead of tearing.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two classmates prepare critique cards for a clay owl sculpture. Jordan writes, 'I wonder if you could paint the wings brighter blue so it looks happier?' Priya writes, 'The carved feather lines give the wings strong texture, and I wonder whether you want the glaze to keep those grooves dark or bright?' Why does Priya's card better demonstrate the studio goal?",
      choices: [
        "Priya uses longer art words and avoids mentioning color anywhere in her sentence.",
        "Priya names a concrete carved feature and asks an open question that invites the sculptor's own decision.",
        "Priya guarantees the sculptor will finish glazing the clay owl before the class display opens.",
      ],
      correct: 1,
      rubric: {
        what: "offering a specific visual compliment paired with an open I-wonder question",
        notYet:
          "Offers only general praise or gives a directive telling the peer what to fix without pointing to a visible choice.",
        partly:
          "Names a visible choice or asks a question, but either skips one part or phrases the question to push one preferred change.",
        yes:
          "Pairs a compliment tied to an observable studio choice with an open wondering question that honors the artist's intention via speech, writing, cards, or AAC.",
      },
    },
  },

  "aivo.art.3.blend-value-scale": {
    materials:
      "graphite pencils (HB, 2B, 6B), five-step value scale templates, paper blending stumps, kneaded erasers, and drawing paper",
    teach:
      "Value measures how light or dark a tone appears, and controlling graphite pressure lets you build a smooth five-step value scale from bare white paper (Step 1) to the darkest attainable pencil tone (Step 5). Each patch should look evenly filled with no scratchy streaks, and every step should be clearly darker than the patch before it. Once you build your five-step scale, you can map at least three of those tones onto a drawing—such as a pear, mug, or folded ribbon—so light and shadow make flat shapes feel dimensional.",
    guided: {
      prompt:
        "You are building a five-box pencil value strip from Step 1 (bare paper) to Step 5 (deepest graphite). Boxes 3 and 4 currently look almost identical in medium gray. What is the best next studio adjustment?",
      choices: [
        "Erase Box 1 completely and press hard inside Box 2 until it turns charcoal black.",
        "Layer smooth, controlled pencil strokes in Box 4 and Box 5 so each step gets evenly darker than Box 3.",
        "Outline every box border with a thick red marker to separate the gray shades.",
      ],
      correct: 1,
      hint: "Check the middle-to-dark jumps: each box needs to step gradually darker without repeating the same gray twice.",
    },
    practice: {
      prompt:
        "After finishing a five-step graphite scale, Maya sketches a ceramic pitcher lit from the left side and marks her scale boxes 1, 3, and 5 to track where she used those values. Where should she place Step 1 and Step 5 on the pitcher?",
      choices: [
        "Step 5 on the bright rim facing the lamp and Step 1 along the deepest shaded base.",
        "Step 3 evenly across the entire pitcher while saving Step 1 and Step 5 only for the border.",
        "Step 1 on the brightest highlight facing the lamp and Step 5 inside the darkest shadow area.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pencil handling technique to the value-scale step it produces on drawing paper.",
      pairs: [
        ["Leave clean untouched paper with no graphite added", "Step 1: White"],
        ["Glide a pencil lightly on its side with feather-soft pressure", "Step 2: Light gray"],
        ["Build two smooth overlapping layers with steady medium pressure", "Step 3: Mid-gray"],
        ["Layer dense crosshatched graphite firmly until the paper tooth fills", "Step 5: Deepest dark"],
      ],
    },
    check: {
      prompt:
        "Inspect a student's graphite drawing of stacked wooden blocks alongside their five-step value strip. What evidence shows they successfully transferred their value scale into the drawing?",
      choices: [
        "The top, front, and shaded side planes clearly match three distinct steps from their scale, and the matching patches are marked.",
        "Every block face is outlined in heavy dark pencil while all interior surfaces stay blank white paper.",
        "The student shaded all three visible faces of every block with the exact same light gray pressure.",
      ],
      correct: 0,
    },
    reteach:
      "Picture your pencil pressure like a volume dial numbered 1 through 5. Level 1 is silent—completely bare white paper—and Level 5 is full rich graphite built up in calm, overlapping layers rather than gouging the sheet in one harsh pass. Hold the pencil slightly farther back for Levels 2 and 3 so your strokes stay airy and even, then gently smooth small gaps with a paper stump or tissue. When you draw an object afterward, pick at least three numbers from your dial—one light, one middle, one dark—so viewers can immediately read where the light lands.",
    transfer: {
      setting: "in a botanical sketchbook study",
      prompt:
        "During a science-and-art walk, you draw a large pinecone in pencil to show how its scales overlap in sunlight. How can your five-step value scale make the overlapping scales readable?",
      choices: [
        "Press Step 5 equally across every scale so the pinecone becomes one flat dark silhouette.",
        "Place Step 1 or Step 2 on the sunlit tips, Step 3 across the middle faces, and Step 4 or Step 5 tucked beneath overlapping edges.",
        "Draw only thin outlines in Step 2 and skip shading so the page stays bright.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Leo evaluates his five-step pencil value strip before starting a still-life drawing. His patches read: Box 1 bare paper, Box 2 faint even gray, Box 3 medium even gray, Box 4 streak-filled dark gray with white gaps, Box 5 rich smooth black. Which revision prepares his scale best?",
      choices: [
        "Leave Box 4 streaky so it contrasts with the neat boxes beside it.",
        "Darken Box 2 until it matches Box 3 so both look smooth.",
        "Fill the white gaps in Box 4 with light circular graphite strokes so it sits smoothly between Box 3 and Box 5.",
      ],
      correct: 2,
      rubric: {
        what: "blending an even five-step pencil value scale and applying at least three steps in a drawing",
        notYet:
          "Produces fewer than three distinguishable gray levels or leaves uneven scribbles without linking tones to a drawing.",
        partly:
          "Creates a five-step strip with two adjacent steps nearly identical, or applies only two values in the companion drawing.",
        yes:
          "Blends five internally even, ordered value steps from bare paper to darkest graphite and clearly applies and marks at least three steps in a drawing.",
      },
    },
  },

  "aivo.art.3.brainstorm-star-choice": {
    materials:
      "four-quadrant thumbnail sheets, Idea Bank graphic organizer, sticky star labels, pencils, and AAC idea cards",
    teach:
      "Strong artists rarely settle on the very first picture that pops into their head. Brainstorming at least three genuinely different ideas—changing the subject, viewpoint, or artistic approach—gives you options to compare before investing time in a final work. Once your three or more sketches or list notes are on the page, place a star beside the idea you want to build and tie your reason directly to the project prompt. You can explain your starred pick through a quick sketch note, written sentence, spoken explanation, or AAC selection.",
    guided: {
      prompt:
        "The class prompt asks for a poster celebrating a local neighborhood helper using clear foreground action. You sketched: (1) a library book cart from overhead, (2) a crossing guard raising a stop sign at street level with children walking behind, and (3) a baker sliding warm loaves from an oven up close. Why does this sheet show strong brainstorming?",
      choices: [
        "All three sketches repeat the exact same person standing in the exact same pose.",
        "Every sketch is fully colored and framed before any planning decisions occur.",
        "The three sketches explore distinct subjects, camera angles, and approaches to the same prompt.",
      ],
      correct: 2,
      hint: "Compare how much the three plans differ in who appears, what action happens, and where the viewer stands.",
    },
    practice: {
      prompt:
        "For a ceramic tile prompt requiring an ocean creature with bold surface texture, Sam draws three ideas: a smooth silhouette of a dolphin, a spiny sea urchin seen from above with carved bumps, and a tiny distant whale spout. Which starred choice and reason best match the prompt?",
      choices: [
        "Star the close-up sea urchin because its radiating spines directly showcase bold surface texture on a square tile.",
        "Star the tiny whale spout because it uses the fewest clay tools and leaves the tile mostly flat.",
        "Star the smooth dolphin silhouette because dolphins are the first animal that came to mind.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each student's planning note to whether it shows varied brainstorming or repeating one idea.",
      pairs: [
        [
          "Sketch 1: bird's-eye garden map; Sketch 2: worm's-eye sunflower stem; Sketch 3: close-up bee wings",
          "Three distinct approaches",
        ],
        [
          "Sketch 1: red house; Sketch 2: blue house with same roof; Sketch 3: yellow house with same roof",
          "Minor color swap of one idea",
        ],
        [
          "Starred Idea 2 because the towering stem fits the prompt's tall vertical banner",
          "Prompt-tied selection reason",
        ],
        [
          "Starred Idea 1 simply because it was drawn in Box 1 first",
          "Unexplained habit pick",
        ],
      ],
    },
    check: {
      prompt:
        "A prompt asks students to design a stamp honoring seasonal weather change using simple cut-paper shapes. Which set of brainstormed list entries gives three truly distinct directions?",
      choices: [
        "1. One falling maple leaf; 2. One falling oak leaf; 3. One falling birch leaf",
        "1. Split sun-and-snowflake circle; 2. Tree changing from green buds to bare branches; 3. Raindrops turning into blooming tulips",
        "1. Big umbrella; 2. Medium umbrella; 3. Small umbrella",
      ],
      correct: 1,
    },
    reteach:
      "When you brainstorm for an art project, imagine trying on three completely different pairs of glasses before deciding how to look at the prompt. If Idea 1 is a front view of a playground slide, push Idea 2 to a close-up of sneakers climbing the ladder, and push Idea 3 to a patterned map of the whole park from above. Changing ONLY the paint color does not count as a fresh idea. After you have three truly different sketches or notes, put a star on the winner and finish the sentence: 'I picked this one because it meets the prompt by...'",
    transfer: {
      setting: "planning a school garden sign",
      prompt:
        "The art club is asked to design a weatherproof wooden sign showing where herbs grow in the school courtyard, visible from across the path. After sketching three distinct layouts, which reason best justifies starring the bold silhouette-and-arrow layout?",
      choices: [
        "Its tiny pencil botanical notes look fancy when held two inches from your nose.",
        "It uses eleven different pastel chalk colors that wash away in rain.",
        "Its high-contrast herb silhouettes and directional arrow read clearly from across the courtyard path.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Devon needs to create a mixed-media collage about 'A Place That Feels Calm.' Before choosing, Devon drafts three sketches: a sunlit window ledge with a houseplant, a rainy bus window with blurred streetlamps, and a quiet library corner seen through stacked bookshelves. What final step completes the planning task?",
      choices: [
        "Star one sketch and link that pick to a specific prompt goal, such as how stacked bookshelves frame a quiet, sheltered corner.",
        "Throw away the two unpicked sketches immediately so nobody sees the brainstorm process.",
        "Combine every object from all three sketches into one crowded page without starring a choice.",
      ],
      correct: 0,
      rubric: {
        what: "brainstorming three or more distinct art ideas and starring one with a prompt-linked reason",
        notYet:
          "Produces only one idea or repeats the same subject and composition with minor color changes, without stating why a pick was chosen.",
        partly:
          "Creates three sketches that vary slightly, or stars a choice using only personal preference without connecting to the project prompt.",
        yes:
          "Generates at least three meaningfully different ideas in sketch or list form, stars one pick, and explains how it fulfills a prompt requirement via text, speech, sketch-notes, or AAC.",
      },
    },
  },

  "aivo.art.3.complete-twelve-wheel": {
    materials:
      "red, yellow, and blue tempera paints, twelve-sector wheel templates, mixing palettes, water cups, brushes, and color-label cards",
    teach:
      "A twelve-part color wheel expands the classic six-color wheel by adding six intermediate—also called tertiary—colors between every neighboring primary and secondary hue. You start with the three primaries (red, yellow, blue) and mix the three secondaries (orange, green, violet). Then you blend each primary with the secondary right beside it to create red-orange, yellow-orange, yellow-green, blue-green, blue-violet, and red-violet—always naming the primary color first. Careful small adjustments keep every step visibly distinct around the entire circle.",
    guided: {
      prompt:
        "On a twelve-sector red-yellow-blue wheel, you just painted the yellow sector and the green sector two spaces over. Which intermediate hue belongs in the empty wedge right between yellow and green?",
      choices: [
        "Yellow-green, mixed by adding a small touch of green (or blue) into yellow",
        "Red-violet, mixed by combining red with dark purple paint",
        "Blue-orange, mixed by stirring orange and blue together",
      ],
      correct: 0,
      hint: "Look at the two neighbors on either side of that wedge and always name the primary color first.",
    },
    practice: {
      prompt:
        "While filling the twelve-sector wheel, Elena mixes equal scoops of blue and violet, then realizes her blue-violet swatch looks nearly identical to pure violet. How should she adjust the mixture so the wheel shows even steps?",
      choices: [
        "Stir in a generous scoop of bright yellow paint to lighten the swatch.",
        "Leave both wedges identical because neighboring wheel hues cannot look different.",
        "Add a small amount of primary blue to shift the mixture clearly between pure blue and violet.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pair of neighboring wheel colors to the intermediate color that sits directly between them.",
      pairs: [
        ["Red + Orange", "Red-orange"],
        ["Yellow + Orange", "Yellow-orange"],
        ["Blue + Green", "Blue-green"],
        ["Red + Violet", "Red-violet"],
      ],
    },
    check: {
      prompt:
        "A student labels a twelve-part wheel clockwise starting at the top: Red, Red-Orange, Orange, [blank], Yellow, Yellow-Green, Green. Which hue correctly fills the blank wedge?",
      choices: [
        "Red-violet",
        "Yellow-orange",
        "Blue-green",
      ],
      correct: 1,
    },
    reteach:
      "Think of a twelve-part color wheel like a clock face with twelve evenly spaced hours. The three primary paints sit at 12 (Red), 4 (Yellow), and 8 (Blue), and the three secondary paints sit halfway between them at 2 (Orange), 6 (Green), and 10 (Violet). Every remaining odd number holds an intermediate mix made from its two next-door neighbors—for example, Hour 1 sits between Red and Orange, so it is Red-Orange. Test a tiny dab on scrap paper next to both neighbors before painting the wedge; if it looks too close to one side, nudge it slightly toward the other.",
    transfer: {
      setting: "organizing a classroom paint station",
      prompt:
        "Your art class is labeling twelve squeeze bottles of tempera paint in wheel order for a mural project. The bottles for Blue and Green are set on the tray with one unlabeled teal bottle between them. Which label keeps the twelve-part wheel accurate?",
      choices: [
        "Blue-green, because it bridges primary blue and secondary green on the wheel",
        "Green-orange, because green sits next to orange on a paint tray",
        "Yellow-violet, because teal contains every color on the wheel",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Inspect a completed twelve-sector RYB wheel where every wedge is painted smoothly: Red, Red-Orange, Orange, Yellow-Orange, Yellow, Yellow-Green, Green, Blue-Green, Blue, Blue-Violet, Violet, and then a second bright Orange where Red-Violet belongs. What exact fix restores the twelve-part wheel?",
      choices: [
        "Swap pure Yellow and pure Blue so all cool colors stay on the left.",
        "Paint black over the extra Orange wedge so only eleven sectors remain.",
        "Remix the twelfth sector from Red and Violet so Red-Violet bridges Violet smoothly back to Red.",
      ],
      correct: 2,
      rubric: {
        what: "mixing and ordering all six intermediate hues on a twelve-part color wheel",
        notYet:
          "Places fewer than three intermediate mixes or positions mixtures between non-adjacent hues on the wheel.",
        partly:
          "Mixes most intermediate hues correctly, but two neighboring sectors blend together visually or one pair is placed out of order.",
        yes:
          "Mixes all six intermediate colors from adjacent primary-secondary pairs and arranges all twelve sectors in clear, discernible steps around the RYB wheel.",
      },
    },
  },

  "aivo.art.3.draw-digitally-basics": {
    materials:
      "classroom tablet or computer with drawing software, stylus or touch/switch input, brush-size guide card, and file-naming checklist",
    teach:
      "Digital drawing tools offer studio controls that behave differently from paper and crayons. Changing brush width lets you lay down broad areas of sky or foliage with a wide brush and crisp edges, faces, or lettering with a fine brush. When an accidental stroke lands in the wrong place, the Undo command reverses just that recent step cleanly without ruining the rest of the image. Finally, saving with a clear, descriptive file name—such as `marcus_lighthouse_g3` instead of `untitled_4`—ensures you can find and reopen your work in the next session.",
    guided: {
      prompt:
        "While painting a digital mountain scene on your tablet, you use a wide brush for the sky, switch to a thin brush for pine branches, and accidentally drag a black line straight across the moon. What is the cleanest way to recover from that unintended mark?",
      choices: [
        "Close the app without saving and rebuild the entire mountain scene from scratch.",
        "Tap Undo immediately to remove the stray black stroke while keeping the sky and moon intact.",
        "Cover the whole top half of the screen with giant white scribbles.",
      ],
      correct: 1,
      hint: "Look for the digital tool built specifically to step back one unintended action cleanly.",
    },
    practice: {
      prompt:
        "Amara finishes a digital drawing of a red barn with wide grass strokes and fine fence rails. She wants to reopen it next Thursday to add clouds. Which file name makes it easiest to locate in the class folder?",
      choices: [
        "amara_red_barn_landscape",
        "img_0094827_final_asdf",
        "new_drawing_untitled",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each digital studio goal to the tool or action that accomplishes it.",
      pairs: [
        ["Fill the broad ocean backdrop quickly and evenly", "Wide brush size"],
        ["Add tiny window frames and rigging lines on a sailboat", "Narrow brush size"],
        ["Reverse a stray mark made one moment ago", "Undo command"],
        ["Ensure you can locate and reopen your work next week", "Save with a descriptive file name"],
      ],
    },
    check: {
      prompt:
        "You are checking a classmate's digital studio checklist before closing the laptops. Which list shows all three Grade 3 digital drawing essentials completed?",
      choices: [
        "Used one medium brush only, painted over every mistake in gray, saved as `file1`.",
        "Switched between wide and narrow brushes, left an accidental smudge across the sky, forgot to save.",
        "Used thick sky strokes and thin branch details, used Undo to clear a stray dot, and saved as `diego_autumn_park`.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a digital canvas as a studio desk with three helpful buttons right beside your hand. Button 1 is Brush Size—slide it wide to block in big shapes like hills or walls, and slide it narrow for eyelashes, bricks, or whiskers. Button 2 is Undo, your calm time machine that removes one accidental tap without smearing your hard work. Button 3 is Save As, where you write your name and subject—like `lin_cactus_study`—so your artwork never gets lost in a sea of `Untitled` icons.",
    transfer: {
      setting: "designing a digital book-fair bookmark",
      prompt:
        "Your teacher asks you to draw a digital bookmark for the school book fair with a bold colored border and tiny star icons inside. Which workflow uses digital controls thoughtfully?",
      choices: [
        "Set a single wide brush for both the border and tiny stars, then save it as `abc`.",
        "Use a wide brush for the bold border, switch to a fine brush for the stars, tap Undo if a star slips, and save as `nora_bookfair_bookmark`.",
        "Restart a blank file whenever a star shifts slightly off center, and leave the file unsaved on screen.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Toby opens the class art folder to resume a digital turtle drawing from last week, but sees six files named `pic1` through `pic6` and notices all strokes in his drawing are the exact same thick width. What two habits would strengthen his next digital drawing?",
      choices: [
        "Vary brush sizes between broad shapes and fine details, and save under a clear name like `toby_sea_turtle`.",
        "Turn the tablet brightness all the way down and delete every previous file in the folder.",
        "Keep one thick brush for every part and avoid using Undo even when stray lines appear.",
      ],
      correct: 0,
      rubric: {
        what: "using multiple brush widths, undo recovery, and descriptive file naming in a digital drawing",
        notYet:
          "Uses a single brush size throughout, restarts or scribbles over mistakes instead of using Undo, or saves without a recognizable file name.",
        partly:
          "Demonstrates two of the three controls (such as varying brush size and saving clearly) but needs support with Undo or reopening the file.",
        yes:
          "Creates a digital drawing using at least two brush widths, recovers from an unintended mark with Undo, and saves and reopens the file using a clear descriptive name.",
      },
    },
  },

  "aivo.art.3.frame-with-viewfinder": {
    materials:
      "cardstock L-shaped or rectangular viewfinders, still-life tabletop objects, reproduction landscape prints, and sketching pencils",
    teach:
      "A viewfinder is a small rectangular window cut from cardstock—or a digital crop rectangle—that helps you test different framings of a scene before your pencil ever touches the page. Moving the viewfinder closer zooms in on one focal subject and trims distracting clutter; sliding it left or right shifts where edges crop the scene. Testing at least two crops lets you compare which boundaries frame your chosen focal subject best, and then carry those exact edges onto your drawing paper.",
    guided: {
      prompt:
        "You set up a still life of a bright sunflower in a striped mug sitting beside three messy paint buckets and a cardboard box. Holding up a paper viewfinder, which framing strategy strengthens your focus on the sunflower and mug?",
      choices: [
        "Back far away so the messy paint buckets, empty wall, and half the classroom door fill the frame.",
        "Point the viewfinder straight at the blank floor tiles underneath the table.",
        "Move the viewfinder closer until the sunflower and striped mug fill the window comfortably while the messy buckets stay cropped outside.",
      ],
      correct: 2,
      hint: "A viewfinder lets you choose what stays inside the picture border and what distracting clutter gets left outside.",
    },
    practice: {
      prompt:
        "Before drawing a school courtyard bench surrounded by flowering shrubs, Kai tests Crop A (wide view showing trash cans and empty pavement) and Crop B (closer view framing the wooden bench curving toward the flowers). After picking Crop B, what should Kai do next?",
      choices: [
        "Draw everything from Crop A anyway so nothing in the courtyard feels left out.",
        "Keep the exact edges of Crop B as the borders of the drawing paper, even where a shrub branch extends off the edge.",
        "Shrink the bench into a tiny postage-stamp sketch in the very bottom corner of the sheet.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each viewfinder adjustment to the compositional effect it creates inside your rectangle.",
      pairs: [
        ["Hold the viewfinder closer to the subject", "Zooms in on the focal object and trims clutter"],
        ["Hold the viewfinder farther back", "Includes more surrounding setting and space"],
        ["Rotate the viewfinder vertically (portrait)", "Fits tall subjects like a lighthouse or standing tree"],
        ["Rotate the viewfinder horizontally (landscape)", "Fits wide scenes like a bridge or horizon line"],
      ],
    },
    check: {
      prompt:
        "While exploring a complex garden photograph with a paper viewfinder, why do artists test at least two different crops before committing to a drawing?",
      choices: [
        "Because comparing two frames reveals which boundaries emphasize the intended focal subject most clearly.",
        "Because every viewfinder breaks after one single glance through the opening.",
        "Because classroom rules forbid drawing anything that fits inside a vertical rectangle.",
      ],
      correct: 0,
    },
    reteach:
      "Imagine your paper viewfinder is a camera screen without a battery. Hold it up, close one eye if that feels comfortable, and glide the window slowly across the table or photograph. Notice what touches the top, bottom, left, and right edges of the window! Try one wide frame and one close-up frame, then ask: 'Which window makes my main subject unmistakable?' Once you choose, treat the four borders of your drawing paper like the exact four cardboard edges of your viewfinder—if a leaf exits the right side of the window, let your drawn leaf exit the right edge of your paper too.",
    transfer: {
      setting: "photographing a ceramic bowl for a portfolio",
      prompt:
        "You are taking a digital photo of your finished clay bowl for the school art showcase, and the tablet shows the crop rectangle before saving. Which framing carries your viewfinder skill into photography?",
      choices: [
        "Leave half the cluttered art cart and a backpack strap inside the frame so the bowl looks tiny.",
        "Tilt the frame so the top half of the bowl is cut off while showing mostly empty ceiling.",
        "Adjust the crop rectangle so the clay bowl is cleanly framed as the clear focal subject with distracting tabletop clutter trimmed away.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Mina tests two paper-viewfinder crops of a tabletop stack of antique brass bells and books. In Crop 1, the tallest brass bell is tiny in the middle of a vast bare table. In Crop 2, the brass bell and corner of an open book fill the frame with an interesting diagonal edge. Which decision shows purposeful viewfinder framing?",
      choices: [
        "Choose Crop 1 because empty bare table takes less time to shade with pencil.",
        "Choose Crop 2 because testing both crops showed that its closer boundaries showcase the brass bell and book clearly, then map those edges onto her page.",
        "Discard the viewfinder and invent a completely unrelated spaceship from imagination.",
      ],
      correct: 1,
      rubric: {
        what: "testing multiple viewfinder crops and transferring the chosen frame into a drawing",
        notYet:
          "Draws the whole cluttered scene without using the viewfinder to evaluate or select picture boundaries.",
        partly:
          "Looks through a viewfinder once or identifies a focal subject, but loses track of those edges when transferring to paper.",
        yes:
          "Compares at least two viewfinder crops, selects the stronger framing for an intended focal subject, and carries those boundaries consistently into the drawing.",
      },
    },
  },

  "aivo.art.3.grow-pattern-unit": {
    materials:
      "pattern strip templates, shape stamps or cut-paper tiles in two sizes, colored markers, and unit-bracket cards",
    teach:
      "A visual pattern becomes much more sophisticated when its repeating unit—such as AAB or ABB—changes two properties at the same time, like shape AND size, or shape AND color. For example, in an AAB unit changing shape and size, 'A' could be a large triangle and 'B' a small circle, creating: large triangle, large triangle, small circle—repeated at least three full times. Drawing a bracket beneath one complete repeating unit lets you verify that BOTH properties repeat consistently from start to finish.",
    guided: {
      prompt:
        "Look at this border design: [large blue square, small red circle, small red circle] [large blue square, small red circle, small red circle] [large blue square, small red circle, small red circle]. Which description accurately names the unit structure and two changing properties?",
      choices: [
        "An ABB repeating unit that changes both shape (square/circle) and size (large/small)",
        "An ABAB unit where only the color shifts while every shape stays identical",
        "A random collage with no predictable repeating unit at all",
      ],
      correct: 0,
      hint: "Count how many items appear before the sequence starts over, and spot two features that change between item A and item B.",
    },
    practice: {
      prompt:
        "Mateo builds an AAB pattern that changes shape and size: A = tall diamond, B = short oval. He writes: tall diamond, tall diamond, short oval | tall diamond, tall diamond, short oval | tall diamond, [missing], short oval. What belongs in the missing spot to keep both properties consistent?",
      choices: [
        "A short oval so the third repeat changes into ABB",
        "A tall diamond so the third AAB unit repeats both shape and size accurately",
        "A giant star to surprise the viewer at the end",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each patterned tile strip to the structure label that describes it.",
      pairs: [
        ["Big triangle, big triangle, tiny square (×3)", "AAB unit changing size and shape"],
        ["Wide green leaf, narrow yellow dot, narrow yellow dot (×3)", "ABB unit changing shape and color"],
        ["Medium blue circle, medium blue circle, medium blue circle (×3)", "Single repeating element (no change)"],
        ["Large chevron, small spiral, large chevron, small spiral (×3)", "AB unit changing size and shape"],
      ],
    },
    check: {
      prompt:
        "Jada creates an ABB border changing orientation (vertical vs. horizontal) and shape (rectangle vs. oval): vertical rectangle, horizontal oval, horizontal oval. After three full repeats, how can she check her pattern accurately?",
      choices: [
        "Erase the last two repeats so only one group of three stays on the page.",
        "Count only the total number of shapes without looking at whether they are vertical or horizontal.",
        "Draw a bracket under each three-item group and verify that every group starts with one vertical rectangle followed by two horizontal ovals.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a two-property pattern like a marching band beat where two instruments change together. In an AAB beat, Part A happens twice and Part B happens once—for instance, big hexagon, big hexagon, tiny teardrop. Before you stamp or draw the next repeat, put a little pencil bracket under your first three-shape unit and read BOTH jobs out loud or tap their symbols: 'Big + hexagon, big + hexagon, tiny + teardrop.' Checking both properties inside every bracket keeps your design rhythmic and accurate across the whole border.",
    transfer: {
      setting: "designing a woven paper placemat border",
      prompt:
        "You are printing a fabric-inspired border along the top and bottom of a paper placemat using an AAB unit that changes shape and size. Which sequence completes three full repeats cleanly?",
      choices: [
        "Large sun, small moon, small moon | large sun, small moon, small moon | large sun, small moon",
        "Large sun, large sun, small moon | large sun, large sun, small moon | large sun, large sun, small moon",
        "Large sun, large sun, large sun | small moon, small moon, small moon",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Inspect this student border intended as an ABB pattern changing shape and size: [small star, large triangle, large triangle] [small star, large triangle, small triangle] [small star, large triangle, large triangle]. Where did one of the two properties slip, and how should it be fixed?",
      choices: [
        "The second repeat used a small triangle in its final slot instead of a large triangle; enlarging that shape restores consistent shape-and-size repetition.",
        "The border has too many repeats and should stop right after the first large triangle.",
        "Every small star should be replaced with a large triangle so the border becomes all identical shapes.",
      ],
      correct: 0,
      rubric: {
        what: "creating and verifying a repeating AAB or ABB pattern that coordinates two visual properties",
        notYet:
          "Arranges shapes without a consistent repeating unit or changes only one attribute across the sequence.",
        partly:
          "Creates an AAB or ABB unit changing two properties, but drops one property during a repeat or stops before three full repeats.",
        yes:
          "Constructs at least three complete repeats of an AAB or ABB unit with two clear changing properties, brackets the unit, and confirms both attributes recur consistently.",
      },
    },
  },

  "aivo.art.3.layer-three-grounds": {
    materials:
      "landscape layering boards, cut-paper silhouette shapes (trees, houses, hills, clouds), depth-sequence arrows, and glue sticks",
    teach:
      "Landscape artists build believable space by organizing a scene into three distinct distance zones: foreground (closest to the viewer, near the bottom), middle ground (central zone between near and far), and background (farthest zone near the horizon and sky). Overlapping reinforces this depth clearly—for instance, a foreground fence rail crossing in front of a middle-ground barn, which in turn blocks part of a distant background mountain ridge. Marking the sequence from nearest to farthest helps viewers travel smoothly into the scene.",
    guided: {
      prompt:
        "In a cut-paper desert collage, you want a prickly-pear cactus in the foreground, a winding trail and adobe house in the middle ground, and mesas under clouds in the background. Which layering order shows all three grounds clearly?",
      choices: [
        "Glue the mesas right across the bottom edge so they cover the cactus completely.",
        "Place the mesas highest in the back, overlap the adobe house in front of the mesa base, and overlap the large cactus in front of the house near the bottom edge.",
        "Line up the cactus, adobe house, and mesas side by side in one flat horizontal row with no touching edges.",
      ],
      correct: 1,
      hint: "Objects closer to you sit lower and overlap parts of the objects farther behind them.",
    },
    practice: {
      prompt:
        "Look at a watercolor harbor painting: a dark wooden dock post rises along the bottom edge, overlapping a mid-sized sailboat in the center water, while the sailboat's white sail overlaps a pale lighthouse on the distant headland. Which element belongs to the middle ground?",
      choices: [
        "The dark wooden dock post touching the bottom edge",
        "The distant pale lighthouse on the far headland",
        "The mid-sized sailboat sitting behind the dock post and in front of the lighthouse",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each scene element in a mountain-park drawing to its correct depth zone.",
      pairs: [
        ["Large wildflowers and trail sign overlapping the bottom edge", "Foreground"],
        ["Footbridge crossing a winding creek in the central band", "Middle ground"],
        ["Distant snow-capped peaks meeting the pale blue sky", "Background"],
        ["Large pine branch cutting across the distant footbridge", "Foreground overlap cue"],
      ],
    },
    check: {
      prompt:
        "A student draws a meadow with tall grass at the bottom, a red barn in the middle, and rolling blue hills at the top, yet none of the zones touch or overlap. What addition creates clear overlap cues connecting the three grounds?",
      choices: [
        "Let a few blades of foreground grass rise in front of the barn's lower wall, and let the barn's roof peak cross in front of the distant hills.",
        "Draw a thick black frame line separating the page into three separate rectangular boxes.",
        "Move the blue hills down to the bottom edge right beside the tall grass.",
      ],
      correct: 0,
    },
    reteach:
      "Picture a paper-theater stage with three cardboard curtains stacked from front to back. Curtain 1 (Foreground) sits closest to your nose at the bottom—big, bold, and overlapping whatever is behind it. Curtain 2 (Middle Ground) sits in the middle of the stage—medium-sized, tucked partly behind Curtain 1 while covering the bottom of Curtain 3. Curtain 3 (Background) stands farthest back near the top sky. When you test your cut-paper pieces before gluing, check at least two places where a nearer piece gently crosses over a farther piece.",
    transfer: {
      setting: "designing a cardboard diorama box",
      prompt:
        "For a history museum box diorama of a riverside trading village, how should you arrange your standing cardboard cutouts inside the shoebox to show three clear grounds?",
      choices: [
        "Tape every cutout flat against the very back wall so nothing overlaps anything else.",
        "Stand the distant hills against the very front opening so viewers peek around them to find the boats.",
        "Place a large canoe and reeds near the front opening, village lodges across the middle floor, and distant forest ridges along the back wall.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Elena marks arrows labeled 1 (nearest), 2 (middle), and 3 (farthest) on her orchard pastel drawing. Arrow 1 points to a wicker apple basket overlapping a tree trunk, Arrow 2 points to a row of apple trees overlapping the base of a distant silo, and Arrow 3 points to the silo against the sky. Why does her layout read at three depths?",
      choices: [
        "Because every object is drawn the exact same height across a straight bottom line.",
        "Because each zone holds distinct objects linked by consistent front-to-back overlap cues from basket to trees to distant silo.",
        "Because she colored the apple basket, tree row, and distant silo in the exact same pale tint.",
      ],
      correct: 1,
      rubric: {
        what: "arranging objects across foreground, middle ground, and background with consistent overlap cues",
        notYet:
          "Places all elements along a single baseline or omits one or more distance zones with no overlapping edges.",
        partly:
          "Includes objects in three vertical bands, but includes fewer than two consistent overlap cues or reverses a near/far overlap.",
        yes:
          "Builds distinct foreground, middle-ground, and background zones linked by at least two consistent overlap cues and identifies the near-to-far sequence.",
      },
    },
  },

  "aivo.art.3.link-materials-place": {
    materials:
      "verified museum artwork label cards, regional natural-resource maps, tactile sample swatches (clay, wool yarn, cedar bark strip, reed), and graphic organizers",
    teach:
      "Throughout history, artists have worked creatively with the natural materials available in their surroundings. Along river valleys rich in fine earth, potters shaped coiled clay jars; in cool mountainous grasslands where sheep or alpacas grazed, weavers spun warm wool into patterned textiles; in forested coastal regions, makers stripped flexible cedar bark or harvested wetland reeds for sturdy baskets. Reading a verified artwork label alongside a regional resource map lets you connect a real local material directly to a visible feature in the work—without making broad assumptions about all people from a region.",
    guided: {
      prompt:
        "A museum card shows a finely coiled geometric basket labeled 'Woven river-cane and willow basket, Southern Appalachian river valley.' Beside it, the resource map highlights abundant flexible cane growing along local streams. How does the local resource help explain a visible feature of the basket?",
      choices: [
        "The river valley had plenty of melt-down steel girders for welding thick walls.",
        "Local artists chose cane solely because no trees or plants grew anywhere near the valley.",
        "Flexible river cane growing along nearby streams could be split into flat strips that weave tightly into crisp geometric patterns.",
      ],
      correct: 2,
      hint: "Connect the natural plant shown on the resource map to the woven texture and pattern visible on the basket.",
    },
    practice: {
      prompt:
        "You examine a museum label for a hand-painted stoneware water jar from a desert mesa community where clay beds and mineral pigments occur locally. Which explanation links the verified resource directly to a visible detail?",
      choices: [
        "Locally dug clay could be shaped into thick rounded walls, and ground local iron-rich earth produced the reddish-brown painted lines.",
        "The jar's red lines prove the potters ordered synthetic neon acrylic paint from a modern factory.",
        "Desert artists never used clay because clay only forms inside frozen ocean glaciers.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each local natural material on the resource map to the documented artwork feature it enables.",
      pairs: [
        ["Riverbank clay deposits", "Coiled vessels with smooth burnished walls"],
        ["Highland sheep and alpaca fleece", "Soft spun yarn woven into warm striped textiles"],
        ["Coastal cedar inner bark", "Flexible folded strips forming waterproof hats and baskets"],
        ["Quarry limestone blocks", "Carved architectural reliefs with chiseled textures"],
      ],
    },
    check: {
      prompt:
        "Before claiming why an artwork from a verified label uses braided sweetgrass instead of carved marble, what evidence should you check first?",
      choices: [
        "Guess based on which material sounds most colorful in a storybook.",
        "Check the verified artwork label and regional resource map to confirm sweetgrass grew locally and examine how its flexible stems shaped the coiled stitches.",
        "Assume every artist in that entire continent only ever works with grass.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a resource map and an artwork label as puzzle pieces that click together. Step 1: Read the verified label to find out WHAT the object is made of and WHERE it was created—for example, wool yarn from an Andean highland workshop. Step 2: Check the map to see why that material was obtainable there, such as mountain pastures supporting alpaca herds. Step 3: Point to one visible feature on the artwork—like tight dyed woven stripes—and explain how that material made the feature possible.",
    transfer: {
      setting: "curating a local-history museum wall",
      prompt:
        "A regional heritage center asks third graders to write a short caption connecting a 19th-century birch-bark storage box from the northern Great Lakes to the surrounding forest map. Which caption is well-supported?",
      choices: [
        "Northern birch trees provided lightweight, water-resistant bark sheets that makers folded and stitched into tight curved containers.",
        "Makers in the northern forest avoided wood and bark because stone was lighter to carry on canoes.",
        "Birch bark was imported from tropical rainforests because no trees grow near northern lakes.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Rosa compares two verified museum cards: a soapstone animal carving from an Arctic coastal community and a glazed terracotta pitcher from a clay-rich Mediterranean valley. Which conclusion uses evidence accurately without stereotyping?",
      choices: [
        "Artists in both places could never trade materials or try any new medium later on.",
        "Terracotta clay is always better for making art than stone regardless of where an artist lives.",
        "In these two documented pieces, locally available stone and clay each enabled distinct visible surfaces—carved smooth planes in the Arctic figure and wheel-thrown curved walls in the valley pitcher.",
      ],
      correct: 2,
      rubric: {
        what: "linking an artwork's material to regional resources and explaining a visible feature using verified labels",
        notYet:
          "Names a material without connecting it to the resource map or makes unsupported generalizations about a culture.",
        partly:
          "Matches a material to its region on the map, but does not explain how that material enabled a visible artistic feature.",
        yes:
          "Uses a verified label and resource map to connect a local material to its availability and explains clearly how it shaped a visible detail via diagram, text, speech, or AAC.",
      },
    },
  },

  "aivo.art.3.name-keep-change": {
    materials:
      "finished student artworks, Keep-and-Change reflection slips, audio recorder or AAC reflection board, and colored dot stickers",
    teach:
      "Finishing an artwork is also the start of becoming a stronger artist on your next piece. When you pause to reflect, name one specific choice that worked well—your 'Keep'—and one feasible adjustment to try next time—your 'Change.' Both notes should point directly to a visible part of your finished piece, such as 'Keep: layering two greens made the pine needles look thick' and 'Change: leave a wider white border so the sky does not smear onto the mat.' Recording your reflection in writing, sketch-notes, voice audio, or AAC lets you carry that lesson forward.",
    guided: {
      prompt:
        "Looking at her finished paper-cut cityscape, Nia notices the bright yellow windows stand out crisply against the navy buildings, while two tiny chimney pieces curled up because only a dot of glue touched their corners. Which Keep-and-Change reflection ties both points to visible parts?",
      choices: [
        "Keep: pairing yellow windows against navy buildings gave crisp contrast. Change: spread glue smoothly to the edges of narrow chimney pieces next time.",
        "Keep: my picture is really awesome. Change: make the next art project much bigger and better.",
        "Keep: nothing worked at all. Change: never use paper or glue sticks again.",
      ],
      correct: 0,
      hint: "Both the 'Keep' and the 'Change' should point to an observable detail in the cityscape and a doable next step.",
    },
    practice: {
      prompt:
        "After painting a watercolor sunset, Omar taps two AAC reflection symbols to record a lesson for his next painting. Which pair gives an evidenced success and a realistic next-time step?",
      choices: [
        "Keep: I finished early. Change: buy a brand-new set of oil paints tomorrow.",
        "Keep: I like purple best. Change: stop painting skies altogether.",
        "Keep: blending orange into pink across the wet sky gave a smooth glow. Change: let the sky dry before painting the dark tree silhouettes so their branches stay crisp.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each studio reflection statement to the category that fits it best.",
      pairs: [
        [
          "Pressing darker graphite on the shaded mug side made the handle pop forward.",
          "Evidenced Keep",
        ],
        [
          "Next time I will sketch light guidelines first so my lettering fits without crowding the right edge.",
          "Feasible Change",
        ],
        [
          "Everything on my sheet looks super cool.",
          "General remark without a visible detail",
        ],
        [
          "Next time I will build a twenty-foot bronze statue in one afternoon.",
          "Unrealistic change",
        ],
      ],
    },
    check: {
      prompt:
        "Why does tying your 'Keep' and 'Change' notes to visible parts of a finished artwork help you grow as an artist?",
      choices: [
        "It proves your artwork needs to be thrown away before you begin a new piece.",
        "It tells you the exact technique to repeat and the exact concrete habit to adjust when starting your next project.",
        "It replaces the need to show your artwork during a classroom gallery walk.",
      ],
      correct: 1,
    },
    reteach:
      "Think of Keep-and-Change like packing a studio backpack for your next adventure. First, place a green dot sticker beside one spot in your finished artwork that worked well—maybe your even blended sky or your sturdy clay rim—and record what made it work so you 'Keep' that skill in your pack. Next, place a yellow dot beside one spot you want to improve next time—like spacing a pattern evenly or rinsing your brush before switching to yellow—and record one practical 'Change' you can actually try in the next studio session.",
    transfer: {
      setting: "preparing for a second printmaking session",
      prompt:
        "Yesterday your first foam relief print showed bold carved leaf veins, but the ink pooled thick in one corner and blurred the stem. Before rolling ink for today's print, which Keep-and-Change note guides your studio work?",
      choices: [
        "Keep: roll even thicker globs of ink across the whole plate. Change: carve shallower lines so less shows up.",
        "Keep: press lightly with one finger only. Change: discard the carved plate and use colored pencils instead.",
        "Keep: deep carved leaf veins printed cleanly. Change: roll a thinner, more even layer of ink with the brayer so the stem stays sharp.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Samira records an audio reflection after finishing a cardboard animal mask: 'My layered foil scales caught the light nicely along the forehead, and next time I will reinforce the strap holes with tape tabs before painting so they stay sturdy.' What makes Samira's reflection complete?",
      choices: [
        "Both the Keep and the Change point to specific visible features of her mask and name a clear, workable adjustment for next time.",
        "She spoke into a microphone instead of writing paragraphs on lined paper.",
        "She critiqued a classmate's mask rather than examining her own studio work.",
      ],
      correct: 0,
      rubric: {
        what: "recording one evidenced success and one feasible future adjustment tied to visible parts of a finished work",
        notYet:
          "Offers only vague judgments ('good' or 'bad') without linking either point to a visible element or a doable next step.",
        partly:
          "Identifies either a visible success or a realistic change, but leaves the second half vague or unconnected to the artwork.",
        yes:
          "Records one specific evidenced 'Keep' and one feasible 'Change' tied directly to visible parts of the finished piece via writing, sketch-notes, audio, or AAC.",
      },
    },
  },

  "aivo.art.3.order-art-time": {
    materials:
      "three sourced artwork cards with removable date-check flaps, magnifying lenses, timeline mat (Long Ago to Now), and AAC sequence cards",
    teach:
      "Art historians often begin by examining picture clues—such as clothing styles, tools, vehicles, lighting, and artistic media—to propose a tentative timeline from long ago to now. A clay oil lamp and hand-woven tunic suggest an earlier era than a printed poster showing electric streetcars, which looks earlier than a digital tablet illustration of solar panels. Because picture clues can sometimes mislead us—for example, a contemporary artist painting a historical scene—we ALWAYS check supplied creation dates afterward and revise our order whenever the dates reveal a surprise.",
    guided: {
      prompt:
        "You have three artwork cards before peeking at the dates: Card A shows a digital graphic of a skateboarder wearing headphones; Card B shows an ancient fresco of farmers harvesting grain with stone sickles; Card C shows an oil painting of a harbor with steam-powered ships and 19th-century coats. What is the strongest tentative order from earliest to most recent?",
      choices: [
        "Card A, then Card B, then Card C",
        "Card B (stone sickles), then Card C (steam ships), then Card A (digital graphic with headphones)",
        "Card C, then Card A, then Card B",
      ],
      correct: 1,
      hint: "Sort the visual clues from oldest tools and clothing to most modern technology and digital media.",
    },
    practice: {
      prompt:
        "After arranging three artworks by visual clues, Darius lifts the date flaps and discovers that a portrait showing medieval armor was actually painted in 2018 by a contemporary illustrator! What should Darius do next?",
      choices: [
        "Move the 2018 painting to the recent end of the timeline and note that the armor was a historical subject rather than proof of an old creation date.",
        "Leave the 2018 painting in the 'Long Ago' spot because armor looks old in the picture.",
        "Hide the creation date card so his first guess still appears accurate.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each artwork clue or verification step to its role in building an art timeline.",
      pairs: [
        ["Hand-carved wooden plow and linen garments", "Tentative clue pointing toward an earlier era"],
        ["Neon signs and modern backpacks in a photograph", "Tentative clue pointing toward a recent era"],
        ["Flipping the museum date flap to check year created", "Verifying and revising the tentative order"],
        ["Modern artist painting dinosaurs in 2024", "Reason why picture clues must be checked against dates"],
      ],
    },
    check: {
      prompt:
        "Three sourced works have these verified creation dates after your picture-clue sort: Work X (c. 1450 CE wooden altarpiece), Work Y (1925 lithograph of a jazz band), Work Z (2019 digital collage inspired by 1450s castles). Which verified sequence runs correctly from earliest to most recent?",
      choices: [
        "Work X (c. 1450), then Work Z (2019), then Work Y (1925)",
        "Work Z (2019), then Work X (c. 1450), then Work Y (1925)",
        "Work X (c. 1450), then Work Y (1925), then Work Z (2019)",
      ],
      correct: 2,
    },
    reteach:
      "Building an art timeline works in two smart steps: Clue Guess, then Date Check. First, scan the artwork like a history detective—spot clothing, lamps, buildings, tools, and how the piece was made (carved stone vs. photograph vs. digital print) to lay your cards in a tentative line from Long Ago to Now. Second, flip open the supplied date cards and read the real creation years! If a modern artist painted an old-fashioned scene, celebrate catching the twist and slide the card into its verified date spot.",
    transfer: {
      setting: "arranging a museum family guide",
      prompt:
        "At a community museum table, you help sort three local bridge pictures for a timeline brochure: an 1840 watercolor of a covered wooden bridge, a 1938 black-and-white photo of a steel suspension bridge, and a 2022 print depicting the 1840 wooden bridge from memory. How should you verify and order them?",
      choices: [
        "Order by verified creation dates—1840 watercolor, 1938 photo, then 2022 print—and note why the 2022 print depicts an older scene.",
        "Place the 2022 print right next to 1840 before 1938 because both show wooden bridges.",
        "Ignore the dates and sort the three artworks alphabetically by the artists' first names.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Keiko places three artwork cards on her timeline mat using clothing and tool clues: (1) clay vessel with ancient hunting figures, (2) 19th-century oil portrait with pocket watch, (3) mural showing a rocket launch. When she checks the dates, the rocket mural is from 1969, the portrait is from 1882, and the clay vessel is from 500 BCE. What does checking the dates confirm?",
      choices: [
        "The rocket mural must move before 1882 because murals are older than oil paintings.",
        "Her tentative clue order matches the verified chronological sequence from 500 BCE to 1882 to 1969.",
        "Creation dates cannot be compared once BCE and CE years appear together.",
      ],
      correct: 1,
      rubric: {
        what: "ordering artworks chronologically using tentative visual clues verified and revised against supplied creation dates",
        notYet:
          "Places cards randomly or refuses to adjust an order after viewing conflicting creation dates.",
        partly:
          "Uses visual clues to propose an order, but skips checking dates or misses one chronological revision when a modern work depicts an older subject.",
        yes:
          "Proposes a tentative sequence using clothing, tools, or media clues, checks supplied creation dates, revises any mismatch, and communicates the verified timeline clearly.",
      },
    },
  },

  "aivo.art.3.paint-monochromatic-study": {
    materials:
      "one chosen tempera or acrylic hue, white and black paint, mixing palette, three-value test strip, brushes, and heavy painting paper",
    teach:
      "A monochromatic painting uses just ONE single hue—such as blue, green, or red—together with its tints (hue + white) and shades (hue + black). Even with only one color family on your palette, mixing light tints, pure midtones, and deep shades gives you all the contrast you need to paint a lively, readable scene with depth and mood. Keep your brush clean when switching from dark shades back to light tints, and make sure no second hue sneaks onto your palette.",
    guided: {
      prompt:
        "You decide to paint a monochromatic winter forest using green as your single hue. Which palette set stays strictly monochromatic while giving at least three clear value levels?",
      choices: [
        "Green, orange, yellow, and purple straight from four separate jars",
        "Green plus white for pale sky tints and black for deep pine shades, keeping at least light, medium, and dark values",
        "Pure green painted at one flat brightness over the sky, trees, and snow alike",
      ],
      correct: 1,
      hint: "Mono means one—stick to one single hue and build variety by adding only white for tints and black for shades.",
    },
    practice: {
      prompt:
        "While painting a monochromatic blue seascape, Hana wants the distant foggy islands to look pale and airy, the middle waves to read clearly as pure blue, and the foreground sailboat hull to look deep and solid. How should she mix those three areas?",
      choices: [
        "Mix blue with white for the pale islands, keep pure blue for the middle waves, and mix blue with a touch of black for the dark hull.",
        "Add bright yellow for the islands, orange for the waves, and brown for the sailboat hull.",
        "Use pure black for every island and wave so the canvas turns completely dark.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each paint mixture from a single-hue red study to its accurate value term.",
      pairs: [
        ["Red + white paint (light rose pink)", "Tint"],
        ["Pure red straight from the jar", "Base hue"],
        ["Red + a small touch of black (deep burgundy)", "Shade"],
        ["Red + yellow paint (bright orange)", "Second hue (breaks monochromatic rule)"],
      ],
    },
    check: {
      prompt:
        "A classmate paints a monochromatic violet mountain valley, yet the snow peaks and distant clouds disappeared into the mountain slopes because every part was mixed to the same medium lavender. How can they make the scene readable without breaking the monochromatic scheme?",
      choices: [
        "Add bright yellow sunbeams and green pine trees to separate the shapes.",
        "Outline every peak in bright orange crayon so the mountains stand out.",
        "Lighten the clouds and snow peaks with more white tint and deepen the foreground slopes with a violet shade.",
      ],
      correct: 2,
    },
    reteach:
      "Remember the word parts in 'monochromatic': MONO means one, and CHROMA means color! Imagine wearing blue-tinted sunglasses that let you see only lights, mediums, and darks of blue—never yellow or red. To make a crisp monochromatic painting, always mix three puddles before you begin: start with white and add a drop of your hue for a bright tint, leave a clean puddle of your pure hue, and add just a tiny speck of black to a third puddle for a dark shade (black is strong, so add a little at a time!).",
    transfer: {
      setting: "illustrating a book-cover poster",
      prompt:
        "You are designing a monochromatic poster for a mystery story set in an old greenhouse, using green as your chosen hue. Which color plan keeps the poster strictly monochromatic while making the glass roof and dark vines readable?",
      choices: [
        "Paint the greenhouse glass pale blue, the leaves bright green, and the bricks reddish orange.",
        "Paint the whole poster one solid medium green without adding white or black.",
        "Paint the glowing glass roof in pale mint tint (green + white), the potted leaves in pure green, and the foreground shadows in deep forest shade (green + black).",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review three student paintings labeled 'Monochromatic Study.' Work 1 uses light sky-blue, pure blue, and navy-blue waves. Work 2 uses red, orange, and yellow flames. Work 3 uses pure red painted evenly with no white or black. Which painting meets the monochromatic study criteria?",
      choices: [
        "Work 2, because red, orange, and yellow all feel warm together.",
        "Work 1, because it relies solely on one hue (blue) expanded into at least three clear light-to-dark value levels.",
        "Work 3, because skipping white and black keeps the paint purest.",
      ],
      correct: 1,
      rubric: {
        what: "painting a recognizable monochromatic image using one hue plus at least three tint/base/shade value levels",
        notYet:
          "Introduces multiple distinct hues or paints a single flat value across the entire page so forms cannot be distinguished.",
        partly:
          "Stays within one hue, but shows only two value steps or lets a trace of a second hue appear in one section.",
        yes:
          "Paints a clear, recognizable composition using strictly one hue plus white and black across at least three distinct value levels.",
      },
    },
  },

  "aivo.art.3.pair-complements-contrast": {
    materials:
      "six-color RYB color wheel charts, colored paper squares or paint swatches, double-ended arrow stickers, and AAC color-pair cards",
    teach:
      "Complementary colors sit directly across from each other on the six-color red-yellow-blue wheel: red opposite green, blue opposite orange, and yellow opposite violet. When you place a complementary pair side by side as clean swatches or adjacent shapes, they create strong hue contrast that draws attention to the boundary between them. Keep in mind that different viewers experience color contrast differently—for example, people with color-vision differences—so we describe complements by their wheel relationship and can also pair them with light-dark value contrast when readability matters.",
    guided: {
      prompt:
        "Look across the center of a standard six-color RYB wheel starting at primary blue. Which secondary color sits directly opposite blue to form a complementary pair?",
      choices: [
        "Orange, sitting directly across the wheel from blue",
        "Green, sitting directly next to blue on the wheel",
        "Violet, sitting right beside blue on the other side",
      ],
      correct: 0,
      hint: "Trace a straight arrow from blue right through the exact middle of the six-color wheel.",
    },
    practice: {
      prompt:
        "Sofia wants to test strong side-by-side hue contrast on a geometric poster card using a complementary pair from the six-color wheel. Which two swatches placed touching each other form a true complementary pair?",
      choices: [
        "Yellow placed beside yellow-green",
        "Yellow placed beside violet",
        "Red placed beside orange",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each color on the six-part RYB wheel to its direct opposite complementary partner.",
      pairs: [
        ["Red (primary)", "Green (secondary)"],
        ["Blue (primary)", "Orange (secondary)"],
        ["Yellow (primary)", "Violet (secondary)"],
      ],
    },
    check: {
      prompt:
        "Why do artists often mention both the wheel relationship and value differences when explaining complementary contrast on a poster?",
      choices: [
        "Because every single human eye perceives red and green at the exact same brightness and contrast level.",
        "Because complementary colors only exist when painted on round paper circles.",
        "Because opposites on the six-color wheel define the complementary pair, while viewers with color-vision differences may rely on light-dark value contrast as well.",
      ],
      correct: 2,
    },
    reteach:
      "Here is a quick memory check for the three primary-secondary complementary pairs on the six-color wheel: every pair matches ONE primary color with the secondary mixed from the OTHER two primaries! Red stands across from Green (yellow + blue). Blue stands across from Orange (red + yellow). Yellow stands across from Violet (red + blue). Place two painted squares side by side without mixing them together—when they touch edge to edge, their opposite hues make each other look livelier, whereas stirring them together dulls them toward brown or gray.",
    transfer: {
      setting: "creating a school science-fair title banner",
      prompt:
        "You are designing a banner for a display about bright monarch butterflies and want the butterflies to pop cleanly against the backdrop using a complementary pair from the six-color wheel. Which pairing applies complementary contrast accurately?",
      choices: [
        "Bright orange butterflies arranged over a deep blue backdrop",
        "Bright orange butterflies arranged over a light peach-orange backdrop",
        "Bright orange butterflies arranged over a red-orange backdrop",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Owen lays out three swatch cards to demonstrate all three primary-secondary complementary pairs on the six-color wheel: Card 1 shows Red beside Green, Card 2 shows Blue beside Violet, and Card 3 shows Yellow beside Violet. Which single correction fixes his set?",
      choices: [
        "Replace Green on Card 1 with Orange so both cards include warm hues.",
        "Replace Violet on Card 2 with Orange so Card 2 shows the opposite pair Blue–Orange.",
        "Replace Yellow on Card 3 with Green so no yellow appears in the display.",
      ],
      correct: 1,
      rubric: {
        what: "locating complementary pairs across the six-color wheel and arranging side-by-side contrast swatches",
        notYet:
          "Pairs neighboring wheel hues or mixes paints together instead of identifying opposite complementary pairs.",
        partly:
          "Identifies one or two complementary pairs accurately, or locates opposites on the wheel without placing clean adjacent swatches.",
        yes:
          "Locates all three opposite pairs on the six-color wheel, arranges clean side-by-side swatches for each, and identifies the wheel relationship accurately via labels, arrows, or AAC.",
      },
    },
  },

  "aivo.art.3.place-near-far": {
    materials:
      "horizon-line landscape templates, cut-out identical object silhouettes in three scales (trees, fence posts, boats), rulers, and pencils",
    teach:
      "One classic Western landscape perspective convention makes objects of the same real-world size appear nearer or farther away across a receding ground plane: draw the near object LARGER and LOWER on the page (closer to the bottom edge), and draw the far object SMALLER and HIGHER on the page (closer to the horizon line). Notice that artists in different times and traditions also show distance in other valid ways—such as stacked flat bands or bird's-eye maps—so size-and-placement is one chosen perspective tool you can apply whenever you want a receding landscape view.",
    guided: {
      prompt:
        "You are drawing a straight row of identical maple trees receding across a park lawn toward the horizon line. Where and how big should you draw the tree closest to the viewer compared with the farthest tree?",
      choices: [
        "Draw both trees the exact same size right on the horizon line.",
        "Draw the nearest tree larger and lower on the page, and the farthest tree smaller and higher near the horizon.",
        "Draw the nearest tree tiny near the top sky and the farthest tree huge at the bottom edge.",
      ],
      correct: 1,
      hint: "On a receding ground plane, closer objects sit lower toward the bottom edge and take up more height on the page.",
    },
    practice: {
      prompt:
        "In a seaside drawing of three identical sailboats floating across flat harbor water toward a high horizon line, Boat A is large near the bottom edge, Boat B is medium in the middle water, and Boat C is tiny near the horizon. What distance story does this perspective convention communicate?",
      choices: [
        "Boat C is closest to the viewer because it sits highest up on the sheet.",
        "All three boats are floating in a single vertical tower stacked in mid-air.",
        "Boat A is closest to the viewer, Boat B is at middle distance, and Boat C is farthest away.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each fence-post placement on a receding meadow drawing to the distance it communicates.",
      pairs: [
        ["Tall, wide post rooted near the bottom edge", "Closest to the viewer"],
        ["Medium post positioned halfway toward the horizon", "Middle distance"],
        ["Tiny, thin post resting just below the horizon line", "Farthest from the viewer"],
        ["Two identical-height posts side by side along the same horizontal line", "Equal distance from the viewer"],
      ],
    },
    check: {
      prompt:
        "Why is it helpful to describe 'larger and lower for near, smaller and higher for far' as a chosen perspective convention?",
      choices: [
        "Because it is one effective geometric system for receding space, while artists in other traditions also use stacked or flat-pattern conventions deliberately.",
        "Because size and placement only work when drawing barns and never work for trees, people, or boats.",
        "Because artists are forbidden from ever using horizon lines in landscape paintings.",
      ],
      correct: 0,
    },
    reteach:
      "Try a quick real-world check right from your chair: hold one pencil at arm's length and look past it at a classroom door across the room. Even though the door is huge in real life, it looks shorter than your nearby pencil! On a flat drawing page showing a ground receding to the horizon, your eyes follow two linked clues together: move an object DOWN toward the bottom edge and scale it UP to bring it close; slide it UP toward the horizon and scale it DOWN to send it far away.",
    transfer: {
      setting: "illustrating a trail map story scene",
      prompt:
        "For a storybook illustration of hikers walking along a straight desert trail toward distant canyons, you want the trail's wooden mile markers to show deep distance. How should you draw three identical mile markers receding along the path?",
      choices: [
        "Make the distant mile marker largest and lowest so viewers notice where the hikers are heading.",
        "Draw the first marker large and low near the bottom edge, the second medium and higher, and the third small just below the horizon.",
        "Keep every mile marker the exact same height and scatter them randomly across the sky.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Tessa draws two identical streetlamps along a receding sidewalk: Lamp 1 is tall and placed right under the horizon line, while Lamp 2 is tiny and sits near the bottom edge of the page. Why does her landscape feel confusing under receding ground-plane perspective?",
      choices: [
        "Because streetlamps should never appear outdoors in a landscape drawing.",
        "Because both lamps need to be painted in complementary colors to look straight.",
        "Because her size and vertical placement contradict each other—the near lamp near the bottom should be larger, and the far lamp near the horizon should be smaller.",
      ],
      correct: 2,
      rubric: {
        what: "showing near and far distance on a receding ground plane using coordinated size and vertical placement",
        notYet:
          "Draws near and far objects at identical scale or mixes up size and height cues so distance reads inconsistently.",
        partly:
          "Adjusts either size OR vertical placement for distance, but not both cues together across comparable objects.",
        yes:
          "Positions comparable objects so nearer ones are larger and lower and farther ones smaller and higher, and recognizes this as a deliberate perspective convention.",
      },
    },
  },

  "aivo.art.3.print-small-edition": {
    materials:
      "safe foam printing plates or cardboard collagraph bases, blunt embossing tools, water-based block-printing ink, brayers, rolling trays, and printing paper",
    teach:
      "Printmaking lets an artist create a small edition—a family of matching impressions pulled from one prepared printing plate. Whether you press firm recessed lines into a foam tray or glue flat textured pieces onto a cardboard collagraph, rolling an even, velvety layer of ink with a brayer transfers the raised surface onto paper. Because relief printing works like a rubber stamp, your image—and any letters or numbers—will print in mirror reverse, so noting plate orientation and checking ink coverage across three pulls keeps your edition consistent.",
    guided: {
      prompt:
        "You carve the word 'SUN' normally from left to right onto a foam plate, ink it evenly, and press your sheet of paper firmly over it. What will appear when you peel the paper back?",
      choices: [
        "The word 'SUN' printed twice as large in bright rainbow stripes.",
        "A completely blank page because letters never transfer from foam.",
        "A mirror-reversed version of 'SUN' reading backwards because relief plates flip left and right.",
      ],
      correct: 2,
      hint: "Think about what happens when you press an inked stamp face-down onto a sheet of paper.",
    },
    practice: {
      prompt:
        "After pulling Print 1 of a carved sea-turtle foam plate, you notice the image is crisp and evenly inked. Print 2 comes out pale and patchy because you did not re-ink the plate before pressing. What should you do before pulling Print 3?",
      choices: [
        "Roll a fresh, even coat of ink onto the plate with the brayer and rub smoothly across the back of the paper so Print 3 matches Print 1's coverage.",
        "Press three times harder without adding ink so the paper tears through the foam.",
        "Carve a completely different animal on top of the turtle for Print 3.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each printmaking step or observation to its accurate studio meaning.",
      pairs: [
        ["Brayer makes a light velvety 'whisper' sound on the ink tray", "Even ink thickness ready to roll"],
        ["Pressed grooves carved cleanly into a foam sheet", "Areas that stay white (paper color) on the print"],
        ["Three matching impressions pulled from the same plate", "A small print edition"],
        ["Fish facing right on the plate prints facing left on paper", "Mirror reversal"],
      ],
    },
    check: {
      prompt:
        "Which set of three impressions demonstrates a successful Grade 3 print edition from one collagraph plate?",
      choices: [
        "One heavily flooded black smudge, one blank sheet, and one hand-drawn crayon copy.",
        "Three impressions showing the same recognizable layered leaf shape with comparable, clear ink coverage across all three prints.",
        "Three totally different stamps made from three separate classroom sponges.",
      ],
      correct: 1,
    },
    reteach:
      "Think of pulling a three-print edition like baking three pancakes from the same steady recipe. Step 1: Prepare your foam lines deep enough (without poking through) or glue flat collagraph shapes down tight. Step 2: Roll your brayer back and forth until the ink tray looks smooth like satin—not thick and gloopy. Step 3: Re-ink evenly before EVERY single pull, place clean paper gently on top, rub the back calmly with your palm or a wooden spoon, and peel back slowly to check that all three prints belong to the same crisp family.",
    transfer: {
      setting: "making greeting cards for family night",
      prompt:
        "Your class is making a small edition of three matching bird-print greeting cards for families using one foam plate. You want the bird on the finished card to fly toward the right edge. Which direction should the bird face when you carve it on the foam plate?",
      choices: [
        "Face the bird toward the right edge on the plate because ink never reverses.",
        "Carve the bird upside down so it flips sideways into the sky.",
        "Face the bird toward the left edge on the foam plate so mirror reversal makes it fly right on the finished cards.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Eli inspects his three collagraph prints of a rocket ship before numbering his edition (1/3, 2/3, 3/3). Prints 1 and 3 show crisp nose-cone and fin textures with even dark blue ink, while Print 2 has a wide uninked white stripe down the center. What is Eli's best studio next step?",
      choices: [
        "Re-ink the plate evenly and pull one replacement impression so all three numbered prints in the edition share consistent ink coverage.",
        "Color over the uninked stripe on Print 2 with blue felt-tip marker and pretend the brayer printed it.",
        "Throw away Prints 1 and 3 because only one print can ever come from a collagraph plate.",
      ],
      correct: 0,
      rubric: {
        what: "preparing a foam or collagraph plate and pulling three consistent matching prints",
        notYet:
          "Produces fewer than three prints or pulls impressions with ink so flooded or sparse that the plate's image cannot be recognized.",
        partly:
          "Creates a usable plate and pulls three impressions, but ink coverage varies sharply or mirror reversal goes unrecognized.",
        yes:
          "Prepares a foam or collagraph plate safely, pulls three recognizable impressions with comparable ink coverage, and notes plate orientation/reversal when relevant.",
      },
    },
  },

  "aivo.art.3.score-slip-joins": {
    materials:
      "moist earthenware clay at compatible leather-soft consistency, wooden clay forks or scoring tools, small cup of creamy clay slip, damp sponge, and workboards",
    teach:
      "Wet clay shrinks slightly as it dries, so simply pressing a clay handle or animal ear onto a smooth surface leaves a weak seam that pops apart once dry. To build a permanent clay connection, artists use three steps in order: SCORE (scratch crisp crosshatch marks into BOTH surfaces to be joined), SLIP (dab creamy liquid clay onto the scratched teeth to act like clay mortar), and COMPRESS (press firmly and blend the outer seam gently with a finger or wooden tool). Both clay pieces also need compatible moisture—joining rock-hard dry clay to soggy wet clay causes cracking.",
    guided: {
      prompt:
        "You sculpted a smooth pinch-pot mug and rolled a curved clay handle of the same moist consistency. Which sequence prepares the strongest join before the clay dries?",
      choices: [
        "Scratch crosshatch marks on both contact spots, dab creamy slip onto the grooves, press firmly together, and blend the seam smoothly.",
        "Dip the mug completely underwater and set the handle lightly against the wet wall without scratching.",
        "Wait until the mug dries rock hard overnight, then press a fresh wet clay handle onto the dry side.",
      ],
      correct: 0,
      hint: "Remember the clay-studio sequence: scratch both sides (score), add liquid clay (slip), and press/smooth tightly (compress).",
    },
    practice: {
      prompt:
        "After air-drying on the studio shelf, Priya picks up her clay turtle gently by its shell and one front flipper snaps cleanly off, revealing two completely smooth, flat clay faces underneath. What explains why that join separated?",
      choices: [
        "The flipper was painted with too many layers of watercolor beforehand.",
        "Clay flippers can never attach to clay shells without hot glue.",
        "The contact surfaces were pressed together smooth without scoring, slipping, and compressing the seam.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each clay-joining step to the structural job it performs inside the seam.",
      pairs: [
        ["Score (scratch crosshatch grooves on both parts)", "Creates tiny clay teeth that lock together"],
        ["Slip (dab creamy liquid clay on the grooves)", "Fills microscopic gaps and binds the clay particles"],
        ["Compress and smooth the outside joint", "Pushes out trapped air and welds the seam shut"],
        ["Match moisture levels of both clay parts", "Prevents unequal shrinkage cracks while drying"],
      ],
    },
    check: {
      prompt:
        "During a gentle handling test after drying, one practice clay join holds firm while a second practice join cracks loose because only one surface was scored. What should the sculptor do next?",
      choices: [
        "Leave the cracked piece loose and hope kiln firing melts it back together.",
        "Note that BOTH touching surfaces must be scored, slipped, and compressed, and remake the practice join using compatible moist clay.",
        "Press extra dry clay crumbs into the crack without any slip or pressure.",
      ],
      correct: 1,
    },
    reteach:
      "Think of scoring and slipping like fastening a Velcro strap coated with thick mortar. If you press two smooth glass panes together, they slide right apart; if you scratch rough Velcro grooves on BOTH pieces of moist clay, spread a small dab of creamy slip (not runny puddle water!) between them, and wiggle-press them together before smoothing the seam, the clay particles lock into one continuous wall. Always check that both parts feel cool and bendable before joining—never try to stick soggy clay onto bone-dry clay.",
    transfer: {
      setting: "building a coil-and-ornament planter",
      prompt:
        "You are attaching four clay feet underneath a small flower planter so air flows below the pot. How do you ensure all four feet stay firmly attached after drying?",
      choices: [
        "Score both each foot top and its matching spot under the moist pot, add creamy slip, press firmly, and smooth a thin supporting fillet around every seam.",
        "Balance the moist pot loosely on top of four dry clay balls without blending the seams.",
        "Coat the bottom of the pot with white school glue before setting the damp clay feet in place.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Marcus plans to attach a sculpted dragon tail onto a clay body. His tail has sat uncovered for an hour and feels chalky and stiff, while the dragon body just came fresh from the plastic bag. What should Marcus check and adjust before scoring and slipping?",
      choices: [
        "Attach the chalky tail immediately because stiff clay never cracks during drying.",
        "Soak the dragon body in a bucket until it turns into liquid soup.",
        "Roll a fresh moist tail matching the body's softness (or re-hydrate evenly), then score both surfaces, apply slip, and compress the seam thoroughly.",
      ],
      correct: 2,
      rubric: {
        what: "joining compatible moist clay parts by scoring, slipping, and compressing seams",
        notYet:
          "Presses smooth clay surfaces together without scoring or slip, or attempts to join dry clay to wet clay so parts detach upon drying.",
        partly:
          "Scores only one surface or applies slip without compressing and smoothing the seam evenly.",
        yes:
          "Scores both compatible moist clay surfaces, applies slip, compresses the seam cleanly, checks durability gently after drying, and remakes any weak practice join.",
      },
    },
  },

  "aivo.art.3.separate-see-arrange": {
    materials:
      "mounted artwork reproduction prints, two-column graphic organizer ('What I See' vs. 'How It Is Arranged'), sticky arrows, and AAC critique cards",
    teach:
      "Looking carefully at an artwork starts by separating two distinct steps: first listing WHAT is in the picture (subjects, shapes, colors, and lines), and second describing HOW those parts are arranged (position, overlap, symmetry, contrast, or size relationships). Keeping 'What' and 'How' in separate columns stops us from rushing past quiet details. For example, 'a yellow teapot, two lemons, and a blue cloth' belongs in What I See, while 'the tall teapot sits slightly left of center while the two lemons cluster diagonally in front of it' belongs in How It Is Arranged.",
    guided: {
      prompt:
        "You are filling out a two-column chart for a painting of a red rowboat docked beneath willow branches. Which note belongs strictly in the 'What I See' column?",
      choices: [
        "The curved willow branches form an arch that frames the boat near the bottom right.",
        "A red wooden rowboat, hanging green willow branches, rippling blue water, and a pale cream sky.",
        "The bright red hull stands out because it contrasts with the wide band of cool green leaves.",
      ],
      correct: 1,
      hint: "'What I See' names the objects, colors, and shapes themselves—without explaining where they sit or how they relate spatially.",
    },
    practice: {
      prompt:
        "Now look at the second column, 'How It Is Arranged,' for a collage of three patterned paper birds flying over striped hills. Which statement belongs in the arrangement column?",
      choices: [
        "The largest bird swoops near the upper left corner while two smaller birds trail diagonally across the middle toward the right.",
        "Three cut-paper birds, striped teal hills, and tiny white paper dots.",
        "Yellow construction paper, black ink stripes, and orange triangles.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each observation card about a still-life painting into either the 'What I See' column or the 'How It Is Arranged' column.",
      pairs: [
        ["A glass pitcher, three green pears, and a checkered napkin", "What I See"],
        ["The tall pitcher anchors the back center while the pears overlap in front", "How It Is Arranged"],
        ["Bright cobalt blue triangles and jagged gold zigzag lines", "What I See"],
        ["The gold zigzags repeat evenly around all four borders to frame the center", "How It Is Arranged"],
      ],
    },
    check: {
      prompt:
        "Review Leo's two-column sheet on a painted mountain train poster. Under 'What I See' he wrote: 'black steam train, pine trees, snow peaks.' Under 'How It Is Arranged' he wrote: 'orange paint, puffy clouds.' What needs fixing so the two steps stay clearly separate?",
      choices: [
        "Delete the black steam train from Column 1 because trains move too fast.",
        "Swap both columns completely so every noun goes under arrangement.",
        "Move 'orange paint' and 'puffy clouds' into 'What I See,' and write spatial relationships—such as the train winding diagonally beneath the centered mountain peak—in 'How It Is Arranged.'",
      ],
      correct: 2,
    },
    reteach:
      "Picture packing a studio suitcase versus setting up a room. Step 1 ('What I See') is your packing list—just the items themselves: striped mug, round orange, wavy blue line, smooth shadow. Step 2 ('How It Is Arranged') is the floor plan showing WHERE those items live and how they interact: stacked, overlapping, centered, tilted diagonally, or lined up in a row. Keeping the packing list separate from the floor plan trains your eyes like an art detective.",
    transfer: {
      setting: "writing a museum audio-guide draft",
      prompt:
        "You are helping write a two-part audio guide for a school gallery painting of an outdoor farmers' market. You already listed the items in Part 1 (striped awnings, crates of apples, shoppers, brick wall). What should you add in Part 2 to describe arrangement?",
      choices: [
        "Add two more fruit names like 'yellow bananas and shiny purple plums.'",
        "Explain that the striped awnings form a strong horizontal band across the top while apple crates line up in repeating diagonals leading toward the brick wall.",
        "State only that the market looks delicious and everyone likes visiting on Saturdays.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student inspects a quilt square featuring an eight-pointed star surrounded by small blue diamonds. Which completed two-column note accurately separates contents from layout?",
      choices: [
        "What: gold star, navy triangles, pale blue diamonds. How arranged: the eight-pointed star radiates from the exact center while small diamonds mirror symmetrically in all four corners.",
        "What: balanced symmetrically around the middle. How arranged: soft cotton fabric stitched with white thread.",
        "What: a very cheerful cozy blanket. How arranged: I want one on my bed at home.",
      ],
      correct: 0,
      rubric: {
        what: "separating visible artwork contents ('what') from spatial layout relationships ('how arranged')",
        notYet:
          "Mixes subjects, arrangement notes, and personal opinions together without distinguishing contents from spatial placement.",
        partly:
          "Lists visible items accurately, but records only one spatial relationship or places item labels into the arrangement column.",
        yes:
          "Records at least three subjects or elements under 'what' and two clear spatial relationships under 'how arranged,' keeping both steps cleanly separated via text, icons, annotations, or AAC.",
      },
    },
  },

  "aivo.art.3.test-on-scrap": {
    materials:
      "matching scrap paper strips, final heavy drawing or watercolor paper, color-mixing palette, oil pastels, brushes, and test-swatch labels",
    teach:
      "Experienced artists test unfamiliar colors, brush strokes, or media combinations on matching scrap paper before touching their final piece. Paint often dries slightly darker or lighter than it looks wet in the dish, and layering pastel over watercolor behaves differently on smooth cardstock than on rough paper. Running two or three small trials on the same kind of paper lets you compare results safely, circle the test swatch that fits your plan, and apply that verified method confidently to your final artwork.",
    guided: {
      prompt:
        "You spent two studio sessions drawing a detailed treehouse in pencil on heavy watercolor paper and now want to mix a soft bark brown for the trunk. What is the smartest step right before brushing paint onto the trunk?",
      choices: [
        "Brush your untested wet mixture straight onto the center of the finished treehouse drawing.",
        "Paint the entire sky first without mixing any brown at all.",
        "Test two brown mixtures on a scrap piece of the same watercolor paper, check how they dry, and circle the match before painting the trunk.",
      ],
      correct: 2,
      hint: "Testing on matching scrap paper protects your finished drawing while showing how the color truly looks once dry.",
    },
    practice: {
      prompt:
        "Before stamping textured bubble-wrap waves across her nearly finished seascape collage, Ava runs three trials on scrap blue cardstock: heavy wet paint, medium rolled paint, and lightly blotted paint. The lightly blotted print gives crisp airy foam dots while the heavy paint smears into blobs. What should Ava do next?",
      choices: [
        "Use the heavy wet paint on the final collage because it covers more area at once.",
        "Replicate the lightly blotted paint technique from her winning scrap swatch onto the seascape waves.",
        "Test only on shiny plastic foil instead of paper matching her final work.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each scrap-paper rehearsal trial to the studio surprise it prevents on a final piece.",
      pairs: [
        ["Testing how dark a blue tempera mix dries on matching paper", "Prevents sky paint from drying much darker than planned"],
        ["Testing fine marker ink over damp watercolor wash on scrap", "Prevents crisp outlines from feathering and bleeding"],
        ["Testing sponge-dab pressure on a practice strip", "Prevents muddy solid blotches where crisp leaf texture is wanted"],
        ["Testing oil pastel resist underneath thinned watercolor", "Confirms wax lines repel paint cleanly before using on final paper"],
      ],
    },
    check: {
      prompt:
        "Why is it helpful to make your scrap trial on a small piece of the SAME paper you will use for your final artwork?",
      choices: [
        "Because paper texture and absorbency change how paint, ink, and pastel look and blend.",
        "Because thin copy paper always makes watercolor paints turn into different hues on purpose.",
        "Because artists are required to tape every scrap paper directly over the finished painting.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a scrap strip like a musician warming up backstage before walking onto the main stage. On your small matching scrap sheet, try two or three tiny boxes—say, Dry Brush, Wet Wash, and Sponge Dab—or two shades of forest green. Put a tiny checkmark under the swatch that fits your artwork best. Now when your brush moves onto the real artwork, there are no scary surprises because your hands have already rehearsed the exact mixture and pressure.",
    transfer: {
      setting: "painting a wooden birdhouse craft",
      prompt:
        "You are painting decorative folk-art blossoms on a sanded pine birdhouse and want to try a fine dot-painting tip before decorating the roof. How do you apply scrap testing to a 3D craft?",
      choices: [
        "Practice the dot pattern right across the front entrance hole where everyone looks first.",
        "Test the dots on a slick glazed ceramic plate instead of wood.",
        "Test your dot tool and paint thickness on a small spare block of sanded pine until the dots form clean circles, then paint the roof.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Benny wants to layer white colored pencil highlights over dark indigo pastel on black construction paper for a night-sky drawing. He tries pressing lightly vs. firmly on a small black scrap strip, notices firm overlapping strokes glow brightest without snapping the lead, and then applies that exact touch to his final moonlit clouds. Which studio habit did Benny demonstrate?",
      choices: [
        "He copied another student's completed clouds without experimenting himself.",
        "He rehearsed a technique on matching scrap, selected the result suited to his goal, and transferred that tested method to the final piece.",
        "He skipped testing so his finished artwork would look spontaneous.",
      ],
      correct: 1,
      rubric: {
        what: "rehearsing a color mix or studio technique on matching scrap and applying the selected result to a final work",
        notYet:
          "Applies untested mixes or unfamiliar techniques straight onto the final piece without making any trial swatch.",
        partly:
          "Makes a scrap test, but tests on unrelated material or abandons the winning trial result when moving to the final artwork.",
        yes:
          "Conducts a purposeful trial on matching scrap, chooses the result best suited to the planned work, and consistently applies that tested approach on the final piece.",
      },
    },
  },

  // =========================================================================
  // GRADE 4 (17 skills)
  // =========================================================================

  "aivo.art.4.apply-analogous-scheme": {
    materials:
      "twelve-part RYB color wheel reference chart, tempera or watercolor paints, palette trays, white/black for value shifts, and heavy painting paper",
    teach:
      "Analogous colors are three hues that sit directly next to one another on a stated color wheel—for example, yellow, yellow-green, and green, or red-orange, orange, and yellow-orange. Because neighboring hues share common pigment families, painting an entire image with one three-hue analogous scheme creates immediate visual unity and mood. To keep shapes readable without sneaking in an outside hue, vary your values (lighter tints and darker shades) and balance where each of the three neighboring colors sits across the canvas.",
    guided: {
      prompt:
        "You want to paint an autumn canyon using a warm analogous color scheme of three neighboring hues on a twelve-part RYB wheel. Which color trio forms a valid analogous group?",
      choices: [
        "Red, green, and violet spaced far apart on opposite sides",
        "Yellow-orange, orange, and red-orange sitting side by side on the wheel",
        "Blue, yellow, and red jumping across four sectors each",
      ],
      correct: 1,
      hint: "Trace three touching wedges right next to each other along the rim of the twelve-part color wheel.",
    },
    practice: {
      prompt:
        "Carlos chooses an analogous scheme of blue, blue-green, and green to paint an underwater kelp forest. Midway through, the sea turtles blend into the kelp because both shapes are medium green. How can Carlos make the turtles stand out while staying faithful to his three-hue scheme?",
      choices: [
        "Mix a pale tint of blue-green for the sunlit water behind the turtles and a deep shade of blue-green for the turtle shells so value contrast separates them.",
        "Paint the turtles bright red-orange so they jump out against the kelp.",
        "Outline every turtle in neon magenta marker from a separate color family.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each color trio on the twelve-part RYB wheel to whether it forms an analogous scheme or breaks the adjacent-hue rule.",
      pairs: [
        ["Blue, blue-violet, violet", "Cool analogous trio"],
        ["Yellow, yellow-orange, orange", "Warm analogous trio"],
        ["Red, yellow, blue", "Non-adjacent primary triad"],
        ["Orange, blue, yellow-green", "Separated mixed hues"],
      ],
    },
    check: {
      prompt:
        "Examine a finished pond painting labeled 'Analogous Study (Yellow, Yellow-Green, Green).' Most of the lily pads, water reflections, and sunlit reeds shift smoothly among those three hues in light and dark values, except one bright purple dragonfly sits on a leaf. What does a careful critique reveal?",
      choices: [
        "The dragonfly strengthens the analogous scheme because purple sits right next to yellow on the wheel.",
        "Adding light tints of yellow-green violated the analogous scheme more than the purple insect.",
        "The bright purple introduces a fourth hue outside the chosen adjacent trio; shifting it to a deep green shade or pale yellow tint restores the three-hue scheme.",
      ],
      correct: 2,
    },
    reteach:
      "Think of analogous colors like three next-door neighbors living on the exact same block of the color wheel—they share ingredients so they naturally harmonize together! Put three fingers side by side on the twelve-part wheel (say, Blue, Blue-Violet, Violet) and lift your palette lid to ONLY those three colors plus white and black for light-to-dark variety. That way, a misty sky can be pale blue-violet, mountains mid-blue, and foreground cliffs deep violet shade—unified in hue yet crisp in light and dark.",
    transfer: {
      setting: "designing a mural hallway panel",
      prompt:
        "Your grade is designing three hallway mural panels representing Dawn, Noon, and Dusk, and your team is assigned Dusk using an analogous scheme on the cool side of the wheel. Which palette holds the panel together harmoniously?",
      choices: [
        "Bright lemon yellow, fire-engine red, and emerald green",
        "Blue, blue-violet, and violet varied from luminous light tints near the horizon to deep dark shades in the evening trees",
        "Pure red-orange paired directly with emerald green and pure yellow",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Maya plans an analogous meadow painting using yellow-green, green, and blue-green on a twelve-part wheel. Which painting plan shows genuine mastery of an analogous scheme?",
      choices: [
        "Use yellow-green for sunlit grass tips, green for rolling mid-hills, and light-to-dark blue-green for distant pine ridges and sky reflections without introducing outside hues.",
        "Paint every hill, cloud, and fence post in one identical medium green with zero value changes.",
        "Paint the grass green, the barn bright crimson red, and the sun bright orange so every color family gets represented.",
      ],
      correct: 0,
      rubric: {
        what: "selecting three adjacent wheel hues and sustaining an analogous color scheme with intentional value variation",
        notYet:
          "Combines non-adjacent hues across the wheel or introduces multiple outside colors that disrupt the three-hue plan.",
        partly:
          "Selects three neighboring hues correctly, but paints them at a single flat value or adds one unplanned outside hue.",
        yes:
          "Selects three adjacent hues on a stated color wheel, maintains that palette throughout the painting, and varies value and placement to build clear unity and readability.",
      },
    },
  },

  "aivo.art.4.apply-rule-thirds": {
    materials:
      "clear acetate 3×3 thirds-grid overlays, landscape and still-life prints, thumbnail sketch sheets, rulers, and colored dot markers",
    teach:
      "The rule of thirds is a flexible compositional tool that divides your rectangular frame into nine equal sections using two horizontal and two vertical lines, creating four interior intersections. Placing your focal point—such as a lighthouse tower, an animal's eye, or a sailboat—near one of those four intersections often creates lively, asymmetric energy instead of locking the subject dead center. At the same time, artists remember that the rule of thirds is a compositional option rather than a universal test of quality: formal portraits, mandalas, and architectural works often use centered symmetry on purpose.",
    guided: {
      prompt:
        "Lay a clear 3×3 thirds grid over a blank horizontal canvas where you plan to paint a solitary pelican perched on a wooden piling overlooking a wide bay. Where does the rule of thirds suggest positioning the pelican and piling?",
      choices: [
        "Dead center in the middle box with equal empty water on every side",
        "Squeezed flat against the extreme outer bottom-right paper edge",
        "Near one of the four interior grid intersections—for example, along the left vertical third line—leaving open water expanding across the right two-thirds",
      ],
      correct: 2,
      hint: "Look for the four crossing points where the two vertical third lines meet the two horizontal third lines.",
    },
    practice: {
      prompt:
        "Before drawing a snowy owl perched on a fence post, Owen folds his sketching paper lightly into thirds both vertically and horizontally to reveal the four crossing points. Why is marking the chosen intersection with a small circle useful during planning?",
      choices: [
        "It locks in that every painting without an off-center owl is automatically poor art.",
        "It helps him place the owl's face near a deliberate off-center intersection and check how the surrounding space balances it.",
        "It guarantees the fence post will automatically appear three times taller than the owl.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each composition layout to the framing strategy it demonstrates.",
      pairs: [
        ["Lighthouse tower placed along the right vertical third line with cliffs on the lower third", "Rule of thirds focal placement"],
        ["Symmetrical stained-glass rose window centered inside a square frame", "Intentional centered balance"],
        ["Four points where two horizontal and two vertical division lines cross", "Thirds-grid intersections"],
        ["Horizon line placed along the lower third line to emphasize dramatic storm clouds", "Thirds horizon placement"],
      ],
    },
    check: {
      prompt:
        "During critique, a student insists that a historic symmetrical royal portrait is poorly composed simply because the figure sits in the exact middle instead of on a thirds intersection. Which response reflects accurate studio understanding?",
      choices: [
        "The rule of thirds is a helpful off-center option for dynamic layouts, not a universal quality rule that invalidates intentional centered compositions.",
        "Every painting made before cameras existed accidentally missed the thirds grid.",
        "The royal portrait should be cropped until the person's head sits in the top left corner.",
      ],
      correct: 0,
    },
    reteach:
      "Draw a giant tic-tac-toe board lightly across your sketchbook frame: two lines straight down, two lines straight across, making nine equal boxes. Notice the four corners of the center box—those four crossings are your 'power points' for the rule of thirds! Try placing your main tree, sailboat, or portrait subject right near one crossing point and placing your horizon along the top or bottom horizontal line rather than slicing the page in half. Then compare it with a centered sketch so YOU decide which mood fits your idea best.",
    transfer: {
      setting: "framing a nature photography walk",
      prompt:
        "Your tablet camera displays an optional 3×3 grid overlay while you photograph a cardinal sitting on a pine branch looking toward the right side of the park. How can the thirds grid help frame a lively shot?",
      choices: [
        "Zoom out until the cardinal disappears behind distant benches at the very bottom.",
        "Place the cardinal dead center while cutting off the entire branch it is looking toward.",
        "Align the cardinal near the upper-left grid intersection so the branch and open space stretch ahead in the direction the bird is facing.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Priya lays her clear thirds overlay over three thumbnail drafts of a surfer riding a wave. Draft A puts the surfer dead center with the horizon cutting straight through the middle. Draft B positions the surfer at the lower-right intersection with the curling wave arching toward the upper left. Draft C hides the surfer behind the very top rim. Which analysis shows sound judgment?",
      choices: [
        "Draft A is unusable because centered horizons are illegal in ocean art.",
        "Draft B places the focal surfer near a thirds intersection while opening sweeping diagonal wave space, though Priya knows centered layouts can still work for other calm themes.",
        "Draft C wins because hiding the focal point forces viewers to guess what the picture shows.",
      ],
      correct: 1,
      rubric: {
        what: "dividing a composition into thirds and placing a focal feature near an intersection while recognizing the rule as one compositional option",
        notYet:
          "Draws a focal subject dead center without testing a thirds grid or misdraws grid divisions unequally.",
        partly:
          "Divides the frame into thirds and moves the subject off center, but misses the interior intersections or treats the rule as an absolute quality law.",
        yes:
          "Accurately divides the frame into thirds, positions the intended focal feature near an interior intersection, marks the chosen intersection, and treats the rule as a purposeful compositional choice.",
      },
    },
  },

  "aivo.art.4.ask-who-where-why": {
    materials:
      "curated museum wall labels, artist biography fact cards, three-part Source Record organizer (Who / Where / Why), and AAC source symbols",
    teach:
      "Every artwork carries a real human story rooted in who made it, where it was made, and why it was created. Consulting reliable museum labels and curator notes lets you build an accurate source record instead of guessing. Sometimes historical records document the exact purpose—such as a wedding quilt, civic memorial mural, or tea ceremony bowl—while for very old or anonymous works, the maker's name or original purpose may genuinely be unknown. Strong art researchers clearly separate documented facts on the label from cautious inferences.",
    guided: {
      prompt:
        "A museum label reads: 'Painted wooden kachina carving; Maker: Unrecorded Hopi artist; Place: Northern Arizona; Purpose: Created as an educational figure to help children learn traditional stories; Date: c. 1910.' Which entry accurately records the Who, Where, and Why?",
      choices: [
        "Who: Unrecorded Hopi artist; Where: Northern Arizona; Why: Educational figure used to teach traditional stories.",
        "Who: A famous European painter; Where: Paris, France; Why: Made strictly for a modern toy store.",
        "Who: Unknown; Where: Unknown; Why: Nobody can know anything about the piece.",
      ],
      correct: 0,
      hint: "Stick closely to the exact verified details printed on the museum label—including recording 'unrecorded' honestly when no individual name is preserved.",
    },
    practice: {
      prompt:
        "A reliable museum plaque for an ancient bronze mirror says: 'Maker: Unknown artisan; Place: Han Dynasty China; Date: 1st century CE; Original owner and specific ceremonial purpose: Not documented in excavation notes.' How should Jamal fill in the 'Why' box on his source card?",
      choices: [
        "Write as an absolute fact that it belonged to a teenage princess who used it every Tuesday.",
        "Leave the entire card completely blank and pick a different artwork with fewer words.",
        "Record that its exact personal or ceremonial purpose is not documented, and label any idea about everyday reflection or burial use as a cautious inference rather than verified fact.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each line from a museum label or student note to the source-record category it belongs in.",
      pairs: [
        ["Faith Ringgold (American artist and storyteller)", "Who made it"],
        ["Harlem, New York City", "Where it was made"],
        ["Commissioned to honor community voices in a public library", "Documented Why (purpose)"],
        ["Perhaps the artist was feeling excited that morning", "Inference (not a documented label fact)"],
      ],
    },
    check: {
      prompt:
        "Why is it essential for art researchers to distinguish an unknown or unrecorded purpose from a personal inference on their source card?",
      choices: [
        "Because guessing freely makes museum brochures more exciting to read.",
        "Because separating verified documentation from guesses keeps the historical record honest and respectful of the makers.",
        "Because artworks with unknown makers cannot be displayed in school galleries.",
      ],
      correct: 1,
    },
    reteach:
      "Imagine being a museum archivist filling out an official passport for an artwork with three stamps: WHO, WHERE, and WHY. Read the verified museum label carefully and copy only what the source actually confirms into each stamp. If the maker's name is unrecorded, write 'Unrecorded artisan from [documented place]' rather than inventing a name. If the source does not confirm the original purpose, write 'Purpose not documented in source' first—and if you add a hypothesis from visual clues, flag it clearly with 'Possible inference.'",
    transfer: {
      setting: "researching a public mural downtown",
      prompt:
        "On a neighborhood walking trip, your class photographs a tile mosaic outside the post office and reads the bronze dedication plaque beside it: 'Designed by Maria Lopez and local youth volunteers, 2004, funded by the City Arts Council to celebrate neighborhood gardens.' Which source card records this accurately?",
      choices: [
        "Who: Maria Lopez and local youth volunteers; Where: Local downtown post office; Why: Commissioned to celebrate neighborhood gardens.",
        "Who: The post office mail carriers; Where: Unknown city; Why: Probably created to hide cracks in the sidewalk.",
        "Who: Anonymous ancient artists; Where: City Arts Council storage room; Why: Built to advertise seed packets.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Elena compares two student source records for a 17th-century Dutch still-life painting of tulips and shells. Student 1 writes: 'Who: Rachel Ruysch; Where: Amsterdam; Why: Commissioned for a collector's gallery (per museum label).' Student 2 writes: 'Who: Rachel Ruysch; Where: Holland; Why: She painted it because tulips were her grandmother's favorite birthday flower (not mentioned in source).' Why is Student 1's source record stronger?",
      choices: [
        "Student 1 wrote fewer words and skipped reading the painting visually.",
        "Student 1 proves that Rachel Ruysch never painted flowers for family members.",
        "Student 2 invented an undocumented personal story, whereas Student 1 recorded only verified maker, place, and purpose details grounded in the museum label.",
      ],
      correct: 2,
      rubric: {
        what: "investigating and recording an artwork's maker, origin, and purpose from reliable sources while separating fact from inference",
        notYet:
          "Invents unsupported stories for who, where, or why without consulting the supplied museum label or source text.",
        partly:
          "Records maker and location accurately from the source, but guesses an undocumented purpose as though it were proven fact.",
        yes:
          "Consults reliable labels or sources to record who made the work, where, and its documented purpose, clearly marking any unknown details separately from inferences via source card, text, or AAC.",
      },
    },
  },

  "aivo.art.4.back-claims-evidence": {
    materials:
      "mounted artwork prints, numbered visual-evidence sticky tabs, Claim-and-Two-Clues organizer, and AAC critique board",
    teach:
      "When you interpret an artwork—stating a mood, story, or meaning you find in it—strong art critics back that claim with at least TWO distinct pieces of visual evidence visible right inside the artwork. Keep your interpretation separate from your direct observations: 'This painting feels tense and stormy' is an interpretation, while '(1) the jagged diagonal lightning streaks and (2) the trees bent sharply toward the right edge' are two concrete visual clues anyone can locate on the canvas. Marking each detail with tabs or pointers lets another viewer follow your reasoning easily.",
    guided: {
      prompt:
        "You study a painting of a lone violinist standing under a dim amber streetlamp on an empty cobblestone lane at night. You interpret the mood as 'quietly solitary.' Which pair supplies TWO distinct visual clues from the painting itself?",
      choices: [
        "(1) I usually feel sleepy after dinner, and (2) violins are my favorite instrument in orchestra.",
        "(1) Only one figure occupies the long empty street, and (2) deep indigo shadows surround the small warm pool of lamplight.",
        "(1) The painting feels lonely, and (2) the title sounds sad.",
      ],
      correct: 1,
      hint: "Choose two concrete visual features you could literally point to on the painted surface—not feelings or facts outside the image.",
    },
    practice: {
      prompt:
        "Maya interprets a lively cut-paper collage of a street parade as 'celebrating joyful community energy.' Which evidence card best distinguishes TWO concrete observations from the interpretation itself?",
      choices: [
        "Observation 1: Everyone looks super happy; Observation 2: Parades are always fun in summer.",
        "Observation 1: The artist used glue; Observation 2: The paper is rectangular.",
        "Observation 1: Overlapping figures raise bright confetti banners diagonally upward; Observation 2: Repeating warm yellows, reds, and oranges pulse rhythmically across the crowd.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each sentence from a gallery discussion into either an Interpretation (claim about meaning/mood) or Direct Visual Evidence (observable detail).",
      pairs: [
        ["The painting conveys calm, unhurried stillness.", "Interpretation (claim)"],
        ["Long horizontal bands of pale lavender mirror across glassy flat water.", "Direct visual evidence"],
        ["The seated figure leans forward with folded hands and lowered eyelids.", "Direct visual evidence"],
        ["This scene suggests deep concentration before a big journey.", "Interpretation (claim)"],
      ],
    },
    check: {
      prompt:
        "During a museum talk, Kai claims: 'This ceramic relief shows the force of ocean wind,' and points to one detail: 'the swirling carved hair lines.' What does Kai need to complete a fully supported Grade 4 interpretation?",
      choices: [
        "Add a second distinct visible clue from the relief—such as the tilted boat sails or curled cresting wave ridges—while keeping both observations separate from the claim.",
        "Repeat 'swirling carved hair lines' twice in slightly louder handwriting.",
        "Switch the claim to 'I think clay is neat' so no visual evidence is required.",
      ],
      correct: 0,
    },
    reteach:
      "Think of an interpretation like a sturdy little table that needs TWO solid visual legs to stand up. The tabletop is your claim about mood or meaning ('This woodblock print feels urgent and dramatic'). Leg 1 is one specific thing your eyes can point to on the print ('huge curling wave claws arching overhead'). Leg 2 is a SECOND, different detail ('tiny crouched rowers tucked low inside narrow boats'). If you catch yourself writing 'because it looks scary,' swap that opinion out for what your eyes literally see!",
    transfer: {
      setting: "writing a gallery wall caption",
      prompt:
        "At a school arts showcase, visitors read student captions next to a classmate's charcoal drawing of an old oak tree whose thick roots wrap tightly around a rocky cliffside. Which caption backs an interpretation with two distinct visual details?",
      choices: [
        "This drawing is about strength because the artist worked really hard and oaks live a long time.",
        "This drawing conveys resilience: (1) gnarled dark roots grip every crevice of the cliff, and (2) heavy solid shading anchors the trunk upright even though its upper branches lean away from the cliff edge.",
        "This drawing shows a brown tree on a hill and looks impressive in its black frame.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Two fourth graders interpret a painting showing an open sketchbook, half-peeled orange, and spilled jar of brushes on a sunlit windowsill. Devon says: 'It suggests someone stepped away mid-project, shown by the wet brush resting across the saucer and the half-peeled fruit beside an open page.' Riley says: 'It means the artist got bored and went to play soccer.' Why does Devon's response meet the evidence standard?",
      choices: [
        "Devon guessed a more entertaining story about what happened off-canvas.",
        "Devon refused to make any interpretation and only listed fruit.",
        "Devon clearly separated an interpretation from two observable visual details located directly inside the painting.",
      ],
      correct: 2,
      rubric: {
        what: "supporting an interpretation of an artwork with two distinct pieces of observable visual evidence",
        notYet:
          "States a meaning or mood claim without citing concrete visual details from the artwork, or confuses personal opinion with observation.",
        partly:
          "Connects an interpretation to one valid visible detail, or offers two observations that repeat the exact same feature.",
        yes:
          "States or selects a clear interpretation and anchors it to two distinct, accurately located visual details while separating observation from interpretation via markings, text, or AAC.",
      },
    },
  },

  "aivo.art.4.build-form-armature": {
    materials:
      "crumpled newsprint, cardboard tubes, aluminum foil, masking tape, papier-mâché paste and paper strips, and freestanding test mats",
    teach:
      "Hollow sculptures made of papier-mâché or thin cardboard collapse easily unless they are built over an armature—an internal skeleton or core that supports the outer form. Using simple, safe materials such as tightly crumpled newsprint bound with masking tape, cardboard tubes, or twisted foil limbs, sculptors lock joints securely before wrapping overlapping strips of papier-mâché or fitted cardboard panels over the frame. Once the outer skin dries, testing whether the sculpture stands or holds its intended shape without hand support verifies that the armature is doing its structural job.",
    guided: {
      prompt:
        "You are building a standing papier-mâché flamingo with a long curved neck and thin legs. If you drape wet papier-mâché strips straight over loose, untaped paper scraps, the whole figure slumps flat on the table. How does building an armature solve this?",
      choices: [
        "Adding three gallons of extra glue makes wet newspaper stand vertically by itself.",
        "Painting the flattened lump pink tricks viewers into thinking it stands upright.",
        "Constructing a firm taped core of cardboard tubes and tight foil/newsprint limbs first gives the papier-mâché skin an internal skeleton that holds the flamingo's shape.",
      ],
      correct: 2,
      hint: "Just like bones inside a bird or beams inside a roof, an internal frame bears the weight of the wet outer layers.",
    },
    practice: {
      prompt:
        "Before covering a cardboard-tube giraffe armature with papier-mâché strips, Maya notices the taped neck wobbles backward whenever she lets go. What is the best moment and method to fix the wobble?",
      choices: [
        "Reinforce the neck-to-shoulder joint right now with crossed masking tape gussets and a tight cardboard brace until the armature stands steady on its own before adding paste.",
        "Wait until four wet papier-mâché layers dry and hope the paint stiffens the tilted neck.",
        "Hold the giraffe upright with one hand for the entire exhibition.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each sculptural component or test to its role in building a sturdy hollow form.",
      pairs: [
        ["Taped cardboard tubes and tight foil core", "Internal armature skeleton"],
        ["Overlapping criss-crossed papier-mâché strips", "Hardening outer shell"],
        ["Wide weighted cardboard foot base", "Prevents tall sculptures from tipping over"],
        ["Hands-off stand test after drying", "Checks whether the form retains its shape independently"],
      ],
    },
    check: {
      prompt:
        "How should strips of paper and paste be applied over a completed newsprint-and-tape armature so the dried shell becomes smooth and rigid?",
      choices: [
        "Pile huge soggy balls of paper in one single spot while leaving half the armature uncovered.",
        "Smooth out excess paste and overlap medium strips in alternating criss-cross directions across two to three even layers.",
        "Lay completely dry unpasted strips loosely across the top without wrapping around curves.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a hollow papier-mâché sculpture like a sturdy camping tent: the armature is the frame of tent poles inside, and the papier-mâché is the outer shell stretched across those poles. Always test your taped armature BEFORE you touch the paste bucket! Gently let go of the frame on your desk—if an arm droops or the body rolls sideways, add a taped cardboard brace or flatten the feet right then. Once the skeleton stands proudly hands-free, crisscross two smooth layers of pasted strips over it and let it dry completely into a lightweight, strong hollow form.",
    transfer: {
      setting: "creating a parade puppet head",
      prompt:
        "For a school theater production, your team needs a lightweight giant frog head made of cardboard and papier-mâché that keeps its wide arched jaw open without collapsing during rehearsal. Which studio plan applies armature construction effectively?",
      choices: [
        "Fold one single sheet of printer paper into a cone and paint frog eyes on the outside.",
        "Fill a plastic grocery bag with damp paper towels and tie the top shut.",
        "Build interlocking arched cardboard ribs taped tightly to a circular neck ring, test that the jaw holds its arch hands-free, and cover with criss-crossed papier-mâché strips.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "After his papier-mâché fox sculpture dries, Theo removes his hands for the independent stability test: the hollow body holds its rounded curve cleanly, and the wide taped paws keep it standing upright without leaning against a book. What did Theo's test confirm?",
      choices: [
        "The internal armature and overlapping dried outer shell work together so the form retains its intended shape without hand support.",
        "The sculpture must be carved out of solid wet clay next time because papier-mâché cannot support hollow shapes.",
        "The fox needs twenty extra layers of wet glue poured inside its hollow belly.",
      ],
      correct: 0,
      rubric: {
        what: "constructing an internal armature and covering it with cardboard or papier-mâché so the sculpture holds its shape independently",
        notYet:
          "Applies paste or cardboard without a supporting core so the sculpture sags, collapses, or requires hand support to hold its form.",
        partly:
          "Builds an internal armature and covers it, but weak joints tilt or droop slightly when tested without hand support.",
        yes:
          "Constructs a secure simple armature, covers it evenly with cardboard or overlapping papier-mâché, and verifies through a hands-free check that the finished form retains its intended shape.",
      },
    },
  },

  "aivo.art.4.compare-theme-cultures": {
    materials:
      "paired documented artwork cards sharing one theme (animals, family, or sky), brief verified museum context cards, Venn comparison organizers, and AAC symbols",
    teach:
      "Artists across different cultural traditions often explore shared human themes—such as animals, family, or the night sky—yet treat those themes in rich, distinctive ways shaped by materials, traditions, and setting. When comparing two documented artworks on the same theme, first identify the shared subject clearly, then observe at least TWO concrete visual treatment differences (like pattern, material, scale, or color). Finally, connect one difference to the supplied museum context for those specific works—never making sweeping stereotypes about an entire culture.",
    guided: {
      prompt:
        "Compare two documented artworks on the theme of 'Birds': Work A is a 17th-century Japanese ink-on-silk hanging scroll showing one spare black-ink crane beside wide empty cream silk; Work B is a 20th-century Oaxacan carved copal-wood bird painted with vibrant teal, gold, and dotted patterns. Which comparison stays grounded in evidence without stereotyping?",
      choices: [
        "Both depict birds, yet Work A uses monochrome ink with open space on a silk scroll while Work B uses carved wood with dense colorful patterns; context notes link Work A to brushwork meditation traditions and Work B to festive woodcarving workshops.",
        "All Japanese artists refuse to use bright colors, and all Mexican artists refuse to paint on silk.",
        "Work B is much better than Work A because wood birds have more dots than ink cranes.",
      ],
      correct: 0,
      hint: "Name the shared theme, state two concrete visual differences, and tie a difference to each specific artwork's documented context—not 'all artists' generalizations.",
    },
    practice: {
      prompt:
        "You examine two museum cards on the theme of 'The Sky': an ancient Egyptian ceiling fresco painted with crisp gold five-pointed stars across a deep lapis-blue band inside a temple tomb, and Vincent van Gogh's 1889 oil painting 'The Starry Night' with thick swirling impasto strokes over a hillside village. Which statement identifies TWO clear treatment differences?",
      choices: [
        "Both artworks show stars in a blue sky, and neither artist ever used paint.",
        "The temple fresco arranges flat, crisp geometric stars evenly in repeating rows on plaster, whereas van Gogh's canvas layers thick swirling oil brushwork around glowing concentric halos.",
        "The Egyptian artwork was painted indoors so it does not count as showing the sky.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each statement from a two-artwork comparison on the theme of 'Family' to its analytical role.",
      pairs: [
        ["Both works portray parents and children sharing an everyday gathering", "Shared theme"],
        ["Work 1 stitches colorful cotton applique panels; Work 2 carves smooth unpainted cedarwood", "Treatment difference in material"],
        ["Museum label notes Work 1 was sewn as a commemorative story quilt for community display", "Supplied cultural context link"],
        ["People from that region always make the exact same artwork", "Stereotype to avoid"],
      ],
    },
    check: {
      prompt:
        "Why do art historians anchor cultural comparisons to two specific documented artworks and their supplied context notes rather than speaking broadly about 'how a whole country makes art'?",
      choices: [
        "Because only two artworks ever exist from any given country in the world.",
        "Because museum labels forbid students from noticing similarities between different places.",
        "Because every cultural community contains many diverse artists, eras, and styles, so evidence-based comparisons stay accurate and respectful.",
      ],
      correct: 2,
    },
    reteach:
      "Use a simple three-box bridge whenever you compare two artworks from different contexts. Box 1 (Same Theme): What subject connects them—animals, family, sky? Box 2 (Two Visible Differences): Compare what your eyes see—flat vs. carved, calm muted ink vs. bold patterned color, realistic shading vs. symbolic shapes. Box 3 (One Context Clue): Check the museum card for one real detail—where it was displayed, what local tool was used, or what occasion it served—and always refer to 'this artwork' rather than 'everyone in that culture.'",
    transfer: {
      setting: "planning a school cultural-arts display",
      prompt:
        "For an exhibition celebrating 'Animals in Art,' you pair a Northwest Coast cedar bentwood box carved with bold black-and-red formline salmon designs alongside a medieval Persian miniature painting of leaping deer in delicate gold leaf and gouache on paper. Which wall label models respectful comparison?",
      choices: [
        "Both documented works feature animals, yet the cedar box integrates bold carved formline lines wrapping a functional wooden container while the manuscript page paints fine miniature figures on paper; the context notes connect each style to its distinct ceremonial container and illustrated book traditions.",
        "The wooden box proves woodcarvers did not know how to use paper, while the miniature painter hated wood.",
        "Both artists copied each other's exact brush techniques because salmon and deer live near water.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student compares two artworks on the theme of 'Family Meal': a 1943 oil-on-canvas painting of a bustling farm kitchen and a 1998 ceramic wall tile frieze depicting relatives sharing bowls around a courtyard table. Which completed comparison meets every criterion?",
      choices: [
        "Lists only that both show people eating, with no visual treatment differences noted.",
        "Identifies the shared family-meal theme, notes two treatment differences (oil brushwork on flat canvas with dramatic indoor lamp lighting vs. glazed raised relief tiles arranged in bright courtyard sections), and links the ceramic frieze's weatherproof glaze to its documented outdoor courtyard installation.",
        "Concludes that ceramic artists never paint indoor lighting because all courtyard art looks identical.",
      ],
      correct: 1,
      rubric: {
        what: "comparing two documented artworks on a shared theme using visible treatment differences and supplied cultural context without stereotyping",
        notYet:
          "Describes only one artwork, states vague preferences, or makes broad stereotypes about an entire culture.",
        partly:
          "Names a shared theme and visible differences between two works, but omits linking a difference to supplied context notes.",
        yes:
          "Identifies a shared theme and two clear visual treatment differences across two documented artworks and connects at least one difference to supplied context respectfully via annotations, text, or AAC.",
      },
    },
  },

  "aivo.art.4.dull-with-complement": {
    materials:
      "primary and secondary tempera paints, five-box saturation strip templates, palette knives or clean brushes, mixing recipe cards, and scrap swatches",
    teach:
      "Intensity—also called saturation or chroma—measures how bright and pure a color appears versus how soft, muted, or dull it looks. Instead of reaching straight for black or gray (which can make paint look chalky or flat), painters lower a color's intensity cleanly by adding tiny, measured steps of its wheel complement! Adding small touches of blue into bright orange shifts it step by step from vivid tangerine, to warm muted ochre, to rich earthy umber-brown. Recording each ratio on a bright-to-dull strip lets you reproduce quiet backgrounds that make focal colors sing.",
    guided: {
      prompt:
        "You painted a bright, vivid red-orange barn in the middle ground and now want a quieter, duller version of that exact red-orange for distant clay roofs without reaching for plain black paint. What should you mix into your red-orange in tiny steps?",
      choices: [
        "Pure yellow to turn the clay roofs glowing neon lemon.",
        "Small gradual touches of its wheel complement, blue-green (or green for red), lowering intensity step by step.",
        "Two full scoops of bright white only, keeping the color cool pale pink.",
      ],
      correct: 1,
      hint: "Look directly across the color wheel from your starting hue—tiny amounts of its opposite neutralize brightness.",
    },
    practice: {
      prompt:
        "Sam builds a four-step bright-to-dull saturation strip starting with pure yellow-orange and adding its complement, blue-violet. Step 1 is pure yellow-orange; Step 2 has a tiny pinpoint of blue-violet; Step 3 has a bit more blue-violet; Step 4 mixes closer to equal visual strength. How should the strip read from Step 1 to Step 4?",
      choices: [
        "From vivid bright yellow-orange, through softly muted golden mustard, to warm earthy tan, to a deep quiet neutral brown.",
        "From vivid yellow-orange straight to pure electric blue in Step 2, staying neon blue through Step 4.",
        "All four steps stay the exact same glowing brightness from start to finish.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each starting paint hue to the complementary paint you add in tiny touches to lower its intensity.",
      pairs: [
        ["Vivid red", "Add tiny steps of green"],
        ["Vivid blue", "Add tiny steps of orange"],
        ["Vivid yellow", "Add tiny steps of violet"],
        ["Vivid orange", "Add tiny steps of blue"],
      ],
    },
    check: {
      prompt:
        "While making a bright-to-dull green strip by adding red, Chloe dumps an equal huge spoonful of red into her green on Step 2, turning the entire puddle murky dark brown right away. How should she adjust her studio technique?",
      choices: [
        "Paint all four boxes the exact same murky brown and label them bright, medium, soft, and dull.",
        "Switch to adding bright yellow-green instead of red so the paint never changes.",
        "Start with a clean puddle of green for Step 1, then add just a tiny brush-tip speck of red at a time so at least three distinct saturation levels appear before reaching neutral brown.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a color's complement like a calm dimmer switch for brightness. Pure paint straight from the tube sits at 100% loud intensity—wonderful for small focal highlights, yet overwhelming if every tree, rock, and hill shouts at 100%! Dip just the very tip of your brush into the color sitting opposite on the wheel and stir it into a small puddle of your starting color. Paint Box 2, add one more tiny speck for Box 3, and a little more for Box 4. Jot down your simple recipe under each box (like 'green + 1 dot red') so you can remix that exact quiet tone anytime.",
    transfer: {
      setting: "painting a realistic autumn woodland",
      prompt:
        "You want one vivid golden-orange maple tree in the foreground to stand out naturally against quiet, earthy-orange fallen leaves and muted distant trees. How does complementary dulling help?",
      choices: [
        "Keep pure vivid orange for the foreground maple leaves and dull the surrounding leaf-litter orange with gradual touches of blue so the background recedes softly.",
        "Paint every single tree, branch, sky cloud, and leaf pile in pure unmixed neon orange.",
        "Wash out the entire woodland with plain clear water until no color stays on the page.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Inspect Marcus's recorded saturation strip for Violet: Box 1 = pure violet; Box 2 = violet + tiny speck of yellow (soft dusty plum); Box 3 = violet + moderate touch of yellow (muted gray-violet); Box 4 = balanced violet + yellow (warm neutral charcoal-brown). What confirms Marcus met the skill goal?",
      choices: [
        "He added plain black to every box until all four looked identical.",
        "He stepped gradually from pure violet to quiet neutral across four clearly distinguishable saturation levels using its complement yellow and logged every mixture.",
        "He mixed violet with red-violet so the strip became brighter instead of duller.",
      ],
      correct: 1,
      rubric: {
        what: "lowering a hue's saturation gradually with its complement across an ordered strip and recording the mixtures",
        notYet:
          "Produces a single muddy puddle, uses an unrelated non-complementary color, or shows no noticeable drop in intensity.",
        partly:
          "Creates two saturation levels with a complementary mix, or jumps abruptly to brown without intermediate muted steps or mixture notes.",
        yes:
          "Builds an ordered bright-to-dull strip by adding small successive amounts of a color's complement, achieving at least three distinct saturation steps and recording the mixture notes.",
      },
    },
  },

  "aivo.art.4.keep-sketchbook-habit": {
    materials:
      "bound sketchbook, tactile collage journal, digital drawing folder, or AAC art-log binder, date stamps/stickers, and idea index tabs",
    teach:
      "Professional artists treat a sketchbook not as a gallery of perfect finished pieces, but as a living laboratory for questions, thumbnail tests, textures, and color recipes. Building a steady habit of at least two dated entries each week across a month—whether drawn in pencil, pasted as tactile rubbings, logged digitally, or created with AAC captions—gives you a rich archive of experiments. Flexible session lengths and restful breaks are completely welcome; the magic happens when you flip back weeks later and retrieve an earlier discovery to fuel a brand-new artwork.",
    guided: {
      prompt:
        "During Week 4 of your monthly sketchbook habit, you start planning a major mixed-media landscape painting. How does maintaining dated sketchbook entries over the past three weeks pay off right now?",
      choices: [
        "It lets you hide your sketchbook in a closed drawer so nobody ever looks at older drafts.",
        "It proves you should redraw every old sketch identically from Week 1.",
        "You can flip back through dated pages, retrieve a successful tree-bark texture test or cloud palette from Week 2, and apply it directly to your new landscape.",
      ],
      correct: 2,
      hint: "Think about how an archive of dated experiments supports real studio decisions weeks later.",
    },
    practice: {
      prompt:
        "On Tuesday of Week 2, Jordan feels tired after a long school day and worries that a sketchbook entry has to be a fully shaded two-hour portrait. Which plan honors a sustainable, accessible sketchbook habit?",
      choices: [
        "Skip sketching for the rest of the month because short studies do not count.",
        "Take a short break, then log a focused dated experiment—such as three quick texture rubbings or a digital color swatch with an AAC note—and return for a second entry later in the week.",
        "Tear out Week 1's pages so the notebook looks completely clean and empty again.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each studio practice to whether it builds an accessible, useful sketchbook habit or blocks it.",
      pairs: [
        ["Dating two entries weekly (sketches, tactile swatches, or digital saves)", "Builds a trackable monthly art archive"],
        ["Tagging an experimental ink splatter to reuse on next month's poster", "Retrieves an earlier discovery for later work"],
        ["Taking breaks and flexing session lengths across accessible formats", "Supports sustainable creative rhythm"],
        ["Ripping out every experimental page that looks unfinished or messy", "Erases valuable learning experiments"],
      ],
    },
    check: {
      prompt:
        "Review four students' monthly sketchbook logs (minimum goal: two dated entries per week over four weeks, plus retrieving one past idea). Which record demonstrates the full habit?",
      choices: [
        "Eight dated entries spread two per week across four weeks—including pencil thumbnails, fabric rubbings, and color tests—with a Week 2 bridge study tabbed and adapted into a Week 4 print.",
        "Eight frantic doodles all drawn in the last ten minutes of Week 4 with no dates.",
        "Two polished drawings in Week 1 followed by three completely empty weeks.",
      ],
      correct: 0,
    },
    reteach:
      "Think of your sketchbook like a friendly studio pantry: twice a week you tuck in a dated jar of ideas—maybe a leaf contour drawing on Monday, a taped paper-color test on Thursday, or a digital collage note with an AAC tag. Every entry does NOT have to look museum-ready, and short calm sessions or needed breaks are totally fine! At the end of the month, shop your own pantry: stick a colored tab on one favorite experiment from earlier weeks and bring it right into your next big project.",
    transfer: {
      setting: "preparing for an annual portfolio share",
      prompt:
        "During an open studio portfolio night, a visitor asks why you included a messy dated sketchbook page of five cloud-shading trials right next to your finished coastal painting. How can you explain your process?",
      choices: [
        "Apologize for leaving scratch paper inside your folder by accident.",
        "Show the date on the earlier sketchbook trial and explain how retrieving that tested brush method directly shaped the storm clouds in your finished painting.",
        "Tell the visitor that artists only open sketchbooks after a painting is already framed.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Nadia uses a tablet drawing folder with dated captions as her accessible sketchbook because holding thin pencils fatigues her hand. Over four weeks she saves two dated studies weekly—pattern layouts, color palettes, and cropped photo studies—and adapts her Week 1 geometric border into her Week 4 printmaking plate. Does Nadia meet the sketchbook habit goal?",
      choices: [
        "No, because only spiral-bound paper notebooks with graphite pencils count as sketchbooks.",
        "No, because she adapted an earlier idea instead of inventing something completely unrelated in Week 4.",
        "Yes—she maintained two dated accessible entries per week for a month and purposefully retrieved an earlier experiment to inform later work.",
      ],
      correct: 2,
      rubric: {
        what: "maintaining at least two dated accessible sketchbook entries per week over a month and retrieving an earlier experiment for later work",
        notYet:
          "Records fewer than two entries per week consistently, omits dates, or never revisits earlier pages when planning later artwork.",
        partly:
          "Logs regular dated entries across most weeks, but does not yet retrieve or apply an earlier experiment in subsequent work.",
        yes:
          "Maintains at least two dated sketchbook, tactile, digital, or AAC-supported entries per week across four weeks (honoring flexible pacing) and retrieves one earlier experiment for a later project.",
      },
    },
  },

  "aivo.art.4.lead-eye-movement": {
    materials:
      "design grids, repeating cut-paper shapes or stamps (leaves, footprints, fish, stepping stones), clear removable acetate overlays, and dry-erase tracing markers",
    teach:
      "Visual movement is the principle of design that guides a viewer's eye through an artwork along a deliberate path instead of letting attention stall in one spot. One reliable way to build movement is arranging repeated elements—such as drifting autumn leaves, leaping koi fish, or curved stepping stones—along a sweeping S-curve or diagonal across at least two areas of the page. Laying a removable clear acetate sheet over your finished design lets you trace the repeating trail with a dry-erase arrow and verify that your visual route travels smoothly where you intended.",
    guided: {
      prompt:
        "You want the viewer's eye to travel diagonally from the lower-left corner of a nighttime mural up toward a glowing full moon in the upper-right sky. Which arrangement of repeated glowing fireflies creates clear diagonal movement?",
      choices: [
        "Arrange a winding trail of bright fireflies stepping gradually larger-to-smaller along a diagonal arc from the lower-left grass right up toward the upper-right moon.",
        "Cluster every single firefly into one tight motionless ball glued over the exact center of the moon.",
        "Line up four stiff fireflies strictly along the very bottom horizontal paper border.",
      ],
      correct: 0,
      hint: "Picture stepping stones across a stream: place repeated shapes along the diagonal path so the viewer's gaze hops smoothly from one to the next.",
    },
    practice: {
      prompt:
        "Laying a clear acetate overlay over her collage of swimming paper minnows, Lena traces the line formed by the repeated fish: they sweep smoothly from the bottom right, curve around a kelp stalk in the middle, and arch toward a sunken treasure chest in the upper left. What does her overlay trace verify?",
      choices: [
        "The minnows form a motionless vertical fence blocking the left side of the page.",
        "Every minnow is glued strictly outside the frame border.",
        "The repeated minnows build a unified curved viewing route linking multiple areas of the composition.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each arrangement of repeated visual elements to the type of movement it creates.",
      pairs: [
        ["Falling maple leaves curving in an S-shape from upper left to lower right", "Curved flowing movement"],
        ["Stepping-stone circles climbing diagonally from bottom left toward a hillside cabin", "Diagonal directional movement"],
        ["Identical squares stacked flat in a rigid unmoving border along the bottom edge", "Static horizontal base"],
        ["Clear overlay arrow connecting repeated birds across foreground and sky", "Verified visual movement route"],
      ],
    },
    check: {
      prompt:
        "Toby designs a poster with eight repeated colorful kites intended to lead the viewer's gaze across the sky toward a hilltop festival tent, yet his removable overlay shows all eight kites bunched solely inside the upper-left corner with empty space between them and the tent. What revision builds true cross-page movement?",
      choices: [
        "Stack two more kites directly on top of the upper-left bunch so the corner gets heavier.",
        "Space and angle the repeated kites along a sweeping curved or diagonal trail stretching from the upper-left sky right across toward the festival tent.",
        "Erase the festival tent and leave only one single kite in the middle.",
      ],
      correct: 1,
    },
    reteach:
      "Think of repeated elements like musical notes flowing across a song—or footprints left in fresh snow! When you drop one dot here and scatter shapes randomly everywhere, the viewer's eyes bounce around confused. Instead, lightly pencil a sweeping curve (like a big letter S or a slanted ramp) across at least two zones of your paper, place your repeated shapes—birds, ripples, blossoms, triangles—along that secret path, and then test it with a clear plastic overlay to trace whether your finger rides the curve effortlessly from start to finish.",
    transfer: {
      setting: "designing a science museum hallway poster",
      prompt:
        "Your class is creating a poster explaining butterfly migration from north to south across a map illustration. How can repeated orange butterfly silhouettes create movement that communicates the journey?",
      choices: [
        "Place one lone butterfly inside a dark square box in the far bottom corner.",
        "Scatter butterflies completely randomly upside-down across the margins and title letters.",
        "Arrange repeated butterfly silhouettes flowing along a clear sweeping diagonal curve from the northern forest down to the southern mountain sanctuary.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Aisha presents a cut-paper design of golden musical notes swirling across a deep indigo page from a lower-left trumpet up into a starry upper-right corner, and demonstrates the route by tracing a smooth diagonal curve on a removable acetate sheet. Which statement evaluates her design accurately?",
      choices: [
        "Her repeated musical notes travel across multiple zones along a coherent curved diagonal path clearly confirmed by her overlay trace.",
        "Her design lacks movement because musical notes are static shapes unless a real trumpet plays loudly in the room.",
        "She should erase the curved trail and line the notes up in one tight vertical column on the far left edge.",
      ],
      correct: 0,
      rubric: {
        what: "arranging repeated visual elements along an intentional curved or diagonal path to guide eye movement across a design",
        notYet:
          "Scatters shapes randomly or groups them in one isolated corner without forming a directional path across zones.",
        partly:
          "Repeats shapes in one section along a slight tilt, but breaks the trail before carrying attention across two distinct areas.",
        yes:
          "Arranges repeated elements cleanly along an intentional curved or diagonal path spanning at least two composition areas and traces the route clearly with a removable overlay.",
      },
    },
  },

  "aivo.art.4.lead-with-lines": {
    materials:
      "landscape and narrative drawing sheets, clear tracing overlays, ruler/pointer wands, artwork reproductions, and AAC directional cards",
    teach:
      "In composition, an implied or leading line does not have to be a literal painted arrow—it can be a winding dirt road, a wooden bridge railing, a character's outstretched arm, or even the direction a person's eyes gaze across the scene! Artists build leading lines on purpose so viewers naturally follow that path straight toward the focal point. Checking your work with a clear overlay or AAC-directed pointer reveals immediately whether your road, fence, or gaze actually arrives at your chosen focal area—or accidentally exits off an empty edge of the page.",
    guided: {
      prompt:
        "In a storybook watercolor, the focal point is an old wooden treehouse perched in the upper-right oak tree. Which implied leading line directs the viewer's gaze straight toward the treehouse?",
      choices: [
        "A row of flat horizontal clouds floating straight off the far left margin.",
        "A curving wooden boardwalk and a child pointing upward from the lower-left path directly toward the treehouse.",
        "A tall solid brick wall blocking the entire lower half of the picture.",
      ],
      correct: 1,
      hint: "Trace where the boardwalk and pointing gesture aim—do they steer attention right into the upper-right treehouse?",
    },
    practice: {
      prompt:
        "Inspect a portrait painting where a young baker stands on the left side looking intently downward and right toward a glowing braided loaf resting on a wooden counter. What type of implied line leads the viewer directly to the bread?",
      choices: [
        "A vertical frame border surrounding the canvas",
        "A decorative checkerboard pattern on the back wall",
        "The baker's focused line of sight (gaze) aimed directly at the braided loaf",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each scene element to the kind of leading line it creates toward a focal area.",
      pairs: [
        ["Winding gravel trail narrowing toward a red covered bridge", "Architectural or landscape path"],
        ["Explorer lifting a lantern and pointing toward a glowing cave arch", "Gesture leading line"],
        ["Three curious cats on a fence all staring at one bluebird on a wire", "Gaze (sightline) leading line"],
        ["Wooden pier planks converging straight toward a lighthouse door", "Structural converging edge"],
      ],
    },
    check: {
      prompt:
        "While checking his autumn park sketch with a clear overlay pointer, Leo realizes his paved bike path curves straight from the bottom center off the far-left edge—completely bypassing his focal brass fountain on the right! How can Leo revise the path?",
      choices: [
        "Redirect the curve of the bike path (or add a branching stone walkway) so its edge sweeps cleanly toward the brass fountain on the right.",
        "Erase the brass fountain so the empty left edge becomes the whole painting.",
        "Add five unrelated bright neon arrows floating in the sky above the trees.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a leading line as a polite tour guide built right into your picture's story. Instead of hanging a giant 'LOOK HERE' sign over your focal point, ask: what natural road, river, fence, outstretched arm, or pair of eyes already belongs in this scene? Aim that element straight toward your star subject! Then rest your fingertip or pointer wand on the starting edge of that road or gaze and glide smoothly forward—if your finger lands right on your focal point, your implied line is doing its job.",
    transfer: {
      setting: "illustrating a graphic-novel splash panel",
      prompt:
        "You are drawing a single-page comic panel introducing a secret rooftop conservatory hidden on the upper-left roof across the street. How can you use an implied leading line so readers spot the glowing glasshouse immediately?",
      choices: [
        "Have every rooftop character face straight down at their shoelaces in the bottom-right corner.",
        "Draw empty horizontal apartment windows with no diagonal alignment anywhere.",
        "Angle a string of patio lights and a skylight ledge diagonally upward from the foreground balcony straight toward the glowing conservatory.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Nora draws a museum courtyard scene with a bronze whale sculpture as her focal point near the upper-right thirds intersection. She adds diagonal floor tiles converging toward the whale AND draws two visitors in the foreground gazing upward at the sculpture. When she traces both routes on her overlay, both lines meet at the whale. What makes her composition effective?",
      choices: [
        "She hid the bronze whale behind the two visitors so nobody sees it right away.",
        "She combined architectural lines (floor tiles) and human sightlines (gaze) so natural implied lines converge smoothly onto her designated focal area.",
        "She removed every human figure so only geometric tiles remained in the scene.",
      ],
      correct: 1,
      rubric: {
        what: "incorporating an implied leading line (path, gesture, or gaze) that guides attention toward a designated focal area",
        notYet:
          "Draws paths, gestures, or gazes that lead off empty page margins away from the focal subject or omits directional cues.",
        partly:
          "Includes a directional element near the focal point, but the angle stops short or competes with stronger lines pulling attention elsewhere.",
        yes:
          "Introduces a natural implied line—such as a road, gesture, or gaze—directed clearly toward a designated focal area and traces that route accurately via overlay or pointer.",
      },
    },
  },

  "aivo.art.4.make-one-focus": {
    materials:
      "colored construction paper, contrast-map tracing sheets, value-and-hue swatches, collage shapes, and focal-point marker tags",
    teach:
      "Emphasis (creating one dominant focal area) gives a design an unmistakable anchor so the viewer's eye knows where to land first. Artists establish emphasis through contrast—making one chosen area sharply different from everything around it in SIZE (one huge circle amid tiny dots), COLOR (one warm scarlet blossom amid cool blue-greens), or VALUE (one luminous white lantern against deep charcoal shadows). Creating an annotated contrast map lets you compare your chosen focal zone against surrounding elements objectively—remembering that visual contrast is measurable even though every viewer's personal taste differs.",
    guided: {
      prompt:
        "You are designing a cut-paper geometric poster filled with forty small, quiet pale-gray triangles. Which single addition uses contrast of both size and color to establish one unmistakable dominant focus?",
      choices: [
        "Add one more tiny pale-gray triangle identical to the other forty.",
        "Color every single one of the forty triangles a different neon rainbow shade.",
        "Place one large, vivid vermilion-orange circle anchored near a focal zone so its scale and warm color stand sharply apart from the quiet gray triangles.",
      ],
      correct: 2,
      hint: "Emphasis works when ONE chosen zone clearly breaks away from the surrounding pattern in size, hue, or light-dark value.",
    },
    practice: {
      prompt:
        "On her contrast map for a nighttime harbor print, Hana labels the surrounding docks, boats, and water 'low-value dark blues and grays (Steps 4–5)' and labels the lighthouse beacon 'high-value bright white and warm gold (Step 1).' Which type of contrast primarily establishes her single focal area?",
      choices: [
        "Strong light-versus-dark value contrast (paired with a warm hue accent) separating the glowing beacon from the dark surroundings",
        "Making every boat on the water identical in brightness to the lighthouse light",
        "Removing all dark blues so the entire harbor is painted pale yellow",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each studio design choice to the contrast strategy establishing its single focal area.",
      pairs: [
        ["One towering sunflower amid a field of tiny grass blades", "Size contrast"],
        ["One bright crimson umbrella in a sea of cool blue-gray raincoats", "Color (hue) contrast"],
        ["One crisp pale moon glowing inside a deep black silhouette forest", "Value contrast"],
        ["Twenty equally bright, equally giant spinning stars filling every corner", "Competing areas (no single focus)"],
      ],
    },
    check: {
      prompt:
        "Marcus paints a wildlife poster where a bright yellow frog, a huge blazing red dragonfly, a neon orange mushroom, and a giant glowing white waterfall all compete at maximum contrast in four different corners. How can Marcus revise his poster to establish ONE clear dominant focus on the frog?",
      choices: [
        "Add a fifth bright purple rainbow snake right beside the mushroom.",
        "Quiet the value and color intensity of the mushroom, dragonfly, and waterfall while keeping high contrast and crisp detail focused on the yellow frog.",
        "Paint a solid gray rectangle covering the frog so the mushroom wins.",
      ],
      correct: 1,
    },
    reteach:
      "Imagine a choir singing softly while ONE soloist steps forward with a clear bright note—that soloist is your focal point! If every singer shouts at top volume at once, nobody can pick out the melody. In art, pick your single soloist first and give it ONE strong superpower that the background choir does NOT share: much larger size, sharply brighter color, or high light-against-dark value contrast. Then check your contrast map: does every surrounding area stay slightly calmer so your chosen focal area stays dominant?",
    transfer: {
      setting: "designing a school concert flyer",
      prompt:
        "You are laying out a flyer for the spring orchestra concert and want the illustrated golden cello to serve as the single dominant visual focus before viewers read the smaller event details. Which layout strategy builds strong emphasis?",
      choices: [
        "Keep the golden cello large and luminous against a calm deep-navy backdrop while setting the surrounding musical staff lines and text in quieter muted pale tones.",
        "Surround the golden cello with thirty equally giant flaming gold trumpets and bright red drums.",
        "Shrink the golden cello to thumbnail size in the dark navy corner so the border stripes stand out most.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Why do art teachers ask students to explain their dominant focus with an annotated contrast map (comparing size, value, or color across zones) rather than asking the whole class to vote on which corner they personally like best?",
      choices: [
        "Because personal votes always pick the left side of a rectangle automatically.",
        "Because contrast maps forbid artists from ever using bright colors in a drawing.",
        "Because an annotated contrast map shows concrete, observable differences in size, hue, or value between the designated focal zone and its surroundings without claiming unanimous viewer preference.",
      ],
      correct: 2,
      rubric: {
        what: "establishing a single dominant focal area through clear size, color, or value contrast verified with a contrast comparison",
        notYet:
          "Treats all regions with equal visual weight or scatters multiple competing high-contrast zones across the design.",
        partly:
          "Designates a focal area and introduces slight contrast, but a nearby secondary feature still competes equally for attention.",
        yes:
          "Designates one clear focal area, distinguishes it decisively through size, hue, or value contrast, and documents how it differs from surrounding areas using an annotated contrast map.",
      },
    },
  },

  "aivo.art.4.model-form-light": {
    materials:
      "matte white foam spheres and cylinders, single clamp desk lamp, graphite drawing pencils (2H–6B), blending stumps, and light-direction arrow cards",
    teach:
      "Shading transforms a flat 2D circle or rectangle into a solid 3D sphere or cylinder—a process called modeling form with light. Start by marking ONE clear light-source direction with a small arrow on your margin, such as upper-left. On a sphere or cylinder under that single lamp, the side facing the light stays brightest, the curved surface transitions smoothly through soft midtones as it turns away, and the far turning side falls into deeper shadow. Checking your shading continually against a real lit foam model keeps every value transition natural and coherent.",
    guided: {
      prompt:
        "A single clamp lamp shines from the upper-right corner onto a matte white clay sphere resting on your studio desk. Where should you place the lightest lit surface and the darkest shaded curve on your drawing?",
      choices: [
        "Lightest area on the upper-right side facing the lamp, transitioning smoothly through curved midtones to the deepest shadow curving along the lower-left side away from the lamp.",
        "Darkest black graphite facing the upper-right lamp and bare white paper tucked along the lower-left underside.",
        "Flat uniform medium gray inside the entire circle with a thick black marker ring around the rim.",
      ],
      correct: 0,
      hint: "Trace straight rays from the upper-right lamp arrow: whatever curves directly toward the lamp catches the most light.",
    },
    practice: {
      prompt:
        "You are shading a standing white paper-towel cylinder lit cleanly from the left side. Unlike a sharp box with sudden flat corners, how should the graphite tones change across the curved side of the cylinder from left to right?",
      choices: [
        "Stay pure white halfway across and drop suddenly in one hard vertical black stripe down the exact middle.",
        "Shift smoothly in vertical tonal bands from bright light on the left, through even mid-gray across the center curve, into darker shadow along the turning right edge.",
        "Break into random dark polka dots scattered unevenly across both left and right sides.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each observation from a single-lamp sphere or cylinder study to the lighting principle it demonstrates.",
      pairs: [
        ["Arrow drawn at upper-left margin pointing toward the form", "Marked single light direction"],
        ["Bright pale area curving directly toward the lamp", "Lit facing side"],
        ["Smoothly blended midtone bands wrapping the curved belly", "Gradual tonal transition"],
        ["Deepest shaded zone on the curve turned away from the lamp", "Darker turning shadow side"],
      ],
    },
    check: {
      prompt:
        "Comparing his shaded sphere drawing against the real lit foam sphere on his table, Kai notices his drawing looks flat like a striped beach ball with harsh white-gray-black jumps instead of a smooth round curve. What technique will make the sphere look genuinely solid?",
      choices: [
        "Draw thicker black outline rings around each stripe to make the jumps even sharper.",
        "Erase all shading and color the whole circle light blue.",
        "Curve his pencil strokes gently with the sphere's contour and blend softly between adjacent light, middle, and dark tones so no harsh stripe edges interrupt the curve.",
      ],
      correct: 2,
    },
    reteach:
      "Hold a plain white ball or mug under ONE single lamp and squint slightly—squinting hides tiny distractions and shows the big light side and dark side right away! Mark a tiny arrow on your paper showing where the lamp lives so you never forget mid-drawing. Keep your light side soft and pale, wrap curved graphite strokes gently around the belly like longitude lines on a globe, and darken smoothly as the surface turns away from your arrow. Checking back and forth between your drawing and the real object turns flat circles into solid 3D forms.",
    transfer: {
      setting: "sketching fruit for a classroom cookbook",
      prompt:
        "You are drawing a smooth green apple lit from a sunny window on the left side for the cover of a class recipe book. How does modeling a sphere help you shade the apple realistically?",
      choices: [
        "Shade both the left and right edges equally black while leaving a flat white stripe right down the center.",
        "Keep the upper-left curve facing the window lightest, blend curved midtones smoothly around the apple's belly, and deepen the turning right side away from the window.",
        "Color the entire apple one solid flat green so no light direction is visible.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Review two student drawings of a horizontal cylinder lit from directly above. Drawing A has its brightest band running along the top ridge, smooth midtones curving down both upper flanks, and deepest shading along the curved underside. Drawing B has its brightest white stripe underneath the bottom and deepest black across the top ridge. Which drawing accurately reflects the marked top light source?",
      choices: [
        "Drawing A—the curved surface facing the overhead lamp receives the brightest light while the underside turning away falls coherently into deeper shadow.",
        "Drawing B—light from overhead always skips the top of a cylinder and bounces solely onto the bottom.",
        "Neither drawing—horizontal cylinders can only be shaded when lit from behind.",
      ],
      correct: 0,
      rubric: {
        what: "modeling a 3D sphere or cylinder with coherent light-to-shadow shading tied to a single marked light direction",
        notYet:
          "Shades uniformly flat or places light and shadow patches on conflicting sides that contradict the marked light source.",
        partly:
          "Places light and dark on roughly correct sides, but uses abrupt unblended stripes or skips checking transitions against the model.",
        yes:
          "Marks a single light direction, shades a sphere or cylinder with a lighter facing side, darker turning side, and smooth gradual transition verified against an observed model.",
      },
    },
  },

  "aivo.art.4.push-past-first": {
    materials:
      "mind-map branching sheets, SCAMPER art prompt deck (Substitute, Combine, Adapt, Modify, Put to another use, Eliminate, Reverse), pencils, and AAC strategy cards",
    teach:
      "The first idea that pops into your mind for an art prompt is usually the most familiar one—which is why artists use structured thinking tools like Mind Maps and SCAMPER to push past their first impulse into genuinely surprising territory. A Mind Map branches outward from your starting word into unexpected connections, while SCAMPER lets you transform a basic idea deliberately: Substitute a material, Combine two unrelated subjects, Adapt a habitat, Modify scale dramatically, Put an object to a new use, Eliminate a usual part, or Reverse inside and outside. Marking WHICH tool operation sparked your new sketches shows real creative agency.",
    guided: {
      prompt:
        "For the prompt 'Invent a Fantastic Vehicle,' your very first idea is a standard red race car. You draw the SCAMPER card 'COMBINE' and the card 'SUBSTITUTE.' Which pair of transformed sketches truly pushes past that first idea?",
      choices: [
        "Sketch 1: a slightly longer red race car; Sketch 2: the exact same race car painted blue.",
        "Sketch 1 (Combine): a library hot-air balloon carried by giant glass jellyfish tendrils; Sketch 2 (Substitute): a bicycle sculpted from woven willow branches with waterwheel paddles.",
        "Sketch 1: a blank road with no vehicle; Sketch 2: copying a photograph of the school parking lot.",
      ],
      correct: 1,
      hint: "Look for sketches where the SCAMPER operations genuinely transformed the vehicle's structure, materials, or purpose—not just a minor paint swap.",
    },
    practice: {
      prompt:
        "Maya starts with an ordinary ceramic teacup as her first sculpture idea, then applies the SCAMPER operation 'MODIFY (Magnify/Distort)' and a Mind Map branch from 'teacup → forest → moss → cozy shelter.' Which transformed sculpture concept clearly marks how the strategy pushed her past Idea 1?",
      choices: [
        "A hollow mossy teacup-shaped treehouse sculpture with curved vine stairs and miniature doorway (sparked by Mind Map + Modify scale).",
        "A plain white teacup with a slightly thinner pencil outline.",
        "Putting the teacup idea away and tracing a friend's finished owl instead.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each transformed bird-house sculpture concept (starting from a basic wooden box) to the SCAMPER operation that generated it.",
      pairs: [
        ["Build the walls from coiled terracotta clay instead of wood", "Substitute (material)"],
        ["Merge a hanging birdhouse with a spinning wind-chime lantern", "Combine (two objects)"],
        ["Flip the roof underneath like a giant bowl catching rain for a birdbath", "Reverse (orientation/function)"],
        ["Remove solid walls completely, leaving an open woven twig lattice frame", "Eliminate (a usual feature)"],
      ],
    },
    check: {
      prompt:
        "Look at Devon's brainstorming web starting from 'Tree.' First branch: green oak tree. Second branch: oak tree with brown bark. Third branch: oak tree with one squirrel. Why hasn't Devon's mind map pushed past his first idea yet?",
      choices: [
        "Because mind maps cannot start with nature words like 'tree.'",
        "Because trees can only be transformed using watercolor paint.",
        "Because every branch stays trapped on the exact same literal oak tree instead of branching outward into unexpected metaphors, materials, scales, or SCAMPER transformations.",
      ],
      correct: 2,
    },
    reteach:
      "Think of your first idea like the front hallway of a huge creative house—it is a friendly place to step inside, NOT where you have to stay! Put your first idea in a circle in the middle of your page, then pick one SCAMPER superpower card to shake it up. Try 'Combine' (mix a tree with a musical instrument!), 'Reverse' (what if the roots grew into the sky like clouds?), or 'Modify' (shrink a mountain into a teacup!). Label each new thumbnail with the exact tool that invented it so you can see your own imagination stretching.",
    transfer: {
      setting: "creating a community playground mascot",
      prompt:
        "A neighborhood park asks fourth graders to propose a sculptural bench design, and almost everyone initially sketches a plain wooden bench with a dog statue beside it. How can using SCAMPER 'Adapt' or 'Combine' produce two bold, original proposals?",
      choices: [
        "Sketch a plain wooden bench painted green, and a second plain wooden bench painted blue.",
        "Combine a curling oversized book whose open pages form shaded curved seating, and adapt a fallen giant redwood log hollowed with carved story niches for sitting.",
        "Submit only the first plain bench sketch because originality makes carpentry confusing.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Sam's starting idea for a printmaking motif is a single ordinary umbrella. Using SCAMPER, Sam labels two new thumbnails: Thumbnail A ('Substitute': umbrella canopy made of overlapping giant autumn leaves) and Thumbnail B ('Reverse': upside-down umbrella floating like a tiny sailboat across rain puddles). Why does Sam's planning sheet demonstrate mastery?",
      choices: [
        "Sam applied explicit SCAMPER operations to generate two substantially transformed concepts and documented how each operation changed the starting idea.",
        "Sam threw away the umbrella theme entirely and drew two unrelated basketballs.",
        "Sam drew the identical umbrella twice with slightly heavier ink lines.",
      ],
      correct: 0,
      rubric: {
        what: "applying a mind map or explicit SCAMPER strategy to transform an initial idea into at least two substantially changed concepts",
        notYet:
          "Stops at the very first familiar idea or produces minor color/size tweaks without using an ideation tool.",
        partly:
          "Uses a mind map or SCAMPER prompt to produce one transformed idea, or skips documenting which strategy generated the change.",
        yes:
          "Applies a mind map or named SCAMPER operation to an initial art idea, generates at least two substantially altered concepts, and marks clearly how the tool produced them.",
      },
    },
  },

  "aivo.art.4.revise-named-problem": {
    materials:
      "works in progress, sticky diagnostic arrows, Before-and-After revision cards, studio tools matching current medium, and AAC revision boards",
    teach:
      "Revision is not punishment for making a mistake—it is how every working artist sharpens a piece in progress so it achieves what they actually intended! Start by pausing midway to diagnose ONE specific, observable problem: perhaps your focal owl disappears into a dark tree trunk of identical value, your papier-mâché sculpture leans sideways, or crowded background shapes swallow your hero figure. Make a targeted repair aimed directly at that named gap, then compare before and after (using photos, overlays, annotations, or AAC) to verify that the revision actually fixed the problem.",
    guided: {
      prompt:
        "Halfway through painting a desert twilight collage, Rosa steps back and spots a concrete problem: her dark purple coyote silhouette disappears completely against the equally dark indigo canyon cliffs right behind it. Which targeted revision directly addresses that named gap?",
      choices: [
        "Add bright glittery stickers along the top empty edge of the sky.",
        "Throw the entire canvas away without noticing why the coyote vanished.",
        "Lighten the canyon cliff band right behind the coyote with a pale dusty-rose twilight tint (or edge-light the coyote's back) so strong value contrast makes the coyote clearly readable.",
      ],
      correct: 2,
      hint: "Match the fix straight to the diagnosed cause—the coyote vanished because its value matched the cliff directly behind it.",
    },
    practice: {
      prompt:
        "While building a freestanding cardboard castle tower, Leo names a specific structural problem: the narrow circular base tips over whenever anyone walks past the table. After gluing a wider weighted base ring and adding four diagonal cardboard buttresses, how can Leo verify and document his revision?",
      choices: [
        "Paint the spire bright gold without ever checking whether the tower still tips over.",
        "Test that the castle now stands steadily during a gentle table-bump check and note on his Before/After card how the wider base and buttresses solved the instability.",
        "Lean the finished castle secretly against a heavy stack of dictionaries for display.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each named work-in-progress problem to the targeted studio revision that resolves it.",
      pairs: [
        ["Focal lantern blends into an equally bright yellow wall behind it", "Deepen the wall value around the lantern to create clear contrast"],
        ["Clay mug handle shows a hairline crack along the bottom join", "Re-moisten carefully, score/slip/compress a reinforcing clay fillet"],
        ["Painted tree branches look blurry and smudged into damp sky wash", "Let the background dry fully, then layer crisp opaque or dry-brush branches"],
        ["Paper collage border curls away from the backing board", "Lift loose flaps gently, spread smooth glue to the edges, and press flat"],
      ],
    },
    check: {
      prompt:
        "Why is naming ONE specific, visible problem before revising far more effective than simply saying 'My artwork looks bad, let me change random things'?",
      choices: [
        "Pinpointing a concrete gap lets you choose a targeted repair that protects the parts already working well and confirms whether the change succeeded.",
        "Artists are only permitted to make one pencil stroke during any studio revision.",
        "Random changes always damage the paper surface permanently.",
      ],
      correct: 0,
    },
    reteach:
      "Think of studio revision like a skilled bike mechanic listening closely before grabbing a wrench. Don't take apart the entire bike if only the front brake rubs! Step back three feet from your work in progress and finish this calm sentence: 'Right now, one visible problem getting in the way of my goal is ____.' Place a sticky arrow right beside that spot, plan ONE specific repair (boost contrast, reinforce a seam, crop clutter, darken shadow), carry it out carefully, and snap or sketch a Before/After check to celebrate how the fix worked.",
    transfer: {
      setting: "revising a school exhibition poster",
      prompt:
        "Before hanging your poster announcing the Spring Art Fair, you step across the hallway and notice the dark navy event date disappears completely over a dark forest-green painted hill at the bottom. Which focused revision solves the readability gap?",
      choices: [
        "Erase the main illustration at the top even though it reads clearly from afar.",
        "Rewrite the date in slightly smaller dark purple ink over the same dark green hill.",
        "Place a clean cream-colored cut-paper banner strip behind the event date so the navy letters stand out crisply against a light background.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Tessa documents her midway revision on a watercolor garden painting using an AAC card and sticky arrows: 'Problem: The foreground red tulip looked flat and merged into the middle-ground brick wall. Revision: Added cool shadow shading along the brick wall and painted bright pale-yellow sunlit highlights on the tulip petals. Result: The tulip now steps cleanly forward.' What makes Tessa's revision cycle complete?",
      choices: [
        "She waited until someone else told her to repaint the entire canvas from scratch.",
        "She identified a concrete visible gap, executed a matching targeted repair, and documented how the before-and-after change resolved the exact problem.",
        "She replaced every watercolor wash with black marker outlines to hide the wall.",
      ],
      correct: 1,
      rubric: {
        what: "diagnosing a specific visible problem in a work in progress, making a targeted revision, and documenting the before/after improvement",
        notYet:
          "Makes random unfocused alterations or starts over completely without naming an observable problem tied to artistic intent.",
        partly:
          "Names a genuine work-in-progress issue or makes a partial fix, but does not verify or explain how the revision improved the specific gap.",
        yes:
          "Pinpoints a specific visible problem in a work in progress, applies a focused revision that resolves it, and documents the before/after improvement clearly via annotations, text, or AAC.",
      },
    },
  },

  "aivo.art.4.sample-watercolor-techniques": {
    materials:
      "watercolor pan sets, 140 lb cold-press watercolor paper, round and flat brushes, water jars, paper towels, and three-box technique sheet templates",
    teach:
      "Watercolors respond dramatically to how much water sits on both the paper and your brush. In wet-on-wet, you paint onto already damp paper so pigments bloom softly with feathery, blended edges—ideal for misty clouds or glowing reflections. In dry-brush, you blot a lightly loaded brush on a towel and drag it across completely dry rough paper to leave broken, scratchy texture—perfect for tree bark, sparkling water, or dry grass. In a graded wash, you sweep horizontal strokes downward while adding a touch more water each pass so the color fades smoothly from rich dark value to pale transparent light. Practicing all three on a labeled technique sheet lets you select and pair two deliberately inside one finished painting.",
    guided: {
      prompt:
        "You want to paint misty twilight clouds that melt softly into each other with zero hard edges, followed—once completely dry—by rough, broken pine-bark texture on a foreground trunk. Which pairing of watercolor methods fits those two jobs?",
      choices: [
        "Wet-on-wet for the soft glowing clouds, and dry-brush on dry paper for the textured pine bark",
        "Dry-brush for the soft misty clouds, and wet-on-wet over dripping puddles for crisp scratchy bark",
        "One single flat unblended puddle for both clouds and bark while the paper stays soaked",
      ],
      correct: 0,
      hint: "Match wet paper to soft spreading edges and a lightly blotted brush on dry paper to broken textured marks.",
    },
    practice: {
      prompt:
        "While building her labeled watercolor technique sheet, Sofia loads her flat brush with deep ultramarine blue, sweeps a top band across tilted paper, dips gently into clean water before the next overlapping stroke, and repeats downward until the bottom fades to pale translucent sky. Which label accurately names this test patch?",
      choices: [
        "Dry-brush texture",
        "Wet-on-wet bloom",
        "Graded wash",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each visual result on cold-press watercolor paper to the watercolor technique that produces it.",
      pairs: [
        ["Soft feathery pigments bleeding gently across pre-wetted paper", "Wet-on-wet"],
        ["Broken, skipping marks revealing tiny white paper texture bumps", "Dry-brush"],
        ["Smooth, continuous shift from rich dark pigment down to pale tint", "Graded wash"],
        ["Crisp sharp edge where paint lands on completely dry paper", "Wet-on-dry controlled edge"],
      ],
    },
    check: {
      prompt:
        "Eli tries to demonstrate dry-brush grass blades on his watercolor technique sheet, yet his brush strokes spread out into wide blurry blobs with soft fuzzy borders. What caused that unexpected effect?",
      choices: [
        "Cold-press watercolor paper can never show broken dry-brush textures.",
        "Either the paper underneath was still damp or the brush carried too much water instead of being lightly blotted dry first.",
        "He used green watercolor paint instead of blue oil pastel.",
      ],
      correct: 1,
    },
    reteach:
      "Remember the simple water rule for watercolor: paint ONLY travels where water already lives! Want soft dreamy fog or sunrise blends? Brush clean water on the paper first so wet-on-wet paint glides and blooms softly. Want a smooth sky fading from deep blue overhead to pale horizon light? Tilt your board slightly and add a little more clean water on every stroke downward for a graded wash. Want crispy sparkles on lake ripples or rough cedar bark? Wait until the paper is totally dry, blot your brush gently on a paper towel, and skim across the bumpy grain for dry-brush.",
    transfer: {
      setting: "painting a coastal postcard illustration",
      prompt:
        "You are painting a watercolor postcard showing a calm sunset sky fading gradually from deep violet overhead to pale peach near the ocean, with broken sparkling foam glints skimmed across the dry dark foreground waves. Which two tested methods are working together?",
      choices: [
        "A graded wash for the smooth value shift across the sky and dry-brush for the crisp broken wave texture over the dry dark water",
        "Wet-on-wet for both the sharp dry foam glints and the brick-red border frame",
        "Dry-brush for the smooth seamless sky and plain dry crayon for the wet waves",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Inspect Priya's finished mountain-lake watercolor and her reflection card: 'I used a graded wash across the upper sky so the blue lightens smoothly toward the snowy ridge, and once dry, I used dry-brush strokes along the lower rocks to catch rough stone texture.' Which part of her painting confirms she combined both tested techniques intentionally?",
      choices: [
        "Every rock and cloud shows identical muddy brown edges painted in one single wet pass.",
        "She left the watercolor sheet blank and pasted magazine photos over the sky and rocks.",
        "The sky displays a continuous dark-to-light tonal shift while the dry foreground rocks show distinct broken pigment texture, each chosen for a clear visual job.",
      ],
      correct: 2,
      rubric: {
        what: "demonstrating and labeling wet-on-wet, dry-brush, and graded-wash techniques and combining two intentionally in a painting",
        notYet:
          "Produces washes with uncontrolled puddles across all boxes or misidentifies how paper moisture changes edge quality.",
        partly:
          "Demonstrates and labels the three test patches accurately, but applies only one effect or does not explain the visual purpose of each choice in the painting.",
        yes:
          "Creates accurately labeled wet-on-wet, dry-brush, and graded-wash samples, combines at least two deliberately in one finished painting, and points to the specific edge or value transition demonstrating each choice.",
      },
    },
  },

  "aivo.art.4.stitch-running-line": {
    materials:
      "blunt plastic or large-eye tapestry needles, embroidery yarn, pre-punched burlap or cardstock stitching mats, notched cardboard looms with warp strings, and adaptive grip guides",
    teach:
      "Fiber arts build sturdy, patterned surfaces by repeating a rhythmic, secure thread path. In a running stitch, a blunt needle guides yarn cleanly up from the back of burlap or punched cardstock and back down along an even rhythm—creating alternating dashes on both front and back while knotting or taping the tail securely so it cannot pull through. In simple card or frame loom weaving, you guide a weft thread repeatedly over one taut vertical warp string and under the next, then reverse the over-under pattern on the return row so the fibers lock tightly together. Using blunt needles, pre-punched guides, loom shuttles, or directed assistance ensures every artist can build fiber patterns comfortably.",
    guided: {
      prompt:
        "You are weaving yarn rows across a small notched cardboard loom strung with tight vertical warp cords. On Row 1, your weft yarn went OVER String 1, UNDER String 2, OVER String 3, UNDER String 4. How should Row 2 travel back across so the rows interlock cleanly instead of sliding loose?",
      choices: [
        "Reverse the sequence on Row 2 (OVER String 4, UNDER String 3, OVER String 2, UNDER String 1) so alternating over-under crossings lock the weave tight.",
        "Repeat the exact same path on top of Row 1 so both yarn lines sit uncrossed on the same side of every string.",
        "Cut the vertical warp strings halfway through Row 2 so the yarn hangs loose.",
      ],
      correct: 0,
      hint: "In plain tabby weaving, every new row alternates the opposite over-under crossing from the row right beneath it.",
    },
    practice: {
      prompt:
        "While sewing a running-stitch mountain contour across a burlap panel with a blunt tapestry needle, Omar notices his yarn loops keep bunching unevenly and his starting tail nearly pulled all the way out through the first hole. What two studio steps keep his running stitch neat and secure?",
      choices: [
        "Skip tying any knot and yank the thread as hard as possible until the burlap folds in half.",
        "Anchor the starting tail securely on the back (with a knot or tape tab), alternate front-to-back passages along evenly spaced stitches, and pull gently until the yarn lies flat without puckering.",
        "Glue loose cut yarn pieces on top of the cloth without passing the needle through the back.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each fiber-arts term or action to its accurate studio role.",
      pairs: [
        ["Taut vertical cords stretched between notches on a cardboard loom", "Warp threads"],
        ["Horizontal yarn guided over and under across the loom", "Weft thread"],
        ["Alternating up-from-back, down-from-front dashed stitching line", "Running stitch"],
        ["Gently combing each woven row downward with fingers or a fork", "Packing rows evenly so no loose gaps show"],
      ],
    },
    check: {
      prompt:
        "Inspect a student's finished small cardboard-loom weaving: the yarn edges pinch sharply inward like an hourglass instead of keeping straight parallel side edges. What common weaving habit caused the pinched waist, and how can they prevent it on the next row?",
      choices: [
        "They used too many different yarn colors across the loom.",
        "Cardboard looms always shrink in the middle whenever blue yarn is woven.",
        "Pulling the weft thread too tight on each turn pulled the outer warp strings inward; leaving a slight gentle bubble arch before gently packing down keeps side edges straight.",
      ],
      correct: 2,
    },
    reteach:
      "Think of both running stitches and card weaving as calm, steady two-beat rhythms! For a running stitch, anchor your yarn tail neatly on the back and chant softly or tap the beat: 'Up to the sun, down to the shade—up to the sun, down to the shade,' checking that the yarn lies smooth without bunching the cloth. For loom weaving, chant 'Over, under, over, under,' then flip on the return trip—'Under, over, under, over'—and gently nudge each row snug with a comb or plastic fork. Blunt needles, pre-punched cards, and partner loom-holders are great tools whenever they help your hands stay comfortable.",
    transfer: {
      setting: "mending and decorating a canvas tote patch",
      prompt:
        "Your class is stitching bright decorative patches onto reusable library tote bags using blunt needles and thick cotton yarn. Which sewing plan applies the running stitch neatly and durably?",
      choices: [
        "Secure the thread tail on the inside, pass the needle alternately in and out around the patch border with even stitch spacing, keep tension smooth so the fabric stays flat, and knot the end securely inside.",
        "Make one giant six-inch loose loop across the center of the patch and leave both yarn ends unknotted.",
        "Wrap yarn around the tote bag handles without passing through the patch fabric at all.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Amara uses a pre-punched foam guide and blunt tapestry needle with adaptive foam grip to sew two crisp parallel rows of alternating front-and-back running stitches across a fabric bookmark, tying off clean knots on the back so every stitch lies flat and secure. Does her piece meet the fiber-arts goal?",
      choices: [
        "No, because using a pre-punched guide and foam grip means it cannot count as real stitching.",
        "Yes—she executed a secure, consistent alternating front/back running-stitch line using accessible tools matched to her needs.",
        "No, because bookmarks must be woven on floor looms rather than stitched.",
      ],
      correct: 1,
      rubric: {
        what: "completing a secure, consistent running stitch or over-under loom/card weave with appropriate accessible tools",
        notYet:
          "Wraps yarn loosely over the surface without alternating front/back stitches or over-under crossings, or leaves ends unsecured so the work unravels.",
        partly:
          "Completes alternating stitches or weave crossings in parts, but skips crossings, pulls edges sharply out of alignment, or leaves one end unanchored.",
        yes:
          "Completes a clean, secure running-stitch line with alternating front/back passages or a consistent over-under loom/card weave with anchored ends using accessible tools or directed assistance.",
      },
    },
  },

  "aivo.art.4.walk-four-steps": {
    materials:
      "studied museum artwork prints, four-step Feldman Critique Ladder organizer (Describe → Analyze → Interpret → Judge), evidence arrows, and AAC critique deck",
    teach:
      "A complete four-step art critique follows a clear sequence—Describe, Analyze, Interpret, Judge—so your final evaluation grows out of careful looking rather than snap first impressions. Step 1 (Describe) inventories visible facts: subjects, colors, shapes, and medium. Step 2 (Analyze) examines how elements are arranged using principles like balance, contrast, movement, and focal point. Step 3 (Interpret) proposes a mood or meaning backed by details carried forward from Steps 1 and 2. Step 4 (Judge) makes a reasoned criterion-based judgment—explaining whether the artwork succeeds at its goal (such as storytelling, expressive mood, or craft) based on all prior evidence rather than just saying 'I like it.'",
    guided: {
      prompt:
        "You are walking through the four critique steps in order on a dramatic woodblock print of fishermen rowing beneath a towering blue wave. Which sequence places all four steps in the exact Feldman critique order?",
      choices: [
        "Judge first ('It is awesome'), then Describe, then skip Analyze, then Interpret.",
        "Interpret first, then Judge, then Analyze, then Describe last.",
        "Describe visible boats and wave shapes → Analyze diagonal movement and dark-light contrast → Interpret awe of nature's power → Judge its visual impact using the evidence gathered.",
      ],
      correct: 2,
      hint: "Start with pure observation (Describe), inspect arrangement (Analyze), build meaning (Interpret), and finish with a criterion-backed evaluation (Judge).",
    },
    practice: {
      prompt:
        "During Step 4 (Judge) of the four-step critique on a vibrant mosaic mural outside a community center, Maya wants to move past personal taste ('It's my favorite') into a criterion-based judgment carrying forward earlier evidence. Which Step 4 statement succeeds?",
      choices: [
        "This mosaic works strongly as a welcoming public mural because its repeating curved tile rhythms (from Analyze) and joyful gathering scenes (from Interpret) read clearly even from across the street.",
        "This mosaic gets ten stars purely because green tiles remind me of my backpack.",
        "This mosaic has blue glass tiles, smiling dancers, and a rectangular wall.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each critique statement about a painted autumn orchard scene to its exact step on the four-step critique ladder.",
      pairs: [
        ["Three ladders lean against leafy apple trees beside red baskets and golden grass.", "Step 1: Describe"],
        ["Diagonal ladder rails guide the eye toward the brightest crimson baskets near the lower-right third.", "Step 2: Analyze"],
        ["The warm sunlit glow and brimming baskets convey pride in a bountiful harvest.", "Step 3: Interpret"],
        ["The painting effectively achieves a celebratory harvest mood through cohesive warm color harmony and clear diagonal framing.", "Step 4: Judge"],
      ],
    },
    check: {
      prompt:
        "On his four-step critique organizer, Owen jumps straight to 'This sculpture looks confusing and I don't like it' inside Box 1 (Describe) before noting any shapes, materials, or layout. What happens when a critic skips straight to Judgment?",
      choices: [
        "Skipping straight to Judgment saves time and makes every artwork easier to understand.",
        "Snap judgment shuts down careful looking, causing the critic to miss visible details, compositional structure, and meaning that inform a fair criterion-based evaluation.",
        "Describe and Analyze are optional steps used only by adult museum directors.",
      ],
      correct: 1,
    },
    reteach:
      "Picture the four-step critique like climbing four sturdy stairs—each step carries your evidence up to the next landing! Stair 1 (Describe): Just name what your eyes literally see, like an inventory list. Stair 2 (Analyze): Notice HOW the artist arranged those ingredients—balance, contrast, leading lines, rhythm. Stair 3 (Interpret): Ask WHAT mood or idea those arranged clues communicate. Stair 4 (Judge): Decide HOW WELL the artwork achieves an artistic criterion (clarity, craftsmanship, expressive mood, storytelling), citing the exact clues you carried up from Stairs 1–3.",
    transfer: {
      setting: "serving on a student exhibition jury",
      prompt:
        "Your class selects artworks for the hallway bulletin board and practices the four-step critique on a peer's clay relief of a desert canyon before deciding how to caption it. You already completed Describe (layered terracotta ridges, tiny carved lizard), Analyze (overlapping diagonal canyon rims creating depth), and Interpret (vast quiet wilderness). What belongs in Step 4 (Judge)?",
      choices: [
        "List two more colors visible on the clay slab.",
        "State only 'I like lizards more than mountains.'",
        "Evaluate how effectively the overlapping carved depth and crisp relief shadows achieve a clear sense of vast desert scale for hallway viewers.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Examine Nadia's completed AAC critique ladder for a textile wall hanging: Describe = 'indigo dyed linen, white stitched concentric circles, hanging wooden dowel'; Analyze = 'radial symmetry centers the eye while dark-light thread contrast pops cleanly'; Interpret = 'rippling circles evoke calm water expanding outward'; Judge = 'succeeds strongly in design unity because its precise radial stitching and high value contrast hold attention calmly.' How does Nadia's ladder fulfill the skill?",
      choices: [
        "She mixed up Interpret and Describe by starting with feelings before listing linen and stitches.",
        "She worked through Describe, Analyze, Interpret, and Judge in exact order, carrying concrete visual evidence forward into a criterion-based final judgment.",
        "She left out Analyze because textiles only have colors rather than design principles.",
      ],
      correct: 1,
      rubric: {
        what: "completing Describe, Analyze, Interpret, and Judge in exact sequence while carrying visual evidence forward across steps",
        notYet:
          "Jumps straight to personal liking/disliking or scrambles steps without separating observation, arrangement, meaning, and criterion-based evaluation.",
        partly:
          "Completes most steps in order, but repeats inventory items in Analyze or bases Judge solely on personal preference rather than earlier evidence.",
        yes:
          "Works smoothly through Describe, Analyze, Interpret, and Judge in exact sequence using an accessible organizer, carrying concrete visual evidence forward into a criterion-based judgment.",
      },
    },
  },

  // =========================================================================
  // GRADE 5 (16 skills)
  // =========================================================================

  "aivo.art.5.balance-asymmetric-weights": {
    materials:
      "colored geometric cutouts in varied sizes and values, neutral mounting boards, clear center-axis overlays, and visual-balance seesaw diagrams",
    teach:
      "Asymmetrical balance makes a composition feel calm and steady WITHOUT copying identical mirror halves across the middle. Think of a playground seesaw: one large, dark, or high-contrast shape sitting near the left side can balance smoothly against a lively cluster of three or four smaller shapes spaced thoughtfully across the right side. Adjusting spacing, color intensity, or light-dark value lets you tune visual weight until neither side feels as if it is tipping off the page—then an overlay axis or AAC explanation documents how the unequal groups hold steady equilibrium.",
    guided: {
      prompt:
        "On a horizontal paper collage, you placed one large deep-navy square near the left third of the board, leaving the entire right two-thirds completely blank white. Which adjustment creates steady asymmetrical balance without turning the layout into mirror symmetry?",
      choices: [
        "Paste an identical second large deep-navy square in the exact mirror position on the right half.",
        "Pile three tiny dots right on top of the left square so the right side remains completely blank.",
        "Arrange a varied group of three smaller bright ochre and teal shapes spaced thoughtfully across the right side so their combined visual weight counterbalances the large left square.",
      ],
      correct: 2,
      hint: "Think of a balanced seesaw: balance one large visual weight on one side against a cluster of several smaller or brighter elements across the opposite side.",
    },
    practice: {
      prompt:
        "Inspect a coastal watercolor painting: a massive dark granite cliff rises along the left side, while across the open right bay three small crimson-sailed boats and a sunlit buoy cluster at different distances. Why does this asymmetrical layout feel steady?",
      choices: [
        "The combined bright color contrast and spaced grouping of the small boats and buoy counterbalance the heavy visual mass of the dark cliff across the center axis.",
        "The boats are exact mirror reflections of the granite cliff.",
        "The artist painted zero dark tones anywhere on the left half of the sheet.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each visual-weight principle to the way it functions in asymmetrical balance.",
      pairs: [
        ["Large dark boulder positioned slightly near center-left", "Single heavy visual anchor"],
        ["Cluster of four bright yellow wildflowers spaced across the right", "Counterbalancing small-element group"],
        ["Identical twin lanterns mirrored at equal distances left and right", "Symmetrical balance (not asymmetrical)"],
        ["All objects crammed along the far left margin with empty right margin", "Tipped, unbalanced layout"],
      ],
    },
    check: {
      prompt:
        "After laying a clear center-line overlay across his cut-paper poster, Mateo sees one large charcoal tree silhouette on the right and only a single faint pale-gray pebble near the center on the left. How can Mateo tune the visual weight asymmetrically without copying the tree?",
      choices: [
        "Cut an exact twin charcoal tree and glue it symmetrically on the left edge.",
        "Group several smaller high-contrast shapes—such as a flock of crisp flying birds and two stepped dark stones—spaced outward toward the left side to counterbalance the tree.",
        "Erase the faint pebble so the entire left half stays blank.",
      ],
      correct: 1,
    },
    reteach:
      "Picture a wooden balance beam with its fulcrum right at the vertical center line of your page. A heavy adult sitting closer to the middle balances smoothly against three smaller kids sitting farther out toward the opposite end! In visual art, large size, deep dark value, and intense bright hue all add 'visual weight.' Place your one big element off-center on one side, then slide three or four smaller shapes (or higher-contrast accents) across the opposite side until the picture stops feeling tilted—no mirror twins needed.",
    transfer: {
      setting: "arranging a school exhibition display wall",
      prompt:
        "As student curators hanging artworks on a hallway bulletin board, you have one large vertical watercolor landscape on the left side and four small square linocut prints left to hang on the right. How do you hang them using asymmetrical balance?",
      choices: [
        "Stack all four small prints straight on top of the large watercolor so everything hugs the left border.",
        "Hang only one small print and lock the other three in a closet so the sides stay unequal.",
        "Group the four small square prints in a tidy offset grid across the right zone, tuning spacing so the cluster visually equals the large vertical painting on the left.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Layla documents her collage with an acetate overlay drawing a light vertical balance line down the center: on the left sits one broad dark-plum crescent moon, and on the right sit five crisp pale-gold stars plus a medium terracotta roof silhouette spaced outward. Why does Layla's collage demonstrate asymmetrical balance?",
      choices: [
        "Unequal groups—one large dark shape versus several smaller bright and medium elements—achieve visual equilibrium across the central axis without using mirror symmetry.",
        "Both halves of her collage contain identical shapes reflected across a folding line.",
        "Every collage using stars and moons automatically counts as asymmetrical regardless of placement.",
      ],
      correct: 0,
      rubric: {
        what: "achieving visual equilibrium between one large element and several smaller elements without mirror symmetry",
        notYet:
          "Crowds all heavy elements onto one side leaving an unbalanced layout, or relies strictly on exact mirror symmetry.",
        partly:
          "Places unequal sizes on opposite sides, but leaves visual weight noticeably lopsided without tuning spacing or contrast.",
        yes:
          "Balances one large visual element against a cluster of smaller elements by adjusting spacing or contrast and documents the asymmetrical equilibrium clearly via overlay, text, or AAC.",
      },
    },
  },

  "aivo.art.5.choose-balance-type": {
    materials:
      "square and rectangular design boards, folding axis templates, compass or radial protractor stencils, cut-paper shapes, and balance-label cards",
    teach:
      "Visual designers organize compositions around three foundational types of balance—and choosing the structure deliberately shapes the mood of the artwork. Symmetrical balance mirrors matching elements across a central axis (vertical, horizontal, or diagonal), communicating calm formality and stability. Asymmetrical balance steadies unequal visual groups across an axis, feeling lively and informal. Radial balance arranges elements radiating outward from one shared center point like wheel spokes, flower petals, or stained-glass rosettes. Marking the exact axis, center point, or counterbalancing groups verifies that your design matches your chosen label.",
    guided: {
      prompt:
        "You want to design a ceremonial ceramic plate whose bold geometric motifs repeat evenly outward from one single center dot like a compass rose or sunburst. Which balance type and structural anchor should you choose and label?",
      choices: [
        "Radial balance anchored around a clearly marked center point from which motifs radiate in all directions",
        "Asymmetrical balance anchored by one large corner blob and empty opposite margins",
        "Horizontal symmetrical balance folded strictly along the bottom table line",
      ],
      correct: 0,
      hint: "Look for the balance type whose parts fan evenly outward around one central point.",
    },
    practice: {
      prompt:
        "Compare three finished fifth-grade prints: Print 1 mirrors identical carved ferns left and right across a centered vertical fold; Print 2 balances one large whale tail on the left against three leaping minnows on the right; Print 3 radiates eight woven ribbon loops around a central medallion. Which label set matches Prints 1, 2, and 3 in order?",
      choices: [
        "Print 1: Radial; Print 2: Symmetrical; Print 3: Asymmetrical",
        "Print 1: Symmetrical; Print 2: Asymmetrical; Print 3: Radial",
        "Print 1: Asymmetrical; Print 2: Radial; Print 3: Symmetrical",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each visual structure and supporting evidence to the balance type it demonstrates.",
      pairs: [
        ["Butterfly wings mirrored cleanly across one vertical center axis", "Symmetrical balance"],
        ["One towering pine trunk counterbalanced by a staggered flock of small finches", "Asymmetrical balance"],
        ["Mandala petals rotating evenly around one central dot", "Radial balance"],
        ["Dotted line marking where mirrored halves fold cleanly onto each other", "Axis of symmetry"],
      ],
    },
    check: {
      prompt:
        "Marcus turns in a colorful cut-paper square labeled 'Symmetrical Balance,' yet the left side displays one huge blue circle while the right side displays four tiny yellow triangles and a red zigzag. What mismatch does a check reveal?",
      choices: [
        "Blue circles cannot appear in any balanced artwork.",
        "Because the design sits inside a square, it must automatically be called radial balance.",
        "His artwork actually uses unequal visual groups (asymmetrical balance) rather than mirrored halves across an axis—so either the label or the layout needs revising to match.",
      ],
      correct: 2,
    },
    reteach:
      "Give every design a quick three-question test to lock in its balance label. Question 1: Can I fold the picture down a straight mirror line so both halves match twin-for-twin? If yes, mark the AXIS and label it SYMMETRICAL! Question 2: Do all shapes spin or burst evenly outward from ONE bull's-eye hub like bicycle spokes? If yes, mark the CENTER POINT and label it RADIAL! Question 3: Do different-sized groups balance steadily across the middle without matching twins? If yes, bracket the UNEQUAL GROUPS and label it ASYMMETRICAL!",
    transfer: {
      setting: "designing a school garden stepping stone",
      prompt:
        "Fifth graders are casting circular concrete stepping stones inlaid with colored glass tiles for the courtyard path. You want visitors looking straight down at the round stone to experience calm unity from every walking direction. Which deliberate balance structure suits a circular stepping stone best?",
      choices: [
        "Radial balance radiating glass-tile rings and petals evenly from a marked center medallion so the stone reads balanced from any angle",
        "Crowding every glass tile tightly along one curved edge while leaving three-quarters plain gray cement",
        "Stacking unequal rectangular arrows pointing strictly off the left side of the circle",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Priya designs a formal heraldic crest featuring twin silver ravens facing a central oak tree, draws a neat dashed vertical axis straight down the trunk on her overlay, and labels the piece 'Symmetrical Balance.' What proves her label and design align accurately?",
      choices: [
        "Because birds and trees always radiate outward from a center dot in radial symmetry.",
        "The matching ravens and mirrored oak branches align evenly across her accurately located central vertical axis.",
        "Because her crest uses cool colors, which automatically create symmetrical balance.",
      ],
      correct: 1,
      rubric: {
        what: "designing an intentional symmetrical, asymmetrical, or radial composition and verifying the label with structural markers",
        notYet:
          "Arranges shapes without clear balance structure or assigns a balance label that contradicts the visible composition.",
        partly:
          "Creates a balanced layout matching one balance type, but omits or misplaces the supporting axis, center point, or visual-group annotation.",
        yes:
          "Deliberately constructs a symmetrical, asymmetrical, or radial design and accurately labels it with a correctly placed axis, center point, or unequal-group markers supporting that classification.",
      },
    },
  },

  "aivo.art.5.claim-with-observations": {
    materials:
      "gallery reproduction sets, numbered evidence pin markers (1, 2, 3), Claim-and-Three-Observations organizer, and AAC interpretation boards",
    teach:
      "By Grade 5, interpretive art criticism builds a rich, persuasive case: make ONE clear claim about a work's mood or meaning, and support it with THREE distinct observed visual details drawn directly from the artwork—covering elements such as color palette, lighting, body posture, brushwork, spatial scale, or compositional framing. Equally important, respectful art dialogue recognizes that complex artworks can sustain MORE than one valid interpretation whenever a peer backs a different claim with their own solid visual observations.",
    guided: {
      prompt:
        "You study a painting of a lone brass lantern glowing inside a dim wooden boathouse while silver rain streaks across a wide open doorway overlooking dark water. You claim the mood feels 'sheltered and watchful.' Which set supplies THREE distinct visual observations supporting that claim?",
      choices: [
        "(1) It looks cozy, (2) I like boats, and (3) rain makes a soothing sound at home.",
        "(1) Thick dark beams surround the viewer like an enclosing frame, (2) the small golden lantern casts a warm local pool inside the shadowed room, and (3) diagonal silver streaks outside emphasize the damp cold storm beyond the open door.",
        "(1) The painting has brown wood, (2) it has more brown wood on the floor, and (3) the wood looks old.",
      ],
      correct: 1,
      hint: "Look for three separate, concrete visible features—not opinions or the exact same detail repeated three times.",
    },
    practice: {
      prompt:
        "During a museum seminar on a vibrant urban mural showing musicians playing beside flowering rooftop gardens, Sofia claims the mural celebrates 'resilient neighborhood joy' supported by three observations (warm golden washes, interlocking dancing figures, blooming vines climbing concrete walls). Her partner Mateo makes a second claim—that it highlights 'nature reclaiming city architecture'—and cites three different visual observations (roots splitting painted bricks, towering sunflowers larger than windows, birds nesting on fire escapes). How should the partners respond?",
      choices: [
        "Vote on one winner and erase the other person's three observations completely.",
        "Decide that neither interpretation works because they do not agree word for word.",
        "Recognize that both claims are well-supported because each rests on three separate, verifiable visual observations inside the mural.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each excerpt from a fifth-grade art critique to its precise component.",
      pairs: [
        ["The sculpture evokes quiet anticipation before change.", "Meaning or mood claim"],
        ["Observation 1: A figure stands perched on the very tip of a narrow bronze ledge.", "Spatial/pose observation"],
        ["Observation 2: Rough unpolished bronze across the shoulders contrasts with smooth gleaming hands.", "Surface-texture observation"],
        ["Another viewer could interpret the same figure as celebrating triumphant arrival if backed by three clues.", "Openness to alternative supported readings"],
      ],
    },
    check: {
      prompt:
        "Devon writes: 'This charcoal portrait conveys exhaustion. Clue 1: drooping eyelids. Clue 2: slumped shoulders leaning onto folded elbows. Clue 3: heavy smudge-darkened shadows pooling underneath the brow and chin.' Why does Devon's critique meet the Grade 5 standard?",
      choices: [
        "He linked a clear mood claim to three separate, concrete visual details spanning facial expression, body posture, and value shading.",
        "He guessed the artist's biography without examining the drawing itself.",
        "He listed three synonyms for 'tired' instead of naming visible features on the page.",
      ],
      correct: 0,
    },
    reteach:
      "Think of a Grade 5 meaning claim like a sturdy three-legged artist's easel—every leg has to touch a DIFFERENT spot on the canvas! Write or tap your mood/meaning claim on the top bar first. Then scan three different visual lenses to find your three separate legs: Lens 1 (Color & Value—bright, muted, shadowed?), Lens 2 (Pose, Gesture, or Subject—leaning, reaching, isolated?), Lens 3 (Composition or Texture—crowded, spacious, jagged strokes, smooth curves?). And when a classmate builds a different three-legged claim from the same artwork, enjoy seeing how deep great art can be!",
    transfer: {
      setting: "recording a student museum audio stop",
      prompt:
        "Your class records short audio-guide stops for a traveling print exhibition at the public library. Looking at a linocut showing tiny lanterns winding up a steep snowy mountain switchback under towering dark pines, which audio script offers a well-grounded interpretation?",
      choices: [
        "This print is awesome because winter snow reminds me of sledding with my cousins every January.",
        "This linocut conveys quiet determination through three visual clues: (1) tiny warm yellow lantern dots trace a steady climb upward, (2) steep jagged mountain diagonals emphasize a challenging ascent, and (3) dense black pine silhouettes frame the travelers' small scale against vast wilderness—though another viewer might read the glowing trail as welcoming homecoming.",
        "This print shows black ink on white paper and was carved by an artist using sharp gouges.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Inspect two AAC-annotated critique boards examining a surreal collage of an oversized open pocket watch floating above calm ocean waves with tiny sailboats gliding across its numbered dial. Board A pairs the claim 'time drifting gently into imagination' with (1) huge scale of the watch relative to tiny sailboats, (2) calm pale-blue horizontal horizon washes, and (3) softly blended water reflections merging with the watch rim—noting a peer's alternate reading about travel urgency is also valid if evidenced. Board B writes only 'clocks mean being late for school.' Which board meets the skill criterion?",
      choices: [
        "Board B, because short five-word sentences are always clearer than visual observations.",
        "Neither board, because surreal collages can never be interpreted with visual observations.",
        "Board A, because it anchors a clear meaning claim to three distinct visual details while honoring another supported interpretation.",
      ],
      correct: 2,
      rubric: {
        what: "supporting a mood or meaning claim with three separate visual observations while honoring alternative supported interpretations",
        notYet:
          "States a claim without verifiable visual evidence or repeats a single observation rather than offering three distinct clues.",
        partly:
          "Connects a claim to two distinct observations or insists only one single reading of the artwork can be acceptable.",
        yes:
          "Communicates a clear mood or meaning claim anchored to three distinct observed visual details via annotations, text, audio, or AAC and remains open to another supported interpretation.",
      },
    },
  },

  "aivo.art.5.combine-media-jobs": {
    materials:
      "heavy mixed-media paper, watercolor or tempera paint, patterned collage papers, oil pastels, ink pens, glue matte medium, and Media-Job planning cards",
    teach:
      "Mixed-media art shines when each material is hired for a SPECIFIC visual job that plays to its natural strength—instead of piling random supplies on top of one another. For instance, transparent watercolor washes excel at luminous, atmospheric sky backgrounds; torn handmade or painted collage papers bring crisp layered edges and physical surface texture to foreground mountains or feathers; waterproof ink pens add fine architectural line work after everything dries. Writing a short Media-Job plan beforehand and marking each material's role on an overlay ensures both media genuinely contribute distinct effects.",
    guided: {
      prompt:
        "You plan a mixed-media portrait of a jazz saxophonist on heavy paper using watercolor and cut-paper collage. Which studio plan assigns each medium a distinct, purposeful visual job?",
      choices: [
        "Glue solid white copy paper completely over your finished watercolor painting so none of the paint stays visible.",
        "Use paint to imitate tiny flat squares and scatter identical plain glue globs randomly over the background.",
        "Use wet-on-wet watercolor washes to create glowing, swirling musical atmosphere across the backdrop, and use crisp cut metallic-and-patterned paper collage to build bold geometric facets on the saxophone and coat.",
      ],
      correct: 2,
      hint: "Give each material the job it does uniquely well—fluid atmospheric color for watercolor, crisp tactile planes and pattern for collage.",
    },
    practice: {
      prompt:
        "Before starting a mixed-media rainforest illustration combining oil pastel and liquid watercolor resist, Leo plans his layer order carefully. Why should he draw crisp tree-frog patterns and leaf veins with oil pastel FIRST, then brush thinned watercolor over the sheet SECOND?",
      choices: [
        "Oil pastel cannot touch dry paper unless watercolor makes the sheet soggy beforehand.",
        "Waxy oil pastel naturally repels water-based paint, so applying pastel first lets the pastel handle bold textured highlights while watercolor flows smoothly into the open background spaces.",
        "Watercolor erases oil pastel completely so only one medium shows up in the finished piece.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each studio medium in a planned mixed-media landscape to the distinct visual job it performs best.",
      pairs: [
        ["Graded watercolor wash", "Luminous atmospheric sky and smooth tonal backdrop"],
        ["Torn corrugated cardboard and textured paper collage", "Raised tactile bark and rocky cliff edges"],
        ["Waterproof fine black ink pen (applied after paint dries)", "Crisp window mullions and delicate twig contours"],
        ["Layering opaque tempera thickly over dry collage until nothing shows beneath", "Hiding the first medium instead of letting both contribute"],
      ],
    },
    check: {
      prompt:
        "During a mid-project check, Nadia realizes she painted solid opaque green tempera across her whole bird collage AND glued plain identical green construction paper right beside it with zero contrast in texture, value, or function. How can she revise so each medium performs a distinct job?",
      choices: [
        "Let the painted areas supply smooth soft-blended color gradients for the forest backdrop while using torn, stamped, or patterned collage papers to give the bird's overlapping feathers crisp directional texture.",
        "Cover the whole artwork with one flat coat of beige paint so everything looks uniform.",
        "Throw away the painted paper and use only plain green squares everywhere.",
      ],
      correct: 0,
    },
    reteach:
      "Think of combining two media like forming a two-person art team where each teammate brings a different talent! Before you touch glue or paint, fill out a tiny two-line job contract: 'Medium 1 (e.g., Watercolor wash) handles: smooth glowing background color.' 'Medium 2 (e.g., Torn paper collage or Ink line) handles: sharp foreground texture and crisp outlines.' Also check your drying order—wet paint under dry paper curls unless dried flat, and markers bleed on damp wash. When viewers can immediately spot what EACH material added, your mixed-media teamwork succeeded!",
    transfer: {
      setting: "illustrating a book-cover art commission",
      prompt:
        "Your class is creating mixed-media cover art for a poetry anthology titled 'City Rain & Streetlights.' You choose soft chalk pastel plus cut glossy magazine strips. How can you divide jobs between those two media?",
      choices: [
        "Smudge chalk pastel thickly over the entire glossy magazine layer until everything turns uniform gray dust.",
        "Paste glossy rectangles across 100% of the cover and leave the chalk pastels sealed inside their box.",
        "Use velvety blended chalk pastel to depict hazy evening mist and glowing streetlight halos, and use sharp vertical strips of glossy cut paper for sleek rain-slicked skyscraper reflections.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Compare two mixed-media ocean artworks and their studio plans. Work A combines soft salt-textured watercolor washes (job: shimmering deep water) with cut painted-tissue-paper silhouettes and stitched embroidery thread currents (job: crisp coral shapes and tactile linear flow), with sticky arrows linking each material to the artist's plan. Work B puts watercolor on one half and crayon on the other purely because the watercolor tray ran dry. Which work demonstrates purposeful mixed-media integration?",
      choices: [
        "Work B, because running out of paint creates a sudden dramatic break right down the middle.",
        "Work A, because each medium plays an intentional, visibly distinct role clearly tied back to the studio plan.",
        "Neither work, because mixed-media art requires at least seven unrelated craft materials.",
      ],
      correct: 1,
      rubric: {
        what: "combining two media in one artwork so each contributes a visibly distinct effect linked to a studio plan",
        notYet:
          "Uses two materials accidentally or covers one medium completely with another so neither serves a clear separate visual role.",
        partly:
          "Includes two visible media in one artwork, but their roles overlap loosely or lack a clear connection to a marked intention in the plan.",
        yes:
          "Integrates two media in one cohesive work where each executes a distinct visible job (such as color atmosphere plus tactile edge or line) clearly linked to the marked studio plan via annotations or AAC.",
      },
    },
  },

  "aivo.art.5.commit-color-scheme": {
    materials:
      "twelve-part RYB color wheel with scheme masks (straight complementary bar, adjacent analogous arc, equilateral triadic triangle), palette planning sheets, and tempera or acrylic paints",
    teach:
      "Committing to a named color scheme BEFORE your brush ever touches the canvas turns random color picking into intentional design. Using a twelve-part RYB wheel, you can lock in a Complementary scheme (two direct opposites like blue-green and red-orange), an Analogous scheme (three adjacent neighbors like yellow, yellow-orange, orange), or a Triadic scheme (three hues evenly spaced in an equilateral triangle on the wheel, such as red–yellow–blue, orange–green–violet, or red-orange–yellow-green–blue-violet). Once your palette is recorded, build full visual richness by varying light tints, dark shades, and muted tones of ONLY your chosen scheme—without slipping in an unplanned stray hue.",
    guided: {
      prompt:
        "Place an equilateral triangle overlay onto a twelve-part RYB color wheel with one corner touching Orange. Which two remaining hues sit at the other two points of the triangle to form a true Triadic color scheme?",
      choices: [
        "Green and Violet (forming the secondary triad: Orange, Green, Violet)",
        "Yellow-Orange and Red-Orange (sitting immediately beside Orange)",
        "Blue and Red (forming an uneven lopsided shape on the wheel)",
      ],
      correct: 0,
      hint: "On a twelve-sector wheel, an equilateral triadic triangle skips exactly three wedges between each chosen color (every 4th sector).",
    },
    practice: {
      prompt:
        "Before painting a vibrant geometric city skyline, Maya records her palette plan: 'Triadic scheme: Red-Orange, Yellow-Green, Blue-Violet (plus white/black value tints and shades).' Halfway through, she wants pale sunlit clouds and deep nighttime street shadows. Which paint choice keeps her strictly committed to her planned scheme?",
      choices: [
        "Open fresh jars of pure lemon yellow and pure cherry red because clouds and shadows need brand-new hues.",
        "Paint every single building, cloud, and shadow in pure unmixed medium blue-violet.",
        "Mix a pale white tint of red-orange (or yellow-green) for the luminous clouds and a deep black-shaded blue-violet for the street shadows—varying values without introducing an unplanned hue.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each planned color set on a twelve-part RYB wheel to the color-scheme name it accurately represents.",
      pairs: [
        ["Blue and Orange (plus tints, shades, and muted mixtures)", "Complementary scheme"],
        ["Blue, Blue-Green, and Green (adjacent trio)", "Analogous scheme"],
        ["Orange, Green, and Violet (equilateral wheel triangle)", "Triadic scheme"],
        ["Adding bright magenta accents into a declared Yellow–Yellow-Green–Green plan", "Unplanned hue breaking scheme commitment"],
      ],
    },
    check: {
      prompt:
        "Why do artists write down and swatch their chosen color scheme—complementary, analogous, or triadic—BEFORE starting to paint?",
      choices: [
        "Because paint dries twice as thick if you skip naming a scheme first.",
        "Because declaring the scheme up front guides disciplined mixing, creates instant visual harmony, and prevents cluttered unplanned colors from taking over mid-painting.",
        "Because art galleries only display paintings that use exactly one primary color.",
      ],
      correct: 1,
    },
    reteach:
      "Think of a color scheme like a musical key signature written at the very start of a song! Use a paper cutout wheel mask to pick your key BEFORE painting: the straight bar picks two Complementary opposites, the three-wedge window picks three Analogous neighbors, and the balanced triangle picks three evenly spaced Triadic hues. Tape a tiny swatch strip of your declared palette right onto the top edge of your desk—anytime you want lighter light or deeper shadow, mix white, black, or your scheme partners instead of grabbing an extra jar off the shelf.",
    transfer: {
      setting: "designing a school robotics team emblem",
      prompt:
        "Your robotics club asks for an energetic, high-harmony poster emblem using a declared Triadic color scheme from the twelve-part RYB wheel so badges, banners, and slides all look unified. Which declared palette executes a true triadic scheme with rich tonal range?",
      choices: [
        "Primary triad (Red, Yellow, Blue) expanded with light tints, deep navy shades, and subtle muted tones—with no green, orange, or purple added outside the declared mix plan.",
        "Red, Red-Orange, Orange, Green, Violet, and Pink mixed freely whenever a blank spot appears.",
        "Blue and Blue-Green only, labeled as a triadic scheme.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Review Owen's completed palette card and painting of a desert mesa: Declared scheme = 'Complementary: Yellow-Orange and Blue-Violet on the 12-part wheel.' On his painting, sunlit canyon walls glow in light yellow-orange tints, shadowed crevices turn deep blue-violet shades, and distant dusty cliffs use muted blue-violet + yellow-orange mixtures, with zero unplanned hues introduced. How well did Owen meet the objective?",
      choices: [
        "He broke his complementary commitment by mixing pale tints and muted shades from his two hues.",
        "He should have added bright emerald green cactuses so the desert looked more familiar.",
        "He committed accurately to a declared complementary scheme from the stated wheel, creating rich value and intensity variety strictly within those two hues.",
      ],
      correct: 2,
      rubric: {
        what: "declaring a complementary, analogous, or triadic palette before painting and sustaining it with deliberate value variation",
        notYet:
          "Paints with unplanned scattered hues or misidentifies the wheel relationship of the chosen palette.",
        partly:
          "Declares an accurate complementary, analogous, or triadic palette, but slips in an unplanned hue mid-painting or omits intentional value variation.",
        yes:
          "Records an accurate complementary, analogous, or triadic scheme on a stated color wheel prior to painting, stays strictly within it, and identifies deliberate value variations cleanly.",
      },
    },
  },

  "aivo.art.5.cut-notan-space": {
    materials:
      "black cardstock squares (6×6 in), larger contrasting white or cream mounting sheets, safety craft scissors or digital vector shape-cut tools, glue sticks, and piece-count checklists",
    teach:
      "Notan is a Japanese design principle meaning 'light-dark harmony,' where positive space (the filled cut paper) and negative space (the light background revealed underneath) carry equal visual importance rather than acting as object versus empty backdrop. Starting from ONE solid dark square, you cut crisp organic or geometric shapes cleanly from its four edges—NEVER throwing away a single scrap—and flip every cut piece outward like opening a hinged window onto a contrasting white mounting board. Accounting for EVERY piece creates a mirror dance where each black shape directly echoes the crisp white opening it left behind.",
    guided: {
      prompt:
        "You cut a curving ocean-wave shape cleanly along the right edge of a solid 6-inch black square to build a Notan design on white mounting paper. Where should that removed black wave piece be glued so both positive and negative space read as one unified design?",
      choices: [
        "Drop the removed black wave into the recycling bin so only the white cutout notch stays visible.",
        "Flip the cut black wave directly outward across the exact right edge where it was cut—like opening a hinged door—and glue it flush along that shared seam.",
        "Glue the cut black wave upside-down in the far upper-left margin nowhere near its matching opening.",
      ],
      correct: 1,
      hint: "In Notan expansion, each cut piece pivots outward right across the edge it came from so positive black and negative white mirror each other cleanly.",
    },
    practice: {
      prompt:
        "Before gluing down his Notan square, Carlos counts five removed black shapes on his desk—a jagged lightning bolt, two curved flames, a crescent, and a nested inner leaf cut from inside the crescent—and checks that all five pieces mirror cleanly across their exact cut seams on the white sheet. Why does accounting for EVERY piece matter in Notan?",
      choices: [
        "Keeping and mirror-mounting every single removed piece preserves exact light-dark balance so every positive dark form visually answers its matching negative white space.",
        "Scissors stop working properly if any paper trimmings fall off the square.",
        "Mounting all pieces hides the white background completely so no negative space appears.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each Notan design element or step to its visual role.",
      pairs: [
        ["Remaining central black square plus outward-flipped black cutouts", "Positive dark forms"],
        ["Bright white background shapes revealed inside the square's cut notches", "Negative light forms"],
        ["Flipping a cutout right across the shared cut line like a hinge", "Mirror expansion seam"],
        ["Cutting a smaller nested shape inside a flipped piece and flipping it back inward", "Double-layer Notan interplay"],
      ],
    },
    check: {
      prompt:
        "Inspect a student's completed black-and-white cut-paper Notan square: three edges feature crisp outward-flipped shapes aligned tightly along the square border, while the fourth edge shows a deep jagged notch with NO flipped black piece mirrored opposite it (the scrap was thrown away). What essential Notan principle was broken?",
      choices: [
        "Notan designs are only allowed to use straight rectangular cuts rather than jagged curves.",
        "The white background paper needs to be colored gray before gluing.",
        "Every shape cut from the starting square must be retained and mounted so positive and negative shapes balance as paired counterparts.",
      ],
      correct: 2,
    },
    reteach:
      "Imagine your solid black square is a flat puzzle whose pieces unfold outward instead of getting lost! Before you make a single snip, draw your curving or geometric paths starting AND ending on the same outer edge of the black square (never snip clean through a corner!). Cut out Piece 1, open it straight outward across that edge like a shutter on a window, and hold it in place—look how the glowing white cutout inside the square matches the dark shape outside it twin for twin! Repeat on all four sides, double-check that ZERO scraps went missing, and glue smoothly.",
    transfer: {
      setting: "creating a digital vector poster emblem",
      prompt:
        "Using a digital drawing app, you want to adapt the Japanese Notan square concept for a school literary-magazine cover using a deep navy square on pale cream. How do you preserve positive-negative Notan harmony digitally?",
      choices: [
        "Delete cut shapes permanently from the navy square and scatter unrelated star clip art around the corners.",
        "Cut crisp shapes along the square's four edges, flip each cut shape outward cleanly across its original seam onto the cream backdrop, and keep every separated piece accounted for so navy and cream shapes read with equal strength.",
        "Fill the entire cream background with solid navy so the whole page turns one dark color.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Amara lays her finished Notan design flat for critique: starting from one 6×6 black square, she cut four distinct leaf and spiral silhouettes—one along each side plus two nested inner shapes—and mounted every single piece mirror-flipped along its exact cut line on bright white bristol board. When asked how many scraps she discarded, she answers 'Zero.' What confirms her piece excels at Notan space?",
      choices: [
        "Every removed piece is accounted for and accurately mirrored across its cut seam, making both the black shapes and white openings read equally as active parts of one unified design.",
        "She left the entire black square untouched so neither positive nor negative shapes changed.",
        "She overlapped all cut pieces into one thick stack in the exact middle of the square.",
      ],
      correct: 0,
      rubric: {
        what: "cutting shapes from one square and mounting every piece so positive and negative space read equally as one Notan design",
        notYet:
          "Discards cut pieces, cuts arbitrarily through corners without preserving the square seam, or mounts pieces so positive and negative relationships disconnect.",
        partly:
          "Retains most pieces and mirrors them outward, but leaves slight gaps along seams or omits one small removed scrap.",
        yes:
          "Cuts or digitally separates shapes cleanly from one square and mounts every removed piece with the remaining square so positive and negative forms both read legibly with all pieces accounted for.",
      },
    },
  },

  "aivo.art.5.edit-image-versions": {
    materials:
      "classroom tablet or computer with layered image editor, original photograph or drawing file, Layers-and-Versions workflow card, and portfolio folder",
    teach:
      "Non-destructive digital editing lets artists experiment boldly without losing earlier stages of an artwork. Three core tools work together: CROP trims distracting borders to sharpen composition; LAYERS keep new additions (like lettering, painted highlights, or collaged motifs) separated from the original base image so you can toggle, move, or erase edits independently; and ADJUSTMENTS (such as brightness, contrast, or color saturation) refine tone across the image. Saving sequentially numbered versions—such as `harbor_v1`, `harbor_v2`, `harbor_v3`—preserves a clear creative trail you can reopen and compare anytime.",
    guided: {
      prompt:
        "You import a photo of your painted mural (`mural_v1`) into a layered image editor, crop away the cluttered studio floor, add bold exhibition lettering on a brand-new separate layer, and adjust contrast slightly so the blues glow cleanly. How should you save this stage so earlier work remains protected?",
      choices: [
        "Flatten all layers permanently and overwrite `mural_v1` so the original uncropped photo disappears forever.",
        "Close the app without saving because digital layers stay open automatically when computers restart.",
        "Save as a sequentially numbered new version (`mural_v2`) preserving separate layers so you can reopen and compare both `mural_v1` and `mural_v2`.",
      ],
      correct: 2,
      hint: "Numbered versions protect earlier milestones and let you backtrack or show your creative evolution.",
    },
    practice: {
      prompt:
        "Why do digital artists place new painted shadows or title text on a SEPARATE layer above the base photograph instead of painting directly onto the base background layer?",
      choices: [
        "Keeping edits on a separate layer lets you hide, move, soften, or revise that single change cleanly without damaging the original artwork underneath.",
        "Digital tablets refuse to show color unless twenty empty layers are stacked first.",
        "Putting text on a separate layer prevents anyone from cropping the edges of the image.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each digital image-editing operation to the exact studio function it provides.",
      pairs: [
        ["Crop tool", "Trims outer edges to strengthen framing and focal composition"],
        ["Separate edit layer", "Isolates new marks or text so they can change without harming the base image"],
        ["Contrast or saturation adjustment", "Tunes light-dark crispness or color intensity across the image"],
        ["Saving `poster_v1`, `poster_v2`, `poster_v3`", "Preserves numbered milestones that can be reopened and distinguished"],
      ],
    },
    check: {
      prompt:
        "Inspect Eli's project folder after a three-step digital editing session: it holds `bridge_v1_orig`, `bridge_v2_cropped`, and `bridge_v3_contrast_layer`. When he reopens `bridge_v2_cropped` beside `bridge_v3_contrast_layer`, what does he prove?",
      choices: [
        "He accidentally created three corrupted duplicate copies of the exact same unedited image.",
        "He preserved sequentially numbered, distinguishable stages of his digital workflow—allowing him to compare earlier framing against his layered adjustment.",
        "He forgot to use the crop tool because the original uncropped file still exists in the folder.",
      ],
      correct: 1,
    },
    reteach:
      "Think of layered, versioned digital editing like stacking clear plastic tracing sheets over a treasured photograph—and taking a snapshot at each stopping point! Sheet 0 is your saved original (`project_v1`). First, trim the edges neatly with Crop (`project_v2`). Second, slide a fresh clear sheet—a New Layer—on top to draw or add text without ever scribbling on the photo underneath. Third, apply one thoughtful Adjustment like contrast or color warmth, and save as `project_v3`. If you ever wonder whether an earlier look felt stronger, every numbered milestone sits safely in your folder ready to reopen!",
    transfer: {
      setting: "producing a class art-show catalog page",
      prompt:
        "You are preparing a digital photo of your ceramic sculpture for the school art-show catalog. The raw photo (`owl_v1`) shows messy studio tables on both sides and looks slightly dim under classroom fluorescent bulbs. Which numbered editing sequence prepares a crisp catalog image safely?",
      choices: [
        "Crop tightly around the owl (`owl_v2`), add a clean caption tag on a separate layer, brighten contrast gently (`owl_v3`), and verify all three numbered versions reopen clearly.",
        "Draw thick black paint straight over the studio tables on the base layer and overwrite `owl_v1` so no original remains.",
        "Apply twelve extreme rainbow filters randomly until the owl is unrecognizable and save as `final_untitled`.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Nadia edits a digital nature study across three saved files: `fern_v1` (raw scan), `fern_v2` (cropped to rule-of-thirds focus with soft sunlit highlights added on Layer 2), and `fern_v3` (saturation adjusted subtly to deepen forest greens while keeping Layer 2 editable). Which review statement accurately captures Nadia's workflow?",
      choices: [
        "She skipped using layers because she adjusted saturation in version 3.",
        "She should delete `fern_v1` and `fern_v2` immediately so only one single file occupies the drive.",
        "She executed crop, separate-layer editing, and a purposeful adjustment while preserving sequentially numbered versions that remain distinct and reopenable.",
      ],
      correct: 2,
      rubric: {
        what: "editing a digital image using crop, separate layers, and one adjustment while saving sequentially numbered reopenable versions",
        notYet:
          "Overwrites the original image without saving numbered versions, paints directly onto the base layer, or skips crop and adjustment steps.",
        partly:
          "Performs crop and one adjustment or layer edit, but overwrites a single file name or saves versions that cannot be clearly distinguished.",
        yes:
          "Crops a digital image purposefully, places edits on a separate layer, applies one targeted adjustment, and saves sequentially numbered versions that reopen and distinguish each stage cleanly.",
      },
    },
  },

  "aivo.art.5.feedback-to-goal": {
    materials:
      "Artist Goal cards (attached beside works in progress), Goal-Aligned Critique organizer, sticky annotations, and AAC peer-feedback boards",
    teach:
      "Mature studio critique centers on the ARTIST'S STATED GOAL rather than the critic's personal favorite colors or style! Before offering feedback, read or listen carefully to what the artist wants their piece to accomplish—for example, 'I want this night cityscape to feel energetic and bustling' or 'I want my carved mask to look solemn and ancient.' Then ground your response in TWO helpful parts explicitly tied back to that goal: (1) one visible feature already advancing their aim, and (2) one feasible next step that could push their own goal even further—leaving personal taste out of the equation.",
    guided: {
      prompt:
        "Your partner's Goal Card beside a watercolor seascape reads: 'My goal is to make the storm waves feel fierce and towering over a tiny wooden boat.' You personally prefer calm pastel beach paintings. Which peer critique honors their stated goal instead of your personal taste?",
      choices: [
        "The dramatic scale contrast between the huge curling indigo wave and tiny boat already pushes that fierce storm feeling; for a next step toward your goal, you might sharpen crisp white spray highlights along the wave crest so its force pops even more.",
        "I don't really like scary storms, so I think you should turn the water calm turquoise and add sunny beach umbrellas instead.",
        "Your boat is nice, and purple is my favorite color so you should paint the sails lavender.",
      ],
      correct: 0,
      hint: "Set personal preferences aside: connect both what works and one doable next step directly to the artist's 'fierce and towering' goal.",
    },
    practice: {
      prompt:
        "Jordan's Goal Card for a cut-paper poster says: 'I want the bicycle commuter to stand out unmistakably from across the hallway.' Which sticky-note feedback connects one relevant visible feature AND one realistic next step straight to Jordan's goal?",
      choices: [
        "I personally like skateboards better than bicycles, so maybe switch the whole poster to a skate park.",
        "Placing the bright yellow bicycle helmet near the upper-left third already catches the eye; to push far-away readability further, you could deepen the pale gray background building behind the frame so higher value contrast outlines the bike.",
        "You glued the paper pieces very neatly and used cool green scissors.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each peer critique comment (for an artist whose goal is 'create a calm, quiet winter forest') into Goal-Tied Feedback or Personal-Taste Opinion.",
      pairs: [
        [
          "Your analogous pale blues and horizontal snow drifts strongly support a calm mood.",
          "Goal-tied strength",
        ],
        [
          "Softening the sharp bright red barn edge on the right could keep the scene feeling even quieter.",
          "Goal-tied feasible next step",
        ],
        [
          "Winter looks boring to me—you should paint summer fireworks instead.",
          "Personal taste ignoring the goal",
        ],
        [
          "I always love sparkly gold stars, so cover the whole sky in glitter.",
          "Personal preference unrelated to calm mood",
        ],
      ],
    },
    check: {
      prompt:
        "Why does tying peer feedback explicitly to the artist's stated goal make critique fairer and more useful in an art studio?",
      choices: [
        "It ensures every classmate copies the exact same style and subject as the teacher.",
        "It prevents critics from ever mentioning specific colors, values, or shapes in an artwork.",
        "It respects the artist's creative ownership and gives actionable studio clues calibrated to what the artist is genuinely trying to achieve.",
      ],
      correct: 2,
    },
    reteach:
      "Before speaking, writing, or tapping AAC feedback, put on the artist's shoes by reading their Goal Card out loud first! Imagine someone is cooking spicy chili—telling them 'I prefer sweet vanilla cupcakes' does not help them improve their chili. Instead, check two simple questions linked right to their card: 'What visible choice is ALREADY helping them reach their stated goal?' and 'What ONE practical tweak could push THAT exact goal even stronger?' Keeping the spotlight on their aim turns critique into true artistic teamwork.",
    transfer: {
      setting: "reviewing yearbook cover finalists",
      prompt:
        "You are on the fifth-grade committee offering constructive notes on classmate sketches for the yearbook cover. One designer's stated goal is: 'Show school spirit through energetic radial movement.' Which feedback note uses goal-aligned critique?",
      choices: [
        "I prefer quiet centered squares, so stop using radial shapes and draw one calm trophy sitting still.",
        "Your radiating rays of painted school banners already create lively radial motion around the mascot; as a next step toward that energy, extending two rays right off the outer corners could make the movement feel even more unstoppable.",
        "This looks super cool and reminds me of last Tuesday's assembly.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Sam's stated goal for a clay vessel is: 'Build a lightweight textured lantern whose carved cutouts cast crisp leaf patterns when a battery tea light glows inside.' Compare two peer notes. Note A: 'The evenly thin walls support your lightweight goal; widening two small leaf cutouts slightly could let crisper light shapes pass through cleanly.' Note B: 'I like solid smooth mugs better—seal up the holes and add a handle.' Why does Note A demonstrate the skill?",
      choices: [
        "Note A ties both a relevant visible observation and a feasible next step directly to Sam's stated lantern goal rather than substituting personal taste.",
        "Note A tells Sam to discard clay and switch to folding paper bags instead.",
        "Note A avoids mentioning any actual physical detail on Sam's lantern.",
      ],
      correct: 0,
      rubric: {
        what: "offering peer feedback explicitly tied to the artist's stated goal rather than personal taste",
        notYet:
          "Offers feedback driven by personal preferences ('I like/don't like') or ignores the artist's stated goal altogether.",
        partly:
          "Acknowledges the artist's goal and names either one relevant feature OR one next step, but leaves out the second half or slips back into personal taste.",
        yes:
          "Cites one relevant visible feature and one feasible next step explicitly linked to the artist's stated goal—rather than personal liking—via annotations, text, speech, or AAC.",
      },
    },
  },

  "aivo.art.5.join-pinch-coil-slab": {
    materials:
      "moist stoneware or earthenware clay, rolling pins and wooden thickness slats, scoring forks, creamy clay slip, damp sponges, and canvas work mats",
    teach:
      "Combining all three foundational hand-building clay techniques—pinch, coil, and slab—inside a single ceramic sculpture unlocks sturdy, inventive 3D forms no single method can achieve easily alone. A pinched bowl creates a smooth organic base or rounded dome; rolled coils build rhythmic rising walls, braided rims, or sinuous handles; and evenly rolled flat slabs cut with clean edges form sturdy bases, architectural walls, lids, or wide decorative fins. Keeping all three sections at compatible moist leather-soft consistency—and thoroughly scoring, slipping, and compressing every junction—ensures the integrated sculpture dries strong and unified without cracking apart.",
    guided: {
      prompt:
        "You plan to build a whimsical lidded ceramic treasure box integrating pinch, coil, and slab methods together. Which design cleanly assigns a distinct structural section to EACH of the three clay techniques?",
      choices: [
        "Pinch a hollow round ball only, skipping slabs and coils entirely.",
        "Cut flat slab side walls and base, add a braided coil rim collar along the top edge, and shape a pinched domed lid knob—scoring, slipping, and compressing every compatible moist join.",
        "Press raw dry slab walls lightly beside soggy coils without scoring or slip so air gaps cool the seams.",
      ],
      correct: 1,
      hint: "Verify that pinch, coil, and slab each build a clear structural part AND that every contact seam uses proper score-slip-compress technique.",
    },
    practice: {
      prompt:
        "While assembling a clay dragon planter made from a pinched cup body, coiled neck rings, and cut slab wings, Maya discovers her rolled slab wings were left uncovered overnight and turned pale bone-dry, while her pinched body is still soft and wet. What is the safest structural decision?",
      choices: [
        "Stick the bone-dry wings onto the wet body with extra water and hope they hold.",
        "Skip attaching any slab part so the project only uses pinch and coil.",
        "Roll fresh leather-soft slab wings matching the body's moisture level, then score both contact surfaces, apply creamy slip, and compress a supporting clay fillet along each wing seam.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each ceramic hand-building method or joining practice to the structural advantage it brings to a combined clay piece.",
      pairs: [
        ["Pinch method (thumb pressing inside a clay ball)", "Smooth, organic rounded cup, dome, or animal belly"],
        ["Coil method (evenly rolled clay ropes stacked and blended)", "Curving walls, raised rims, twisted handles, or woven textures"],
        ["Slab method (rolled flat sheets cut cleanly to shape)", "Crisp flat bases, geometric walls, lids, or broad fins"],
        ["Score, slip, and compress compatible moist seams", "Welds pinch, coil, and slab sections into one durable body"],
      ],
    },
    check: {
      prompt:
        "After a week of slow covered drying, Theo gently inspects his combined pinch-coil-slab lighthouse sculpture: the slab base, coiled middle tower, and pinched dome top all remain firmly joined with zero seam separation. What studio discipline explains why all three different sections stayed intact?",
      choices: [
        "Every pinch, coil, and slab part matched in even wall thickness and compatible moisture when scored, slipped, compressed, and dried slowly together.",
        "He poured liquid acrylic paint into the wet seams before drying.",
        "Thick slabs glued onto paper-thin wet coils never shrink during drying.",
      ],
      correct: 0,
    },
    reteach:
      "Think of pinch, coil, and slab like three master builders cooperating on one clay house! Builder 1 (Slab) rolls an even flat floor or sturdy wall using two wooden thickness guides so it never goes paper-thin. Builder 2 (Pinch) shapes a rounded hollow bowl or roof dome with calm thumb-and-finger pinches. Builder 3 (Coil) rolls smooth even snakes from fingertips to palms for decorative rims, legs, or swirling bands. Wrap parts gently in damp plastic between steps so all three stay the SAME leather-soft wetness, and score-slip-compress every meeting edge so the whole sculpture dries as one solid team!",
    transfer: {
      setting: "crafting a garden bird-feeder sculpture",
      prompt:
        "Your art class is designing ceramic bird feeders for the courtyard garden that combine all three hand-building methods. Which construction plan unites pinch, coil, and slab reliably?",
      choices: [
        "Carve the entire feeder out of one massive solid block of wet clay without hollowing it or joining parts.",
        "Balance a pinched saucer loosely on top of an unattached coil loop resting on a dry slab plate.",
        "Roll a sturdy flat slab base, build an open pinched seed basin in the center, frame the rim with twisted decorative coils, and weld every compatible moist joint with score, slip, and firm compression.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Review two student sculptures evaluated on integrating pinch, coil, and slab methods. Piece A features a flat cut-slab baseplate, a pinched rounded owl body, and stacked blended coils forming layered wing edges and perch rings—all scored, slipped, compressed at compatible moisture, and verified intact after drying. Piece B features a pinched bowl with three unattached loose coils set inside it after drying. Which piece meets the Grade 5 ceramic benchmark?",
      choices: [
        "Piece B, because loose removable coils are simpler to rearrange on a shelf.",
        "Piece A, because it genuinely integrates pinch, coil, and slab sections into one structurally bonded work whose scored and slipped joins survive drying cleanly.",
        "Neither piece, because combining three clay methods requires an electric potter's wheel.",
      ],
      correct: 1,
      rubric: {
        what: "integrating pinch, coil, and slab hand-building techniques into one structurally joined clay work",
        notYet:
          "Uses fewer than three clay methods or leaves sections loosely pressed without scoring, slipping, and compressing compatible seams.",
        partly:
          "Includes pinch, coil, and slab parts in one piece, but uneven thickness or incomplete seam compression leaves one join cracked or fragile after drying.",
        yes:
          "Constructs one cohesive clay sculpture integrating clearly identifiable pinched, coiled, and slab sections joined cleanly via score, slip, and compression at compatible moisture so all parts remain securely attached after drying.",
      },
    },
  },

  "aivo.art.5.mix-observed-neutrals": {
    materials:
      "primary red, yellow, and blue tempera/acrylic paints plus white, consistent tabletop studio lamp, real-world natural and portrait reference swatches (driftwood, stone, terracotta, varied observed skin-tone cards without racial labels), mixing palettes, and value-hue test strips",
    teach:
      "Real-world colors—like weathered driftwood, clay pots, river pebbles, tree bark, and the rich spectrum of human skin tones—are rarely pure tube primary colors; they are nuanced neutrals and earth tones built by balancing all three primaries (red, yellow, blue) together with white! When matching a real reference under steady, consistent light, break your observation into TWO calm questions one at a time: first check VALUE (does my mix need to be lighter with white/yellow, or deeper with more blue/red?), and second check HUE TEMPERATURE (does the reference lean slightly warmer/yellower/redder, or cooler/bluer/oliver than my test dab?). Always observe and describe skin colors by their actual hue and value—such as warm deep umber, golden ochre, or cool rose-tan—never by racial labels.",
    guided: {
      prompt:
        "Under consistent studio light, you are mixing paint from red, yellow, blue, and white to match a smooth river-stone swatch that looks medium-light warm gray-taupe. Your first mix of red + yellow + blue + white looks close in lightness, yet noticeably too bright reddish-orange compared to the cool-neutral stone. Which tiny adjustment nudges the hue accurately?",
      choices: [
        "Add three large scoops of pure yellow to make it brighter.",
        "Throw away the primary paints because stones can only be matched with pre-mixed gray tubes.",
        "Add a tiny controlled touch of blue (orange's wheel complement) to cool and neutralize the excess reddish-orange warmth, then re-test right beside the stone swatch.",
      ],
      correct: 2,
      hint: "Evaluate hue separately from value: when a mixed neutral looks too warm/orange, a small touch of opposite blue pulls it back toward balanced neutral.",
    },
    practice: {
      prompt:
        "While matching three observed portrait skin-tone reference swatches from primaries plus white under steady light, Elena notices Swatch 2 matches her mix in hue warmth (golden-sienna), yet her test paint dries clearly darker than the reference card. Which single adjustment fixes VALUE without shifting away from her accurate hue?",
      choices: [
        "Add pure blue until the puddle turns deep charcoal navy.",
        "Stir in controlled amounts of white (plus a tiny touch of yellow if white cools the mixture slightly) until a dry test dab aligns cleanly with the reference card's lightness.",
        "Abandon observing the card and label the tube with a broad stereotype name instead of mixing.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each mixing diagnostic observation (when matching a real earth-tone or skin-tone reference from primaries + white) to the exact adjustment it calls for.",
      pairs: [
        ["Mix looks too bright orange compared with warm brown bark", "Add a tiny touch of blue to neutralize and deepen"],
        ["Mix matches hue warmth well, yet sits too dark against the swatch", "Lighten gradually with white (balancing warmth with a pinpoint of yellow if needed)"],
        ["Mix looks too greenish-olive compared with a rosy-tan reference", "Add a tiny touch of red to balance the green cast"],
        ["Comparing wet paint under dim shadow vs. bright window glare", "Keep consistent lighting over both reference and test dab"],
      ],
    },
    check: {
      prompt:
        "Why do art educators teach students to mix observed skin tones from primaries plus white and describe them by observed hue and value (such as warm golden-amber, rich deep umber, or soft cool peach-beige) rather than using a single 'peach crayon' or racial labels?",
      choices: [
        "Because every real person's skin displays unique nuanced blends of hue warmth and value lightness that can be observed respectfully and mixed directly from primaries plus white without stereotypes.",
        "Because primary red, yellow, and blue paint can only mix dark shadows and never light values.",
        "Because portrait painters are forbidden from looking at real references while mixing.",
      ],
      correct: 0,
    },
    reteach:
      "Mixing lifelike earth tones, wood, stone, or observed skin tones from red, yellow, blue, and white works like tuning two separate knobs on a mixing board! Start by mixing a gentle warm brown from orange (red + yellow) plus a tiny pinch of blue, then lighten with white as needed. Hold a dry test dab right next to your reference under the SAME steady lamp and check Knob 1 (Value: lighter or darker?) and Knob 2 (Hue: leaner toward yellow, red, or blue?). Small patient tweaks let you match virtually any nuanced natural color you observe!",
    transfer: {
      setting: "painting a natural-history museum diorama",
      prompt:
        "For a school science diorama of a desert canyon, you have ONLY red, yellow, blue, and white tempera paints—no pre-mixed brown jar—and need to match three real collected rock samples: pale sandy cream, warm terracotta clay, and deep cool slate-brown. How do you achieve all three from your four jars?",
      choices: [
        "Paint all three rocks pure bright red because canyon rocks cannot be mixed from primaries.",
        "Balance all three primaries plus white differently for each rock: lots of white + yellow + tiny red/blue for sandy cream; stronger red + yellow + pinch of blue for terracotta; deeper blue + red + yellow for cool slate-brown, testing each beside its real stone.",
        "Mix equal scoops of red, yellow, blue, and white into one single puddle and use it unchanged for every rock.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Marcus sets three natural reference swatches under his steady desk lamp—a light warm birch-bark strip, a medium golden-umber hand-study reference card, and a deep cool walnut shell—and mixes three corresponding puddles strictly from red, yellow, blue, and white, recording each adjustment by hue and value ('added pinch of blue to cool,' 'added white to lift value'). What confirms Marcus met the skill standard?",
      choices: [
        "He used pre-mixed brown bottles labeled with stereotypes instead of observing hue and value.",
        "He mixed three identical bright orange puddles without testing them under consistent light.",
        "He mixed primaries plus white under steady lighting to approximate all three distinct observed neutral/skin-tone references, diagnosing hue and value independently and respectfully.",
      ],
      correct: 2,
      rubric: {
        what: "mixing nuanced observed neutral, earth, or skin tones from primaries plus white by evaluating hue and value separately under consistent light",
        notYet:
          "Produces bright unneutralized primary/secondary puddles or uses stereotypical labels instead of observing hue and value against references.",
        partly:
          "Approximates one or two reference swatches from primaries plus white, but confuses adjusting value with adjusting hue temperature or shifts lighting between checks.",
        yes:
          "Mixes primaries plus white under consistent light to approximate three distinct observed neutral or skin-tone references, adjusting hue and value independently and describing colors respectfully without racial labels.",
      },
    },
  },

  "aivo.art.5.model-with-color-value": {
    materials:
      "colored 3D still-life forms (glazed blue vase, ripe yellow pear, terracotta pot), single directional lamp, tempera/acrylic paints, three-step local-color recipe cards, and heavy painting paper",
    teach:
      "When painting a colored 3D object—like a bright emerald apple or cobalt ceramic mug—adding plain flat gray or muddy black for the shadow side strips away the object's vivid color identity and makes the form look chalky and lifeless. Instead, painters model volume by mixing a luminous LIGHT, MIDDLE, and DARK color family rooted in the object's local hue! For a golden-yellow pear, lift the lit highlight with warm white + yellow, hold rich local yellow across the midtone, and deepen the turning shadow with yellow + a controlled touch of its rich dark complement (deep violet or warm burnt-umber) so every shaded surface still glows unmistakably as a yellow pear.",
    guided: {
      prompt:
        "You are painting a glossy red tomato lit from the upper-left side and want to model its rounded volume while keeping its vibrant red identity across the entire fruit. Which three-part paint family builds the richest lit-to-shadow modeling?",
      choices: [
        "Lit highlight: warm coral-pink tint (red + white + tiny yellow); Midtone: rich local red; Turning shadow: deep crimson-burgundy (red + a touch of dark green or deep blue-violet) instead of plain flat gray.",
        "Lit highlight: pure solid white; Midtone: flat tube gray; Turning shadow: pure flat chalky gray.",
        "Lit highlight: neon lime green; Midtone: bright purple; Turning shadow: flat light gray.",
      ],
      correct: 0,
      hint: "Keep the tomato's local red hue alive across all three mixtures—lighter tint on the lit face, pure hue in the midtone, deeper chromatic shadow on the turning side.",
    },
    practice: {
      prompt:
        "Inspect two paintings of a bright turquoise ceramic pitcher lit from the right. In Painting 1, the shaded left curve was painted with plain neutral gray from a tube, making the left side look like unpainted concrete. In Painting 2, the shaded curve was mixed from turquoise + a deep touch of its warm complement (burnt red-orange / deep indigo-teal), preserving rich deep teal color. What makes Painting 2 look more lifelike and unified?",
      choices: [
        "Painting 2 replaced all shading with bright flat turquoise everywhere so the pitcher looks flat.",
        "Painting 2 avoided lighting direction completely by putting dark colors on the bright right edge.",
        "Painting 2 darkened the value while keeping the pitcher's local turquoise color identity alive throughout the shadow side.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each color-value modeling mix for a sunlit orange pumpkin to the surface zone where it belongs.",
      pairs: [
        ["Orange + white + hint of warm yellow (soft luminous apricot)", "Lit highlight surface facing the lamp"],
        ["Rich pure local orange", "Midtone curving belly"],
        ["Orange + controlled deep blue-violet (rich dark burnt-sienna orange)", "Darker turning shadow side keeping local color"],
        ["Plain flat battleship gray replacing the shadow side", "Dulls and erases the pumpkin's local hue"],
      ],
    },
    check: {
      prompt:
        "Before painting a sunlit green bell pepper, Priya writes three labeled recipes on her palette card: Light = green + white + touch of yellow; Mid = pure green; Dark = green + controlled touch of deep red-violet. Why does mixing and labeling all three tones beforehand strengthen her finished still life?",
      choices: [
        "Because green peppers cannot reflect any light at all without purple highlights.",
        "Because having a pre-mixed light, middle, and dark family anchored in the pepper's local green lets her blend smooth 3D transitions without accidentally greying out the shadow side.",
        "Because labeling palette recipes forbids her from checking the real pepper while painting.",
      ],
      correct: 1,
    },
    reteach:
      "Next time you look closely at a colored ball or piece of fruit under a lamp, notice a painter's secret: the shadow side of a yellow lemon does NOT turn into dull sidewalk gray—it turns into a deeper, richer golden-olive yellow! Before painting any colored object, mix three cozy cousin puddles that all belong to the SAME color family: Cousin 1 (lighter sunlit tint), Cousin 2 (true local middle hue), and Cousin 3 (rich deeper shadow mixed with a hint of dark complement or deep neighboring cool hue). That way your painted form rounds out solidly while staying unmistakably colorful from light edge to shadow edge!",
    transfer: {
      setting: "painting props for a school theater backdrop",
      prompt:
        "Your scenic crew is painting oversized golden-yellow lanterns and cobalt-blue ceramic vases onto a stage backdrop lit from stage left, and the director asks that the painted vases look genuinely round from the audience seats without looking muddy gray. Which mixing plan fulfills the brief?",
      choices: [
        "Shade the cobalt vases with plain gray house paint so the shadowed halves look stone-colored.",
        "Leave every cobalt vase one single flat bright blue with zero shadow transitions.",
        "Build a three-tone cobalt family—pale sky-cobalt tint on the stage-left edge, pure cobalt midtone across the belly, and deep midnight cobalt-violet on the stage-right turning curve.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Devon paints an observed cobalt-blue glazed bowl lit from above-left and submits his palette card: Light = cobalt + white; Mid = local cobalt; Dark = cobalt + tiny touch of deep burnt orange/indigo. On his canvas, all three mixtures wrap smoothly across the bowl's curve from upper-left light to lower-right shadow while staying unmistakably blue. How does Devon's work satisfy the objective?",
      choices: [
        "He mixed and labeled a coherent light-middle-dark color family from the bowl's local blue and placed those tones across lit and turning surfaces so volume builds without losing color identity.",
        "He painted the bowl in plain monochrome gray pencil so local color stayed hidden.",
        "He used three totally unrelated hues—blue, bright yellow, and neon pink—across the three zones.",
      ],
      correct: 0,
      rubric: {
        what: "modeling a 3D colored form using mixed light, middle, and dark versions of its local hue instead of flat gray",
        notYet:
          "Shades colored forms with plain flat gray or omits value changes across the lit and turning surfaces.",
        partly:
          "Mixes a lighter tint and darker tone of the local color, but places tones inconsistently with the light direction or lets the dark mix turn muddy neutral gray.",
        yes:
          "Mixes and labels a coherent light, middle, and dark paint family anchored in an object's observed local hue and places those tones accurately across lit and turning surfaces so all three retain the chosen color identity.",
      },
    },
  },

  "aivo.art.5.present-artist-research": {
    materials:
      "verified museum biographies and tradition profiles, named artwork reproduction cards, Fact-vs-Influence research organizer, and presentation/AAC cards",
    teach:
      "Researching an artist or visual tradition deepens how we look at real artworks. A strong Grade 5 artist profile gathers TWO distinct kinds of supported evidence: (1) THREE verified biographical or historical facts from reliable museum or reference sources (such as when and where the artist worked, what medium or workshop trained them, or an important historical event in their community), and (2) ONE source-supported influence that you can actually point to inside a NAMED artwork—for instance, linking Jacob Lawrence's documented study of Harlem community life and Harlem Renaissance storytelling to the bold rhythmic flat color panels visible in his 'Migration Series.' Always keep verified historical facts clearly separated from your own personal interpretation.",
    guided: {
      prompt:
        "A reliable museum profile on Georgia O'Keeffe documents three facts: (1) she was born in Wisconsin in 1887, (2) she spent summers and later lived permanently in northern New Mexico, and (3) she studied composition principles emphasizing cropped close-up forms. Which statement adds ONE source-supported visible influence tied to a named artwork?",
      choices: [
        "She probably painted flowers because she disliked going indoors on rainy afternoons.",
        "In her named painting 'Red Hills and Bones' (1941), the sun-bleached desert bones and layered red mesas directly reflect her documented years living in and sketching the northern New Mexico landscape.",
        "Every American painter born in the 1880s painted strictly desert canyons and skulls.",
      ],
      correct: 1,
      hint: "Connect one documented fact from the reliable biography directly to a concrete feature visible in a specific named artwork.",
    },
    practice: {
      prompt:
        "You are assembling a short slide and AAC profile on traditional Gee's Bend quiltmakers of Alabama from museum exhibition notes. Which draft clearly includes THREE verified facts plus ONE source-supported visible influence—while keeping facts separate from personal interpretation?",
      choices: [
        "Facts: (1) Generations of women in Gee's Bend, Alabama created functional and artistic quilts; (2) makers often pieced reused cotton work clothes such as denim and corduroy; (3) the quilts gained wide museum recognition starting in the early 2000s. Visible influence in Annie Mae Young's 'Work-Clothes Quilt' (1976): irregular weathered denim strips and bold improvised vertical bars visibly reflect the documented reuse of everyday work garments. (Personal note: to me the bold bars feel energetic.)",
        "Fact 1: Quilts are super warm and pretty. Fact 2: They probably took one afternoon to sew. Fact 3: Denim is blue. Influence: I think every quiltmaker liked jeans.",
        "Fact 1: Gee's Bend is in Alabama. Influence: Nobody knows why quilts have stripes, so I guessed they copied railroad tracks.",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each note card from a fifth-grade research profile on artist Faith Ringgold into Verified Fact, Source-Supported Visible Influence, or Personal Interpretation.",
      pairs: [
        ["Born in Harlem, New York in 1930 and trained as both painter and fiber artist.", "Verified biographical fact"],
        ["Her mother Willi Posey was a fashion designer who collaborated with her on fabric borders.", "Verified biographical fact"],
        ["In 'Tar Beach' (1988), painted canvas framed by pieced quilt borders visibly reflects her family textile collaboration.", "Source-supported visible influence"],
        ["The floating girl above the bridge makes me feel hopeful about summer nights.", "Personal interpretation"],
      ],
    },
    check: {
      prompt:
        "Before presenting his artist report on Mexican printmaker José Guadalupe Posada, Carlos reads over his four bullet points and spots a problem: he listed four biographical dates and cities, yet NEVER connected any documented influence back to a visible feature in one of Posada's named prints! How should Carlos complete his profile?",
      choices: [
        "Add two more calendar dates from the encyclopedia so his biography reaches six facts.",
        "Delete the museum biography and invent a fictional adventure story about Posada's studio.",
        "Select one named Posada broadside print and point out how his documented work printing affordable street newspapers visibly shaped its bold high-contrast black-and-white lines and lively storytelling characters.",
      ],
      correct: 2,
    },
    reteach:
      "Build your artist or art-tradition research card like a sturdy museum spotlight with two clear sections. Section 1 holds THREE rock-solid, source-verified facts—check who, when, where, or how they trained from your museum card. Section 2 shines a bright arrow straight onto ONE named artwork: pick one fact from Section 1 and finish the bridge sentence, 'In the named work ____, you can visibly see this documented influence in ____.' If you add how the piece makes YOU feel, label that part clearly as 'My interpretation' so facts and feelings never tangle!",
    transfer: {
      setting: "hosting a fifth-grade living art museum",
      prompt:
        "At a school 'Living Art Museum' evening, families scan QR codes to hear short student research presentations beside famous reproductions. Which presentation snippet on Japanese woodblock master Katsushika Hokusai models accurate, sourced research?",
      choices: [
        "Verified facts: Hokusai worked in Edo-period Japan (1760–1849), produced multi-block color prints (ukiyo-e), and gained access to newly imported synthetic Prussian blue pigment in the 1830s. Visible influence: in 'Under the Wave off Kanagawa,' the sweeping deep blue wave crests directly display that documented arrival of bold Prussian blue ink.",
        "Hokusai lived a long time ago in Asia and probably painted waves because he owned three surfboards.",
        "Hokusai's wave looks dramatic and exciting, which proves he liked stormy oceans more than quiet mountains.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Aisha presents an annotated board on sculptor Augusta Savage: Fact 1 = born in Florida in 1892, sculpted early clay figures from local red earth; Fact 2 = became a leading sculptor and teacher in the Harlem Renaissance; Fact 3 = directed the Harlem Community Art Center mentoring young artists. Visible influence = in her named plaster bust 'Gamin' (1929), the sensitive, dignified everyday portrait of a Harlem neighborhood boy visibly reflects her documented commitment to portraying her own community with honesty and respect—noted separately from her personal impression of warmth. Why does Aisha's board succeed?",
      choices: [
        "She relied purely on her own feelings without naming a single historical fact or artwork title.",
        "She assembled three verified facts and connected a source-supported influence directly to a visible feature of a named artwork while clearly distinguishing fact from interpretation.",
        "She listed three unverified internet rumors and omitted the title of the sculpture.",
      ],
      correct: 1,
      rubric: {
        what: "presenting three verified facts about an artist or tradition plus one source-supported visible influence in a named artwork, separating fact from interpretation",
        notYet:
          "Offers unverified guesses, presents fewer than three sourced facts, or omits linking any documented influence to a visible feature in a named work.",
        partly:
          "Presents three accurate facts from reliable sources, but blurs verified influence with personal interpretation or omits pointing to a specific named artwork.",
        yes:
          "Presents three verified facts about an artist or tradition and connects one source-supported influence directly to a visible detail in a named work via text, annotated image, audio, or AAC while cleanly separating fact from interpretation.",
      },
    },
  },

  "aivo.art.5.render-shadow-parts": {
    materials:
      "single-lamp still-life setup (ceramic pear, wooden sphere, or matte egg on pale tabletop), graphite pencils (2H, HB, 2B, 4B, 6B), kneaded erasers, blending stumps, and four-region lighting label tags",
    teach:
      "Under one clear directional light source, a solid still-life object displays four distinct lighting regions working together like clockwork. First, the HIGHLIGHT is the brightest spot on the surface facing the lamp directly. Second, the MIDTONE spans the curved surface showing the object's true middle value as light begins gliding sideways. Third, the CORE SHADOW forms the darkest curved band ON the object itself where the surface turns completely away from the lamp. Fourth, the CAST SHADOW falls OFF the object onto the supporting tabletop on the exact opposite side from the light—darkest right underneath the object's base and softening slightly as it stretches away.",
    guided: {
      prompt:
        "A single desk lamp shines from the upper-left corner onto a matte white egg resting on a light wooden table. Where do the HIGHLIGHT and the CAST SHADOW belong in your still-life drawing?",
      choices: [
        "Highlight underneath the bottom edge touching the table, and cast shadow floating upward toward the upper-left lamp.",
        "Highlight and cast shadow overlapping on the exact same upper-left curve of the egg.",
        "Highlight on the upper-left curve of the egg directly facing the lamp, and cast shadow stretching across the tabletop to the lower-right opposite the lamp.",
      ],
      correct: 2,
      hint: "The highlight catches light straight from the lamp on the object, while the object blocks light to throw its cast shadow onto the table on the far opposite side.",
    },
    practice: {
      prompt:
        "Inspect a labeled graphite study of a smooth ceramic pear under a single right-side lamp. Label A points to the brightest pale oval on the upper-right shoulder; Label B points to the smooth medium-gray middle cheek; Label C points to the darkest curved band wrapping along the turning left side of the pear itself; Label D points to the dark pear-shaped shadow stretched onto the tabletop to the left. Which label identifies the CORE SHADOW?",
      choices: [
        "Label C—the darkest turning band right on the pear's own curved surface where direct light stops reaching",
        "Label D—the shadow resting flat on the wooden tabletop next to the pear",
        "Label A—the brightest pale oval catching direct lamp rays",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each of the four lighting regions on a single-lamp still life to its exact physical location and appearance.",
      pairs: [
        ["Brightest small luminous spot directly facing the lamp on the object", "Highlight"],
        ["True middle-value area wrapping around the gently curving lit body", "Midtone"],
        ["Darkest curved shadow band resting ON the turning side of the object itself", "Core shadow"],
        ["Blocked-light shadow thrown ONTO the supporting table opposite the lamp", "Cast shadow"],
      ],
    },
    check: {
      prompt:
        "Comparing his finished still-life drawing of a wooden sphere against the real tabletop setup (lit from the left), Owen realizes his drawn cast shadow points straight to the LEFT—right underneath the lamp! What check fixes his lighting coherence?",
      choices: [
        "Erase the sphere and draw a flat square box instead.",
        "Move the cast shadow onto the tabletop to the RIGHT side of the sphere, anchoring its darkest edge right under the sphere's base directly opposite the left lamp.",
        "Draw two matching cast shadows pointing equally left and right at the same time.",
      ],
      correct: 1,
    },
    reteach:
      "Keep all four lighting regions straight by remembering 'THREE ON THE OBJECT, ONE ON THE TABLE!' Point your lamp arrow from one side—say, Upper Left—and trace straight through the object: Region 1 (Highlight) lands FIRST on the upper-left shoulder facing the lamp. Region 2 (Midtone) wraps softly around the middle curve. Region 3 (Core Shadow) sits as the darkest curved stripe on the far turning belly of the object itself. Region 4 (Cast Shadow) jumps OFF the object onto the table on the opposite lower-right side, darkest where the object touches down!",
    transfer: {
      setting: "illustrating a science notebook moon-and-earth model",
      prompt:
        "You are sketching a large glossy marble resting on white lab paper illuminated by a single flashlight shining horizontally from the right edge so classmates can study shadow geometry. How do all four regions align?",
      choices: [
        "Highlight on the left edge, midtone on the table, core shadow floating in the air, and cast shadow pointing straight toward the flashlight.",
        "Flat identical gray across both the marble and the paper with no highlight or table shadow.",
        "Bright highlight on the right face toward the flashlight, smooth midtone across the center curve, dark core shadow curving down the turning left flank of the marble, and cast shadow stretching leftward across the white paper.",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Tessa checks her labeled graphite drawing of a white mug lit from upper-right against the live still life: her highlight gleams on the upper-right rim and wall, midtone glides smoothly across the front curve, core shadow deepens vertically along the turning left cylinder flank, and the cast shadow anchors dark under the mug's left base before softening leftward along the tabletop. What verifies Tessa mastered the four lighting regions?",
      choices: [
        "All four regions—highlight, midtone, core shadow, and cast shadow—sit in physically consistent places aligned with the single upper-right light reference and distinguish the object's lit/turning body from the tabletop shadow.",
        "She outlined the cast shadow in thick neon yellow so it popped away from the table.",
        "She placed the core shadow onto the table and left the turning left side of the mug pure white.",
      ],
      correct: 0,
      rubric: {
        what: "rendering and verifying highlight, midtone, core shadow, and cast shadow coherently on a still-life object under a single light source",
        notYet:
          "Omits multiple lighting regions or places shadows on the same side as the light source without consulting the observed reference.",
        partly:
          "Includes most regions, but confuses core shadow on the object with cast shadow on the table or leaves transitions inconsistent with the single light direction.",
        yes:
          "Uses a single-light reference to render and accurately verify highlight, midtone, core shadow on the turning form, and cast shadow on the supporting surface working coherently together.",
      },
    },
  },

  "aivo.art.5.set-check-goal": {
    materials:
      "Project Goal & Midway Check visual planners, studio calendars, work-in-progress check-in cards, sticky revision strips, and AAC planning symbols",
    teach:
      "Independent fifth-grade artists manage multi-session studio projects by setting a clear, OBSERVABLE personal goal at the start—such as 'Build dramatic depth across three grounds using an analogous blue-green scheme'—rather than a vague wish like 'Make something cool.' Halfway through the project, pause for a calm Midway Check: hold your work in progress side by side with your Goal Card, observe honestly what is on track versus where the piece drifted, and write or select one concrete next-step adjustment (or explicitly justify revising your goal if an exciting new discovery emerged).",
    guided: {
      prompt:
        "Before starting a three-session relief print project, you want to write an observable personal studio goal you can genuinely test at your midway check. Which goal statement is concrete and observable?",
      choices: [
        "Carve three distinct line widths into my foam plate and pull an edition of three evenly inked prints showing clear dark-light contrast.",
        "Make the neatest and best artwork anyone in fifth grade has ever seen.",
        "Work really hard and enjoy printmaking during art class.",
      ],
      correct: 0,
      hint: "An observable goal names specific visual or technical features you can literally inspect and verify midway through the project.",
    },
    practice: {
      prompt:
        "Maya's personal goal for her pastel portrait is: 'Model the face using warm and cool color values so the lighting direction from the left reads clearly.' At her Midway Check, she compares her drawing to the goal and notices she drew neat facial features, yet shaded both cheeks identically light with no dark cool tones on the right turning side. What concrete next-step adjustment keeps her moving toward her goal?",
      choices: [
        "Ignore the lighting goal and spend the rest of class decorating the empty frame margin with tiny stars.",
        "Layer deeper cool violet-umber tones along the right turning cheek, jaw, and under-nose curve while keeping warm sunlit tints on the left face, then recheck lighting direction.",
        "Erase the entire portrait completely because one midway check spotted a missing layer.",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each studio journal entry to the phase of goal-directed project management it demonstrates.",
      pairs: [
        ["Goal: Combine watercolor washes and stitched yarn to show layered wind movement.", "Observable initial goal"],
        ["Midway Check: Painted wind streaks read smoothly, but yarn stitches currently cluster flat in one corner.", "Midway comparison against goal"],
        ["Adjusted Next Step: Extend diagonal running stitches across two sky zones to echo the painted gusts.", "Concrete plan revision"],
        ["Goal Change Note: Switching from yarn to carved foil strips because testing showed foil catches moving light better for my wind theme.", "Explicitly justified goal revision"],
      ],
    },
    check: {
      prompt:
        "Suppose halfway through a clay sculpture project, Leo tests a new spiral carving texture and realizes changing his original goal from 'smooth glazed vessel' to 'carved rhythmic geometric vessel' makes his piece much stronger. How does a thoughtful studio planner handle a goal change at the midway check?",
      choices: [
        "Pretend he never wrote a goal card at all and hide the planning sheet.",
        "Never change a studio goal under any circumstances, even if a tested discovery works far better.",
        "Record the goal change explicitly on his midway check sheet and justify why the tested carving texture serves the emerging piece better, then list his concrete next steps.",
      ],
      correct: 2,
    },
    reteach:
      "Think of a multi-day art project like steering a sailboat across a bay using three checkpoints: Set Course, Check Compass, Adjust Sail! Checkpoint 1 (Set Course): Write or tap an observable goal you can point to with your eyes—not just 'do a good job.' Checkpoint 2 (Midway Compass Check): Put your artwork beside your goal card halfway through and ask calmly, 'What is already heading right on course, and what drifted slightly off?' Checkpoint 3 (Adjust Sail): Pick ONE specific next studio action—like deepening shadow contrast or refining a join—or clearly explain why you are steering toward a stronger new harbor!",
    transfer: {
      setting: "leading a mural committee panel",
      prompt:
        "Your small team is painting a hallway stairwell banner with the stated goal: 'Make the school mascot and welcome lettering readable from twenty feet away using complementary contrast.' At your midway hallway check, stepping twenty feet back shows the mascot reads cleanly, yet the thin pencil-width letters disappear into the patterned stripes behind them. What adjustment aligns the plan with the goal?",
      choices: [
        "Thicken the welcome letters into bold solid strokes and add a clean high-contrast border panel behind the words so the lettering reads from twenty feet away.",
        "Shrink the mascot down to match the tiny unreadable letters.",
        "Stop checking from twenty feet away and inspect the banner strictly from six inches away.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Examine Samira's visual planning sheet for a digital landscape collage: Initial Goal = 'Create three clear depth layers (foreground, middle ground, background) using numbered saved versions.' Midway Check = 'v2 has clear sky background and middle hill, yet the foreground bench is too small and sits too high to read as near.' Next Step = 'Scale up the bench on a new foreground layer near the bottom edge so it overlaps the middle hill, then save v3.' What makes Samira's process exemplary?",
      choices: [
        "She waited until the grading deadline passed before reading her original goal.",
        "She set an observable goal, diagnosed an exact gap during a midway check, and planned a concrete visual adjustment directly resolving that gap.",
        "She abandoned saving numbered versions because her midway check uncovered one small layout tweak.",
      ],
      correct: 1,
      rubric: {
        what: "setting an observable project goal, conducting an honest midway progress check, and adjusting concrete next steps (or explicitly justifying a goal change)",
        notYet:
          "Writes a vague unobservable goal or skips comparing midway work against the goal to guide studio next steps.",
        partly:
          "Sets a clear goal and notes midway progress, but offers only a vague next step ('work harder') rather than a concrete visual/technical adjustment.",
        yes:
          "Sets an observable art goal, records a specific midway comparison against the work in progress, and revises a concrete next step—or clearly justifies a goal revision—using a visual plan, text, or AAC.",
      },
    },
  },

  "aivo.art.5.thumbnail-three-layouts": {
    materials:
      "three-box thumbnail planning sheets (matched to final paper aspect ratio), soft graphite pencils, highlighter arrows, focal-point dot stickers, and AAC composition tags",
    teach:
      "Before committing to a full-size canvas or print block, professional illustrators and painters sketch three small-scale thumbnail layouts—compact boxes matching the exact rectangle shape of the final sheet—to explore three genuinely DIFFERENT compositions for the SAME subject. Shifting viewpoint (bird's-eye vs. close-up vs. wide), repositioning the focal point, or redirecting leading lines across Thumbnails 1, 2, and 3 lets you compare visual impact effortlessly before spending hours painting. Starring the winning thumbnail and marking TWO concrete composition features explaining WHY it wins locks in a confident blueprint for your final work.",
    guided: {
      prompt:
        "Your subject is 'A Greenhouse Filled with Giant Ferns.' Before painting on large watercolor paper, you sketch three thumbnails inside proportional small boxes: Thumbnail 1 is a straight flat front view of the glass door from far away; Thumbnail 2 is a dramatic low worm's-eye close-up looking diagonally upward through overlapping foreground fern fronds toward glowing skylight panes; Thumbnail 3 looks down diagonally from a stepping ladder across rows of clay pots leading toward a sunlit watering can. Why is this thumbnail set strong?",
      choices: [
        "All three thumbnails repeat the exact same distant centered greenhouse with slightly darker pencil pressure.",
        "All three thumbnails explore the same subject through distinctly different viewpoints, cropping, and spatial arrangements so the artist can truly compare composition strength.",
        "Thumbnails 2 and 3 changed the subject completely to spaceships and mountains.",
      ],
      correct: 1,
      hint: "Keep the SAME core subject across all three thumbnails while varying camera angle, scale, focal placement, and leading lines.",
    },
    practice: {
      prompt:
        "After sketching three distinctly arranged thumbnails of 'A Violinist on a Park Bench,' Owen selects Thumbnail 2 and needs to mark TWO concrete composition features explaining why it wins over Thumbnails 1 and 3. Which paired rationale uses authentic composition criteria?",
      choices: [
        "(1) I drew Thumbnail 2 in the middle box, and (2) my pencil sharpener broke right before Thumbnail 3.",
        "(1) Violins make pretty music, and (2) parks have lots of trees.",
        "(1) Thumbnail 2 places the violinist near the lower-left thirds intersection instead of cramping the margin, and (2) the curving stone path and tree branches act as leading lines guiding eyes directly to the bow.",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each thumbnail planning habit to whether it strengthens or weakens pre-composition planning.",
      pairs: [
        ["Drawing three small frames matching the final canvas height-to-width ratio", "Ensures chosen proportions transfer accurately"],
        ["Varying viewpoint, cropping, and balance across all three boxes for one subject", "Explores genuinely distinct compositional options"],
        ["Marking two specific features (such as focal contrast and leading path) on the winning box", "Grounds selection in clear design evidence"],
        ["Spending forty minutes shading tiny eyelashes inside Thumbnail 1 before sketching boxes 2 and 3", "Over-detailing instead of comparing big layout shapes"],
      ],
    },
    check: {
      prompt:
        "Why should thumbnail boxes match the approximate aspect ratio (tall vertical vs. wide horizontal vs. square) of the final artwork surface?",
      choices: [
        "Because a composition balanced inside a square thumbnail will stretch awkwardly or lose key edges if transferred onto a narrow horizontal banner.",
        "Because artists are only allowed to draw squares during fifth-grade art studio.",
        "Because tiny rectangles automatically erase mistakes when enlarged.",
      ],
      correct: 0,
    },
    reteach:
      "Think of three thumbnails like trying on three different movie camera angles for the exact same scene before pressing Record! Draw three small rectangles matching your final paper shape, keep them simple and bold (big shapes, light-and-dark blocks, directional paths—skip tiny eyelashes!), and give each box a fresh layout twist: Box 1 = close-up crop, Box 2 = off-center thirds layout with a sweeping diagonal path, Box 3 = dramatic high or low angle. Circle your strongest winner and draw TWO labeled arrows showing what won—like 'strong focal framing' and 'clear foreground overlap'!",
    transfer: {
      setting: "planning a school theater program cover",
      prompt:
        "You are designing the vertical cover illustration for the spring play 'The Secret Lighthouse.' You sketch three vertical thumbnails: (A) tiny lighthouse dead center in empty sky, (B) dramatic low-angle lighthouse towering along the right third with swirling foreground waves and beam sweeping diagonally across the title zone, (C) distant island silhouette cutting across the bottom border. Which selection and two-feature rationale prepares the strongest cover?",
      choices: [
        "Select A because tiny subjects leave empty sky that takes zero planning.",
        "Select B—marking (1) off-center vertical power along the right third and (2) the diagonal light beam acting as a leading line straight across the title zone.",
        "Select C and stretch it horizontally onto a vertical cover even though the lighthouse gets squashed.",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Compare two fifth-grade thumbnail sheets for the subject 'Bicycle Parked Beside a Bakery Window.' Sheet 1 shows three boxes with the exact same centered side-view bicycle, changing only whether clouds are puffy or striped, with 'Pick #1 because it looks nice.' Sheet 2 shows (1) close-up handlebars framing glowing pastries through glass, (2) diagonal sidewalk edge leading from foreground wheel to bakery awning, and (3) high window-ledge view looking down at bike shadow—starring Box 2 with arrows noting 'strong diagonal leading line' and 'three clear depth layers.' Which sheet meets the benchmark?",
      choices: [
        "Sheet 1, because keeping the bicycle in one steady spot prevents confusion.",
        "Neither sheet, because thumbnail sketches must be fully painted in watercolor before selecting.",
        "Sheet 2, because it tests three truly distinct layouts for one subject and supports the winning selection with two marked compositional features.",
      ],
      correct: 2,
      rubric: {
        what: "sketching three distinct thumbnail compositions for one subject, selecting the strongest, and marking two supporting composition features",
        notYet:
          "Produces fewer than three thumbnails, repeats the same layout across boxes, or selects a winner without compositional reasons.",
        partly:
          "Sketches three varied thumbnails for one subject and picks one, but cites only one compositional reason or relies on vague preference.",
        yes:
          "Produces three distinctly arranged thumbnails for one subject, selects one, and marks two clear compositional features supporting that choice via arrows, notes, or AAC.",
      },
    },
  },

  "aivo.art.5.weigh-feedback-choices": {
    materials:
      "work in progress, two received peer feedback slips, Keep-or-Decline decision matrix, Before-and-After documentation frames, and AAC rationale cards",
    teach:
      "Receiving feedback from classmates does not mean you must automatically obey every suggestion—nor does it mean brushing off all advice! As the author of your artwork, your job is to weigh each suggestion carefully against YOUR artistic intention. Given two relevant peer ideas, you might APPLY one suggestion that genuinely sharpens your intended mood, clarity, or craftsmanship, and respectfully DECLINE the second suggestion because it pulls your piece away from your purpose. Giving a clear studio reason for BOTH choices—and documenting the before/after result of the change you applied—shows thoughtful artistic ownership.",
    guided: {
      prompt:
        "Your stated intention for a quiet ink-and-wash painting is: 'Capture a serene, misty dawn over an empty wooden pier.' You receive two thoughtful peer suggestions: Suggestion 1 says, 'Deepening the dark shadow underneath the nearest pier pilings could anchor the foreground and make the foggy water behind glow brighter.' Suggestion 2 says, 'Adding three bright red speedboats racing past the pier would add lots of action.' Which decision shows balanced creative ownership?",
      choices: [
        "Apply Suggestion 1 because stronger foreground shadow contrast heightens the glowing misty dawn, and respectfully decline Suggestion 2 because racing red speedboats would disrupt the serene, empty dawn mood I intend.",
        "Apply both suggestions immediately so neither classmate feels disappointed, even though the serene dawn mood vanishes.",
        "Decline both suggestions automatically because artists should never listen to peer observations.",
      ],
      correct: 0,
      hint: "Measure each suggestion against the artist's core intention ('serene, misty dawn over an empty pier') and state a clear reason for accepting one and declining the other.",
    },
    practice: {
      prompt:
        "Elena is crafting a cardboard relief mask meant to feel 'bold, sharp-angled, and futuristic.' Peer A suggests adding clean geometric silver foil facets along the cheekbones to echo the sharp angles. Peer B suggests covering the whole mask in soft ruffled pastel ribbon to make it gentler. After applying Peer A's foil facets and declining Peer B's ribbons, how should Elena document her reasoning?",
      choices: [
        "Write only 'Peer A is my best friend and Peer B's idea is silly.'",
        "Keep silent about Peer B's suggestion and pretend only one note was received.",
        "Note on her before/after card: 'Applied silver foil facets because their crisp edges amplify my futuristic geometric aim; declined ruffled ribbons because soft frills work against the sharp angular mood I planned.'",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each artist response during feedback review to the studio decision habit it illustrates.",
      pairs: [
        ["Applying a contrast tweak that makes the intended focal owl easier to spot", "Purpose-aligned acceptance"],
        ["Politely declining a bright rainbow border because the piece aims for solemn monochrome", "Purpose-aligned respectful decline"],
        ["Changing every detail whenever any classmate makes a comment regardless of artistic goal", "Losing sight of artistic intention"],
        ["Rejecting every peer idea angrily without reading how it connects to the artwork", "Closed-off dismissal without weighing merit"],
      ],
    },
    check: {
      prompt:
        "Why is respectfully declining one peer suggestion—with a clear studio reason tied to your artwork's purpose—a healthy, mature part of the creative process?",
      choices: [
        "Because declining suggestions proves the classmate made a terrible observation.",
        "Because thoughtful artists stay responsible for their own vision, filtering suggestions through their artwork's goal while thanking peers for sharing fresh eyes.",
        "Because declining every comment saves paint and studio cleanup time.",
      ],
      correct: 1,
    },
    reteach:
      "Think of received feedback like two spices offered by helpful fellow chefs while you are cooking YOUR own recipe! Taste-test each suggestion against your artwork's purpose before adding it to the pot. Spice 1 might bring out the exact flavor you wanted—apply it cleanly and note how your Before-and-After artwork improved! Spice 2 might be a great ingredient for a different dish, yet clash with what you are making—smile, thank your peer for looking closely, and decline it with a calm reason tied to your purpose: 'Thank you for that idea—I am keeping the sky pale instead of bright orange so the calm twilight feeling stays quiet.'",
    transfer: {
      setting: "revising a community-center mural proposal",
      prompt:
        "Your fifth-grade group presents a proposed mural sketch celebrating 'Neighborhood Libraries as Quiet Havens of Discovery.' Two adult advisors offer feedback: Advisor 1 recommends enlarging the painted book titles along the foreground spines so younger kids can read favorite stories; Advisor 2 suggests adding blinking neon café advertisements along the top margin. Which team response weighs both suggestions professionally?",
      choices: [
        "Apply Advisor 1's enlargement of foreground book titles because it invites young readers directly into the discovery theme, and respectfully decline the blinking neon ads because commercial signage conflicts with the quiet library haven focus.",
        "Install blinking neon ads across the whole top edge and shrink all painted books out of sight.",
        "Cancel the entire mural because the two advisors offered different opinions.",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Marcus is finishing a mixed-media portrait intended to celebrate 'quiet focus during a chess match.' From two peer suggestions, he applies Suggestion A (toning down a bright yellow wall poster behind the player's head so attention stays on the chessboard) and documents the before/after improvement, while declining Suggestion B (adding speech-bubble jokes above the players) explaining that comic text breaks the quiet concentration he wants. How does Marcus demonstrate mastery?",
      choices: [
        "He blindly followed every peer comment without evaluating whether it suited his piece.",
        "He ignored both peers because portraits never benefit from outside feedback.",
        "He applied one purpose-serving suggestion with before/after evidence and declined the other respectfully, tying both decisions cleanly to his intended artwork.",
      ],
      correct: 2,
      rubric: {
        what: "weighing two received peer suggestions by applying one and declining the other with clear studio reasons tied to artistic purpose",
        notYet:
          "Accepts or rejects all feedback automatically without connecting decisions to the intended artwork or giving studio reasons.",
        partly:
          "Applies one suggestion and declines another, but gives a concrete purpose-linked rationale for only one of the two choices.",
        yes:
          "From two relevant suggestions, applies one with before/after evidence and respectfully declines the other, explicitly linking each decision to the intended artwork via rationale card, text, speech, or AAC.",
      },
    },
  },
};
