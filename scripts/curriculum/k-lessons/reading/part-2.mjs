/**
 * K lesson sources — reading, part 2 (k12w1-reading-k-8 / ccss-ela-k, Sage).
 * Covers RF.3d, RF.4, RI.1–RI.10 and RL.1–RL.10 (except RL.8, which has no K skill).
 * Authored per skill against the catalogue evidence statements; see ../README.md.
 */
export const lessons = {
  "ccss.ela.k.rf.3d": {
    materials: "word cards hat, hot, pin, pan, big, bug and a matching picture card for each word",
    teach:
      "Some words look almost the same, and one letter tells them apart. Look at these two word cards: h-a-t and h-o-t. The first letter is h on both. The last letter is t on both. The middle letter is different: this card has a, and this card has o. I put my finger on the letter that changed and say its sound: a says /a/, like in apple, and o says /o/, like in octopus. So this card says hat, the thing you wear on your head, and this card says hot, like soup that is steaming. When I check the letter that changes, I know which word is which.",
    guided: {
      prompt: "Here are the two cards p-i-n and p-a-n, side by side. Which letter is the one that is different on the two cards?",
      choices: ["The first letter, p", "The middle letter, i or a", "The last letter, n"],
      correct: 1,
      hint: "Touch the first letter on both cards. Same? Touch the last letter on both. Same? Now touch the middle.",
    },
    practice: {
      prompt: "Listen: the word is bug. Here are the cards b-i-g and b-u-g with a picture of a big elephant and a picture of a little bug. Which card says bug?",
      choices: ["The card with i in the middle, next to the elephant", "The card with u in the middle, next to the bug", "Both cards say bug"],
      correct: 1,
    },
    sort: {
      prompt: "Match each word card to the picture it names. Check the letter in the middle before you choose.",
      pairs: [
        ["h-a-t card", "A hat on a head"],
        ["h-o-t card", "Soup with steam rising"],
        ["p-i-n card", "A shiny pin"],
        ["p-a-n card", "A frying pan"],
      ],
    },
    check: {
      prompt: "The cards c-a-t and c-o-t are on the table. I say the word cot, a little bed for a baby. Which letter sound tells you which card is cot?",
      choices: ["/k/ at the beginning", "/t/ at the end", "/o/ in the middle"],
      correct: 2,
    },
    reteach:
      "Let's slide a paper strip over the cards so we only see one letter at a time. Cover everything but the first letter on hat and hot. Both show h. Say /h/. Slide the strip to the last letter on both cards. Both show t. Say /t/. Now slide to the middle. One card shows a, one shows o. That is the letter that changed. Put a bead on top of it. Say /a/ for the a card: h-/a/-t, hat. Say /o/ for the o card: h-/o/-t, hot. Now you put the bead on the letter that changes on pin and pan.",
    transfer: {
      setting: "in the dress-up corner",
      prompt: "In the dress-up corner there are two cards on a hook: c-a-p and c-u-p, next to a baseball cap and a tea cup. I say cup, the thing you drink from. Which card do you hang by the cup?",
      choices: ["The c-u-p card, because u says /u/ like in up", "The c-a-p card, because it starts with c", "Either card, they are the same word"],
      correct: 0,
    },
    show: {
      prompt: "Here are two cards, p-e-t and p-o-t, with a picture of a pet dog and a picture of a cooking pot. Point to the letter that is different, say its sound, and then listen: which card says pot?",
      choices: ["The card with o in the middle, by the cooking pot", "The card with e in the middle, by the pet dog", "The card that has the longest letters"],
      correct: 0,
      rubric: {
        what: "found the one letter that differs in a near pair, gave its sound, and matched each printed word to the word said aloud",
        notYet: "Points to the first letter or picks a card at random without checking the letter that changes.",
        partly: "Finds the letter that differs but gives its sound or chooses the card only after the adult covers the other letters.",
        yes: "Points to the middle letter, says /o/ and /e/, and taps the pot card without any letters being covered.",
      },
    },
  },
  "ccss.ela.k.rf.4": {
    materials: "the emergent reader I See a Bug, a question card with a question mark, and four picture cards from the book",
    teach:
      "Readers open a book for a reason. Before I start this little book, I See a Bug, I look at the cover and think about what I want to find out. The cover shows a child with a magnifying glass. I want to find out what color the bug is, so I hold up my question card and say, I wonder what color the bug is. Then I read at my own pace: I see a leaf. I see a flower. I see a red bug. When I finish, I go back to my question. The bug was red! I found out what I wanted to know, and I can show the red bug picture to tell what happened.",
    guided: {
      prompt: "We are about to open I See a Bug. The cover shows a child looking in the grass with a magnifying glass. Which is something this book could help us find out?",
      choices: ["What time lunch is today", "Where the bug is hiding", "How to tie a shoe"],
      correct: 1,
      hint: "Look at what the child on the cover is doing. What might the child be looking for?",
    },
    practice: {
      prompt: "Listen as I read: I see a leaf. I see a flower. I see a rock. I see a red bug on the rock! Which picture shows where the bug was?",
      choices: ["The bug on the flower", "The bug on the rock", "The bug on the leaf"],
      correct: 1,
    },
    sort: {
      prompt: "Match each thing we wondered before reading to the page in the book that answered it.",
      pairs: [
        ["I wonder what color the bug is", "The page with the red bug"],
        ["I wonder what the child uses to look", "The page with the magnifying glass"],
        ["I wonder where the child is looking", "The page with the grass and the rock"],
      ],
    },
    check: {
      prompt: "Before we read My Garden, you said you wanted to find out what grows in it. I read: I plant a seed. I water it. I wait. A tall sunflower grows! Did we find out, and what grew?",
      choices: ["Yes, a tall sunflower grew", "Yes, a red apple grew", "No, the book did not say"],
      correct: 0,
    },
    reteach:
      "Let's do one page at a time with our question card next to us. Hold the card and say what you want to know: I wonder what the child sees last. Open to page one. Look at the picture, listen to the words: I see a leaf. Was that the last thing? No, so we turn the page. Keep going, one page, one look, one listen. At the last page the words say, I see a red bug. Touch the bug. That answers our wonder. Now you hold the card, say one thing you wonder about My Garden, and we will find it together.",
    transfer: {
      setting: "at the library table",
      prompt: "At the library table you pick up a new little book called Who Lives Here? and the cover shows a nest in a tree. Which wonder fits this book, so we can look for the answer while we read?",
      choices: ["What does a fire truck do", "Who lives in the nest", "How many crayons are in the box"],
      correct: 1,
    },
    show: {
      prompt: "Hold up your question card and tell me one thing you want to find out from I See a Bug. Then listen while we read the whole book. At the end, which picture answers your wonder about the bug?",
      choices: ["The picture of the child's shoe", "The picture of the red bug on the rock", "The picture of the empty flower pot"],
      correct: 1,
      rubric: {
        what: "set a purpose before reading an emergent book, took part in reading it, and answered the purpose afterward by telling or picture choice",
        notYet: "Listens to the book but does not say what they want to find out and cannot show what happened at the end.",
        partly: "Shows what happened after reading, but only states a wonder when the adult offers two to choose from.",
        yes: "Says or signs a wonder before the book opens, follows the pages, and picks the picture that answers it on their own.",
      },
    },
  },
  "ccss.ela.k.ri.1": {
    materials: "the photo book Frogs, a question-mark card and three photo cards (pond, tadpole, lily pad)",
    teach:
      "A true book is full of facts, and good readers ask about them. This book, Frogs, has real photographs. I read a page: Frogs lay their eggs in a pond. Now I hold up my question-mark card and ask about that fact: Where do frogs lay their eggs? A question starts with words like who, what or where. Then I find the answer in the book. I point to the photo of the pond with the shiny eggs and say, in a pond. Asking a question and then finding the answer on the page is how we learn from a true book.",
    guided: {
      prompt: "I just read: A frog catches flies with its long sticky tongue. Which of these is a question we could ask about that fact?",
      choices: ["What does a frog catch with its tongue?", "I have a green shirt.", "My tongue is pink."],
      correct: 0,
      hint: "A question is something you want to know. Which one starts with the word what?",
    },
    practice: {
      prompt: "Listen to this page: A tadpole has a tail and swims in the water. Now the question: Where does a tadpole swim? Tap the photo that answers it.",
      choices: ["The photo of dry sand", "The photo of a tree branch", "The photo of water with a tadpole"],
      correct: 2,
    },
    sort: {
      prompt: "Match each question about the frog book to the photo that answers it.",
      pairs: [
        ["Where do frogs lay eggs?", "The pond photo"],
        ["What does a baby frog look like?", "The tadpole photo"],
        ["Where does a frog sit to rest?", "The lily pad photo"],
      ],
    },
    check: {
      prompt: "I read: A frog has strong back legs that help it jump far. Which question is about that fact, and what is the answer in the book?",
      choices: ["What helps a frog jump far? Its strong back legs.", "What color is the sky? Blue.", "Who is reading the book? We are."],
      correct: 0,
    },
    reteach:
      "Let's practice with just one page and three question starters on cards: who, what, where. I read: A frog sits on a lily pad in the sun. Pick up the where card. Where does the frog sit? Touch the lily pad in the photo. Pick up the what card. What is the frog sitting on? Touch the lily pad again. Each question has its answer right here in the picture and the words. Now you pick up one card, who, what or where, and ask me a question about the frog on this page.",
    transfer: {
      setting: "in the garden",
      prompt: "In the garden we open a true book about worms and read: Worms live in the dark soil under the ground. Which question could you ask about that fact, and where would you point to answer it?",
      choices: ["What is for snack? The lunchbox.", "Where do worms live? The soil in the photo.", "Who has a red hat? The teacher."],
      correct: 1,
    },
    show: {
      prompt: "I will read one page of Frogs: Big eyes on top of a frog's head help it spot bugs. Hold up the question-mark card and ask me one question about it. Then listen: What does a frog use to spot bugs? Tap your answer.",
      choices: ["Its big eyes", "Its green skin", "Its long legs"],
      correct: 0,
      rubric: {
        what: "asked a question about a fact in an information book and answered a who, what or where question about a key detail",
        notYet: "Repeats the sentence or talks about something else when asked to ask a question, and taps a photo without linking it to the question.",
        partly: "Answers the what question by pointing, but asks a question only after the adult gives the first word, such as what or where.",
        yes: "Asks a who, what or where question about the frog fact and taps the big eyes without any starter word from the adult.",
      },
    },
  },
  "ccss.ela.k.ri.10": {
    materials: "the big book Busy Bees, a pointer stick and three picture cards (hive, flower, honey jar)",
    teach:
      "When our group reads a true book together, everyone has a part. This big book is Busy Bees. Every page ends with the same words: Buzz, buzz, busy bee! When I stop and point to those words, the whole group says them with me. I use the pointer to touch the photo I am talking about, and a friend helps turn the big page. At the end we show what we learned. The book said bees make honey, so I hold up the honey jar card. Joining in and showing one thing we learned is how we read to learn together.",
    guided: {
      prompt: "I read the first page: Bees live together in a hive. Buzz, buzz... Now I stop and point to the last words. What does the group say to finish the line?",
      choices: ["Busy bee!", "Good night!", "The end!"],
      correct: 0,
      hint: "Listen to the start of the line again: Buzz, buzz... What words come every time?",
    },
    practice: {
      prompt: "We just read these pages together: Bees visit flowers. Bees carry yellow dust on their legs. Bees make honey in the hive. Which picture shows one thing our group learned?",
      choices: ["A bee on a flower", "A dog in a car", "A boy on a bike"],
      correct: 0,
    },
    sort: {
      prompt: "Match each fact our group read in Busy Bees to the picture card that shows it.",
      pairs: [
        ["Bees live together in a hive", "The hive card"],
        ["Bees visit flowers for sweet juice", "The flower card"],
        ["Bees make honey", "The honey jar card"],
      ],
    },
    check: {
      prompt: "During the bee book, when I hold the pointer to the photo and ask the group to touch where the bees live, what is a way to take part?",
      choices: ["Look out the window", "Point to the hive in the photo", "Walk to the cubbies"],
      correct: 1,
    },
    reteach:
      "Let's read one page of Busy Bees just the two of us, and you have one job: the buzz words. I will say the fact slowly: Bees carry yellow dust on their legs. Then I will tap the pointer two times, and that is your signal. Tap, tap, now you: Buzz, buzz, busy bee! Great. Now the second job: I ask what the bees carry, and you touch the yellow dust on the bee's legs in the photo. Fact, buzz words, touch the photo. Now you try the next page with me, and we will do the buzz words together.",
    transfer: {
      setting: "at circle time",
      prompt: "At circle time the group reads a new true book, Big Trucks, and every page ends with Honk, honk, here it comes! After we read that a dump truck carries dirt, which card shows one thing we learned?",
      choices: ["A bee on a flower", "A dump truck full of dirt", "A cat on a chair"],
      correct: 1,
    },
    show: {
      prompt: "We read Busy Bees as a group. Join the buzz words when I point, touch the photo when I ask, and at the end pick the card that shows one thing we learned about where bees live.",
      choices: ["The honey jar card", "The hive card", "The flower card"],
      correct: 1,
      rubric: {
        what: "took part in group reading of an information text and showed one thing the group learned",
        notYet: "Sits through the reading without joining the refrain, pointing or signing, and picks a card unrelated to the book.",
        partly: "Joins the refrain or points when the adult cues them by name, and picks the hive card with a reminder of the question.",
        yes: "Joins the refrain and points to the photo at the group signal, and picks the hive card to show what was learned.",
      },
    },
  },
  "ccss.ela.k.ri.2": {
    materials: "the photo book Penguins, a topic card with a star on it and four detail picture cards",
    teach:
      "A true book is mostly about one thing, and it tells us big facts about it. I just read Penguins. Every page had a penguin on it: penguins on the ice, penguins swimming, penguins with their chicks. So the topic, the thing the book is mostly about, is penguins. I put my star topic card on the cover. Then I remember two big facts: penguins swim in cold water, and penguins eat fish. I hold up the swimming card and the fish card. Topic first, then two facts. That is how I show what a true book is teaching.",
    guided: {
      prompt: "We read the whole book and saw penguins sliding, swimming and feeding chicks on every page. What is this book mostly about?",
      choices: ["Ice cream", "Penguins", "Fire trucks"],
      correct: 1,
      hint: "Flip back through the pages. What animal is in every single photo?",
    },
    practice: {
      prompt: "Here are the detail cards from the penguin book. Which two cards show facts the book told us about penguins?",
      choices: ["A penguin swimming and a penguin eating a fish", "A bus and a bicycle", "A penguin swimming and a red apple"],
      correct: 0,
    },
    sort: {
      prompt: "We read two true books today, Penguins and Apples. Match each fact to the book it came from.",
      pairs: [
        ["Eats fish from the sea", "The penguin book"],
        ["Grows on a tree", "The apple book"],
        ["Waddles across the ice", "The penguin book"],
        ["Can be red, green or yellow", "The apple book"],
      ],
    },
    check: {
      prompt: "Listen to this short true book: Rain falls from clouds. Rain fills puddles. Rain helps plants grow. What is this book mostly about, and what is one fact it taught?",
      choices: ["Clouds; clouds are white", "Rain; rain helps plants grow", "Plants; plants have leaves"],
      correct: 1,
    },
    reteach:
      "Let's find the topic by counting with our fingers. Open Penguins to page one. Is there a penguin? Put up one finger. Page two, penguin? Two fingers. Page three, penguin? Three fingers. Penguins are on every page, so the book is mostly about penguins. Put the star card on the cover. Now two facts, one at a time. I read page two again: Penguins swim in cold water. Hold the swimming card. I read page four: Penguins eat fish. Hold the fish card. Now you say the topic and hold up both cards.",
    transfer: {
      setting: "at the vet clinic",
      prompt: "At the vet clinic there is a true book called Taking Care of Your Dog. Every page shows a dog: brushing, feeding, walking. What is the book mostly about, and which two cards show its facts?",
      choices: ["Cats; the fish card and the ball card", "Dogs; the brushing card and the walking card", "Doctors; the stethoscope card and the chair card"],
      correct: 1,
    },
    show: {
      prompt: "We just finished reading Penguins. Put the star card on what the book is mostly about, then pick up two cards that show facts from the book. Which answer shows what you did?",
      choices: ["Star on the penguin cover; swimming card and fish card", "Star on the apple book; tree card and red card", "Star on the penguin cover; bus card and bicycle card"],
      correct: 0,
      rubric: {
        what: "named or selected the main topic of an information book and repeated two key details",
        notYet: "Names something on one page as the topic and holds up cards that are not from the book.",
        partly: "Names penguins as the topic and gives one fact, finding the second only after the adult rereads a page.",
        yes: "Places the star on the penguin book and holds up two fact cards from the book without rereading.",
      },
    },
  },
  "ccss.ela.k.ri.3": {
    materials: "the true book From Seed to Sunflower and eight picture cards that make four connected pairs",
    teach:
      "True books often tell about two things that go together. In From Seed to Sunflower, the first page shows a small striped seed. The last page shows a tall yellow sunflower. How do they connect? The seed grows into the sunflower. I put the seed card and the sunflower card side by side and draw a line between them with my finger: seed, then sunflower. The book also shows an egg and a chick. The egg hatches into the chick, so those two go together too. When I find two things that connect, I can say how: this one turns into that one.",
    guided: {
      prompt: "The book says: A tiny seed is planted in the soil. Weeks later, a sunflower stands tall. Which card goes with the seed card, and why?",
      choices: ["The sunflower card, because the seed grows into it", "The bicycle card, because it is yellow too", "The spoon card, because you dig with it"],
      correct: 0,
      hint: "Ask yourself: what does the seed turn into after it grows?",
    },
    practice: {
      prompt: "On another page the book shows a speckled egg in a nest and, next to it, a fluffy yellow chick. What links the egg and the chick?",
      choices: ["They are both round", "The chick hatches out of the egg", "They are both in the water"],
      correct: 1,
    },
    sort: {
      prompt: "Match each first picture to the second picture it grows or changes into.",
      pairs: [
        ["Striped seed", "Tall sunflower"],
        ["Speckled egg", "Fluffy chick"],
        ["Green caterpillar", "Orange butterfly"],
        ["Tadpole with a tail", "Hopping frog"],
      ],
    },
    check: {
      prompt: "The weather page shows a dark gray cloud and, below it, rain falling on a puddle. Which picture pair belongs together, and how do they connect?",
      choices: ["The cloud and the rain, because rain falls from the cloud", "The cloud and a shoe, because both are gray", "The puddle and a pillow, because both are soft"],
      correct: 0,
    },
    reteach:
      "Let's act it out with our hands before we use the cards. Make a tiny fist. That is the seed. Now slowly open your fingers and stretch your arm up, up, up. That is the sunflower growing. Your fist became the flower, so the seed and the sunflower connect. Now curl up into an egg shape. Pop out your head. You hatched, like the chick. Egg and chick connect. Each time, the first thing becomes the second thing. Now pick up the caterpillar card and find the card it turns into.",
    transfer: {
      setting: "in the kitchen",
      prompt: "In the kitchen we read a true book about bread. One page shows golden wheat in a field, and the next shows a loaf of bread. Which pair goes together, and what is the connection?",
      choices: ["The wheat and the loaf, because wheat is made into bread", "The loaf and a hat, because both are brown", "The wheat and a swing, because both are outside"],
      correct: 0,
    },
    show: {
      prompt: "Here are six picture cards: a seed, a sunflower, an egg, a chick, a cloud and a bus. Pick two cards that belong together in our true book and tell how they connect. Which pair did you pick?",
      choices: ["The cloud and the bus", "The egg and the chick, the chick hatches from the egg", "The sunflower and the bus"],
      correct: 1,
      rubric: {
        what: "picked a pair of things from an information book that belong together and told or showed the connection between them",
        notYet: "Pairs cards by color or shape, or names two cards without saying how they go together.",
        partly: "Pairs the egg and chick correctly but tells the connection only after the adult asks what comes out of the egg.",
        yes: "Picks the egg and chick and says or acts out that the chick hatches from the egg, with no question from the adult.",
      },
    },
  },
  "ccss.ela.k.ri.4": {
    materials: "the photo book Elephants, a red stop card and four meaning picture cards (trunk, herd, tusk, calf)",
    teach:
      "True books have new words in them, and it is smart to stop when you hear one. I am reading Elephants. I read: The elephant drinks with its trunk. Trunk is a new word for me, so I hold up my red stop card and ask, What is a trunk? Now I look for help. In the photo, the elephant has a long nose reaching into the water. The word says it drinks with the trunk, and the photo shows the long nose doing the drinking. So the trunk is the elephant's long nose. I match the word trunk to the long-nose card. Stop, ask, look at the photo, match the word to its meaning.",
    guided: {
      prompt: "I read: Elephants walk together in a herd. Herd is a new word. What should we do first to find out what it means?",
      choices: ["Hold up the stop card and ask what herd means", "Close the book and play outside", "Skip the page and never find out"],
      correct: 0,
      hint: "Which choice uses our red card to say, wait, I want to know this word?",
    },
    practice: {
      prompt: "Now we look at the photo on the herd page. It shows many elephants walking close together across the grass. Which card shows what herd means?",
      choices: ["One elephant alone by a tree", "Many elephants walking together", "An elephant's long white tooth"],
      correct: 1,
    },
    sort: {
      prompt: "Match each new word from the elephant book to the picture that shows what it means.",
      pairs: [
        ["Trunk", "The elephant's long nose"],
        ["Tusk", "A long white tooth"],
        ["Herd", "Many elephants together"],
        ["Calf", "A baby elephant"],
      ],
    },
    check: {
      prompt: "I read: The elephant is enormous. Enormous is a new word. The photo shows an elephant towering over a jeep. Which action shows what enormous means?",
      choices: ["Pinch your fingers close together", "Stretch your arms out as wide as you can", "Cover your eyes with your hands"],
      correct: 1,
    },
    reteach:
      "Let's use just one word and three helpers. The word is trunk. Helper one, the stop card: hold it up and say, I do not know trunk. Helper two, the photo: look at the elephant. The words say it drinks with its trunk, so look for the part touching the water. There, the long nose. Helper three, the meaning card: pick the card with the long nose and put it right on top of the word trunk. Stop card, photo, meaning card. Now you try it with the word tusk on the next page.",
    transfer: {
      setting: "at the aquarium",
      prompt: "At the aquarium we read a sign: The shark uses its fin to steer. Fin is a new word. The picture shows a shark with a pointed part on its back and on its sides. What do you do, and what does fin mean?",
      choices: ["Hold up the stop card; a fin is the pointed part that sticks out from the shark", "Walk to the next tank without asking", "Hold up the stop card; a fin is the shark's tooth"],
      correct: 0,
    },
    show: {
      prompt: "I will read a page of Elephants: The calf stays close to its mother. When you hear a word you do not know, show me your stop card. Then use the photo to pick the card that shows what calf means.",
      choices: ["A bunch of bananas", "A baby elephant next to its mother", "A river with rocks"],
      correct: 1,
      rubric: {
        what: "flagged an unknown word during reading and matched it to a picture, object or action that shows its meaning",
        notYet: "Listens to the whole page without signaling the new word and picks a meaning card not shown in the photo.",
        partly: "Matches calf to the baby elephant card, but raises the stop card only after the adult asks if any word was new.",
        yes: "Raises the stop card at the word calf and, using the photo, picks the baby elephant card without being asked.",
      },
    },
  },
  "ccss.ela.k.ri.5": {
    materials: "the hardcover true book Trucks at Work and three sticky tabs (front, back, title page)",
    teach:
      "Every book has parts with names. Here is Trucks at Work. When the book is closed, the side I see first, with the big picture of a dump truck and the book's name in large letters, is the front cover. I turn the whole book over. This side is the back cover; it has a small picture and a few words about the book. Now I open the front cover and turn one page. This first inside page shows the book's name again, with the names of the people who made it. This is the title page. The book's name lives in two places: the front cover and the title page.",
    guided: {
      prompt: "The book Trucks at Work is closed on the table with the big dump truck picture facing up. Which part of the book are you looking at?",
      choices: ["The back cover", "The front cover", "The title page"],
      correct: 1,
      hint: "It is the part you see first, before you open anything. Which part is that?",
    },
    practice: {
      prompt: "I open the front cover of Trucks at Work and turn one page. This page shows the words Trucks at Work again, with two names under them and no story yet. What is this page called?",
      choices: ["The back cover", "A middle page", "The title page"],
      correct: 2,
    },
    sort: {
      prompt: "Match each description to the part of the book it tells about.",
      pairs: [
        ["The side you see first, with the big picture and the book's name", "Front cover"],
        ["The outside part you see when you flip the whole book over", "Back cover"],
        ["The first inside page with the book's name and the makers' names", "Title page"],
      ],
    },
    check: {
      prompt: "A friend wants to know the name of the book but the front cover is covered by a sticker. Where else inside the book can you show the friend the book's name?",
      choices: ["On the title page, the first inside page", "On the very last page", "Nowhere else; only the front has it"],
      correct: 0,
    },
    reteach:
      "Let's label the parts with the sticky tabs, one at a time. Close the book. Put your hand flat on the side with the big dump truck. That is the front cover. Stick the front tab here. Flip the whole book over like a pancake. Hand flat on this side. Back cover. Stick the back tab here. Flip it back, open the front cover, turn one page. See the book's name again? Title page. Stick the title tab here. Front, back, title. Now close the book and hand me the part with the front tab.",
    transfer: {
      setting: "with a board book at home",
      prompt: "At home you pick up a thick board book called My First Animals. A grown-up asks you to hand them the back cover. Which part do you hand over?",
      choices: ["The side with the big picture you see first", "The side on the outside when you flip the whole book over", "The page with the elephant in the middle"],
      correct: 1,
    },
    show: {
      prompt: "Here is Trucks at Work. Point to the front cover, the back cover and the title page when I name them, and then show me where the book's name is. Which answer tells what you pointed to for the book's name?",
      choices: ["The back cover only", "The front cover and the title page", "A page in the middle with the crane"],
      correct: 1,
      rubric: {
        what: "pointed to the front cover, back cover and title page on request and showed where the book's name can be found",
        notYet: "Points to pages in the middle or the same part for every request, and does not show where the name is.",
        partly: "Finds the front and back covers on their own and finds the title page after the adult opens the cover for them.",
        yes: "Points to all three parts as named and shows the book's name on the front cover and title page with no help.",
      },
    },
  },
  "ccss.ela.k.ri.6": {
    materials: "the photo book Bugs Up Close (words by Maria Lopez, photographs by Ken Ito) and two job cards: pencil and camera",
    teach:
      "Two people worked on this true book, Bugs Up Close. On the cover I read: by Maria Lopez, photographs by Ken Ito. Maria Lopez is the author. She found out the facts and wrote them in words, like A ladybug has six legs. I give her the pencil card. Ken Ito is the photographer; he is the one who made the pictures. He took the close-up photo of the ladybug so we could see those six legs. I give him the camera card. The words come from one person, and the pictures come from the other. Both names are right here on the front cover and again on the title page.",
    guided: {
      prompt: "I point to the names on the cover and read: by Maria Lopez, photographs by Ken Ito. Who took the pictures in this book?",
      choices: ["Maria Lopez", "Ken Ito", "The ladybug"],
      correct: 1,
      hint: "Listen for the word photographs. Whose name comes right after it?",
    },
    practice: {
      prompt: "The page says: An ant can carry a leaf much bigger than itself. Those are facts in words. Which person gave us this fact, and which card do they get?",
      choices: ["Maria Lopez, the pencil card", "Ken Ito, the camera card", "Ken Ito, the pencil card"],
      correct: 0,
    },
    sort: {
      prompt: "Match each part of Bugs Up Close to the person who made it.",
      pairs: [
        ["The words A ladybug has six legs", "Maria Lopez, the author"],
        ["The close-up photo of the ladybug", "Ken Ito, the photographer"],
        ["The fact Ants live underground", "Maria Lopez, the author"],
        ["The picture of the ant carrying a leaf", "Ken Ito, the photographer"],
      ],
    },
    check: {
      prompt: "A new true book says on its cover: by Sam Green, pictures by Lily Park. Which person made the pictures, and which person wrote the facts?",
      choices: ["Sam Green made the pictures; Lily Park wrote the facts", "Lily Park made the pictures; Sam Green wrote the facts", "Sam Green did both jobs"],
      correct: 1,
    },
    reteach:
      "Let's hold the two job cards and listen for the clue words. The pencil card means writes the words. The camera card means makes the pictures. I read the cover slowly: by Maria Lopez. The little word by comes before the writer, so hold up the pencil card for Maria Lopez. Photographs by Ken Ito. The word photographs means pictures, so hold up the camera card for Ken Ito. Now open to the ladybug page. Touch the words. Whose card? Pencil. Touch the photo. Whose card? Camera. Now you hold up the right card when I touch the ant photo.",
    transfer: {
      setting: "in the science corner",
      prompt: "In the science corner there is a weather book. The title page says: written by Omar Haddad, illustrated by Jen Wu. Who drew the picture of the lightning, and who wrote the fact that thunder comes after lightning?",
      choices: ["Jen Wu drew it; Omar Haddad wrote the fact", "Omar Haddad drew it; Jen Wu wrote the fact", "Nobody drew it; the book has no pictures"],
      correct: 0,
    },
    show: {
      prompt: "Point to the two names on the cover of Bugs Up Close while I read them. Then give the pencil card to the person who wrote the facts and the camera card to the person who made the photos. Which answer shows what you did?",
      choices: ["Pencil to Ken Ito, camera to Maria Lopez", "Pencil to Maria Lopez, camera to Ken Ito", "Both cards to Ken Ito"],
      correct: 1,
      rubric: {
        what: "pointed to the author's and photographer's names and told which person wrote the facts and which made the pictures",
        notYet: "Points to the title instead of the names and gives both cards to one person or at random.",
        partly: "Points to the names and places one card correctly, and places the second after the adult repeats the clue word photographs.",
        yes: "Points to both names as read and places the pencil and camera cards with the right people without any clue repeated.",
      },
    },
  },
  "ccss.ela.k.ri.7": {
    materials: "the photo book On the Farm and three fact strips the adult reads (hen, pig, sheep)",
    teach:
      "In a true book, the photo shows the very thing the words tell about. I open On the Farm and read: The hen sits on her eggs to keep them warm. Now I look at the photo. I see a barn, a fence, a water dish and a hen sitting in straw with eggs peeking out under her. The sentence was about the hen and her eggs, so I point to the hen on the eggs, not the fence or the dish. The picture teaches the same fact the words teach. When I hear a sentence, I find the part of the photo that shows it.",
    guided: {
      prompt: "I read: The cow eats grass in the field. The photo shows a red barn, a wooden fence and a brown cow with its head down in the grass. Which part of the photo is this sentence about?",
      choices: ["The red barn", "The brown cow with its head in the grass", "The wooden fence"],
      correct: 1,
      hint: "Listen for the animal in the sentence. Find that animal in the photo and look at what it is doing.",
    },
    practice: {
      prompt: "I read: The pig rolls in the mud to stay cool. In the photo there is a pig in a muddy puddle, a tractor and a tree. Which part of the photo shows the fact I just read?",
      choices: ["The tractor", "The tree", "The pig in the muddy puddle"],
      correct: 2,
    },
    sort: {
      prompt: "Match each photo from On the Farm to the fact it shows.",
      pairs: [
        ["Photo of a hen sitting on straw with eggs", "The hen keeps her eggs warm"],
        ["Photo of a pig in a mud puddle", "Pigs roll in mud to stay cool"],
        ["Photo of a sheep being clipped", "Wool comes from sheep"],
        ["Photo of a goat on a rock", "Goats like to climb"],
      ],
    },
    check: {
      prompt: "I read: The farmer collects the eggs in a basket. The photo shows a farmer holding a basket, a hen, a dog and a truck. Which part of the photo is the sentence about?",
      choices: ["The dog", "The farmer holding the basket of eggs", "The truck"],
      correct: 1,
    },
    reteach:
      "Let's use a paper frame to find just the right part of the photo. Here is the sentence: The hen sits on her eggs. First, who is the sentence about? The hen. Hold the frame and slide it across the photo until a hen is inside the frame. Stop there. Now, what is the hen doing? Sitting on eggs. Can you see eggs under her inside the frame? Yes. That is the part the words are about. The frame helps us look at one thing at a time. Now you slide the frame to find the pig when I read the pig sentence.",
    transfer: {
      setting: "at the zoo sign",
      prompt: "At the zoo, a sign with a photo says: The giraffe uses its long tongue to pull leaves from high branches. The photo shows a giraffe reaching into a tree, a rock and a water trough. Which part of the photo does the sign tell about?",
      choices: ["The giraffe's tongue reaching the leaves", "The rock", "The water trough"],
      correct: 0,
    },
    show: {
      prompt: "I will read one sentence from On the Farm: The sheep is clipped so its wool can be made into yarn. Point to the part of the photo this sentence is about, then match the photo to its fact. Which part did you point to?",
      choices: ["The sheep being clipped", "The barn door", "The bucket by the fence"],
      correct: 0,
      rubric: {
        what: "pointed to the part of a photo that the sentence just read is about and matched the picture to the fact it illustrates",
        notYet: "Points to the biggest or brightest thing in the photo whatever the sentence says.",
        partly: "Points to the sheep after the adult repeats who the sentence is about, and matches the photo to its fact with that help.",
        yes: "Points to the sheep being clipped right after the sentence and matches the photo to its fact without a repeat.",
      },
    },
  },
  "ccss.ela.k.ri.8": {
    materials: "the true book Keep Your Body Healthy and a because card the adult holds up",
    teach:
      "When a true book tells us to do something or that something is true, the writer usually tells us why. I read this page of Keep Your Body Healthy: You should wash your hands before you eat. Then the page says: Germs on your hands can make you sick. The first part is the point, what the writer wants us to know. The second part is the reason, why. I hold up my because card: Wash your hands because germs can make you sick. The photo shows soapy hands at a sink. The reason is right there on the same page, so I can point to it.",
    guided: {
      prompt: "The book says: Wear a helmet when you ride your bike. Then it says: A helmet keeps your head safe if you fall. Which part is the reason the writer gives?",
      choices: ["A helmet keeps your head safe if you fall", "Wear a helmet when you ride your bike", "Bikes have two wheels"],
      correct: 0,
      hint: "Hold the because card. Wear a helmet because... which words finish that?",
    },
    practice: {
      prompt: "A page in a bear book says: Bears sleep all winter. Then it says: There is very little food for them in the cold months. Why do bears sleep all winter, according to the book?",
      choices: ["Because they like the snow", "Because there is very little food in winter", "Because the book is about bears"],
      correct: 1,
    },
    sort: {
      prompt: "Match each point from Keep Your Body Healthy to the reason the writer gives for it.",
      pairs: [
        ["Wear a helmet on your bike", "It keeps your head safe if you fall"],
        ["Brush your teeth every day", "It cleans away food that makes holes in teeth"],
        ["Drink water when you play", "Your body needs water to keep going"],
      ],
    },
    check: {
      prompt: "The book says: Go to bed early on school nights. Where in the book would you point to show how the writer backs that up?",
      choices: ["The page with a sleeping child and the words Sleep helps your brain learn", "The front cover with the book's name", "The page about washing hands"],
      correct: 0,
    },
    reteach:
      "Let's play point and reason with our two hands. Left hand is the point, right hand is the reason. I read: Wash your hands. Tap your left hand. Now the next words: Germs can make you sick. Tap your right hand. Put them together: wash your hands, because, germs can make you sick. The reason always answers the question why. Try it on the helmet page: I read the point, you tap left. I read the reason, you tap right. Now you tell me the reason the book gives for brushing your teeth.",
    transfer: {
      setting: "at the crosswalk poster",
      prompt: "At the crosswalk there is a poster that says: Hold a grown-up's hand when you cross. Under it the poster says: Cars cannot always see small children. Which part is the reason the poster gives?",
      choices: ["Hold a grown-up's hand when you cross", "Cars cannot always see small children", "The poster is yellow"],
      correct: 1,
    },
    show: {
      prompt: "I read this page of Keep Your Body Healthy: Eat fruits and vegetables every day. They give your body what it needs to grow strong. Tell me or tap the reason the writer gives, then point to the page where it says so.",
      choices: ["Fruits taste sweet", "They give your body what it needs to grow strong", "You should eat them at lunch"],
      correct: 1,
      rubric: {
        what: "told or selected the reason the author gives for a point and pointed to where in the book the point is backed up",
        notYet: "Repeats the point itself when asked for the reason and points to the cover or an unrelated page.",
        partly: "Taps the reason after the adult says because and waits, and finds the page with a page number cue.",
        yes: "Taps the reason and points to the page with the sentence and picture on their own, without the because cue.",
      },
    },
  },
  "ccss.ela.k.ri.9": {
    materials: "two true books about dogs (one with photos, one with drawings), a same-and-different mat and six fact cards",
    teach:
      "Sometimes two true books are about the same thing. These two books are both about dogs. The photo book told us dogs need walks every day, dogs bark, and some dogs herd sheep. The drawing book told us dogs need walks every day and dogs wag their tails when they are happy. Here is my mat: the middle part says both books, the left part says only the photo book, the right part says only the drawing book. Dogs need walks was in both books, so that card goes in the middle. Dogs herd sheep was only in the photo book, so it goes on the left. Finding what is the same and what is different helps us learn more.",
    guided: {
      prompt: "We read both dog books. Which fact did we hear in the photo book AND in the drawing book?",
      choices: ["Some dogs herd sheep", "Dogs need walks every day", "Dogs wag their tails when happy"],
      correct: 1,
      hint: "Think back: which fact did I read to you two times, once from each book?",
    },
    practice: {
      prompt: "Which fact was in only one of the two dog books, the one with drawings?",
      choices: ["Dogs need walks every day", "Dogs bark", "Dogs wag their tails when they are happy"],
      correct: 2,
    },
    sort: {
      prompt: "Place each fact card on the same-and-different mat for the two dog books.",
      pairs: [
        ["Dogs need walks every day", "Both books"],
        ["Some dogs herd sheep", "Only the photo book"],
        ["Dogs wag their tails when happy", "Only the drawing book"],
        ["Dogs bark", "Only the photo book"],
      ],
    },
    check: {
      prompt: "Both dog books had a picture on the cover. The photo book showed a dog on a leash, and the drawing book also showed a dog on a leash. Where does the dog-on-a-leash picture card go on the mat?",
      choices: ["Only the photo book", "Only the drawing book", "Both books"],
      correct: 2,
    },
    reteach:
      "Let's check each card against one book at a time. Hold the card that says dogs need walks. Open the photo book. Did it say that? Yes, so put one finger up. Open the drawing book. Did it say that too? Yes, so put a second finger up. Two fingers means both books, so the card goes in the middle of the mat. Now hold the herd sheep card. Photo book, yes, one finger. Drawing book, no. One finger means only one book, so it goes on the photo book side. Now you check the wagging tail card with me.",
    transfer: {
      setting: "at the library",
      prompt: "At the library we read two true books about the moon. Both said the moon goes around Earth. Only the first said people have walked on the moon. Which fact goes in the middle of the mat, and which goes on one side?",
      choices: ["Moon goes around Earth in the middle; people walked on the moon on one side", "People walked on the moon in the middle; moon goes around Earth on one side", "Both facts go on the same side"],
      correct: 0,
    },
    show: {
      prompt: "Here are three fact cards from the two dog books: dogs need walks, dogs herd sheep, dogs wag their tails. Put each one on the mat. Which answer shows where the cards went?",
      choices: ["Walks in the middle; herd sheep on the photo side; wag tails on the drawing side", "All three cards in the middle", "Walks on the photo side; herd sheep in the middle; wag tails in the middle"],
      correct: 0,
      rubric: {
        what: "named or selected a fact both books share and one found in only one of them, sorting details onto a same-and-different mat",
        notYet: "Places all cards in one spot or sorts them by picture color rather than by which book said them.",
        partly: "Puts the shared fact in the middle on their own and sorts the other two after the adult reopens each book.",
        yes: "Places the shared fact in the middle and each single-book fact on its own side without reopening the books.",
      },
    },
  },
  "ccss.ela.k.rl.1": {
    materials: "the picture book Milo's Red Ball, a question-mark card and three story picture cards",
    teach:
      "When we read a story, we can ask questions about it and find the answers. Listen to this part of Milo's Red Ball: Milo the kitten rolled his red ball too hard. It bounced off the step and disappeared under the porch. His sister Pip crawled under with him to look. Now I hold my question-mark card and ask a question: Who lost the ball? I look back at the story. Milo the kitten lost it. Where did the ball go? Under the porch. Questions start with who, what or where, and the story has the answers. I point to the picture of the porch to show my answer.",
    guided: {
      prompt: "I read: Pip crawled under the porch with Milo to look for the ball. Which of these is a question we can ask about this part of the story?",
      choices: ["Who went under the porch with Milo?", "I have a ball at my house.", "Porches are made of wood."],
      correct: 0,
      hint: "A question asks something we can find in the story. Which one starts with who?",
    },
    practice: {
      prompt: "Listen again: Milo rolled his red ball too hard, and it bounced under the porch. Now the question: Who lost the ball? Tap the picture.",
      choices: ["Pip the sister", "Milo the kitten", "The mail carrier"],
      correct: 1,
    },
    sort: {
      prompt: "Match each question about Milo's Red Ball to the answer from the story.",
      pairs: [
        ["Who lost the ball?", "Milo the kitten"],
        ["Where did the ball go?", "Under the porch"],
        ["What did Pip do?", "Crawled under to help look"],
        ["What color was the ball?", "Red"],
      ],
    },
    check: {
      prompt: "The story ends: Pip found the ball behind a flower pot and rolled it back to Milo. Where was the ball hiding?",
      choices: ["In the kitchen sink", "Behind a flower pot", "Up in a tree"],
      correct: 1,
    },
    reteach:
      "Let's use the three story pictures and one question at a time. Picture one shows Milo rolling the ball. I ask: Who is rolling the ball? Touch Milo. Picture two shows the ball under the porch. I ask: Where is the ball? Touch the porch. Picture three shows Pip with the ball by the flower pot. I ask: What did Pip do? Touch Pip holding the ball. Every question has a picture that answers it. Now hold the question-mark card and ask me one question about picture two.",
    transfer: {
      setting: "at bedtime",
      prompt: "At bedtime you hear a new story: Nora the fox hid her acorn in a hollow log so the squirrels would not take it. Which question could you ask, and what is the answer from the story?",
      choices: ["Where did Nora hide the acorn? In a hollow log.", "What time is it? Bedtime.", "Who is reading? Daddy."],
      correct: 0,
    },
    show: {
      prompt: "I will read a page of Milo's Red Ball: Milo and Pip climbed up onto the porch step and shared a bowl of milk. Hold up the question-mark card and ask me one question about it. Then answer mine: Where did Milo and Pip sit?",
      choices: ["On the porch step", "Under the bed", "In the garden shed"],
      correct: 0,
      rubric: {
        what: "asked a question about a story and answered a who, what or where question about a key detail by speaking, signing or pointing",
        notYet: "Tells something about their own day when asked to ask a question and points to any picture for the answer.",
        partly: "Answers where Milo and Pip sat, and asks a question only after the adult supplies the first word, such as who or what.",
        yes: "Asks a who, what or where question about the page and taps the porch step without any starter word from the adult.",
      },
    },
  },
  "ccss.ela.k.rl.10": {
    materials: "the big book The Little Red Hen, a wheat stalk prop and a bread picture card",
    teach:
      "At story time, we all read together and everyone has a job. Today's story is The Little Red Hen. The hen asks the same question many times: Who will help me plant the wheat? And the cat, the dog and the duck always answer the same way: Not I! When I point to the animals, the whole group says Not I! together. A friend turns the big pages. When the hen bakes the bread, we point to the bread. We are reading this story to find out if anyone will help the hen. Joining in and knowing what is happening is how we share a story as a group.",
    guided: {
      prompt: "I read: Who will help me cut the wheat? asked the Little Red Hen. Now I point to the cat, the dog and the duck. What does our group say for them?",
      choices: ["Not I!", "Yes, please!", "Good morning!"],
      correct: 0,
      hint: "Remember what the lazy animals said last time the hen asked for help. Say it with me.",
    },
    practice: {
      prompt: "We are halfway through the book. The hen has planted the wheat and cut the wheat all by herself. Why are we reading this story together today?",
      choices: ["To learn to count to ten", "To find out if anyone will finally help the hen", "To learn the colors of the rainbow"],
      correct: 1,
    },
    sort: {
      prompt: "Match each moment in The Little Red Hen to the part our group plays.",
      pairs: [
        ["The hen asks, Who will help me?", "We say Not I! for the animals"],
        ["The words on the page are finished", "A friend turns the big page"],
        ["The hen pulls the bread from the oven", "We point to the bread picture"],
      ],
    },
    check: {
      prompt: "I stop at the page where the hen takes warm bread out of the oven and the cat, dog and duck come running. What is happening in the story right now?",
      choices: ["The hen is planting the seeds", "The animals want to eat the bread the hen made", "The hen is going to sleep"],
      correct: 1,
    },
    reteach:
      "Let's practice your one part with the wheat prop. When I hold up the wheat stalk, that is your signal that the hen is about to ask for help. Listen: Who will help me plant the wheat? Wheat stalk up, and you say Not I! Let's try the next page. Who will help me cut the wheat? Wheat stalk up. Not I! Now your second job: when I show the bread card, you point to the bread in the big book. Signal, say your part, point to the picture. Now you try the next page with me holding the wheat.",
    transfer: {
      setting: "on the reading rug",
      prompt: "On the reading rug the group reads the poem Twinkle, Twinkle, Little Star. When I pause after Twinkle, twinkle, little..., what do you say to join in, and what is the poem about?",
      choices: ["Star; it is about a star shining at night", "Car; it is about a race", "Bear; it is about a picnic"],
      correct: 0,
    },
    show: {
      prompt: "We read The Little Red Hen as a group. Say Not I! when I point to the animals, turn the page when it is your turn, and then tell me: what is happening when the hen eats the bread all by herself?",
      choices: ["The animals who did not help do not get any bread", "The animals are planting more wheat", "The hen is giving everyone a slice"],
      correct: 0,
      rubric: {
        what: "joined refrains, turned pages or pointed during group story reading and answered a question about what is happening in the book",
        notYet: "Sits without joining the refrain or turning the page, and does not answer about what is happening in the story.",
        partly: "Joins Not I! when the adult says their name first, and tells what is happening after the adult shows the picture again.",
        yes: "Says Not I! at the point cue, turns the page at their turn, and tells that the animals who did not help get no bread.",
      },
    },
  },
  "ccss.ela.k.rl.2": {
    materials: "four picture cards from The Three Little Pigs (straw house, stick house, brick house, wolf huffing) and three finger puppets",
    teach:
      "Retelling means telling a story we know again, in the order it happened, with the important parts. We know The Three Little Pigs. First, the first pig built a house of straw. Next, the second pig built a house of sticks. Then, the third pig built a house of bricks. Last, the wolf huffed and puffed and blew down the straw and sticks, but he could not blow down the bricks. I lay my four picture cards in a row from left to right in that order: straw, sticks, bricks, wolf. When I retell, I keep the three pigs, the three houses and the wolf. Those are the key details.",
    guided: {
      prompt: "Here are the four picture cards from The Three Little Pigs mixed up. Which card goes first in the row?",
      choices: ["The wolf huffing at the brick house", "The first pig building a straw house", "The third pig laying bricks"],
      correct: 1,
      hint: "Think about the very beginning of the story. Which house did the first pig build?",
    },
    practice: {
      prompt: "In our retelling we just said that the wolf blew down the straw house. Which important part comes next in the story?",
      choices: ["The wolf goes to the stick house and blows it down", "The pigs go to the beach", "The wolf builds his own house"],
      correct: 0,
    },
    sort: {
      prompt: "Match each picture card from The Three Little Pigs to its place in the story.",
      pairs: [
        ["Pig building a straw house", "First"],
        ["Pig building a stick house", "Next"],
        ["Pig building a brick house", "Then"],
        ["Wolf unable to blow the brick house down", "Last"],
      ],
    },
    check: {
      prompt: "A friend retells the story like this: A pig built a brick house and the wolf could not blow it down. The end. What important part did the friend leave out?",
      choices: ["The pigs' birthday party", "The straw house and the stick house the wolf blew down", "The pigs going to school"],
      correct: 1,
    },
    reteach:
      "Let's retell with the finger puppets, one pig at a time. Put the first pig on your finger. Say: first, straw house. Put the straw card down. Second pig on your finger. Say: next, stick house. Put the stick card to the right of the straw card. Third pig. Say: then, brick house. Card to the right. Now the wolf puppet. Huff and puff. Straw falls, sticks fall, bricks stay. Put the wolf card last. Touch each card and say first, next, then, last. Now you put the first pig on your finger and start the retelling.",
    transfer: {
      setting: "at home with props",
      prompt: "At home you retell Goldilocks and the Three Bears with three bowls, three chairs and three beds. You have told about the porridge and the chairs. Which important part comes next?",
      choices: ["Goldilocks tries the three beds and falls asleep", "Goldilocks bakes cookies", "The bears go on a boat ride"],
      correct: 0,
    },
    show: {
      prompt: "Put the four picture cards from The Three Little Pigs in the order the story happened, then retell the story to me using the cards. Which order did you make?",
      choices: ["Wolf, bricks, sticks, straw", "Straw, sticks, bricks, wolf", "Straw, wolf, sticks, bricks"],
      correct: 1,
      rubric: {
        what: "retold a familiar story in order, keeping its key details, and placed three or four story pictures in sequence",
        notYet: "Places the cards in any order and names what is in each picture without connecting them as a story.",
        partly: "Orders the cards correctly after the adult asks what came first, and retells with one key detail left out.",
        yes: "Orders straw, sticks, bricks, wolf on their own and retells with all three houses and the wolf included.",
      },
    },
  },
  "ccss.ela.k.rl.3": {
    materials: "the picture book Rosa's Lost Mitten, a who card, a where card and a what-happens card",
    teach:
      "Every story has people or animals in it, a place where it happens, and big things that happen. Listen: Rosa and her dog Biscuit walked to the snowy park. Rosa threw a snowball, and her red mitten flew off with it. Biscuit sniffed and dug in the snow until he found the mitten. Who is in this story? Rosa and Biscuit. Those are the characters, and I point to them with my who card. Where does it happen? At the snowy park, my where card. What big thing happens? Biscuit digs up the lost mitten, my what-happens card. Who, where, what happens.",
    guided: {
      prompt: "In Rosa's Lost Mitten, who are the characters, the ones the story is about?",
      choices: ["A farmer and a cow", "Rosa and her dog Biscuit", "A king and a dragon"],
      correct: 1,
      hint: "Hold the who card. Who was walking to the park at the start of the story?",
    },
    practice: {
      prompt: "Think about where Rosa's story happens. Which picture shows the place?",
      choices: ["A sunny beach with waves", "A snowy park with bare trees", "A busy grocery store"],
      correct: 1,
    },
    sort: {
      prompt: "Match each story part from Rosa's Lost Mitten to the card it belongs with.",
      pairs: [
        ["Rosa", "Who card, a character"],
        ["Biscuit the dog", "Who card, a character"],
        ["The snowy park", "Where card, the place"],
        ["Biscuit digs up the red mitten", "What-happens card, a big event"],
      ],
    },
    check: {
      prompt: "Which of these is a big thing that happens in Rosa's Lost Mitten, not just who or where?",
      choices: ["Rosa's mitten flies off when she throws a snowball", "The park has bare trees", "Rosa has brown hair"],
      correct: 0,
    },
    reteach:
      "Let's look at one picture at a time and hold one card at a time. Open to the first page. Hold the who card. Point to each person or animal you see: Rosa, Biscuit. Those are our characters. Now hold the where card. Look around them in the picture: snow, bare trees, a bench. That is the park. Turn to the page where Biscuit is digging. Hold the what-happens card. Say what he is doing: digging up the mitten. That is a big event. Now you hold the who card and point to the characters on the last page.",
    transfer: {
      setting: "at the beach story mat",
      prompt: "On the beach story mat you hear a new story: Theo and his grandma built a sandcastle by the ocean, and a big wave washed it away. Who is in the story, where does it happen, and what big thing happens?",
      choices: ["Theo and Grandma; at the ocean; a wave washes the castle away", "Rosa and Biscuit; the park; a mitten is lost", "A cat and a mouse; a kitchen; cheese is eaten"],
      correct: 0,
    },
    show: {
      prompt: "After we read Rosa's Lost Mitten, point to the characters when I hold the who card, point to the place when I hold the where card, and tell one big event. Which answer shows all three?",
      choices: ["Rosa and Biscuit; the snowy park; Biscuit finds the mitten", "Rosa; the beach; Rosa swims", "Biscuit; the kitchen; Biscuit eats dinner"],
      correct: 0,
      rubric: {
        what: "named or pointed to the characters, showed where the story happens, and told or selected one major event",
        notYet: "Points to a background object for the characters and tells about something not in the story.",
        partly: "Names Rosa and Biscuit and the snowy park on their own, and tells the big event after the adult turns to the digging page.",
        yes: "Names both characters, points to the snowy park, and tells that Biscuit digs up the mitten without any page turned for them.",
      },
    },
  },
  "ccss.ela.k.rl.4": {
    materials: "the storybook Bear's Grumpy Morning, a wonder card with a big question mark and four act-it-out word cards",
    teach:
      "Stories have words we may not know yet, and it is good to stop and wonder about them. Listen: Bear woke up grumpy. He frowned at the sun and growled at the birds. Grumpy is a new word, so I hold up my wonder card and ask, what does grumpy mean? I look at the picture: Bear has a frown and crossed arms. I listen to the story: he frowned and growled. So grumpy means in a bad mood, cross. I make a grumpy face to show it. When I stop at a new word, look at the picture and think about what is happening, I can figure out what it means.",
    guided: {
      prompt: "I read: Bear tiptoed past the sleeping fox so he would not wake her. In the picture, Bear is up on his toes with his paws out. What does tiptoe mean?",
      choices: ["To walk very quietly on your toes", "To jump up and down loudly", "To lie down and sleep"],
      correct: 0,
      hint: "Look at Bear's feet in the picture. How is he walking so the fox stays asleep?",
    },
    practice: {
      prompt: "I read: Bear's fur was soggy after he fell in the creek. The picture shows water dripping off Bear onto the rocks. Which word card shows soggy?",
      choices: ["Dry and fluffy", "Wet and dripping", "Warm and sleepy"],
      correct: 1,
    },
    sort: {
      prompt: "Match each new word from Bear's Grumpy Morning to the way we act it out.",
      pairs: [
        ["Grumpy", "Frown and cross your arms"],
        ["Tiptoe", "Walk quietly up on your toes"],
        ["Soggy", "Shake like you are wet and dripping"],
        ["Enormous", "Stretch your arms out as wide as they go"],
      ],
    },
    check: {
      prompt: "I read: Bear found an enormous honey tree, so big he had to lean back to see the top. When you hear the new word enormous, what do you do first to find out what it means?",
      choices: ["Hold up the wonder card and ask what enormous means", "Keep listening and never ask", "Put the book away"],
      correct: 0,
    },
    reteach:
      "Let's use one word and our bodies. The word is grumpy. Hold up the wonder card and say, what is grumpy? Now look at Bear in the picture. Make your face like his face: eyebrows down, mouth turned down. Cross your arms like his arms. How does that feel? Cross, in a bad mood. That is grumpy. Now listen to the words again: he frowned and growled. That matches the face. Picture, face, words. Now you hold up the wonder card when I read the word tiptoe, and we will act it out together.",
    transfer: {
      setting: "at the puppet stage",
      prompt: "At the puppet stage the frog puppet says: I am famished! I have not eaten all day! and rubs his tummy. You do not know famished. What do you do, and what does famished mean?",
      choices: ["Hold up the wonder card; famished means very hungry", "Laugh and look away; famished means very sleepy", "Hold up the wonder card; famished means very tall"],
      correct: 0,
    },
    show: {
      prompt: "I will read a page of Bear's Grumpy Morning: Bear gobbled the honey so fast that it dripped down his chin. Show me your wonder card when you hear a word you do not know, then pick the picture that shows what gobbled means.",
      choices: ["Bear sleeping in his cave", "Bear eating quickly with honey on his chin", "Bear walking slowly in the rain"],
      correct: 1,
      rubric: {
        what: "flagged an unfamiliar story word and matched it to a picture or acting-out of its meaning using the picture and story",
        notYet: "Listens to the page without signaling and picks a picture that does not show what Bear is doing.",
        partly: "Picks the eating picture for gobbled, but shows the wonder card only after the adult asks if any word was new.",
        yes: "Holds up the wonder card at gobbled and picks Bear eating quickly, using the picture, without being asked.",
      },
    },
  },
  "ccss.ela.k.rl.5": {
    materials: "a nursery rhyme book, the storybook The Three Bears, a poem basket and a storybook basket",
    teach:
      "Some books tell a made-up story and some books are poems. A storybook tells what happens to someone, from beginning to end: Once upon a time, three bears lived in a house in the woods. A poem is short, and its lines often rhyme at the end: Hickory dickory dock, the mouse ran up the clock. Dock and clock sound the same at the end, so that is a poem. I put the rhyme book in the poem basket and The Three Bears in the storybook basket. My clue for a poem is rhyming lines. My clue for a storybook is a character and things that happen to them.",
    guided: {
      prompt: "Listen: Humpty Dumpty sat on a wall, Humpty Dumpty had a great fall. Which basket does this go in, and what is the clue?",
      choices: ["The poem basket, because wall and fall rhyme", "The storybook basket, because it has a wall", "The poem basket, because it is about an egg"],
      correct: 0,
      hint: "Say the last word of each line: wall, fall. Do they sound alike at the end?",
    },
    practice: {
      prompt: "Listen: Once upon a time, a hungry fox crept into the farmyard looking for a hen. The hen hid in the barn until the farmer came. Which kind of book is this?",
      choices: ["A poem", "A storybook", "A phone book"],
      correct: 1,
    },
    sort: {
      prompt: "Listen to each piece and match it to the basket it belongs in.",
      pairs: [
        ["Twinkle, twinkle, little star, how I wonder what you are", "Poem basket"],
        ["The three bears came home and found their porridge gone", "Storybook basket"],
        ["Jack and Jill went up the hill to fetch a pail of water", "Poem basket"],
        ["Goldilocks ran out the door and never came back", "Storybook basket"],
      ],
    },
    check: {
      prompt: "A friend says the book I just read is a poem. The lines were: Rain, rain, go away, come again another day. What clue tells us the friend is right?",
      choices: ["The lines end with away and day, which rhyme", "The book has a blue cover", "It talks about rain"],
      correct: 0,
    },
    reteach:
      "Let's listen for the rhyme with our ears and our hands. I say two lines and you clap if the last words sound the same. Hickory dickory dock, the mouse ran up the clock. Dock, clock. Clap! Rhyming lines mean poem, so point to the poem basket. Now: Once upon a time, a little girl walked into the bears' house. House. There is no matching sound, and it tells what someone did. No clap, so point to the storybook basket. Rhyme means poem, someone doing things means storybook. Now you listen and clap or not for Humpty Dumpty.",
    transfer: {
      setting: "at the library shelf",
      prompt: "At the library shelf you open a thin book and I read: The cat sat on the mat, the cat wore a hat, the cat saw a bat. Which shelf label does it get, and what is your clue?",
      choices: ["Storybook, because it has a cat", "Poem, because mat, hat and bat rhyme", "Poem, because the book is thin"],
      correct: 1,
    },
    show: {
      prompt: "I will read from two books. One: Baa, baa, black sheep, have you any wool? Yes sir, yes sir, three bags full. Two: The little bear could not find his red boat anywhere, so he asked his mother for help. Put each in its basket and tell me one clue.",
      choices: ["Black sheep is a poem because wool and full rhyme; the bear is a storybook because it tells what happened to the bear", "Both are poems because both have animals", "Black sheep is a storybook because it is about a sheep; the bear is a poem because it is short"],
      correct: 0,
      rubric: {
        what: "sorted familiar books into storybooks and poems and showed one clue, such as rhyming lines, for the choice",
        notYet: "Puts both books in the same basket or sorts by cover color and gives no clue.",
        partly: "Sorts both books correctly and gives the rhyming clue after the adult repeats the last words of two lines.",
        yes: "Sorts both books correctly and names a clue, rhyming words or a character with events, without any repeat from the adult.",
      },
    },
  },
  "ccss.ela.k.rl.6": {
    materials: "the storybook The Sleepy Dragon (written by Ana Reyes, pictures by Tom Ng), a word bubble card and a paintbrush card",
    teach:
      "A storybook is made by two people. On the cover of The Sleepy Dragon I read: written by Ana Reyes, pictures by Tom Ng. Ana Reyes is the author. She thought up the story in her head and chose every word, like the dragon yawned a smoky yawn. I give her the word bubble card. Tom Ng is the illustrator. He painted the purple dragon curled up in the castle. I give him the paintbrush card. The same two names are on the title page inside. The author makes up the words, and the illustrator makes the pictures.",
    guided: {
      prompt: "I point to the cover and read: written by Ana Reyes, pictures by Tom Ng. Who thought up the words of The Sleepy Dragon?",
      choices: ["Tom Ng", "The dragon", "Ana Reyes"],
      correct: 2,
      hint: "Listen for the word written. Whose name comes right after it?",
    },
    practice: {
      prompt: "Look at the picture of the purple dragon snoring on a pile of gold. Who made this picture, and which card do they get?",
      choices: ["Ana Reyes, the word bubble card", "Tom Ng, the paintbrush card", "Ana Reyes, the paintbrush card"],
      correct: 1,
    },
    sort: {
      prompt: "Match each part of The Sleepy Dragon to the person who made it.",
      pairs: [
        ["Thought up the words the dragon yawned a smoky yawn", "Ana Reyes, the author"],
        ["Painted the purple dragon", "Tom Ng, the illustrator"],
        ["Chose the dragon's name, Ember", "Ana Reyes, the author"],
        ["Drew the castle in the background", "Tom Ng, the illustrator"],
      ],
    },
    check: {
      prompt: "We want to find the names of the people who made The Sleepy Dragon. Where in the book can we point to them?",
      choices: ["On the front cover and the title page", "Only on the very last page", "Nowhere; storybooks do not show names"],
      correct: 0,
    },
    reteach:
      "Let's hold one card at a time and listen for the clue word. Hold the word bubble card. I read the cover slowly: written by Ana Reyes. Written means made the words, so the word bubble card is for Ana Reyes. Put it next to her name. Now hold the paintbrush card. I read: pictures by Tom Ng. Pictures means painted and drew, so the paintbrush card is for Tom Ng. Put it next to his name. Open to the dragon page. Touch the words, say Ana. Touch the dragon painting, say Tom. Now you put the right card by each name on the title page.",
    transfer: {
      setting: "with your own book",
      prompt: "You made your own little book about a rocket. You told the words to your teacher, who wrote them down, and you drew the pictures. Who is the author, and who is the illustrator of your rocket book?",
      choices: ["You are both the author and the illustrator", "The teacher is the illustrator and you are the author", "The teacher is both the author and the illustrator"],
      correct: 0,
    },
    show: {
      prompt: "Point to the two names on the cover of The Sleepy Dragon while I read them. Then put the word bubble card by the person who made up the words and the paintbrush card by the person who made the pictures. Which answer shows what you did?",
      choices: ["Word bubble by Tom Ng, paintbrush by Ana Reyes", "Both cards by Ana Reyes", "Word bubble by Ana Reyes, paintbrush by Tom Ng"],
      correct: 2,
      rubric: {
        what: "pointed to the author's and illustrator's names and told which person thought up the words and which made the pictures",
        notYet: "Points to the dragon picture instead of the names and places the cards without linking them to a person.",
        partly: "Points to both names and places one card correctly, placing the other after the adult repeats the clue word pictures.",
        yes: "Points to both names and places the word bubble by Ana Reyes and the paintbrush by Tom Ng with no clue repeated.",
      },
    },
  },
  "ccss.ela.k.rl.7": {
    materials: "the storybook Benny's Picnic and three illustration cards copied from its pages",
    teach:
      "The pictures in a storybook show what the words are saying. Listen to Benny's Picnic: Benny the bunny packed carrots into his basket. On the way to the meadow, rain began to fall, so Benny hid under a big leaf. When the sun came out, he ate his picnic in the grass. Now I look at this picture: a bunny crouched under a wide green leaf with raindrops falling. Which part of the story is it? The middle, when the rain came. I point to the raindrops and the leaf, because those details match the words I just read. The picture and the words tell the same moment.",
    guided: {
      prompt: "Here is a picture of Benny putting carrots into a basket at his kitchen table. Which part of Benny's Picnic does this picture go with?",
      choices: ["The beginning, when Benny gets ready", "The middle, when it rains", "The end, when Benny eats in the sun"],
      correct: 0,
      hint: "What is Benny doing in the picture? When in the story does he pack the basket?",
    },
    practice: {
      prompt: "I just read: Rain began to fall, so Benny hid under a big leaf. Look at this picture of Benny under the leaf. Which details in the picture match what I read?",
      choices: ["The sun and a sandcastle", "The raindrops and the big leaf over Benny", "A birthday cake and balloons"],
      correct: 1,
    },
    sort: {
      prompt: "Match each picture from Benny's Picnic to the moment of the story it shows.",
      pairs: [
        ["Bunny filling a basket with carrots", "Beginning, getting ready"],
        ["Bunny crouched under a big leaf in the rain", "Middle, when the rain comes"],
        ["Bunny munching carrots in the sunny grass", "End, the picnic"],
      ],
    },
    check: {
      prompt: "Here is a picture of Benny sitting in the sunny meadow with carrot tops around him and an empty basket. What is happening in this picture, and which part of the story is it?",
      choices: ["Benny is packing; the beginning", "Benny is eating his picnic; the end", "Benny is hiding from rain; the middle"],
      correct: 1,
    },
    reteach:
      "Let's read one page and look at one picture together, slowly. I read: Benny packed carrots into his basket. Now look at the picture on the same page. Find Benny. Find the basket. Find the carrots. Touch each one as I say it: Benny, basket, carrots. The picture shows exactly what the words said. Now I will hide the words and show you only the picture. Benny, basket, carrots. What part of the story is this? Getting ready, at the beginning. Now you try: I read the rain page and you touch the things in the picture that match.",
    transfer: {
      setting: "with a wordless book",
      prompt: "You look at a book with no words. One picture shows a girl holding an umbrella that has turned inside out while leaves fly past. What is happening in this picture?",
      choices: ["The girl is swimming in a pool", "The wind is blowing hard and flipping her umbrella", "The girl is sleeping in bed"],
      correct: 1,
    },
    show: {
      prompt: "I will read the whole of Benny's Picnic, then hold up one of the three pictures. Tell me which part of the story it belongs to and point to two details in it that match the words. Here is Benny under the big leaf. Which part is it?",
      choices: ["The beginning, when Benny packs", "The end, when Benny eats", "The middle, when Benny hides from the rain"],
      correct: 2,
      rubric: {
        what: "picked which moment of the story a shown illustration belongs to and pointed to details that match what was read aloud",
        notYet: "Names objects in the picture but does not connect it to a part of the story or to the words read.",
        partly: "Picks the middle after the adult rereads the rain sentence, and points to one matching detail.",
        yes: "Picks the middle on their own and points to the raindrops and the leaf as details that match the words.",
      },
    },
  },
  "ccss.ela.k.rl.9": {
    materials: "picture cards from Goldilocks and the Three Bears and Little Red Riding Hood, plus a same-and-different mat with a both lane",
    teach:
      "When we know two stories, we can look at what the characters do that is the same and what is different. Goldilocks walks through the woods and goes into the bears' house. Little Red Riding Hood also walks through the woods and goes into Grandma's house. So walking through the woods goes in the both lane on my mat. Goldilocks eats porridge from three bowls; Little Red Riding Hood does not. That card goes on the Goldilocks side. Little Red Riding Hood meets a wolf; Goldilocks does not. That card goes on the Red Riding Hood side. Same in the middle, different on the sides.",
    guided: {
      prompt: "Think about Goldilocks and Little Red Riding Hood. Which thing do both girls do in their stories?",
      choices: ["Eat porridge from three bowls", "Walk through the woods", "Carry a basket to Grandma"],
      correct: 1,
      hint: "Picture the start of each story. Where are both girls walking?",
    },
    practice: {
      prompt: "Which of these happens to only one of the two girls, Little Red Riding Hood, and not to Goldilocks?",
      choices: ["She meets a wolf", "She tries three chairs", "She goes into a house"],
      correct: 0,
    },
    sort: {
      prompt: "Place each adventure card on the same-and-different mat for Goldilocks and Little Red Riding Hood.",
      pairs: [
        ["Walks through the woods", "Both girls"],
        ["Eats porridge from three bowls", "Only Goldilocks"],
        ["Takes a basket of treats to Grandma", "Only Little Red Riding Hood"],
        ["Falls asleep in a little bed", "Only Goldilocks"],
      ],
    },
    check: {
      prompt: "A friend puts the card goes into a house that is not her own on the Goldilocks side only. Think about both stories. Where should that card really go?",
      choices: ["In the both lane, because Red Riding Hood also goes into Grandma's house", "On the Red Riding Hood side only", "Off the mat, because neither girl does it"],
      correct: 0,
    },
    reteach:
      "Let's hold one card and ask two questions about it. The card says walks through the woods. Question one: does Goldilocks do this? Yes, thumb up. Question two: does Little Red Riding Hood do this? Yes, other thumb up. Two thumbs up means both, so the card goes in the middle lane. Next card: eats porridge. Goldilocks? Yes, thumb up. Red Riding Hood? No, thumb down. One thumb up means only one girl, so it goes on the Goldilocks side. Now you hold the wolf card and show me your thumbs.",
    transfer: {
      setting: "with two new tales",
      prompt: "We know The Three Little Pigs and The Three Billy Goats Gruff. The pigs face a wolf who huffs and puffs; the goats face a troll under a bridge. Which thing goes in the both lane?",
      choices: ["Build a house of bricks", "Cross a bridge", "Outsmart a big hungry creature"],
      correct: 2,
    },
    show: {
      prompt: "Here are three cards: walks through the woods, meets a wolf, tries three chairs. Put each one on the mat for Goldilocks and Little Red Riding Hood, and tell me one thing both girls do. Which answer shows your mat?",
      choices: ["Woods in the both lane; wolf on the Red Riding Hood side; chairs on the Goldilocks side", "All three cards in the both lane", "Woods on the Goldilocks side; wolf in the both lane; chairs on the Red Riding Hood side"],
      correct: 0,
      rubric: {
        what: "named one thing two familiar characters both do and one thing only one does, sorting adventure cards into same and different",
        notYet: "Puts every card in one lane or sorts by picture color rather than by what each character does.",
        partly: "Places the shared card in the both lane on their own and sorts the other two after the adult retells each story's events.",
        yes: "Places all three cards correctly and tells that both girls walk through the woods without any retelling from the adult.",
      },
    },
  },
};
