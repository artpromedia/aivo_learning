"use client";

/**
 * Re-export of THE shared overlay primitive (@aivo/overlay-kit).
 *
 * The hook began life in this file; Prompt 5's overlay consolidation moved
 * it to a workspace package so apps/platform-admin's drawers and command
 * palette run the SAME contract instead of a drifting copy. Existing
 * imports (`@/lib/a11y/useFocusTrap`) keep working unchanged — and gained
 * reference-counted body scroll lock + background inertness with the move.
 */
export {
  useFocusTrap,
  nextTrapFocusIndex,
  focusTrapDialogProps,
  focusTrapDialogLabelledBy,
  type FocusTrapOptions,
} from "@aivo/overlay-kit";
