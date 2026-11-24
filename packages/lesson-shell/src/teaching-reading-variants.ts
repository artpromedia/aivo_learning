/**
 * Lower-reading-load copy for a generated teaching studio.
 *
 * A studio's words are written once per kind and example, not per reader
 * (see teaching-reading-demand.ts). A copy variant is a second wording of
 * those same words for one studio: the same captions, cues and feedback in
 * shorter sentences and plainer words. It is fixed copy kept beside the
 * generator's own, and it is served on the same terms as the generator's.
 *
 * What a variant may change is deliberately narrow.
 *   - Only the studio's COPY: the strings under `STUDIO_COPY_KEYS`, outside
 *     any `state`. The model's states (the diagram and its text equivalent,
 *     the sources and their quoted evidence), its choices and other controls,
 *     its ids, kinds, actions and answer positions are not copy and must be
 *     identical, value for value.
 *   - Each replacement is keyed by the EXACT generator wording it restates.
 *     When the generator's words change, or it serves another example, the
 *     wording no longer matches and the variant does not apply: it can never
 *     be laid over text it was not written for.
 *   - Each replacement must keep what its original states: the same numbers,
 *     dates and note names, the same quoted evidence, the terms the
 *     objective requires, the same time-order words (earlier or later,
 *     changed or stayed) and the same polarity. These are mechanical guards,
 *     not a proof of equal meaning: they refuse the changes a machine can
 *     see. A refused variant costs a studio its plainer words; an accepted
 *     one that changed the content would teach something else.
 *
 * Nothing here measures reading load or decides what is served: that is
 * `resolveStudioReadingDemand`.
 */
import { contentDigest } from "./teaching/compile.js";
import type { TeachingAttachmentOutcome } from "./teaching/domains/types.js";

/**
 * Studio copy the reading-demand measurement already reads (the contract's
 * prose walk collects these keys wherever they are).
 */
export const STUDIO_NARRATION_KEYS: ReadonlySet<string> = new Set(["caption", "why", "prompt", "hints"]);

/**
 * Studio copy the contract's prose walk does not read: the opening path
 * line, the misconception claim and the feedback a learner is shown after a
 * choice. A lesson re-measured for a copy variant counts these too.
 */
export const STUDIO_FEEDBACK_KEYS: ReadonlySet<string> = new Set([
  "path", "claim", "explanation", "feedback", "feedbackYes", "feedbackNo", "right", "reflectionStems",
]);

/** Every key whose string value (or string items) is studio copy. */
export const STUDIO_COPY_KEYS: ReadonlySet<string> = new Set([...STUDIO_NARRATION_KEYS, ...STUDIO_FEEDBACK_KEYS]);

/** A model state: the diagram, its evidence and its text equivalent. Never copy. */
const STATE_KEY = "state";

export interface StudioCopyVariant {
  /** `<tutor>.<kind>.<skill>#reading/<n>` */
  variantId: string;
  version: number;
  /** The studio this copy restates: the tutor, the model kind and the skill the model was resolved from. */
  tutorSlug: string;
  kind: string;
  modelSkillId: string;
  /**
   * Terms the objective needs the learner to meet in this studio. Wherever
   * the generator's copy uses one, the replacement must use it too.
   */
  requiredTerms: readonly string[];
  /** Exact generator wording, and the lower-reading-load wording that restates it. */
  copy: readonly { from: string; to: string }[];
}

/** What a served outcome records about the copy variant on its studio. */
export interface StudioCopyVariantRef {
  variantId: string;
  version: number;
  /** `contentDigest` of the variant's identity, required terms and copy. */
  digest: string;
}

/** Stable reason codes for a copy variant that was not used (never free text). */
export type StudioCopyRejectionReason =
  /** No copy variant exists for this studio. */
  | "no_variant"
  /** The variant restates wording this studio does not carry (another example, or changed generator copy). */
  | "source_mismatch"
  /** Something other than copy differs: a state, a control, an id, an answer position. */
  | "structure_changed"
  /** The studio with the variant is not a valid, owned teaching segment. */
  | "invalid_segment"
  /** A replacement lost a term the objective requires. */
  | "required_term_dropped"
  /** A replacement changed a number, a date, quoted evidence, a time-order word or the polarity of its original. */
  | "meaning_changed"
  /** The variant's words show an answer to scored work that the generator's did not. */
  | "answer_shown"
  /** The lesson with the variant still measures above the reading demand. */
  | "still_above_demand"
  /** A measurement did not produce a number. */
  | "unmeasurable";

