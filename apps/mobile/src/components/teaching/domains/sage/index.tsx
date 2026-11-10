import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { SageStudioNative } from "./SageStudioNative";
import { SAGE_KINDS } from "./sage-types";

export const sageTeachingDomain = {
  kinds: SAGE_KINDS,
  Studio: SageStudioNative,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
