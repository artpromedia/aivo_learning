import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";

function SageTeachingStudio(_props: TeachingStudioNativeProps): null {
  return null;
}

export const sageTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: SageTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
