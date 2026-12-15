"use client";

import { useId } from "react";
import type { ReactNode } from "react";
import "./shared.css";
import "./Casework.css";

export interface RecordHeaderProps {
  title: string;
  eyebrow?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}

export function RecordHeader({ title, eyebrow, meta, actions }: RecordHeaderProps) {
  return (
    <header className="adu-base adu-controls adu-record-header">
      <div>
        {eyebrow != null && <div className="adu-record-meta">{eyebrow}</div>}
        <h2>
          <bdi>{title}</bdi>
        </h2>
        {meta != null && <div className="adu-record-meta">{meta}</div>}
      </div>
      {actions != null && <div className="adu-record-actions">{actions}</div>}
    </header>
  );
}

const icons = {
  request: "M3 4h18v13H9l-5 4v-4H3ZM7 9h10M7 13h6",
  reply: "M2 5h20v14H2ZM3 6l9 7 9-7",
  note: "M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3m-4 5v2",
  event: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2",
};

function EntryIcon({ kind }: { kind: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[kind]} />
    </svg>
  );
}

export interface TimelineProps {
  label: string;
  items: readonly {
    id: string;
    kind: keyof typeof icons;
    label: string;
    meta?: ReactNode;
    body: ReactNode;
  }[];
  empty: ReactNode;
}

/** The host supplies the audience label, actor and localized <time>. */
export function Timeline({ label, items, empty }: TimelineProps) {
  const prefix = useId();
  if (!items.length) return <div className="adu-base adu-controls">{empty}</div>;
  return (
    <ol className="adu-base adu-controls adu-timeline" role="list" aria-label={label}>
      {items.map(({ id, kind, label: audience, meta, body }, index) => {
        const heading = `${prefix}-entry-${index}`;
        return (
          <li key={id} className="adu-entry" data-kind={kind} aria-labelledby={heading}>
            <div id={heading} className="adu-entry-heading">
              <strong className="adu-entry-kind">
                <EntryIcon kind={kind} />
                {audience}
              </strong>
              {meta != null && <div className="adu-record-meta">{meta}</div>}
            </div>
            <div className="adu-entry-body">{body}</div>
          </li>
        );
      })}
    </ol>
  );
}

export interface FieldProps {
  label: ReactNode;
  htmlFor: string;
  hint?: ReactNode;
  children: ReactNode;
}

/** Include `${htmlFor}-hint` in the input's aria-describedby when using a hint. */
export function Field({ label, htmlFor, hint, children }: FieldProps) {
  return (
    <div className="adu-base adu-controls adu-field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint != null && (
        <div className="adu-record-meta" id={`${htmlFor}-hint`}>
          {hint}
        </div>
      )}
    </div>
  );
}

export interface ComposeLogProps {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  mode: "note" | "reply";
}

/** The host owns the mode switch, drafts, confirmation and submission. */
export function ComposeLog({ title, description, children, actions, mode }: ComposeLogProps) {
  const heading = useId();
  return (
    <section
      className="adu-base adu-controls adu-entry adu-compose"
      data-kind={mode}
      aria-labelledby={heading}
    >
      <h3 id={heading} className="adu-entry-kind">
        <EntryIcon kind={mode} />
        {title}
      </h3>
      {description != null && <div>{description}</div>}
      {children}
      {actions != null && <div className="adu-record-actions">{actions}</div>}
    </section>
  );
}
