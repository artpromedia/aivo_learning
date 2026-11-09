// Server-renderable, stateless. Client islands and vitest may import freely.
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import type { CampaignDetailRow, OperatorEvidenceItem } from "@/lib/platform-api/operator-status";
import { EVIDENCE_TONE, ageLabel, fmtUtc, secondsBetween, shortDigest } from "./tokens";
import { cn } from "@/lib/cn";

// ---------------------------------------------------------------------------
// Shared panel chrome for the execution detail view (the other panels import
// these — one card shape, one fact shape, one evidence chip, one command
// block, so the eight panels read as one surface).
// ---------------------------------------------------------------------------

/** One labelled region of the execution detail — `aria-labelledby` wired. */
export function ExecutionPanel({
  id,
  title,
  subtitle,
  badges,
  children,
  className,
}: {
  id: string;
  title: string;
  subtitle?: string;
  badges?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-labelledby={`${id}-heading`}
      data-execution-panel={id}
      className={cn("min-w-0 rounded-lg border border-plane-200 bg-white p-5 ", className)}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 id={`${id}-heading`} className="font-heading text-base font-semibold text-ink">
            {title}
          </h2>
          {subtitle ? <p className="mt-0.5 text-xs font-semibold text-slate-500">{subtitle}</p> : null}
        </div>
        {badges ? <div className="flex flex-wrap items-center gap-1.5">{badges}</div> : null}
      </header>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** A definition-list fact. `value` null renders the explicit unknown state. */
export function Fact({
  label,
  value,
  mono,
  title,
  unknownNote,
  className,
}: {
  label: string;
  value: ReactNode | null;
  mono?: boolean;
  title?: string;
  /** Why the value is unknown (its provenance) — never a blank. */
  unknownNote?: string;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-xs font-extrabold text-slate-500">{label}</dt>
      <dd className="mt-0.5 min-w-0 break-words text-sm font-bold text-ink" title={title}>
        {value == null ? (
          <UnknownValue note={unknownNote} />
        ) : mono ? (
          <MonoCode className="text-xs text-ink" title={title}>
            {value}
          </MonoCode>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

/** The explicit unknown — a state with provenance, never a blank or a zero. */
export function UnknownValue({ note }: { note?: string }) {
  const t = useTranslations("platformB.intelExecution.shared");
  return (
    <span className="text-xs font-semibold text-slate-500" title={note ?? t("notCarried")}>
      {t("unknown")}{note ? <span className="font-medium"> · {note}</span> : null}
    </span>
  );
}

/** A digest / id chip with the full identity in the title (copyable). */
export function DigestChip({ digest, label }: { digest: string | null; label?: string }) {
  const t = useTranslations("platformB.intelExecution.shared");
  if (!digest) return <UnknownValue note={label ? t("labelNotRecorded", { label }) : t("notRecorded")} />;
  return (
    <MonoCode className="text-xs text-ink" title={digest}>
      {shortDigest(digest)}
    </MonoCode>
  );
}

/**
 * Evidence chips — state + provenance + timestamp + age relative to the DTO's
 * observedAt. `synthetic` and `stale` are amber, `missing` grey: never green.
 */
export function EvidenceChips({
  items,
  observedAt,
  emptyNote,
}: {
  items: OperatorEvidenceItem[];
  observedAt: string | null;
  emptyNote?: string;
}) {
  const t = useTranslations("platformB.intelExecution.shared");
  if (items.length === 0) return <p className="text-xs font-semibold text-slate-500">{emptyNote ?? t("noEvidence")}</p>;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={t("evidenceProvenance")}>
      {items.map((e, i) => {
        const age = secondsBetween(e.asOf, observedAt);
        return (
          <li key={`${e.name}-${i}`} className="inline-flex flex-col gap-0.5" data-evidence={e.name} data-evidence-state={e.state}>
            <IntelBadge tone={EVIDENCE_TONE[e.state]} title={e.provenance ?? t("noProvenanceRecorded")}>
              {e.name} · {e.state}
            </IntelBadge>
            <span className="pl-1 text-xs font-semibold text-slate-500">
              {e.provenance ? <MonoCode title={e.provenance}>{shortDigest(e.provenance, 24)}</MonoCode> : t("noProvenance")}
              {" · "}
              {e.asOf ? t("asOfBeforeRead", { at: fmtUtc(e.asOf), age: ageLabel(age) }) : t("undated")}
              {e.note ? ` · ${e.note}` : ""}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** The copyable command block every CLI-only entry uses (verbatim command). */
export function CommandBlock({ command, runbook, label }: { command: string; runbook?: string | null; label?: string }) {
  const t = useTranslations("platformB.intelExecution.shared");
  return (
    <div className="min-w-0">
      <pre
        aria-label={label ?? t("operatorCommand")}
        className="mt-1 max-w-full overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-slate-900 px-3 py-2 font-mono text-xs leading-snug text-slate-100"
      >
        <code>{command}</code>
      </pre>
      {runbook ? (
        <div className="mt-0.5 text-xs font-semibold text-slate-500">
          {t("runbook")} <MonoCode>{runbook}</MonoCode>
        </div>
      ) : null}
    </div>
  );
}

export function ToneDot({ tone }: { tone: IntelTone }) {
  const dot: Record<IntelTone, string> = {
    ok: "bg-emerald-500",
    warn: "bg-amber-500",
    danger: "bg-red-500",
    neutral: "bg-slate-400",
    info: "bg-sky-500",
    violet: "bg-aivo-primary",
  };
  return <span className={cn("inline-block h-2 w-2 shrink-0 rounded-full", dot[tone])} aria-hidden />;
}

// ---------------------------------------------------------------------------
// Identity panel — admitted model / image / data / source identities
// ---------------------------------------------------------------------------

/**
 * Every identity the campaign is bound to, as the DTO carries it: the base
 * model (registry id + approval), the candidate's artifact digests (bundle,
 * adapter, base weights, tokenizer, image) with their remote-verification
 * instant, the pinned config / code / recipe, and the dataset release with
 * its manifests. Digests are MonoCode with the full value in the title; a
 * missing identity renders as unknown with the reason, never as a blank.
 */
export function IdentityPanel({ detail }: { detail: CampaignDetailRow }) {
  const t = useTranslations("platformB.intelExecution.identity");
  const c = detail.candidate;
  const baseApproval = detail.base?.approvalStatusKnown ? detail.base?.approvalStatus ?? "unknown" : null;
  const baseTone: IntelTone = baseApproval === "approved" ? "ok" : baseApproval == null ? "neutral" : "warn";
  return (
    <ExecutionPanel
      id="identity"
      title={t("title")}
      subtitle={t("subtitle")}
      badges={
        <>
          {detail.jobKind ? <IntelBadge tone="neutral">{detail.jobKind}</IntelBadge> : null}
          {detail.track ? <IntelBadge tone="neutral">{detail.track}</IntelBadge> : null}
        </>
      }
    >
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Fact label={t("campaign")} value={detail.id} mono title={detail.id} />
        <Fact label={t("familyVersion")} value={`${detail.familyMember ?? t("unknown")} · ${detail.modelVersion ?? t("unknown")}`} />
        <Fact
          label={t("baseModel")}
          value={
            detail.base ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <MonoCode className="text-xs text-ink" title={detail.base.registryId ?? undefined}>
                  {detail.base.modelRef ?? detail.base.registryId ?? t("unknownRef")}
                </MonoCode>
                <IntelBadge tone={baseTone} title={t("baseApprovalTitle")}>
                  {t("approvalBadge", { state: baseApproval ?? t("unknown") })}
                </IntelBadge>
              </span>
            ) : null
          }
          unknownNote={t("noBase")}
        />
        <Fact label={t("baseWeightsDigest")} value={<DigestChip digest={c?.baseWeightsDigest ?? null} label={t("baseWeights")} />} />
        <Fact label={t("adapterDigest")} value={<DigestChip digest={c?.adapterDigest ?? null} label={t("adapter")} />} />
        <Fact label={t("bundleDigest")} value={<DigestChip digest={c?.bundleDigest ?? null} label={t("bundle")} />} />
        <Fact label={t("tokenizerDigest")} value={<DigestChip digest={c?.tokenizerDigest ?? null} label={t("tokenizer")} />} />
        <Fact label={t("imageDigest")} value={<DigestChip digest={c?.imageDigest ?? null} label={t("image")} />} />
        <Fact
          label={t("remoteVerification")}
          value={c?.remoteVerifiedAt ? fmtUtc(c.remoteVerifiedAt) : null}
          unknownNote={t("notReadBack")}
        />
        <Fact label={t("sourceSha")} value={c?.sourceSha ?? detail.config.codeSha ?? null} mono unknownNote={t("noCodeSha")} />
        <Fact label={t("configDigest")} value={<DigestChip digest={detail.config.configDigest} label={t("config")} />} />
        <Fact
          label={t("recipe")}
          value={c?.recipeId ? `${c.recipeId} @ ${c.recipeVersion ?? t("unknownVersion")}` : null}
          unknownNote={t("recipeAtExport")}
        />
        <Fact label={t("evalSuitePin")} value={detail.config.evalSuiteVersion ?? c?.evaluation.suiteVersion ?? null} mono unknownNote={t("noSuitePin")} />
      </dl>

      <h3 className="mt-4 text-xs font-extrabold text-slate-500">{t("datasetHeading")}</h3>
      <div className="mt-1.5 text-xs font-semibold text-slate-600">
        <MonoCode className="text-ink">{detail.dataset.releaseId ?? t("releaseIdUnknown")}</MonoCode>
        {detail.dataset.dataOrigins.length ? (
          <span className="ml-2 inline-flex flex-wrap gap-1">
            {detail.dataset.dataOrigins.map((o) => (
              <IntelBadge key={o} tone={o === "synthetic" ? "warn" : "info"} title={t("dataOriginTitle")}>
                {t("dataBadge", { origin: o })}
              </IntelBadge>
            ))}
          </span>
        ) : null}
      </div>
      {detail.manifests.length === 0 ? (
        <p className="mt-1.5 text-xs font-semibold text-slate-500">
          {detail.dataset.manifestIds.length
            ? t("manifestIdsBound", { count: detail.dataset.manifestIds.length })
            : t("noManifest")}
        </p>
      ) : (
        <ul className="mt-1.5 space-y-1">
          {detail.manifests.map((m, i) => (
            <li key={`${m.manifestId ?? i}`} className="text-xs font-semibold text-slate-600">
              <MonoCode className="text-ink" title={m.manifestId ?? undefined}>
                {m.datasetName ?? t("dataset")} {m.version ?? ""}
              </MonoCode>
              {" · "}
              {m.role ?? t("roleUnknown")} · {m.dataOrigin ?? t("originUnknown")} ·{" "}
              <DigestChip digest={m.manifestDigest} label={t("manifestDigest")} />
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-4 text-xs font-extrabold text-slate-500">{t("approvalsHeading")}</h3>
      <dl className="mt-1.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Fact label={t("createdBy")} value={detail.approvals.createdBy} mono unknownNote={t("authorUnrecorded")} />
        <Fact
          label={t("approved")}
          value={detail.approvals.approvedBy ? `${detail.approvals.approvedBy} · ${fmtUtc(detail.approvals.approvedAt)}` : null}
          mono
          unknownNote={t("notApproved")}
        />
        <Fact label={t("qualifiedBy")} value={detail.approvals.qualifiedBy} mono unknownNote={t("noQualification")} />
      </dl>
    </ExecutionPanel>
  );
}
