"use client";

/**
 * AnnounceOnce — a polite live region that announces a message exactly once.
 *
 * Design: AIVO Design Program Spec 3 §2 — "announced once, calmly": one
 * aria-live=polite announcement per state, never re-announced on re-render,
 * never assertive, never a sound.
 *
 * The region mounts EMPTY and the text is written in an effect: live regions
 * announce changes, not initial content, so this is what makes screen readers
 * actually speak it. A ref keyed by `announceKey` guards re-renders — the
 * same key never writes twice. Passing a NEW key (a genuinely new state, e.g.
 * the settled state after an honest failed retry) re-arms the single
 * announcement for that state.
 */
import * as React from "react";

export interface AnnounceOnceProps {
  /** The message to announce once, politely. */
  message: string;
  /**
   * Identity of the state being announced. Re-renders with the same key are
   * silent; a changed key announces the (new) message once.
   */
  announceKey?: string;
}

const VISUALLY_HIDDEN: React.CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
  border: 0,
};

export function AnnounceOnce({ message, announceKey }: AnnounceOnceProps) {
  const key = announceKey ?? "once";
  const [text, setText] = React.useState("");
  const announcedFor = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (announcedFor.current === key) return;
    announcedFor.current = key;
    setText(message);
  }, [key, message]);

  return (
    <div aria-live="polite" role="status" style={VISUALLY_HIDDEN}>
      {text}
    </div>
  );
}
