/**
 * K lesson sources — science (k12w1-science-k-8 + ngss-k2-physical-science, Spark).
 * Authored per skill against the catalogue evidence statements; see README.md.
 */
export const lessons = {
  "aivo.science.k.ask-with-question-card": {
    materials: "a mystery bag with a pinecone inside and two question cards: the eye card (what is it?) and the hands card (what does it do?)",
    teach:
      "Scientists ask questions about things they notice. Here is a mystery bag. I reach in and pull out a pinecone! I have never looked at one this close. I have two question cards on the table. This card with the big eye asks 'What is it?' This card with the hands asks 'What does it do?' When I want to know a thing's name, I tap the eye card. When I want to know what it does, I tap the hands card. I am wondering if a pinecone can open and close, so I tap the hands card and say, 'What does it do?'",
    guided: {
      prompt: "The grown-up puts a shiny magnet on the table. You want to know its name. Which card do you tap to ask?",
      choices: ["The eye card that asks what is it", "The hands card that asks what does it do", "The sun card from the weather chart"],
      correct: 0,
      hint: "You want the name. Which card asks for a name?",
    },
    practice: {
      prompt: "A feather floats down and lands slowly on the rug. You want to find out why it floated instead of dropping. Which question card asks about that?",
      choices: ["The eye card, what is it", "The hands card, what does it do", "No card, feathers are not interesting"],
      correct: 1,
    },
    sort: {
      prompt: "Match each wondering to the question card that asks it.",
      pairs: [
        ["I want the name of this shell", "What is it? card"],
        ["I want to see if the top spins", "What does it do? card"],
        ["I want to know if the magnet sticks", "What does it do? card"],
        ["I want to know what this seed is called", "What is it? card"],
      ],
    },
    check: {
      prompt: "A friend finds a bumpy brown seed pod outside and does not know its name. What is a question the friend could ask about it?",
      choices: ["Can I go to lunch now?", "Is it raining today?", "What is it?"],
      correct: 2,
    },
    reteach:
      "Let's practice asking with just our bodies first. I will hold up the pinecone. If you want to know its name, point to the eye card and I will say the question with you: what is it? Now watch me squeeze the pinecone. If you wonder whether it does something, point to the hands card and we say: what does it do? Let's try with this smooth rock. Look at it. Pick one card and point. Now I say the question and you can say it too, or just point. Either way, you asked a science question.",
    transfer: {
      setting: "on the nature walk",
      prompt: "On the nature walk you spot a bright orange mushroom you have never seen before. Which is a question you could ask about the mushroom?",
      choices: ["What is it?", "I like orange", "Mushrooms are soft"],
      correct: 0,
    },
    show: {
      prompt: "The grown-up sets out a new object you have not seen before, next to the two question cards. Show how you ask about it. Which shows asking a question?",
      choices: ["Looking at the object and walking away", "Pointing to the eye card or the hands card, or saying the question", "Putting the object back in the bag"],
      correct: 1,
      rubric: {
        what: "asks a question about a new object by pointing to a question card, signing, or saying it",
        notYet: "Looks at or handles the new object but does not point to a card, sign or say a question.",
        partly: "Points to a question card after the adult holds up both cards and asks which one.",
        yes: "Chooses a question card, signs or says a question about the object without being prompted.",
      },
    },
  },
  "aivo.science.k.measure-with-cubes": {
    materials: "a bucket of snap cubes, a crayon, a marker and number cards 1 to 10",
    teach:
      "We can measure how long something is with snap cubes. Here is a crayon. I put the first cube right at the end of the crayon. The next cube snaps on, touching the first one, no gap. I keep snapping cubes until I reach the other end of the crayon. Now I count them: one, two, three, four, five. The crayon is five cubes long! I hold up the number card that says five. If I left big spaces between the cubes, my count would not be true, so the cubes have to touch.",
    guided: {
      prompt: "Look at the two cube lines beside the marker. One line has the cubes touching end to end. The other line has big spaces between the cubes. Which line measures the marker the right way?",
      choices: ["The line with big spaces between cubes", "The line with cubes touching end to end", "Both lines measure it the same"],
      correct: 1,
      hint: "Touch the cubes. Can you fit a finger in between any of them?",
    },
    practice: {
      prompt: "You snapped cubes along the glue stick and counted one, two, three, four. Which number card shows how many cubes long the glue stick is?",
      choices: ["The six card", "The four card", "The two card"],
      correct: 1,
    },
    sort: {
      prompt: "Match each line of cubes to what it tells us about the object.",
      pairs: [
        ["Three cubes touching along the eraser", "Three cubes long"],
        ["Six cubes touching along the spoon", "Six cubes long"],
        ["Cubes with big gaps along the pencil", "Measure again and close the gaps"],
      ],
    },
    check: {
      prompt: "The marker is eight cubes long. The crayon is five cubes long. Which one is longer?",
      choices: ["The crayon, five cubes", "They are the same length", "The marker, eight cubes"],
      correct: 2,
    },
    reteach:
      "Let's measure slowly with our fingers leading the way. Put your finger on the very end of the crayon. Set one cube right there. Now slide the next cube until it clicks against the first one. Say 'click' every time a cube touches. Click, click, click, until you reach the crayon's other end. Now touch each cube and count out loud with me: one, two, three, four, five. Find the five card and lay it next to the crayon. More cubes means longer. Now you snap the first two cubes onto the marker.",
    transfer: {
      setting: "at the block center",
      prompt: "At the block center you measure two toy trains with cubes. The red train is nine cubes long and the blue train is six cubes long. Which train is longer?",
      choices: ["The blue train with six cubes", "The red train with nine cubes", "Neither, trains cannot be measured"],
      correct: 1,
    },
    show: {
      prompt: "Measure the scissors and the pencil with snap cubes, show each count with a number card, and tell which is longer. Which shows a good measurement?",
      choices: ["Cubes touching end to end along each object, a number card for each, and the bigger count named longer", "Cubes piled in a heap next to each object", "A number card picked without lining up any cubes"],
      correct: 0,
      rubric: {
        what: "lines up snap cubes end to end along an object, shows the count, and uses the counts to tell which of two objects is longer",
        notYet: "Places cubes near the object with large gaps or crooked, and the count does not match the cubes.",
        partly: "Lines up cubes and counts correctly, but names the longer object only after the adult asks which number is bigger.",
        yes: "Lines up touching cubes along both objects, shows each count, and names the longer one on their own.",
      },
    },
  },
  "aivo.science.k.point-to-evidence": {
    materials: "an ice cube in a dish on the sunny windowsill, the class drawing of it, and three photos from the week",
    teach:
      "When someone asks, 'How do you know?', scientists do not just say 'because.' They show the thing they saw. This morning we put an ice cube in a dish on the sunny windowsill. Now look: the dish is full of water and the ice is tiny. I say, 'The ice melted.' If you ask me how I know, I point to the dish of water. That is my evidence, the thing I really saw. I can also point to our drawing of the melting ice. Showing the real thing or the picture of it is how we show how we know.",
    guided: {
      prompt: "The grown-up says, 'You told me the ice melted. How do you know?' What do you point to?",
      choices: ["The dish with water in it on the windowsill", "The clock on the wall", "The pencil box on the shelf"],
      correct: 0,
      hint: "Where is the thing that used to be ice? Point to what you really saw.",
    },
    practice: {
      prompt: "Our class watched the bean seed in the clear cup and saw a white root poke out. Which drawing matches what we observed?",
      choices: ["A drawing of a flower with red petals", "A drawing of a seed with a small white root coming out", "A drawing of a tall tree with apples"],
      correct: 1,
    },
    sort: {
      prompt: "Match what we said to the evidence that shows how we know.",
      pairs: [
        ["The ice melted", "The dish of water on the windowsill"],
        ["The bean seed grew a root", "The clear cup with the seed and root"],
        ["The ramp made the car go far", "The chalk mark where the car stopped"],
      ],
    },
    check: {
      prompt: "We dropped a rock and a feather at the same time and the rock landed first. The grown-up asks, 'How do you know the rock landed first?' Which shows how we know?",
      choices: ["Point to our photo of the rock on the floor while the feather is still drifting down", "Say 'because rocks are heavy' and look away", "Point to the window"],
      correct: 0,
    },
    reteach:
      "Let's play 'show me.' I will say something we noticed, and you point to the thing that proves it. I say: the ice melted. You point to the dish of water. I say: our plant grew taller. You point to the plant next to the tall mark on the ruler. I say: it rained this morning. You point to the puddle outside the window. Pointing to the real thing is showing how you know. Now I say one more and you point: the paper towel got wet.",
    transfer: {
      setting: "at the water table",
      prompt: "At the water table you say the wooden boat floats and the metal spoon sinks. A friend asks how you know. Which picture shows how you know?",
      choices: ["A picture of a dry boat on a shelf", "A picture of a sandbox with buckets", "The photo of the boat on top of the water and the spoon at the bottom of the tub"],
      correct: 2,
    },
    show: {
      prompt: "The grown-up asks, 'How do you know the ice melted?' Show how you know. Which is showing your evidence?",
      choices: ["Pointing to the dish of water or our drawing of it", "Saying 'I just know' and shrugging", "Pointing to a book about snow"],
      correct: 0,
      rubric: {
        what: "answers 'how do you know?' by pointing to the object, picture, or drawing that shows what was observed",
        notYet: "Repeats the claim or looks around without pointing to the object or picture that shows it.",
        partly: "Points to the evidence after the adult asks, 'Where is the thing you saw?'",
        yes: "Points straight to the object, photo or drawing that shows the observation when asked how they know.",
      },
    },
  },
  "aivo.science.k.record-two-features": {
    materials: "a hand lens, a large seashell and picture labels: bumpy, smooth, stripes, lines, spots, holes, pointy",
    teach:
      "Looking closely means finding things your eyes miss from far away. Here is a seashell. I hold the hand lens over it and move it until the shell looks big and clear. Now I see bumpy ridges running along it, like tiny hills. I pick the bumpy picture label and set it beside the shell. I keep looking. There are brown stripes across the top! I pick the stripes label and set it next to the shell too. Two things I really saw, two labels. When a friend asks where, I touch the ridges with my finger and then touch the stripes.",
    guided: {
      prompt: "You look at the shell with the hand lens and see bumpy ridges. You already placed the bumpy label. Now you see brown stripes. Which label goes next to the shell?",
      choices: ["The spots label", "The holes label", "The stripes label"],
      correct: 2,
      hint: "Look again through the lens. Are those lines or dots on the shell?",
    },
    practice: {
      prompt: "Now look at this leaf with the hand lens. It has sharp pointy edges and thin lines called veins. Which two labels tell what the leaf really has?",
      choices: ["Pointy and lines", "Smooth and spots", "Bumpy and holes"],
      correct: 0,
    },
    sort: {
      prompt: "Match each thing seen through the hand lens to its picture label.",
      pairs: [
        ["Tiny hills along the shell", "Bumpy label"],
        ["Little round dots on the ladybug", "Spots label"],
        ["Flat and shiny like glass", "Smooth label"],
        ["Sharp tips around the leaf edge", "Pointy label"],
      ],
    },
    check: {
      prompt: "A friend looked at a pinecone and set out two labels: pointy and smooth. The pinecone has pointy scales and is rough all over. Which label does not belong?",
      choices: ["The pointy label, because the scales are pointy", "The smooth label, because the pinecone is rough", "Both labels belong"],
      correct: 1,
    },
    reteach:
      "Let's find one thing at a time. Hold the lens over the shell. Tell me, or point to, the first thing you see. Bumps? Touch them. Good, now find the bumpy picture in the label pile and put it right beside the shell. Hold the lens again and look at a different part of the shell. Lines? Touch them. Find the stripes picture, put it next to the shell. Now touch the shell where the bumps are, then where the stripes are. Two labels, two real places on the shell. Now you look at this rock and find one thing.",
    transfer: {
      setting: "in the garden bed",
      prompt: "In the garden bed you look at a strawberry with the hand lens. You see tiny yellow seeds dotted on the outside and a pointy green top. Which two labels record what you saw?",
      choices: ["Smooth and holes", "Spots and pointy", "Bumpy and stripes"],
      correct: 1,
    },
    show: {
      prompt: "Look at this new object with the hand lens, place two labels for things it really has, then show on the object where each one is. Which shows good recording?",
      choices: ["Two labels that match the object, and a finger touching each feature on the object", "Four labels picked without using the lens", "One label and a shrug when asked where"],
      correct: 0,
      rubric: {
        what: "records two real features of an object after looking with a hand lens and points to each feature on the object",
        notYet: "Places labels that the object does not have, or cannot show where a feature is on the object.",
        partly: "Places one correct label and finds the second feature only after the adult points through the lens.",
        yes: "Places two labels the object truly has and touches each spot on the object with no help.",
      },
    },
  },
  "ngss.k-2-ets1-1": {
    materials: "three crayons, a slightly slanted desk top and the problem picture frame with scene cards",
    teach:
      "Engineers look for problems that a tool could fix. Watch this desk. Its top is a little slanted. I put a crayon on it and let go. The crayon rolls, rolls, and falls on the floor! I put another crayon down, and it rolls off too. Before I decide what the problem is, I gather one fact: I look at the floor and count two crayons down there. Now I can say the problem: crayons roll off this desk and fall. I put the picture of the rolling crayon in the problem frame. That is the problem a new tool could solve.",
    guided: {
      prompt: "The crayons keep rolling off the slanted desk onto the floor. Which picture shows the problem that needs solving?",
      choices: ["Crayons rolling off the desk", "A crayon that is the color blue", "A desk with a chair"],
      correct: 0,
      hint: "What keeps happening that we do not want? Point to that.",
    },
    practice: {
      prompt: "At the door, wet boots drip and a big puddle spreads across the floor where friends walk. What is the problem here?",
      choices: ["The boots are brown", "Water from the boots makes a slippery puddle by the door", "The door has a window"],
      correct: 1,
    },
    sort: {
      prompt: "Match each thing we noticed to the problem it shows.",
      pairs: [
        ["Crayons on the floor under the slanted desk", "Things roll off and fall"],
        ["Puddle spreading from wet boots", "Floor gets wet and slippery"],
        ["Papers blowing off the table near the fan", "Papers fly away"],
      ],
    },
    check: {
      prompt: "The class pet rabbit keeps knocking over its water bowl, and the cage floor is wet every morning. Before you pick the problem, what is one fact you could gather?",
      choices: ["Draw a picture of a dog", "Watch the rabbit to see when and how the bowl tips", "Give the rabbit a toy car"],
      correct: 1,
    },
    reteach:
      "Let's find a problem with our eyes and one question. Look at the desk. Watch me put the crayon down. What happened? It rolled off. Watch again with a second crayon. Did it happen again? Yes. When something we do not want happens over and over, that is a problem. Let's ask one question: where does the crayon land? Look under the desk. On the floor! Now point to the picture that shows our problem: the crayon rolling off. Your turn: set a crayon down and tell me or show me what happens.",
    transfer: {
      setting: "on the playground",
      prompt: "On the playground, the sandbox toys are always buried and friends cannot find the shovels at clean-up time. Which is the problem a new tool or holder could fix?",
      choices: ["The sand is yellow", "The playground has a slide", "Toys get lost in the sand"],
      correct: 2,
    },
    show: {
      prompt: "The grown-up shows you a lunch table where milk cartons tip over when friends bump the table. Watch, gather one fact, then point to the problem. Which is the problem?",
      choices: ["Lunch is at noon", "Milk tips over and spills when the table is bumped", "The cartons are white"],
      correct: 1,
      rubric: {
        what: "notices a situation, gathers one fact or asks a question, and points to, draws or tells the problem that needs solving",
        notYet: "Describes something in the scene, like a color or an object, rather than the thing that keeps happening and causing trouble.",
        partly: "Names the problem after the adult asks, 'What keeps happening that we do not want?'",
        yes: "Watches or asks about the scene, then points to or tells the problem without a leading question.",
      },
    },
  },
  "ngss.k-2-ets1-2": {
    materials: "a paper flag on a straw, a lump of play clay, a strip of cardboard, a paper cup, paper and crayons",
    teach:
      "Our class flag on a straw keeps tipping over when we stand it up. Engineers fix a problem by making a model, and the shape of the model does the job. I press a lump of clay flat and wide, like a pancake, and poke the straw into the middle. I let go. The flag stands! Now I draw my model: a straw with a wide flat shape at the bottom. When someone asks which part does the job, I point to the wide base. The wide bottom is the part that stops the tipping. A skinny tall clay piece would tip right over.",
    guided: {
      prompt: "Here is the flag on a straw stuck into a wide flat clay base, and it is standing up. Which part of the model stops the flag from tipping?",
      choices: ["The paper flag at the top", "The wide flat clay at the bottom", "The straw in the middle"],
      correct: 1,
      hint: "Look at the bottom. What is wide and touching the table?",
    },
    practice: {
      prompt: "The toy frog needs to cross the water tray without getting wet. Which built model has a shape that does the job?",
      choices: ["A ball of clay dropped in the water", "A flat strip of cardboard laid from one side of the tray to the other", "A tall tower of blocks on one side"],
      correct: 1,
    },
    sort: {
      prompt: "Match each problem to the shape of the model that solves it.",
      pairs: [
        ["Flag keeps tipping over", "Wide flat base"],
        ["Frog needs to cross the water", "Long flat strip"],
        ["Crayons roll away", "Cup with tall sides"],
      ],
    },
    check: {
      prompt: "A friend made a stand for the flag, but it is a tall skinny clay stick with the straw on top. The flag tips over. What should change about the shape?",
      choices: ["Make the clay wide and flat at the bottom", "Make the flag bigger", "Add more clay to the top of the straw"],
      correct: 0,
    },
    reteach:
      "Let's feel the shape with our hands. Roll the clay into a skinny snake and stand the straw in it. Push the table a tiny bit. Tip! Now squash that clay flat and wide like a cookie. Stand the straw in the middle. Push the table a tiny bit again. It stays! Wide on the bottom stops the tipping. Draw it with me: a straight line going up for the straw, a wide flat shape at the bottom. Put your finger on the flat part of your drawing. That is the part that does the job. Now you make the clay wide.",
    transfer: {
      setting: "at the water table",
      prompt: "At the water table, the small water beads are hard to pick up with fingers. You need to build a tool to scoop them. Which model shape does that job?",
      choices: ["A flat sheet of paper", "A paper cup with its side cut into a curved scoop", "A long straight stick"],
      correct: 1,
    },
    show: {
      prompt: "The flag on the straw keeps tipping over. Build or draw a model that holds it up, then point to the part whose shape does the job. Which model works?",
      choices: ["A tall thin roll of clay with the straw on top", "A wide flat clay base with the straw in the middle", "The straw lying down on the table"],
      correct: 1,
      rubric: {
        what: "builds or sketches a model that could solve the problem and points to the part whose shape does the job",
        notYet: "Makes a shape with the materials but it does not hold the flag, and cannot show which part helps.",
        partly: "Builds a model that works but names the helping part only after the adult asks what is touching the table.",
        yes: "Builds or draws a model that solves the problem and points to the working part, such as the wide base, on their own.",
      },
    },
  },
  "ngss.k-2-ets1-3": {
    materials: "two umbrellas for a toy bear (a paper-plate umbrella and a tissue-paper umbrella), a spray bottle, a small fan and the test chart with star stickers",
    teach:
      "Two friends built umbrellas for the toy bear. One is a paper plate on a stick. One is tissue paper on a stick. We test them both the same way. First test: rain. I spray water over each umbrella. The plate umbrella keeps the bear dry, so I put a star in the plate row under the raindrop. The tissue umbrella soaks through and drips on the bear, no star. Second test: wind. I turn on the small fan. The plate umbrella tips over and falls, no star. The tissue umbrella is light and bends but stays up, star! Now the chart shows each umbrella's strength and its weakness.",
    guided: {
      prompt: "Look at the test chart. The paper-plate umbrella has a star under the raindrop and no star under the wind. Which part of the test did the plate umbrella do better on?",
      choices: ["The rain test", "The wind test", "It did the same on both"],
      correct: 0,
      hint: "Find the star in the plate row. What picture is above the star?",
    },
    practice: {
      prompt: "Two bridges were built for the toy truck. The chart shows the one made of blocks held three trucks, and the one made of paper sagged under one truck. Which bridge did better on the strong test?",
      choices: ["The paper bridge", "Neither bridge did better", "The block bridge"],
      correct: 2,
    },
    sort: {
      prompt: "Match each umbrella test result to what it tells us about that umbrella.",
      pairs: [
        ["Bear stayed dry under the plate umbrella", "A strength of the plate umbrella"],
        ["Plate umbrella fell over in the fan", "A weakness of the plate umbrella"],
        ["Tissue umbrella dripped on the bear", "A weakness of the tissue umbrella"],
        ["Tissue umbrella stayed up in the fan", "A strength of the tissue umbrella"],
      ],
    },
    check: {
      prompt: "The tissue umbrella soaked through in the rain test but stayed standing in the wind test. What is one weakness of the tissue umbrella?",
      choices: ["It stayed standing in the wind", "It let the water through and the bear got wet", "It was the color pink"],
      correct: 1,
    },
    reteach:
      "Let's look at one row of the chart at a time. Put your finger on the plate umbrella row. Slide your finger to the raindrop box. Star? Yes, that means it kept the bear dry, a strength. Slide to the wind box. No star? That means it fell over, a weakness. Now put your finger on the tissue umbrella row. Raindrop box: no star, it dripped, a weakness. Wind box: star, it stayed up, a strength. Each umbrella is good at one thing and not the other. Now you slide your finger across the tissue row and point to its star.",
    transfer: {
      setting: "in the block area",
      prompt: "In the block area two toy-car garages were tested. The chart shows the tall garage fit the car but tipped when bumped, and the low garage stayed steady but the car did not fit inside. Which is one strength of the low garage?",
      choices: ["The car fit inside it", "It stayed steady when bumped", "It was tall"],
      correct: 1,
    },
    show: {
      prompt: "Here is the test chart for the two umbrellas. Point to which umbrella did better on the rain test, then tell or point to one strength and one weakness of each. Which reading of the chart is right?",
      choices: ["Plate won the rain test and tissue won the wind test; each has one star and one empty box", "Plate won both tests", "Tissue won both tests"],
      correct: 0,
      rubric: {
        what: "uses a simple chart to show which of two built objects did better on each test part and names one strength and one weakness of each",
        notYet: "Points to a favorite umbrella without looking at the stars on the chart.",
        partly: "Reads which did better on each test from the chart, and names strengths and weaknesses only with the adult's finger on each box.",
        yes: "Reads the chart to say which did better on each test and tells or points to a strength and a weakness for both umbrellas on their own.",
      },
    },
  },
  "ngss.k-ess2-1": {
    materials: "the class weather chart with a pocket for each day and sun, cloud, rain and snow symbol cards",
    teach:
      "Every day we look outside and add the weather to our chart. Today I look out the window. The sky is gray and water is falling and making puddles. That is rain. I pick the rain symbol card, the one with the drops, and put it in today's pocket. Yesterday was sunny, so the sun card is in yesterday's pocket. At the end of the week we look back at the whole chart. I count: sun, sun, sun, cloud, rain. The sun card is there three times, the most. Sunny weather happened most this week, and we can expect more sunny days.",
    guided: {
      prompt: "Look out the window. The sky is blue and bright, and the sun is shining with no clouds. Which symbol card goes in today's pocket?",
      choices: ["The snow card", "The rain card", "The sun card"],
      correct: 2,
      hint: "Is the sky bright or gray? Is anything falling from it?",
    },
    practice: {
      prompt: "Here is this week's chart: cloud, cloud, rain, cloud, sun. Which kind of weather happened most this week?",
      choices: ["Cloudy", "Rainy", "Sunny"],
      correct: 0,
    },
    sort: {
      prompt: "Match what you see outside to the weather symbol card.",
      pairs: [
        ["White flakes falling and covering the ground", "Snow card"],
        ["Bright sky and warm light", "Sun card"],
        ["Drops falling and puddles forming", "Rain card"],
        ["Gray sky, no drops, no sun", "Cloud card"],
      ],
    },
    check: {
      prompt: "The chart for last week shows rain, sun, rain, rain, cloud. A friend says it was mostly sunny. Look at the cards. Which weather really happened most?",
      choices: ["Sunny, because the sun is big", "Cloudy, because it was the last day", "Rainy, because the rain card is there three times"],
      correct: 2,
    },
    reteach:
      "Let's be weather watchers, one step at a time. Step one: look up at the sky. Say what color it is. Step two: look down. Is the ground dry, wet, or white? Step three: find the card that matches. Gray sky and wet ground means rain. Blue sky and dry ground means sun. Now put the card in today's pocket. To find which weather came most, we line up the cards by kind: all the suns in one row, all the clouds in another. The longest row is the weather that happened most. Now you line up the sun cards.",
    transfer: {
      setting: "in the snowy month",
      prompt: "This month's chart has many pockets filled: snow, snow, cloud, snow, sun, snow, cloud, snow. Which weather came back most this month?",
      choices: ["Cloudy", "Snowy", "Sunny"],
      correct: 1,
    },
    show: {
      prompt: "Look outside and add today's weather card to the chart. Then look back at the week and point to the weather that happened most. Which shows the skill?",
      choices: ["Picking a card without looking outside and pointing to the biggest card", "Choosing the card that matches the sky and pointing to the kind of card that appears most often", "Putting every card in today's pocket"],
      correct: 1,
      rubric: {
        what: "adds the day's weather symbol to the class chart and identifies the kind of weather that happened most",
        notYet: "Picks a symbol that does not match the sky, or points to one day instead of the most common weather.",
        partly: "Places the right symbol for today and finds the most common weather after the adult helps count the cards.",
        yes: "Places the matching symbol and points to or names the weather that happened most without counting help.",
      },
    },
  },
  "ngss.k-ess2-2": {
    materials: "picture cards of a squirrel digging, a tree root lifting a sidewalk, a beaver dam, a bird nest and an ant hill, plus need cards: food, a home, water",
    teach:
      "Plants and animals change the place they live to get what they need. Look at this picture: a squirrel digging a hole in the grass. Why? It is burying a nut to eat later. The squirrel changed the ground to get food. Here is a sidewalk with a crack and a bump. A tree root grew underneath, pushing the sidewalk up as it reached for water and room. The tree changed the sidewalk. When I match a living thing to its change, I ask: what did it change, and what need did that help?",
    guided: {
      prompt: "Look at the picture of the beaver piling sticks and mud across the stream until the water makes a pond. What change did the beaver make?",
      choices: ["It made the stream into a pond for its home", "It painted the sticks", "It made the sun come out"],
      correct: 0,
      hint: "Look at the water before and after the sticks. What is different?",
    },
    practice: {
      prompt: "A robin pulls twigs and grass from the yard and weaves them into a nest in the tree. Which need did the robin meet by changing the yard?",
      choices: ["It needed to swim", "It needed a safe home for its eggs", "It needed the sky to be blue"],
      correct: 1,
    },
    sort: {
      prompt: "Match each living thing to the change it makes to its surroundings.",
      pairs: [
        ["Squirrel", "Digs holes to bury nuts"],
        ["Tree root", "Cracks and lifts the sidewalk"],
        ["Beaver", "Builds a dam that makes a pond"],
        ["Earthworm", "Makes tunnels through the soil"],
      ],
    },
    check: {
      prompt: "Outside we found little hills of dirt by the fence with tiny holes, and ants carrying crumbs inside. A friend says the ants did not change anything. What is the evidence that the ants changed their surroundings?",
      choices: ["The fence is brown", "The dirt hills with holes that the ants built for their home", "The crumbs are small"],
      correct: 1,
    },
    reteach:
      "Let's look at before and after. Here is the grass with no hole. Here is the squirrel, and now there is a hole and a nut inside. Point to what is different. The hole! Who made it? The squirrel. Why? To keep its food. Now the sidewalk: flat and smooth before. After the root grew: cracked and bumpy. Point to what is different. The crack! Who made it? The tree root, reaching for water and room. Each time we find the change, then the living thing, then the need. Now you find the change in the beaver picture.",
    transfer: {
      setting: "in the school garden",
      prompt: "In the school garden a rabbit nibbled all the lettuce leaves down to stubs and left a flattened spot in the grass where it rests. Which shows the rabbit changed the garden to meet a need?",
      choices: ["The watering can is green", "The lettuce is eaten to stubs because the rabbit needed food", "The garden has a sign"],
      correct: 1,
    },
    show: {
      prompt: "Choose one picture of a plant or animal and show how it changed its surroundings and why. Which answer shows the skill?",
      choices: ["Pointing to the hole the squirrel dug and then to the food card", "Pointing to the squirrel's tail and saying it is fluffy", "Pointing to the sky in the picture"],
      correct: 0,
      rubric: {
        what: "matches a plant or animal to the change it makes to its surroundings and shows that the change meets a need",
        notYet: "Names the living thing but does not point to any change in the place or a need it meets.",
        partly: "Matches the living thing to its change and names the need after the adult asks, 'Why did it do that?'",
        yes: "Matches the living thing to its change and tells, signs or shows the need it met without prompting.",
      },
    },
  },
  "ngss.k-ess3-1": {
    materials: "a habitat mat with a pond, a desert, a forest and an icy sea, animal and plant cards, and need cards: water, food, shelter, warmth",
    teach:
      "Living things live where they can get what they need. Here is our habitat mat. This blue part is the pond. This sandy part is the desert. Here is the forest with trees, and here is the icy sea. I pick up the frog card. A frog needs water to keep its skin wet and bugs to eat. The pond has both, so the frog card goes by the pond. I pick up the cactus card. A cactus can live with very little water and needs lots of sun, so it goes in the sunny desert. When I place a card, I point to the need the place meets.",
    guided: {
      prompt: "Here is the fish card. A fish needs water to breathe and swim. Where on the habitat mat does the fish card go?",
      choices: ["In the sandy desert", "In the pond", "On the icy land"],
      correct: 1,
      hint: "Which part of the mat is full of water?",
    },
    practice: {
      prompt: "Here is the polar bear card. A polar bear has thick fur, swims in cold water, and eats seals. Which place on the mat has what the polar bear needs?",
      choices: ["The icy sea", "The hot desert", "The pond with frogs"],
      correct: 0,
    },
    sort: {
      prompt: "Match each plant or animal card to the place on the mat that meets its needs.",
      pairs: [
        ["Frog", "Pond"],
        ["Cactus", "Desert"],
        ["Squirrel", "Forest"],
        ["Polar bear", "Icy sea"],
      ],
    },
    check: {
      prompt: "A friend puts the frog card in the desert. The frog needs water to keep its skin wet. Why does the frog fit better by the pond?",
      choices: ["Because the pond has the water the frog needs", "Because the pond is blue and pretty", "Because the desert is too far away"],
      correct: 0,
    },
    reteach:
      "Let's start with the need, then find the place. Hold the frog card. What does a frog need? Water. Now look at the mat and point to water. The pond! Put the frog there. Hold the squirrel card. What does a squirrel need? Nuts to eat and a tree to climb. Point to the trees. The forest! Put the squirrel there. Each time: need first, then place. Now you hold the duck card. What does it need? Point to that place and set the card down.",
    transfer: {
      setting: "at the zoo diorama",
      prompt: "At the zoo diorama there is a new card: a camel with wide feet for walking on sand, humps that store fat, and a body that stays cool in heat. Where does the camel belong?",
      choices: ["By the pond", "In the desert", "In the icy sea"],
      correct: 1,
    },
    show: {
      prompt: "Place these four cards, frog, cactus, polar bear and squirrel, on the habitat mat, then point to a need each place meets. Which shows the skill?",
      choices: ["Every card in the pond because it is the biggest space", "Cards placed anywhere and no need named", "Frog by the pond, cactus in the desert, polar bear on the ice, squirrel in the forest, with a need pointed to for each"],
      correct: 2,
      rubric: {
        what: "places plant and animal cards where their needs are met and shows the need the place meets",
        notYet: "Places cards by color or at random and does not point to a need.",
        partly: "Places most cards correctly and names a need after the adult asks what the animal needs.",
        yes: "Places each card in a fitting place and points to or names the need that place meets without help.",
      },
    },
  },
  "ngss.k-ess3-2": {
    materials: "forecast pictures (a storm cloud with lightning, a wind warning, a snow warning, a sunny day), two question cards and get-ready cards: go inside, close the windows, bring in the toys, warm coats",
    teach:
      "A weather report tells us what weather is coming so we can get ready. Look at this forecast picture: a dark cloud with lightning, a storm warning. When I see it, I have questions. I tap my question card and ask, 'When will the storm come?' I could also ask, 'What should we do?' Asking helps us get ready. The forecast says a storm, so people go inside, close the windows and bring in the toys so they do not blow away. On a sunny forecast, we do not need to do those things.",
    guided: {
      prompt: "Here is a forecast picture with a dark storm cloud and lightning. You want to know when the storm will arrive. How can you ask?",
      choices: ["Point to the question card or say, when will the storm come?", "Put the picture in the recycling bin", "Draw a sun on the picture"],
      correct: 0,
      hint: "Use your question card. What do you want to know about the storm?",
    },
    practice: {
      prompt: "The forecast shows a big storm with strong wind coming this afternoon. Which get-ready card matches this forecast?",
      choices: ["Set up a picnic blanket outside", "Bring in the outside toys and close the windows", "Hang the laundry outside"],
      correct: 1,
    },
    sort: {
      prompt: "Match each forecast picture to a way people get ready for it.",
      pairs: [
        ["Storm cloud with lightning", "Go inside and close the windows"],
        ["Strong wind warning", "Bring in loose toys and chairs"],
        ["Snow storm warning", "Put on warm coats and boots"],
        ["Sunny and hot", "Wear a hat and drink water"],
      ],
    },
    check: {
      prompt: "A snow storm warning shows on the report. Which question could you ask about it by pointing to a card or saying it?",
      choices: ["I like snowmen", "Snow is cold", "How much snow will fall?"],
      correct: 2,
    },
    reteach:
      "Let's look at one forecast picture together. What do you see? A dark cloud with a zigzag. That means a storm is coming. Now, something you wonder. I'll start: I wonder when it will come. Your turn, tap the question card and I will say your question with you: what should we do? Good asking! Now the get-ready cards. Rain and wind are coming, so which card keeps us safe? Go inside. Which card keeps the toys from blowing away? Bring in the toys. Now you pick one more question card and we ask together.",
    transfer: {
      setting: "on the school bus",
      prompt: "On the school bus the driver says the radio warned about a big thunderstorm coming tonight. Which is a question you could ask about the warning?",
      choices: ["The bus is yellow", "Will the storm be loud, and should we stay inside?", "I had cereal for breakfast"],
      correct: 1,
    },
    show: {
      prompt: "Look at this storm warning picture. Ask one question about it with a card, a sign or your words, then match it to a get-ready card. Which shows the skill?",
      choices: ["Asking a question about the storm and choosing go inside or close the windows", "Saying nothing and picking the picnic card", "Turning the picture face down"],
      correct: 0,
      rubric: {
        what: "asks a question about a pictured forecast or warning and matches the forecast to a way people get ready",
        notYet: "Looks at the forecast picture but does not ask or point to a question, and picks a get-ready card that does not fit.",
        partly: "Asks a question or matches the get-ready card, doing the other only after the adult models it.",
        yes: "Asks a question about the forecast with a card, sign or words and matches it to a fitting get-ready action on their own.",
      },
    },
  },
  "ngss.k-ess3-3": {
    materials: "action picture cards (recycling paper, a running tap, litter in the grass, planting a tree, an idling car, turning off a light) and two sorting mats: helps nature, harms nature",
    teach:
      "People can take care of the land, the water, the air and the living things around us. Look at this card: a tap left running while someone brushes their teeth. All that clean water goes down the drain. That harms the water, so it goes on the harms-nature mat. Now this card: a child turning the tap off. That saves water, so it goes on the helps mat. Here is a card of paper going into the recycling bin instead of the trash. Recycling means fewer trees cut down, so it helps. When I sort, I ask: does this action waste something, or does it save it?",
    guided: {
      prompt: "Here is a card showing a wrapper dropped in the grass by the pond, and here is one showing the wrapper put in the trash can. Which card goes on the helps-nature mat?",
      choices: ["The wrapper dropped in the grass", "The wrapper put in the trash can", "Neither one helps"],
      correct: 1,
      hint: "Which picture keeps the pond and grass clean for the ducks?",
    },
    practice: {
      prompt: "Look at the card of a family planting a small tree in the yard. Which mat does this card belong on, and why?",
      choices: ["Harms nature, because digging makes a hole", "Helps nature, because the tree gives clean air and homes for birds", "Neither, trees are not part of nature"],
      correct: 1,
    },
    sort: {
      prompt: "Match each action card to the mat where it belongs.",
      pairs: [
        ["Turning off the tap while brushing teeth", "Helps nature"],
        ["Leaving litter in the park grass", "Harms nature"],
        ["Putting paper in the recycling bin", "Helps nature"],
        ["Pouring paint down the storm drain", "Harms nature"],
      ],
    },
    check: {
      prompt: "You want to share one way to harm nature less at snack time. Which is a way to help?",
      choices: ["Throw the banana peel on the playground", "Leave the lights on all day", "Put your paper napkin in the recycling bin"],
      correct: 2,
    },
    reteach:
      "Let's sort with just two cards at a time. Hold the running-tap card and the tap-off card. Which one wastes water? Running tap. Water going down the drain is wasted. Put it on the harms mat. The tap-off card saves water, so it goes on the helps mat. Next pair: litter in the grass and litter in the trash can. Which keeps the grass clean? Trash can. Helps mat. Litter in the grass can hurt birds and bugs, so harms mat. Each time, ask: does it waste, or does it save? Now you sort the light-on and light-off cards.",
    transfer: {
      setting: "at the beach clean-up",
      prompt: "At the beach clean-up you see a bottle cap in the sand, a kid filling a bag with trash, and a seagull nearby. Which is one way you can harm nature less here?",
      choices: ["Leave the bottle cap for the seagull to play with", "Pick up the bottle cap and put it in the trash bag", "Dig a hole and bury the cap in the sand"],
      correct: 1,
    },
    show: {
      prompt: "Sort these six action cards onto the helps and harms mats, then show one way you can harm nature less. Which shows the skill?",
      choices: ["Every card on the helps mat", "Recycling, tap off and tree planting on helps; litter, running tap and idling car on harms; then showing one helping action", "Cards stacked in one pile and no action shared"],
      correct: 1,
      rubric: {
        what: "sorts action cards into helping and harming nature and shares one way to lessen harm with words, signs or pictures",
        notYet: "Places cards on the mats without a pattern and does not share a helping action.",
        partly: "Sorts most cards correctly and shares a way to help after the adult offers two choices.",
        yes: "Sorts the cards correctly and shares one way to harm nature less, by words, signs or a picture, without prompting.",
      },
    },
  },
  "ngss.k-ls1-1": {
    materials: "the class bean plant, the class goldfish, picture cards of plants and animals, and need cards: water, food, light, air",
    teach:
      "Every living thing needs certain things to live and grow. Here is our class bean plant. Every few days it needs water, and it sits by the window because it needs light. Here is our goldfish. Every day we give it fish food, and it lives in water. Look at the need cards: water, food, light, air. The plant card gets water and light. The goldfish card gets water and food. Both of them need water! Plants make their own food from light, so they do not get a food card. Animals cannot make food, so they must eat.",
    guided: {
      prompt: "Here is the picture card of a rabbit. Which need cards go with the rabbit?",
      choices: ["Food and water", "Light only", "Nothing, rabbits do not need anything"],
      correct: 0,
      hint: "Think about our pet. What do we give an animal every day?",
    },
    practice: {
      prompt: "We watched our bean plant for two weeks. Every time the soil got dry and the leaves drooped, we gave it something and it perked up. What did the plant need again and again?",
      choices: ["Fish food", "Water", "A blanket"],
      correct: 1,
    },
    sort: {
      prompt: "Match each need card to the group of living things that needs it.",
      pairs: [
        ["Sunlight", "Plants"],
        ["Food to eat", "Animals"],
        ["Water", "Both plants and animals"],
        ["Air", "Both plants and animals"],
      ],
    },
    check: {
      prompt: "A friend says a plant needs a bowl of fish food to grow. Which need does a plant really have that an animal does not?",
      choices: ["A bowl of fish food", "Sunlight to make its own food", "A soft bed"],
      correct: 1,
    },
    reteach:
      "Let's think about what we do for our class friends. Every morning, what do we drop in the fish tank? Food. Touch the food card. What is the fish swimming in? Water. Touch the water card. Now the bean plant. What do we pour on it when it is dry? Water. Touch the water card again, water is for both! Where does the plant sit? By the window, in the light. Touch the light card. Do we pour fish food on the plant? No. The plant uses light instead. Now you put the water card between the plant and the fish.",
    transfer: {
      setting: "in the puppy's kitchen",
      prompt: "In the puppy's kitchen there is a food bowl, a water bowl and a window. The puppy is a living thing like us. Which two things does the puppy need every day to live and grow?",
      choices: ["Food and water", "Only sunlight", "A ball and a stick"],
      correct: 0,
    },
    show: {
      prompt: "Sort the need cards for the plant and the goldfish, then point to the need both of them share. Which shows the skill?",
      choices: ["Food for the plant, light for the fish, nothing shared", "All cards given to the fish", "Water and light for the plant, water and food for the fish, and water pointed to as shared"],
      correct: 2,
      rubric: {
        what: "matches plants and animals to their needs, names a need observed over time, and shows the need both groups share",
        notYet: "Gives need cards without matching them to what the plant or animal really needs.",
        partly: "Matches most needs correctly and finds the shared need after the adult lays the two sets side by side.",
        yes: "Matches needs for both groups, names what the class plant or pet needed again and again, and points to the shared need on their own.",
      },
    },
  },
  "ngss.k-ps3-1": {
    materials: "two dark rocks, two squares of black paper, a sunny spot and a shady spot outside, and the warm and cool picture cards",
    teach:
      "Sunlight warms the things it shines on. I set one dark rock in the sunny spot on the sidewalk and the other dark rock in the shade under the tree. We go play and come back. I touch the rock in the sun. Warm! I touch the rock in the shade. Cool. Same kind of rock, but the one in the sun is warmer. The sunlight warmed it. We do the same with two squares of black paper. The sunny one feels warm on my cheek. The shady one feels cool. Sun means warmer, shade means cooler.",
    guided: {
      prompt: "Two black paper squares sat outside: one in the sun and one in the shade. You touch them both. Which square feels warmer?",
      choices: ["The square that sat in the shade", "The square that sat in the sun", "They feel exactly the same"],
      correct: 1,
      hint: "Think about which spot the sunlight was shining on.",
    },
    practice: {
      prompt: "Look at these two picture cards: a bench under a big leafy tree and a bench out in the open with the sun shining on it. Which bench would feel warmer to sit on?",
      choices: ["The bench out in the open sun", "The bench under the leafy tree", "Both benches feel the same"],
      correct: 0,
    },
    sort: {
      prompt: "Match each picture to how that place would feel: warmer or cooler.",
      pairs: [
        ["Sandbox in the bright sun", "Warmer"],
        ["Grass under the big umbrella", "Cooler"],
        ["Slide in the open sunshine", "Warmer"],
        ["Porch step in the shade of the house", "Cooler"],
      ],
    },
    check: {
      prompt: "We put two toy cars outside. The red car sat in the shade and the blue car sat in the sun. The blue car feels warmer. What made the blue car warmer?",
      choices: ["The color blue", "The sunlight shining on it", "The shade from the tree"],
      correct: 1,
    },
    reteach:
      "Let's use our hands and only two things. Here is a rock in the sun. Put your hand flat on it and hold it there. Warm or cool? Now walk with me to the rock in the shade. Hand flat on it. Warm or cool? Point to the rock that is warmer. Now look up: which rock has the sun shining on it? The warm one! The sun shines on it and warms it. Put the warm card by the sunny rock and the cool card by the shady rock. Now you try the two papers the same way.",
    transfer: {
      setting: "in the parking lot",
      prompt: "In the parking lot you see one car parked in the open and one parked under the shade cover. Which car's hood would feel warmer after lunch?",
      choices: ["The car under the shade cover", "Both hoods feel the same", "The car parked in the open sun"],
      correct: 2,
    },
    show: {
      prompt: "Touch the matching rocks in the sun and in the shade, then sort these picture cards by which place would feel warmer. Which shows the skill?",
      choices: ["Pointing to the sunny rock as warmer and putting sunny pictures with warmer and shady pictures with cooler", "Pointing to the shady rock as warmer", "Putting every picture card on the warmer side"],
      correct: 0,
      rubric: {
        what: "compares matched spots in sun and shade, shows which is warmer, and sorts sunny and shady places by warmth",
        notYet: "Touches the rocks but picks the shady one as warmer, or sorts the cards without a sun-and-shade pattern.",
        partly: "Picks the sunny spot as warmer by touch, and sorts the pictures after the adult asks where the sun is shining in each.",
        yes: "Shows the sunny spot is warmer and sorts the pictures by sun and shade without reminders.",
      },
    },
  },
  "ngss.k-ps3-2": {
    materials: "two toy bears, cardboard squares, craft sticks, a towel, two lumps of clay, a sunny spot outside and two sticker thermometers",
    teach:
      "If sunlight warms things, then blocking the sunlight can keep a spot cooler. Two toy bears sit in the sun. I want to build a shade for one of them. I poke four craft sticks into a lump of clay and lay a cardboard square across the top, like a little roof. I set it over the first bear so no sunlight touches it. The second bear stays in the open. After snack we come back. I touch the bear under the roof: cool. I touch the bear in the open: warm. The sticker thermometer under the roof shows a lower number too. My cover blocked the sunlight and kept the spot cooler.",
    guided: {
      prompt: "You put the cardboard roof over one bear and left the other bear in the open sun. After a while you touch both. Which bear feels cooler?",
      choices: ["The bear under the cardboard roof", "The bear in the open sun", "They feel the same"],
      correct: 0,
      hint: "Which bear has the sunlight blocked from touching it?",
    },
    practice: {
      prompt: "A friend built a shade with sticks and a small leaf, but sunlight still shines all over the bear through the gaps. Which change would keep the bear cooler?",
      choices: ["Take the sticks away so the bear is fully in the sun", "Use a wide piece of cardboard that covers the whole bear with no gaps", "Move the bear closer to the sunny wall"],
      correct: 1,
    },
    sort: {
      prompt: "Match each spot to what the thermometer sticker will show after sitting in the sun.",
      pairs: [
        ["Bear under the wide cardboard roof", "Lower number, cooler"],
        ["Bear in the open sun", "Higher number, warmer"],
        ["Bear under the thick towel tent", "Lower number, cooler"],
      ],
    },
    check: {
      prompt: "Both bears sat outside. The bear under the cover shows a lower number on its thermometer than the bear in the open. What does that show?",
      choices: ["The cover made the bear hotter", "Thermometers do not work outside", "The cover kept its spot cooler by blocking the sunlight"],
      correct: 2,
    },
    reteach:
      "Let's make the shade one piece at a time. Hold your hand over the bear. See the shadow on the bear? Your hand is blocking the sun. We need something that blocks the sun and stays there. Push one stick in the clay. Push three more. Now lay the cardboard on top. Look: a shadow on the bear! The sun cannot touch it. Leave the other bear in the open. We wait, then touch. Shady bear, cool. Sunny bear, warm. Now you lay the cardboard on and check that the whole bear is inside the shadow.",
    transfer: {
      setting: "at the picnic table",
      prompt: "At the picnic table the butter is melting in the sun. You have a big umbrella, a clear plastic cup and a paper napkin. Which would best keep the butter cooler by blocking the sunlight?",
      choices: ["Open the big umbrella over the table so the sunlight is blocked", "Set the clear cup on top so the sun shines through", "Put the napkin on the ground"],
      correct: 0,
    },
    show: {
      prompt: "Build a cover for one bear with the sticks, clay and cardboard, leave the other bear in the sun, then show which bear stayed cooler by touch or thermometer. Which shows the skill?",
      choices: ["A cover that leaves the bear in the sun and no checking", "A cover that shades the whole bear, then pointing to the shaded bear as cooler", "Two bears in the open sun"],
      correct: 1,
      rubric: {
        what: "builds a shade that keeps a toy cooler than an uncovered one and shows by touch, pictures or a thermometer that the covered spot stayed cooler",
        notYet: "Stacks materials but the toy is still in direct sun, and does not compare the two bears.",
        partly: "Builds a cover that shades the toy and compares the two bears after the adult hands over the thermometer or asks to touch both.",
        yes: "Builds a cover that shades the whole toy and shows the shaded bear is cooler by touch or thermometer without prompting.",
      },
    },
  },
};
