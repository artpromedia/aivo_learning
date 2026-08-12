/**
 * All-Tutors Agentic Program — inspect_historical_source executor (chrono,
 * the history/social-studies tutor).
 *
 * The registry below is REPOSITORY-OWNED CURATED DATA, not model output:
 * every excerpt is verbatim public-domain text (or a public-domain English
 * translation, flagged in its citation) reviewed at check-in. The executor
 * only ever surfaces entries from this registry — a lookup that finds
 * nothing says so honestly rather than synthesising a plausible source,
 * because a fabricated "primary source" is worse than no tool at all.
 *
 * Quote verification is the safety-critical path: chrono must be able to
 * check a quotation BEFORE presenting it to a learner as sourced. Matching
 * is normalized (case/punctuation/whitespace folded) substring against the
 * curated excerpts only — a miss means "unverified", never "false".
 */
import type { DomainToolContext } from "../tools.js";

export interface HistoricalSource {
  id: string;
  title: string;
  kind: "primary" | "secondary";
  /** Human-readable date string; `year` carries the sortable value
   *  (negative = BC) so ordering never re-parses prose. */
  date: string;
  year: number;
  origin: string;
  /** Verbatim public-domain text, <=280 chars by curation rule. */
  excerpt: string;
  citation: string;
  provenance: typeof PROVENANCE;
}

const PROVENANCE = "repository-owned; reviewed 2026-08" as const;

/** Kept sorted by `year` so first-match answers are chronologically
 *  deterministic without a per-call sort. */
