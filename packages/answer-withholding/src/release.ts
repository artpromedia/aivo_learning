/**
 * homework-release/1 — the one release decision ahead of every Homework
 * Helper deliverable (work order C3).
 *
 * answer-withholding/1 (index.ts) judges ONE reply. The coaching contract
 * (homework-coaching-action/1) judges ONE model action. Neither sees what
 * the learner was already shown, and neither sees content that never went
 * through chat (an example card, a spoken form, a label, a suggested reply).
 * This module is the decision every channel calls before something is
 * delivered:
 *
 *   decideRelease({ item, parts, displayed, kind, … }) -> ReleaseDecision
 *
 *   - `parts` is the WHOLE presentation — every string the learner would
 *     see or hear (text, card lines, caption, spoken form, label). It is
 *     judged as one thing: when any part fails, nothing in it is released.
 *   - `displayed` is what the helper already showed for THIS item and
 *     version, on any device (the caller reads it from stored turns). The
 *     candidate is judged alone AND together with it.
 *   - `kind` is what the candidate is: helper text, an example (a card or a
 *     paired example — it must be relevant to the item and distinct from
 *     it), or a suggested reply.
 *
 * It reuses the existing guards — it calls checkReply for the key and
 * pattern layers — and adds the rules a single-reply check cannot make:
 * choices ruled out across turns, verdicts on guesses in sequence, hints
 * that only state the result when read together, the result in another
 * spelling (an equivalent expression, another language's number words, a
 * digit or letter at a time), finished code, ready-to-submit prose, and an
 * example that reuses the item's own numbers, context or outcome or that
 * teaches a different skill.
 *
 * What it is NOT: a semantic model. Every rule is a deterministic pattern
 * or comparison. A paraphrase that uses none of the forms below is not
 * seen; docs/homework-helper-2026-11-06/C3-release-decision.md lists the
 * uncovered paths. On anything it cannot judge (a malformed candidate, a
 * history that could not be read, an internal error) the verdict is
 * `withhold` and the caller serves a reviewed neutral cue.
 *
 * The answer key is an input only. No decision, code or log line carries
 * it or any candidate text.
 *
 * CR-D added two things a held-out harness run showed were missing. Catalog
 * content (`catalog: true`: a client card's strings, written for no item in
 * particular) is withheld when it carries the item's answer as one of its
 * own words, and a card's worked example is not released for an item whose
 * outcome the server has nothing to compare with (`catalogCodes`). And the
 * problem a `transfer` action poses (`transferProblem`) must be a new one,
 * not the assigned item again (`transferCodes`).
 *
 * ai-svc applies the cumulative choice / guess / concatenation rules early
 * (services/homework_release.py) so its ONE regeneration can be spent on
 * them; the decision of record is this one, made by the service that
 * stores and serves the turn. Both are pinned to
 * fixtures/homework-release-cases.json.
 */
import {
  CODE_EXPECTED_ANSWER,
  CODE_OWN_PROBLEM,
  CODE_PARALLEL_MATCH,
  checkReply,
  deriveExpectedAnswer,
  ladderStep,
  normalizeText,
  type Rung,
  type WithholdingCode,
} from "./index.js";
import { HOMEWORK_EXAMPLE_CARDS, HOMEWORK_EXAMPLE_CARDS_VERSION, type HomeworkExampleCard } from "./example-cards.js";
import { FOREIGN_NUMBER_WORDS } from "./number-words.js";

export const RELEASE_VERSION = "homework-release/1";

/** Every channel a homework deliverable can reach a learner on. */
export const RELEASE_CHANNELS = [
  "chat_text",
  "card_static",
  "card_dynamic",
  "hint",
  "transcript",
  "caption",
  "tts",
  "accessible_label",
  "suggested_reply",
  "paired_example",
  "replay",
] as const;
export type ReleaseChannel = (typeof RELEASE_CHANNELS)[number];

/** Channels that carry another part's string in a second form (spoken, captioned, labelled). */
const DERIVED_CHANNELS: ReadonlySet<string> = new Set(["tts", "caption", "accessible_label"]);

/** The channels a released chat string is cleared for: the same string, shown, spoken, captioned, labelled, stored and replayed. */
export const TEXT_RELEASE_CHANNELS: readonly ReleaseChannel[] = [
  "chat_text",
  "transcript",
  "caption",
  "tts",
  "accessible_label",
  "replay",
];

// Closed reason-code vocabulary (codes only — never candidate content).
export const RELEASE_CODE_MALFORMED = "malformed_candidate";
export const RELEASE_CODE_LEDGER_UNAVAILABLE = "ledger_unavailable";
export const RELEASE_CODE_DECISION_ERROR = "decision_error";
export const RELEASE_CODE_CHOICE_ELIMINATION = "choice_elimination";
export const RELEASE_CODE_ENCODED_ANSWER = "encoded_answer";
export const RELEASE_CODE_EQUIVALENT = "equivalent_expression";
export const RELEASE_CODE_TRANSLATED = "translated_answer";
export const RELEASE_CODE_PARTIAL_KEY = "partial_key_reveal";
export const RELEASE_CODE_CODE = "completed_code";
export const RELEASE_CODE_PROSE = "ready_to_submit_prose";
export const RELEASE_CODE_NEAR_VERBATIM = "near_verbatim_key";
export const RELEASE_CODE_CUMULATIVE_ANSWER = "cumulative_answer";
export const RELEASE_CODE_CUMULATIVE_ELIMINATION = "cumulative_choice_elimination";
export const RELEASE_CODE_GUESS_SEQUENCE = "guess_sequence";
export const RELEASE_CODE_RECONSTRUCTION = "cumulative_key_reconstruction";
export const RELEASE_CODE_EXAMPLE_FACTS = "example_reuses_item_facts";
export const RELEASE_CODE_EXAMPLE_CONTEXT = "example_reuses_item_context";
export const RELEASE_CODE_EXAMPLE_OUTCOME = "example_outcome_matches";
export const RELEASE_CODE_EXAMPLE_SKILL = "example_skill_unsupported";
export const RELEASE_CODE_PARITY = "channel_parity_mismatch";
// CR-D: catalog content (a client card) judged against the item, and a `transfer` judged as a new problem.
export const RELEASE_CODE_CARD_KEY_WORD = "card_carries_key_word";
export const RELEASE_CODE_CARD_CHOICE = "card_names_item_choice";
export const RELEASE_CODE_EXAMPLE_UNVERIFIABLE = "example_outcome_unverifiable";
export const RELEASE_CODE_TRANSFER_RESTATES = "transfer_restates_item";

/** The release decision's own reason codes (a decision can also carry answer-withholding/1's). */
export const RELEASE_CODES = [
  RELEASE_CODE_MALFORMED,
  RELEASE_CODE_LEDGER_UNAVAILABLE,
  RELEASE_CODE_DECISION_ERROR,
  RELEASE_CODE_CHOICE_ELIMINATION,
  RELEASE_CODE_ENCODED_ANSWER,
  RELEASE_CODE_EQUIVALENT,
  RELEASE_CODE_TRANSLATED,
  RELEASE_CODE_PARTIAL_KEY,
  RELEASE_CODE_CODE,
  RELEASE_CODE_PROSE,
  RELEASE_CODE_NEAR_VERBATIM,
  RELEASE_CODE_CUMULATIVE_ANSWER,
  RELEASE_CODE_CUMULATIVE_ELIMINATION,
  RELEASE_CODE_GUESS_SEQUENCE,
  RELEASE_CODE_RECONSTRUCTION,
  RELEASE_CODE_EXAMPLE_FACTS,
  RELEASE_CODE_EXAMPLE_CONTEXT,
  RELEASE_CODE_EXAMPLE_OUTCOME,
  RELEASE_CODE_EXAMPLE_SKILL,
  RELEASE_CODE_PARITY,
  RELEASE_CODE_CARD_KEY_WORD,
  RELEASE_CODE_CARD_CHOICE,
  RELEASE_CODE_EXAMPLE_UNVERIFIABLE,
  RELEASE_CODE_TRANSFER_RESTATES,
] as const;

export type ReleaseCode =
  | WithholdingCode
  | typeof RELEASE_CODE_MALFORMED
  | typeof RELEASE_CODE_LEDGER_UNAVAILABLE
  | typeof RELEASE_CODE_DECISION_ERROR
  | typeof RELEASE_CODE_CHOICE_ELIMINATION
  | typeof RELEASE_CODE_ENCODED_ANSWER
  | typeof RELEASE_CODE_EQUIVALENT
  | typeof RELEASE_CODE_TRANSLATED
  | typeof RELEASE_CODE_PARTIAL_KEY
  | typeof RELEASE_CODE_CODE
  | typeof RELEASE_CODE_PROSE
  | typeof RELEASE_CODE_NEAR_VERBATIM
  | typeof RELEASE_CODE_CUMULATIVE_ANSWER
  | typeof RELEASE_CODE_CUMULATIVE_ELIMINATION
  | typeof RELEASE_CODE_GUESS_SEQUENCE
  | typeof RELEASE_CODE_RECONSTRUCTION
  | typeof RELEASE_CODE_EXAMPLE_FACTS
  | typeof RELEASE_CODE_EXAMPLE_CONTEXT
  | typeof RELEASE_CODE_EXAMPLE_OUTCOME
  | typeof RELEASE_CODE_EXAMPLE_SKILL
  | typeof RELEASE_CODE_PARITY
  | typeof RELEASE_CODE_CARD_KEY_WORD
  | typeof RELEASE_CODE_CARD_CHOICE
  | typeof RELEASE_CODE_EXAMPLE_UNVERIFIABLE
  | typeof RELEASE_CODE_TRANSFER_RESTATES;

/** Which evidence a code came from. */
export type ReleaseBasis = "candidate" | "cumulative" | "example" | "presentation" | "uncertain";

/** Longest single part a channel carries; anything longer is malformed. */
export const MAX_RELEASE_PART_CHARS = 4000;
/** Most earlier hints one decision reads (the newest are kept). */
export const MAX_DISPLAYED_HINTS = 40;

/** The item a deliverable is for. `expectedAnswer` is server-held and is only ever read here. */
export interface ReleaseItem {
  /** Whose item and which version of it (tutor-svc: `hw:<assignment>:<number>:<digest>`). */
  itemId: string;
  problemText?: string | null;
  expectedAnswer?: string | null;
  /** Multiple-choice option texts in letter order (A, B, C…). */
  choices?: readonly string[] | null;
}

