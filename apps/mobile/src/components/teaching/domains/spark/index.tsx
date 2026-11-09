import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";

function SparkTeachingStudio(_props: TeachingStudioNativeProps): null {
  return null;
}

export const sparkTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: SparkTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
