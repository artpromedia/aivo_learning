"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Card } from "@/components/primitives/Card";
import { profileGradeText } from "@/components/parent/learning-profile/grade-label";
import { getLatestSessionAdaptiveSummary, getSessionAdaptiveSummary, type SessionAdaptiveSummary } from "@/lib/api/adaptive-learning";
import { useResult } from "@/lib/api/useResult";
import { LessonRoleChip, TargetStatusChip } from "./chips";
import { StateChip } from "./StateChip";

export function LessonEvidenceExplainer({ summary }: { summary: SessionAdaptiveSummary }) {
  const t = useTranslations("adultEvidence");
  const adult = useTranslations("learnerOutcome.adult");
  const meta = useTranslations("mobile.components.learnerMeta");
  const format = useFormatter();
  const headingId = React.useId();
  const contract = summary.contract;
  const targetGrade = profileGradeText(meta, contract?.targetGrade, "");
  const pending = t("pending");
  const text = (value: string | null | undefined) => value?.trim() ? value : pending;
  const number = (value: number | null | undefined) => typeof value === "number" && Number.isFinite(value) ? format.number(value) : pending;
  const completed = summary.completedAt ? new Date(summary.completedAt) : null;
  const bridge = summary.bridge;
  const bridgeWork = bridge || contract?.targetStatus === "bridge_only" || summary.conformance?.servedRole === "bridge";
  const hasBarrier = summary.supported?.some((row) => row.reason === "access_barrier");
  const skill = (row: { standardCode?: string | null; skillId: string }) => t("skillReference", { reference: text(row.standardCode ?? row.skillId) });
  const evidenceRow = (row: { attempted: number; correct: number }) => t("result", { correct: number(row.correct), attempted: number(row.attempted) });

  return (
    <Card as="section" aria-labelledby={headingId} className="space-y-5 text-sm text-ink" data-testid="lesson-evidence-explainer">
      <h2 id={headingId} className="font-heading text-xl font-bold">{t("title")}</h2>
      <p>{t("completedAt", { date: completed && Number.isFinite(completed.getTime()) ? format.dateTime(completed, { dateStyle: "medium", timeStyle: "short" }) : pending })}</p>
      <section aria-label={t("why")} className="space-y-2">
        <h3 className="font-heading text-lg font-semibold">{t("why")}</h3>
        {!contract ? <p>{t("noContract")}</p> : (
          <>
            <p>{t("officialTarget", { objective: text(contract.objectiveText) })}</p>
            <p>{t("enrolledGrade", { grade: text(contract.targetGrade) })}</p>
            <p>{t("standards", { codes: contract.standardCodes?.length ? contract.standardCodes.join(", ") : pending })}</p>
            <div className="flex flex-wrap items-center gap-2">
              <span>{t("targetStatus")}</span>
              {contract.targetStatus ? <TargetStatusChip status={contract.targetStatus} /> : <span>{pending}</span>}
            </div>
            <p>{t("workingBand", { band: text(contract.objectiveGradeBand) })}</p>
            <h4 className="font-semibold">{t("prerequisites")}</h4>
            {contract.bridgeSkills?.length ? <ul className="list-disc space-y-1 ps-5">{contract.bridgeSkills.map((row) => <li key={row.id}>{text(row.title)}</li>)}</ul> : <p>{contract.bridgeSkills ? t("noPrerequisites") : pending}</p>}
          </>
        )}
        <p>{t("bridgeKind", { kind: bridge?.kind ? t(`bridgeKinds.${bridge.kind}`) : pending })}</p>
        <p>{t("plannedSessions", { low: number(bridge?.plannedSessions?.low), high: number(bridge?.plannedSessions?.high) })}</p>
        {bridgeWork && (
          <div className="rounded-input border border-default bg-surface p-3" data-testid="adult-bridge-credit">
            <p>{targetGrade ? t("bridgeNoCredit", { targetGrade }) : t("bridgeNoCreditUnknown")}</p>
            <p className="mt-1">{t("reentry")}</p>
          </div>
        )}
      </section>

      <section aria-label={t("counted")} className="space-y-3">
        <h3 className="font-heading text-lg font-semibold">{t("counted")}</h3>
        <div>
          <h4 className="font-semibold">{t("independent")}</h4>
          {summary.independent?.length ? <ul className="list-disc space-y-2 ps-5">{summary.independent.map((row) => (
            <li key={row.skillId}>{skill(row)} — {evidenceRow(row)} {row.isBridge && <span>{t("prerequisiteEvidence")}</span>}</li>
          ))}</ul> : <p>{summary.independent ? t("noIndependent") : pending}</p>}
        </div>
        <div>
          <h4 className="font-semibold">{t("supported")}</h4>
          <p className="text-muted">{t("supportedSeparate")}</p>
          {summary.supported?.length ? <ul className="list-disc space-y-2 ps-5">{summary.supported.map((row) => (
            <li key={row.skillId}>
              {skill(row)} — {row.reason === "access_barrier" ? t("notCounted") : evidenceRow(row)}
              <p>{row.reason ? t(`reasons.${row.reason}`) : pending}</p>
              <p>{t("hints", { count: number(row.hintsUsed) })}</p>
              {row.isBridge && <p>{t("prerequisiteEvidence")}</p>}
            </li>
          ))}</ul> : <p>{summary.supported ? t("noSupported") : pending}</p>}
        </div>
        <div>
          <h4 className="font-semibold">{t("uncertain")}</h4>
          {summary.uncertain?.length ? <ul className="list-disc space-y-2 ps-5">{summary.uncertain.map((row) => (
            <li key={row.skillId}>{skill(row)} — {t("observations", { observed: number(row.observations), required: number(row.required) })}<p>{text(row.reason)}</p></li>
          ))}</ul> : <p>{summary.uncertain ? t("noUncertain") : pending}</p>}
        </div>
        <div>
          <h4 className="font-semibold">{t("accommodations")}</h4>
          <p>{t("didNotLower")}</p>
          {contract?.requiredAccommodations?.length ? <ul className="list-disc ps-5">{contract.requiredAccommodations.map((item) => <li key={item}>{item}</li>)}</ul> : <p>{contract?.requiredAccommodations ? t("noAccommodations") : pending}</p>}
        </div>
        {hasBarrier && <aside aria-label={t("accessBarrier")} className="rounded-input border border-default bg-surface p-3" data-testid="adult-access-barrier">
          <h4 className="font-semibold">{t("accessBarrier")}</h4>
          <p>{adult("required_accommodation_unavailable")}</p>
          <p>{t("educatorResponsible")}</p>
          <p>{t("notCounted")}</p>
        </aside>}
      </section>

      <section aria-label={t("scoring")} className="space-y-2">
        <h3 className="font-heading text-lg font-semibold">{t("scoring")}</h3>
        <p>{t("policy", { version: text(summary.policyVersion) })}</p>
        <div className="flex flex-wrap items-center gap-2"><span>{t("servedRole")}</span>{summary.conformance?.servedRole ? <LessonRoleChip role={summary.conformance.servedRole} /> : <span>{pending}</span>}</div>
        <StateChip tone={summary.conformance?.fullyVerified === true ? "positive" : "checking"}>{t(summary.conformance?.fullyVerified === true ? "verified" : "unverified")}</StateChip>
      </section>

      <section aria-label={t("next")} className="space-y-2">
        <h3 className="font-heading text-lg font-semibold">{t("next")}</h3>
        {summary.nextChanges?.length ? <ul className="list-disc space-y-2 ps-5">{summary.nextChanges.map((change, index) => <li key={index}><span className="font-semibold">{change.kind ? t(`changes.${change.kind}`) : pending}</span>: {text(change.what)}<p>{text(change.why)}</p></li>)}</ul> : <p>{summary.nextChanges ? t("noChanges") : pending}</p>}
        {(["transferChecks", "retentionChecks"] as const).map((key) => {
          const checks = summary.lastingVsDone?.[key];
          return <div key={key}><h4 className="font-semibold">{t(key)}</h4><p>{checks?.tracked === false ? t("notTracked") : pending}</p><p>{text(checks?.note)}</p></div>;
        })}
      </section>
    </Card>
  );
}

export function SessionEvidenceExplainer({ learnerId, sessionId }: { learnerId: string; sessionId?: string }) {
  const t = useTranslations("adultEvidence");
  const result = useResult(
    () => sessionId ? getSessionAdaptiveSummary(learnerId, sessionId) : getLatestSessionAdaptiveSummary(learnerId),
    [learnerId, sessionId],
    { identity: `${learnerId}:${sessionId ?? "latest"}`, enabled: Boolean(learnerId) },
  );
  if (result.status === "loading") return <p role="status">{t("loading")}</p>;
  if (result.status !== "success" || !result.data || (sessionId && result.data.sessionId !== sessionId)) return <p role="status">{t("unavailable")}</p>;
  return <LessonEvidenceExplainer summary={result.data} />;
}
