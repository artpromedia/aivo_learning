/**
 * K lesson sources — math (ccss-math-k + k12w1-math-k-8, Nova).
 * Authored per skill against the catalogue evidence statements; see README.md.
 * Counting may be spoken, signed, or produced on an AAC device throughout.
 */
export const lessons = {
  "ccss.math.k.cc.a.1": {
    materials: "a hundred chart, ten strings of ten beads and a pointer stick",
    teach:
      "Counting is saying the numbers in the same order every time. You can say them, sign them, or press them on your talker; all of those count. Look at this hundred chart. I put my pointer on 1 and move it one square at a time: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10. At the end of every row my pointer hops down to the next row and keeps going: 11, 12, 13. No square gets skipped and no square gets touched twice. Now watch the bead strings. Each string has ten beads, so when I count by tens I say one number for each whole string: 10, 20, 30, 40, 50, 60, 70, 80, 90, 100. Those are the decade numbers, and they are the last square in every row of the chart.",
    guided: {
      prompt: "We are counting by ones on the hundred chart and my pointer is on 29. Which number does the pointer land on next?",
      choices: ["Twenty", "Forty", "Thirty"],
      correct: 2,
      hint: "After nine in a row we hop down to the next row. What comes right after twenty-nine?",
    },
    practice: {
      prompt: "Point to each bead string as we count by tens: 10, 20, 30, 40, 50. Which number do we say for the next string?",
      choices: ["Fifty-one", "Sixty", "Seventy"],
      correct: 1,
    },
    sort: {
      prompt: "Match each counting job to the squares the pointer touches on the hundred chart.",
      pairs: [
        ["Counting by ones", "Every square, one after another"],
        ["Counting by tens", "Only the last square in each row"],
        ["The number after 69", "Seventy"],
        ["The number after 99", "One hundred"],
      ],
    },
    check: {
      prompt: "A friend counts by tens like this: 10, 20, 30, 50, 60. Which decade number did the friend skip?",
      choices: ["Thirty", "Forty", "Seventy"],
      correct: 1,
    },
    reteach:
      "Let's make the numbers something you can hold. Lay one bead string on the table and touch each bead as we count together: 1, 2, 3, all the way to 10. The last bead is 10, so this whole string is worth 10. Lay the next string under it. Now we do not start over; we keep going: 11, 12, 13, up to 20. Say, sign, or tap each number as you touch its bead. When all the strings are down, we slide a hand over each whole string and say only the big numbers: 10, 20, 30. Now you touch the beads of the third string and keep counting from 21.",
    transfer: {
      setting: "on the gym floor",
      prompt: "In the gym there are 100 floor dots in rows of ten. You hop on every dot counting by ones. When you finish a row of ten and step to the next row, what do you do with your counting?",
      choices: ["Start again at one on the new row", "Keep going with the next number", "Skip ahead to one hundred"],
      correct: 1,
    },
    show: {
      prompt: "Count from 1 as high as you can on the hundred chart, then count the bead strings by tens. When we count by tens, which numbers do we say?",
      choices: ["One, two, three, four", "Ten, twenty, thirty, forty", "Ten, eleven, twelve, thirteen"],
      correct: 1,
      rubric: {
        what: "counted forward to 100 by ones and by tens aloud, by sign, or on a device, in standard order",
        notYet: "Counts part of the sequence and skips or repeats numbers, or names decade numbers out of order.",
        partly: "Counts by ones to 100 and by tens with one or two reminders of the next number from the adult.",
        yes: "Counts to 100 by ones and by tens in order with no skipped numbers and no reminders.",
      },
    },
  },
  "ccss.math.k.cc.a.2": {
    materials: "a number path from 1 to 50 taped to the floor, a toy frog and a stop sign card",
    teach:
      "Sometimes we do not start counting at 1. Watch my frog. The grown-up puts the frog on 7 and says, start here. I do not go back to 1; I look at where the frog is and say the next number: 8, 9, 10, 11, 12. Each hop is the next number up the path. Here is another start. The frog lands on 23. I say the number it is on in my head, then I count forward out loud, by sign, or on my device: 24, 25, 26, 27, 28. Starting from any number and keeping going is called counting on.",
    guided: {
      prompt: "The frog is sitting on 14 and the grown-up says, count on from here. Which numbers come next?",
      choices: ["One, two, three, four, five", "Fifteen, sixteen, seventeen, eighteen, nineteen", "Thirteen, twelve, eleven, ten, nine"],
      correct: 1,
      hint: "The frog does not go back to the start. What is one hop past fourteen?",
    },
    practice: {
      prompt: "The stop sign card is placed on 36. Count on from 36. What is the number you say right after 39?",
      choices: ["Thirty", "Thirty-ten", "Forty"],
      correct: 2,
    },
    sort: {
      prompt: "Match each starting number to the number the frog says on its very first hop forward.",
      pairs: [
        ["Start on 9", "Ten"],
        ["Start on 19", "Twenty"],
        ["Start on 42", "Forty-three"],
        ["Start on 29", "Thirty"],
      ],
    },
    check: {
      prompt: "A friend's frog is on 51. The friend hops and says: fifty-two, fifty-three, fifty-five, fifty-six. Which number got left out?",
      choices: ["Fifty-four", "Fifty-one", "Sixty"],
      correct: 0,
    },
    reteach:
      "Let's walk it with our feet. Stand on the number path square that the grown-up says, like 6. Look down at your square and say its name: six. Now step forward one square and say what you landed on: seven. Step again: eight. Every step is one more number, and we never run back to the start. If you forget what comes next, look at the number you are standing on and think about the one that comes right after it. Let's do it once more from 16. You step and say, sign, or tap the next one.",
    transfer: {
      setting: "on the playground stairs",
      prompt: "On the playground stairs, your friend already counted the first 23 steps and then stopped to tie a shoe. You take over counting from 23. Which numbers do you say as you climb the next steps?",
      choices: ["Twenty-four, twenty-five, twenty-six, twenty-seven, twenty-eight", "One, two, three, four, five", "Twenty-three, twenty-three, twenty-three"],
      correct: 0,
    },
    show: {
      prompt: "The grown-up puts the frog on a number under 100 and says, count on. Say, sign, or tap the next five numbers. When the frog starts on 67, which is the right count?",
      choices: ["Sixty-seven, sixty-eight, sixty-nine, sixty-ten, sixty-eleven", "Sixty, sixty-one, sixty-two, sixty-three, sixty-four", "Sixty-eight, sixty-nine, seventy, seventy-one, seventy-two"],
      correct: 2,
      rubric: {
        what: "continued counting forward by ones from a given start number for at least five numbers without restarting at 1",
        notYet: "Goes back to one and counts up from the start, or stops after one or two numbers.",
        partly: "Counts on from the start number after the adult says the first next number.",
        yes: "Hears or sees the start number and says, signs, or taps the next five numbers in order on their own.",
      },
    },
  },
  "ccss.math.k.cc.a.3": {
    materials: "numeral cards from 0 to 20, a clear jar and a bag of large buttons",
    teach:
      "Every number has a sign we can see, called a numeral. Look at this jar with buttons in it. I count the buttons as I drop them on the table: 1, 2, 3, 4, 5, 6. Six buttons. Now I look through the numeral cards and find the card that says six, and I set it next to the buttons. The card and the buttons tell the same story. Now I tip every button out of the jar. The jar is empty, nothing inside. The card for an empty jar is zero. Here is the other way around: when the grown-up holds up the card for 12, I count buttons into the jar until I reach 12, then I stop.",
    guided: {
      prompt: "Here are buttons on the table. Let's count them together: 1, 2, 3, 4, 5, 6, 7, 8. Which numeral card goes next to this group?",
      choices: ["The card for 7", "The card for 8", "The card for 9"],
      correct: 1,
      hint: "The last number we said tells which card to pick.",
    },
    practice: {
      prompt: "The grown-up holds up the numeral card for 13. Which jar matches the card?",
      choices: ["A jar with 13 buttons counted in", "A jar with 3 buttons", "A jar with 10 buttons"],
      correct: 0,
    },
    sort: {
      prompt: "Match each group of buttons to the numeral card that tells how many.",
      pairs: [
        ["An empty jar", "The 0 card"],
        ["Four buttons", "The 4 card"],
        ["Eleven buttons", "The 11 card"],
        ["Twenty buttons", "The 20 card"],
      ],
    },
    check: {
      prompt: "You tip all the buttons out so the jar has nothing in it. Which numeral card belongs with the empty jar?",
      choices: ["The 1 card", "The 10 card", "The 0 card"],
      correct: 2,
    },
    reteach:
      "Let's build the number instead of finding it. Put the numeral card for 5 in front of you. We touch the card and say five. Now you drop buttons into the jar one at a time and we count each drop: one, two, three, four, five. Stop! The card says five and the jar has five. Pour them out and count them back in to check. Now try a bigger card like 15, and keep the jar close so the buttons do not roll. Next, I will show you a pile of buttons and you find the card for it.",
    transfer: {
      setting: "at the snack table",
      prompt: "At the snack table there are 17 crackers on a tray and a stack of numeral cards. Which card should sit by the tray so the helper knows how many crackers to pass out?",
      choices: ["The 7 card", "The 17 card", "The 16 card"],
      correct: 1,
    },
    show: {
      prompt: "The grown-up shows a group of buttons, then a numeral card. First pick the card for the group, then build a group for the card. For the group with 9 buttons, which card is right?",
      choices: ["The 9 card", "The 6 card", "The 19 card"],
      correct: 0,
      rubric: {
        what: "selected the numeral for a group of 0 to 20 objects, using 0 for an empty group, and built a group to match a shown numeral",
        notYet: "Picks a card that does not match the counted group, or builds a group without stopping at the numeral's amount.",
        partly: "Matches cards and builds groups for small numbers alone, and for teen numbers after the adult recounts with them.",
        yes: "Chooses the right card for any group from 0 to 20 and counts out the matching group for any card, with no recount from the adult.",
      },
    },
  },
  "ccss.math.k.cc.b.4": {
    materials: "seven rubber ducks lined up on a towel and a small bowl",
    teach:
      "When we count, every thing gets one number and only one number. Look at my ducks in a row. I put my finger on the first duck and say one. I slide my finger to the next duck and say two. One touch, one number. Three, four, five, six, seven. My finger never jumps over a duck and never taps the same duck twice. Another way is to move each duck into the bowl as I say, sign, or tap its number. When the row is empty and the bowl is full, every duck got exactly one number.",
    guided: {
      prompt: "Let's count the ducks together, touching one duck for each number. After we touch a duck and say three, which duck do we touch next?",
      choices: ["The very next duck in the row", "The first duck again", "A duck two spaces down the row"],
      correct: 0,
      hint: "Slide your finger to the duck right beside the one you just touched.",
    },
    practice: {
      prompt: "Watch the grown-up count the ducks: the finger taps one duck and says one, then taps the same duck again and says two. What happened in that counting?",
      choices: ["Nothing, that is how we count", "One duck got two numbers", "The ducks are too close together"],
      correct: 1,
    },
    sort: {
      prompt: "Match each counting move to what it does to the count.",
      pairs: [
        ["Touch each duck once and say one number", "Count comes out right"],
        ["Skip a duck without a number", "Count comes out too small"],
        ["Tap the same duck twice", "Count comes out too big"],
      ],
    },
    check: {
      prompt: "You are moving ducks into the bowl, one for each number. You have said one, two, three, four and there are two ducks still on the towel. How many ducks are in the bowl?",
      choices: ["Two ducks", "Six ducks", "Four ducks"],
      correct: 2,
    },
    reteach:
      "Let's make the counting slower and bigger. Spread the ducks far apart on the towel so there is a gap between each one. Pick up the first duck with your whole hand, say one, and set it in the bowl. Pick up the next duck, say two, and set it in the bowl. The duck leaves the row when it gets its number, so it can never be counted again. Say, sign, or tap the number each time a duck goes in. Now you pick up the next duck and give it its number.",
    transfer: {
      setting: "on the stepping stones",
      prompt: "Outside there are nine stepping stones in a path. You count your steps, one number for each stone you stand on. What should happen on every stone?",
      choices: ["Stand on it once and say one number", "Say two numbers on the big stones", "Say numbers only on the first and last stone"],
      correct: 0,
    },
    show: {
      prompt: "Here are ten ducks in a row. Count them, touching or moving one duck for each number. Which way of counting gives each duck one number?",
      choices: ["Touching two ducks on every number", "Touching one duck for every number, down the row", "Saying the numbers while looking at the whole row"],
      correct: 1,
      rubric: {
        what: "touched or moved exactly one object for each number name, in standard order, while counting up to 10 objects in a row",
        notYet: "Says numbers faster or slower than the finger moves, so some ducks get skipped or touched twice.",
        partly: "Keeps one touch per number for most of the row and fixes a skip when the adult points to the missed duck.",
        yes: "Touches or moves one duck for every number name through the whole row, with the names in order and no help.",
      },
    },
  },
  "ccss.math.k.cc.b.4b": {
    materials: "eight crayons, a cup and a placemat",
    teach:
      "When we finish counting, the last number we say tells how many there are altogether. Watch. I take the crayons out of the cup one at a time: one, two, three, four, five, six. The last number I said was six, so there are six crayons. If someone asks how many, I say six. I do not need to count them again. Now I spread the same six crayons all over the placemat. They look like more, but no crayon came and no crayon left. I count again: one, two, three, four, five, six. Still six. Moving things around does not change how many.",
    guided: {
      prompt: "We counted the crayons on the mat together: one, two, three, four, five. Now I ask you, how many crayons are there?",
      choices: ["One", "Five", "Six"],
      correct: 1,
      hint: "What was the last number we said when we counted?",
    },
    practice: {
      prompt: "You counted seven crayons standing up in the cup. Then the grown-up pours them out so they lie all over the mat. How many crayons are on the mat?",
      choices: ["More than seven, they spread out", "Fewer than seven, some are hiding", "Still seven"],
      correct: 2,
    },
    sort: {
      prompt: "Match what you counted to the answer you give when someone asks how many.",
      pairs: [
        ["Counted one, two, three", "Three"],
        ["Counted one, two, three, four, five, six, seven, eight", "Eight"],
        ["Counted eight crayons, then bunched them close together", "Eight"],
        ["Counted one, two, three, four", "Four"],
      ],
    },
    check: {
      prompt: "A friend counts four crayons, then I ask how many, and the friend starts counting them again from one. What could the friend say instead?",
      choices: ["Four, because that was the last number", "One, because counting starts at one", "I need to count again to know"],
      correct: 0,
    },
    reteach:
      "Let's catch the last number in our hands. Hold your hands open like a bowl. We count the crayons into the cup together: one, two, three, four, five. When the last crayon goes in, we clap our hands closed and say five. That is the number we caught; it tells how many. Now I ask, how many crayons? You open your hands and say five. Next, tip the five crayons out into a messy pile. Did any crayons walk away? No. So how many are in the pile? Five. You try: count four crayons in, catch the last number, and tell me how many.",
    transfer: {
      setting: "at the snack bowl",
      prompt: "At snack you count your grapes: one, two, three, four, five, six. Then you roll them around the bowl so they are in different spots. How many grapes do you have?",
      choices: ["You have to count again to find out", "Six grapes", "Five grapes"],
      correct: 1,
    },
    show: {
      prompt: "Count these nine crayons as I lay them in a row. Then I will spread them out. Tell me how many there are the first time and after they move. What do you say?",
      choices: ["Nine both times", "Nine, then I count again", "Nine, then ten because they are spread out"],
      correct: 0,
      rubric: {
        what: "answered how many with the last number counted, without recounting, and kept the same count after the objects were rearranged",
        notYet: "Recounts from one when asked how many, or gives a new number after the crayons are spread out.",
        partly: "Gives the last number as the total when the adult asks what the last number was, and recounts to check after the crayons move.",
        yes: "States the last number as how many without recounting and says the count stays the same after the crayons are moved.",
      },
    },
  },
  "ccss.math.k.cc.b.4c": {
    materials: "a tub of linking cubes in two colors and a number path card from 1 to 10",
    teach:
      "Each number we count is one more than the number before it. Look at this tower of cubes. I count them: one, two, three, four. Four cubes. Now I click one more cube on top. I do not start over at one. I know I had four, so one more makes five. Five is the next number after four on the number path. Here is the trick: whatever number you have, adding exactly one cube takes you to the very next number you say, sign, or tap when you count. One more than seven is eight. One more than nine is ten.",
    guided: {
      prompt: "Our tower has six cubes and we just counted it. I click one more cube on. How many cubes are in the tower now?",
      choices: ["Six", "Seven", "Eight"],
      correct: 1,
      hint: "Look at the number path. What number comes right after six?",
    },
    practice: {
      prompt: "Build a row of eight cubes. Now show the number that is one more. How many cubes do you add to the row?",
      choices: ["One cube", "Two cubes, to be sure", "Eight more cubes"],
      correct: 0,
    },
    sort: {
      prompt: "Match each tower to how tall it is after one more cube goes on.",
      pairs: [
        ["Tower of three", "Four cubes"],
        ["Tower of five", "Six cubes"],
        ["Tower of nine", "Ten cubes"],
        ["Tower of seven", "Eight cubes"],
      ],
    },
    check: {
      prompt: "A friend has a tower of five cubes, adds one cube, and then starts counting the whole tower from one again. What can the friend know without recounting?",
      choices: ["The tower is now ten", "The tower is now six, the next number after five", "The tower is still five"],
      correct: 1,
    },
    reteach:
      "Let's walk the number path with the cubes. Put a tower of two cubes on the square for 2. Say two. Now click on one cube and slide the tower to the next square. What does that square say? Three. One more cube, one more square: three. Click another cube on, slide to the next square: four. Every time you add one cube, the tower moves to the next number, the number you would say next when counting. Now you add one cube to the tower of four and slide it. Where does it land?",
    transfer: {
      setting: "in the garden beds",
      prompt: "In the garden there are seven seeds in a row. You poke one more seed into the dirt at the end of the row. How many seeds are planted now?",
      choices: ["Nine seeds", "Seven seeds", "Eight seeds"],
      correct: 2,
    },
    show: {
      prompt: "Count a tower of cubes with the grown-up, then add exactly one cube and say the new total without counting again. Starting from a tower of eight, what is the new total?",
      choices: ["Nine", "Ten", "Eight"],
      correct: 0,
      rubric: {
        what: "added one object to a counted group and named the new total as the next counting number without recounting from 1",
        notYet: "Recounts the whole tower from one after adding a cube, or adds more than one cube when asked for one more.",
        partly: "Names the next number after the adult asks which number comes after the counted total.",
        yes: "Adds exactly one cube and says, signs, or taps the next number right away, without recounting.",
      },
    },
  },
  "ccss.math.k.cc.b.5": {
    materials: "a basket of twenty acorns, a paper plate and a long strip of tape on the table",
    teach:
      "Big groups are easier to count when we have a plan. Look at these acorns in a long line on the tape. I start at one end and touch each acorn in turn: one, two, three, all the way to fourteen. Fourteen acorns. When the acorns are in rows, I count across the top row, then the next row, so I do not lose my place. When they are in a circle on the plate, I put a finger on the acorn where I start so I know where to stop. If the acorns are scattered, I slide each one I count to the side so it is out of the pile. And when the grown-up asks for twelve acorns, I count them out of the basket one by one and stop right at twelve.",
    guided: {
      prompt: "The acorns are in a circle on the plate. Where do you put your finger first so you count every acorn just once?",
      choices: ["On one acorn to mark where I start and where I stop", "In the middle of the plate", "On two acorns at the same time"],
      correct: 0,
      hint: "You need to know when you have gone all the way around the circle.",
    },
    practice: {
      prompt: "The grown-up asks you for eleven acorns from the basket. You count one, two, three, and keep going. What do you do when you say eleven?",
      choices: ["Keep going until the basket is empty", "Stop and hand over the eleven acorns", "Take out one more to be safe"],
      correct: 1,
    },
    sort: {
      prompt: "Match each way the acorns are arranged to the plan that helps you count them all.",
      pairs: [
        ["A long line", "Start at one end and go to the other"],
        ["Rows", "Count across one row, then the next"],
        ["A circle", "Mark your starting acorn"],
        ["Scattered on the table", "Slide each counted acorn aside"],
      ],
    },
    check: {
      prompt: "Here are acorns in three rows: six in the top row, six in the middle row, and six in the bottom row. How many acorns are there altogether when you count every row?",
      choices: ["Six acorns", "Twelve acorns", "Eighteen acorns"],
      correct: 2,
    },
    reteach:
      "Let's count smaller groups first and build up. Pour ten acorns into a line on the tape. Touch and count each one with me, slowly, one touch for one number: one, two, up to ten. Now add acorns to the end of the line one at a time, and we keep counting: eleven, twelve, thirteen. Each new acorn gets the next number. For a scattered pile, pick up one acorn, say its number, and put it on the plate; the plate holds the counted ones and the table holds the ones still waiting. Now you count out seven acorns onto the plate.",
    transfer: {
      setting: "at the pet store",
      prompt: "At the pretend pet store there are 16 toy fish floating in the tank, all mixed up. How can you find out exactly how many fish there are?",
      choices: ["Guess a big number because there are a lot", "Scoop out one fish at a time with the net, counting each one, until the tank is empty", "Count only the fish at the front"],
      correct: 1,
    },
    show: {
      prompt: "Count the acorns the grown-up lays out in a line, then count out the number of acorns the grown-up asks for. When the line has 19 acorns, what do you say for how many?",
      choices: ["Nineteen, the last acorn I touched", "Twenty, the biggest number I know", "Ten, since the line is long"],
      correct: 0,
      rubric: {
        what: "counted a group of up to 20 objects in a line, array, or circle and counted out a requested number from a larger collection",
        notYet: "Loses track in the middle of the group, or keeps taking acorns past the number asked for.",
        partly: "Counts the full group correctly and counts out the requested number after the adult says stop at the right moment.",
        yes: "Counts up to 20 objects in any arrangement and counts out exactly the number asked for, stopping on their own.",
      },
    },
  },
  "ccss.math.k.cc.c.6": {
    materials: "a plate of red bear counters, a plate of blue bear counters and two parking strips drawn on paper",
    teach:
      "We can find out which group has more without guessing. Here are red bears on one plate and blue bears on the other. I line the red bears up on the top parking strip and the blue bears on the bottom strip, one bear under each red bear. Every blue bear gets a red partner. Look: there are two red bears with no partner at the end. The red group has more, and the blue group has fewer. Another way to check is to count both groups. Seven red bears, five blue bears. Seven is more than five. If every bear has a partner and no one is left over, the groups are equal, the same.",
    guided: {
      prompt: "We lined up four red bears over three blue bears. One red bear at the end has no blue partner. Which plate has more bears?",
      choices: ["The blue plate", "They are equal", "The red plate"],
      correct: 2,
      hint: "Look for the bear with nobody standing under it. That group has extra.",
    },
    practice: {
      prompt: "You count six blue bears and six red bears. When you line them up, every bear has a partner. What do you say about the two groups?",
      choices: ["Red has more", "They are equal", "Blue has fewer"],
      correct: 1,
    },
    sort: {
      prompt: "Match what you see in the parking strips to what it tells you about the groups.",
      pairs: [
        ["Red bears left over with no partner", "Red has more"],
        ["Blue bears left over with no partner", "Blue has more"],
        ["Every bear has a partner", "The groups are equal"],
      ],
    },
    check: {
      prompt: "A friend says the blue plate has more because the blue bears are spread out and take up more room. How can we check who is right?",
      choices: ["Agree because the blue plate looks bigger", "Line the bears up in partners or count both plates", "Pick the color you like better"],
      correct: 1,
    },
    reteach:
      "Let's make partners with our hands. Hold one red bear in your left hand and one blue bear in your right hand. Set them down together, touching. Pick up another red and another blue and set them down as a pair. Keep going until one plate runs out. Now look at the plate that still has bears on it. That plate had more than the other, because those bears could not find a partner. If both plates run out at the very same time, the groups are equal. Now you make the next pair.",
    transfer: {
      setting: "at the shoe cubbies",
      prompt: "At the cubbies there are nine boots in a row and seven sneakers in a row underneath. Which group has fewer, and how would you show it?",
      choices: ["The sneakers; two boots have no sneaker under them", "The boots; they are bigger shoes", "They are equal; both are shoes"],
      correct: 0,
    },
    show: {
      prompt: "The grown-up puts out two groups of bears. Point to the group with more and the group with fewer, or show they are equal, and show how you checked. With eight red bears and five blue bears, which is right?",
      choices: ["Blue has more; blue is a brighter color", "They are equal; both are bears", "Red has more; three red bears have no partner"],
      correct: 2,
      rubric: {
        what: "identified which of two groups of up to 10 had more or fewer, or that they were equal, and checked by matching or counting",
        notYet: "Chooses a group by how it looks or by its color, without lining up or counting.",
        partly: "Points to the group with more and checks by matching or counting after the adult asks how they know.",
        yes: "Names more, fewer, or equal correctly and shows the match-up or the two counts without being asked to check.",
      },
    },
  },
  "ccss.math.k.cc.c.7": {
    materials: "numeral cards from 1 to 10, a number path card and a clothesline with clips",
    teach:
      "Numerals can be compared even without any objects to count. Here are two cards: 8 and 3. Which is greater? I look at the number path. The farther a number is along the path, the greater it is, because you say it later when you count. I find 3, then I keep going to 8. Eight is farther, so 8 is greater and 3 is less. Here is another pair: 5 and 9. I count up: five, six, seven, eight, nine. Nine comes after five, so 9 is greater. When I clip the cards on the clothesline in counting order, the greater card always hangs farther to the right.",
    guided: {
      prompt: "Here are the cards 2 and 7. Find them both on the number path. Which card is greater?",
      choices: ["The 7 card, it is farther along the path", "The 2 card, it comes first", "They are the same"],
      correct: 0,
      hint: "Which number do you say later when you count from one?",
    },
    practice: {
      prompt: "Look at the cards 6 and 4. Which card shows the number that is less?",
      choices: ["The 6 card", "The 4 card", "Neither, both are less"],
      correct: 1,
    },
    sort: {
      prompt: "Match each pair of numeral cards to the card that is greater.",
      pairs: [
        ["5 and 9", "The 9 card"],
        ["10 and 7", "The 10 card"],
        ["3 and 1", "The 3 card"],
        ["4 and 8", "The 8 card"],
      ],
    },
    check: {
      prompt: "A friend says 9 is less than 4 because 4 is a wider, fatter numeral. How do you find out which numeral is really greater?",
      choices: ["Measure how wide the numerals are", "Pick the card with the bigger drawing", "Look at which number comes later on the number path"],
      correct: 2,
    },
    reteach:
      "Let's put the cards on the clothesline so we can see the order. Clip the 1 card at the left end. Now find 2 and clip it beside it. Keep clipping in counting order until 10 hangs at the right end. Now I hand you two cards, 3 and 6. Find each one on the line. Which one hangs farther to the right? Six. Farther right means greater, because you count to it later. The card closer to the left is less. Now you find 2 and 9 on the line and show me the greater one.",
    transfer: {
      setting: "at the game shelf",
      prompt: "At the game shelf you and a friend each pull a numeral card from a deck. You get 8 and your friend gets 5. Whose card shows the greater number?",
      choices: ["The friend's 5 card", "Your 8 card", "Both cards are equal"],
      correct: 1,
    },
    show: {
      prompt: "The grown-up shows two numeral cards between 1 and 10. Point to the greater one and the one that is less. When the cards are 3 and 10, which is right?",
      choices: ["Three is greater because it is on top", "Three is greater and ten is less", "Ten is greater and three is less"],
      correct: 2,
      rubric: {
        what: "named or pointed to the greater and the lesser of two written numerals between 1 and 10",
        notYet: "Chooses by the size or look of the numeral, or picks the same card for greater and for less.",
        partly: "Finds the greater card after the adult helps locate both numbers on the number path.",
        yes: "Points to the greater numeral and the lesser numeral correctly for any pair, without using the number path.",
      },
    },
  },
  "ccss.math.k.g.a.1": {
    materials: "a basket of shape cards and solid blocks, a stuffed cat and the classroom around us",
    teach:
      "Shapes are everywhere in our room, and we can name them. The clock on the wall is a circle, round all the way around. The window is a rectangle, with four sides and four corners, two long and two short. This cracker is a square; all four sides are the same. The roof on the play house is a triangle with three sides. This pattern block with six sides is a hexagon. Solid shapes have names too: the dice are cubes, the ball is a sphere, the party hat is a cone, and the soup can is a cylinder. We also say where things are. The cat is above the shelf. Now the cat is below the table. The cat is beside the cube, in front of the cone, behind the cylinder.",
    guided: {
      prompt: "Look around the room. The round clock on the wall, round all the way around with no corners, is which shape?",
      choices: ["A square", "A circle", "A triangle"],
      correct: 1,
      hint: "Does it have any corners? A shape with no corners that is round all over is a circle.",
    },
    practice: {
      prompt: "I put the stuffed cat under the table, down on the floor. Which position word tells where the cat is?",
      choices: ["Below the table", "Above the table", "Beside the table"],
      correct: 0,
    },
    sort: {
      prompt: "Match each thing in our room to the name of its shape.",
      pairs: [
        ["The soup can", "Cylinder"],
        ["The ball", "Sphere"],
        ["The party hat", "Cone"],
        ["The dice", "Cube"],
      ],
    },
    check: {
      prompt: "The grown-up sets a cylinder block on the shelf and puts the cat right in front of it, closer to you. Where is the cat?",
      choices: ["Behind the cylinder", "In front of the cylinder", "Above the cylinder"],
      correct: 1,
    },
    reteach:
      "Let's feel each shape with our hands and find it in the room. Hold the circle card and trace around it with your finger: smooth, no corners, round. Now look up: the clock is round too, so the clock is a circle. Hold the square card and count the corners with me, one, two, three, four, all sides the same. Where is a square in our room? Now the cat moves. I put the cat on top of the shelf; we say above. I put the cat under the shelf; we say below. Right next to the shelf; beside. Now you put the cat behind the cube and say where it is.",
    transfer: {
      setting: "on the playground",
      prompt: "On the playground, the grown-up asks you to find a shape. The ball in the ball bin is round like a globe and rolls everywhere. Which shape name fits the ball?",
      choices: ["Circle", "Cube", "Sphere"],
      correct: 2,
    },
    show: {
      prompt: "Point to a shape the grown-up names in the room or in the picture, then say where the cat is when the grown-up moves it. When the cat sits next to the hexagon block, where is the cat?",
      choices: ["Beside the hexagon", "Below the hexagon", "In front of the triangle"],
      correct: 0,
      rubric: {
        what: "pointed to or named squares, circles, triangles, rectangles, hexagons, cubes, cones, cylinders, and spheres and used a position word to tell where an object was",
        notYet: "Names one or two shapes and uses pointing instead of position words, or mixes up flat and solid names.",
        partly: "Names most shapes and uses a position word after the adult offers two choices, such as above or below.",
        yes: "Names each shape asked for in the room or picture and tells where the cat is with the right position word, unprompted.",
      },
    },
  },
  "ccss.math.k.g.a.2": {
    materials: "a tray of foam shapes in many sizes, some turned sideways and upside down",
    teach:
      "A shape keeps its name no matter how big it is or which way it is turned. Look at this triangle: three straight sides, three corners. Now I spin it so one corner points down and it balances on its tip. Still three sides, still three corners, still a triangle. Here is a tiny square the size of my fingernail and a giant square as big as a book. Both have four sides the same length, so both are squares. This rectangle is lying down, and this one is standing tall and skinny. Both are rectangles. When I hunt for triangles on the tray, I count sides and corners on every shape, big or small, right side up or tipped, and I pull out every one that has three.",
    guided: {
      prompt: "This foam shape is balancing on one pointy corner with a flat side on top. It has three sides. What shape is it?",
      choices: ["A triangle, even upside down", "A rectangle", "It stops being a shape when it is upside down"],
      correct: 0,
      hint: "Count the sides. Three sides always make a triangle no matter where the corners point.",
    },
    practice: {
      prompt: "On the tray there is a square as small as a button and a square as big as your hand. Which shape name fits both of them?",
      choices: ["Only the big one is a square", "They are both squares", "The small one is a circle"],
      correct: 1,
    },
    sort: {
      prompt: "Match each foam shape to its name, no matter how it is turned or how big it is.",
      pairs: [
        ["Three sides, standing on its tip", "Triangle"],
        ["Four equal sides, turned like a diamond", "Square"],
        ["Tiny shape, round with no corners", "Circle"],
        ["Four sides, two long and two short, standing tall", "Rectangle"],
      ],
    },
    check: {
      prompt: "A friend says the long skinny shape standing up tall is not a rectangle because rectangles lie down. What do you tell your friend?",
      choices: ["Rectangles only lie down", "It is still a rectangle; four sides and four corners, two long and two short", "It turned into a triangle"],
      correct: 1,
    },
    reteach:
      "Let's turn one shape and watch it stay the same. Hold a triangle flat on the table, pointing up. Touch each side and count: one, two, three. Now turn it a little. Count again: one, two, three. Turn it all the way upside down, tip at the bottom. Count: one, two, three. The sides never change, so the name never changes. Now put the tiny triangle and the giant triangle side by side and count the sides on each. Three and three. Both are triangles. Now you turn the square any way you like and count its sides for me.",
    transfer: {
      setting: "at the art table",
      prompt: "At the art table there is a collage with lots of paper shapes stuck on crooked. The grown-up asks you to find every triangle. How do you know which pieces to point to?",
      choices: ["Only the ones pointing straight up", "Only the big ones", "Every piece with three straight sides, whatever size or tilt"],
      correct: 2,
    },
    show: {
      prompt: "Find every triangle on the tray of mixed foam shapes, big and small, tilted and upside down. Which shapes should you pull out?",
      choices: ["All shapes with three sides and three corners, however they are turned", "Only the triangles that are pointing up", "All the pointy shapes, including the diamonds"],
      correct: 0,
      rubric: {
        what: "named a shape shown rotated or in an unusual size and found every example of a named shape in a mixed set",
        notYet: "Names shapes only when they sit upright and medium-sized, or leaves out tilted and tiny examples during the hunt.",
        partly: "Finds most examples and names the tipped or odd-sized ones after the adult prompts them to count the sides.",
        yes: "Names shapes in any orientation or size and collects every triangle from the tray without a prompt.",
      },
    },
  },
  "ccss.math.k.g.a.3": {
    materials: "a pile of shape cards and wooden blocks, a blue tray with a flat-hand picture and a green tray with a fist picture",
    teach:
      "Some shapes are flat and some are solid. A flat shape lies down on the table like a piece of paper; you can slide your hand right over it and it does not stick up. This circle card is flat. This square card is flat. A solid shape is chunky; you can wrap your whole hand around it, and it can stand up or roll. This cube block is solid. This ball is solid. Watch me sort: I pick up the triangle card, pat it, it is flat, and it goes on the blue tray. I pick up the cone, wrap my hand around it, it is solid, and it goes on the green tray.",
    guided: {
      prompt: "Here is a soup can shape, a cylinder. You can wrap your hand all the way around it and it rolls. Which tray does it go on?",
      choices: ["The blue tray for flat shapes", "The green tray for solid shapes", "Either tray"],
      correct: 1,
      hint: "Can you hold it in your fist, or does it lie flat like paper?",
    },
    practice: {
      prompt: "The grown-up says, point to a flat shape. Which one do you point to?",
      choices: ["The rectangle card lying on the table", "The cube block", "The ball"],
      correct: 0,
    },
    sort: {
      prompt: "Match each shape to the tray it belongs on.",
      pairs: [
        ["Hexagon card", "Flat tray"],
        ["Sphere ball", "Solid tray"],
        ["Circle card", "Flat tray"],
        ["Cube block", "Solid tray"],
      ],
    },
    check: {
      prompt: "A friend puts the square card and the cube block together on the solid tray because both have square shapes on them. What is different about the card?",
      choices: ["The card is flat and belongs on the flat tray", "The card is a circle", "Nothing, they are the same"],
      correct: 0,
    },
    reteach:
      "Let's use our hands to decide. Put your hand flat on the table, palm down. Now slide a shape card under your hand. Does your hand stay flat? Yes, so the card is flat. Now try to slide the cube under your flat hand. It will not fit; your hand has to lift up and wrap around it. So the cube is solid. Flat hand means flat tray; wrapped hand means solid tray. Try with the next shape yourself: hand flat or hand wrapped?",
    transfer: {
      setting: "in the kitchen corner",
      prompt: "In the play kitchen, you find a paper plate and an orange. Which one is the solid shape?",
      choices: ["The orange", "The paper plate", "Both are flat"],
      correct: 0,
    },
    show: {
      prompt: "Sort this mixed pile of shape cards and blocks onto the flat tray and the solid tray. Then point to one flat shape and one solid shape when asked. Where does the cone block go?",
      choices: ["On the flat tray", "On the solid tray", "Off to the side"],
      correct: 1,
      rubric: {
        what: "sorted shape cards and blocks into flat and solid groups and pointed to a flat shape and a solid shape on request",
        notYet: "Sorts by color or by matching pictures, placing cards and blocks on the same tray.",
        partly: "Sorts most shapes correctly and fixes a misplaced one when the adult suggests patting it or wrapping a hand around it.",
        yes: "Sorts the whole pile into flat and solid trays and points to each kind when asked, without hints.",
      },
    },
  },
  "ccss.math.k.g.b.4": {
    materials: "a triangle card, a square card, a cube block, a rectangle card and a pipe cleaner",
    teach:
      "We can tell how two shapes are alike and how they are different. Here is a triangle card and a square card. Alike: both are flat, and both have straight sides and pointy corners. Different: the triangle has three sides and three corners; the square has four sides and four corners. I touch each side as I count. Now the square card and the cube block. Alike: the cube has a square on every face, so they look alike. Different: the card is flat and the cube is solid, with six faces. Here is a rectangle: these two long sides are the same length as each other, and the two short sides are the same as each other. I lay the pipe cleaner along a side to check.",
    guided: {
      prompt: "Look at the triangle card and the square card. Which tells one way they are different?",
      choices: ["The triangle has three sides and the square has four", "The triangle is solid and the square is flat", "They are both green"],
      correct: 0,
      hint: "Count the sides on each one with your finger.",
    },
    practice: {
      prompt: "The grown-up says, point to the corners of the rectangle. Where do you point?",
      choices: ["Along the long edges", "The four pointy places where sides meet", "The middle of the card"],
      correct: 1,
    },
    sort: {
      prompt: "Match each pair of shapes to one way they are alike.",
      pairs: [
        ["Square card and cube block", "Both have square faces"],
        ["Triangle card and square card", "Both are flat with straight sides"],
        ["Sphere ball and cylinder can", "Both can roll"],
      ],
    },
    check: {
      prompt: "A friend says the square and the rectangle are exactly the same. Which tells one way they are different?",
      choices: ["The square has corners and the rectangle does not", "The square is solid", "The rectangle has two long sides and two short sides; the square's sides are all the same"],
      correct: 2,
    },
    reteach:
      "Let's touch, count, and compare one thing at a time. Pick up the triangle. Run your finger along one side and say side. Keep going: side, side. Three sides. Touch each pointy place: corner, corner, corner. Now the square: side, side, side, side, and four corners. Which has more sides? The square. That is one way they are different. Now hold a card in one hand and the cube in the other. Pat the card: flat. Squeeze the cube: solid, with faces all around. That is another difference. Now you pick the rectangle and the square and tell me one way they are alike.",
    transfer: {
      setting: "in the block center",
      prompt: "In the block center you hold a long rectangle block and a short cube block. Which tells one way they are alike and one way they are different?",
      choices: ["Alike: both are round. Different: one is red", "Alike: both are solid with flat faces. Different: the rectangle block is longer than it is wide", "Alike: both are flat cards. Different: one has three sides"],
      correct: 1,
    },
    show: {
      prompt: "The grown-up shows two shapes. Tell one way they are alike and one way they are different, then point to the sides and corners when asked. For a square card and a triangle card, which is right?",
      choices: ["Alike: both flat with straight sides. Different: four sides and three sides", "Alike: both have three corners. Different: colors", "Alike: both solid. Different: the triangle rolls"],
      correct: 0,
      rubric: {
        what: "told one way two shapes are alike and one way they differ, and pointed to sides, corners, or equal parts on request",
        notYet: "Describes only color or size, or points to the middle of the shape when asked for sides or corners.",
        partly: "Gives one likeness or one difference and finds the other after the adult says to count the sides.",
        yes: "Gives a likeness and a difference using words like sides, corners, or faces, and points to the parts asked for without help.",
      },
    },
  },
  "ccss.math.k.g.b.5": {
    materials: "straws cut to three lengths, small clay balls, paper and a thick crayon",
    teach:
      "We can build shapes and we can draw them. To build a triangle, I take three straws. I poke a clay ball on the end of each one and bend them until the three straws meet at three corners with no gaps. Three straight sides, three corners: a triangle. For a square, I need four straws of the same length and four clay balls. For a rectangle, two long straws and two short ones. To draw a triangle, I put my crayon on the paper and make one straight line, turn, make a second straight line, turn, and draw the third line back to where I started so the ends meet. Then I count the sides I drew: one, two, three. A drawn triangle is closed up, not open.",
    guided: {
      prompt: "We want to build a square with straws and clay balls. How many straws and how many clay balls do we lay out?",
      choices: ["Three straws and three balls", "Four straws of the same length and four balls", "Four straws, two long and two short"],
      correct: 1,
      hint: "A square has four sides that are all the same length.",
    },
    practice: {
      prompt: "You draw a triangle with the crayon, but the last line stops before it reaches the first line, so there is a gap. What should you do?",
      choices: ["Draw the line a little farther so the ends meet and the shape closes", "Add a fourth line", "Leave it, triangles can have gaps"],
      correct: 0,
    },
    sort: {
      prompt: "Match each shape to the pieces you need to build it.",
      pairs: [
        ["Triangle", "Three straws, three clay balls"],
        ["Square", "Four straws the same length"],
        ["Rectangle", "Two long straws and two short straws"],
        ["Hexagon", "Six straws, six clay balls"],
      ],
    },
    check: {
      prompt: "A friend builds a shape with four straws, two long and two short, joined at four corners. Which shape did the friend build?",
      choices: ["A hexagon", "A square", "A rectangle"],
      correct: 2,
    },
    reteach:
      "Let's build it on top of a picture first. Lay the big triangle card on the table. Put one straw right on top of one side. Now another straw on the next side. The third straw goes on the last side. Press a clay ball onto each place where two straws touch; that is a corner. Lift the card away; your straw triangle stays. Now draw it: put your crayon at one clay ball and trace along the straw to the next ball, then to the next, then back to the first. Count the lines you made: three. You try the next shape, the square, on top of its card.",
    transfer: {
      setting: "in the sandbox",
      prompt: "In the sandbox there are no straws, only sticks. The grown-up asks you to make a rectangle in the sand. Which way works?",
      choices: ["Lay two long sticks and two short sticks so their ends touch at four corners", "Lay three sticks of any size in a pile", "Draw a circle in the sand with one stick"],
      correct: 0,
    },
    show: {
      prompt: "Build a shape the grown-up names from straws and clay balls, then draw the same shape with the crayon. For a triangle, what should the built and drawn shapes have?",
      choices: ["Four straight sides and four corners", "Three straight sides that meet at three corners, closed up", "Three sides with one open gap"],
      correct: 1,
      rubric: {
        what: "built a named shape from materials with the right number of sides and drew a recognizable version of it",
        notYet: "Joins straws into an open or wandering line, or draws loops and scribbles without straight sides that meet.",
        partly: "Builds the shape with the right count of sides and closes the drawing after the adult points to the gap.",
        yes: "Builds and draws the named shape with the correct number of straight sides meeting at corners, on their own.",
      },
    },
  },
  "ccss.math.k.g.b.6": {
    materials: "a tub of pattern blocks and outline cards of a hexagon, a rhombus and a rectangle",
    teach:
      "Small shapes can fit together to make a bigger shape. Watch my two green triangles. I slide them so their long sides touch; now they make one diamond shape, a rhombus, with four sides. Here are two square tiles cut corner to corner into triangles; when I push the two triangles together along the cut, they make a square again. Now look at this hexagon outline card. I put one green triangle inside with its point to the middle, then another, and another, each one touching the last. Six triangles fill the hexagon with no gaps and nothing sticking out over the line. If a gap shows, I slide a block over until it closes.",
    guided: {
      prompt: "Here are two green triangles. We push the long sides together so they touch. Which shape do they make together?",
      choices: ["A circle", "A rhombus with four sides", "A bigger triangle"],
      correct: 1,
      hint: "Count the sides of the shape they make once the triangles are touching.",
    },
    practice: {
      prompt: "You are filling the hexagon outline with green triangles. Five triangles are in and there is one empty wedge left. What do you do?",
      choices: ["Put a square block in the wedge", "Leave the wedge empty", "Fit one more green triangle in the wedge"],
      correct: 2,
    },
    sort: {
      prompt: "Match the blocks you join to the bigger shape they make.",
      pairs: [
        ["Two green triangles, long sides together", "A rhombus"],
        ["Six green triangles around a middle point", "A hexagon"],
        ["Two squares side by side", "A rectangle"],
        ["Two half-square triangles along the cut", "A square"],
      ],
    },
    check: {
      prompt: "A friend fills the rectangle outline with two squares, but one square hangs out past the line and there is a gap at the other end. What should the friend do?",
      choices: ["Slide the square back inside the line so the two squares touch", "Add a triangle on top", "Take all the blocks out"],
      correct: 0,
    },
    reteach:
      "Let's fill the outline one block at a time and check with our finger. Put the hexagon card down. Pick one green triangle and set it with its point touching the dot in the middle. Run your finger along its edges; the edge should sit right on the outline line. Now a second triangle, pointing to the dot, touching the first one. Finger check: no gap? Good. Keep going around, one at a time, until the whole card is covered. Now you join two triangles by yourself and tell me what shape you made.",
    transfer: {
      setting: "at the sandwich table",
      prompt: "At snack, your sandwich is cut from one corner to the other into two triangles. How can you make it look like a square again?",
      choices: ["Stack one triangle on top of the other", "Push the two triangles together along the cut edge", "Cut each triangle in half again"],
      correct: 1,
    },
    show: {
      prompt: "Fill the rhombus outline with pattern blocks so there are no gaps, then join two triangles and name the shape they make. Which shows the job done?",
      choices: ["Blocks cover the outline with no gaps and two triangles make a rhombus", "Blocks sit in a pile beside the outline", "One triangle in the outline with the rest empty"],
      correct: 0,
      rubric: {
        what: "joined blocks to fill the outline of a larger shape with no gaps and combined two simple shapes to make and name a new shape",
        notYet: "Places blocks inside the outline but leaves gaps or overhangs, or keeps the two triangles apart.",
        partly: "Fills the outline and closes gaps after the adult points to them, and names the new shape with a choice offered.",
        yes: "Fills the outline with no gaps or overhangs and joins two triangles into a rhombus or square, naming it unprompted.",
      },
    },
  },
  "ccss.math.k.md.a.1": {
    materials: "a backpack, a ribbon, a water bottle and a stuffed elephant",
    teach:
      "Things have parts we can measure. Look at this ribbon. I can measure how long it is, from one end to the other. Here is a backpack. I can measure how heavy it is when I lift it, and how big it is, how much it can hold. This water bottle: I can measure how tall it stands, how heavy it is, and how much water fits inside. One object can have more than one thing to measure. The stuffed elephant is tall, and it is also heavy, and its trunk is long. When the grown-up shows me something and asks what we could measure, I think: how long, how tall, how heavy, how much it holds.",
    guided: {
      prompt: "Look at this long ribbon. The grown-up asks what we could measure about the ribbon. Which answer names something we can measure?",
      choices: ["How long it is", "Its name", "What color it is"],
      correct: 0,
      hint: "Which answer could be more or less, like a lot or a little?",
    },
    practice: {
      prompt: "Here is the water bottle. Name two different things about it we could measure.",
      choices: ["How tall it is and what it is called", "How tall it is and how heavy it is", "Its color and its brand"],
      correct: 1,
    },
    sort: {
      prompt: "Match each object to something about it you could measure.",
      pairs: [
        ["Ribbon", "How long it is"],
        ["Backpack", "How heavy it is"],
        ["Water bottle", "How much it holds"],
        ["Elephant", "How tall it is"],
      ],
    },
    check: {
      prompt: "A friend says the only thing you can measure about the elephant is how tall it is. What is another thing about the elephant that can be measured?",
      choices: ["Whether it is gray", "Whether it is soft", "How heavy it is"],
      correct: 2,
    },
    reteach:
      "Let's use our bodies to find what can be measured. Pick up the backpack. Feel the pull on your arms? That is how heavy it is; heavy is something we can measure. Set it down and stretch your arms along the ribbon from end to end. That stretch is how long it is. Stand the bottle up next to your hand. That is how tall it is. Now hold the elephant. Is there a pull in your arms? Then we can measure how heavy. Can you stretch along it? Then we can measure how long or how tall. You hold the backpack and tell me two things about it we could measure.",
    transfer: {
      setting: "in the cubby room",
      prompt: "In the cubby room you pick up a friend's rain boot. Which tells two different things about the boot that could be measured?",
      choices: ["How tall it is and how heavy it is", "Its color and its owner", "Whether it is wet or muddy"],
      correct: 0,
    },
    show: {
      prompt: "The grown-up hands you an object. Name or point to two different things about it that can be measured. For the backpack, which is right?",
      choices: ["Its color and its zipper", "How heavy it is and whose it is", "How heavy it is and how much it holds"],
      correct: 2,
      rubric: {
        what: "named or pointed to a measurable attribute of an object and gave two different measurable attributes for a single object",
        notYet: "Names color, owner, or what the object is for when asked what could be measured.",
        partly: "Names one measurable attribute alone and a second after the adult prompts with a question like how heavy or how long.",
        yes: "Names two different measurable attributes, such as length and weight, for the object without prompting.",
      },
    },
  },
  "ccss.math.k.md.a.2": {
    materials: "two crayons of different lengths, a rock, a cotton ball, a balance scale and a strip of tape as a start line",
    teach:
      "To see which of two things is longer, we line them up. I lay the red crayon and the blue crayon side by side with their bottoms touching the tape line. Both start at the same place. Now I look at the other ends: the red crayon sticks out farther. Red is longer, blue is shorter. If I did not line up the ends, I could be fooled. To see which is heavier, I hold the rock in one hand and the cotton ball in the other. The rock pushes my hand down more. Rock is heavier, cotton ball is lighter. On the balance scale, the heavier side drops down and the lighter side goes up.",
    guided: {
      prompt: "We line up the two crayons with their bottoms on the tape line. The blue crayon's top sticks out past the red one. Which crayon is longer?",
      choices: ["The red crayon", "The blue crayon", "They are the same"],
      correct: 1,
      hint: "Look at the tops. Which crayon reaches farther past the other?",
    },
    practice: {
      prompt: "You put the rock on one side of the balance scale and the cotton ball on the other. The rock's side drops down low. Which one is heavier?",
      choices: ["The rock", "The cotton ball", "They weigh the same"],
      correct: 0,
    },
    sort: {
      prompt: "Match what you see when comparing to what it means.",
      pairs: [
        ["Sticks out farther past the start line", "Longer"],
        ["Does not reach as far from the start line", "Shorter"],
        ["Pushes your hand down more", "Heavier"],
        ["Side of the scale that goes up", "Lighter"],
      ],
    },
    check: {
      prompt: "A friend says the yellow crayon is longer, but the two crayons were not lined up; the yellow one was just placed higher on the table. What should the friend do to compare them fairly?",
      choices: ["Pick the brighter crayon", "Hold them both in one hand", "Slide both crayons so their bottoms touch the same line, then look at the tops"],
      correct: 2,
    },
    reteach:
      "Let's make the start line do the work. Put your finger on the tape. Slide the red crayon down until its bottom touches your finger. Slide the blue crayon down until its bottom touches your finger too. Now both start together, like two friends standing on the same line. Look only at the tops. Which one is taller? That one is longer; say longer and touch it. Say shorter and touch the other. For heavy, hold out two flat hands. I put the rock in one hand and the cotton ball in the other. Which hand wants to sink down? That is heavier. Now you line up these two pencils on the tape.",
    transfer: {
      setting: "at the fruit bowl",
      prompt: "At the fruit bowl you hold a big apple in one hand and a single grape in the other. One hand sinks down more. Which one is heavier and how did you know?",
      choices: ["The grape, because it is smaller", "The apple, because my hand with the apple sank down more", "They are the same because they are both fruit"],
      correct: 1,
    },
    show: {
      prompt: "Line up two objects with their ends on the start line and point to the longer one and the shorter one. Then compare two objects for heavier and lighter with your hands or the scale. For a long spoon and a short spoon lined up on the tape, which is right?",
      choices: ["Point to the spoon that sticks out farther as longer and the other as shorter", "Point to the shinier spoon as longer", "Say they are the same because they are both spoons"],
      correct: 0,
      rubric: {
        what: "lined up two objects to show longer and shorter and compared two objects on another attribute such as heavier and lighter",
        notYet: "Compares without lining up the ends, or picks heavier by size or color alone.",
        partly: "Points to longer and shorter after the adult lines up the ends, and finds heavier using the scale with guidance.",
        yes: "Lines up the ends on their own, points to longer and shorter, and shows heavier and lighter with hands or the scale.",
      },
    },
  },
  "ccss.math.k.md.b.3": {
    materials: "a bin of toy cars, trucks and boats, and three sorting hoops",
    teach:
      "Sorting means putting things that go together in the same group. Look at this mixed bin of toys. I set out three hoops: one for cars, one for trucks, one for boats. I pick up a toy and ask, what is it? A car. It goes in the car hoop. A boat goes in the boat hoop. When the bin is empty, every toy has a group. Then I count each hoop. Cars: one, two, three, four, five, six. Six cars. Trucks: one, two, three. Three trucks. Boats: one, two, three, four. Four boats. Six is the biggest count, so cars have the most. Three is the smallest count, so trucks have the fewest.",
    guided: {
      prompt: "You pick a red fire truck out of the bin. Which hoop does it go in?",
      choices: ["The car hoop", "The truck hoop", "The boat hoop"],
      correct: 1,
      hint: "Ask yourself what kind of toy you are holding before you put it down.",
    },
    practice: {
      prompt: "The toys are sorted. We counted five cars, seven trucks and two boats. Which group has the most?",
      choices: ["Cars", "Boats", "Trucks"],
      correct: 2,
    },
    sort: {
      prompt: "Match each toy from the bin to the hoop where it belongs.",
      pairs: [
        ["Yellow taxi", "Car hoop"],
        ["Sailboat", "Boat hoop"],
        ["Dump truck", "Truck hoop"],
        ["Blue sports car", "Car hoop"],
      ],
    },
    check: {
      prompt: "After sorting, there are eight boats, four cars and six trucks. Which group has the fewest?",
      choices: ["Cars", "Boats", "Trucks"],
      correct: 0,
    },
    reteach:
      "Let's sort one toy at a time and say its name out loud. Pick up one toy. Say what it is: boat. Put it in the boat hoop and say boat again. Pick up the next one: car. Car hoop. Do not pick up the next toy until the one in your hand has a hoop. When the bin is empty, we count one hoop at a time, touching each toy: one, two, three. Put a number card by each hoop. Then we look at the number cards. The biggest number is the most; the smallest number is the fewest. Now you sort the next three toys and tell me which hoop each goes in.",
    transfer: {
      setting: "in the laundry basket",
      prompt: "In the laundry basket there are socks, shirts and hats all mixed up. You sort them into three piles and count: six socks, three shirts and one hat. Which pile has the fewest?",
      choices: ["Socks", "Shirts", "Hats"],
      correct: 2,
    },
    show: {
      prompt: "Sort the mixed bin into the three hoops, count each hoop, and point to the group with the most and the group with the fewest. With four cars, nine trucks and six boats, which is right?",
      choices: ["Most: boats. Fewest: trucks", "Most: trucks. Fewest: cars", "Most: cars. Fewest: boats"],
      correct: 1,
      rubric: {
        what: "sorted a mixed collection into given categories, counted each category, and identified the categories with the most and the fewest",
        notYet: "Mixes kinds of toys within a hoop, or names most and fewest by how big the toys look instead of by count.",
        partly: "Sorts and counts each hoop correctly and finds most and fewest after the adult reads the counts back.",
        yes: "Sorts every toy correctly, counts each hoop, and points to the most and fewest groups using the counts, unaided.",
      },
    },
  },
  "ccss.math.k.nbt.a.1": {
    materials: "a ten frame mat, twenty red counters, a stick of ten linking cubes, loose cubes and equation cards",
    teach:
      "Teen numbers are made of one ten and some extra ones. Watch me build fourteen. I fill the ten frame first: one, two, three, all the way to ten. The frame is full; that is one ten. Then I put the extra counters below the frame: one, two, three, four. Ten in the frame and four more makes fourteen. I point to the full frame and say, this is the ten. I point to the four and say, these are the extra ones. The equation card that tells this story says 14 = 10 + 4. With cubes, a stick of ten is the ten, and the loose cubes are the ones. Sixteen is one stick of ten and six loose cubes: 16 = 10 + 6.",
    guided: {
      prompt: "Our ten frame is full and there are three more counters below it. What number did we build?",
      choices: ["Three", "Thirteen", "Thirty"],
      correct: 1,
      hint: "The full frame is ten. Ten and three more is thirteen.",
    },
    practice: {
      prompt: "The grown-up says, build seventeen. The ten frame is full. How many counters go below the frame?",
      choices: ["Seventeen counters", "Ten counters", "Seven counters"],
      correct: 2,
    },
    sort: {
      prompt: "Match each built teen number to the card that tells its story.",
      pairs: [
        ["Full frame and 2 more", "12 = 10 + 2"],
        ["Full frame and 8 more", "18 = 10 + 8"],
        ["Full frame and 5 more", "15 = 10 + 5"],
        ["A stick of ten and 9 loose cubes", "19 = 10 + 9"],
      ],
    },
    check: {
      prompt: "Here is a stick of ten cubes and six loose cubes on the table. The grown-up asks, which part is the ten? Where do you point?",
      choices: ["The stick of ten cubes", "The six loose cubes", "Both together"],
      correct: 0,
    },
    reteach:
      "Let's build it slowly with the frame. Say the number with me: eleven. First we always make the ten. Drop one counter in each box of the frame and count until it is full: ten. Pat the frame and say ten. Now how many more? Eleven is ten and one more, so one counter goes under the frame. Pat it and say one. Ten and one is eleven. Now I pick up the card that says 11 = 10 + 1 and set it next to our build. Let's do twelve. You fill the frame, then you put the extra ones below.",
    transfer: {
      setting: "at the egg carton",
      prompt: "At the kitchen table there is an egg carton with ten eggs, every cup full, and five more eggs in a bowl next to it. How many eggs are there, and which part is the ten?",
      choices: ["Fifteen eggs; the full carton is the ten", "Five eggs; the bowl is the ten", "Fifty eggs; the carton is the ten"],
      correct: 0,
    },
    show: {
      prompt: "Build the teen number the grown-up names with the ten frame and counters, point to the ten and the extra ones, and pick the equation card that matches. For thirteen, which is right?",
      choices: ["Three counters in the frame; 13 = 3 + 1", "Full frame plus 3 below; 13 = 10 + 3", "Full frame plus 13 below; 13 = 10 + 13"],
      correct: 1,
      rubric: {
        what: "built a teen number as ten ones and extra ones, pointed to the ten and the ones, and selected the matching decomposition",
        notYet: "Counts out the teen number as loose counters without making a group of ten, or points to the extras when asked for the ten.",
        partly: "Fills the frame and adds the extras, then names the ten and the ones after the adult pats the frame.",
        yes: "Builds the ten and the extra ones, points to each part correctly, and picks the matching equation card without help.",
      },
    },
  },
  "ccss.math.k.oa.a.1": {
    materials: "ten toy fish, a blue felt pond and expression cards",
    teach:
      "We can show adding and taking away with things we can move. Here is the felt pond. Three fish swim in. Then two more fish swim in. I push the two groups together and count all: five. That is adding; the pond got more. Now a new story: five fish in the pond, and one swims away. I slide one fish off the pond. Now there are four. That is taking away; the pond got less. I can show the same stories on my fingers: three fingers up, two more up, five. Or with claps: clap three times, then two more. The card 3 + 2 tells the adding story. The card 5 - 1 tells the taking-away story, and I match each card to the picture that shows it.",
    guided: {
      prompt: "The story is: four fish swim in the pond, then two more fish swim in. How do we show it with the fish?",
      choices: ["Put four fish down, then add two more and count them all", "Put four fish down and take two away", "Put two fish down only"],
      correct: 0,
      hint: "Did the pond get more fish or fewer fish? More means we add.",
    },
    practice: {
      prompt: "Look at this picture: six fish in the pond, and two of them have an arrow swimming away. Which card tells this story?",
      choices: ["6 + 2", "6 - 2", "2 + 6"],
      correct: 1,
    },
    sort: {
      prompt: "Match each card to the fish picture that shows it.",
      pairs: [
        ["3 + 2", "Three fish and two more fish joining"],
        ["5 - 1", "Five fish with one swimming away"],
        ["4 + 4", "Four fish and four more fish joining"],
        ["7 - 3", "Seven fish with three swimming away"],
      ],
    },
    check: {
      prompt: "Show 7 - 4 with your fingers. What do you do?",
      choices: ["Hold up seven fingers and then four more", "Hold up four fingers only", "Hold up seven fingers, then put four of them down and count what is left"],
      correct: 2,
    },
    reteach:
      "Let's act the story out with our whole bodies first. Two friends stand on the rug like fish in the pond. One more friend swims in. Count everyone: three. We got more, so that is adding, and we can say two plus one. Now one friend swims away and sits down. Count who is left: two. We got fewer, so that is taking away. Now we do it small with the toy fish on the felt: put down two, swim one in, count. Then swim one away, count. You put the fish down for the story: three fish, then one more comes.",
    transfer: {
      setting: "at the bird feeder",
      prompt: "At the window you see five birds at the feeder. Three fly away. Which shows the story with your fingers?",
      choices: ["Five fingers up, then three more fingers up", "Three fingers up, then two more", "Five fingers up, then fold three down, leaving two"],
      correct: 2,
    },
    show: {
      prompt: "The grown-up tells a fish story, and you show it with the fish, your fingers, or claps. Then match the card to the picture. For the story, two fish in the pond and six more swim in, which card is right?",
      choices: ["6 - 2", "2 + 6", "2 - 6"],
      correct: 1,
      rubric: {
        what: "acted out an addition or subtraction situation within 10 with objects, fingers, drawings, or sounds and matched an expression to its picture",
        notYet: "Moves fish randomly or shows the same action for adding and taking away, and picks cards by the numbers alone.",
        partly: "Acts out the story correctly and matches the card after the adult asks whether the pond got more or fewer.",
        yes: "Shows adding by joining and taking away by removing, with objects or fingers, and matches each card to its picture unprompted.",
      },
    },
  },
  "ccss.math.k.oa.a.2": {
    materials: "a paper plate, ten cookie counters, a part-part-whole mat and equation cards",
    teach:
      "A story problem is a little story with numbers, and we can build it to find the answer. Listen: Maya has four cookies on her plate. Her dad gives her three more. How many cookies does Maya have now? I put four cookie counters on the plate. Her dad gives three more, so I add three to the plate. Now I count all the cookies: seven. Maya has seven cookies. The card 4 + 3 = 7 tells her story. Another story: there are eight cookies on the plate and the puppy eats two. I take two counters off. Six are left. The card 8 - 2 = 6 matches. For a story with two kinds mixed together, like five chocolate cookies and two vanilla cookies, I put each kind on its own side of the mat, then count all to find how many cookies altogether.",
    guided: {
      prompt: "Here is the story: Leo has six crackers. He eats two. How many crackers does Leo have left? Let's build it. What do we do with the counters?",
      choices: ["Put out six and add two more", "Put out six and take two away, then count what is left", "Put out two only"],
      correct: 1,
      hint: "Leo ate the crackers, so they are gone from his plate.",
    },
    practice: {
      prompt: "The story: there are three cookies on the plate, then Grandma puts five more on. Build it with your counters. How many cookies are on the plate now?",
      choices: ["Eight cookies", "Two cookies", "Five cookies"],
      correct: 0,
    },
    sort: {
      prompt: "Match each cookie story to the card that tells it.",
      pairs: [
        ["4 cookies, then 3 more are given", "4 + 3 = 7"],
        ["8 cookies, the puppy eats 2", "8 - 2 = 6"],
        ["5 chocolate and 2 vanilla together", "5 + 2 = 7"],
        ["9 cookies, 4 get shared away", "9 - 4 = 5"],
      ],
    },
    check: {
      prompt: "The story: seven kids are at the table. Four kids go wash their hands. How many kids are still at the table? Which card matches after you build it?",
      choices: ["7 + 4 = 11", "4 - 3 = 1", "7 - 4 = 3"],
      correct: 2,
    },
    reteach:
      "Let's listen for the action in the story, then build one part at a time. I say: there are two cookies on the plate. Stop. Put two counters on the plate. I say: Mom gives three more. Stop. Did more come or did some go away? More came, so we add three to the plate. Now count all the counters on the plate: one, two, three, four, five. Five is the answer. Say it with me: two and three more is five. Now I will tell a story where cookies go away, and you take them off the plate when you hear the words eats or gives away.",
    transfer: {
      setting: "in the garden",
      prompt: "In the garden there are nine tomatoes on the vine. A bird pecks three of them and we throw those away. Build it with counters. How many good tomatoes are left?",
      choices: ["Twelve", "Six", "Three"],
      correct: 1,
    },
    show: {
      prompt: "The grown-up tells a story problem within 10. Build it with the counters, show the answer, and pick the matching card. For the story, there are five apples in the bowl and two more are added, which is right?",
      choices: ["Build five, take two off; 5 - 2 = 3", "Build five, add two; 5 + 2 = 7", "Build two, add two; 2 + 2 = 4"],
      correct: 1,
      rubric: {
        what: "solved add-to, take-from, put-together, and take-apart story problems within 10 by building or drawing and selected a matching equation",
        notYet: "Puts out counters for the first number only, or adds for every story whether things come or go.",
        partly: "Builds the story and finds the answer, and picks the matching card after the adult rereads the story.",
        yes: "Builds the story with the correct action, states the answer, and selects the matching equation card without help.",
      },
    },
  },
  "ccss.math.k.oa.a.3": {
    materials: "seven two-color beans, a cup, a two-part mat with a line down the middle, and drawing paper",
    teach:
      "A number can be broken into two smaller parts in different ways. I have seven beans. I put them all in the cup, shake, and spill them onto the mat. Some beans land on the left side and some land on the right. Let me count: five on the left, two on the right. Five and two make seven. I shake and spill again. This time four landed on the left and three on the right. Four and three also make seven. Same seven beans, a different split. I draw what I see: five dots and two dots, and I say seven is five and two. The card for that split says 7 = 5 + 2.",
    guided: {
      prompt: "We spill six beans. Three land on the left side of the mat and the rest land on the right. How many beans are on the right side?",
      choices: ["Six", "Three", "Nine"],
      correct: 1,
      hint: "Count the beans on the right side. All six beans are on the mat somewhere.",
    },
    practice: {
      prompt: "You spilled eight beans and got six on the left and two on the right. The grown-up asks for a different way to split eight. Which split is different and still makes eight?",
      choices: ["Six and two again", "Five and three", "Eight and two"],
      correct: 1,
    },
    sort: {
      prompt: "Match each spill of five beans to the card that records it.",
      pairs: [
        ["Four on the left, one on the right", "5 = 4 + 1"],
        ["Two on the left, three on the right", "5 = 2 + 3"],
        ["Five on the left, none on the right", "5 = 5 + 0"],
        ["One on the left, four on the right", "5 = 1 + 4"],
      ],
    },
    check: {
      prompt: "A friend spilled seven beans and drew six dots on one side and one dot on the other. Then the friend picked a card that says 7 = 5 + 2. Does the card match the drawing?",
      choices: ["Yes, both show seven", "Yes, five and two is close to six and one", "No, the drawing shows six and one, so the card should say 7 = 6 + 1"],
      correct: 2,
    },
    reteach:
      "Let's split the beans with our hands instead of shaking. Count out four beans into a row. Put your hands on the mat, one on each side. Slide one bean to the left side and the rest to the right. Count each side: one on the left, three on the right. One and three is four. Now slide one more bean over to the left. Count: two and two. Still four beans, a new way to split them. Each time, I draw dots on the paper to match. Now you slide the beans to make a split of four that we have not made yet.",
    transfer: {
      setting: "at the flower vases",
      prompt: "You have six flowers to put into two vases. You already put four in one vase and two in the other. The grown-up asks for a different way. Which is a different way to share all six flowers between the two vases?",
      choices: ["Three in each vase", "Four and two again", "Six in one vase and six in the other"],
      correct: 0,
    },
    show: {
      prompt: "Take a group of up to ten beans and show two different ways to split it into two parts, then pick the card for one split. With nine beans, which pair of splits is right?",
      choices: ["Four and five, then nine and zero", "Four and four, then five and five", "Nine and nine, then zero and zero"],
      correct: 0,
      rubric: {
        what: "split a set of up to 10 objects into two parts in at least two different ways and recorded a chosen split",
        notYet: "Moves beans around without keeping all of them in two groups, or gives the same split twice when asked for another.",
        partly: "Shows one split alone and finds a second different split after the adult suggests moving one bean across.",
        yes: "Shows two different splits of the same total on their own and chooses the drawing or card that records one of them.",
      },
    },
  },
  "ccss.math.k.oa.a.4": {
    materials: "a ten frame, red counters, yellow counters and make-ten equation cards",
    teach:
      "Ten is a special number because the ten frame holds exactly ten. Watch. I put six red counters on the frame, filling the top row of five and one in the bottom row. How many empty boxes are left? I touch each one: one, two, three, four. Four empty boxes. I fill them with yellow counters. Now the frame is full: ten. Six red and four yellow make ten, so six needs four more to make ten. The card says 6 + 4 = 10. Another one: three red counters. Empty boxes: seven. Three and seven make ten. The yellow counters always show how many more we needed.",
    guided: {
      prompt: "There are eight red counters on the ten frame. We touch and count the empty boxes together. How many yellow counters do we need to fill the frame and make ten?",
      choices: ["Eight", "Two", "Eighteen"],
      correct: 1,
      hint: "Count only the empty boxes with your finger.",
    },
    practice: {
      prompt: "Put five red counters on the ten frame, filling the top row. How many more counters make ten?",
      choices: ["Five more", "Ten more", "Two more"],
      correct: 0,
    },
    sort: {
      prompt: "Match each number of red counters on the frame to how many yellow counters fill it up to ten.",
      pairs: [
        ["Seven red counters", "Three more"],
        ["Two red counters", "Eight more"],
        ["Nine red counters", "One more"],
        ["Four red counters", "Six more"],
      ],
    },
    check: {
      prompt: "A friend has one red counter on the frame and says, I need one more to make ten. What do you see when you look at the empty boxes?",
      choices: ["One empty box, the friend is right", "Nine empty boxes, so nine more are needed", "Ten empty boxes"],
      correct: 1,
    },
    reteach:
      "Let's use both rows of the frame to help. The top row holds five. Put your red counters in starting at the top left. Say we have seven: the top row is full, that is five, and two more sit in the bottom row. Now the bottom row has empty boxes. Touch each empty box and drop in a yellow counter as you count: one, two, three. Three yellows filled the frame. Seven and three is ten. Pick up the card that says 7 + 3 = 10. Now you put four red counters in and fill the rest with yellow.",
    transfer: {
      setting: "at the muffin tin",
      prompt: "In the kitchen there is a muffin tin with ten cups. Four cups already have paper liners in them. How many more liners do you need so every cup has one?",
      choices: ["Four more", "Ten more", "Six more"],
      correct: 2,
    },
    show: {
      prompt: "The grown-up puts some red counters on the ten frame. Fill the empty boxes with yellow counters, say how many more made ten, and pick the matching card. For three red counters, which is right?",
      choices: ["Seven yellow; 3 + 7 = 10", "Three yellow; 3 + 3 = 10", "Ten yellow; 3 + 10 = 10"],
      correct: 0,
      rubric: {
        what: "filled a ten frame from a start of 1 to 9 counters, named how many more made ten, and recorded the make-ten pair",
        notYet: "Fills the frame but names the red count or ten as how many more, or keeps adding past the frame.",
        partly: "Fills the empty boxes and names how many more after the adult asks them to count only the yellow counters.",
        yes: "Fills the frame, states how many more were needed without recounting the reds, and picks the matching card on their own.",
      },
    },
  },
};
