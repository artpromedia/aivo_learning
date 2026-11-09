import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";

function HarmonyTeachingStudio(_props: TeachingStudioProps): null {
  return null;
}

export const harmonyTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: HarmonyTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