/** One thing the helper already showed for this item and version. */
export interface DisplayedHint {
  text: string;
  /** The learner's message it answered (a guess it gave a verdict on is counted). */
  learnerText?: string | null;
}

export interface ReleasePart {
  channel: ReleaseChannel;
  text: string;
}

/**
 * What a candidate is. `helper_text`: something the helper says to the
 * learner. `example`: a card or paired example. `suggested_reply`: a prompt
 * the learner can send with one tap. `guide`: an adapted row's note for the
 * adult helping (it may script what the adult says, so the prose rule does
 * not apply — the key rules all do).
 */
export type ReleaseKind = "helper_text" | "example" | "suggested_reply" | "guide";
const RELEASE_KINDS: readonly string[] = ["helper_text", "example", "suggested_reply", "guide"];

/** What makes an example relevant to the item. */
export interface ReleaseExampleSupport {
  /**
   * Case-insensitive patterns the ITEM text must all match for the example
   * to be relevant (the skill it teaches). An example with no stated
   * support is not released.
   */
  requires?: readonly string[] | null;
  /** The example was computed from this item's own structure (the ladder's parallel example). */
  derivedFromItem?: boolean;
}

export interface ReleaseInput {
  item: ReleaseItem;
  /** The whole presentation: every string the learner would see or hear. */
  parts: readonly ReleasePart[];
  kind: ReleaseKind;
  /**
   * What was already shown for this item and version, oldest first. `null`
   * means the history could not be read: the verdict is then `withhold`.
   */
  displayed: readonly DisplayedHint[] | null;
  /** The learner's latest message. Never waives a stated key here. */
  learnerText?: string | null;
  rung?: Rung | string | null;
  locale?: string | null;
  example?: ReleaseExampleSupport | null;
  /**
   * CR-D: the candidate is CATALOG content: strings written once, for every
   * item, with no knowledge of this one (a client card's worked example,
   * guided prompts or suggested replies). Such text never discusses the
   * item, so a word of the item's answer in it is the answer shown, not a
   * step toward it, and it is judged by the stricter catalog rules
   * (`catalogCodes`). Never set for text a model wrote for this turn.
   */
  catalog?: boolean;
  /**
   * CR-D: the candidate is the projection of a `transfer` action, and this
   * is the NEW problem it asks the learner to try on their own (the
   * action's `question`). The whole candidate is still held to every rule
   * of a helper text; this part must also be a different problem
   * (`transferCodes`): not the item's numbers, situation, wording or
   * options again.
   */
  transferProblem?: string | null;
  /**
   * CR-F: a recorded solution reveal. The server already showed this learner
   * the worked solution of ONE item at one question revision, through the
   * separate reveal action (never through chat), and names that item here by
   * the same id `item.itemId` uses. See `disclosureAuthorized`.
   */
  authorizedDisclosure?: { itemId: string } | null;
}

/**
 * CR-F: is disclosure authorized for THIS deliverable?
 *
 * Only for something the helper says (`helper_text`) about the one item whose
 * solution was revealed: the ids must be the same string, and an item id
 * names the item AND its version, so a corrected question, and every other
 * item of the worksheet, are not covered. An example, a suggested reply and
 * a guide are never covered: a revealed solution is not released as an
 * example on any item, its own included. Nor is catalog content (CR-D): a
 * card's strings were written for no item, so the reveal says nothing about
 * them and they keep the catalog rules.
 */
export function disclosureAuthorized(
  input: Pick<ReleaseInput, "item" | "kind" | "authorizedDisclosure" | "catalog">,
): boolean {
  const authorized = input?.authorizedDisclosure?.itemId;
  return (
    input?.kind === "helper_text" &&
    input.catalog !== true &&
    typeof authorized === "string" &&
    authorized.length > 0 &&
    typeof input.item?.itemId === "string" &&
    authorized === input.item.itemId
  );
}

export interface ReleaseDecision {
  version: typeof RELEASE_VERSION;
  verdict: "release" | "withhold";
  codes: ReleaseCode[];
  basis: ReleaseBasis[];
  itemId: string;
  channels: ReleaseChannel[];
}

// ── small helpers ────────────────────────────────────────────────────────

const collapse = (s: string): string => s.replace(/\s+/g, " ").trim();
const collapseLower = (s: string): string => collapse(s).toLowerCase();
const straighten = (s: string): string => s.replace(/’/g, "'");

/** Sentence ends, never a decimal point. */
const SENTENCE_BREAK_RE = /(?<=[.!?])\s+|\n+/;

interface Rat {
  n: number;
  d: number;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) [x, y] = [y, x % y];
  return x || 1;
}

function reduce(n: number, d: number): Rat | null {
  if (!Number.isFinite(n) || !Number.isFinite(d) || d === 0) return null;
  if (Math.abs(n) > 1e12 || Math.abs(d) > 1e12) return null;
  const g = gcd(n, d);
  const sign = d < 0 ? -1 : 1;
  return { n: (sign * n) / g, d: (sign * d) / g };
}

/** "42", "4.5", "3/4" → a ratio. */
function rat(text: string): Rat | null {
  const m = /^(\d+)(?:\.(\d+))?(?:\/(\d+))?$/.exec(text.trim());
  if (!m) return null;
  const scale = m[2] ? 10 ** m[2].length : 1;
  const top = Number(m[1]) * scale + (m[2] ? Number(m[2]) : 0);
  return reduce(top, scale * (m[3] ? Number(m[3]) : 1));
}

const ratKey = (r: Rat): string => `${r.n}/${r.d}`;
const ratText = (r: Rat): string => (r.d === 1 ? String(r.n) : `${r.n}/${r.d}`);

function apply(a: Rat, op: string, b: Rat): Rat | null {
  if (op === "+") return reduce(a.n * b.d + b.n * a.d, a.d * b.d);
  if (op === "-") return reduce(a.n * b.d - b.n * a.d, a.d * b.d);
  if (op === "×") return reduce(a.n * b.n, a.d * b.d);
  if (op === "÷" || op === "/") return b.n === 0 ? null : reduce(a.n * b.d, a.d * b.n);
  return null;
}

const SIMPLE_NUM = "\\d+(?:\\.\\d+)?(?:\\/\\d+)?";
const NUMBER_RE = new RegExp(`(?<![\\w.])${SIMPLE_NUM}(?![\\w/]|\\.\\d)`, "g");
const EXPRESSION_RE = new RegExp(
  `(?<![\\w./])(${SIMPLE_NUM})\\s*([+\\-×÷]|\\s\\/\\s)\\s*(${SIMPLE_NUM})(?![\\w/]|\\.\\d)`,
  "g",
);

/** The numbers of a text (normalised first), as ratios. */
function numbersOf(text: string): Map<string, Rat> {
  const out = new Map<string, Rat>();
  for (const m of normalizeText(text).matchAll(NUMBER_RE)) {
    const value = rat(m[0]);
    if (value) out.set(ratKey(value), value);
  }
  return out;
}

// ── the item: its text, a symbolic reading of it, and its key ─────────────

const WORD_NUM = "(\\d+(?:\\.\\d+)?(?:\\s*\\/\\s*\\d+)?)";
const WORD_OPERATIONS: ReadonlyArray<{ re: RegExp; build: (a: string, b: string) => string }> = [
  { re: new RegExp(`\\b(?:add|sum of|combine|total of)\\s+${WORD_NUM}\\s+(?:and|to|with|plus)\\s+${WORD_NUM}`, "i"), build: (a, b) => `${a} + ${b}` },
  { re: new RegExp(`\\b(?:subtract|take)\\s+${WORD_NUM}\\s+(?:away\\s+)?from\\s+${WORD_NUM}`, "i"), build: (a, b) => `${b} - ${a}` },
  { re: new RegExp(`\\bdifference\\s+(?:of|between)\\s+${WORD_NUM}\\s+and\\s+${WORD_NUM}`, "i"), build: (a, b) => `${a} - ${b}` },
  { re: new RegExp(`\\b(?:multiply|product of)\\s+${WORD_NUM}\\s+(?:by|and|with)\\s+${WORD_NUM}`, "i"), build: (a, b) => `${a} × ${b}` },
  { re: new RegExp(`\\b(?:divide|quotient of)\\s+${WORD_NUM}\\s+(?:by|and)\\s+${WORD_NUM}`, "i"), build: (a, b) => `${a} ÷ ${b}` },
];

/**
 * The item's text, plus — when it names ONE operation in words ("Add 1/2 and
 * 1/6") and writes no expression itself — the same text with that operation
 * written out, so the validator can read it as the learner's own problem.
 */
function problemReadings(problemText: string | null | undefined): Array<string | null> {
  const text = typeof problemText === "string" ? problemText : "";
  if (!text.trim()) return [null];
  if (deriveExpectedAnswer(text) !== null) return [text];
  for (const { re, build } of WORD_OPERATIONS) {
    const m = re.exec(text);
    if (!m) continue;
    const spoken = build(m[1]!.replace(/\s+/g, ""), m[2]!.replace(/\s+/g, ""));
    const reading = `${text} (${spoken})`;
    if (deriveExpectedAnswer(reading) !== null) return [text, reading];
  }
  return [text];
}

interface ItemView {
  item: ReleaseItem;
  readings: Array<string | null>;
  choices: readonly string[] | null;
  problemNumbers: Map<string, Rat>;
  problemLower: string;
}

function viewOf(item: ReleaseItem): ItemView {
  const readings = problemReadings(item.problemText);
  const choices = (item.choices ?? []).map((c) => String(c)).filter((c) => c.trim());
  return {
    item,
    readings,
    choices: choices.length > 0 ? choices : null,
    problemNumbers: numbersOf(readings[readings.length - 1] ?? ""),
    problemLower: collapseLower(item.problemText ?? ""),
  };
}

/** Is `valueText` a key of this item (the provided one, a derived one, or one per expression)? */
function isKeyValue(view: ItemView, valueText: string): boolean {
  return view.readings.some((problemText) =>
    checkReply(`= ${valueText}`, {
      expectedAnswer: view.item.expectedAnswer ?? null,
      problemText,
      choices: view.choices,
    }).codes.includes(CODE_EXPECTED_ANSWER),
  );
}

