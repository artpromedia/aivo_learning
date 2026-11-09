import { SAGE_PLANS, SAGE_SENTENCE_NOTES, type SagePlan } from "./sage-content-writing.js";

export type WritingBand = "K-2" | "3-5" | "6-8" | "9-12";
export function writingGradeBand(grade?: string): WritingBand {
  if (grade === undefined || /^(K|K-2|PRE_K)$/i.test(grade)) return "K-2";
  if (["3-5", "6-8", "9-12"].includes(grade)) return grade as WritingBand;
  const number = Number(grade);
  if (!Number.isInteger(number) || number < 0 || number > 12) throw new Error("Unknown writing grade");
  return number <= 2 ? "K-2" : number <= 5 ? "3-5" : number <= 8 ? "6-8" : "9-12";
}
interface Project {
  topic: string; actor: string; verb: string; past: string; other: string; place: string; reason: string; detail: string; stronger: string;
  scene: [string, string, string]; argument: [string, string, string, string];
  question: string; author: string; title: string; date: string; quote: string; paraphrase: string; image: string; sound: string;
}
const projects: Record<Exclude<WritingBand, "K-2">, Project[]> = {
  "3-5": [
    { topic: "a library map", actor: "The reading group", verb: "sketch", past: "sketched", other: "compared the shelf labels", place: "near the library entrance", reason: "new readers could not find the shelves", detail: "beside the entrance notice", stronger: "outlined",
      scene: ["My map looked neat, but a new reader still paused at the door.", "I asked her to follow it while I watched where she stopped.", "I erased my favorite arrow and drew one that matched her route."],
      argument: ["Our library should display a simple shelf map.", "New readers need a way to find books without waiting.", "A map can become wrong when books move.", "Pencil labels would let us update it when shelves change."],
      question: "How could a map help new library readers?", author: "Mira Cole", title: "Library route notes", date: "2024-03-08", quote: "Three visitors asked where the animal books were.", paraphrase: "Three visitors needed help locating the animal books.", image: "A door opens onto rows of unnamed shelves.", sound: "Pages rustle; a question crosses the room." },
    { topic: "a shaded seed tray", actor: "The garden group", verb: "inspect", past: "inspected", other: "recorded the damp soil", place: "beside the garden shelter", reason: "the trays dried at different rates", detail: "beneath the shelter's wide roof", stronger: "examined",
      scene: ["I wanted our sunny tray to grow fastest.", "I wrote down its dry soil even though the shaded tray stayed damp.", "Our chart no longer showed what I had hoped, but it showed what we saw."],
      argument: ["We should test shade before moving every seed tray.", "One tray stayed damp longer, but one test is not enough.", "Waiting for another test will take more time.", "A short second test could prevent moving trays to the wrong place."],
      question: "Did shade change how quickly the trays dried?", author: "Owen Park", title: "Tray observations", date: "2024-05-12", quote: "The shaded tray stayed damp for three days.", paraphrase: "Moist soil remained in the shaded tray for three days.", image: "A wet patch darkens one corner of the tray.", sound: "Rain taps the shelter while pencils scratch." },
    { topic: "a school news correction", actor: "The news group", verb: "check", past: "checked", other: "corrected the meeting time", place: "outside the school office", reason: "two notices gave different times", detail: "under the office noticeboard", stronger: "verified",
      scene: ["The newsletter was ready when I noticed two meeting times.", "I asked the office before sending the page to print.", "The corrected line was small, but I could imagine a family arriving late."],
      argument: ["Our news page should show when a correction was made.", "Readers need to know which meeting time is current.", "Another date may make the notice look crowded.", "A short dated note can be clear without filling the page."],
      question: "How can a correction help families use a notice?", author: "Leah Finch", title: "Notice check", date: "2024-02-16", quote: "The office confirmed that the meeting starts at four.", paraphrase: "According to the office, four is the meeting's start time.", image: "A pencil rests beside a crossed-out time.", sound: "The printer hums, then falls quiet." },
    { topic: "a Moon observation display", actor: "The astronomy group", verb: "compare", past: "compared", other: "dated the observation sketches", place: "beside the observation window", reason: "the sketches showed different lit shapes", detail: "at the east-facing window", stronger: "contrasted",
      scene: ["Our Moon sketches looked different, and I thought mine was wrong.", "I placed their dates beneath them before erasing anything.", "The changing shapes became the subject of our display."],
      argument: ["Our Moon display should include observation dates.", "Dates help readers compare changes across several nights.", "Dates may distract from the drawings.", "Small labels can preserve both the drawings and their sequence."],
      question: "Why do dates matter on Moon sketches?", author: "Nora Ellis", title: "Window observation log", date: "2024-04-19", quote: "The lit shape looked wider in Friday's sketch.", paraphrase: "Friday's drawing showed a larger lit area.", image: "A pale curve hangs above the window frame.", sound: "A chair scrapes; the watchers settle." },
  ],
  "6-8": [
    { topic: "a playground shade proposal", actor: "The survey team", verb: "review", past: "reviewed", other: "compared the noon readings", place: "along the playground boundary", reason: "the two surfaces warmed differently", detail: "beside the unshaded asphalt strip", stronger: "evaluated",
      scene: ["I had promised that our measurements would settle the shade debate.", "When clouds crossed the site, I marked the interrupted readings instead of hiding them.", "Our proposal became less certain and more useful."],
      argument: ["The school should trial shade over one seating area.", "Our noon readings suggest exposed seating gets hotter.", "A canopy costs money that could support other facilities.", "A limited trial would test the benefit before a larger purchase."],
      question: "What can our readings support about playground shade?", author: "Amal West", title: "Playground heat log", date: "2024-06-03", quote: "Exposed seats were warmer during our noon checks.", paraphrase: "At noon, our checks found higher temperatures on exposed seats.", image: "The empty bench holds a rectangle of sunlight.", sound: "A loose chain clicks against the fence." },
    { topic: "an oral-history transcript", actor: "The archive team", verb: "review", past: "reviewed", other: "marked the uncertain names", place: "inside the community archive", reason: "the recording contained unfamiliar names", detail: "at the archive's listening desk", stronger: "scrutinized",
      scene: ["The speaker paused where I expected a confident answer.", "I left the pause in the transcript and asked permission before adding a note.", "The silence remained part of the account rather than becoming my explanation."],
      argument: ["Our transcript should mark uncertain names openly.", "A guessed spelling can turn uncertainty into a false fact.", "Too many notes may interrupt a reader's attention.", "Brief notes can identify uncertainty without replacing the speaker's voice."],
      question: "How should a transcript represent an uncertain name?", author: "Inez Shaw", title: "Transcription review", date: "2024-01-22", quote: "Two names remained uncertain after the second listening.", paraphrase: "Listening twice did not resolve two of the names.", image: "A blank line interrupts a row of names.", sound: "The recording hisses before a voice returns." },
    { topic: "a classroom energy audit", actor: "The audit team", verb: "inspect", past: "inspected", other: "recorded the unused equipment", place: "across the empty classrooms", reason: "some equipment remained on after lessons", detail: "in the unoccupied science room", stronger: "surveyed",
      scene: ["My first chart seemed to blame the last class in each room.", "I added the equipment timers after learning that some switches were automatic.", "The revised chart asked a better question than who had forgotten."],
      argument: ["The school should test a shutdown reminder in two rooms.", "Our checks found equipment left on after lessons.", "Some equipment must remain powered for maintenance.", "A reminder can list exceptions instead of asking for every switch to be off."],
      question: "What would make an energy reminder accurate?", author: "Evan Reed", title: "After-school equipment log", date: "2024-03-21", quote: "Four empty rooms had equipment running after lessons.", paraphrase: "Equipment was still operating in four unoccupied rooms.", image: "A green indicator glows in an empty room.", sound: "The fan continues after the corridor falls silent." },
    { topic: "a simulated rover route", actor: "The mission team", verb: "test", past: "tested", other: "logged the wheel slips", place: "across the simulated crater", reason: "the short route crossed loose gravel", detail: "on the crater model's gravel slope", stronger: "trialled",
      scene: ["The shortest route looked impressive on my mission slide.", "After the model rover slipped, I showed the failed run beside the successful detour.", "The extra distance now looked like a choice rather than a mistake."],
      argument: ["Our rover model should take the longer firm route.", "Repeated slips delayed the shorter gravel crossing.", "A longer route may require more battery power.", "Compare energy use as well as distance before choosing a route."],
      question: "Which route is supported by the model trials?", author: "Tara Moon", title: "Rover simulation log", date: "2024-07-09", quote: "The rover slipped twice on the short gravel route.", paraphrase: "Two slips occurred during the shorter gravel crossing.", image: "Wheel tracks break at the edge of the slope.", sound: "The motor whirs; gravel shifts underneath." },
  ],
  "9-12": [
    { topic: "an evening transit trial", actor: "The planning team", verb: "review", past: "reviewed", other: "questioned the sample limits", place: "outside the council chamber", reason: "the survey omitted late-shift workers", detail: "beside the chamber's public entrance", stronger: "scrutinized",
      scene: ["I had written that the survey spoke for the whole neighborhood.", "At the hearing, a night worker asked why none of her shifts appeared in our sample.", "I crossed out 'whole' and left room for a question our figures could not answer."],
      argument: ["The city should trial a later bus on one route.", "Our survey records missed connections after evening shifts.", "A lightly used late bus could divert funds from busy routes.", "A time-limited trial with a cost review could test demand before expansion."],
      question: "How far can our survey support a later bus?", author: "Asha Reed", title: "Evening connection notes", date: "2024-09-12", quote: "Twelve respondents reported missing the final connection.", paraphrase: "A dozen survey participants said they missed the last connection.", image: "The last departure fades from the station board.", sound: "A closing announcement cuts across an unfinished question." },
    { topic: "consent in a public archive", actor: "The archive committee", verb: "review", past: "reviewed", other: "revised the access conditions", place: "inside the archive reading room", reason: "the donation terms did not address online access", detail: "at the restricted-collection desk", stronger: "reconsidered",
      scene: ["The donation form carried a signature, and I treated it as a complete answer.", "A family member asked whether public access had meant a searchable online copy.", "The scanned page stayed unpublished while we separated permission from assumption."],
      argument: ["The archive should review consent before online release.", "Permission to consult a paper file may not cover searchable copies.", "A review can delay access to material of public interest.", "Publish a review timetable while withholding only the disputed material."],
      question: "What does the donation form actually authorize?", author: "Devi Hart", title: "Access review memorandum", date: "2024-10-04", quote: "The form permits reading-room access but says nothing about digitization.", paraphrase: "Digitization is not addressed by the permission for reading-room use.", image: "A signature anchors the bottom of an otherwise blank permission box.", sound: "The scanner stops before its light reaches the margin." },
    { topic: "access to a riverside path", actor: "The access panel", verb: "assess", past: "assessed", other: "documented the seasonal limits", place: "along the riverside boundary", reason: "the proposed route crossed a flood zone", detail: "beside the flood-zone boundary marker", stronger: "appraised",
      scene: ["I described the locked gate as the only obstacle to a public path.", "The flood marks on the wall made my clean line on the map seem careless.", "I redrew the route, knowing that an invitation also carries responsibility."],
      argument: ["The council should pilot a seasonal riverside path.", "A marked route could expand access outside flood periods.", "Seasonal closures may confuse visitors and increase risk.", "Use dated closure notices and review the pilot after the wet season."],
      question: "What limits belong in a riverside access proposal?", author: "Luis Vale", title: "Riverside access brief", date: "2024-08-16", quote: "The lower path flooded during both recorded winter inspections.", paraphrase: "Both winter inspections recorded flooding on the lower path.", image: "A flood line runs above the handle of the locked gate.", sound: "Water presses against the wall beyond the meeting room." },
    { topic: "uncertainty in a transit signal", actor: "The observatory team", verb: "review", past: "reviewed", other: "checked the instrument drift", place: "inside the observatory control room", reason: "one light dip coincided with instrument drift", detail: "at the control room's calibration monitor", stronger: "reanalysed",
      scene: ["The dip in the light curve looked like the discovery our slide promised.", "I placed the calibration trace beside it before the presentation began.", "Our title became a question, but the audience could finally see the evidence."],
      argument: ["The team should report the signal as a candidate, not a confirmed planet.", "Instrument drift overlaps one of the apparent light dips.", "A cautious title may draw less attention to the observation.", "Show the uncertainty now and seek an independent observation."],
      question: "What would justify calling the signal a candidate?", author: "Ren Ellis", title: "Transit calibration note", date: "2024-11-06", quote: "One observed dip coincided with a calibration shift.", paraphrase: "A calibration change occurred during one of the measured dips.", image: "Two traces cross beneath an unfinished discovery headline.", sound: "A cooling fan hums through the pause before the question." },
  ],
};
export function bandProject(band: WritingBand, index: number): Project {
  if (band === "K-2") throw new Error("Early writing uses the early corpus");
  const project = projects[band][index];
  if (!project) throw new Error("Unknown banded writing example");
  return project;
}
export function sentenceNotes(band: WritingBand, index: number) {
  if (band === "K-2") return SAGE_SENTENCE_NOTES[index]!;
  const p = bandProject(band, index);
  const objects = { "3-5": ["the floor plan", "the seed trays", "the meeting notice", "the Moon sketches"], "6-8": ["the noon log", "the transcript", "the equipment", "the rover route"], "9-12": ["the survey", "the consent terms", "the proposed route", "the light curve"] };
  const object = objects[band][index]!;
  return { subject: p.actor, number: "singular" as const, verb: p.verb, object, past: `${p.past} ${object}`, other: p.other, place: p.place, how: "carefully", adjective: "attentive", reason: p.reason, detail: p.detail, stronger: `${p.stronger} ${object}`, possession: "report" };
}
export function bandPlan(band: WritingBand, mode: string, index: number): SagePlan {
  if (band === "K-2") return SAGE_PLANS[mode]![index]!;
  const p = bandProject(band, index), [claim, reason, objection, response] = p.argument;
  const credit = `${p.author}, ${p.title}, ${p.date} (fictional practice source).`;
  const notes: Record<string, string[]> = {
    plan: [claim, "Write for readers who need the evidence and its limits.", "Explain the evidence before considering the objection."], narrative: p.scene,
    informational: [p.question, p.quote, p.paraphrase], procedural: [`Have the dated notes for ${p.topic} ready.`, `First, compare the notes with this observation: ${p.quote}`, "Next, record the limits before drawing a conclusion."],
    opinion: [claim, reason, p.paraphrase], argument: p.argument, poetry: [p.image, p.sound, "What looked settled becomes a question again."],
    script: [`The scene is ${p.place}.`, `${p.actor} pauses over the marked draft.`, `CHAIR: ${claim}`],
    source_use: [p.question, p.quote, credit], functional: ["Dear review group,", `Please review this proposal: ${claim}`, "Please reply with the evidence you would need before deciding."],
    multimodal: [`Show the observation beside its dated source for ${p.topic}.`, p.paraphrase, "Invite readers to compare the observation with the claim."],
  };
  if (!notes[mode]) throw new Error("Unknown organizer");
  return { topic: p.topic, notes: [...notes[mode]!], ...(mode === "source_use" ? { source: { title: `Fictional practice: ${p.author}, ${p.title}, ${p.date}`, quote: p.quote }, paraphrase: p.paraphrase } : {}) };
}
