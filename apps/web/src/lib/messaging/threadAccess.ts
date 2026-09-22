/**
 * Thread access states for the messaging surfaces (D01 §2, contract C02).
 *
 * comms-svc puts the READER's access to a thread on every thread-scoped
 * response (`access` on the threads list, the thread read and the read
 * marker) and names the same fact on a refused send (`403 { error }`). This
 * module turns those two server statements into the one vocabulary the web
 * inbox (`parent/views/MessagesView`) and the Expo screen
 * (`apps/mobile/src/screens/Messages.tsx`) render — and nothing else: every
 * arm below exists because comms-svc has a reason code for it, and no arm is
 * inferred from anything the server did not send.
 *
 * Dependency-free on purpose: the mobile app's node suite imports this file
 * by relative path (no `@/` alias resolution there), so it must not import
 * anything but types.
 *
 * Server vocabulary (services/comms-svc/src/routes/messages.ts,
 * lib/recipients.ts `accessWire` / `sendRefusalReason`):
 *   access.state   current | suspended | pending | ended
 *   access.reason  null | access_suspended | access_pending
 *                  | access_revoked | access_expired | access_absent
 *   403 error      access_revoked | access_expired | access_absent
 *                  | access_suspended | access_pending
 *                  | messaging_not_permitted | not_participant
 */

/**
 * Why the composer is closed. Each value has its own reviewed copy:
 *   revoked      — a person ended the relationship (`access_revoked`);
 *   expired      — a date passed (`access_expired`), or — the honest fallback
 *                  the design board names for "absence is all that is known" —
 *                  no grant exists at all (`access_absent`, `not_participant`,
 *                  or an `access.state === "ended"` whose reason is not one
 *                  the client knows). Never rendered as a revocation, and
 *                  never chosen for a 403 that names NO access reason: such a
 *                  refusal (a role header, a gateway) is not an access fact and
 *                  is left to the caller to render as a plain refusal.
 *   paused       — the relationship is suspended (`access_suspended`): not an
 *                  end, so neither "revoked" nor "expired" is said;
 *   pending      — the ledger holds an unanswered invitation for the reader's
 *                  relationship kind (`access_pending`);
 *   notPermitted — the reader is a current member whose seat carries no
 *                  messaging action (`messaging_not_permitted`).
 */
export type ThreadBlockReason = "revoked" | "expired" | "paused" | "pending" | "notPermitted";

/**
 * Which reviewed copy explains a closed composer for each reason, on every
 * surface (parent inbox, role inboxes, the Expo screen). The key prefix
 * selects `parent.messages.states.<key>Title` / `<key>Body` (or
 * `<key>BodyWithheld` — see `blockBodyKey`); the tone decides
 * the banner's role: an END of access (a person's decision, a date, or a seat
 * with no messaging action) is an alert (`danger`), a PAUSE or a waiting
 * invitation is a status (`warn`) — what is shown is real, the ability is
 * not gone. Revoked and expired are different facts and never share a line.
 */
export const BLOCK_COPY: Record<ThreadBlockReason, { key: string; tone: "danger" | "warn" }> = {
  revoked: { key: "revoked", tone: "danger" },
  expired: { key: "expired", tone: "danger" },
  notPermitted: { key: "notPermitted", tone: "danger" },
  paused: { key: "paused", tone: "warn" },
  pending: { key: "pending", tone: "warn" },
};

/**
 * The body key (`parent.messages.states.<key>`) of the access banner that
 * explains a closed composer. The bounded case (`<reason>Body`) says what the
 * screen does — the history up to the cutoff is readable, new messages
 * cannot be sent. While the deciding statement WITHHOLDS the history
 * (`historyWithheld`), nothing is on screen to read, so the banner must not
 * promise it: `<reason>BodyWithheld` states the closed composer and its
 * reason only, and the withheld note beneath it owns the history fact
 * (verifier round-9 F1). The Expo screen builds the closed input's
 * `accessibilityHint` from the same body, so a screen reader is told the
 * same truth.
 */
