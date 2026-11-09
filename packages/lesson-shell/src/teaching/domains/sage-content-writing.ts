export interface SageStroke { start: [number, number]; points: [number, number][]; direction: string }
export const SAGE_LETTERS: readonly { letter: string; strokes: SageStroke[] }[] = [
  { letter: "L", strokes: [{ start: [12, 8], points: [[12, 8], [12, 52]], direction: "Start at the top left and move straight down." }, { start: [12, 52], points: [[12, 52], [44, 52]], direction: "Start at the bottom left and move right." }] },
  { letter: "T", strokes: [{ start: [8, 8], points: [[8, 8], [48, 8]], direction: "Start at the top left and move right." }, { start: [28, 8], points: [[28, 8], [28, 52]], direction: "Start at the top middle and move straight down." }] },
  { letter: "I", strokes: [{ start: [10, 8], points: [[10, 8], [46, 8]], direction: "Start at the top left and move right." }, { start: [28, 8], points: [[28, 8], [28, 52]], direction: "Start at the top middle and move straight down." }, { start: [10, 52], points: [[10, 52], [46, 52]], direction: "Start at the bottom left and move right." }] },
];
export const SAGE_SMALL_LETTERS: readonly { letter: string; strokes: SageStroke[] }[] = [
  { letter: "l", strokes: [{ start: [24, 8], points: [[24, 8], [24, 52]], direction: "Start at the top middle and move straight down." }] },
  { letter: "t", strokes: [{ start: [28, 8], points: [[28, 8], [28, 52]], direction: "Start at the top middle and move straight down." }, { start: [12, 28], points: [[12, 28], [44, 28]], direction: "Start at the middle left and move right across the stem." }] },
  { letter: "i", strokes: [{ start: [28, 28], points: [[28, 28], [28, 52]], direction: "Start at the middle and move straight down." }, { start: [28, 12], points: [[28, 12], [28, 13]], direction: "Lift above the stem and make a small dot." }] },
];
export const SAGE_SENTENCE_NOTES = [
  { subject: "The fox", number: "singular", verb: "wait", past: "waited", other: "watched the river", place: "by the river", how: "quietly", adjective: "patient", reason: "the bridge was closed", detail: "under the old stone bridge", stronger: "lingered", possession: "tail" },
  { subject: "The dog", number: "singular", verb: "rest", past: "rested", other: "watched the gate", place: "near the gate", how: "calmly", adjective: "tired", reason: "the walk was long", detail: "in the shade of the gate", stronger: "settled", possession: "collar" },
  { subject: "The robins", number: "plural", verb: "sing", past: "sang", other: "watched the path", place: "above the path", how: "softly", adjective: "small", reason: "the rain had stopped", detail: "among the wet leaves", stronger: "trilled", possession: "nest" },
] as const;
export interface SagePlan { topic: string; notes: string[]; source?: { title: string; quote: string }; paraphrase?: string }
const plan = (topic: string, ...notes: string[]): SagePlan => ({ topic, notes });
const source = (topic: string, question: string, quote: string): SagePlan => ({ topic, notes: [question, quote, "The original practice card is the source of this information."], source: { title: "Original practice card — not external research", quote } });
export const SAGE_PLAN_ROLES: Record<string, string[]> = {
  plan: ["Purpose", "Audience", "Order"], narrative: ["Opening", "Action", "Ending"],
  informational: ["Topic", "Explanation", "Closing"], procedural: ["Materials", "First step", "Next step"],
  opinion: ["Claim", "Reason", "Example"], argument: ["Claim", "Reason", "Counterclaim", "Response"],
  poetry: ["Image", "Sound", "Turn"], script: ["Setting", "Stage direction", "Dialogue"],
  source_use: ["Question", "Source note", "Attribution"], functional: ["Greeting", "Request", "Action detail"],
  multimodal: ["Planned image", "Caption", "Reader action"],
};
export const SAGE_PLANS: Record<string, readonly SagePlan[]> = {
  plan: [
    plan("a reading invitation", "Invite the class to a shared reading.", "The invitation is for classmates choosing a book.", "Name the book before giving the meeting place."),
    plan("a garden notice", "Explain how to protect the new seedlings.", "The notice is for visitors entering the garden.", "Explain the reason before asking people to use the path."),
    plan("an exhibit introduction", "Explain why the exhibit includes unfinished work.", "Write for visitors who have not seen the making process.", "Introduce the purpose, then show how a revision changed a piece."),
    plan("a moon display invitation", "Invite the class to a display about the Moon.", "The readers are classmates choosing an exhibit.", "Name the display before explaining what visitors can explore."),
  ],
  narrative: [
    plan("the runaway page", "A page blew out of Mina's notebook.", "She followed it to the hedge and gently pulled it free.", "She tucked the page under the notebook's strap."),
    plan("the empty feeder", "Jo found the bird feeder empty after the rain.", "Jo dried it and added fresh seeds.", "A robin returned while Jo watched from the window."),
    plan("the altered ending", "I crossed out the ending while my friend waited to read it.", "I showed her the unfinished page instead of pretending it was ready.", "She pulled up a chair, and we read from the beginning."),
    plan("the paper planet", "A paper planet rolled behind the classroom cupboard.", "Ari used a cardboard tube to guide it back.", "Ari placed it in a shallow tray for the display."),
  ],
  informational: [
    plan("plant roots", "Roots are parts of a plant that grow into the soil.", "Roots take in water and help hold the plant in place.", "A plant depends on its roots for water and support."),
    plan("a paper filter", "A paper filter can separate sand from water.", "Water passes through small openings while larger sand grains stay behind.", "The openings determine which particles can pass through."),
    plan("caption information", "Captions can convey more than spoken words.", "Speaker labels and meaningful sounds help readers interpret a recording.", "Preserving access requires checking which information the text actually carries."),
    plan("the Moon's light", "The Moon reflects light from the Sun.", "We see the sunlit part facing Earth rather than light made by the Moon.", "Reflected sunlight makes the Moon visible to us."),
  ],
  procedural: [
    plan("a paper bookmark", "Have paper and a pencil ready.", "First, fold the paper into a narrow strip.", "Next, draw a mark so you can find the bookmark easily."),
    plan("a seed label", "Have a reusable marker and a garden label ready.", "First, write the plant's name on the label.", "Next, place the label beside the seeds without disturbing them."),
    plan("checking a caption file", "Keep the recording and its editable caption file together.", "First, compare the spoken words and speaker changes with the captions.", "Next, record missing information before revising and checking the timing."),
    plan("a paper moon model", "Have paper, a pencil, and a round cup ready.", "First, trace around the cup to make a circle.", "Next, shade one part to plan the model's lit and unlit areas."),
  ],
  opinion: [
    plan("a low book shelf", "Our class should keep some books on a low shelf.", "More readers could reach the books without waiting for help.", "A reader could choose a book directly from that shelf."),
    plan("a garden path", "Visitors should stay on the marked garden path.", "The path keeps shoes away from small seedlings.", "A visitor can look at the bed without stepping into it."),
    plan("unfinished work in an exhibit", "An exhibit should include selected drafts as well as finished pieces.", "Visible changes help readers understand the choices behind a finished work.", "A crossed-out ending can reveal a decision hidden in the polished version."),
    plan("labels on a space display", "Our space display should use clear labels.", "Labels help visitors connect each model with the idea it represents.", "A Moon label can distinguish reflected light from light made by a star."),
  ],
  argument: [
    plan("a low book shelf", "Keep some class books on a low shelf.", "Readers could reach those books independently.", "A low shelf cannot hold the whole collection.", "A rotating selection could improve access without moving every book."),
    plan("a garden path", "Protect the seedlings with a marked path.", "Separating feet from the bed reduces avoidable damage.", "A narrow path may not give everyone enough room.", "Choose a route with space to pass rather than treating protection and access as opposites."),
    plan("displaying revision", "Exhibits should show selected drafts alongside finished work.", "A visible change can reveal an otherwise hidden authorial decision.", "Too many drafts may distract from the finished piece.", "A carefully chosen comparison can explain one decision without displaying every version."),
    plan("a labeled space model", "Use labels as well as colors in the space model.", "Text can identify a feature when its color alone is ambiguous.", "Long labels can crowd a small model.", "Short numbered labels with a nearby key can preserve both clarity and space."),
  ],
  poetry: [
    plan("rain at the window", "Rain beads on the narrow pane.", "Tap, tap, a small drum answers.", "Inside, my pencil pauses."),
    plan("a garden leaf", "A leaf cups a silver drop.", "Soft steps stir the sleeping soil.", "The drop falls; the leaf lifts."),
    plan("an unfinished page", "A pale seam crosses the folded page.", "Paper whispers against the desk.", "What I erased still shapes the space."),
    plan("a paper moon", "A paper moon hangs by a thread.", "The thread turns softly in the air.", "Even a still sky can move."),
  ],
  script: [
    plan("the lost notebook", "The scene is a classroom after reading time.", "Mina searches under a chair and pauses.", "MINA: I put my notebook here, but now I only see the strap."),
    plan("the garden gate", "The scene is beside the new garden bed.", "Jo holds the gate open and waves toward the path.", "JO: Come this way so we can see the seedlings without stepping on them."),
    plan("the unfinished exhibit", "The scene is a nearly empty exhibition room.", "The curator removes a polished label and places a draft beside it.", "CURATOR: Let the change be visible for once."),
    plan("the space display", "The scene is a classroom space exhibit.", "Ari turns a paper Moon toward a lamp.", "ARI: Watch which part faces the light."),
  ],
  source_use: [
    source("roots and water", "How do roots help a plant get water?", "Roots take in water from the soil."),
    source("sand and filters", "Why does sand stay in a paper filter?", "Sand grains larger than the filter openings remain in the filter."),
    source("caption access", "What can be missing when captions contain speech alone?", "Speaker labels and meaningful sounds can carry information that spoken words alone omit."),
    source("light from the Moon", "Does the Moon make the light we see?", "The Moon reflects sunlight rather than producing its own light."),
  ],
  functional: [
    plan("a shelf request", "Dear librarian,", "Could we place a small selection of books on the low shelf?", "Please let our class know which shelf we may use."),
    plan("a garden request", "Dear garden team,", "Could we add a clear sign beside the new path?", "Please tell us where a sign would be useful before we make it."),
    plan("an exhibit request", "Dear exhibition team,", "Could the display include one paired draft and finished piece?", "Please confirm the available space before we prepare the comparison."),
    plan("a space display request", "Dear display team,", "Could we place a lamp beside the paper Moon model?", "Please confirm a safe location before we arrange the display."),
  ],
  multimodal: [
    plan("a seedling slide", "Plan an image of roots below the soil and leaves above it.", "Roots take in water below the soil.", "Invite the reader to follow a labeled arrow from soil to roots."),
    plan("a filter slide", "Plan an image of sand above the filter and water below it.", "The filter holds back larger sand grains.", "Invite the reader to compare the labeled containers."),
    plan("a revision slide", "Place an original sentence beside its revised version.", "The added place detail makes the setting explicit.", "Invite the reader to compare the changed phrase, not just the colors."),
    plan("a Moon slide", "Plan an image with an arrow from the Sun to the Moon.", "The Moon reflects sunlight.", "Invite the reader to trace the labeled light path."),
  ],
};
