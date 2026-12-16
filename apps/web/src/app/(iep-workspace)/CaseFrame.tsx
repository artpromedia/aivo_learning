"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { LearnerIdentity } from "@/components/adult-workspace/patterns/WorkspaceParts";
import { initialsOf } from "@/components/staff-iep/case/fmt";
import { useLearnerNames } from "@/lib/api/useLearnerNames";
import type { CanonicalLearnerOverview } from "@/lib/api/iepCanonical";
import type { IepPresentation } from "./presentation";
import styles from "./case.module.css";

const sections = ["overview", "goals", "supports", "services", "meetings", "notices", "versions"] as const;
type Section = (typeof sections)[number];

export function CaseIdentity({ learnerId, presentation }: { learnerId: string; presentation: IepPresentation }) {
  const nameFor = useLearnerNames([learnerId]);
  const name = nameFor(learnerId);
  const initials = initialsOf(name) ?? "";
  return <div className={styles.identity}>
    <LearnerIdentity name={name || presentation.words.name} portrait={{ initials }} />
  </div>;
}

export function CaseFrame({ learnerId, presentation, overview, banner, supports, goals, services, meetings, notices, proposals }: {
  learnerId: string;
  presentation: IepPresentation;
  overview: CanonicalLearnerOverview;
  banner: ReactNode;
  supports: ReactNode;
  goals: ReactNode;
  services: ReactNode;
  meetings: ReactNode;
  notices: ReactNode;
  proposals: ReactNode;
}) {
  const { words: t, locale } = presentation;
  const current = sections.find(key => key === presentation.tab) ?? "overview";
  const base = `/learners/${encodeURIComponent(learnerId)}/iep`;
  const annual = overview.plan.annualReviewDue;
  const versions = <section className={styles.panel}>
    <h2>{t.versions}</h2>
    {overview.versions.length === 0 && <p>{t.empty}</p>}
    {overview.versions.map(v => <div className={styles.row} key={v.id}>
      <strong><bdi>{new Intl.NumberFormat(locale).format(v.versionNumber)}</bdi> · <bdi>{v.state}</bdi></strong>
      {v.effectiveStart && <time dir="ltr" dateTime={v.effectiveStart}>{v.effectiveStart}</time>}
      {v.effectiveEnd && <time dir="ltr" dateTime={v.effectiveEnd}>{v.effectiveEnd}</time>}
    </div>)}
  </section>;
  const record: Record<Section, ReactNode> = {
    overview: goals, goals, supports: supports || <p role="status">{t.empty}</p>,
    services, meetings, notices, versions,
  };
  return (
    <article data-iep-view="case" className={styles.workspace}>
      <header className={styles.panel}>
        <div className={styles.row}>
          <h1>{t.title}</h1>
          <CaseIdentity learnerId={learnerId} presentation={presentation} />
        </div>
        {banner}
        <nav aria-label={t.identity} className={styles.sections}>
          {sections.map(key => (
            <Link key={key} href={`${base}?tab=${key}`} scroll={false} aria-current={key === current ? "page" : undefined}>
              {t[key]}
            </Link>
          ))}
        </nav>
      </header>
      <div className={styles.columns}>
        <div className={styles.stack}>
          {current === "overview" && annual && <section className={styles.panel}>
            <h2>{t.annual}</h2>
            <time dir="ltr" dateTime={annual}>{annual}</time>
            <Link href={`${base}?tab=meetings`}>{t.meetings}</Link>
          </section>}
          {record[current]}
        </div>
        <aside className={styles.stack} aria-label={t.tasks}>
          <div className={styles.panel}>
            <h2>{t.tasks}</h2>
            <Link className={styles.primary} href={`${base}/evidence`}>{t.evidence}</Link>
            <Link href={`${base}/agent`}>{t.agent}</Link>
          </div>
          {proposals}
        </aside>
      </div>
    </article>
  );
}