export function blockBodyKey(reason: ThreadBlockReason, withheld: boolean): string {
  return `${BLOCK_COPY[reason].key}Body${withheld ? "Withheld" : ""}`;
}

/**
 * The body key of the withheld note, chosen from the SAME reason the access
 * banner beside it renders (`blockedReason` on every surface: the refused
 * send's reason while a `blocked` phase holds, else the read path's). The
 * banner and the note then always name one fact for one seat — an END the
 * service could not date (`historyWithheldBody` — "…when your access …
 * ended"), a PAUSE without a stamp (`historyWithheldBodyPaused` — a pause is
 * not an end, so the note never says one), or a waiting invitation without a
 * stamp (`historyWithheldBodyPending`) — even while the read path and the
 * refusal disagree: a read that landed PAUSED-withheld during a send's
 * flight, answered by a 403 END, renders the end alert AND the end note
 * (verifier round-10 F1), and the refusal's re-reads bring the row into
 * agreement.
 *
 * `notPermitted` names a CURRENT seat without the messaging action. comms-svc
 * never withholds a current seat (`accessWire`), so that refusal's own body
 * withholds nothing — but `withheld` on every surface is the OR of the read
 * path and the refusal, so the note IS reachable under a not-permitted
 * banner: a read that landed PAUSED-withheld during the send's flight, the
 * pause lifted before the send, and the send refused for the seat's missing
 * action (verifier round-11 F1). No end and no pause was proved for that seat
 * by the newest statement, so the note says neither: the neutral
 * `historyWithheldBodyUnconfirmed` states only that the history could not be
 * confirmed for the reader's access. A null reason (kept for the type; the
 * note is never rendered without a banner) falls to the same neutral
 * sentence rather than claiming an end.
 */
export function historyWithheldBodyKey(
  reason: ThreadBlockReason | null | undefined,
): "historyWithheldBody" | "historyWithheldBodyPaused" | "historyWithheldBodyPending" | "historyWithheldBodyUnconfirmed" {
  switch (reason) {
    case "revoked":
    case "expired":
      return "historyWithheldBody";
    case "paused":
      return "historyWithheldBodyPaused";
    case "pending":
      return "historyWithheldBodyPending";
    default:
      return "historyWithheldBodyUnconfirmed";
  }
}

/** The list row's glyph-and-word (`parent.messages.states.<key>`) for a thread the reader may read but not post to. */
export const ROW_ACCESS_KEY: Record<ThreadBlockReason, string> = {
  revoked: "rowEnded",
  expired: "rowEnded",
  notPermitted: "rowEnded",
  paused: "rowPaused",
  pending: "rowPending",
};

/** The `access` object as both clients' `Conversation` carries it. */
export interface ThreadAccessLike {
  state: "current" | "suspended" | "pending" | "ended";
  reason: string | null;
  endedAt?: string | null;
  visibleThrough?: string | null;
  historyWithheld?: boolean;
}

/**
 * The reason a refused send (`403 { error }`) closes the composer for. Takes
 * the body's `error` field (the transport keeps the body on `error.details`).
 * Only called for a 403; the caller has already established the status.
 *
 * Returns null when the code is not one of comms-svc's seven access reasons
 * (e.g. `Forbidden role` from the active-role header, or a gateway 403 with
 * no body): nothing is then known about the reader's ACCESS, so no access
 * state — and in particular no expiry — may be claimed from it. The caller
 * renders such a refusal as a plain, non-retryable "not sent".
 */
export function blockReasonForRefusal(code: string | null | undefined): ThreadBlockReason | null {
  switch (code) {
    case "access_revoked":
      return "revoked";
    case "access_expired":
    case "access_absent":
    case "not_participant":
      return "expired";
    case "access_suspended":
      return "paused";
    case "access_pending":
      return "pending";
    case "messaging_not_permitted":
      return "notPermitted";
    default:
      return null;
  }
}

