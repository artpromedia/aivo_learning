import type * as React from "react";
import type { TeachingStudioNativeProps } from "../../../TeachingStudioNative";
import { MuseStudioNative } from "./MuseStudioNative";

export const museTeachingDomain = {
  kinds: ["composition_canvas", "color_lab", "drawing_stages", "paint_layers", "collage_board", "print_matrix", "form_builder", "weave_loom", "frame_sequence", "layout_hierarchy", "plan_model", "artwork_context", "critique_board", "portfolio_curation"] as readonly string[],
  Studio: MuseStudioNative,
} satisfies { kinds: readonly string[]; Studio: React.ComponentType<TeachingStudioNativeProps> };
