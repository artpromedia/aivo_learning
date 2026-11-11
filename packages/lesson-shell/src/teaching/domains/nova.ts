import { getNovaTeachingModelSchemas } from "../../teaching-segment.js";
import { resolveMathTopic } from "../../math-topic-map.js";
import type { TeachingDomainModule } from "./types.js";
import type { Lesson } from "../../types.js";
import type { TeachingAttachContext } from "./types.js";

let attachNova: ((lesson: Lesson, ctx: TeachingAttachContext) => Lesson | null) | undefined;

export function registerNovaTeachingAttach(
  attach: (lesson: Lesson, ctx: TeachingAttachContext) => Lesson | null,
): void {
  attachNova = attach;
}

export const novaTeachingDomain: TeachingDomainModule = {
  tutor: "nova",
  get modelSchemas() {
    return getNovaTeachingModelSchemas();
  },
  attach: (lesson, ctx) => attachNova?.(lesson, ctx) ?? lesson,
  resolveTopic: (ids) => resolveMathTopic(ids) ?? null,
};
