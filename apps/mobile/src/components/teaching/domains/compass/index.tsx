import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";

function CompassTeachingStudio(_props: TeachingStudioNativeProps): null {
  return null;
}

export const compassTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: CompassTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
