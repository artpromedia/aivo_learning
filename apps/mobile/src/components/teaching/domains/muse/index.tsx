import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";

function MuseTeachingStudio(_props: TeachingStudioNativeProps): null {
  return null;
}

export const museTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: MuseTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
