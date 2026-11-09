import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { PixelStudioNative } from "./PixelStudioNative";

export const pixelTeachingDomain = {
  kinds: ["command_grid", "block_events"] as readonly string[],
  Studio: PixelStudioNative,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
