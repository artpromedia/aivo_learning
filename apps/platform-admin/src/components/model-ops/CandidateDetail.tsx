// Foundation-candidate detail body (EduCore Production handoff, screen 02
// drawer + /platform/model-ops/candidates/[candidateId]). Presentational and
// stateless — the SAME body renders inside the 600px drawer and on the full
// detail route, from the SAME adapted detail document. Honesty rules:
//   · a missing review/report renders "not run — never a pass", not a gap;
//   · terms render per field, tri-state, with the verbatim obligations the
//     license text actually carries (empty = none found, said explicitly);
//   · the decision history is the insert-only human record — the state chip
//     is derived, the history is this list;
//   · commercially_blocked / rejected / revoked candidates stay fully
//     visible WITH their recorded reasons.
import { DrawerSection, FieldList } from "@/components/ui/Drawer";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import {
  ApprovalStateChip,
  DigestCode,
  TermStateChip,
} from "@/components/model-ops/ModelOpsBits";
import type { ModelOpsCandidateDetail } from "@/lib/platform-api/model-ops-shared";
import { COPY } from "@/copy";

function fmtCount(v: number | null, unit: string): string {
  return v == null ? "—" : `${v.toLocaleString()}${unit}`;
}

function ObligationList({ label, items }: { label: string; items: string[] }) {
  return (
    <div className="rounded-xl border border-plane-100 bg-plane-50/50 px-3 py-2">
      <div className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
        {label}
      </div>
      {items.length === 0 ? (
        <div className="mt-0.5 text-[11.5px] font-semibold text-slate-400">
          none found in the license text
        </div>
      ) : (
        <ul className="mt-1 space-y-1">
          {items.map((line) => (
            <li key={line} className="text-[12px] font-semibold leading-snug text-slate-600">
              “{line}”
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function boolWord(v: boolean | null): string {
  return v == null ? "not reported" : v ? "yes" : "no";
}

/** Danger-tinted reason panel for blocked/rejected/revoked candidates. */
function BlockedReasonPanel({ detail }: { detail: ModelOpsCandidateDetail }) {
  if (!["rejected", "commercially_blocked", "revoked"].includes(detail.approvalState)) return null;
  const latest = detail.approvals.find((a) =>
    ["rejected", "commercially_blocked", "revoked"].includes(a.decision),
  );
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] font-bold text-red-800">
      <div className="uppercase tracking-[0.05em]">{detail.approvalState.replace(/_/g, " ")}</div>
      <div className="mt-1 font-semibold text-red-700">
        {latest
          ? `${latest.reason || "no reason string on the decision row"} — ${latest.decidedBy}${latest.decidedAt ? ` · ${latest.decidedAt}` : ""}`
          : "The decision row carrying the reason was not served — the state stands, the reason is unavailable."}
      </div>
    </div>
  );
}

export function CandidateDetailBody({ detail }: { detail: ModelOpsCandidateDetail }) {
  const t = detail.termsDetail;
  const s = detail.securityReview;
  const c = detail.compatibility;
  return (
    <div className="space-y-6 px-[22px] py-5">
      <BlockedReasonPanel detail={detail} />

      <DrawerSection title="Identity & digests">
        <FieldList
          rows={[
            { k: "Candidate id", v: <MonoCode>{detail.candidateId}</MonoCode> },
            { k: "Model ref", v: <MonoCode>{detail.modelRef}</MonoCode> },
            { k: "Provider", v: detail.provider },
            { k: "Immutable revision", v: <MonoCode>{detail.immutableRevision}</MonoCode> },
            {
              k: "Architecture",
              v: `${detail.architectureFamily} · ${detail.modelType}`,
            },
            {
              k: "Parameters · context",
              v: `${fmtCount(detail.parameterCountM, "M")} · ctx ${fmtCount(detail.contextLength, "")}`,
            },
            { k: "Tokenizer ref", v: <MonoCode>{detail.tokenizerRef}</MonoCode> },
            {
              k: "Weights digest",
              v: detail.weightsDigest ? <DigestCode digest={detail.weightsDigest} /> : "—",
            },
            {
              k: "Tokenizer digest",
              v: detail.tokenizerDigest ? <DigestCode digest={detail.tokenizerDigest} /> : "—",
            },
            {
              k: "Metadata",
              v: detail.metadataVerified ? (
                "verified · digest-captured"
              ) : (
                <IntelBadge tone="warn">metadata unverified</IntelBadge>
              ),
            },
            { k: "Registered", v: detail.registeredAt ?? "—" },
          ]}
        />
      </DrawerSection>

      <DrawerSection title="License & terms — tri-state, fail closed">
        <div className="flex flex-wrap gap-1.5">
          <TermStateChip label="commercial" state={detail.terms.commercialUse} />
          <TermStateChip label="derivatives" state={detail.terms.derivativeModels} />
          <TermStateChip label="redistribution" state={detail.terms.redistribution} />
          <TermStateChip label="output training" state={detail.terms.modelOutputTraining} />
        </div>
        <div className="mt-2 text-[11.5px] font-semibold text-slate-500">
          License: <b>{detail.licenseIdentifier}</b>
          {t?.licenseTextDigest ? (
            <>
              {" "}
              · license text <DigestCode digest={t.licenseTextDigest} />
            </>
          ) : null}
          {t?.agreementReference ? <> · agreement {t.agreementReference}</> : null}
        </div>
        {t == null ? (
          <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] font-bold text-amber-800">
            No terms document captured — every field above is unverified. {COPY.modelOps.termUnverifiedHint}
          </p>
        ) : (
          <div className="mt-2 grid gap-2">
            <ObligationList label="Attribution requirements (verbatim)" items={t.attributionRequirements} />
            <ObligationList label="Naming requirements (verbatim)" items={t.namingRequirements} />
            <ObligationList label="Geographic restrictions (verbatim)" items={t.geographicRestrictions} />
            <ObligationList label="Field-of-use restrictions (verbatim)" items={t.fieldOfUseRestrictions} />
            <ObligationList
              label="Scale / revenue restrictions (verbatim)"
              items={t.scaleOrRevenueRestrictions}
            />
            <div className="text-[11.5px] font-semibold text-slate-400">
              {t.reviewedBy
                ? `Terms reviewed by ${t.reviewedBy}${t.reviewedAt ? ` · ${t.reviewedAt}` : ""}`
                : "Terms captured, not yet human-reviewed — captured fields stay unverified until a reviewer upgrades them."}
            </div>
          </div>
        )}
      </DrawerSection>

      <DrawerSection title="Security review">
        {s == null ? (
          <p className="rounded-xl border border-plane-200 bg-plane-50 px-3 py-2 text-[12px] font-bold text-slate-500">
            {COPY.modelOps.securityNotRunHint}
          </p>
        ) : (
          <FieldList
            rows={[
              {
                k: "Verdict",
                v: (
                  <IntelBadge tone={s.verdict === "pass" ? "ok" : s.verdict === "needs_isolation" ? "warn" : "danger"}>
                    {s.verdict.replace(/_/g, " ")}
                  </IntelBadge>
                ),
              },
              { k: "trust_remote_code required", v: boolWord(s.trustRemoteCodeRequired) },
              { k: "Weight format", v: s.weightFormat ?? "not reported" },
              { k: "Malware / archive scan", v: s.malwareScanStatus ?? "not reported" },
              {
                k: "Findings",
                v: s.findings.length === 0 ? "none recorded" : s.findings.join(" · "),
              },
              {
                k: "Reviewed",
                v: `${s.reviewedBy ?? "—"}${s.reviewedAt ? ` · ${s.reviewedAt}` : ""}`,
              },
              {
                k: "Report digest",
                v: s.reportDigest ? <DigestCode digest={s.reportDigest} /> : "—",
              },
            ]}
          />
        )}
      </DrawerSection>

      <DrawerSection title="Compatibility">
        {c == null ? (
          <p className="rounded-xl border border-plane-200 bg-plane-50 px-3 py-2 text-[12px] font-bold text-slate-500">
            {COPY.modelOps.compatNotRunHint}
          </p>
        ) : (
          <FieldList
            rows={[
              {
                k: "Verdict",
                v: (
                  <IntelBadge tone={c.verdict === "pass" ? "ok" : "danger"}>{c.verdict}</IntelBadge>
                ),
              },
              { k: "Adapter family", v: c.architectureFamily ?? "not reported" },
              { k: "Tokenizer loads", v: boolWord(c.tokenizerLoads) },
              { k: "Chat template present", v: boolWord(c.chatTemplatePresent) },
              { k: "Special tokens valid", v: boolWord(c.specialTokensValid) },
              { k: "Tool-call format validated", v: boolWord(c.toolCallFormatValidated) },
              { k: "Context length verified", v: boolWord(c.contextLengthVerified) },
              { k: "Structured output parses", v: boolWord(c.structuredOutputParses) },
              {
                k: "Quantization verified",
                v:
                  c.quantizationCompatible.length === 0
                    ? "none verified"
                    : c.quantizationCompatible.join(" · "),
              },
              {
                k: "Issues",
                v: c.issues.length === 0 ? "none recorded" : c.issues.join(" · "),
              },
              {
                k: "Report digest",
                v: c.reportDigest ? <DigestCode digest={c.reportDigest} /> : "—",
              },
            ]}
          />
        )}
      </DrawerSection>

      <DrawerSection title="Decision history — insert-only human record">
        {detail.approvals.length === 0 ? (
          <p className="text-[12px] font-semibold text-slate-400">
            {COPY.modelOps.decisionHistoryEmpty}
          </p>
        ) : (
          <ol className="space-y-2.5">
            {detail.approvals.map((a) => (
              <li key={a.approvalId} className="rounded-xl border border-plane-100 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <ApprovalStateChip
                    state={a.decision === "approved" ? "approved_base" : a.decision}
                  />
                  <span className="text-[12px] font-bold text-ink">{a.decidedBy}</span>
                  {a.secondApprover ? (
                    <span className="text-[11.5px] font-semibold text-slate-500">
                      second approver: {a.secondApprover}
                    </span>
                  ) : null}
                  <span className="ml-auto text-[11px] font-semibold text-slate-400">
                    {a.decidedAt ?? "—"}
                  </span>
                </div>
                <div className="mt-1 text-[12px] font-semibold leading-snug text-slate-600">
                  {a.reason || "no reason string on the decision row"}
                </div>
              </li>
            ))}
          </ol>
        )}
      </DrawerSection>

      <DrawerSection title="Events">
        {detail.events.length === 0 ? (
          <p className="text-[12px] font-semibold text-slate-400">{COPY.modelOps.eventsEmpty}</p>
        ) : (
          <ul className="space-y-1.5">
            {detail.events.map((e, i) => (
              <li
                key={`${e.at}-${e.action}-${i}`}
                className="flex flex-wrap items-baseline gap-2 border-b border-plane-50 pb-1.5 text-[12px] font-semibold text-slate-600 last:border-b-0"
              >
                <MonoCode>{e.at || "—"}</MonoCode>
                <span className="font-bold text-ink">{e.action}</span>
                {e.actor ? <span className="text-slate-400">{e.actor}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </DrawerSection>
    </div>
  );
}
