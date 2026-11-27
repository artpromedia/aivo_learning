/**
 * C3 — tutor-svc's side of homework-release/1, the one release decision
 * ahead of every Homework Helper deliverable.
 *
 * The decision itself is @aivo/answer-withholding/release (pure, shared with
 * learning-svc's typed homework stage). This module is what makes it the
 * decision of record for the uploaded-homework path:
 *
 *   - the LEDGER: what the helper already displayed for one item and
 *     version, read from the stored turns of EVERY session this learner has
 *     on the assignment (a second device, a restarted session), so a
 *     candidate is judged together with it. Each stored assistant turn
 *     carries its item id (C2: `coaching.itemId`); a turn stored before C2
 *     has none and is counted for the item number it was stamped with;
 *   - SERVING: a withheld candidate is replaced by the reviewed ladder line
 *     for the rung (no model call from here — ai-svc spends the one
 *     regeneration; tutor-svc never regenerates);
 *   - REPLAY: a stored turn is served again only as released. A turn stored
 *     by this build carries its release block; an older one is judged now,
 *     and a turn that would not be released today is shown as the neutral
 *     cue. Stored rows are never rewritten;
 *   - CARDS: which of the client's example cards may be shown for each
 *     item, judged against the item (and its server-held key) here, so a
 *     client never needs the key and never decides this itself.
 *
 * Learner turns and the assignment's own text are never judged or changed:
 * they are the learner's work and the teacher's prompt, shown as they are.
 *
 * Logs and metrics carry versions, verdicts and reason codes. Never a
 * candidate, a learner message or a key.
 */
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { homeworkSessions } from "@aivo/db";
import { ladderStep, type Rung } from "@aivo/answer-withholding";
import {
  HOMEWORK_EXAMPLE_CARDS,
  HOMEWORK_EXAMPLE_CARDS_VERSION,
  MAX_DISPLAYED_HINTS,
  RELEASE_VERSION,
  TEXT_RELEASE_CHANNELS,
  clearedExampleCards,
  decideRelease,
  releaseOrNeutralCue,
  type DisplayedHint,
  type ExampleCardPresentation,
  type HomeworkExampleCard,
  type ReleaseChannel,
  type ReleaseDecision,
  type ReleaseItem,
} from "@aivo/answer-withholding/release";
import { createCounter } from "@aivo/observability";
import { clientCoaching, coachingItemId, type CoachingItem } from "./homework-coaching.js";

export { RELEASE_VERSION };

/** Longest stored hint text one decision reads (the transcript bounds a turn at 4000). */
const MAX_HINT_CHARS = 4000;

// ── the ledger ──────────────────────────────────────────────────────────────

/**
 * What the helper displayed for one item in one stored transcript, oldest
 * first, each with the learner turn it answered. A turn belongs to the item
 * when it carries this item id; a turn stored before item ids existed
 * belongs to the item number it was stamped with (its version is unknown,
 * so it is counted — withholding more, never less). Safety-route lines are
 * not hints.
 */
export function displayedHintsIn(messages: unknown, itemId: string, itemNumber: string | null): DisplayedHint[] {
  const rows: unknown[] = Array.isArray(messages) ? messages : [];
  const out: DisplayedHint[] = [];
  rows.forEach((m, i) => {
    if (!m || typeof m !== "object") return;
    const row = m as { role?: unknown; content?: unknown; safetyRoute?: unknown; problemNumber?: unknown; coaching?: unknown };
    if (row.role !== "assistant" || row.safetyRoute === true || typeof row.content !== "string") return;
    const stampedId = (row.coaching as { itemId?: unknown } | null | undefined)?.itemId;
    const mine =
      typeof stampedId === "string"
        ? stampedId === itemId
        : itemNumber !== null && row.problemNumber != null && String(row.problemNumber) === itemNumber;
    if (!mine) return;
    const before = rows[i - 1] as { role?: unknown; content?: unknown } | undefined;
    out.push({
      text: row.content.slice(0, MAX_HINT_CHARS),
      learnerText: before?.role === "user" && typeof before.content === "string" ? before.content.slice(0, MAX_HINT_CHARS) : null,
    });
  });
  return out;
}

/**
 * The ledger for one item and version: this learner's stored turns on the
 * assignment in every OTHER session (oldest session first), then the
 * current transcript as held in memory. Null when the other sessions could
 * not be read — the caller then withholds (a history that cannot be read
 * is not an empty one).
 */
