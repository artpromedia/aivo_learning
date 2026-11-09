import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";

function CadenceTeachingStudio(_props: TeachingStudioProps): null {
  return null;
}

export const cadenceTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: CadenceTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
