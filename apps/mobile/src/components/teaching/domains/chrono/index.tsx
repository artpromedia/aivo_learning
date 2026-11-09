import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";

function ChronoTeachingStudio(_props: TeachingStudioNativeProps): null {
  return null;
}

export const chronoTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: ChronoTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
