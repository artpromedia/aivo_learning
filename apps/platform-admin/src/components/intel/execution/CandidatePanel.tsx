// Server-renderable, stateless.
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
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
export function CandidatePanel({ detail }: { detail: CampaignDetailRow }) {
  const c = detail.candidate;
  const ev = c?.evaluation ?? null;
  const sc = detail.scorecard;
  const ceiling = detail.pool.ceiling;
  return (
    <ExecutionPanel
      id="candidate"
      title="Candidate"
      subtitle="Exported artifacts, receipts, evaluation outcome, failures and the allowed ceiling."
      badges={
        <>
          <IntelBadge tone={CANDIDATE_STATE_TONE[detail.candidateState]} title="Typed candidate state (producer field)">
            candidate · {detail.candidateState}
          </IntelBadge>
          <IntelBadge tone={QUALIFICATION_TONE[detail.qualificationState]} title={`qualification source: ${detail.qualificationSource}`}>
            qualification · {detail.qualificationState.replace(/_/g, " ")}
          </IntelBadge>
          {c ? (
            <IntelBadge tone={c.eligible ? "ok" : "neutral"} title="Remote artifact verification + evaluation gate">
              {c.eligible ? "eligible" : "not eligible"}
            </IntelBadge>
          ) : null}
        </>
      }
    >
      {c == null ? (
        <p className="text-[12.5px] font-semibold text-slate-500" data-execution-state="no-candidate">
          No candidate block: training has not completed (or the row predates the candidate columns). A completed campaign yields a
          candidate artifact — it enters Evaluations and never deploys directly.
        </p>
      ) : (
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Fact label="Bundle digest" value={<DigestChip digest={c.bundleDigest} label="bundle" />} />
          <Fact label="Adapter digest" value={<DigestChip digest={c.adapterDigest} label="adapter" />} />
          <Fact label="Run receipt" value={<DigestChip digest={c.receipts?.run ?? detail.artifact.receiptDigest} label="run receipt" />} />
          <Fact label="Evaluation receipt" value={<DigestChip digest={c.receipts?.evaluation ?? null} label="evaluation receipt" />} />
          <Fact
            label="Remote keys"
            value={
              c.remoteKeys && Object.keys(c.remoteKeys).length ? (
                <ul className="space-y-0.5">
                  {Object.entries(c.remoteKeys).map(([k, v]) => (
                    <li key={k} className="text-[12px]">
                      <span className="text-slate-400">{k}</span> <MonoCode className="text-ink">{v ?? "unknown"}</MonoCode>
                    </li>
                  ))}
                </ul>
              ) : null
            }
            unknownNote="no remote keys recorded"
          />
          <Fact
            label="Remote verified"
            value={c.remoteVerifiedAt ? fmtUtc(c.remoteVerifiedAt) : null}
            unknownNote={detail.candidateState === "upload-pending" ? "upload pending — a partial upload is not a candidate" : "not read back"}
          />
        </dl>
      )}

      <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Evaluation outcome</h3>
      {ev == null ? (
        <p className="mt-1.5 text-[12.5px] font-semibold text-slate-400">
          <UnknownValue note="no evaluation record" />
        </p>
      ) : (
        <div className="mt-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <IntelBadge tone={ev.status === "ran" ? "ok" : ev.status === "failed" ? "danger" : "neutral"} title="Automated evaluation status (typed)">
              evaluation · {ev.status ?? "unknown"}
            </IntelBadge>
            {ev.suiteVersion ? <MonoCode title="Pinned heldout suite">{ev.suiteVersion}</MonoCode> : null}
            <DigestChip digest={ev.scorecardDigest} label="scorecard digest" />
          </div>
          {ev.failedCategories.length ? (
            <div className="mt-2 overflow-x-auto" data-execution-state="evaluation-failed">
              <table className="w-full min-w-[320px] text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                    <th className="py-1.5 pr-3">Failed category</th>
                    <th className="py-1.5">Gate</th>
                  </tr>
                </thead>
                <tbody>
                  {ev.failedCategories.map((cat) => (
                    <tr key={cat} className="border-b border-plane-50">
                      <td className="py-1.5 pr-3 font-bold text-ink">{cat}</td>
                      <td className="py-1.5">
                        <IntelBadge tone="danger">fail · no waiver</IntelBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1 text-[11.5px] font-semibold text-red-700">A failed evaluation never becomes qualified by retry — a fresh campaign is the only path.</p>
            </div>
          ) : ev.status === "ran" ? (
            <p className="mt-1.5 text-[12px] font-semibold text-slate-500">No failed categories in the evaluation record.</p>
          ) : null}
          {ev.blockers.length ? (
            <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Evaluation blockers">
              {ev.blockers.map((b) => (
                <li key={b}>
                  <MonoCode className="text-red-700">{b}</MonoCode>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}

      <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Recorded scorecard (qualification decision)</h3>
      {sc == null ? (
        <p className="mt-1.5 text-[12.5px] font-semibold text-slate-400">
          <UnknownValue note="no scorecard recorded on the campaign — the human qualification decision has not been taken" />
        </p>
      ) : (
        <dl className="mt-1.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Fact
            label="Verdict"
            value={
              sc.passed == null ? null : (
                <IntelBadge tone={sc.passed ? "ok" : "danger"}>{sc.passed ? "passed" : "failed"}</IntelBadge>
              )
            }
            unknownNote="no verdict field"
          />
          <Fact
            label="Data origin"
            value={
              sc.dataOrigin ? (
                <IntelBadge tone={sc.dataOrigin === "synthetic" ? "warn" : "ok"} title="Scorecard data origin — synthetic evidence keeps the ceiling in force">
                  {sc.dataOrigin}
                </IntelBadge>
              ) : null
            }
            unknownNote="origin not recorded"
          />
          <Fact label="Scorecard id" value={sc.scorecardId} mono unknownNote="no id" />
          <Fact label="Evaluated at" value={sc.evaluatedAt ? fmtUtc(sc.evaluatedAt) : null} unknownNote="undated" />
          <Fact label="Suite" value={sc.evalSuiteVersion} mono unknownNote="no suite pin" />
          <Fact label="Receipt digest" value={<DigestChip digest={sc.receiptDigest} label="scorecard receipt" />} />
        </dl>
      )}
      {sc?.categories.length ? (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Scorecard categories">
          {sc.categories.map((cat) => (
            <li key={cat.category}>
              <IntelBadge tone={cat.status === "pass" ? "ok" : cat.status === "fail" ? "danger" : "neutral"}>
                {cat.category} · {cat.status ?? "unknown"}
              </IntelBadge>
            </li>
          ))}
        </ul>
      ) : null}

      <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Allowed ceiling</h3>
      <p className="mt-1.5 text-[12.5px] font-semibold text-slate-600">
        {ceiling ? (
          <>
            <MonoCode className="text-ink">{ceiling.name}</MonoCode> admits at most <b>{ceiling.maxStage}</b> for data classes{" "}
            <MonoCode>{ceiling.allowedDataClasses.join(", ") || "none"}</MonoCode>. A qualified candidate under this ceiling is qualified for
            evaluation stages only; a NEW signed verdict set lifts it — never a retry.
          </>
        ) : (
          <UnknownValue note="no ceiling block: treat as offline-only until a signed ceiling is read" />
        )}
      </p>

      <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Evidence provenance</h3>
      <div className="mt-1.5">
        <EvidenceChips items={detail.evidence} observedAt={detail.observedAt} />
      </div>
    </ExecutionPanel>
  );
}
