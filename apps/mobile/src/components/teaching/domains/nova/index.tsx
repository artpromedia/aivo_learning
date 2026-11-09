import { TEACHING_MODEL_KINDS } from "@aivo/lesson-shell/client";
import { TeachingStudioNative } from "../../../TeachingStudioNative";

export const novaTeachingDomain = {
  kinds: TEACHING_MODEL_KINDS as readonly string[],
  Studio: TeachingStudioNative,
};
