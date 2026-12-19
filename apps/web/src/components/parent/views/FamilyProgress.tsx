"use client";

import Link from "next/link";
import { initialsFrom } from "@aivo/identity-display";
import { LearnerIdentity } from "@/components/adult-workspace/patterns/WorkspaceParts";
import { BookOpen } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { getLearner, getMasteryMap } from "@/lib/api";
import { getProgressToGradeLevel, type SubjectProgress } from "@/lib/api/adaptive-learning";
import { useResult } from "@/lib/api/useResult";
import type { MasteryMap } from "@/lib/contracts/types";
import { subjectDisplayName, subjectNameKey } from "@/lib/subjects/canonical";
import { LatestSessionEvidence } from "@/components/adaptive/LatestSessionEvidence";
import { AdultStampComposer } from "@/components/learner/stage/AdultStampComposer";
import { KParentProgressMount } from "@/components/parent/KParentProgressMount";
import { LevelVsGradeDetails } from "@/components/parent/LevelVsGradeStrip";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import patterns from "@/components/adult-workspace/patterns/patterns.module.css";
import s from "./FamilyProgress.module.css";

type ResultRow = MasteryMap["bySubject"][number];
type Subject = { key: string; result?: ResultRow; evidence?: SubjectProgress };

function validResult(row: ResultRow) {
  return !!subjectNameKey(row.subject) && Number.isFinite(row.pct) && row.pct >= 0 && row.pct <= 100;
}

// Never merge combined ELA with reading or writing, or derive assistance from a score.
function subjects(results: ResultRow[], observations: SubjectProgress[]) {
  const rows = new Map<string, Subject>();
  for (const result of results) {
    if (!validResult(result)) continue;
    const key = subjectNameKey(result.subject);
    if (key) rows.set(key, { key: result.subject, result });
  }
  for (const evidence of observations) {
    const key = subjectNameKey(evidence.subjectKey);
    if (!key || (!evidence.distinctSkills && !evidence.lastEvidenceAt)) continue;
    const row = rows.get(key) ?? { key: evidence.subjectKey };
    rows.set(key, { ...row, evidence });
  }
  return [...rows.values()];
}

function counts(row: SubjectProgress) {
  const alone = row.counts?.masteredIndependent;
  const supported = row.counts?.masteredWithSupport;
  if (![alone, supported, row.distinctSkills, row.counts?.notAssessed].every(n => Number.isSafeInteger(n) && n >= 0)
    || alone + supported + row.counts.notAssessed > row.distinctSkills) return null;
  return { alone, supported };
}

function AsOf({ at }: { at?: string | null }) {
  const t = useTranslations("parent");
  const format = useFormatter();
  if (!at || !Number.isFinite(Date.parse(at))) return t("progress.bySubject.dateUnavailable");
  const time = format.dateTime(new Date(at), {
    day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
  });
  return <time dateTime={at}>{t("readiness.asOf", { time })}</time>;
}

