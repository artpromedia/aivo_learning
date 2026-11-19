/**
 * Wave 1 Kindergarten gap-closure lesson sources (`k-gaps`).
 *
 * Covers the 3 remaining Kindergarten skills across STEM/Engineering (Forge),
 * Math (Nova), and Social-Emotional Learning (Harmony). Each skill provides
 * 3 progressive lesson arcs (`parts`) so each compiled K-gap ContentPack
 * delivers 24 distinct activities across all 7 instructional phases.
 *
 * Every prompt is read-aloud friendly, concrete, never timed, honors AAC and
 * non-verbal selection, and on SEL never grades a learner's feeling as wrong.
 */
export const lessons = {
  "ngss.k-2-ets1-2.shape-function": {
    parts: [
      {
        partTitle: "Notice How a Shape Does a Job",
        materials: "wooden spoons, flat craft sticks, plastic bowls, and colorful pom-poms",
        teach:
          "Builders and helpers look closely at an object's shape because shape helps an object do its job. Look at this wooden spoon and this flat craft stick. The spoon curves inward like a tiny bowl, so when I scoop up colorful pom-poms, the curved sides hold them right inside. When I try to lift pom-poms with the flat stick, they slide off the smooth edge onto the table! A bowl has tall curved walls to hold snacks, and a round wheel rolls smoothly along the rug. Every helpful shape has a special part that makes the job work.",
        guided: {
          prompt:
            "We want to carry five fuzzy pom-poms from the red basket to the blue mat without dropping them. Which tool has a shape built to scoop and hold the pom-poms?",
          choices: [
            "A curved spoon with a hollow scoop",
            "A flat craft stick with straight sides",
            "A thin string tied in a straight line",
          ],
          correct: 0,
          hint: "Feel which tool has a curved pocket that can cradle the pom-poms inside.",
        },
        practice: {
          prompt:
            "Pretend gentle rain is falling on a little toy bear sitting in the yard, and we want water to slide off the top instead of soaking the bear. Which roof shape will shed the drops away?",
          choices: [
            "A round hoop with an open center hole",
            "A slanted tent cover angled down on both sides",
            "A narrow wooden peg standing beside the bear",
          ],
          correct: 1,
        },
        sort: {
          prompt:
            "Match each everyday object's shape to the job that shape helps it do.",
          pairs: [
            ["Curved spoon pocket", "Scoops and holds soft peas"],
            ["Round wheel on a wagon", "Rolls smoothly across the floor"],
            ["Wide flat tabletop", "Keeps cups standing steady"],
            ["Curved coat hook on a wall", "Holds a jacket strap up off the rug"],
          ],
        },
        check: {
          prompt:
            "Noah tries to scoop dry rice out of a tub using a flat plastic ruler, and the rice slides straight off every time. Why does the ruler's shape make scooping rice hard?",
          choices: [
            "The ruler is painted bright yellow instead of blue",
            "The ruler is too light for a kindergartener to lift",
            "The ruler is flat with no curved sides to hold the rice in",
          ],
          correct: 2,
        },
        reteach:
          "Let's feel the shapes with our hands one at a time. Run one finger across the flat craft stick: it stays level from end to end, so a round pom-pom has nothing holding it in place. Now run your finger inside the wooden spoon: your finger dips down into a cozy pocket with raised edges all around. That curved pocket is the helper part that holds things in. When you look at any tool, ask yourself which part touches the job and how its shape helps.",
        transfer: {
          setting: "in the play kitchen",
          prompt:
            "In the play kitchen, you need to carry six pretend blueberries across the room to set the table without letting any roll onto the floor. Which kitchen item has the best shape for that job?",
          choices: [
            "A deep round bowl with tall walls",
            "A flat wooden cutting board with open edges",
            "A narrow rolling pin shaped like a tube",
          ],
          correct: 0,
        },
        show: {
          prompt:
            "Look at a model of a small garden watering can with a big handle, a flat bottom, and a long narrow spout. Which shaped part aims water gently into one tiny flower pot without soaking the whole shelf?",
          choices: [
            "The wide flat bottom that sits on the bench",
            "The long narrow spout that guides a thin stream",
            "The round lid resting over the back",
          ],
          correct: 1,
          rubric: {
            what: "identified the shaped part of an object or model that helps it perform its job",
            notYet:
              "Points to a decorative or unrelated part of the model without connecting shape to how the object works.",
            partly:
              "Identifies the working shaped part after the adult models tracing the part or offers one picture cue.",
            yes: "Points to, names, or selects the shaped part on a model and connects that shape to its job independently.",
          },
        },
      },
      {
        partTitle: "Add a Raised Edge to a Flat Tray",
        materials: "flat cardboard trays, foam bumper blocks, and wooden rolling spools",
        teach:
          "Sometimes an object does not do its job until we change its shape! Look at this flat cardboard tray with a wooden spool resting on top. When I tilt the tray just a tiny bit, the smooth spool rolls straight over the open side and drops onto the rug because nothing is there to stop it. Now watch as I press foam bumper blocks right along that open rim to create a raised wall. When I tilt the tray again, the spool rolls up to the new raised edge, bumps gently, and stays safely inside the tray!",
        guided: {
          prompt:
            "A smooth glass marble keeps rolling off the right side of a flat cafeteria tray whenever someone carries it. Where should we build a clay bumper strip to stop the marble?",
          choices: [
            "Taped underneath the bottom of the tray",
            "Stacked in a tiny tower at the far left corner",
            "Pressed along the open right rim where the marble rolls out",
          ],
          correct: 2,
          hint: "Watch which edge the marble crosses before it falls, and put the bumper right in its path.",
        },
        practice: {
          prompt:
            "A toy dump truck slips off the front edge of a flat cardboard carrying tray every time a friend walks to the rug. Which shape change to the tray model solves that slipping problem?",
          choices: [
            "Attach a raised foam lip across the front rim",
            "Draw painted stripes down the flat middle of the tray",
            "Cut a wide notch out of the front edge",
          ],
          correct: 0,
        },
        sort: {
          prompt:
            "Match each tray model feature to what happens when a rolling toy spool is tested on it.",
          pairs: [
            ["Completely flat open rim", "Spool rolls straight off onto the floor"],
            ["Raised foam wall along the tilted edge", "Spool bumps gently and stays on the tray"],
            ["Sticker placed in the middle only", "Spool rolls past the sticker and drops off"],
            ["Short border around all four sides", "Spool stays safely inside from every tilt"],
          ],
        },
        check: {
          prompt:
            "Maya taped a sturdy wooden craft stick standing on its side along the bottom lip of her flat tray, and her toy bead stopped right against it during testing. Which part of Maya's model kept the bead from falling?",
          choices: [
            "The smooth blank center of the cardboard sheet",
            "The raised edge built along the lip of the tray",
            "The name tag written on the back of the tray",
          ],
          correct: 1,
        },
        reteach:
          "Let's test this slowly with our fingertips. Slide one finger across the flat cardboard tray toward the open rim — notice how smooth and level it feels, with no bump to stop a rolling spool? Now place a foam bumper block right along that edge and slide your finger again until it hits the wall — bump! That raised wall changes the tray's shape into a catcher. Point to the raised wall or tap your bumper symbol to show the exact part that keeps the toy inside.",
        transfer: {
          setting: "at the snack table",
          prompt:
            "Round green grapes keep rolling off a flat paper placemat onto the floor whenever someone bumps the snack table. Which simple shape addition around the placemat would keep the grapes on the table?",
          choices: [
            "A folded paper flag sticking straight up in the center",
            "A second flat paper sheet laid underneath the mat",
            "A raised rolled paper rim taped along the outer edges",
          ],
          correct: 2,
        },
        show: {
          prompt:
            "You added a tall clay border along the slippery side of a flat model tray so a toy wagon stays put, and now you point to that border for your partner. Which statement explains how that added shape works?",
          choices: [
            "The raised edge blocks the wagon so it stays on the tray",
            "The bright clay color makes the wagon roll more gently",
            "The extra weight on one corner makes the tray look taller",
          ],
          correct: 0,
          rubric: {
            what: "built or chose a tray model with an added edge and linked that raised shape to keeping the toy in",
            notYet:
              "Places blocks or clay randomly on the flat tray without positioning an edge along the slippery side.",
            partly:
              "Adds a raised edge along the slippery side and links it to stopping the toy after one adult prompt.",
            yes: "Builds or selects a tray with a raised edge on the open side and uses gesture, label, or AAC to connect the edge to holding the toy.",
          },
        },
      },
      {
        partTitle: "Sketch and Test Your Own Shape Fix",
        materials: "sketch cards, pipe cleaners, craft sticks, and small toy figurines",
        teach:
          "Engineers sketch a simple drawing before they build, then test their model to see if the shape truly works. Suppose round crayons keep rolling off a tilted art board. On my sketch card, I draw the slanted board, then draw a raised ledge right along the bottom, and point to that ledge with a little arrow to show it catches the crayons. Next I build the ledge with craft sticks and test a real crayon. If the crayon sneaks through a gap between sticks, I slide the sticks together so the shape has no open hole!",
        guided: {
          prompt:
            "Leo builds a crayon catcher on a tilted easel using two short sticks at the left and right corners, leaving a wide open gap in the middle. When Leo tests a crayon, it rolls straight out the middle. How should Leo fix his model's shape?",
          choices: [
            "Color the two corner sticks bright orange",
            "Close the open middle gap with another raised stick",
            "Move the two corner sticks up to the very top edge",
          ],
          correct: 1,
          hint: "Look where the crayon escaped during the test and add a blocking shape right across that opening.",
        },
        practice: {
          prompt:
            "A classroom puzzle tray has no top cover, so flat wooden pieces slide right out the open side when a child tilts it while walking. Which sketched model shows a shape change that keeps the pieces inside?",
          choices: [
            "A sketch adding shiny star stickers to the puzzle pieces",
            "A sketch shortening the tray so pieces hang over the side",
            "A sketch adding a snug sliding sleeve with an arrow pointing to the cover",
          ],
          correct: 2,
        },
        sort: {
          prompt:
            "Match each classroom problem to the sketched shape model designed to solve it.",
          pairs: [
            ["Crayons rolling down a tilted board", "Raised ledge along the bottom edge"],
            ["Small buttons slipping through basket gaps", "Smooth solid liner covering the holes"],
            ["Paper boat tipping sideways in water", "Wide flat hull resting steady on top"],
            ["Bookmarks sliding flat behind a shelf", "Upright pocket holder standing tall"],
          ],
        },
        check: {
          prompt:
            "Sam sketches a snack tray with a curved wall around all four sides to hold rolling acorns, and places a sticker arrow right on the curved wall. Why does Sam's sketch communicate the design so clearly?",
          choices: [
            "It shows the new enclosing shape and marks the part that holds acorns in",
            "It lists the names of every child sitting at the art table",
            "It uses five different colors of marker on the acorns",
          ],
          correct: 0,
        },
        reteach:
          "Whenever you sketch or build a fix, follow two steady steps: shape it, then point to the helper. First, watch where the toy or tool slips, tips, or escapes, and draw or build a raised rim, solid liner, or wide base right in that spot. Second, place your finger, a sticker arrow, or an AAC picture card right on that new part to tell your partner how the shape solves the problem. Testing with a real toy shows right away if any gap needs closing.",
        transfer: {
          setting: "in the block center",
          prompt:
            "Round cardboard mailing tubes keep rolling off an open wooden shelf onto the block-center rug. Which simple sketch shows a shape fix that will hold the tubes neatly on the shelf?",
          choices: [
            "A sketch of the tubes piled higher near the open front",
            "A sketch of a curved cradle strip resting across the front of the shelf",
            "A sketch of a flat paper sign hanging above the shelf",
          ],
          correct: 1,
        },
        show: {
          prompt:
            "Three children sketched models to stop a rolling toy train car from slipping off a slanted board during a class test. Which sketch shows a working shape fix with its helper part clearly connected to the job?",
          choices: [
            "A flat board drawing with a toy train drawn in the corner and no rim",
            "A tilted board drawing with two tall flags waving above the middle",
            "A tilted board drawing with a closed bumper rail at the bottom and a label pointing to the rail",
          ],
          correct: 2,
          rubric: {
            what: "sketched or built a simple model and pointed out the shaped part that solves the problem",
            notYet:
              "Draws or builds the toy and surface without adding a functional shape change or marking a working part.",
            partly:
              "Draws or builds a working shape fix and identifies the helper part after one adult question or visual cue.",
            yes: "Produces or selects a clear model with a working shape fix and points, labels, or uses AAC to explain how that part works.",
          },
        },
      },
    ],
  },

  "ccss.math.k.oa.a.5": {
    parts: [
      {
        partTitle: "Know Addition Pairs Within 5",
        materials: "five-frame mats, two-color round counters, and dot pattern cards",
        teach:
          "We can know small addition pairs within 5 right from memory, just like we recognize a familiar picture! Look at this five-frame mat: 2 red dots sit beside 2 yellow dots, and my eyes know right away that 2 + 2 makes 4 without tapping each dot one by one. Adding 0 keeps a number the same, so 3 + 0 stays 3. Adding 1 steps to the very next number, so 4 + 1 fills all 5 boxes. Take your own calm pace and picture the pair in your mind!",
        guided: {
          prompt:
            "Picture a five-frame mat with 2 blue counters on the left and 3 yellow counters filling the rest of the row. Using that full-frame pair instead of counting every counter, what is 2 + 3?",
          choices: ["4 counters", "5 counters", "3 counters"],
          correct: 1,
          hint: "A full five-frame always holds 5, and 2 plus 3 fills every single box.",
        },
        practice: {
          prompt:
            "A red ladybug card has 2 black spots on the left wing and 2 black spots on the right wing. Use your known double pair to tell how many spots are on both wings altogether.",
          choices: ["3 spots", "5 spots", "4 spots"],
          correct: 2,
        },
        sort: {
          prompt:
            "Match each addition fact within 5 to the total it makes from memory.",
          pairs: [
            ["1 + 1", "Makes 2"],
            ["3 + 1", "Makes 4"],
            ["2 + 3", "Makes 5"],
            ["3 + 0", "Makes 3"],
          ],
        },
        check: {
          prompt:
            "Hold up 1 finger on one hand and 4 fingers on the other hand. Use that familiar pair at your own pace to tell what 1 + 4 equals.",
          choices: ["5 fingers", "3 fingers", "4 fingers"],
          correct: 0,
        },
        reteach:
          "Let's see our addition pairs right on one hand! Spread all five fingers wide — one full hand always makes 5. Tuck 1 finger down and you see 4 up and 1 tucked, showing 4 + 1 = 5. Tuck 2 fingers down and you see 3 up and 2 tucked, showing 3 + 2 = 5. Hold up 2 fingers and lift 1 more to see 2 + 1 = 3 right away. Picturing these tiny hand snapshots helps you remember each total calmly without counting from one every time.",
        transfer: {
          setting: "at snack time",
          prompt:
            "Maya places 3 crisp apple slices on her napkin and adds 1 more apple slice from the basket. Use your plus-one fact to find how many slices are on her napkin now.",
          choices: ["3 slices", "4 slices", "5 slices"],
          correct: 1,
        },
        show: {
          prompt:
            "Think of the addition pair 2 + 1 from memory without counting out separate objects. Which total matches 2 + 1?",
          choices: ["2 altogether", "4 altogether", "3 altogether"],
          correct: 2,
          rubric: {
            what: "recalled or used a known pairing to give an addition sum within 5 at their own pace without counting all",
            notYet:
              "Counts out every object starting from 1 or selects a number that does not match the addition pair.",
            partly:
              "Gives the sum within 5 from a known pairing after seeing one five-frame glimpse or finger model.",
            yes: "Gives, signs, or selects the sum within 5 directly from memory or a known pairing at their own pace.",
          },
        },
      },
      {
        partTitle: "Know Take-Away Facts Within 5",
        materials: "five-frame strips, linking snap cubes, and number-bond cards",
        teach:
          "Take-away facts within 5 also have steady patterns your brain can remember without counting every single cube! When you take away 0, nothing leaves at all, so 4 − 0 stays 4. When you take away 1, you step back one number, so 5 − 1 is 4. When you take away every piece, 0 remain, so 3 − 3 is 0. And when you know the double 2 and 2 make 4, taking away one group of 2 leaves the other 2 right away!",
        guided: {
          prompt:
            "Five wooden blocks stand in a tidy line, and we slide 1 block gently off the end. Use your take-away-one pattern to tell what 5 − 1 equals.",
          choices: ["4 blocks", "3 blocks", "5 blocks"],
          correct: 0,
          hint: "Taking away 1 moves just one step backward from 5.",
        },
        practice: {
          prompt:
            "Four yellow toy ducks float in a pretend pond, and 2 ducks waddle out onto the grass. Think of your known double for 4 to tell how many ducks stay in the pond.",
          choices: ["1 duck", "2 ducks", "3 ducks"],
          correct: 1,
        },
        sort: {
          prompt:
            "Match each subtraction fact within 5 to the number left over.",
          pairs: [
            ["4 − 0", "Leaves 4"],
            ["3 − 3", "Leaves 0"],
            ["5 − 2", "Leaves 3"],
            ["3 − 1", "Leaves 2"],
          ],
        },
        check: {
          prompt:
            "Three smooth river pebbles rest inside a small dish, and you move 0 pebbles out of the dish. Use your take-away-zero fact to find 3 − 0.",
          choices: ["0 pebbles", "2 pebbles", "3 pebbles"],
          correct: 2,
        },
        reteach:
          "Let's picture subtraction with a train of five snap cubes held right in your hands. Pop off 1 cube from a train of 5 and look: 4 cubes stay snapped together, just one step back from 5. Pop all 4 cubes off a train of 4: your mat holds 0 cubes. Pop 2 off a train of 4: one half leaves and 2 stay behind. Remembering these simple cube snapshots lets you give the take-away answer smoothly at your own pace.",
        transfer: {
          setting: "in the block corner",
          prompt:
            "Noah stacks 5 plastic cups into a small wall, and 3 cups roll softly onto the rug. Use your known partner pair for 5 to tell how many cups are still standing.",
          choices: ["2 cups", "3 cups", "1 cup"],
          correct: 0,
        },
        show: {
          prompt:
            "Use a known pairing from memory to solve 4 − 3 without counting out loose counters one by one. How many remain?",
          choices: ["2 left", "1 left", "3 left"],
          correct: 1,
          rubric: {
            what: "recalled or used a known pairing to solve a subtraction fact within 5 at their own pace without counting all",
            notYet:
              "Counts out objects individually from 1 or selects a number that does not match the take-away fact.",
            partly:
              "Finds the difference within 5 using a known partner pair after one visual reminder of the whole.",
            yes: "Gives, signs, or selects the subtraction answer within 5 from memory or a known pairing at their own pace.",
          },
        },
      },
      {
        partTitle: "Connect Add and Take-Away Pairs Within 5",
        materials: "three-circle number-bond mats, star stickers, and fact-family cards",
        teach:
          "Addition and subtraction facts within 5 live together as best friends in the very same number bond! Look at this triangle card: 5 sits at the top, while 1 and 4 sit in the bottom circles. Those three numbers belong together in four ways: 1 + 4 = 5, 4 + 1 = 5, 5 − 1 = 4, and 5 − 4 = 1. First check the sign — plus puts the two parts together, and minus takes one part away — and then your known bond gives the answer calmly at your own pace.",
        guided: {
          prompt:
            "You already know the number bond where 1 and 3 make 4. Now check the minus sign in 4 − 1. Which partner number stays?",
          choices: ["1 partner", "2 partners", "3 partners"],
          correct: 2,
          hint: "Cover the 1 on your 4-bond card and see which partner sits in the other bottom circle.",
        },
        practice: {
          prompt:
            "A number-bond card shows 5 stars at the top and 4 stars in one bottom circle. Use that known pair to solve 5 − 4 without counting out individual stars.",
          choices: ["1 star", "2 stars", "4 stars"],
          correct: 0,
        },
        sort: {
          prompt:
            "Check each plus or minus sign carefully and match each fact within 5 to its answer.",
          pairs: [
            ["1 + 3", "Equals 4"],
            ["5 − 4", "Equals 1"],
            ["0 + 5", "Equals 5"],
            ["2 − 2", "Equals 0"],
          ],
        },
        check: {
          prompt:
            "You already know the addition fact 3 + 2 = 5. Which take-away fact belongs to that exact same number bond?",
          choices: ["5 − 1 = 4", "5 − 3 = 2", "4 − 2 = 2"],
          correct: 1,
        },
        reteach:
          "Let's pause and check the sign first before choosing a number from our bond card. See the cross sign (+)? That means join both bottom parts to find the top whole: 2 and 3 join to make 5. See the flat dash (−)? That means start with the top whole and cover one bottom part to peek at its partner: cover 3 on the 5 card and 2 peeks right back at you! Looking at the sign first keeps adding and taking away clear and easy.",
        transfer: {
          setting: "at the bookmark table",
          prompt:
            "Priya has 2 pink flower stickers on her paper bookmark and adds 3 yellow flower stickers from her folder. Use your known partner pair for 5 to tell how many flowers are on the bookmark altogether.",
          choices: ["4 flowers", "3 flowers", "5 flowers"],
          correct: 2,
        },
        show: {
          prompt:
            "Check the sign carefully and use what you know by heart within 5: what is the answer to 5 − 0?",
          choices: ["5 remains", "0 remains", "4 remains"],
          correct: 0,
          rubric: {
            what: "used the operation sign and a known fact within 5 to answer mixed addition or subtraction without counting all",
            notYet:
              "Mixes up plus and minus signs or counts every object from 1 without drawing on a known pair within 5.",
            partly:
              "Solves the mixed add-or-subtract fact within 5 after one reminder to check the sign or look at the bond.",
            yes: "Checks the sign and gives, signs, or selects the exact sum or difference within 5 from memory at their own pace.",
          },
        },
      },
    ],
  },

  "casel.k2.self_awareness.feelings": {
    parts: [
      {
        partTitle: "Meet All Five Check-In Symbols",
        materials: "five laminated feeling symbol cards, a soft bunny puppet, and a pocket check-in chart",
        teach:
          "Every morning our bodies carry a feeling inside, and every single feeling is welcome and okay to have. Today our check-in chart shows five feeling symbols: happy, sad, mad, and two new symbols — scared and excited! Look closely at both new cards. The scared card shows wide round eyes, eyebrows lifted high, and hands near the mouth, like when a sudden loud clap startles Bunny. The excited card shows sparkling eyes, a big open grin, and arms raised high, like when Bunny hears it is bubble-blowing day. You can say, sign, point, or tap an AAC button for any of the five symbols — or choose pass whenever you want privacy.",
        guided: {
          prompt:
            "Bunny puppet hears a sudden loud boom of thunder outside the classroom window. Bunny's eyes open wide and Bunny's paws lift near Bunny's chin. Which new check-in symbol matches Bunny's face?",
          choices: [
            "The scared symbol with wide eyes",
            "The happy symbol with a soft smile",
            "The mad symbol with tight brows",
          ],
          correct: 0,
          hint: "Look closely at Bunny's wide eyes and lifted paws. Which card shows that same startled, unsure look?",
        },
        practice: {
          prompt:
            "On the pocket check-in chart, one new picture shows a huge open grin, twinkling eyes, and both arms lifted high in the air. Which symbol card shows that bright, bubbly look?",
          choices: [
            "The sad feeling symbol",
            "The excited feeling symbol",
            "The scared feeling symbol",
          ],
          correct: 1,
        },
        sort: {
          prompt:
            "Match each face clue from the check-in cards to the feeling symbol it represents.",
          pairs: [
            ["Gentle smile and relaxed eyes", "Happy"],
            ["Drooping mouth and shiny tear", "Sad"],
            ["Wide open eyes and pulled-up shoulders", "Scared"],
            ["Huge grin and arms raised high", "Excited"],
          ],
        },
        check: {
          prompt:
            "At morning check-in, Devon feels down because his favorite blue cup cracked at breakfast, and he wonders if he is allowed to place his clip on the sad card. What is true about our five-feeling board?",
          choices: [
            "Only the happy card may be chosen at school",
            "Name clips may only go on happy or excited",
            "All five feeling symbols are welcome every single day",
          ],
          correct: 2,
        },
        reteach:
          "Let's look at our two new feeling symbols side by side so we can tell them apart calmly. Touch the scared card: the eyes open wide, the eyebrows lift up, and the body tucks back a little as if saying, I feel unsure or startled. Now touch the excited card: the eyes look bright too, yet the mouth opens in a big cheerful grin and the arms stretch up tall as if saying, I cannot wait! Looking at both the mouth and the hands helps you spot each symbol clearly.",
        transfer: {
          setting: "at morning circle",
          prompt:
            "Right before a surprise puppet show begins at morning circle, Jada bounces on her cushion with a huge open grin and wiggly hands and wants to show her feeling on the five-face welcome board. Which symbol matches Jada's bouncy grin?",
          choices: [
            "Excited with hands raised",
            "Mad with brows pushed down",
            "Sad with eyes looking down",
          ],
          correct: 0,
        },
        show: {
          prompt:
            "Look across the five check-in symbols resting in a row on the table. One picture shows eyebrows pulled down low, a tight straight mouth, and squeezed hands. Which card shows that face?",
          choices: ["Happy face card", "Mad face card", "Scared face card"],
          correct: 1,
          rubric: {
            what: "recognized and matched the five daily check-in feeling symbols while honoring all feelings as welcome",
            notYet:
              "Points randomly among the five feeling cards without matching facial clues or using the check-in board.",
            partly:
              "Identifies the target feeling symbol among the five cards after one adult cue about the eyes or mouth.",
            yes: "Independently selects, signs, or names the matching symbol from the five check-in cards (happy, sad, mad, scared, excited).",
          },
        },
      },
      {
        partTitle: "Play the Mirror and Photo Feelings Game",
        materials: "unbreakable hand mirrors, feeling-game photo cards, and AAC feeling boards",
        teach:
          "Our faces carry helpful clues about feelings, and a little hand mirror lets us play a gentle feelings game! During the mirror game, you may pick any pretend feeling face to practice — happy, sad, mad, scared, or excited. Watch as I look into my mirror: I curve the corners of my mouth downward, let my shoulders droop softly, and look down toward my lap. Then I look at my five word cards and tap the matching word, sad. Next we look at a game photo, notice the eyes and mouth, and name, sign, or press the matching feeling word on our AAC board.",
        guided: {
          prompt:
            "In the mirror game, Amir practices a strong frown: his eyebrows pull down low toward his nose and his lips press into a tight flat line. Which feeling word matches Amir's mirror face?",
          choices: [
            "The word happy on the mirror mat",
            "The word excited on the mirror mat",
            "The word mad on the mirror mat",
          ],
          correct: 2,
          hint: "Try pulling your own eyebrows down low and pressing your lips tight. Which word matches that strong frown?",
        },
        practice: {
          prompt:
            "During the photo game, Chloe holds up a snapshot of her face showing a soft gentle smile, relaxed cheeks, and calm bright eyes. Which word on her AAC board matches the face in that snapshot?",
          choices: [
            "Happy on the AAC board",
            "Scared on the AAC board",
            "Sad on the AAC board",
          ],
          correct: 0,
        },
        sort: {
          prompt:
            "Match each pretend mirror-game face pose to the feeling word card that describes it.",
          pairs: [
            ["Corners of mouth curved gently upward", "Happy word card"],
            ["Brows pulled low and lips pressed tight", "Mad word card"],
            ["Eyes opened wide and chin tucked back", "Scared word card"],
            ["Big joyful grin and lifted cheeks", "Excited word card"],
          ],
        },
        check: {
          prompt:
            "You look at a mirror-game photo and see wide-open eyes, so you pause to decide whether the photo shows scared or excited. Which other clue on the face helps you tell those two feelings apart?",
          choices: [
            "The color of the shirt shown in the photo",
            "Whether the mouth has a joyful grin or a worried gasp",
            "How many classroom chairs sit behind the table",
          ],
          correct: 1,
        },
        reteach:
          "Whenever a mirror face or game photo feels tricky to name, check two spots in calm order: eyes first, then mouth. Look at the eyes in the mirror or photo — are the brows relaxed, drooping, pulled down low, or lifted wide? Next look at the mouth — is it curving softly up, turning down, pressed tight, or open wide in a cheer or gasp? Putting those two clues together helps you sign, say, or tap the matching feeling word with confidence.",
        transfer: {
          setting: "in the reading nook",
          prompt:
            "In the cozy reading nook, you and a partner open a picture book to a page showing a bear cub whose shoulders slump, lower lip trembles, and tear rolls down one cheek. Which feeling label matches the bear cub's face?",
          choices: [
            "The bear cub looks excited",
            "The bear cub looks happy",
            "The bear cub looks sad",
          ],
          correct: 2,
        },
        show: {
          prompt:
            "In the photo feelings game, a snapshot shows a child with wide eyes, eyebrows pulled high, and both hands tucked near their chest after seeing a giant spider puppet. Which feeling label matches that photo?",
          choices: [
            "Scared matches the snapshot",
            "Happy matches the snapshot",
            "Mad matches the snapshot",
          ],
          correct: 0,
          rubric: {
            what: "matched a mirror face or feelings-game photo to its feeling word using speech, sign, pointing, or AAC",
            notYet:
              "Looks at the mirror or game photo without connecting facial clues to one of the five feeling words.",
            partly:
              "Names, signs, or selects the matching feeling word after the adult points to the eyes or mouth in the mirror or photo.",
            yes: "Independently names, signs, points to, or uses AAC to match a mirror face or photo to the right feeling word.",
          },
        },
      },
      {
        partTitle: "Share My Feeling at Daily Check-In",
        materials: "daily check-in boards with five feeling pockets, name clips, and body-clue cards",
        teach:
          "Before picking a symbol at daily check-in, we can take one slow breath and notice how our own body feels inside. A cozy warm belly and easy smile might tell us happy. Heavy droopy eyes and wanting a quiet hug might tell us sad. Hot cheeks and tightly squeezed fists might tell us mad. A fast thumping heartbeat and wanting to stay close to a grown-up might tell us scared. Bouncy feet and bubbly tummy butterflies might tell us excited! At daily check-in, you choose whichever of the five symbols fits YOU — or choose pass — because every feeling is safe and never graded.",
        guided: {
          prompt:
            "At morning check-in, Nora notices her feet feel bouncy and her tummy feels bubbly because her grandma is picking her up after school. She wants to share her feeling quietly on the pocket chart. Which action shows Nora's feeling?",
          choices: [
            "Place her name clip in the sad pocket",
            "Place her name clip in the excited pocket",
            "Leave her name clip hidden inside her cubby",
          ],
          correct: 1,
          hint: "Notice how Nora feels bouncy and bubbly about a special visit. Which of the five pockets fits that feeling?",
        },
        practice: {
          prompt:
            "Eli arrives after a loud windy storm, notices his heart thumping fast and his shoulders hunched up close to his ears, and wants to check in using his communication tablet. Which button helps Eli share that feeling?",
          choices: [
            "Tap the happy button on his tablet",
            "Tap the mad button on his tablet",
            "Tap the scared button on his tablet",
          ],
          correct: 2,
        },
        sort: {
          prompt:
            "Match each inside body clue to the daily check-in card a child might choose.",
          pairs: [
            ["Warm calm chest and easy smile", "Happy check-in card"],
            ["Heavy tired eyes and wanting a hug", "Sad check-in card"],
            ["Hot cheeks and tightly squeezed fists", "Mad check-in card"],
            ["Bouncy feet and bubbly energy", "Excited check-in card"],
          ],
        },
        check: {
          prompt:
            "During morning check-in, Sam feels sad because his dog is at the vet, and Sam is not ready to talk out loud about it yet. Which respectful choice still lets Sam use daily check-in comfortably?",
          choices: [
            "Point quietly to the sad card or pick the pass card",
            "Pick the happy card so nobody notices the real feeling",
            "Stay silent and hope someone guesses the feeling later",
          ],
          correct: 0,
        },
        reteach:
          "Daily check-in is a calm two-step routine you can always do at your own pace. Step one: take one gentle breath and check one clue inside your face or body — relaxed, heavy, hot and tight, jumpy, or bouncy. Step two: point to, sign, say, tap on AAC, or clip your name beside one of the five feeling symbols — happy, sad, mad, scared, or excited — or choose the pass card or check in for a plush buddy whenever you want privacy. Every single feeling belongs on our board.",
        transfer: {
          setting: "after recess",
          prompt:
            "Omar walks inside from recess with tightly clenched fists and warm red cheeks because his turn on the swing ended before he felt ready. He wants to use the hallway check-in board to let a teacher know how his body feels. Which choice matches Omar's clues?",
          choices: [
            "Slide his clip to happy",
            "Slide his clip to mad",
            "Slide his clip to excited",
          ],
          correct: 1,
        },
        show: {
          prompt:
            "After taking a quiet breath at morning check-in, Lily notices her body feels steady, cozy, and smiling gently inside and wants to choose one of the five symbols on the chart. Which choice matches Lily's calm cozy clues?",
          choices: [
            "Pick scared on the chart",
            "Pick sad on the chart",
            "Pick happy on the chart",
          ],
          correct: 2,
          rubric: {
            what: "used the five-symbol check-in routine to communicate a feeling with words, signs, pointing, AAC, or pass",
            notYet:
              "Does not engage with the five feeling symbols or pass option even after the adult models check-in.",
            partly:
              "Selects among the five check-in symbols (or chooses pass/buddy check-in) after one gentle adult reminder.",
            yes: "Independently chooses among the five feeling symbols (or respectfully uses pass) via speech, sign, pointing, or AAC; all personal feelings are affirmed.",
          },
        },
      },
    ],
  },
};
