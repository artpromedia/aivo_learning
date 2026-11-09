export type SageGradeBand = "K-2" | "3-5" | "6-8" | "9-12";
export interface SagePassage { title: string; sentences: string[] }
export interface SageReadingText {
  id: string; band: SageGradeBand; passage: SagePassage; second: SagePassage;
  inference: string; theme: string;
}

function text(band: SageGradeBand, id: string, title: string, sentences: string[], second: string[], inference: string, theme: string): SageReadingText {
  return { id, band, passage: { title, sentences }, second: { title: `${title}: another account`, sentences: second }, inference, theme };
}

export const SAGE_READING_TEXTS: readonly SageReadingText[] = [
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
  text("6-8", "habitat", "Revising a habitat survey", [
    "The habitat survey recorded few insects, despite reports of busy evening activity.",
    "The team added dusk visits because its original observations ended at noon.",
    "The revised log included insects absent from the midday records.", "The recorder used a blue folder.",
    "“Our survey must be the most impressive,” one volunteer remarked.", "Changing observation times revealed a limit in the original habitat survey."
  ], ["Dusk visits added observations to our log.", "We still lack observations from rainy evenings.", "I find evening fieldwork more enjoyable."], "The team is willing to question its sampling method.", "A missing result may reflect a method's limits rather than absence."),
  text("6-8", "archive", "Adding voices to the archive", [
    "The town archive described the station, yet omitted the workers who maintained it.",
    "An editor recorded interviews because building plans could not reveal daily routines.",
    "The archive gained accounts of night shifts and shared responsibilities.", "The interview room contained a round table.",
    "“Interviews are always the most fascinating records,” the editor said.", "Worker interviews expanded a history previously centered on the station building."
  ], ["Our interviews added details about daily work.", "Only two former workers could participate.", "I enjoy listening to recorded voices."], "The editor recognizes that one kind of source leaves gaps.", "A fuller account may require voices missing from existing records."),
  text("6-8", "reuse", "Checking the refill plan", [
    "A refill station reduced cups, but its notice was hidden behind a display.",
    "Students moved the notice because visitors kept asking where to refill bottles.",
    "The next log recorded more refills during the same opening hours.", "The display featured a paper kite.",
    "“This station is surely our greatest project,” a student claimed.", "A visible notice helped visitors use an existing refill station."
  ], ["More visitors used the station after the notice moved.", "We did not record how many brought their own bottles.", "The kite display is my favorite."], "The students distinguish a service's existence from its accessibility.", "A resource helps more people when information about it is accessible."),
  text("6-8", "captions", "Revising a theater recording", [
    "The recording preserved the dialogue, while several speakers remained unidentified.",
    "The club added speaker labels because identical captions obscured who was speaking.",
    "Viewers could match each line to its speaker in the revised version.", "The opening frame showed a red curtain.",
    "“Our recording is more beautiful than any film,” the director said.", "Speaker labels made the recorded dialogue easier to interpret."
  ], ["The labels helped me follow changes of speaker.", "Some quiet background speech still has no captions.", "The red curtain looks magnificent."], "The club treats access feedback as a reason to revise its work.", "Preserving words alone may not preserve all the information readers need."),
  text("9-12", "cooling", "Interpreting a cooling trial", [
    "The cooling trial lowered courtyard readings, although the report described a citywide benefit.",
    "Analysts added street sensors because one shaded courtyard could not represent the city.",
    "Street readings varied considerably from the courtyard measurements.", "The report cover used a geometric border.",
    "“This is the city's most visionary project,” an editorial declared.", "Broader sampling challenged a citywide claim drawn from a single courtyard."
  ], ["The courtyard results show a local cooling benefit.", "They do not establish the effect on unmeasured streets.", "The shaded courtyard is my preferred gathering place."], "The analysts distinguish promising local evidence from a general conclusion.", "The scope of a conclusion should not exceed the scope of its evidence."),
  text("9-12", "letters", "Reconsidering a historical account", [
    "The published history praised the agreement, but cited only the negotiator's public speech.",
    "A historian compared private letters because a public address served a persuasive purpose.",
    "The letters revealed unresolved concerns omitted from the public speech.", "The archive stored the letters in gray boxes.",
    "“The speech is the finest prose of its era,” a reviewer wrote.", "Private correspondence complicated an account based on a persuasive public source."
  ], ["The speech records the negotiator's public position.", "It cannot alone establish what every participant privately believed.", "I admire the speech's carefully balanced sentences."], "The historian treats a source's purpose as relevant to interpreting its claims.", "Contrasting sources can qualify an account without making either source worthless."),
  text("9-12", "transit", "Reading a transit consultation", [
    "The consultation favored later buses, yet responses came mainly from afternoon riders.",
    "Organizers surveyed early shifts because the first sample excluded many morning workers.",
    "The second survey identified demand for earlier service as well as later buses.", "The questionnaire used a large square logo.",
    "“Our neighborhood deserves the most elegant buses,” one response asserted.", "Including another group of riders changed the consultation's account of demand."
  ], ["Afternoon responses establish interest in later buses.", "They cannot represent riders who never received the questionnaire.", "I prefer the design of the newer buses."], "The organizers recognize that participation can shape an apparent consensus.", "An apparent consensus should be tested against who had a chance to contribute."),
  text("9-12", "shore", "Qualifying a shoreline estimate", [
    "The shoreline estimate suggested recovery, while its photographs covered only accessible beaches.",
    "Researchers requested remote images because inaccessible stretches were missing from the sample.",
    "The expanded image set showed recovery alongside continuing erosion.", "The exhibition displayed the images in narrow frames.",
    "“Our coastline is unquestionably the loveliest,” a brochure announced.", "A broader image sample replaced a uniform recovery claim with a qualified finding."
  ], ["Some photographed beaches show clear recovery.", "Those images do not justify a claim about every stretch of shoreline.", "The exhibition's narrow frames appeal to me."], "The researchers revise a claim when additional evidence reveals variation.", "A qualified conclusion can preserve positive evidence while acknowledging exceptions."),
];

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
