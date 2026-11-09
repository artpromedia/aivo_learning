import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";

function PixelTeachingStudio(_props: TeachingStudioNativeProps): null {
  return null;
}

export const pixelTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: PixelTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