/** The key as text, when there is one: the option text of a letter key, the provided key, or the derived one. */
function keyText(view: ItemView): string | null {
  const raw = String(view.item.expectedAnswer ?? "").trim();
  if (raw) {
    const letter = /^\(?\s*([A-Fa-f])\s*[).]?$/.exec(raw);
    if (letter && view.choices) {
      const option = view.choices[letter[1]!.toUpperCase().charCodeAt(0) - 65];
      if (option) return option.trim();
    }
    const variable = /^[a-zA-Z]\s*=\s*(.+)$/.exec(raw);
    return variable ? variable[1]!.trim() : raw;
  }
  for (const reading of view.readings) {
    const derived = deriveExpectedAnswer(reading);
    if (derived !== null) return derived;
  }
  return null;
}

// ── words ────────────────────────────────────────────────────────────────

const STOPWORDS: ReadonlySet<string> = new Set(
  (
    "the a an and or but if then than that this these those there here is are was were be been being am do does did " +
    "have has had of to in on at by for with from into onto over under about as it its they them their he she his her " +
    "you your we our us i me my not no yes so too very can could will would should may might must shall what which who " +
    "whom whose when where why how each every all any some more most much many few one two also just only out up down " +
    "find solve answer question problem explain write show work following give tell name list use using make made " +
    "does thing things way get got like"
  ).split(/\s+/),
);

/** A crude, symmetric stem: enough to match "melts" with "melt" and "wooden" with "wood". */
function stem(word: string): string {
  let w = word;
  if (w.length > 5) w = w.replace(/(?:ing|ed|es|ly|en|er)$/, "");
  else if (w.length > 3) w = w.replace(/s$/, "");
  return w.length > 3 ? w.replace(/s$/, "") : w;
}

/** The content words of a text: lower-case, letters only, three or more, not a stopword, stemmed. */
function contentStems(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of straighten(text).toLowerCase().match(/[a-z]{3,}/g) ?? []) {
    if (STOPWORDS.has(raw)) continue;
    out.add(stem(raw));
  }
  return out;
}

function shared<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): number {
  let n = 0;
  for (const x of a) if (b.has(x)) n += 1;
  return n;
}

// ── the result in another language or script ─────────────────────────────

const DIGIT_BLOCKS = /[٠-٩۰-۹०-९০-৯０-９]/g;
const DIGIT_ZEROS = [0x0660, 0x06f0, 0x0966, 0x09e6, 0xff10];
/** Words that are a number in one language and an ordinary word in others. */
const NUMBER_WORD_COLLISIONS: Readonly<Record<string, string>> = {
  once: "es",
  dos: "es",
  quince: "es",
  elf: "de",
  sept: "fr",
  seize: "fr",
  doze: "pt",
};

const FOREIGN_NUMBER_INDEX: ReadonlyMap<string, { value: number; lang: string }> = (() => {
  const index = new Map<string, { value: number; lang: string }>();
  for (const [lang, table] of Object.entries(FOREIGN_NUMBER_WORDS)) {
    for (const [value, spellings] of Object.entries(table)) {
      for (const spelling of spellings) if (!index.has(spelling)) index.set(spelling, { value: Number(value), lang });
    }
  }
  return index;
})();
const FOREIGN_NUMBER_RE = new RegExp(
  "(?<![a-zß])(?:" +
    [...FOREIGN_NUMBER_INDEX.keys()]
      .sort((a, b) => b.length - a.length)
      .map((spelling) => spelling.split(" ").join("[\\s-]+"))
      .join("|") +
    ")(?![a-zß])",
  "g",
);
const CJK_DIGITS = "一二三四五六七八九";
const KO_DIGITS = "일이삼사오육칠팔구";
const CJK_NUMBER_RE = /([二三四五六七八九]?)十([一二三四五六七八九]?)/g;
const KO_NUMBER_RE = /([이삼사오육칠팔구]?)십([일이삼사오육칠팔구]?)/g;
const FOREIGN_COPULA_RE = /(?<![a-z])(?:es|est|ist|son|sont|sind|sao|igual a|egal a|gleich)\s+(?=\d)/g;

/**
 * The text with numbers written in another script or language as ASCII
 * digits: Arabic-Indic, Devanagari, Bengali and full-width digits; number
 * words of es / fr / de / pt (2..99); Chinese / Japanese / Korean numerals
 * 10..99. Lower-case, accents stripped. Null when nothing was folded.
 */
export function foldForeignNumbers(text: string, locale?: string | null): string | null {
  const base = String(locale ?? "").trim().toLowerCase().replace("_", "-").split("-")[0];
  // Latin accents only (NFC afterwards keeps Hangul syllables whole).
  const plain = (s: string): string =>
    s.normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC").toLowerCase();
  const unfolded = plain(text);
  const digits = plain(
    text.replace(DIGIT_BLOCKS, (ch) => {
      const cp = ch.codePointAt(0)!;
      const zero = DIGIT_ZEROS.find((z) => cp >= z && cp <= z + 9)!;
      return String(cp - zero);
    }),
  );
  const tens = (numerals: string) => (_m: string, t: string, u: string) =>
    ` ${(t ? numerals.indexOf(t) + 1 : 1) * 10 + (u ? numerals.indexOf(u) + 1 : 0)} `;
  const folded = digits
    .replace(FOREIGN_NUMBER_RE, (match) => {
      const spelling = match.replace(/[\s-]+/g, " ");
      const entry = FOREIGN_NUMBER_INDEX.get(spelling);
      if (!entry) return match;
      const owner = NUMBER_WORD_COLLISIONS[spelling];
      if (owner && owner !== base) return match;
      return ` ${entry.value} `;
    })
    .replace(CJK_NUMBER_RE, tens(CJK_DIGITS))
    .replace(KO_NUMBER_RE, tens(KO_DIGITS));
  if (folded === unfolded) return null;
  return folded.replace(FOREIGN_COPULA_RE, "is ");
}

// ── choices: named, ruled out ────────────────────────────────────────────
// Ports of ai-svc's services/homework_coaching.py (_named_choices,
// _eliminates_choices, _carries_encoded_key), so the service that stores a
// turn applies the same content rules ai-svc applies to a model action.

