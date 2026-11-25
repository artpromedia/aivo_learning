import {
  LESSON_CHECK_CONTRACT,
  LESSON_DELIVERY_CONTRACT,
  LESSON_JOURNEY_CONTRACT,
  LESSON_WORK_CONTRACT,
  lessonCheckRequestSchema,
  lessonCheckResponseSchema,
  lessonDeliveryDocumentSchema,
  lessonDeliveryRequestSchema,
  lessonJourneyAdvanceRequestSchema,
  lessonJourneyDocumentSchema,
  lessonJourneyLoadRequestSchema,
  lessonSequenceDocumentSchema,
  lessonWorkDocumentSchema,
  lessonWorkLoadRequestSchema,
  lessonWorkSaveRequestSchema,
  lessonWorkSaveResponseSchema,
  readLessonError,
  LESSON_ERROR_STATES,
  type LessonSequenceValue,
  type JourneyAdvance,
  type LessonCheckResponse,
} from "@aivo/lesson-studio/client";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { isDiscoveryCheckUnavailable, isDiscoveryHold } from "@/lib/discovery-hold";

export type StudioPrepareRequest =
  | { learnerId: string; taskOccurrenceId: string; expectedGenerationId?: string }
  | { learnerId: string; assignmentId: string; occurrenceId: string; expectedGenerationId?: string };

export class LessonStudioApiError extends Error {
  constructor(
    readonly code: string,
    readonly state: (typeof LESSON_ERROR_STATES)[keyof typeof LESSON_ERROR_STATES] | null,
    readonly body: unknown,
  ) {
    super(code);
    this.name = "LessonStudioApiError";
  }
}

export function createLessonStudioApi() {
  const lifetime = new AbortController();
  let current = true;
  async function call<T>(path: string, method: string, body: unknown, schema: { safeParse(value: unknown): { success: boolean; data?: T } }, signal?: AbortSignal): Promise<T> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    lifetime.signal.addEventListener("abort", abort, { once: true });
    signal?.addEventListener("abort", abort, { once: true });
    try {
      const response = await fetch(apiUrl(`/api/bff/learning/api/learning/lesson-studio${path}`), {
        method,
        headers: { accept: "application/json", "content-type": "application/json", ...authHeaders() },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!current || controller.signal.aborted) throw new DOMException("Request scope changed", "AbortError");
      if (!response.ok) {
        if (isDiscoveryHold(response.status, payload)) {
          throw new LessonStudioApiError("discovery_review_required", null, payload);
        }
        if (isDiscoveryCheckUnavailable(response.status, payload)) {
          throw new LessonStudioApiError("discovery_release_unavailable", null, payload);
        }
        const lessonError = readLessonError(response.status, payload);
        if (lessonError) throw new LessonStudioApiError(lessonError.code, lessonError, payload);
        throw new LessonStudioApiError("unknown_lesson_error", null, payload);
      }
      const parsed = schema.safeParse(payload);
      if (!parsed.success) throw new Error("Invalid lesson-studio response");
      return parsed.data as T;
    } finally {
      lifetime.signal.removeEventListener("abort", abort);
      signal?.removeEventListener("abort", abort);
    }
  }
  return {
    dispose() { current = false; lifetime.abort(); },
    prepare: (request: StudioPrepareRequest, signal?: AbortSignal) => call("/prepare", "POST", request, lessonSequenceDocumentSchema, signal),
    delivery: (request: unknown, signal?: AbortSignal) => call("/delivery", "POST", lessonDeliveryRequestSchema.parse(request), lessonDeliveryDocumentSchema, signal),
    loadWork: (draftKey: string, signal?: AbortSignal) => call("/work", "POST", lessonWorkLoadRequestSchema.parse({ contract: LESSON_WORK_CONTRACT, draftKey }), lessonWorkDocumentSchema, signal),
    saveWork: (request: unknown, signal?: AbortSignal) => call("/work", "PUT", lessonWorkSaveRequestSchema.parse(request), lessonWorkSaveResponseSchema, signal),
    checkWork: (request: unknown, signal?: AbortSignal) => call<LessonCheckResponse>("/check", "POST", lessonCheckRequestSchema.parse(request), lessonCheckResponseSchema, signal),
    loadJourney: (sequence: LessonSequenceValue, signal?: AbortSignal) => call("/journey", "POST", lessonJourneyLoadRequestSchema.parse({ contract: LESSON_JOURNEY_CONTRACT, sequence }), lessonJourneyDocumentSchema, signal),
    advanceJourney: (advance: JourneyAdvance, signal?: AbortSignal) => call("/journey/advance", "POST", lessonJourneyAdvanceRequestSchema.parse({ contract: LESSON_JOURNEY_CONTRACT, advance }), lessonJourneyDocumentSchema, signal),
  };
}
