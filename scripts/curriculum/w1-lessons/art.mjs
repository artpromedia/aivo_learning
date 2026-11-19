/**
 * Wave 1 bespoke skill-lesson source for shard `art` (33 Grade 1 & Grade 2
 * NCAS creative-arts skills).
 *
 * Compiled by `scripts/curriculum/k12-9-wave1-lesson-packs.mjs` into:
 *   - `creative-arts-g1-lessons-fall-2026.ts` (16 Grade 1 skills)
 *   - `creative-arts-g2-lessons-fall-2026.ts` (17 Grade 2 skills)
 */

export const lessons = {
  // =========================================================================
  // GRADE 1 (16 skills)
  // =========================================================================

  "aivo.art.1.match-art-purpose": {
    materials:
      "three laminated artwork cards, short picture-clue labels, and purpose symbol tiles",
    teach:
      "People all around the world make art for many real-life reasons. Some artworks help families celebrate a holiday, some tell a story or help us remember a special day, and others decorate a room or everyday object. When we hold museum cards gently by the edges and look for visual clues like party garlands, story scenes, or painted flower borders, we can figure out what job an artwork might do. Often an artwork can even serve more than one purpose at the same time.",
    guided: {
      prompt:
        "Look at a bright paper banner painted with glowing lanterns, streamers, and the words Happy New Year. Which purpose best fits the clues you see?",
      choices: [
        "Helping people celebrate a holiday together",
        "Measuring how tall the hallway bookcase stands",
        "Showing a quiet map of classroom supply shelves",
      ],
      correct: 0,
      hint: "Notice the festive lanterns, streamers, and holiday greeting painted right on the banner.",
    },
    practice: {
      prompt:
        "A ceramic pitcher sits on a kitchen shelf covered in painted blue daisies and curly vines, and its label says Handmade for the dining table. What is a supported job for this artwork?",
      choices: [
        "Recording the rules for a backyard tag game",
        "Decorating an everyday home object",
        "Counting how many plates fit in a cupboard",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each artwork card and visual clue to the purpose symbol that fits it best.",
      pairs: [
        ["Painted paper lantern string with party confetti", "Celebrating"],
        ["Stitched quilt panel showing a family picnic by a lake", "Remembering a story"],
        ["Clay flower vase painted with sunny yellow stripes", "Decorating a space"],
        ["Painted wall frieze showing a caterpillar turning into a butterfly", "Telling a story"],
      ],
    },
    check: {
      prompt:
        "On a school hallway card, a painted clay handprint plaque has a child's name and the year pressed underneath. Which clue and purpose go together?",
      choices: [
        "The flat cardboard back shows it is a weather chart for outdoor recess",
        "The wooden ribbon loop shows it is a percussion rattle for music time",
        "The child's handprint and year help a family remember a special time",
      ],
      correct: 2,
    },
    reteach:
      "Let us look at art purposes like detective clues on a picture card. Ask yourself one friendly question: where would a person put this piece, and what details did the artist include? If you spot candles, ribbons, or festival lights, it may help people celebrate. If you spot people doing something together or dates and names, it may tell a story or hold a memory. If you spot cheerful patterns on a pot, rug, or frame, it helps decorate a space—and tapping a symbol card or pointing to one clue shows your thinking clearly.",
    transfer: {
      setting: "at the neighborhood library display",
      prompt:
        "Inside the library entrance, you spot a big colorful mural showing children reading books under a giant story tree with dragons and spaceships floating from the pages. What purpose matches these picture clues?",
      choices: [
        "Welcoming readers and celebrating stories",
        "Showing delivery drivers where to unload heavy crates",
        "Listing the quiet closing hours for every floor",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Two students look at a painted wooden birthday crown decorated with golden stars and the number seven. One student says it is for celebrating and the other says it is also for decorating a special day. Which response explains how artwork purposes work?",
      choices: [
        "Only one purpose card is ever allowed for any painted piece of wood",
        "Both ideas work because picture clues can support more than one purpose",
        "Artworks with golden stars can only be hung quietly in museum hallways",
      ],
      correct: 1,
      rubric: {
        what: "matching artworks to plausible purposes using visible or contextual clues",
        notYet:
          "Selects a purpose card without referencing any visible picture detail or label clue on the artwork.",
        partly:
          "Matches one or two artworks to a plausible purpose when prompted, or points to a detail without linking it to the purpose.",
        yes:
          "Pairs each artwork with a plausible purpose using pointing, speech, or AAC and identifies a matching visual or label clue.",
      },
    },
  },

  "aivo.art.1.spot-same-different": {
    materials:
      "two labeled artwork reproduction cards from different places, matching-color stickers, and magnifying glass cards",
    teach:
      "Looking closely at two artworks from different cultural places is like going on a careful treasure hunt with your eyes. First, we read each artwork's label so we know where that specific piece came from. Next, we look for one real feature both artworks share—such as round shapes, bright blue paint, or woven threads—and one feature found in only one piece. We always talk about just the two artworks in front of us, because every place has many different artists and styles.",
    guided: {
      prompt:
        "Compare a blue-and-white ceramic plate painted with wavy ocean lines and a red-and-cream clay bowl painted with sharp zigzag lines. Which statement names one visible thing that is the same about both artworks?",
      choices: [
        "Both artworks are folded from delicate sheets of green tissue paper",
        "Both artworks feature painted purple triangles around square corners",
        "Both artworks are round clay dishes decorated with repeating lines",
      ],
      correct: 2,
      hint: "Look at the material and shape of the plate and bowl before noticing how their colors and lines differ.",
    },
    practice: {
      prompt:
        "Look at two fabric artworks: a woven table runner with bold orange and turquoise stripes, and a block-printed cotton cloth stamped with tiny green leaves. What is one clear difference you can point to?",
      choices: [
        "One shows color stripes while the other shows stamped leaves",
        "Neither textile uses any repeating patterns or bright colors at all",
        "Both cloth pieces are carved out of heavy gray riverbed stone",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Compare a painted wooden bird figure and a painted paper bird kite, then sort each detail as Same in Both or Only in One.",
      pairs: [
        ["Shows a bird subject with bright painted colors", "Same in both artworks"],
        ["Carved from sturdy wood to sit on a shelf", "Only in one artwork"],
        ["Made from lightweight paper with a long string tail", "Only in one artwork"],
        ["Has painted wing patterns you can point to", "Same in both artworks"],
      ],
    },
    check: {
      prompt:
        "After spotting bright red paint on one lantern from a museum card and silver stars on a different metal lantern, what is the respectful way to describe what you noticed?",
      choices: [
        "Say that every artist from the first country always uses red paint on lanterns",
        "Describe only the specific details visible on these two artworks",
        "Say that the metal lantern is always better than any painted paper lantern",
      ],
      correct: 1,
    },
    reteach:
      "When two artworks sit side by side, slow down and move your eyes back and forth one clue at a time. First check the colors: do both have a matching hue, or does each use different colors? Next check the lines and shapes: do both show circles, or does one show straight rectangles while the other shows curvy vines? Place a green sticker on one thing that matches in both pictures and a blue sticker on one thing seen in just one picture, remembering you are describing only these two pieces.",
    transfer: {
      setting: "at the community festival craft booth",
      prompt:
        "At a neighborhood craft display, you see a coiled grass basket with brown spiral bands next to a painted wooden box with bright flower vines. Which observation accurately names one similarity and one difference?",
      choices: [
        "Both are shaped from clear blown glass, and neither can hold small keepsakes inside",
        "Both crafts prove that every artist from those two towns makes matching baskets",
        "Both are handcrafted containers, yet one uses grass spirals and one has painted flowers",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at two labeled artworks: a tile square with blue geometric stars and a quilted square with blue fabric circles stitched with yellow thread. Which observation follows our careful looking rule?",
      choices: [
        "Both squares include blue, while one has tile stars and one has stitched circles",
        "Both squares prove that every tile and quilt from those two regions is only blue",
        "Neither square shares anything because one uses glazed clay and one uses soft cloth",
      ],
      correct: 0,
      rubric: {
        what: "identifying one visible similarity and one visible difference across two artworks without overgeneralizing",
        notYet:
          "Points to an artwork without distinguishing a shared feature from a feature unique to one piece, or generalizes to whole cultures.",
        partly:
          "Marks either a visible similarity or a visible difference across the two works, needing a reminder for the second comparison.",
        yes:
          "Marks one visible similarity and one visible difference across two labeled artworks using pointing, drawing, or AAC while speaking only about those two works.",
      },
    },
  },

  "aivo.art.1.mix-all-secondaries": {
    materials:
      "red, yellow, and blue tempera paint cups, mixing tray, water jar, paper towel, soft brush, and six-slice paper color wheel",
    teach:
      "Red, yellow, and blue are the three primary colors—like a studio toolbox you use to build new colors! When you mix two primary paints together, you make a brand-new secondary color: red and yellow make orange, yellow and blue make green, and blue and red make purple. Before switching to a new paint cup, gently swish your brush in clean water and blot it on a paper towel so the yellow paint stays bright and sunny. On a six-color wheel, each mixed secondary color sits right between its two primary parents.",
    guided: {
      prompt:
        "Your palette has clean red paint and sunny yellow paint. After rinsing and blotting your brush, you blend a scoop of yellow with a touch of red. Which secondary color appears?",
      choices: [
        "Bright grassy leaf green",
        "Warm pumpkin orange",
        "Deep starry night purple",
      ],
      correct: 1,
      hint: "Think of a glowing sunset or a ripe tangerine made from yellow and red.",
    },
    practice: {
      prompt:
        "On a six-slice paper wheel, yellow sits at the top right and blue sits at the bottom right with an empty slice between them. Which color belongs in that empty gap?",
      choices: [
        "Bright red",
        "Warm orange",
        "Green",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each pair of primary parent colors to the secondary color they make when mixed, plus one smart studio-care step.",
      pairs: [
        ["Red paint mixed with yellow paint", "Orange"],
        ["Yellow paint mixed with blue paint", "Green"],
        ["Blue paint mixed with red paint", "Purple"],
        ["Swish brush in water and blot on a towel before dipping in yellow", "Keeps paints clean"],
      ],
    },
    check: {
      prompt:
        "Why does purple sit right between red and blue on a six-color wheel?",
      choices: [
        "Red and blue are the two primary parents mixed to make purple",
        "Purple is the lightest color in the six-color paint tray",
        "Yellow and green are the two parent paints mixed to make purple",
      ],
      correct: 0,
    },
    reteach:
      "Think of a six-color wheel like three best-friend pairs holding hands in a circle. Put red, yellow, and blue in three evenly spaced seats with one empty chair between every pair. Now mix the two neighbors sitting beside each empty chair! Red and yellow shake hands and put orange in the seat between them. Yellow and blue shake hands and place green between them. Blue and red shake hands and place purple between them. Always rinse and dab your brush between colors so every seat stays clear and bright.",
    transfer: {
      setting: "at the classroom mural paint cart",
      prompt:
        "While painting a classroom garden mural, your group runs out of green paint for the grassy hill, and only red, yellow, and blue jugs remain on the tray. How can your group make green safely and cleanly?",
      choices: [
        "Stir red and blue paint together directly inside the big classroom jug",
        "Rinse and blot a brush, then mix yellow and blue on a clean tray",
        "Add extra clear water to the yellow jug until it turns bright green",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student builds a six-color paper wheel in this circle order: red, orange, yellow, purple, blue, green. Which swap fixes the wheel so every mixed color sits between its two parent primaries?",
      choices: [
        "Trade orange and red so yellow sits directly beside blue on the wheel",
        "Remove yellow from the wheel so five paint colors fill the circle",
        "Trade purple and green so each sits between its parent primaries",
      ],
      correct: 2,
      rubric: {
        what: "mixing orange, green, and purple from primary pairs and placing all six colors in color-wheel order",
        notYet:
          "Combines all three primary paints into brown or places secondary swatches without matching their primary neighbors.",
        partly:
          "Mixes one or two secondary colors accurately or places most wheel swatches correctly with one parent-pair reminder.",
        yes:
          "Produces orange, green, and purple from primary pairs and places all six labeled swatches on a wheel with each secondary between its two parent colors via pointing, speech, or AAC.",
      },
    },
  },

  "aivo.art.1.paint-warm-cool": {
    materials:
      "two small watercolor sheets, warm paint strip (red, orange, yellow), cool paint strip (blue, green, purple), and sun and snowflake symbol cards",
    teach:
      "Artists sort colors into two temperature families to help pictures feel sunny or chilly. Warm colors—red, orange, and yellow—often remind viewers of bright sunshine, crackling campfires, or hot desert sand. Cool colors—blue, green, and purple—often remind viewers of splashing ocean waves, shady pine woods, or crisp winter snow. Painting one scene with mostly warm colors and a second scene with mostly cool colors lets any viewer tell the two palettes apart right away, while everyone is welcome to enjoy whichever colors they like best.",
    guided: {
      prompt:
        "You want to paint a glowing desert sunset that looks baking hot. Which group of paint colors belongs on your palette for this warm scene?",
      choices: [
        "Red, orange, and yellow",
        "Sky blue, sea green, and pale purple",
        "Dark navy, mossy green, and deep violet",
      ],
      correct: 0,
      hint: "Picture colors you see in sunshine, glowing embers, and ripe oranges.",
    },
    practice: {
      prompt:
        "To paint a snowy polar pond that looks chilly and crisp, which color family should fill most of your paper?",
      choices: [
        "Fire-engine red, bright tangerine, and golden sunshine yellow",
        "Crimson red, glowing peach orange, and warm lemon yellow",
        "Icy blue, pine green, and soft purple",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each color swatch into the Warm Palette tray or the Cool Palette tray.",
      pairs: [
        ["Bright tomato red", "Warm palette"],
        ["Deep ocean blue", "Cool palette"],
        ["Tangerine orange", "Warm palette"],
        ["Shady forest green", "Cool palette"],
      ],
    },
    check: {
      prompt:
        "Look at two finished paintings drying flat on the rack: Painting A is filled with blue waves, green kelp, and violet shadows, while Painting B glows with yellow sunbeams, orange sand, and red poppies. Which label card matches each painting?",
      choices: [
        "Both paintings match the cool snowflake card because both show outdoor scenes",
        "Painting A matches the cool card and Painting B matches the warm card",
        "Painting A matches the warm sun card because ocean water warms up in summer",
      ],
      correct: 1,
    },
    reteach:
      "Try putting a warm sun card on the left side of your table and a cool snowflake card on the right side. Hold up one crayon or paint swatch at a time. Does it look like fire, sunshine, or a warm mango? Place it by the sun—that is the warm family: red, orange, and yellow. Does it look like cool grass, deep water, or twilight shadows? Place it by the snowflake—that is the cool family: blue, green, and purple. Remember, sorting warm and cool is about palette groups, not telling anyone which feeling they must have.",
    transfer: {
      setting: "in the home craft corner",
      prompt:
        "At home you are decorating two seasonal paper placemats—one for a sizzling July picnic and one for a frosty January cocoa party. Which color plan lets your family tell the two temperature mats apart?",
      choices: [
        "Paint matching red, orange, and yellow stripes across both seasonal paper mats",
        "Paint both paper placemats with blue, green, and purple dots along every border",
        "Use red, orange, and yellow on the July mat and blue, green, and purple on the January mat",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "After painting a cool-toned rainy park with blue, green, and purple, a classmate adds one tiny yellow window dot and asks if the picture still belongs in the cool palette group. Which answer explains palette grouping clearly?",
      choices: [
        "Yes, because blue, green, and purple still cover almost the whole scene",
        "No, adding one tiny yellow spot turns every blue and green shape into a warm color",
        "No, cool palettes are only allowed when a painting shows snowy winter mountains",
      ],
      correct: 0,
      rubric: {
        what: "creating one predominantly warm-palette scene and one predominantly cool-palette scene and identifying each palette group",
        notYet:
          "Mixes warm and cool colors equally across both pictures or matches both scenes to the same temperature symbol.",
        partly:
          "Groups warm or cool colors accurately in one scene, or needs one cue to keep the second scene distinct.",
        yes:
          "Creates one predominantly warm picture and one predominantly cool picture and links each to its matching warm or cool symbol using pointing, speech, or AAC.",
      },
    },
  },

  "aivo.art.1.ground-sky-line": {
    materials:
      "drawing paper, green and blue crayons, wooden ruler or paper strip guide, and movable house, tree, and cloud cutouts",
    teach:
      "Have you ever seen a drawing where a house and a puppy seem to float in the middle of empty white space? Artists solve that floating trick by drawing a ground line straight across the paper! Everything below the ground line is earth, grass, sand, or sidewalk where people, trees, and buildings can rest their bottoms firmly. Everything above the ground line is the sky region where clouds, sunshine, and flying birds belong.",
    guided: {
      prompt:
        "You drew a long green grass line across the lower part of your paper and colored blue sky above it. Where should you place the bottom of a red barn so it looks steady instead of floating?",
      choices: [
        "Floating near the top edge beside a fluffy white cloud",
        "Resting right on the green ground line",
        "Hovering halfway up the blue sky with blank air below it",
      ],
      correct: 1,
      hint: "Think about where real barns sit outside—touching the ground beneath them.",
    },
    practice: {
      prompt:
        "Look at a crayon park drawing: a bench and an oak tree sit near the middle of the page with blank space beneath them, and no grass line has been drawn yet. What single addition will anchor the bench and tree?",
      choices: [
        "Drawing a ground line under the bench legs and tree trunk",
        "Drawing five flying songbirds underneath the bench and tree roots",
        "Coloring the top blue sky darker without touching the bottom half",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each movable picture cutout to where it belongs in a ground-and-sky scene.",
      pairs: [
        ["Puffy white rain cloud", "Up in the sky"],
        ["Red brick schoolhouse", "Resting on the ground line"],
        ["Bright yellow morning sun", "Up in the sky"],
        ["Wagging brown puppy", "Resting on the ground line"],
      ],
    },
    check: {
      prompt:
        "Before gluing down your cutouts, you notice that your paper bicycle is hovering two inches above the brown sidewalk strip. How should you move it?",
      choices: [
        "Slide the paper bicycle higher until its handlebars touch the puffy cloud",
        "Turn the bicycle sideways along the right border above the grass line",
        "Slide the bicycle down until both tires rest on the sidewalk line",
      ],
      correct: 2,
    },
    reteach:
      "Lay a flat strip of green paper across the bottom third of your drawing board to feel the ground with your fingertips. Tap the green strip and say or point to Ground. Tap the big open space above it and say or point to Sky. Now walk your cutout tree and cutout house down the page until their feet bump gently against the green ground edge. When an object's bottom touches the ground line, gravity looks real and your whole scene feels cozy and believable!",
    transfer: {
      setting: "making a birthday card at home",
      prompt:
        "While making a backyard birthday card for your aunt, you want to draw a picnic table, a tall tree, and three floating balloons. How can you organize the ground and sky so the scene makes sense?",
      choices: [
        "Anchor the table and tree on a grass line, with balloons in the sky",
        "Float the wooden picnic table beside the balloons and bury the tree underground",
        "Stack the picnic table, tree, and balloons down one edge without any ground line",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student draws a sandy beach strip across the bottom of the page, sets a beach umbrella and a sandcastle firmly on the sand, and colors a bright blue sky with seagulls above. Which part of this scene shows anchored objects?",
      choices: [
        "The white seagulls soaring high across the blue sky region",
        "The umbrella pole and sandcastle base meeting the sand strip",
        "The yellow sunbeams shining down from the upper left corner",
      ],
      correct: 1,
      rubric: {
        what: "creating a ground line and sky region with objects resting firmly on the ground",
        notYet:
          "Places objects across the page without a visible ground boundary or leaves grounded objects floating above the line.",
        partly:
          "Draws a ground boundary and anchors one object to it while another grounded object remains floating.",
        yes:
          "Creates a visible ground boundary, positions at least two objects so their bases meet the ground, and identifies the sky region through pointing, speech, or AAC.",
      },
    },
  },

  "aivo.art.1.space-items-apart": {
    materials:
      "colored construction paper background mat, four pre-cut paper collage shapes, spacer stick, and glue stick with cap",
    teach:
      "Making a neat collage is like setting places at a cozy lunch table—every piece deserves its own breathing room! Before you twist up your glue stick, lay all three or more paper cutouts on your background sheet and slide them around to test your arrangement. Leave a little strip of background color peeking out between every shape AND all along the four outer edges of the paper so nothing gets squished against the border. When everything looks balanced, glue each piece flat and click the glue cap tight.",
    guided: {
      prompt:
        "You have three paper sailboats ready to arrange on a blue ocean sheet. Two boats are touching each other, and the third boat hangs half off the right edge. What should you do before gluing?",
      choices: [
        "Glue all three sailboats down quickly so none of them shift out of place",
        "Trim the overhanging sailboat in half along the border after gluing it flat",
        "Slide all three boats inward with blue water around each one",
      ],
      correct: 2,
      hint: "Check that blue background paper shows around every single boat before opening the glue stick.",
    },
    practice: {
      prompt:
        "Look at four paper fruit cutouts on a yellow picnic mat: a red apple, an orange, a pear, and a bunch of grapes. Which arrangement gives every cutout clear breathing room?",
      choices: [
        "All four fruits clustered tightly together in the bottom left corner of the mat",
        "Each fruit inside the mat with yellow space around every piece and edge",
        "Three fruits lined up flush against the top edge and one centered below them",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each collage check into Ready to Glue or Needs More Space.",
      pairs: [
        ["Three paper stars with background color showing all around each one", "Ready to glue"],
        ["A paper flower squeezed tightly against the bottom corner edge", "Needs more space"],
        ["Two paper mittens glued right on top of each other by accident", "Needs more space"],
        ["Four paper leaves spaced evenly inside a clean paper margin", "Ready to glue"],
      ],
    },
    check: {
      prompt:
        "Why do artists lay out all their collage cutouts on the paper BEFORE putting glue on the backs?",
      choices: [
        "Testing first lets you adjust gaps and margins before pieces stick",
        "Glue sticks dry out unless every cutout touches the four paper borders",
        "Laying shapes down first helps paper cutouts shrink to fit tight corners",
      ],
      correct: 0,
    },
    reteach:
      "Use a craft stick or your pinky finger as a friendly space-checker! Lay your three paper cutouts down without glue. Now lay your spacer stick along the top, bottom, left, and right edges of your background paper—can the stick fit between each edge and your shapes? Next lay the stick between each pair of shapes so background color peeks through. Once every cutout has room to breathe on all sides, twist the glue stick up just a tiny bit, press each piece gently, and click the cap back on.",
    transfer: {
      setting: "designing a classroom locker nametag",
      prompt:
        "You are decorating a rectangular paper nametag with three sticker shapes—a rocket, a planet, and a star—around your name. How should you arrange the three stickers so the nametag stays tidy and easy to read?",
      choices: [
        "Press all three shape stickers tightly along the outer left edge beside your name",
        "Give each sticker empty paper around it, away from the letters and edges",
        "Fold the edges of the three stickers around the border onto the back of the tag",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at a student's paper-butterfly collage: three bright paper butterflies sit across a green background sheet, a clean green frame shows along all four sides, and none of the wings bump into one another. Which statement describes this layout accurately?",
      choices: [
        "The butterflies sit too far inside because green paper shows along the four borders",
        "A finished paper collage needs every cutout touching at least one outer paper edge",
        "Each butterfly has breathing room and stays inside the page margins",
      ],
      correct: 2,
      rubric: {
        what: "arranging three or more collage items with visible breathing room between pieces and away from page edges",
        notYet:
          "Places collage pieces crowded together or pressed against the paper edge without adjusting margins before gluing.",
        partly:
          "Leaves space between some cutouts while one cutout still touches another piece or sits flush against an edge.",
        yes:
          "Positions at least three collage items with clear gaps between them and margins along all four edges, confirming spacing via pointing, speech, or AAC.",
      },
    },
  },

  "aivo.art.1.fix-not-abandon": {
    materials:
      "practice drawing with a small paper tear or stray paint smudge, scrap collage paper, clear tape, crayons, and rescue-idea cards",
    teach:
      "Every single artist—even grown-up painters in big studios—gets an unexpected paper tear, stray crayon mark, or paint drip sometimes! Instead of crumpling up your artwork and starting over from scratch, artists pause, take a calm breath, and turn the surprise into part of the piece. You can mend a small tear from the back with tape, cover a smudge with a cheerful collage patch, or transform a stray dot into a ladybird, cloud, or flower petal while keeping the rest of your artwork.",
    guided: {
      prompt:
        "While painting a sunny green meadow, a plump drop of blue paint lands right in the middle of the grass. How can you rescue your painting and keep working?",
      choices: [
        "Turn the blue drop into a little pond or wildflowers",
        "Crumple the whole green painting and put it in the recycling bin",
        "Cover the entire meadow with thick brown paint to hide the grass",
      ],
      correct: 0,
      hint: "Ask yourself what natural blue object belongs right in the middle of a green meadow.",
    },
    practice: {
      prompt:
        "A small two-inch rip appears near the bottom edge of your favorite crayon castle drawing. Which studio repair saves your drawing so you can finish it?",
      choices: [
        "Tear off the entire bottom strip and discard the castle courtyard",
        "Tape the rip neatly on the back and add green bushes across the front",
        "Set the castle drawing aside and start a completely different drawing",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each studio surprise to a creative way to repair or work around it.",
      pairs: [
        ["Small rip along the sky corner", "Tape on the back and glue a paper cloud patch over the front"],
        ["Stray brown crayon line across a hill", "Turn the line into a winding garden path or tree branch"],
        ["Extra blob of yellow paint above a house", "Paint rays around it to make a bright sun"],
        ["Smudged purple mark beside a flower stem", "Add wings to turn it into a fluttering butterfly"],
      ],
    },
    check: {
      prompt:
        "Why is rescuing an interrupted artwork such a helpful habit for young artists?",
      choices: [
        "Classroom studios only hand out one sheet of paper during the whole school year",
        "Tape and collage patches automatically erase every stray crayon line underneath",
        "It preserves the work you already made and grows creative problem-solving",
      ],
      correct: 2,
    },
    reteach:
      "When a surprise mark happens, try our three-step studio rescue routine: Stop, Look, and Imagine! First, stop before crumpling the paper. Second, look closely at the shape of the smudge or tear—does that drip look round like a balloon, wavy like a worm, or pointy like a mountain? Third, pick one rescue tool—tape on the back, a shaped paper patch, or an added crayon detail—and build right on top of your original work. Pointing to a rescue card or telling a partner your fix counts as directing your own repair!",
    transfer: {
      setting: "making a thank-you poster at home",
      prompt:
        "While lettering a thank-you poster for a neighbor, your marker slips and leaves a dark green squiggle near the edge. What is a joyful way to work around that stray mark?",
      choices: [
        "Throw away the entire poster and stop making a card for your neighbor",
        "Add leaves and blossoms to turn the squiggle into a vine border",
        "Scribble heavy black marker over all the thank-you words you already wrote",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A classmate accidentally smudges orange oil pastel onto the white belly of their drawn snowman. Which rescue plan keeps the snowman drawing alive and turns the smudge into a fun detail?",
      choices: [
        "Turn the orange smudge into a cozy striped scarf on the snowman",
        "Cut the whole snowman off the sheet and leave only the white snowy hills",
        "Start over on a blank page because smudges cannot become part of a drawing",
      ],
      correct: 0,
      rubric: {
        what: "repairing or creatively working around a tear, smudge, or stray mark while keeping part of the original piece",
        notYet:
          "Sets aside or discards the practice artwork immediately without selecting or attempting any repair option.",
        partly:
          "Chooses a rescue idea after a cue, or repairs the area only with step-by-step adult execution.",
        yes:
          "Selects a tape mend, collage patch, or added visual detail via pointing, speech, or AAC and completes or directs the repair while preserving part of the original artwork.",
      },
    },
  },

  "aivo.art.1.sketch-two-ideas": {
    materials:
      "folded planning sheet divided into Box 1 and Box 2, soft pencils or movable idea cards, and a choice star sticker",
    teach:
      "Great artists rarely stop at their very first thought! When you hear an art prompt, fold a planning sheet in half so you have Box 1 and Box 2, and take your time making two DIFFERENT simple try-out ideas. Your two drafts might show different settings, different shapes, or a close-up view versus a far-away view. Once both ideas sit side by side, you get to compare them and place your star sticker on the one you want to grow into a finished artwork.",
    guided: {
      prompt:
        "The art prompt is A Cozy Treehouse. In Box 1, you draw a tall tree seen from far away with a small wooden house high in the branches. Which drawing in Box 2 gives you a truly different second idea?",
      choices: [
        "Tracing the exact same far-away tree and wooden house from Box 1 line for line",
        "A close-up inside the treehouse window with pillows and a rope ladder",
        "Leaving Box 2 empty so you can jump straight to painting your Box 1 sketch",
      ],
      correct: 1,
      hint: "Change how close the viewer stands or what details take center stage so Box 2 looks clearly different from Box 1.",
    },
    practice: {
      prompt:
        "For the prompt A Friendly Garden Bug, Draft 1 shows a red ladybug sitting on a wide green leaf. Which choice makes Draft 2 a distinct second version for the same prompt?",
      choices: [
        "A shiny silver rocket ship blasting past ringed planets in deep outer space",
        "The exact same red ladybug perched on the exact same green leaf in the center",
        "A striped caterpillar curving up a tall yellow sunflower stem",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each art prompt to a pair of two different try-out ideas that both answer that prompt.",
      pairs: [
        ["Rainy Day Adventure", "Draft 1: splashing in puddles; Draft 2: watching raindrops on a cozy window"],
        ["My Dream Playground", "Draft 1: giant twisty slide; Draft 2: swinging rope bridge between two forts"],
        ["Under the Sea", "Draft 1: shiny fish school by coral; Draft 2: friendly octopus peeking from a sunken boat"],
        ["Favorite Snack", "Draft 1: stacked berry pancakes; Draft 2: crisp apple slices on a checkered plate"],
      ],
    },
    check: {
      prompt:
        "Once you have finished two clearly different try-out sketches on your folded paper, what is your next step?",
      choices: [
        "Compare both ideas and select the one you want to grow",
        "Put both planning sketches away without ever choosing between them",
        "Tape Box 1 tightly on top of Box 2 so neither try-out sketch shows",
      ],
      correct: 0,
    },
    reteach:
      "Making two try-out ideas does not need fancy details or any rush—you have plenty of calm thinking time! Think of Box 1 as Try A and Box 2 as Try B. To make Try B look genuinely different from Try A, change one big choice: pick a new animal, turn the scene from daytime to nighttime, or zoom in close instead of standing far back. You can sketch with pencil, arrange shape cutouts, or tap picture-idea cards, then place a star sticker or point to the favorite version you want to build next.",
    transfer: {
      setting: "planning a puppet show backdrop",
      prompt:
        "Before painting a big cardboard stage for a classroom puppet play about a lost kitten, your team wants to explore two ideas first. Which plan follows our two-idea routine?",
      choices: [
        "Begin painting the cardboard stage right away using only the first shouted idea",
        "Sketch two identical park benches with the exact same tree on both planning boxes",
        "Sketch a sunny park version and a corner bakery version, then pick one",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at two planning boxes for the prompt A Helpful Machine: Box 1 shows a wheeled robot watering houseplants, and Box 2 shows a winged flying machine delivering warm muffins, with a gold star sticker placed on Box 1. What has this artist demonstrated?",
      choices: [
        "Only one idea was tried because both boxes show helpful machines",
        "Two distinct ideas for one prompt, with one chosen to carry forward",
        "Box 2 missed the prompt because warm muffins do not belong in drawings",
      ],
      correct: 1,
      rubric: {
        what: "creating two distinguishable try-out versions for one art prompt and selecting one to develop",
        notYet:
          "Produces only one idea or makes two nearly identical copies without indicating a choice to carry forward.",
        partly:
          "Creates two drafts that differ only in a tiny detail, or builds two drafts and needs a prompt to choose one.",
        yes:
          "Draws or assembles two clearly distinguishable ideas for the same prompt and selects one to develop using pointing, a sticker symbol, speech, or AAC.",
      },
    },
  },

  "aivo.art.1.list-before-liking": {
    materials:
      "artwork reproduction card, three small arrow markers for picture facts, and a separate heart-or-thought reaction card",
    teach:
      "Before deciding whether you love an artwork or feel curious about it, art detectives collect picture facts first! A picture fact is something anyone can literally point to right on the artwork—like three red apples, wavy blue water, or a yellow square window. First, place three fact markers on real details you can see. After those three facts are recorded, pick up your separate reaction card to share your own honest opinion—remembering that personal art opinions are never graded as wrong!",
    guided: {
      prompt:
        "Look at a painting of two yellow sailboats floating on dark blue waves beneath a tall white lighthouse. Which statement is a picture fact you should list BEFORE giving your opinion?",
      choices: [
        "This sailboat painting is the prettiest artwork ever hung in a museum",
        "The painter must have felt sleepy and hungry while finishing the sky",
        "Two yellow sailboats float on dark blue wavy lines",
      ],
      correct: 2,
      hint: "Choose the sentence that names only colors and objects anyone can point to right on the picture.",
    },
    practice: {
      prompt:
        "You are looking at a collage of a spotted orange cat curled up on a green braided rug beside a striped teacup. Which set lists three pure picture facts before any personal opinion?",
      choices: [
        "An orange spotted cat, a green rug, and a striped teacup",
        "An adorable cozy cat, a dull teacup, and my favorite green rug",
        "The very best color, a funny cat nap, and an amazing collage artist",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each card into Picture Fact (list first) or Personal Reaction (save for the second card).",
      pairs: [
        ["Three red circles arranged along the top edge", "Picture fact (list first)"],
        ["Thick black zigzag lines across the mountain", "Picture fact (list first)"],
        ["This picture makes me feel excited to visit the beach", "Personal reaction (second card)"],
        ["My favorite part is the glowing golden moon", "Personal reaction (second card)"],
      ],
    },
    check: {
      prompt:
        "When is the right time to choose your personal preference card during our two-step art look?",
      choices: [
        "Right at the start before you look closely at any details on the picture",
        "After pointing out or marking three visible things seen in the work",
        "Never, because viewers are supposed to keep every personal opinion secret",
      ],
      correct: 1,
    },
    reteach:
      "Try using two separate mats at your table: the Eye Mat comes first, and the Heart Mat comes second! On the Eye Mat, put down three small arrows on things your eyes can actually touch and see—a color, a shape, or an object—like a brown woven basket, four purple plums, and a checkered cloth. Only when all three Eye arrows are placed do you slide over to the Heart Mat to tap or say how you personally feel about the work. Noticing facts first helps you discover hidden details you might have missed!",
    transfer: {
      setting: "visiting the school hallway art showcase",
      prompt:
        "Standing in front of a second-grader's painted butterfly banner in the hallway, you want to share your thoughts respectfully. What should you point out first?",
      choices: [
        "Purple wing spots, a green paper border, and thin black antennae",
        "Whether butterflies are more exciting to watch than green pond frogs",
        "How much you love purple paint more than any other color in art class",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student inspects a print of a snowy village, places markers on three tall pine trees, five golden house windows, and white paint dots in the sky, and then taps an AAC card saying I like the cozy windows. What makes this response complete?",
      choices: [
        "The student skipped counting the pine trees and guessed how old the painter was",
        "The student placed personal preference feelings on both the first and second cards",
        "Three visible picture facts came first, then a personal reaction card",
      ],
      correct: 2,
      rubric: {
        what: "identifying three visible facts in an artwork before sharing a personal preference",
        notYet:
          "Offers an immediate opinion or unrelated guess without pointing to or naming visible features in the artwork.",
        partly:
          "Names one or two visible details before giving an opinion, or mixes a preference word into the fact list.",
        yes:
          "Marks or names three real visible features in the artwork first, then shares a personal preference on a separate step using pointing, signs, speech, or AAC.",
      },
    },
  },

  "aivo.art.1.start-with-i-see": {
    materials:
      "I-see starter strip, color/line/object AAC picture board, and classmate practice artwork cards",
    teach:
      "When a classmate proudly shows you their artwork, one of the kindest gifts you can give is careful attention! Start your sentence—spoken, written, pointed on a strip, or tapped on an AAC board—with the friendly words I see. Then name a real color, a line, and an object right in their picture, such as I see bright orange stripes on a tall giraffe. Using I see keeps your words warm, truthful, and respectful without ever judging a classmate's worth.",
    guided: {
      prompt:
        "Your classmate painted a cheerful silver robot with curly red wire antennas and big square boots. Which I-see observation names a color, a line, and an object from their painting?",
      choices: [
        "I see curly red lines on the silver robot's antennas",
        "I wish you had painted a spotted green dinosaur instead of a robot",
        "My painted robot has way brighter silver boots than your robot does",
      ],
      correct: 0,
      hint: "Look for the choice that begins with I see and names a real color, line kind, and painted object without judging.",
    },
    practice: {
      prompt:
        "A partner shows you a pastel drawing of a purple dragon with spiky yellow zigzag scales along its back. Which peer comment uses the I-see frame kindly and accurately?",
      choices: [
        "Real storybook dragons are green, so you should erase the purple scales",
        "Why did you pick bright yellow spikes when dark blue looks much nicer",
        "I see yellow zigzag lines along the purple dragon's back",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each part of the peer observation I see bright blue wavy lines around a smiling whale to what it names.",
      pairs: [
        ["I see", "Friendly observation starter"],
        ["Bright blue", "Visible color"],
        ["Wavy lines", "Visible line feature"],
        ["A smiling whale", "Visible object"],
      ],
    },
    check: {
      prompt:
        "On an AAC communication board, a student wants to share an observation about a classmate's collage showing a tall brown tree with straight dark-green grass blades. Which sequence of symbol taps builds a helpful I-see message?",
      choices: [
        "Tap I see + green + straight lines + grass by the tree",
        "Tap Messy + bumpy glue + paper scraps on the tabletop",
        "Tap Recess + playground swings + favorite lunchtime snack",
      ],
      correct: 0,
    },
    reteach:
      "Think of your I-see observation like a friendly three-scoop ice-cream cone! Hold the cone with the starter words I see. Add Scoop 1: one color you spot on your friend's paper. Add Scoop 2: one kind of line—straight, wavy, bumpy, thick, or zigzag. Add Scoop 3: one object in the picture—a house, flower, rocket, or puppy. Whether you speak it aloud, write it on a sticky note, point to picture cards, or tap your AAC board, your classmate will feel truly seen and encouraged!",
    transfer: {
      setting: "during family art share at home",
      prompt:
        "Your younger cousin draws a sunny chalk caterpillar on the driveway with bright orange dots and a long curved body. How can you use your I-see skill to brighten your cousin's day?",
      choices: [
        "Tell your cousin real caterpillars have fewer legs and smaller eyes",
        "Ask if you can draw a bigger race car right over the caterpillar",
        "Say I see bright orange dots along the curved caterpillar",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at a peer's watercolor painting of a red fire truck with thick black wheels and a straight gray ladder. Which sticky-note message best gives the artist a respectful I-see observation?",
      choices: [
        "Nice try on the paint, even though my fire truck looks a little neater",
        "I see a red fire truck with straight gray ladder lines",
        "You forgot to paint a spotted firehouse dog beside the front wheels",
      ],
      correct: 1,
      rubric: {
        what: "using an I-see starter to name a visible color, line feature, and object in a classmate's work without judgment",
        notYet:
          "Offers an unrelated comment or judgmental remark without naming visible elements in the classmate's artwork.",
        partly:
          "Uses the I-see starter and names one or two visible details, needing a cue to include color, line, or object.",
        yes:
          "Uses speech, writing, pointing, or AAC with an I-see starter to communicate a real color, line feature, and object in a peer's artwork respectfully.",
      },
    },
  },

  "aivo.art.1.repeat-simple-pattern": {
    materials:
      "long paper border strips, two shape sponges or colored shape tiles, washable stamp pad, and pattern-unit frame card",
    teach:
      "A repeating art pattern is like a steady drumbeat you can see with your eyes! In a two-part (AB) pattern, two different marks, colors, or shapes take turns—first part, second part, first part, second part—again and again across a paper strip. The little two-piece pair that starts over each time is called the repeating unit. Repeating that exact unit at least three times turns simple stamped shapes or colored paper squares into a lively bookmark or picture frame!",
    guided: {
      prompt:
        "Look at a stamped paper border: red circle, blue triangle, red circle, blue triangle, red circle, ___. Which shape keeps this two-part pattern going?",
      choices: [
        "A second red circle",
        "A blue triangle",
        "A bright green square",
      ],
      correct: 1,
      hint: "Say the two-part beat softly out loud: circle, triangle, circle, triangle, circle—what partner comes next?",
    },
    practice: {
      prompt:
        "A student is making a colorful paper crown strip that begins: yellow star, purple heart, yellow star, purple heart. Which next two pieces finish three complete repeats of the pattern?",
      choices: [
        "Yellow star, then purple heart",
        "Purple heart, then purple heart",
        "Yellow star, then bright green oval",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each art strip to its repeating two-part unit or notice when it is not a two-part repeat.",
      pairs: [
        ["Leaf, acorn, leaf, acorn, leaf, acorn", "Two-part unit: leaf then acorn"],
        ["Orange stripe, green dot, orange stripe, green dot, orange stripe, green dot", "Two-part unit: orange stripe then green dot"],
        ["Big square, tiny square, big square, tiny square, big square, tiny square", "Two-part unit: big square then tiny square"],
        ["Red circle, red circle, yellow star, blue cloud, green fish", "Not a repeating two-part pattern"],
      ],
    },
    check: {
      prompt:
        "Look closely at a painted bookmark strip: orange sun, blue moon, orange sun, blue moon, orange sun, blue moon. Which two pieces form the repeating unit that starts over again and again?",
      choices: [
        "Only the orange sun stamped by itself",
        "Two blue moons stamped side by side",
        "One orange sun followed by one blue moon",
      ],
      correct: 2,
    },
    reteach:
      "Lay a small paper frame around just the first two pieces on your strip so you can see the team! Maybe your team is Stamp A (green leaf) and Stamp B (gold star). Now slide your eyes across the strip and tap each piece like a gentle rhythm: leaf, star — leaf, star — leaf, star! Whenever you forget what goes next, look back inside your starter frame to check the exact two-part team. Always wipe sponge stamps gently on a damp cloth when you finish.",
    transfer: {
      setting: "decorating a paper placemat for dinner",
      prompt:
        "You want to decorate the edge of a folded paper placemat with a two-part color pattern using teal and coral crayons. Which border repeats your two-part unit three full times?",
      choices: [
        "Teal dot, coral dot, green square, purple wavy line, yellow star",
        "Teal dot, coral dot, teal dot, coral dot, teal dot, coral dot",
        "Teal dot, teal dot, teal dot, coral dot, coral dot, coral dot",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at a clay-stamped ribbon: square, diamond, square, square, diamond, square. Which single fix turns this strip into a clean repeating two-part pattern?",
      choices: [
        "Change the fourth mark to a diamond so the strip alternates cleanly",
        "Remove every diamond stamp so only matching squares sit along the ribbon",
        "Stamp a curvy cloud onto the right end without changing the middle marks",
      ],
      correct: 0,
      rubric: {
        what: "building a repeating two-part AB pattern across at least three repeats and identifying the repeating unit",
        notYet:
          "Places shapes, colors, or stamps in an irregular sequence without establishing a consistent two-part repeat.",
        partly:
          "Builds two repeats of an AB sequence accurately or needs a reminder to point out the two-part unit.",
        yes:
          "Creates or directs an AB pattern for at least three complete repeats using shapes, colors, or stamps and identifies the repeating two-part unit via pointing, speech, or AAC.",
      },
    },
  },

  "aivo.art.1.sort-shape-families": {
    materials:
      "sorting mats labeled Geometric and Free-form, assortment of pre-cut paper shapes (squares, triangles, circles, clouds, leaves, puddles), and glue stick",
    teach:
      "Artists organize shapes into two big families! Geometric shapes—like squares, triangles, rectangles, and circles—have neat, measured edges or smooth compass curves, just like building blocks, windows, and bicycle wheels. Free-form (organic) shapes have curvy, wiggly, one-of-a-kind outlines you often spot in nature—like puffy clouds, fallen maple leaves, seashells, and rain puddles. Combining BOTH shape families in one collage makes your artwork look lively and full of contrast!",
    guided: {
      prompt:
        "You are sorting paper cutouts into two trays. You pick up a wiggly blue cutout shaped like a splashing water puddle. Which tray does this shape belong in?",
      choices: [
        "The Geometric shape tray beside neat squares and sharp rectangles",
        "The wooden ruler tray beside tall classroom craft sticks",
        "The Free-form (organic) shape tray beside clouds and leaves",
      ],
      correct: 2,
      hint: "Run your finger around the wiggly, natural outline—does it have measured corners like a box, or free nature curves?",
    },
    practice: {
      prompt:
        "Look at a collage of a sunny city park: a tall rectangle apartment building with square windows stands beside curvy green treetops and a wavy pond. Which statement describes the shapes used?",
      choices: [
        "Every cutout in the sunny park collage is a measured geometric rectangle",
        "Geometric shapes build the house while free-form shapes form trees and pond",
        "Only free-form shapes appear because apartment windows are wiggly like clouds",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each paper cutout into the Geometric Shape family or the Free-form (Organic) Shape family.",
      pairs: [
        ["Three-sided sharp triangle", "Geometric shape"],
        ["Curvy oak leaf cutout", "Free-form (organic) shape"],
        ["Four-sided even square", "Geometric shape"],
        ["Bumpy puffy rain cloud", "Free-form (organic) shape"],
      ],
    },
    check: {
      prompt:
        "Which pair of paper cutouts gives you ONE geometric shape and ONE free-form shape to glue onto the same collage?",
      choices: [
        "A red rectangle paired with a curvy flower-petal shape",
        "A measured blue square paired with a sharp yellow triangle",
        "A wiggly blue rain puddle paired with a puffy white cloud",
      ],
      correct: 0,
    },
    reteach:
      "Trace the outside edge of each paper cutout slowly with your finger! If the edge feels measured, straight like a ruler, or smoothly round like a traced cup lid—such as a triangle, rectangle, square, or circle—it lives in the Geometric house. If the edge bends, wiggles, or bumps freely like a cloud, leaf, rock, or splash of paint, it lives in the Free-form (organic) house. Try putting a geometric train engine chugging beneath free-form puffy steam clouds so both families star together!",
    transfer: {
      setting: "exploring shapes on a backyard porch",
      prompt:
        "Looking around a garden patio for collage ideas, you spot square wooden deck tiles, round flowerpots, curving fern fronds, and irregular stepping stones. Which two items show one geometric shape and one free-form shape?",
      choices: [
        "Square wooden deck tiles and round clay flowerpots",
        "Curving green fern fronds and irregular flat stepping stones",
        "Square wooden tiles and curving fern fronds",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student finishes a paper collage showing a toy sailboat built from a triangle sail and rectangle hull sailing across wavy, irregular seaweed ribbons, then points to the triangle as geometric and a seaweed ribbon as free-form. Which check confirms the student met the goal?",
      choices: [
        "The sailboat collage uses only round circles so neither family is present",
        "The collage uses both shape families and names one example of each",
        "The sharp triangle sail belongs inside the free-form organic shape family",
      ],
      correct: 1,
      rubric: {
        what: "sorting geometric and free-form shapes and combining both families in one collage",
        notYet:
          "Places geometric and organic cutouts into the same group without distinguishing their outlines, or uses only one shape family in the collage.",
        partly:
          "Sorts most cutouts accurately or includes both shape families in a collage while identifying only one family.",
        yes:
          "Sorts clearly geometric and free-form cutouts by their outlines, builds a collage using both kinds, and identifies one of each via pointing, speech, or AAC.",
      },
    },
  },

  "aivo.art.1.vary-line-weight": {
    materials:
      "broad-tip markers, fine-tip markers (with click-shut caps), sharp and chunky pencils, and drawing paper",
    teach:
      "Lines do not all have to look the exact same width! Line weight means how thick or thin a drawn line looks. Artists often use a broad marker or wide stroke to draw bold, thick outer outlines so the big shape of an animal, leaf, or house stands out clearly from across the room. Then they switch to a fine-tip marker or narrow pencil point to add delicate thin inside details—like cat whiskers, leaf veins, or shirt buttons. Always listen for the click when capping both markers so every tip stays fresh!",
    guided: {
      prompt:
        "You are drawing a friendly spotted turtle. Which pair of line weights best separates the turtle's bold outer shell edge from the tiny crisscross lines inside its shell?",
      choices: [
        "A thick marker for the outer shell and a thin marker for inside lines",
        "A thin sharp pencil for the outer edge and a wide foam roller for tiny dots",
        "The exact same broad marker width for every large outline and tiny pattern",
      ],
      correct: 0,
      hint: "Think bold and wide on the outside border, delicate and narrow for tiny interior details.",
    },
    practice: {
      prompt:
        "In a drawing of a bright sunflower, the artist already used a chunky crayon to trace the bold outer edges of the petals and stem. Which tool works best next to draw the delicate seed grid and tiny veins inside the petals?",
      choices: [
        "A wide foam paint roller coated with dark ink",
        "A fine-tip marker or sharp pencil making thin lines",
        "A broad flat paintbrush used for big wall backgrounds",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each drawing part into Best with a Thick Line or Best with a Thin Line.",
      pairs: [
        ["Bold outside contour around a tabby cat's body", "Thick line"],
        ["Delicate whiskers and tiny toe claws on the cat", "Thin line"],
        ["Strong outer roof and wall outline of a cottage", "Thick line"],
        ["Tiny windowpanes and brick seams inside the cottage", "Thin line"],
      ],
    },
    check: {
      prompt:
        "Look at two drawings of a red mitten: Drawing 1 uses one heavy thick black stroke everywhere so the knitted stitches blur together, while Drawing 2 uses a bold thick outline around the mitten and thin zigzag stitches inside. Why is Drawing 2 easier to read?",
      choices: [
        "Drawing 2 left out the outer border so only knit stitches show",
        "Thin lines always look brighter and wider than broad marker lines",
        "Thick outlines keep the shape bold while thin lines keep stitches crisp",
      ],
      correct: 2,
    },
    reteach:
      "Hold your broad marker in one hand and your fine-tip marker in the other hand, and draw two little test tracks at the corner of scrap paper—one looks like a wide road and one looks like a narrow footpath! Remember our studio saying: Wide road on the outside, tiny footpath on the inside. Trace the big outer silhouette of your butterfly or fish with the thick marker, snap its cap shut, then pick up the thin marker to add tiny scales, eyelashes, or wing veins. On a tablet, switching between wide and narrow brush settings works the exact same way!",
    transfer: {
      setting: "creating a map of the school garden",
      prompt:
        "You are drawing a paper map of the school vegetable garden so visitors can spot the big wooden planter boxes right away and also see tiny rows of carrot leaves inside. How should you use thick and thin lines?",
      choices: [
        "Use thin lines for the wooden boxes and wide marker streaks over the sprouts",
        "Use one thick marker width for every wooden box and every tiny carrot sprout",
        "Use thick lines for big planter boxes and thin lines for carrot leaves",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at a student's drawing of a friendly owl: the owl's round body and wings are outlined with a broad dark stroke, while short thin strokes show delicate chest feathers and tiny eye sparkles. Which choice accurately identifies the two line weights?",
      choices: [
        "Thick lines outline body and wings; thin lines draw feathers and sparkles",
        "Thin lines outline the outer wings; thick lines draw tiny eye sparkles",
        "Only one single marker width was used across the owl's wings and feathers",
      ],
      correct: 0,
      rubric: {
        what: "combining thick outer lines and thin interior detail lines within one drawing",
        notYet:
          "Uses a single uniform stroke width across outlines and small details without visible contrast.",
        partly:
          "Shows two line widths in practice marks or uses thick and thin lines in one part of the drawing without clear outline-detail separation.",
        yes:
          "Uses two distinct tool or digital stroke widths so a subject shows thicker outer outlines and thinner interior details, pointing to an example of each via pointing, speech, or AAC.",
      },
    },
  },

  "aivo.art.1.build-standing-sculpture": {
    materials:
      "clean blunt-edged recycled cardboard tubes, paper cups, small boxes, masking tape, and flat sturdy cardboard base",
    teach:
      "Unlike a flat drawing on paper, a sculpture is three-dimensional art you can walk all the way around! When we build sculptures from clean, safe recycled cardboard tubes, boxes, and paper cups, our biggest engineering trick is balance. A sculpture stands up on its own when it rests on a wide, flat base with heavier pieces down low and lighter pieces near the top. Always pause to test your sculpture gently on the table—take your hands away and watch what leans so you can adjust the base until it stands steady!",
    guided: {
      prompt:
        "Your recycled-tube robot keeps tipping forward every time you let go because it stands on one skinny pointed paper cone. Which adjustment will help it stand up on its own?",
      choices: [
        "Tape three heavy wooden craft blocks right onto the top of the robot's head",
        "Give the robot a wide, flat cardboard box or cup base underneath",
        "Lean the skinny paper cone against your art folder and never let go",
      ],
      correct: 1,
      hint: "Look at the bottom of the sculpture—a wider, flatter foot keeps tall shapes steady.",
    },
    practice: {
      prompt:
        "You have a heavy flat cereal box, a lightweight cardboard tube, and two tiny tissue-paper flags to assemble a standing tower. Which stacking order makes the steadiest sculpture?",
      choices: [
        "Balance the heavy cereal box sideways on top of the two tissue flags",
        "Rest the cardboard tube upright on top of a round rolling marker barrel",
        "Put the wide box at the bottom, tube in the middle, and flags on top",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each studio building step into Helps a Sculpture Balance or Makes a Sculpture Tip Over.",
      pairs: [
        ["Taping a wide flat cardboard coaster under a tall paper tube", "Helps a sculpture balance"],
        ["Placing heavier recycled boxes at the bottom base", "Helps a sculpture balance"],
        ["Balancing a heavy cardboard box on one narrow pencil tip", "Makes a sculpture tip over"],
        ["Leaning all the tall pieces far over one corner edge", "Makes a sculpture tip over"],
      ],
    },
    check: {
      prompt:
        "Before choosing safe recycled pieces from the studio bin for your standing sculpture, what safety and balance check should you do?",
      choices: [
        "Pick smooth blunt-edged pieces and test flat bottoms on the table",
        "Choose sharp open tin lids and stack them high without checking balance",
        "Tape round rolling marbles underneath the cardboard base so it slides",
      ],
      correct: 0,
    },
    reteach:
      "Stand up—or sit tall—and try placing two wooden blocks like feet! Notice how steady a structure feels when its bottom is wide and flat against the tabletop. If your sculpture wobbles when you lift your fingers away, watch WHICH way it leans. Add a little cardboard foot tab on that leaning side, widen the bottom cup, or move a heavier piece down low. You can build with your own hands or direct a partner step by step with pointing or AAC until your sculpture stands proud all by itself!",
    transfer: {
      setting: "building a cardboard animal at home",
      prompt:
        "At home you make a paper-tube giraffe using a recycled oatmeal box and a tall paper-towel tube neck, and the giraffe tilts sideways. What is the smartest fix so it can stand on your bookshelf?",
      choices: [
        "Tape a wide flat cardboard base securely beneath the giraffe's feet",
        "Add two heavier clay balls onto the very tip of the giraffe's tall neck",
        "Remove the cardboard legs and lay the entire giraffe flat like a drawing",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student builds a recycled castle from a wide shoebox base, two upright cardboard-tube towers taped smoothly to the center, and paper flags on top, then lets go and sees it stay upright on the flat table. Which feature explains why this sculpture balances?",
      choices: [
        "The colorful paper flags pull the cardboard towers straight up toward the ceiling",
        "The wide flat base rests firmly on the table with light parts centered above",
        "Masking tape automatically makes even pointed cones balance on their tips",
      ],
      correct: 1,
      rubric: {
        what: "building a free-standing recycled-materials sculpture and adjusting its base for stability",
        notYet:
          "Assembles parts that topple when released without testing or adjusting the base placement.",
        partly:
          "Builds a structure that stands briefly or adjusts the base after an adult suggests the exact fix.",
        yes:
          "Assembles safe recycled materials, tests upright balance on a flat tabletop, and adjusts base width or part placement—directly or by directing a partner via AAC—until the sculpture stands on its own.",
      },
    },
  },

  "aivo.art.1.stamp-repeat-prints": {
    materials:
      "foam star and leaf stamps with easy-grip handles, shallow paint tray, damp sponge pad, paper banner strip, and rinse cup",
    teach:
      "Printmaking is a magical studio trick that lets one single stamp leave the exact same shape again and again! Dab your sponge, leaf, or easy-grip stamp gently into a thin layer of paint on a shallow tray—not a messy puddle. Press straight down onto your paper, hold steady for a calm beat, and lift straight up without sliding so the printed edges stay crisp. When a print starts looking faint and dry, reload your stamp on the paint tray and keep transferring that shared shape across your artwork!",
    guided: {
      prompt:
        "After making two bright orange leaf prints across your paper placemat, your third print looks pale and patchy. What should you do next to make a crisp fourth print?",
      choices: [
        "Rub the dry leaf back and forth sideways across the paper to squeeze paint out",
        "Switch to drawing freehand triangles because stamps only work two times",
        "Reload the leaf on the paint tray, press straight down, and lift straight up",
      ],
      correct: 2,
      hint: "A faint print simply means the paint on your stamp has already transferred onto the paper.",
    },
    practice: {
      prompt:
        "Why do printmakers lift a painted sponge stamp STRAIGHT UP off the paper instead of sliding it sideways?",
      choices: [
        "Lifting straight up keeps edges crisp instead of smearing paint",
        "Sliding a foam stamp sideways makes the paint dry completely clear",
        "Foam stamps will stick permanently to dry paper if you slide them",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each printmaking studio action to what happens on your paper.",
      pairs: [
        ["Dabbing the sponge lightly on a thin paint tray", "Loads just enough paint for clean edges"],
        ["Pressing straight down and lifting straight up", "Transfers a clear repeated shape"],
        ["Reloading paint after two or three prints", "Keeps later prints just as bright as the first"],
        ["Rinsing the sponge stamp in water when finished", "Keeps studio stamps clean for next time"],
      ],
    },
    check: {
      prompt:
        "Look at a blue banner decorated with five matching white star prints spaced across the strip. How can a viewer tell all five stars came from the same stamp?",
      choices: [
        "Each white star shows a totally different size and wavy hand-drawn points",
        "All five stars share the same outline and size repeated across the strip",
        "The five stars were cut out of heavy cardboard and glued upright in a row",
      ],
      correct: 1,
    },
    reteach:
      "Remember three gentle stamp words: Dab, Press, Lift! First, dab your sponge or easy-grip handle stamp lightly into the shallow paint tray so the paint coats the surface evenly without dripping. Second, press straight down onto your paper with steady hands—no wiggling! Third, lift straight up like a helicopter taking off so your shape stays sharp. Repeat Dab, Press, Lift three or more times, reloading whenever the color grows light, and rinse your sponge clean at the sink when done.",
    transfer: {
      setting: "wrapping a gift box at home",
      prompt:
        "You want to decorate plain brown wrapping paper with matching green heart shapes using one foam heart stamp and washable paint. Which method gives you clean repeated hearts across the whole sheet?",
      choices: [
        "Dip the foam heart once and drag it across the paper in one long wavy stripe",
        "Dab lightly in paint, press down, lift straight up, and reload when faint",
        "Pour a thick puddle of green paint onto the paper and twist the stamp sideways",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student brushes purple paint onto a round cork stamp, presses straight down four times on white paper, reloads paint after the second print, and points to the round cork to match the four printed circles. What skill did this printmaker show?",
      choices: [
        "Mixing three primary paint colors to fill a six-color rainbow chart",
        "Building a tall standing cardboard sculpture that balances by itself",
        "Loading a stamp, transferring one shape repeatedly, and matching the stamp",
      ],
      correct: 2,
      rubric: {
        what: "loading a stamp and repeatedly transferring one clear shape across paper with timely reloading",
        notYet:
          "Smears or drags the stamp across the paper without transferring recognizable repeated shapes.",
        partly:
          "Transfers one or two clear prints but stops reloading when paint fades or slides the stamp on later prints.",
        yes:
          "Loads a sponge, leaf, or accessible stamp evenly, transfers its shared shape cleanly at least three times (reloading as needed), and identifies the matching stamp shape via pointing, matching, or AAC.",
      },
    },
  },

  "aivo.art.1.vary-mark-pressure": {
    materials:
      "single blue crayon and single green colored pencil (plus adapted chunky foam grips), light and dark value cards, and drawing paper",
    teach:
      "Did you know one single crayon or colored pencil can act like two different shades without ever switching tools? It all depends on how gently or firmly you press! When you glide a pencil lightly like a floating feather, it leaves a pale, airy mark—wonderful for soft morning sky or light clouds. When you press firmly with steady control, that exact same pencil leaves a deep, bold, dark mark—great for ocean shadows or strong stripes. Chunky grips or weighted holders can help every artist press comfortably.",
    guided: {
      prompt:
        "Using ONLY one blue crayon, you want to draw a pale baby-blue sky at the top and a deep dark-blue ocean wave at the bottom. How do you change the marks without picking up a different crayon?",
      choices: [
        "Press lightly for the pale sky and firmly for the dark ocean wave",
        "Press with the exact same heavy pressure across both the sky and the waves",
        "Turn the blue crayon around and rub the flat paper wrapper across the ocean",
      ],
      correct: 0,
      hint: "Feather-light pressure leaves pale marks, while steady firm pressure lays down lots of dark wax.",
    },
    practice: {
      prompt:
        "Look at two green pencil patches drawn with the very same green colored pencil: Patch A looks soft and misty like distant grass, while Patch B looks deep and rich like a dark pine needle shadow. Which action created Patch A?",
      choices: [
        "Dipping the sharpened green pencil tip into black tempera paint",
        "Pressing firmly three layers in a row over the exact same spot",
        "Pressing lightly and gently with the green pencil",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each crayon or pencil mark to Light Pressure or Firm Pressure.",
      pairs: [
        ["Pale whisper-soft yellow sunbeam glow", "Light pressure"],
        ["Deep bold purple stripe on a sweater", "Firm pressure"],
        ["Faint misty blue haze behind clouds", "Light pressure"],
        ["Rich dark brown shadow under a park bench", "Firm pressure"],
      ],
    },
    check: {
      prompt:
        "You want to pair your two purple crayon strokes with the classroom Light and Dark symbol cards. Which stroke goes beside the Dark card?",
      choices: [
        "The whisper-light lavender stroke made by gliding gently across the page",
        "The bold, solid purple stroke made by pressing firmly with steady control",
        "The empty white margin where no purple crayon wax touched the paper",
      ],
      correct: 1,
    },
    reteach:
      "Test your hand pressure on a little two-box practice strip using just ONE crayon—add a foam grip if it feels comfier in your hand! In Box 1, pretend your crayon is tiptoeing quietly across the paper so it leaves a soft, pale veil of color—that is light pressure. In Box 2, let your crayon march with strong, steady boots (never pressing so hard that it snaps!) so it leaves a rich, deep color—that is firm pressure. Hold your Light card beside Box 1 and your Dark card beside Box 2 to celebrate both marks from one tool!",
    transfer: {
      setting: "drawing a nature journal page outdoors",
      prompt:
        "Sitting on a park bench with only a single brown colored pencil in your notebook, you want to sketch pale tan tree bark in the sunlight and dark brown bark in the shade. How can you show both values with your one pencil?",
      choices: [
        "Leave the sunny bark completely blank without touching the pencil to paper",
        "Shade both the sunlit bark and shady bark with matching heavy strokes",
        "Use light pressure on sunny bark and firm pressure on shady bark",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Using one red crayon with an adapted grip, a student draws a faint pink-looking stroke beside the Light card and a deep crimson stroke beside the Dark card. Why does this demonstrate mark-pressure control?",
      choices: [
        "The student switched secretly from a pale pink crayon to a dark red marker",
        "One crayon made both pale and dark marks by changing pressure, matched to cards",
        "Adapted foam grips only allow crayons to draw pale strokes on heavy paper",
      ],
      correct: 1,
      rubric: {
        what: "creating both pale and dark marks from a single crayon or pencil by varying pressure",
        notYet:
          "Produces marks of the same uniform darkness or switches to a different color tool instead of varying pressure.",
        partly:
          "Produces a noticeable pressure contrast after a tactile cue, or creates both marks without matching them to light and dark labels.",
        yes:
          "Creates clearly distinguishable light and dark versions of the same stroke with one tool (using adapted grips as needed) and pairs each mark accurately with light and dark cards via pointing, speech, or AAC.",
      },
    },
  },

  // =========================================================================
  // GRADE 2 (17 skills)
  // =========================================================================

  "aivo.art.2.find-community-art": {
    materials:
      "neighborhood photo cards (brick wall mural, hand-painted bakery sign, patterned library doorway, mosaic park bench) and location map mat",
    teach:
      "Art does not stay locked behind velvet ropes in big museums—it lives right out in our everyday neighborhoods! When we look closely on a walk or through community photo cards, we discover colorful murals brightening brick store walls, hand-lettered wooden signs above bakeries, patterned stone arches over library doors, and mosaic-tiled benches in neighborhood parks. Artists and craftspeople design these everyday sights so shared community spaces feel welcoming, lively, and full of local stories.",
    guided: {
      prompt:
        "Looking through a set of neighborhood walk photos, you spot a tall painted brick wall beside the grocery store showing giant blooming sunflowers and fluttering bees. What kind of community art did you locate?",
      choices: [
        "A framed portrait hung inside a locked museum gallery room",
        "A neighborhood wall mural brightening a public street",
        "A plain unpainted concrete curb beside a crosswalk",
      ],
      correct: 1,
      hint: "Notice that the big artwork is painted directly onto an outdoor brick building wall where everyone passing by can enjoy it.",
    },
    practice: {
      prompt:
        "Which set of three neighborhood sights shows art that people encounter outside a gallery in everyday community life?",
      choices: [
        "A plain cardboard shipping carton, a bare metal drainpipe, and an unpainted curb",
        "Three oil landscapes stored quietly inside a closed wooden museum shipping crate",
        "A mosaic plaza planter, a painted bookshop sign, and carved library owls",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each everyday community artwork to the neighborhood location where people meet it.",
      pairs: [
        ["Painted brick wall mural of neighborhood musicians", "Side of a corner storefront"],
        ["Carved stone leafy archway around tall doors", "Front of the public library"],
        ["Hand-painted wooden pretzel sign with curly gold letters", "Hanging above the local bakery"],
        ["Colorful ceramic tile bench with river wave patterns", "Along the neighborhood park path"],
      ],
    },
    check: {
      prompt:
        "On a neighborhood photo walk, why is a hand-carved wooden sign with painted cupcakes above a bakery doorway considered community art?",
      choices: [
        "An artist designed its shapes, colors, and lettering for neighbors to enjoy",
        "Every shop sign made out of plain unpainted lumber automatically becomes a mural",
        "Only buildings that sell sweet baked goods are allowed to display outdoor art",
      ],
      correct: 0,
    },
    reteach:
      "Put on your neighborhood art-spotter glasses! Whenever you look at a street photo—or roll or walk down a real block—check three everyday places where artists leave their creative touch: Walls (look for painted murals and tile mosaics), Signs (look for hand-painted symbols and creative lettering above shops), and Buildings (look for patterned iron gates, stained glass, or carved stone doorways). Tap or point to each photo and pair it with its neighborhood spot on your map mat!",
    transfer: {
      setting: "riding the bus to the community center",
      prompt:
        "Looking out the window on your way to the community center, you pass a painted utility box decorated like a cheerful bookshelf and a sculpted metal bicycle rack shaped like a giant wave. What do these two objects show?",
      choices: [
        "Real community artwork only appears inside museum galleries and quiet libraries",
        "Everyday public street features can be designed as community art",
        "Outdoor metal bicycle racks and utility boxes never involve visual artists",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "In a four-photo neighborhood set, a student points to a brick corner mural, a painted ice-cream shop sign, and a stained-glass window above the town hall, then links each photo to its matching map spot. Which statement summarizes what the student demonstrated?",
      choices: [
        "The student selected only indoor museum paintings far from everyday streets",
        "The student showed that neighborhood art can only be painted onto park benches",
        "The student located a mural, designed sign, and building feature in community life",
      ],
      correct: 2,
      rubric: {
        what: "identifying community artworks such as murals, designed signs, and architectural features and linking each to its neighborhood location",
        notYet:
          "Points to plain utility fixtures or gallery-only pieces without identifying designed community art features.",
        partly:
          "Identifies one or two community art examples in photos or links them to locations only after an adult cue.",
        yes:
          "Identifies a mural, a designed sign, and a decorated building feature from photos or a walk using pointing, selection, speech, or AAC and links each accurately to its neighborhood location.",
      },
    },
  },

  "aivo.art.2.make-after-learning": {
    materials:
      "teacher-verified art tradition info cards (origin map + meaning), paper coaster squares, colored pencils, and inspiration-link cards",
    teach:
      "Learning about art traditions from around the world is an exciting adventure when we listen with respect first! Before making an artwork inspired by a tradition, we read a teacher-verified source to discover WHERE it comes from and WHAT its everyday craft designs mean—like geometric ceramic courtyard tiles from Morocco or joyful folded paper garlands from Japan. Then we let ONE clearly named idea from that tradition guide our own original work, while always respecting that sacred or ceremonial objects are never copied without permission.",
    guided: {
      prompt:
        "Your class reads a verified library card explaining that artisans in Puebla, Mexico paint colorful Talavera ceramic tiles with symmetrical flowers and borders to brighten homes and courtyards. What is a respectful next step before making your own paper tile?",
      choices: [
        "Name Puebla and its decorative meaning, then let flower borders inspire your tile",
        "Skip the verified information card and invent a pretend place where the tiles began",
        "Copy a photograph line for line and tell classmates you invented tile borders today",
      ],
      correct: 0,
      hint: "Honor where the tradition comes from and what it means first, then choose one design feature to inspire your personal work.",
    },
    practice: {
      prompt:
        "While exploring craft traditions, your class learns that some communities keep certain sacred ceremonial objects private and restricted. How should a respectful second-grade artist respond?",
      choices: [
        "Copy the restricted ceremonial object anyway because its painted shapes look bold",
        "Choose a welcoming everyday craft tradition instead of sacred restricted forms",
        "Avoid learning about any community art traditions from other places in the world",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each step of making art with informed inspiration to what a respectful artist does.",
      pairs: [
        ["Learn the origin", "Find on a map or verified card where the art tradition comes from"],
        ["Learn the meaning", "Read or listen to how the community uses and values that craft"],
        ["Choose one influence", "Let one everyday design idea—like a star border or paper fold—guide your original piece"],
        ["Honor boundaries", "Avoid copying restricted or sacred ceremonial forms without permission"],
      ],
    },
    check: {
      prompt:
        "After learning that indigo-dyed shibori textiles from Japan use folded cloth to make rhythmic blue-and-white patterns for everyday garments, a student folds coffee-filter paper and paints repeating blue-and-white shapes for a personal bookmark. Which sentence clearly links their work to what they learned?",
      choices: [
        "My folded blue-and-white pattern was inspired by Japanese shibori textiles",
        "I used blue watercolor only because blue happens to be my favorite jacket color",
        "I made an authentic ancient shibori kimono without reading any information cards",
      ],
      correct: 0,
    },
    reteach:
      "Think of informed inspiration like thanking a friend who taught you a neat cooking tip before you invent your own recipe! Step 1: Check a teacher-verified card or map to see WHERE the everyday tradition comes from. Step 2: Notice WHAT it is made for—such as brightening kitchens, celebrating spring, or decorating paper lanterns—making sure we steer clear of private sacred objects. Step 3: Pick ONE design clue (a repeating border, paper fold, or color pairing) to weave into your own fresh creation, and point or use AAC to share that link!",
    transfer: {
      setting: "at the weekend family museum workshop",
      prompt:
        "At a community craft workshop, a local weaver shares that traditional Scandinavian woven paper hearts are hung during winter gatherings to hold small treats. How can you create a piece with informed inspiration afterward?",
      choices: [
        "Set aside the weaver's handout and draw an unrelated cartoon robot instead",
        "Claim that woven winter paper hearts were invented at your kitchen table today",
        "Honor the Scandinavian winter craft and weave your own colored paper heart pouch",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "A student reads a verified card about geometric Moroccan zellige courtyard tiles, points to Morocco on the map, taps an AAC symbol for Decorating fountains and homes, and draws a personal paper coaster using a repeating eight-point star border. What makes this informed inspiration?",
      choices: [
        "The student skipped reading the verified map card and chose random zigzags instead",
        "The student named the place and everyday meaning first and linked one design choice",
        "The student replicated a restricted sacred object without asking permission first",
      ],
      correct: 1,
      rubric: {
        what: "identifying a tradition's origin and meaning from a verified source and linking one respectful inspiration choice in an original artwork",
        notYet:
          "Creates a work without identifying the studied tradition's place or meaning, or attempts to copy a restricted sacred form.",
        partly:
          "Identifies the tradition's place or meaning from the source card but does not yet connect a clear influence in the finished piece.",
        yes:
          "Identifies a verified tradition's origin and everyday meaning via images, speech, or AAC, makes an original work with one explicitly linked influence, and respects sacred boundaries.",
      },
    },
  },

  "aivo.art.2.order-color-wheel": {
    materials:
      "six loose painted color chips (red, orange, yellow, green, blue, purple) and a blank six-spot circular mat without color labels",
    teach:
      "Now that you know how primary colors mix into secondary colors, you can rebuild the six-color wheel all by yourself—even with NO printed chart on the table! Picture the circle in cyclic rainbow order: red, orange, yellow, green, blue, purple, curving smoothly right back to red. Remember the secret check: every secondary chip must sit right between the two primary parents that create it, and going clockwise OR counterclockwise works equally well as long as all six neighbors stay true!",
    guided: {
      prompt:
        "You have placed red, orange, yellow, and ___ on your blank circular mat, with blue and purple waiting in your hand. Which chip drops into the empty spot right between yellow and blue?",
      choices: [
        "Deep purple",
        "Bright red",
        "Green",
      ],
      correct: 2,
      hint: "Ask which secondary color appears when its neighbors yellow and blue blend together.",
    },
    practice: {
      prompt:
        "A student lays out all six chips in a circle from memory going counterclockwise: red, purple, blue, green, yellow, orange, and back to red. Is this color wheel in valid color-wheel order?",
      choices: [
        "Yes, because each secondary chip still sits between its two parents",
        "No, because a six-color wheel must always run clockwise starting from red",
        "No, because purple and orange are supposed to sit right beside each other",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each color chip to its exact two next-door neighbors on a six-color wheel.",
      pairs: [
        ["Orange chip", "Sits between red and yellow"],
        ["Green chip", "Sits between yellow and blue"],
        ["Purple chip", "Sits between blue and red"],
        ["Blue chip", "Sits between green and purple"],
      ],
    },
    check: {
      prompt:
        "Look closely at a rebuilt circle: red, yellow, orange, green, blue, purple. Which two chips need to trade seats so every color sits beside its true neighbors?",
      choices: [
        "Trade green and blue so green sits directly beside deep purple",
        "Trade yellow and orange so orange sits between red and yellow",
        "Trade red and purple so blue sits directly beside bright orange",
      ],
      correct: 1,
    },
    reteach:
      "If six loose chips feel jumpy on a blank mat, build your circle in two calm waves! Wave 1: Place the three primary anchors—red, yellow, and blue—spaced out like the corners of a triangle with one empty seat between each pair. Wave 2: Tuck each mixed secondary into the empty seat between its two parents: orange between red and yellow, green between yellow and blue, purple between blue and red. Spin your finger around the whole loop—clockwise or counterclockwise—and check every neighbor pair!",
    transfer: {
      setting: "organizing colored pencils in a studio caddy",
      prompt:
        "You are setting up six pencil cups in a round tabletop carousel without a color chart: the cups already hold red, orange, yellow, green, and blue in order around the ring. Which color pencil cup completes the final open slot between blue and red?",
      choices: [
        "A second orange pencil cup",
        "A pale yellow pencil cup",
        "The purple pencil cup",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Starting from yellow and moving clockwise around a blank circle mat, which complete six-chip sequence shows accurate color-wheel relationships from memory?",
      choices: [
        "Yellow, green, blue, purple, red, orange",
        "Yellow, blue, green, red, purple, orange",
        "Yellow, orange, green, purple, red, blue",
      ],
      correct: 0,
      rubric: {
        what: "arranging six loose color chips in cyclic color-wheel order without a printed guide and identifying neighbors",
        notYet:
          "Places chips in an arbitrary circle where multiple secondary colors are separated from their primary parent colors.",
        partly:
          "Orders four or five chips accurately around the circle with one neighbor swap remaining.",
        yes:
          "Positions all six distinguishable color chips in valid cyclic red-orange-yellow-green-blue-purple order (either direction) without a visual model and identifies neighboring pairs via pointing, speech, or AAC.",
      },
    },
  },

  "aivo.art.2.split-mood-zones": {
    materials:
      "watercolor or pastel paper divided into two scene regions, warm and cool color sets, mood word/symbol cards, and boundary-pointer strip",
    teach:
      "Last year you made one warm picture and one cool picture—now you can bring BOTH palettes into ONE dramatic artwork! Artists split a single scene into a warm-color zone (reds, oranges, yellows) and a cool-color zone (blues, greens, purples) with a clear boundary between them. Think of a glowing amber campfire inside a chilly blue-violet night forest, or a sunny golden bakery window beside a rainy teal street. Separating two color zones lets one picture hold two distinct moods at once, and each artist gets to name the mood they planned for each side.",
    guided: {
      prompt:
        "You want to paint a cozy orange-and-yellow treehouse lantern glowing safely inside a quiet, chilly blue-and-purple winter woods. Where is the boundary between your two palette zones?",
      choices: [
        "Along the window frame where golden light meets cool snowy trees",
        "Blended evenly into one muddy brown wash across the entire sheet",
        "Hidden along the empty white margin on the back of the art paper",
      ],
      correct: 0,
      hint: "Look for the clear edge where the warm reds, oranges, and yellows stop and the cool blues, greens, and purples begin.",
    },
    practice: {
      prompt:
        "Inside one pastel drawing, an artist colors a lively sunlit meadow on the left with bright yellows, oranges, and reds, and colors a peaceful shady cave on the right with deep blues, greens, and violets. Why did the artist keep the two palettes in separate zones?",
      choices: [
        "Because warm yellow pastels smear immediately if drawn beside white paper",
        "Because cool blues and greens can only be used inside rocky cave tunnels",
        "So each side of one artwork carries its own distinct intended mood",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each scene region in a split-palette picture to its Warm Zone or Cool Zone.",
      pairs: [
        ["Glowing yellow-and-orange hearth inside a cottage", "Warm color zone"],
        ["Quiet blue-and-violet starry winter sky outside", "Cool color zone"],
        ["Bright red-and-gold sunlit festival tent", "Warm color zone"],
        ["Calm green-and-blue shady underwater coral cove", "Cool color zone"],
      ],
    },
    check: {
      prompt:
        "Look at a student's split-zone painting: a fiery orange-and-yellow campfire ring fills the center, and cool blue-and-green pine trees wrap around the outside, with the student matching Cozy/Energetic to the campfire and Calm/Chilly to the night woods. What makes this color plan successful?",
      choices: [
        "All six warm and cool paints were stirred together across the whole forest",
        "Clear warm and cool zones share one boundary with matched mood cards",
        "Only cool blue paint was used so the campfire blends quietly into the pines",
      ],
      correct: 1,
    },
    reteach:
      "Lightly draw one clear dividing line across your picture—like a window frame, a cave doorway, a shoreline, or a hilltop—before you pick up any paint or pastel! Place your warm crayons (red, orange, yellow) on one side of your tray and your cool crayons (blue, green, purple) on the other side. Fill Zone 1 exclusively with warm colors to build your first mood, then cross your boundary line and fill Zone 2 with cool colors to build the contrasting mood. Point along the boundary line and pick two mood symbol cards to share your artistic choice!",
    transfer: {
      setting: "illustrating a storybook page for reading class",
      prompt:
        "You are illustrating a page from a story where a brave explorer steps out of a chilly, misty blue-green ice tunnel into a sparkling warm golden valley. How can you show both parts of the story on one page?",
      choices: [
        "Shade both the misty ice tunnel and the golden valley in matching soft gray",
        "Paint the chilly ice tunnel bright orange and the sunlit valley deep navy blue",
        "Use cool hues inside the ice tunnel and warm hues in the valley beyond",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at an artwork showing a rainy street in blue, teal, and violet outside a bright cafe glowing in yellow, amber, and coral red inside the glass door. Which description accurately analyzes the artist's palette zones?",
      choices: [
        "The doorway separates a cool outdoor zone from a warm indoor mood zone",
        "Every viewer must feel lonely outside and overly excited inside the glass door",
        "The picture has no cool zone because clear glass doors reflect golden light",
      ],
      correct: 0,
      rubric: {
        what: "creating distinct warm and cool palette zones within one artwork and identifying the boundary and intended mood of each zone",
        notYet:
          "Blends warm and cool colors randomly across the whole picture without forming two recognizable zones.",
        partly:
          "Creates a warm area and a cool area in one scene but does not yet identify the boundary or link intended mood symbols.",
        yes:
          "Creates one artwork with a clear warm-color zone and cool-color zone, points to the boundary between them, and matches each region to its intended mood via symbols, speech, or AAC.",
      },
    },
  },

  "aivo.art.2.step-tints-shades": {
    materials:
      "one base paint color (blue or green), white paint, black paint, mixing palette wells, clean stirring sticks, water jar, and stepped value-ladder strip",
    teach:
      "A single paint color holds a whole staircase of light and dark values! When you add white paint to a base hue in small gradual steps, you build a tint ladder—moving smoothly from bright blue to sky blue to pale ice blue. When you add tiny pinhead touches of black paint in small steps, you build a shade ladder—moving from bright blue to deep ocean blue to midnight navy. Studio care tip: use a clean stick for white so the white jar stays spotless, and add dark black paint just one tiny dot at a time so your steps change gently!",
    guided: {
      prompt:
        "You have pure green paint in the center box of your value strip. You want to mix three lighter tint steps climbing up the ladder. Which paint should you add in gradual amounts to make tints?",
      choices: [
        "Tiny pinhead dots of black paint",
        "Gradual scoops of white paint",
        "Thick scoops of dark purple paint",
      ],
      correct: 1,
      hint: "Tints glow lighter and paler—think of adding snowy white clouds to your paint.",
    },
    practice: {
      prompt:
        "Why do painters add black paint ONE TINY DOT AT A TIME when mixing a shade ladder of red or blue?",
      choices: [
        "Black is strong, so tiny dots create gradual darker shade steps",
        "Black paint shifts into sunny yellow whenever too much is stirred in",
        "A big scoop of black paint turns medium red into pale rosy pink",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each mixed paint swatch into the Tint Ladder (hue + white) or the Shade Ladder (hue + black).",
      pairs: [
        ["Pale baby pink mixed from red and lots of white", "Tint ladder (added white)"],
        ["Deep midnight navy mixed from blue and tiny touches of black", "Shade ladder (added black)"],
        ["Soft mint green mixed from green and white", "Tint ladder (added white)"],
        ["Dark pine forest green mixed from green and a dot of black", "Shade ladder (added black)"],
      ],
    },
    check: {
      prompt:
        "Look at four blue paint cards waiting to be lined up in order from lightest tint to darkest shade: midnight blue, pale ice blue, pure medium blue, and sky blue. Which order arranges the value ladder smoothly?",
      choices: [
        "Midnight blue, pale ice blue, sky blue, pure medium blue",
        "Pure medium blue, midnight blue, pale ice blue, sky blue",
        "Pale ice blue, sky blue, pure medium blue, midnight blue",
      ],
      correct: 2,
    },
    reteach:
      "Remember our two easy studio rhymes: White makes it light—that is a TINT! Black takes it back into shadow—that is a SHADE! Put one spoon of your starting hue right in the middle of a seven-box strip. Walking left toward sunshine, add a little white, then more white, then lots of white for three lighter tints. Rinse your brush clean! Walking right toward nighttime, add a speck of black, then a slightly bigger speck, then one more tiny dab for three darker shades. Label each end with White and Black cards to keep your mixing crystal clear.",
    transfer: {
      setting: "painting layered mountain hills on a backdrop",
      prompt:
        "You are painting distant misty blue mountains far in the back, medium blue hills in the middle, and deep dark-blue rocky cliffs right up front using only blue, white, and black paint. Which paint recipe matches each layer?",
      choices: [
        "White tints in back, pure blue in middle, black shades up front",
        "Solid black for the pale misty sky and pure white for the dark front rocks",
        "Blue, white, and black stirred into one gray jar for all three mountain layers",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student starts with pure purple, paints three progressively lighter lavender swatches beside a White card, and paints three progressively darker plum swatches beside a Black card. What does this display show?",
      choices: [
        "Three primary paints combined to produce orange, green, and brown swatches",
        "Stepped white tint and black shade ladders arranged cleanly by value",
        "Six identical strokes drawn with different brands of purple colored pencils",
      ],
      correct: 1,
      rubric: {
        what: "mixing gradual tint steps with white and shade steps with black from one hue and ordering them by value",
        notYet:
          "Produces uniform paint swatches with no noticeable light-to-dark progression or mixes white and black together into gray.",
        partly:
          "Creates distinguishable tint steps OR shade steps, or mixes both with fewer than three steps or out of value order.",
        yes:
          "Mixes at least three distinguishable white-added tints and three black-added shades from one hue, orders each ladder smoothly by value, and indicates white or black via labels, speech, or AAC.",
      },
    },
  },

  "aivo.art.2.choose-page-orientation": {
    materials:
      "rectangular drawing paper, cardboard portrait and landscape viewing frames, and tall/wide subject cards",
    teach:
      "Before making your very first pencil line, turn your rectangular paper to match the shape of your subject! When the long sides stand up straight and tall, we call it portrait (vertical) orientation—perfect for tall subjects like a giraffe, a rocket ship, or a soaring lighthouse. When the long sides stretch wide side to side, we call it landscape (horizontal) orientation—perfect for wide subjects like a five-car train, a sandy shoreline, or a bridge spanning a river. Testing both frames first gives your subject comfortable room to shine!",
    guided: {
      prompt:
        "You want to draw a tall, narrow redwood tree stretching from mossy roots all the way up to a crow's nest at the very top. Which way should you turn your rectangular paper?",
      choices: [
        "Turn the sheet wide side to side and squeeze the tall tree trunk short",
        "Fold the rectangular paper in half so it becomes a tiny blank square",
        "Turn the sheet tall (portrait) so the tree fits bottom to top",
      ],
      correct: 2,
      hint: "Notice which direction the redwood tree stretches farthest—up and down, or side to side?",
    },
    practice: {
      prompt:
        "Your art prompt is A Long Passenger Train Crossing a River Bridge. Which page orientation and explanation fit this subject best?",
      choices: [
        "Portrait (tall), because passenger trains climb straight up vertical cliffs",
        "Landscape (wide), because the train and bridge stretch side to side",
        "Portrait (tall), because wide horizontal paper cannot hold bridge rails",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each art subject into Portrait (Tall Page) or Landscape (Wide Page).",
      pairs: [
        ["A tall spotted giraffe nibbling high tree leaves", "Portrait (tall page)"],
        ["A wide ocean beach with three sailboats in a row", "Landscape (wide page)"],
        ["A tall striped lighthouse standing beside a cliff", "Portrait (tall page)"],
        ["A long colorful parade marching down Main Street", "Landscape (wide page)"],
      ],
    },
    check: {
      prompt:
        "When testing a cardboard viewing frame over a picture of a tall foaming waterfall, why does the portrait frame work better than the landscape frame?",
      choices: [
        "Its tall direction matches the waterfall's height without cropping",
        "Wide landscape frames cannot show splashing blue watercolor marks",
        "Portrait viewing frames automatically make short cliffs look wider",
      ],
      correct: 0,
    },
    reteach:
      "Try our hand-measure trick before drawing! Hold your hands up to show the longest direction of your subject. Does a tall rocket ship or skyscraper stretch UP-AND-DOWN? Stand your paper up tall like a standing door—that is portrait orientation! Does a row of four farm barns or a long blue whale stretch SIDE-TO-SIDE? Lay your paper down wide like a sleeping bench—that is landscape orientation! Testing both directions before drawing lets you point to your subject's long direction and explain why your paper fits.",
    transfer: {
      setting: "taking a family photo on a tablet",
      prompt:
        "Your grandmother asks you to take a picture of five cousins standing shoulder to shoulder on the porch steps. Which way should you turn the tablet screen so every cousin fits comfortably in the frame?",
      choices: [
        "Turn the tablet tall (portrait) so the two cousins on the ends get cropped out",
        "Turn the tablet wide (landscape) so all five cousins fit across",
        "Tilt the tablet straight down toward the wooden steps beside their shoes",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student holds a rectangular sheet horizontally, notices their tall skyscraper sketch bumps tightly against the top and bottom edges with empty strips on the left and right, and rotates a fresh sheet to portrait orientation. What reasoning supports this switch?",
      choices: [
        "Tall city skyscrapers are always wider than they are tall along the ground",
        "Wide landscape pages are reserved only for crayon drawings of ocean whales",
        "A tall portrait page matches the skyscraper's height with comfortable room",
      ],
      correct: 2,
      rubric: {
        what: "choosing portrait or landscape paper orientation to match a subject's longest direction and supporting the choice",
        notYet:
          "Starts drawing without considering page orientation, leaving a tall or wide subject squeezed against narrow edges.",
        partly:
          "Rotates the paper to a fitting orientation after testing frames, but needs a cue to explain why it matches the subject.",
        yes:
          "Tests tall and wide frames around the subject, chooses the fitting orientation, and supports the choice by pointing to the subject's longest direction or via speech/AAC.",
      },
    },
  },

  "aivo.art.2.overlap-for-depth": {
    materials:
      "three movable scene cutouts (flowerpot, park bench, brick wall), front-middle-back sequence cards, and glue stick",
    teach:
      "Have you ever wondered how a flat painting can look deep enough to walk right into? One of the strongest artist tricks is overlapping! When you place one object so it covers part of a second object behind it, our brains immediately read the completely visible object as CLOSER (in front) and the partly covered object as FARTHER AWAY (in back). Layering three scene objects with clear overlaps builds a front-to-back story that brings flat collages and drawings to life!",
    guided: {
      prompt:
        "Look at three collage cutouts on a patio scene: a bright red flowerpot covers part of a wooden park bench, and the bench covers part of a leafy green hedge. Which object appears closest to the viewer in front?",
      choices: [
        "The red flowerpot, because it stays whole and hides part of the bench",
        "The leafy green hedge, because it stretches widest behind the park bench",
        "The wooden park bench, because it sits neatly in the center of the page",
      ],
      correct: 0,
      hint: "Find the object whose whole shape you can see completely while it covers a piece of its neighbor.",
    },
    practice: {
      prompt:
        "In a harbor scene, you want a yellow tugboat to look CLOSEST, a red-and-white lighthouse in the MIDDLE, and distant purple mountains FARTHEST BACK. How should you layer those three cutouts?",
      choices: [
        "Glue the purple mountains right over the tugboat so the mountains hide it",
        "Layer mountains first, lighthouse over mountains, and tugboat in front",
        "Space all three harbor pieces far apart with wide empty blue gaps between",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "In a kitchen still-life scene where a crisp apple covers part of a striped mug, and the striped mug covers part of a tall bread box, match each item to its front-to-back order.",
      pairs: [
        ["Crisp apple (fully visible, covers part of the mug)", "In front (closest)"],
        ["Striped mug (partly behind the apple, covers part of the bread box)", "In the middle"],
        ["Tall bread box (partly covered by the mug)", "In the back (farthest)"],
        ["Overlapping edges where one object hides part of another", "Creates front-to-back depth"],
      ],
    },
    check: {
      prompt:
        "Why do three paper pine trees glued in a neat non-touching line across the middle of a page look flatter than three pine trees where the bottom tree partly hides the middle tree and the middle tree partly hides the top tree?",
      choices: [
        "Non-touching paper trees require extra sheets of green construction paper",
        "Overlapping lets front trees partly hide back trees to show real depth",
        "Pine trees in forests always grow in straight non-touching sideways rows",
      ],
      correct: 1,
    },
    reteach:
      "Try a real-world overlap test right at your table! Hold one closed hand near your nose and your other hand farther out behind it. Notice how your front hand hides part of your back hand—you can still tell the back hand is there, just farther away! Now build your paper scene from the farthest background forward: lay down the Back piece first, slide the Middle piece partly over it, and lay the Front piece partly over the middle. Tap your sequence cards—1 Front, 2 Middle, 3 Back—to check your depth!",
    transfer: {
      setting: "arranging props for a puppet theater box",
      prompt:
        "Inside a shoebox forest theater, you have a paper fox, a mushroom log, and distant snowy hills. You want the fox to pop right up in front of the mushroom log, with the snowy hills far behind both. Which placement builds that depth?",
      choices: [
        "Tape the snowy hills across the front opening so they hide the forest props",
        "Set snowy hills in back, log partly in front, and fox covering the log",
        "Tuck the paper fox completely behind the snowy hills in the back corner",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at a student's garden collage: a yellow watering can hides the left corner of a wooden raised bed, and the raised bed hides the lower trunk of an apple tree. Which front-to-back order matches these two overlaps?",
      choices: [
        "Front: watering can; Middle: raised bed; Back: apple tree",
        "Front: apple tree; Middle: watering can; Back: raised bed",
        "Front: raised bed; Middle: apple tree; Back: watering can",
      ],
      correct: 0,
      rubric: {
        what: "arranging three or more scene objects with clear overlaps and identifying their front-to-back order",
        notYet:
          "Places scene objects side by side without overlapping, or identifies covered objects as being in front.",
        partly:
          "Creates one clear overlap between two objects, or builds two overlaps but swaps the front-to-back order.",
        yes:
          "Arranges at least three scene objects with two unambiguous overlaps and accurately indicates front-to-back order via pointing, sequence cards, speech, or AAC.",
      },
    },
  },

  "aivo.art.2.improve-one-thing": {
    materials:
      "in-progress student artwork, magnifying-lens check card, revision-plan sticky note, and drawing/painting refresh supplies",
    teach:
      "Finishing your first draft is not the end of an artist's journey—it is the moment to step back with fresh eyes! When you look closely at your artwork again, or hear a kind suggestion from a classmate or teacher, pick ONE specific part you can make even stronger. Maybe your yellow chicks blend into a light sky and need crisp outlines, or a blank background corner needs a balancing tree. Make that one focused change, then hold your before-and-after work side by side to celebrate the improvement!",
    guided: {
      prompt:
        "You step back from your pastel painting of three pale yellow ducklings on a pale cream pond and notice the ducklings almost disappear into the background. Which single targeted change makes the ducklings stand out clearly?",
      choices: [
        "Paint heavy dark smudges directly over the faces of all three yellow ducklings",
        "Deepen the pond around the ducklings with rich blue so they stand out",
        "Erase all three pale ducklings and leave only the light cream pond ripples",
      ],
      correct: 1,
      hint: "Keep the cheerful yellow ducklings intact and strengthen the contrast right behind them.",
    },
    practice: {
      prompt:
        "A classmate looks kindly at your crayon castle drawing and says, I see tall gray towers—maybe adding small windows and a stone doorway would make it feel lived in. Which response shows thoughtful targeted revision?",
      choices: [
        "Put the castle drawing in the recycling bin and draw a sailboat instead",
        "Keep the gray tower walls completely blank without examining them again",
        "Add arched windows and a wooden gate, then compare before and after",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each artwork observation to one specific, targeted improvement.",
      pairs: [
        ["Pale white snowman blends into white paper", "Add a soft blue twilight sky behind the snowman"],
        ["Tree and bench appear to float in midair", "Draw a sturdy green ground line right under their bases"],
        ["Big blank roof on a cottage looks unfinished", "Add neat repeating scallop shingles across the roof"],
        ["Title words on a class poster are faint and hard to read", "Trace the letters boldly with a dark marker"],
      ],
    },
    check: {
      prompt:
        "Why do artists focus on changing ONE specific part at a time during revision instead of scribbling over their entire artwork?",
      choices: [
        "It keeps what already works well while making one clear upgrade",
        "Drawing paper tears easily if you improve more than one corner",
        "Changing one small part means you never need to compare drafts",
      ],
      correct: 0,
    },
    reteach:
      "Try our Studio Look-Again Routine! Tape your artwork up at arm's length and squint softly for a moment. Ask yourself one friendly question: what ONE small change would help a viewer see my idea even better? Place a tiny sticky arrow right beside that single spot—maybe a bold outline, brighter contrast, or a missing detail. Make just that improvement, then compare a quick photo or memory of your first version with your revised piece so you can point or use AAC to show exactly what grew stronger!",
    transfer: {
      setting: "polishing a science-fair butterfly poster",
      prompt:
        "Before hanging your butterfly life-cycle poster in the gym, you notice from across the room that the thin pencil arrows connecting egg, caterpillar, chrysalis, and butterfly are almost invisible. What targeted fix strengthens the poster?",
      choices: [
        "Erase all four colored butterfly stages and leave only large black arrows",
        "Turn the finished science poster face down so visitors cannot see the arrows",
        "Trace the four connecting arrows boldly with a dark marker for visibility",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Comparing Photo 1 and Photo 2 of a student's clay-and-paper garden poster, Photo 1 shows a green caterpillar on a green leaf where both blend together, and Photo 2 shows the same garden with bright orange stripes and tiny black legs added to the caterpillar. What did the artist accomplish?",
      choices: [
        "The artist abandoned the garden poster and chose a completely unrelated topic",
        "The artist targeted one detail change so the caterpillar pops clearly",
        "The artist removed every green leaf so the paper background stayed empty",
      ],
      correct: 1,
      rubric: {
        what: "identifying one specific improvement after reflection or feedback, making that targeted change, and comparing before and after",
        notYet:
          "Makes no adjustment or scribbles across unrelated areas without identifying a targeted part to strengthen.",
        partly:
          "Identifies a helpful improvement idea after feedback but needs adult execution or cannot point to what changed afterward.",
        yes:
          "Identifies one specific improvement from self-review or an accessible suggestion, carries out that targeted change, and compares before and after via pointing, speech, or AAC.",
      },
    },
  },

  "aivo.art.2.plan-then-build": {
    materials:
      "two-column plan sheet (My Sketch + My Materials Checklist), craft supplies (cardboard carton, craft sticks, yarn, paper buttons), and check-off pencil",
    teach:
      "Before builders raise a bridge or artists assemble a diorama, they make a clear plan! A studio plan can be a simple labeled sketch, a pictorial materials checklist, or both. Keeping your plan right beside your workspace while you build helps you gather only the supplies you need, place parts in the right spots, and check off each piece as you go. When your creation is done, you can point straight from your plan to your finished piece and spot how your blueprint guided your making!",
    guided: {
      prompt:
        "You want to build a tabletop paper-bag owl puppet using brown paper bags, yellow felt eyes, triangle orange beak, and scalloped paper feathers. What should you do FIRST before taking supplies from the shelf?",
      choices: [
        "Carry every bead, pipe cleaner, and sponge from the supply shelf to your mat",
        "Glue random scraps together first and decide afterward which animal it looks like",
        "Make a simple sketch or picture materials list to guide your build",
      ],
      correct: 2,
      hint: "A short picture guide made before gathering supplies keeps your building focused and organized.",
    },
    practice: {
      prompt:
        "Look at a student's birdhouse blueprint: it lists one small milk carton, a pitched craft-stick roof, a round paper doorway, and a wooden button perch. While building, the student keeps the blueprint beside their mat. Which action shows following the plan?",
      choices: [
        "Checking off carton, roof, doorway, and perch as each part goes on",
        "Tucking the blueprint away in a cubby and folding a paper sailboat instead",
        "Grabbing ten extra cartons and gluing them without checking the picture list",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each step in the Plan-Then-Build studio routine to what happens at that step.",
      pairs: [
        ["Sketch or picture list", "Shows the shape and materials you need before building"],
        ["Gather supplies", "Pick only the safe materials checked on your picture list"],
        ["Check while building", "Keep the plan beside your mat so each part goes in the right spot"],
        ["Compare plan and result", "Point to at least two matching parts between your plan and finished artwork"],
      ],
    },
    check: {
      prompt:
        "Midway through building a cardboard toy boat from your sketch, you notice the paper sail on your plan has a striped blue pennant at the top that you have not added yet. How did your plan just help you?",
      choices: [
        "It warned you to recycle the cardboard boat because one flag was missing",
        "It reminded you of a planned detail while your supplies were still out",
        "It showed that cardboard boats should never include painted paper sails",
      ],
      correct: 1,
    },
    reteach:
      "Think of your studio plan like a treasure map for your own hands! Fold a half-sheet into two cozy boxes: draw a simple outline of what you will build on the left, and draw or stick picture icons of your 3 or 4 materials on the right—like Carton, Craft Sticks, Tape, and Yarn. Set that map right above your work mat so your eyes can glance up as you build. Every time you attach a planned part, place a happy checkmark beside it—and when you finish, point to two twins that match on both your plan and your finished model!",
    transfer: {
      setting: "making a cardboard marble maze at home",
      prompt:
        "Before gluing cardboard bumper walls inside a shoebox lid to create a marble maze at home, how can you use the plan-then-build habit?",
      choices: [
        "Sketch the maze path and list supplies, then follow your sketch while gluing",
        "Spread glue across the whole lid first and drop cardboard strips wherever they fall",
        "Skip making any guide and hope the marble finds a clear route by surprise",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "A student creates a pictorial plan for a recycled garden lantern showing a tin-free paper cup, tissue-paper windows, and a braided yarn handle, then builds the lantern and points to the tissue windows and yarn handle on both the plan and the model. Which statement confirms mastery?",
      choices: [
        "The pictorial plan missed the goal because written paragraphs were not included",
        "The lantern needed three extra handles that were never drawn on the blueprint",
        "The student made a plan, followed it, and matched two features to the model",
      ],
      correct: 2,
      rubric: {
        what: "creating a simple sketch or pictorial materials plan, following it during making, and matching plan features to the finished work",
        notYet:
          "Begins assembling materials without making a plan, or builds an unrelated object with no correspondence to the plan.",
        partly:
          "Creates a simple sketch or list and matches one feature in the finished piece, needing a reminder to consult the plan while building.",
        yes:
          "Produces a sketch or pictorial materials list, follows it while building, and identifies at least two clear correspondences between plan and finished result via pointing, labels, speech, or AAC.",
      },
    },
  },

  "aivo.art.2.describe-then-opinion": {
    materials:
      "gallery artwork cards, three-step critique mat (Subject -> Two Elements -> Opinion Because), and art-element symbol tiles",
    teach:
      "Sharing an art opinion becomes super clear when you back it up with picture evidence! Follow our two-part gallery routine: FIRST describe what the artwork shows (its subject) and name TWO real art elements the artist used—such as warm colors, repeating patterns, thick outlines, or overlapping shapes. SECOND, connect your personal preference with the magic bridge word BECAUSE, pointing straight back to one of those elements! Everyone's honest taste is welcome as long as your because-reason comes right from the artwork.",
    guided: {
      prompt:
        "Look at a lively painting of a farmers market stall packed with bright red strawberries, yellow lemons, and repeating green-and-white striped awnings. Which response describes the subject and two elements BEFORE giving an opinion with because?",
      choices: [
        "It shows a fruit stall with warm colors and stripes, and I like it because the stripes feel festive",
        "I love fresh strawberries at markets because my family bakes strawberry muffins every weekend",
        "This market painting is definitely the best picture in our gallery simply because I smiled at it",
      ],
      correct: 0,
      hint: "Check for all three pieces in order: the subject, two visible art elements, and a preference linked with because.",
    },
    practice: {
      prompt:
        "A print shows a snowy pine forest made with cool blue-and-purple shades and spiky thin ink lines for the pine needles. Which sentence properly supports a personal preference with picture clues?",
      choices: [
        "I dislike cold snowy days because heavy boots get muddy beside our classroom lockers",
        "This winter print feels too quiet and would look much cooler with three bright race cars",
        "It shows a snowy forest with cool blues and thin spiky lines; I enjoy it because the cool hues feel peaceful",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each part of this gallery response—This collage shows a sleeping fox using warm orange colors and overlapping paper leaves, and I like it because the overlapping leaves make a cozy nest—to its critique step.",
      pairs: [
        ["A sleeping fox", "Artwork subject"],
        ["Warm orange colors and overlapping paper leaves", "Two visible art elements"],
        ["I like it", "Personal opinion"],
        ["Because the overlapping leaves make a cozy nest", "Evidence-linked reason"],
      ],
    },
    check: {
      prompt:
        "Two classmates examine a painted ceramic frog planter with glossy green tints and bumpy clay dots. Student A says, I like it because the bumpy dots look real; Student B says, I prefer smoother pots because the bumpy dots feel busy to my eyes. After both named the subject and two elements, whose preference is valid?",
      choices: [
        "Both preferences are valid because each uses real artwork clues with because",
        "Only Student A is valid because viewers are always supposed to praise every piece",
        "Neither preference works because green ceramic planters can never have bumpy dots",
      ],
      correct: 0,
    },
    reteach:
      "Lay out three stepping-stone cards in a straight row on your desk! Stone 1 says Subject: tap or say what the picture is about (like a sailboat, fruit bowl, or city street). Stone 2 says Two Clues: name two visible art choices (colors, lines, shapes, textures, or overlaps). Stone 3 says Opinion + Because: pick your own honest feeling card and point right back to one of your Stone 2 clues! Building your sentence across those three stones—by speaking, writing, or tapping AAC—helps every listener understand your viewpoint.",
    transfer: {
      setting: "talking about a book cover at the library",
      prompt:
        "Choosing a picture book at the library, you want to tell your friend why the dragon-castle cover caught your eye using our describe-then-opinion routine. Which response follows all the steps?",
      choices: [
        "Let us borrow this dragon book right now because it sits closest to the library checkout desk",
        "This book cover is my absolute favorite on the whole shelf just because dragons are neat",
        "The cover shows a castle with bold outlines and golden windows; I pick it because those glowing windows look mysterious",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Using an AAC symbol chain about a woven bird tapestry, a student taps: Bird in a tree + Bright red and blue colors + Repeating zigzag feathers + I like it + Because + Repeating zigzag feathers look lively. What makes this response complete?",
      choices: [
        "The student evaluated the artist's personal skill instead of observing the tapestry",
        "The student named subject and two elements first, then linked an opinion with because",
        "The student skipped identifying the subject and listed only favorite primary colors",
      ],
      correct: 1,
      rubric: {
        what: "describing an artwork's subject and two visible elements before linking a personal opinion with because",
        notYet:
          "Gives an unsupported opinion or unrelated remark without identifying the subject or art elements.",
        partly:
          "Identifies the subject and one or two elements but gives an opinion without linking it to an observed clue with because.",
        yes:
          "Identifies the artwork's subject and two visible elements, then connects a personal preference to one of those observations using because via AAC, writing, symbol chain, or speech.",
      },
    },
  },

  "aivo.art.2.offer-kind-specifics": {
    materials:
      "peer artwork display cards, sticky-note star tags, and kind-specific feedback AAC board",
    teach:
      "Hearing Good job! from a classmate feels warm, yet it leaves the artist guessing WHICH choice worked so well! Giving kind, specific peer feedback takes just two friendly parts: first name ONE real thing the artwork shows, and second point out ONE particular artistic choice the classmate did well—like careful paper overlapping, steady woven rows, or bright mixed tints. Whether you speak, write a sticky note, tap an AAC board, or point right to the spot, naming a real detail helps your classmate grow proud of their craft!",
    guided: {
      prompt:
        "Your classmate finishes a watercolor painting of a spotted whale diving beneath layered blue-green waves. Which peer comment replaces a generic Good job with one thing the work shows and one specific artistic choice?",
      choices: [
        "Good job on your big ocean painting, it looks really super nice today!",
        "Your painting shows a diving whale, and the blue wave tints look deep",
        "Whales in nature are plain dark gray, so you should paint over the spots",
      ],
      correct: 1,
      hint: "Look for a kind sentence that names what the painting depicts AND celebrates one real color, line, or shape choice.",
    },
    practice: {
      prompt:
        "Look at a partner's paper-strip weaving with crisp alternating yellow and purple squares tucked snugly to the edges. Which feedback card gives the artist kind, specific recognition?",
      choices: [
        "Your woven mat shows neat checks, and your over-under rows stay snug",
        "Awesome paper craft, you did a super wonderful job at the studio table",
        "My woven paper mat used three brighter colors than your yellow and purple",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each peer feedback note into Kind and Specific or Generic Praise (needs a detail).",
      pairs: [
        ["Your collage shows a busy city street, and the overlapping buses create strong depth", "Kind and specific"],
        ["Your clay pot has smooth, even walls all the way around the rim", "Kind and specific"],
        ["Nice job, looks cool", "Generic praise (needs a detail)"],
        ["Super awesome work", "Generic praise (needs a detail)"],
      ],
    },
    check: {
      prompt:
        "Why does pointing to a specific choice—like bold outlines or carefully matched symmetry wings—help a classmate more than simply saying Neat picture?",
      choices: [
        "It tells the classmate which parts to erase and start over tomorrow",
        "It proves that only one student in class knows how to use symmetry",
        "It helps the artist see which technique worked well so they can reuse it",
      ],
      correct: 2,
    },
    reteach:
      "Upgrade Good job into a Two-Part Spotlight! Spotlight 1 points to WHAT is in your friend's piece: Your artwork shows a red barn and a tractor. Spotlight 2 zooms in on ONE choice the artist nailed: You did a great job placing the barn firmly on the green grass line, or Your short crayon strokes make the puppy's fur look super fluffy! Place a small star sticky note right near that successful detail or tap your AAC detail symbols so your friend sees their craftsmanship clearly.",
    transfer: {
      setting: "admiring a sibling's drawing on the refrigerator",
      prompt:
        "Your brother proudly hangs up a crayon drawing of a fiery volcano beside a calm blue bay. How can you give him kind, specific recognition instead of just saying Cool?",
      choices: [
        "Say Cool picture, then immediately start talking about your own art project instead",
        "Say It shows a volcano by the bay, and the warm-cool split makes both pop",
        "Say Volcano drawings always look too messy when colored with wax crayons at home",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During gallery walk, a student places a sticky arrow beside a peer's oil-pastel butterfly and taps on AAC: Butterfly + You matched both wings across the center fold carefully. Which statement describes this peer feedback?",
      choices: [
        "It names the subject and celebrates one specific artistic choice kindly",
        "It stays too generic because it sounds just like saying Good job",
        "It offers harsh criticism telling the artist to redraw the butterfly wings",
      ],
      correct: 0,
      rubric: {
        what: "naming one specific subject shown in a peer's artwork and one particular choice the artist executed well",
        notYet:
          "Gives only generic praise like Good job, stays off-topic, or offers harsh criticism without recognizing a real visual choice.",
        partly:
          "Names what the peer's artwork shows OR mentions a positive quality, needing a cue to point to a specific artistic technique.",
        yes:
          "Communicates what a classmate's artwork shows and identifies one specific effective choice by annotating, pointing, speaking, writing, or using AAC.",
      },
    },
  },

  "aivo.art.2.complete-symmetry-half": {
    materials:
      "pre-folded symmetry worksheets with half a design drawn on the left, mirrors or plastic reflector cards, movable shape tiles, and colored pencils",
    teach:
      "Mirror symmetry happens when a center fold splits a design into two matching halves that face each other like a reflection in calm water! When half of a butterfly, beetle, or patterned vase sits on the left side of the fold, you can restore the missing right half by checking three clues for every feature: the exact same SHAPE, the exact same SIZE, and the exact same DISTANCE from the center line—flipped smoothly across the fold like two palms clapping together!",
    guided: {
      prompt:
        "On the left half of a folded butterfly card, a big blue circle sits right next to the center fold and a small orange triangle sits near the outer left wingtip. Where should those two shapes go on the right half to complete the mirrored design?",
      choices: [
        "Put the small orange triangle next to the fold and the big blue circle at the outer tip",
        "Stack both the blue circle and the small orange triangle right along the outer right edge",
        "Put a matching blue circle by the fold and orange triangle near the right tip",
      ],
      correct: 2,
      hint: "Imagine folding the wings shut—each shape on the right should kiss its exact twin on the left!",
    },
    practice: {
      prompt:
        "Look closely at a symmetrical mosaic tile with a vertical center line. On the left side, a tall green diamond points outward toward the left edge two finger-widths from the fold. How must the green diamond sit on the right side?",
      choices: [
        "Pointing left again and pressed tightly right up against the center fold",
        "Same size, two finger-widths out, pointing toward the right edge",
        "Shrunk to half its height and replaced with a bright yellow circle",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each symmetry check to what keeps the two sides facing each other like a true mirror.",
      pairs: [
        ["Shape check", "Match a circle on the left with a circle on the right"],
        ["Size check", "Keep the mirrored wing spot the same width and height as its twin"],
        ["Distance check", "Place a mark near the fold equally close on the opposite side"],
        ["Direction check", "Flip curved lines so they face away from or toward the fold like a reflection"],
      ],
    },
    check: {
      prompt:
        "A student finishes the right half of a decorative paper vase: the left half has a curving handle sticking out on the left and three red dots down the side, while the right half has a curving handle sticking out on the right and only one tiny purple square. What needs fixing for true symmetry?",
      choices: [
        "Replace the purple square with three matching red dots mirrored across",
        "Erase the curved handle on the left half so neither side has a handle",
        "Fold the paper horizontally across the middle instead of vertically",
      ],
      correct: 0,
    },
    reteach:
      "Lay a little plastic craft mirror—or fold your paper right along the center line—to watch symmetry come alive! Take ONE mark at a time instead of rushing the whole side. Put one finger on a dot on the left side and walk a matching finger the exact same distance across the fold to the right side: Same shape, same size, same distance from the line! Placing movable paper tiles or directing a partner with AAC works wonderfully before tracing or coloring your mirrored half.",
    transfer: {
      setting: "cutting folded paper snowflakes in winter",
      prompt:
        "You fold a paper heart card in half vertically and paint half a smiling ladybug on the left side with three black dots near the outer curve. When you paint the right half open on the table, where do the three matching black dots belong?",
      choices: [
        "Clustered tightly together right along the top center crease",
        "Painted in one straight line directly down the middle center fold",
        "Along the outer right curve at matching size, spacing, and distance",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at a completed beetle design across a vertical fold: both halves show matching curved blue antennae near the top fold, matching oval yellow shoulder spots mid-wing, and matching green stripes curving toward the outer edges. Why is this design symmetrical?",
      choices: [
        "Because both sides of the beetle were colored with washable studio markers",
        "Because three paired features match in shape, size, and mirrored distance",
        "Because the beetle drawing fills a tall portrait sheet from top to bottom",
      ],
      correct: 1,
      rubric: {
        what: "completing the missing half of a symmetrical design across a center line by matching shape, size, and distance",
        notYet:
          "Adds marks on the second half that do not match the first half's shapes or shifts them without mirroring across the center line.",
        partly:
          "Matches one or two features across the fold while misplacing distance or direction on another feature.",
        yes:
          "Completes the missing half via drawing, movable shapes, or AAC-directed placement with at least three features matching in shape, size, and mirrored distance across the center line.",
      },
    },
  },

  "aivo.art.2.draw-implied-texture": {
    materials:
      "smooth drawing paper, graphite pencils and fine-tip markers, three-box texture mat (Furry, Bumpy, Smooth), and visual surface photo cards",
    teach:
      "Even when your drawing paper stays completely flat and smooth under your fingers, you can trick a viewer's eyes into imagining how a surface feels! Artists call this implied texture. Short, feathery overlapping strokes make a drawn bunny or kitten look soft and furry. Clustered little dots, tiny bumps, or curved scales make tree bark, cobblestones, or a pinecone look rough and bumpy. Soft, even shading with clean edges and no jagged marks makes a glass bowl or shiny apple look cool and smooth!",
    guided: {
      prompt:
        "You are drawing a cuddly teddy bear on flat paper and want its ears and belly to look soft and furry. Which kind of drawn mark creates implied furry texture?",
      choices: [
        "Short, soft overlapping hair-like strokes going the same way",
        "Three large empty geometric squares with smooth blank insides",
        "One crisp straight ruler line drawn horizontally across the bear",
      ],
      correct: 0,
      hint: "Think about how tiny strands of real fur overlap close together in short wispy strokes.",
    },
    practice: {
      prompt:
        "To make a drawn cobblestone path and a rocky toadstool cap look rough and bumpy while the paper stays flat, which mark treatment works best?",
      choices: [
        "Leaving the cobblestone surface totally empty white with zero marks",
        "Grouped stipple dots, tiny flecks, and little rounded bump arcs",
        "One smooth, even light-gray blend with zero dots or textured strokes",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each drawn mark technique on flat paper to the implied surface texture it suggests.",
      pairs: [
        ["Short overlapping feathery pencil flicks", "Looks furry or fuzzy"],
        ["Clusters of tiny dots and little wavy ridges", "Looks bumpy or rough"],
        ["Clean, even light shading with a curved white shine mark", "Looks smooth or shiny"],
        ["Crisscrossing hatched lines over a woven basket", "Looks woven and textured"],
      ],
    },
    check: {
      prompt:
        "After a student fills three boxes on flat paper with feathery strokes, clustered bumpy dots, and smooth even shading, why do we call these IMPLIED textures instead of real physical textures?",
      choices: [
        "Because the student glued real sand, pebbles, and cotton onto the page",
        "Because colored pencils are unable to draw across bumpy watercolor paper",
        "Because the paper stays physically flat while drawn marks suggest feel",
      ],
      correct: 2,
    },
    reteach:
      "Test three secret pencil dances on a flat practice strip! Dance 1 (Furry): make tiny soft flicks—flick, flick, flick—clustered snugly like grass or puppy fur. Dance 2 (Bumpy): hop your pencil tip gently to make grouped dots and little curved humps like bumpy tree bark or an orange peel. Dance 3 (Smooth): lay the side of your pencil flat and glide evenly with zero scratchy marks, leaving a tiny clean white highlight like a glossy marble! Run your fingers over the flat paper—it feels smooth, yet your eyes feel all three surfaces!",
    transfer: {
      setting: "illustrating a favorite pet story",
      prompt:
        "In a storybook drawing, a fuzzy golden retriever sits beside a bumpy woven wicker basket and a smooth shiny red water bowl. How can you show all three different surfaces with just your drawing tools?",
      choices: [
        "Color the dog, woven basket, and water bowl with the exact same flat crayon fill",
        "Glue real craft fur and bumpy dried beans directly onto your flat storybook page",
        "Draw wispy strokes on the dog, bumpy hatches on the basket, and smooth shading on the bowl",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Look at a student's three drawn squares on flat paper: Square 1 uses layered short wispy strokes matched to a kitten photo, Square 2 uses grouped dots and tiny humps matched to a pinecone photo, and Square 3 uses clean even blending matched to a glass marble photo. What has this student demonstrated?",
      choices: [
        "Three distinct implied textures on flat paper matched to surfaces",
        "Building a three-dimensional cardboard sculpture that balances upright",
        "Sorting sharp geometric triangles away from curvy free-form clouds",
      ],
      correct: 0,
      rubric: {
        what: "using distinct mark techniques such as short strokes, dots, and smooth shading to suggest furry, bumpy, and smooth textures on flat paper",
        notYet:
          "Fills all drawn areas with the same uniform strokes or relies on glued physical materials instead of drawn marks.",
        partly:
          "Creates two distinct implied textures or creates three mark styles without matching each accurately to its surface card.",
        yes:
          "Creates three distinct drawn mark areas on flat paper suggesting furry, bumpy, and smooth surfaces and pairs each accurately with reference pictures or AAC.",
      },
    },
  },

  "aivo.art.2.overlap-two-shapes": {
    materials:
      "drawing paper, light sketching pencil, soft eraser, two contrasting crayons, and front-back shape stencil cards",
    teach:
      "Drawing two overlapping shapes cleanly has one golden secret: the front shape stays completely WHOLE, while the hidden edge of the back shape DISAPPEARS behind it! If you let both outlines crisscross right inside the front shape, the top shape looks see-through like a soap bubble instead of solid. Draw the front shape first, start the back shape's edge, STOP your pencil whenever it bumps into the front shape (or gently erase the crossed hidden line!), and color each visible shape cleanly so the front shape clearly sits on top.",
    guided: {
      prompt:
        "You want to draw a solid yellow circle sitting IN FRONT of a blue square. As you sketch the blue square behind the circle, what should happen where the square's corner meets the circle's border?",
      choices: [
        "Draw the blue square's corner darkly straight across the yellow circle",
        "Stop the square's edge at the circle border so the corner stays hidden",
        "Erase the whole yellow circle completely so only the blue square shows",
      ],
      correct: 1,
      hint: "A solid front shape blocks our view of whatever sits directly behind it—never let back lines show through like glass.",
    },
    practice: {
      prompt:
        "Look at a drawing where a red triangle overlaps a green rectangle, yet a dark green line runs right across the inside of the red triangle so you can see both outlines crossing. How do you fix this see-through error?",
      choices: [
        "Color both overlapping shapes solid black so neither shape outline shows",
        "Add three extra crossing green lines straight through the red triangle",
        "Erase the hidden rectangle line inside the triangle and color solidly",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each overlapping-shape drawing check into Solid Overlap (Front Hides Back) or See-Through Mistake (Needs Erasing).",
      pairs: [
        ["Whole orange diamond with a purple circle's outline stopping cleanly at its edge", "Solid overlap (front hides back)"],
        ["Blue triangle's corner line crossing right through the middle of a yellow oval", "See-through mistake (needs erasing)"],
        ["Complete green star covering the hidden side of a red square", "Solid overlap (front hides back)"],
        ["Both outlines intersecting like transparent wire frames inside the overlap", "See-through mistake (needs erasing)"],
      ],
    },
    check: {
      prompt:
        "When coloring two properly overlapped shapes—a solid purple circle in front of a yellow triangle—how should you fill the colors?",
      choices: [
        "Color the whole purple circle solid, and color only visible triangle parts",
        "Color bright yellow straight across half of the solid purple front circle",
        "Leave the shared overlapping center blank white while shading outer edges",
      ],
      correct: 0,
    },
    reteach:
      "Play our Pencil Stop-Sign game! First, draw your FRONT shape completely—say, a big bright triangle—and trace its whole outside fence cleanly. That fence is a stop sign! Now draw your BACK shape—a round circle peeking out behind it. Every time your pencil bumps into the triangle's fence, shout Stop! inside your head, jump cleanly over the triangle without drawing inside it, and finish the circle on the other side! Color the whole front triangle first, then color the visible peeking parts of the circle, and point right to the shape on top.",
    transfer: {
      setting: "designing a bookmark with layered stars",
      prompt:
        "On a paper bookmark, you are drawing a bright gold star sitting in front of a larger teal moon crescent. Which step ensures viewers immediately see the gold star on top?",
      choices: [
        "Keep the gold star whole, omit the hidden moon edge, and fill cleanly",
        "Let the teal moon's outline cut darkly straight across the gold star",
        "Draw the gold star and teal moon at opposite ends with a wide gap",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Look at a student's finished digital drawing of a solid coral rectangle sitting in front of a blue oval: the rectangle's four edges are whole, the hidden oval curve inside the rectangle is gone, each shape is filled cleanly, and the student points to the rectangle as in front. Which statement describes this work?",
      choices: [
        "The blue oval sits on top because curved ovals always cover rectangles",
        "The front shape hides the back contour with clean fills, showing overlap",
        "Neither shape overlaps because no crisscrossing lines appear inside either",
      ],
      correct: 1,
      rubric: {
        what: "drawing and coloring two overlapping shapes so the front shape cleanly hides the back shape's covered contour",
        notYet:
          "Draws two separate non-touching shapes or leaves the back shape's hidden contour visible straight through the front shape.",
        partly:
          "Removes the hidden line partially or colors inconsistently across the boundary, needing a cue to clarify which shape is on top.",
        yes:
          "Draws or assembles two overlapping closed shapes, removes or omits the hidden contour of the back shape, colors each visible region consistently, and identifies the front shape via pointing, speech, or AAC.",
      },
    },
  },

  "aivo.art.2.pinch-even-pot": {
    materials:
      "one smooth ball of air-dry modeling clay, canvas clay mat, wooden thickness gauge stick (or craft stick), small damp sponge, and handwashing soap",
    teach:
      "Turning one simple ball of clay into a sturdy little pinch pot feels like gentle studio magic! Always work on a clay mat and wash your hands with soap afterward. Start by rolling a smooth round ball, then press your thumb gently into the middle—stopping before you poke through the bottom so the base stays intact! Now rotate the clay slowly in your palm, making small, even pinches from the bottom upward all the way around like turning a tiny steering wheel. Check several spots around the wall with your fingers or a wooden gauge stick so every wall stays roughly the same thickness.",
    guided: {
      prompt:
        "When starting your pinch pot from one smooth clay ball, how deep should you press your thumb to open the center well?",
      choices: [
        "Push your thumb straight through the bottom onto the canvas clay mat",
        "Scratch shallow marks only on the outside without opening any center well",
        "Press toward the center while keeping a sturdy clay base intact",
      ],
      correct: 2,
      hint: "A useful cup or bowl needs a solid bottom floor so nothing falls right through!",
    },
    practice: {
      prompt:
        "While turning your clay pinch pot and checking the walls with a wooden gauge stick, you feel one side that is chunky and thick while the opposite side is already thin. What is your smartest next step?",
      choices: [
        "Gently pinch just the thick area in small turns until walls match",
        "Keep squeezing the paper-thin wall harder until it cracks and tears",
        "Press the whole pot flat into a pancake without checking wall gauge spots",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each clay pinch-pot studio step to why it helps form an even, sturdy pot.",
      pairs: [
        ["Stopping your thumb well above the bottom", "Keeps the pot base intact and sturdy"],
        ["Small gentle pinches while rotating slowly", "Builds smooth walls of roughly even thickness"],
        ["Checking several wall spots with a gauge stick or fingers", "Spots chunky thick areas to thin gently"],
        ["Working on a clay mat and washing hands with soap afterward", "Practices safe, tidy clay studio care"],
      ],
    },
    check: {
      prompt:
        "Why do ceramic artists pinch in SMALL turns all the way around the clay ball instead of squeezing one big spot really hard?",
      choices: [
        "Big hard squeezes instantly dry wet clay into cracked brittle plaster",
        "Small rotating pinches keep walls balanced so rims stay sturdy",
        "Rotating the clay ball makes the base shrink thinner than the walls",
      ],
      correct: 1,
    },
    reteach:
      "Try our quiet clay rhythm: Pinch, Turn, Check! Cradle your clay ball softly on your canvas mat (you can use your fingers, an adapted wooden shaping tool, or direct a helper step by step). Open a centered thumb nest with a solid floor underneath. Then go slow: gentle pinch, tiny quarter-turn, gentle pinch, tiny quarter-turn all around the circle! Slide your wooden gauge stick—or your thumb and pointer finger—around three different wall spots. If one wall feels thicker than the others, give just that chunky wall a few calm pinches until the cup feels wonderfully even!",
    transfer: {
      setting: "sculpting a clay bird-bath dish for a garden diorama",
      prompt:
        "Using air-dry clay on a table mat at home, you want to shape a shallow clay dish to hold tiny painted pebbles. How can you make sure the dish stays sturdy and does not break through the bottom?",
      choices: [
        "Poke three drainage holes completely through the bottom floor with a pencil",
        "Keep a solid base and use small rotating pinches for even rim walls",
        "Stretch one wall paper-thin while leaving the opposite wall thick like a brick",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "A student opens one clay ball with an intact base, works around the rim with small rotating pinches, checks four wall spots against a wooden craft-stick gauge, and smooths one thick spot until all four spots match closely. Which studio skill did this sculptor demonstrate?",
      choices: [
        "Interlocking contrasting paper strips over and under into a flat mat",
        "Brushing watery blue watercolor smoothly across firm white wax lines",
        "Hollowing one clay ball into a pinch pot with even walls and solid base",
      ],
      correct: 2,
      rubric: {
        what: "forming a pinch pot from one ball of clay with an intact base and walls of roughly even thickness",
        notYet:
          "Pokes through the base or flattens the clay into a slab without hollowing and thinning surrounding walls.",
        partly:
          "Opens a clay ball with an intact base, but walls remain noticeably uneven in thickness until guided to adjust thick spots.",
        yes:
          "Opens one clay ball with an intact base, thins walls with successive pinches (directly, with an adapted tool, or via learner-directed assistance), and verifies roughly even thickness across multiple wall spots.",
      },
    },
  },

  "aivo.art.2.resist-wax-wash": {
    materials:
      "heavy watercolor paper, bright wax crayons or oil pastels (including white), watercolor pan set, soft flat brush, clean water cup, dry control strip, and flat drying rack",
    teach:
      "Wax and water do not like to mix—and artists turn that science fact into a glowing studio technique called wax resist! First, draw bold, firm lines or shapes with wax crayon or oil pastel (even white crayon on white paper makes a secret hidden message!). Next, dip your soft brush gently in clean water, swirl lightly on a watercolor pan without scrubbing the bristles, and sweep a watery wash smoothly across the page. The watery paint beads up and slides right off the waxy lines so your drawing shines brightly through the wash! Rest wet work flat on the drying rack when finished.",
    guided: {
      prompt:
        "You press firmly with a white wax crayon to draw sparkling snowflakes on white watercolor paper, then brush watery dark-blue watercolor right across the whole page. What happens to your white snowflakes?",
      choices: [
        "Wax pushes the watery blue paint away so white snowflakes shine through",
        "White wax melts smoothly into the tap water and disappears completely",
        "Blue watercolor paint turns into solid red oil pastel over the snowflakes",
      ],
      correct: 0,
      hint: "Remember how wax behaves when watery paint glides across it—wax resists water!",
    },
    practice: {
      prompt:
        "Before brushing watercolor over your wax-crayon ocean fish, why should you press FIRMLY with your crayon or oil pastel?",
      choices: [
        "Pressing firmly breaks the crayon tip so loose crumbs scatter around",
        "Pressing firmly keeps the watercolor paint thick so it cannot flow",
        "A firm wax layer coats paper fibers so watery paint beads off cleanly",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each wax-resist studio action to what happens on the paper.",
      pairs: [
        ["Pressing firmly with wax crayon or oil pastel", "Coats paper with water-repelling wax"],
        ["Brushing a watery watercolor wash over the drawing", "Colors the bare paper while beading off the wax marks"],
        ["Comparing your washed painting with a dry crayon control strip", "Shows how the wash revealed and framed the wax lines"],
        ["Swirling the brush gently on paint and drying paintings flat", "Protects soft bristles and stops wet washes from dripping"],
      ],
    },
    check: {
      prompt:
        "A student tries wax resist with a regular washable marker instead of a wax crayon and notices the marker lines bleed and blur into the watercolor wash. Why did the marker NOT resist the wash?",
      choices: [
        "Washable marker ink mixes with water instead of repelling it like wax",
        "Soft watercolor brushes always smear every single art supply underneath",
        "Watery paint only works with black ink markers on thin copy paper",
      ],
      correct: 0,
    },
    reteach:
      "Think of wax crayon like a tiny yellow raincoat drawn right onto your paper! Wherever the waxy raincoat sits, watery watercolor droplets roll right off—just like raindrops beading off a real raincoat! Test it beside a dry control strip: press firmly with yellow or white crayon to draw stars, swirl your gentle wet brush in purple watercolor, and sweep calmly across the page. Watch those wax stars stay dry and glowing right through the purple sky! Point or tap your AAC card where the wash beads up around the wax, and lay your finished sheet flat to dry.",
    transfer: {
      setting: "making a secret-message card for a friend",
      prompt:
        "At home you want to create a surprise birthday card where a hidden drawing of balloons magically appears only after your friend brushes watery blue paint across the white front. Which drawing tool should you use for the hidden balloons?",
      choices: [
        "A pale gray graphite school pencil pressed gently on thin notebook paper",
        "A white wax crayon pressed firmly onto heavy watercolor paper",
        "A wet watercolor brush dipped only in clean plain tap water",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Look at a student's dry crayon test strip beside their finished watercolor-washed night sky: on the washed sheet, dark indigo paint fills the paper evenly while bright yellow oil-pastel stars stay crisp with tiny paint beads along their edges, and the student points directly to the beading wax border. What does this evidence show?",
      choices: [
        "The student painted bright yellow tempera on top after the indigo dried",
        "The oil-pastel wax resisted the wash, leaving crisp stars visible",
        "The watery indigo wash dissolved and erased every yellow pastel stroke",
      ],
      correct: 1,
      rubric: {
        what: "creating wax crayon or oil-pastel marks that resist a watercolor wash and identifying where the resist occurs",
        notYet:
          "Applies watercolor without wax marks or uses water-soluble markers that blur away instead of resisting the wash.",
        partly:
          "Makes light wax marks that partly resist the wash, or completes the wash without indicating where the paint beads off the wax.",
        yes:
          "Creates firm wax or oil-pastel marks, applies a smooth watercolor wash, and indicates where the wash beads up and leaves the wax drawing visible (using a dry control strip as needed) via pointing, speech, or AAC.",
      },
    },
  },

  "aivo.art.2.weave-paper-strips": {
    materials:
      "pre-slotted paper weaving loom (warp), contrasting colored paper strips (weft), over-under sequence cue card, and tape for securing edges",
    teach:
      "Paper weaving locks flat strips of paper together into a cozy checkerboard mat—almost like woven cloth! Your slotted base sheet holds the standing strips, and you slide loose colored strips across them in an alternating rhythm: OVER, UNDER, OVER, UNDER. Here is the most important weaving secret: every new row MUST start the opposite way from the row before it! If Row 1 starts OVER the first strip, Row 2 starts UNDER the first strip, so the strips hug tight and form neat alternating checkerboard squares.",
    guided: {
      prompt:
        "Row 1 of your blue-and-yellow paper mat weaves across in this order: OVER, UNDER, OVER, UNDER. How should you start Row 2 right beside it so the strips lock into a checkerboard?",
      choices: [
        "Start Row 2 OVER again so both rows match the exact same squares",
        "Start Row 2 UNDER, then weave OVER, UNDER, OVER to offset it",
        "Lay Row 2 flat across the top of every strip without going under",
      ],
      correct: 1,
      hint: "Switch the starting step on every new row—if the previous row began over, the new row begins under!",
    },
    practice: {
      prompt:
        "Look at a three-row paper weave: Row 1 starts OVER-under-over-under, Row 2 starts UNDER-over-under-over, and Row 3 starts ___. Which sequence completes Row 3 accurately?",
      choices: [
        "OVER, under, over, under—offsetting Row 2",
        "UNDER, over, under, over—repeating Row 2 right beside it",
        "OVER, over, over, over straight across the whole loom",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each paper-weaving detail to what it does on your checkerboard mat.",
      pairs: [
        ["Slotted base paper (warp)", "Holds the upright strips steady while you weave"],
        ["Loose colored paper strips (weft)", "Slide across over and under to build rows"],
        ["Offsetting Row 2 to start the opposite way from Row 1", "Locks the strips tightly into checkerboard squares"],
        ["Gently pushing each finished row snugly against the previous row", "Keeps gaps small and squares crisp"],
      ],
    },
    check: {
      prompt:
        "While checking your woven placemat, you notice that Row 2 and Row 3 both went OVER the exact same upright strips, creating long double stripes instead of crisp checkerboard squares and letting Row 3 slip loose. How do you fix Row 3?",
      choices: [
        "Glue all three loose strips flat onto the top without tucking any under",
        "Trim off the slotted base strips along the top border with safety scissors",
        "Slide Row 3 out and re-weave it starting UNDER so it offsets Row 2",
      ],
      correct: 2,
    },
    reteach:
      "Say our cozy weaving chant slowly as your strip glides across: Over the hill, under the bridge, over the hill, under the bridge! When Row 1 finishes, push it gently snug against the top edge, then tap the first upright strip to check where Row 1 started. Do you see your colored strip hiding ON TOP of that first edge? Then Row 2 sneaks UNDERNEATH that first edge! Directing a partner with Over and Under AAC symbols or using a tactile paper guide lets every artist lock three or more crisp checkerboard rows together.",
    transfer: {
      setting: "weaving a colorful paper basket strip for a spring display",
      prompt:
        "You are weaving bright coral paper strips through a teal slotted paper frame to decorate the front of a classroom display pocket. Which check proves your first four rows are locked into a real checkerboard weave?",
      choices: [
        "All four coral paper strips rest completely on top of the teal paper frame",
        "Every row starts over the very first teal strip to form long vertical bars",
        "Each row alternates over and under with neighboring rows starting opposite",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Examine a finished four-row green-and-gold paper weave: Row 1 starts over, Row 2 starts under, Row 3 starts over, Row 4 starts under, and every row alternates cleanly across all columns with snug edges. Which statement describes this work accurately?",
      choices: [
        "Four rows interlock with alternating over-under crossings and offset starts",
        "The weaving needs redoing because Row 1 and Row 3 began the same way",
        "The paper strips will fall apart because neighboring rows started opposite",
      ],
      correct: 0,
      rubric: {
        what: "weaving at least three rows of paper strips with alternating over-under crossings and offset neighboring starts",
        notYet:
          "Lays paper strips completely over or under the slotted base without alternating crossings.",
        partly:
          "Alternates over and under within individual rows, but starts neighboring rows identically so strips do not form an offset checkerboard.",
        yes:
          "Completes at least three rows of paper weaving with consistent alternating over-under crossings and offset starting positions on neighboring rows, directly or by directing placement via AAC.",
      },
    },
  },
};
