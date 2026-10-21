"use client";

/**
 * Workstream 8 D — Virtual Brain per-domain panels. Every panel reads the
 * learning-svc domain read model verbatim (lib/api/adaptive-learning.ts):
 *
 *   DomainList          domains with evidence class + freshness; no overall level
 *   TargetObjectiveCard the instruction contract's target, pinned source, bridges
 *   SkillTilesPanel     demonstrated independently vs supported performance
 *   EstimateCard        a sentence + confidence tier + evidence-volume meter
 *   NextChecksList      retention / transfer / entry check, honestly "not scheduled"
 *   WhyPanel            the observation ledger ("Why does AIVO think this?")
 */
import * as React from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import type {
  AdaptiveDomainDetail,
  AdaptiveDomainSummary,
  AdaptiveSkillTile,
} from "@/lib/api/adaptive-learning";
import { EvidenceFreshnessBadge, SixStateChip } from "@/components/brain/state-kit";
import { Card } from "@/components/primitives/Card";
import {
  ConfidenceTierChip,
  ContentSourceChip,
  EvidenceClassChip,
  EvidenceVolumeMeter,
  LessonRoleChip,
  TargetStatusChip,
} from "./chips";

const TUTOR_EMOJI: Record<string, string> = {
  nova: "🔢", sage: "📚", spark: "🔬", chrono: "🏛️", pixel: "💻", echo: "🗣️", harmony: "💜",
  atlas: "🌍", cadence: "🎵", vigor: "🏃", lingua: "🌐", forge: "⚙️", compass: "🧭", muse: "🎨",
};
const TUTOR_NAME: Record<string, string> = {
  nova: "Nova", sage: "Sage", spark: "Spark", chrono: "Chrono", pixel: "Pixel", echo: "Echo", harmony: "Harmony",
  atlas: "Atlas", cadence: "Cadence", vigor: "Vigor", lingua: "Lingua", forge: "Forge", compass: "Compass", muse: "Muse",
};

export function tutorLabel(slug: string): string {
  return TUTOR_NAME[slug] ?? slug;
}