type Json = unknown;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/**
 * A segment with every copy string passed through `replace`. Everything else
 * is returned as it is: states are not entered, and a copy key that holds
 * something other than text (a claim object) is walked like any other value.
 */
export function mapStudioCopy(segment: Json, replace: (text: string, key: string) => string): Json {
  const walk = (value: Json): Json => {
    if (Array.isArray(value)) return value.map(walk);
    if (!isRecord(value)) return value;
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (key === STATE_KEY) out[key] = entry;
      else if (STUDIO_COPY_KEYS.has(key) && typeof entry === "string") out[key] = replace(entry, key);
      else if (STUDIO_COPY_KEYS.has(key) && Array.isArray(entry) && entry.every((item) => typeof item === "string")) out[key] = entry.map((item) => replace(item as string, key));
      else out[key] = walk(entry);
    }
    return out;
  };
  return walk(segment);
}

/** A segment's copy strings in document order, with the key each sits under. */
export function studioCopyStrings(segment: Json): { key: string; text: string }[] {
  const found: { key: string; text: string }[] = [];
  mapStudioCopy(segment, (text, key) => {
    found.push({ key, text });
    return text;
  });
  return found;
}

/**
 * The studio copy the contract's prose walk does not read, for the fuller
 * measurement a copy variant has to pass. Empty when the step has no studio.
 */
export function studioFeedbackCopy(segment: Json): string[] {
  return studioCopyStrings(segment).filter((entry) => STUDIO_FEEDBACK_KEYS.has(entry.key)).map((entry) => entry.text.trim()).filter(Boolean);
}

function stableJson(value: Json): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).filter((key) => value[key] !== undefined).sort().map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** Everything in a segment that is not copy, in a form two segments can be compared by. */
function structureOf(segment: Json): string {
  return stableJson(mapStudioCopy(segment, () => ""));
}

const NUMBER_WORDS: Readonly<Record<string, string>> = {
  zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
  eleven: "11", twelve: "12", thirteen: "13", fourteen: "14", fifteen: "15", sixteen: "16", seventeen: "17", eighteen: "18",
  nineteen: "19", twenty: "20", thirty: "30", forty: "40", fifty: "50", sixty: "60", seventy: "70", eighty: "80", ninety: "90",
  hundred: "100", thousand: "1000",
};

function normalized(text: string): string {
  return text.normalize("NFKC").replace(/[−–]/g, "-").replace(/’/g, "'").toLowerCase();
}

/**
 * The values a string states: every token that carries a digit (a count, a
 * year, a note name such as C4, a fraction) and every number word, as digits.
 */