export async function loadDisplayedHints(
  db: any,
  input: {
    assignmentId: string | null | undefined;
    learnerId: string;
    sessionId: string;
    /** The current session's transcript before the candidate turn. */
    messages: unknown;
    itemId: string;
    itemNumber: string | null;
  },
): Promise<DisplayedHint[] | null> {
  const here = displayedHintsIn(input.messages, input.itemId, input.itemNumber);
  if (!input.assignmentId) return here.slice(-MAX_DISPLAYED_HINTS);
  try {
    const rows: Array<{ id?: unknown; messages?: unknown; startedAt?: unknown }> = await db
      .select({ id: homeworkSessions.id, messages: homeworkSessions.messages, startedAt: homeworkSessions.startedAt })
      .from(homeworkSessions)
      .where(and(eq(homeworkSessions.homeworkAssignmentId, input.assignmentId), eq(homeworkSessions.learnerId, input.learnerId)));
    const time = (v: unknown): number => {
      const t = v instanceof Date ? v.getTime() : Date.parse(String(v ?? ""));
      return Number.isFinite(t) ? t : 0;
    };
    const elsewhere = (Array.isArray(rows) ? rows : [])
      .filter((r) => r && r.id !== input.sessionId)
      .sort((a, b) => time(a.startedAt) - time(b.startedAt))
      .flatMap((r) => displayedHintsIn(r.messages, input.itemId, input.itemNumber));
    return [...elsewhere, ...here].slice(-MAX_DISPLAYED_HINTS);
  } catch {
    return null;
  }
}

// ── serving one helper text ─────────────────────────────────────────────────

/**
 * The release block of a client response and of a stored assistant turn:
 * the version, what was served, and what exactly was cleared. Never reason
 * codes, never the key.
 */
export interface ClientRelease {
  version: typeof RELEASE_VERSION;
  /** released: the text is the candidate; neutral_cue: a reviewed line was served in its place. */
  verdict: "released" | "neutral_cue";
  itemId: string;
  /**
   * The channels the text beside this block is cleared for. A spoken form,
   * a caption, an accessible label, the transcript and a replay carry THAT
   * text; nothing else has been cleared for them.
   */
  channels: ReleaseChannel[];
  /** `sha256:` + the first 16 hex of the cleared text's digest, to check a derived form against. */
  textDigest: string;
}

export const releaseTextDigest = (text: string): string =>
  `sha256:${createHash("sha256").update(text, "utf8").digest("hex").slice(0, 16)}`;

export function clientRelease(itemId: string, text: string, served: "candidate" | "neutral_cue"): ClientRelease {
  return {
    version: RELEASE_VERSION,
    verdict: served === "candidate" ? "released" : "neutral_cue",
    itemId,
    channels: [...TEXT_RELEASE_CHANNELS],
    textDigest: releaseTextDigest(text),
  };
}

const releaseTotal = createCounter("aivo_homework_release_total", ["channel", "verdict", "enforcer"]);

/** One increment per deliverable this layer decided on (closed labels). */
export function recordReleaseOutcome(channel: ReleaseChannel, verdict: "release" | "withhold"): void {
  releaseTotal.increment(1, { channel, verdict, enforcer: "tutor-svc" });
}

/**
 * An example a client may put in front of the learner: the release decision
 * cleared exactly this text against this item (skill, facts, source context
 * and outcome). The object exists only when it cleared — there is no
 * "false, with text" form — so a client has one rule: no
 * `disclosureVerified: true`, no example on screen, in audio or in an
 * accessible label.
 */
export interface VerifiedExample {
  /** A chat turn's `coaching.action.example_ref`, or a card's id. */
  exampleId: string;
  text: string;
  disclosureVerified: true;
}

export interface ReleasedHomeworkText {
  text: string;
  served: "candidate" | "neutral_cue";
  /** For logs only (codes, basis, versions) — never sent to a client. */
  decision: ReleaseDecision;
  release: ClientRelease;
  /** Set only when the candidate was served AND its paired example cleared as an example. */
  example?: VerifiedExample;
}

/**
 * Decide on one helper text for one item and return what is stored and
 * served. `displayed` is the ledger (null: it could not be read).
 *
 * `pairedExample` is the approved example of a `parallel_example` action
 * (its text is part of the candidate). It is judged first, as an EXAMPLE:
 * relevant to the item (it was computed from the item's own structure) and
 * distinct from it in facts, context and outcome, together with the ledger.
 * When it does not clear, nothing of the turn is served — the plain ladder
 * line (no example) is — and no `example` is returned.
 */
