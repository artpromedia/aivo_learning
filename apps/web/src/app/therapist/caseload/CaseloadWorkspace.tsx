"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { displayName, initialsFrom } from "@aivo/identity-display";
import { coerceToSupported } from "@aivo/i18n-contract";
import { WorkspaceTable } from "@/components/adult-workspace/patterns/WorkspaceTable";
import { CarePageHeader } from "@/components/care-workspace/CarePage";
import { ProvisioningBadge } from "@/components/therapist/ProvisioningBadge";
import { TherapistContextSwitcher } from "@/components/therapist/TherapistContextSwitcher";
import type { TherapistAccessibleLearner } from "@/components/therapist/TherapistScope";
import type { RosterStudent } from "@/lib/contracts/types";
import shared from "@/components/adult-workspace/patterns/WorkspaceTable.module.css";
import labels from "../goals/goals.json";
import styles from "./caseload.module.css";

type Props = {
  rows: { scope: TherapistAccessibleLearner; profile?: RosterStudent }[];
  description: string;
  breakdown?: string;
  activeLearnerId: string | null;
  onSelect: (learnerId: string) => void;
};

export function CaseloadWorkspace({ rows, description, breakdown, activeLearnerId, onSelect }: Props) {
  const t = useTranslations();
  const clients = useTranslations("therapist.clients");
  const words = useTranslations("teacher.classworkChoice");
  const locale = useLocale();
  const copy = labels[coerceToSupported(locale)];
  const [search, setSearch] = useState("");
  const [focus, setFocus] = useState("");
  const [order, setOrder] = useState<"none" | "ascending" | "descending">("none");
  const SortIcon = order === "none" ? ArrowUpDown : order === "ascending" ? ArrowUp : ArrowDown;
  const title = t("therapist.caseload.title");
  const unknown = t("states.data.unavailable");
  const areas = new Set(rows.flatMap(({ profile }) => profile?.focus ? [profile.focus] : []));
  const query = search.trim().toLocaleLowerCase(locale);
  // Only the active scope contributes to search options, counts and destinations.
  const matches = rows.filter(({ profile }) =>
    (!focus || profile?.focus === focus) &&
    (!query || [profile?.name, profile?.initials].some(value => value?.toLocaleLowerCase(locale).includes(query))),
  );
  if (order !== "none") {
    const collator = new Intl.Collator(locale, { sensitivity: "base" });
    matches.sort((a, b) => {
      const left = displayName(a.profile?.name);
      const right = displayName(b.profile?.name);
      if (!left || !right) return Number(!left) - Number(!right);
      return order === "ascending" ? collator.compare(left, right) : collator.compare(right, left);
    });
  }

  return (
    <div className={styles.page}>
      <CarePageHeader title={title} description={description} />
      <TherapistContextSwitcher workspaceLabel={copy.context} />
      {breakdown && <p>{breakdown}</p>}
      {rows.length > 0 && (
        <div className={styles.card}>
          <div className={shared.filters}>
            <label>
              {words("search")}
              <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
            </label>
            <label>
              {words("focus")}
              <select value={focus} onChange={event => setFocus(event.target.value)}>
                <option value="">{words("all")}</option>
                {[...areas].map(area => <option key={area}>{area}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => { setSearch(""); setFocus(""); setOrder("none"); }}>
              {words("reset")}
            </button>
          </div>
          <p className={styles.note} role="status">
            {matches.length
              ? t("admin.dashboard.queue.showing", { shown: matches.length, total: rows.length })
              : words("noMatches")}
          </p>
          <WorkspaceTable className={styles.table} caption={title}>
            <thead>
              <tr role="row">
                <th role="columnheader" scope="col" aria-sort={order}>
                  <button
                    type="button"
                    aria-label={t("admin.dataGrid.sortBy", { column: clients("colClient") })}
                    onClick={() => setOrder(order === "ascending" ? "descending" : "ascending")}
                  >
                    {clients("colClient")} <SortIcon size={18} aria-hidden />
                  </button>
                </th>
                <th role="columnheader" scope="col">{words("focus")}</th>
                <th role="columnheader" scope="col">{clients("colProvisioned")}</th>
                <th role="columnheader" scope="col">{clients("colGoals")}</th>
                <th role="columnheader" scope="col">{clients("colNext")}</th>
                <th role="columnheader" scope="col">{t("admin.dataGrid.actionsHeading")}</th>
              </tr>
            </thead>
            <tbody>
              {matches.map(({ scope, profile }) => {
                const name = displayName(profile?.name);
                const label = name ?? t("therapist.caseload.nameUnavailable");
                const selected = activeLearnerId === scope.learnerId;
                const id = encodeURIComponent(scope.learnerId);
                return (
                  <tr role="row" key={scope.learnerId}>
                    <th role="rowheader" scope="row">
                      <button type="button" aria-pressed={selected} onClick={() => onSelect(scope.learnerId)}>
                        {name && <bdi aria-hidden className={styles.initials}>{profile?.initials || initialsFrom(name)}</bdi>}
                        <bdi>{label}</bdi>
                        {selected && <Check size={18} aria-hidden />}
                      </button>
                    </th>
                    <td role="cell" data-label={words("focus")}><bdi>{profile?.focus || unknown}</bdi></td>
                    <td role="cell" data-label={clients("colProvisioned")}>
                      {profile?.provisioning ? <ProvisioningBadge value={profile.provisioning} /> : unknown}
                    </td>
                    <td role="cell" data-label={clients("colGoals")}>
                      {profile?.goalsCount == null ? unknown : clients("goals", { count: profile.goalsCount })}
                    </td>
                    <td role="cell" data-label={clients("colNext")}><bdi>{profile?.nextSession || unknown}</bdi></td>
                    <td role="cell" data-label={t("admin.dataGrid.actionsHeading")}>
                      <div className={styles.actions}>
                        {scope.status?.toLowerCase() === "accepted" && (
                          <Link href={"/therapist/clients/" + id + "/adaptive-care"} prefetch={false}
                            aria-label={copy.record + " · " + label}>{copy.record}</Link>
                        )}
                        <Link href={"/learners/" + id + "/iep"} prefetch={false}
                          aria-label={t("therapist.reports.reportType.iep") + " · " + label}>
                          {t("therapist.reports.reportType.iep")}
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </WorkspaceTable>
          {/* The roster has no snapshot time. A session date is not a timestamp for the read. */}
          <footer className={styles.note}>
            {clients("title")} · {t("home.freshness.unknown")}
          </footer>
        </div>
      )}
    </div>
  );
}
