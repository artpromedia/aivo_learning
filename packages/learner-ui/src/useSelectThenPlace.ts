"use client";

/**
 * useSelectThenPlace — the headless select-then-place interaction core.
 *
 * Design: AIVO Design Program Spec 3 §1 — manipulatives and ordered
 * arrangement must never be drag-only. The honest core is a two-tap grammar:
 * select a thing (toggle), then select where it goes; Escape (or selecting
 * the thing again) cancels. ManipulativeDropZone and SequenceTimeline both
 * build on this hook, and drags funnel into the SAME place() path so a
 * pointer user and a switch user complete identical interactions.
 */
import * as React from "react";

export interface UseSelectThenPlaceResult {
  /** The currently grabbed item id, or null when nothing is grabbed. */
  selectedId: string | null;
  /** True while an item is grabbed and awaiting a destination. */
  isSelecting: boolean;
  /** Grab an item; grabbing the already-grabbed item releases it. */
  select: (id: string) => void;
  /**
   * Place the grabbed item onto `targetId`. Returns true when a placement
   * fired (something was grabbed), false when nothing was grabbed.
   */
  place: (targetId: string) => boolean;
  /** Release without placing (Escape). */
  cancel: () => void;
}

export function useSelectThenPlace(
  onPlace: (itemId: string, targetId: string) => void,
): UseSelectThenPlaceResult {
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const selectedRef = React.useRef<string | null>(null);
  const onPlaceRef = React.useRef(onPlace);
  onPlaceRef.current = onPlace;

  const set = React.useCallback((id: string | null) => {
    selectedRef.current = id;
    setSelectedId(id);
  }, []);

  const select = React.useCallback(
    (id: string) => {
      set(selectedRef.current === id ? null : id);
    },
    [set],
  );

  const place = React.useCallback(
    (targetId: string): boolean => {
      const grabbed = selectedRef.current;
      if (grabbed == null) return false;
      set(null);
      onPlaceRef.current(grabbed, targetId);
      return true;
    },
    [set],
  );

  const cancel = React.useCallback(() => set(null), [set]);

  return { selectedId, isSelecting: selectedId != null, select, place, cancel };
}
