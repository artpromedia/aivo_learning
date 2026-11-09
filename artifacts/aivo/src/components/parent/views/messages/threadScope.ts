/**
 * Inbox scope + send-failure decoding for the parent messages surface
 * (D03 §1 "Truthful inbox scope" / "destination mismatch").
 *
 * Both halves exist because the screen must not GUESS: which child a thread is
 * about comes from the thread's own `learnerId`, and why a send was refused
 * comes from the structured body comms-svc returned — never from the shape of
 * the draft or from which child happens to be selected.
 */
import type { Conversation } from "@/lib/contracts/types";
import { isDenied, isRetryable, type ResultError } from "@/lib/errors/presentation";
import { accessFromRefusalBody, type ThreadAccessLike } from "@/lib/messaging/threadAccess";
import type { ThreadLearner } from "@/lib/messaging/threadLearners";

/** Which threads the list is FETCHED for — not a client-side filter. */
export type InboxScope = "child" | "household";

/**
 * What a thread is about, resolved from `Conversation.learnerId` (comms-svc's
 * own field) against the READER's authorized learner list — the parent's
 * roster on the parent inbox; the class, caseload or granted learners on the
 * teacher / therapist / caregiver inboxes and the Expo screen (see
 * `lib/messaging/threadLearners.ts` for where each list comes from).
 *
 * `unresolved` is a real answer, not a fallback for tidiness: the service says
 * the thread is about SOME learner whose id is not in the list this reader is
 * authorized for (access ended, or the list has not loaded yet). Naming a child
 * there would be an invention, so the row says a child it cannot name instead.
 */
export type ThreadSubject =
  | { kind: "child"; id: string; name: string }
  | { kind: "general" }
  | { kind: "unresolved" };

export function threadSubject(convo: Conversation, learners: readonly ThreadLearner[]): ThreadSubject {
  // `learnerId: null` means comms-svc recorded no learner for the thread — a
  // household/general conversation. It is never attributed to a child.
  if (!convo.learnerId) return { kind: "general" };
  const learner = learners.find((l) => l.id === convo.learnerId);
  return learner
    ? { kind: "child", id: learner.id, name: learner.firstName }
    : { kind: "unresolved" };
}

/** A translator scoped to `parent.messages`, as next-intl and the mobile shim both provide. */
export type SubjectTranslate = (key: string, vals?: Record<string, string>) => string;

/**
 * The caption for what a thread is about (D01 §2 — the current child stays
 * explicit in every state), on every surface: `about {child}` from the
 * reader's own list, `scope.generalThread` for a thread about no one child,
 * and `scope.unresolvedChild` for a learner the reader cannot name — never a
 * name that had to be invented.
 */
export function subjectLabel(subject: ThreadSubject, t: SubjectTranslate): string {
  return subject.kind === "child"
    ? t("about", { child: subject.name })
    : subject.kind === "general"
      ? t("scope.generalThread")
      : t("scope.unresolvedChild");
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
 * own state; `access_expired`, `access_absent` and `not_participant` read as
 * ended access. A 403 whose body names none of comms-svc's access reasons is
 * still `blocked` here (it IS a denial), but `blockReasonForRefusal` yields
 * null for it and the screens render a plain "not sent" — never an access
 * state. Nothing here infers a reason the body did not carry.
 */
/**
 * The `error` field of the structured body comms-svc returned (kept verbatim
 * on `error.details` by the transport), or null when the body carried none.
 * This is the ONLY place a refusal's reason code is read from, so a copy
 * choice can never be made from the status line alone.
 */
export function refusalCode(error: ResultError | null | undefined): string | null {
  const code = error?.details?.error;
  return typeof code === "string" ? code : null;
}

/**
 * The `access` object comms-svc puts on a refused send's body
 * (`403 { error, access }`), or null when the body carried none (an older
 * service, a gateway 403, the role-header refusal). Read from
 * `error.details` — the whole body as the transport kept it — never inferred.
 */
export function refusalAccess(error: ResultError | null | undefined): ThreadAccessLike | null {
  return accessFromRefusalBody(error?.details);
}

export function classifySendFailure(error: ResultError | null | undefined): SendFailure {
  if (error?.code === "SVC_409" && error.details?.error === "learner_mismatch") return "mismatch";
  if (isDenied(error) && error?.details?.error === "access_revoked") return "revoked";
  // 403: access expired, never a participant, or a denial naming no access
  // reason (the screens decode which — see `blockReasonForRefusal`).
  if (isDenied(error)) return "blocked";
  if (isRetryable(error)) return "retryable";
  // 400 body required / 404 thread_not_found and anything else the service
  // understood and refused: repeating the same request cannot fix it.
  return "rejected";
}
