/**
 * K lesson sources — social studies, part 2 (k12w1-social-studies-k-8, Chrono).
 * C3 K-2 civics, economics and geography indicators (D2.Civ.2–14, D2.Eco.2–15, D2.Geo.3–12).
 * Authored per skill against the catalogue evidence statements; see ../README.md.
 */
export const lessons = {
  // ───────────────────────────── civics ─────────────────────────────
  "c3.k2.d2.civ.14": {
    materials: "before-and-after picture cards of the school garden and the corner lot, and the helper cards",
    teach:
      "Some places get better because people work to make them better. Look at these two cards of the corner by our school. In the before picture, the corner is just dirt and old boxes. In the after picture, there is a garden with flowers and a bench. Now look at the helper cards: families from the street came on a Saturday, dug the dirt, planted the flowers, and built the bench. The people on the helper cards are the reason the corner looks better. When I see a place that got better, I look for the people who worked on it.",
    guided: {
      prompt: "Here are the before card and the after card of the corner lot, and three helper cards. Which helpers made the corner lot into a garden?",
      choices: ["The neighbors with shovels and flower pots", "A child eating lunch at a table", "A bus driver stopping at the corner"],
      correct: 0,
      hint: "Look at what is in the after picture. Who is holding the things that made it?",
    },
    practice: {
      prompt: "Before, the playground had a broken swing and no slide. After, there is a new slide and a fixed swing. Which card shows the people who did this work?",
      choices: ["Children playing tag on the grass", "A group of parents and teachers with tools building the slide", "A family walking their dog past the fence"],
      correct: 1,
    },
    sort: {
      prompt: "Match each place that got better to the people who worked to make it better.",
      pairs: [
        ["The muddy path became a painted walkway", "Students and the art teacher with paint"],
        ["The empty lot became a vegetable garden", "Neighbors with shovels and seeds"],
        ["The dusty library corner got new pillows and books", "Families who sewed pillows and gave books"],
      ],
    },
    check: {
      prompt: "Our class reading corner used to have no rug and only two books. Now it has a soft rug and a full shelf. Why did it get better?",
      choices: ["It got better all by itself overnight", "The books grew on the shelf", "Families and the teacher brought the rug and books and set them up together"],
      correct: 2,
    },
    reteach:
      "Let's look at just one card at a time. Hold the before card. Say what you see: dirt, old boxes, nothing to sit on. Put it down. Hold the after card. Say what you see: flowers, a bench, a path. Something changed. Things do not change on their own, so somebody worked. Now pick up the helper cards one by one and find the person holding a shovel, the person carrying flowers and the person with a hammer for the bench. Those people made the corner better. Now you find the helper who planted the flowers.",
    transfer: {
      setting: "in an old photo book",
      prompt: "Here is an old photo from long ago of a river town with a muddy road. The next photo shows a stone bridge the town built. Which card shows the people who made the town better?",
      choices: ["The workers from long ago stacking stones for the bridge", "Ducks swimming under the bridge", "A child fishing from the riverbank"],
      correct: 0,
    },
    show: {
      prompt: "Think about our own school. Here are three cards. Which one shows a way our school got better because people worked together?",
      choices: ["Rain falling on the roof", "The whole class and the custodian painting the hallway mural", "A clock on the wall telling the time"],
      correct: 1,
      rubric: {
        what: "linked a before-and-after community improvement to the people who worked on it and named one way their school got better through people working together",
        notYet: "Points to the after picture or names what changed, without choosing the people who did the work.",
        partly: "Picks the helpers for the picture pair, and names a school improvement only after the adult offers two examples.",
        yes: "Matches the helpers to the improvement and names a way the school got better because people worked together, with no examples offered.",
      },
    },
  },
  "c3.k2.d2.civ.2": {
    materials: "classroom helper picture cards and neighbor picture cards",
    teach:
      "Leaders help, and so does everyone else. Our line leader stands at the front, and our teacher runs the class, but look at this card: Priya is picking up the crayons that rolled under the table so nobody slips. She is not a leader today, and she is still helping. Here is another card from our street: a neighbor is sweeping leaves off the shared steps so an older neighbor can walk safely. People who are not in charge help in small ways all day long. When I look at a picture, I ask myself what this person is doing for others.",
    guided: {
      prompt: "Here are three cards of children in our room. Which one shows a classmate who is not the line leader helping the class?",
      choices: ["A child sitting at the front with the leader badge", "A child holding the door open for friends carrying blocks", "A child looking out the window at the rain"],
      correct: 1,
      hint: "Find the child doing something for other people.",
    },
    practice: {
      prompt: "On our street, who is helping even though they are not a police officer or a mayor?",
      choices: ["A neighbor carrying groceries for someone on crutches", "A person sitting alone reading a newspaper", "A cat sleeping on a porch"],
      correct: 0,
    },
    sort: {
      prompt: "Match each helper who is not a leader to the way they help.",
      pairs: [
        ["Classmate wiping the paint table", "Keeps the room clean"],
        ["Neighbor shoveling snow from the shared path", "Keeps the walkway safe"],
        ["Volunteer reading stories at the library", "Helps children learn"],
        ["Classmate sharing a crayon", "Helps a friend finish work"],
      ],
    },
    check: {
      prompt: "Kofi is not the line leader and not the teacher. Which picture shows him helping the class?",
      choices: ["Kofi sharpening pencils so they are ready for everyone", "Kofi waiting at the front of the line", "Kofi putting on his coat to go home"],
      correct: 0,
    },
    reteach:
      "Let's find helpers in our own room right now. Look around. Who is in charge? The teacher. Who else do you see? Point to a friend. What is that friend doing? Maybe pushing in chairs, maybe handing out napkins, maybe wiping a spill. That is helping, and that friend is not the leader. Now look at this neighbor card. The neighbor is not a police officer. The neighbor is holding a trash bag by the park. Say it with me: not the leader, still helping. Now you point to one helper on these cards.",
    transfer: {
      setting: "at the community garden",
      prompt: "At the community garden, the garden leader has a clipboard. Which picture shows someone who is not the leader still helping the garden?",
      choices: ["A visitor taking a photo of the flowers", "The leader writing on the clipboard", "A volunteer filling the watering cans for everyone"],
      correct: 2,
    },
    show: {
      prompt: "Look at these three picture cards from our school and our neighborhood. Which one shows a person who is not a leader helping other people?",
      choices: ["The principal talking on the microphone", "A neighbor planting flowers in the shared pot by the bus stop", "A child spinning around on the grass"],
      correct: 1,
      rubric: {
        what: "identified a non-leader classmate or community member and the way that person helps others",
        notYet: "Chooses the person wearing a badge or standing at the front, or describes what the person is wearing rather than what they do for others.",
        partly: "Points to the helper after the adult asks what each person is doing for someone else.",
        yes: "Picks the non-leader helper and says or shows how they help, with no prompting about what each person is doing.",
      },
    },
  },
  "c3.k2.d2.civ.3": {
    materials: "rule picture cards with matching what-could-go-wrong cards and the three purpose mats for safety, fairness and taking turns",
    teach:
      "Every rule is there for a reason. Here is our hallway rule card: walking feet. Now here is the card that shows what could go wrong without it: two children running, bumping heads, and one is crying. The rule keeps us safe. Here is a rule from outside school: at the crosswalk, wait for the walking person light. Without it, a car could come while someone is crossing. That rule is also for safety. Other rules are for fairness, like everyone gets a turn to feed the class fish, or for taking turns, like one child at a time on the slide. When I see a rule, I think about what it stops from happening.",
    guided: {
      prompt: "Here is the rule card: hold the rail on the stairs. Which picture shows what could go wrong without this rule?",
      choices: ["A child reading a book on a bench", "A child slipping and tumbling down the stairs", "A child eating an apple at lunch"],
      correct: 1,
      hint: "Think about what the rail stops from happening.",
    },
    practice: {
      prompt: "Here is a rule from the park: wait at the bottom until the slide is empty. Which mat does this rule belong on?",
      choices: ["Fairness, so everyone can see", "Being quiet in the library", "Safety, so nobody gets kicked on the slide"],
      correct: 2,
    },
    sort: {
      prompt: "Match each rule to the reason we have it.",
      pairs: [
        ["Raise your hand to talk", "Taking turns"],
        ["Stop at the red light", "Safety"],
        ["Everyone gets the same number of crackers", "Fairness"],
        ["Wear a helmet on a bike", "Safety"],
      ],
    },
    check: {
      prompt: "At the library the rule is to use a quiet voice. Which picture shows what could go wrong without it?",
      choices: ["A child whispering to a friend while looking at books", "Children shouting so nobody can hear the story being read", "A librarian putting books on a shelf"],
      correct: 1,
    },
    reteach:
      "Let's act one rule out with our hands. Make your two fingers walk slowly on the table. That is walking feet. Now make them run and crash into my fingers. Ouch! That is what the rule stops. Now a rule from outside: hold my hand at the crosswalk. Look at this card of a car coming. The rule keeps us away from the car. Say it with me: rule, then what could go wrong. Here is a new card: one at a time on the swing. Now you show me with your fingers what could happen without it.",
    transfer: {
      setting: "at the swimming pool",
      prompt: "At the pool there is a sign: no running on the wet floor. Which card shows why the pool has this rule?",
      choices: ["A child slipping on the wet tiles and falling down", "Children swimming in the shallow end", "A lifeguard sitting in a tall chair"],
      correct: 0,
    },
    show: {
      prompt: "Here are three rule cards: walking feet in the hallway, everyone gets a turn to be the snack helper, and wait for the walking person light at the crosswalk. Which rule is for fairness?",
      choices: ["Walking feet in the hallway", "Everyone gets a turn to be the snack helper", "Wait for the walking person light"],
      correct: 1,
      rubric: {
        what: "explained or showed the purpose of a familiar rule from school and from outside school by choosing what could go wrong without it or sorting it to safety, fairness or taking turns",
        notYet: "Names the rule or repeats it, but picks a consequence card that does not connect to the rule.",
        partly: "Connects school rules to their purpose on their own, and needs the adult to describe the outside-school scene before sorting it.",
        yes: "Connects rules from school and outside school to the problem each prevents or to its purpose mat without the adult describing the scene.",
      },
    },
  },
  "c3.k2.d2.civ.5": {
    materials: "the town hall picture, the mayor and council puppets and the town service picture cards",
    teach:
      "A town has a group of people whose job is to make rules and take care of the whole town. That group is called the government. Look at this picture of the town hall; inside, the mayor and the town council meet and decide things for everybody in town, not just for one family. Look at these service cards: a crew fixing a hole in the road, a fire truck racing to help, a snowplow clearing the street, and a garbage truck picking up trash. The government pays for these workers so the whole town is safe and clean. When I see a fire truck or a fixed road, I know the government helped make it happen.",
    guided: {
      prompt: "Here is a card of workers fixing a big hole in the road. Which need does this service meet?",
      choices: ["Cars and bikes can travel safely without bumping into the hole", "People have food to eat for dinner", "Children have toys to play with"],
      correct: 0,
      hint: "Think about who uses the road and what the hole could do.",
    },
    practice: {
      prompt: "The mayor and the council are meeting at the town hall. Who do their rules help?",
      choices: ["Only the mayor's own family", "Only the people who work at the town hall", "Everyone who lives in the whole town"],
      correct: 2,
    },
    sort: {
      prompt: "Match each town service to the need it takes care of.",
      pairs: [
        ["Fire truck and firefighters", "Putting out fires and helping in emergencies"],
        ["Snowplow on the street", "Clearing roads so people can get around"],
        ["Garbage truck", "Keeping the town clean"],
        ["Street lights", "Helping people see at night"],
      ],
    },
    check: {
      prompt: "A family decides that bedtime is eight o'clock. The town council decides that cars must stop at the new stop sign. Which rule is a government rule?",
      choices: ["Bedtime at eight o'clock for the family", "Cars must stop at the new stop sign", "Neither one is a rule"],
      correct: 1,
    },
    reteach:
      "Let's use the puppets. This puppet is the mayor and these puppets are the council. They sit at the town hall table. The mayor says: Our street has a big hole; let's send workers to fix it. The council says: Yes, that helps everyone who drives on it. Now put the road worker card by the hole. Fixed! The government decided and the workers did it for the whole town. Now you pick the next service card for the puppets to send out, and say who it helps.",
    transfer: {
      setting: "at the public pool",
      prompt: "The town built a swimming pool that any family in town can use for free in the summer. Who decided to build it and pay for it?",
      choices: ["One family that likes swimming", "The town government, the mayor and the council", "The children who swim there"],
      correct: 1,
    },
    show: {
      prompt: "Here are three cards: a fire truck, a family cooking dinner, and a parent reading a bedtime story. Which card shows something the town government does for everyone?",
      choices: ["The fire truck racing to a fire", "The family cooking dinner", "The parent reading a story"],
      correct: 0,
      rubric: {
        what: "matched government services to the needs they meet and showed that the mayor and council make rules for the whole town, not one family",
        notYet: "Picks the family or home card as the government's job, or names the service without saying who it helps.",
        partly: "Matches services to needs, and says the mayor's rules are for everyone only after the adult asks who lives in the town.",
        yes: "Matches the services to needs and says or shows that the mayor and council decide for the whole town without being asked who it is for.",
      },
    },
  },
  "c3.k2.d2.civ.6": {
    materials: "the fall festival job chart and the people cards for the teacher, families, custodian, principal and students",
    teach:
      "A big job gets done when many people each do one part. Look at this job chart for our fall festival. The teacher is in charge: she plans the day and tells everyone their part. Families set up the tables. The custodian puts out the trash cans and checks the lights. The principal welcomes everyone at the door. We, the students, make the paper leaves for the walls. Nobody does it all alone. And there is one job everyone shares: at the end, everyone picks up trash. When I see a big job, I look for the person in charge and the part each person does.",
    guided: {
      prompt: "Our class is cleaning the park. The park ranger is in charge. Which card shows the part the children do?",
      choices: ["Drive the truck that takes the bags away", "Pick up litter and put it in the bags", "Decide which part of the park gets cleaned"],
      correct: 1,
      hint: "Find the job that is safe and small enough for children.",
    },
    practice: {
      prompt: "For the school book fair, who is in charge of the whole event?",
      choices: ["The librarian who planned it and made the schedule", "The child who bought the first book", "The parent who carried in one box"],
      correct: 0,
    },
    sort: {
      prompt: "Match each person to the part they do for the fall festival.",
      pairs: [
        ["Teacher", "Plans the day and is in charge"],
        ["Families", "Set up the tables"],
        ["Custodian", "Puts out trash cans and checks lights"],
        ["Students", "Make paper leaves for the walls"],
      ],
    },
    check: {
      prompt: "At our school, the custodian is in charge of keeping the floors clean. Which job does everyone in the class share so the floors stay clean?",
      choices: ["Mopping the whole hallway at night", "Picking up scraps around their own table before leaving", "Ordering new mops for the school"],
      correct: 1,
    },
    reteach:
      "Let's build the big job with cards, one part at a time. Put the teacher card at the top; she is in charge. Now the festival needs tables; who sets them up? Put the families card there. The festival needs the lights and trash cans; who does that? The custodian card goes there. The festival needs paper leaves; who makes those? That is us, the students. Look, five cards, five parts, one big festival. Now the shared job: everyone picks up trash at the end, so every card helps. Now you put the principal card where the welcoming happens.",
    transfer: {
      setting: "at a school pancake breakfast",
      prompt: "At the pancake breakfast, a parent is in charge of cooking, older students pour the juice, and the custodian sets up chairs. Which part would our class do?",
      choices: ["Flip the hot pancakes on the griddle", "Carry the heavy chair stacks", "Put a napkin at every seat"],
      correct: 2,
    },
    show: {
      prompt: "Here is the job chart for a class garden day. Who is in charge, and which part does everyone share?",
      choices: ["The garden teacher is in charge, and everyone waters a plant", "A child is in charge, and only the teacher digs", "Nobody is in charge, and nobody waters"],
      correct: 0,
      rubric: {
        what: "matched people to their part in a big community task and named who is in charge of a school task and one job everyone shares",
        notYet: "Gives every part to one person, or names the job without matching people to parts.",
        partly: "Matches people to parts, and names who is in charge after the adult points to the top of the job chart.",
        yes: "Matches each person to a part, names the person in charge and a shared job, with no pointing from the adult.",
      },
    },
  },
  "c3.k2.d2.civ.7": {
    materials: "the beanbag toss score board, a basket of scissors and the role-play cards",
    teach:
      "When we work and play together, we are honest, fair and helpful. Look at this card: two teams played beanbag toss. The blue team got three in the bucket, the red team got five. When Diego from the blue team reports the score, he says three and five, the real score, even though his team did not win. That is honest. Look at this card: Mei is passing out the scissors so every table has a pair before anyone starts cutting. That is helpful. And this card: children waiting for the water fountain are standing in a line without pushing. That is fair and kind. When I work with my class, I choose the honest, fair and helpful action.",
    guided: {
      prompt: "Your team got two beanbags in the bucket and the other team got four. The teacher asks for the score. What is the honest thing to do?",
      choices: ["Say your team got four too", "Say two and four, the real score", "Say you forgot to count"],
      correct: 1,
      hint: "Honest means telling what really happened.",
    },
    practice: {
      prompt: "It is time to hand out the glue sticks. Which action is most helpful to the class?",
      choices: ["Put one glue stick at every seat, including the empty ones", "Keep the whole basket at your own seat", "Wait for the teacher to do it while you play"],
      correct: 0,
    },
    sort: {
      prompt: "Match each class moment to the honest, fair or helpful action.",
      pairs: [
        ["The ball game ends and the teacher asks who won", "Tell the real score"],
        ["Three friends want the one red marker", "Give everyone a turn"],
        ["Lining up for the drinking fountain", "Wait without pushing"],
        ["The paper basket is empty at your friend's table", "Bring some paper over"],
      ],
    },
    check: {
      prompt: "At the puzzle table, Noor knocked over the puzzle box by accident and the pieces spilled. What is the honest and helpful thing to do?",
      choices: ["Walk away so nobody knows who spilled it", "Say the pieces fell on their own", "Say it was an accident and help pick up the pieces"],
      correct: 2,
    },
    reteach:
      "Let's act it out with the beanbags. You toss three in. I toss one in. Now I am going to say the score. Watch: I got one, you got three. I said the real score even though I had fewer. That is honest. Your turn: toss, count, say the real number. Now the scissors basket. I take one pair and pass the basket to you; you take one and pass it on. Everyone gets one; that is fair. Now you pretend the basket is yours and pass it to the next friend.",
    transfer: {
      setting: "on the playground",
      prompt: "On the playground there is one ball and six children want to kick it. Which choice is fair for everyone?",
      choices: ["The child who got there first keeps it the whole time", "Make a kicking line so each child gets a kick before the first one goes again", "Hide the ball so nobody can kick it"],
      correct: 1,
    },
    show: {
      prompt: "During our class relay, your team drops the beanbag and the other team finishes first. Which card shows the honest and fair action?",
      choices: ["Tell the teacher the other team finished first, then clap for them", "Say your team finished first", "Kick the beanbag away in anger"],
      correct: 0,
      rubric: {
        what: "chose honest and fair actions in class scenarios and showed one helpful action during a shared class task",
        notYet: "Picks the action that benefits only themselves, or describes the scene without choosing an action.",
        partly: "Chooses the honest or fair action after the adult asks what really happened or who is still waiting.",
        yes: "Chooses the honest or fair action and shows a helpful action during the shared task without any reminder.",
      },
    },
  },
  "c3.k2.d2.civ.8": {
    materials: "the fair and unfair sorting mats, classroom scenario picture cards and the respectful question card",
    teach:
      "Fair means everyone gets the same chance. Look at this card: at the swings, every child gets a turn when the sand timer runs out. That is fair; it goes on the fair mat. Now this card: one child goes first every single day at the computer and nobody else gets a turn. That is unfair; it goes on the unfair mat. Sometimes we are not sure about a rule, like whether we can bring a toy to the rug. When we have a rule question, we ask the teacher. We ask in a respectful way: we raise a hand, wait, and use a calm voice. When I am not sure if something is fair, I ask the teacher respectfully.",
    guided: {
      prompt: "Here is a card: every child in the group gets two crackers at snack. Which mat does this card go on?",
      choices: ["The unfair mat", "The fair mat", "The snack basket"],
      correct: 1,
      hint: "Did everyone get the same?",
    },
    practice: {
      prompt: "Here is a card: Amara is always the first to pick a center and nobody else ever gets to choose first. Which mat does this card belong on?",
      choices: ["The unfair mat, because only one child gets to choose first", "The fair mat, because Amara is happy", "Neither mat, because it is about centers"],
      correct: 0,
    },
    sort: {
      prompt: "Match each classroom moment to fair or unfair.",
      pairs: [
        ["Everyone gets a turn to hold the class rabbit", "Fair"],
        ["One child always gets the biggest piece", "Unfair"],
        ["Names are pulled from a jar to pick the helper", "Fair"],
        ["Only the tallest children get to use the new markers", "Unfair"],
      ],
    },
    check: {
      prompt: "You are not sure if the rule says we can walk on the carpet with wet boots. Who should you ask, and how?",
      choices: ["Ask a friend by shouting across the room", "Ask the teacher by raising your hand and using a calm voice", "Do not ask anyone and walk across anyway"],
      correct: 1,
    },
    reteach:
      "Let's use our two hands as two children. This hand gets a turn on the swing, then this hand gets a turn. Same, same. That is fair; tap the fair mat. Now this hand gets a turn, and a turn, and a turn, and this hand never gets one. Not the same. That is unfair; tap the unfair mat. Now the asking part. Put your hand up. Wait until I look at you. Say in a calm voice: Is it my turn? That is a respectful way to ask the teacher. Now you show me the raised hand and the calm voice.",
    transfer: {
      setting: "at the lunch table",
      prompt: "At lunch, someone says only the children wearing red can sit at the window table today. Which mat does this go on, and who do you ask about it?",
      choices: ["The fair mat, and ask nobody", "The fair mat, and ask the children in red", "The unfair mat, and ask the lunch teacher with a raised hand"],
      correct: 2,
    },
    show: {
      prompt: "Here are two cards: in one, each child gets the same time at the easel; in the other, one child paints all morning while others wait. Which card is fair, and what do you do if you are not sure about an easel rule?",
      choices: ["The same-time card is fair, and I raise my hand to ask the teacher", "The all-morning card is fair, and I ask the child who is painting", "Both cards are fair, and I do not need to ask"],
      correct: 0,
      rubric: {
        what: "sorted classroom scenarios into fair and unfair and showed a respectful way to ask the teacher a rule question",
        notYet: "Places cards on either mat without noticing whether everyone had the same chance, or calls out the question across the room.",
        partly: "Sorts fair and unfair on their own, and shows the raised hand and calm voice only after the adult models it once.",
        yes: "Sorts the scenarios and shows the respectful way to ask the teacher without a model.",
      },
    },
  },
  "c3.k2.d2.civ.9": {
    materials: "the talking stone, the circle-time topic card about pets and the yes-and-more picture symbols",
    teach:
      "In circle time we have talking rules. Only the person holding the talking stone talks, and everyone else listens with quiet mouths and listening eyes. Watch: Sam holds the stone and says his dog likes to fetch sticks. Sam passes the stone to Ana. Ana waited for the stone, and now she says something about what Sam said: her cat does not fetch but she throws a ball for it. Ana stayed on the topic of pets and answered Sam's idea. When it is my turn, I wait for the stone, and I say something about what my friend just said.",
    guided: {
      prompt: "Leo is holding the talking stone and talking about his pet fish. You have an idea. What should you do?",
      choices: ["Say your idea right away while Leo is talking", "Wait with a quiet mouth until the stone comes to you", "Take the stone out of Leo's hands"],
      correct: 1,
      hint: "Who is allowed to talk? The one holding the stone.",
    },
    practice: {
      prompt: "Zara just said that her rabbit eats carrots. The stone comes to you. Which answer is about what Zara said?",
      choices: ["My grandma's rabbit eats lettuce", "I like the color blue", "Can I go to the bathroom?"],
      correct: 0,
    },
    sort: {
      prompt: "Match each circle-time moment to the talking rule it follows or the symbol you could choose.",
      pairs: [
        ["A friend is holding the stone", "Listen with a quiet mouth"],
        ["The stone is passed to you", "Now it is your turn to talk"],
        ["A friend says their dog likes to swim", "Point to the yes-my-pet-does-that symbol"],
        ["Your idea is about something else", "Hold it until the topic changes"],
      ],
    },
    check: {
      prompt: "Omar said his hamster runs on a wheel. The stone comes to Priya and she says: My bike has wheels too, I ride it a lot. Did Priya answer about Omar's idea?",
      choices: ["Yes, she talked about wheels so it is about hamsters", "No, she talked about her bike instead of pets", "Yes, because she was holding the stone"],
      correct: 1,
    },
    reteach:
      "Let's practice with just the two of us and the stone. I hold the stone. Only I talk: My pet is a turtle that hides in its shell. Now I pass the stone to you. Feel it in your hands. That means it is your turn. Say or point to one thing about my turtle, like the yes-I-like-that symbol or a turtle hiding motion with your hand. Good, you waited and you stayed on turtles. Now pass the stone back to me and keep your mouth quiet while I talk. Now you try one more turn.",
    transfer: {
      setting: "at the science table",
      prompt: "At the science table, four children share a talking stone and talk about the leaves they found. Yuki says her leaf is red. The stone comes to you. Which is the best thing to do?",
      choices: ["Wait for the stone, then say your leaf is yellow", "Talk about your lunch while Yuki is still holding the stone", "Grab the stone and say nothing"],
      correct: 0,
    },
    show: {
      prompt: "In circle time, Malik holds the stone and says his dog sleeps on his bed. Which card shows the next child following our talking rules?",
      choices: ["A child shouting their idea before getting the stone", "A child who waited for the stone and says their cat sleeps on a chair", "A child who gets the stone and talks about a cartoon"],
      correct: 1,
      rubric: {
        what: "waited for the turn signal before talking across several exchanges and responded to a peer's idea with an on-topic comment, sign or symbol",
        notYet: "Talks before the stone arrives, or when it arrives, says something unrelated to what the friend said.",
        partly: "Waits for the stone and stays on topic for one exchange, and needs a reminder on the next turns.",
        yes: "Waits for the stone every turn and responds to the friend's idea with a comment, sign or symbol that stays on the topic, without reminders.",
      },
    },
  },
  // ─────────────────────────── economics ────────────────────────────
  "c3.k2.d2.eco.10": {
    materials: "the Kofi and Lena picture story, token counters and the big-kite price card",
    teach:
      "Sometimes people keep their money instead of spending it, so they can buy something bigger later. Look at this picture story. Kofi and Lena each get one token every day. Kofi spends his token every day on a tiny sticker. Lena puts her token in her jar. Lena wants the big rainbow kite that costs six tokens. On day six, Lena has six tokens and buys the kite. Kofi has six stickers and no tokens, so he cannot buy the kite. Lena kept her tokens, and that is called saving. When I want something big, I keep my tokens instead of spending them today.",
    guided: {
      prompt: "It is day three. Lena has three tokens in her jar and wants the six-token kite. Why does she keep her tokens instead of buying a sticker today?",
      choices: ["Because she does not like stickers", "Because she wants to have enough tokens for the kite later", "Because the sticker shop is closed"],
      correct: 1,
      hint: "Look at the kite price card. Does Lena have enough yet?",
    },
    practice: {
      prompt: "On day six, which thing can Lena do that Kofi cannot?",
      choices: ["Buy the big rainbow kite", "Buy a tiny sticker", "Get one token"],
      correct: 0,
    },
    sort: {
      prompt: "Match each child in the story to what happens on day six.",
      pairs: [
        ["Kofi, who spent a token every day", "Has stickers and no tokens"],
        ["Lena, who kept her tokens", "Has six tokens and buys the kite"],
        ["A child who saved three days and spent three days", "Has three tokens and three stickers"],
      ],
    },
    check: {
      prompt: "Ravi wants a toy truck that costs four tokens. He has one token today. What should he do if he wants the truck?",
      choices: ["Spend the token on gum today", "Keep the token and add more each day until he has four", "Give the token away"],
      correct: 1,
    },
    reteach:
      "Let's be Lena with real tokens. Here is day one: one token. Do you buy a sticker, or drop it in the jar? Drop it in the jar; we want the kite. Day two, another token, in the jar. Count them: one, two. Hold the kite card next to the jar. The card says six. Not yet! Keep going; day three, day four, day five, day six. Count again: six! Now you can buy the kite. Saving means keeping tokens until you have enough. Now you be Lena for two days and drop your tokens in the jar.",
    transfer: {
      setting: "at a class market",
      prompt: "At our class market, a friend has two tokens. A small eraser costs two tokens and a jump rope costs five. The friend really wants the jump rope. Which choice helps them get it?",
      choices: ["Buy the eraser now and forget the jump rope", "Buy two erasers instead", "Keep the two tokens and save until there are five"],
      correct: 2,
    },
    show: {
      prompt: "Here is a new picture story: Tomas spends a token every day on a bouncy ball; Aisha keeps her tokens for a big puzzle. After five days, which child can buy the big puzzle, and why?",
      choices: ["Tomas, because he has lots of bouncy balls", "Aisha, because she kept her tokens until she had enough", "Neither, because tokens cannot buy puzzles"],
      correct: 1,
      rubric: {
        what: "explained why a child keeps tokens for a bigger item and pointed to what the saver can do later that the spender cannot",
        notYet: "Chooses the spending child as the one who gets the big item, or says the saver should buy small things now.",
        partly: "Picks the saver as the one who gets the big item, and explains why only after the adult counts the tokens aloud.",
        yes: "Picks the saver and tells or shows that keeping tokens makes the big item possible later, with no counting help.",
      },
    },
  },
  "c3.k2.d2.eco.12": {
    materials: "the families-buy mat, the town-gives-everyone mat and picture cards of a park, library, road, fire station, bicycle, shoes and groceries",
    teach:
      "Some things a family buys for itself, and some things the town gives to everybody. Look at this bicycle card: a family goes to the store and pays for it, so it goes on the families-buy mat. Now look at the park card: nobody pays to go in, and every family in town can play there. The town made it for everyone, so it goes on the town-gives-everyone mat. Libraries, roads, and fire stations are also for everyone in town. When I see a picture, I ask myself whether one family paid for it or the town made it for all of us.",
    guided: {
      prompt: "Here is a card showing a pair of new sneakers. Which mat does it go on?",
      choices: ["The town-gives-everyone mat", "The families-buy mat", "Both mats"],
      correct: 1,
      hint: "Who paid for the sneakers at the store?",
    },
    practice: {
      prompt: "Here is a card showing the public library with its storytime room. Which mat does it belong on?",
      choices: ["The families-buy mat", "Neither mat", "The town-gives-everyone mat"],
      correct: 2,
    },
    sort: {
      prompt: "Match each picture card to the mat where it belongs.",
      pairs: [
        ["A bag of groceries", "Families buy"],
        ["The town park with swings", "The town gives everyone"],
        ["The paved road through town", "The town gives everyone"],
        ["A new winter coat", "Families buy"],
      ],
    },
    check: {
      prompt: "Who is allowed to use the fire station's help when there is a fire?",
      choices: ["Only the families who live next door to it", "Any family in the whole town", "Only the firefighters' own families"],
      correct: 1,
    },
    reteach:
      "Let's hold one card at a time. Here is a bicycle. Did your family buy your bike, or did the town give one to everybody? Your family bought it; families-buy mat. Here is the park. Did your family buy the park? No. Can every family play there? Yes. Town-gives-everyone mat. Here is a loaf of bread. Family buys it. Here is the road. Everyone drives on it; the town made it. Same question every time: who paid, and who can use it? Now you place the library card.",
    transfer: {
      setting: "at the town pool",
      prompt: "On a hot day the town pool opens, and a family brings their own beach towels and snacks. Which thing did the town give everyone?",
      choices: ["The beach towels", "The snacks", "The swimming pool"],
      correct: 2,
    },
    show: {
      prompt: "Here are three cards: a public bus stop shelter, a toy robot, and a lunchbox. Which card shows something the town gives everyone?",
      choices: ["The bus stop shelter", "The toy robot", "The lunchbox"],
      correct: 0,
      rubric: {
        what: "sorted things families buy from things the town provides for everyone and matched a town service to the people who can use it",
        notYet: "Places park and library cards on the families-buy mat, or sorts by whether they like the item.",
        partly: "Sorts the cards and says who can use the library or fire station after the adult asks whether you pay to go in.",
        yes: "Sorts both kinds of cards and says a town service is for every family in town, with no question about paying.",
      },
    },
  },
  "c3.k2.d2.eco.13": {
    materials: "the hairdresser and bus-driver job boards, tool cards and practice cards",
    teach:
      "Workers use tools, and workers also learn things by practicing. Look at the hairdresser board. These are her tools: scissors, a comb, a spray bottle. These are things she learned by practicing: cutting in a straight line and making a neat braid. Now the bus driver board. His tools are the big bus and its steering wheel and mirrors. The things he practiced are stopping the bus smoothly and remembering the whole route. Tools you can pick up or touch; know-how is inside the worker's head and hands. When I see a worker, I look for one tool and one thing they practiced.",
    guided: {
      prompt: "Here is a card showing scissors. Does it go in the tools-and-machines pile or the things-people-learn pile for the hairdresser?",
      choices: ["Things people learn", "Tools and machines", "Neither pile"],
      correct: 1,
      hint: "Can you hold it in your hand? Then it is a tool.",
    },
    practice: {
      prompt: "Here is a card of the bus driver remembering every stop on the route. Which pile does this card go in?",
      choices: ["Things people learn", "Tools and machines", "Both piles"],
      correct: 0,
    },
    sort: {
      prompt: "Match each card to the pile it belongs in.",
      pairs: [
        ["Comb and spray bottle", "Tools and machines"],
        ["Cutting hair in a straight line", "Things people learn"],
        ["The bus and its steering wheel", "Tools and machines"],
        ["Stopping the bus gently at each stop", "Things people learn"],
      ],
    },
    check: {
      prompt: "A chef works in the kitchen. Which pair shows one tool and one thing the chef practiced?",
      choices: ["An oven and a chef's hat", "An oven and chopping vegetables evenly", "Chopping and stirring"],
      correct: 1,
    },
    reteach:
      "Let's sort with our hands. Pick up this card: scissors. Can you hold real scissors? Yes, so tools pile. Pick up this card: braiding hair neatly. Can you hold a braid in a box? No, it is something the hairdresser learned with her hands. Learn pile. Pick up this card: a steering wheel. Hold it? Yes, tools pile. Pick up this card: knowing the route. That is in the driver's head. Learn pile. Hold it means tool, in the head and hands means learned. Now you sort the mirror card.",
    transfer: {
      setting: "at the dentist",
      prompt: "At the dentist's office, which pair shows one tool the dentist uses and one thing the dentist practiced?",
      choices: ["A small mirror and a toothbrush", "Smiling and waving", "A small mirror and looking carefully at each tooth"],
      correct: 2,
    },
    show: {
      prompt: "Here is a card of a mail carrier. Which pair shows one tool and one practiced skill the same mail carrier uses?",
      choices: ["A mail bag and remembering which letter goes to which house", "A mail bag and a mail truck", "Walking and running"],
      correct: 0,
      rubric: {
        what: "sorted cards into tools-and-machines and things-people-learn for two jobs and named one tool and one practiced skill for the same worker",
        notYet: "Puts every card in the tools pile, or names two tools when asked for a tool and a skill.",
        partly: "Sorts the cards for both jobs, and names a practiced skill only after the adult asks what the worker got better at.",
        yes: "Sorts both jobs' cards and names a tool and a practiced skill for one worker with no question about getting better.",
      },
    },
  },
  "c3.k2.d2.eco.14": {
    materials: "the Sunny Island and Hill Country picture cards, banana and wool sweater cards and arrow cards",
    teach:
      "People in faraway places swap things with each other. Look at these two picture cards. On Sunny Island it is warm all year, and banana trees grow everywhere, but it has no sheep, so nobody has warm wool sweaters. In Hill Country it is cold, and there are lots of sheep for wool, but bananas cannot grow there. So they swap. I put an arrow from Sunny Island to Hill Country with the banana card, and an arrow from Hill Country to Sunny Island with the sweater card. Now both places have what they wanted. We swap with other countries too, to get things that do not grow or get made here, like bananas and pineapples.",
    guided: {
      prompt: "Sunny Island has bananas and wants sweaters. Hill Country has wool sweaters and wants bananas. Which arrow goes from Sunny Island to Hill Country?",
      choices: ["The arrow carrying the banana card", "The arrow carrying the sweater card", "No arrow is needed"],
      correct: 0,
      hint: "What does Sunny Island have a lot of to send away?",
    },
    practice: {
      prompt: "Here are two new cards: River Village catches lots of fish, and Desert Town grows lots of dates but has no river. What do they swap?",
      choices: ["River Village sends dates and Desert Town sends fish", "River Village sends fish and Desert Town sends dates", "Nobody sends anything"],
      correct: 1,
    },
    sort: {
      prompt: "Match each place to what it sends to the other place.",
      pairs: [
        ["Sunny Island", "Sends bananas"],
        ["Hill Country", "Sends wool sweaters"],
        ["River Village", "Sends fish"],
        ["Desert Town", "Sends dates"],
      ],
    },
    check: {
      prompt: "Why do people in our country get pineapples from another country?",
      choices: ["Because our stores do not like fruit", "Because the pineapples walk here on their own", "Because pineapples do not grow where it is cold like here"],
      correct: 2,
    },
    reteach:
      "Let's move the real cards. Put the Sunny Island card on your left and the Hill Country card on your right. Give Sunny Island the banana card; it has lots. Give Hill Country the sweater card; it has lots. Now, Sunny Island is cold at night and wants a sweater. Slide the sweater card across to Sunny Island. Hill Country wants a snack. Slide the banana card across to Hill Country. Both sides smile. That is a swap, and we do it because each place has something the other does not. Now you slide the cards for the fish and the dates.",
    transfer: {
      setting: "in the snack basket",
      prompt: "Look in the snack basket: a banana, an apple from the farm down the road, and a cocoa chocolate square. Which snack came from another country because it cannot grow here?",
      choices: ["The apple from the farm down the road", "The banana from a warm faraway country", "The paper napkin"],
      correct: 1,
    },
    show: {
      prompt: "Here are two place cards: Snowy Peak has lots of wood from its forests, and Flat Field grows lots of rice but has few trees. Show the swap. Which arrows are right?",
      choices: ["Wood goes from Snowy Peak to Flat Field, and rice goes from Flat Field to Snowy Peak", "Rice goes from Snowy Peak to Flat Field, and wood goes from Flat Field to Snowy Peak", "Both places keep everything"],
      correct: 0,
      rubric: {
        what: "showed a swap between two places that each make something the other wants and named one thing we get from another country because it is not made or grown here",
        notYet: "Moves cards without the arrows matching what each place has extra of, or names a local item as coming from far away.",
        partly: "Shows the swap with arrows after the adult asks what each place has a lot of, and names a faraway item.",
        yes: "Sets the arrows the right way and names a faraway item and why it comes from far, without the adult asking what each place has.",
      },
    },
  },
  "c3.k2.d2.eco.15": {
    materials: "breakfast picture cards, the far-away and near-us sorting mats and a simple outline map with two arrow stickers",
    teach:
      "Some things on our breakfast table were made close by, and some traveled a very long way. Look at this milk card. The label says it comes from the dairy farm two towns over, so it goes on the made-near-us mat. Look at this orange juice card. The label says the oranges grew in a sunny country far across the sea, so it goes on the comes-from-far-away mat. Things also leave our country: this map shows an arrow of coffee beans coming in from far away, and an arrow of our apples going out to another country. When I hear where something comes from, I put it on the right mat or the right arrow.",
    guided: {
      prompt: "Here is a cereal card. I read the label: the wheat was grown on a farm in our own state. Which mat does it go on?",
      choices: ["Comes from far away", "Made near us", "The map"],
      correct: 1,
      hint: "Our own state is close to us.",
    },
    practice: {
      prompt: "Here is a tea card. I read the label: these tea leaves grew on a mountain in a country across the ocean. Which mat does the tea card go on?",
      choices: ["Made near us", "Both mats", "Comes from far away"],
      correct: 2,
    },
    sort: {
      prompt: "Match each breakfast item to where it comes from, after I read its label.",
      pairs: [
        ["Bread from the bakery on Main Street", "Made near us"],
        ["Bananas from a hot country across the sea", "Comes from far away"],
        ["Eggs from the farm up the road", "Made near us"],
        ["Cocoa for the hot chocolate from a rainforest country", "Comes from far away"],
      ],
    },
    check: {
      prompt: "On the map, coffee beans are coming into our country from far away. Which arrow shows that?",
      choices: ["An arrow pointing into our country from across the ocean", "An arrow pointing out of our country toward the ocean", "An arrow circling inside our town"],
      correct: 0,
    },
    reteach:
      "Let's use the map with our fingers. Put your finger on our country, the green shape. Now put your finger way across the blue ocean. That is far away. Here comes the coffee: slide your finger from far away into our country. That is the coming-in arrow; stick it there. Now our apples go the other way: slide your finger from our country out across the ocean. That is the going-out arrow; stick it there. Coming in, going out. Now you slide your finger for the banana coming in.",
    transfer: {
      setting: "in the toy bin",
      prompt: "In the toy bin there is a wooden puzzle made by a shop in our town and a toy robot whose label says it was made in a country far across the sea. Which toy goes on the comes-from-far-away mat?",
      choices: ["The wooden puzzle from our town", "The toy robot", "Neither toy"],
      correct: 1,
    },
    show: {
      prompt: "Here is the outline map with two arrows and two product cards: wheat from our farms and chocolate from a rainforest country. Which way does each arrow go?",
      choices: ["Wheat comes in from far away and chocolate goes out", "Both arrows point into our country", "Chocolate comes in from far away and wheat goes out from our farms"],
      correct: 2,
      rubric: {
        what: "sorted familiar products into comes-from-far-away and made-near-us after hearing the labels and placed in and out arrows on a simple map",
        notYet: "Sorts by whether they like the food, or places both arrows pointing the same way.",
        partly: "Sorts the products correctly, and sets the arrows only after the adult traces the path across the map with a finger.",
        yes: "Sorts the products and sets the coming-in and going-out arrows the right way without a traced path.",
      },
    },
  },
  "c3.k2.d2.eco.2": {
    materials: "the happy-side board, the hard-side board and outcome picture cards for a snack trade and choice time",
    teach:
      "Every choice has a good side and a hard side. Look at this card: Yuki trades her crackers for Omar's orange slices. The good side: she gets juicy oranges she loves. The hard side: she does not have her crackers anymore. Both things are true at the same time. Here is another: at choice time, Leo picks the block corner. Good side: he builds a tall tower. Hard side: he misses painting today. I put the good thing on the happy-side board and the hard thing on the hard-side board. When I make a choice, I look for one thing I get and one thing I give up.",
    guided: {
      prompt: "Yuki traded her crackers for orange slices. Which card goes on the hard-side board?",
      choices: ["Yuki eating juicy oranges", "Yuki with no crackers left", "Omar smiling"],
      correct: 1,
      hint: "What does Yuki not have anymore?",
    },
    practice: {
      prompt: "Leo picked the block corner at choice time. Which card shows the good side of his choice?",
      choices: ["Leo missing the painting table", "Leo waiting in line", "Leo building a tall block tower"],
      correct: 2,
    },
    sort: {
      prompt: "Match each outcome card to the happy-side board or the hard-side board.",
      pairs: [
        ["Yuki gets orange slices she loves", "Happy side"],
        ["Yuki has no crackers now", "Hard side"],
        ["Leo builds a tall tower", "Happy side"],
        ["Leo misses painting today", "Hard side"],
      ],
    },
    check: {
      prompt: "Noor chose to spend her token on a sticker instead of saving it for a bouncy ball. What did she gain, and what did she give up?",
      choices: ["She gained a sticker and gave up the bouncy ball for now", "She gained a bouncy ball and gave up a sticker", "She gained both and gave up nothing"],
      correct: 0,
    },
    reteach:
      "Let's hold the two boards. Pretend you trade your apple slices for my pretzels. Hold out your hands: in one hand you got pretzels. Put the pretzels card on the happy-side board; that is what you got. Look at your other hand: the apple slices are gone. Put the apple card on the hard-side board; that is what you gave up. Got something, gave up something, every time. Now pretend you pick the sand table at choice time. You say what you get, and I will say what you miss. Then you place both cards.",
    transfer: {
      setting: "at the library",
      prompt: "At the library you may take home one book. You pick the dinosaur book, so the ocean book stays. Which cards show the good side and the hard side?",
      choices: ["Good side: the dinosaur book is yours; hard side: you cannot take the ocean book today", "Good side: both books; hard side: nothing", "Good side: the ocean book; hard side: the dinosaur book"],
      correct: 0,
    },
    show: {
      prompt: "Here is a choice card: Diego trades his sticker for a friend's toy car for the afternoon. Which pair shows one thing gained and one thing given up?",
      choices: ["Gained a sticker, gave up a toy car", "Gained a toy car to play with, gave up his sticker", "Gained two stickers, gave up nothing"],
      correct: 1,
      rubric: {
        what: "named one thing gained and one thing given up for a familiar choice and sorted outcome pictures onto the happy-side and hard-side boards",
        notYet: "Names only the good side, or places every outcome card on the happy-side board.",
        partly: "Places the good side on their own and finds the hard side after the adult asks what is gone now.",
        yes: "Names or places both the gained thing and the given-up thing without being asked what is gone.",
      },
    },
  },
  "c3.k2.d2.eco.3": {
    materials: "worker picture cards for a baker, a dentist and a gardener, with their tool cards and learned-skill cards",
    teach:
      "Every worker needs tools and needs to learn how to do the job. Look at the baker card. The baker uses an oven and a big mixing bowl; those are tools. The baker had to learn how to knead dough and how long to bake the bread so it is not burnt; that is learning. Look at the dentist card. The dentist uses a tiny mirror and a bright light. The dentist had to learn which teeth are healthy and how to clean them gently. When I see a worker, I find the tools in their hands and think about what they practiced to learn.",
    guided: {
      prompt: "Here is the baker card. Which two cards belong with the baker?",
      choices: ["An oven and learning to knead dough", "A tiny mirror and learning about teeth", "A hose and learning when to water plants"],
      correct: 0,
      hint: "What is in the baker's hands, and what do bakers make?",
    },
    practice: {
      prompt: "Here is the gardener card. Which pair shows the gardener's tool and what the gardener learned?",
      choices: ["A mixing bowl and learning to bake bread", "A tooth mirror and learning to count teeth", "A watering can and learning which plants need shade"],
      correct: 2,
    },
    sort: {
      prompt: "Match each worker to the tool and skill that belong to them.",
      pairs: [
        ["Baker", "Oven, and knows how to knead dough"],
        ["Dentist", "Tiny mirror, and knows how to check teeth"],
        ["Gardener", "Watering can, and knows when plants need water"],
      ],
    },
    check: {
      prompt: "What is one thing the dentist had to learn to do the job?",
      choices: ["How to bake a birthday cake", "How to find a tiny hole in a tooth", "How to plant a tree"],
      correct: 1,
    },
    reteach:
      "Let's be the baker with our hands. Pretend to hold the big bowl; that is a tool. Now push and fold, push and fold; that is kneading, and the baker had to learn how hard to push. Now pretend to open the oven; tool. The baker learned how long to wait so the bread is golden. Tool, learned; tool, learned. Now the dentist: hold the tiny mirror, tool. Look closely at each pretend tooth; the dentist learned what a healthy tooth looks like. Now you be the gardener and show me a tool and something the gardener learned.",
    transfer: {
      setting: "at the shoe repair shop",
      prompt: "At the shoe repair shop the worker uses a hammer and glue. Which card shows something the shoe repair worker had to learn?",
      choices: ["How to stitch a sole on straight so it stays", "How to bake muffins", "How to drive a bus"],
      correct: 0,
    },
    show: {
      prompt: "Here is a new worker card: a bicycle mechanic. Which pair shows one tool the mechanic uses and one thing the mechanic had to learn?",
      choices: ["A wrench and a helmet", "A spoon and learning to stir soup", "A wrench and learning how to fix a flat tire"],
      correct: 2,
      rubric: {
        what: "matched workers to the tools and learned skills each needs and named one thing a worker had to learn to do the job",
        notYet: "Matches workers to tools from a different job, or names a tool when asked what the worker had to learn.",
        partly: "Matches tools correctly and names a learned skill after the adult asks what the worker practiced.",
        yes: "Matches tools and learned skills to the right workers and names a learned skill with no question about practicing.",
      },
    },
  },
  "c3.k2.d2.eco.4": {
    materials: "the made-in-our-community board, the comes-from-other-places board and product cards from the farm stand and the class snack shelf",
    teach:
      "Some things are made or grown right here in our community, and some come from other places. Remember our walk to the farm stand down the road: we saw eggs, honey, and pumpkins grown by the farmer who lives near our school. Those cards go on the made-in-our-community board. Now look at the snack shelf: the pineapple card has a sticker from a faraway island, and the toy car box says it was made in a factory across the ocean. Those go on the comes-from-other-places board. People in our community have jobs that make things too, like the baker on our street who makes bread. When I pick up a card, I think about whether somebody near us made it.",
    guided: {
      prompt: "Here is a honey jar from the farm stand down the road. Which board does it go on?",
      choices: ["Comes from other places", "Made in our community", "The snack shelf"],
      correct: 1,
      hint: "Remember who we met at the farm stand.",
    },
    practice: {
      prompt: "Here is the pineapple card with a sticker from a faraway island. Where does the pineapple card go?",
      choices: ["Comes from other places", "Made in our community", "The farm stand"],
      correct: 0,
    },
    sort: {
      prompt: "Match each card to the board where it belongs.",
      pairs: [
        ["Pumpkin from the farm down the road", "Made in our community"],
        ["Toy car from a factory across the ocean", "Comes from other places"],
        ["Bread from the baker on our street", "Made in our community"],
        ["Cinnamon from a faraway spice farm", "Comes from other places"],
      ],
    },
    check: {
      prompt: "Which card shows a job people do in our community and what it makes?",
      choices: ["A pineapple growing on a faraway island", "A factory across the ocean making toy cars", "The baker on our street making bread"],
      correct: 2,
    },
    reteach:
      "Let's walk the cards. Hold the egg card. Picture the farm stand down the road and the farmer who waved at us. The farmer is near us, so this board: made in our community. Hold the pineapple card. Picture a hot island far across the water where it grew. Not near us, so this board: comes from other places. Hold the bread card. The baker's shop is on our street; near us. Hold the toy car card; a factory far across the ocean; other places. Near us or far away. Now you hold the pumpkin card and tell me which board.",
    transfer: {
      setting: "at the farmers market",
      prompt: "At the farmers market there is a table of strawberries picked this morning by a local farmer and a table of coconuts shipped from a hot island. Which card goes on the made-in-our-community board?",
      choices: ["The coconuts from a hot island", "The strawberries picked by the local farmer", "Neither card"],
      correct: 1,
    },
    show: {
      prompt: "Here are three cards: a cup made by the pottery shop in our town, a banana from a faraway country, and a jar of honey from the farm stand down the road. Which card comes from other places?",
      choices: ["The pottery cup from our town", "The banana from a faraway country", "The honey from the farm stand"],
      correct: 1,
      rubric: {
        what: "sorted products into made-in-our-community and comes-from-other-places and named one community job and the good or service it makes",
        notYet: "Sorts cards by color or by liking them, or names a faraway factory as a job in our community.",
        partly: "Sorts the familiar cards and names a community job after the adult names a shop on our street.",
        yes: "Sorts the cards and names a community job and what it makes without a shop being named.",
      },
    },
  },
  "c3.k2.d2.eco.5": {
    materials: "the play-store shelf with price-tagged items, token counters and a photo of a real store shelf",
    teach:
      "In a store, every item has a price tag that tells how much it costs. Look at our play store. The toy boat has a tag with the number five, so it costs five tokens. The apple has a tag with a two, so it costs two tokens. The price tag is usually a small card hanging on the item or sitting right under it. Five is more than two, so the boat costs more than the apple. When I shop, I find the tag first, then I look at the number to see how much it costs, and I can compare two tags to see which costs more.",
    guided: {
      prompt: "Here is the toy boat on the shelf. Where is the price?",
      choices: ["On the little tag hanging from the boat's string", "On the shelf's wooden edge", "On the boat's sail"],
      correct: 0,
      hint: "Look for the small card with a number on it.",
    },
    practice: {
      prompt: "Here is a red ball with a tag showing four and a crayon box with a tag showing one. Which costs more?",
      choices: ["The crayon box", "The red ball", "They cost the same"],
      correct: 1,
    },
    sort: {
      prompt: "Match each item on the play-store shelf to its price tag.",
      pairs: [
        ["Toy boat", "Five tokens"],
        ["Apple", "Two tokens"],
        ["Picture book", "Three tokens"],
        ["Sticker sheet", "One token"],
      ],
    },
    check: {
      prompt: "Look at this photo of a real store shelf. The cereal box has a tag that says three. The juice has a tag that says six. Which costs more?",
      choices: ["The cereal box", "They cost the same", "The juice"],
      correct: 2,
    },
    reteach:
      "Let's touch the tags. Pick up the apple. Find the little card: here it is, with a two. Put two tokens next to the apple. Pick up the boat. Find the little card: a five. Put five tokens next to the boat. Look at the two piles. Which pile is bigger? The boat pile. So the boat costs more. Bigger number, bigger pile, costs more. Now you pick up the book, find its tag, and count out its tokens.",
    transfer: {
      setting: "at the school book fair",
      prompt: "At the book fair, a dinosaur book wears a tag that says eight and a bookmark wears a tag that says one. Which costs more?",
      choices: ["The dinosaur book", "The bookmark", "They cost the same"],
      correct: 0,
    },
    show: {
      prompt: "Here are two new play-store items: a puzzle with a tag that says seven and a toy car with a tag that says three. Point to each price. Which one costs more?",
      choices: ["The toy car", "The puzzle", "They cost the same"],
      correct: 1,
      rubric: {
        what: "pointed to the price on labeled items and picked which of two priced items costs more",
        notYet: "Points to the item instead of the tag, or picks the bigger item as costing more without looking at the numbers.",
        partly: "Finds the tags and picks the higher price after the adult counts out tokens for each.",
        yes: "Finds the price tags and picks which costs more from the numbers alone, with no tokens counted.",
      },
    },
  },
  "c3.k2.d2.eco.6": {
    materials: "working and resting picture cards, coin cards and the classroom job chart with token stickers",
    teach:
      "People get money by doing work for other people. Look at this card: a dog walker is walking three dogs for a neighbor. At the end, the neighbor hands over money. Work, then pay. Look at this card: a painter is painting a house, and the house owner pays the painter. Now look at this card: a person is napping in a hammock. Nobody pays for a nap, because a nap is not work for someone else. In our class, the plant waterer waters the plants each day and earns a token on Friday. When I see a picture, I ask whether the person is doing a job for someone else; if yes, they get paid.",
    guided: {
      prompt: "Here is a card of someone mowing a neighbor's lawn. Which card goes next to it?",
      choices: ["The no-pay card", "The coin card for getting paid", "A card of a sleeping cat"],
      correct: 1,
      hint: "Is the person doing a job for someone else?",
    },
    practice: {
      prompt: "Here is a card of a child swinging at the playground for fun. Which card goes next to it?",
      choices: ["The no-pay card", "The coin card for getting paid", "The job chart"],
      correct: 0,
    },
    sort: {
      prompt: "Match each picture card to gets paid or no pay by asking whether the person is working for someone else.",
      pairs: [
        ["A bus driver driving the morning route", "Gets paid"],
        ["A person watching a movie at home", "No pay"],
        ["A cook making soup in a restaurant", "Gets paid"],
        ["A child building a sandcastle at the beach", "No pay"],
      ],
    },
    check: {
      prompt: "Which classroom job earns a token on our job chart?",
      choices: ["Daydreaming at the window", "Playing tag at recess", "Feeding the class fish every morning"],
      correct: 2,
    },
    reteach:
      "Let's act it out. You are the plant waterer. Pick up the watering can and water each plant on the shelf. That is work for our class. Now I hand you a token: pay. Put the token sticker on the job chart next to your name. Now lie back and pretend to rest on the rug. Is that work for someone else? No, so no token. Work gets pay; rest is fun but does not get pay. Now you act out one more classroom job and tell me if it earns a token.",
    transfer: {
      setting: "at a lemonade stand",
      prompt: "At a lemonade stand on a hot day, a child pours lemonade for thirsty neighbors who each hand over a coin. Why does the child get coins?",
      choices: ["Because the child did work by making and pouring lemonade for others", "Because it is a sunny day", "Because the neighbors found coins on the ground"],
      correct: 0,
    },
    show: {
      prompt: "Here are three cards: a person fixing a neighbor's bike, a person floating in a pool, and a person delivering packages. Which cards get the coin card?",
      choices: ["Only the person floating in the pool", "The bike fixer and the package deliverer", "All three cards"],
      correct: 1,
      rubric: {
        what: "matched working pictures to pay and resting pictures to no pay and told or acted out one job a person does to earn money",
        notYet: "Puts the coin card beside resting or playing pictures, or names a fun activity as a job for tokens.",
        partly: "Matches the cards and names a job after the adult points to the classroom job chart.",
        yes: "Matches pay to work and no pay to rest and names or acts out a job that earns money, without the job chart being pointed out.",
      },
    },
  },
  "c3.k2.d2.eco.7": {
    materials: "the lemonade stand picture recipe, the maker-pays-for mat and the money-the-maker-gets mat",
    teach:
      "To make something to sell, the maker has to pay for the things that go into it. Look at our lemonade stand picture recipe. To make lemonade we need lemons, sugar, cups and ice. Somebody had to go to the store and buy the lemons, buy the sugar, buy the cups and buy the ice. Those cards go on the maker-pays-for mat. When a neighbor buys a cup of lemonade and hands over a coin, that coin goes on the money-the-maker-gets mat. When I look at a recipe, I find every single thing that had to be bought.",
    guided: {
      prompt: "Here is the lemonade picture recipe. Which card shows something the maker had to buy?",
      choices: ["The sunshine", "The lemons", "The thirsty neighbor"],
      correct: 1,
      hint: "Which thing came from a store?",
    },
    practice: {
      prompt: "Here is a coin a customer paid for a cup of lemonade. Which mat does the coin go on?",
      choices: ["The money-the-maker-gets mat", "The maker-pays-for mat", "Back in the lemon bag"],
      correct: 0,
    },
    sort: {
      prompt: "Match each card to the maker-pays-for mat or the money-the-maker-gets mat.",
      pairs: [
        ["A bag of sugar", "Maker pays for"],
        ["A stack of paper cups", "Maker pays for"],
        ["A coin from a customer", "Money the maker gets"],
        ["A bag of ice", "Maker pays for"],
      ],
    },
    check: {
      prompt: "Our class is making friendship bracelets to sell. Which cards show things that had to be bought first?",
      choices: ["The smiles of the customers", "The coins the customers paid", "The beads and the string"],
      correct: 2,
    },
    reteach:
      "Let's cook the recipe with cards. First step: squeeze lemons. Hold up the lemon card. Where did the lemons come from? The store, so the maker paid. Put it on the pays-for mat. Second step: stir in sugar. Sugar from the store; pays-for mat. Third step: pour into cups. Cups from the store; pays-for mat. Fourth: add ice. Store; pays-for mat. Now a neighbor drinks a cup and hands us a coin. Coin goes on the gets mat. Everything that went in, we paid for. Now you place the pitcher card and tell me which mat.",
    transfer: {
      setting: "at the class muffin sale",
      prompt: "At the class muffin sale, the picture recipe shows flour, eggs, blueberries and paper muffin cups. A family buys three muffins and pays. Which card goes on the money-the-maker-gets mat?",
      choices: ["The flour", "The blueberries", "The coins the family paid"],
      correct: 2,
    },
    show: {
      prompt: "Here is a picture recipe for a class fruit salad to sell at the fair: apples, grapes, bowls and spoons. Which cards go on the maker-pays-for mat?",
      choices: ["The apples, grapes, bowls and spoons", "Only the coins from the fair", "Only the apples"],
      correct: 0,
      rubric: {
        what: "pointed to the things that had to be bought in a class product's picture recipe and sorted cards into maker-pays-for and money-the-maker-gets",
        notYet: "Points only to the finished product, or places the customer's coins on the pays-for mat.",
        partly: "Finds most of the bought items, and finds the last ones after the adult asks where each came from.",
        yes: "Points to every bought item in the recipe and sorts the coins onto the gets mat without being asked where items came from.",
      },
    },
  },
  "c3.k2.d2.eco.9": {
    materials: "the class bank box, token counters and the three-place picture story about Omar's tokens",
    teach:
      "A bank is a safe place that keeps money until people need it. Look at this picture story. Omar has five tokens. In the first picture he leaves them on the playground bench, and a gust of wind blows them away. In the second picture he puts them in his pocket with a hole, and they fall out. In the third picture he puts them in the bank, and the banker writes down that they are Omar's. A week later Omar goes back and gets his tokens out to buy a kite. Our class has a bank too: this box. Tokens go in when you earn them and come out when you want to spend them. When I have money I want to keep safe, I put it in the bank.",
    guided: {
      prompt: "Omar wants his five tokens to be safe until next week. Which place should he choose?",
      choices: ["The playground bench", "His pocket with the hole", "The bank"],
      correct: 2,
      hint: "Which place keeps the tokens from blowing away or falling out?",
    },
    practice: {
      prompt: "Mei puts three tokens into the class bank on Monday. On Friday she wants to buy a sticker. What does she do?",
      choices: ["Takes her tokens out of the class bank to spend", "Asks a friend for new tokens", "Looks for tokens under the rug"],
      correct: 0,
    },
    sort: {
      prompt: "Match each place to what happens to the tokens there.",
      pairs: [
        ["The windy bench", "Tokens blow away"],
        ["The pocket with a hole", "Tokens fall out"],
        ["The bank", "Tokens stay safe until needed"],
        ["The class bank box", "Tokens stay safe until needed"],
      ],
    },
    check: {
      prompt: "Why does the banker write down Omar's name when he puts his tokens in?",
      choices: ["So the banker can keep the tokens forever", "So the bank knows those tokens belong to Omar when he comes back", "Because Omar forgot his name"],
      correct: 1,
    },
    reteach:
      "Let's use the class bank box. You earned two tokens today for being the line leader. Hold them. Where do they go so they do not get lost? Open the box, drop them in, clink, clink. I write your name on the card and put it in the box with them. Now pretend it is next week and you want to buy a pencil from the class store. Open the box, find your card, take your two tokens out. They were waiting for you, safe. In, safe, out when you need them. Now you put one token in and tell me when you will take it out.",
    transfer: {
      setting: "on a family trip",
      prompt: "A family is going on a trip and does not want to carry all their money in a backpack. Where do they leave it so it is safe until they get home?",
      choices: ["Under a bush in the park", "In the bank", "On the kitchen table with the window open"],
      correct: 1,
    },
    show: {
      prompt: "Here is a new picture story: Aisha earned six tokens and wants to buy a puzzle in two weeks. Which picture shows where she keeps them, and what she does later?",
      choices: ["Puts them in the class bank now and takes them out in two weeks to buy the puzzle", "Leaves them on the slide and hopes they stay", "Gives them to the class fish"],
      correct: 0,
      rubric: {
        what: "chose the bank as the safe place for money in a picture story and acted out putting tokens into the class bank and taking some out later to spend",
        notYet: "Chooses the bench or the pocket as a safe place, or puts tokens in the bank but says they can never come out.",
        partly: "Chooses the bank and takes tokens out to spend after the adult reminds them the tokens are theirs.",
        yes: "Chooses the bank, puts tokens in, and later takes some out to spend without a reminder.",
      },
    },
  },
  // ─────────────────────────── geography ────────────────────────────
  "c3.k2.d2.geo.10": {
    materials: "three picture cards of the same river valley: a grassy field, a few houses, and a busy town",
    teach:
      "Places change over time. Look at these three cards of the same river valley. In the first card, it is a grassy field by a river with one big oak tree. In the second card, there are three houses and a dirt road, and the river and oak tree are still there. In the third card, it is a busy town with many buildings, a bridge over the river, and the same oak tree, now very big. I put them in order: field first, houses next, town last. Some things are new, like the bridge. Some things stayed the same, like the river. When I look at pictures of a place over time, I find the order and I find what is new and what stayed.",
    guided: {
      prompt: "Here are the three river valley cards all mixed up. Which card shows the valley the longest time ago?",
      choices: ["The grassy field with one oak tree", "The busy town with the bridge", "The three houses on the dirt road"],
      correct: 0,
      hint: "The oldest card has the fewest things that people built.",
    },
    practice: {
      prompt: "Look at the field card and the town card. Which thing is new in the town card?",
      choices: ["The river", "The bridge over the river", "The oak tree"],
      correct: 1,
    },
    sort: {
      prompt: "Match each river valley card to its place in time: first, middle or last.",
      pairs: [
        ["Grassy field by the river", "First, longest ago"],
        ["Three houses and a dirt road", "In the middle"],
        ["Busy town with a bridge", "Last, closest to now"],
      ],
    },
    check: {
      prompt: "Look at the houses card and the town card. What stayed the same in both?",
      choices: ["The number of buildings", "The bridge", "The river and the oak tree"],
      correct: 2,
    },
    reteach:
      "Let's lay the cards in a line like a story. Hold the field card. Only grass, a river and a tree; nobody has built anything yet. That goes first, on the left. Hold the houses card. Somebody built three houses; that comes next. Hold the town card. Now there are lots of buildings and a bridge; that comes last, on the right. Now put your finger on the river in card one, card two, card three. Still there, so it stayed the same. Put your finger on the bridge: only in card three, so it is new. Now you point to the oak tree in every card.",
    transfer: {
      setting: "in the school photo hallway",
      prompt: "In the hallway there are two old photos of our school: one shows a small building with a dirt yard, the other shows the same building with a playground and a new wing added on. Which came first, and what is new?",
      choices: ["The playground photo came first; the dirt yard is new", "The small building with the dirt yard came first; the playground and the new wing are new", "They are the same time; nothing changed"],
      correct: 1,
    },
    show: {
      prompt: "Here are three new cards of the same seashore: an empty beach with a rock, a beach with a fishing hut by the rock, and a beach with a harbor and boats by the rock. Which order is right, and what stayed the same?",
      choices: ["Harbor, hut, empty beach; the boats stayed", "Empty beach, hut, harbor; the big rock stayed", "Hut, harbor, empty beach; the hut stayed"],
      correct: 1,
      rubric: {
        what: "ordered pictures of the same place over time and pointed to what is new and what stayed the same",
        notYet: "Lays the cards in any order and points to the same thing for new and for stayed.",
        partly: "Orders the cards and points to what is new, finding what stayed the same after the adult asks what is in all the cards.",
        yes: "Orders the cards and points to both a new thing and a thing that stayed, with no question about all the cards.",
      },
    },
  },
  "c3.k2.d2.geo.11": {
    materials: "the big world map, round stickers and picture cards of a banana, a rice bowl, a chocolate bar and a cotton shirt",
    teach:
      "Things we use every day come from faraway places. Look at this banana card. I read where it came from: a hot, rainy country far to the south, across the ocean, where banana plants grow in big green rows. I find that place on our world map and put a sticker there. Now the rice in our rice bowl: it grew in wet fields in a country far across the biggest ocean. Sticker there. The chocolate bar came from cocoa beans in a rainforest; the cotton shirt came from cotton fields in a warm sunny place. One snack, one shirt, and already our map has stickers far from home. When I hear where something came from, I find it on the map.",
    guided: {
      prompt: "I read the banana's trip: it grew in a hot, rainy country far to the south, across the ocean. Where does the sticker go?",
      choices: ["On our own town", "Far to the south across the ocean, where the map shows warm green land", "On the icy white part at the very bottom of the map"],
      correct: 1,
      hint: "Listen again: south, across the ocean, hot and rainy.",
    },
    practice: {
      prompt: "Here is the rice card. I read: this rice grew in wet fields far across the biggest ocean. Which sticker spot matches?",
      choices: ["Across the biggest ocean, on the far side of the map", "Right next to our school", "In the middle of the ocean"],
      correct: 0,
    },
    sort: {
      prompt: "Match each everyday item to the faraway place it came from.",
      pairs: [
        ["Banana", "Hot rainy country with banana plants"],
        ["Rice bowl", "Wet fields across the biggest ocean"],
        ["Chocolate bar", "Rainforest with cocoa trees"],
        ["Cotton shirt", "Sunny cotton fields"],
      ],
    },
    check: {
      prompt: "Here is a picture of cocoa pods growing on a tree in a rainforest. Which everyday item came from here?",
      choices: ["The cotton shirt", "The rice bowl", "The chocolate bar"],
      correct: 2,
    },
    reteach:
      "Let's take one trip at a time with your finger. Put your finger on the star for our school on the map. Now I read the banana's label: hot, rainy, far to the south across the ocean. Move your finger down, down, across the blue water, until you reach green land. Press a sticker there. Hold the banana card next to it. Now pick up the chocolate card. I read: rainforest with cocoa trees. Find the big green rainforest and press a sticker. Two stickers, two long trips. Now you move your finger for the rice.",
    transfer: {
      setting: "in the dress-up corner",
      prompt: "In the dress-up corner there is a wool hat. I read the tag: the wool came from sheep on cold green hills across the ocean. Where does the sticker go?",
      choices: ["On the cold green hills across the ocean", "On the hot rainy banana country", "On our own classroom"],
      correct: 0,
    },
    show: {
      prompt: "Here are three cards: a banana, a chocolate bar and a cotton shirt. Match each to the place on the map I read aloud: rainforest cocoa trees, sunny cotton fields, hot rainy banana country. Which matching is right?",
      choices: ["Banana to cotton fields, chocolate to banana country, shirt to rainforest", "Banana to banana country, chocolate to rainforest cocoa trees, shirt to sunny cotton fields", "All three to our own town"],
      correct: 1,
      rubric: {
        what: "placed a marker on a world map where a familiar product comes from after hearing its origin and matched everyday items to the faraway places they come from",
        notYet: "Places every sticker on the home star, or matches items to places by the color of the card.",
        partly: "Places the sticker in the right region after the adult moves a finger along the route once, and matches two of three items.",
        yes: "Places stickers in the described regions and matches all the items to their places without a traced route.",
      },
    },
  },
  "c3.k2.d2.geo.12": {
    materials: "after-the-storm picture cards, helper cards and supply cards",
    teach:
      "A big storm or flood can change things for the people who live there. Look at these cards from after a big storm. The road is covered in water, so cars cannot drive on it. The power lines are down, so the lights and refrigerators do not work. A tree fell on a roof, so that family cannot sleep in their house tonight. Then helpers come. Firefighters move the tree and check that everyone is safe. Line workers fix the power. Trucks bring clean water and blankets to the school gym where families can stay. When I see a storm picture, I look for what people lost and which helper brings what they need.",
    guided: {
      prompt: "Here is a card of a street after a flood. Which thing can people not use right now?",
      choices: ["The road covered in water", "The clouds in the sky", "A rainbow"],
      correct: 0,
      hint: "What is under the water?",
    },
    practice: {
      prompt: "After the storm, the lights and the refrigerator do not work in a family's home. Which helper fixes this?",
      choices: ["A librarian", "The line workers who repair the power lines", "A baker"],
      correct: 1,
    },
    sort: {
      prompt: "Match each helper or supply to what people need after the storm.",
      pairs: [
        ["Firefighters", "Move the fallen tree and check that everyone is safe"],
        ["Line workers", "Fix the power so lights work"],
        ["Bottles of clean water", "Something safe to drink when pipes are broken"],
        ["Blankets at the school gym", "A warm place to sleep when a home is damaged"],
      ],
    },
    check: {
      prompt: "A storm broke the water pipes, so the tap water is not safe to drink. Which supply do the families need most?",
      choices: ["New crayons", "A kite", "Bottles of clean water"],
      correct: 2,
    },
    reteach:
      "Let's look at one card at a time and ask two questions. Card one: water over the road. What is lost? The road. Who helps? The road crew, when the water goes down. Card two: wires on the ground, dark houses. What is lost? The power. Who helps? Line workers in the bucket truck. Card three: tree on the roof. What is lost? A safe house. Who helps? Firefighters, and blankets at the gym for the family. Lost, then helper. Now you take the broken-pipes card and tell me what is lost and who helps.",
    transfer: {
      setting: "after a wildfire",
      prompt: "After a wildfire in a hilly town, the smoke is gone but many trees are burnt and some houses are too. Which helpers and supplies do the families need?",
      choices: ["Firefighters to check the houses are safe, and blankets and food at the shelter", "A new swing set", "Sunscreen for the beach"],
      correct: 0,
    },
    show: {
      prompt: "Here are after-the-flood cards. Point to one thing people cannot use, then choose the helper who brings what they need. Which pair is right?",
      choices: ["The flooded road, and firefighters bringing clean water in boats", "The sunshine, and a librarian", "The flooded road, and a toy store"],
      correct: 0,
      rubric: {
        what: "pointed to things people lost or cannot use after a storm or flood and matched helpers and supplies to what people need",
        notYet: "Points to the weather in the picture rather than what people lost, or matches helpers to needs at random.",
        partly: "Points to what is lost and matches helpers after the adult names the need aloud.",
        yes: "Points to what people lost and matches each helper or supply to the need without the need being named.",
      },
    },
  },
  "c3.k2.d2.geo.3": {
    materials: "the classroom globe and a picture map showing snowy mountains, a forest and a city",
    teach:
      "A globe and a map show us what a place has. Look at our globe: the blue parts are water, oceans and big lakes. The green and brown parts are land, where people and animals live. I spin the globe and put my finger on blue: water. I move to green: land. Now look at this picture map. In the top corner there are white pointed shapes; that means snowy mountains. In the middle there are lots of little trees; that means a forest. At the bottom there are tall gray buildings close together; that means a city. When I look at a map, I use the pictures and colors to tell what the place has.",
    guided: {
      prompt: "Put your finger on the globe where it is blue. What is there?",
      choices: ["Water, like an ocean", "A forest of trees", "A city with buildings"],
      correct: 0,
      hint: "Blue on the globe always means the same thing.",
    },
    practice: {
      prompt: "Look at the picture map. Which part shows the forest?",
      choices: ["The white pointed shapes at the top", "The gray buildings at the bottom", "The lots of little trees in the middle"],
      correct: 2,
    },
    sort: {
      prompt: "Match each thing you see on the globe or the picture map to what it means.",
      pairs: [
        ["Blue area on the globe", "Water"],
        ["Green and brown area on the globe", "Land"],
        ["White pointed shapes on the picture map", "Snowy mountains"],
        ["Tall gray buildings close together", "A city"],
      ],
    },
    check: {
      prompt: "On the picture map, your finger is on the tall gray buildings packed close together. What does this place have?",
      choices: ["Snowy mountains", "Many buildings, like a city", "A big lake"],
      correct: 1,
    },
    reteach:
      "Let's touch the globe slowly. I will hold it still. Put your whole hand on a big blue part. Say water. Now slide your hand until you feel the green part. Say land. Again: blue, water; green, land. Now the picture map. Trace the pointed white shapes with your finger; they look like cold, snowy mountains. Tap each tiny tree; lots of trees means a forest. Touch the tall gray boxes; lots of buildings means a city. Now you find one blue place on the globe and one picture on the map and tell me what each one is.",
    transfer: {
      setting: "with a new island map",
      prompt: "Here is a picture map of an island you have never seen. There is blue all around it, a sandy beach, and palm trees in the middle. What does this place have?",
      choices: ["Snowy mountains and a city", "Water all around it and palm trees in the middle", "A desert with no water"],
      correct: 1,
    },
    show: {
      prompt: "Here is the globe and the picture map. Point to water on the globe, then point to one thing the picture map shows about its place. Which pair is right?",
      choices: ["Blue ocean on the globe, and snowy mountains on the picture map", "Green land on the globe for water, and a lake on the picture map", "Brown land on the globe for water, and nothing on the map"],
      correct: 0,
      rubric: {
        what: "pointed to water and land areas on a globe or world map and used a picture map to tell one thing about a place",
        notYet: "Points to land when asked for water, or names the color without saying what the picture map shows.",
        partly: "Points to water and land on the globe and tells about the picture map after the adult points to one symbol.",
        yes: "Points to water and land and tells one thing the picture map shows about the place with no symbol pointed out.",
      },
    },
  },
  "c3.k2.d2.geo.4": {
    materials: "the sunny, rainy and snowy weather cards, clothing picture cards and activity picture cards",
    teach:
      "The weather changes what we wear and what we do. Look at the three weather cards: a sun, rain clouds, and snowflakes. Here is a sunhat and sandals card; it goes with the sunny card, and so does the splashing-in-the-sprinkler card. Here is a raincoat and boots card; it goes with the rainy card, with the jumping-in-puddles card. Here is a thick coat and mittens card; it goes with the snowy card, with the building-a-snow-friend card. People who live where it is very hot all year rest in the shade in the middle of the day and wear light clothes. People who live where it is very cold all year wear thick coats and warm boots even to go to the store. When I see the weather, I pick the clothes and activities that fit.",
    guided: {
      prompt: "Here is the rainy weather card with gray clouds. Which clothing card goes with it?",
      choices: ["Sunhat and sandals", "Raincoat and rubber boots", "Swimsuit and goggles"],
      correct: 1,
      hint: "What keeps you dry when water falls from the sky?",
    },
    practice: {
      prompt: "Here is the snowy weather card. Which activity card goes with it?",
      choices: ["Building a snow friend in the yard", "Splashing in the sprinkler", "Flying a kite at the hot beach"],
      correct: 0,
    },
    sort: {
      prompt: "Match each clothing or activity card to its weather card.",
      pairs: [
        ["Sunhat and sandals", "Sunny"],
        ["Raincoat and rubber boots", "Rainy"],
        ["Thick coat and mittens", "Snowy"],
        ["Jumping in puddles", "Rainy"],
      ],
    },
    check: {
      prompt: "What do people who live in a very hot place often do differently in the middle of the day?",
      choices: ["Build snow friends", "Wear thick coats and mittens", "Rest in the shade and wear light clothes"],
      correct: 2,
    },
    reteach:
      "Let's dress a paper friend. Hold up the sunny card. Feel the pretend hot sun on your face. What do we put on the friend? Sunhat, sandals. What can the friend do? Run through the sprinkler. Now hold up the rainy card. Pretend drops are falling on your head. Raincoat, boots. Jump in puddles. Now the snowy card. Brr, shiver. Thick coat, mittens. Build a snow friend. Feel the weather, then pick the clothes, then pick the fun. Now you dress the friend for the snowy card.",
    transfer: {
      setting: "on a trip to a very cold place",
      prompt: "A family goes to live in a place where it is very cold all year. Which card shows one thing they will do differently there?",
      choices: ["Wear sandals to the store every day", "Wear thick coats and warm boots even to go to the store", "Swim outside in the lake every morning"],
      correct: 1,
    },
    show: {
      prompt: "Here are the three weather cards and a stack of clothing and activity cards. Match them, then tell me one thing people in a very hot place do. Which answer is right?",
      choices: ["Thick coat with sunny, raincoat with snowy; hot-place people wear mittens", "Sunhat with sunny, raincoat with rainy, thick coat with snowy; hot-place people rest in the shade at midday", "Everything goes with rainy; hot-place people build snow friends"],
      correct: 1,
      rubric: {
        what: "matched clothing and activity pictures to sunny, rainy and snowy weather cards and told one thing people in a very hot or very cold place do differently",
        notYet: "Matches clothing to weather cards at random, or says people everywhere do the same things.",
        partly: "Matches the clothing and activity cards and names a hot-place or cold-place difference after the adult acts out shivering or sweating.",
        yes: "Matches the cards and names a difference for a very hot or very cold place without the adult acting it out.",
      },
    },
  },
  "c3.k2.d2.geo.5": {
    materials: "before-and-after picture cards of the meadow, the people-made mat and the weather-made mat",
    teach:
      "People change places. Look at this before card: a meadow with tall grass and a stream. Now look at the after card: people built a road across the meadow, planted a row of apple trees, and put up a fence. People added the road, the trees and the fence. People also took away some of the tall grass to make room. Weather changes places too, but in a different way: a flood washes away a sandbank, wind knocks down a tree, snow covers a field. When I look at before and after, I point to what people added or took away, and I ask whether people or weather made the change.",
    guided: {
      prompt: "Look at the meadow before and after. Which thing did people add?",
      choices: ["The stream", "The row of apple trees", "The clouds"],
      correct: 1,
      hint: "Which thing was not in the before picture and had to be planted or built?",
    },
    practice: {
      prompt: "Here is a card: a big tree lying on the ground after a windy night. Which mat does this card go on?",
      choices: ["Changes made by weather", "Changes made by people", "Neither mat"],
      correct: 0,
    },
    sort: {
      prompt: "Match each change to the mat where it belongs.",
      pairs: [
        ["A new bridge over the stream", "Made by people"],
        ["Snow covering the whole field", "Made by weather"],
        ["A vegetable garden with rows of beans", "Made by people"],
        ["A sandbank washed away by a flood", "Made by weather"],
      ],
    },
    check: {
      prompt: "In the before card there was a thick patch of bushes by the stream. In the after card the bushes are gone and there is a picnic table. What did people take away, and what did they add?",
      choices: ["They took away the stream and added bushes", "They took away the picnic table and added the stream", "They took away the bushes and added a picnic table"],
      correct: 2,
    },
    reteach:
      "Let's compare with two fingers. Left finger on the before card, right finger on the after card. Find the stream. Before: there. After: there. Nobody changed it. Find the road. Before: no road. After: a road! People built it. Say added. Find the tall grass where the road is now. Before: grass. After: gone. Say taken away. Now the mats. Did a person build the road? Yes, people mat. Did a person knock down that tree? No, the wind did, weather mat. Now you find the fence and tell me added or taken away.",
    transfer: {
      setting: "at the beach",
      prompt: "At the beach, the before card shows sand dunes and a flat shore. The after card shows a wooden boardwalk, a lifeguard tower, and a dune washed smaller by a big storm. Which change did people make?",
      choices: ["The dune washed smaller by the storm", "The wooden boardwalk and the lifeguard tower", "The waves on the shore"],
      correct: 1,
    },
    show: {
      prompt: "Here is a before-and-after pair of a hillside: before, grass and rocks; after, a winding road, a parking lot, and a landslide where heavy rain washed soil down. Which things did people add, and which change did weather make?",
      choices: ["People added the road and parking lot; weather made the landslide", "People made the landslide; weather added the road", "People added the rocks; weather made the parking lot"],
      correct: 0,
      rubric: {
        what: "pointed to what people added or took away in before-and-after pictures and sorted changes made by people from changes made by weather",
        notYet: "Points to things that are in both pictures as changes, or places weather cards on the people mat.",
        partly: "Points to what people added and sorts the cards after the adult asks whether a person could have done it.",
        yes: "Points to what was added and taken away and sorts people and weather changes without the adult asking who could have done it.",
      },
    },
  },
};
