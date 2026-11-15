/**
 * The length limit for a learner's name and a provisioned guardian's name.
 *
 * Both are stored in `varchar(255)` columns (`learners.name`, `users.name`).
 * A longer value used to reach the insert and fail there, which the routes
 * answered as a 500; the parent BFF reads a 5xx as "outcome unknown, retry
 * the same operation", so the client retried a save that could never
 * succeed. A name over the limit is refused before anything is written, as
 * a typed 400 the BFF passes through with `retryable: false`.
 *
 * The length is counted the way the web and native fields count it (UTF-16
 * code units, `String.length`). That is never smaller than the character
 * count the column enforces, so a value accepted here always fits.
 * The parent BFF and the two forms hold the same number
 * (apps/web/src/lib/onboarding/learner-name.ts).
 */
import { refusal, type TypedRefusal } from "./learner-grade.js";

export const LEARNER_NAME_MAX_LENGTH = 255;

/** The typed 400 for a name over the limit, or null when it fits (or is not a string). */
export function nameTooLongRefusal(value: unknown, what: "name" | "guardianName"): TypedRefusal | null {
  if (typeof value !== "string" || value.length <= LEARNER_NAME_MAX_LENGTH) return null;
  return refusal(
    "INVALID_NAME",
    what === "name"
      ? `The name can be at most ${LEARNER_NAME_MAX_LENGTH} characters.`
      : `The guardian's name can be at most ${LEARNER_NAME_MAX_LENGTH} characters.`,
    "too_long",
  );
}
