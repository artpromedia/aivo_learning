import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";

function AtlasTeachingStudio(_props: TeachingStudioNativeProps): null {
  return null;
}

export const atlasTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: AtlasTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