/**
 * The `access` object comms-svc puts ON THE 403 BODY of a refused send
 * (`403 { error, access }`, routes/messages.ts) — the transport keeps the
 * whole body on `error.details`, so callers pass `error.details` here. It
 * carries the same `visibleThrough` / `historyWithheld` the list row would,
 * which lets a surface state the frozen-history cutoff the moment the send is
 * refused, even when the list re-read that follows fails.
 *
 * Returns null unless the body carries an object whose `state` is one of the
 * four the service defines: nothing is decoded from a body that did not say
 * it, and a malformed field is treated as absent rather than as a state.
 */
export function accessFromRefusalBody(details: unknown): ThreadAccessLike | null {
  if (!details || typeof details !== "object") return null;
  const access = (details as { access?: unknown }).access;
  if (!access || typeof access !== "object") return null;
  const a = access as Record<string, unknown>;
  if (a.state !== "current" && a.state !== "suspended" && a.state !== "pending" && a.state !== "ended") return null;
  return {
    state: a.state,
    reason: typeof a.reason === "string" ? a.reason : null,
    endedAt: typeof a.endedAt === "string" ? a.endedAt : null,
    visibleThrough: typeof a.visibleThrough === "string" ? a.visibleThrough : null,
    historyWithheld: a.historyWithheld === true,
  };
}

/**
 * The reason the READ path closes the composer for — from the `access`
 * object comms-svc put on the thread — or null while the reader is current
 * (or the payload predates the field, in which case nothing is claimed and a
 * send is left to answer).
 */
export function blockReasonForAccess(access: ThreadAccessLike | null | undefined): ThreadBlockReason | null {
  if (!access) return null;
  switch (access.state) {
    case "current":
      return null;
    case "suspended":
      return "paused";
    case "pending":
      return "pending";
    case "ended":
      // The service has SAID the seat ended; a reason it did not name (or a
      // newer code than this client knows) is still an end — the board's
      // absence-only fallback, never a revocation.
      return blockReasonForRefusal(access.reason) ?? "expired";
    default:
      return null;
  }
}

/**
 * Which of the two READ-path statements — the `access` object on the thread's
 * LIST ROW and the one on the thread READ — the surfaces decide from
 * (composer, cutoff, withheld note), on every surface (verifier round-3 F2).
 *
 * An END is immutable server-side (C02): whichever source says `ended`
 * stands, whatever the other says, and the row is asked first so a row that
 * recorded the end is never out-ranked by a read from before it. Otherwise
 * the two can differ only by time, and the thread read is the later
 * statement — it is issued after the list read on open, re-read together
 * with the list after every refusal, and re-read once more whenever a new
 * row payload disagrees with it — so a TRANSIENT row state (suspended /
 * pending) yields to a read that says current, and a current row yields to
 * a read that says suspended / pending. A read without the field (an older
 * service, or not yet returned) leaves the row to decide; neither present
 * claims nothing.
 */
export function readPathAccess(
  row: ThreadAccessLike | null | undefined,
  read: ThreadAccessLike | null | undefined,
): ThreadAccessLike | null {
  if (row?.state === "ended") return row;
  if (read?.state === "ended") return read;
  return read ?? row ?? null;
}

/**
 * True when the row and the read disagree on whether the reader may post
 * — one says current, the other says suspended / pending — and neither has
 * recorded an end. The surfaces answer such a disagreement by re-reading the
 * thread once for that row payload, so the statement that decides
 * (`readPathAccess`) is never older than the row it is weighed against.
 */
export function readPathDisagrees(
  row: ThreadAccessLike | null | undefined,
  read: ThreadAccessLike | null | undefined,
): boolean {
  if (!row || !read) return false;
  if (row.state === "ended" || read.state === "ended") return false;
  return (row.state === "current") !== (read.state === "current");
}

