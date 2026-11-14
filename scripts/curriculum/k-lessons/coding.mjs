/**
 * K lesson sources — coding (k12w2-coding-k-8, Pixel).
 * Authored per skill against the catalogue evidence statements; see README.md.
 * Everything is unplugged or pretend: no real accounts, credentials or live devices are required.
 */
export const lessons = {
  "csta.1a-ap-09": {
    materials: "a shoebox labeled Score, number cards 0 to 5 and a beanbag toss bucket",
    teach:
      "A computer keeps numbers in a memory box so it does not forget them. This shoebox says Score on the front. The card inside is the score right now. Watch: before anyone throws, I put the 0 card in the box, because nobody has scored yet. Teddy throws the beanbag and it lands in the bucket. The score goes up by one, so I take the 0 card out and put the 1 card in. The box only ever holds the newest number. When the game asks what the score is, it looks in the box and reads the one card sitting there.",
    guided: {
      prompt: "The Score box holds the 2 card. Teddy throws again and the beanbag lands in the bucket. Which card should go into the box now?",
      choices: ["The 3 card, because the score went up by one", "Another 2 card next to the first one", "The 0 card to start over"],
      correct: 0,
      hint: "Count up one from the card that is in the box right now.",
    },
    practice: {
      prompt: "Now the box is labeled Stars. Inside sits the 4 card. The pretend game asks how many stars we have. Where does it look to find out?",
      choices: ["It counts the stars on the ceiling", "It reads the 4 card inside the Stars box", "It asks the child who threw last"],
      correct: 1,
    },
    sort: {
      prompt: "Match each thing that happens in the beanbag game to what we do with the memory box.",
      pairs: [
        ["A beanbag lands in the bucket", "Swap the card for the next number up"],
        ["The game asks for the score", "Read the card sitting in the box"],
        ["A new game starts", "Put the 0 card in the box"],
        ["A beanbag misses the bucket", "Leave the same card in the box"],
      ],
    },
    check: {
      prompt: "The Score box has the 3 card. A friend puts a 4 card in but leaves the 3 card in there too. What is the problem for the pretend program?",
      choices: ["The cards are the wrong color", "There are no beanbags left", "The box holds two numbers, so the program cannot tell which score to read"],
      correct: 2,
    },
    reteach:
      "Let's be the memory box with our hands. Hold out one hand flat like the box. I put the 0 card on your hand. Only one card fits, so your hand always shows the score. Teddy throws and scores. Take the 0 card off, set it in the used pile, and put the 1 card on your hand. Throw, score, take off the 1, put on the 2. Say it with me each time: old card out, new card in. Now you do the swap for the next throw.",
    transfer: {
      setting: "at the ring toss",
      prompt: "At the ring toss there are two boxes: one labeled Red Team and one labeled Blue Team. A blue ring lands on the peg. Which box gets a new card?",
      choices: ["Both boxes at the same time", "The Blue Team box, swapped for one number higher", "The Red Team box, swapped for one number lower"],
      correct: 1,
    },
    show: {
      prompt: "Play three beanbag throws with the Score box. After each throw, make the box right. Which picture shows the box after two of the three throws landed in the bucket?",
      choices: ["The box holding only the 2 card", "The box holding the 1, 2 and 3 cards together", "The box holding the 3 card"],
      correct: 0,
      rubric: {
        what: "kept one number card in the labeled memory box, swapped it after each scoring throw, and pointed to the card the program reads next",
        notYet: "Leaves the 0 card in the box after a score, or piles several cards in the box at once.",
        partly: "Swaps the card correctly when the adult says the score changed, or needs a reminder to take the old card out.",
        yes: "After each throw, takes the old card out and puts the new number in without a reminder, and points to the box when asked where the score lives.",
      },
    },
  },
  "csta.1a-cs-01.software": {
    materials: "a tablet with a paintbrush app icon and a drum app icon, a big-button setting switch, a picture goal card and a sound goal card",
    teach:
      "Different tools are for different jobs. On this tablet there are two app pictures: the paintbrush opens the drawing tool, and the drum opens the sound tool. Here is a goal card showing a rainbow. I want to make a rainbow picture, so I tap the paintbrush and drag my finger to make colored lines. Here is a goal card with music notes. For a song I tap the drum and press the pads to make sounds. Some friends like big buttons they can press easily, so I can turn on the big-button setting and the pads grow larger. That is a choice that helps the person using it.",
    guided: {
      prompt: "Here is the goal card: a birthday song for the class. Which app picture should we tap to make it?",
      choices: ["The paintbrush, because it makes colors", "The drum, because it makes sounds", "The camera, because it takes photos"],
      correct: 1,
      hint: "Is a song something you see or something you hear?",
    },
    practice: {
      prompt: "Maya wants to make a picture of her dog to hang on the wall. Which app icon fits her goal?",
      choices: ["The paintbrush drawing tool", "The drum sound tool", "The clock timer tool"],
      correct: 0,
    },
    sort: {
      prompt: "Match each friend's need to the setting that helps them use the tool.",
      pairs: [
        ["Finds the tiny pads hard to press", "Turn on big buttons"],
        ["Chooses with one switch", "Turn on switch selection"],
        ["Likes to hear each button named", "Turn on spoken buttons"],
        ["Hands get tired holding the tablet", "Set it in the stand"],
      ],
    },
    check: {
      prompt: "Leo turned on big buttons and the sound pads got huge. Sam says the pads are now too big and cover the whole screen. What does this show us?",
      choices: ["Big buttons are always the best setting", "Different people may like different settings", "Sam should use the paint tool instead"],
      correct: 1,
    },
    reteach:
      "Let's look at the goals one at a time. Hold the rainbow card. A rainbow is something we see, so point to the tool with the paintbrush. Tap it and make one line. Now hold the music-notes card. Music is something we hear, so point to the tool with the drum. Tap it and press one pad. Eyes go with the paintbrush, ears go with the drum. Now let's try one helper setting: flip the big-button switch and watch the pads grow. Press a pad and listen. Now you pick the app for the next goal card.",
    transfer: {
      setting: "in the library corner",
      prompt: "In the library corner, the class wants a recording of everyone saying good morning to send to the teacher who is home sick. Which tool and setting fit a friend who presses with one switch?",
      choices: ["The drawing tool with a tiny brush", "The sound tool with switch selection turned on", "The drawing tool with big buttons"],
      correct: 1,
    },
    show: {
      prompt: "Here are two goal cards: a picture of a tree and a lullaby. Open the tool for each one and make it work. Then pick the picture that shows the right pair.",
      choices: ["Tree with the drum, lullaby with the paintbrush", "Tree with the camera, lullaby with the drum", "Tree with the paintbrush, lullaby with the drum"],
      correct: 2,
      rubric: {
        what: "matched a picture goal and a sound goal to the fitting tools, made each produce output, and tried one access setting",
        notYet: "Taps the same tool for both goals, or opens a tool without making a line or a sound.",
        partly: "Opens the right tool for one goal alone and the other after the adult asks whether the goal is seen or heard.",
        yes: "Opens the fitting tool for each goal, makes a line and a sound, and tries a setting such as big buttons, pointing to who it might help.",
      },
    },
  },
  "csta.1a-cs-02": {
    materials: "a screen, a keyboard, a big round switch, a speaker and four picture labels",
    teach:
      "A computer is made of parts, and each part has one job. This flat part is the screen; it shows us pictures and words. This part with lots of buttons is the keyboard; we press it to type letters or choose things. This big round button is a switch; one press tells the computer yes or go. This part with the little holes is the speaker; sound comes out of it. When I press the letter M on the keyboard, the screen shows the M, and the speaker says its sound. Pressing parts put things in; the screen and the speaker put things out.",
    guided: {
      prompt: "Pixel the robot says a song is about to play. Point to the part where the music will come out.",
      choices: ["The keyboard with all the buttons", "The speaker with the little holes", "The flat screen"],
      correct: 1,
      hint: "Which part is for hearing, not for seeing or pressing?",
    },
    practice: {
      prompt: "The class game asks everyone to pick a color by pressing one big button. Which part do we press to make our choice?",
      choices: ["The screen, by looking at it", "The speaker, by talking into it", "The switch, by pressing it once"],
      correct: 2,
    },
    sort: {
      prompt: "Match each computer part to the job it does.",
      pairs: [
        ["Screen", "Shows the picture"],
        ["Keyboard", "Lets us type and choose"],
        ["Switch", "One press to say yes"],
        ["Speaker", "Plays the sound"],
      ],
    },
    check: {
      prompt: "You press the cat picture key on the keyboard and the computer meows. Which two parts did the job: one to put your choice in, one to play the answer out?",
      choices: ["The keyboard put the choice in and the speaker played the meow", "The screen put the choice in and the keyboard played the meow", "The speaker put the choice in and the switch played the meow"],
      correct: 0,
    },
    reteach:
      "Let's touch each part and say its job. Touch the screen. It is flat and it shows. Say show. Touch the keyboard. It has buttons and we press it to put letters in. Say press. Touch the switch. One big button, one press, yes. Say yes. Touch the speaker. Hold your hand near the holes and feel the buzz when the music plays. Say hear. Show, press, yes, hear. Now you touch the part that plays sound and put its picture label on it.",
    transfer: {
      setting: "at the story station",
      prompt: "At the story station there is a different computer with a screen, a mouse, and headphones instead of a speaker. The story's words come through the headphones. Which part is doing the speaker's job?",
      choices: ["The mouse", "The headphones", "The screen"],
      correct: 1,
    },
    show: {
      prompt: "Here are the four parts and four picture labels. Put each label on its part. Then point to the part we press to enter a choice and the part that shows the result.",
      choices: ["Press the keyboard or switch; the screen shows the result", "Press the screen; the keyboard shows the result", "Press the speaker; the switch shows the result"],
      correct: 0,
      rubric: {
        what: "paired the screen, keyboard, switch and speaker with their labels and chose the input part and the output part for an activity",
        notYet: "Places labels on parts without matching, or points to the same part for entering and for showing.",
        partly: "Matches most labels and names the input or output part after the adult asks which one we press.",
        yes: "Matches all four labels and, for the activity, points to the pressing part and the showing or playing part without prompting.",
      },
    },
  },
  "csta.1a-cs-03": {
    materials: "a pretend tablet with a drawing app, a speaker and a set of help-message picture cards",
    teach:
      "When a computer part stops working, a helper can fix it faster if we show exactly what happened. Watch: I tap the play button and no sound comes out of the speaker. I do not guess why. I point to the speaker, and I pick the help card that says speaker is silent. Then I show what I did: I tapped play, and then nothing played. That is all the helper needs: the part, what I tried, and what happened. If the drawing app freezes when I drag my finger, I point to the tablet screen and pick the card that says drawing program is not responding.",
    guided: {
      prompt: "You press the song button and the speaker makes no sound at all. Which help card tells the helper what happened?",
      choices: ["The card that says screen is dark", "The card that says speaker is silent", "The card that says keyboard is sticky"],
      correct: 1,
      hint: "Which part did not do its job, and what did it not do?",
    },
    practice: {
      prompt: "You drag your finger across the drawing app and no line appears; the screen just stays still. Which card goes to the helper?",
      choices: ["The card that says drawing program is not responding", "The card that says speaker is too loud", "The card that says the tablet is lost"],
      correct: 0,
    },
    sort: {
      prompt: "Match each problem you see to the help card that tells it truthfully.",
      pairs: [
        ["No sound when play is pressed", "Speaker is silent"],
        ["Drawing lines do not show up", "Drawing program is not responding"],
        ["Screen stays black when the button is pressed", "Screen is dark"],
        ["Keys pressed but no letters appear", "Keyboard is not typing"],
      ],
    },
    check: {
      prompt: "The screen went dark. Ava says a ghost broke it. Ben points to the screen, shows that he pressed the power button, and holds up the screen is dark card. Who is showing the helper what really happened?",
      choices: ["Ava, because her story is exciting", "Neither, they should keep pressing buttons", "Ben, because he showed the part, what he tried and what he saw"],
      correct: 2,
    },
    reteach:
      "Let's make three picture cards into a little story. First card: the part that has the trouble. Pick up the speaker picture. Second card: what you tried. Pick up the finger-pressing-play picture. Third card: what you saw or heard. Pick up the picture with no sound lines. Put them in a row: speaker, pressed play, nothing. That row is the whole message. We never add a fourth card that guesses why, because we do not know yet. Now you build the row for a drawing app that stopped responding.",
    transfer: {
      setting: "at the listening center",
      prompt: "At the listening center, the story player's screen is bright but the headphones stay quiet after you press play. What should you show the helper?",
      choices: ["Point to the headphones, show you pressed play, and pick the no sound card", "Point to the screen and say the story is boring", "Say the batteries must be dead and walk away"],
      correct: 0,
    },
    show: {
      prompt: "Two pretend problems: first the speaker stops making sound, then the drawing app stops responding. For each, point to the part and pick the help card. Which pair of cards is right?",
      choices: ["Screen is dark, then keyboard is not typing", "Speaker is silent, then drawing program is not responding", "Speaker is too loud, then tablet is lost"],
      correct: 1,
      rubric: {
        what: "pointed to the affected part in two simulated problems, chose an accurate help message, and showed the action tried and the result without guessing a cause",
        notYet: "Points to a part not involved, picks a card that names a different problem, or explains why it broke instead of what happened.",
        partly: "Points to the right part and chooses the accurate card for one problem alone and for the second after the adult asks what did not happen.",
        yes: "For both problems, points to the right part, chooses the matching card, and shows what was tried and what was seen, with no guessed cause.",
      },
    },
  },
  "csta.1a-da-05.file-actions": {
    materials: "a pretend practice folder with three picture files (a boat, a kite and a scribble marked Practice), a Make a Copy button and a Trash button",
    teach:
      "Files are like pictures kept in a folder. In our practice folder there are three: a boat, a kite, and a scribble file that the teacher marked Practice, which we are allowed to throw away. Sometimes I want a second boat to color differently. I tap the boat, then tap Make a Copy. Now there are two boats, and the first one did not change at all. When I am finished with the Practice scribble, I check its name and its little picture first to be sure it is the one I may remove, then I tap Trash. The boat and the kite are still there afterward.",
    guided: {
      prompt: "You want two kite pictures so you can color one red and one blue. Which button do you tap after choosing the kite?",
      choices: ["Trash, to clear space", "Make a Copy, so a second kite appears", "The boat, to open a different file"],
      correct: 1,
      hint: "We want more kites, not fewer. Which button makes another one?",
    },
    practice: {
      prompt: "After tapping Make a Copy on the boat, what should you see in the folder?",
      choices: ["One boat that looks a little different", "No boats, because copying moves it away", "Two boats, and the first one looks just the same as before"],
      correct: 2,
    },
    sort: {
      prompt: "Match what you want to do with a file to the button or step that does it.",
      pairs: [
        ["Get a second kite to color", "Make a Copy"],
        ["Clear away the Practice scribble", "Trash"],
        ["Be sure it is the right file first", "Look at the name and little picture"],
        ["See that the boat is still here", "Point to it in the folder"],
      ],
    },
    check: {
      prompt: "A friend is about to tap Trash but has selected the kite, not the Practice scribble. What is the careful step before pressing?",
      choices: ["Press Trash quickly before anyone sees", "Look at the name and little picture to check it is the Practice file", "Make a copy of the kite first and then trash both"],
      correct: 1,
    },
    reteach:
      "Let's do it with paper first. Here is a paper folder with a boat, a kite, and a scribble labeled Practice. To copy the boat, I trace it onto a new paper and put both back in the folder. Count the boats: two. The first one did not change. To clear the Practice scribble, pick it up, look at the word and the picture, say Practice, yes, and drop it in the paper trash can. Look in the folder: boat and kite are still there. Now you do the Practice scribble on the tablet, checking its name first.",
    transfer: {
      setting: "in the music folder",
      prompt: "In the music folder there are a bells sound, a drum sound, and a buzz file marked Practice. You want a second drum sound to make louder, and the buzz can go. Which two actions are right?",
      choices: ["Trash the drum and copy the buzz", "Copy the bells and trash the drum", "Copy the drum and trash the buzz after checking its name"],
      correct: 2,
    },
    show: {
      prompt: "Copy the kite, then clear away the Practice scribble, then show me a file that is still here. Which folder picture shows the job done right?",
      choices: ["Two kites, one boat, and no Practice scribble", "One kite, no boat, and the Practice scribble", "Two scribbles and no kite"],
      correct: 0,
      rubric: {
        what: "duplicated a picture file so two copies exist with the original unchanged, and deleted only the designated Practice file after checking its name or thumbnail",
        notYet: "Taps Trash on a file without looking at it, or cannot point to the two copies after copying.",
        partly: "Copies the file alone and checks the Practice file's name after the adult asks which one it is.",
        yes: "Copies the file, points to both copies and the unchanged original, checks the Practice file's name or picture, deletes it, and points to a file that remains.",
      },
    },
  },
  "csta.1a-da-06": {
    materials: "three toy picture cards (ball, blocks, puppet), a sheet of sticker dots and a bin of linking cubes in three colors",
    teach:
      "When we ask everyone the same question, we can show the answers as a picture. Today's question is: which toy do you want at choice time, the ball, the blocks, or the puppet? Each friend answers by pointing, signing or tapping their talker, and for each answer I stick one dot under that toy's card. One friend, one dot. When everyone has answered, I count the dots under each toy. Then I build the same story a second way: one linking cube for each dot, in a tower under each toy. If the ball has four dots, the ball tower has four cubes. Both pictures must tell the same counts.",
    guided: {
      prompt: "Jamal points to the puppet card. What do we do to record his choice?",
      choices: ["Stick one dot under the puppet card", "Stick one dot under every card", "Wait until two friends choose the puppet before sticking a dot"],
      correct: 0,
      hint: "One friend chose one toy. How many dots is that, and where do they go?",
    },
    practice: {
      prompt: "The dots show ball 3, blocks 5, puppet 2. We build cube towers to match. How many cubes go in the blocks tower?",
      choices: ["Three cubes", "Five cubes", "Two cubes"],
      correct: 1,
    },
    sort: {
      prompt: "Match each row of dots to the cube tower that tells the same count.",
      pairs: [
        ["Ball row with 3 dots", "Tower of 3 cubes"],
        ["Blocks row with 5 dots", "Tower of 5 cubes"],
        ["Puppet row with 2 dots", "Tower of 2 cubes"],
      ],
    },
    check: {
      prompt: "The puppet row has 2 dots, but the puppet cube tower has 4 cubes. Do the two pictures tell the same story?",
      choices: ["Yes, towers are always taller than dots", "Yes, because both are about the puppet", "No, the tower needs 2 cubes to match the 2 dots"],
      correct: 2,
    },
    reteach:
      "Let's move one answer at a time so nothing gets lost. Ask the first friend. They point to the ball. Put one dot under the ball and one blue cube in the ball tower at the same time. The next friend points to the blocks. One dot under blocks, one red cube in the blocks tower. Every answer gets one dot and one cube, like twins. When everyone has answered, count the dots under the ball and count the cubes in the ball tower. Same number? Then the two pictures agree. Now you record the next friend's answer with a dot and a cube.",
    transfer: {
      setting: "at the snack table",
      prompt: "At the snack table we ask which fruit is best: apple, banana or grapes. Six friends sign apple, two tap banana on their talkers, and one points to grapes. Which cube towers tell the same story as the dots?",
      choices: ["Apple 6, banana 2, grapes 1", "Apple 2, banana 6, grapes 1", "Apple 6, banana 1, grapes 2"],
      correct: 0,
    },
    show: {
      prompt: "Ask five friends which toy they want, put one dot for each answer, then build the cube towers. Which set of towers matches dots showing ball 2, blocks 1, puppet 2?",
      choices: ["Ball 2, blocks 2, puppet 1", "Ball 1, blocks 2, puppet 2", "Ball 2, blocks 1, puppet 2"],
      correct: 2,
      rubric: {
        what: "recorded each survey choice with one mark and rebuilt the counts as a picture display and a block chart with every count preserved",
        notYet: "Adds dots without a matching answer, or builds towers that do not match the dot counts.",
        partly: "Records each answer with one dot alone and corrects a tower count after the adult asks to count the dots again.",
        yes: "Records one dot per answer, builds towers that match every category, and checks both displays by counting without being told.",
      },
    },
  },
  "csta.1a-da-07": {
    materials: "a weather picture chart with sun, cloud and rain stickers for ten school days, a next-day pointer card and a could-be-different card",
    teach:
      "A picture chart helps us make a careful guess. This chart shows the weather for ten school days, one sticker each day. The sun row has six stickers, the cloud row has three, and the rain row has one. The sun row is the longest, so sunny days happened most. I can point to the six sun stickers to show how I know. If someone asks what tomorrow might be, I put the pointer on sun, because sun has the most. But a guess is not a promise. I also hold up the could-be-different card, because tomorrow might be cloudy or rainy even though sun is most likely.",
    guided: {
      prompt: "Look at the chart: six sun stickers, three cloud stickers, one rain sticker. Which weather happened most often?",
      choices: ["Rain, because it is at the bottom", "Cloud, because it is in the middle", "Sun, because its row has the most stickers"],
      correct: 2,
      hint: "Which row of stickers is the longest?",
    },
    practice: {
      prompt: "A new chart for lunch drinks shows milk with seven stickers and juice with two. Which stickers do you point to as proof that milk was chosen most?",
      choices: ["The seven milk stickers", "The two juice stickers", "The empty space at the end of the juice row"],
      correct: 0,
    },
    sort: {
      prompt: "Match each thing we say about the chart to the card or move we use.",
      pairs: [
        ["Sun happened most", "Point to the longest row"],
        ["Tomorrow will probably be sunny", "Pointer card on sun"],
        ["But it might rain instead", "Could-be-different card"],
        ["Rain happened least", "Point to the shortest row"],
      ],
    },
    check: {
      prompt: "Nia uses the chart to guess that tomorrow will be sunny, then says sunny is for sure. What is missing from her guess?",
      choices: ["She needs to point to the rain row instead", "The could-be-different card, because a guess is not a promise", "She needs to guess cloud because it is in the middle"],
      correct: 1,
    },
    reteach:
      "Let's lay the stickers flat in rows so we can see the lengths. Put the sun stickers in a line and touch each one as we count: one, two, three, four, five, six. Put the clouds in a line below: one, two, three. Rain: one. Run your finger along each line. The longest line happened most. Now put the pointer card on sun to guess tomorrow. Then pick up the could-be-different card and set it right beside the pointer, because the sky does not have to copy the chart. Now you place both cards for a new chart.",
    transfer: {
      setting: "at the class pet cage",
      prompt: "At the class pet cage, a chart shows where the hamster slept each night: in the tube eight times, in the wheel twice. Which pair shows a careful guess for tonight?",
      choices: ["Pointer on the wheel and the could-be-different card", "Pointer on the tube with no other card", "Pointer on the tube and the could-be-different card"],
      correct: 2,
    },
    show: {
      prompt: "Here is a chart of our shoe colors: black 5, red 3, white 2. Point to the most common color and its marks, then make a guess for the next friend who walks in. Which answer shows a careful guess?",
      choices: ["Pointer on black, pointing to the five black marks, with the could-be-different card", "Pointer on white because white is clean", "Pointer on black and saying it is for sure black"],
      correct: 0,
      rubric: {
        what: "pointed to the most common result and its supporting marks, selected a plausible next result, and selected the could-be-different card",
        notYet: "Points to a row without looking at its length, or picks a next result that the chart does not support.",
        partly: "Points to the longest row and its marks alone, and reaches for the could-be-different card after the adult asks whether the guess is a promise.",
        yes: "Points to the longest row and counts its marks, places the pointer on it for the next result, and holds up the could-be-different card without a reminder.",
      },
    },
  },
  "csta.1a-ic-16": {
    materials: "before-and-after scene cards for a family kitchen, a video-call tablet picture, a changed-action marker, a convenience card and a new-need card",
    teach:
      "New tools change how people do things. Here are two scene cards of the same kitchen. In the before card, Grandma writes a letter at the table, puts a stamp on it, and waits many days for the mail. In the after card, the family has a tablet, and Grandma sees the children on a video call right away. I put the before card on the left and the after card on the right, and I put the marker on what changed: writing a letter turned into talking on a screen. The convenience is seeing each other today. The new need is that the tablet must be charged. And look, a stamped letter is still on the shelf; people can still send letters too.",
    guided: {
      prompt: "Here are two cards of the same post office. In one, a worker sorts letters by hand into little boxes. In the other, a machine reads the addresses and sorts them. Which card goes on the before side?",
      choices: ["The card with the worker sorting by hand", "The card with the machine reading addresses", "Both cards go on the after side"],
      correct: 0,
      hint: "Which card shows the way things were done before the computer tool arrived?",
    },
    practice: {
      prompt: "In the kitchen cards, Grandma used to write letters and now she video calls. Where does the changed-action marker go?",
      choices: ["On the kitchen table, because it is in both cards", "On the letter in the before card and the video call in the after card", "On the window, because the weather changed"],
      correct: 1,
    },
    sort: {
      prompt: "Match each thing from the video-call story to the kind of change it is.",
      pairs: [
        ["Seeing Grandma's face right away", "A convenience"],
        ["Having to keep the tablet charged", "A new need"],
        ["The stamped letter still on the shelf", "Older tool still used"],
        ["Needing the internet to work", "A new need"],
      ],
    },
    check: {
      prompt: "A friend says that after the family got the tablet, nobody anywhere can ever send a paper letter again. Look at the after card with the stamped letter on the shelf. What does the card show?",
      choices: ["Letters disappeared from the world", "The tablet writes the letters now", "People can still use the older way when they want to"],
      correct: 2,
    },
    reteach:
      "Let's act the two scenes with our hands. Before: pretend to write a letter, lick a stamp, and put it in the mailbox. Now wait, wait, wait, many days. After: pretend to tap the tablet and wave at Grandma on the screen. That was quick. The thing that changed was how we talk to Grandma, so put the marker on the writing and on the screen. Good thing: we see her today. New thing we need: plug in the tablet so it has power. And the old mailbox is still outside, so we can still send a letter. Now you put the marker on the changed action for the post office cards.",
    transfer: {
      setting: "at the pretend bakery",
      prompt: "At the pretend bakery, the before card shows the baker writing each order in a notebook; the after card shows orders arriving on a computer screen. Which pair is one convenience and one new need?",
      choices: ["Orders arrive without a phone call, and the screen needs electricity", "The bread tastes better, and the baker needs a bigger oven", "The baker gets a new hat, and the notebook is thrown away"],
      correct: 0,
    },
    show: {
      prompt: "Here are before-and-after cards for a classroom: the teacher used a chalkboard, and now she uses a big touch screen. Arrange them, mark the changed action, and pick one convenience and one new need. Which answer fits?",
      choices: ["Marker on the chalk and the screen; convenience is saving the drawing; new need is plugging it in", "Marker on the desks; convenience is a bigger room; new need is more chalk", "Marker on the teacher; convenience is new shoes; new need is a window"],
      correct: 0,
      rubric: {
        what: "arranged before-and-after scenes around a computing tool, marked a changed action, and matched one convenience and one changed need while recognizing the older tool may still be used",
        notYet: "Places the scenes in either order, or marks an object that is the same in both cards.",
        partly: "Orders the scenes and marks the changed action alone, and picks the convenience or the need after the adult asks what is easier now or what is needed now.",
        yes: "Orders the scenes, marks the changed action, points to a convenience and a new need, and points to the older tool still in use without prompting.",
      },
    },
  },
  "csta.1a-ic-17": {
    materials: "a pretend class message board with picture posts, reply symbol cards (heart, thumbs up, tell-a-grown-up) and a permission card",
    teach:
      "Our class message board is where we share work and reply to friends. When Priya posts her painting of a tiger, I pick a reply that is kind and about her work, like the heart card, or a tap on my talker that says I like the stripes. Kind replies make friends want to share more. Sometimes a message is upsetting, or someone wants to post a picture of another person. We do not post it or pass it along. For a friend's picture, we show the permission card and ask them first. For an upsetting message, we press the tell-a-grown-up card so a teacher sees it.",
    guided: {
      prompt: "Omar posts a photo of his block tower on the class board. Which reply card is a kind one to send?",
      choices: ["The thumbs-up card with a message that the tower is tall", "No reply, just scroll past", "A card that says my tower is better"],
      correct: 0,
      hint: "Which reply would make Omar glad that he shared?",
    },
    practice: {
      prompt: "You see a message on the board that says mean words about Lily's drawing, and it makes you feel bad. What do you tap?",
      choices: ["The heart card on the mean message", "The tell-a-grown-up card so the teacher can see it", "Copy the mean words into a new post so everyone sees"],
      correct: 1,
    },
    sort: {
      prompt: "Match each thing on the message board to the card we choose.",
      pairs: [
        ["A friend shares a drawing of a robot", "Kind reply card"],
        ["A message with mean words", "Tell-a-grown-up card"],
        ["Wanting to post a photo of Zoe", "Permission card to ask Zoe first"],
        ["A friend's song recording", "Kind reply card"],
      ],
    },
    check: {
      prompt: "Kai wants to post a picture he took of Mia making a funny face at lunch. Mia is not here right now. What is the agreed step?",
      choices: ["Post it now and ask Mia later", "Wait and show Mia the permission card to ask her before posting", "Send the picture to three friends instead of the board"],
      correct: 1,
    },
    reteach:
      "Let's hold the cards in our hands and sort them slowly. Look at Priya's tiger painting. Think: how would I feel if I shared this? I would want a smile back. So pick up the heart card and place it under her tiger. Now look at this pretend message with mean words. It makes a hurt feeling inside. We do not copy it. We pick up the tell-a-grown-up card and place it on the message. Last one: a photo of a friend. Pick up the permission card and ask, may I post this? Now you pick the card for the next post.",
    transfer: {
      setting: "on the hallway photo wall",
      prompt: "On the hallway photo wall, you want to pin up a photo of your friend Dev building in the sand. Dev is standing right there. What do you do first?",
      choices: ["Pin it up and point to it proudly", "Hide the photo in your cubby", "Show Dev the photo and ask with the permission card if it is okay"],
      correct: 2,
    },
    show: {
      prompt: "Three posts appear on the class board: Priya's painting, an upsetting message, and a request to share a photo of a classmate. Pick a card for each. Which set of cards is right?",
      choices: ["Heart for all three", "Kind reply for the painting, tell-a-grown-up for the upsetting message, permission card for the classmate photo", "Tell-a-grown-up for the painting, heart for the upsetting message, post the photo"],
      correct: 1,
      rubric: {
        what: "chose a respectful response to a peer's post and selected the permission or adult-help step for someone else's picture or an upsetting message instead of reposting",
        notYet: "Taps the same card for every post, or reposts the upsetting message or the classmate's photo.",
        partly: "Chooses a kind reply alone and reaches for the tell-a-grown-up or permission card after the adult asks how the other person might feel.",
        yes: "Chooses a kind reply for the peer's work and the permission or adult-help card for the picture and the upsetting message without a reminder.",
      },
    },
  },
  "csta.1a-ic-18.privacy": {
    materials: "a pretend sign-in card with a made-up name and star code, a lidded private-pocket box, a practice sign-in screen with a Sign Out button and a shared tablet",
    teach:
      "A sign-in card is like a key: it opens only my turn on the tablet. This practice card has a pretend name, Robot Rosie, and a star code. The card lives in my private pocket box with the lid closed; it never sits out on the table. If a friend asks to copy my card, I shake my head or tap no on my talker and say you have your own card. When my turn ends, I press Sign Out and look for the goodbye screen with the empty name spot before I hand the tablet to the next person. Then my turn is closed and their turn can start.",
    guided: {
      prompt: "Your turn on the tablet is over and the next person is waiting. Which button do you press first?",
      choices: ["The paint app, to finish a picture", "The volume button, to turn it up", "Sign Out, and then check for the goodbye screen"],
      correct: 2,
      hint: "Before we hand it over, our name should be gone from the screen. Which button does that?",
    },
    practice: {
      prompt: "Theo whispers: can I copy your star code? What do we do with our pretend sign-in card?",
      choices: ["Keep it in the private pocket box and tap no, you have your own card", "Show him the code just once", "Draw the code on his hand so he remembers"],
      correct: 0,
    },
    sort: {
      prompt: "Match each moment at the shared tablet to the safe step.",
      pairs: [
        ["The sign-in card is not being used", "Private pocket box with the lid closed"],
        ["A friend asks to copy the code", "Shake head or tap no"],
        ["My turn is finished", "Press Sign Out"],
        ["Before handing the tablet over", "Look for the goodbye screen"],
      ],
    },
    check: {
      prompt: "You pressed Sign Out, but the screen still shows Robot Rosie's name at the top. Is the tablet ready to hand over?",
      choices: ["Yes, pressing the button once is enough", "No, the name is still there, so press Sign Out again and wait for the goodbye screen", "Yes, the next person can just sign in on top"],
      correct: 1,
    },
    reteach:
      "Let's walk the card through its whole day. Open the lid, take out Robot Rosie's card, and sign in. Close the lid and put the box back. Pretend a friend asks for the code: shake your head, tap no, point to their own box. Now your turn is done. Press Sign Out. Look at the screen: is the name gone? Is the goodbye picture showing? Yes. Now hand the tablet over. Card in the box, no to copying, sign out, check the screen, hand over. Now you do the sign out and show me the goodbye screen.",
    transfer: {
      setting: "at the pretend library desk",
      prompt: "At the pretend library desk, you used a pretend library card with a code to check out a book on the screen. Your friend asks to borrow the card to check out her own book. What is the safe choice?",
      choices: ["Hand her the card so she can use your code", "Say no, keep your card in its pocket, and show her where to get her own card", "Leave the card on the desk for anyone"],
      correct: 1,
    },
    show: {
      prompt: "Do the whole pretend turn: take the card from its box, sign in, say no to a friend who wants to copy it, sign out, check the screen, and hand over the tablet. Which picture shows the tablet ready for the next person?",
      choices: ["The screen still showing Robot Rosie's name and picture", "The goodbye screen with the empty name spot", "The paint app open with a half-finished drawing"],
      correct: 1,
      rubric: {
        what: "kept the pretend sign-in card in its private place, declined a request to copy it, used the sign-out control, and checked for the signed-out view before handing over the device",
        notYet: "Leaves the card on the table, shows the code when asked, or hands the tablet over with the name still on the screen.",
        partly: "Keeps the card private and says no alone, but presses Sign Out or checks the goodbye screen after the adult reminds them.",
        yes: "Keeps the card in its box, declines to share it, presses Sign Out and points to the goodbye screen before handing over, without a reminder.",
      },
    },
  },
};
