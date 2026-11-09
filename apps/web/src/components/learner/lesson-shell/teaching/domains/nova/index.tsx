import { TEACHING_MODEL_KINDS } from "@aivo/lesson-shell/client";
import { TeachingStudio } from "../../TeachingStudio";

export const novaTeachingDomain = {
  kinds: TEACHING_MODEL_KINDS as readonly string[],
  Studio: TeachingStudio,
};