export function releaseHomeworkText(
  candidate: string,
  input: {
    item: ReleaseItem;
    displayed: readonly DisplayedHint[] | null;
    learnerText?: string | null;
    rung?: Rung | null;
    locale?: string | null;
    channel?: ReleaseChannel;
    pairedExample?: { id: string; text: string } | null;
    /**
     * CR-D: the candidate is the projection of a `transfer` action and this
     * is the new problem it poses (the action's `question`). It must be a
     * different problem from the item, at whatever hint level it was served.
     */
    transferProblem?: string | null;
    /**
     * CR-F: a solution reveal on record for one item (the separate reveal
     * action). The decision treats disclosure as authorized only when this
     * id IS the item's (`item.itemId`), and only for the helper text: a
     * paired example is judged as an example, as before.
     */
    authorizedDisclosure?: { itemId: string } | null;
    /** Off on read paths, so a replay is not counted again. */
    record?: boolean;
  },
): ReleasedHomeworkText {
  const channel = input.channel ?? "chat_text";
  const rung = input.rung ?? "prompt";
  const locale = input.locale ?? null;
  if (input.pairedExample) {
    const exampleDecision = decideRelease({
      item: input.item,
      kind: "example",
      parts: [{ channel: "paired_example", text: input.pairedExample.text }],
      displayed: input.displayed,
      locale,
      example: { derivedFromItem: true },
    });
    if (input.record !== false) recordReleaseOutcome("paired_example", exampleDecision.verdict);
    if (exampleDecision.verdict !== "release") {
      const text = ladderStep(rung, { problemText: null, locale });
      return {
        text,
        served: "neutral_cue",
        decision: exampleDecision,
        release: clientRelease(input.item.itemId, text, "neutral_cue"),
      };
    }
  }
  const out = releaseOrNeutralCue(candidate, {
    item: input.item,
    displayed: input.displayed,
    learnerText: input.learnerText ?? null,
    rung,
    locale,
    channel,
    transferProblem: input.transferProblem ?? null,
    authorizedDisclosure: input.authorizedDisclosure ?? null,
  });
  if (input.record !== false) recordReleaseOutcome(channel, out.decision.verdict);
  return {
    ...out,
    release: clientRelease(input.item.itemId, out.text, out.served),
    ...(input.pairedExample && out.served === "candidate"
      ? { example: { exampleId: input.pairedExample.id, text: input.pairedExample.text, disclosureVerified: true as const } }
      : {}),
  };
}

/** What a log line may carry about a decision. */
export function releaseLogView(decision: ReleaseDecision): Record<string, unknown> {
  return {
    release: decision.version,
    verdict: decision.verdict,
    codes: decision.codes,
    basis: decision.basis,
    channels: decision.channels,
  };
}

// ── replay: a stored transcript as it may be shown again ────────────────────

/** The current stored items of the assignment, with their server-held keys. */
export type ReleaseItemResolver = (itemNumber: string | null) => CoachingItem | null;

export interface TranscriptReleaseView {
  messages: unknown[];
  /** Assistant turns judged now (stored before this build, or changed since). */
  judged: number;
  /** Of those, how many are shown as the neutral cue. */
  withheld: number;
}

/**
 * A stored transcript as it may be shown again (state GET, a resumed
 * session). Learner turns and safety-route lines pass through untouched. An
 * assistant turn that carries the release block of THIS version for exactly
 * its text was released when it was stored and passes through. Any other
 * assistant turn is judged now, against the item as stored today and the
 * hints before it in this transcript; when it would not be released, the
 * view shows the reviewed neutral cue in its place and drops the model
 * action that text was the projection of. Nothing stored is changed.
 *
 * A previous build stored replies when the required evaluator was unavailable.
 * Their text digest covers answer withholding only. Such replies are always
 * projected as a reviewed cue, including on idempotent message retries.
 *
 * CR-D: one kind of turn is judged again even with a matching release
 * block. A recognized row keeps its options in `extracted_choices`, which
 * the decision could not read before CR-D (the item carries
 * `identityChoices` exactly when that is so). A turn stored for such an
 * item may have been released with no options in view — "Cross out A and
 * C." — and its block says nothing about that. Judging it again costs one
 * pure decision per turn. A turn stored since is cleared again (the history
 * here is a subset of the one it was stored against, and more history only
 * withholds more) and is then shown exactly as stored, block included.
 */
