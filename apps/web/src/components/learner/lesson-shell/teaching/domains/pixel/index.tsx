import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";

function PixelTeachingStudio(_props: TeachingStudioProps): null {
  return null;
}

export const pixelTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: PixelTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
