/**
 * CC7: the `support_context` block learning-svc sends to ai-svc on the
 * Lesson Shell, Studio and reserve paths, beside the existing `access_plan`.
 *
 * Built only from a validated support profile. A learner without one gets
 * no block: ai-svc then reads the access plan alone, as before CC7.
 *
 * A lesson subject such as "Reading & Writing" covers more than one profile
 * key. Each key is read on its own and the lesson takes the more supportive
 * answer, the same rule `lessonSupportFor` applies to presentation: the
 * smallest choice load, the lightest reading load, and any key's need for
 * low stimulation, CVI presentation or optional speech. None of these
 * changes academic content, a subject or a mastery prior; they shape how the
 * same content is presented.
 *
 * The block carries closed codes only: no diagnosis, name, free text or id.
 */
import {
  CHOICE_LOADS,
  EARLY_COMMUNICATION_STAGES,
  READING_LOADS,
  SUPPORT_CONTEXT_KEYS,
  sha256Hex,
  stableStringify,
  supportAgeBandFor,
  supportContextFor,
  type ContentTopic,
  type SupportAgeBand,
  type SupportContextWire,
} from "@aivo/aivo-intelligence-contracts";
import { ageInYears } from "@aivo/db";
import type { LearnerSupportProfile } from "@aivo/pedagogy";
import { umbrellaSubjectKeys } from "@aivo/scoring";

export interface LessonSupportContextInput {
  /** The lesson's subject as learning-svc names it, e.g. "Reading & Writing". */
  subject: string;
  supportProfile: LearnerSupportProfile | null | undefined;
  /** Accommodations an adult chose (IEP, 504 or parent), as tokens. */
  adultAccommodations?: readonly string[] | null;
  /** `learners.date_of_birth`; the block carries only the age band. */
  dateOfBirth?: Date | string | null;
  asOf?: Date;
}

export function supportAgeBandForBirthDate(
  dateOfBirth: Date | string | null | undefined,
  asOf: Date = new Date(),
): SupportAgeBand | null {
  return supportAgeBandFor(ageInYears(dateOfBirth ?? null, asOf));
}

/** The `support_context` for one lesson, or null when the learner has no valid profile. */
export function lessonSupportContextFor(input: LessonSupportContextInput): SupportContextWire | null {
  const profile = input.supportProfile ?? null;
  if (!profile) return null;
  const ageBand = supportAgeBandForBirthDate(input.dateOfBirth, input.asOf);
  const adult = { accommodations: [...(input.adultAccommodations ?? [])] };
  const keys = umbrellaSubjectKeys(input.subject);
  const parts = (keys.length ? keys : [input.subject]).map((subject) =>
    supportContextFor(profile, subject, { ageBand, adult }),
  );
  return mergeSupportContexts(parts);
}

function earliest<T>(order: readonly T[], values: readonly T[]): T {
  return values.reduce((best, value) => (order.indexOf(value) < order.indexOf(best) ? value : best));
}

/**
 * Merge per-key blocks for one lesson. Profile-wide fields (modes, inputs,
 * sensitivities, triggers, demand style, exclusions, age band) are the same
 * in every part; the per-subject fields take the more supportive value.
 */
export function mergeSupportContexts(parts: readonly SupportContextWire[]): SupportContextWire {
  const [first] = parts;
  if (!first) throw new Error("mergeSupportContexts needs at least one part");
  if (parts.length === 1) return first;
  const stages = parts.map((p) => p.early_learning_stage).filter((s): s is NonNullable<typeof s> => s != null);
  return {
    ...first,
    reading_load: earliest(READING_LOADS, parts.map((p) => p.reading_load)),
    choice_load: earliest(CHOICE_LOADS, parts.map((p) => p.choice_load)),
    low_stimulation: parts.some((p) => p.low_stimulation),
    photosensitive: parts.some((p) => p.photosensitive),
    cvi_presentation: parts.some((p) => p.cvi_presentation),
    speech_optional: parts.some((p) => p.speech_optional),
    early_learning_stage: stages.length ? earliest(EARLY_COMMUNICATION_STAGES, stages) : null,
  };
}

/**
 * The block for one generation cell: `choice_load` never above the cell's
 * access-plan choice count. ai-svc's lesson path lets `choice_load` replace
 * the access plan's count (CX2, so a legacy cap in an old plan cannot hold),
 * which means an uncapped block would let the gate accept more choices than
 * the governed profile's maximum or the plan's ceiling of 4. The plan's count
 * is already the smaller of those and the presentation load, so the capped
 * value is the lesson's real load. A count below the smallest load (2) does
 * not occur (the presentation load is at least 2); it would be sent as 2.
 */
export function supportContextForCell(
  context: SupportContextWire | null | undefined,
  planChoiceCount: number | null | undefined,
): SupportContextWire | null {
  if (!context) return null;
  if (typeof planChoiceCount !== "number" || !Number.isFinite(planChoiceCount)) return context;
  const fitting = CHOICE_LOADS.filter((load) => load <= planChoiceCount);
  const ceiling = fitting.length ? fitting[fitting.length - 1]! : CHOICE_LOADS[0];
  return context.choice_load <= ceiling ? context : { ...context, choice_load: ceiling };
}

/**
 * A digest of the block for cache and reserve keys. Keys are written in wire
 * order and list fields keep their order, so the same profile always gives
 * the same digest and any change to a field gives a new one.
 */
export function supportContextDigest(context: SupportContextWire): string {
  const ordered: Record<string, unknown> = {};
  for (const key of SUPPORT_CONTEXT_KEYS) ordered[key] = context[key];
  return `sha256:${sha256Hex(stableStringify(ordered))}`;
}

/**
 * ai-svc's labels for the closed content topics, in its policy order
 * (ai-svc `services/content_exclusions.py`). tests/cc7-support-context.test.ts
 * reads that file and checks this table and the sentence below against it.
 */
const CONTENT_TOPIC_LABELS: Readonly<Record<ContentTopic, string>> = {
  food_and_eating: "food and eating",
  body_and_weight: "body and weight",
  death_and_grief: "death and grief",
  suicide_and_self_harm: "suicide and self-harm",
  abuse_and_personal_safety: "abuse and personal safety",
  family_structure: "family structure",
  romance: "romance",
  violence: "violence",
};

/**
 * The Studio support line for the learner's content exclusions, exactly as
 * ai-svc writes it (`content_exclusion_instruction`), or null when there are
 * none. ai-svc adds this line to `context.supports` when it is missing, and
 * the Studio message digests cover the supports, so the caller must already
 * have put the identical line in its context.
 */
export function studioContentExclusionSupport(context: SupportContextWire | null | undefined): string | null {
  if (!context) return null;
  const codes = new Set<string>(context.content_exclusions);
  const labels = (Object.keys(CONTENT_TOPIC_LABELS) as ContentTopic[])
    .filter((code) => codes.has(code))
    .map((code) => CONTENT_TOPIC_LABELS[code]);
  if (!labels.length) return null;
  return (
    `Exclude all references to: ${labels.join(", ")}. ` +
    "Use another topic for the same skill and demand, or decline without naming it."
  );
}
