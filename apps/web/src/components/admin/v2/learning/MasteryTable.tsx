"use client";

import { useId, useRef, useState } from "react";
import type { LearningCopy } from "./labels";
import type { MasteryRow, Cell } from "./mastery";
import styles from "./learning.module.css";

type Props = {
  rows: MasteryRow[];
  copy: LearningCopy;
  locale: string;
  district: boolean;
};
type Column = keyof MasteryRow;
const columns = ["label", "independent", "supported"] as const;
const pageSize = 12;

export function MasteryTable({ rows, copy, locale, district }: Props) {
  const dialogId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<{ column: Column; ascending: boolean }>({
    column: "label",
    ascending: true,
  });
  const [page, setPage] = useState(0);
  const format = new Intl.NumberFormat(locale);
  const label = (row: MasteryRow) =>
    row.label ?? (district ? copy.district : copy.school);
  const collator = new Intl.Collator(locale, { numeric: true });
  const filtered = rows.filter((row) =>
    label(row)
      .toLocaleLowerCase(locale)
      .includes(query.trim().toLocaleLowerCase(locale)),
  );
  filtered.sort((a, b) => {
    if (a.label === null) return -1;
    if (b.label === null) return 1;
    const x = a[order.column],
      y = b[order.column];
    const direction = order.ascending ? 1 : -1;
    if (order.column !== "label") {
      if (typeof x === "number" && typeof y === "number")
        return direction * (x - y);
      if (typeof x === "number") return -1;
      if (typeof y === "number") return 1;
    }
    return direction * collator.compare(label(a), label(b));
  });
  const current = Math.min(
    page,
    Math.max(0, Math.ceil(filtered.length / pageSize) - 1),
  );
  const start = current * pageSize;
  const visible = filtered.slice(start, start + pageSize);
  // Visual scale only. No percentages or synthetic learner counts.
  const max = rows.reduce(
    (scale, row) =>
      row.label === null && district
        ? scale
        : Math.max(
            scale,
            typeof row.independent === "number" ? row.independent : scale,
            typeof row.supported === "number" ? row.supported : scale,
          ),
    1,
  );
  function value(row: MasteryRow, key: "independent" | "supported") {
    const cell = row[key];
    const schoolRow = !district || row.label !== null;
    if (typeof cell !== "number") return <span>{copy[cell]}</span>;
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        aria-controls={dialogId}
        aria-label={`${format.format(cell)} · ${label(row)} · ${copy[key]} · ${copy.source}`}
        onClick={() => dialog.current?.showModal()}
      >
        {schoolRow && (
          <meter aria-hidden="true" min={0} max={max} value={cell} />
        )}
        <b>{format.format(cell)}</b>
      </button>
    );
  }
  return (
    <>
      {district && rows.length > 1 && (
        <input
          type="search"
          value={query}
          placeholder={copy.search}
          aria-label={copy.search}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(0);
          }}
        />
      )}
      <div
        tabIndex={0}
        className={styles.scroll}
        role="region"
        aria-label={copy.title}
      >
        <table>
          <caption>{copy.title}</caption>
          <thead>
            <tr>
              {columns.map((column) => {
                const active = order.column === column;
                const name = column === "label" ? copy.school : copy[column];
                return (
                  <th
                    key={column}
                    scope="col"
                    aria-sort={
                      active
                        ? order.ascending
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                  >
                    {rows.length < 2 ? (
                      name
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setOrder({
                            column,
                            ascending: !active || !order.ascending,
                          });
                          setPage(0);
                        }}
                      >
                        {name}{" "}
                        <span aria-hidden="true">
                          {active ? (order.ascending ? "↑" : "↓") : "↕"}
                        </span>
                      </button>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visible.map((row, i) => (
              <tr key={i}>
                <th scope="row">
                  <bdi>{label(row)}</bdi>
                </th>
                <td>{value(row, "independent")}</td>
                <td>{value(row, "supported")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className={styles.meta}>
        <span role="status">
          {!visible.length
            ? copy.noMatch
            : filtered.length > pageSize
              ? `${format.format(start + 1)}–${format.format(start + visible.length)} / ${format.format(filtered.length)}`
              : null}
        </span>
        {filtered.length > pageSize && (
          <>
            <button
              type="button"
              disabled={!current}
              onClick={() => setPage(current - 1)}
            >
              {copy.previous}
            </button>
            <button
              type="button"
              disabled={start + pageSize >= filtered.length}
              onClick={() => setPage(current + 1)}
            >
              {copy.next}
            </button>
          </>
        )}
      </div>
      <dialog id={dialogId} ref={dialog} aria-label={copy.source}>
        <h3>{copy.source}</h3>
        <p>{copy.explain}</p>
        <p>{copy.limits}</p>
        <form method="dialog">
          <button type="submit">{copy.hide}</button>
        </form>
      </dialog>
    </>
  );
}
