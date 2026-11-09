import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";

function ForgeTeachingStudio(_props: TeachingStudioNativeProps): null {
  return null;
}

export const forgeTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: ForgeTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
