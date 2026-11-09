import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";

function ForgeTeachingStudio(_props: TeachingStudioProps): null {
  return null;
}

export const forgeTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: ForgeTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
