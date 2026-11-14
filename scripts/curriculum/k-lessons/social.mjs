/**
 * K lesson sources — social-emotional learning (k12w1-sel-k-8 + casel-sel-k2, Harmony).
 * Authored per skill against the catalogue evidence statements; see README.md.
 * SEL convention: a feeling is never graded as wrong. Keyed tasks ask the child to recognise
 * a feeling shown by a face or body, name the next calm-down step, or pick the kind, fitting
 * or fair action; the child's own likes and feelings are only ever described, never scored.
 */
export const lessons = {
  "aivo.sel.k.ask-break-with-card": {
    materials: "a laminated break card, a picture of the cozy corner, a small sand timer and Milo the Mouse puppet",
    teach:
      "Sometimes a job feels too hard, or a room gets too loud, and our bodies want to stop for a little while. That is okay. This is your break card. Watch Milo the Mouse puppet at the drum circle. The drums get very loud. Milo's ears go down and his paws cover them. Milo picks up his break card, hands it to the teacher, and then walks to the cozy corner to sit on the beanbag. He did not walk away first; he handed the card first, then walked. When the little sand timer in the cozy corner is empty, Milo walks back to the drum circle and picks up his drum again.",
    guided: {
      prompt: "Milo is trying a puzzle with tiny pieces. His shoulders go up and he pushes the puzzle away. He wants a break. What does Milo do first?",
      choices: ["Hands his break card to the teacher", "Walks to the cozy corner without showing anyone", "Puts the puzzle pieces back in the box"],
      correct: 0,
      hint: "Milo needs to show the grown-up before he goes. What is in his paw?",
    },
    practice: {
      prompt: "The music at circle time is very loud and your friend Ava covers her ears and squeezes her eyes shut. Which card should Ava hand to the teacher?",
      choices: ["The snack card", "The break card", "The bathroom card"],
      correct: 1,
    },
    sort: {
      prompt: "Match each part of a break to when it happens.",
      pairs: [
        ["Hand the break card to a grown-up", "Before leaving"],
        ["Sit on the beanbag", "During the break"],
        ["Sand timer runs out", "End of the break"],
        ["Walk back to the activity", "End of the break"],
      ],
    },
    check: {
      prompt: "Milo is sitting on the beanbag in the cozy corner. The sand timer just ran out. What does Milo do now?",
      choices: ["Flips the timer over to start it again", "Walks back to the drum circle and picks up his drum", "Lies down on the beanbag for a nap"],
      correct: 1,
    },
    reteach:
      "Let's practice with our hands first, with no loud noise at all. Hold your break card in your hand. I will be the teacher. Hand me the card. Good, that is step one. Now walk slowly to the cozy corner and sit on the beanbag. That is step two. I turn the sand timer over. We watch the sand together. When it is all at the bottom, stand up and walk back to the table. That is step three. Card, cozy corner, come back. Now you try step one: hand me the card.",
    transfer: {
      setting: "on the playground",
      prompt: "On the playground there is no teacher's table. Lots of children are shouting near the slide and Milo needs a break. His break card is clipped to his jacket. What is the best thing for Milo to do?",
      choices: ["Climb to the top of the slide to get away from the noise", "Sit behind the shed where it is quiet", "Unclip his card, show it to the playground grown-up, then sit on the quiet bench"],
      correct: 2,
    },
    show: {
      prompt: "Here is your break card. Show me what you do when the room is too loud and you need to stop. Which picture shows the right first step?",
      choices: ["A child handing the break card to a grown-up", "A child walking to the cozy corner right away", "A child covering their ears and staying in their seat"],
      correct: 0,
      rubric: {
        what: "hands the break card or presses the break symbol before leaving an activity that feels too hard or too loud, and returns when the break ends",
        notYet: "Leaves the activity or stays and covers ears, and the break card stays on the table untouched.",
        partly: "Hands the card after the adult points to it, or hands it and needs the adult to walk them back when the timer ends.",
        yes: "Picks up and hands the card on their own before leaving, and walks back to the activity when the timer runs out.",
      },
    },
  },
  "aivo.sel.k.ask-to-join-play": {
    materials: "Ruby Rabbit puppet, a toy teacup, a toy car, the asking-words card and three game picture cards",
    teach:
      "When friends are already playing, there is a way to join in. Ruby Rabbit sees two friends having a tea party on the rug. Ruby wants to play. First Ruby picks an asking move. She could say the words 'Can I play too?', she could show her asking card, or she could hold out a teacup, because a teacup fits a tea party. Ruby picks up a cup, holds it out, and looks at her friends. Then she waits. She does not sit down yet. She waits for the friends to answer. They nod and pat the rug, so Ruby sits down and pours her tea.",
    guided: {
      prompt: "Ruby wants to join two friends who are building a block road for cars. Which thing can Ruby hold out to show she wants to play?",
      choices: ["A paintbrush", "A toy car", "A teacup"],
      correct: 1,
      hint: "Look at what the friends are playing with. What rolls on a road?",
    },
    practice: {
      prompt: "Ruby held out her asking card to the friends at the drawing table. The friends have not looked up yet. What does Ruby do next?",
      choices: ["Waits and keeps the card held out until they answer", "Sits down and starts drawing", "Puts the card away and goes to another table"],
      correct: 0,
    },
    sort: {
      prompt: "Match each game to the asking move that fits it best.",
      pairs: [
        ["Tea party on the rug", "Hold out a teacup"],
        ["Block road with cars", "Hold out a toy car"],
        ["Singing circle holding hands", "Hold out your hand"],
        ["Quiet reading nook", "Show the asking card"],
      ],
    },
    check: {
      prompt: "Two children are rolling a ball back and forth. Ruby says 'Can I play?' and they say 'Yes, after this turn!' What does Ruby do?",
      choices: ["Rolls a different ball to them right away", "Stands near them and waits for the turn to finish", "Asks again a little louder"],
      correct: 1,
    },
    reteach:
      "Let's be Ruby together, one step at a time. Step one, look: what are the friends playing? I see cups, so it is a tea party. Step two, pick: words, card, or a cup? You hold a cup. Step three, show: hold the cup out toward the friends and look at their faces. Step four, wait: freeze like a statue until they answer. I will be the friends. A nod means yes. Now you try: hold out the cup and wait for my nod.",
    transfer: {
      setting: "at the park sandbox",
      prompt: "At the park, children you do not know are digging a big hole in the sandbox. You have a small shovel in your bag. Which asking move fits this game best?",
      choices: ["Hold out your shovel and wait for them to answer", "Show them your teacup", "Start digging a different hole next to them"],
      correct: 0,
    },
    show: {
      prompt: "Here are three friends playing pretend kitchen. Show me how you ask to join. Which picture shows asking and then waiting?",
      choices: ["A child holding out a toy spoon, looking at the friends and standing still", "A child sitting down in the kitchen and stirring a pot", "A child watching from across the room"],
      correct: 0,
      rubric: {
        what: "asks to join a group using words, sign, a symbol card, or an offered prop that fits the game, then waits for the group's answer",
        notYet: "Watches the group from a distance or joins in without any asking move, and does not pause for an answer.",
        partly: "Makes an asking move after the adult prompts, or asks but sits down before the group answers.",
        yes: "Chooses a fitting asking move on their own, shows it to the group, and waits for a nod or words before joining.",
      },
    },
  },
  "aivo.sel.k.choose-helping-action": {
    materials: "Benny Bear puppet, three helping-action cards (bandage, pick up, get the teacher) and six need-help picture cards",
    teach:
      "When someone needs help, we look at what happened and pick the help that fits. Here are three helping cards: the bandage card, the pick-it-up card, and the get-the-teacher card. Look at this picture: a girl tripped on the playground and her knee is scraped. Which help fits? A scrape needs a bandage, so I tap the bandage card. Now Benny Bear acts it out: Benny walks to the girl, says 'I will get you a bandage,' and brings it over. The picture tells us what happened, and the card tells us what to do.",
    guided: {
      prompt: "In this picture a boy's crayon box tipped over and crayons rolled all across the floor. Which helping card fits?",
      choices: ["The bandage card", "The pick-it-up card", "The get-the-teacher card"],
      correct: 1,
      hint: "Is anyone hurt? No. So what is on the floor that hands can fix?",
    },
    practice: {
      prompt: "A girl climbed the big slide, bumped her head on the bar, and now she is crying and holding her head. Which help does Benny choose?",
      choices: ["Pick up her shoes", "Give her a crayon", "Get the teacher"],
      correct: 2,
    },
    sort: {
      prompt: "Match each picture to the helping card that fits it.",
      pairs: [
        ["Scraped knee on the playground", "Get a bandage"],
        ["Crayons rolling on the floor", "Help pick up"],
        ["A child crying after a hard bump", "Get the teacher"],
        ["Beads spilled under the table", "Help pick up"],
      ],
    },
    check: {
      prompt: "A boy dropped his whole basket of puzzle pieces and he is looking down at them on the floor. Benny has three cards. Which card does Benny act out?",
      choices: ["Bandage", "Help pick up", "Get the teacher"],
      correct: 1,
    },
    reteach:
      "Let's look with our eyes first and ask two questions. Question one: is somebody hurt? Look at the picture. If you see a scrape, tap the bandage card. If you see someone crying and holding a body part after a big bump, tap the get-the-teacher card. If nobody is hurt, ask question two: is something on the floor? Then tap the pick-it-up card. Now Benny acts it out with his paws so we see the help. Here is a new picture. Is somebody hurt? You point to the card.",
    transfer: {
      setting: "in the lunchroom",
      prompt: "In the lunchroom, a friend's milk carton tips over and milk spreads across the table toward her lap. There is a stack of napkins nearby. Which help fits best?",
      choices: ["Hand her a bandage", "Grab napkins and help wipe it up", "Move your own tray to a dry spot"],
      correct: 1,
    },
    show: {
      prompt: "Here is a picture of a child sitting on the grass, crying hard and holding her ankle after falling off the climbing frame. Pick the helping card, then show the help with Benny. Which card did you pick?",
      choices: ["Get the teacher", "Help pick up", "Get a bandage"],
      correct: 0,
      rubric: {
        what: "selects the helping-action card that fits the pictured need and acts out or points to that help in a role-play",
        notYet: "Picks a card without looking at the picture, or looks at the picture and does not pick a card.",
        partly: "Picks the fitting card after the adult asks whether anyone is hurt, or picks correctly but needs the adult to start the role-play.",
        yes: "Looks at the picture, picks the fitting card, and shows the help with the puppet or partner without prompting.",
      },
    },
  },
  "aivo.sel.k.pick-a-pictured-fix": {
    materials: "problem picture cards (ripped drawing, dried-out marker, stuck glue lid), fix cards (tape, marker bin, ask a grown-up) and a roll of tape",
    teach:
      "Small problems have small fixes. Look at this problem picture: a drawing is ripped down the middle. Here are two fix cards. One shows tape. One shows a fresh marker from the marker bin. Which fix goes with a rip? Tape sticks paper back together, so I point to the tape card. Then I try it: I pull a piece of tape and press it over the rip. Fixed! Now a new problem: a marker that will not draw because it dried out. Tape does not help a marker. The marker bin card fits, so I get a fresh one. Look at the problem, point to the fix that fits, then try it.",
    guided: {
      prompt: "Here is a picture of a marker that will not make any color on the paper. Which fix card fits this problem?",
      choices: ["The tape card", "The marker bin card", "The broom card"],
      correct: 1,
      hint: "Tape fixes paper. What fixes a marker that is all dried up?",
    },
    practice: {
      prompt: "A boy's paper airplane tore at the wing. Two fix cards are on the table: tape and a fresh marker. Which fix will he try?",
      choices: ["Tape over the tear in the wing", "Get a fresh marker from the bin", "Fold a brand-new airplane instead"],
      correct: 0,
    },
    sort: {
      prompt: "Match each small problem to the fix that goes with it.",
      pairs: [
        ["Ripped drawing", "Tape it"],
        ["Dried-out marker", "Get one from the marker bin"],
        ["Glue lid stuck tight", "Ask a grown-up to twist it"],
        ["Torn page in a book", "Tape it"],
      ],
    },
    check: {
      prompt: "Here is a new problem picture: a paper crown ripped at the back. Which fix card matches it?",
      choices: ["Marker bin", "Ask a grown-up to twist", "Tape"],
      correct: 2,
    },
    reteach:
      "Let's hold the real things so our hands can help us think. Here is a ripped paper. Here is a piece of tape and here is a marker. Touch the rip. Now touch the tape. Press the tape on the rip. Did the rip close? Yes, tape fits rips. Now here is a dried-out marker. Try to draw with it. No color. Touch the tape. Does tape make color? No. Touch the marker bin. A fresh marker makes color. So markers fit the marker bin. Now you point to the fix for this new ripped paper.",
    transfer: {
      setting: "in the art closet",
      prompt: "In the art closet you find a poster with a corner torn off and a glue bottle whose lid will not open. Which two fixes do you point to, one for each problem?",
      choices: ["Tape for the poster and a grown-up to twist the glue lid", "A fresh marker for the poster and tape for the glue lid", "Tape for both problems"],
      correct: 0,
    },
    show: {
      prompt: "Here is a picture of a dried-out marker. Here are two fix cards. Point to the fix you will try, then try it. Which fix matches?",
      choices: ["Tape around the marker", "Get a fresh marker from the bin", "Press harder with the dried marker"],
      correct: 1,
      rubric: {
        what: "points to or names the fix card that fits a small pictured problem, tries it, and matches the same fix to a new problem of the same kind",
        notYet: "Looks at the problem picture and the fix cards without pointing, or points to a fix made for a different problem.",
        partly: "Points to the fitting fix after the adult names what the fix does, or picks it but does not try it.",
        yes: "Points to the fitting fix on their own, tries it with the real materials, and picks the same fix for a new problem of that kind.",
      },
    },
  },
  "aivo.sel.k.same-different-sort": {
    materials: "two sets of like-and-dislike cards (swings, painting, peas, thunder, puppies), a same mat and a different mat",
    teach:
      "Friends are the same in some ways and different in other ways. Both are fine! You and your partner Nia each have cards. Here is the swings card. You put your card on your thumbs-up side, and Nia puts hers on her thumbs-up side too. Both thumbs up: that is the same, so the swings card goes on the same mat. Here is the peas card. You give peas a thumbs down, and Nia gives peas a thumbs up. One up, one down: that is different, so peas go on the different mat. We look at both answers, then pick the mat.",
    guided: {
      prompt: "You and Nia both put the painting card on your thumbs-up sides. Which mat does the painting card go on?",
      choices: ["The same mat", "The different mat", "Back in the card box"],
      correct: 0,
      hint: "Look at both thumbs. Are they pointing the same way?",
    },
    practice: {
      prompt: "Nia loves puppies and gives a thumbs up. You feel nervous around puppies and give a thumbs down. Where does the puppy card go?",
      choices: ["The same mat", "The thumbs-up spot only", "The different mat"],
      correct: 2,
    },
    sort: {
      prompt: "Match each pair of answers to the mat the card goes on.",
      pairs: [
        ["You like swings, Nia likes swings", "Same mat"],
        ["You do not like thunder, Nia does not like thunder", "Same mat"],
        ["You like peas, Nia does not like peas", "Different mat"],
        ["Nia likes loud music, you do not", "Different mat"],
      ],
    },
    check: {
      prompt: "The cards are sorted. The same mat has swings and painting. The different mat has peas. Point to one thing that is the same for you and Nia.",
      choices: ["Swings", "Peas", "Nothing is the same"],
      correct: 0,
    },
    reteach:
      "Let's do it one card at a time with our real thumbs. I hold up the swings card. You show me your thumb. Nia shows her thumb. Now I hold my two hands next to each other, copying both thumbs. Both up? Then I say 'same' and put the card on the same mat. I hold up the peas card. Your thumb. Nia's thumb. One up and one down? I say 'different' and put it on the different mat. Same means the thumbs match. Different means they do not. Now you hold up the next card and look at both thumbs.",
    transfer: {
      setting: "with a new partner",
      prompt: "Today your partner is Omar. Omar gives thunder a thumbs down and you give thunder a thumbs down too. Omar gives puddles a thumbs up and you give puddles a thumbs down. Which card goes on the different mat?",
      choices: ["Thunder", "Puddles", "Both cards"],
      correct: 1,
    },
    show: {
      prompt: "Sort these five cards with your partner, then point to one same like and one different like. Where does a card go when you both gave it a thumbs up?",
      choices: ["The different mat", "The same mat", "Between the two mats"],
      correct: 1,
      rubric: {
        what: "sorts both partners' like-and-dislike cards into a same pile and a different pile and points to or names one shared like and one differing one",
        notYet: "Sorts cards by their own thumbs only, or places cards without looking at the partner's answer.",
        partly: "Sorts correctly after the adult asks to look at the partner's thumb, or sorts well but names only a same or only a different card.",
        yes: "Checks both answers for each card, sorts every card to the right mat, and names one same and one different like without help.",
      },
    },
  },
  "aivo.sel.k.show-likes-dislikes": {
    materials: "Pip the Penguin puppet, a thumbs-up spot, a thumbs-down spot, six activity cards and the free-choice board",
    teach:
      "Everyone likes some things and does not like other things, and there is no wrong answer about what you like. Here are two spots: the thumbs-up spot for things I like, and the thumbs-down spot for things I do not like. Watch Pip the Penguin. I show Pip the blocks card. Pip claps her flippers and says 'Yes please!' so the blocks card goes on the thumbs-up spot. I show Pip the finger-paint card. Pip shakes her head and pulls back her flippers, so finger paint goes on the thumbs-down spot. At free-choice time, Pip looks at the choice board and picks blocks, because blocks are on her thumbs-up spot.",
    guided: {
      prompt: "I show Pip the water-table card. Pip flaps her flippers, hops up and down, and says 'Yes, yes!' Which spot does the water-table card go on?",
      choices: ["The thumbs-down spot", "The thumbs-up spot", "The choice board"],
      correct: 1,
      hint: "Pip hopped and said yes. Is that a like or a not-like?",
    },
    practice: {
      prompt: "Pip's thumbs-up spot has blocks and the water table. Her thumbs-down spot has finger paint. It is free-choice time and the choice board shows blocks, finger paint and books. Which one will Pip pick?",
      choices: ["Finger paint", "Books", "Blocks"],
      correct: 2,
    },
    sort: {
      prompt: "Match what Pip does to the spot her card goes on.",
      pairs: [
        ["Claps and says yes please", "Thumbs-up spot"],
        ["Shakes her head and turns away", "Thumbs-down spot"],
        ["Hops up and down and reaches for it", "Thumbs-up spot"],
        ["Pushes the card away with a flipper", "Thumbs-down spot"],
      ],
    },
    check: {
      prompt: "I show Pip the sand-table card. Pip covers her eyes with her flippers and says 'No thank you.' Where does the sand-table card go?",
      choices: ["The thumbs-up spot", "The thumbs-down spot", "On the choice board"],
      correct: 1,
    },
    reteach:
      "Let's use our own thumbs first, then the cards. I say an activity and you show me your thumb: up for like, down for not like. Swings? Show me. Story time? Show me. Your thumb is your answer, and every answer is right because it is yours. Now I hand you the swings card. Put it where your thumb pointed: thumbs-up spot or thumbs-down spot. Next card, story time. Thumb first, then card. When the spots are full, we look at the thumbs-up spot to pick what to do at free-choice time. You try the next card.",
    transfer: {
      setting: "at the snack table",
      prompt: "At the snack table the spots are for foods. You taste a carrot stick, smile, and ask for more. Which spot does the carrot card go on?",
      choices: ["The thumbs-up spot", "The thumbs-down spot", "Back in the snack basket"],
      correct: 0,
    },
    show: {
      prompt: "Here are six activity cards. Put each one on your thumbs-up or thumbs-down spot, then pick one from your thumbs-up spot for free-choice time. Where does a card go when you say 'I like that'?",
      choices: ["The thumbs-down spot", "Next to the choice board", "The thumbs-up spot"],
      correct: 2,
      rubric: {
        what: "sorts familiar activity cards under thumbs-up or thumbs-down to show their own likes and dislikes and picks a liked activity from the choice board",
        notYet: "Places cards on one spot without looking at them, or leaves the cards and the choice board untouched.",
        partly: "Sorts the cards after the adult asks 'Do you like this?' for each one, or sorts them but picks from the board at random.",
        yes: "Sorts every card to a spot with a clear thumb or word for each, and picks a free-choice activity that sits on their thumbs-up spot.",
      },
    },
  },
  "aivo.sel.k.sort-situation-feelings": {
    materials: "four feeling faces (happy, sad, scared, mad), situation cards (lost teddy, birthday cake, thunder boom, grabbed crayon) and Gus the Goat puppet",
    teach:
      "Things that happen can bring feelings with them. Here are four feeling faces: happy with a big smile, sad with a turned-down mouth, scared with wide eyes, and mad with scrunched eyebrows. Here is a situation card: Gus the Goat lost his teddy bear and cannot find it anywhere. Losing something you love usually goes with the sad face, so I put the lost-teddy card under sad. Here is another: Gus sees a birthday cake with candles just for him. That usually goes with the happy face. Hearing a sudden thunder boom usually goes with the scared face. We look at what happened and find the face that usually comes with it.",
    guided: {
      prompt: "Here is the thunder card: a big boom shakes the windows and Gus jumps. Which feeling face does the thunder card usually go under?",
      choices: ["Happy", "Sad", "Scared"],
      correct: 2,
      hint: "Gus jumped at the sudden boom. Which face has wide eyes?",
    },
    practice: {
      prompt: "Gus was drawing and another goat grabbed his red crayon right out of his hoof. Which feeling face usually goes with this card?",
      choices: ["Mad", "Scared", "Happy"],
      correct: 0,
    },
    sort: {
      prompt: "Put each situation card under the feeling face it usually goes with.",
      pairs: [
        ["Cannot find teddy anywhere", "Sad face"],
        ["Birthday cake with candles", "Happy face"],
        ["Sudden thunder boom", "Scared face"],
        ["Crayon grabbed away", "Mad face"],
      ],
    },
    check: {
      prompt: "I act it out: I open a present, gasp, and hug a brand-new puppy. Which feeling symbol matches what I acted out?",
      choices: ["Sad", "Happy", "Mad"],
      correct: 1,
    },
    reteach:
      "Let's make the faces with our own faces first. Smile big: that is happy. Turn your mouth down: that is sad. Open your eyes wide: that is scared. Scrunch your eyebrows: that is mad. Now I tell a story slowly. Gus lost his teddy. Make the face that usually goes with losing something. Mouth down? Sad. Put the card under sad. Gus sees his birthday cake. Make the face. Big smile? Happy. Put the card under happy. Face first, then card. You make the face for the thunder card.",
    transfer: {
      setting: "at the grocery store",
      prompt: "At the grocery store Gus turns around and cannot see his dad anywhere in the long aisle. Which feeling face usually goes with being alone in a big store?",
      choices: ["Scared", "Happy", "Mad"],
      correct: 0,
    },
    show: {
      prompt: "Here are four new situation cards. Put each under the face it usually goes with. A friend shares an ice cream cone with Gus: which face does that card usually go under?",
      choices: ["Mad", "Scared", "Happy"],
      correct: 2,
      rubric: {
        what: "places situation cards under the feeling face that usually goes with each one and picks the matching feeling symbol for an acted-out or described situation",
        notYet: "Places cards under faces without looking at the situation, or holds the cards and does not place them.",
        partly: "Places most cards after the adult retells the situation slowly, or matches the acted scene only after the adult makes the face.",
        yes: "Places each situation card under a fitting face and picks the matching symbol for the acted scene without any retelling.",
      },
    },
  },
  "aivo.sel.k.stay-with-choice": {
    materials: "a choice board with four center pictures, a red visual timer, a clothespin marker and Theo Turtle puppet",
    teach:
      "At center time we pick one activity and stay with it until the timer is done. Watch Theo Turtle. The choice board shows blocks, art, books and sand. Theo thinks, then clips his clothespin on the art picture. That is his choice. The red timer starts; the red part gets smaller and smaller as the time goes by. Theo sits at the art table and paints. He sees his friend at the blocks and thinks blocks look fun, but Theo looks at the timer: still red. So he keeps painting. When the red is all gone, Theo can pick again. Pick, clip, stay until the red is gone.",
    guided: {
      prompt: "Theo clipped his clothespin on the sand picture and is digging at the sand table. The timer still shows a lot of red. A friend calls 'Theo, come to the blocks!' What does Theo do?",
      choices: ["Walks over to the blocks to have a look", "Keeps digging at the sand table until the red is gone", "Moves his clothespin to the blocks picture"],
      correct: 1,
      hint: "Look at the timer. Is there still red? Then Theo stays where his clothespin is.",
    },
    practice: {
      prompt: "In the middle of center time the teacher asks Theo, 'Which center did you pick today?' Theo clipped his clothespin on books. What does Theo show or say?",
      choices: ["Points to the books picture on the choice board", "Points to the timer", "Points to the blocks where his friend is"],
      correct: 0,
    },
    sort: {
      prompt: "Match each moment of center time to what Theo does.",
      pairs: [
        ["Timer has not started yet", "Clip the clothespin on one picture"],
        ["Timer still shows red", "Stay at the chosen center"],
        ["Timer has no red left", "Time to pick again"],
        ["Teacher asks which center you chose", "Point to your clipped picture"],
      ],
    },
    check: {
      prompt: "Theo picked art and painted for a while. Now the red on the timer is completely gone. What can Theo do now?",
      choices: ["Keep painting because the timer does not matter", "Go to the choice board and clip a new picture if he wants", "Ask the teacher to add more red to the timer"],
      correct: 1,
    },
    reteach:
      "Let's try a very short turn so the timer is easy to watch. Look at the board: blocks, art, books, sand. Touch the one you want. Clip your clothespin on it. Say its name with me. Now I set the timer with just a little red. Go to your center and stay. I will stand next to you. Every little while, look at the timer: red means stay. When you see no red, I will say 'red is gone' and you may come back and pick again. Your clothespin tells everyone what you picked. Now you clip your clothespin.",
    transfer: {
      setting: "at the library",
      prompt: "At the library the choice board shows the puzzle table, the puppet corner and the listening chairs. You clip the puppet corner. Halfway through, the puzzles look fun and the timer still shows red. What do you do?",
      choices: ["Carry the puppet over to the puzzle table", "Stay in the puppet corner until the red is gone", "Move the clothespin to the puzzles"],
      correct: 1,
    },
    show: {
      prompt: "Clip your clothespin on one center and start the timer. While the red is showing, I will ask what you picked. Which picture shows sticking with your choice?",
      choices: ["A child at a different center from their clothespin", "A child standing at the choice board the whole time", "A child at the center that matches their clothespin while the timer is red"],
      correct: 2,
      rubric: {
        what: "picks a center from the choice board and stays with it until the visual timer ends, naming or showing the choice when asked mid-session",
        notYet: "Moves between centers while the timer shows red, or cannot show which picture is clipped when asked.",
        partly: "Returns to the chosen center after one adult reminder, or shows the choice only after the adult points to the board.",
        yes: "Clips a choice, stays at that center until the red is gone, and points to or names the choice when asked, with no reminders.",
      },
    },
  },
  "aivo.sel.k.switch-on-signal": {
    materials: "a wind chime, a blinking lamp, a visual timer, a play-dough tub with lid and Daisy Dog puppet",
    teach:
      "When the clean-up signal comes, we stop, we put things away, and we go to the next place. Our signal is the wind chime and the blinking lamp. Watch Daisy Dog at the play-dough table. Ding goes the chime, and the lamp blinks. Daisy stops rolling her dough. She does not finish her snake. She puts the dough in the tub, presses the lid on, and sets the tub on the shelf while the timer counts down. Then Daisy walks to the carpet, which is the next place, and sits down. Signal, stop, put away, walk to the next place.",
    guided: {
      prompt: "Daisy is in the middle of rolling a long play-dough snake. Ding goes the chime and the lamp blinks. What does Daisy do first?",
      choices: ["Finishes the snake and then stops", "Stops rolling and picks up the dough tub", "Walks to the carpet carrying the snake"],
      correct: 1,
      hint: "The signal means stop right now, even in the middle. What goes in the tub?",
    },
    practice: {
      prompt: "The timer is running and the play dough is in the tub with the lid on. Where does Daisy put the tub before she goes to the carpet?",
      choices: ["On the shelf where the tubs live", "On the carpet next to her spot", "Under the play-dough table"],
      correct: 0,
    },
    sort: {
      prompt: "Match each thing Daisy does to its part of clean-up time.",
      pairs: [
        ["Hears the chime and sees the lamp blink", "Stop what you are doing"],
        ["Dough into the tub, lid on", "Put things away"],
        ["Tub onto the shelf", "Put things away"],
        ["Walk to the carpet and sit", "Go to the next place"],
      ],
    },
    check: {
      prompt: "Daisy put her tub away and the timer is almost done. The teacher is on the carpet with a book. Where does Daisy go now?",
      choices: ["Back to the play-dough table to start a new snake", "To the sink to wash the tub", "To the carpet to sit for story time"],
      correct: 2,
    },
    reteach:
      "Let's practice with our bodies before any real toys. I will ring the chime. When you hear it, freeze like a statue and put your hands on your head. Ring. Freeze! Good, that is stop. Now I give you one block to hold. Ring. Freeze, then walk the block to the basket and drop it in. That is put away. Now ring, freeze, block in the basket, walk to the carpet square and sit. That is go to the next place. Three moves: stop, put away, go. Now you listen for the chime and show me stop.",
    transfer: {
      setting: "in the music room",
      prompt: "In the music room the signal is different: the teacher claps three times and the lights flick off and on. You are shaking a tambourine. The claps come and the lights flick. What do you do?",
      choices: ["Shake the tambourine until the song ends", "Stop, hang the tambourine on its hook, and walk to the line", "Hand the tambourine to a friend and keep dancing"],
      correct: 1,
    },
    show: {
      prompt: "You are playing at the water table. I will give the clean-up signal and start the timer. Which picture shows the right order?",
      choices: ["Stop, pour the water out and put the cups in the bin, walk to the carpet", "Walk to the carpet first, then come back for the cups", "Keep pouring until the timer ends, then clean up"],
      correct: 0,
      rubric: {
        what: "stops the activity at the clean-up signal, puts materials away while the timer runs, and moves to the next area with no more than one reminder",
        notYet: "Keeps playing after the signal, or leaves the materials out and goes to the next area.",
        partly: "Stops and puts away after one reminder, or puts away on their own but needs a second reminder to move to the next area.",
        yes: "Stops at the signal, puts the materials away before the timer ends, and moves to the next area with at most one reminder.",
      },
    },
  },
  "casel.k2.social_awareness.perspective": {
    materials: "Lila and Max puppets, four feeling cards (happy, sad, mad, surprised), a tabletop block tower and a paper kite",
    teach:
      "A friend's face and body can tell us how they feel. Look at my face: eyebrows scrunched down, lips pressed tight, arms crossed. That is what mad usually looks like. Now look: shoulders drooping, head down, mouth turned down. That is what sad usually looks like. Watch this scene. Lila builds a tall block tower. Max turns around and his elbow knocks it down by accident. Lila's eyebrows scrunch and she stamps her foot. How does Lila feel? I look at her face and body and I pick the mad card. We watch the face, we watch the body, then we pick the feeling card.",
    guided: {
      prompt: "Watch this scene: Max's paper kite flies up and gets stuck in a tree. Max's shoulders droop and he looks down at the ground. Which feeling card fits Max?",
      choices: ["Sad", "Surprised", "Happy"],
      correct: 0,
      hint: "Look at Max's shoulders and where his eyes are looking. Are they up or down?",
    },
    practice: {
      prompt: "In our circle-time feelings game, your classmate Jonah is bouncing on his toes, his eyes are wide and his mouth is open in an O. A box with a bow just appeared in front of him. Which card matches Jonah's face?",
      choices: ["Sad, with head down", "Mad, with crossed arms", "Surprised"],
      correct: 2,
    },
    sort: {
      prompt: "Match each face and body clue to the feeling it usually shows.",
      pairs: [
        ["Scrunched eyebrows and crossed arms", "Mad"],
        ["Drooping shoulders and head down", "Sad"],
        ["Big smile and bouncing on toes", "Happy"],
        ["Wide eyes and mouth in an O", "Surprised"],
      ],
    },
    check: {
      prompt: "Watch: Lila finds her lost mitten in Max's cubby. She jumps up, grins, and hugs the mitten. Which feeling face fits Lila now?",
      choices: ["Happy", "Mad", "Surprised"],
      correct: 0,
    },
    reteach:
      "Let's be face detectives and look at one part at a time. I will make a face and freeze. First, look only at my eyebrows. Down and scrunched? That is a mad clue. Up high? That is a surprised clue. Next, look only at my mouth. Turned down? Sad clue. Big smile? Happy clue. Last, look at my body. Arms crossed, shoulders drooping, or bouncing? Each one is a clue. Put the clues together and pick the card. Now I make a new face. You look at my eyebrows first and tell me the clue.",
    transfer: {
      setting: "at the bus stop",
      prompt: "At the bus stop a girl you do not know is standing very still, hugging her backpack tight, with her mouth turned down and her eyes wet. Which feeling card fits what you see?",
      choices: ["Surprised, eyes wide", "Sad", "Happy and smiling"],
      correct: 1,
    },
    show: {
      prompt: "In the circle, one classmate will make a feeling face and body with no words. Look, then hold up the card that matches. Your classmate crosses her arms, scrunches her eyebrows, and stamps once. Which card do you hold up?",
      choices: ["Happy, smiling big", "Sad, head down", "Mad"],
      correct: 2,
      rubric: {
        what: "matches a feeling card to a classmate's real face and body during a circle-time game and picks the feeling face that fits a character after a short acted scene",
        notYet: "Holds up a card without looking at the classmate or the scene, or names their own feeling instead of the other person's.",
        partly: "Picks the fitting card after the adult points out one clue, such as the eyebrows or the shoulders.",
        yes: "Looks at the face and body, holds up the fitting card for both the classmate and the acted scene without any clue from the adult.",
      },
    },
  },
};
