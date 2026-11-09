import type { ChronoSourceExample, ChronoSourceState } from "./chrono-source-inquiry.js";

export interface ChronoSourceCase {
  title: string;
  author: string;
  date: string;
  audience: string;
  original: string;
  companion: string;
  quote: string;
  interpretation: string;
  unknown: string;
}

function sourceState(item: ChronoSourceCase, question: string): ChronoSourceState {
  return {
    title: item.title, question, view: "source",
    sources: [
      { id: "account", title: item.title, author: item.author, date: item.date, audience: item.audience, original: item.original.replace(/\bmade-up /gi, ""), provenance: "composed", citation: "Composed teaching text: a made-up account, not an original historical document." },
      { id: "companion", title: "A second account to compare", author: "Practice editor", date: "Practice edition, 2026", audience: "Learners comparing evidence", original: item.companion.replace(/^This is a composed companion note, not independent historical evidence\. /, "").replace(/\bmade-up /gi, ""), provenance: "composed", citation: "Composed teaching text: a made-up companion account for this practice investigation." },
    ],
    detail: { sourceId: "account", quote: item.quote.replace(/\bmade-up /gi, "") }, interpretation: item.interpretation, unknown: item.unknown,
  };
}

export function chronoSourceExample(
  construct: string, question: string, teachingPoint: string,
  cases: readonly [ChronoSourceCase, ChronoSourceCase, ChronoSourceCase],
): ChronoSourceExample {
  return {
    construct, teachingPoint,
    demo: sourceState(cases[0], question),
    guided: sourceState(cases[1], question),
    fresh: sourceState(cases[2], question),
    guidedStatement: "interpretation", freshStatement: "unknown",
  };
}

