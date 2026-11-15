/**
 * The ONE rule for a support case's resolution note.
 *
 * It is applied to the ticket a PATCH would PRODUCE, not only to the fields
 * the PATCH happens to carry. Checking the note only inside the "status is
 * changing to resolved" branch left three ways to end up with a case that
 * claims to be resolved and says nothing:
 *
 *   - `{ resolution: "" }` with no status blanked the note on a ticket that
 *     was already resolved or closed;
 *   - reopening a case kept the old note, so the next resolve passed the
 *     "a note is present" check with a note written for an earlier outcome;
 *   - a non-string `resolution` was coerced with String(), so `{}` became the
 *     note "[object Object]".
 *
 * Cases already stored as resolved or closed with NO note (written before
 * this rule existed; there is no backfill) are not made unpatchable by it
 * (D8): the note is checked when the PATCH moves the case INTO resolved or
 * closed, or when the PATCH itself writes the note of a resolved or closed
 * case. A PATCH that only re-prioritises, reassigns, reopens or adds a note
 * to such a case passes; one that moves it on to the other terminal state
 * (resolved → closed) still has to say what happened.
 *
 * Pure: no I/O, so the route and the unit test read the same rule.
 */
const TERMINAL_STATES: ReadonlySet<string> = new Set(["resolved", "closed"]);

export type SupportResolutionErrorCode = "invalid_resolution" | "resolution_required";

export class SupportResolutionError extends Error {
  readonly code: SupportResolutionErrorCode;
  constructor(code: SupportResolutionErrorCode, message: string) {
    super(message);
    this.name = "SupportResolutionError";
    this.code = code;
  }
}

export function isTerminalSupportStatus(status: string): boolean {
  return TERMINAL_STATES.has(status);
}

/**
 * The resolution note the patched ticket must store, or a
 * SupportResolutionError when the result would be invalid.
 *
 * `patch.status` is expected to be an already-validated status (the route
 * rejects unknown ones first); `patch.resolution` is deliberately `unknown`
 * because it arrives straight from a request body.
 */
export function resolveSupportResolution(
  current: { status: string; resolution: string | null },
  patch: { status?: string; resolution?: unknown },
): string | null {
  if (patch.resolution !== undefined && typeof patch.resolution !== "string") {
    throw new SupportResolutionError("invalid_resolution", "resolution must be a string");
  }
  const status = patch.status ?? current.status;

  // Reopening: the note described an outcome that no longer stands. It is
  // cleared rather than carried, so a later resolve has to say what happened
  // this time. A note sent along with the reopen is not kept either: an open
  // case has not been resolved yet.
  if (isTerminalSupportStatus(current.status) && !isTerminalSupportStatus(status)) return null;

  const writesNote = patch.resolution !== undefined;
  const note = writesNote
    ? (patch.resolution as string).trim()
    : (current.resolution ?? "").trim();
  // Moving into resolved or closed (from an open state, or from the other
  // terminal state) is the claim that needs a note; so is writing the note
  // of a terminal case. Leaving an existing terminal case's note untouched is
  // neither, even when that stored note is empty.
  const entersTerminal = isTerminalSupportStatus(status) && status !== current.status;
  if (isTerminalSupportStatus(status) && !note && (entersTerminal || writesNote)) {
    throw new SupportResolutionError(
      "resolution_required",
      "a resolution note is required to resolve or close a case",
    );
  }
  return note || null;
}
