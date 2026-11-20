/**
 * Wave 1 bespoke lesson source — STEM & Engineering (Grades 1 & 2, 12 skills).
 *
 * Tutor: Forge · Graph: `k12w2-engineering-k-8`
 * Hands-on K–2 engineering design lessons covering simple machines and structures:
 * defining problems, building & testing fair prototypes, comparing shapes and
 * materials with observable evidence, and iterating designs safely.
 */

export const lessons = {
  // ─────────────────────────────── GRADE 1 ───────────────────────────────

  "aivo.engineering.1.lever-lift-books": {
    materials: "sturdy wooden rulers, a thick pencil pivot, masking tape, and two small storybooks",
    teach:
      "Engineers use a simple machine called a lever when they want to lift a load smoothly without wedging fingers underneath. Rest a sturdy wooden ruler across a thick pencil taped flat to the desk so the pencil acts as the turning pivot. Place a small storybook near the left tip of the ruler, keep hands clear underneath, and press gently downward on the empty right tip. Watching the ruler tilt like a seesaw shows how pushing down on one side lifts the book up on the other.",
    guided: {
      prompt:
        "You set a short board across a taped pencil pivot and rest a small storybook near the left tip. Where should you push down to lift the book upward?",
      choices: [
        "On the empty right end",
        "Directly on top of the storybook",
        "Straight down over the middle pencil",
      ],
      correct: 0,
      hint: "Picture a playground seesaw: raising one side happens when you press down on the open opposite end.",
    },
    practice: {
      prompt:
        "A partner balances a wooden ruler across a taped pencil with a light paperback resting on the right tip. What happens when they press gently downward on the open left tip?",
      choices: [
        "Both ends stay pressed flat against the desk",
        "The paperback end rises above the desk",
        "The taped pencil slides under the paperback",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each part of your classroom ruler lever to the job it performs while lifting a book.",
      pairs: [
        ["Wooden ruler board", "Tilts like a seesaw"],
        ["Taped pencil underneath", "Acts as the turning pivot"],
        ["Small storybook", "The load being lifted"],
        ["Downward hand press", "Provides the lifting push"],
      ],
    },
    check: {
      prompt:
        "During a prototype test, a builder presses straight down right over the taped center pivot and notices the storybook never lifts. Why did the book remain resting on the table?",
      choices: [
        "The wooden ruler needs a bright sticker on top",
        "The storybook cover was facing toward the desk",
        "Pressing over the pivot cannot tilt the board",
      ],
      correct: 2,
    },
    reteach:
      "Let's feel the seesaw action with a smaller model on your desk. Tape a thick crayon down as the turning pivot, balance a wide craft stick across it, and rest a small eraser on one tip. Pressing the eraser itself only squishes it down against the table. Now keep your fingers clear of the eraser side and press the open far tip down—the eraser hops right up because a lever turns a downward push into an upward lift across its pivot.",
    transfer: {
      setting: "On the playground seesaw",
      prompt:
        "Two classmates are trying out a seesaw during recess, and the friend on the west seat is resting close to the ground. What can the classmate on the east seat do to lift the west seat into the air?",
      choices: [
        "Sit down firmly on the east seat",
        "Stand right over the metal bar in the center",
        "Lift upward underneath the east seat",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You want to lift a small paperback slightly off a shelf so you can slip a paper bookmark beneath it. You tape a dowel down as a pivot and place the paperback on one end of a short board. Which action finishes the lift safely?",
      choices: [
        "Press down on the book spine to steady it",
        "Press down on the free end with fingers clear",
        "Pull the dowel out so the board lies flat",
      ],
      correct: 1,
      rubric: {
        what: "Setting up a simple lever and selecting the downward push spot opposite the load",
        notYet:
          "Presses on top of the book or directly over the center pivot without showing how the opposite end lifts.",
        partly:
          "Points to the open end opposite the book after a verbal cue or modeled seesaw demonstration.",
        yes:
          "Places or directs the load on one side of the pivot and independently chooses the opposite open end to press down and raise the book safely.",
      },
    },
  },

  "aivo.engineering.1.ramp-beats-lifting": {
    materials: "smooth ramp boards, a low wooden shelf block, a heavy picture book, and a spring scale",
    teach:
      "Sometimes engineers need to raise a heavy load onto a chair or low shelf, and lifting it straight up takes a strong tug all at once. A ramp is a flat, slanted board that creates a sloping path from the floor up to that exact same height. When we hook a spring scale to a heavy book and lift straight up, the scale stretches far because our arms carry the entire weight at once. Sliding that same book steadily up a smooth ramp takes a longer path and gives a noticeably gentler pull on the scale.",
    guided: {
      prompt:
        "You want to move a heavy picture book from the classroom rug up onto a low chair using the gentlest steady pull. Which path should you choose for your book?",
      choices: [
        "Lift the book straight upward through the open air",
        "Push the book flat against the bottom chair leg",
        "Slide the book steadily up the slanted board",
      ],
      correct: 2,
      hint: "Notice how the slanted board holds up part of the book's weight along the climb.",
    },
    practice: {
      prompt:
        "Your group tests raising the same hardcover book onto a low shelf two ways: straight up by hand and smoothly along a ramp board. What does the demonstration scale show during the ramp trial?",
      choices: [
        "A smaller pull reading on the scale",
        "A much larger pull reading on the scale",
        "No reading at all while the book climbs",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each classroom moving route by whether it uses a sloping ramp or a straight vertical lift.",
      pairs: [
        ["Sliding a bin up a slanted board", "Sloping ramp"],
        ["Hoisting a bin straight up to a shelf", "Straight lift"],
        ["Wheeling a cart up a sidewalk incline", "Sloping ramp"],
        ["Carrying a crate up a straight step ladder", "Straight lift"],
      ],
    },
    check: {
      prompt:
        "Two engineering partners want to run a fair test comparing a ramp against lifting straight up. Which parts must stay identical in both trials?",
      choices: [
        "Only the color of the tape placed on the floor",
        "The exact same book and the exact same shelf height",
        "Two different books of very different weights",
      ],
      correct: 1,
    },
    reteach:
      "Picture climbing up onto a raised wooden porch. Stepping straight onto a tall porch edge in one giant step makes your legs work very hard in a single push. Walking along a gentle sloping ramp carries you up to that exact same porch with calm, comfortable steps. A ramp trades a little extra travel distance for an easier climb, so the steady pull on our demonstration scale is smaller on the slope than on a straight lift.",
    transfer: {
      setting: "Loading a school library cart",
      prompt:
        "A school helper needs to move a heavy crate of reading books from the hallway up a single tall wooden step into the book corner. Which tool lets them raise the crate with a gentler steady push?",
      choices: [
        "A thin rubber doormat laid flat beside the doorway",
        "A narrow wooden stool placed next to the hallway wall",
        "A sturdy slanted board bridging the floor to the step",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "With adult support, you moved one small book onto the same low shelf two ways using a demonstration scale: lifting straight up read 8 units, and sliding up the ramp read 4 units. What does this evidence tell you?",
      choices: [
        "The sloping route needed a gentler steady pull to reach the shelf",
        "Lifting straight upward required half the pull of the slanted board",
        "The book grew lighter whenever it touched a wooden surface",
      ],
      correct: 0,
      rubric: {
        what: "Comparing a sloping ramp and a straight lift to identify which route takes a gentler steady pull",
        notYet:
          "Selects the straight lift or chooses randomly without comparing the pull readings from the two routes.",
        partly:
          "Identifies the ramp route as gentler once prompted to compare the two scale marks side by side.",
        yes:
          "Moves or observes the same book to the same shelf height both ways and independently selects the ramp as taking the smaller steady pull.",
      },
    },
  },

  "aivo.engineering.1.roll-on-rollers": {
    materials: "round wooden dowels, unsharpened round pencils, a weighted supply box, and floor tape marks",
    teach:
      "Pushing a heavy box flat across a floor can feel sticky and stubborn because the entire flat bottom scrapes against the surface. Engineers reduce that scraping rub by placing round rollers underneath the load. When we line up round wooden dowels or smooth pencils under a box of blocks, the rollers spin smoothly as we push forward. Instead of dragging flat cardboard along the floor, the box glides from one tape mark to the next with a noticeably gentler push.",
    guided: {
      prompt:
        "You need to slide a box of wooden blocks from the blue tape line to the yellow tape line with the lightest push. Where should you place the round pencils?",
      choices: [
        "Taped upright along the outside corners of the box",
        "Lined up side by side underneath the bottom of the box",
        "Stacked neatly across the top lid of the box",
      ],
      correct: 1,
      hint: "The round rollers must sit between the floor and the box bottom so they can turn as you push.",
    },
    practice: {
      prompt:
        "A student pushes a weighted carton from mark A to mark B twice on the same tabletop: once flat on the bare wood and once resting on four round wooden dowels. Which result matches the dowel trial?",
      choices: [
        "The carton scrapes hard and needs a two-handed shove",
        "The carton locks in place and stops moving forward",
        "The carton glides smoothly with a light fingertip push",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each classroom moving method by whether it uses rolling supports or flat surface dragging.",
      pairs: [
        ["Box gliding over round wooden dowels", "Rolling supports"],
        ["Carton scraping flat along the hallway rug", "Flat dragging"],
        ["Supply tub rolling on four round casters", "Rolling supports"],
        ["Basket sliding bottom-down across linoleum", "Flat dragging"],
      ],
    },
    check: {
      prompt:
        "During testing, a builder slips square wooden sticks under the box instead of round dowels and notices the box barely glides. Why did the round dowels work better?",
      choices: [
        "Round rollers spin while square corners catch",
        "Square sticks are always shorter than wooden dowels",
        "Wooden sticks cannot touch a cardboard carton",
      ],
      correct: 0,
    },
    reteach:
      "Let's test rolling right under your own hand on the tabletop. Press your flat palm gently on the desk and try pushing it forward—you can feel your skin drag and rub across the surface. Now place two smooth round markers beneath your palm and glide forward again. Your hand rolls along with almost no effort at all! Putting round dowels under a heavy box works the exact same way, turning hard scraping drag into a smooth, gentle roll.",
    transfer: {
      setting: "Moving clay to the art table",
      prompt:
        "Your class needs to shift a heavy tub of modeling clay across the tile floor to the art corner without straining anyone's arms. Which base underneath the tub uses the roller principle?",
      choices: [
        "A damp paper towel spread underneath the tub",
        "A sturdy flat board mounted on smooth turning wheels",
        "Four flat square foam sponges taped under the corners",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You moved a light box between two floor marks with wooden dowels and without them on the same surface. Your observation chart shows a gentle-push card for the dowel run and a hard-push card for the bare-floor run. What conclusion fits your test?",
      choices: [
        "Removing the dowels made the box glide better",
        "Both runs needed the same pushing effort",
        "Round rollers lower the push needed",
      ],
      correct: 2,
      rubric: {
        what: "Comparing box movement with and without rolling supports and matching lower effort to the roller trial",
        notYet:
          "Pushes the box only on the bare floor or matches the bare-floor drag as the easier move.",
        partly:
          "Tests the box with dowels beneath it after a reminder and points to the easier trial when shown both effort cards.",
        yes:
          "Tests the same box on the same surface with and without round rollers and independently matches the lower-effort card to the roller trial.",
      },
    },
  },

  "aivo.engineering.1.fold-standing-paper": {
    materials: "stiff cardstock sheets, small counting bears, and dotted crease guides",
    teach:
      "If you try balancing a flat sheet of cardstock on its thin edge, it flops right over the moment you let go because it has no sturdy base. Engineers change how a material behaves by changing its shape with folds! When we press crisp creases into cardstock to make folded feet, a triangle tent, or a flat-topped stand with two upright walls, the folded flaps press against the table and hold the walls steady. Now ordinary paper can stand all by itself and hold a small toy above the table.",
    guided: {
      prompt:
        "A stiff index card keeps flopping flat whenever you take your fingers away on the desk. What simple change helps the card stand upright by itself?",
      choices: [
        "Draw bright stripes on the flat card",
        "Fold crisp feet along the card edges",
        "Lay a second flat sheet under the edge",
      ],
      correct: 1,
      hint: "Bending sharp creases turns a skinny flat edge into a wider foot that grips the desk.",
    },
    practice: {
      prompt:
        "You fold a strip of cardstock into a table shape with two upright legs and a flat top, then set a small plastic bear on top without holding it. What feature keeps the stand upright?",
      choices: [
        "The crisp folded corners supporting the standing legs",
        "The bright color painted on the counting bear",
        "The blank uncreased space along the middle strip",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each cardstock prototype by whether it stands upright on its own or flops flat onto the table.",
      pairs: [
        ["Card creased into a wide tent stand", "Stands upright"],
        ["Unfolded sheet set on one thin edge", "Flops flat"],
        ["Card folded into a three-sided pillar", "Stands upright"],
        ["Flat strip leaned loosely with no crease", "Flops flat"],
      ],
    },
    check: {
      prompt:
        "A builder folds only one end of a stiff card down to make a foot. When a small toy frog sits on top, the unfolded end sinks right down to the table. How should the builder improve the prototype?",
      choices: [
        "Place a heavier wooden block on the sinking side",
        "Flatten out the first crease so the entire card lies flat",
        "Fold a matching foot on the second side",
      ],
      correct: 2,
    },
    reteach:
      "Take a fresh piece of stiff card and try setting it upright on its thin bottom edge—as soon as you lift your fingers, down it falls! Now fold the card neatly in half like a birthday card, open it slightly like an A-frame tent, and let go. Look how calmly it stands on its own! If you fold two sides down like little table legs, you even get a flat top seat where a tiny toy can rest high above the table without any hand holding it.",
    transfer: {
      setting: "Making classroom desk signs",
      prompt:
        "You want to make a paper name card that sits upright on your desk for family visiting night so everyone can read it without anyone holding it up. Which paper design will stay standing?",
      choices: [
        "Set the flat sheet upright on one edge",
        "Fold the card into a crisp triangle tent",
        "Crumple the card into a round paper ball",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Your folded cardstock stand holds a small counting duck above the table all by itself after you let go. Which part of your prototype should you point to when explaining how it stays upright?",
      choices: [
        "The crisp folded creases holding the walls up",
        "The smooth empty tabletop beside the paper stand",
        "An unfolded flat sheet stacked safely inside your desk",
      ],
      correct: 0,
      rubric: {
        what: "Folding cardstock into a self-standing shape that holds a small toy above the table",
        notYet:
          "Leaves the sheet flat or continues holding the paper upright by hand without forming a load-bearing fold.",
        partly:
          "Creates one crease with teacher modeling and adjusts a second fold after a prompt so the toy stays lifted.",
        yes:
          "Independently folds or directs crisp creases so the paper supports a small counting toy unsupported and points to a stabilizing fold.",
      },
    },
  },

  "aivo.engineering.1.pass-shake-test": {
    materials: "interlocking wooden blocks, paper cups, a hand-height marker card, and a wobble tray",
    teach:
      "Engineers do not just build tall towers—they also test whether their buildings stay standing when the ground shakes! Our engineering challenge has two clear goals: stack pieces taller than a hand-height marker, and keep the tower upright during a gentle wobble on a tray. A narrow single-block bottom tips easily the moment the tray shifts. Building a wide, level foundation on the tray and centering lighter pieces neatly upward helps your tall tower stay standing through the wobble.",
    guided: {
      prompt:
        "You are starting a block tower that must stand taller than a hand-height card and survive a gentle tray shake. How should you build the bottom layer first?",
      choices: [
        "Balance the whole stack on one skinny block standing upright",
        "Save the largest widest blocks strictly for the top tip",
        "Arrange several sturdy blocks close together into a wide flat base",
      ],
      correct: 2,
      hint: "Think about how stepping your feet wide apart helps you keep your balance on a moving bus.",
    },
    practice: {
      prompt:
        "Your first block tower reaches above the hand-height marker, but it tips over during the gentle wobble because the bottom is only one narrow piece wide. What is the best next design step?",
      choices: [
        "Make the tower shorter than the hand-height marker instead",
        "Rebuild with a wider flat bottom layer and run the wobble test again",
        "Skip the wobble test so the blocks will not tumble",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each tower building habit by whether it helps a tower survive a gentle wobble or causes it to tip quickly.",
      pairs: [
        ["Wide flat base of sturdy blocks", "Helps survive a wobble"],
        ["Single skinny block holding a heavy top", "Causes a quick tip"],
        ["Heavier steady pieces near the tray bottom", "Helps survive a wobble"],
        ["Leaning overhang sticking far out on one side", "Causes a quick tip"],
      ],
    },
    check: {
      prompt:
        "Two groups test their tall towers on wobble trays. Group A gives the tray a gentle fixed slide, while Group B slams their tray hard into the wall. Why is that not a fair comparison?",
      choices: [
        "Both towers need the same gentle tray wobble",
        "Tall towers only work with paper cups",
        "Wobble tests only work on short towers",
      ],
      correct: 0,
    },
    reteach:
      "Try resting a plastic cup upright on its wide flat rim on a tray, and set a narrow rectangular block beside it standing on its skinniest edge. Give the tray one gentle side-to-side jiggle. The skinny edge tumbles right over, while the wide rim stays planted! That wide bottom layer is called a foundation. Whenever a prototype falls during a shake test, engineers celebrate the clue, widen the foundation, center the upper layers, and test again.",
    transfer: {
      setting: "Stacking bins inside a bookmobile",
      prompt:
        "A library helper is stacking story bins taller than a hand span inside a bookmobile van that drives along bumpy neighborhood streets. Which stacking plan stays steadiest during bumps?",
      choices: [
        "Set the widest bin on one tiny box",
        "Lean the tall stack against a curtain",
        "Put the widest, heaviest bins flat on the bottom",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Your tower rises above the hand-height marker card, and after a fixed gentle wobble on the tray, every block remains standing upright. Which result card and explanation match your test?",
      choices: [
        "Tipped-over card, because the tower reached past the hand marker",
        "Stayed-upright card, because the wide base held steady",
        "No-test card, because none of the top blocks fell off",
      ],
      correct: 1,
      rubric: {
        what: "Building a tower taller than a hand marker that stays upright during a fixed gentle wobble test",
        notYet:
          "Stacks pieces into a narrow leaning column or does not yet build above the marker and check the wobble result.",
        partly:
          "Reaches above the hand marker and widens the base to pass the wobble test after one modeled adjustment.",
        yes:
          "Independently builds a stable tower above the hand-height marker, runs the fixed gentle wobble, and accurately shows whether it stayed upright.",
      },
    },
  },

  "aivo.engineering.1.triangle-vs-square": {
    materials: "equal-length craft sticks, soft clay corner joints, masking tape, and shape outline cards",
    teach:
      "Look closely at bridges, roof frames, and swingset legs—you will spot triangles tucked everywhere! Let's discover why by fastening equal-length craft sticks into one triangle and one square using bendable clay or tape corners. When you push gently sideways on the corner of the open square, the bendable joints swing and the square squishes into a slanted diamond shape. When you give that exact same gentle push to the triangle, its three sides brace against one another so its corners stay locked in place.",
    guided: {
      prompt:
        "You built a craft-stick triangle and a craft-stick square with soft bendable corner joints. When you press gently on a top corner of each frame, which frame holds its original shape?",
      choices: [
        "The three-sided triangle frame",
        "The four-sided open square frame",
        "Neither frame can keep its corners steady",
      ],
      correct: 0,
      hint: "Watch closely to see which shape slants sideways like a diamond and which stays stiff.",
    },
    practice: {
      prompt:
        "A partner pushes gently against the upper corner of a four-stick square joined with flexible clay corners. What change appears in the square's outline?",
      choices: [
        "The craft sticks stretch into curved arches",
        "The four corners lock tightly at straight right angles",
        "The whole frame leans sideways into a slanted diamond",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each stick frame design by whether its corners lock firmly or wiggle sideways when pushed.",
      pairs: [
        ["Three equal sticks joined in a triangle", "Corners lock firmly"],
        ["Four sticks joined in an open square", "Corners wiggle sideways"],
        ["Square frame braced with a diagonal stick", "Corners lock firmly"],
        ["Tall open rectangle with bendable corners", "Corners wiggle sideways"],
      ],
    },
    check: {
      prompt:
        "A builder sees their four-stick square window frame slanting sideways whenever touched. How can adding just one extra craft stick stop the square from wiggling?",
      choices: [
        "Lay the extra stick beside the frame",
        "Fasten one diagonal stick across the corners",
        "Swap every corner for softer clay",
      ],
      correct: 1,
    },
    reteach:
      "Let's check the locking secret of a triangle right with three sticks on your desk. Once three equal sticks connect end to end, there is only one shape they can ever form, so pushing a corner cannot swing the sides out of place without breaking a stick! Four sticks in an open square have room to hinge like a folding gate, squishing into a tilted diamond. Adding a diagonal bar turns a wiggly square into two sturdy triangles.",
    transfer: {
      setting: "Bracing a wooden garden gate",
      prompt:
        "A square wooden backyard gate keeps sagging sideways into a slant whenever children swing it open. What wooden brace can a carpenter fasten onto the frame to keep its corners square?",
      choices: [
        "One diagonal board across opposite corners",
        "Two metal hooks dangling from the latch",
        "A fresh coat of shiny green wood paint",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You pushed equally on a craft-stick triangle and a craft-stick square built with bendable corners. Looking at a picture card with a slanted diamond outline and a card with a steady triangle outline, which match describes your test?",
      choices: [
        "The slanted diamond outline came from pushing the triangle frame",
        "Both frames squished into slanted diamond shapes",
        "The slanted outline matches the square frame",
      ],
      correct: 2,
      rubric: {
        what: "Pushing equal-stick triangle and square frames and matching the changed outline to the square",
        notYet:
          "Pushes only one shape or matches the slanted outline to the triangle without noticing corner shift.",
        partly:
          "Notices the square slanting during the push and selects the matching outline card with one prompt.",
        yes:
          "Applies equal gentle pushes to both frames and independently matches the slanted outline to the square while identifying the triangle as holding its shape.",
      },
    },
  },

  // ─────────────────────────────── GRADE 2 ───────────────────────────────

  "aivo.engineering.2.compare-ramp-steepness": {
    materials: "short and long smooth ramp boards, stacked books, a toy wagon, and a marked rubber band",
    teach:
      "Grade 2 engineers measure how changing one design feature—like ramp steepness—changes the pulling force needed. Build two same-surface ramps leading up to the exact same stack of books: one short, steep ramp and one longer, gentle shallow ramp. Hook a marked rubber band onto the same toy wagon and pull it smoothly up each hill. The rubber band acts as a visual force meter: the steeper slope stretches the band farther because climbing sharply upward takes a harder pull.",
    guided: {
      prompt:
        "You pull the same toy wagon steadily up a steep ramp and then up a shallow ramp reaching the exact same book-stack height. On which slope does the marked rubber band stretch farther?",
      choices: [
        "On the steep ramp",
        "On the long shallow ramp",
        "It stays slack with zero stretch on both ramps",
      ],
      correct: 0,
      hint: "Compare how hard your legs work climbing a steep hill versus strolling up a gentle winding trail.",
    },
    practice: {
      prompt:
        "During a fair ramp test to the same shelf height, the marked rubber band reaches line 3 on the shallow slope and stretches all the way to line 6 on the steep slope. What does line 6 show?",
      choices: [
        "The shallow slope took twice the force",
        "The steeper climb took a harder pull",
        "The toy wagon grew lighter on the hill",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each ramp feature or measurement to whether it describes the steep slope or the gentle shallow slope.",
      pairs: [
        ["Longer board reaching the same height", "Gentle shallow slope"],
        ["Greater stretch on the marked rubber band", "Steep slope"],
        ["Shorter sharp climb to the top shelf", "Steep slope"],
        ["Smaller stretch on the force marker", "Gentle shallow slope"],
      ],
    },
    check: {
      prompt:
        "A student pulls a heavy metal truck up a smooth steep board, then pulls a tiny foam block up a fuzzy shallow board. Why does this experiment not give a fair comparison of ramp steepness?",
      choices: [
        "Marked rubber bands only stretch on fuzzy surfaces",
        "Steep ramp boards must always be longer than shallow boards",
        "Changing the toy and surface ruins a fair test",
      ],
      correct: 2,
    },
    reteach:
      "Think about pushing a stroller or riding a scooter up two different hills that both reach the same playground. The short, steep driveway makes your legs push hard right away, while the long, gentle walkway spreads that same climb over a longer distance so each push feels lighter. Our marked rubber band makes that hidden force easy to see: a short stretch shows a gentler pull on the shallow ramp, and a long stretch shows a stronger pull on the steep ramp.",
    transfer: {
      setting: "Designing a park access trail",
      prompt:
        "Park designers want to build a path up a low grassy ridge so wheelchairs, strollers, and bicycles can climb smoothly with the least effort. Which ramp design best solves their problem?",
      choices: [
        "A longer winding path with a gentle gradual slope",
        "A very short straight path shooting sharply up the ridge",
        "A flat vertical stone ledge without any sloped entry",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You pulled one toy cart up two same-surface slopes to the same height using a marked rubber band. Trial A stretched 4 centimeters and Trial B stretched 7 centimeters. Which conclusion matches your measurements?",
      choices: [
        "Trial B was the shallow slope because its rubber band stretched farther",
        "Trial B was the steeper slope because climbing it needed a stronger pull",
        "Both trials had identical slopes because the cart reached the same height",
      ],
      correct: 1,
      rubric: {
        what: "Testing steep and shallow slopes to the same height with a marked rubber band and comparing pull stretch",
        notYet:
          "Matches the longer rubber-band stretch to an easier pull or varies toy weight and height across trials.",
        partly:
          "Pulls the same toy up both ramps with support and selects the steeper trial once stretch marks are lined up side by side.",
        yes:
          "Runs a fair same-surface, same-height test on both slopes and independently selects the steep trial as producing the farther rubber-band stretch.",
      },
    },
  },

  "aivo.engineering.2.find-best-pivot": {
    materials: "sturdy wooden rulers, a triangular pencil pivot, spot stickers, a book load, and a spring scale",
    teach:
      "You already know that a lever turns a downward push into an upward lift. Now let's improve our lever design by testing where the pivot belongs! Keep a book resting at the left end of a ruler and keep your pushing scale fixed at the right tip while sliding a pencil pivot to different marked spots underneath. Moving the pivot closer to the heavy book gives your pushing hand a longer arm of the ruler, and the scale shows your hand needs the least downward push right there.",
    guided: {
      prompt:
        "Your heavy book stays at the left end of the ruler and your pushing hand stays at the right end. Where should you slide the pencil pivot underneath so lifting the book takes the least push?",
      choices: [
        "Close beside your pushing hand on the right",
        "Out past the end beyond your pushing hand",
        "Close beside the heavy book on the left",
      ],
      correct: 2,
      hint: "Give your pushing hand the longest share of the ruler for maximum lifting leverage.",
    },
    practice: {
      prompt:
        "With the book and scale kept in fixed spots, your group tests three pivot marks: Mark A near the book reads 2 units, Mark B in the center reads 5 units, and Mark C near the scale reads 9 units. Which mark gave the easiest lift?",
      choices: [
        "Mark A near the book load",
        "Mark C near the pushing scale",
        "Mark B in the center of the ruler",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each pivot position under a ruler lever to how much pushing force the hand needs.",
      pairs: [
        ["Pivot slid close to the book load", "Smallest easiest push"],
        ["Pivot set straight in the center", "Medium steady push"],
        ["Pivot slid close to the pushing hand", "Largest hardest push"],
        ["Longer handle side for the hand", "Smallest easiest push"],
      ],
    },
    check: {
      prompt:
        "Before comparing three marked pivot spots on a ruler lever, what must a careful engineer keep fixed in the exact same positions during every trial?",
      choices: [
        "Move the book to a new spot each try",
        "Keep the book and hand spots fixed",
        "Swap in a lighter book mid-test",
      ],
      correct: 1,
    },
    reteach:
      "Imagine prying up a snug paint-can lid with a sturdy wooden spoon. When the spoon's resting edge sits right next to the lid, you get a long handle to press down on, and the lid pops loose with a calm, light push! If you grip near the tip with the resting point close to your fingers instead, the short handle makes your arm push much harder. Sliding a lever's pivot closer to the load gives your hand a longer arm and cuts down the force needed.",
    transfer: {
      setting: "Lifting a garden stepping stone",
      prompt:
        "A gardener wants to nudge up the edge of a heavy garden stone using a sturdy pry bar resting over a small pivot rock. Where should the gardener tuck the small pivot rock for the lightest push?",
      choices: [
        "Far back right underneath the gardener's hands",
        "Balanced loosely on top of the flat stone slab",
        "Tucked close beneath the bar right beside the stone's edge",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Keeping a dictionary and a push-scale fixed at opposite ruler ends, you recorded three pivot spots: Spot 1 near the dictionary read 3 units, Spot 2 at center read 6 units, and Spot 3 near the scale read 10 units. What design rule do these readings prove?",
      choices: [
        "Moving the pivot closer to the load reduces the pushing force needed",
        "Moving the pivot closer to the pushing hand gives the smallest reading",
        "Pivot position has no effect on how hard a lever must be pushed",
      ],
      correct: 0,
      rubric: {
        what: "Sliding a lever pivot across marked spots and selecting the load-side position with the smallest push reading",
        notYet:
          "Shifts the book or hand unpredictably or selects the pivot nearest the hand as requiring the least push.",
        partly:
          "Tests the marked pivot spots with a cue and points to the load-side mark when comparing the recorded scale readings.",
        yes:
          "Keeps book and hand positions fixed across all marked pivot spots and independently selects the position nearest the load with the smallest scale reading.",
      },
    },
  },

  "aivo.engineering.2.raise-with-pulley": {
    materials: "secured classroom spool pulley, braided cord, a light supply basket, height tape, and AAC cue cards",
    teach:
      "Raising a basket up to a high shelf or treehouse is much easier when you can stay safely on the ground instead of reaching overhead. A fixed pulley is a grooved spool mounted firmly above with a smooth cord looped across the top. One end ties to a light basket, and the free end hangs down on the safe side. When you pull gently downward on the free line—or direct a helper with a picture card or AAC while keeping fingers clear of the spool—the basket climbs smoothly up to the marked height.",
    guided: {
      prompt:
        "A light basket hangs from one side of a cord looped over a secured classroom spool pulley. Standing on the safe side with fingers clear of the spool, how do you or your helper make the basket rise?",
      choices: [
        "Push the free cord straight up",
        "Pull the free cord smoothly downward",
        "Spin the mounted spool with fingertips",
      ],
      correct: 1,
      hint: "A fixed pulley changes pull direction: pulling downward on the free end raises the basket on the other end.",
    },
    practice: {
      prompt:
        "A learner uses an AAC board to direct a partner operating the classroom pulley to lift a basket of pencils to the green height stripe. Which safety habit keeps both partners safe during the lift?",
      choices: [
        "Rest one finger lightly against the turning spool groove",
        "Stand directly underneath the climbing basket to watch closely",
        "Stay on the safe side with hands clear of the spool",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each classroom pulley action into safe helpful pulley operation or unsafe habit to avoid.",
      pairs: [
        ["Pulling the free cord steadily downward", "Safe pulley operation"],
        ["Putting fingers beside the spinning spool", "Unsafe habit to avoid"],
        ["Using an AAC card to cue a helper when to stop", "Safe pulley operation"],
        ["Standing right beneath the suspended basket", "Unsafe habit to avoid"],
      ],
    },
    check: {
      prompt:
        "Once your light basket reaches the red target tape on the wall, you want it to stay paused at that height for a moment without dropping. What should the person holding the free cord do?",
      choices: [
        "Hold the free cord steady without letting go",
        "Release the free cord completely onto the carpet",
        "Pull the mounted pulley hook away from the wall",
      ],
      correct: 0,
    },
    reteach:
      "Picture a school flagpole on a breezy morning. Nobody climbs up to the top of the tall pole to lift the flag! Instead, a smooth rope loops over a small pulley wheel mounted at the top. Standing safely on the ground, a helper pulls downward on the free rope, and the wheel turns that downward pull into an upward lift. Whether you pull the free cord yourself or guide a partner using speech, a gesture, a picture card, or AAC, keep hands well clear of the spool and watch the basket reach the height line.",
    transfer: {
      setting: "Lifting supplies to a playhouse",
      prompt:
        "Friends want to raise a light basket of art chalk from the grass up to a low wooden playhouse rail using a fixed spool pulley. Why is the fixed pulley such a smart design for this task?",
      choices: [
        "It lets the basket float up with no cord",
        "Pulling down below raises the basket upward",
        "It turns the basket into a wooden ladder",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You are asked to raise a light basket of markers to the blue height line using the secured classroom pulley, either directly or by directing a helper. Which step-by-step plan completes the job safely?",
      choices: [
        "Tug the basket side upward while steadying the spinning spool by hand",
        "Pull the line sideways under the basket and let go right away",
        "Pull down from the safe side with hands clear of the spool",
      ],
      correct: 2,
      rubric: {
        what: "Operating or directing a secured fixed pulley safely to raise a basket to a marked height",
        notYet:
          "Reaches toward the spinning spool or drops the free line before showing how pulling down raises the basket.",
        partly:
          "Pulls downward or directs a helper to lift the basket after one reminder about keeping fingers clear and watching the height mark.",
        yes:
          "Independently pulls the free cord downward or directs a helper with speech, picture card, or AAC from the safe side, keeping hands clear of the spool until the basket reaches the marked height.",
      },
    },
  },

  "aivo.engineering.2.fold-paper-bridge": {
    materials: "crisp copy paper sheets, two desk support blocks, and ten equal pennies",
    teach:
      "Lay one flat sheet of copy paper across a gap between two desks, and just two or three pennies make the deck sag straight down to the table! Does that mean paper is too weak to build a bridge? Engineers prove shape matters just as much as material. When we fold that exact same sheet back and forth into crisp accordion pleats—or fold tall upright rails along both sides—those vertical creases resist bending so the deck can carry ten coins right across the gap.",
    guided: {
      prompt:
        "Your flat copy-paper bridge sagged down and touched the table under only three pennies. Using that exact same sheet of paper, what engineering change helps the deck support ten coins?",
      choices: [
        "Press the flat paper smoother under a heavy textbook",
        "Fold crisp accordion pleats or tall side rails along the length",
        "Snip small slits halfway across the center of the sheet",
      ],
      correct: 1,
      hint: "Flat paper bends easily, whereas tall folded ridges stiffen the deck against downward weight.",
    },
    practice: {
      prompt:
        "Two bridge decks span the same desk gap using identical sheets of copy paper: Deck X stays flat, and Deck Y is creased into crisp zigzag folds. You load ten equal pennies one by one. What outcome shows how folding helps?",
      choices: [
        "Deck Y carries all ten pennies above the table while Deck X sags down",
        "Deck X carries all ten pennies while Deck Y folds immediately",
        "Both decks touch the table as soon as one penny is placed",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Sort each paper bridge deck shape by whether it resists sagging under coins or bends down quickly.",
      pairs: [
        ["Crisp accordion zigzag pleated sheet", "Resists sagging well"],
        ["Plain unfolded flat sheet of paper", "Bends down quickly"],
        ["Sheet with tall folded U-channel side walls", "Resists sagging well"],
        ["Unfolded sheet with a damp soft center", "Bends down quickly"],
      ],
    },
    check: {
      prompt:
        "During testing, your folded paper bridge holds six pennies cleanly, then starts to dip low in the center on penny seven. What iteration makes the paper deck stiffer?",
      choices: [
        "Move the two desks farther apart",
        "Flatten every crease back out smooth",
        "Fold deeper pleats or taller side walls",
      ],
      correct: 2,
    },
    reteach:
      "Peek at the cut edge of a cardboard shipping box sometime—tucked between the flat outside layers is a wavy zigzag paper rib! Engineers use repeating folds like that because flat paper bends easily whenever weight pushes downward. When you crease crisp accordion folds or raised U-shaped walls into a copy-paper bridge, you create tall standing ribs that lock the deck stiff so all ten pennies ride safely above the table.",
    transfer: {
      setting: "Building a bike-shed roof",
      prompt:
        "Carpenters covering a school bike rack with thin lightweight metal panels want panels that will not sag between beams when heavy rain falls. Which panel shape uses the folded-bridge principle?",
      choices: [
        "Thin completely flat smooth metal sheets",
        "Ridged wavy panels shaped with repeating deep folds",
        "Soft plastic curtains stretched loosely across the poles",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "You spanned one gap with a flat sheet and a folded copy of the same sheet, then placed ten equal pennies one by one. The folded bridge held all ten coins clear of the table while the flat copy touched down on coin two. Why did the folded deck succeed?",
      choices: [
        "Creased folds stiffened the same paper deck",
        "Folding turned the copy paper into metal",
        "The ten pennies got lighter on try two",
      ],
      correct: 0,
      rubric: {
        what: "Folding a single sheet of paper into a bridge deck that supports ten equal coins across a gap",
        notYet:
          "Spans the gap only with flat paper or stops loading coins without testing a folded deck shape.",
        partly:
          "Folds the sheet with a visual guide and holds part of the coin set, then deepens creases with a cue to reach ten.",
        yes:
          "Independently spans the same gap with flat and folded copies, loads ten equal coins onto the folded deck without touching the table, and selects the folded deck as stronger.",
      },
    },
  },

  "aivo.engineering.2.test-base-width": {
    materials: "same-height wide-base and narrow-base towers, a hinged tilt board, and angle sticker markers",
    teach:
      "Have you noticed how traffic cones, table lamps, and tall water towers spread wider right at the bottom? Let's test why using two cardboard towers of the exact same height and material: one with a narrow base and one with wide-spread feet. Place each model on a hinged tilt board, slowly lift one edge, and stick a marker at the board angle where the tower first starts to tip. Spreading the base wider lets the tower stay steady to a much larger tilt angle!",
    guided: {
      prompt:
        "Two equal-height paper towers sit on a tilt board: Model A has a narrow bottom footprint and Model B has wide flared feet. As you gently tilt the board upward, which model tips first?",
      choices: [
        "Model B with the wide flared feet",
        "Neither model can tip when a board is tilted",
        "Model A with the narrow bottom footprint",
      ],
      correct: 2,
      hint: "Compare standing with your shoes pressed tightly together versus stepped wide apart on a rocking deck.",
    },
    practice: {
      prompt:
        "Your group tests two same-height models on a tilt board and places stickers at each first tip. The narrow tower tips at sticker 2 (a small angle), while the wide-base tower stays upright until sticker 5 (a larger angle). Which tower is harder to tip?",
      choices: [
        "The narrow tower marked at sticker 2",
        "The wide-base tower marked at sticker 5",
        "Both towers have identical resistance to tipping",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each everyday object by whether it has a wide stable base or a narrow base that tips easily.",
      pairs: [
        ["Flared orange playground cone", "Wide stable base"],
        ["Tall pencil balanced on its eraser tip", "Narrow easy-to-tip base"],
        ["Wide tripod stand under a camera", "Wide stable base"],
        ["Single wooden domino standing on its thin end", "Narrow easy-to-tip base"],
      ],
    },
    check: {
      prompt:
        "Two engineers want a fair tilt-board test showing how base width changes stability. Which features must match between the two tower models?",
      choices: [
        "Keep both towers the exact same height and building material",
        "Make both towers share the exact same base width",
        "Make the narrow tower twice as short as the wide tower",
      ],
      correct: 0,
    },
    reteach:
      "Try setting a closed plastic water bottle upright on its wide flat bottom and tapping its side gently—it rocks a tiny bit and settles right back down. Now turn that same bottle upside down onto its skinny screw cap and give the same gentle tap—over it goes right away! A wide base gives the tower's weight a bigger safe footprint to stay balanced inside as the board tilts. That is why engineers widen a model's feet whenever a prototype tips too early.",
    transfer: {
      setting: "Stabilizing a classroom music stand",
      prompt:
        "A tall classroom music stand tips forward whenever students turn pages in a heavy songbook. Which base change helps the stand resist tipping better?",
      choices: [
        "Raise the vertical pole higher while keeping the bottom narrow",
        "Tape the bottom legs tightly together into a single point",
        "Spread the tripod legs farther outward into a wider floor triangle",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "You tested a narrow-base tower and a wide-base tower of identical height and material on a tilt board, marking each model's first tip angle. Which sticker and explanation match your test evidence?",
      choices: [
        "Point to the smaller angle sticker because tipping sooner shows greater steadiness",
        "Point to the larger angle sticker because spreading the base makes the tower harder to tip",
        "Remove both angle stickers because every tower tips at the exact same slope",
      ],
      correct: 1,
      rubric: {
        what: "Comparing equal-height wide-base and narrow-base models on a tilt board and identifying the larger tipping angle",
        notYet:
          "Compares models of unequal height or selects the smaller tipping angle as the steadier tower.",
        partly:
          "Marks both first-tip angles with support and identifies the wide-base tower as steadier when prompted to compare sticker positions.",
        yes:
          "Tests equal-height, same-material models fairly on a tilt board, marks each first-tip angle, and independently points to the larger angle for the wide-base model.",
      },
    },
  },

  "aivo.engineering.2.tube-column-book": {
    materials: "three printer paper sheets, masking tape strips, and a light hardcover book",
    teach:
      "Can hollow paper really support a heavy hardcover book high above the desk? A single flat strip bends right over, yet rolling printer paper into smooth round tubes unlocks surprising structural strength! A closed round cylinder spreads downward weight evenly all the way around its curved wall with no weak flat side to fold easily. When we roll three equal-height paper tubes, tape their seams tight, and band them together into a neat triangle cluster, our hollow column holds a hardcover book steady and level.",
    guided: {
      prompt:
        "You are rolling three printer paper sheets into hollow tubes to build a column that holds a hardcover storybook above the table. How should you align the three tubes before taping them together?",
      choices: [
        "Make all three tubes the exact same height with flat level ends",
        "Roll one tube much taller than its two partner tubes",
        "Flatten all three tubes with a ruler before standing them upright",
      ],
      correct: 0,
      hint: "For the book cover to sit flat without tilting, every tube top needs to meet the book together.",
    },
    practice: {
      prompt:
        "Why can a taped set of three hollow paper tubes hold a hardcover book steady when a flat sheet of the same paper folds over right away?",
      choices: [
        "Masking tape turns paper into stone",
        "Hollow tubes float above the desk",
        "Round walls share the book's weight evenly",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each paper-column building detail by whether it builds a sturdy book stand or causes leaning and collapse.",
      pairs: [
        ["Taping seams firmly so tubes keep a round shape", "Builds a sturdy stand"],
        ["Leaving one tube shorter than its two partners", "Causes leaning or collapse"],
        ["Clustering three equal tubes into a neat triangle", "Builds a sturdy stand"],
        ["Resting the book hanging far off one outer edge", "Causes leaning or collapse"],
      ],
    },
    check: {
      prompt:
        "When you test your three-tube column, the hardcover book leans and slides off because one cylinder got bent with a deep side crease. What is the smartest design iteration?",
      choices: [
        "Crease the other two tubes to match",
        "Swap the creased tube for a smooth equal one",
        "Balance the book on one untaped tube",
      ],
      correct: 1,
    },
    reteach:
      "Stand an empty cardboard paper-towel tube upright on the table and press straight down gently on its circular rim—notice how firm and unbending it feels! Because the wall forms a continuous smooth circle, every little curve carries a share of the book's weight straight down into the table without buckling. Taping three smooth, equal-height cylinders into a tight triangle tripod creates a wide level top where a hardcover book can rest safely above the table.",
    transfer: {
      setting: "Noticing hollow porch pillars",
      prompt:
        "Architects and builders often use hollow round tubes for porch columns, flagpole shafts, and sturdy mailing cylinders instead of thin flat planks. What is a smart engineering reason to choose hollow cylinders?",
      choices: [
        "Hollow tubes carry heavy weight using less material",
        "Hollow round walls bend sideways more easily than flat paper strips",
        "Round columns can only stand safely when taped to books",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "You rolled and taped three equal-height paper tubes into a tight cluster and placed a light hardcover book across their tops. Which observation confirms your column prototype meets the engineering goal?",
      choices: [
        "One tube collapsed flat while your hands held the book spine level",
        "The tubes leaned sideways until the book corner touched the desk",
        "All three tubes stay upright holding the book level",
      ],
      correct: 2,
      rubric: {
        what: "Rolling and taping three equal-height paper tubes into a stable column that supports a hardcover book",
        notYet:
          "Builds uneven, untaped, or deeply creased tubes so the column leans or collapses under the book.",
        partly:
          "Rolls three equal tubes with support on taping seams tightly or centering the hardcover across all three tops.",
        yes:
          "Independently rolls and tapes three equal-height smooth tubes into a balanced cluster that holds a light hardcover level above the table without leaning or collapsing.",
      },
    },
  },
};