export function DomainList({
  learnerId,
  domains,
  activeSlug,
  compact = false,
}: {
  learnerId: string;
  domains: AdaptiveDomainSummary[];
  activeSlug?: string | null;
  compact?: boolean;
}) {
  const t = useTranslations("adaptive.domain");
  const [showAll, setShowAll] = React.useState(!compact);
  const list = showAll ? domains : domains.slice(0, 8);
  return (
    <nav aria-label={t("listLabel")} className="space-y-1.5">
      {list.map((d) => {
        const active = d.tutorSlug === activeSlug;
        return (
          <Link
            key={d.tutorSlug}
            href={`/parent/learners/${encodeURIComponent(learnerId)}/brain-profile/${d.tutorSlug}`}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 transition ${
              active ? "border-violet-300 bg-violet-50" : "border-subtle bg-white hover:bg-slate-50"
            }`}
          >
            <span aria-hidden className="text-[20px]">{TUTOR_EMOJI[d.tutorSlug] ?? "•"}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-extrabold text-ink">
                {d.subject} · {tutorLabel(d.tutorSlug)}
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <EvidenceClassChip cls={d.evidenceClass} detail={d.evidenceBasis === "lesson_evidence" ? t("lessonEvidence") : d.evidenceBasis === "baseline_legacy" ? t("legacy") : null} />
                {d.evidenceClass === "not_assessed" && d.entryCheck.available ? (
                  <span className="text-[10.5px] font-bold text-slate-500">{t("entryCheckPlanned")}</span>
                ) : null}
              </span>
            </span>
            <span className="shrink-0 text-[11px] text-muted">
              <EvidenceFreshnessBadge lastAt={d.lastEvidenceAt} />
            </span>
          </Link>
        );
      })}
      {compact && domains.length > 8 ? (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="w-full rounded-xl py-1.5 text-[12px] font-bold text-violet-700 hover:bg-violet-50">
          {showAll ? t("showFewer") : t("moreDomains", { n: domains.length - 8 })}
        </button>
      ) : null}
      <p className="px-1 pt-1 text-[11.5px] leading-snug text-muted">{t("noGlobalLevel")}</p>
    </nav>
  );
}

export function TargetObjectiveCard({ target, learnerId }: { target: NonNullable<AdaptiveDomainDetail["target"]>; learnerId: string }) {
  const t = useTranslations("adaptive.domain.target");
  const validated = target.targetStatus === "validated";
  return (
    <section className="rounded-[22px] bg-[#1C1733] p-5 text-white shadow-card" aria-labelledby="target-heading">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="target-heading" className="text-[11px] font-extrabold uppercase tracking-wide text-white/70">
          {t("heading", { grade: target.targetGrade })}
        </h3>
        <TargetStatusChip status={target.targetStatus} />
        {target.servedRole ? <LessonRoleChip role={target.servedRole} /> : null}
      </div>
      <p className="mt-2 font-heading text-[18px] font-bold leading-snug">
        {validated && target.objectiveText
          ? `${target.standardCodes[0] ? `${target.standardCodes[0]} — ` : ""}${target.objectiveText}`
          : t("noValidatedObjective", { grade: target.targetGrade })}
      </p>
      {!target.creditsTargetGrade ? (
        <p className="mt-2 text-[12.5px] font-semibold text-amber-100">
          {t("notCreditedYet", { targetGrade: target.targetGrade })}
        </p>
      ) : null}
      {target.boundSkill ? (
        <p className="mt-1 text-[12.5px] text-white/80">
          {t("currentlyPractising", { skill: target.boundSkill.title })}
        </p>
      ) : null}
      <p className="mt-1 text-[12.5px] text-white/75">
        {[
          target.authority ? t("authority", { authority: target.authority.replace(/_/g, " ") }) : null,
          target.curriculumVersionId ? t("version", { version: target.curriculumVersionId }) : null,
          target.unitTitle ? t("unit", { unit: target.unitTitle }) : null,
          target.plannerTargetSource ? t("pinnedBy", { source: target.plannerTargetSource.replace(/_/g, " ") }) : null,
        ]
          .filter(Boolean)
          .join(" · ") || t("aivoDefault")}
      </p>
      {!validated ? (
        <p className="mt-2 rounded-xl bg-white/10 px-3 py-2 text-[12.5px] leading-snug text-amber-100">
          {target.targetStatus === "bridge_only"
            ? t("bridgeOnlyNote", { grade: target.targetGrade, objectiveGrade: target.objectiveGradeBand ?? "?" })
            : t("unresolvedNote", { grade: target.targetGrade })}
          {target.remediation ? <span className="block font-mono text-[11px] text-white/60">{target.remediation}</span> : null}
        </p>
      ) : null}
      {target.bridgeSkills.length > 0 ? (
        <ul className="mt-3 space-y-1">
          {target.bridgeSkills.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-2 text-[12.5px]">
              <LessonRoleChip role="bridge" code={b.standardCode ?? b.id} />
              <span>{b.title}</span>
              {b.gradeBand ? <span className="text-white/60">{t("bridgeGrade", { grade: b.gradeBand })}</span> : null}
            </li>
          ))}
          <li className="text-[11.5px] text-white/60">{t("bridgeNeverCredits")}</li>
        </ul>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-white/70">
        <span>{t("readingDemand", { band: target.readingDemand })}</span>
        <span>{t("language", { lang: target.instructionLanguage })}</span>
        {target.requiredAccommodations.length ? <span>{t("required", { list: target.requiredAccommodations.join(", ") })}</span> : null}
        <ContentSourceChip source={target.contentSource} />
        <span className="font-mono text-[10.5px] text-white/50">{target.contractVersion} · {target.contractDigest.slice(0, 15)}…</span>
      </div>
      <p className="mt-3 text-[11.5px] text-white/60">
        {t("changeHint")}{" "}
        <Link href={`/parent/learners/${encodeURIComponent(learnerId)}/curriculum`} className="font-bold text-white underline-offset-2 hover:underline">
          {t("changeLink")}
        </Link>
      </p>
    </section>
  );
}

function TileRow({ tile }: { tile: AdaptiveSkillTile }) {
  const t = useTranslations("adaptive.domain.tiles");
  const label = tile.standardCode ?? tile.skillId;
  return (
    <li className="flex flex-wrap items-center gap-2 py-1.5">
      <SixStateChip state={tile.state} />
      <span className="min-w-0 flex-1 text-[13px] font-bold text-ink">
        <span className="font-mono text-[12px]">{label}</span>
        {tile.isBridge ? <span className="ml-2"><LessonRoleChip role="bridge" /></span> : null}
      </span>
      <span className="text-[11.5px] text-muted">
        {tile.state === "mastered_independent"
          ? t("independentItems", { n: tile.independentItems })
          : t("supportedItems", { n: tile.supportedItems })}
        {tile.evidence?.status === "regressed" ? ` · ${t("regressed")}` : ""}
        {tile.evidence?.needsRetentionCheck ? ` · ${t("retentionDue")}` : ""}
      </span>
      <span className="text-[11px]"><EvidenceFreshnessBadge lastAt={tile.lastAt} /></span>
    </li>
  );
}

export function SkillTilesPanel({ independent, supported, evidenceClass }: { independent: AdaptiveSkillTile[]; supported: AdaptiveSkillTile[]; evidenceClass: AdaptiveDomainSummary["evidenceClass"] }) {
  const t = useTranslations("adaptive.domain.tiles");
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card padding="md">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("independent")}</h3>
          <EvidenceClassChip cls={independent.length ? "measured" : "not_assessed"} />
        </div>
        {independent.length ? (
          <ul className="mt-2 divide-y divide-subtle">{independent.map((tile) => <TileRow key={tile.skillId} tile={tile} />)}</ul>
        ) : (
          <p className="mt-2 text-[12.5px] text-muted">{t("noneIndependent")}</p>
        )}
      </Card>
      <Card padding="md">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("supported")}</h3>
          <EvidenceClassChip cls={supported.length ? "measured" : evidenceClass === "not_assessed" ? "not_assessed" : "measured"} />
        </div>
        {supported.length ? (
          <ul className="mt-2 divide-y divide-subtle">{supported.map((tile) => <TileRow key={tile.skillId} tile={tile} />)}</ul>
        ) : (
          <p className="mt-2 text-[12.5px] text-muted">{t("noneSupported")}</p>
        )}
        <p className="mt-2 text-[11.5px] text-muted">{t("supportedNote")}</p>
      </Card>
    </div>
  );
}

export function EstimateCard({ estimate, domain }: { estimate: AdaptiveDomainDetail["estimate"]; domain?: string | null }) {
  const t = useTranslations("adaptive.domain.estimate");
  return (
    <Card padding="md">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("heading")}</h3>
        <EvidenceClassChip cls={estimate.evidenceClass} />
        <ConfidenceTierChip tier={estimate.confidenceTier} />
      </div>
      <p className="mt-2 text-[14px] font-semibold leading-relaxed text-ink">{estimate.text}</p>
      {estimate.independentBand || estimate.supportedBand || estimate.instructionalBand ? (
        <p className="mt-1 text-[12px] text-muted">
          {t("bands", {
            independent: estimate.independentBand ?? "—",
            supported: estimate.supportedBand ?? "—",
            instructional: estimate.instructionalBand ?? "—",
          })}
          {estimate.sufficiency ? ` · ${t("sufficiency", { level: estimate.sufficiency })}` : ""}
        </p>
      ) : null}
      <div className="mt-3">
        <EvidenceVolumeMeter items={estimate.volume.independentItems} required={estimate.volume.required} domain={domain} policyVersion={estimate.volume.policyVersion} />
      </div>
      {estimate.exactGradeEquivalent.shown ? (
        <p className="mt-2 text-[11.5px] font-semibold text-ink">
          {t("exactGrade", { value: estimate.exactGradeEquivalent.value, expires: estimate.exactGradeEquivalent.expiresAt ?? "—" })}
        </p>
      ) : estimate.exactGradeEquivalent.reason === "scale_expired" ? (
        <p className="mt-2 text-[11.5px] text-muted">
          {t("scaleExpiredNotice", { date: estimate.exactGradeEquivalent.expiredAt ?? "" })}
        </p>
      ) : (
        <p className="mt-2 text-[11.5px] text-muted">{t("noExactGrade")}</p>
      )}
    </Card>
  );
}

/** R6: the server-classified external-evidence provenance line. Renders the
 *  class verbatim — "Measured · external · SLP record · {date}" only for a
 *  governed record, else "Reported". Never re-derived client-side. */
export function ExternalEvidenceChip({ evidence }: { evidence: AdaptiveDomainDetail["externalEvidence"] }) {
  const t = useTranslations("adaptive.domain.externalEvidence");
  const format = useFormatter();
  if (!evidence) return null;
  const label = evidence.instrument === "slp_record" ? t("slpRecord") : (evidence.instrument ?? t("externalRecord"));
  const date = evidence.measuredAt ? format.dateTime(new Date(evidence.measuredAt), { dateStyle: "medium" }) : null;
  return (
    <p data-testid="external-evidence-chip" className="mt-2 text-[11.5px] font-semibold text-muted">
      {evidence.evidenceClass === "measured"
        ? t("measured", { instrument: label, date: date ?? t("noDate") })
        : t("reported", { instrument: label })}
    </p>
  );
}

export function NextChecksList({ checks }: { checks: AdaptiveDomainDetail["nextChecks"] }) {
  const t = useTranslations("adaptive.domain.nextChecks");
  return (
    <Card padding="md">
      <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("heading")}</h3>
      {checks.length ? (
        <ul className="mt-2 space-y-1.5">
          {checks.map((c, i) => (
            <li key={`${c.kind}-${i}`} className="flex flex-wrap items-baseline gap-2 text-[12.5px]">
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-extrabold uppercase tracking-wide text-slate-600">{t(c.kind)}</span>
              <span className="text-ink">{c.label}</span>
              <span className="text-muted">{c.dueAt ? t("dueAfter", { date: new Date(c.dueAt).toLocaleDateString() }) : t("noDate")}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[12.5px] text-muted">{t("none")}</p>
      )}
      <p className="mt-2 text-[11.5px] text-muted">{t("notScheduledNote")}</p>
    </Card>
  );
}

export function WhyPanel({ ledger, policyVersion }: { ledger: AdaptiveDomainDetail["ledger"]; policyVersion: string }) {
  const t = useTranslations("adaptive.domain.why");
  const [open, setOpen] = React.useState(false);
  return (
    <Card padding="md">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between text-left">
        <span>
          <span className="block font-heading text-[15px] font-bold text-ink">{t("heading")}</span>
          <span className="block text-[12px] text-muted">{t("sub", { n: ledger.length })}</span>
        </span>
        <span className="text-[12px] font-bold text-violet-700">{open ? t("collapse") : t("expand")}</span>
      </button>
      {open ? (
        ledger.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="border-b border-subtle text-left text-[10.5px] uppercase tracking-wide text-muted-faint">
                  <th className="py-1.5 pr-3">{t("cols.item")}</th>
                  <th className="py-1.5 pr-3">{t("cols.objective")}</th>
                  <th className="py-1.5 pr-3">{t("cols.independence")}</th>
                  <th className="py-1.5 pr-3">{t("cols.validity")}</th>
                  <th className="py-1.5 pr-3">{t("cols.supports")}</th>
                  <th className="py-1.5 pr-3">{t("cols.result")}</th>
                  <th className="py-1.5 pr-3">{t("cols.counted")}</th>
                  <th className="py-1.5 pr-3">{t("cols.source")}</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((row) => (
                  <tr key={row.id} className="border-b border-subtle align-top">
                    <td className="py-1.5 pr-3 font-mono text-[11px]">{row.id.slice(0, 8)}</td>
                    <td className="py-1.5 pr-3">
                      <span className="font-mono">{row.standardCode ?? row.skillId}</span>
                      {row.isBridge ? <span className="ml-1"><LessonRoleChip role="bridge" /></span> : null}
                    </td>
                    <td className="py-1.5 pr-3">{t(`independence.${row.independence}`)}</td>
                    <td className="py-1.5 pr-3">{t(`validity.${row.validity}`)}</td>
                    <td className="py-1.5 pr-3 text-muted">
                      {[row.hintsUsed ? t("hints", { n: row.hintsUsed }) : null, row.supportLevel != null ? t("rung", { n: row.supportLevel }) : null, row.inputMode].filter(Boolean).join(" · ") || "—"}
                    </td>
                    <td className="py-1.5 pr-3">
                      <span className="tabular-nums">{row.correct}/{row.attempted}</span> <SixStateChip state={row.outcome} />
                    </td>
                    {/* Not-counted rows stay visible, labelled why (R2). */}
                    <td className="py-1.5 pr-3 text-muted">
                      {row.countsTowardMastery ? t("counts") : t(row.reasonCode ? `reason.${row.reasonCode}` : "notCounted")}
                    </td>
                    <td className="py-1.5 pr-3 text-muted">
                      <span className="font-mono text-[11px]">{row.sessionId.slice(0, 8)}</span> · {row.at ? new Date(row.at).toLocaleDateString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-[12.5px] text-muted">{t("empty")}</p>
        )
      ) : null}
      <p className="mt-3 text-[11.5px] text-muted">{t("rule", { policy: policyVersion })}</p>
    </Card>
  );
}
