/**
 * DV2-2 (SE-05): Produce `iep.plan.accommodations_changed` whenever an IEP
 * version activates or is amended so learning-side consumers (assessment-svc →
 * governed adaptive profile revision → lesson delivery) receive required
 * accommodation changes without manual re-entry.
 */
import { eq } from "drizzle-orm";
import { spedAccommodations } from "@aivo/db";
import {
  EVENTS,
  type IepPlanAccommodationsChanged,
  type PlanAccommodationChange,
} from "@aivo/events";
import { enqueueOutboxEvent, type OutboxTxLike } from "./outbox.js";

/**
 * Canonical AIVO support token mapping aligned with
 * `@aivo/pedagogy`'s `SUPPORT_CATALOG` / `SUPPORT_TOKEN_SYNONYMS`.
 * Kept local to avoid adding a new runtime dependency on `@aivo/iep-svc`.
 */
const CANONICAL_TOKENS: Readonly<Record<string, string>> = {
  read_aloud: "read_aloud",
  read_aloud_auto: "read_aloud",
  text_to_speech: "read_aloud",
  tts: "read_aloud",
  oral_presentation: "read_aloud",
  audio_support: "read_aloud",
  read_to_learner: "read_aloud",
  read_to_student: "read_aloud",
  directions_read_aloud: "read_aloud",
  human_reader: "read_aloud",

  extended_time: "extended_time",
  extra_time: "extended_time",
  extra_wait_time: "extended_time",
  untimed: "extended_time",
  no_time_limit: "extended_time",
  additional_time: "extended_time",
  time_and_a_half: "extended_time",

  chunking: "chunking",
  chunked_tasks: "chunking",
  small_steps: "chunking",
  broken_into_steps: "chunking",
  short_segments: "chunking",

  visual_supports: "visual_supports",
  visual_aids: "visual_supports",
  visuals: "visual_supports",
  visual_schedules: "visual_supports",
  picture_supports: "visual_supports",

  graphic_organizer: "graphic_organizer",
  graphic_organizers: "graphic_organizer",

  aac: "aac",
  aac_device: "aac",
  communication_board: "aac",

  speech_to_text: "speech_to_text",
  dictation: "speech_to_text",
  voice_typing: "speech_to_text",
  scribe: "speech_to_text",

  captions: "captions",
  closed_captions: "captions",
  subtitles: "captions",

  simplified_language: "simplified_language",
  plain_language: "simplified_language",
  reduced_language_load: "simplified_language",

  reduced_distractions: "reduced_distractions",
  quiet_setting: "reduced_distractions",
  minimal_distractions: "reduced_distractions",
  low_distraction: "reduced_distractions",

  frequent_breaks: "frequent_breaks",
  movement_breaks: "frequent_breaks",
  sensory_breaks: "frequent_breaks",
  scheduled_breaks: "frequent_breaks",

  large_print: "large_print",
  enlarged_text: "large_print",

  high_contrast: "high_contrast",

  calculator: "calculator",
  math_manipulatives: "manipulatives",
  manipulatives: "manipulatives",
};

export function mapAccommodationNameToSupportToken(name: string | null | undefined): string | null {
  if (!name) return null;
  const normalized = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (!normalized) return null;
  return CANONICAL_TOKENS[normalized] ?? null;
}

export interface AccommodationRowLike {
  name: string;
}

export function buildAccommodationsChangedPayload(args: {
  tenantId: string;
  learnerId: string;
  planId: string;
  planVersionId: string;
  planType?: string;
  change: PlanAccommodationChange;
  currentAccommodations: readonly AccommodationRowLike[];
  priorAccommodations: readonly AccommodationRowLike[];
  occurredAt: string;
}): { payload: IepPlanAccommodationsChanged; shouldEmit: boolean } {
  const currentTokens = new Set<string>();
  let unmappedCount = 0;
  for (const row of args.currentAccommodations) {
    const token = mapAccommodationNameToSupportToken(row.name);
    if (token) currentTokens.add(token);
    else unmappedCount += 1;
  }

  const priorTokens = new Set<string>();
  for (const row of args.priorAccommodations) {
    const token = mapAccommodationNameToSupportToken(row.name);
    if (token) priorTokens.add(token);
  }

  const added = [...currentTokens].filter((t) => !priorTokens.has(t)).sort();
  const removed = [...priorTokens].filter((t) => !currentTokens.has(t)).sort();

  const payload: IepPlanAccommodationsChanged = {
    learnerId: args.learnerId,
    tenantId: args.tenantId,
    planId: args.planId,
    planVersionId: args.planVersionId,
    planType: args.planType ?? "iep",
    change: args.change,
    added,
    removed,
    unmappedCount,
    occurredAt: args.occurredAt,
  };

  const shouldEmit =
    added.length > 0 ||
    removed.length > 0 ||
    (args.change === "activated" && (currentTokens.size > 0 || unmappedCount > 0)) ||
    args.change === "ended";

  return { payload, shouldEmit };
}

export async function enqueueAccommodationsChanged(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: OutboxTxLike & { select: (...args: any[]) => any },
  args: {
    tenantId: string;
    learnerId: string;
    planId: string;
    planVersionId: string;
    priorActiveVersionId: string | null;
    planType?: string;
    change: PlanAccommodationChange;
    correlationId?: string;
    occurredAt: string;
  },
): Promise<{ emitted: boolean; payload: IepPlanAccommodationsChanged }> {
  const currentRows: AccommodationRowLike[] = await tx
    .select({ name: spedAccommodations.name })
    .from(spedAccommodations)
    .where(eq(spedAccommodations.versionId, args.planVersionId));

  const priorRows: AccommodationRowLike[] = args.priorActiveVersionId
    ? await tx
        .select({ name: spedAccommodations.name })
        .from(spedAccommodations)
        .where(eq(spedAccommodations.versionId, args.priorActiveVersionId))
    : [];

  const { payload, shouldEmit } = buildAccommodationsChangedPayload({
    tenantId: args.tenantId,
    learnerId: args.learnerId,
    planId: args.planId,
    planVersionId: args.planVersionId,
    planType: args.planType,
    change: args.change,
    currentAccommodations: currentRows,
    priorAccommodations: priorRows,
    occurredAt: args.occurredAt,
  });

  if (shouldEmit) {
    await enqueueOutboxEvent(tx, {
      eventType: EVENTS.IEP_PLAN_ACCOMMODATIONS_CHANGED,
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      correlationId: args.correlationId,
      occurredAt: args.occurredAt,
      payload: payload as unknown as Record<string, unknown>,
    });
  }

  return { emitted: shouldEmit, payload };
}
