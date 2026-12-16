"use client";

import { useId, useState, useRef, type FormEvent } from "react";
import { ChartFrame, type ChartFrameProps } from "@aivo/admin-ui";
import styles from "./patterns.module.css";

type Level = {
  id: string;
  label: string;
  pattern: "solid" | "stripe" | "dot" | "outline";
  observed: boolean;
};
type Observation = {
  id: string;
  level: Level;
  observer: string;
  at: string;
  dateLabel: string;
  setting: string;
  source: string;
  status: string;
};

/** One row per observation, including unobserved opportunities. Only actual
 * observations contribute to the coloured segments. */
export function SupportLevelBar({
  history,
  format,
  columns,
  ...frame
}: ChartFrameProps & {
  history: readonly Observation[];
  format: (value: number) => string;
  columns: { observer: string; setting: string; level: string; source: string; status: string };
}) {
  const counts = new Map<string, { level: Level; count: number }>();
  for (const { level } of history) {
    const count = counts.get(level.id)?.count ?? 0;
    counts.set(level.id, { level, count: count + 1 });
  }
  const groups = [...counts.values()];
  const observations = groups.filter(({ level }) => level.observed);
  const table = (
    <table>
      <caption>{frame.title}</caption>
      <thead>
        <tr>
          <th scope="col">{frame.labels.date}</th>
          <th scope="col">{columns.observer}</th>
          <th scope="col">{columns.setting}</th>
          <th scope="col">{columns.level}</th>
          <th scope="col">{columns.source}</th>
          <th scope="col">{columns.status}</th>
        </tr>
      </thead>
      <tbody>
        {history.map((row) => (
          <tr key={row.id}>
            <th scope="row">
              <time dateTime={row.at}>{row.dateLabel}</time>
            </th>
            <td>
              <bdi>{row.observer}</bdi>
            </td>
            <td>{row.setting}</td>
            <td>{row.level.label}</td>
            <td>{row.source}</td>
            <td>{row.status}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <ChartFrame {...frame} table={table}>
      {observations.length > 0 && (
        <div className={styles.bar} aria-hidden="true">
          {observations.map(({ level, count }) => (
            <span key={level.id} data-pattern={level.pattern} style={{ flex: count }} />
          ))}
        </div>
      )}
      {groups.length === 0 ? (
        <p>{frame.labels.empty}</p>
      ) : (
        <ul className={styles.legend}>
          {groups.map(({ level, count }) => (
            <li key={level.id}>
              <span aria-hidden="true" className={styles.swatch} data-pattern={level.pattern} />
              {level.label}
              {level.observed && <strong>{format(count)}</strong>}
            </li>
          ))}
        </ul>
      )}
    </ChartFrame>
  );
}

export type Trial = { levelId: string; observer: string; localTime: string };
type EntryProps = {
  title: string;
  levels: readonly Level[];
  labels: {
    observer: string;
    date: string;
    record: string;
    undo: string;
    failed: string;
    retry: string;
  };
  observer: string;
  localTime: string;
  onRecord: (trial: Trial) => Promise<void>;
  onUndo?: () => Promise<void>;
  announcement: string;
};

/** The host supplies the time zone in the date label and owns the undo window.
 * A failed write retains the observer, date and selected support. */
export function DataEntry({
  title,
  levels,
  labels,
  observer,
  localTime,
  onRecord,
  onUndo,
  announcement,
}: EntryProps) {
  const id = useId();
  const [selection, select] = useState("");
  const [failed, setFailed] = useState<"record" | "undo" | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const record = useRef<HTMLButtonElement>(null);

  async function commit(kind: "record" | "undo", action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setFailed(null);
    try {
      await action();
      select("");
    } catch {
      setFailed(kind);
    } finally {
      lock.current = false;
      setBusy(false);
      record.current?.focus();
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const name = String(values.get("observer") ?? "").trim();
    const time = String(values.get("localTime") ?? "");
    if (!name || !time || !levels.some((level) => level.id === selection)) return;
    void commit("record", () => onRecord({ levelId: selection, observer: name, localTime: time }));
  }

  return (
    <form aria-labelledby={id} onSubmit={submit} className={styles.card} aria-busy={busy}>
      <h3 id={id}>{title}</h3>
      <div className={styles.split}>
        <label>
          {labels.observer}
          <input required pattern=".*\S.*" name="observer" readOnly={busy} defaultValue={observer} />
        </label>
        <label>
          {labels.date}
          <input
            required
            type="datetime-local"
            name="localTime"
            readOnly={busy}
            defaultValue={localTime}
          />
        </label>
      </div>
      <div className={styles.levels} role="radiogroup" aria-labelledby={id}>
        {levels.map((level) => (
          <label key={level.id} className={styles.option}>
            <input
              type="radio"
              name="level"
              required
              disabled={busy}
              value={level.id}
              checked={selection === level.id}
              onChange={() => select(level.id)}
            />
            <span className={styles.swatch} aria-hidden="true" data-pattern={level.pattern} />
            {level.label}
          </label>
        ))}
      </div>
      <div className={styles.actions}>
        <button ref={record} type="submit" aria-disabled={busy} className={styles.primary}>
          {failed === "record" ? labels.retry : labels.record}
        </button>
        {onUndo && (
          <button type="button" disabled={busy} onClick={() => void commit("undo", onUndo)}>
            {failed === "undo" ? labels.retry : labels.undo}
          </button>
        )}
      </div>
      {failed ? (
        <p className={styles.error} role="alert">
          {labels.failed}
        </p>
      ) : (
        <p role="status">{announcement}</p>
      )}
    </form>
  );
}
