import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";

function SparkTeachingStudio(_props: TeachingStudioProps): null {
  return null;
}

export const sparkTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: SparkTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