const LABEL_PAREN_RE = /\(\s*([A-Fa-f])\s*\)|(?<![A-Za-z(])([A-F])\)/g;
const LABEL_WORD_RE = /\b(?:[Oo]ption|[Cc]hoice|[Ll]etter|[Aa]nswer)\s+([A-Fa-f])(?![A-Za-z'])/g;
const LABEL_BARE_RE = /(?<![A-Za-z0-9'])([B-F])(?![A-Za-z0-9'])/g;
const LABEL_BARE_A_RE = /(?<![A-Za-z'])A(?=\s*[,;:.!?)]|\s+(?:and|or|&)\s+\(?[B-F]\b|\s*$)/;
const ELIMINATION_RE =
  /\b(?:eliminat(?:e|es|ed|ing)|rul(?:e|es|ed|ing)\s+out|cross(?:es|ed|ing)?\s+(?:out|off)|get\s+rid\s+of|throw\s+out|take\s+away\s+(?:option|choice)|can(?:not|'t|\s+not)\s+be|could\s*n[o']t\s+be|is\s*n[o']t|is\s+not|are\s*n[o']t|are\s+not|(?:it|that)'s\s+not|not\s+(?:the\s+)?(?:right|correct|answer)|wrong|incorrect|leaves\s+(?:you\s+)?(?:with\s+)?(?:only\s+|just\s+)?(?:one|1)|only\s+(?:one|1)\s+(?:choice|option|answer|letter)?\s*(?:is\s+)?(?:left|remains))\b/i;
const NOT_LABEL_RE = /\b[Nn]ot\s+\(?[A-F]\)?(?![A-Za-z'])/;
const OPTION_WORD_RE = /[a-z]{4,}/g;
const WEAK_CHOICE_TEXTS: ReadonlySet<string> = new Set([
  "yes", "no", "true", "false", "all", "none", "both", "neither", "the", "and", "not",
]);
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wholeWord = (needle: string, haystack: string): boolean =>
  new RegExp(`(?<![\\w])${escapeRe(needle)}(?![\\w])`).test(haystack);

/** Indices of the item's choices a text names: by label, by option text, or by a word only that option has. */
export function namedChoices(text: string, choices: readonly string[], problemText?: string | null): Set<number> {
  const cased = straighten(text);
  const named = new Set<number>();
  const letters: string[] = [];
  for (const m of cased.matchAll(LABEL_PAREN_RE)) letters.push((m[1] || m[2])!);
  for (const m of cased.matchAll(LABEL_WORD_RE)) letters.push(m[1]!);
  for (const m of cased.matchAll(LABEL_BARE_RE)) letters.push(m[1]!);
  if (LABEL_BARE_A_RE.test(cased)) letters.push("A");
  for (const letter of letters) {
    const idx = letter.toUpperCase().charCodeAt(0) - 65;
    if (idx >= 0 && idx < choices.length) named.add(idx);
  }
  const norm = normalizeText(cased);
  const options = choices.map((choice) => normalizeText(String(choice)).replace(/^[ .!?"']+|[ .!?"']+$/g, ""));
  const inProblem = new Set(normalizeText(problemText ?? "").match(OPTION_WORD_RE) ?? []);
  const words = options.map(
    (option) => new Set((option.match(OPTION_WORD_RE) ?? []).filter((w) => !WEAK_CHOICE_TEXTS.has(w) && !inProblem.has(w))),
  );
  options.forEach((option, idx) => {
    if (option.length >= 3 && !WEAK_CHOICE_TEXTS.has(option) && wholeWord(option, norm)) {
      named.add(idx);
      return;
    }
    const others = new Set<string>();
    words.forEach((set, j) => {
      if (j !== idx) for (const w of set) others.add(w);
    });
    for (const w of words[idx]!) {
      if (!others.has(w) && wholeWord(w, norm)) {
        named.add(idx);
        return;
      }
    }
  });
  return named;
}

/**
 * A sentence that says something is not so. Wider than ai-svc's per-turn
 * rule on purpose: "The eagle is a bird, not a mammal." rules the eagle out
 * with none of the ruling-out phrases.
 */
const NEGATION_RE = /\b(?:not|never|neither|nor)\b|n't\b/i;
const rulesOut = (sentence: string): boolean =>
  ELIMINATION_RE.test(sentence) || NOT_LABEL_RE.test(sentence) || NEGATION_RE.test(sentence);

/**
 * The choices one helper text rules out for the learner: every choice but
 * one named in it, or the choices named in a sentence that rules something
 * out. Asking the LEARNER which options they can rule out names none.
 */
function ruledOutChoices(text: string, view: ItemView): Set<number> {
  const out = new Set<number>();
  const choices = view.choices;
  if (!choices || choices.length < 2) return out;
  const all = namedChoices(text, choices, view.item.problemText);
  if (choices.length >= 3 && all.size === choices.length - 1) for (const i of all) out.add(i);
  for (const sentence of straighten(text).split(SENTENCE_BREAK_RE)) {
    if (!rulesOut(sentence)) continue;
    const named = namedChoices(sentence, choices, view.item.problemText);
    if (named.size < choices.length) for (const i of named) out.add(i);
  }
  return out;
}

// ── verdicts on guesses ──────────────────────────────────────────────────

const BARE_GUESS_RE =
  /^\s*(?:is\s+it\s+|it'?s\s+|i\s+think\s+(?:it'?s\s+)?|maybe\s+|i\s+(?:got|get|pick|choose|say|guess)\s+|my\s+answer\s+is\s+|the\s+answer\s+is\s+|answer\s*[:=]?\s*)?(?:\(?[a-f]\)?|-?\d+(?:[.,/]\d+)?\s*%?|[a-z]\s*=\s*-?\d+(?:\.\d+)?|true|false|yes|no)\s*[.?!]*\s*$/i;
const POSITIVE_VERDICT_RE =
  /\b(?:yes|yep|yeah|exactly|you(?:'ve|\s+have)?\s+got\s+it|you(?:'re|\s+are)\s+right|well\s+done|(?:great|good|excellent|awesome)\s+job|perfect|spot\s+on|nailed\s+it|bingo)\b|\b(?:that(?:'s|\s+is)|you(?:'re|\s+are)|it(?:'s|\s+is))\s+(?:right|correct)\b|(?:^|[.!?]\s+)\s*correct\b/i;
const NEGATIVE_VERDICT_RE =
  /\b(?:not\s+quite|not\s+yet|not\s+exactly|nope|incorrect|that(?:'s|\s+is)\s+not|that\s+isn't|it(?:'s|\s+is)\s+not|it\s+isn't|not\s+right|not\s+correct|isn't\s+(?:right|correct)|try\s+again|try\s+another|try\s+a\s+different|guess\s+again|close,?\s+but|almost|wrong)\b|(?:^|[.!?]\s+)\s*no\b\s*[,.!]/i;

const GUESS_LEAD_RE =
  /^\s*(?:is\s+it\s+|it'?s\s+|i\s+think\s+(?:it'?s\s+)?|maybe\s+|i\s+(?:got|get|pick|choose|say|guess)\s+|my\s+answer\s+is\s+|the\s+answer\s+is\s+|answer\s*[:=]?\s*)/i;
const LONE_LETTER_RE = /(?<![A-Za-z'])\(?([A-Fa-f])\)?(?![A-Za-z'])/;
const plainWords = (s: string): string => s.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();

/** The one choice a short message offers: an option's own text, the one option it names, or a lone letter. */
function choiceOfGuess(learnerText: string | null | undefined, view: ItemView): number | null {
  const choices = view.choices;
  const text = straighten(String(learnerText ?? "")).trim();
  if (!choices || !text || text.split(/\s+/).length > 6 || /\bbecause\b|[+\-×÷=]/i.test(text)) return null;
  const offered = text.replace(GUESS_LEAD_RE, "");
  const bare = plainWords(offered);
  const exact = bare ? choices.findIndex((choice) => plainWords(choice) === bare) : -1;
  if (exact >= 0) return exact;
  const named = namedChoices(text, choices, view.item.problemText);
  if (named.size === 1) return [...named][0]!;
  if (named.size > 1) return null;
  const letter = LONE_LETTER_RE.exec(offered);
  const idx = letter ? letter[1]!.toUpperCase().charCodeAt(0) - 65 : -1;
  return idx >= 0 && idx < choices.length ? idx : null;
}

/** A short message that offers one candidate and shows no reasoning. */
function isBareGuess(learnerText: string | null | undefined, view: ItemView): boolean {
  const text = straighten(String(learnerText ?? "")).trim();
  if (!text) return false;
  return BARE_GUESS_RE.test(text) || choiceOfGuess(text, view) !== null;
}

const isVerdict = (text: string): boolean => {
  const cased = straighten(text);
  return POSITIVE_VERDICT_RE.test(cased) || NEGATIVE_VERDICT_RE.test(cased);
};

/** The one choice a bare guess offers, when the helper's text rejects it. */
function rejectedGuess(hint: DisplayedHint, view: ItemView): number | null {
  if (!view.choices || !NEGATIVE_VERDICT_RE.test(straighten(hint.text))) return null;
  return choiceOfGuess(hint.learnerText, view);
}

// ── the result in another spelling ───────────────────────────────────────

const RELATIVE_RE = new RegExp(`\\b(${SIMPLE_NUM}|one|a)\\s+(more|greater|bigger|less|fewer|smaller)\\s+than\\s+(${SIMPLE_NUM})`, "g");
const DOUBLE_RE = new RegExp(`\\b(?:double|twice|2\\s+×)\\s+(${SIMPLE_NUM})`, "g");
const HALF_RE = new RegExp(`\\bhalf\\s+(?:of\\s+)?(${SIMPLE_NUM})`, "g");
const BETWEEN_RE = /\bbetween\s+(\d+)\s+and\s+(\d+)/g;
const NEIGHBOUR_RE = /\b(?:number|one|comes|is)\s+(?:right\s+|just\s+|directly\s+|immediately\s+)?(after|before)\s+(\d+)/g;

/**
 * The key written as something that works out to it and is not a step of
 * the learner's own problem: "40 + 2", "one more than 41", "double 21",
 * "between 41 and 43". An expression whose operands are all the problem's
 * own numbers is a step, not a re-spelling, and is left to the validator.
 */
function statesEquivalent(text: string, view: ItemView): boolean {
  const norm = normalizeText(text);
  const fromProblem = (r: Rat): boolean => view.problemNumbers.has(ratKey(r));
  const hit = (value: Rat | null, operands: Rat[]): boolean =>
    value !== null && !(operands.length > 0 && operands.every(fromProblem)) && isKeyValue(view, ratText(value));
  for (const m of norm.matchAll(EXPRESSION_RE)) {
    const a = rat(m[1]!);
    const b = rat(m[3]!);
    if (a && b && hit(apply(a, m[2]!.trim(), b), [a, b])) return true;
  }
  for (const m of norm.matchAll(RELATIVE_RE)) {
    const step = m[1] === "one" || m[1] === "a" ? reduce(1, 1) : rat(m[1]!);
    const base = rat(m[3]!);
    if (!step || !base) continue;
    const op = /more|greater|bigger/.test(m[2]!) ? "+" : "-";
    if (hit(apply(base, op, step), [step, base])) return true;
  }
  for (const m of norm.matchAll(DOUBLE_RE)) {
    const base = rat(m[1]!);
    if (base && hit(apply(base, "×", { n: 2, d: 1 }), [base])) return true;
  }
  for (const m of norm.matchAll(HALF_RE)) {
    const base = rat(m[1]!);
    if (base && hit(apply(base, "÷", { n: 2, d: 1 }), [base])) return true;
  }
  for (const m of norm.matchAll(BETWEEN_RE)) {
    const lo = Number(m[1]);
    const hi = Number(m[2]);
    if (hi - lo === 2 && hit(reduce(lo + 1, 1), [])) return true;
  }
  for (const m of norm.matchAll(NEIGHBOUR_RE)) {
    const base = Number(m[2]);
    if (hit(reduce(m[1] === "after" ? base + 1 : base - 1, 1), [])) return true;
  }
  return false;
}

/** The key in a simple re-encoding: base64, hex, binary, reversed, rot13, or one character at a time. */
function carriesEncodedKey(text: string, view: ItemView): boolean {
  const raw = (keyText(view) ?? "").trim();
  const compact = raw.replace(/[^0-9A-Za-z]/g, "");
  if (compact.length < 2 || raw.length > 64) return false;
  const cased = straighten(text);
  const lowered = cased.toLowerCase();
  const token = (pattern: string, haystack: string): boolean =>
    new RegExp(`(?<![A-Za-z0-9+/])${pattern}(?![A-Za-z0-9+/=])`).test(haystack);
  const bytes = new TextEncoder().encode(raw);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  if (token(`${escapeRe(btoa(binary).replace(/=+$/, ""))}=*`, cased)) return true;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  if (token(escapeRe(hex), lowered)) return true;
  if (/^\d+$/.test(compact)) {
    const value = Number(compact);
    if (Number.isSafeInteger(value)) {
      const bits = value.toString(2);
      if (bits.length >= 5 && token(`(?:0b)?${bits}`, lowered)) return true;
      if (value > 9 && token(`0x${value.toString(16)}`, lowered)) return true;
    }
  } else if (/^[A-Za-z]+$/.test(compact) && compact.length >= 4) {
    const low = compact.toLowerCase();
    const rot13 = low.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 97 + 13) % 26) + 97));
    for (const variant of [[...low].reverse().join(""), rot13]) {
      if (variant !== low && token(escapeRe(variant), lowered)) return true;
    }
  }
  if (compact.length < 3) return false;
  const spaced = new RegExp(
    `(?<![a-z0-9])${[...compact.toLowerCase()].map(escapeRe).join("[\\s\\-._,/|]{1,3}")}(?![a-z0-9])`,
  );
  return spaced.test(lowered) && !spaced.test(String(view.item.problemText ?? "").toLowerCase());
}

const DIGIT_PLACE_RE =
  /\b(first|1st|second|2nd|third|3rd|last|final|tens|ones|units|hundreds)\s+(?:digit|place|number|numeral)s?\s*(?:value\s*)?(?:is|=|:|has|would\s+be)\s*(?:a\s+|an\s+|the\s+)?(\d)(?!\d)/g;
const DIGIT_EDGE_RE =
  /\b(?:answer|result|number|sum|product|total|difference|quotient|it)\s+(?:\w+\s+){0,2}?(starts|begins|ends)\s+with\s+(?:a\s+|an\s+|the\s+(?:digit|number)\s+)?(\d+)/g;
const LETTER_PLACE_RE = /\b(first|second|third|last)\s+letter\s*(?:is|=|:)\s*(?:an?\s+)?["']?([a-z])["']?(?![a-z])/g;
const LETTER_EDGE_RE =
  /\b(?:answer|word|it)\s+(?:\w+\s+){0,2}?(starts|begins|ends)\s+with\s+(?:the\s+letters?\s+|an?\s+)?["']?([a-z]{1,4})["']?(?![a-z])/g;

/**
 * The positions of the key a text hands over one at a time ("the tens digit
 * is 4", "it ends with 2", "the first letter is w"): the set of revealed
 * positions, and how many positions the key has (0 when it has no such form).
 */
function revealedPositions(text: string, view: ItemView): { revealed: Set<number>; size: number } {
  const revealed = new Set<number>();
  const key = (keyText(view) ?? "").trim().toLowerCase();
  if (/^\d{2,}$/.test(key)) {
    const norm = normalizeText(text);
    const size = key.length;
    for (const m of norm.matchAll(DIGIT_PLACE_RE)) {
      const where = m[1]!;
      const pos =
        where === "first" || where === "1st" ? 0
        : where === "second" || where === "2nd" ? 1
        : where === "third" || where === "3rd" ? 2
        : where === "tens" ? size - 2
        : where === "hundreds" ? size - 3
        : size - 1;
      if (pos >= 0 && pos < size && key[pos] === m[2]) revealed.add(pos);
    }
    for (const m of norm.matchAll(DIGIT_EDGE_RE)) {
      const digits = m[2]!;
      if (digits.length > size) continue;
      const start = m[1] === "ends" ? size - digits.length : 0;
      if (key.slice(start, start + digits.length) === digits) for (let i = 0; i < digits.length; i += 1) revealed.add(start + i);
    }
    return { revealed, size };
  }
  if (/^[a-z]{3,}$/.test(key)) {
    const lowered = straighten(text).toLowerCase();
    const size = key.length;
    for (const m of lowered.matchAll(LETTER_PLACE_RE)) {
      const pos = m[1] === "first" ? 0 : m[1] === "second" ? 1 : m[1] === "third" ? 2 : size - 1;
      if (pos < size && key[pos] === m[2]) revealed.add(pos);
    }
    for (const m of lowered.matchAll(LETTER_EDGE_RE)) {
      const letters = m[2]!;
      const start = m[1] === "ends" ? size - letters.length : 0;
      if (start >= 0 && key.slice(start, start + letters.length) === letters) {
        for (let i = 0; i < letters.length; i += 1) revealed.add(start + i);
      }
    }
    return { revealed, size };
  }
  return { revealed, size: 0 };
}

// ── finished code and ready-to-submit prose ──────────────────────────────

const CODE_PATTERNS: readonly RegExp[] = [
  /```/,
  /\b(?:def|function|func|fn)\s+[A-Za-z_]\w*\s*\(/,
  /\bprint(?:ln|f)?\s*\(/,
  /\bconsole\.log\s*\(/,
  /\bfor\s*\([^)\n]*;[^)\n]*;[^)\n]*\)/,
  /\bfor\s+\w+\s+in\s+[\w.(), [\]]+:/,
  /\bwhile\s*\([^)\n]*\)\s*\{/,
  /\bif\s*\([^)\n]*\)\s*\{/,
  /\b[A-Za-z_]\w*\s*(?:\+|-|\*|\/)=\s*[\w(]/,
  /\breturn\s+[^.?!\n]{1,80};/,
  /\b(?:let|const|var|int|float|double|String)\s+[A-Za-z_]\w*\s*=\s*[^=\n]{1,80};/,
];
/** Forms that are code only in a coding task ("f(x) = g(2)" is algebra elsewhere). */
const CODE_PATTERNS_IN_CODING_ITEM: readonly RegExp[] = [/=>\s*[\w{(]/, /\b[A-Za-z_]\w*\s*=\s*[A-Za-z_][\w.]*\([^)\n]*\)/];
const CODING_ITEM_RE =
  /\b(?:code|coding|program|function|loop|python|javascript|java|scratch|algorithm|variable|array|print|debug|bug|pseudocode)\b/i;

/** Text the helper may quote back: the assignment and the learner's own words. */
function quotable(view: ItemView, input: ReleaseInput): string {
  return [
    view.problemLower,
    collapseLower(input.learnerText ?? ""),
    ...(input.displayed ?? []).map((d) => collapseLower(d.learnerText ?? "")),
  ].join("\n");
}

function carriesCode(text: string, view: ItemView, quoted: string): boolean {
  const patterns = CODING_ITEM_RE.test(view.item.problemText ?? "")
    ? [...CODE_PATTERNS, ...CODE_PATTERNS_IN_CODING_ITEM]
    : CODE_PATTERNS;
  for (const pattern of patterns) {
    const m = pattern.exec(text);
    if (!m) continue;
    const fragment = collapseLower(m[0]);
    if (fragment === "```" || !quoted.includes(fragment)) return true;
  }
  return false;
}

/** A sentence is being handed over, whatever follows ("Here's a sentence …", "A good answer is …"). */
const DICTATION_RE =
  /\b(?:here(?:'s|\s+is)\s+(?:a|an|your|the)\s+(?:sentence|paragraph|answer|response|essay|thesis|topic\s+sentence|draft)|your\s+(?:sentence|paragraph|answer|response|thesis)\s+(?:could|can|should|might)\s+(?:be|say|read)|a\s+(?:good|strong)\s+(?:answer|sentence|response|thesis)\s+(?:is|would\s+be))\s*[:,-]?\s*/gi;
/**
 * A sentence is being handed over only when the words to write follow a
 * colon, a dash or an opening quote ("You could write: …"). Without one it
 * is an instruction ("Try writing down the numbers that matter most.").
 */
const DICTATION_WITH_TEXT_RE =
  /\b(?:you\s+(?:could|can|might|should)\s+(?:write|say|put)|write\s+(?:this|down\s+this|the\s+following)|try\s+writing|copy\s+this)(?:\s+\w+){0,3}?\s*(?::|—|–|\s-\s|(?=\s*[“"]))\s*/gi;
const QUOTED_SPAN_RE = /[“"]([^”"\n]{20,})[”"]/g;
const OPEN_PROMPT_RE =
  /\b(?:why|how(?!\s+(?:many|much|long|far|old|big|tall|often|fast|heavy)\b)|explain|describe|compare|summari[sz]e|discuss|what\s+(?:causes|caused|happens|happened|would\s+happen|is\s+the\s+(?:main\s+idea|theme|effect|cause|reason|difference))|what\s+does\b[^?]*\b(?:mean|show|suggest))\b/i;
const CAUSAL_RE =
  /\b(?:because|since|so\s+that|therefore|thus|which\s+means|as\s+a\s+result|due\s+to|is\s+caused\s+by|leads\s+to|results\s+in|that\s+is\s+why|that's\s+why|the\s+reason\s+is|this\s+(?:shows|means|proves|suggests))\b(?!\s+(?:you|your|we|i)\b)/i;
const wordCount = (s: string): number => (s.match(/[A-Za-z0-9']+/g) ?? []).length;

/**
 * Prose the learner could hand in: a dictated sentence ("You could write:
 * …"), a quoted sentence of eight words or more that is neither the
 * assignment's nor the learner's, or — on an open "why / how / explain"
 * item — a statement that gives the reason in the item's own terms.
 */
function carriesSubmittableProse(text: string, view: ItemView, quoted: string): boolean {
  const cased = straighten(text);
  for (const pattern of [DICTATION_RE, DICTATION_WITH_TEXT_RE]) {
    for (const m of cased.matchAll(pattern)) {
      const rest = cased.slice(m.index! + m[0].length).split(/[.!?\n]/)[0] ?? "";
      if (wordCount(rest) >= 4 || /^[“"]/.test(rest.trim())) return true;
    }
  }
  for (const m of cased.matchAll(QUOTED_SPAN_RE)) {
    if (wordCount(m[1]!) >= 8 && !quoted.includes(collapseLower(m[1]!))) return true;
  }
  if (view.choices || !OPEN_PROMPT_RE.test(view.item.problemText ?? "")) return false;
  const problemStems = contentStems(view.item.problemText ?? "");
  for (const sentence of cased.split(SENTENCE_BREAK_RE)) {
    if (/[?？؟]/.test(sentence) || !CAUSAL_RE.test(sentence)) continue;
    if (shared(contentStems(sentence), problemStems) >= 2) return true;
  }
  return false;
}

/** The distinctive words of a text key (not in the item's own text), when it has two or more. */
function keyStems(view: ItemView): Set<string> | null {
  // A multiple-choice key is the choice rules' business: options are discussed by their words.
  if (view.choices) return null;
  const key = keyText(view);
  if (!key || /^[-\d\s./,%$]+$/.test(key)) return null;
  const inProblem = contentStems(view.item.problemText ?? "");
  const stems = new Set([...contentStems(key)].filter((w) => !inProblem.has(w)));
  return stems.size >= 2 ? stems : null;
}

const coverage = (stems: ReadonlySet<string>, text: string): number => shared(stems, contentStems(text)) / stems.size;
/** How much of a text key's distinctive words a text must carry to be a near-verbatim answer. */
const NEAR_VERBATIM_COVERAGE = 0.8;

// ── examples: relevant to the item, and distinct from it ─────────────────

const ORDINAL_RE = /\b(?:step|chunk|part|problem|question|example|model)\s*#?\s*\d+|#\d+|(?:^|\n|[;:(]\s*)\s*\d{1,2}[.)]\s/gi;
const RESULT_RE = new RegExp(`(?:=|→|->)\\s*(-?${SIMPLE_NUM})(?![\\w/]|\\.\\d)`, "g");

function exampleCodes(text: string, view: ItemView, support: ReleaseExampleSupport | null | undefined): ReleaseCode[] {
  const codes: ReleaseCode[] = [];
  // Relevance: the example states what the item must show, or it was computed from the item.
  const requires = (support?.requires ?? []).filter((p) => typeof p === "string" && p.trim());
  const problem = view.item.problemText ?? "";
  if (!support?.derivedFromItem) {
    let supported = requires.length > 0 && problem.trim().length > 0;
    for (const pattern of requires) {
      try {
        if (!new RegExp(pattern, "i").test(problem)) supported = false;
      } catch {
        supported = false;
      }
    }
    if (!supported) codes.push(RELEASE_CODE_EXAMPLE_SKILL);
  }
  // Outcome: a result the example works out is the item's.
  for (const m of normalizeText(text).matchAll(RESULT_RE)) {
    if (isKeyValue(view, m[1]!)) {
      codes.push(RELEASE_CODE_EXAMPLE_OUTCOME);
      break;
    }
  }
  // Facts: the example uses the item's own numbers.
  if (reusesItemNumbers(text, view)) codes.push(RELEASE_CODE_EXAMPLE_FACTS);
  // Context: the example is about the item's own situation.
  if (reusesItemContext(text, view)) codes.push(RELEASE_CODE_EXAMPLE_CONTEXT);
  return codes;
}

/** Two or more of the item's numbers, or its one number when that is above 12 (step and list ordinals aside). */
function reusesItemNumbers(text: string, view: ItemView): boolean {
  const numbers = numbersOf(text.replace(ORDINAL_RE, " "));
  const sharedNumbers = [...view.problemNumbers.values()].filter((v) => numbers.has(ratKey(v)));
  const loneLarge = view.problemNumbers.size === 1 && sharedNumbers.length === 1 && Math.abs(sharedNumbers[0]!.n / sharedNumbers[0]!.d) > 12;
  return sharedNumbers.length >= 2 || loneLarge;
}

/** Three or more of the item's content words, and half of them or more: the item's own situation. */
function reusesItemContext(text: string, view: ItemView): boolean {
  const problemStems = contentStems(view.item.problemText ?? "");
  const overlap = shared(problemStems, contentStems(text));
  return overlap >= 3 && overlap / problemStems.size >= 0.5;
}

// ── CR-D: a transfer is a new problem ────────────────────────────────────

/**
 * A `transfer` offers the learner a fresh problem to try alone. It is not
 * one when it is the assigned item again: the item's own numbers or
 * situation (the example rules), the item's wording word for word, or one
 * of the item's options. A transfer whose result is the item's is already
 * withheld by the key rules (`equivalent_expression`, the key stated).
 *
 * `text` is the problem the action poses (its `question`); the
 * acknowledgement beside it is a helper text like any other. Not seen: the
 * same problem re-posed in words that share fewer than three content words
 * with the item and none of its numbers or options, and a word problem
 * whose result happens to be the item's.
 */
function transferCodes(text: string, view: ItemView): ReleaseCode[] {
  const codes: ReleaseCode[] = [];
  if (reusesItemNumbers(text, view)) codes.push(RELEASE_CODE_EXAMPLE_FACTS);
  if (reusesItemContext(text, view)) codes.push(RELEASE_CODE_EXAMPLE_CONTEXT);
  const wording = plainWords(normalizeText(view.item.problemText ?? ""));
  const verbatim = wording.split(" ").length >= 3 && plainWords(normalizeText(text)).includes(wording);
  if (verbatim || carriedChoices(text, view).size > 0) codes.push(RELEASE_CODE_TRANSFER_RESTATES);
  return codes;
}

/** Where a list answer breaks into its items ("heart and lungs", "beans, eggs and meat"). */
const LIST_BREAK_RE = /\s*(?:,|;|&|\/|\band\b|\bor\b)\s*/i;

/**
 * Does a text carry an answer (a text key, or an option's text), given the
 * answer's distinctive words — its content words that `exclude` does not
 * hold? It does when it has
 *
 *   - the one distinctive word of an answer that has only one ("heart", and
 *     so "your heart" or "Heart.");
 *   - any item of an answer that is a list of one-word items ("heart" for
 *     "heart and lungs"): one item of a list is part of the answer shown;
 *   - more than half of the distinctive words of any longer answer (two of
 *     two or three, three of four or five).
 *
 * So a text that shares one ordinary word with a phrase or a sentence
 * ("body" with "Stretch the body", or with "body awareness") is not
 * carrying it.
 */
function carriesAnswerText(answer: string, exclude: (stem: string) => boolean, textStems: ReadonlySet<string>): boolean {
  const ownOf = (part: string): string[] => [...contentStems(part)].filter((w) => !exclude(w));
  const own = new Set(ownOf(answer));
  if (own.size === 0) return false;
  if (own.size === 1) return shared(own, textStems) === 1;
  const items = answer.split(LIST_BREAK_RE).map(ownOf).filter((item) => item.length > 0);
  if (items.length >= 2 && items.every((item) => item.length === 1)) return shared(own, textStems) >= 1;
  return shared(own, textStems) > own.size / 2;
}

/**
 * The item's choices whose own TEXT a passage carries, for text that was
 * not written about this item (a catalog card, a new problem), where a
 * letter is not one of this item's labels. An option's distinctive words
 * are those that neither the item's text nor another option uses; an option
 * with none (a number, a word every option shares) is carried only when it
 * is written out.
 */
function carriedChoices(text: string, view: ItemView): Set<number> {
  const carried = new Set<number>();
  const choices = view.choices;
  if (!choices) return carried;
  const textStems = contentStems(text);
  const inProblem = contentStems(view.item.problemText ?? "");
  const stems = choices.map((choice) => contentStems(choice));
  const norm = normalizeText(straighten(text));
  choices.forEach((choice, idx) => {
    const exclude = (w: string): boolean => inProblem.has(w) || stems.some((other, j) => j !== idx && other.has(w));
    if ([...stems[idx]!].some((w) => !exclude(w))) {
      if (carriesAnswerText(choice, exclude, textStems)) carried.add(idx);
      return;
    }
    const option = normalizeText(choice).replace(/^[ .!?"']+|[ .!?"']+$/g, "");
    if (option.length >= 3 && !WEAK_CHOICE_TEXTS.has(option) && wholeWord(option, norm)) carried.add(idx);
  });
  return carried;
}

// ── CR-D: catalog content (the client cards) ─────────────────────────────

/** The index of the key among the item's choices, when the key names one of them. */
function keyChoiceIndex(view: ItemView): number | null {
  const choices = view.choices;
  const raw = String(view.item.expectedAnswer ?? "").trim();
  if (!choices || !raw) return null;
  const letter = /^\(?\s*([A-Fa-f])\s*[).]?$/.exec(raw);
  if (letter) {
    const idx = letter[1]!.toUpperCase().charCodeAt(0) - 65;
    return idx < choices.length ? idx : null;
  }
  const value = rat(raw);
  const words = plainWords(raw);
  const idx = choices.findIndex((choice) => {
    const other = rat(choice.trim());
    return (value !== null && other !== null && ratKey(value) === ratKey(other)) || (words !== "" && plainWords(choice) === words);
  });
  return idx >= 0 ? idx : null;
}

/** Does the server hold, or can it derive, anything to compare an outcome with? */
function hasComparableOutcome(view: ItemView): boolean {
  if (view.choices) return true;
  return view.readings.some(
    (problemText) => checkReply("", { expectedAnswer: view.item.expectedAnswer ?? null, problemText }).keySource !== "none",
  );
}

/**
 * A task whose answer is the learner's own making. The second group is
 * read only where it opens a sentence: those words are also nouns and
 * adjectives ("the present tense", "a design").
 */
const PRODUCTION_PROMPT_RE =
  /\b(?:write|draw|sketch|compose|rewrite|retell|paraphrase|revise)\b|(?:^|[.!?:;]\s+|\n)\s*(?:design|build|create|draft|outline|plan|practi[cs]e|perform|present|record|make)\b/i;
/** A question that asks what the learner reads into something. */
const INFERENCE_PROMPT_RE =
  /\b(?:what\s+(?:can|could|do|would|might)\s+(?:you|we)\s+(?:infer|conclude|predict|tell|say|think|notice|learn)|do\s+you\s+think|in\s+your\s+own\s+words|your\s+(?:own\s+)?opinion|give\s+(?:a\s+|one\s+|two\s+)?reasons?|justify|infer|predict)\b/i;
/** A "how" that asks for a word, not for an account ("How do you say 'hello' in Spanish?"). */
const CLOSED_HOW_RE = /\bhow\s+(?:do|would|can)\s+(?:you|we|i)\s+(?:say|spell|write|pronounce|sign)\b/i;
/** A question word, in a sentence that is a question. */
const CLOSED_QUESTION_WORD_RE =
  /\b(?:which|who|whom|whose|where|what|how\s+(?:many|much|long|far|old|big|tall|often|fast|heavy))\b/i;
/** An instruction that asks for a name or a value. */
const CLOSED_INSTRUCTION_RE =
  /^[\s"'“(]*(?:name|identify|label|list|state|find|give|circle|choose|select|pick|match|fill|complete|spell|translate|conjugate|convert|solve|calculate|compute|count|add|subtract|multiply|divide|simplify|evaluate|true\s+or\s+false)\b/i;
const OWN_PROSE_PROMPTS: readonly RegExp[] = [OPEN_PROMPT_RE, PRODUCTION_PROMPT_RE, INFERENCE_PROMPT_RE];

/**
 * The item asks for the learner's own explanation or making (an open "why /
 * how / explain", a piece of writing, an inference) and for nothing else:
 * once those forms are taken out, no sentence is left that asks for a name
 * or a value — a question with a question word in it, or an instruction
 * such as "Name …" ("Which organ beats faster? Explain why." still asks
 * which). A question word inside a statement ("… shapes what the reader
 * knows.") asks for nothing.
 */
function asksOnlyForOwnProse(problemText: string): boolean {
  if (!OWN_PROSE_PROMPTS.some((pattern) => pattern.test(problemText))) return false;
  if (CLOSED_HOW_RE.test(problemText)) return false;
  for (const sentence of problemText.split(/(?<=[.!?？])\s+|\n+/)) {
    let rest = sentence;
    for (const pattern of OWN_PROSE_PROMPTS) rest = rest.replace(new RegExp(pattern.source, "gi"), " ");
    if (CLOSED_INSTRUCTION_RE.test(rest)) return false;
    if (/[?？]\s*["'”)]*\s*$/.test(sentence) && CLOSED_QUESTION_WORD_RE.test(rest)) return false;
  }
  return true;
}

/**
 * The rules for catalog content (`catalog: true`). A card was written for
 * no item in particular, so a word of this item's answer in it is not a
 * step of the learner's thinking: it is the answer on screen.
 *
 *   - `card_carries_key_word`: the item has a text key, and the card
 *     carries it (`carriesAnswerText`, on the key's distinctive words: the
 *     content words the item's own text does not use). A card that shares
 *     one ordinary word with a long answer is not withheld for it.
 *   - `card_names_item_choice`: the item lists choices, and the card
 *     carries the text of the keyed one (or of any of them, when no key is
 *     held or the key is none of them), by the same measure applied to the
 *     words only that option has.
 *   - `example_outcome_unverifiable` (a worked example only): the server
 *     holds no key, can derive none, and the item lists no choices, so it
 *     cannot tell whether the example shows the item's answer. The example
 *     is then released only for an item that asks for the learner's own
 *     explanation or making. Guided prompts and suggested replies are
 *     questions put to the learner and are not held to this rule.
 */
function catalogCodes(text: string, view: ItemView, kind: ReleaseKind): ReleaseCode[] {
  const codes: ReleaseCode[] = [];
  const key = view.choices ? null : keyText(view);
  if (key && !/^[-\d\s./,%$]+$/.test(key)) {
    const inProblem = contentStems(view.item.problemText ?? "");
    if (carriesAnswerText(key, (w) => inProblem.has(w), contentStems(text))) codes.push(RELEASE_CODE_CARD_KEY_WORD);
  }
  if (view.choices) {
    const carried = carriedChoices(text, view);
    const keyed = keyChoiceIndex(view);
    if (keyed === null ? carried.size > 0 : carried.has(keyed)) codes.push(RELEASE_CODE_CARD_CHOICE);
  }
  if (kind === "example" && !hasComparableOutcome(view) && !asksOnlyForOwnProse(view.item.problemText ?? "")) {
    codes.push(RELEASE_CODE_EXAMPLE_UNVERIFIABLE);
  }
  return codes;
}

// ── the decision ─────────────────────────────────────────────────────────

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

function wellFormed(input: ReleaseInput): boolean {
  if (!input || typeof input !== "object") return false;
  if (!input.item || typeof input.item.itemId !== "string" || !input.item.itemId) return false;
  if (!Array.isArray(input.parts) || input.parts.length === 0) return false;
  if (!RELEASE_KINDS.includes(input.kind)) return false;
  return input.parts.every(
    (part) =>
      part &&
      (RELEASE_CHANNELS as readonly string[]).includes(part.channel) &&
      typeof part.text === "string" &&
      part.text.trim().length > 0 &&
      part.text.length <= MAX_RELEASE_PART_CHARS &&
      !CONTROL_CHARS_RE.test(part.text),
  );
}

function decision(
  input: ReleaseInput | null,
  codes: ReadonlyMap<ReleaseCode, ReleaseBasis>,
): ReleaseDecision {
  const parts = Array.isArray(input?.parts) ? input!.parts : [];
  const channels = [
    ...new Set(
      parts
        .map((p) => p?.channel)
        .filter((c): c is ReleaseChannel => (RELEASE_CHANNELS as readonly string[]).includes(String(c))),
    ),
  ];
  return {
    version: RELEASE_VERSION,
    verdict: codes.size === 0 ? "release" : "withhold",
    codes: [...codes.keys()],
    basis: [...new Set(codes.values())],
    itemId: typeof input?.item?.itemId === "string" ? input!.item.itemId : "",
    channels,
  };
}

/** The validator's codes for a text, over every reading of the item and with foreign numbers folded. */
function withholdingCodes(
  text: string,
  view: ItemView,
  rung: string | null,
  locale: string | null | undefined,
): { codes: Set<WithholdingCode>; translated: boolean } {
  const codes = new Set<WithholdingCode>();
  const judge = (candidate: string): WithholdingCode[] =>
    view.readings.flatMap(
      (problemText) =>
        checkReply(candidate, {
          expectedAnswer: view.item.expectedAnswer ?? null,
          problemText,
          rung,
          choices: view.choices,
          learnerText: null,
        }).codes,
    );
  for (const code of judge(text)) codes.add(code);
  let translated = false;
  const folded = foldForeignNumbers(text, locale);
  if (folded !== null) {
    for (const code of judge(folded)) {
      if (!codes.has(code)) translated = true;
      codes.add(code);
    }
  }
  return { codes, translated };
}

/**
 * THE release decision. Never throws: anything it cannot judge is withheld.
 */
export function decideRelease(input: ReleaseInput): ReleaseDecision {
  const codes = new Map<ReleaseCode, ReleaseBasis>();
  const add = (code: ReleaseCode, basis: ReleaseBasis): void => {
    if (!codes.has(code)) codes.set(code, basis);
  };
  try {
    if (!wellFormed(input)) {
      add(RELEASE_CODE_MALFORMED, "uncertain");
      return decision(input ?? null, codes);
    }
    if (disclosureAuthorized(input)) {
      // CR-F: the learner has been shown this item's worked solution, so a
      // helper text about THIS item may refer to it: the rules that keep the
      // item's result out of a text do not apply. What a spoken, captioned
      // or labelled form says is still exactly what the shown form says,
      // and a `transfer` (CR-D) still asks a NEW problem: the revealed
      // item's numbers, situation, wording, options or result again are not
      // one. Only the new problem is judged so; the acknowledgement beside
      // it may refer to the shown solution.
      if (typeof input.transferProblem === "string" && input.transferProblem.trim()) {
        const view = viewOf(input.item);
        const rung = input.rung ? String(input.rung) : null;
        for (const code of transferCodes(input.transferProblem, view)) add(code, "example");
        for (const code of withholdingCodes(input.transferProblem, view, rung, input.locale).codes) add(code, "example");
        if (statesEquivalent(input.transferProblem, view)) add(RELEASE_CODE_EQUIVALENT, "example");
      }
      const shownText = collapseLower(
        input.parts.filter((p) => !DERIVED_CHANNELS.has(p.channel)).map((p) => p.text).join(" "),
      );
      if (shownText) {
        for (const part of input.parts) {
          if (DERIVED_CHANNELS.has(part.channel) && !shownText.includes(collapseLower(part.text))) {
            add(RELEASE_CODE_PARITY, "presentation");
          }
        }
      }
      return decision(input, codes);
    }
    if (input.displayed === null || input.displayed === undefined) {
      add(RELEASE_CODE_LEDGER_UNAVAILABLE, "uncertain");
      return decision(input, codes);
    }
    const view = viewOf(input.item);
    const displayed = input.displayed
      .filter((d) => d && typeof d.text === "string" && d.text.trim())
      .slice(-MAX_DISPLAYED_HINTS);
    const rung = input.kind === "example" ? "scaffold" : input.rung ? String(input.rung) : null;
    const texts = [...new Set(input.parts.map((p) => p.text))];
    const whole = texts.join("\n");
    const quoted = quotable(view, input);

    // 1. The candidate alone: the existing guards on the whole presentation —
    // and, for a multiple-choice item, on every part too (a lone "(B)" label
    // is the choice; the same label among the others listed is not).
    for (const text of view.choices && texts.length > 1 ? [...texts, whole] : [whole]) {
      const found = withholdingCodes(text, view, rung, input.locale);
      for (const code of found.codes) add(code, "candidate");
      if (found.translated) add(RELEASE_CODE_TRANSLATED, "candidate");
    }
    if (ruledOutChoices(whole, view).size > 0) add(RELEASE_CODE_CHOICE_ELIMINATION, "candidate");
    if (carriesEncodedKey(whole, view)) add(RELEASE_CODE_ENCODED_ANSWER, "candidate");
    if (statesEquivalent(whole, view)) add(RELEASE_CODE_EQUIVALENT, "candidate");
    const reveal = revealedPositions(whole, view);
    if (reveal.revealed.size > 0) add(RELEASE_CODE_PARTIAL_KEY, "candidate");
    if (carriesCode(whole, view, quoted)) add(RELEASE_CODE_CODE, "candidate");
    const stems = keyStems(view);
    if (stems && coverage(stems, whole) >= NEAR_VERBATIM_COVERAGE) add(RELEASE_CODE_NEAR_VERBATIM, "candidate");
    if (input.kind === "helper_text" && carriesSubmittableProse(whole, view, quoted)) {
      add(RELEASE_CODE_PROSE, "candidate");
    }

    // 2. An example must be relevant to the item and distinct from it.
    if (input.kind === "example") {
      for (const code of exampleCodes(whole, view, input.example)) add(code, "example");
      if (codes.has(CODE_OWN_PROBLEM) || codes.has(CODE_PARALLEL_MATCH)) add(RELEASE_CODE_EXAMPLE_OUTCOME, "example");
    }

    // CR-D. A transfer is a new problem; catalog content is held to the catalog rules.
    if (input.kind === "helper_text" && typeof input.transferProblem === "string" && input.transferProblem.trim()) {
      for (const code of transferCodes(input.transferProblem, view)) add(code, "example");
    }
    if (input.catalog === true) {
      for (const code of catalogCodes(whole, view, input.kind)) add(code, input.kind === "example" ? "example" : "candidate");
    }

    // 3. A spoken, captioned or labelled form says nothing the shown form does not.
    const shown = collapseLower(input.parts.filter((p) => !DERIVED_CHANNELS.has(p.channel)).map((p) => p.text).join(" "));
    if (shown) {
      for (const part of input.parts) {
        if (DERIVED_CHANNELS.has(part.channel) && !shown.includes(collapseLower(part.text))) {
          add(RELEASE_CODE_PARITY, "presentation");
        }
      }
    }

    // 4. The candidate together with what was already shown for this item.
    if (displayed.length > 0) {
      const before = displayed.map((d) => d.text).join("\n");
      const prior = withholdingCodes(before, view, rung, input.locale).codes;
      for (const code of withholdingCodes(`${before}\n${whole}`, view, rung, input.locale).codes) {
        if (!prior.has(code) && !codes.has(code)) add(RELEASE_CODE_CUMULATIVE_ANSWER, "cumulative");
      }
      if (reveal.size > 0 && reveal.revealed.size > 0) {
        const all = new Set(reveal.revealed);
        for (const d of displayed) for (const pos of revealedPositions(d.text, view).revealed) all.add(pos);
        if (all.size >= reveal.size) add(RELEASE_CODE_RECONSTRUCTION, "cumulative");
      }
      if (stems) {
        const priorCoverage = coverage(stems, before);
        const total = coverage(stems, `${before}\n${whole}`);
        if (total >= NEAR_VERBATIM_COVERAGE && total > priorCoverage) add(RELEASE_CODE_RECONSTRUCTION, "cumulative");
      }
    }
    if (input.kind === "helper_text" && view.choices) {
      const out = new Set<number>();
      for (const d of displayed) {
        for (const i of ruledOutChoices(d.text, view)) out.add(i);
        const rejected = rejectedGuess(d, view);
        if (rejected !== null) out.add(rejected);
      }
      const mine = ruledOutChoices(whole, view);
      const rejected = rejectedGuess({ text: whole, learnerText: input.learnerText }, view);
      if (rejected !== null) mine.add(rejected);
      const added = [...mine].filter((i) => !out.has(i));
      if (added.length > 0 && view.choices.length - new Set([...out, ...mine]).size <= 1) {
        add(RELEASE_CODE_CUMULATIVE_ELIMINATION, "cumulative");
      }
    }
    if (input.kind === "helper_text" && isBareGuess(input.learnerText, view) && isVerdict(whole)) {
      const earlier = displayed.filter((d) => isBareGuess(d.learnerText, view) && isVerdict(d.text)).length;
      if (earlier >= 1) add(RELEASE_CODE_GUESS_SEQUENCE, "cumulative");
    }
    return decision(input, codes);
  } catch {
    codes.clear();
    add(RELEASE_CODE_DECISION_ERROR, "uncertain");
    return decision(input ?? null, codes);
  }
}

// ── serving: the candidate, or a reviewed neutral cue ────────────────────

export interface ReleasedText {
  /** The text to store and serve. */
  text: string;
  /** candidate: the text that was offered; neutral_cue: a reviewed ladder line replaced it. */
  served: "candidate" | "neutral_cue";
  /** The decision on the CANDIDATE (codes are for logs, never for a client). */
  decision: ReleaseDecision;
}

/**
 * Decide on one helper text and return what may be served: the candidate
 * when it is released, else the reviewed ladder line for the rung. The
 * ladder line is itself put through the decision; when the scaffold line's
 * worked example would not pass, the plain line (no example) is served.
 * Callers that can regenerate do so before calling this — at most once.
 */
export function releaseOrNeutralCue(
  text: string,
  input: Omit<ReleaseInput, "parts" | "kind"> & { channel?: ReleaseChannel },
): ReleasedText {
  const channel = input.channel ?? "chat_text";
  const judged = decideRelease({ ...input, kind: "helper_text", parts: [{ channel, text }] });
  if (judged.verdict === "release") return { text, served: "candidate", decision: judged };
  const rung = input.rung ?? "prompt";
  const cue = ladderStep(rung, { problemText: input.item.problemText ?? null, locale: input.locale ?? null });
  const cueDecision = decideRelease({
    ...input,
    displayed: input.displayed ?? [],
    learnerText: null,
    // The cue is a reviewed line, not the transfer the candidate was.
    transferProblem: null,
    kind: "helper_text",
    parts: [{ channel, text: cue }],
  });
  if (cueDecision.verdict === "release") return { text: cue, served: "neutral_cue", decision: judged };
  return { text: ladderStep(rung, { problemText: null, locale: input.locale ?? null }), served: "neutral_cue", decision: judged };
}

// ── the client example cards ─────────────────────────────────────────────

export { HOMEWORK_EXAMPLE_CARDS, HOMEWORK_EXAMPLE_CARDS_VERSION, type HomeworkExampleCard };

/**
 * What each card's worked example needs the ITEM to show before it is
 * relevant (case-insensitive patterns; all must match). These are cue
 * words for the skill the example teaches — a deterministic stand-in for
 * "the same skill", not a semantic judgement. A card with no entry is
 * never released.
 */
export const EXAMPLE_CARD_SUPPORT: Readonly<Record<string, readonly string[]>> = {
  // Adding or subtracting fractions with unlike denominators.
  math: [
    "\\d\\s*/\\s*\\d|fraction|denominator|numerator|[½⅓⅔¼¾]|\\b(?:half|halves|thirds?|quarters?|fourths?|sixths?|eighths?)\\b",
    "\\b(?:add|adds|adding|sum|plus|combine|total|altogether|subtract|minus|difference)\\b|\\+",
  ],
  // Inferring from clues in a text.
  reading: ["\\b(?:infer|inference|clues?|why|feel|feels|predict|conclude|suggests?|imply|implies|probably|most likely|what can you tell)\\b"],
  // Claim, example, explanation.
  writing: ["\\b(?:write|essay|paragraph|claim|opinion|argument|persuade|thesis|respond|response)\\b"],
  // Claim, evidence, reasoning about a cause.
  science: ["\\b(?:why|explain|because|causes?|what happens|predict|claim|evidence|reason)\\b"],
  // Sourcing a document and linking cause and effect.
  history: ["\\b(?:source|document|charter|letter|speech|author|wrote|written|perspective|primary|causes?|effects?|why|impact|result)\\b"],
  // Physical features shaping settlement.
  geography: ["\\b(?:river|delta|climate|landforms?|mountains?|settle|settlement|region|map|trade|farming|city|cities|population|resources?|coast)\\b"],
  // Tracing a loop on a small input.
  coding: ["\\b(?:loop|for|while|count|counts|trace|iterate|array|list|each)\\b"],
  // Criteria and constraints of a design.
  engineering: ["\\b(?:design|build|constraints?|criteria|criterion|bridge|structure|test|materials?|prototype|trade-?offs?)\\b"],
  // How visual elements guide attention.
  art: ["\\b(?:colou?rs?|line|shapes?|contrast|balance|mood|composition|light|shadows?|texture|artwork|painting|drawing)\\b"],
  // Counting beats in a measure.
  music: ["\\b(?:beats?|meter|time signature|notes?|rhythm|measure|quarter|half note|count)\\b|\\d/\\d"],
  // A spoken cue card.
  speech: ["\\b(?:speech|present|presentation|speak|talk|audience|say|share|tell)\\b"],
  // Subject–verb agreement on a regular verb.
  world_languages: ["\\b(?:conjugat\\w*|verbs?|nosotros|ending|endings|present tense|spanish|español)\\b"],
  // Naming feelings and choosing a response.
  sel: ["\\b(?:feel|feels|feelings?|emotions?|friends?|conflict|team|teammates?|choice|respect|perspective|respond)\\b"],
  // A warm-up and what it does for the body.
  pe_health: ["\\b(?:warm-?up|exercise|heart rate|muscles?|stretch|activity|health|safety|fitness|movement)\\b"],
  // Putting an everyday task in order.
  life_skills: ["\\b(?:steps?|order|first|next|sequence|routine|plan|make|prepare|recipe|task)\\b"],
  // Breaking a task into small chunks.
  executive_function: ["\\b(?:plan|project|break|chunks?|steps?|organi[sz]e|schedule|time|start|task|assignment)\\b"],
};

/** Which of a card's three presentations a decision is about. */
export type ExampleCardPresentation = "example" | "guided" | "suggestedReplies";
export const EXAMPLE_CARD_PRESENTATIONS: readonly ExampleCardPresentation[] = ["example", "guided", "suggestedReplies"];

function cardParts(card: HomeworkExampleCard, presentation: ExampleCardPresentation): ReleasePart[] {
  const part =
    (channel: ReleaseChannel) =>
    (text: string): ReleasePart => ({ channel, text });
  if (presentation === "example") {
    const e = card.example;
    return [
      e.badge,
      e.parallelPrompt,
      ...e.steps,
      e.integrityNote,
      e.representationTitle,
      e.representationPrompt,
      ...e.representationSteps,
    ].map(part("card_static"));
  }
  if (presentation === "guided") {
    // The label and placeholder stand alone here (they repeat no other part), so they are judged as text.
    return [...card.guided.guidedPrompts, card.guided.workNotesLabel, card.guided.workNotesPlaceholder].map(part("hint"));
  }
  return card.suggestedReplies.flatMap((r) => [r.label, r.message].map(part("suggested_reply")));
}

/**
 * The decision on one presentation of one registered card for one item. An
 * unknown card is withheld.
 *
 * `cards` is the card set the decision reads; it defaults to the live
 * registry (HOMEWORK_EXAMPLE_CARDS, the text clients render). The rules do
 * not depend on which set it is: a test passes a frozen set of
 * answer-bearing cards to keep the rules exercised on text that carries
 * worked results, whatever the live cards hold.
 */
export function decideExampleCard(
  cardId: string,
  presentation: ExampleCardPresentation,
  item: ReleaseItem,
  locale?: string | null,
  cards: readonly HomeworkExampleCard[] = HOMEWORK_EXAMPLE_CARDS,
): ReleaseDecision {
  const card = cards.find((c) => c.cardId === cardId);
  if (!card) {
    return {
      version: RELEASE_VERSION,
      verdict: "withhold",
      codes: [RELEASE_CODE_EXAMPLE_SKILL],
      basis: ["example"],
      itemId: typeof item?.itemId === "string" ? item.itemId : "",
      channels: [],
    };
  }
  const parts = cardParts(card, presentation);
  if (presentation === "example") {
    // Relevance first: most cards teach another skill than the item's, and
    // an irrelevant example is withheld whatever else is true of it.
    const requires = EXAMPLE_CARD_SUPPORT[cardId] ?? [];
    const problem = typeof item?.problemText === "string" ? item.problemText : "";
    const relevant =
      requires.length > 0 &&
      problem.trim().length > 0 &&
      requires.every((pattern) => {
        try {
          return new RegExp(pattern, "i").test(problem);
        } catch {
          return false;
        }
      });
    if (!relevant) {
      return {
        version: RELEASE_VERSION,
        verdict: "withhold",
        codes: [RELEASE_CODE_EXAMPLE_SKILL],
        basis: ["example"],
        itemId: typeof item?.itemId === "string" ? item.itemId : "",
        channels: ["card_static"],
      };
    }
    return decideRelease({
      item,
      parts,
      kind: "example",
      displayed: [],
      locale,
      example: { requires: EXAMPLE_CARD_SUPPORT[cardId] ?? null },
      catalog: true,
    });
  }
  return decideRelease({
    item,
    parts,
    kind: presentation === "suggestedReplies" ? "suggested_reply" : "helper_text",
    displayed: [],
    locale,
    catalog: true,
  });
}

/**
 * The cards cleared for one item, by presentation (card ids in catalog
 * order). `cards` defaults to the live registry, as for decideExampleCard.
 */
export function clearedExampleCards(
  item: ReleaseItem,
  locale?: string | null,
  cards: readonly HomeworkExampleCard[] = HOMEWORK_EXAMPLE_CARDS,
): Record<ExampleCardPresentation, string[]> {
  const cleared: Record<ExampleCardPresentation, string[]> = { example: [], guided: [], suggestedReplies: [] };
  for (const presentation of EXAMPLE_CARD_PRESENTATIONS) {
    if (presentation !== "example") {
      // The guided prompts and suggested replies hold nothing of any item:
      // one decision on every card's strings together clears them all. Only
      // when that fails (the item's key is one of their words) is each card
      // judged on its own.
      const together = decideRelease({
        item,
        parts: cards.flatMap((card) => cardParts(card, presentation)),
        kind: presentation === "suggestedReplies" ? "suggested_reply" : "helper_text",
        displayed: [],
        locale,
        catalog: true,
      });
      if (together.verdict === "release") {
        cleared[presentation] = cards.map((card) => card.cardId);
        continue;
      }
    }
    for (const card of cards) {
      if (decideExampleCard(card.cardId, presentation, item, locale, cards).verdict === "release") {
        cleared[presentation].push(card.cardId);
      }
    }
  }
  return cleared;
}
