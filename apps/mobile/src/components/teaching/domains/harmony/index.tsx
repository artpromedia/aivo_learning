import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";

function HarmonyTeachingStudio(_props: TeachingStudioNativeProps): null {
  return null;
}

export const harmonyTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: HarmonyTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
