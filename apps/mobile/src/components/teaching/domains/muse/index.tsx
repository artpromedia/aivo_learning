import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { MuseStudioNative } from "./MuseStudioNative";

export const museTeachingDomain = {
  kinds: ["composition_canvas", "color_lab"] as readonly string[],
  Studio: MuseStudioNative,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
