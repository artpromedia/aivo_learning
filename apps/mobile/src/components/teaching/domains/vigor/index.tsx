import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { VigorStudioNative } from "./VigorStudioNative";
import { vigorKinds } from "./vigor-types";

export const vigorTeachingDomain = {
  kinds: vigorKinds,
  Studio: VigorStudioNative,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
