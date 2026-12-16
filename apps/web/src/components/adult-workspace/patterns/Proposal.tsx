"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useFocusTrap } from "@aivo/overlay-kit";
import { Provenance } from "./WorkspaceParts";
import type { SourceProps } from "@aivo/admin-ui";
import styles from "./patterns.module.css";

export function AiMarker({ label }: { label: string }) {
  return <span className={styles.marker}>{label}</span>;
}

export function Proposal({
  title,
  origin,
  decider,
  changes,
  rationale,
  source,
  children,
}: {
  title: string;
  origin: { type: "ai" | "professional"; label: string };
  decider: string;
  changes: readonly { id: string; text: string }[];
  rationale: ReactNode;
  source: SourceProps;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <article aria-labelledby={id} className={styles.card}>
      {origin.type === "ai" ? <AiMarker label={origin.label} /> : <strong>{origin.label}</strong>}
      <h3 id={id}>{title}</h3>
      <ul>
        {changes.map((change) => (
          <li key={change.id}>{change.text}</li>
        ))}
      </ul>
      <div>{rationale}</div>
      <Provenance {...source} />
      <p>{decider}</p>
      {children}
    </article>
  );
}

type Choice = "agree" | "ask" | "decline";
type Decisions = {
  /** The host must change this when the subject, item or version changes. */
  revision: string;
  label: string;
  choices: Record<Choice, { label: string; consequence: string; reason?: string }>;
  subject: string;
  cancel: string;
  confirm: string;
  failed: string;
  onConfirm: (decision: Choice, reason: string) => Promise<string>;
};

export function DecisionGroup(props: Decisions) {
  return <Review key={props.revision} {...props} />;
}

function Review({ label, choices, subject, cancel, confirm, failed, onConfirm }: Decisions) {
  const id = useId();
  const [selection, setSelection] = useState<Choice | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const lock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const choice = selection && choices[selection];
  const close = () => {
    if (lock.current) return;
    setError(false);
    setSelection(null);
  };
  const dialog = useFocusTrap<HTMLFormElement>({
    active: !!choice,
    onClose: close,
    initialFocus: heading,
  });
  useEffect(() => {
    if (message && !selection) status.current?.focus();
  }, [message, selection]);

  return (
    <>
      <div role="group" aria-label={label} className={styles.choices}>
        {(["agree", "ask", "decline"] as const).map((key) => (
          <button
            type="button"
            key={key}
            onClick={() => {
              setMessage("");
              setSelection(key);
            }}
          >
            {choices[key].label}
          </button>
        ))}
      </div>
      <p role="status" tabIndex={-1} ref={status}>
        {message}
      </p>
      {choice &&
        selection &&
        createPortal(
          <div className={styles.backdrop}>
            <form
              ref={dialog}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby={id}
              aria-describedby={id + "-effect"}
              aria-busy={busy}
              className={styles.card}
              onSubmit={async (event) => {
                event.preventDefault();
                event.stopPropagation();
                if (lock.current) return;
                const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
                if (choice.reason && !reason) {
                  setError(true);
                  return;
                }
                lock.current = true;
                setError(false);
                setBusy(true);
                try {
                  const response = await onConfirm(selection, reason);
                  setMessage(response);
                  setSelection(null);
                } catch {
                  setError(true);
                } finally {
                  lock.current = false;
                  setBusy(false);
                }
              }}
            >
              <h3 tabIndex={-1} id={id} ref={heading}>
                {choice.label}
              </h3>
              <div id={id + "-effect"}>
                <strong>{subject}</strong>
                <p>{choice.consequence}</p>
              </div>
              {choice.reason && (
                <label>
                  {choice.reason}
                  <textarea name="reason" aria-describedby={id + "-effect"} required readOnly={busy} />
                </label>
              )}
              {error && (
                <p role="alert" className={styles.error}>
                  {failed}
                </p>
              )}
              <div className={styles.actions}>
                <button type="button" disabled={busy} onClick={close}>
                  {cancel}
                </button>
                <button type="submit" aria-busy={busy} aria-disabled={busy} className={styles.primary}>
                  {confirm}
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}
    </>
  );
}
