// Server-renderable, stateless.
import { useTranslations } from "next-intl";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { wireValueLabel } from "@/i18n/wire-value-label";
import type { CampaignDetailRow } from "@/lib/platform-api/operator-status";
import { DigestChip, EvidenceChips, ExecutionPanel, Fact, UnknownValue } from "./IdentityPanel";
import { CANDIDATE_STATE_TONE, QUALIFICATION_TONE, fmtUtc } from "./tokens";

/**
 * Candidate artifacts, receipts, evaluation outcome, failures and the
 * allowed ceiling. `candidateState` / `qualificationState` are the producer's
 * typed fields; failed categories and blockers are rendered verbatim (no
 * category is classified by its name here — the evaluation record already
 * says which gates failed, and none of them can be waived).
 */
export function CandidatePanel({ detail, tableRegionLabel }: { detail: CampaignDetailRow; tableRegionLabel?: string }) {
  const t = useTranslations("platformB.intelExecution.candidate");
  const common = useTranslations("platformB.common");
  const c = detail.candidate;
  const ev = c?.evaluation ?? null;
  const sc = detail.scorecard;
  const ceiling = detail.pool.ceiling;
  return (
    <ExecutionPanel
      id="candidate"
      title={t("title")}
      subtitle={t("subtitle")}
      badges={
        <>
          <IntelBadge tone={CANDIDATE_STATE_TONE[detail.candidateState]} title={t("candidateStateTitle")}>
            {t("candidateBadge", { state: detail.candidateState })}
          </IntelBadge>
          <IntelBadge tone={QUALIFICATION_TONE[detail.qualificationState]} title={t("qualificationSource", { source: detail.qualificationSource })}>
            {t("qualificationBadge", { state: detail.qualificationState.replace(/_/g, " ") })}
          </IntelBadge>
          {c ? (
            <IntelBadge tone={c.eligible ? "ok" : "neutral"} title={t("eligibleTitle")}>
              {c.eligible ? t("eligible") : t("notEligible")}
            </IntelBadge>
          ) : null}
        </>
      }
    >
      {c == null ? (
        <p className="text-xs font-semibold text-slate-500" data-execution-state="no-candidate">
          {t("noCandidate")}
        </p>
      ) : (
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Fact label={t("bundleDigest")} value={<DigestChip digest={c.bundleDigest} label={t("bundle")} />} />
          <Fact label={t("adapterDigest")} value={<DigestChip digest={c.adapterDigest} label={t("adapter")} />} />
          <Fact label={t("runReceipt")} value={<DigestChip digest={c.receipts?.run ?? detail.artifact.receiptDigest} label={t("runReceiptLabel")} />} />
          <Fact label={t("evaluationReceipt")} value={<DigestChip digest={c.receipts?.evaluation ?? null} label={t("evaluationReceiptLabel")} />} />
          <Fact
            label={t("remoteKeys")}
            value={
              c.remoteKeys && Object.keys(c.remoteKeys).length ? (
                <ul className="space-y-0.5">
                  {Object.entries(c.remoteKeys).map(([k, v]) => (
                    <li key={k} className="text-xs">
                      <span className="text-slate-500">{k}</span> <MonoCode className="text-ink">{v ?? t("unknown")}</MonoCode>
                    </li>
                  ))}
                </ul>
              ) : null
            }
            unknownNote={t("noRemoteKeys")}
          />
          <Fact
            label={t("remoteVerified")}
            value={c.remoteVerifiedAt ? fmtUtc(c.remoteVerifiedAt) : null}
            unknownNote={detail.candidateState === "upload-pending" ? t("uploadPending") : t("notReadBack")}
          />
        </dl>
      )}

      <h3 className="mt-4 text-xs font-extrabold text-slate-500">{t("evaluationOutcome")}</h3>
      {ev == null ? (
        <p className="mt-1.5 text-xs font-semibold text-slate-500">
          <UnknownValue note={t("noEvaluation")} />
        </p>
      ) : (
        <div className="mt-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <IntelBadge tone={ev.status === "ran" ? "ok" : ev.status === "failed" ? "danger" : "neutral"} title={t("evaluationStatusTitle")}>
              {t("evaluationBadge", { status: wireValueLabel(ev.status, (key) => common(key as never), "unknown") })}
            </IntelBadge>
            {ev.suiteVersion ? <MonoCode title={t("pinnedSuite")}>{ev.suiteVersion}</MonoCode> : null}
            <DigestChip digest={ev.scorecardDigest} label={t("scorecardDigest")} />
          </div>
          {ev.failedCategories.length ? (
            <div
              tabIndex={0}
              role="region"
              aria-label={tableRegionLabel}
              data-execution-state="evaluation-failed"
              className="mt-2 overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              <table className="w-full min-w-[320px] text-left text-xs">
                <thead>
                  <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                    <th className="py-1.5 pr-3">{t("colFailedCategory")}</th>
                    <th className="py-1.5">{t("colGate")}</th>
                  </tr>
                </thead>
                <tbody>
                  {ev.failedCategories.map((cat) => (
                    <tr key={cat} className="border-b border-plane-50">
                      <td className="py-1.5 pr-3 font-bold text-ink">{cat}</td>
                      <td className="py-1.5">
                        <IntelBadge tone="danger">{t("failNoWaiver")}</IntelBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1 text-xs font-semibold text-red-700">{t("failedNeverQualified")}</p>
            </div>
          ) : ev.status === "ran" ? (
            <p className="mt-1.5 text-xs font-semibold text-slate-500">{t("noFailedCategories")}</p>
          ) : null}
          {ev.blockers.length ? (
            <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label={t("evaluationBlockers")}>
              {ev.blockers.map((b) => (
                <li key={b}>
                  <MonoCode className="text-red-700">{b}</MonoCode>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}

      <h3 className="mt-4 text-xs font-extrabold text-slate-500">{t("scorecardHeading")}</h3>
      {sc == null ? (
        <p className="mt-1.5 text-xs font-semibold text-slate-500">
          <UnknownValue note={t("noScorecard")} />
        </p>
      ) : (
        <dl className="mt-1.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Fact
            label={t("verdict")}
            value={
              sc.passed == null ? null : (
                <IntelBadge tone={sc.passed ? "ok" : "danger"}>{sc.passed ? t("passed") : t("failed")}</IntelBadge>
              )
            }
            unknownNote={t("noVerdict")}
          />
          <Fact
            label={t("dataOrigin")}
            value={
              sc.dataOrigin ? (
                <IntelBadge tone={sc.dataOrigin === "synthetic" ? "warn" : "ok"} title={t("dataOriginTitle")}>
                  {sc.dataOrigin}
                </IntelBadge>
              ) : null
            }
            unknownNote={t("originNotRecorded")}
          />
          <Fact label={t("scorecardId")} value={sc.scorecardId} mono unknownNote={t("noId")} />
          <Fact label={t("evaluatedAt")} value={sc.evaluatedAt ? fmtUtc(sc.evaluatedAt) : null} unknownNote={t("undated")} />
          <Fact label={t("suite")} value={sc.evalSuiteVersion} mono unknownNote={t("noSuitePin")} />
          <Fact label={t("receiptDigest")} value={<DigestChip digest={sc.receiptDigest} label={t("scorecardReceipt")} />} />
        </dl>
      )}
      {sc?.categories.length ? (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={t("scorecardCategories")}>
          {sc.categories.map((cat) => (
            <li key={cat.category}>
              <IntelBadge tone={cat.status === "pass" ? "ok" : cat.status === "fail" ? "danger" : "neutral"}>
                {cat.category} · {cat.status ?? t("unknown")}
              </IntelBadge>
            </li>
          ))}
        </ul>
      ) : null}

      <h3 className="mt-4 text-xs font-extrabold text-slate-500">{t("allowedCeiling")}</h3>
      <p className="mt-1.5 text-xs font-semibold text-slate-600">
        {ceiling ? (
          <>
            {t.rich("ceilingRule", {
              name: ceiling.name,
              stage: ceiling.maxStage,
              classes: ceiling.allowedDataClasses.join(", ") || t("none"),
              inkCode: (chunks) => <MonoCode className="text-ink">{chunks}</MonoCode>,
              code: (chunks) => <MonoCode>{chunks}</MonoCode>,
              b: (chunks) => <b>{chunks}</b>,
            })}
          </>
        ) : (
          <UnknownValue note={t("noCeiling")} />
        )}
      </p>

      <h3 className="mt-4 text-xs font-extrabold text-slate-500">{t("evidenceProvenance")}</h3>
      <div className="mt-1.5">
        <EvidenceChips items={detail.evidence} observedAt={detail.observedAt} />
      </div>
    </ExecutionPanel>
  );
}
