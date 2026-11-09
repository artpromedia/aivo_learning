/**
 * B06 — family request state machine (pure core).
 *
 *   submitted ──acknowledge──▶ acknowledged ──start_review──▶ in_review
 *       │                           │                             │
 *       └───────────── respond ─────┴─────────────────────────────┴──▶ responded ──close──▶ closed
 *   responded ──family_reply──▶ in_review           (the family answered back)
 *   any open state ──withdraw (family)──▶ withdrawn
 *   any open state ──close (staff)──▶ closed
 *
 * `amend` (family) keeps the state and is allowed only before review starts.
 * `family_reply` on submitted/acknowledged/in_review keeps the state.
 * withdrawn and closed are terminal.
 */
import type { SpedFamilyRequestState } from "@aivo/db";

export type FamilyRequestCommand =
  | "amend"
  | "family_reply"
  | "withdraw"
  | "acknowledge"
  | "start_review"
  | "respond"
  | "close";

export const FAMILY_COMMANDS: readonly FamilyRequestCommand[] = ["amend", "family_reply", "withdraw"];
export const STAFF_COMMANDS: readonly FamilyRequestCommand[] = ["acknowledge", "start_review", "respond", "close"];

const OPEN: readonly SpedFamilyRequestState[] = ["submitted", "acknowledged", "in_review", "responded"];

export function isOpenFamilyRequest(state: string): boolean {
  return (OPEN as readonly string[]).includes(state);
}

/** The state a command moves the request to, or null when the transition is illegal. */
export function nextFamilyRequestState(state: string, command: FamilyRequestCommand): SpedFamilyRequestState | null {
  if (!isOpenFamilyRequest(state)) return null;
  const s = state as SpedFamilyRequestState;
  switch (command) {
    case "amend":
      return s === "submitted" || s === "acknowledged" ? s : null;
    case "family_reply":
      return s === "responded" ? "in_review" : s;
    case "withdraw":
      return "withdrawn";
    case "acknowledge":
      return s === "submitted" ? "acknowledged" : null;
    case "start_review":
      return s === "submitted" || s === "acknowledged" ? "in_review" : null;
    case "respond":
      return s === "responded" ? null : "responded";
    case "close":
      return "closed";
  }
}

/** Event kind recorded for a command (the history vocabulary). */
export function eventKindFor(command: FamilyRequestCommand): string {
  switch (command) {
    case "amend":
      return "amended";
    case "family_reply":
      return "family_reply";
    case "withdraw":
      return "withdrawn";
    case "acknowledge":
      return "acknowledged";
    case "start_review":
      return "review_started";
    case "respond":
      return "staff_response";
    case "close":
      return "closed";
  }
}

/** Human-facing reference: FR- plus 8 unambiguous characters. */
export function familyRequestReference(bytes: Uint8Array): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let out = "";
  for (const b of bytes.slice(0, 8)) out += alphabet[b % alphabet.length];
  return `FR-${out}`;
}
