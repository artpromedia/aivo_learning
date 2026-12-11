// Discussion prompts for families. The tutor registry owns names and subjects.
interface Activity {
  group: 1 | 2 | 3 | 4;
  title: string;
  body: string;
  question: string;
  hint: string;
}

export const activities: Readonly<Partial<Record<string, Activity>>> = {
  nova: {
    group: 1,
    title: "How can we share a sandwich fairly?",
    body: "Imagine two children sharing a sandwich. Ask your child to draw a line where they would cut it so both children get the same amount.",
    question: "How could we check that each piece is half?",
    hint: "Fold a paper rectangle along the proposed cut. If the two parts line up exactly, you have found one way to make equal shares.",
  },
  sage: {
    group: 2,
    title: "What gave the ending away?",
    body: "Read this short scene together. “Ari packed a towel. Sand slipped out of one shoe. A wave rolled over the last footprints.” Ask where Ari might be.",
    question: "Which words helped you decide?",
    hint: "Invite your child to underline two clues. “Sand” and “wave” together make the beach a stronger guess than either clue alone.",
  },
  spark: {
    group: 1,
    title: "Where did the puddle go?",
    body: "After a rain shower, notice a puddle from a window. Sketch its outline, then look again later in the day.",
    question: "Which changes can we see and which are guesses?",
    hint: "A smaller outline is something you can observe. Evaporation is one possible explanation. Ask whether the water could have drained away too.",
  },
  chrono: {
    group: 4,
    title: "Which photo was taken first?",
    body: "Consider two pictures of the same street. One shows a sapling beside a new bench. The other shows a tall tree shading a worn bench.",
    question: "What would help us put the photographs in order?",
    hint: "Look for changes to the same objects, then check a date or caption. A clue about age can support a guess without settling it.",
  },
  pixel: {
    group: 1,
    title: "Can a robot follow your directions?",
    body: "Draw three squares in a row and place a counter on the first one. Write a set of instructions to move it to the last square.",
    question: "What happens if we follow those instructions exactly?",
    hint: "Try “move right one square” twice. Then see if your child can express those two moves with one repeat instruction.",
  },
  echo: {
    group: 2,
    title: "How would you ask for a turn?",
    body: "Imagine that someone else is using the last blue marker. Invite your child to choose a way to ask for it. A gesture, a drawing or a few words can work.",
    question: "How will the other person know which marker you mean?",
    hint: "Point to the marker or add the word “blue.” Take turns being the person who asks and the person who replies.",
  },
  harmony: {
    group: 3,
    title: "What could a friend say next?",
    body: "Two friends want to choose the next game. One suggests tag and the other would rather draw. Think of one thing each friend could say.",
    question:
      "How could they check that both people are comfortable with a plan?",
    hint: "Try a question such as “Would you like to draw first and play tag later?” Give each friend a chance to suggest a different plan.",
  },
  atlas: {
    group: 4,
    title: "How could someone find the library?",
    body: "Draw a map of an imaginary town with a library, a school and a park. Choose one as a starting place and trace a route to the library.",
    question: "Which landmark tells the traveler when to turn?",
    hint: "Exchange maps and follow the directions. Add a symbol or label wherever the traveler had to guess.",
  },
  cadence: {
    group: 4,
    title: "Can you spot the missing beat?",
    body: "Draw four boxes. Put a dot in the first, second and fourth boxes. Move a finger across all four at a steady pace, tapping only the dots.",
    question: "Where does the quiet beat belong?",
    hint: "Keep moving through the empty third box. Try shifting the empty box to the end and compare the rhythms.",
  },
  vigor: {
    group: 3,
    title: "How can a game include everyone?",
    body: "Imagine a game where players pass an object around a circle. Invite your child to design a version that can be played while seated.",
    question: "What could a player do instead of throwing?",
    hint: "Consider rolling, sliding or handing over a soft object. Ask each player which option would work for them.",
  },
  lingua: {
    group: 2,
    title: "How many ways can we say hello?",
    body: "Ask someone which greeting they use with a friend and which they use with an unfamiliar adult. Write the two greetings side by side.",
    question: "What changes when the person you greet changes?",
    hint: "Compare the words, the gesture and the situation. If your family uses another language, invite someone to share a greeting in it.",
  },
  forge: {
    group: 1,
    title: "Can one fold change a bridge?",
    body: "Span a short space between two books with a sheet of paper. Place one paper clip in the middle. Fold the sheet into a fan and try again.",
    question: "What needs to stay the same for a fair comparison?",
    hint: "Use the same sheet, the same gap and the same paper clip. Compare how far the paper bends in each trial.",
  },
  compass: {
    group: 3,
    title: "What should go in the bag first?",
    body: "Imagine packing for a day at the park. Ask your child to make a short list and put the items in the order they would pack them.",
    question: "Which item will you want to reach first?",
    hint: "Work back from that first need. An item you need right away might be the last one you pack.",
  },
  muse: {
    group: 4,
    title: "Can a line look like a sound?",
    body: "Choose two sounds, such as a ticking clock and a splash. Draw a different line for each one without drawing the objects.",
    question: "What made you choose a smooth line or a sharp one?",
    hint: "Compare the spacing and direction of the marks. Let your child explain the choices before you guess the sounds.",
  },
};