export function releaseTranscriptView(
  messages: unknown,
  input: {
    assignmentId: string | null | undefined;
    sessionId: string;
    resolveItem: ReleaseItemResolver;
    locale?: string | null;
  },
): TranscriptReleaseView {
  const rows: unknown[] = Array.isArray(messages) ? messages : [];
  let judged = 0;
  let withheld = 0;
  const view = rows.map((m, i) => {
    if (!m || typeof m !== "object") return m;
    const row = m as Record<string, unknown>;
    if (row.role !== "assistant" || row.safetyRoute === true) return m;
    const stored = row.release as Partial<ClientRelease> | null | undefined;
    const itemNumber = row.problemNumber == null ? null : String(row.problemNumber);
    const item = input.resolveItem(itemNumber);
    const optionsUnreadBeforeCrd = item?.identityChoices !== undefined;
    const releasedWhenStored = stored?.version === RELEASE_VERSION && typeof row.content === "string" && stored.textDigest === releaseTextDigest(row.content);
    if (releasedWhenStored && !optionsUnreadBeforeCrd && row.policyOutcome !== "unavailable") return m;
    const currentId = coachingItemId({ assignmentId: input.assignmentId, sessionId: input.sessionId, item });
    const stampedId = (row.coaching as { itemId?: unknown } | null | undefined)?.itemId;
    const itemId = typeof stampedId === "string" && stampedId ? stampedId : currentId;
    if (row.policyOutcome === "unavailable") {
      judged += 1;
      withheld += 1;
      const content = ladderStep(typeof row.rung === "string" ? row.rung : null, { locale: input.locale });
      // Project only transcript metadata. Old actions, examples and presentation
      // fields can carry unchecked output independently of the message text.
      return {
        role: row.role,
        timestamp: row.timestamp,
        problemNumber: row.problemNumber,
        rung: row.rung,
        content,
        integrityGated: true,
        policyOutcome: "unavailable",
        policyEnforcedBy: "responsible-ai-svc",
        coaching: clientCoaching({ item_id: itemId }, { outcome: "neutral_cue", source: "reviewed_cue" }),
        release: clientRelease(itemId, content, "neutral_cue"),
      };
    }
    if (typeof row.content !== "string") return m;
    const before = rows[i - 1] as { role?: unknown; content?: unknown } | undefined;
    const storedAction = (row.coaching as { action?: { action?: unknown; question?: unknown } | null } | null | undefined)?.action;
    const out = releaseHomeworkText(row.content, {
      item: {
        itemId,
        problemText: item?.text ?? null,
        expectedAnswer: item?.expectedAnswer ?? null,
        choices: item?.choices ?? null,
      },
      displayed: displayedHintsIn(rows.slice(0, i), itemId, itemNumber).slice(-MAX_DISPLAYED_HINTS),
      learnerText: before?.role === "user" && typeof before.content === "string" ? before.content : null,
      rung: typeof row.rung === "string" ? (row.rung as Rung) : "prompt",
      locale: input.locale ?? null,
      channel: "replay",
      transferProblem:
        storedAction?.action === "transfer" && typeof storedAction.question === "string" ? storedAction.question : null,
      record: false,
    });
    judged += 1;
    // Cleared again: a turn that carries its own release block is shown exactly as stored.
    if (out.served === "candidate") return releasedWhenStored ? m : { ...row, release: out.release };
    withheld += 1;
    let coaching: Record<string, unknown> | undefined;
    if (row.coaching && typeof row.coaching === "object") {
      // The text is no longer the projection of the stored action, and an
      // example that rode beside it is not verified for what is shown now.
      const { example: _example, ...kept } = row.coaching as Record<string, unknown>;
      coaching = { ...kept, outcome: "neutral_cue", source: "reviewed_cue", action: null };
    }
    return { ...row, content: out.text, release: out.release, ...(coaching ? { coaching } : {}) };
  });
  return { messages: view, judged, withheld };
}

// ── which client example cards may be shown ─────────────────────────────────