function statedValues(text: string): Set<string> {
  const values = new Set<string>();
  const lower = normalized(text);
  for (const match of lower.matchAll(/[\p{L}♯♭#]*\d[\p{L}\p{N}♯♭#/.-]*/gu)) values.add(match[0].replace(/[.\-/]+$/, ""));
  for (const match of lower.matchAll(/[a-z]+/g)) {
    const digits = NUMBER_WORDS[match[0]];
    if (digits && match[0] !== "one") values.add(digits);
  }
  return values;
}

/**
 * Quoted words that hold no further quotation: the evidence, statement or
 * label a caption points at. An outer quotation that only wraps one (a
 * speaker's sentence around a source's words) is not included.
 */
function quotedSpans(text: string): Set<string> {
  const spans = new Set<string>();
  for (const pattern of [/“([^“”]+)”/g, /‘([^‘’“”]+)’/g]) {
    for (const match of text.matchAll(pattern)) {
      const span = match[1]!.trim();
      if (span && !/[‘“]/.test(span)) spans.add(span);
    }
  }
  return spans;
}

/**
 * Time-order words, by what they say about order or change. A replacement
 * must keep every class its original uses: "earliest" may become "first",
 * never "last"; "continued" may become "stayed", never "changed".
 */
const TIME_ORDER_CLASSES: readonly { name: string; pattern: RegExp }[] = [
  { name: "earlier", pattern: /\b(?:before|earlier|earliest|first|long ago|past|former|older|oldest|start(?:s|ed)?|began|begin(?:s)?)\b/ },
  { name: "later", pattern: /\b(?:after|later|latest|last|final|next|then|today|now|end(?:s|ed)?)\b/ },
  { name: "stayed", pattern: /\b(?:still|continu(?:e|es|ed|ity)|stay(?:s|ed)?|same|keep(?:s)?|kept|unchanged|remain(?:s|ed)?)\b/ },
  { name: "changed", pattern: /\b(?:chang(?:e|es|ed|ing)|becom(?:e|es|ing)|became|different|differ(?:s|ed)?|turn(?:s|ed)? into|new)\b/ },
];

function timeOrderClasses(text: string): Set<string> {
  const lower = normalized(text);
  return new Set(TIME_ORDER_CLASSES.filter((entry) => entry.pattern.test(lower)).map((entry) => entry.name));
}

function negated(text: string): boolean {
  return /\b(?:not|no|never|cannot|without|neither|nor|none|nothing)\b|n't\b/.test(normalized(text));
}

function usesTerm(text: string, term: string): boolean {
  const wanted = normalized(term).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return wanted.length > 0 && new RegExp(`(?<![\\p{L}\\p{N}])${wanted}(?![\\p{L}\\p{N}])`, "u").test(normalized(text));
}

function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  return a.size === b.size && [...a].every((value) => b.has(value));
}

/** Why a replacement does not restate its original, or null when the guards find no difference. */
export function copyReplacementIssue(from: string, to: string, requiredTerms: readonly string[]): { reason: "meaning_changed" | "required_term_dropped"; check: string } | null {
  if (!to.trim()) return { reason: "meaning_changed", check: "empty" };
  for (const term of requiredTerms) if (usesTerm(from, term) && !usesTerm(to, term)) return { reason: "required_term_dropped", check: "required_term" };
  if (!sameSet(statedValues(from), statedValues(to))) return { reason: "meaning_changed", check: "stated_values" };
  if (!sameSet(quotedSpans(from), quotedSpans(to))) return { reason: "meaning_changed", check: "quoted_evidence" };
  const kept = timeOrderClasses(to);
  if ([...timeOrderClasses(from)].some((name) => !kept.has(name))) return { reason: "meaning_changed", check: "time_order" };
  if (negated(from) !== negated(to)) return { reason: "meaning_changed", check: "polarity" };
  return null;
}

export type StudioCopyCheck =
  | { ok: true; changed: number }
  | { ok: false; reason: Extract<StudioCopyRejectionReason, "structure_changed" | "meaning_changed" | "required_term_dropped">; check: string };

/**
 * Compare a studio with its copy variant applied against the studio the
 * generator produced. Independent of how the candidate was made: it reads
 * the two segments only.
 */
export function checkStudioCopy(original: Json, candidate: Json, requiredTerms: readonly string[]): StudioCopyCheck {
  if (structureOf(original) !== structureOf(candidate)) return { ok: false, reason: "structure_changed", check: "structure" };
  const before = studioCopyStrings(original);
  const after = studioCopyStrings(candidate);
  if (before.length !== after.length) return { ok: false, reason: "structure_changed", check: "structure" };
  let changed = 0;
  for (let i = 0; i < before.length; i++) {
    if (before[i]!.text === after[i]!.text) continue;
    changed += 1;
    const issue = copyReplacementIssue(before[i]!.text, after[i]!.text, requiredTerms);
    if (issue) return { ok: false, ...issue };
  }
  return { ok: true, changed };
}

export type StudioCopyApplication =
  | { ok: true; segment: Json; replaced: number }
  | { ok: false; reason: Extract<StudioCopyRejectionReason, "source_mismatch"> };

/**
 * Lay a variant's copy over a generated segment. Every replacement has to
 * find the exact wording it restates; one that does not means the variant
 * was written for other words, and nothing is applied.
 */
export function applyStudioCopyVariant(segment: Json, variant: StudioCopyVariant): StudioCopyApplication {
  const wording = new Map(variant.copy.map((entry) => [entry.from, entry.to]));
  if (wording.size !== variant.copy.length) return { ok: false, reason: "source_mismatch" };
  const used = new Set<string>();
  let replaced = 0;
  const applied = mapStudioCopy(segment, (text) => {
    const to = wording.get(text);
    if (to === undefined) return text;
    used.add(text);
    replaced += 1;
    return to;
  });
  if (used.size !== wording.size) return { ok: false, reason: "source_mismatch" };
  return { ok: true, segment: applied, replaced };
}

export function studioCopyVariantRef(variant: StudioCopyVariant): StudioCopyVariantRef {
  return {
    variantId: variant.variantId,
    version: variant.version,
    digest: contentDigest({
      variantId: variant.variantId, version: variant.version, tutorSlug: variant.tutorSlug, kind: variant.kind,
      modelSkillId: variant.modelSkillId, requiredTerms: [...variant.requiredTerms], copy: variant.copy.map((entry) => [entry.from, entry.to]),
    }),
  };
}

/**
 * Grade 3 chronology, "Life long ago vs. today" (c3.3.D2.His.1): the source
 * studio that reads a made-up town record for what it says, what we infer
 * and what it leaves out. The diagram's own names for those three (source,
 * interpretation, quotation) stay wherever the generator's copy uses them.
 */
const CHRONO_SOURCE_LONG_AGO: StudioCopyVariant = {
  variantId: "chrono.chrono-source-inquiry.c3.3.D2.His.1#reading/1",
  version: 1,
  tutorSlug: "chrono",
  kind: "chrono-source-inquiry",
  modelSkillId: "c3.3.D2.His.1",
  requiredTerms: ["source", "interpretation", "quotation"],
  copy: [
    {
      from: "First we will work through the evidence together. Then you will try different content without a score.",
      to: "First we will look at the evidence together. Then you will try a new note. There is no score.",
    },
    {
      from: "Read the note before deciding what it can show.",
      to: "Read the note first. Then think about what it can show.",
    },
    {
      from: "Start with the original words. Keep any supported reading beside them; it is not the original source.",
      to: "Start with the words in the source. Keep any supported reading next to them. It is not the source.",
    },
    {
      from: "The station becomes a library while the weekly market continues. Compare the same place across dated accounts to identify both change and continuity.",
      to: "The station turns into a library. The market still meets each week. Look at the same place. Use notes with dates. Find what changed. Find what stayed the same.",
    },
    {
      from: "Find these unchanged words: “A 1880 town record lists a station and two shops.”.",
      to: "Find these same words: “A 1880 town record lists a station and two shops.”.",
    },
    {
      from: "A source answers some questions, not every question. Name the gap instead of filling it with a guess.",
      to: "A source can tell us some things. It cannot tell us all things. Say what is missing. Do not fill the gap with a guess.",
    },
    {
      from: "What changed and what continued at the fictional town centre? Choose a detail recorded in the note.",
      to: "What changed and what continued at the fictional town centre? Pick a detail that is in the note.",
    },
    {
      from: "Look for the exact words in the original source.",
      to: "Find the exact words in the source.",
    },
    {
      from: "An idea can be reasonable without being a quotation. A missing detail stays unknown.",
      to: "An idea can make sense. It may still not be a quotation. A missing detail stays unknown.",
    },
    {
      from: "The directly recorded detail is “A 1920 town record lists a bridge and six market stalls.”. It can support a bounded claim; “The bridge adds a crossing without ending every older way of travelling.” is an interpretation to test rather than a second quotation.",
      to: "The note gives this detail: “A 1920 town record lists a bridge and six market stalls.”. That detail can back up a small claim. “The bridge adds a crossing without ending every older way of travelling.” is an interpretation. It is an idea to test. It is not a second quotation.",
    },
    {
      from: "Those are our interpreting words. The exact source words are “A 1880 town record lists a station and two shops.”. Keep the quotation and the interpretation separate.",
      to: "Those are our own words. The exact source words are “A 1880 town record lists a station and two shops.”. Keep the quotation and the interpretation apart.",
    },
    {
      from: "“The station may have helped traders reach the town.” goes beside the source as an interpretation, never inside its quotation.",
      to: "“The station may have helped traders reach the town.” is an interpretation. It goes next to the source. It never goes inside the quotation.",
    },
    {
      from: "What changed and what continued at the fictional town centre? Choose what the note still does not tell us.",
      to: "What changed and what continued at the fictional town centre? Pick what the note still does not tell us.",
    },
    {
      from: "The account leaves this gap: “We do not know whose stories the library's local display leaves out.”. Its recorded detail, “A 2020 town record lists a library in the former station.”, does not fill that gap. Keep the conclusion within what this source can show.",
      to: "The note leaves this gap: “We do not know whose stories the library's local display leaves out.”. The note gives this detail: “A 2020 town record lists a library in the former station.”. That detail does not fill the gap. Keep to what this source can show.",
    },
  ],
};

/**
 * Grade 2 music, "Eight-count beat" (ncas.music.depth.2.improvise-patterns):
 * the motif studio that copies a four-note idea and asks for its last pitch.
 * Pitch, source and rule are the words its controls and feedback share.
 */
const CADENCE_MOTIF_IMPROVISE_PATTERNS: StudioCopyVariant = {
  variantId: "cadence.motif_workshop.ncas.music.depth.2.improvise-patterns#reading/1",
  version: 1,
  tutorSlug: "cadence",
  kind: "motif_workshop",
  modelSkillId: "ncas.music.depth.2.improvise-patterns",
  requiredTerms: ["pitch", "pitches", "source", "rule"],
  copy: [
    {
      from: "Inspect this separate idea of four notes in C. Its lengths are 4, 4, 4, 4 small boxes.",
      to: "Look at this new idea. It has four notes. Each note is 4 small boxes long.",
    },
    {
      from: "Compare the direction and length of corresponding notes before naming the rule.",
      to: "First look at each pair of notes. Do they go up or down? How long are they? Then name the rule.",
    },
    {
      from: "All four pitches stay in the source order. The source has a total of sixteen small boxes and so does its copy.",
      to: "All four pitches stay in the same order as the source. The source is 16 small boxes long. The copy is 16 small boxes long too.",
    },
    {
      from: "Compare pitches and lengths separately to explain exactly what changed.",
      to: "Look at the pitches. Then look at the lengths. Now you can say what changed.",
    },
    {
      from: "Using the source and the shown rule, what is the last pitch of the result?",
      to: "Use the source and the rule you see. What is the last pitch of the result?",
    },
    {
      from: "Track the last source note through the shown rule; do not choose a neighbouring scale step.",
      to: "Follow the last source note with the rule. Do not pick the note next to it.",
    },
    {
      from: "Someone selects “D4” for this transformation. Does the whole pattern support that choice?",
      to: "Someone picks “D4” for this change. Does the whole pattern fit that pick?",
    },
    {
      from: "Choose a plan, then draw, arrange or direct your own related musical idea. Keep one feature and explain one change. Recording is optional.",
      to: "Pick a plan. Then make your own musical idea that goes with it. You can draw it, build it or tell a helper what to make. Keep one part the same. Tell about one change. You can record it if you like.",
    },
  ],
};

export const STUDIO_COPY_VARIANTS: readonly StudioCopyVariant[] = [CHRONO_SOURCE_LONG_AGO, CADENCE_MOTIF_IMPROVISE_PATTERNS];

/** The copy variant written for the studio an outcome attached, when there is one. */
export function studioCopyVariantFor(attachment: Pick<TeachingAttachmentOutcome, "tutorSlug" | "kind" | "modelSkillId">): StudioCopyVariant | null {
  return STUDIO_COPY_VARIANTS.find((variant) =>
    variant.tutorSlug === attachment.tutorSlug && variant.kind === attachment.kind && variant.modelSkillId === attachment.modelSkillId) ?? null;
}

/** The registered variant a stored reference names, only when it is still the same copy. */
export function studioCopyVariantByRef(ref: StudioCopyVariantRef): StudioCopyVariant | null {
  const variant = STUDIO_COPY_VARIANTS.find((entry) => entry.variantId === ref.variantId && entry.version === ref.version);
  return variant && studioCopyVariantRef(variant).digest === ref.digest ? variant : null;
}
