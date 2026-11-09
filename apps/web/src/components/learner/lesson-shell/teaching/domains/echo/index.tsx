import type * as React from "react";
import type { TeachingStudioProps } from "../../TeachingStudio";

function EchoTeachingStudio(_props: TeachingStudioProps): null {
  return null;
}

export const echoTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: EchoTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioProps> };