export interface ClientExampleCardRelease {
  version: typeof RELEASE_VERSION;
  /**
   * The card set these decisions are about (live: HOMEWORK_EXAMPLE_CARDS_VERSION);
   * a client whose catalog is another set shows the fallback.
   */
  registry: string;
  /** What to show in place of a card that is not cleared: a reviewed question, never an example. */
  fallback: { kind: "neutral_question"; text: string };
  /**
   * Per item number: the item id (owner + version) the decisions are for;
   * `examples` — the worked-example cards cleared for the item, each in the
   * same verified shape a chat turn's paired example has (`exampleId` is the
   * card id, `text` the card's example line as the server holds it, never
   * empty: a card with no example line is not offered as an example); and
   * the card ids whose guided prompts and suggested replies are cleared. A
   * card that is not listed is not shown, spoken or labelled for that item.
   * In homework-example-cards/3 no card carries a solved example: a cleared
   * card's `text` is the neutral practice line every card shares.
   */
  items: Record<string, { itemId: string; examples: VerifiedExample[]; guided: string[]; suggestedReplies: string[] }>;
}

/** A card set and the version that names it (the version is part of the cache key: one version, one text). */
export interface ExampleCardSet {
  version: string;
  cards: readonly HomeworkExampleCard[];
}
/** The registry clients render; what every route reads. */
export const LIVE_EXAMPLE_CARD_SET: ExampleCardSet = { version: HOMEWORK_EXAMPLE_CARDS_VERSION, cards: HOMEWORK_EXAMPLE_CARDS };

/** Decisions are a pure function of the item and its key; a small cache keeps a 20-item worksheet cheap to re-read. */
const CARD_CACHE_MAX = 512;
const cardCache = new Map<string, Record<ExampleCardPresentation, string[]>>();

function cachedClearedCards(item: ReleaseItem, locale: string | null, cardSet: ExampleCardSet): Record<ExampleCardPresentation, string[]> {
  const key = createHash("sha256")
    .update(JSON.stringify([RELEASE_VERSION, cardSet.version, item.itemId, item.problemText ?? "", item.expectedAnswer ?? "", item.choices ?? [], locale ?? ""]), "utf8")
    .digest("hex");
  const hit = cardCache.get(key);
  if (hit) return hit;
  const cleared = clearedExampleCards(item, locale, cardSet.cards);
  if (cardCache.size >= CARD_CACHE_MAX) cardCache.delete(cardCache.keys().next().value as string);
  cardCache.set(key, cleared);
  return cleared;
}

/**
 * The example-card block of a session response: for each stored item, the
 * client cards (worked example, guided prompts, suggested replies) that are
 * relevant to it and distinct from it. `items` are the stored rows WITH
 * their keys; only card ids and item ids leave here. Never throws — a card
 * that cannot be judged is not cleared.
 *
 * A card whose example line is empty is never listed in `examples`, whatever
 * the decision on its panel: there is no worked example to offer. Its guided
 * prompts and suggested replies are judged as for any card. `cardSet`
 * defaults to the live registry; tests pass the answer-bearing test set.
 */
export function homeworkExampleCardRelease(
  items: readonly CoachingItem[],
  input: {
    assignmentId: string | null | undefined;
    sessionId: string;
    locale?: string | null;
    record?: boolean;
    cardSet?: ExampleCardSet;
  },
): ClientExampleCardRelease {
  const locale = input.locale ?? null;
  const cardSet = input.cardSet ?? LIVE_EXAMPLE_CARD_SET;
  const block: ClientExampleCardRelease = {
    version: RELEASE_VERSION,
    registry: cardSet.version,
    fallback: { kind: "neutral_question", text: ladderStep("reread", { problemText: null, locale }) },
    items: {},
  };
  for (const item of items) {
    if (!item || !item.text) continue;
    const itemId = coachingItemId({ assignmentId: input.assignmentId, sessionId: input.sessionId, item });
    let cleared: Record<ExampleCardPresentation, string[]>;
    try {
      cleared = cachedClearedCards(
        { itemId, problemText: item.text, expectedAnswer: item.expectedAnswer ?? null, choices: item.choices ?? null },
        locale,
        cardSet,
      );
    } catch {
      cleared = { example: [], guided: [], suggestedReplies: [] };
    }
    const examples = cleared.example.flatMap((cardId) => {
      const card = cardSet.cards.find((c) => c.cardId === cardId);
      const text = typeof card?.example.parallelPrompt === "string" ? card.example.parallelPrompt : "";
      return text.trim() ? [{ exampleId: cardId, text, disclosureVerified: true as const }] : [];
    });
    if (input.record) recordReleaseOutcome("card_static", examples.length > 0 ? "release" : "withhold");
    block.items[item.itemNumber] = {
      itemId,
      examples,
      guided: [...cleared.guided],
      suggestedReplies: [...cleared.suggestedReplies],
    };
  }
  return block;
}
