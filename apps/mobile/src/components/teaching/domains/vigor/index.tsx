import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";

function VigorTeachingStudio(_props: TeachingStudioNativeProps): null {
  return null;
}

export const vigorTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: VigorTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