/**
 * Whether a refused send's reason is one a LATER end of the seat supersedes.
 * A pause and a waiting invitation are transient (comms-svc may lift them);
 * `messaging_not_permitted` is an action verdict on a CURRENT seat (a
 * permission can be granted later, and the seat can end). None of the three
 * is an end, so none may keep speaking once the server has said the seat
 * ENDED. A refusal that IS an end (`revoked`, `expired`) is immutable and
 * yields to nothing.
 */
export function refusalYieldsToEnd(reason: ThreadBlockReason | null | undefined): boolean {
  return reason === "paused" || reason === "pending" || reason === "notPermitted";
}

/**
 * True for an end comms-svc RECORDED on the seat (`recipients.ts`
 * `recordAccessEnd`: `access_revoked` / `access_expired`, frozen with the
 * ledger's own cutoff) — immutable server-side, so it is the truth about the
 * seat whenever it was read. An `access_absent` end is NOT recorded (the
 * rows may be hidden from that connection, or restored), so it is only as
 * good as its timing: it decides as the newer statement, never over a newer
 * one.
 */
export function recordedEnd(access: ThreadAccessLike | null | undefined): boolean {
  return access?.state === "ended" && (access.reason === "access_revoked" || access.reason === "access_expired");
}

/**
 * Whether the READ path's deciding statement (`readPathAccess`) outranks a
 * held refusal REGARDLESS of which arrived first: only a recorded end does
 * (it cannot be undone, so a refusal that named a pause, an invitation or a
 * missing action for the same seat is about a state that no longer exists),
 * and only over a refusal that is not itself an end.
 */
export function endOutranksRefusal(
  readPath: ThreadAccessLike | null | undefined,
  refusedReason: ThreadBlockReason | null | undefined,
): boolean {
  return refusalYieldsToEnd(refusedReason) && recordedEnd(readPath);
}

/**
 * The END statement that supersedes a held transient / not-permitted
 * refusal, or null while the refusal stands (verifier round-12 F1). Two ways
 * in: (1) the read path holds a RECORDED end — whatever the order
 * (`endOutranksRefusal`); (2) a statement NEWER than the refusal — a list
 * row or a thread read that landed after the 403 (the callers pass only
 * those; an older one is passed as null) — says `ended`, an unrecorded
 * absence included, weighed row-first as `readPathAccess` weighs them. The
 * surfaces then REPLACE the refusal phase with that end (same phase kind,
 * the end's reason and `access`, the 409 pin kept), so the banner, its
 * alert role, the closed input's hint, the withheld note's words, the
 * cutoff and the row badge all follow the end. An `access_absent` read that
 * landed BEFORE a pause refusal is neither recorded nor newer, so the pause
 * (the newer statement) stands.
 */
export function endSupersedingRefusal(
  refusedReason: ThreadBlockReason | null | undefined,
  readPath: ThreadAccessLike | null | undefined,
  laterRow: ThreadAccessLike | null | undefined,
  laterRead: ThreadAccessLike | null | undefined,
): ThreadAccessLike | null {
  if (!refusalYieldsToEnd(refusedReason)) return null;
  if (endOutranksRefusal(readPath, refusedReason)) return readPath ?? null;
  const later = readPathAccess(laterRow, laterRead);
  return later?.state === "ended" ? later : null;
}

/**
 * Whether a refused send's reason is on the TRANSIENT axis — a pause or a
 * waiting invitation — the two states comms-svc can move a seat between
 * (an invitation accepted and the grant then paused; a pause lifted into a
 * seat whose invitation is re-issued) and can lift to `current`. A refusal
 * that names an end yields to nothing; `notPermitted` is an action verdict
 * on a CURRENT seat, not a seat state, so a later `suspended` / `pending`
 * row says nothing about the missing action and is kept out of this rule
 * (the C02 `canSend` contract note stands; a later END supersedes it,
 * `endSupersedingRefusal`).
 */
