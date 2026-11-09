import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";

function SageTeachingStudio(_props: TeachingStudioProps): null {
  return null;
}

export const sageTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: SageTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
