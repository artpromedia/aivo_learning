import type { ReactNode } from "react";
import s from "./records.module.css";

export function EvidenceTable({ caption, columns, rows }: {
  caption: string; columns: string[]; rows: ReactNode[][];
}) {
  return <table className={s.table}>
    <caption>{caption}</caption>
    <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
    <tbody>{rows.map((row, i) => <tr key={i}>{row.map((value, j) =>
      <td key={columns[j]} data-field={columns[j]}><bdi>{value}</bdi></td>)}</tr>)}</tbody>
  </table>;
}

/** Text and status remain in the document. Shape, fill and pattern encode the same evidence. */
export function EvidencePath({ steps }: {
  steps: { title: string; label: string; mark: "blocked" | "observed" | "attested" | "not_started" | "locked" }[];
}) {
  return <ol className={s.steps}>
    {steps.map(({ title, label, mark }, i) => <li key={title}>
      <svg viewBox="0 0 128 72" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path strokeDasharray="2 4" d={(i ? "M0 36H41 " : "") + (i < steps.length - 1 ? "M87 36H128" : "")} />
        <circle cx="64" cy="36" r="23" opacity=".4" strokeDasharray="1 3" />
        <path d="M64 7v6m0 46v6m-30-29h7m46 0h7" />
        {mark === "blocked" ? <>
          <path d="M64 15L85 36 64 57 43 36Z" fill="currentColor" />
          <path d="M64 25v14m0 4v3" stroke="var(--cp-canvas)" strokeWidth="3" />
        </> : mark === "locked" ? <>
          <rect x="49" y="31" width="30" height="19" rx="3" fill="currentColor" />
          <path d="M55 31v-4a9 9 0 0 1 18 0v4" strokeWidth="3" />
          <path d="M64 37v7" stroke="var(--cp-canvas)" strokeWidth="3" />
        </> : <>
          <circle cx="64" cy="36" r="17" fill={mark === "observed" ? "currentColor" : "none"} />
          {mark === "not_started" ? <path d="M57 36h14"/> :
            <path d="M55 36l6 6 12-13" stroke={mark === "observed" ? "var(--cp-canvas)" : "currentColor"} strokeWidth="3" />}
        </>}
      </svg>
      <span><strong>{title}</strong><small>{label}</small></span>
    </li>)}
  </ol>;
}
