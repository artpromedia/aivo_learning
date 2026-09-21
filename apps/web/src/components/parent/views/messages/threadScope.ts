/**
 * Inbox scope + send-failure decoding for the parent messages surface
 * (D03 §1 "Truthful inbox scope" / "destination mismatch").
 *
 * Both halves exist because the screen must not GUESS: which child a thread is
 * about comes from the thread's own `learnerId`, and why a send was refused
 * comes from the structured body comms-svc returned — never from the shape of
 * the draft or from which child happens to be selected.
 */
import type { Conversation, Learner } from "@/lib/contracts/types";
import { isDenied, isRetryable, type ResultError } from "@/lib/errors/presentation";

/** Which threads the list is FETCHED for — not a client-side filter. */
export type InboxScope = "child" | "household";

/**
 * What a thread is about, resolved from `Conversation.learnerId` (comms-svc's
 * own field) against the parent's authorized learner list.
 *
 * `unresolved` is a real answer, not a fallback for tidiness: the service says
 * the thread is about SOME learner whose id is not in the list this parent is
 * authorized for (access ended, or the list has not loaded yet). Naming a child
 * there would be an invention, so the row says a child it cannot name instead.
 */
export type ThreadSubject =
  | { kind: "child"; id: string; name: string }
  | { kind: "general" }
  | { kind: "unresolved" };

export function threadSubject(convo: Conversation, learners: readonly Learner[]): ThreadSubject {
  // `learnerId: null` means comms-svc recorded no learner for the thread — a
  // household/general conversation. It is never attributed to a child.
  if (!convo.learnerId) return { kind: "general" };
  const learner = learners.find((l) => l.id === convo.learnerId);
  return learner
    ? { kind: "child", id: learner.id, name: learner.firstName }
    : { kind: "unresolved" };
}

/**
 * How a refused send is rendered. Each arm maps to exactly one state in the
 * D03 matrix, and each is decided by a field the server actually sent.
 */
export type SendFailure = "mismatch" | "revoked" | "blocked" | "retryable" | "rejected";

/**
 * comms-svc answers a wrong-destination send with
 * `409 { error: "learner_mismatch", threadLearnerId }`. The transport keeps
 * that body verbatim on `error.details` but flattens the code to the generic
 * `SVC_409` shared with every other conflict, so the body field is the only
 * discriminator — matching on the status alone would show the mismatch banner
 * for an unrelated conflict.
 *
 * A refused send is `403 { error }` with the reason the service proved from
 * the caller's own relationship rows: `access_revoked` when the relationship
 * with the thread's learner was ended by the school or family, which gets its
 * own state; `access_expired` and `not_participant` — like a 403 that names
 * no reason at all — read as ended access. Nothing here infers a reason the
 * body did not carry.
 */
export function classifySendFailure(error: ResultError | null | undefined): SendFailure {
  if (error?.code === "SVC_409" && error.details?.error === "learner_mismatch") return "mismatch";
  if (isDenied(error) && error?.details?.error === "access_revoked") return "revoked";
  // 403: access expired, never a participant, or no reason given.
  if (isDenied(error)) return "blocked";
  if (isRetryable(error)) return "retryable";
  // 400 body required / 404 thread_not_found and anything else the service
  // understood and refused: repeating the same request cannot fix it.
  return "rejected";
}
