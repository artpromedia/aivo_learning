import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";

function CompassTeachingStudio(_props: TeachingStudioProps): null {
  return null;
}

export const compassTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: CompassTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
