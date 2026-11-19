/**
 * K12-9 Wave 1 skill lessons: Executive Function (Grades 1–2, Compass).
 *
 * Covers all 26 Grade 1 and Grade 2 executive-function skills with warm,
 * concrete, neurodiversity-affirming instruction on checklists, routines,
 * flexible transitions, working memory, organizing supplies, time awareness,
 * and asking for help (never punitive, never speed-scored).
 */

export const lessons = {
  // ===========================================================================
  // GRADE 1 (13 skills)
  // ===========================================================================

  "aivo.executive-function.1.follow-changed-rule": {
    materials: "colored shape cards, two sorting hoops, and a flip-over rule sign",
    teach:
      "When we play a sorting or movement game, sometimes the rule flips in the middle of the fun! First we might sort blocks by color, and then the rule sign flips to sort by shape instead. Before taking your next turn after a practice round, pause and look at the new rule card so your hands follow what counts right now. You can also point, sign, or tap a 'new rule' AAC button to tell yourself what changed.",
    guided: {
      prompt:
        "In Round 1, the class sorted blocks by color. Now the rule sign flips to show a big block and a small block, and everyone finished one practice turn. Where should you place a big blue block next?",
      choices: [
        "In the big-block hoop",
        "In the blue-block hoop",
        "Back inside the storage shelf",
      ],
      correct: 0,
      hint: "Look at the flipped rule sign to see whether size or color is the active rule now.",
    },
    practice: {
      prompt:
        "During a classroom rhythm game, Round 1 meant clapping whenever a drum tapped. After one practice turn with a new picture card, a drum tap now means waving both hands overhead. The drum taps once—what should Maya do?",
      choices: [
        "Clap both hands like in Round 1",
        "Lift and wave both hands for the updated cue",
        "Wait for a triangle chime before moving",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each game moment to the rule check or action that fits it best.",
      pairs: [
        ["First rule sign shows red and yellow dots", "Sort cards by color"],
        ["Flipped rule sign shows stars and circles", "Sort cards by shape"],
        ["A red star appears after the rule flips", "Place it in the star hoop"],
        ["You feel unsure which rule is active", "Point to the flipped rule sign"],
      ],
    },
    check: {
      prompt:
        "Leo played a sorting game where tall animals went left and short animals went right. Then the rule card changed to animals with wings versus animals with paws, and the group finished one practice turn. Where should Leo place a tall owl next?",
      choices: [
        "On the tall-animal side from Round 1",
        "Underneath the wooden table",
        "On the animals-with-wings side",
      ],
      correct: 2,
    },
    reteach:
      "Switching rules can feel surprising when your hands still remember the first way to play! Try a calm two-beat pause before your turn: first place the old rule card face down so it stays out of sight, then point to or tap the new rule picture on your board or AAC device. Naming just one clue word—like 'wings' or 'big'—helps your brain switch tracks smoothly.",
    transfer: {
      setting: "Music circle rhythm",
      prompt:
        "At music circle, Round 1 asked players to tap knees on loud beats and pat shoulders on soft beats. Now the picture board changes so loud beats mean tapping wooden sticks and soft beats mean shaking egg shakers, and everyone completed one practice beat. A loud beat sounds next—what fits the updated rule?",
      choices: [
        "Tap the wooden sticks together",
        "Pat shoulders the Round 1 way",
        "Set the wooden sticks on the shelf",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "In a beanbag toss, Round 1 sent striped bags into the basket and plain bags onto the mat. For Round 2, the flipped rule card sends heavy bags to the basket and light bags to the mat, and Nora finished her practice turn. She picks up a light striped bag—where does it go now?",
      choices: [
        "Into the basket because of its stripes",
        "Onto the mat because it feels light",
        "Back in the hallway cubby until tomorrow",
      ],
      correct: 1,
      rubric: {
        what: "Follow a changed game rule after one practice round",
        notYet:
          "Continues using the previous game rule across turns even when the updated rule sign is displayed.",
        partly:
          "Follows the updated game rule on one turn after a gentle pointer toward the flipped rule card.",
        yes: "Checks the revised rule sign independently, follows it across two turns, and uses pointing, sign, or AAC to show what changed.",
      },
    },
  },

  "aivo.executive-function.1.two-folder-sort": {
    materials: "a green Finished folder, a yellow Still Working folder, and three sample activity sheets",
    teach:
      "When work time wraps up, some pages are complete while other pages still have parts waiting for later. Using two clearly labeled folders keeps every piece safe and easy to spot! Our green 'Finished' folder holds work that has every required step complete, and our yellow 'Still Working' folder holds pages with blank spaces or extra pieces to finish next time. Looking closely at the page tells us its next action.",
    guided: {
      prompt:
        "Eli wrote his name on his science sheet and colored all five life-cycle pictures cleanly from start to finish. Which labeled folder matches this paper's next action?",
      choices: [
        "Yellow Still Working folder",
        "Green Finished folder",
        "Library book return bin",
      ],
      correct: 1,
      hint: "Check whether Eli still has blank boxes left or whether every required part is already done.",
    },
    practice: {
      prompt:
        "Priya began a four-panel comic strip and drew scenes in the first two boxes before cleanup chime rang. Boxes three and four are still empty for tomorrow. Where should Priya file her comic strip?",
      choices: [
        "Inside the Finished turn-in folder",
        "Inside her jacket pocket",
        "Inside the Still Working folder",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each classroom paper to the labeled folder where it belongs.",
      pairs: [
        ["Pattern sheet with all six rows complete and name on top", "Finished folder"],
        ["Story map with two empty boxes waiting for tomorrow", "Still Working folder"],
        ["Leaf rubbing glued, labeled, and ready to share", "Finished folder"],
        ["Paper collage missing three shapes to glue later", "Still Working folder"],
      ],
    },
    check: {
      prompt:
        "Sam inspects his weekly weather chart. Monday and Tuesday have sun stickers, while Wednesday and Thursday are still blank because those days have not arrived yet. Why does Sam slide the chart into the Still Working folder?",
      choices: [
        "Two days on the chart still need stickers later in the week",
        "Every box on the chart is completely filled already",
        "Weather charts never belong inside any labeled folder",
      ],
      correct: 0,
    },
    reteach:
      "If you ever pause and wonder which folder fits a paper, run a slow two-finger scan from the top of the page to the bottom. Look for any empty box, unglued piece, or missing name line—one unfinished spot is your clue for the yellow 'Still Working' folder! When every required part on the page is complete, slide it proudly into the green 'Finished' folder.",
    transfer: {
      setting: "Art studio trays",
      prompt:
        "In the art room, completed clay tiles rest on the 'Ready for Display' tray and tiles that still need glaze next class rest on the 'Continue Next Time' tray. Jonah shaped his fish tile and plans to paint blue scales next week. Which tray fits Jonah's tile?",
      choices: [
        "The Ready for Display tray",
        "The Continue Next Time tray",
        "The clean paintbrush drying rack",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Tessa checks three papers at her workspace: a finished butterfly drawing with her name, a word-search with four words left to circle, and a folded card she only decorated on the cover. How should Tessa file them?",
      choices: [
        "Place all three pieces inside Finished so they stay together",
        "Leave the unfinished pages loose beside her chair",
        "Put the butterfly in Finished and the word-search and card in Still Working",
      ],
      correct: 2,
      rubric: {
        what: "File finished and unfinished work into labeled folders",
        notYet:
          "Places finished and unfinished pages into folders without checking for blank or incomplete sections.",
        partly:
          "Files two of three familiar pieces accurately and identifies one completion clue after a prompt.",
        yes: "Inspects three work pieces, files each into Finished or Still Working, and points or uses AAC to explain a placement.",
      },
    },
  },

  "aivo.executive-function.1.two-minute-desk-reset": {
    materials: "a laminated picture tidy-up guide, a crayon cup, a scissor caddy, and a labeled paper tray",
    teach:
      "After a hands-on activity, our table can hold scraps, markers, and open folders. A picture tidy-up guide turns resetting a workspace into small, calm steps you can follow at your own steady pace—never a race or timer stress! Picture 1 shows recycling paper scraps, Picture 2 shows returning tools to labeled cups, and Picture 3 shows comparing your clear table with the 'Ready Workspace' photo so it is set for the next job.",
    guided: {
      prompt:
        "Devon's three-picture tidy-up guide shows: 1. Put scraps in the blue bin, 2. Return crayons to the cup, 3. Tuck folder into the bin. Devon recycled his scraps and placed all crayons in the cup. What does the guide show next?",
      choices: [
        "Dump the crayon cup onto the mat",
        "Cut more paper scraps for the table",
        "Tuck the folder into its labeled bin",
      ],
      correct: 2,
      hint: "Slide your finger to Picture 3 on Devon's tidy-up guide to see the final reset step.",
    },
    practice: {
      prompt:
        "After building paper puppets, Ava compares her desk with the Ready Workspace photo card. The photo shows capped glue sticks inside the bin and a clear tabletop, while Ava spots one uncapped glue stick near her elbow. What should Ava do?",
      choices: [
        "Snap the lid on and place the glue stick in its labeled bin",
        "Roll the open glue stick underneath her chair",
        "Leave the lid off on the desk for tomorrow",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each item left on the workspace to its labeled home on the picture tidy-up guide.",
      pairs: [
        ["Snipped paper corners", "Blue recycling bin"],
        ["Orange and purple colored pencils", "Labeled pencil cup"],
        ["Half-done science booklet", "Desk folder pocket"],
        ["Clear plastic ruler", "Math tools caddy"],
      ],
    },
    check: {
      prompt:
        "Mateo put away his markers and scraps, then held the Ready Workspace photo beside his spot to compare. His stool is still sticking far into the walkway, while the photo shows the stool tucked under the table. What did checking the guide help Mateo catch?",
      choices: [
        "That he should take his markers back out",
        "That tucking in his stool finishes the workspace reset",
        "That he should move his folder to another table",
      ],
      correct: 1,
    },
    reteach:
      "A cluttered tabletop can look huge when you stare at everything all at once. Slide a blank bookmark over Pictures 2 and 3 on your tidy-up guide so you only look at one tiny job at a time! When that spot matches the picture, slide the cover down for the next picture. You can do each action yourself or use pointing, sign, or AAC to direct a partner at a comfortable, untimed pace.",
    transfer: {
      setting: "Kitchen snack counter",
      prompt:
        "At home, a picture card by the sink shows how to reset the counter after making toast: 1. Close the bread bag clip, 2. Place plate in sink, 3. Wipe crumbs with a damp cloth. Kai closed the bread clip and set his plate in the sink. What finishes his counter reset?",
      choices: [
        "Open a second bread bag on the counter",
        "Stack clean dishes into the sink",
        "Wipe the crumbs using the damp cloth",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Before heading to story rug, Omar works through his workspace guide: clear scraps, cap markers, file notebook, and compare table to the Ready photo. Which final action confirms Omar's desk is ready for the next activity?",
      choices: [
        "Checking his cleared table against the Ready photo to catch any leftover tool",
        "Stacking extra art bins onto the middle of his desk",
        "Walking away from the desk without glancing at the guide",
      ],
      correct: 0,
      rubric: {
        what: "Reset a workspace steadily using a picture checklist",
        notYet:
          "Leaves multiple tools or paper scraps on the workspace without referring to the picture tidy-up guide.",
        partly:
          "Returns most supplies using the guide and compares the finished table to the photo after one cue.",
        yes: "Follows the untimed picture guide, returns tools to labeled homes or directs a partner, and compares the result to the guide.",
      },
    },
  },

  "aivo.executive-function.1.follow-four-step-plan": {
    materials: "a four-picture craft plan strip and a sliding clothespin marker",
    teach:
      "A four-step project has more actions than we want to juggle in our head all at once, so we use a sliding clip or button marker to hold our place! At the beginning, the clip sits on Picture 1. We complete Picture 1 fully before sliding the clip down to Picture 2, then Picture 3, then Picture 4. Moving the marker only after an action is truly done shows us our exact next step anytime we look up.",
    guided: {
      prompt:
        "Zara's four-step bean-cup plan shows: 1. Write name on cup, 2. Scoop soil, 3. Press in two seeds, 4. Add a spoonful of water. Her clip sits on Step 2 and she just finished scooping soil. Where should Zara move her clip?",
      choices: [
        "Down to Step 3 so she sees the next action",
        "Straight to Step 4 before planting any seeds",
        "Off the strip and into her backpack",
      ],
      correct: 0,
      hint: "Since Step 2 is finished, slide the clip one box down to the very next picture.",
    },
    practice: {
      prompt:
        "Theo is building a paper lantern with a four-picture plan: 1. Fold paper, 2. Draw four lines, 3. Snip along the lines, 4. Tape into a cylinder. His clip sits on Step 3, and he has NOT snipped the lines yet. Should Theo slide his clip to Step 4 now?",
      choices: [
        "Yes, move the clip ahead before touching scissors",
        "No, leave the clip on Step 3 until the snipping is finished",
        "Move the clip back to Step 1 and fold a second paper",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each clip position on a four-step snack plan (1. Wash hands, 2. Take napkin, 3. Scoop apple slices, 4. Sit at table) to the action happening right now.",
      pairs: [
        ["Clip sits on Step 1", "Wash hands at the sink"],
        ["Clip sits on Step 2", "Pick up one napkin"],
        ["Clip sits on Step 3", "Scoop apple slices into bowl"],
        ["Clip sits on Step 4", "Carry bowl to the snack table"],
      ],
    },
    check: {
      prompt:
        "Mina paused to answer a friend's question during bookmark making. When she looks back at her four-step strip, her star magnet sits on Step 3: 'Punch one hole at the top.' What does the magnet tell Mina?",
      choices: [
        "She must throw away her bookmark and begin again",
        "Her bookmark already has all four steps complete",
        "Her next action is punching one hole at the top",
      ],
      correct: 2,
    },
    reteach:
      "Four steps feel much lighter when you track them one box at a time! Try placing a tiny green token over each finished box while your clothespin points to the box you are doing right now. Remember the marker rule: finish the action, THEN slide the clip! Pointing to the marked step or tapping its picture on AAC lets you—and any partner—see the next step right away.",
    transfer: {
      setting: "Morning arrival cubby",
      prompt:
        "Inside Noah's cubby hangs a four-step arrival strip: 1. Hang coat, 2. Place lunchbox in bin, 3. File home folder, 4. Choose a quiet book. Noah hangs his coat and slides his magnet from Step 1 to Step 2. Which job comes next?",
      choices: [
        "Place his lunchbox in the bin",
        "Choose a quiet book right away",
        "Take his coat back off the hook",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Elena follows a four-step card plan: 1. Fold cardstock, 2. Glue three shapes, 3. Write a kind message, 4. Sign her name. She folded the card and glued three shapes, sliding her clip after each finished job. Where should her clip sit now?",
      choices: [
        "On Step 2 while gluing extra triangles",
        "On Step 3 while writing her kind message",
        "On Step 4 while tucking the blank card away",
      ],
      correct: 1,
      rubric: {
        what: "Follow a four-step visual plan with a moving place marker",
        notYet:
          "Moves the place marker ahead before completing steps or skips pictures on the four-step strip.",
        partly:
          "Completes all four visual steps in order with one reminder to move the marker only after a step finishes.",
        yes: "Performs or directs all four steps in order, slides the marker only after completing each action, and identifies the next step.",
      },
    },
  },

  "aivo.executive-function.1.pick-task-materials": {
    materials: "a mixed supply bin, a picture supply list for a paper puppet, and a personal work tray",
    teach:
      "A classroom supply shelf holds tons of interesting tools—glue sticks, rulers, magnifying glasses, yarn, clay, and wooden blocks! Grabbing everything in sight crowds our workspace and makes our job harder. Instead, we check our picture supply list first and take ONLY the items that match the pictures. Leaving extra supplies neatly in the box keeps our table clear and shares tools with classmates.",
    guided: {
      prompt:
        "The picture checklist for making a paper-bag puppet shows three items: a paper bag, googly eyes, and a glue stick. The mixed supply box holds paper bags, googly eyes, glue sticks, watercolors, and wooden blocks. Which item stays in the supply box?",
      choices: [
        "The glue stick",
        "The wooden blocks",
        "The paper bag",
      ],
      correct: 1,
      hint: "Look closely at the three-picture list to spot which item is not needed for this puppet.",
    },
    practice: {
      prompt:
        "Ben is making a folded sailboat. His picture plan shows three icons: a blue square, a yellow wax crayon, and masking tape. Inside the mixed caddy sit blue squares, yellow crayons, masking tape, modeling clay, and a stapler. Which bundle belongs on Ben's work mat?",
      choices: [
        "Modeling clay, stapler, and blue paper",
        "Every single item inside the mixed caddy",
        "Blue paper square, yellow crayon, and masking tape",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each item from the mixed shelf for a paper collage whose picture checklist shows safety scissors, colored strips, and glue.",
      pairs: [
        ["Safety scissors", "Take to work mat"],
        ["Colored paper strips", "Take to work mat"],
        ["Toy stethoscope", "Leave in supply box"],
        ["Plastic sand shovel", "Leave in supply box"],
      ],
    },
    check: {
      prompt:
        "Carla needs to measure and draw a straight road on her paper town. Her picture checklist lists a ruler and a pencil, while the bin also holds foam dice and feathers. What should Carla do with the foam dice?",
      choices: [
        "Leave the foam dice in the supply box because they are not on her list",
        "Pile the foam dice onto her drawing paper just in case",
        "Swap her pencil for the foam dice",
      ],
      correct: 0,
    },
    reteach:
      "Choosing tools from a mixed bin gets super calm with 'Point and Match.' Point to Picture 1 on your checklist, pick up that one matching item, and lay it on your tray. Then point to Picture 2 and match it. If a fun toy catches your eye and is NOT on your card, give it a friendly wave and tap or say 'stays in the box' so your mat holds just what helps this job!",
    transfer: {
      setting: "Science leaf table",
      prompt:
        "At the nature shelf, the picture list for inspecting oak leaves shows two items: a hand lens and an observation notebook. The same shelf holds paint smocks, jump ropes, and measuring spoons. Which pair should Sofia bring to her seat?",
      choices: [
        "Paint smocks and jump ropes",
        "Hand lens and observation notebook",
        "Measuring spoons and jump ropes",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Owen is crafting a paper rocket whose picture checklist shows a cardboard tube, silver foil, and tape. On his tray he placed a cardboard tube, silver foil, tape, and a pair of maracas. Checking his picture plan, which object should Owen return to the supply box?",
      choices: [
        "The cardboard tube",
        "The silver foil",
        "The pair of maracas",
      ],
      correct: 2,
      rubric: {
        what: "Select only needed supplies from a mixed set using a picture checklist",
        notYet:
          "Brings several irrelevant items from the mixed supply box to the workspace without consulting the picture list.",
        partly:
          "Collects needed tools using the picture checklist and returns an extra item when invited to recheck.",
        yes: "Uses the picture plan to choose only needed tools and identifies an irrelevant item that stays in the box.",
      },
    },
  },

  "aivo.executive-function.1.find-one-error": {
    materials: "a three-box visual check card, colored pattern strips, and sample finished drawings",
    teach:
      "Even careful builders and grown-up authors miss a small detail now and then! Before turning in our finished piece, we become friendly 'Detail Detectives' using a short picture checklist. We compare one checklist box at a time against our page: Is my name written? Does the pattern repeat cleanly? Did I include all parts? Spotting a mismatch before turning work in lets us repair it calmly and feel proud!",
    guided: {
      prompt:
        "Hannah checks her bead pattern against a three-box guide: 1. Name on top, 2. Red-blue-red-blue pattern, 3. Four beads glued. She wrote 'Hannah' on top and glued four beads: red, blue, red, red. Which box does not match yet?",
      choices: [
        "Writing her name on top",
        "Gluing four total beads",
        "Following the red-blue-red-blue pattern",
      ],
      correct: 2,
      hint: "Look closely at the fourth bead Hannah glued and compare it with red-blue-red-blue.",
    },
    practice: {
      prompt:
        "Luis compares his completed ladybug drawing to his short checklist: 1. Six legs drawn, 2. Dots on wings, 3. Name at bottom. His ladybug has dots on its wings and 'Luis' at the bottom, and he counts five legs. What repair fixes the mismatch?",
      choices: [
        "Draw one more leg so the ladybug has six legs",
        "Erase his name from the bottom edge",
        "Color over every dot on the ladybug's wings",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each draft work piece to the one checklist repair it needs before turning in.",
      pairs: [
        ["Sentence 'The pup ran' has no ending dot", "Add a period at the end"],
        ["Completed math sheet has a blank name line", "Write name on the top line"],
        ["Triangle-square-triangle-triangle pattern row", "Swap the last shape to a square"],
        ["Three-tree forest drawing showing only two trees", "Draw one more tree"],
      ],
    },
    check: {
      prompt:
        "Jade checks her thank-you card against a three-picture list: 1. Drawing on front, 2. Friendly note inside, 3. Star sticker on back. She sees a rainbow on the front and 'Thank you!' inside, while the back cover is completely blank. What did Jade's checklist reveal?",
      choices: [
        "The rainbow drawing should be erased",
        "The back cover still needs its star sticker",
        "The inside note needs fewer kind words",
      ],
      correct: 1,
    },
    reteach:
      "Checking an entire page all at once can make little mismatches hide in plain sight! Try 'Finger Hop': touch Box 1 on your checklist, then hop your finger to that exact detail on your paper. Match? Smile and hop to Box 2! When your finger finds a spot that does not match yet, celebrate your sharp detective eyes and repair it or use sign/AAC to direct a partner to help fix it.",
    transfer: {
      setting: "Block bridge blueprint",
      prompt:
        "In the block corner, a blueprint photo shows a bridge with two tall pillars, one flat roof board, and a yellow flag on top. Amir builds two tall pillars and adds the flat roof board, then checks the photo before sharing. What one piece should Amir add to match the blueprint?",
      choices: [
        "Take down one of the tall pillars",
        "Slide off the flat roof board",
        "Set the yellow flag on top of the bridge",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Maya wrote a caption under her pet sketch: 'my cat naps.' Her three-box checklist asks for: 1. Capital starting letter, 2. Spaces between words, 3. Ending mark. Which repair fixes the one mismatch before Maya turns it in?",
      choices: [
        "Change the lowercase m in 'my' to a capital M",
        "Erase the period after the word 'naps'",
        "Squish 'cat' and 'naps' together with no space",
      ],
      correct: 0,
      rubric: {
        what: "Locate and repair one mismatch in work using a simple checklist",
        notYet:
          "Turns in work without comparing details against the visible checklist items.",
        partly:
          "Identifies the mismatched part after an adult points toward the relevant checklist line.",
        yes: "Compares work against the checklist independently, spots one real mismatch, and repairs or directs the fix.",
      },
    },
  },

  "aivo.executive-function.1.midtask-thumb-check": {
    materials: "three check-in cards (On Plan, Need Help, Change Plan) and a visual star cue",
    teach:
      "Halfway through an activity, we pause for a quick check-in—never to judge anyone's facial expression or mood, only to see whether our work plan still fits! We can show a thumb signal or point to an AAC or picture card: 'On Plan' means our steps are cruising along, 'Need Help' means we want a hand or clarification, and 'Change Plan' means we want a different tool, spot, or break. Checking in midway gets support right when it helps most.",
    guided: {
      prompt:
        "Halfway through cutting collage shapes, the star check-in cue lights up. Kenji's scissors keep jamming shut so he cannot cut Step 2. Which check-in card matches Kenji's step right now?",
      choices: [
        "Need Help or Change Plan to swap for working scissors",
        "On Plan because the scissors are cutting smoothly",
        "Tuck the unfinished collage away without letting anyone know",
      ],
      correct: 0,
      hint: "When a tool stops working well, asking for help or changing tools gets your plan rolling again.",
    },
    practice: {
      prompt:
        "During block pattern building, the mid-task chime rings gently. Chloe built Rows 1 and 2 just like her card and knows how to build Row 3 next. Which check-in symbol matches Chloe's current step?",
      choices: [
        "Change Plan to leave the block mat early",
        "On Plan so she can keep building Row 3",
        "Need Help to take apart Rows 1 and 2",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each mid-task moment to the check-in card that fits the learner's plan.",
      pairs: [
        ["Steps 1 and 2 are complete and Step 3 is clear", "On Plan card"],
        ["Glue bottle nozzle is clogged and stuck", "Need Help card"],
        ["Hallway noise feels loud; headphones would help", "Change Plan card"],
        ["Step 2 direction has an unfamiliar word", "Need Help card"],
      ],
    },
    check: {
      prompt:
        "At the mid-task star cue, Leo taps his 'Need Help' AAC button and then points to Step 2 on his folding paper where the crease looks confusing. Why is Leo's check-in so effective?",
      choices: [
        "Because it shows Leo should stop folding paper forever",
        "Because it grades how cheerful Leo looks today",
        "Because it points straight to the step where a quick hand will help",
      ],
      correct: 2,
    },
    reteach:
      "Picture the mid-task check-in like a friendly dashboard light on a bike! Nobody grades your smile or mood—you just tap or hold up the card that tells us how the plan is rolling: 'On Plan' (keep pedaling), 'Need Help' (ask a helper for a hand), or 'Change Plan' (try a fresh tool, seat, or break). Pointing to the step you are on makes your signal super clear!",
    transfer: {
      setting: "School garden beds",
      prompt:
        "Halfway through planting marigolds in the garden bed, the teacher holds up the check-in board. Mia notices her plastic scoop cracked while digging hole number three. Which signal and action fit best?",
      choices: [
        "Show Need Help and request a sturdy garden scoop",
        "Show On Plan and keep digging with the cracked scoop",
        "Walk inside the building without signaling anyone",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Halfway through quiet writing time, the check-in icon lights up on the screen. Gabe sits beside a buzzing fish-tank pump and wants to move to the carpet with a clipboard so he can finish his sentence. Which response uses the check-in well?",
      choices: [
        "Stay beside the buzzing pump staring at the blank paper",
        "Show Change Plan and indicate moving to the carpet with a clipboard",
        "Show On Plan even though the buzzing makes focusing hard",
      ],
      correct: 1,
      rubric: {
        what: "Use a mid-task check-in symbol to show whether the plan fits or needs an adjustment",
        notYet:
          "Continues without checking in at the cue or selects a symbol disconnected from the current work step.",
        partly:
          "Selects an accurate check-in card at the cue and links it to the active step with one verbal or visual prompt.",
        yes: "Selects On Plan, Need Help, or Change Plan at the cue, links it to the current step, and continues or requests the adjustment.",
      },
    },
  },

  "aivo.executive-function.1.ready-checklist-start": {
    materials: "a posted Ready-to-Start picture strip, wobble cushion, clipboard, headphones, and task folders",
    teach:
      "Starting work feels calm and doable when we check our setup first! Every body learns best in its own comfortable working position—some learners choose a chair, others stand at a tall table, sit on a wobble cushion, use an adaptive seat, or lean on a rug with a clipboard. Our Ready-to-Start checklist has three gentle checks: 1. Comfortable body spot and access supports ready, 2. Directions and tools within reach, 3. Touch Step 1 and begin!",
    guided: {
      prompt:
        "The posted Ready-to-Start chart shows: 1. Comfortable working position and supports, 2. Directions and tools out, 3. Begin Step 1. Ravi chooses to stand at the slant desk with his pencil and paper set right in front of him. Is Ravi ready for Step 1?",
      choices: [
        "No, because every student must sit still in a wooden chair",
        "No, because he needs to put his paper away first",
        "Yes, standing is a valid working position and his materials are ready",
      ],
      correct: 2,
      hint: "Standing, adaptive seating, wobble cushions, and clipboards are all welcome working positions!",
    },
    practice: {
      prompt:
        "Before starting a picture-sorting sheet, Layla checks the Ready-to-Start strip. She puts on her noise-reducing headphones and gets cozy on a floor cushion with her clipboard, while her sorting sheet and glue stick are still inside her backpack. What should Layla do next?",
      choices: [
        "Pull out her sorting sheet and glue stick so her materials are ready",
        "Take off her headphones even though they keep the room calm for her",
        "Trade her floor cushion for a hard stool she dislikes",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each step on the Ready-to-Start checklist to a helpful preparation choice.",
      pairs: [
        ["Check 1: Comfortable working spot", "Choose a chair, wobble stool, standing counter, or rug"],
        ["Check 2: Access supports nearby", "Set AAC tablet or headphones within easy reach"],
        ["Check 3: Directions and tools out", "Open folder and place pencil beside directions"],
        ["Check 4: Take the first work step", "Point to Box 1 and begin or direct a partner"],
      ],
    },
    check: {
      prompt:
        "Ms. Park displays picture directions for sorting smooth and bumpy shells. Omar checks the Ready strip, sets his shell tray and sorting mat on his wheelchair lap tray, and points to Picture 1. What is Omar ready to do now?",
      choices: [
        "Sit waiting until an adult sorts the shells for him",
        "Begin sorting the first shell right away",
        "Push the shell tray back onto the science shelf",
      ],
      correct: 1,
    },
    reteach:
      "Getting started can feel like the trickiest part of any job, so we turn starting into three easy wins! First check in with your body: 'Which spot feels steady—chair, standing desk, cushion, or adaptive seat?' Second check your reach: 'Are my directions, AAC or headphones, and supplies right here?' Third give Step 1 a tiny tap with your finger—boom, you are off and rolling!",
    transfer: {
      setting: "Home reading nook",
      prompt:
        "At home, Tessa wants to work on her word-building tiles. She checks her Ready strip: soft beanbag seat, lap desk on her knees, letter tiles in a shallow bowl, and picture directions propped beside her. Why is Tessa set up to start smoothly?",
      choices: [
        "She hid the picture directions under the couch",
        "She chose a stiff seat that makes her wiggle uncomfortably",
        "Her body is comfortable and her tools and directions are right within reach",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Before making a color-pattern strip, Mateo settles comfortably into his favorite wobble seat and opens his picture directions, then sees the crayon basket is still across the room. Using the Ready-to-Start checklist, what should Mateo do next?",
      choices: [
        "Bring the crayon basket to his spot, then start Step 1",
        "Trace patterns with an empty hand without getting crayons",
        "Close his directions folder and skip the pattern strip",
      ],
      correct: 0,
      rubric: {
        what: "Prepare a comfortable working position and materials using a ready checklist",
        notYet:
          "Remains at the workspace without locating directions, gathering materials, or beginning the first action.",
        partly:
          "Prepares a workable position and tools from the checklist, needing one prompt to take Step 1.",
        yes: "Uses the ready checklist to set a comfortable position and materials, locates directions, and starts or directs Step 1.",
      },
    },
  },

  "aivo.executive-function.1.restart-after-break": {
    materials: "a bright arrow bookmark clip, a learner-chosen visual bar timer, and an unfinished puzzle mat",
    teach:
      "Taking a water break, movement break, or quiet sensory break helps our brain stay fresh! Before pausing an unfinished task, we leave our own 'Return Marker'—like a bright clothespin or sticky arrow—right on the next step waiting for us. When our chosen visual cue or gentle chime signals break is finished, we return at a calm pace, spot our arrow marker, and restart right where we paused—or ask for an adjustment if we need one.",
    guided: {
      prompt:
        "Before taking a water break from her six-piece puzzle, Zoe finishes four pieces and sticks a bright arrow note right beside empty Space 5. When her visual bar timer fills up, where does Zoe look to restart?",
      choices: [
        "At Space 1 to pull apart finished pieces",
        "At her bright arrow marker beside Space 5",
        "Inside the scrap paper basket",
      ],
      correct: 1,
      hint: "Zoe placed her bright arrow marker before break so her eyes would land on the exact next spot.",
    },
    practice: {
      prompt:
        "Eli is coloring an eight-box rainbow chart. He completes Box 3 and decides to take a short stretch break. What should Eli do BEFORE walking to the stretch mat so returning feels effortless?",
      choices: [
        "Flip the chart face down beneath a pile of books",
        "Erase the colors inside Boxes 1, 2, and 3",
        "Place a neon clip right beside Box 4 as his return point",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Sort each pause-and-return habit into Before Break or After Break.",
      pairs: [
        ["Stick an arrow tab onto Step 4", "Before Break"],
        ["Set a chosen visual sand timer or gentle chime", "Before Break"],
        ["Spot the arrow tab to find Step 4", "After Break"],
        ["Resume Step 4 or tap AAC for an adjustment", "After Break"],
      ],
    },
    check: {
      prompt:
        "After a quiet sensory break, Mia sees the green light on her chosen visual cue. She walks calmly back to her desk, points to her return clip on Problem 3, and notices a symbol she does not recognize on Problem 3. What is a great restart move?",
      choices: [
        "Keep her hand on the marked step and use AAC or ask for a quick explanation",
        "Erase Problems 1 and 2 so she can redo them instead",
        "Walk back to the beanbag without looking at her marked step",
      ],
      correct: 0,
    },
    reteach:
      "Coming back from a break and wondering 'Wait, which box was I on?' happens to everyone! A return marker takes all the guesswork away. Before stepping out for your break, leave one bold visual trail—a star clip, a sticky arrow, or a bright button—touching your very next unfinished step. When your chosen break cue ends, let your eyes zoom straight to your marker and take back the wheel!",
    transfer: {
      setting: "Home brick build",
      prompt:
        "At home, Noah follows an instruction booklet to build a toy train and pauses at Page 6 for a snack. He slips a red ribbon bookmark onto Page 6 before heading to the kitchen. When he returns, how does the ribbon help Noah?",
      choices: [
        "It tells him to take the whole train apart",
        "It opens straight to Page 6 so he sees the next brick to snap on",
        "It covers up the diagrams so he has to guess",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Priya completed Pages 1 and 2 of her four-page animal booklet and wants a movement break. Which routine shows Priya keeping her own return point and restarting smoothly without needing an adult to tell her the next step?",
      choices: [
        "Shut the booklet unmarked and wait for a teacher to find her page",
        "Carry the booklet into the hallway and leave it on a bench",
        "Clip a bright marker on Page 3 before break, check her visual cue afterward, and begin Page 3",
      ],
      correct: 2,
      rubric: {
        what: "Leave a return marker before a break and resume independently afterward",
        notYet:
          "Steps away for a break without marking the next step and waits for an adult to supply where to resume.",
        partly:
          "Marks the next step before a break and resumes after one gentle visual cue toward the marker.",
        yes: "Leaves a clear return marker before a break, uses a chosen visual cue, and resumes or requests an adjustment independently.",
      },
    },
  },

  "aivo.executive-function.1.minute-or-ten": {
    materials: "two duration header cards (About 1 Minute, About 10 Minutes), picture activity cards, and observed class time-log strips",
    teach:
      "Thinking about whether a familiar activity takes a tiny bit of time or a longer stretch helps us plan our day! Using our class time-log cards—and never timing learners to go quickly—we can see a clear pattern. Quick one-action jobs like zipping a coat or moving your attendance magnet usually take closer to 1 minute. Bigger multi-step jobs like listening to a whole story book or painting a big poster usually take closer to 10 minutes.",
    guided: {
      prompt:
        "Our class time-log shows washing hands takes about 1 minute, while eating snack takes about 10 minutes. Which duration group fits 'putting one picture book back into its basket'?",
      choices: [
        "Closer to 1 minute because it is one quick action",
        "Closer to 10 minutes because it needs many long turns",
        "Closer to an entire afternoon",
      ],
      correct: 0,
      hint: "Compare how many actions putting away one book takes versus eating a whole snack.",
    },
    practice: {
      prompt:
        "Elena draws a picture card showing two friends building an entire wooden train village with bridges, trees, and stations. Does that activity belong closer to 1 minute or closer to 10 minutes?",
      choices: [
        "Closer to 1 minute",
        "Closer to 10 minutes",
        "Shorter than one clap",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Sort each familiar classroom activity into the closer duration group: About 1 Minute or About 10 Minutes.",
      pairs: [
        ["Zipping up a jacket", "About 1 Minute"],
        ["Listening to a whole picture book at circle", "About 10 Minutes"],
        ["Moving your name magnet at morning check-in", "About 1 Minute"],
        ["Painting a cardboard house with three colors", "About 10 Minutes"],
      ],
    },
    check: {
      prompt:
        "Leo placed 'fastening both shoes' under About 1 Minute and 'playing a three-round board game with friends' under About 10 Minutes. Why does the board game belong in the 10-minute group?",
      choices: [
        "Because a board game only has one tiny step",
        "Because players sit still without taking turns",
        "Because playing three rounds takes many steps and turns",
      ],
      correct: 2,
    },
    reteach:
      "Here is an easy mental yardstick for guessing About 1 Minute versus About 10 Minutes: count the steps! If an activity is one short movement—like taking a sip from a water bottle or hanging a backpack on a hook—it belongs in the 1-minute group. If an activity has lots of pages, pieces, or turns—like finishing a twenty-piece puzzle or planting four cups of seeds—it belongs in the 10-minute group!",
    transfer: {
      setting: "Bedtime wind-down routine",
      prompt:
        "At home, Owen looks at two routine cards: switching on his star nightlight, and listening to two picture books read aloud by his grandma. Which card fits the 'About 1 Minute' group?",
      choices: [
        "Switching on his star nightlight",
        "Listening to two picture books read aloud",
        "Both take the exact same long stretch",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Sofia sorts two new picture cards using our class time-log: 'hanging a lunchbox on a cubby hook' and 'building a paper-plate animal mask with ears, eyes, and yarn whiskers.' Which sort and reason make the most sense?",
      choices: [
        "Both take about 1 minute because paper plates are thin",
        "Hanging a lunchbox is closer to 1 minute, while crafting the multi-step mask is closer to 10 minutes",
        "Hanging a lunchbox is closer to 10 minutes, while crafting the mask is closer to 1 minute",
      ],
      correct: 1,
      rubric: {
        what: "Judge whether familiar activities take closer to one minute or ten minutes",
        notYet:
          "Places quick single-action jobs and multi-step activities into the same group without linking to task length.",
        partly:
          "Sorts new activity pictures into the closer duration group and selects a matching reason with a visual cue.",
        yes: "Sorts familiar activities accurately into about-1-minute and about-10-minute groups and indicates a clear reason.",
      },
    },
  },

  "aivo.executive-function.1.sort-day-parts": {
    materials: "a three-column board (Morning, Afternoon, Night), sample story schedule cards, and sun-and-moon icons",
    stimulus:
      "Story Schedule Card — Mateo's Tuesday: Morning (sunrise icon): eat oatmeal and arrive at school. Afternoon (high sun icon): recess outside and ride the bus home. Night (moon icon): brush teeth and read under a cozy lamp.",
    teach:
      "Each day flows through three big parts: morning when the sun rises, afternoon after lunchtime while the sun sits high and slowly dips, and night when the sky grows dark and stars appear. Remember that every family follows its own wonderful schedule—some caregivers work overnight, and families eat or rest at different times! When we use a stated schedule card like Mateo's Tuesday board, the sun and moon clues show us where each activity belongs.",
    guided: {
      prompt:
        "Look at Mateo's Tuesday schedule card above. Under which part of the day does Mateo eat oatmeal and arrive at school?",
      choices: [
        "Night",
        "Afternoon",
        "Morning",
      ],
      correct: 2,
      hint: "Find the sunrise icon on Mateo's Tuesday schedule card to check the day part.",
    },
    practice: {
      prompt:
        "On Mateo's Tuesday schedule card, brushing teeth and reading under a cozy lamp appear next to the moon icon. Which part of the day is shown there?",
      choices: [
        "Night",
        "Morning",
        "Early sunrise",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each activity from Mateo's Tuesday schedule card to Morning, Afternoon, or Night.",
      pairs: [
        ["Eating oatmeal and arriving at school", "Morning"],
        ["Playing at outdoor recess after lunch", "Afternoon"],
        ["Riding the bus home after school", "Afternoon"],
        ["Reading under a cozy lamp by moonlight", "Night"],
      ],
    },
    check: {
      prompt:
        "Priya's uncle works a night shift at the hospital and eats his breakfast in the afternoon, while Priya eats breakfast in the morning before school. What does that remind us about daily schedules?",
      choices: [
        "Every single family must eat and sleep at the exact same hour",
        "Households have different schedules, so we check the stated schedule card",
        "Night always arrives right before afternoon",
      ],
      correct: 1,
    },
    reteach:
      "Picture a day like three colorful train cars rolling in order: Car 1 is Morning (sunrise icon), Car 2 is Afternoon (high sun icon after lunch), and Car 3 is Night (moon and stars icon). Because every home routine is unique, always check the story schedule card first—its sun or moon clue tells you which train car holds each activity!",
    transfer: {
      setting: "Nature center schedule",
      prompt:
        "At the neighborhood nature center, the posted zookeeper schedule reads: Morning—unlock the gate and feed the ducks; Afternoon—lead a trail walk after lunch; Night—latch the barn when the owls wake up. When do visitors join the trail walk?",
      choices: [
        "Night when the owls wake up",
        "Morning right at gate opening",
        "Afternoon after lunch",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Samir's Saturday schedule card shows: sunrise icon = water porch plants; high sun icon = visit the library after lunch; moon icon = spot stars with binoculars. Why does visiting the library sit in the Afternoon column on Samir's card?",
      choices: [
        "Because Samir's card places it after lunch under the high sun icon",
        "Because libraries only open when stars fill the sky",
        "Because watering porch plants happens at midnight",
      ],
      correct: 0,
      rubric: {
        what: "Sort stated daily schedule events into morning, afternoon, and night",
        notYet:
          "Places daily event pictures into day-part columns without matching them to the stated schedule card.",
        partly:
          "Sorts events from a stated schedule accurately and indicates one placement reason with a visual cue.",
        yes: "Sorts events into morning, afternoon, and night using a stated schedule and explains a placement while honoring family variety.",
      },
    },
  },

  "aivo.executive-function.1.collect-three-items": {
    materials: "a flip-down three-item picture card, a small carrying basket, and everyday classroom objects",
    teach:
      "Sometimes we check a short list of three things to fetch—like a sponge, a cup, and a red spoon—and then the card gets covered while we walk to the supply shelf! Our working memory holds those three items best when we pick a reminder trick BEFORE walking: count them on three fingers, paint a funny picture of all three together in your mind, sign them, or tap them on AAC. Afterward, uncover the list to check your basket calmly with zero rushing.",
    guided: {
      prompt:
        "Before the three-item card is covered, Maya sees: ruler, green marker, and sticky notes. She taps three fingers—thumb for ruler, pointer for green marker, middle finger for sticky notes. How does Maya's finger trick help?",
      choices: [
        "It tells her to collect six extra supplies from the cabinet",
        "It rehearses all three listed items before she walks away",
        "It hides the sticky notes from her table group",
      ],
      correct: 1,
      hint: "Matching one item to each finger helps your brain keep the whole three-item list fresh.",
    },
    practice: {
      prompt:
        "Sam checks a three-item craft list before it is covered: glue stick, cardboard ring, and blue yarn. He imagines a glue stick standing inside the round ring with blue yarn hair, then walks to the shelf. He puts a glue stick and blue yarn into his basket and checks his mental picture. Which third supply completes his set?",
      choices: [
        "A wooden ruler",
        "A yellow paintbrush",
        "The cardboard ring",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each collection memory helper to how a learner uses it.",
      pairs: [
        ["Finger-counting", "Touch three fingers—one for each item on the card"],
        ["Mental movie", "Picture all three items riding inside a tiny red wagon"],
        ["Sign or AAC rehearsal", "Sign or tap the three item icons before covering the card"],
        ["Afterward check", "Uncover the list to compare against your basket"],
      ],
    },
    check: {
      prompt:
        "After the list card is covered, Zoe gathers a hand lens, a plastic cup, and a notebook. Next she lifts the cover and compares her basket with the list: hand lens, wooden spoon, and notebook. What does comparing afterward help Zoe do?",
      choices: [
        "Spot that the cup should be traded for a wooden spoon",
        "Return the hand lens and notebook by mistake",
        "Skip checking the list on future errands",
      ],
      correct: 0,
    },
    reteach:
      "Three items stay put in your mind when you bundle them together! Try the 'Three-Finger Bundle': hold up three fingers while you look at the card—tap Finger 1 for Item 1, Finger 2 for Item 2, and Finger 3 for Item 3 using gestures, whispers, or AAC. Keep those fingers tucked as you walk or direct a helper, lowering one finger as each item lands in the basket, then lift the cover to verify!",
    transfer: {
      setting: "Kitchen baking counter",
      prompt:
        "At home, Devon's dad shows a three-item list on the fridge before closing the recipe folder: wooden spoon, mixing bowl, and measuring cup. Devon rehearses all three with hand motions while walking to the cabinet. He sets down a wooden spoon and a mixing bowl. Which item finishes his set?",
      choices: [
        "A cookie sheet",
        "A measuring cup",
        "A rolling pin",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Mina sees a three-item list—masking tape, index card, and paper clip—right before a flap covers the card. Which approach gives Mina the strongest way to bring back all three items and confirm her work?",
      choices: [
        "Walk to the shelf without rehearsing and never check the card afterward",
        "Pile nine random tools into her basket hoping the right three are inside",
        "Rehearse the three items with fingers, sign, or imagery, collect them, and compare with the uncovered card",
      ],
      correct: 2,
      rubric: {
        what: "Rehearse and collect three items after a list is hidden, then verify",
        notYet:
          "Moves to collect items without rehearsing and retrieves fewer than two items from the covered list.",
        partly:
          "Uses a rehearsal trick to gather two of three listed items and notices the missing piece when checking the list.",
        yes: "Rehearses the three-item list using a chosen strategy, collects or directs all three items, and compares with the original card.",
      },
    },
  },

  "aivo.executive-function.1.two-steps-no-pictures": {
    materials: "two-action direction cards, a pocket cloth to cover task pictures, and everyday desk items",
    teach:
      "Sometimes we hear, read, or receive a short two-step direction—like 'Cap your marker, then slide your paper into the blue tray'—without a picture strip staying on the desk. Before moving, we pause to rehearse both actions in order! You can repeat them quietly, act them out with mini hand gestures, sign them, or tap them on your AAC device—your regular communication supports always stay right with you.",
    guided: {
      prompt:
        "Ms. Reed shares two steps without a picture strip: 'Close your notebook, then rest your pencil on top.' Before moving, Omar mimes shutting a book and lays one finger gently across his flat palm. Why is Omar making those gestures?",
      choices: [
        "Because he wants to skip closing his notebook",
        "Because he thinks there are four steps instead of two",
        "Because gesturing rehearses both actions in order before he begins",
      ],
      correct: 2,
      hint: "Acting out Step 1 and Step 2 with small hand motions helps lock the sequence into memory.",
    },
    practice: {
      prompt:
        "The class receives two actions after the task picture is covered: 'Hang your badge on the blue hook, then choose one book from the basket.' Priya taps 'hook' and 'book' on her AAC board before standing up. Which action should Priya do FIRST?",
      choices: [
        "Hang her badge on the blue hook",
        "Choose a book from the basket first",
        "Hang the whole book basket on the blue hook",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each two-step direction to a helpful mini-gesture rehearsal.",
      pairs: [
        ["Cap the glue stick, then drop it in the bin", "Mime snapping a lid, then dropping downward"],
        ["Fold the card, then tuck it in the envelope", "Press palms together, then slide flat hand forward"],
        ["Rinse the brush, then set it on the towel", "Swirl fingers gently, then lay flat on palm"],
        ["Push in your chair, then walk to the rug", "Push two hands forward, then walk two fingers"],
      ],
    },
    check: {
      prompt:
        "Jonah receives two actions: 'Wipe the clay mat, then wash your hands.' He forgets to follow his rehearsed order and washes his hands first, then wipes the sticky clay mat, getting clay right back on his fingers. What did rehearsing '1: wipe, 2: wash' help avoid?",
      choices: [
        "Using soap and warm water at the sink",
        "Reversing the order so Step 1 and Step 2 work cleanly together",
        "Playing with modeling clay during art",
      ],
      correct: 1,
    },
    reteach:
      "Two steps work like putting on socks and shoes—order makes the job click! Once the task picture goes away, try 'Two-Finger Preview': tap your pointer finger as you whisper, sign, gesture, or tap AAC for Action 1, then tap your middle finger for Action 2. Your regular communication and access tools stay right with you—just run Pointer Finger first and Middle Finger second!",
    transfer: {
      setting: "Library checkout desk",
      prompt:
        "At the library desk, the librarian shares two steps aloud: 'Scan your book barcode, then tuck your library card back in your pocket.' Tessa rehearses 'scan, pocket' with two quick hand motions before stepping up. Which action comes SECOND?",
      choices: [
        "Scan the book barcode a second time",
        "Leave her library card on the floor",
        "Tuck her library card back inside her pocket",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Before outdoor time, the teacher gives a two-step direction without a picture chart: 'Slide your folder into your cubby, then bring your water bottle to the door.' Which routine shows Leo rehearsing and carrying out both actions smoothly?",
      choices: [
        "Rehearse '1 cubby, 2 bottle' with gestures, signs, or words, file the folder first, and bring the bottle second",
        "Carry the water bottle into his cubby and leave the folder on the floor",
        "Start walking immediately without rehearsing and guess what Step 2 might be",
      ],
      correct: 0,
      rubric: {
        what: "Rehearse and complete a two-step direction in order without task pictures",
        notYet:
          "Starts moving without rehearsing and completes only one action or reverses the two steps.",
        partly:
          "Rehearses both actions when prompted to gesture, sign, or repeat, then completes them in order.",
        yes: "Independently rehearses two actions via gesture, sign, AAC, or whisper and carries them out in order without task pictures.",
      },
    },
  },

  // ===========================================================================
  // GRADE 2 (13 skills)
  // ===========================================================================

  "aivo.executive-function.2.handle-plan-change": {
    materials: "a magnetic daily schedule strip, a yellow Change Star magnet, and updated activity cards",
    stimulus:
      "Original Schedule: 1. Reading -> 2. Outdoor Recess -> 3. Math. Updated Schedule (Rainy Day): 1. Reading -> 2. Indoor Gym Movement [Change Star] -> 3. Math.",
    teach:
      "Sometimes rain, a school assembly, or a visiting speaker changes our daily schedule—and feeling surprised or disappointed about a change is completely okay! We never grade anyone's feelings; instead, we practice a steady way to check what comes next. Take a breath, ask a question, or take a short pause if you want processing time, then compare the old and updated schedules to spot the Change Star and show your new next action by pointing, signing, or using AAC.",
    guided: {
      prompt:
        "Compare the Original Schedule and Updated Schedule above. Reading just wrapped up while rain falls outside. Which activity comes next on the Updated Schedule?",
      choices: [
        "Indoor Gym Movement",
        "Outdoor Recess on the swings",
        "Dismissal to the afternoon bus",
      ],
      correct: 0,
      hint: "Look right next to the Change Star after Reading on the Updated Schedule.",
    },
    practice: {
      prompt:
        "Tuesday's original plan went: Science -> Art -> Music. A yellow Change Star swaps Art and Music so the updated strip shows: Science -> Music -> Art. Science just ended, and Maya feels bummed because she wanted to paint first. What helps Maya follow the revised schedule while honoring her own pace?",
      choices: [
        "Walk into the empty art studio anyway without checking the board",
        "Take a calm breath, ask when Art starts, and head to Music first",
        "Hide her disappointment so nobody knows she noticed the change",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each part of navigating a schedule change to a supportive student strategy.",
      pairs: [
        ["Noticing what shifted", "Compare the original strip against the updated board"],
        ["Giving yourself processing time", "Take a breath, ask one question, or request a brief break"],
        ["Showing the new next step", "Point, sign, or tap AAC to indicate the updated activity"],
        ["Spotting what stayed steady", "Notice which later activities stayed in the same spot"],
      ],
    },
    check: {
      prompt:
        "Original afternoon board: Library -> Snack -> Choice Time. Updated board: Puppet Assembly -> Snack -> Choice Time. Leo puts a pointer clip beside Puppet Assembly. What changed and what stayed the same?",
      choices: [
        "Snack changed to Lunch while Library stayed first",
        "Every single afternoon activity was removed",
        "Library switched to Puppet Assembly while Snack and Choice Time stayed in place",
      ],
      correct: 2,
    },
    reteach:
      "When plans shift unexpectedly, clear information feels grounding! Try a 'Same and New' scan down the updated schedule board: first tap the parts that stayed the SAME so your brain feels anchored, then mark the one card that is NEW. You can always ask 'When will we do the earlier activity?' or take a quiet moment before stepping into the revised plan.",
    transfer: {
      setting: "Saturday family outing",
      prompt:
        "On Saturday morning, Owen's fridge schedule showed: 1. Pancakes -> 2. Park picnic -> 3. Hardware store. When the park closes for tree care, his dad updates Step 2 to 'Botanical greenhouse.' After pancakes, what does the updated board tell Owen to prepare for?",
      choices: [
        "Visiting the botanical greenhouse",
        "Packing a picnic blanket for the closed park",
        "Making a second batch of pancakes instead",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "After lunch, the original schedule listed: Quiet Reading -> Clay Studio -> Pack Up. Because the clay kiln is cooling, the updated strip places a Change Star on Story Theater in place of Clay Studio. Which action shows Nora following the revised plan?",
      choices: [
        "Set out clay tools during Story Theater without looking at the schedule",
        "Check the updated strip, indicate Story Theater comes after Quiet Reading, and ask when Clay Studio will happen",
        "Flip the updated card backward so the old plan shows again",
      ],
      correct: 1,
      rubric: {
        what: "Compare original and updated schedules and show the new next action",
        notYet:
          "Prepares for the replaced activity without checking the updated schedule strip or marking the change.",
        partly:
          "Locates the changed card on the updated schedule after a prompt to compare both strips side by side.",
        yes: "Compares schedules, marks the change, and uses pointing, sign, or AAC to show the new next action with processing supports as needed.",
      },
    },
  },

  "aivo.executive-function.2.name-two-solutions": {
    materials: "a two-box Plan A / Plan B solution board, shared building blocks, and picture problem cards",
    teach:
      "When a small snag pops up—like too few building pieces or one glue bottle for two partners—our very first fix might not always pan out, and that is totally fine! Flexible problem solvers put at least two workable choices on a 'Plan A / Plan B' board before picking one to try. Comparing two real ideas lets us choose the best fit for our tools and keeps a handy backup waiting if we need it.",
    guided: {
      prompt:
        "Sam and Priya are building a model bridge together and see zero long wooden planks left in the tub. Which pair shows TWO realistic options they could put on their Plan A / Plan B board?",
      choices: [
        "Take planks off a classmate's bridge, OR give up on building",
        "Line up two shorter blocks end-to-end, OR bridge the gap with sturdy cardboard",
        "Stare at the empty tub silently, OR hide the remaining blocks",
      ],
      correct: 1,
      hint: "Both Plan A and Plan B should solve the missing-plank snag safely using supplies you can actually access.",
    },
    practice: {
      prompt:
        "At the painting easel, Ava wants to paint purple grapes, and the purple paint jar is empty. She puts 'mix red and blue paint on a tray' as Plan A. Which workable idea makes a helpful Plan B to compare before choosing?",
      choices: [
        "Splash plain water across her dry drawing",
        "Toss her paper into the recycling bin",
        "Draw the grapes with a purple marker or oil pastel from the caddy",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each classroom problem to a workable pair of Plan A and Plan B options.",
      pairs: [
        ["One pair of scissors for two partners", "Take turns cutting OR borrow a second pair from the bin"],
        ["Poster paper curls up while drawing", "Hold corners with books OR tape corners gently down"],
        ["Glue stick runs dry mid-project", "Switch to liquid glue OR use masking-tape loops"],
        ["Two friends both pick the green game pawn", "Take turns using green OR both pick new colors"],
      ],
    },
    check: {
      prompt:
        "Gabe wants to measure a storybook cover and cannot find a ruler. He sketches Plan A (borrow a ruler from the math cart) and Plan B (line up linked centimeter cubes along the edge). Gabe picks Plan B because another group is using the math cart right now. Why is Gabe's choice solid?",
      choices: [
        "He compared two workable fixes and chose the one available right now",
        "He chose Plan B because rulers never measure book covers",
        "He skipped thinking about Plan A altogether",
      ],
      correct: 0,
    },
    reteach:
      "When your brain sticks on just one idea, draw two wide bubbles labeled 'Option 1' and 'Option 2'—or lay two AAC picture tiles side by side. Ask two handy questions: 'Could we swap in a different tool?' and 'Could we share or reshape what we have?' Even when Option 1 sounds awesome, inventing Option 2 keeps your plan flexible and calm!",
    transfer: {
      setting: "Rainy afternoon chalk plan",
      prompt:
        "At home, Mia hoped to draw a chalk hopscotch map on the driveway, and a light rain makes the concrete wet. She lists Plan A (roll out craft paper indoors to draw a floor map with crayons) and Plan B (read a map book now and draw outside once the sun dries the pavement). How does keeping two options help Mia?",
      choices: [
        "It stops Mia from ever drawing maps again",
        "It lets her compare two doable plans and pick the one that fits her afternoon",
        "It proves sidewalk chalk works best underwater",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During STEM time, three partners need to build a paper boat that holds ten pennies, and their table has no tape left. Which response shows comparing two workable fixes before picking one?",
      choices: [
        "Set ten pennies on flat unfolded paper and watch them slide away",
        "Spend the whole station debating who used the last piece of tape",
        "Suggest tight corner folds (Plan A) or paper clips to hold the walls (Plan B), then pick paper clips for extra strength",
      ],
      correct: 2,
      rubric: {
        what: "Offer two workable solutions to a small problem and pick one with a reason",
        notYet:
          "Stops after a single blocked idea or selects an unworkable action without naming a second option.",
        partly:
          "Shows two feasible options with visual prompting and selects one to try.",
        yes: "Generates two realistic solutions via drawings, objects, or AAC, chooses one, and gives a clear task-related reason.",
      },
    },
  },

  "aivo.executive-function.2.check-leaving-list": {
    materials: "a posted Leaving-School packing list, a sample backpack, a lunchbox, a water bottle, a jacket, and a take-home folder",
    stimulus:
      "Posted Leaving-School Packing List: 1. Take-home folder, 2. Water bottle, 3. Lunchbox, 4. Jacket (if worn today).",
    teach:
      "Before heading home from school—or leaving any busy place—it is easy for a water bottle or folder to stay tucked behind a chair! Checking a posted packing list turns pack-up into a calm 'Point and Touch' check. Keep your bag open, point to Item 1 on the posted list, touch that item inside your bag, and move down each line. Catching a missing or misplaced object before walking out saves you a search later!",
    guided: {
      prompt:
        "Compare Devon's bag against the Leaving-School Packing List above. Inside Devon's open backpack sit his take-home folder, his lunchbox, and his blue jacket. Which listed item is still missing?",
      choices: [
        "His blue jacket",
        "His take-home folder",
        "His water bottle",
      ],
      correct: 2,
      hint: "Check all four numbered lines on the posted packing list against the three things inside Devon's bag.",
    },
    practice: {
      prompt:
        "Before lining up, Elena inspects her open backpack against the four-item packing list. Her folder, water bottle, and lunchbox are packed, and she wore short sleeves without a jacket today. She also spots a wooden classroom maraca tucked inside her bag by mistake. What should Elena do?",
      choices: [
        "Return the classroom maraca to the music basket before leaving",
        "Keep the classroom maraca zipped inside her backpack",
        "Take her folder out to make extra space for the maraca",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each packing-list inspection finding to the smartest next step before leaving.",
      pairs: [
        ["Folder sits inside bag matching Line 1", "Check off Line 1 and inspect Line 2"],
        ["Water bottle pocket is empty", "Check desk or sink counter and pack it"],
        ["Classroom magnifying glass slipped inside", "Return magnifying glass to science shelf"],
        ["Jacket is missing from cubby hook", "Tap AAC or ask an adult to check lost-and-found"],
      ],
    },
    check: {
      prompt:
        "Jonah zipped his backpack right away and walked to the bus without looking at the posted packing list. On the ride home, he realized his lunchbox was still resting on his cubby shelf. Which habit prevents that surprise?",
      choices: [
        "Zipping the backpack shut earlier during reading time",
        "Inspecting the open bag line by line against the posted packing list before leaving",
        "Carrying a second empty lunchbox every morning",
      ],
      correct: 1,
    },
    reteach:
      "A zipped backpack hides what is missing inside! Leave the zipper open while you run 'Point-Touch-Check': point to Line 1 on the wall list, actually touch that item inside your bag, and move to Line 2. If your hand touches empty air—or bumps into a classroom tool that belongs at school—you caught it right in time to fix it or ask a helper!",
    transfer: {
      setting: "Soccer field sideline",
      prompt:
        "After soccer practice, Tessa checks the packing tag clipped to her gym bag: shin guards, soccer ball, water bottle, and sweatshirt. Inside her open bag she touches her shin guards, sweatshirt, and water bottle. What did her tag help her catch before leaving the field?",
      choices: [
        "Her sweatshirt was left in the car",
        "Her shin guards stayed on the bench",
        "Her soccer ball is still sitting on the grass",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Before dismissal, Kenji checks the four-item leaving list (folder, water bottle, lunchbox, jacket). His open backpack holds his water bottle, lunchbox, and jacket, and his take-home folder is not on his desk. What should Kenji do next?",
      choices: [
        "Point to the missing folder on the list, check his cubby, or ask a teacher for help before lining up",
        "Zip the backpack shut right away and hope the folder appears at home",
        "Pack a classmate's folder inside his bag so he has four items",
      ],
      correct: 0,
      rubric: {
        what: "Inspect packed belongings against a posted departure list and correct gaps",
        notYet:
          "Zips up and lines up for departure without comparing bag contents to the posted packing list.",
        partly:
          "Identifies one missing or misplaced item on the departure list after a reminder to look inside the open bag.",
        yes: "Uses the posted packing list to inspect bag contents, catches missing or misplaced items, and fixes or requests help before leaving.",
      },
    },
  },

  "aivo.executive-function.2.two-sided-folder": {
    materials: "a two-pocket take-home folder labeled Keep Home (house icon) and Bring Back (school bus icon) plus three mock school papers",
    teach:
      "A two-sided take-home folder works like a mini mail sorter inside your backpack! The left pocket has a house icon labeled 'Keep Home'—that holds finished drawings, class newsletters, and flyers meant to stay with your family. The right pocket has a school-bus icon labeled 'Bring Back'—that holds permission slips, sign-up forms, or practice sheets that travel back to school. Checking what a paper asks for tells us which pocket routes it smoothly!",
    guided: {
      prompt:
        "Priya receives her finished watercolor giraffe with a cheerful sticker saying 'Great art! Enjoy at home.' Which pocket of her two-sided folder routes this painting properly?",
      choices: [
        "Keep Home pocket with the house icon",
        "Bring Back pocket with the school-bus icon",
        "Folded loose underneath her snack box",
      ],
      correct: 0,
      hint: "Read the sticker—does Priya's giraffe painting stay at home or return to class?",
    },
    practice: {
      prompt:
        "Amir receives a mock science-museum permission form that reads: 'Please ask a caregiver to sign and return by Thursday.' Which side of his two-sided folder should hold this slip?",
      choices: [
        "Keep Home side so it stays taped to a kitchen wall",
        "Bring Back side so it travels back to school after signing",
        "Inside the classroom scrap paper drawer",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Route each mock school paper to the matching side of the two-sided folder.",
      pairs: [
        ["Finished clay-stamp print to hang in a bedroom", "Keep Home side"],
        ["Blank trip form needing a family signature to return", "Bring Back side"],
        ["Monthly cafeteria menu for family planning", "Keep Home side"],
        ["Short reading log stamped 'Return Friday'", "Bring Back side"],
      ],
    },
    check: {
      prompt:
        "Leo filed a school music-night flyer in Keep Home and a signed library volunteer slip in Bring Back. When Leo's dad opens the folder at home, how do the two labeled pockets help them?",
      choices: [
        "Dad has to read every single paper twice to guess what goes back",
        "Both papers stay home on the counter all week",
        "Dad can keep the flyer at home and leave the signed slip in Bring Back for school",
      ],
      correct: 2,
    },
    reteach:
      "Before sliding any paper into your folder, ask one quick travel question: 'Does this paper have a one-way ticket home, or a round-trip ticket back to school?' One-way papers (finished art, menus, event flyers) slide behind the House icon on the Keep Home side. Round-trip papers (forms to sign, work to return) slide behind the Bus icon on the Bring Back side!",
    transfer: {
      setting: "Kitchen homework table",
      prompt:
        "After finishing a short weekend nature checklist at the kitchen table, Zoe reads 'Bring back to science class Monday' at the top corner. Where should Zoe file her finished checklist?",
      choices: [
        "In the Bring Back pocket of her take-home folder",
        "In the Keep Home pocket behind old event flyers",
        "Inside a kitchen cookbook shelf",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Sam has three mock papers: a completed reading certificate ('Keep and celebrate!'), a field-day t-shirt size form ('Return Wednesday'), and a school book-fair map ('Save the date!'). Which filing plan routes all three papers accurately?",
      choices: [
        "Place all three papers in Bring Back so every page returns to school",
        "File the certificate and map in Keep Home, and the t-shirt form in Bring Back",
        "File the t-shirt form in Keep Home and the certificate in Bring Back",
      ],
      correct: 1,
      rubric: {
        what: "File mock papers accurately into Keep Home and Bring Back folder sides",
        notYet:
          "Places papers into folder pockets without checking whether each piece stays home or returns to school.",
        partly:
          "Routes two of three mock papers to the matching pocket and indicates one next action with a prompt.",
        yes: "Files three mock papers accurately into Keep Home or Bring Back and matches each placement to its next action via symbol or AAC.",
      },
    },
  },

  "aivo.executive-function.2.sequence-and-fix-steps": {
    materials: "four movable picture step cards for familiar routines and a numbered sequence mat",
    teach:
      "Every multi-step routine works smoothly when each action comes after the step it depends on! Imagine trying to seal an envelope BEFORE sliding the card inside, or lacing shoes BEFORE pulling on socks. When we lay step cards across a sequence mat, we test the order by asking: 'Does this step have everything ready for it yet?' If one card landed too early or too late, we lift it and move it where the job flows cleanly.",
    guided: {
      prompt:
        "Look at these four handwashing cards laid on a mat: 1. Wet hands, 2. Dry hands with towel, 3. Scrub with soap, 4. Rinse off soap bubbles. Which change repairs the out-of-order card?",
      choices: [
        "Move 'Wet hands' to Step 4 at the very end",
        "Move 'Dry hands with towel' to Step 4 after rinsing off bubbles",
        "Move 'Scrub with soap' before turning on the faucet",
      ],
      correct: 1,
      hint: "Think about what happens if you dry your hands before scrubbing and rinsing off the soap!",
    },
    practice: {
      prompt:
        "Mina lined up four cards for planting a sunflower seed: 1. Scoop soil into pot, 2. Water the soil, 3. Poke a finger hole and drop in the seed, 4. Pat soil gently over the seed. Watering works best after the seed is tucked under soil so the seed stays in place. Where should Card 2 ('Water the soil') move?",
      choices: [
        "Before scooping soil into the empty pot",
        "Off the mat so the seed never gets watered",
        "To Step 4 after patting soil gently over the seed",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each out-of-order task snag to the repair that fixes the sequence.",
      pairs: [
        ["Pull on winter mittens -> Zip up coat", "Zip coat first, then pull on mittens"],
        ["Lick and seal envelope -> Tuck greeting card inside", "Tuck greeting card inside first, then seal envelope"],
        ["Squeeze toothpaste -> Unscrew cap off tube", "Unscrew cap first, then squeeze toothpaste"],
        ["Glue photo onto poster -> Cut photo along border", "Cut photo first, then glue onto poster"],
      ],
    },
    check: {
      prompt:
        "Eli arranged four cards for making a sunflower-butter sandwich: 1. Lay two bread slices on plate, 2. Press the two slices together, 3. Spread sunflower butter on one slice, 4. Bring plate to table. Why is Card 2 ('Press the two slices together') out of order?",
      choices: [
        "You must spread the sunflower butter onto the bread before closing the sandwich",
        "You should eat the bread before placing it on a plate",
        "Sandwiches never need two slices of bread",
      ],
      correct: 0,
    },
    reteach:
      "Play 'Literal Robot' to catch any misplaced step card! Pretend a goofy robot follows Card 1, Card 2, Card 3, and Card 4 using real objects or gestures. The instant the robot bumps into a closed lid, a missing piece, or a sticky mess, shout 'Pause!'—that is your misplaced card! Slide that card to where its setup step is already done and run your robot check once more.",
    transfer: {
      setting: "Art sink brush cleanup",
      prompt:
        "By the art sink, four brush-washing cards got bumped out of sequence: 1. Blot brush dry on paper towel, 2. Swish paint off brush in water cup, 3. Stand clean brush bristles-up in jar, 4. Wipe water drops off counter. Which repair fixes the brush cleanup order?",
      choices: [
        "Put the paint-covered brush directly into the clean jar first",
        "Swap Cards 1 and 2 so paint rinses off before blotting the brush dry",
        "Skip rinsing paint off the brush altogether",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Noah laid out four step cards for wrapping a small puzzle box: 1. Set box on wrapping paper, 2. Stick a curly bow on top, 3. Fold paper neatly around box, 4. Tape folded paper edges shut. Which repair fixes Noah's sequence?",
      choices: [
        "Move Step 1 to the end so the box sits outside the paper",
        "Remove Step 4 so the paper flaps stay loose",
        "Move Step 2 ('Stick a curly bow on top') to the very end after folding and taping the paper",
      ],
      correct: 2,
      rubric: {
        what: "Sequence familiar task step cards and repair one out-of-order card",
        notYet:
          "Leaves the misplaced step card in its faulty position without checking what earlier steps require.",
        partly:
          "Relocates the misplaced step card after testing the order with objects or adult gestures.",
        yes: "Arranges step cards, identifies and moves one misplaced card, and shows why using objects, pointing, sign, or AAC.",
      },
    },
  },

  "aivo.executive-function.2.show-task-goal": {
    materials: "a Finished Goal target card, feature symbol tiles, and sample finished craft models",
    teach:
      "Before diving into a craft, drawing, or science model, picturing what 'finished' will look like gives our brain a bright target! Just like peeking at the puzzle-box lid before connecting pieces, choosing a goal picture and two required features before starting tells us what belongs in our work. Afterward, we can point straight to each feature on our finished piece—or spot what still needs one more touch!",
    guided: {
      prompt:
        "Before crafting a 'Welcome to Room 4' door sign, Chloe picks her goal target: a colored banner with two must-have features—bold readable letters and three star cutouts. Which goal statement describes her finished target clearly?",
      choices: [
        "I will grab random scraps and see what happens",
        "My banner is finished as soon as I pick up scissors",
        "My finished banner will show bold readable letters and three star cutouts",
      ],
      correct: 2,
      hint: "A helpful finished goal names the product AND the two visible features you expect to see when it is done.",
    },
    practice: {
      prompt:
        "Omar's goal card for his shoebox pond diorama lists two required features: 1. One clay frog perched inside, 2. Three green paper lily pads glued flat. Midway through, Omar glued all three green lily pads and has not added a frog yet. Checking his goal card, what still needs attention?",
      choices: [
        "Placing one clay frog perched inside the diorama",
        "Peeling off two of the three green lily pads",
        "Taping the shoebox lid shut so nobody can peek inside",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each making activity to a clear finished-goal card with two visible features.",
      pairs: [
        ["Thank-you card for the crossing guard", "Cover picture plus signed thank-you note inside"],
        ["Paper pinwheel science craft", "Four folded blades plus a center brass fastener"],
        ["Neighborhood map poster", "Labeled school building plus two connected streets"],
        ["Storybook bookmark", "Character drawing on top plus yarn tied through the hole"],
      ],
    },
    check: {
      prompt:
        "Before building a wooden-block zoo enclosure, Ava selects a goal picture showing two required features: four connected fence walls and one opening gate. How does choosing this goal BEFORE starting help Ava?",
      choices: [
        "It tells her to build an airplane instead of a zoo pen",
        "It gives her a clear target so she knows what to build and when it is complete",
        "It prevents her from checking her blocks while building",
      ],
      correct: 1,
    },
    reteach:
      "Think of your task goal like a tiny blueprint taped beside your mat! Before touching supplies, choose one picture of the finished job and snap on two 'Must-Have' feature symbols—like 'Title on Top' and 'Two Labeled Parts.' When you think you are done, point to Must-Have 1 on your work and Must-Have 2 on your work—either both are ready, or you just spotted your last easy touch!",
    transfer: {
      setting: "Kitchen snack cup",
      prompt:
        "Before assembling a fruit snack cup at home, Luis builds a goal picture with two features: sliced bananas and blueberries inside one cup, plus a spoon resting on a napkin. He spoons blueberries into the cup and places a spoon on the napkin, then checks his goal card. What feature completes his snack target?",
      choices: [
        "Putting the spoon back into the kitchen drawer",
        "Pouring the blueberries back into the carton",
        "Adding sliced bananas into the cup",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Before crafting a paper weather wheel, Tessa chooses a goal card showing two required features: four weather drawings (sun, rain, cloud, snow) and a spinning arrow pinned in the middle. After finishing all four weather drawings, she compares her wheel with her goal card and sees the center is blank. What does her check show?",
      choices: [
        "Her four drawings match the target, and attaching the spinning arrow completes the goal",
        "Her weather wheel already meets every feature on the goal card",
        "She should draw six more clouds instead of adding an arrow",
      ],
      correct: 0,
      rubric: {
        what: "Select a task goal with two required features before starting and check finished work against it",
        notYet:
          "Begins making without choosing a goal picture or identifying what required features belong in finished work.",
        partly:
          "Chooses a goal card and two features before starting and checks finished work against them with one prompt.",
        yes: "Selects a goal picture and two required features beforehand and points or uses AAC to verify both features in finished work.",
      },
    },
  },

  "aivo.executive-function.2.rate-and-give-reason": {
    materials: "an Easy / Okay / Hard symbol board and concrete experience reason tiles (clear steps, helpful tool, tricky fold, loud spot)",
    teach:
      "After finishing an activity, checking in on how manageable it felt helps you discover which tools and setups work best for your brain! Every learner's rating—Easy, Okay, or Hard—is ALWAYS accepted and never graded as right or wrong, because the same task can feel easy to one person and hard to another. The skill we practice is connecting your honest rating to one real, concrete reason from the task.",
    guided: {
      prompt:
        "After folding an origami boat, Sam taps the 'Hard' icon on his reflection strip. Which concrete experience reason matches Sam's 'Hard' rating?",
      choices: [
        "Every single fold stayed crisp on my very first try",
        "Step 4 had tiny corner folds that kept popping open on me",
        "Paper boats float in water tubs",
      ],
      correct: 1,
      hint: "Look for a real detail from the folding task that explains why it felt challenging for Sam.",
    },
    practice: {
      prompt:
        "After sorting picture books into color-coded bins, Maya selects the 'Easy' card on her scale. Which experience reason connects clearly to Maya's 'Easy' rating?",
      choices: [
        "All the color stickers fell off the bins so nobody knew where books went",
        "My stool kept tipping every time I reached for a book",
        "The bright matching bin labels made every book spot clear",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each learner's personal rating to a concrete experience reason that connects to it.",
      pairs: [
        ["Rated Easy after counting blocks", "The ten-frame tray kept every block neat and clear"],
        ["Rated Okay after writing a short card", "Most steps went smoothly, and checking spelling took focus"],
        ["Rated Hard after cutting thick cardboard", "The stiff cardboard was tough for my scissors to snip"],
        ["Rated Easy after making a four-step hat", "Large picture steps showed every fold clearly"],
      ],
    },
    check: {
      prompt:
        "After trying a shape puzzle, Jonah rates it 'Easy' because he plays shape games at home, while Priya rates the same puzzle 'Hard' because the plastic pieces slid around on her shiny table. Who gave a strong reflection?",
      choices: [
        "Both Jonah and Priya—each paired their honest rating with a concrete reason",
        "Only Jonah, because everyone should choose Easy",
        "Only Priya, because nobody should pick Easy",
      ],
      correct: 0,
    },
    reteach:
      "Remember: there is no 'correct' feeling or rating—Easy, Okay, and Hard are all honest reports! Picture your rating like choosing a trail sign, and your reason like naming what made the trail smooth or bumpy. When you link 'Hard' to 'the hallway noise made reading tricky' or 'Easy' to 'my marker clip kept my place,' you give yourself a clue for what tool to use next time!",
    transfer: {
      setting: "Kitchen muffin measuring",
      prompt:
        "After helping measure oats and baking powder for muffins at home, Owen points to the 'Okay' symbol on his board. Which concrete reason matches an 'Okay' rating where some parts felt smooth and one part needed extra care?",
      choices: [
        "I spilled the whole mixing bowl and could not measure anything",
        "Scooping the oats was smooth, while leveling the tiny spoon took steady care",
        "Muffins usually bake inside metal tins",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "After a voluntary map-tracing activity, Elena taps the 'Hard' symbol on her AAC board. Which follow-up tile connects a concrete experience feature to Elena's rating?",
      choices: [
        "I need to switch my rating to Easy before recess",
        "The tracing lines were dark and wide and my pencil glided easily",
        "The faint map lines were tricky to see until I moved under a brighter lamp",
      ],
      correct: 2,
      rubric: {
        what: "Connect a chosen Easy/Okay/Hard task rating to a matching concrete reason",
        notYet:
          "Chooses a rating symbol without linking it to an observable reason from the task experience.",
        partly:
          "Selects an honest rating and connects it to a matching concrete reason from a narrowed pair of cards.",
        yes: "Selects a personal rating and connects it clearly to a concrete task feature via words, pointing, or AAC.",
      },
    },
  },

  "aivo.executive-function.2.three-point-edit": {
    materials: "a three-symbol Edit Strip (Capital Start, Word Spaces, End Mark) and sample typed or dictated sentences",
    stimulus:
      "Three-Point Edit Guide: [1. Capital letter at the start] [2. Clear spaces between words] [3. Ending mark (. ? !) at the finish]",
    teach:
      "Whether we write by hand, type on a keyboard, or dictate into a tablet, checking three visible details makes our short message clear and easy to read—without ever judging handwriting! Our Three-Point Edit Guide checks one detail at a time: first, a capital letter at the start; second, clear spaces separating each word; third, an ending mark like a period, question mark, or exclamation point at the close.",
    guided: {
      prompt:
        "Use the Three-Point Edit Guide above to check this typed message: 'the yellow bus stopped.' It has clean spaces between words and ends with a period. Which edit fixes the one missing feature?",
      choices: [
        "Change the lowercase t in 'the' to a capital T",
        "Delete the period after 'stopped'",
        "Join 'yellow' and 'bus' together with no space",
      ],
      correct: 0,
      hint: "Check Symbol 1 on the Edit Guide and look at the very first letter of the sentence.",
    },
    practice: {
      prompt:
        "Inspect this dictated sentence using the Three-Point Edit Guide: 'Our puppy loves snow' It begins with a capital O and shows clear spaces between every word. Which detail still needs to be added?",
      choices: [
        "A capital letter at the start of 'Our'",
        "An ending mark such as a period or exclamation point",
        "Extra spaces inside the word 'snow'",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each short message draft to the one Three-Point Edit check it needs.",
      pairs: [
        ["birds build cozy nests.", "Capitalize the starting letter"],
        ["Where is my rain boot", "Add an ending punctuation mark"],
        ["Thefrog hopped far.", "Add a space between 'The' and 'frog'"],
        ["We spotted a rainbow!", "All three features are already present"],
      ],
    },
    check: {
      prompt:
        "Ravi dictated and typed a plant-care reminder: 'Pleasewater the fern.' Symbol 1 (capital P) and Symbol 3 (period) both check out! What does Symbol 2 help Ravi spot and repair?",
      choices: [
        "Turn the capital P into a lowercase p",
        "Erase the period at the end of the line",
        "Add a clear space between 'Please' and 'water'",
      ],
      correct: 2,
    },
    reteach:
      "Checking all three details at once can blur together, so run three tiny spotlight sweeps instead! Spotlight 1 shines ONLY on the first letter: tall capital? Spotlight 2 hops between words: breathing space between each word? Spotlight 3 shines on the caboose at the very end: dot, question curl, or exclamation mark? You can type the fix or use sign or AAC to direct an edit!",
    transfer: {
      setting: "Class turtle sign",
      prompt:
        "Maya types a question sign for the class turtle tank on a tablet: 'Can turtles swim deep' She has a capital C and clean spaces between words. Which edit completes her Three-Point check?",
      choices: [
        "Add a question mark at the end of the sentence",
        "Change the capital C to a lowercase c",
        "Remove the space between 'swim' and 'deep'",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Noah checks his typed science-fair label: 'mybean sprout grew!' Using the Three-Point Edit Guide, which pair of edits fixes every missing detail?",
      choices: [
        "Remove the exclamation mark and leave every letter lowercase",
        "Capitalize 'My' at the start and place a space between 'My' and 'bean'",
        "Add three extra periods while keeping 'mybean' stuck together",
      ],
      correct: 1,
      rubric: {
        what: "Edit a short written or dictated sentence for capital start, word spaces, and end mark",
        notYet:
          "Leaves missing capitals, spaces, or ending marks unspotted without scanning the three-symbol guide.",
        partly:
          "Locates and repairs one missing sentence detail after a pointer to one symbol on the edit guide.",
        yes: "Uses the three-symbol guide to inspect a short sentence, spots missing details, and edits or directs the repair without handwriting judgment.",
      },
    },
  },

  "aivo.executive-function.2.start-unprompted": {
    materials: "a shared whiteboard direction strip, individual picture checklists, and a Clarification flip card",
    stimulus:
      "Shared Class Directions Board — Reading Station: 1. Open green folder. 2. Read or listen to the short story card. 3. Circle two helper words.",
    teach:
      "When the teacher finishes sharing directions with the whole class, we have tools that help us launch into Step 1 on our own without waiting for an individual tap on the shoulder! We glance at the shared direction board (or our personal copy), set up any support we use—like headphones, audio read-aloud, or a checklist—and start Step 1 calmly. And whenever a direction feels unclear, flipping a Clarification card or tapping AAC to ask is always welcome!",
    guided: {
      prompt:
        "Check the Shared Class Directions Board above. The teacher finishes sharing directions and displays the green 'Begin' icon. What is Leo's own first step?",
      choices: [
        "Wait with folded hands until an adult opens his folder individually",
        "Open his green folder as shown in Step 1 on the shared board",
        "Circle random words on a blank scrap sheet",
      ],
      correct: 1,
      hint: "Look at number 1 on the Shared Class Directions Board to spot the very first action.",
    },
    practice: {
      prompt:
        "The shared science board shows: '1. Take one magnet wand. 2. Test three items on your tray. 3. Sort into Pulls / Does Not Pull.' Right after the class cue, Tessa is unsure whether to test three items or every item in the tub. What is the smartest self-starting move?",
      choices: [
        "Rest her head on the table and wait until science ends",
        "Wander around chatting until a teacher reminds her privately",
        "Re-read Step 2 on the shared board or use her Clarification card to ask",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each moment right after whole-class directions to an independent launch tool.",
      pairs: [
        ["Unsure which folder comes out first", "Check Step 1 on the shared direction board"],
        ["Classroom chatter feels distracting at start", "Put on noise-reducing headphones"],
        ["One word in Step 1 looks confusing", "Point to Step 1 and ask or tap AAC 'Clarify'"],
        ["Step 1 is complete", "Glance at Step 2 on desk strip and continue"],
      ],
    },
    check: {
      prompt:
        "Ms. Chen posts three picture steps for building fraction strips and shows the class 'Begin' cue. Without waiting for a private adult reminder, Gabe grabs his clipboard, settles on his cushion, checks Step 1 on his desk copy, and cuts his first strip. What did Gabe practice well?",
      choices: [
        "Using the shared cue and personal supports to start Step 1 on his own",
        "Needing one-on-one adult prompts before touching any materials",
        "Ignoring the posted directions to invent a different craft",
      ],
      correct: 0,
    },
    reteach:
      "Right after class directions finish, try a three-beat self-launch: 'Eyes Up -> Step 1 -> First Touch!' Put your eyes on the shared board (or your personal desk copy), spot Step 1—asking for clarification right away if anything looks fuzzy—and make your First Touch by opening the folder, pressing audio play, or picking up your first tool. One tiny First Touch starts the whole engine!",
    transfer: {
      setting: "Art room clay studio",
      prompt:
        "In the art studio, the shared visual board shows: '1. Put on a smock if you wish. 2. Warm clay in your hands. 3. Press thumb gently in the middle for a pinch bowl.' The teacher chimes the start bell. How does Maya start from the shared cue?",
      choices: [
        "Sit waiting for a private invitation before touching her clay",
        "Check Steps 1 and 2 on the visual board and begin warming her clay",
        "Walk to the sink to wash clean hands before starting Step 1",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "Shared directions for a neighborhood map activity state: '1. Pull out blue map sheet. 2. Place star sticker on the library. 3. Label two streets.' When the teacher flips the class sign to 'Work Time,' which response shows strong self-starting?",
      choices: [
        "Stare at the ceiling waiting for an individual adult prompt",
        "Tuck the blue map sheet deep inside a zipped backpack",
        "Check Step 1 on the board, pull out the blue map sheet with chosen supports, and place the star sticker",
      ],
      correct: 2,
      rubric: {
        what: "Use shared directions and personal supports to begin work without a private prompt",
        notYet:
          "Waits at the workspace after shared cues without checking posted directions or requesting clarification.",
        partly:
          "Locates Step 1 on the shared board and begins after one general visual gesture toward the directions.",
        yes: "Identifies Step 1 from shared accessible directions and starts independently with chosen supports, seeking clarification when needed.",
      },
    },
  },

  "aivo.executive-function.2.finish-in-countdown": {
    materials: "a visible color-wedge countdown timer, a four-step checklist, and three Plan-Adjust cards (Keep Going, Pick Must-Do, Ask for Time / Save for Later)",
    teach:
      "A visible countdown timer is a helpful fuel gauge—never a stress buzzer and never a test of finishing before zero! Midway through a routine, we glance at the color bar left on the timer and compare it with how many steps remain on our checklist. If plenty of bar remains, we keep going at our steady pace; if only a thin sliver remains while big steps are left, we can adjust calmly—finish one must-do step, save extras in our Still Working folder, or ask for more time!",
    guided: {
      prompt:
        "Midway through crafting a thank-you card, Mia checks the visible countdown timer and sees a thin sliver of blue left. Her note inside is already written, and she still planned three fancy borders. Which calm plan adjustment fits best?",
      choices: [
        "Crumple the whole card because all three borders will not fit right now",
        "Ignore the timer and spill loose sequins across the floor",
        "Sign her name to wrap up the must-do part now, or tuck the card in Still Working to decorate later",
      ],
      correct: 2,
      hint: "When only a sliver remains, wrapping up the key step or saving extra decorating for later keeps your work calm.",
    },
    practice: {
      prompt:
        "During math stations, Omar checks the visual timer midway. More than half of the green bar still shows, and Omar has just two short sorting cards left. What does his midway check tell him?",
      choices: [
        "His steady pace fits nicely—keep going with his current plan",
        "He should stop right now and pack away unfinished cards",
        "He should undo the sorting cards he already completed",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each midway countdown check to the most supportive plan choice.",
      pairs: [
        ["Wide color wedge left, two short steps remain", "Continue at a steady pace"],
        ["Thin sliver left, big poster still half unpainted", "Place poster in Still Working for later"],
        ["Half bar left, stuck on a confusing step", "Request help or extra time calmly"],
        ["Small sliver left, only writing name on finished page remains", "Write name now to wrap up cleanly"],
      ],
    },
    check: {
      prompt:
        "Priya glances at the visible countdown bar midway through tidy-up and sees a narrow yellow strip left while four heavy block bins are still spread across the rug. Which move uses that time information wisely?",
      choices: [
        "Freeze on the rug without telling anyone because the strip looks narrow",
        "Tap her AAC 'Help please' icon to team up with a partner or ask for extra tidy-up time",
        "Kick loose blocks underneath the bookcase so the rug looks bare",
      ],
      correct: 1,
    },
    reteach:
      "Finishing before zero is NOT the goal—checking your gauge midway and picking a smart plan is! When you pause halfway, ask two calm questions: 'How much color bar is left?' and 'How many steps remain?' Then tap one of three clever plan moves: Keep Going steadily, Focus on the One Must-Do step, or Save for Later / Ask for More Time. Every one of those adjustments is executive-function gold!",
    transfer: {
      setting: "Library browsing carpet",
      prompt:
        "During library book browsing, the visible countdown bar shows a small sliver before story time, and Leo still wants to look through three whole shelves of dinosaur books. What smart adjustment helps Leo?",
      choices: [
        "Pull twenty books onto the floor at once so he can inspect every page",
        "Walk away without borrowing any book at all",
        "Pick one dinosaur book from this shelf now and save the other shelves for next week",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "Halfway through making a paper village, Devin checks the visible countdown bar. A narrow strip remains, and he still needs to glue his house roof plus cut out five tiny paper trees. Which choice shows Devin adjusting his plan calmly?",
      choices: [
        "Glue the house roof now as his must-do step and store the tree paper in Still Working for later",
        "Start cutting tiny leaves while leaving the roof unglued on the desk",
        "Toss his paper house away because all five trees will not fit before the bar finishes",
      ],
      correct: 0,
      rubric: {
        what: "Consult a visible countdown midway and adjust the task plan calmly",
        notYet:
          "Continues without checking the visible countdown or abandons the routine when time grows short.",
        partly:
          "Checks the visible timer midway and selects a plan adjustment when offered two visual cards.",
        yes: "Consults the visible countdown midway, compares remaining steps with time shown, and chooses continue, adjust, or request more time.",
      },
    },
  },

  "aivo.executive-function.2.read-time-left": {
    materials: "an accessible digital minutes-left timer, a start-now-end picture timeline strip, and a movable NOW arrow clip",
    stimulus:
      "Activity Timeline Strip: [0 min: Start Art] --- [5 min: Mix Paint] --- [10 min: NOW Arrow] --- [15 min: Rinse Brushes] --- [20 min: End Art].",
    teach:
      "Knowing how much of an activity is still ahead helps our brain pace itself and feel ready for transitions—with zero pressure to finish early! We can read remaining time two ways. On a digital countdown timer, the number displayed tells us how many minutes remain. On a Start-to-End picture timeline, we find the 'NOW' arrow and trace the stretch AFTER the arrow all the way to the End mark—that stretch is the remaining interval!",
    guided: {
      prompt:
        "Look at the Activity Timeline Strip above. The NOW arrow sits at 10 minutes, and Art finishes at 20 minutes. Which stretch shows the interval STILL LEFT in Art?",
      choices: [
        "From 0 min (Start Art) up to 10 min (NOW)",
        "From 10 min (NOW) through 15 min to 20 min (End Art)",
        "Only the 5-minute mark that already passed",
      ],
      correct: 1,
      hint: "Remaining time always lies AFTER the NOW arrow on the trail toward the End mark.",
    },
    practice: {
      prompt:
        "An accessible classroom countdown display reads 07:00 during quiet reading time. What does 07:00 tell Tessa?",
      choices: [
        "Seven minutes have passed and zero minutes remain",
        "Quiet reading will last seventy minutes from now",
        "Seven minutes remain in quiet reading",
      ],
      correct: 2,
    },
    sort: {
      prompt:
        "Match each timer readout or picture timeline to the remaining interval it shows.",
      pairs: [
        ["Digital countdown reads 05:00", "5 minutes remaining"],
        ["Timeline: Start 0 -> NOW 10 -> End 15", "5 minutes remaining after NOW"],
        ["Digital countdown reads 12:00", "12 minutes remaining"],
        ["Timeline: Start 0 -> NOW 5 -> End 15", "10 minutes remaining after NOW"],
      ],
    },
    check: {
      prompt:
        "On a music-class timeline strip, Start sits at 0, NOW is clipped at 15, and End sits at 20. Which interval already happened, and which interval is still left?",
      choices: [
        "0 to 15 already happened, and 15 to 20 (5 minutes) is still left",
        "15 to 20 already happened, and 0 to 15 is still left",
        "Nothing has happened yet because End is at 20",
      ],
      correct: 0,
    },
    reteach:
      "Picture a start-to-end timeline like a walking path through a park! Everything BEHIND your NOW clip is footsteps you already walked—that stretch is done. Everything IN FRONT of your NOW clip up to the Finish sign is the path still ahead! Run one finger from NOW to END (or read the minutes left on a countdown display) to see the remaining interval clearly.",
    transfer: {
      setting: "Pool swim lesson board",
      prompt:
        "At the community pool, a visual lesson timeline shows: Start Swim (0 min) -> Kickboards (10 min) -> NOW Arrow (20 min) -> Free Float (25 min) -> End Swim (30 min). Looking past the NOW arrow, how many minutes remain in swim class?",
      choices: [
        "20 minutes remain",
        "10 minutes remain from 20 min to 30 min",
        "30 minutes remain",
      ],
      correct: 1,
    },
    show: {
      prompt:
        "During science discovery, the digital timer shows 08:00, and the matching timeline strip has the NOW clip at 12 minutes with End at 20 minutes. Which statement describes the remaining interval accurately?",
      choices: [
        "Twelve minutes are still left after the NOW mark",
        "Twenty minutes remain before science finishes",
        "Eight minutes remain—the stretch after the 12-minute NOW mark up to 20 minutes",
      ],
      correct: 2,
      rubric: {
        what: "Read an accessible timer or start/end timeline to identify remaining time",
        notYet:
          "Indicates elapsed time before the NOW mark or total duration rather than the remaining interval.",
        partly:
          "Identifies remaining minutes on a digital timer or timeline after one visual cue to look past the NOW clip.",
        yes: "Selects the matching remaining minutes on an accessible timer and shows the post-NOW interval on a picture timeline.",
      },
    },
  },

  "aivo.executive-function.2.hold-through-distractor": {
    materials: "target word and numeral cards, a small basket of colored buttons for a brief side sort, and choice boards",
    teach:
      "Tiny detours pop up all day long! Maybe you need to hold onto locker number '14' or secret word 'maple' while you pause to hang up a coat or sort three colored buttons. To carry a small target safely across an interruption, park it first using a strategy you like—a bright mental picture, a finger sign, or a quiet whisper—finish the brief untimed detour calmly, and then bring your original target right back!",
    guided: {
      prompt:
        "Before sorting three red and blue buttons, Kenji is given one target word to remember for science: 'otter.' He pictures a playful otter floating on its back, sorts the three buttons into matching cups, and walks to science. Which target word does Kenji bring back?",
      choices: [
        "otter",
        "button",
        "blue",
      ],
      correct: 0,
      hint: "Keep the word Kenji parked BEFORE the button sort separate from the objects he touched during the detour.",
    },
    practice: {
      prompt:
        "Maya receives the target bin number 27 before pausing to pass two pencils to a partner and sort four paper stars by size. Once that brief untimed sort finishes, which label matches Maya's target bin?",
      choices: [
        "Bin 4",
        "Bin 27",
        "Bin 2",
      ],
      correct: 1,
    },
    sort: {
      prompt:
        "Match each moment of holding a target through a brief interruption to what helps most.",
      pairs: [
        ["Target word 'comet' appears once", "Park 'comet' with a vivid picture or gesture"],
        ["Brief detour: sort four spoons and forks", "Complete the side sort calmly while keeping target parked"],
        ["Side sort wraps up", "Bring 'comet' right back from memory"],
        ["Answer board is presented", "Select or tap 'comet' on AAC"],
      ],
    },
    check: {
      prompt:
        "Leo must hold the supply-shelf symbol 'yellow triangle' in mind while he pauses to tuck three loose markers into the marker bin. He forms a quick triangle with his fingers before placing the markers away. Afterward, which shelf symbol should Leo choose?",
      choices: [
        "Three markers",
        "Green marker bin",
        "Yellow triangle",
      ],
      correct: 2,
    },
    reteach:
      "Imagine your working memory as a snug zipper pocket on your sweater! Before a quick side job, zip your one target number, word, or symbol inside that pocket by making it memorable—like a giant neon 27 or a fuzzy floating otter. Let your hands finish the brief untimed detour while your pocket guards the target, then unzip your memory pocket and pull out the exact item!",
    transfer: {
      setting: "Grocery aisle errand",
      prompt:
        "At the neighborhood market, Ava's grandpa asks her to hold aisle number 8 in mind while she gently places three pears into a produce bag. She pictures a round snowman-shaped 8, bags the three pears, and looks up at the overhead signs. Which aisle number should Ava point toward?",
      choices: [
        "Aisle 8",
        "Aisle 3",
        "Aisle 11",
      ],
      correct: 0,
    },
    show: {
      prompt:
        "Before completing a short untimed sort of square and round tiles, Sofia is given one target word: 'cedar.' She signs the word and pictures a tall cedar tree, sorts the tiles neatly, and returns to her table. Which choice shows Sofia bringing back her target accurately?",
      choices: [
        "Picking 'square' because she just handled square tiles",
        "Selecting 'cedar' after holding it safely through the tile-sorting detour",
        "Asking for the word to be replayed aloud after every single tile",
      ],
      correct: 1,
      rubric: {
        what: "Hold one numeral, word, or symbol in mind through a brief unrelated sorting task",
        notYet:
          "Selects a word or number from the unrelated detour task rather than recalling the original target.",
        partly:
          "Brings back the target after a brief detour when cued beforehand to use a mental picture or gesture.",
        yes: "Uses a personal rehearsal trick to retain one target across an untimed detour and selects or uses it accurately afterward.",
      },
    },
  },

  "aivo.executive-function.2.rehearse-three-steps": {
    materials: "three-step direction cards, a Rehearsal Menu board (Finger-Count, Mental Movie, Gesture/Sign, Quiet Whisper), and desk items",
    teach:
      "Holding a three-step direction given just once feels like carrying three bouncy balls—using a rehearsal trick gives your brain a sturdy basket so none roll away! You get to pick the trick that fits you best, with zero speech required: tap three fingers for Steps 1-2-3, play a three-scene mental movie, act out three mini-gestures or signs, or softly whisper three key words. After carrying out the steps, check back against the original plan!",
    guided: {
      prompt:
        "The teacher shares three steps once: '1. Fold paper in half, 2. Draw a star on front, 3. Place it in the green tray.' Before moving, Priya taps three fingers while signing 'fold, star, tray.' How does Priya's rehearsal choice help her?",
      choices: [
        "It tells her to drop unfolded paper into the tray first",
        "It forces her to shout the steps aloud across the room",
        "It keeps all three actions stored in order using a non-speech trick that fits her",
      ],
      correct: 2,
      hint: "Priya matched each of the three steps to a finger and sign so the sequence stays clear before she starts.",
    },
    practice: {
      prompt:
        "Here is a three-step direction given once: '1. Wipe the whiteboard, 2. Snap the lid onto the marker, 3. Tuck the felt eraser onto the bottom rail.' Noah plays a quick mental movie of all three scenes. He wipes the board and snaps on the marker lid. What is the final action in his mental movie?",
      choices: [
        "Place the felt eraser back on the rail",
        "Draw a brand-new doodle on the clean board",
        "Drop the capped marker inside the trash can",
      ],
      correct: 0,
    },
    sort: {
      prompt:
        "Match each rehearsal trick on the menu to how a learner prepares for '1. Rinse cup, 2. Dry cup, 3. Stack cup.'",
      pairs: [
        ["Finger-Count trick", "Tap thumb for rinse, pointer for dry, middle finger for stack"],
        ["Mental Movie trick", "Picture water splashing, towel rubbing, and a neat stack"],
        ["Gesture or Sign trick", "Mime swishing, wiping, and setting cup down in order"],
        ["Quiet Whisper trick", "Softly repeat 'rinse, dry, stack' twice before starting"],
      ],
    },
    check: {
      prompt:
        "Elena receives three steps once: '1. Tuck your bookmark into your library book, 2. Close the cover gently, 3. Lay the book on the return cart.' She finger-counts silently, tucks in her bookmark, lays the wide-open book on the cart, and checks her three fingers—spotting she skipped Finger 2! What should Elena do?",
      choices: [
        "Pull the bookmark back out of the book",
        "Close the book cover gently so all three steps match the original plan",
        "Stack three more open books on top of it",
      ],
      correct: 1,
    },
    reteach:
      "Every brain has its own favorite reminder style—explore all four on our Rehearsal Menu! Finger-Count gives each action its own finger, Mini-Gestures or Signs let your hands practice first, Mental Movie plays three crisp pictures behind your eyes, and Quiet Whisper repeats three action words softly. Pick one BEFORE Step 1, run your sequence, and double-check your work against the original three steps!",
    transfer: {
      setting: "Science sprout station",
      prompt:
        "At the science table, a helper shares three actions once: '1. Stamp today's date on the log, 2. Measure the bean sprout with cubes, 3. Record the cube count on the chart.' Gabe uses the Gesture trick—miming stamp, measure, and tap—before touching supplies. Which step comes right after stamping today's date?",
      choices: [
        "Putting the bean sprout away in a dark drawer",
        "Writing a guessed number before looking at the sprout",
        "Measuring the bean sprout with the cubes",
      ],
      correct: 2,
    },
    show: {
      prompt:
        "The art teacher shares one three-step cleanup plan: '1. Snap lids onto paint pots, 2. Place brushes in the rinse jar, 3. Carry your wet painting to the drying rack.' Which approach shows Sam using a chosen rehearsal trick and verifying the sequence?",
      choices: [
        "Rehearse 'lids, brushes, rack' with fingers, signs, or imagery, perform or direct all three steps, and check against the original plan",
        "Pick up the wet painting right away without rehearsing and leave the paint pots open",
        "Wait without rehearsing until someone repeats every individual step multiple times",
      ],
      correct: 0,
      rubric: {
        what: "Choose a rehearsal strategy to follow and verify a three-step direction given once",
        notYet:
          "Begins without rehearsing and completes only one step or loses the sequence of three actions.",
        partly:
          "Uses a rehearsal trick to complete two of three actions and fixes the third step when invited to check.",
        yes: "Chooses gesture, finger markers, imagery, or words to rehearse three steps once, completes or directs them in order, and verifies against the original.",
      },
    },
  },
};
