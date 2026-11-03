import * as React from "react";

/** Centered section heading + subhead, shared across marketing pages. */
export function SectionHead({ id, title, sub, eyebrow }: { id?: string; title: string; sub?: string; eyebrow?: string }) {
  return (
    <div className="text-center">
      {eyebrow ? <p className="text-xs font-extrabold uppercase tracking-[0.1em] text-muted-strong">{eyebrow}</p> : null}
      <h2 id={id} className={`font-heading text-2xl font-bold text-ink sm:text-3xl ${eyebrow ? "mt-2" : ""}`}>{title}</h2>
      {sub ? <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-muted">{sub}</p> : null}
    </div>
  );
}
