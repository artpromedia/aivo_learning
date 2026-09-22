// Server-renderable, stateless. Client islands and vitest may import freely.
import type { ReactNode } from "react";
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
      className={cn("min-w-0 rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm", className)}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 id={`${id}-heading`} className="font-heading text-[15px] font-semibold text-ink">
            {title}
          </h2>
          {subtitle ? <p className="mt-0.5 text-[12px] font-semibold text-slate-400">{subtitle}</p> : null}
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
      <dt className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">{label}</dt>
      <dd className="mt-0.5 min-w-0 break-words text-[13px] font-bold text-ink" title={title}>
        {value == null ? (
          <UnknownValue note={unknownNote} />
        ) : mono ? (
          <MonoCode className="text-[12px] text-ink" title={title}>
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
  return (
    <span className="text-[12.5px] font-semibold text-slate-400" title={note ?? "Not carried by the DTO"}>
      unknown{note ? <span className="font-medium"> · {note}</span> : null}
    </span>
  );
}

/** A digest / id chip with the full identity in the title (copyable). */
export function DigestChip({ digest, label }: { digest: string | null; label?: string }) {
  if (!digest) return <UnknownValue note={label ? `${label} not recorded` : "not recorded"} />;
  return (
    <MonoCode className="text-[12px] text-ink" title={digest}>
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
  emptyNote = "No evidence items carried by the DTO.",
}: {
  items: OperatorEvidenceItem[];
  observedAt: string | null;
  emptyNote?: string;
}) {
  if (items.length === 0) return <p className="text-[12px] font-semibold text-slate-400">{emptyNote}</p>;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Evidence provenance">
      {items.map((e, i) => {
        const age = secondsBetween(e.asOf, observedAt);
        return (
          <li key={`${e.name}-${i}`} className="inline-flex flex-col gap-0.5" data-evidence={e.name} data-evidence-state={e.state}>
            <IntelBadge tone={EVIDENCE_TONE[e.state]} title={e.provenance ?? "no provenance recorded"}>
              {e.name} · {e.state}
            </IntelBadge>
            <span className="pl-1 text-[10.5px] font-semibold text-slate-400">
              {e.provenance ? <MonoCode title={e.provenance}>{shortDigest(e.provenance, 24)}</MonoCode> : "no provenance"}
              {" · "}
              {e.asOf ? `${fmtUtc(e.asOf)} (${ageLabel(age)} before read)` : "undated"}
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
  return (
    <div className="min-w-0">
      <pre
        aria-label={label ?? "Operator command"}
        className="mt-1 max-w-full overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-slate-900 px-3 py-2 font-mono text-[11px] leading-snug text-slate-100"
      >
        <code>{command}</code>
      </pre>
      {runbook ? (
        <div className="mt-0.5 text-[11px] font-semibold text-slate-400">
          Runbook <MonoCode>{runbook}</MonoCode>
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
  const c = detail.candidate;
  const baseApproval = detail.base?.approvalStatusKnown ? detail.base?.approvalStatus ?? "unknown" : null;
  const baseTone: IntelTone = baseApproval === "approved" ? "ok" : baseApproval == null ? "neutral" : "warn";
  return (
    <ExecutionPanel
      id="identity"
      title="Admitted identities"
      subtitle="Model, image, data and source identities from campaign-detail/1 — digests, never labels."
      badges={
        <>
          {detail.jobKind ? <IntelBadge tone="neutral">{detail.jobKind}</IntelBadge> : null}
          {detail.track ? <IntelBadge tone="neutral">{detail.track}</IntelBadge> : null}
        </>
      }
    >
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Fact label="Campaign" value={detail.id} mono title={detail.id} />
        <Fact label="Family · version" value={`${detail.familyMember ?? "unknown"} · ${detail.modelVersion ?? "unknown"}`} />
        <Fact
          label="Base model"
          value={
            detail.base ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <MonoCode className="text-[12px] text-ink" title={detail.base.registryId ?? undefined}>
                  {detail.base.modelRef ?? detail.base.registryId ?? "unknown ref"}
                </MonoCode>
                <IntelBadge tone={baseTone} title="Base-model registry evaluation state (typed field)">
                  approval · {baseApproval ?? "unknown"}
                </IntelBadge>
              </span>
            ) : null
          }
          unknownNote="no base block in the DTO (track-b or pre-migration row)"
        />
        <Fact label="Base weights digest" value={<DigestChip digest={c?.baseWeightsDigest ?? null} label="base weights" />} />
        <Fact label="Adapter digest" value={<DigestChip digest={c?.adapterDigest ?? null} label="adapter" />} />
        <Fact label="Candidate bundle digest" value={<DigestChip digest={c?.bundleDigest ?? null} label="bundle" />} />
        <Fact label="Tokenizer digest" value={<DigestChip digest={c?.tokenizerDigest ?? null} label="tokenizer" />} />
        <Fact label="Runtime image digest" value={<DigestChip digest={c?.imageDigest ?? null} label="image" />} />
        <Fact
          label="Remote verification"
          value={c?.remoteVerifiedAt ? fmtUtc(c.remoteVerifiedAt) : null}
          unknownNote="artifacts not read back from the remote store"
        />
        <Fact label="Source sha" value={c?.sourceSha ?? detail.config.codeSha ?? null} mono unknownNote="code sha not recorded" />
        <Fact label="Config digest" value={<DigestChip digest={detail.config.configDigest} label="config" />} />
        <Fact
          label="Recipe"
          value={c?.recipeId ? `${c.recipeId} @ ${c.recipeVersion ?? "unknown version"}` : null}
          unknownNote="recipe is bound at candidate export"
        />
        <Fact label="Eval suite pin" value={detail.config.evalSuiteVersion ?? c?.evaluation.suiteVersion ?? null} mono unknownNote="no suite pin" />
      </dl>

      <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Dataset release · manifests</h3>
      <div className="mt-1.5 text-[12.5px] font-semibold text-slate-600">
        <MonoCode className="text-ink">{detail.dataset.releaseId ?? "release id unknown"}</MonoCode>
        {detail.dataset.dataOrigins.length ? (
          <span className="ml-2 inline-flex flex-wrap gap-1">
            {detail.dataset.dataOrigins.map((o) => (
              <IntelBadge key={o} tone={o === "synthetic" ? "warn" : "info"} title="Data origin class of the admitted manifests">
                data · {o}
              </IntelBadge>
            ))}
          </span>
        ) : null}
      </div>
      {detail.manifests.length === 0 ? (
        <p className="mt-1.5 text-[12px] font-semibold text-slate-400">
          {detail.dataset.manifestIds.length
            ? `${detail.dataset.manifestIds.length} manifest id(s) bound; manifest rows not expanded by the DTO.`
            : "No manifest bound — the campaign cannot run without an approved manifest digest."}
        </p>
      ) : (
        <ul className="mt-1.5 space-y-1">
          {detail.manifests.map((m, i) => (
            <li key={`${m.manifestId ?? i}`} className="text-[12px] font-semibold text-slate-600">
              <MonoCode className="text-ink" title={m.manifestId ?? undefined}>
                {m.datasetName ?? "dataset"} {m.version ?? ""}
              </MonoCode>
              {" · "}
              {m.role ?? "role unknown"} · {m.dataOrigin ?? "origin unknown"} ·{" "}
              <DigestChip digest={m.manifestDigest} label="manifest digest" />
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Approvals (actor ids, never names)</h3>
      <dl className="mt-1.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Fact label="Created by" value={detail.approvals.createdBy} mono unknownNote="author unrecorded" />
        <Fact
          label="Approved"
          value={detail.approvals.approvedBy ? `${detail.approvals.approvedBy} · ${fmtUtc(detail.approvals.approvedAt)}` : null}
          mono
          unknownNote="not yet approved"
        />
        <Fact label="Qualified by" value={detail.approvals.qualifiedBy} mono unknownNote="no qualification decision" />
      </dl>
    </ExecutionPanel>
  );
}
