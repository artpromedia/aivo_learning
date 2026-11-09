import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";

function ChronoTeachingStudio(_props: TeachingStudioProps): null {
  return null;
}

export const chronoTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: ChronoTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