export const HISTORICAL_SOURCE_REGISTRY: readonly HistoricalSource[] = [
  {
    id: "code-of-hammurabi",
    title: "Code of Hammurabi (Law 196)",
    kind: "primary",
    date: "c. 1754 BC",
    year: -1754,
    origin: "Babylon — King Hammurabi",
    excerpt: "If a man put out the eye of another man, his eye shall be put out.",
    citation: "The Code of Hammurabi, Law 196, trans. L. W. King (1910).",
    provenance: PROVENANCE,
  },
  {
    id: "pericles-funeral-oration",
    title: "Pericles' Funeral Oration",
    kind: "primary",
    date: "c. 431 BC",
    year: -431,
    origin: "Athens, Greece — Pericles, as recorded by Thucydides",
    excerpt:
      "Our constitution does not copy the laws of neighbouring states; we are rather a pattern to others than imitators ourselves.",
    citation:
      "Thucydides, History of the Peloponnesian War, Book II, trans. Richard Crawley (1874).",
    provenance: PROVENANCE,
  },
  {
    id: "herodotus-histories",
    title: "The Histories of Herodotus (opening)",
    kind: "secondary",
    date: "c. 430 BC",
    year: -430,
    origin: "Ancient Greece — Herodotus of Halicarnassus, writing about the Persian Wars",
    excerpt:
      "These are the researches of Herodotus of Halicarnassus, which he publishes, in the hope of thereby preserving from decay the remembrance of what men have done",
    citation: "Herodotus, The Histories, Book I opening, trans. George Rawlinson (1858).",
    provenance: PROVENANCE,
  },
  {
    id: "magna-carta",
    title: "Magna Carta (Clause 40)",
    kind: "primary",
    date: "June 15, 1215",
    year: 1215,
    origin: "England — King John at Runnymede",
    excerpt: "To no one will we sell, to no one deny or delay right or justice.",
    citation: "Magna Carta (1215), clause 40, British Library English translation.",
    provenance: PROVENANCE,
  },
  {
    id: "mayflower-compact",
    title: "Mayflower Compact",
    kind: "primary",
    date: "November 11, 1620",
    year: 1620,
    origin: "Plymouth Colony — Mayflower passengers",
    excerpt:
      "Do by these presents solemnly and mutually in the presence of God and one of another, covenant and combine ourselves together into a civil body politic, for our better ordering and preservation",
    citation: "Mayflower Compact (1620), modernized spelling.",
    provenance: PROVENANCE,
  },
  {
    id: "english-bill-of-rights",
    title: "English Bill of Rights",
    kind: "primary",
    date: "December 16, 1689",
    year: 1689,
    origin: "England — Parliament",
    excerpt:
      "That the pretended power of suspending the laws or the execution of laws by regal authority without consent of Parliament is illegal",
    citation: "Bill of Rights 1689 (England), first declared article, modernized spelling.",
    provenance: PROVENANCE,
  },
  {
    id: "patrick-henry-liberty",
    title: "Give Me Liberty or Give Me Death (Patrick Henry)",
    kind: "primary",
    date: "March 23, 1775",
    year: 1775,
    origin: "United States (Virginia) — Patrick Henry, Second Virginia Convention",
    excerpt:
      "I know not what course others may take; but as for me, give me liberty or give me death!",
    citation:
      "Patrick Henry, speech to the Second Virginia Convention (1775), as reconstructed in William Wirt's 1817 biography.",
    provenance: PROVENANCE,
  },
  {
    id: "declaration-of-independence",
    title: "Declaration of Independence",
    kind: "primary",
    date: "July 4, 1776",
    year: 1776,
    origin: "United States — Second Continental Congress; drafted by Thomas Jefferson",
    excerpt:
      "We hold these truths to be self-evident, that all men are created equal, that they are endowed by their Creator with certain unalienable Rights, that among these are Life, Liberty and the pursuit of Happiness.",
    citation: "Declaration of Independence (United States, 1776), second paragraph.",
    provenance: PROVENANCE,
  },
  {
    id: "paine-american-crisis",
    title: "The American Crisis, No. 1 (Thomas Paine)",
    kind: "primary",
    date: "December 19, 1776",
    year: 1776,
    origin: "United States — Thomas Paine",
    excerpt:
      "These are the times that try men's souls. The summer soldier and the sunshine patriot will, in this crisis, shrink from the service of their country",
    citation: "Thomas Paine, The American Crisis, Number 1 (1776), opening lines.",
    provenance: PROVENANCE,
  },
  {
    id: "gibbon-decline-fall",
    title: "The Decline and Fall of the Roman Empire (Edward Gibbon)",
    kind: "secondary",
    date: "1776",
    year: 1776,
    origin: "Great Britain — Edward Gibbon, writing about ancient Rome",
    excerpt:
      "In the second century of the Christian era, the empire of Rome comprehended the fairest part of the earth, and the most civilized portion of mankind.",
    citation:
      "Edward Gibbon, The History of the Decline and Fall of the Roman Empire, Vol. I, Ch. 1 (1776), spelling modernized.",
    provenance: PROVENANCE,
  },
  {
    id: "articles-of-confederation",
    title: "Articles of Confederation (Article II)",
    kind: "primary",
    date: "November 15, 1777",
    year: 1777,
    origin: "United States — Continental Congress",
    excerpt:
      "Each state retains its sovereignty, freedom, and independence, and every power, jurisdiction, and right, which is not by this confederation expressly delegated to the United States, in Congress assembled.",
    citation: "Articles of Confederation (1777), Article II.",
    provenance: PROVENANCE,
  },
  {
    id: "constitution-preamble",
    title: "Preamble to the United States Constitution",
    kind: "primary",
    date: "September 17, 1787",
    year: 1787,
    origin: "United States — Constitutional Convention, Philadelphia",
    excerpt:
      "We the People of the United States, in Order to form a more perfect Union, establish Justice, insure domestic Tranquility, provide for the common defence, promote the general Welfare, and secure the Blessings of Liberty to ourselves and our Posterity",
    citation: "Constitution of the United States (1787), Preamble.",
    provenance: PROVENANCE,
  },
  {
    id: "northwest-ordinance",
    title: "Northwest Ordinance (Article 3)",
    kind: "primary",
    date: "July 13, 1787",
    year: 1787,
    origin: "United States — Confederation Congress",
    excerpt:
      "Religion, morality, and knowledge, being necessary to good government and the happiness of mankind, schools and the means of education shall forever be encouraged.",
    citation: "Northwest Ordinance (1787), Article 3.",
    provenance: PROVENANCE,
  },
  {
    id: "federalist-51",
    title: "Federalist No. 51 (James Madison)",
    kind: "primary",
    date: "February 8, 1788",
    year: 1788,
    origin: "United States — James Madison, writing as Publius",
    excerpt:
      "If men were angels, no government would be necessary. If angels were to govern men, neither external nor internal controls on government would be necessary.",
    citation: "The Federalist Papers, No. 51 (1788).",
    provenance: PROVENANCE,
  },
  {
    id: "rights-of-man",
    title: "Declaration of the Rights of Man and of the Citizen (Article 1)",
    kind: "primary",
    date: "August 26, 1789",
    year: 1789,
    origin: "France — National Constituent Assembly",
    excerpt:
      "Men are born and remain free and equal in rights. Social distinctions may be founded only upon the general good.",
    citation:
      "Declaration of the Rights of Man and of the Citizen (France, 1789), Article 1, standard English translation.",
    provenance: PROVENANCE,
  },
  {
    id: "first-amendment",
    title: "First Amendment to the United States Constitution",
    kind: "primary",
    date: "December 15, 1791",
    year: 1791,
    origin: "United States — Bill of Rights",
    excerpt:
      "Congress shall make no law respecting an establishment of religion, or prohibiting the free exercise thereof; or abridging the freedom of speech, or of the press; or the right of the people peaceably to assemble, and to petition the Government for a redress of grievances.",
    citation: "Constitution of the United States, Amendment I (ratified 1791).",
    provenance: PROVENANCE,
  },
  {
    id: "washington-farewell",
    title: "George Washington's Farewell Address",
    kind: "primary",
    date: "September 19, 1796",
    year: 1796,
    origin: "United States — George Washington",
    excerpt:
      "Observe good faith and justice towards all nations; cultivate peace and harmony with all.",
    citation: "George Washington, Farewell Address (1796).",
    provenance: PROVENANCE,
  },
  {
    id: "seneca-falls-declaration",
    title: "Declaration of Sentiments (Seneca Falls Convention)",
    kind: "primary",
    date: "July 19-20, 1848",
    year: 1848,
    origin: "United States — Elizabeth Cady Stanton and the Seneca Falls Convention",
    excerpt:
      "We hold these truths to be self-evident: that all men and women are created equal; that they are endowed by their Creator with certain inalienable rights",
    citation: "Declaration of Sentiments, Seneca Falls Convention (1848).",
    provenance: PROVENANCE,
  },
  {
    id: "douglass-fourth-of-july",
    title: "What to the Slave Is the Fourth of July? (Frederick Douglass)",
    kind: "primary",
    date: "July 5, 1852",
    year: 1852,
    origin: "United States — Frederick Douglass, Rochester, New York",
    excerpt:
      "What, to the American slave, is your 4th of July? I answer: a day that reveals to him, more than all other days in the year, the gross injustice and cruelty to which he is the constant victim.",
    citation: "Frederick Douglass, 'What to the Slave Is the Fourth of July?' (1852).",
    provenance: PROVENANCE,
  },
  {
    id: "emancipation-proclamation",
    title: "Emancipation Proclamation",
    kind: "primary",
    date: "January 1, 1863",
    year: 1863,
    origin: "United States — President Abraham Lincoln",
    excerpt:
      "all persons held as slaves within any State or designated part of a State, the people whereof shall then be in rebellion against the United States, shall be then, thenceforward, and forever free",
    citation: "Emancipation Proclamation (1863).",
    provenance: PROVENANCE,
  },
  {
    id: "gettysburg-address",
    title: "Gettysburg Address (Abraham Lincoln)",
    kind: "primary",
    date: "November 19, 1863",
    year: 1863,
    origin: "United States — Abraham Lincoln, Gettysburg, Pennsylvania",
    excerpt:
      "Four score and seven years ago our fathers brought forth on this continent, a new nation, conceived in Liberty, and dedicated to the proposition that all men are created equal.",
    citation: "Abraham Lincoln, Gettysburg Address (1863), Bliss copy.",
    provenance: PROVENANCE,
  },
  {
    id: "lincoln-second-inaugural",
    title: "Abraham Lincoln's Second Inaugural Address",
    kind: "primary",
    date: "March 4, 1865",
    year: 1865,
    origin: "United States — Abraham Lincoln",
    excerpt:
      "With malice toward none; with charity for all; with firmness in the right, as God gives us to see the right, let us strive on to finish the work we are in; to bind up the nation's wounds",
    citation: "Abraham Lincoln, Second Inaugural Address (1865).",
    provenance: PROVENANCE,
  },
  {
    id: "thirteenth-amendment",
    title: "Thirteenth Amendment to the United States Constitution",
    kind: "primary",
    date: "December 6, 1865",
    year: 1865,
    origin: "United States",
    excerpt:
      "Neither slavery nor involuntary servitude, except as a punishment for crime whereof the party shall have been duly convicted, shall exist within the United States, or any place subject to their jurisdiction.",
    citation: "Constitution of the United States, Amendment XIII, Section 1 (ratified 1865).",
    provenance: PROVENANCE,
  },
  {
    id: "fourteenth-amendment",
    title: "Fourteenth Amendment to the United States Constitution",
    kind: "primary",
    date: "July 9, 1868",
    year: 1868,
    origin: "United States",
    excerpt:
      "All persons born or naturalized in the United States, and subject to the jurisdiction thereof, are citizens of the United States and of the State wherein they reside.",
    citation: "Constitution of the United States, Amendment XIV, Section 1 (ratified 1868).",
    provenance: PROVENANCE,
  },
  {
    id: "anthony-citizens-vote",
    title: "Is It a Crime for a Citizen to Vote? (Susan B. Anthony)",
    kind: "primary",
    date: "1873",
    year: 1873,
    origin: "United States — Susan B. Anthony",
    excerpt:
      "It was we, the people; not we, the white male citizens; nor yet we, the male citizens; but we, the whole people, who formed the Union.",
    citation: "Susan B. Anthony, speech after her arrest for voting (1873).",
    provenance: PROVENANCE,
  },
  {
    id: "new-colossus",
    title: "The New Colossus (Emma Lazarus)",
    kind: "primary",
    date: "1883",
    year: 1883,
    origin: "United States — Emma Lazarus; engraved at the Statue of Liberty",
    excerpt:
      "Give me your tired, your poor, Your huddled masses yearning to breathe free, The wretched refuse of your teeming shore. Send these, the homeless, tempest-tost to me, I lift my lamp beside the golden door!",
    citation: "Emma Lazarus, 'The New Colossus' (1883), closing lines.",
    provenance: PROVENANCE,
  },
  {
    id: "turner-frontier-thesis",
    title: "The Significance of the Frontier in American History (Frederick Jackson Turner)",
    kind: "secondary",
    date: "1893",
    year: 1893,
    origin: "United States — Frederick Jackson Turner, historian",
    excerpt:
      "The existence of an area of free land, its continuous recession, and the advance of American settlement westward, explain American development.",
    citation:
      "Frederick Jackson Turner, 'The Significance of the Frontier in American History' (1893).",
    provenance: PROVENANCE,
  },
  {
    id: "nineteenth-amendment",
    title: "Nineteenth Amendment to the United States Constitution",
    kind: "primary",
    date: "August 18, 1920",
    year: 1920,
    origin: "United States",
    excerpt:
      "The right of citizens of the United States to vote shall not be denied or abridged by the United States or by any State on account of sex.",
    citation: "Constitution of the United States, Amendment XIX (ratified 1920).",
    provenance: PROVENANCE,
  },
  {
    id: "fdr-first-inaugural",
    title: "Franklin D. Roosevelt's First Inaugural Address",
    kind: "primary",
    date: "March 4, 1933",
    year: 1933,
    origin: "United States — Franklin D. Roosevelt",
    excerpt:
      "let me assert my firm belief that the only thing we have to fear is fear itself—nameless, unreasoning, unjustified terror which paralyzes needed efforts to convert retreat into advance.",
    citation: "Franklin D. Roosevelt, First Inaugural Address (1933).",
    provenance: PROVENANCE,
  },
  {
    id: "fdr-day-of-infamy",
    title: "Day of Infamy Speech (Franklin D. Roosevelt)",
    kind: "primary",
    date: "December 8, 1941",
    year: 1941,
    origin: "United States — Franklin D. Roosevelt, address to Congress",
    excerpt:
      "Yesterday, December 7, 1941—a date which will live in infamy—the United States of America was suddenly and deliberately attacked by naval and air forces of the Empire of Japan.",
    citation:
      "Franklin D. Roosevelt, address to Congress requesting a declaration of war (1941).",
    provenance: PROVENANCE,
  },
  {
    id: "universal-declaration-human-rights",
    title: "Universal Declaration of Human Rights (Article 1)",
    kind: "primary",
    date: "December 10, 1948",
    year: 1948,
    origin: "United Nations — General Assembly, Paris",
    excerpt:
      "All human beings are born free and equal in dignity and rights. They are endowed with reason and conscience and should act towards one another in a spirit of brotherhood.",
    citation: "Universal Declaration of Human Rights (1948), Article 1.",
    provenance: PROVENANCE,
  },
  {
    id: "kennedy-inaugural",
    title: "John F. Kennedy's Inaugural Address",
    kind: "primary",
    date: "January 20, 1961",
    year: 1961,
    origin: "United States — John F. Kennedy",
    excerpt:
      "And so, my fellow Americans: ask not what your country can do for you—ask what you can do for your country.",
    citation: "John F. Kennedy, Inaugural Address (1961).",
    provenance: PROVENANCE,
  },
];

