import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";

function VigorTeachingStudio(_props: TeachingStudioProps): null {
  return null;
}

export const vigorTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: VigorTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
