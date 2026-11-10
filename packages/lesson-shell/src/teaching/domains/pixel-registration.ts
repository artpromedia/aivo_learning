import type { TeachingDomainModule } from "./types.js";

let attach: TeachingDomainModule["attach"];
export function registerPixelAttach(handler: NonNullable<TeachingDomainModule["attach"]>): void {
  attach = handler;
}
export const pixelTeachingDomain: TeachingDomainModule = {
  tutor: "pixel",
  modelSchemas: [],
  attach: (lesson, context) => attach?.(lesson, context) ?? lesson,
};
