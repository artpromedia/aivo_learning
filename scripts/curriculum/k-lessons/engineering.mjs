/**
 * K lesson sources — engineering (k12w2-engineering-k-8, Forge).
 * Authored per skill against the catalogue evidence statements; see README.md.
 */
export const lessons = {
  "aivo.engineering.k.copy-structure-model": {
    materials: "four wooden blocks and the arch picture card",
    teach:
      "Builders look at a picture and make the real thing. Look at this card: it shows an arch made of four blocks. Two blocks stand up like legs, and two blocks lie across the top like a roof. See the opening in the middle? That is where a toy car could drive through. When I build, I look at the card, pick up one block, and put it exactly where the card shows it. Legs first, then the roof. Then I look again to check: does my arch have the same opening as the card?",
    guided: {
      prompt: "Here is the arch card and the two leg blocks, already standing up. Which blocks go on next to finish the arch?",
      choices: ["Two blocks lying flat across the top of the legs", "Two more blocks standing up beside the legs", "One block pushed into the opening in the middle"],
      correct: 0,
      hint: "Look at the top of the card. Are those blocks standing up or lying down?",
    },
    practice: {
      prompt: "Look at this new card. It shows an arch with its legs far apart and a wide opening. Which build matches the card?",
      choices: ["Legs close together with a tiny opening", "Legs far apart with a wide opening and the roof across", "A tall stack of four blocks with no opening"],
      correct: 1,
    },
    sort: {
      prompt: "Match each block card to where it goes in the arch.",
      pairs: [
        ["Standing block on the left", "Left leg"],
        ["Standing block on the right", "Right leg"],
        ["Flat block across the top", "Roof"],
        ["Empty space in the middle", "Opening for the car"],
      ],
    },
    check: {
      prompt: "A friend built this arch: both legs are standing, but the roof block is leaning against one leg and the opening is closed. What does not match the card?",
      choices: ["The legs are the wrong color", "The roof is not across the top and the opening is closed", "There are too many blocks"],
      correct: 1,
    },
    reteach:
      "Let's build it one block at a time with our fingers on the card. Put your finger on the first standing block in the picture. Now pick up a real block and stand it up in the same spot on the table. Finger on the second standing block, pick up a block, stand it up, and leave a gap in between so the car can fit. Finger on the roof block, lay a block across the two legs. Look at the card, look at your arch: same legs, same roof, same opening. Now you try the roof block.",
    transfer: {
      setting: "at the sand table",
      prompt: "At the sand table there is a new card: an arch made of four plastic cups instead of blocks, with two cups standing and two lying across. Which build matches the new card?",
      choices: ["Two cups standing apart with two cups lying across them", "Four cups in a row on the sand", "Two cups stacked on top of each other"],
      correct: 0,
    },
    show: {
      prompt: "Here is the four-block arch card. Build it with your blocks. Which picture shows what your finished arch should look like?",
      choices: ["Two standing legs, two flat blocks across the top, an opening in the middle", "Four blocks in a tower", "Two blocks lying flat side by side"],
      correct: 0,
      rubric: {
        what: "positioned the feet and top of the four-block arch so the opening and positions match the card",
        notYet: "Blocks are placed but the legs or roof do not match the card, or there is no opening.",
        partly: "Legs and opening match the card but the roof is placed only after the adult points to the top of the card.",
        yes: "Legs stand apart, both roof blocks lie across, and the opening matches the card with no adult pointing.",
      },
    },
  },
  "aivo.engineering.k.enclose-toy-animal": {
    materials: "a toy sheep, a pile of blocks and the height size card",
    teach:
      "A fence keeps an animal safe inside. Look at this toy sheep. If I build a fence around it, the fence has to be tall enough that the sheep cannot climb over, and it cannot have gaps the sheep could squeeze through. This size card shows how tall the fence must be: I hold the card next to a fence block, and the block has to reach the line. Then I walk the sheep around the inside of the fence. If the sheep fits through a gap, I add a block to close it.",
    guided: {
      prompt: "The fence is built except for one spot where two blocks are far apart and the sheep can walk right out. What should we do?",
      choices: ["Put a block in the gap so the sheep cannot get out", "Take the sheep out of the fence", "Make the other blocks taller"],
      correct: 0,
      hint: "Walk the sheep to the gap. Does it fit through? Then the gap needs a block.",
    },
    practice: {
      prompt: "Hold the size card next to this fence block. The block only comes up to the middle of the card, not to the line. What does that tell you?",
      choices: ["The block is tall enough", "The block is too short and needs another block on top", "The block is too wide"],
      correct: 1,
    },
    sort: {
      prompt: "Match each fence problem to the fix that makes the sheep safe.",
      pairs: [
        ["A gap the sheep fits through", "Add a block in the gap"],
        ["A block below the line on the size card", "Stack a block on top"],
        ["A whole side with no blocks", "Build that side"],
      ],
    },
    check: {
      prompt: "You walk the sheep all the way around the inside of the fence and it never fits through. Every block reaches the line on the size card. Is the fence finished?",
      choices: ["Yes, no gaps and every block is tall enough", "No, it needs more sheep", "No, the blocks must be laid flat"],
      correct: 0,
    },
    reteach:
      "Let's check the fence two ways, slowly. First way: height. Hold the size card next to the first block and look at the line. Reaches the line? Good. Move to the next block and check it too, all the way around. Second way: gaps. Hold the sheep and walk it along the inside of the fence, touching each block. Wherever the sheep's nose pokes out between blocks, that is a gap. Pick up a block and close it. Now you check two blocks with the card.",
    transfer: {
      setting: "in the dinosaur corner",
      prompt: "In the dinosaur corner you build a pen for a big toy dinosaur with a taller size card. One block reaches the sheep line but not the new dinosaur line. What should you do?",
      choices: ["Stack another block on it until it reaches the dinosaur line", "Leave it, the sheep line is enough", "Take the dinosaur out of the pen"],
      correct: 0,
    },
    show: {
      prompt: "Build a fence around the toy sheep, then check it with the size card and by walking the sheep around inside. Which fence is done?",
      choices: ["Every block reaches the card's line and the sheep cannot fit through any gap", "The fence is tall on one side and open on the other", "The blocks reach the line but there is one wide gap"],
      correct: 0,
      rubric: {
        what: "built a fence around the toy and checked height with the size card and gaps with the toy",
        notYet: "Builds blocks near the toy but does not use the card or walk the toy around to check.",
        partly: "Checks height or gaps on their own, and does the other check after the adult hands them the card or the toy.",
        yes: "Checks every section with the card and walks the toy around, closing any gap, without being told to check.",
      },
    },
  },
  "aivo.engineering.k.pick-steady-base": {
    materials: "two bases (a wide block and a narrow block), a two-block top, a tray and the steady-base card",
    teach:
      "A tower needs a steady base so it does not fall when the ground moves. Here is the same two-block top on two different bases: one base is wide and flat, one base is narrow and tall. I put each tower on the tray and mark where it stands with a chalk circle. Then a grown-up tips the tray very gently, like a tiny earthquake. Watch: the tower on the wide base stays inside its circle. The tower on the narrow base slides or tips over. The base that keeps the tower in its circle is the steady base, and I put the steady-base card next to it.",
    guided: {
      prompt: "The grown-up tilts the tray. The tower on the wide block stays in its circle. The tower on the narrow block slides out of its circle. Where does the steady-base card go?",
      choices: ["Next to the wide block that stayed in its circle", "Next to the narrow block that slid", "In the middle of the tray"],
      correct: 0,
      hint: "Which tower is still inside its chalk circle?",
    },
    practice: {
      prompt: "This time the two bases are a flat book and a round ball, with the same two-block top. After the gentle tilt, the tower on the book stayed and the tower on the ball rolled away. Which base was steady?",
      choices: ["The round ball", "The flat book", "Neither, both moved"],
      correct: 1,
    },
    sort: {
      prompt: "Match what happened on the tray to what it tells us about the base.",
      pairs: [
        ["Tower stays inside its circle", "Steady base"],
        ["Tower slides out of its circle", "Not steady"],
        ["Tower tips over", "Not steady"],
      ],
    },
    check: {
      prompt: "Before the tilt, a friend says the tall narrow base is the steady one because it looks strong. What is the fair way to find out?",
      choices: ["Agree because it looks strong", "Tilt the tray gently and see which tower stays in its circle", "Pick the base that is the prettiest color"],
      correct: 1,
    },
    reteach:
      "Let's test one tower at a time so it is easy to see. Put the wide base on the tray and draw its circle. Add the two-block top. The grown-up tilts the tray a tiny bit. Is the tower still in its circle? Say stayed. Now take it off. Put the narrow base in a circle, add the same top, tilt. Did it slide or tip? Say moved. Stayed means steady, moved means not steady. Put the steady-base card by the one that stayed. Now you put the top on the wide base for the test.",
    transfer: {
      setting: "on the carpet",
      prompt: "On the carpet, you test a paper cup standing up and the same cup lying on its side as bases for a small block, with a gentle push instead of a tray. The standing cup stays; the sideways cup rolls. Which base is steady?",
      choices: ["The cup standing up", "The cup lying on its side", "Both are steady"],
      correct: 0,
    },
    show: {
      prompt: "The grown-up set up two towers with the same top on two different bases and tilted the tray. Watch, then place the steady-base card. Which base gets the card?",
      choices: ["The base whose tower stayed in its marked circle", "The base whose tower slid out of its circle", "Whichever base is taller"],
      correct: 0,
      rubric: {
        what: "matched the steady-base card to the base whose tower stayed in its marked position after the tilt",
        notYet: "Places the card before the tilt, or next to the base that moved.",
        partly: "Places the card correctly after the adult asks which tower is still in its circle.",
        yes: "Watches the tilt and places the card next to the base that stayed, with no question from the adult.",
      },
    },
  },
};
