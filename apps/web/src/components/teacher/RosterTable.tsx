"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { RosterStudent } from "@/lib/contracts/types";
import { AttentionReason, MasteryChip } from "./MasteryChip";
import styles from "./ClassworkTable.module.css";

export function RosterTable({ rows, source, onOpen }: {
  rows: RosterStudent[];
  source: (id: string) => ReactNode;
  onOpen: (row: RosterStudent) => void;
}) {
  const t = useTranslations("teacher.students");
  const words = useTranslations("teacher.classworkChoice");
  const [search, setSearch] = useState("");
  const [focus, setFocus] = useState("");
  const areas = Array.from(new Set(rows.map(row => row.focus).filter(Boolean)));
  const query = search.trim().toLowerCase();
  const matches = rows.filter(row =>
    (!focus || focus === row.focus) &&
    (!query || [row.initials, row.name].some(value => value.toLowerCase().includes(query)))
  );

  return <>
    <div className={styles.filters}>
      <label>{words("search")}<input type="search" value={search} onChange={e => setSearch(e.target.value)} /></label>
      <label>{words("focus")}
        <select value={focus} onChange={e => setFocus(e.target.value)}>
          <option value="">{words("all")}</option>
          {areas.map(area => <option key={area}>{area}</option>)}
        </select>
      </label>
      <button type="button" onClick={() => { setSearch(""); setFocus(""); }}>{words("reset")}</button>
    </div>
    <div role="region" aria-label={t("title")} tabIndex={0} className={styles.scroller}>
      <table className={styles.table} aria-label={t("title")}>
        <thead><tr>
          <th scope="col">{t("colStudent")}</th><th scope="col">{words("focus")}</th>
          <th scope="col">{t("colIep")}</th><th scope="col">{t("colMastery")}</th>
          <th scope="col">{t("colActive")}</th>
        </tr></thead>
        <tbody>{matches.map(row => <tr key={row.id}>
          <th scope="row">
            <button type="button" onClick={() => onOpen(row)}><bdi>{row.name}</bdi></button>
            <div>{source(row.id)}<AttentionReason attention={row.attention} /></div>
          </th>
          <td>{row.focus}</td><td>{row.hasIep ? t("iepYes") : t("iepNo")}</td>
          <td><MasteryChip mastery={row.mastery} pct={row.masteryPct} /></td>
          <td>{row.lastActive}</td>
        </tr>)}</tbody>
      </table>
    </div>
    {!matches.length && <p role="status" className="p-4">{words("noMatches")}</p>}
  </>;
}
