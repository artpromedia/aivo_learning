import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";

function EchoTeachingStudio(_props: TeachingStudioNativeProps): null {
  return null;
}

export const echoTeachingDomain = {
  kinds: [] as readonly string[],
  Studio: EchoTeachingStudio,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
