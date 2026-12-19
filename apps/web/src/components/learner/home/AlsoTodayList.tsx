"use client";

/**
 * "Also today": the secondary work waiting beside the mission (board 1a).
 *
 * The section is built from REAL rows only and hides itself completely when
 * there are none. It is never padded to fill the column, never shows a
 * placeholder row, and never invents a deadline: a row carries a due chip
 * only when the server gave that row a real dueAt, and rows without one
 * simply have no chip. An empty "Also today" heading with nothing under it
 * would be a promise the data does not keep, so the whole section goes.
 *
 * Row derivation lives in `buildAlsoTodayRows` so the "no real data, no row"
 * rule is unit-testable without a DOM.
 */

import * as React from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import type { LearnerClassworkEntry } from "@/lib/api/classroom-sync";
import type { HomeworkAssignment } from "@/lib/contracts/types";
import { isOpenHomework, type LearnerHomePresentation } from "@/components/home/contract";
import { dueCopyKey, dueDescriptor } from "./due";
import { subjectDisplayName } from "@/lib/subjects/canonical";

export interface AlsoTodayRow {
  id: string;
  /** Row title. Always real content from the server, never a chrome string. */
  title: string;
  /** Where this row came from, so the copy can name it without guessing. */
  source: "classwork" | "homework";
  /** Provider or course name when the server has one, else null. */
  context: string | null;
  /** Real server deadline, or null. Null renders no chip at all. */
  dueAt: string | null;
  href: string;
}

export interface BuildAlsoTodayInput {
  classwork?: readonly LearnerClassworkEntry[];
  homework?: readonly HomeworkAssignment[];
  /** Rows already shown as the mission, so the home never says the same thing twice. */
  excludeIds?: readonly string[];
  /** Hard cap. The home is one screen, not a backlog. */
  limit?: number;
}

/**
 * Rows are ordered by what is actually known: dated work first, soonest
 * deadline leading, then undated open work in the order the server returned
 * it. Nothing is invented to break a tie.
 */
export function buildAlsoTodayRows(input: BuildAlsoTodayInput): AlsoTodayRow[] {
  const exclude = new Set(input.excludeIds ?? []);
  const rows: AlsoTodayRow[] = [];

  for (const entry of input.classwork ?? []) {
    const itemId = entry.item?.id ?? entry.id;
    if (!itemId || exclude.has(itemId)) continue;
    const title = entry.item?.title;
    // No title is no row: a link labelled with an id is not a learner surface.
    if (typeof title !== "string" || title.trim() === "") continue;
    rows.push({
      id: itemId,
      title,
      source: "classwork",
      context: entry.course?.name ?? null,
      dueAt: entry.dueAt ?? entry.item?.dueAt ?? null,
      href: `/learner/classwork/${encodeURIComponent(itemId)}`,
    });
  }

  for (const assignment of input.homework ?? []) {
    if (exclude.has(assignment.id)) continue;
    if (!isOpenHomework(assignment.status)) continue;
    rows.push({
      id: assignment.id,
      title: assignment.subject,
      source: "homework",
      context: null,
      // The homework wire carries no deadline, so this row never shows one.
      dueAt: null,
      href: `/learner/homework/${encodeURIComponent(assignment.id)}`,
    });
  }

  const dated = rows.filter((r) => r.dueAt !== null);
  const undated = rows.filter((r) => r.dueAt === null);
  dated.sort((a, b) => Date.parse(a.dueAt as string) - Date.parse(b.dueAt as string));

  return [...dated, ...undated].slice(0, input.limit ?? 3);
}

export interface AlsoTodayListProps {
  rows: readonly AlsoTodayRow[];
  presentation: LearnerHomePresentation;
  /** Minimum interactive target from the resolved density. */
  hitTarget: number;
}

export function AlsoTodayList({ rows, presentation: p, hitTarget }: AlsoTodayListProps) {
  const t = useTranslations("learner.home");
  // Homework chips (reading, writing, art, social_studies, other…) are not tutor
  // subjects: name them through the one subject vocabulary, never `tutors.subjects.*`.
  const tsn = useTranslations("subjectNames");
  const format = useFormatter();
  const headingId = React.useId();

  // Empty means gone. Never a heading over nothing.
  if (rows.length === 0) return null;

  return (
    <section
      aria-labelledby={headingId}
      data-testid="also-today"
      className="bg-white"
      style={{
        borderRadius: p.vars.radius,
        border: "1px solid var(--learner-warm-card-border)",
        padding: 16,
      }}
    >
      <h3
        id={headingId}
        className="mb-2.5 font-heading font-semibold"
        style={{ fontSize: p.vars.h3, color: "var(--learner-warm-ink)" }}
      >
        {t("alsoToday.title")}
      </h3>
      <ul className="flex flex-col gap-2.5">
        {rows.map((row) => {
          const due = dueDescriptor(row.dueAt);
          // Classwork rows carry a real title. Homework rows carry a subject
          // key, so the chrome names them without inventing a title.
          const label =
            row.source === "homework"
              ? t("alsoToday.homeworkTitle", { subject: subjectDisplayName(row.title, tsn) })
              : row.title;
          return (
            <li
              key={`${row.source}-${row.id}`}
              className="flex flex-wrap items-center gap-3 rounded-lg px-3 py-2.5"
              style={{ border: "1px solid var(--learner-warm-card-border)" }}
            >
              <span className="min-w-0 flex-1">
                <span
                  className="block text-sm font-extrabold"
                  style={{ color: "var(--learner-warm-ink)" }}
                >
                  {label}
                </span>
                {row.context && (
                  <span
                    className="block text-xs font-semibold"
                    style={{ color: "var(--learner-warm-ink-soft)" }}
                  >
                    {row.context}
                  </span>
                )}
              </span>
              {due && (
                <span
                  data-testid="also-today-due"
                  className="inline-flex items-center rounded-pill px-3 py-1 text-xs font-extrabold"
                  style={{
                    background: "var(--state-degraded-bg, #FFFBEB)",
                    color: "var(--state-degraded-fg, #92400E)",
                    border: "1px solid var(--state-degraded-fg, #92400E)",
                    minHeight: 30,
                  }}
                >
                  {t(`alsoToday.${dueCopyKey(due.tone)}` as never, {
                    date: format.dateTime(due.at, { month: "short", day: "numeric" }),
                  })}
                </span>
              )}
              <Link
                href={row.href}
                className="inline-flex items-center rounded-pill px-5 text-sm font-extrabold"
                style={{
                  minHeight: Math.max(44, hitTarget),
                  border: "1.5px solid var(--learner-warm-control-border)",
                  color: "#5B4B8A",
                }}
              >
                {t("alsoToday.open")}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
