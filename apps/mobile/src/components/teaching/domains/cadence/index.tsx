import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";

function CadenceTeachingStudio(_props: TeachingStudioNativeProps): null {
  return null;
}

export const cadenceTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: CadenceTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
