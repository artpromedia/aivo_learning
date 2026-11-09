import { SAGE_INFORMATION_TEXTS } from "./sage-content-information.js";
import { sageFable } from "./sage-content-fables.js";

export type SageGradeBand = "K-2" | "3-5" | "6-8" | "9-12";
export interface SagePassage { title: string; sentences: string[] }
export interface SageReadingText {
  id: string; band: SageGradeBand; passage: SagePassage; second: SagePassage;
  inference: string; theme: string; genre: "literary" | "informational"; term?: { word: string; sentence: number }; fable?: SagePassage;
}

function text(band: SageGradeBand, id: string, title: string, sentences: string[], second: string[], inference: string, theme: string): SageReadingText {
  return { id, band, genre: "literary", passage: { title, sentences }, second: { title: `${title}: another account`, sentences: second }, inference, theme, fable: sageFable(id) };
}

export const SAGE_LITERARY_TEXTS: readonly SageReadingText[] = [
  text("K-2", "water", "Water for the seeds", [
    "The soil was dry, and the seeds needed water.",
    "Lee used a small cup because the big jug spilled.",
    "The water reached the seeds.", "Lee wore a green cap.",
    "“I like the little cup best,” said Lee.", "A small tool helped Lee water the seeds."
  ], ["The small cup helped me water my pot.", "It took many trips to fill the big pot.", "I like my yellow pot best."], "Lee can change a plan when a tool does not work.", "Try another way when a plan does not work."),
  text("K-2", "books", "A shelf we can reach", [
    "The books were high, and Jo could not reach them.",
    "Jo moved some books because the low shelf was empty.",
    "Now Jo could pick a book alone.", "The shelf had a blue edge.",
    "“This is my best shelf,” said Jo.", "A low shelf made the books easy to reach."
  ], ["I can reach the books on the low shelf.", "I still need help with the books up high.", "I like books with red covers."], "Jo wants to choose a book without help.", "A small change can help someone join in."),
  text("K-2", "bridge", "A bridge for the toy", [
    "The toy fell, and its paper bridge bent.",
    "Ari folded the paper because flat paper bent too much.",
    "The toy stayed on the folded bridge.", "The toy had black wheels.",
    "“Our bridge is great,” said Ari.", "Folding the paper helped the bridge hold a toy."
  ], ["The folded paper held my small toy.", "My big toy was too heavy for it.", "The small toy is my favorite."], "Ari learns from a bridge that fails.", "Trying a new shape can solve a problem."),
  text("K-2", "sign", "A sign at the gate", [
    "The gate was shut, and visitors could not find the path.",
    "Sam drew an arrow because the path went round the gate.",
    "The visitors found the open path.", "Sam used a thick pen.",
    "“I love our new sign,” said Sam.", "An arrow helped visitors find the open path."
  ], ["The arrow showed me the open path.", "I could not see the sign from far away.", "I like the thick pen."], "Sam notices what visitors need.", "A clear clue can help other people."),
  text("3-5", "garden", "Testing a garden channel", [
    "The garden beds were dry, although water pooled beside the tap.",
    "Nia dug a shallow channel because the water needed a route to the beds.",
    "Water reached three beds during the next test.", "Nia left her striped gloves by the tap.",
    "“This is the finest garden anywhere,” Nia said.", "A channel redirected unused water to the dry garden beds."
  ], ["The channel watered the three nearest beds.", "The bed at the far fence stayed dry.", "I prefer the flowers by the fence."], "Nia tests a solution rather than abandoning the garden.", "Observation and a changed plan can solve a practical problem."),
  text("3-5", "map", "Mapping the quiet route", [
    "The old map was short, but its route passed a noisy building site.",
    "Omar marked a side street because the class needed a quieter walk.",
    "The class reached the library without passing the machines.", "Omar carried a purple notebook.",
    "“No other walk could be better,” Omar said.", "Changing the map gave the class a quieter route to the library."
  ], ["The side street was quiet when our group walked there.", "The route took longer than the old one.", "I like the trees on that street."], "Omar values the group's needs more than the shortest distance.", "A useful plan considers the people who will use it."),
  text("3-5", "stage", "Making the stage heard", [
    "The audience missed the lines, even though the actors knew every word.",
    "Mina moved the chairs closer because the back row could not hear.",
    "Listeners in the new back row repeated the final line accurately.", "Mina taped a silver star to the curtain.",
    "“Our play is the best in town,” Mina said.", "Moving the audience closer made the actors easier to hear."
  ], ["I heard the lines after the chairs moved closer.", "People outside the room still could not hear them.", "I liked the silver star most."], "Mina responds to feedback instead of blaming the audience.", "Listening to others can reveal a better solution."),
  text("3-5", "ramp", "Finding a smoother entrance", [
    "The cart stopped at the step, although the entrance was open.",
    "Dev tested a small ramp because the wheels could not climb the step.",
    "The cart rolled through the entrance on the ramp.", "A square clock hung beside the entrance.",
    "“Our entrance looks wonderful now,” Dev said.", "A ramp helped the wheeled cart cross the step."
  ], ["The ramp helped our light cart cross the step.", "We have not tested it with a heavier cart.", "I like the clock near the door."], "Dev checks a design by trying it with a cart.", "A design should be tested against the problem it is meant to solve."),
  text("6-8", "lantern", "The lantern in the shed", [
    "Mara reached the dark shed, but her little brother would not enter.",
    "Mara set a lantern by the door because he could not see the stepping stones.",
    "Her brother followed the lit stones and carried the lost basket home.", "A green ribbon hung from the basket.",
    "“That light was a bridge for me,” her brother said.", "Mara found a way to help her brother cross a frightening space."
  ], ["The lantern helped me see the path.", "I still did not want to enter the far corner alone.", "I liked the ribbon on the basket."], "Mara notices what her brother needs rather than mocking his fear.", "Helping begins with understanding another person's difficulty."),
  text("6-8", "kite", "The borrowed kite", [
    "Tomas held a torn kite, while his friend waited at the gate for its return.",
    "Tomas showed her the tear because hiding it would make his promise hollow.",
    "They sat on the gate step and repaired the kite together.", "The kite's tail had three yellow bows.",
    "“I would rather have an honest friend than a perfect kite,” she said.", "Admitting the damage gave Tomas and his friend a chance to repair more than paper."
  ], ["Tomas told me what had happened.", "I still needed time before I would lend the kite again.", "Yellow bows are my favorite."], "Tomas values his friend's trust more than avoiding embarrassment.", "Honesty can begin a repair without instantly restoring trust."),
  text("6-8", "bell", "The silent bell", [
    "Lina waited below the tower, yet the bell that marked her father's return stayed silent.",
    "Lina climbed to the lookout because waiting by the tower told her nothing about the road.",
    "From the window she saw his cart moving slowly through the mud.", "A dusty feather lay on the window ledge.",
    "“That road is a ribbon that never ends,” Lina whispered.", "Looking beyond the silent bell helped Lina understand the delay."
  ], ["Lina could see the cart coming home.", "She could not tell from the tower whether its wheel was damaged.", "I prefer the view from the upper window."], "Lina seeks evidence rather than assuming the worst from silence.", "An absent signal can have more than one explanation."),
  text("6-8", "mask", "Behind the painted mask", [
    "Ren knew every line, but froze when the rehearsal audience turned toward him.",
    "Ren asked to begin behind a mask because its painted face made him feel less exposed.",
    "By the final scene he had lifted the mask and finished his speech.", "The mask had a silver rim.",
    "“The mask was my doorway, not my hiding place,” Ren said.", "A temporary support helped Ren begin a performance he later completed without it."
  ], ["The mask helped Ren begin speaking.", "He still wanted it nearby at the next rehearsal.", "The silver rim looked lovely."], "Ren uses support deliberately while building confidence.", "Accepting a support can make a difficult beginning possible."),
  text("9-12", "ledger", "The unwritten name", [
    "Iris finished the commemorative ledger, although one worker's name remained in the margin.",
    "Iris reopened the binding because a polished tribute that excluded him felt dishonest.",
    "At dawn she carried an unfinished ledger with his name written beside the others.", "The binding thread was dark blue.",
    "“A beautiful silence is still a silence,” Iris told the waiting committee.", "Iris chose an incomplete but more honest tribute over a finished omission."
  ], ["Iris added the missing worker's name.", "The new page still left several dates uncertain.", "I admired the blue binding thread."], "Iris places inclusion above the appearance of a flawless account.", "An honest account may require accepting visible incompleteness."),
  text("9-12", "letter", "The letter left open", [
    "Nadia had sealed the accusation, but the empty chair across from her unsettled its certainty.",
    "Nadia broke the seal because she had described a silence without asking what it meant.",
    "She replaced the accusation with a question and left the letter open on the desk.", "Rain tapped against the narrow window.",
    "“My certainty was a locked room,” Nadia said to the empty chair.", "Nadia exchanged the comfort of a settled judgment for the risk of asking."
  ], ["Nadia changed her accusation into a question.", "She had not yet received an answer that would resolve the dispute.", "I liked the sound of rain in the room."], "Nadia recognizes the limits of her interpretation of another person's silence.", "Questioning one's certainty need not mean abandoning the search for truth."),
  text("9-12", "threshold", "At the threshold", [
    "Soren held the winning design, yet paused outside the workshop where his partner waited.",
    "Soren crossed out his sole signature because the strongest feature had begun as her suggestion.",
    "He entered carrying a proposal that named them both, unsure how she would receive it.", "Sawdust covered the brass door handle.",
    "“A prize can cast a long shadow,” Soren thought.", "Soren acknowledged shared authorship before knowing whether recognition would bring reconciliation."
  ], ["Soren added his partner's name to the proposal.", "Her response and the future of their partnership were still unknown.", "I preferred the workshop's brass handle."], "Soren accepts responsibility without treating recognition as a guaranteed repair.", "A responsible action does not entitle its author to forgiveness."),
  text("9-12", "tide", "The drawing at low tide", [
    "Asha completed the harbor drawing, while the departing tide exposed a broken stair she had omitted.",
    "Asha returned to the paper because her graceful outline concealed the place where people stumbled.",
    "She drew the damaged stair through the smooth curve and kept the torn edge of the sheet.", "A rusted ring lay beside her charcoal.",
    "“The harbor deserves more than my prettiest line,” Asha said.", "Asha allowed an inconvenient detail to disturb a pleasing but incomplete image."
  ], ["Asha included the damaged stair in her drawing.", "The drawing could not show every danger concealed at high tide.", "I liked the sweep of the original curve."], "Asha revises her aesthetic choice when it hides a consequential detail.", "Representation carries responsibilities beyond producing a pleasing surface."),
];

