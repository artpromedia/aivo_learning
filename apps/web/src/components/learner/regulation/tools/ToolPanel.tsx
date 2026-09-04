"use client";

import * as React from "react";

/**
 * The shared frame every regulation tool renders inside (design handoff D5).
 *
 * One card, one real <h2>, one way out. The heading takes focus when the tool
 * opens so a screen-reader user lands on the name of the thing they just
 * chose rather than at the top of the document, and the way out is a plain
 * button that is never disabled and never counts anything down.
 */
export interface ToolPanelProps {
  /** The tool's own name. Rendered as an h2, never as an emoji alone. */
  title: string;
  /** Decorative only. The title carries the meaning. */
  emoji?: string;
  /** Label for the way out, e.g. "I'm done". */
  doneLabel: string;
  onDone: () => void;
  children: React.ReactNode;
}

export function ToolPanel({ title, emoji, doneLabel, onDone, children }: ToolPanelProps) {
  const headingRef = React.useRef<HTMLHeadingElement | null>(null);
  React.useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section
      className="mx-auto max-w-[560px] rounded-[24px] border border-subtle bg-white/85 px-5 py-6 text-center shadow-card sm:px-7"
      aria-labelledby="regulation-tool-title"
    >
      <h2
        id="regulation-tool-title"
        ref={headingRef}
        tabIndex={-1}
        className="font-heading text-[22px] font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {emoji ? (
          <span aria-hidden className="mr-2">
            {emoji}
          </span>
        ) : null}
        {title}
      </h2>
      <div className="mt-4">{children}</div>
      <button
        type="button"
        onClick={onDone}
        className="mt-7 inline-flex min-h-[52px] items-center justify-center rounded-2xl border-2 border-subtle bg-white px-8 py-3 font-heading text-[17px] font-semibold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {doneLabel}
      </button>
    </section>
  );
}
