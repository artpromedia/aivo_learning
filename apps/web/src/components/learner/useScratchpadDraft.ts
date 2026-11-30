"use client";

import * as React from "react";
import type { CanvasInkValue } from "@aivo/learner-ui";

const EMPTY: CanvasInkValue = { strokes: [], answerBox: null };

type Draft = { value: CanvasInkValue; status: "empty" | "saved" | "unsaved" };
const EMPTY_DRAFT: Draft = { value: EMPTY, status: "empty" };

/** Retain a failed draft while its lesson or homework workspace is mounted. */
export function useScratchpadDraft(storageKey: string, open: boolean) {
  const unsaved = React.useRef(new Map<string, Draft>());
  const [loaded, setLoaded] = React.useState<{ key: string; draft: Draft }>();
  const draft = loaded?.key === storageKey ? loaded.draft : EMPTY_DRAFT;

  React.useEffect(() => {
    if (!open) return;
    const recoverable = unsaved.current.get(storageKey);
    if (recoverable) {
      setLoaded({ key: storageKey, draft: recoverable });
      return;
    }
    try {
      const raw = window.localStorage.getItem(storageKey);
      const value = raw ? (JSON.parse(raw) as CanvasInkValue | null) : null;
      const restored = value && Array.isArray(value.strokes) ? { value, status: "saved" as const } : EMPTY_DRAFT;
      setLoaded({ key: storageKey, draft: restored });
    } catch {
      setLoaded(loaded => loaded?.key === storageKey ? loaded : { key: storageKey, draft: EMPTY_DRAFT });
    }
  }, [open, storageKey]);

  const save = (value: CanvasInkValue) => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(value));
      unsaved.current.delete(storageKey);
      setLoaded({ key: storageKey, draft: { value, status: "saved" } });
    } catch {
      const draft = { value, status: "unsaved" as const };
      unsaved.current.set(storageKey, draft);
      setLoaded({ key: storageKey, draft });
    }
  };

  return { ...draft, save, retry: () => save(draft.value) };
}
