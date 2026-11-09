"use client";

/**
 * useAnnouncer — event-driven single announcements over AnnounceOnce.
 *
 * Design: AIVO Design Program Spec 3 §1 — surfaces announce state changes
 * once, politely. This hook hands components an `announce(text)` that arms
 * exactly one AnnounceOnce write per call (a fresh key per event), so
 * re-renders stay silent and repeated identical events still announce.
 */
import * as React from "react";

export interface Announcement {
  key: string;
  text: string;
}

export interface Announcer {
  announcement: Announcement | null;
  announce: (text: string) => void;
}

export function useAnnouncer(): Announcer {
  const counter = React.useRef(0);
  const [announcement, setAnnouncement] = React.useState<Announcement | null>(null);
  const announce = React.useCallback((text: string) => {
    counter.current += 1;
    setAnnouncement({ key: `a${counter.current}`, text });
  }, []);
  return { announcement, announce };
}
