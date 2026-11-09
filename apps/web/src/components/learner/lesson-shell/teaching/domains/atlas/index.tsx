import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";

function AtlasTeachingStudio(_props: TeachingStudioProps): null {
  return null;
}

export const atlasTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: AtlasTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