export const CHRONO_INQUIRY_CASES = {
  early: [
    { title: "A made-up class garden note", author: "Teacher Mina, a fictional teacher", date: "School day 12", audience: "The class", original: "We counted three pots by the window. Two pots had green shoots. One pot had no shoot.", companion: "A made-up drawing record shows three pots and two green shoots. A drawing can select details; a photo also needs a date and context.", quote: "Two pots had green shoots.", interpretation: "The window may have helped the plants grow.", unknown: "We do not know how much water each pot received." },
    { title: "A made-up playground note", author: "Teacher Jo, a fictional teacher", date: "School day 18", audience: "The class", original: "We counted four benches. Three benches were in the shade. One bench was in the sun.", companion: "A made-up playground drawing shows a tree near three benches. The picture does not show the whole day.", quote: "Three benches were in the shade.", interpretation: "The tree may make some benches more comfortable on a hot day.", unknown: "We do not know which benches children chose after lunch." },
    { title: "A made-up library visit note", author: "Librarian Sam, a fictional librarian", date: "School day 25", audience: "The class", original: "We saw five book baskets. Two baskets held picture books. Three baskets held other books.", companion: "A made-up room plan places the picture-book baskets by a low table. The plan shows positions, not which books children like best.", quote: "Two baskets held picture books.", interpretation: "The low table may help children reach picture books.", unknown: "We do not know which basket was used most that day." },
  ],
  elementary: [
    { title: "A made-up library inquiry", author: "Nia, a fictional student reporter", date: "Tuesday, practice week 1", audience: "The school council", original: "The library closes at four. Our club ends at four. Six club members said they could not visit after club.", companion: "A made-up librarian's record says twelve children visited before club. It does not count children who wanted to visit later.", quote: "Six club members said they could not visit after club.", interpretation: "Later opening might help some club members use the library.", unknown: "We do not know the cost of keeping the library open later." },
    { title: "A made-up crossing inquiry", author: "Dev, a fictional student observer", date: "Wednesday, practice week 2", audience: "A neighbourhood meeting", original: "Twenty people crossed by the park gate in ten minutes. Eight waited more than one light cycle. The observation covered one afternoon.", companion: "A made-up shopkeeper's account describes a quiet morning at the same gate. Morning and afternoon observations cover different conditions.", quote: "Eight waited more than one light cycle.", interpretation: "The afternoon signal timing may make some people wait longer.", unknown: "We do not know whether the pattern is the same on weekends." },
    { title: "A made-up water-fountain inquiry", author: "Luz, a fictional student interviewer", date: "Thursday, practice week 3", audience: "Families reading a school newsletter", original: "Two fountains serve the playground. One was closed for repair. Ten children queued at the other fountain during the break.", companion: "A made-up caretaker's note says a replacement part has been ordered. It does not give the repair date or the cost.", quote: "Ten children queued at the other fountain during the break.", interpretation: "Repairing the closed fountain might shorten the queue.", unknown: "We do not know how long the repair will take." },
  ],
  middle: [
    { title: "A made-up bus-service evidence set", author: "A fictional youth transport group", date: "Practice survey, October 2026", audience: "A local transport committee", original: "Of forty volunteers answering an online survey, twenty-eight wanted a later bus. The survey link was shared at one sports club. No riders from the east district responded.", companion: "A made-up operator log records twelve passengers on the last bus on Tuesday. A passenger count and a volunteer preference survey answer different questions.", quote: "No riders from the east district responded.", interpretation: "The survey may not represent riders across the whole town.", unknown: "We do not know what east-district riders would choose." },
    { title: "A made-up river-path evidence set", author: "A fictional access study group", date: "Practice survey, November 2026", audience: "A parks committee", original: "Fifteen volunteers walked the river path on a dry Saturday. Three reported steep ramps. The study did not include wheelchair users or a wet-weather visit.", companion: "A made-up maintenance log records a repaired railing. A repaired railing does not establish that every part of the path is accessible.", quote: "The study did not include wheelchair users or a wet-weather visit.", interpretation: "The visit cannot establish access for all users and weather conditions.", unknown: "We do not know how the ramps work for wheelchair users in rain." },
    { title: "A made-up recycling evidence set", author: "A fictional school environment team", date: "Practice count, December 2026", audience: "A school budget meeting", original: "The team counted thirty full recycling bags in one week. The bags were not weighed. Classes used different bag sizes.", companion: "A made-up invoice lists the collection fee, not the mass recycled. Bags counted, material mass and service cost are different measures.", quote: "Classes used different bag sizes.", interpretation: "Bag counts alone may give a misleading comparison of recycled amounts.", unknown: "We do not know the total mass recycled that week." },
  ],
  advanced: [
    { title: "A composed heat-policy inquiry", author: "Practice research editor", date: "Synthetic records, 2026 edition", audience: "A fictional city review panel", original: "In the synthetic sample, eight of ten unshaded blocks recorded hotter afternoons than shaded blocks. Shaded blocks also had less traffic. The records cover five dry days, not a whole summer.", companion: "A composed analyst note favours planting trees but identifies traffic as a competing explanation. A second analyst requests matched blocks before estimating the effect of shade alone.", quote: "Shaded blocks also had less traffic.", interpretation: "The association does not isolate the effect of shade from traffic.", unknown: "We do not know the effect of adding shade while holding traffic constant." },
    { title: "A composed housing-policy inquiry", author: "Practice research editor", date: "Synthetic records, 2026 edition", audience: "A fictional regional review panel", original: "Six sampled districts gained transit stops. Four also gained housing permits. The records do not measure land prices or zoning changes. Two districts had no permit increase.", companion: "A composed analyst note links access and development; another points to zoning. Both agree that a district-level association alone does not identify a single cause.", quote: "The records do not measure land prices or zoning changes.", interpretation: "Transit access alone cannot explain the observed permit pattern from these records.", unknown: "We do not know how permit changes compare after accounting for zoning." },
    { title: "A composed flood-policy inquiry", author: "Practice research editor", date: "Synthetic records, 2026 edition", audience: "A fictional watershed review panel", original: "Three districts installed retention basins. Two reported fewer flooded streets the following year. Rainfall was lower that year. Household damage reports were incomplete.", companion: "A composed technical review recommends comparing similar rainfall events. A community review asks whose damage was left out of the incomplete household records.", quote: "Rainfall was lower that year.", interpretation: "The before-and-after comparison cannot by itself measure the basins' effect.", unknown: "We do not know whether similar storms would produce the same change." },
  ],
} as const satisfies Record<string, readonly [ChronoSourceCase, ChronoSourceCase, ChronoSourceCase]>;
