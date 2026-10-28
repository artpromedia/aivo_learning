"use client";

/**
 * One committed agent draft (`sped_agent_drafts`, wave-5 C6) — the durable
 * entity a typed Save-draft action created. Renders the STORED validated
 * content verbatim (segments + proposal), bound to the exact plan version it
 * was drafted against. A draft is NON-AUTHORITATIVE workspace material:
 * nothing here activates a version or touches the legal record, and the
 * page says so.
 */
import * as React from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import {
  getAgentDraft,
  isCanonicalNotEnabled,
  listPlanVersions,
  type AgentDraftWire,
  type CanonicalVersionSummaryWire,
} from "@/lib/api/iepCanonical";
import { useLearnerNames } from "@/lib/api/useLearnerNames";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { NotEnabledState } from "./NotEnabledState";
import { ProvenancePill } from "./ProvenancePill";
import { Pill } from "./Pill";
import { VersionBanner } from "./VersionBanner";
import { CITATION_CAVEAT } from "./AgentResponseCard";
import { AGENT_MODE_LABELS, PROVENANCE_META } from "./tokens";

export function AgentDraftView({ learnerId, draftId }: { learnerId: string; draftId: string }) {
  const [boot, setBoot] = React.useState<"loading" | "ready" | "not_enabled" | "error">("loading");
  const [bootError, setBootError] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState<AgentDraftWire | null>(null);
  const [baseVersion, setBaseVersion] = React.useState<CanonicalVersionSummaryWire | null>(null);
  const nameFor = useLearnerNames(React.useMemo(() => [learnerId], [learnerId]));
  const learnerName = nameFor(learnerId);
  const backHref = `/learners/${encodeURIComponent(learnerId)}/iep`;

  const load = React.useCallback(() => {
    let alive = true;
    setBoot("loading");
    void (async () => {
      const result = await getAgentDraft(draftId);
      if (!alive) return;
      if (result.status !== "success" || !result.data) {
        if (isCanonicalNotEnabled(result.error)) return setBoot("not_enabled");
        setBootError(result.error?.message ?? "Could not load this draft.");
        return setBoot("error");
      }
      setDraft(result.data);
      const versions = await listPlanVersions(result.data.planId);
      if (!alive) return;
      if (versions.status === "success") {
        setBaseVersion((versions.data ?? []).find((v) => v.id === result.data!.baseVersionId) ?? null);
      }
      setBoot("ready");
    })();
    return () => {
      alive = false;
    };
  }, [draftId]);

  React.useEffect(() => load(), [load]);

  if (boot === "loading") return <div className="p-7"><Loading label="Loading saved draft…" /></div>;
  if (boot === "not_enabled") return <NotEnabledState backHref={backHref} backLabel="Back to IEP overview" />;
  if (boot === "error") {
    return (
      <div className="p-7">
        <ErrorState title="Could not load the saved draft" body={bootError ?? undefined} onRetry={load} />
      </div>
    );
  }
  if (!draft) return null;

  const anyCites = draft.segments.some((seg) => seg.cites.length > 0);

  return (
    <div className="mx-auto flex max-w-[860px] flex-col gap-4 p-5">
      <div className="flex items-center gap-2">
        <Link href={backHref} className="inline-flex min-h-[44px] items-center gap-1 text-[12.5px] font-extrabold text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2">
          <ChevronLeft className="size-4" aria-hidden /> Back to IEP overview
        </Link>
      </div>

      {/* Learner identity + plan version — mandatory on every RT D2 screen. */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="font-heading text-xl font-bold text-ink">{draft.title}</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            {learnerName ?? "Learner"} · saved agent draft · {AGENT_MODE_LABELS[draft.mode] ?? draft.mode}
          </p>
        </div>
        <Pill visual={PROVENANCE_META.ai_proposal} />
      </div>

      {baseVersion ? (
        <VersionBanner
          state={baseVersion.state}
          versionNumber={baseVersion.versionNumber}
          effectiveStart={baseVersion.effectiveStart}
          effectiveEnd={baseVersion.effectiveEnd}
        />
      ) : (
        <p className="text-[12.5px] font-bold text-muted">
          Drafted against version {draft.baseVersionId.slice(0, 8)}… (version detail unavailable in this view).
        </p>
      )}

      <div role="note" className="rounded-input border border-default bg-surface px-3.5 py-2.5 text-[12.5px] font-bold text-ink-2">
        This is saved workspace material — it never changes the active IEP by itself. The IEP team
        decides through the formal process.
      </div>

      {draft.segments.length > 0 && (
        <div className="rounded-input border border-default bg-card p-3.5">
          <ul className="space-y-3">
            {draft.segments.map((seg, i) => (
              <li key={i}>
                <p className="text-[13.5px] leading-relaxed text-ink">{seg.text}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <ProvenancePill label={seg.label} citeCount={seg.cites.length} material={seg.material} />
                  {seg.cites.map((c, ci) => (
                    <span key={ci} className="rounded-pill border border-default px-2 py-0.5 text-[11px] font-extrabold text-muted">
                      {c.kind.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          {anyCites && (
            <p className="mt-3 border-t border-default pt-2.5 text-[12px] leading-relaxed text-muted">{CITATION_CAVEAT}</p>
          )}
        </div>
      )}

      {draft.proposal && (
        <div className="rounded-input border border-violet-200 bg-brand-wash p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13.5px] font-extrabold text-violet-600">{draft.proposal.title}</h2>
            <Pill visual={{ glyph: "✦", label: draft.proposal.materiality === "material" ? "Material" : "Minor", text: "#7C3AED", bg: "#FFFFFF" }} />
          </div>
          <dl className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted">Current</dt>
              <dd className="text-[13px] font-semibold text-ink line-through decoration-2">{draft.proposal.current}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted">Proposed</dt>
              <dd className="text-[13px] font-bold text-ink">{draft.proposal.proposed}</dd>
            </div>
          </dl>
          <p className="mt-2 text-[12.5px] text-ink-2">{draft.proposal.impact}</p>
          <p className="mt-1.5 text-[11.5px] font-bold text-violet-600">Nothing is applied — this is a proposal for the team to decide.</p>
        </div>
      )}

      <p className="text-[11.5px] text-muted">
        Saved {draft.createdAt.slice(0, 10)} · content hash <span className="font-mono">{draft.contentHash.slice(0, 8)}</span> —
        the stored validated response, byte for byte.
      </p>
    </div>
  );
}