export function refusalOnTransientAxis(reason: ThreadBlockReason | null | undefined): boolean {
  return reason === "paused" || reason === "pending";
}

/**
 * The TRANSIENT statement that supersedes a held transient refusal, or null
 * while the refusal stands (verifier round-13 F2). A `paused` refusal is
 * followed by a list row or a thread read NEWER than the refusal (the
 * callers pass only those; an older one as null) that says `pending`, and
 * a `pending` refusal by one that says `suspended` — weighed as
 * `readPathAccess` weighs them (an end first; otherwise the thread read,
 * the later statement, over the row). The same reason again (the refusal's own re-reads landing the
 * pause it named) supersedes nothing: the refusal keeps its own `access`
 * (its stamp, its withheld flag) and the callers do not re-run. Called
 * AFTER `endSupersedingRefusal` (an end always wins) and BEFORE the
 * current-lift, so the three exits read as one rule: the newest read-path
 * statement decides — end / the other transient state / current.
 *
 * When the weighed statement is OFF the axis — the newer read says
 * `current` — but the newer ROW is on it and of the other kind (a held
 * pause whose re-reads land the row `pending` beside a read that says
 * `current`: a pause lifted into a re-issued invitation, accepted between
 * the two reads), the row is followed (verifier round-14 F1). The row is
 * the statement the row badge shows and the current-lift keys on, and it is
 * not `current`, so nothing else would move the pane: without this arm it
 * kept the refusal's own word — a state NEITHER read-path statement named —
 * beside a badge that contradicted it. While the two coeval re-reads
 * disagree the CLOSED reading stands (a Send would only be refused), so the
 * pane says what the row says and a later `current` row lifts it. A newer
 * row of the SAME kind beside a `current` read still replaces nothing (the
 * refusal keeps its own stamp), and a newer read that says `current` over an
 * UNCHANGED row is the current-lift's to weigh (it keys on the row).
 */
export function transientSupersedingRefusal(
  refusedReason: ThreadBlockReason | null | undefined,
  laterRow: ThreadAccessLike | null | undefined,
  laterRead: ThreadAccessLike | null | undefined,
): ThreadAccessLike | null {
  if (!refusalOnTransientAxis(refusedReason)) return null;
  // A newer ROW that says `current` is the current-lift's to weigh (it keys
  // on the row): this rule never consumes it. The read path then decides
  // the composer from the newer read on its own (verifier round-15 F1).
  if (laterRow?.state === "current") return null;
  const later = readPathAccess(laterRow, laterRead);
  if (!later) return null;
  let statement: ThreadAccessLike = later;
  let next = blockReasonForAccess(later);
  if (next === null && laterRow) {
    // The weighed statement is `current` (an end never decodes to null):
    // the newer ROW, when it names the other transient state, decides.
    const rowReason = blockReasonForAccess(laterRow);
    if (refusalOnTransientAxis(rowReason) && rowReason !== refusedReason) {
      statement = laterRow;
      next = rowReason;
    }
  }
  if (!refusalOnTransientAxis(next) || next === refusedReason) return null;
  return statement;
}

/**
 * True when the service returned NO history for this reader because no
 * trustworthy cutoff exists (`historyWithheld`): the empty transcript is then
 * an explained state, not "no messages yet".
 */
export function historyWithheld(access: ThreadAccessLike | null | undefined): boolean {
  return access?.historyWithheld === true;
}

/**
 * The instant the reader's view of the thread stops (`visibleThrough`) when
 * their access is not current — the cutoff the frozen history is bounded by.
 * Null while current, when withheld, or when the service sent none.
 */
export function historyCutoff(access: ThreadAccessLike | null | undefined): string | null {
  if (!access || access.state === "current") return null;
  return access.visibleThrough ?? null;
}
