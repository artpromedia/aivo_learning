import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";

function LinguaTeachingStudio(_props: TeachingStudioNativeProps): null {
  return null;
}

export const linguaTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: LinguaTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