export const INSPECT_HISTORICAL_SOURCE_SCHEMA: {
  description: string;
  parameters: Record<string, unknown>;
} = {
  description:
    "Look up VERIFIED public-domain historical sources from a curated registry, or verify a quotation against it before presenting the quotation to the learner as sourced. Search with query/period/kind; pass quote to verify wording. Covers famous documents and speeches only — a miss means unverified, not false.",
  parameters: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: "Keywords matched against source titles, origins, and dates.",
      },
      quote: {
        type: "string",
        description:
          "A quotation to verify verbatim (case/punctuation-insensitive) against the registry excerpts.",
      },
      period: {
        type: "string",
        description: "Era filter matched against source dates, e.g. \"1863\" or \"BC\".",
      },
      kind: { type: "string", enum: ["primary", "secondary"] },
    },
    additionalProperties: false,
  },
};

const MAX_RESULTS = 4;
// Below this many normalized chars a quote is a stopword-sized fragment
// that would "verify" against almost anything — refuse instead of
// rubber-stamping it.
const MIN_QUOTE_CHARS = 12;

const clip = (v: unknown, max: number): string => String(v ?? "").slice(0, max);

/** Fold case, accents, punctuation, and whitespace so quote/keyword
 *  matching survives curly quotes, em-dashes, and copy-paste artifacts. */