function SubjectCard({ row, asOf, hasEvidence, inProfile }: {
  row: Subject; asOf?: string; hasEvidence: boolean; inProfile: boolean;
}) {
  const Heading = inProfile ? "h3" : "h2";
  const labels = useTranslations("subjectNames");
  const t = useTranslations("parent");
  const mastery = useTranslations("levels");
  const format = useFormatter();
  const { result, evidence } = row;
  const figures = evidence && evidence.distinctSkills > evidence.counts?.notAssessed && counts(evidence);
  const name = subjectDisplayName(row.key, labels);
  const values = figures && [
    { pattern: "solid", label: t("home.story.onOwn"), value: figures.alone },
    { pattern: "stripe", label: t("home.story.withSupport"), value: figures.supported },
  ];
  return (
    <section className={patterns.card} data-subject={row.key}>
      <Heading><BookOpen aria-hidden size={22} />{name}</Heading>
      {result && (
        <div>
          <p className={s.score}>{mastery("skillMastery")} <bdi>{format.number(result.pct / 100, { style: "percent", maximumFractionDigits: 1 })}</bdi></p>
          <p className={s.meta}><AsOf at={asOf} /></p>
        </div>
      )}
      {figures && values ? (
        <div>
          {figures.alone + figures.supported > 0 && (
            <div className={patterns.bar} aria-hidden="true">
              {values.map(({pattern, value}) => value > 0 && (
                <span key={pattern} data-pattern={pattern} style={{ flex: value }} />
              ))}
            </div>
          )}
          <table>
            <caption>{t("home.metrics.skillsMastered")}</caption>
            <tbody>
              {values.map(({pattern, label, value}) => (
                <tr key={pattern}>
                  <th scope="row"><span><span aria-hidden className={patterns.swatch} data-pattern={pattern} />{label}</span></th>
                  <td><bdi>{format.number(value)}</bdi></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={s.meta}>{t("progress.bySubject.source")} · <AsOf at={evidence?.lastEvidenceAt} /></p>
        </div>
      ) : hasEvidence && (!evidence || evidence.distinctSkills === evidence.counts?.notAssessed) && <p>{t("progress.bySubject.notMeasured")}</p>}
    </section>
  );
}

/** Preserve the existing profile detail read, including its learner scope. */
export function FamilyProfileProgress({ learnerId }: { learnerId: string }) {
  const t = useTranslations("common");
  const learner = useResult(() => getLearner(learnerId), [learnerId]);
  const record = learner.status === "success" && learner.data?.id === learnerId ? learner.data : null;
  return (
    <>
      {!record && learner.status !== "loading" && (
        <ErrorState code={learner.error?.code} onRetry={learner.reload} />
      )}
      <FamilyProgress learnerId={learnerId} name={record?.firstName || t("aLearner")} inProfile />
    </>
  );
}

export function FamilyProgress({ learnerId, name, inProfile = false }: {
  learnerId: string; name: string; inProfile?: boolean;
}) {
  const t = useTranslations("parent.progress");
  const empty = useTranslations("parent.learnerProfile.progress");
  const common = useTranslations("common");
  const map = useResult(() => getMasteryMap(learnerId), [learnerId]);
  const levels = useResult(() => getProgressToGradeLevel(learnerId), [learnerId]);
  const results = map.status === "success" && map.data?.learnerId === learnerId && Array.isArray(map.data.bySubject) ? map.data : null;
  const support = levels.status === "success" && levels.data?.learnerId === learnerId && levels.data.subjects ? levels.data : null;
  const observations = Object.values(support?.subjects ?? {});
  const rows = subjects(results?.bySubject ?? [], observations);
  const incompleteResults = !results || results.bySubject.some(result => !validResult(result));
  const incompleteSupport = !support || observations.some(row => !subjectNameKey(row.subjectKey) || !counts(row));
  const profile = `/parent/learners/${encodeURIComponent(learnerId)}`;
  const loading = levels.status === "loading" || map.status === "loading";
  return (
    <div className={s.page}>
      {inProfile ? (
        <h2 className={s.title}>{t("bySubject.heading")}</h2>
      ) : (
        <header>
          <h1>{t("bySubject.heading")}</h1>
          <div className={s.scope}>
            <LearnerIdentity name={name} portrait={{initials: initialsFrom(name)}} />
            <Link href={profile}>{t("openProfile")}</Link>
          </div>
        </header>
      )}
      {loading && <Loading label={common("states.loading")} />}
      {incompleteResults && map.status !== "loading" && (
        <ErrorState title={t("bySubject.resultsUnavailable")} code={map.error?.code}
          onRetry={map.reload} retryTestId="retry-results" />
      )}
      {incompleteSupport && levels.status !== "loading" && (
        <ErrorState title={t("bySubject.supportUnavailable")} code={levels.error?.code}
          onRetry={levels.reload} retryTestId="retry-support" />
      )}
      {!incompleteResults && !incompleteSupport && rows.length === 0 && <EmptyState title={empty("empty")} variant="compact" />}
      {rows.length > 0 && (
        <>
          {rows.some(row => row.evidence) && <p>{t("bySubject.latest")}</p>}
          <div className={s.grid}>
            {rows.map(row => <SubjectCard key={row.key} row={row} inProfile={inProfile} asOf={results?.sourceAsOf} hasEvidence={!!support} />)}
          </div>
          {!incompleteSupport && rows.some(row => row.evidence) && <LevelVsGradeDetails learnerId={learnerId} name={name} levels={levels}
            subjectLabel={t("bySubject.subject")} recommendationsHref={`${profile}#recommendations`} />}
        </>
      )}
      {results && <>
        <KParentProgressMount learnerId={learnerId} learnerName={name} />
        <AdultStampComposer learnerId={learnerId} />
        {!!results.bySubject.length && <LatestSessionEvidence learnerId={learnerId} />}
      </>}
    </div>
  );
}
