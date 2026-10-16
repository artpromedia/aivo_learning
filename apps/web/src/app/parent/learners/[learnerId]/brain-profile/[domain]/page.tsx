"use client";

/**
 * Workstream 8 D — Virtual Brain, one domain at a time
 * (/parent/learners/[learnerId]/brain-profile/[domain]).
 *
 * Every value is read from the learning-svc domain read model and labelled
 * by what it is (measured / reported / provisional / not assessed). Not on
 * this page, on purpose: an overall "level", a mental age, a mastery
 * percentage, the decorative brain visual, or anything inferred from another
 * domain. Corrections and review history stay on the existing brain-profile
 * tab (review-request invariant unchanged); this page links to it.
 */
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useResult } from "@/lib/api/useResult";
import { getAdaptiveDomain, listAdaptiveDomains, type AdaptiveDomainDetail } from "@/lib/api/adaptive-learning";
import { Card } from "@/components/primitives/Card";
import { HonestState } from "@/components/brain/state-kit";
import {
  DomainList,
  EstimateCard,
  ExternalEvidenceChip,
  NextChecksList,
  SkillTilesPanel,
  TargetObjectiveCard,
  WhyPanel,
  tutorLabel,
} from "@/components/adaptive/DomainPanels";
import { AdultEntryCheckSummary } from "@/components/learner/entry-check/AdultEntryCheckSummary";
import { ContentSourceChip, EvidenceClassChip } from "@/components/adaptive/chips";

export default function BrainProfileDomainPage() {
  const { learnerId, domain } = useParams<{ learnerId: string; domain: string }>();
  const t = useTranslations("adaptive.domain.page");
  const domains = useResult(() => listAdaptiveDomains(learnerId), [learnerId]);
  const detail = useResult(() => getAdaptiveDomain(learnerId, domain), [learnerId, domain]);

  const list = domains.status === "success" && domains.data ? domains.data.domains : [];

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="space-y-3">
        <div>
          <h2 className="font-heading text-[18px] font-bold text-ink">{t("title")}</h2>
          <p className="text-[12.5px] text-muted">{t("subtitle")}</p>
        </div>
        {domains.status === "loading" ? (
          <div className="h-48 animate-pulse rounded-2xl bg-slate-100" aria-hidden />
        ) : domains.status === "error" ? (
          <HonestState kind="unavailable" onRetry={domains.reload} />
        ) : (
          <DomainList learnerId={learnerId} domains={list} activeSlug={domain} compact />
        )}
        <Link href={`/parent/learners/${encodeURIComponent(learnerId)}/brain-profile`} className="block text-[12.5px] font-bold text-violet-700 hover:underline">
          {t("backToProfile")}
        </Link>
      </aside>

      <main className="space-y-4">
        {detail.status === "loading" ? (
          <div className="h-64 animate-pulse rounded-2xl bg-slate-100" aria-hidden />
        ) : detail.status === "error" || !detail.data ? (
          <HonestState kind="unavailable" onRetry={detail.reload} />
        ) : (
          <DomainDetailView learnerId={learnerId} detail={detail.data} />
        )}
      </main>
    </div>
  );
}

function DomainDetailView({ learnerId, detail }: { learnerId: string; detail: AdaptiveDomainDetail }) {
  const t = useTranslations("adaptive.domain.page");
  const d = detail;
  return (
    <>
      <Card padding="md">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-heading text-[20px] font-bold text-ink">
            {d.subject} · {tutorLabel(d.tutorSlug)}
          </h2>
          <EvidenceClassChip cls={d.summary.evidenceClass} />
          {d.scoringMode !== "graded" ? (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">{t(`scoring.${d.scoringMode}`)}</span>
          ) : null}
        </div>
        {/* R7: active vs proposed revision, separately named (§16 E). */}
        {d.revisions ? (
          <p className="mt-1 flex flex-wrap gap-x-2 text-[12.5px] font-bold text-ink">
            {d.revisions.active ? <span>{t("revisionActive", { n: d.revisions.active.profileVersion })}</span> : null}
            {d.revisions.proposed ? <span className="text-muted">{t("revisionProposed", { n: d.revisions.proposed.profileVersion })}</span> : null}
          </p>
        ) : null}
        <p className="mt-1 text-[12.5px] text-muted">
          {d.profile.revisionId
            ? t("revisionLine", { version: d.profile.profileVersion ?? "?", status: d.profile.reviewStatus ?? "—" })
            : t("noRevision")}
          {" · "}
          <Link href={`/parent/learners/${encodeURIComponent(learnerId)}/brain-profile`} className="font-bold text-violet-700 hover:underline">
            {t("reviewHistory")}
          </Link>
          {" · "}
          <Link href={`/parent/learners/${encodeURIComponent(learnerId)}/brain-profile#corrections`} className="font-bold text-violet-700 hover:underline">
            {t("suggestCorrection")}
          </Link>
        </p>
      </Card>

      {d.target ? (
        <TargetObjectiveCard target={d.target} learnerId={learnerId} />
      ) : (
        <Card padding="md">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("noTargetHeading")}</h3>
          <p className="mt-1 text-[13px] text-ink">
            {d.summary.evidenceClass === "not_assessed" && d.summary.entryCheck.available ? t("notAssessedNotGuessed", { subject: d.subject }) : t("noPlanYet", { subject: d.subject })}
          </p>
        </Card>
      )}

      <SkillTilesPanel independent={d.independent} supported={d.supported} evidenceClass={d.summary.evidenceClass} />

      {/* D01: the check's durable evidence, when a session exists. */}
      {d.summary.entryCheck.sessionId ? (
        <AdultEntryCheckSummary learnerId={learnerId} sessionId={d.summary.entryCheck.sessionId} />
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <EstimateCard estimate={d.estimate} domain={d.subject} />
        <ExternalEvidenceChip evidence={d.externalEvidence} />
        <NextChecksList checks={d.nextChecks} />
      </div>

      <WhyPanel ledger={d.ledger} policyVersion={d.policyVersion} />

      {d.sessions.length ? (
        <Card padding="md">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("recentSessions")}</h3>
          <ul className="mt-2 divide-y divide-subtle">
            {d.sessions.slice(0, 6).map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-2 py-1.5 text-[12.5px]">
                <span className="font-mono text-[11px] text-muted">{s.id.slice(0, 8)}</span>
                <span className="text-ink">{s.completedAt ? new Date(s.completedAt).toLocaleDateString() : "—"}</span>
                <ContentSourceChip source={s.contentSource} fallbackReason={s.fallbackReason} />
                {s.servedRole ? <span className="text-[11px] text-muted">{t("servedAs", { role: s.servedRole })}</span> : null}
                <Link href={`/parent/learners/${encodeURIComponent(learnerId)}/progress?session=${encodeURIComponent(s.id)}`} className="ml-auto text-[11.5px] font-bold text-violet-700 hover:underline">
                  {t("whyThisLesson")}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
