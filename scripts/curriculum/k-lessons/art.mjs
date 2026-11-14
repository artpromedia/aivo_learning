/**
 * K lesson sources — creative arts (k12w2-art-k-8, Muse).
 * Authored per skill against the catalogue evidence statements; see README.md.
 * Artwork is never graded as good or bad: keyed tasks ask the child to recognise a tool,
 * a colour, a placement or a step, and the rubric describes the making process the adult sees.
 */
export const lessons = {
  "aivo.art.k.add-second-sitting": {
    materials: "the child's started painting from the keep-working folder, crayons and the pink paint cup",
    teach:
      "Artists do not always finish in one day. Yesterday you started a picture, and we put it in the keep-working folder so it would be safe. Today we open the folder and find your picture again. Look at it for a moment. Then you choose one thing to give it: a new mark, a new part, or a new color. Maybe the sky needs a bird, or the ground wants green. You can draw it yourself, or tell me on your device and I will put it where you point. Your picture grows a little every day you come back to it.",
    guided: {
      prompt: "Here is the keep-working folder with three pictures inside. Yesterday you painted a big orange cat. Which picture is yours to keep working on today?",
      choices: ["The painting with the big orange cat", "The drawing of a blue boat", "The blank sheet with no marks"],
      correct: 0,
      hint: "Think about what you painted yesterday. Which picture has that animal on it?",
    },
    practice: {
      prompt: "You found your cat painting. You said the cat needs whiskers. Which crayon mark adds the part you chose?",
      choices: ["Scribbling over the whole cat with black", "Drawing a tree in the corner", "Three short lines on each side of the cat's face"],
      correct: 2,
    },
    sort: {
      prompt: "Match what you want to add to the place on the picture where it would go.",
      pairs: [
        ["A yellow sun", "Up in the sky part"],
        ["Green grass", "Down on the ground part"],
        ["A collar", "Around the cat's neck"],
        ["A cloud", "Up in the sky part"],
      ],
    },
    check: {
      prompt: "Mia opens the folder, takes out her garden picture from yesterday, and says flower on her device while pointing to the empty pot. What should happen next?",
      choices: ["Start a brand-new paper instead", "Put a flower in the pot she pointed to", "Put the picture back without adding anything"],
      correct: 1,
    },
    reteach:
      "Let's go slowly, one step at a time. Step one: open the folder and find the picture with your name card clipped to it. Step two: hold it and look. Say or sign what you see: my house, my dog. Step three: I point to each part and ask nothing; you just look. Then you pick one thing to give it. Only one. Touch the spot on the paper where it goes, or press the picture on your device. Step four: make that one mark, or guide my hand to make it. Now you try step one: open the folder and find your picture.",
    transfer: {
      setting: "with the clay shelf",
      prompt: "Last week you made a clay bowl and it dried on the shelf. Today you want to continue it. Which choice adds something to your bowl?",
      choices: ["Painting a stripe around the bowl's edge", "Squashing a fresh ball of clay into a new bowl", "Leaving the bowl on the shelf and drawing a bowl on paper"],
      correct: 0,
    },
    show: {
      prompt: "Find your picture in the keep-working folder and decide what to give it today. Which picture shows a child continuing yesterday's work?",
      choices: ["A child starting a fresh paper while the folder stays closed", "A child coloring on the same picture they took out of the folder", "A child putting the folder away and painting a new picture"],
      correct: 1,
      rubric: {
        what: "retrieved the saved piece after a break and added a chosen mark, part or color to it, directly or through AAC-directed help",
        notYet: "Takes a new sheet or waits at the table; the saved piece stays in the folder until the adult brings it out and chooses the addition.",
        partly: "Finds the saved piece but adds to it only after the adult suggests what to add, or adds something unrelated to what they chose.",
        yes: "Finds their own piece, names or points to one addition, and makes it or directs the helper to make it in that spot without a suggestion.",
      },
    },
  },
  "aivo.art.k.arrange-before-gluing": {
    materials: "a blue background sheet and three loose paper pieces: a sun, a boat and a wave",
    teach:
      "Before glue, we play with where things go. Here is a blue sheet and three paper pieces: a sun, a boat and a wave. Nothing is sticky yet, so I can slide them anywhere. Watch: I put the sun at the top, near the edge. Now I slide it to the bottom. Both are allowed! Now I lay the wave so it covers a little of the boat's bottom. That is called an overlap, one piece sitting partly on top of another. I try a few ways, look, and then point to the one I like best. Only then do we reach for the glue.",
    guided: {
      prompt: "The sun piece is sitting at the bottom of the blue sheet. Show me where to slide it so the sun is at the top. Which spot?",
      choices: ["Right in the middle of the sheet", "Near the top edge of the sheet", "Off the sheet onto the table"],
      correct: 1,
      hint: "The top is the edge farthest from your tummy. Slide it up there.",
    },
    practice: {
      prompt: "Look at these three sheets. On which sheet is the wave overlapping the boat, covering part of it?",
      choices: ["The wave lies across the bottom of the boat", "The wave is in one corner and the boat is in the other corner", "The wave is tucked behind the sheet"],
      correct: 0,
    },
    sort: {
      prompt: "Match each way of placing a piece to its name.",
      pairs: [
        ["The sun high on the blue sheet", "Top placement"],
        ["The wave low on the blue sheet", "Bottom placement"],
        ["The wave lying over the boat's bottom", "Overlap"],
        ["A cloud high beside the sun", "Top placement"],
      ],
    },
    check: {
      prompt: "Leo tried the boat at the top, then at the bottom, then with the wave over it. He points to the one with the wave over the boat and holds his finger there. What does his pointing tell us?",
      choices: ["He wants to try more spots before choosing", "He is ready to glue the pieces where they are now", "He wants to start over with new pieces"],
      correct: 1,
    },
    reteach:
      "Let's move one piece at a time with no glue anywhere near us. Pick up the sun. Put it high on the sheet and say up. Slide it low and say down. Which do you like for a sun? Now the boat. Up, down. Now take the wave and let it rest on part of the boat like a blanket. That is overlap. Look at all three pieces together. Point to the sheet when you like it, or press yes on your device. If you do not, we slide again. Now you slide the boat up and down and pick.",
    transfer: {
      setting: "on the felt board",
      prompt: "At the felt board there are a moon, an owl and a tree branch. You want the owl sitting on the branch with the moon high above. Which arrangement shows that?",
      choices: ["Moon low, owl high, branch off the board", "Moon at the top, branch in the middle, owl overlapping the branch", "All three pieces piled in one bottom corner"],
      correct: 1,
    },
    show: {
      prompt: "Move the sun, boat and wave around the blue sheet, try a top spot, a bottom spot and one overlap, then show me the way you like best. Which happens before any glue?",
      choices: ["Gluing the first piece down right away", "Trying places and pointing to a favourite arrangement", "Cutting new pieces"],
      correct: 1,
      rubric: {
        what: "tried a top placement, a bottom placement and one overlap with loose pieces and indicated a preferred arrangement before attaching",
        notYet: "Places pieces once where they land or asks for glue before any piece has been moved to a second spot.",
        partly: "Moves pieces to a top and bottom spot or makes an overlap after the adult models it, and points to a favourite when asked.",
        yes: "Slides pieces through a top spot, a bottom spot and an overlap on their own, then points or uses AAC to show the arrangement they want glued.",
      },
    },
  },
  "aivo.art.k.build-shape-picture": {
    materials: "precut paper shapes: circles, triangles, rectangles and small ovals, with a glue stick",
    teach:
      "Shapes can turn into things we know. Here is a pile of paper shapes. I want to make a cat. Which shape is a cat's head? Round, so I pick a big circle. A cat's ears are pointy, so I put two triangles on top of the circle. Two small ovals become the eyes. A long thin rectangle curling out the side is the tail. Now when I point to the circle, I say head. Point to the triangles, I say ears. Every shape is a part of my cat.",
    guided: {
      prompt: "We are making a cat. The big circle head is already on the paper. Which shapes go on top of the head to be the pointy ears?",
      choices: ["Two long rectangles", "Two triangles", "Two big circles"],
      correct: 1,
      hint: "Cat ears are pointy. Which shape has points?",
    },
    practice: {
      prompt: "You decided to make a house with your shapes. Which pile of shapes could be a house with a pointy roof?",
      choices: ["A square underneath and a triangle on top", "Three circles in a row", "A tiny oval on a tiny oval"],
      correct: 0,
    },
    sort: {
      prompt: "Match each shape on the cat picture to the cat part it shows.",
      pairs: [
        ["Big circle", "Head"],
        ["Two triangles on top", "Ears"],
        ["Two small ovals", "Eyes"],
        ["Long thin rectangle", "Tail"],
      ],
    },
    check: {
      prompt: "Nia built a fish: a big oval, a triangle at one end and a small circle near the other end. She points to the triangle. Which fish part is she showing?",
      choices: ["The eye", "The tail", "The body"],
      correct: 1,
    },
    reteach:
      "Let's build with our hands before we glue anything. I set one big circle on the paper and tap it: head. You tap it too and say head, or press head on your device. I hand you one triangle. Where do ears go? Up on top of the head. Set it there. Here is the second triangle; set it beside the first. Now tap the ears and say ears. We go one shape at a time: tap, name, place. Now you take the two little ovals and put the eyes inside the head.",
    transfer: {
      setting: "on the tablet",
      prompt: "On the tablet you drag digital shapes to make a truck. Which group of shapes shows a truck with wheels?",
      choices: ["A rectangle with two circles under it", "A triangle with a triangle on top", "Four small ovals in a tower"],
      correct: 0,
    },
    show: {
      prompt: "Choose an animal or a thing, build it from the shapes, then point to each part and tell me what it is. Which picture shows a shape cat with its parts in place?",
      choices: ["A circle with two triangles on top, two ovals inside and a rectangle tail", "A square with a triangle on it and a rectangle door", "Shapes scattered with no parts touching"],
      correct: 0,
      rubric: {
        what: "arranged precut or digital shapes into a chosen recognisable subject and named its parts by pointing or AAC",
        notYet: "Stacks or scatters shapes without a named subject, and does not point to a shape when asked what it is.",
        partly: "Builds a subject but names only one part, or names the parts after the adult says the subject first.",
        yes: "Chooses the subject, places shapes so the subject is recognisable, and points to or uses AAC to name at least two parts without prompting.",
      },
    },
  },
  "aivo.art.k.control-paint-brush": {
    materials: "red and blue tempera, one brush, a water cup, a paper towel and a sheet of white paper",
    teach:
      "A brush carries whatever paint it touched last. Watch me paint a red line across the top of the paper. Now I want a blue circle underneath, filled all the way in. If I dip this red brush straight into the blue, the blue turns purple and muddy. So first I swish the brush in the water cup, then wipe it on the paper towel until no red comes off. Now I dip into blue and fill my circle. Look: the circle is clear blue, not purple. Clean brush, clean color.",
    guided: {
      prompt: "You painted a red line. Now you want a blue filled shape. What do you do with the brush before it touches the blue paint?",
      choices: ["Dip it straight into the blue", "Blow on it", "Swish it in the water and wipe it on the towel"],
      correct: 2,
      hint: "Look at the brush. Is there still red on the bristles? Water and towel take it away.",
    },
    practice: {
      prompt: "Sam rinsed the brush, wiped it, and dipped into yellow. The filled sun on the paper is bright yellow with no green or orange in it. What does that bright yellow tell us?",
      choices: ["The brush was clean before the new color", "The paper is too wet", "The brush needs more rinsing"],
      correct: 0,
    },
    sort: {
      prompt: "Match each brush moment to what should happen next.",
      pairs: [
        ["Brush still has red on it", "Rinse and wipe it"],
        ["Brush rinsed, towel shows no color", "Dip into the new paint"],
        ["Blue shape came out purple", "Rinse and wipe it"],
        ["Line painted, same color wanted again", "Keep painting"],
      ],
    },
    check: {
      prompt: "Ava looks at her paper. The blue circle she just filled has streaks of red swirled into it. What most likely happened?",
      choices: ["The paper was too small", "The brush went into the blue with red still on it", "She used too much water in the cup"],
      correct: 1,
    },
    reteach:
      "Let's do it in three touches. Touch one: paint, the brush makes a red line. Touch two: water, swish swish, and the water turns a little pink. Touch three: towel, press the bristles flat and look. Pink on the towel? Press again. White towel? The brush is clean. Say or sign clean. Now the brush may touch blue. You can hold the brush, or hold my hand while I rinse, or tell me rinse on your device. Now you do touch two: swish the brush in the water.",
    transfer: {
      setting: "at the easel",
      prompt: "At the easel you paint a green stem, then want a filled pink flower. You rinse and wipe the brush, then fill the flower. How do you check the pink came out the way you wanted?",
      choices: ["Look at the flower to see it is pink with no green streaks", "Paint another stem", "Pour the water cup out"],
      correct: 0,
    },
    show: {
      prompt: "Paint one line in one color and one filled shape in another color, cleaning the brush in between. Which picture shows the brush was cleaned between colors?",
      choices: ["A red line and a muddy purple shape", "A red line and a clear blue filled shape", "Two red lines and no shape"],
      correct: 1,
      rubric: {
        what: "painted or directed one line and one filled shape, cleaned the brush before changing colour, and checked the new colour was not mixed",
        notYet: "Moves from one paint to the next without touching the water cup or towel, and does not look at the new colour on the paper.",
        partly: "Rinses or wipes after the adult points to the water cup, or paints both parts cleanly but does not look back to check the colour.",
        yes: "Rinses and wipes on their own, or directs the helper to, before the second colour, and looks at the filled shape to confirm it is the colour they wanted.",
      },
    },
  },
  "aivo.art.k.draw-named-lines": {
    materials: "a crayon, a long sheet of paper and the three line cards: straight road, curved bend, zigzag",
    teach:
      "Lines are the roads a crayon travels. Look at these three cards. The straight card is like a flat road: the crayon goes without turning. The curved card bends gently, like a rainbow or a slide. The zigzag card goes up and down in sharp points, like a row of mountains. I hold my crayon and draw a straight road along the top of my paper. Under it I draw a bend. Under that, points up, down, up, down: a zigzag. Then I hold each card next to its line to see they are the same kind.",
    guided: {
      prompt: "Here is your paper with a straight line already drawn. Which card matches that line?",
      choices: ["The card with the gentle bend", "The card with the flat road", "The card with the sharp points"],
      correct: 1,
      hint: "Does your line turn anywhere? A line that never turns is a flat road.",
    },
    practice: {
      prompt: "You are drawing the mountain-row line. Which crayon path makes a zigzag?",
      choices: ["Up to a point, down to a point, up again with sharp corners", "One smooth rainbow curve", "A line that goes straight across without stopping"],
      correct: 0,
    },
    sort: {
      prompt: "Match each line you drew to the card it goes with.",
      pairs: [
        ["Line that never turns", "Straight card"],
        ["Line that bends like a rainbow", "Curved card"],
        ["Line with sharp points up and down", "Zigzag card"],
      ],
    },
    check: {
      prompt: "Omar used the line tool on the tablet and made three paths. He puts the curved card next to the sharp pointy line. Which card should go there instead?",
      choices: ["The straight card", "The curved card is right already", "The zigzag card"],
      correct: 2,
    },
    reteach:
      "Let's walk the lines with a finger first. Finger on the straight card: slide it across, no turning. Now finger on your paper: slide the same way and draw with the crayon as you go. Finger on the curved card: follow the bend around like a slide. Now draw it. Finger on the zigzag card: up to the point, down, up, down. Now draw it, stopping at each point. If you use the switch line tool, press for straight, press and hold for the bend, and tap tap tap for the zigzag. Now you follow the curved card with your finger and draw its bend.",
    transfer: {
      setting: "with a stick in the sand",
      prompt: "Outside in the sand tray, you drag a stick to make a straight path, a bend and a zigzag. Which drawing in the sand matches the curved card?",
      choices: ["The row of sharp mountain points", "The straight path across the tray", "The gentle bend like a slide"],
      correct: 2,
    },
    show: {
      prompt: "Look at the three line cards, then draw a straight, a curved and a zigzag line on one paper and match each to its card. Which paper shows all three kinds?",
      choices: ["Three straight lines in a row", "A straight line, a bending line and a pointy up-and-down line", "One big circle"],
      correct: 1,
      rubric: {
        what: "produced a straight, a curved and a zigzag path on one page with a drawing tool or switch tool and matched each to its example card",
        notYet: "Makes marks of one kind only, or draws without looking at the cards and does not place any card beside a line.",
        partly: "Draws all three paths but matches cards only after the adult names each kind, or draws two of the three and matches those.",
        yes: "Draws or triggers all three distinct paths and places each card next to the matching line without being told which is which.",
      },
    },
  },
  "aivo.art.k.glue-collage-flat": {
    materials: "two paper pieces, a glue dabber bottle, a wet wipe and a backing sheet",
    teach:
      "Glue works best when it is thin. Look at this dabber bottle: I press the sponge tip to the back of my paper piece and spread a thin shiny layer all the way to the edges. Not a puddle, just a shine. Then I flip the piece onto the backing sheet and press it flat with my whole hand. Now the second piece: thin layer, flip, press. Last, I run my finger around each edge. Does a corner lift up? Then it needs a dab more glue and another press.",
    guided: {
      prompt: "Look at these two glued pieces. One has a thin shiny layer and is flat. One has a thick white puddle oozing out the side. Which piece got the right amount of glue?",
      choices: ["The one with glue oozing out the side", "The flat one with a thin shiny layer", "Neither, both need more glue"],
      correct: 1,
      hint: "Thin glue shines and stays under the paper. Puddles squeeze out the sides.",
    },
    practice: {
      prompt: "You pressed your star piece onto the sheet. Now you run your finger around its edges to check. Which thing tells you the star needs a dab more glue?",
      choices: ["The star is yellow", "One point of the star lifts up when you touch it", "The star is in the middle of the sheet"],
      correct: 1,
    },
    sort: {
      prompt: "Match each gluing step to what we do with the paper piece.",
      pairs: [
        ["Dabber on the back of the piece", "Spread a thin layer"],
        ["Piece turned onto the sheet", "Press flat with your hand"],
        ["Finger around the edges", "Check for lifting"],
        ["A corner that lifts", "Dab and press again"],
      ],
    },
    check: {
      prompt: "Kai pressed both of his pieces down and ran his finger around them. Every edge stays flat and no corner lifts. What does Kai know?",
      choices: ["The pieces are stuck and the collage is ready to dry", "The pieces need another big puddle of glue", "The pieces must be peeled off and redone"],
      correct: 0,
    },
    reteach:
      "Let's feel it with our hands. Touch the back of the paper piece: dry. Now dab, dab, dab across it in a line and spread with the sponge tip so the whole back shines. Touch near the edge with one finger: a little sticky, not gooey. Flip it. Put your flat hand on top and push down while we count to three together. Now the corner check: slide one finger around the edge like a train going around a track. If the corner comes up, we dab it and push again. You can dab, or point where I should dab. Now you flip and press the second piece.",
    transfer: {
      setting: "with fabric scraps",
      prompt: "At the fabric table you glue two cloth scraps onto a cardboard square. After pressing, one scrap's edge curls up. What do you do?",
      choices: ["Leave it curled and take a new scrap", "Dab a thin bit of glue under the curl and press it flat again", "Pour glue over the top of the scrap"],
      correct: 1,
    },
    show: {
      prompt: "Glue your two paper pieces onto the sheet, press them flat and check the corners. Which collage shows the pieces attached the thin and flat way?",
      choices: ["Two pieces lying flat with no puddles and no lifting corners", "Two pieces floating on big puddles of glue", "One piece flat and one piece sliding off the sheet"],
      correct: 0,
      rubric: {
        what: "spread a thin adhesive layer with an adapted applicator or directed a helper to, pressed two pieces flat and checked for a lifting corner",
        notYet: "Pieces are set on the sheet with no glue or on thick puddles, and the hand does not press or check the edges.",
        partly: "Spreads thin glue and presses, but checks corners only after the adult asks, or directs the glue and the press but not the check.",
        yes: "Thin layer, flat press and an edge check on both pieces by touch or pointing, fixing any lifting corner without being prompted.",
      },
    },
  },
  "aivo.art.k.join-clay-pieces": {
    materials: "soft modelling clay, a small cup of water and a wooden blending tool with a fat handle",
    teach:
      "Two bits of clay become one when their seam disappears. I roll a ball for a bird's body and a smaller ball for the head. If I just set the head on top, it rolls off. So I press the head onto the body firmly. Now there is a crack line where they meet: the seam. I rub my thumb across the seam, pulling clay from the body up onto the head, all the way around, until the line is gone. Then I lift the bird gently by the body. The head stays on. It held!",
    guided: {
      prompt: "You pressed the head ball onto the body ball. Now there is a crack line where they meet. What do we do to that line?",
      choices: ["Rub clay across it with a thumb or tool until it disappears", "Pull the head off and try a new ball", "Leave the line and drip water on top"],
      correct: 0,
      hint: "The crack is the seam. Smooth your thumb across it like you are spreading butter.",
    },
    practice: {
      prompt: "Tom blended the seam all the way around and lifts his clay snail by the shell. The body stays joined to the shell. What does Tom show?",
      choices: ["The clay is too dry", "The join held", "The snail needs a bigger shell"],
      correct: 1,
    },
    sort: {
      prompt: "Match each clay moment to what it means.",
      pairs: [
        ["Head rolls off when lifted", "Needs pressing and blending"],
        ["Crack line still showing", "Needs pressing and blending"],
        ["Seam smooth, parts stay together when lifted", "It held"],
        ["Clay crumbly and cracking", "Needs a drop of water"],
      ],
    },
    check: {
      prompt: "Priya lifts her clay dog and the tail drops off onto the table. The tail only touched the body, and she never rubbed across the seam. What should she do?",
      choices: ["Throw the tail away and make a dog with no tail", "Press the tail on and blend across the seam, then lift again", "Paint the tail onto the dog"],
      correct: 1,
    },
    reteach:
      "Let's do just one join, slowly. Hold the body in one hand. Push the little ball onto it: push, push, until it squishes a bit. Look for the line. Now your thumb, or the fat tool, goes across the line, not along it. Across, across, across, walking around the whole join. Dip a finger in the water if the clay cracks. Look again: line gone? Now the lift test. Pick up the big part slowly, just a little off the table. Did the small part come too? Say held, or press yes. Now you push the next ball on.",
    transfer: {
      setting: "with playdough at home",
      prompt: "At home you make a playdough mug with a handle. You press the handle on and blend both ends into the mug. Then you lift the mug by its body. Which lift shows that the join held?",
      choices: ["The handle comes along and stays attached", "The handle falls off beside the mug", "The mug flattens into a pancake"],
      correct: 0,
    },
    show: {
      prompt: "Join two clay pieces, blend the seam, then lift the piece gently and tell me if it held. Which picture shows a finished join?",
      choices: ["Two balls sitting next to each other on the table", "Two balls blended into one shape, lifted with both parts together", "A ball with a crack line and the other ball on the floor"],
      correct: 1,
      rubric: {
        what: "pressed a clay joint, blended across the seam with fingers or an adapted tool, lifted the form gently and indicated whether it held",
        notYet: "Sets one piece against another without pressing or blending, and does not lift the form to test it.",
        partly: "Presses and blends when the adult shows the seam, or lifts to test but does not indicate held or not held.",
        yes: "Presses, blends across the seam all the way around, lifts gently and signals held or not held on their own.",
      },
    },
  },
  "aivo.art.k.mix-two-primaries": {
    materials: "red, yellow and blue paint in three cups, a white mixing tray, a brush and the colour swatch strip",
    teach:
      "Two paints together can make a brand-new color. Here are red, yellow and blue, the three paints that cannot be made from other paints. I choose yellow and blue. A blob of yellow goes in the tray, a blob of blue beside it, and I stir them together. Look what appears: green! No green was in a cup, but mixing made it. I find green on the swatch strip and hold it next to my tray. Same color. Try your own pair and see what surprise appears.",
    guided: {
      prompt: "Red and yellow are stirred together in your tray. Look at the new color. Which swatch on the strip matches it?",
      choices: ["The orange swatch", "The green swatch", "The purple swatch"],
      correct: 0,
      hint: "Hold the strip right beside the tray. Which swatch looks the same as your puddle?",
    },
    practice: {
      prompt: "Jade stirred blue and red together and the paint in her tray looks like a grape. Which color appeared?",
      choices: ["Orange", "Purple", "Green"],
      correct: 1,
    },
    sort: {
      prompt: "Match each pair of paints to the color that appears when they mix.",
      pairs: [
        ["Yellow and blue", "Green"],
        ["Red and yellow", "Orange"],
        ["Blue and red", "Purple"],
      ],
    },
    check: {
      prompt: "Ben wants to mix two paints and already picked blue. He stirs in yellow and a new color appears. Which swatch should he point to?",
      choices: ["Purple", "Orange", "Green"],
      correct: 2,
    },
    reteach:
      "Let's watch the change happen slowly. One finger-dip of yellow goes on the tray. Say yellow. One finger-dip of blue beside it, not touching. Say blue. Now take the brush and pull a little yellow into the blue, just one stir. Look. Another stir. Keep looking at the middle where they meet. It is not yellow anymore. It is not blue anymore. It is a new one. Now we slide the swatch strip along the tray edge until one swatch seems to disappear into the puddle because it is the same color. Point to that swatch. Now you do one stir.",
    transfer: {
      setting: "with coloured water jars",
      prompt: "At the window there are jars of red, yellow and blue water. You pour a little red into the yellow jar and the water changes. Which colour does the jar turn?",
      choices: ["Green like grass", "Orange like a carrot", "Purple like a plum"],
      correct: 1,
    },
    show: {
      prompt: "Choose two of the three paints, mix them in your tray, then show me the new color on the swatch strip. Which pair and swatch go together?",
      choices: ["Red and blue with the orange swatch", "Yellow and blue with the green swatch", "Red and yellow with the purple swatch"],
      correct: 1,
      rubric: {
        what: "combined a chosen pair of primary paints and identified the resulting colour by pointing, swatch match or AAC",
        notYet: "Paints with one colour or stirs all three together, and does not look at the tray or the swatch strip when asked which colour appeared.",
        partly: "Mixes two paints and matches the swatch after the adult narrows it to two swatches, or names the colour only when told the two paints used.",
        yes: "Picks two paints, mixes them, and points to, matches or names the new colour on their own.",
      },
    },
  },
  "aivo.art.k.pick-colors-purpose": {
    materials: "a line drawing of a fish in water, six colour swatch cards and crayons in matching colours",
    teach:
      "Artists choose colors before they color. Here is a drawing of a fish swimming in water. Before I pick up any crayon, I look at my swatch cards and decide: which color for the fish, which color for the water? I point to orange for the fish and blue for the water. Then I color the fish orange and the water blue, each color in its own place. You might pick purple for your fish because you want a purple fish. That is a real choice too. What matters is that you choose first, and then your colors go where you planned.",
    guided: {
      prompt: "You chose the yellow card for the fish and the blue card for the water. Which crayon do you pick up to color the fish part?",
      choices: ["The blue crayon", "The green crayon", "The yellow crayon"],
      correct: 2,
      hint: "Look at the card you pointed to for the fish. Find the crayon that matches it.",
    },
    practice: {
      prompt: "Zoe picked green for her tree leaves and brown for the trunk. Which picture shows her plan carried out?",
      choices: ["A green trunk and brown leaves", "Green leaves and a brown trunk", "The whole tree left white"],
      correct: 1,
    },
    sort: {
      prompt: "Match each chosen swatch to the part of the fish picture it was planned for.",
      pairs: [
        ["Orange card for the fish", "Fish body"],
        ["Blue card for the water", "Water around the fish"],
        ["Green card for the weeds", "Seaweed at the bottom"],
      ],
    },
    check: {
      prompt: "Eli points to the purple card and the yellow card before coloring his cat picture. Then he colors the cat purple and the sun yellow. Did his colors go where he planned?",
      choices: ["No, because cats are not purple", "Yes, he chose two colors first and put each on the part he meant", "No, he should have used three colors"],
      correct: 1,
    },
    reteach:
      "Let's plan with cards on the picture itself. Put your finger on the fish. Now pick up a swatch card and lay it right on the fish. That card is the fish's color. Put your finger on the water. Lay a second card on the water. Now look: two cards, two places. Pick up the crayon that matches the fish card, and color only inside the fish. Then the water crayon, only in the water. If you use your device, tell me the color and point to the part, and I color where you point. Now you lay the first card on the fish.",
    transfer: {
      setting: "painting a paper plate face",
      prompt: "You are painting a face on a paper plate. Before the brush touches paint, you point to the red card for the mouth and the brown card for the hair. Which picture shows the plan followed?",
      choices: ["A red mouth and brown hair", "A brown mouth and red hair", "Red everywhere on the plate"],
      correct: 0,
    },
    show: {
      prompt: "Pick your subject, point to two swatch cards for its parts, then put those colors where you planned. Which child planned colors first?",
      choices: ["A child who grabbed the nearest crayon and started coloring", "A child who pointed to two cards and then colored each part with its card color", "A child who colored, then picked cards afterward"],
      correct: 1,
      rubric: {
        what: "selected two colour swatches for a chosen subject by pointing or AAC and applied those colours to the intended parts",
        notYet: "Starts colouring before any swatch is chosen, or chooses swatches and then uses other colours in no particular place.",
        partly: "Chooses two swatches and places one colour as planned, with the second colour placed after the adult points back to the card.",
        yes: "Points to two swatches before colouring and puts each colour on the part they planned, including deliberate imaginative colours, without reminders.",
      },
    },
  },
  "aivo.art.k.pick-subject-first": {
    materials: "a picture menu with a dog, a rainbow, a rocket and a flower, a blank sheet and markers",
    teach:
      "Before the markers come out, an artist decides what the picture will be about. Here is a menu with four pictures: a dog, a rainbow, a rocket and a flower. I look at them and think about which I want to make. I point to the rocket. Now I know my first marks: a tall shape in the middle with a point on top, because that is a rocket. If your idea is not on the menu, you can show it with your hands, draw a tiny version, or tell me on your device. First we choose, then we begin.",
    guided: {
      prompt: "Look at the menu: dog, rainbow, rocket, flower. You point to the flower. Which first marks match your choice?",
      choices: ["A round middle with petals around it", "A tall tube with a pointy top", "Four legs and a wagging tail"],
      correct: 0,
      hint: "You chose the flower. What does a flower have at the top? Round petals.",
    },
    practice: {
      prompt: "Max points to the dog on the menu. Then he starts drawing. Which drawing shows his first marks matching the dog?",
      choices: ["Stripes of color arching across the page", "A body with four legs and a tail", "A circle with petals"],
      correct: 1,
    },
    sort: {
      prompt: "Match each menu choice to the first marks that fit it.",
      pairs: [
        ["Rainbow", "Arching stripes of color"],
        ["Rocket", "Tall shape with a point on top"],
        ["Dog", "Body with four legs and a tail"],
        ["Flower", "Round middle with petals"],
      ],
    },
    check: {
      prompt: "Lila makes a flapping motion with her arms, then draws two big wing shapes. Her idea was not on the menu. Did she choose her subject before making marks?",
      choices: ["No, flapping does not count as choosing", "Yes, her gesture showed a bird and her wings match it", "No, she had to pick from the menu"],
      correct: 1,
    },
    reteach:
      "Let's choose with our eyes and hands before any marker is uncapped. I hold up the menu and point to each picture slowly: dog, rainbow, rocket, flower. You look. When I reach the one you want, you tap it, or press it on your device, or hold your hands the way that thing looks. I take the card you chose and set it right above your paper. Now the first mark. Look at the card, then make a mark that is part of that thing. Look at the card, make another. Now you tap the menu card you want.",
    transfer: {
      setting: "at the paint easel",
      prompt: "At the easel the menu shows a sun, a boat and a cat. You tap the boat and pick up the brush. Which first brush strokes fit the subject you chose?",
      choices: ["A round yellow blob with rays", "A pointy-eared head with whiskers", "A curved bottom with a tall mast sticking up"],
      correct: 2,
    },
    show: {
      prompt: "Choose what your artwork will show, from the menu or with your own idea, then make your first marks. Which child chose a subject first?",
      choices: ["A child who picked a card, then drew the thing on the card", "A child who scribbled first and then looked at the menu", "A child who drew whatever each marker color suggested"],
      correct: 0,
      rubric: {
        what: "selected a subject from a picture or object menu, or supplied an original idea by drawing, gesture or AAC, before using materials, with first marks related to that choice",
        notYet: "Begins marking before indicating a subject, or indicates a subject but the first marks have no visible link to it.",
        partly: "Chooses a subject when the adult holds up the menu, and first marks relate after the adult re-shows the card.",
        yes: "Points, gestures or uses AAC to name the subject before touching materials, and the first marks clearly belong to that subject.",
      },
    },
  },
  "aivo.art.k.place-main-subject": {
    materials: "a white page and three cutouts of the same bear: tiny, medium and large",
    teach:
      "The most important thing in a picture should take up lots of room. Here are three bears: a tiny one, a medium one and a big one. If I put the tiny bear on the page, it almost disappears, and there is no room to show its eyes or nose. The big bear covers most of the page. I set it in the middle, and now I can see its face, its ears and its paws. Because the bear is my main subject, I pick the big one and give it room.",
    guided: {
      prompt: "Your main subject is the bear. Here are the tiny, medium and big bear cutouts. Which one fills most of the page?",
      choices: ["The medium bear", "The big bear", "The tiny bear"],
      correct: 1,
      hint: "Lay each bear on the page. Which one leaves the least white space around it?",
    },
    practice: {
      prompt: "Nora chose the big bear. Which spot on the page lets us see the whole bear with its ears, eyes and paws?",
      choices: ["Hanging halfway off the bottom edge", "Right in the middle of the page", "Folded over the back of the page"],
      correct: 1,
    },
    sort: {
      prompt: "Match each cutout to what happens when it is the main subject on the page.",
      pairs: [
        ["Tiny bear", "Almost disappears, no room for a face"],
        ["Big bear in the middle", "Fills the page with room for eyes and paws"],
        ["Big bear hanging off the edge", "Part of the bear is cut off"],
      ],
    },
    check: {
      prompt: "Theo is drawing his own bus instead of using a cutout. Which drawing gives the bus the most room on the page?",
      choices: ["A bus so small it fits on one fingertip", "A bus stretching across most of the paper with windows and wheels", "A bus drawn in the corner with the rest of the page empty"],
      correct: 1,
    },
    reteach:
      "Let's try each bear on the page, one at a time. Lay the tiny bear down. Spread your hand next to it: see how much empty page is left? Pick it up. Lay the medium bear. Still lots of empty page. Pick it up. Lay the big bear. Now your hand barely fits beside it. That one fills the page. Slide it so no ear or paw hangs over the edge. Point to the bear's eyes: can we see them? Good, it has room. You can slide, or tell me where to slide on your device. Now you lay the big bear and center it.",
    transfer: {
      setting: "with a cat on the tablet",
      prompt: "On the tablet you pick a cat for your main subject and can pinch it bigger or smaller. Which cat gives the main subject the most room?",
      choices: ["The cat zoomed so big its head and tail go off the screen", "A cat stretched big enough to fill most of the screen with the whole face showing", "A cat shrunk to the size of a dot"],
      correct: 1,
    },
    show: {
      prompt: "Pick the bear cutout that fills most of the page and place it so its features have room, or draw your own big subject. Which page shows the main subject with room?",
      choices: ["A big bear centered, face and paws all showing", "A tiny bear in one corner", "A big bear with its head hanging off the top edge"],
      correct: 0,
      rubric: {
        what: "selected a cutout that occupies most of the page, or drew or directed one, and positioned it with room for its recognisable features",
        notYet: "Picks the tiny or medium cutout without laying the others on the page, or places the subject so most of it hangs off the edge.",
        partly: "Chooses the large cutout after the adult lays all three side by side, or chooses it but needs help sliding it fully onto the page.",
        yes: "Chooses the large cutout, or draws a subject that spans most of the page, and places it so eyes, ears and other features are all visible, with no adjustment from the adult.",
      },
    },
  },
  "aivo.art.k.rub-paired-textures": {
    materials: "a leaf, a piece of ridged cardboard, thin paper and a peeled crayon with a chunky holder",
    teach:
      "A rubbing shows the bumps that hide under a paper. I lay thin paper over this leaf and rub the side of my crayon across it. Lines appear: the leaf's veins! Now I slide the paper over to the ridged cardboard and rub again. This time stripes appear, the ridges of the cardboard. Two rubbings, two different patterns. I look at the veins and point to the leaf: that is where it came from. I look at the stripes and point to the cardboard. The rubbing shows its home.",
    guided: {
      prompt: "Here is a rubbing with thin branching lines, like a tiny tree. Which object was under the paper when it was made?",
      choices: ["The leaf", "The ridged cardboard", "The smooth table"],
      correct: 0,
      hint: "Turn the leaf over and look at its back. Do you see the same branching lines?",
    },
    practice: {
      prompt: "Rosa made a rubbing with straight stripes side by side. Which object is its home?",
      choices: ["The leaf with veins", "The ridged cardboard", "A ball of clay"],
      correct: 1,
    },
    sort: {
      prompt: "Match each rubbing pattern to the object it was rubbed from.",
      pairs: [
        ["Branching vein lines", "Leaf"],
        ["Straight stripes side by side", "Ridged cardboard"],
        ["Rows of round bumps", "Bubble wrap"],
        ["Tiny criss-cross squares", "Plastic basket"],
      ],
    },
    check: {
      prompt: "Dev's helper holds the paper still while Dev rubs over a coin and a comb. Dev points the round rubbing with a face to the coin. Who found the match?",
      choices: ["The helper, because they held the paper", "Dev, because pointing to the source is the child's job", "Nobody, holding the paper means it does not count"],
      correct: 1,
    },
    reteach:
      "Let's feel before we rub. Close your eyes and touch the leaf: bumpy lines. Touch the cardboard: ridges like a tiny road. Open your eyes. Paper over the leaf, I hold the corners still, you push the crayon side across. Lines appear. Lift the paper, hold it next to the leaf: same lines. Paper over the cardboard, rub. Stripes. Hold it next to the cardboard: same stripes. If the crayon is hard to hold, we slide it into the chunky holder. Now you make the second rubbing on the cardboard.",
    transfer: {
      setting: "on the playground",
      prompt: "Outside you make rubbings of a tree's bark and a metal drain cover with square holes. Which rubbing came from the drain cover?",
      choices: ["The rubbing with rough wiggly cracks", "The rubbing with neat square windows", "A rubbing with leaf veins"],
      correct: 1,
    },
    show: {
      prompt: "Make a rubbing of the leaf and a rubbing of the cardboard, then show me which object each rubbing came from. Which pairing is right?",
      choices: ["Vein rubbing with the cardboard, stripe rubbing with the leaf", "Vein rubbing with the leaf, stripe rubbing with the cardboard", "Both rubbings with the leaf"],
      correct: 1,
      rubric: {
        what: "created rubbings from two textured objects with a crayon or adapted holder and matched each rubbing to its source",
        notYet: "Rubs on an empty table or one object only, and does not point to an object when shown a rubbing.",
        partly: "Makes both rubbings with hand-over-hand help, or matches one rubbing on their own and the other after the adult holds it beside each object.",
        yes: "Makes both rubbings, with a helper only steadying the paper, and points or matches each rubbing to its object without a cue.",
      },
    },
  },
  "aivo.art.k.signal-work-done": {
    materials: "the child's current drawing, a green finished tray and a yellow still-working tray",
    teach:
      "When an artist stops, they decide: finished, or more work later? Here are two trays. The green tray says finished: the picture is ready to keep and hang up. The yellow tray says still working: I want to add more tomorrow. I hold up my drawing and look at it carefully. Is there anything I still want to give it? I decide yes, more sky. So I point to the yellow tray and slide my drawing in. If I had felt done, I would have pointed to green.",
    guided: {
      prompt: "You look at your drawing and sign all done. Which tray does your drawing go into?",
      choices: ["The yellow still-working tray", "The green finished tray", "The recycling bin"],
      correct: 1,
      hint: "All done means finished. Which color tray means finished?",
    },
    practice: {
      prompt: "Aria looks at her painting and says more on her device, pointing to an empty corner. Where does her painting go?",
      choices: ["The green finished tray", "Under the table", "The yellow still-working tray"],
      correct: 2,
    },
    sort: {
      prompt: "Match what the artist shows to the tray the artwork goes in.",
      pairs: [
        ["Signs all done", "Green finished tray"],
        ["Says more on the device", "Yellow still-working tray"],
        ["Points to green and nods", "Green finished tray"],
        ["Points to an empty spot and shakes head", "Yellow still-working tray"],
      ],
    },
    check: {
      prompt: "Jonah has not looked at his picture. He drops it in the green tray while looking out the window. Which part of marking work finished did Jonah skip?",
      choices: ["Looking at his picture and deciding", "Picking a tray", "Letting go of the paper"],
      correct: 0,
    },
    reteach:
      "Let's decide with a slow look. Hold your picture with two hands, or I hold it in front of you. Eyes on the top. Eyes on the middle. Eyes on the bottom. I ask nothing yet. Now I hold my two hands apart: this hand is finished, this hand is more. You touch one hand, or press finished or more on your device. If finished, we walk the picture to the green tray together. If more, the yellow tray. Your choice is right either way, because it is your picture. Now you take the slow look at your picture.",
    transfer: {
      setting: "at the clay shelf",
      prompt: "At the clay shelf there is a done box and a keep-working box. You look at your clay turtle and feel it needs a tail. Which box does the turtle go into?",
      choices: ["The keep-working box", "The done box", "Back into the clay bucket to be squashed"],
      correct: 0,
    },
    show: {
      prompt: "Look at your artwork, tell me finished or more work in your way, and put it in that tray. Which child marked their work?",
      choices: ["A child who left the picture on the table and went to play", "A child who looked at the picture, signed done and placed it in the green tray", "A child who put the picture in a tray without looking at it"],
      correct: 1,
      rubric: {
        what: "examined the current piece, indicated finished or more-work by pointing, gesture or AAC, and placed or directed it into the matching tray",
        notYet: "Leaves the piece on the table, or places it in a tray without looking at it or signalling a choice.",
        partly: "Signals finished or more when asked and the adult matches the tray, or chooses a tray that does not match the signal until the adult re-asks.",
        yes: "Looks at the piece, signals finished or more on their own, and puts it or directs it into the tray that matches.",
      },
    },
  },
  "aivo.art.k.sort-light-dark": {
    materials: "six blue value cards from pale sky to deep navy, a white sorting mat and a black sorting mat",
    teach:
      "Colors can be pale or deep. All six of these cards are blue, but they are not the same blue. This one is pale, like morning sky with lots of white in it. This one is deep, like the night sea. The white mat is for light cards, the black mat is for dark cards. I hold a card between the mats and look: closer to white, or closer to black? Pale sky goes on the white mat. Night sea goes on the black mat. You do not have to say the color's name. Just light or dark.",
    guided: {
      prompt: "Here is a card that is almost white with a tiny bit of blue. Which mat does it belong on?",
      choices: ["The black mat for dark colors", "The white mat for light colors", "Between the two mats"],
      correct: 1,
      hint: "Hold the card on the white mat. Does it almost disappear? Then it is light.",
    },
    practice: {
      prompt: "Finn holds up a navy card so deep it looks almost black. Which group does it join?",
      choices: ["The dark group on the black mat", "The light group on the white mat", "A new mat of its own"],
      correct: 0,
    },
    sort: {
      prompt: "Match each blue card to the group it belongs with.",
      pairs: [
        ["Pale sky blue", "Light group"],
        ["Deep navy", "Dark group"],
        ["Blue with lots of white in it", "Light group"],
        ["Blue as dark as a night sea", "Dark group"],
      ],
    },
    check: {
      prompt: "Six green cards replace the blue ones: three pale mint and three deep forest. Which cards go on the white mat?",
      choices: ["The three deep forest cards", "The three pale mint cards", "All six cards"],
      correct: 1,
    },
    reteach:
      "Let's use the mats to do the looking for us. Take one card. Lay it on the white mat. Does it nearly hide? Then it is light, leave it there. If it jumps out dark against the white, move it to the black mat. Does it nearly hide there? Then it is dark. We try every card on the white mat first and let it tell us. If you use eye gaze, I hold the card up and you look at the mat where it belongs. Now you lay the next card on the white mat and watch.",
    transfer: {
      setting: "with the paint chip strips",
      prompt: "From the hardware store there is a strip of six red paint chips, from pale pink to deep wine. Which chips belong in the light group?",
      choices: ["The deep wine chips", "The pale pink chips", "The chip exactly in the middle only"],
      correct: 1,
    },
    show: {
      prompt: "Sort the six blue cards onto the white mat and the black mat. Which sorting shows light and dark groups?",
      choices: ["Pale cards on the white mat and deep cards on the black mat", "All six cards on the black mat", "Cards lined up by size"],
      correct: 0,
      rubric: {
        what: "placed or eye-gazed each of six value cards from one hue family into a light group or a dark group",
        notYet: "Places cards in a single pile or by position on the table without reference to how pale or deep each is.",
        partly: "Sorts the palest and deepest cards on their own and the middle cards after the adult holds each against the white mat.",
        yes: "Places or gazes every card to a group so the pale ones sit together and the deep ones sit together, without the adult holding cards against the mats.",
      },
    },
  },
};
