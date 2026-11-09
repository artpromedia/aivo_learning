import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";

function LinguaTeachingStudio(_props: TeachingStudioProps): null {
  return null;
}

export const linguaTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: LinguaTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