export const SAGE_READING_TEXTS: readonly SageReadingText[] = [...SAGE_LITERARY_TEXTS, ...SAGE_INFORMATION_TEXTS];

export interface SageMeaningText {
  id: string; band: SageGradeBand; word: string; meaning: string; literal: string; opposite: string;
  passage: SagePassage; clue: string;
}
function meaning(band: SageGradeBand, id: string, word: string, sense: string, literal: string, opposite: string, sentence: string, other: string): SageMeaningText {
  return { id, band, word, meaning: sense, literal, opposite, clue: sense, passage: { title: `Two uses of ${word}`, sentences: [sentence, other, `Here, ${opposite} contrasts with ${sense}.`] } };
}
export const SAGE_MEANING_TEXTS: readonly SageMeaningText[] = [
  meaning("K-2", "bright", "bright", "clever", "full of light", "foolish", "Jo had a bright idea, a clever way to fix the toy.", "The bright lamp was full of light."),
  meaning("K-2", "warm", "warm", "kind", "giving off heat", "unkind", "The warm welcome was kind and made Lee feel at home.", "The warm cup was giving off heat."),
  meaning("K-2", "sharp", "sharp", "quick to notice", "having a cutting edge", "slow to notice", "Ari was sharp, quick to notice the lost key.", "Having a cutting edge makes a blade sharp."),
  meaning("K-2", "sweet", "sweet", "pleasant", "tasting of sugar", "unpleasant", "Sam's sweet song was pleasant to hear.", "Sweet food is food tasting of sugar."),
  meaning("3-5", "flexible", "flexible", "willing to change", "easy to bend", "unwilling to change", "Nia was flexible, willing to change her plan after the first test.", "The flexible strip was easy to bend."),
  meaning("3-5", "solid", "solid", "reliable", "firm rather than liquid", "unreliable", "Omar offered solid advice, reliable because he had walked both routes.", "The solid wax was firm rather than liquid."),
  meaning("3-5", "open", "open", "willing to listen", "not shut", "unwilling to listen", "Mina was open, willing to listen to the audience's suggestions.", "The open door was not shut."),
  meaning("3-5", "steady", "steady", "dependable", "not shaking", "undependable", "Dev was a steady partner, dependable during every trial.", "The steady table was not shaking."),
  meaning("6-8", "resilient", "resilient", "able to recover", "springing back into shape", "unable to recover", "The resilient team was able to recover after losing its first records.", "The resilient foam was springing back into shape."),
  meaning("6-8", "transparent", "transparent", "easy to examine", "allowing light through", "hard to examine", "The transparent process was easy to examine through its published notes.", "The transparent panel was allowing light through."),
  meaning("6-8", "balanced", "balanced", "considering different views", "not tipping over", "ignoring different views", "The balanced account was considering different views before reaching a judgment.", "The balanced tray was not tipping over."),
  meaning("6-8", "grounded", "grounded", "supported by evidence", "resting on the ground", "unsupported by evidence", "The grounded conclusion was supported by evidence from repeated visits.", "The grounded boat was resting on the ground."),
  meaning("9-12", "robust", "robust", "well supported", "physically strong", "poorly supported", "The robust inference was well supported across independent samples.", "The robust frame was physically strong."),
  meaning("9-12", "nuanced", "nuanced", "sensitive to fine distinctions", "having subtle shades", "ignoring fine distinctions", "The nuanced judgment was sensitive to fine distinctions between the sources.", "Having subtle shades makes this color nuanced, not flat."),
  meaning("9-12", "coherent", "coherent", "logically connected", "holding together physically", "logically disconnected", "The coherent argument was logically connected from premise to conclusion.", "The coherent material was holding together physically."),
  meaning("9-12", "rigorous", "rigorous", "carefully tested", "strictly enforced", "loosely tested", "The rigorous analysis was carefully tested against alternative explanations.", "The rigorous rule was strictly enforced at every entrance."),
];

export function sageGradeBand(grade?: string): SageGradeBand {
  const n = Number(grade);
  return !grade ? "3-5" : !Number.isFinite(n) || n <= 2 ? "K-2" : n <= 5 ? "3-5" : n <= 8 ? "6-8" : "9-12";
}
