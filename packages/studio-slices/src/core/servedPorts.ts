import {
  LESSON_DELIVERY_CONTRACT,
  LESSON_WORK_CONTRACT,
  LESSON_CHECK_CONTRACT,
  type JourneyAdvance as ContractJourneyAdvance,
  type LessonDeliveryDocument,
  type LessonCheckResponse,
  type LessonJourneyDocument,
  type LessonSequenceValue,
  type LessonWorkDocument,
  type LessonWorkSaveResponse,
} from "@aivo/lesson-studio/client";
import type { ServedLessonRequest } from "./servedLesson";
import type { LessonSequence, LessonJourneyHost } from "./lessonSequence";
import type { ServedLessonHost } from "./servedLesson";
import type { StudioPorts } from "./types";

interface Api {
  delivery(request: unknown, signal?: AbortSignal): Promise<LessonDeliveryDocument>;
  loadWork(key: string, signal?: AbortSignal): Promise<LessonWorkDocument>;
  saveWork(request: unknown, signal?: AbortSignal): Promise<LessonWorkSaveResponse>;
  checkWork(request: unknown, signal?: AbortSignal): Promise<LessonCheckResponse>;
  loadJourney(sequence: LessonSequenceValue, signal?: AbortSignal): Promise<LessonJourneyDocument>;
  advanceJourney(input: ContractJourneyAdvance, signal?: AbortSignal): Promise<LessonJourneyDocument>;
}
export function createServedPorts(api: Api, onReopen: () => void) {
  const revisions = new Map<string, number>();
  const saves = new Map<string, Promise<void>>();
  const invalid = (error: unknown) => {
    const code = (error as { code?: string })?.code;
    if (code === "stale_generation" || code === "profile_revision_changed") {
      revisions.clear();
      onReopen();
    }
  };
  const run = async <T>(action: () => Promise<T>) => {
    try { return await action(); } catch (error) { invalid(error); throw error; }
  };
  const host: ServedLessonHost = {
    resolve: async (request: ServedLessonRequest, signal: AbortSignal) =>
      (await run(() => api.delivery({ contract: LESSON_DELIVERY_CONTRACT, request }, signal))).delivery,
  };
  const ports: StudioPorts = {
    load: (key) => run(async () => {
      const document = await api.loadWork(key);
      revisions.set(key, document.revision);
      return document.session;
    }),
    save: (key, session) => {
      const previous = saves.get(key) ?? Promise.resolve();
      const saving = previous.catch(() => undefined).then(() => run(async () => {
        const response = await api.saveWork({ contract: LESSON_WORK_CONTRACT, draftKey: key, baseRevision: revisions.get(key) ?? 0, session });
        revisions.set(key, response.revision);
      }));
      saves.set(key, saving);
      return saving.finally(() => { if (saves.get(key) === saving) saves.delete(key); });
    },
    check: (studio, work, context) => run(async () => {
      await saves.get(context.key);
      if (!revisions.has(context.key)) {
        const loaded = await api.loadWork(context.key);
        revisions.set(context.key, loaded.revision);
      }
      const attemptKey = globalThis.crypto?.randomUUID?.() ?? `studio-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const response = await api.checkWork({ contract: LESSON_CHECK_CONTRACT, draftKey: context.key, attemptKey, baseRevision: revisions.get(context.key)!, work, hintUsed: context.hintUsed });
      return response.check;
    }),
  };
  const journey: LessonJourneyHost = {
    load: async (sequence: LessonSequence) => (await run(() => api.loadJourney(sequence as LessonSequenceValue))).cursor,
    advance: async (advance) => (await run(() => api.advanceJourney(advance as ContractJourneyAdvance))).cursor,
  };
  return { host, ports, journey };
}