function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Precomputed per-entry search haystack (title+origin+date per spec) and
// normalized excerpt — registry is immutable, so this is done once.
const INDEX = HISTORICAL_SOURCE_REGISTRY.map((s) => ({
  source: s,
  haystack: normalize(`${s.title} ${s.origin} ${s.date}`),
  normalizedExcerpt: normalize(s.excerpt),
}));

/** Compacted registry entry as it rides in the turn prompt. Fields are
 *  clipped defensively even though curation already bounds them. */
function compact(s: HistoricalSource): Record<string, unknown> {
  return {
    id: clip(s.id, 60),
    title: clip(s.title, 120),
    kind: s.kind,
    date: clip(s.date, 40),
    year: s.year,
    origin: clip(s.origin, 120),
    excerpt: clip(s.excerpt, 280),
    citation: clip(s.citation, 200),
    provenance: s.provenance,
  };
}

/** Optional string arg: absent → undefined; wrong type → error string. */
function readStringArg(
  args: Record<string, unknown>,
  key: string,
): { value?: string; error?: string } {
  const raw = args[key];
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== "string") return { error: `${key} must be a string` };
  const trimmed = raw.trim();
  return trimmed ? { value: trimmed } : {};
}

export function inspectHistoricalSource(
  args: Record<string, unknown>,
  _ctx: DomainToolContext,
): Record<string, unknown> {
  const quote = readStringArg(args, "quote");
  const query = readStringArg(args, "query");
  const period = readStringArg(args, "period");
  const kindArg = readStringArg(args, "kind");
  for (const arg of [quote, query, period, kindArg]) {
    if (arg.error) return { error: arg.error };
  }
  if (kindArg.value && kindArg.value !== "primary" && kindArg.value !== "secondary") {
    return { error: 'kind must be "primary" or "secondary"' };
  }

  // Quote verification outranks search: it is the path that stops an
  // unsourced quotation from reaching the learner.
  if (quote.value !== undefined) {
    const needle = normalize(clip(quote.value, 600));
    if (needle.length < MIN_QUOTE_CHARS) {
      return {
        error:
          "quote is too short to verify reliably — pass a phrase of several words, or use query to search instead",
      };
    }
    // First match wins; the registry's fixed chronological order makes
    // the answer deterministic when a phrase appears in several sources.
    const hit = INDEX.find((e) => e.normalizedExcerpt.includes(needle));
    if (hit) return { quote_verified: true, source: compact(hit.source) };
    return {
      quote_verified: false,
      note: "quotation not found in the verified source registry — do not present it as a sourced quotation",
    };
  }

  if (query.value === undefined && period.value === undefined && kindArg.value === undefined) {
    return {
      error:
        "provide a query (or period/kind) to search verified sources, or a quote to verify",
    };
  }

  const queryNeedle = query.value !== undefined ? normalize(clip(query.value, 120)) : undefined;
  if (queryNeedle !== undefined && queryNeedle.length === 0) {
    return { error: "query contains no searchable text" };
  }
  const periodNeedle = period.value !== undefined ? normalize(clip(period.value, 60)) : undefined;
  if (periodNeedle !== undefined && periodNeedle.length === 0) {
    return { error: "period contains no searchable text" };
  }

  const matches = INDEX.filter(
    (e) =>
      (kindArg.value === undefined || e.source.kind === kindArg.value) &&
      (queryNeedle === undefined || e.haystack.includes(queryNeedle)) &&
      // Period is a date-shaped filter, so it only consults the date/year.
      (periodNeedle === undefined ||
        normalize(`${e.source.date} ${e.source.year}`).includes(periodNeedle)),
  );

  if (matches.length === 0) {
    return { results: [], note: "no verified source matches — do not fabricate one" };
  }
  const out: Record<string, unknown> = {
    results: matches.slice(0, MAX_RESULTS).map((e) => compact(e.source)),
    match_count: matches.length,
  };
  if (matches.length > MAX_RESULTS) {
    out.note = `showing ${MAX_RESULTS} of ${matches.length} matches — refine the query`;
  }
  return out;
}
