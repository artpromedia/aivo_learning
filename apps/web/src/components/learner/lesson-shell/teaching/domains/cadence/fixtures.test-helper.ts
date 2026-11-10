import type { TeachingSegment } from "@aivo/lesson-shell/client";
import archive from "./fixtures.test-data.json";
export const fixtures = JSON.parse(JSON.stringify(archive.segments), (_key, value: unknown) => {
  if (value && typeof value === "object" && "$state" in value && typeof value.$state === "number") return archive.states[value.$state];
  return value;
}) as TeachingSegment[];
