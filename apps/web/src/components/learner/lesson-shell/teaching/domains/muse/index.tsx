import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";

function MuseTeachingStudio(_props: TeachingStudioProps): null {
  return null;
}

export const museTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: MuseTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
