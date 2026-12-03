/**
 * What a prepare refusal tells the learner surface to offer.
 *
 * learning-svc answers a lesson it will not serve with a typed 503
 * (`lesson_gate_failed`, or `lesson_generation_unavailable` when no lesson
 * could be produced in time). Both bodies say whether the SAME request can
 * succeed next time (`retryable`) and may name other subjects the learner can
 * start now (`readyTutors`, at most 3).
 *
 * The surface used to offer "Try again" for every such refusal. A stored
 * rejection of the same content answers the same way every time, so that
 * button was a loop with no exit for the learner. This reader is the one
 * place the wire body becomes the two facts the surface needs; nothing here
 * is shown to the learner as-is except a subject name and a lesson title the
 * server chose to offer.
 */
import type { ReadyTutorOffer } from "@aivo/lesson-shell/client";

export interface PrepareRefusalState {
  /** False only when the server said the same request will be refused again. */
  retryable: boolean;
  /** Other subjects the learner can start now (at most 3, the refused one excluded). */
  readyTutors: ReadyTutorOffer[];
}

const REFUSAL_CODES: ReadonlySet<string> = new Set(["lesson_gate_failed", "lesson_generation_unavailable"]);
const TUTOR_SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MAX_READY_TUTORS = 3;
const MAX_LABEL_LENGTH = 120;

function label(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_LABEL_LENGTH ? trimmed : null;
}

function readReadyTutors(value: unknown, refusedTutorSlug: string | null): ReadyTutorOffer[] {
  if (!Array.isArray(value)) return [];
  const out: ReadyTutorOffer[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const raw = entry as { tutorSlug?: unknown; subject?: unknown; nextLessonTitle?: unknown };
    if (typeof raw.tutorSlug !== "string" || !TUTOR_SLUG.test(raw.tutorSlug)) continue;
    if (raw.tutorSlug === refusedTutorSlug || out.some((offer) => offer.tutorSlug === raw.tutorSlug)) continue;
    const subject = label(raw.subject);
    if (!subject) continue;
    out.push({ tutorSlug: raw.tutorSlug, subject, nextLessonTitle: label(raw.nextLessonTitle) });
    if (out.length >= MAX_READY_TUTORS) break;
  }
  return out;
}

function refusalBody(details: unknown): Record<string, unknown> | null {
  if (!details || typeof details !== "object") return null;
  const flat = details as Record<string, unknown>;
  const nested = flat.error && typeof flat.error === "object" ? (flat.error as Record<string, unknown>) : null;
  return (
    [flat, nested].find(
      (candidate): candidate is Record<string, unknown> =>
        !!candidate &&
        [candidate.code, candidate.error].some((code) => typeof code === "string" && REFUSAL_CODES.has(code)),
    ) ?? null
  );
}

const SAFE_CODE = /^[A-Za-z0-9_.:\-]{1,96}$/;
const MAX_LISTED_CODES = 8;

function safeCode(value: unknown): string | null {
  return typeof value === "string" && SAFE_CODE.test(value) ? value : null;
}

function safeCodeList(value: unknown): string | null {
  if (!Array.isArray(value)) return null;
  const codes = value.map(safeCode).filter((code): code is string => code !== null).slice(0, MAX_LISTED_CODES);
  return codes.length > 0 ? codes.join(",") : null;
}

/**
 * One line naming why a lesson was refused, built from the refusal body's
 * diagnostic codes only (gate ids, template id, verdict, request id). It
 * carries no lesson text, reviewer quotes or learner data, and any value
 * that is not a safe code is left out. Mobile E2E 1517: a refusal seen only
 * on a device left no trace of which lesson or gate it was; the hook writes
 * this line to the console, which a device log keeps.
 */
export function describePrepareRefusal(details: unknown): string | null {
  const body = refusalBody(details);
  if (!body) return null;
  const fields: Array<[string, string | null]> = [
    ["code", safeCode(body.code) ?? safeCode(body.error)],
    ["retryable", typeof body.retryable === "boolean" ? String(body.retryable) : null],
    ["template", safeCode(body.templateId)],
    ["source", safeCode(body.contentSource)],
    ["gates", safeCodeList(body.failedGates)],
    ["verdict", safeCode(body.verdictOutcome)],
    ["verdictSource", safeCode(body.verdictSource)],
    ["reasons", safeCodeList(body.reviewFailureReasons)],
    ["fallbacks", safeCodeList(body.fallbacksTried)],
    ["digest", safeCode(body.lessonDigestPrefix)],
    ["request", safeCode(body.requestId)],
  ];
  return fields
    .filter((field): field is [string, string] => field[1] !== null)
    .map(([name, value]) => `${name}=${value}`)
    .join(" ");
}

/**
 * Reads a prepare error's `details` (the service body, flat or under the
 * learning-experience `{ error: {...} }` envelope). Returns null when the body
 * is not one of the two lesson refusals.
 *
 * `retryable` defaults to true: a server that predates the field always
 * invited a retry, and only an explicit `false` is a statement that retrying
 * cannot help.
 */
export function readPrepareRefusal(details: unknown, refusedTutorSlug: string | null = null): PrepareRefusalState | null {
  const body = refusalBody(details);
  if (!body) return null;
  return {
    retryable: body.retryable !== false,
    readyTutors: readReadyTutors(body.readyTutors, refusedTutorSlug),
  };
}
