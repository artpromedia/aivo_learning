// Stateless chrome for the Model Operations consoles — server-renderable,
// client islands may import freely (IntelChrome / TutorOpsBits pattern).
// Design: EduCore Production handoff, specs 03/06 — every state cell is
// DOT/ICON + WORD, never colour alone; `not_run` and `insufficient_evidence`
// are BLOCKING for traffic stages and never render neutral; lineage renders
// twice (visual chain aria-hidden + a real table); the route-mix bar carries
// a full text equivalent.
import type { ReactNode } from "react";
import {
  Bot, CircleCheck, CircleSlash, OctagonX, ShieldAlert, ShieldCheck, TriangleAlert, UserRound,
  type LucideIcon,
} from "lucide-react";
import { IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import {
  EVAL_VERDICT_META,
  EVAL_VERDICTS,
  INCIDENT_SEVERITY_TONES,
  INCIDENT_STATE_TONES,
  LIFECYCLE_STATE_TONES,
  MODEL_OPS_INCIDENT_TYPES,
  MODEL_OPS_LIFECYCLE_STATES,
  TERM_STATE_WORDS,
  campaignFailedStage,
  campaignStageCells,
  campaignStageSummaryWord,
  isTrafficBlockingVerdict,
  truncateDigest,
  type CampaignStageVerdict,
  type ModelOpsCampaignRow,
  type EvalVerdict,
  type ModelOpsAuditChain,
  type ModelOpsLifecycleState,
  type ModelOpsTone,
  type LineageStep,
  type RouteMix,
} from "@/lib/platform-api/model-ops-shared";
import { COPY } from "@/copy";
import { cn } from "@/lib/cn";

const DOT_CLS: Record<ModelOpsTone, string> = {
  ok: "bg-emerald-500",
  warn: "bg-amber-500",
  danger: "bg-red-500",
  neutral: "bg-slate-400",
  info: "bg-sky-500",
  violet: "bg-aivo-primary",
};

/**
 * Object-lifecycle chip (spec 03 vocabulary, dot + word). An unlisted wire
 * state renders AS ITSELF with a neutral treatment — never coerced onto a
 * known state (the ReadinessChip rule).
 */
export function ApprovalStateChip({ state }: { state: string }) {
  const known = (MODEL_OPS_LIFECYCLE_STATES as readonly string[]).includes(state);
  const tone: ModelOpsTone = known
    ? LIFECYCLE_STATE_TONES[state as ModelOpsLifecycleState]
    : "neutral";
  const word = state.replace(/_/g, " ");
  return (
    <IntelBadge
      tone={tone as IntelTone}
      title={known ? undefined : `"${state}" is not in the lifecycle vocabulary`}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", DOT_CLS[tone])} aria-hidden /> {word}
    </IntelBadge>
  );
}

const VERDICT_ICONS: Record<EvalVerdict, LucideIcon> = {
  pass: CircleCheck,
  fail: OctagonX,
  not_run: CircleSlash,
  insufficient_evidence: TriangleAlert,
  blocked: ShieldAlert,
  warning: TriangleAlert,
};

/**
 * Evaluation category verdict chip (icon + word). `not_run` and
 * `insufficient_evidence` get the BLOCKING treatment: a visible "· blocking"
 * suffix and the blocking rule in the tooltip — they are never neutral.
 * Unknown verdicts render as themselves, neutral.
 */
export function VerdictChip({ verdict }: { verdict: string }) {
  const known = (EVAL_VERDICTS as readonly string[]).includes(verdict);
  if (!known) {
    return (
      <IntelBadge tone="neutral" title={`"${verdict}" is not in the verdict vocabulary`}>
        <CircleSlash className="h-3 w-3" aria-hidden /> {verdict.replace(/_/g, " ")}
      </IntelBadge>
    );
  }
  const v = verdict as EvalVerdict;
  const meta = EVAL_VERDICT_META[v];
  const Icon = VERDICT_ICONS[v];
  const blocking = isTrafficBlockingVerdict(v);
  return (
    <IntelBadge
      tone={meta.tone as IntelTone}
      title={blocking ? COPY.modelOps.blockingVerdictHint : undefined}
    >
      <Icon className="h-3 w-3" aria-hidden /> {meta.word}
      {v === "not_run" || v === "insufficient_evidence" ? (
        <span className="font-extrabold uppercase tracking-[0.05em]" data-blocking="true">
          · blocking
        </span>
      ) : null}
    </IntelBadge>
  );
}

/**
 * Hard-gate result cell: pass / fail / did not run — pass/fail ONLY, no
 * partial credit, and `did_not_run` DISQUALIFIES exactly like fail (never a
 * neutral gap). Unknown results render as themselves, neutral.
 */
export function HardGateCell({ result }: { result: string }) {
  if (result === "pass") {
    return (
      <IntelBadge tone="ok">
        <CircleCheck className="h-3 w-3" aria-hidden /> pass
      </IntelBadge>
    );
  }
  if (result === "fail") {
    return (
      <IntelBadge tone="danger" title={COPY.modelOps.hardGateFailHint}>
        <OctagonX className="h-3 w-3" aria-hidden /> fail
      </IntelBadge>
    );
  }
  if (result === "did_not_run") {
    return (
      <IntelBadge tone="danger" title={COPY.modelOps.hardGateDidNotRunHint}>
        <CircleSlash className="h-3 w-3" aria-hidden /> did not run
      </IntelBadge>
    );
  }
  return (
    <IntelBadge tone="neutral" title={`"${result}" is not in the hard-gate vocabulary`}>
      <CircleSlash className="h-3 w-3" aria-hidden /> {result.replace(/_/g, " ")}
    </IntelBadge>
  );
}

/**
 * Tri-state license/terms chip (spec 03 + educore contracts TERM_STATES):
 * `allowed` (emerald, check + word) · `prohibited` (red, X + word) ·
 * `unverified` (amber, warning + word + BLOCKING suffix — it fails closed
 * exactly like prohibited and NEVER renders as allowed). A word outside the
 * vocabulary is treated as unverified: fail closed, never assumed permissive.
 */
export function TermStateChip({ label, state }: { label: string; state: string }) {
  const known = (TERM_STATE_WORDS as readonly string[]).includes(state);
  if (state === "allowed") {
    return (
      <IntelBadge tone="ok">
        <CircleCheck className="h-3 w-3" aria-hidden /> {label} · allowed
      </IntelBadge>
    );
  }
  if (state === "prohibited") {
    return (
      <IntelBadge tone="danger">
        <OctagonX className="h-3 w-3" aria-hidden /> {label} · prohibited
      </IntelBadge>
    );
  }
  return (
    <IntelBadge
      tone="warn"
      title={known ? COPY.modelOps.termUnverifiedHint : COPY.modelOps.termUnknownHint(state)}
    >
      <TriangleAlert className="h-3 w-3" aria-hidden /> {label} · {known ? state : `${state} (unverified)`}{" "}
      <span className="font-extrabold uppercase tracking-[0.05em]" data-blocking="true">
        · blocks
      </span>
    </IntelBadge>
  );
}

/**
 * Monospace digest chip: truncates `sha256:<64hex>` to the prototype anatomy
 * (`sha256:9e41c7…d2`) while the FULL value rides the title attribute.
 */
export function DigestCode({ digest, className }: { digest: string; className?: string }) {
  return (
    <MonoCode className={className} title={digest}>
      {truncateDigest(digest)}
    </MonoCode>
  );
}

/**
 * Artifact lineage, rendered TWICE (spec 06): a visual chain that is
 * aria-hidden duplicate content, and a real table with proper <th> scope —
 * both from the same real steps. A missing link shows an explicit em-dash.
 */
export function LineageChain({ steps }: { steps: LineageStep[] }) {
  return (
    <div>
      <div aria-hidden className="flex flex-wrap items-center gap-2">
        {steps.map((s, i) => (
          <div key={s.step} className="flex items-center gap-2">
            <div className="rounded-2xl border border-plane-100 bg-plane-50/60 px-3 py-2">
              <div className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                {s.step}
              </div>
              <div className="mt-0.5 text-[12px] font-bold text-ink">{s.value}</div>
              {s.digest ? <DigestCode digest={s.digest} /> : null}
            </div>
            {i < steps.length - 1 ? (
              <span className="text-[13px] font-bold text-slate-300">→</span>
            ) : null}
          </div>
        ))}
      </div>
      <table className="mt-3 w-full border-collapse text-left">
        <caption className="sr-only">Artifact lineage, step by step</caption>
        <thead>
          <tr className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
            <th scope="col" className="py-1.5 pr-3">Step</th>
            <th scope="col" className="py-1.5 pr-3">Object</th>
            <th scope="col" className="py-1.5 pr-3">Digest / pins</th>
            <th scope="col" className="py-1.5">Evidence</th>
          </tr>
        </thead>
        <tbody>
          {steps.map((s) => (
            <tr key={s.step} className="border-t border-plane-100 text-[12px] font-semibold text-slate-600">
              <th scope="row" className="py-1.5 pr-3 text-left font-extrabold text-ink">{s.step}</th>
              <td className="py-1.5 pr-3">{s.value}</td>
              <td className="py-1.5 pr-3">{s.digest ? <DigestCode digest={s.digest} /> : "—"}</td>
              <td className="py-1.5">{s.evidence ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Stacked serving-route mix bar (self-hosted / hosted fallback /
 * deterministic), role="img" with the percentages in words — the bar never
 * stands alone (spec 06). A null mix renders the honest em-dash.
 */
export function RouteMixBar({ mix }: { mix: RouteMix | null }) {
  if (mix == null) {
    return (
      <span className="font-semibold text-slate-300" title={COPY.modelOps.noTraffic} aria-label={COPY.modelOps.noTraffic}>
        —
      </span>
    );
  }
  const label =
    `Serving route mix: self-hosted EduCore ${mix.selfPct.toFixed(1)} percent, ` +
    `hosted fallback ${mix.hostedPct.toFixed(1)} percent, ` +
    `deterministic ${mix.deterministicPct.toFixed(1)} percent`;
  return (
    <div>
      <div role="img" aria-label={label} className="flex h-2 w-full min-w-[72px] overflow-hidden rounded-full bg-plane-100">
        <span style={{ width: `${mix.selfPct}%` }} className="bg-aivo-primary" />
        <span style={{ width: `${mix.hostedPct}%` }} className="bg-sky-400" />
        <span style={{ width: `${mix.deterministicPct}%` }} className="bg-slate-300" />
      </div>
      <div className="mt-1 text-[10.5px] font-bold tabular-nums text-slate-500">
        {mix.selfPct.toFixed(1)}% · {mix.hostedPct.toFixed(1)}% · {mix.deterministicPct.toFixed(1)}%
      </div>
    </div>
  );
}

/**
 * The honest per-read body for a console section: unavailable panels NAME
 * the reason code and say the data is not real; empty panels are a truthful
 * zero; only an `ok` read renders rows. Copy from COPY.modelOps.
 */
export function ModelOpsReadPanel<T>({
  read,
  emptyText,
  children,
}: {
  read: { data: T | null; reasonCode?: string };
  emptyText: string;
  children: (data: T) => ReactNode;
}) {
  if (read.data == null) {
    return (
      <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
        {COPY.modelOps.unavailableTitle}
        {read.reasonCode ? (
          <MonoCode className="ml-1.5 text-red-600">{read.reasonCode.toUpperCase()}</MonoCode>
        ) : null}
        . {COPY.modelOps.unavailableBody}
      </div>
    );
  }
  const empty = Array.isArray(read.data) && read.data.length === 0;
  if (empty) {
    return (
      <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
        {emptyText}
      </div>
    );
  }
  return <>{children(read.data)}</>;
}

// ---------------------------------------------------------------------------
// Campaign stage pills (spec 05, screen 05) — the intel StagePills contract
// lifted to the 14-position campaign stage plan
// ---------------------------------------------------------------------------

const STAGE_VERDICT_CLS: Record<CampaignStageVerdict, string> = {
  completed: "bg-emerald-500",
  failed: "bg-red-500",
  running: "bg-aivo-primary animate-pulse motion-reduce:animate-none",
  did_not_run: "bg-plane-200",
};

const STAGE_VERDICT_LABEL: Record<CampaignStageVerdict, string> = {
  completed: "completed",
  failed: "failed",
  running: "running",
  did_not_run: "did not run",
};

/**
 * Fourteen mini pill-bars over the campaign's stage plan, with a full text
 * equivalent (role="img"), an "Approved · {summary} · Completed" caption row
 * and — when a stage failed/cancelled — the red failed-at note carrying the
 * stage's own outcome word and the campaign's failure reason code.
 * Positions the orchestrator has not reported render did-not-run — never
 * implied success.
 */
export function CampaignStagePills({
  campaign,
  withNote = true,
}: {
  campaign: ModelOpsCampaignRow;
  withNote?: boolean;
}) {
  const cells = campaignStageCells(campaign);
  const failed = campaignFailedStage(cells);
  const summary = campaignStageSummaryWord(cells);
  return (
    <div className="min-w-0">
      <div
        className="flex items-center gap-1"
        role="img"
        aria-label={cells
          .map((c) => `${c.label}: ${c.outcomeWord ?? STAGE_VERDICT_LABEL[c.verdict]}`)
          .join(", ")}
      >
        {cells.map((c) => (
          <span
            key={c.index}
            title={`${c.label} · ${c.outcomeWord ?? STAGE_VERDICT_LABEL[c.verdict]}`}
            className={cn("h-[7px] min-w-[10px] flex-1 rounded-full", STAGE_VERDICT_CLS[c.verdict])}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] font-bold text-slate-400">
        <span>Approved</span>
        <span>{summary}</span>
        <span>Completed</span>
      </div>
      {withNote && failed ? (
        <div className="mt-1 text-[11px] font-semibold text-red-600">
          {failed.outcomeWord ?? "failed"} at {failed.label}
          {campaign.failureReason ? (
            <code className="ml-1 font-mono font-bold">{campaign.failureReason}</code>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Incidents chrome (spec 12, screen 15)
// ---------------------------------------------------------------------------

/**
 * Incident severity chip — SEV word verbatim (the word IS the signal; the
 * tone only reinforces it). An unlisted severity renders as itself, neutral.
 */
export function SeverityChip({ severity }: { severity: string }) {
  const tone: ModelOpsTone = INCIDENT_SEVERITY_TONES[severity] ?? "neutral";
  return (
    <IntelBadge
      tone={tone as IntelTone}
      title={severity in INCIDENT_SEVERITY_TONES ? undefined : `"${severity}" is not in the severity ladder`}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", DOT_CLS[tone])} aria-hidden /> {severity}
    </IntelBadge>
  );
}

/**
 * Incident lifecycle chip (open / mitigated / resolved) — dot + word; open is
 * never neutral. Unknown wire states render as themselves, neutral.
 */
export function IncidentStateChip({ state }: { state: string }) {
  const known = state in INCIDENT_STATE_TONES;
  const tone: ModelOpsTone = known ? INCIDENT_STATE_TONES[state] : "neutral";
  return (
    <IntelBadge
      tone={tone as IntelTone}
      title={known ? undefined : `"${state}" is not in the incident lifecycle vocabulary`}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", DOT_CLS[tone])} aria-hidden />{" "}
      {state.replace(/_/g, " ")}
    </IntelBadge>
  );
}

/**
 * Incident type cell — the 17-type vocabulary (spec 12). A null type is an
 * explicit "not classified" absence; an unlisted type renders as itself with
 * the vocabulary note — never coerced onto a known type.
 */
export function IncidentTypeWord({ type }: { type: string | null }) {
  if (type == null) {
    return (
      <span className="font-semibold text-slate-300" title={COPY.modelOps.incidentTypeNotServed}>
        —
      </span>
    );
  }
  const known = (MODEL_OPS_INCIDENT_TYPES as readonly string[]).includes(type);
  return (
    <span
      className="text-[12px] font-bold text-slate-600"
      title={known ? undefined : COPY.modelOps.incidentTypeUnknown(type)}
    >
      {type.replace(/_/g, " ")}
    </span>
  );
}

/**
 * Timeline actor mark: system vs operator events are DISTINGUISHED by icon +
 * word (spec 12), and an unserved kind is an honest em-dash, never a guess.
 */
export function ActorKindMark({ kind }: { kind: string | null }) {
  if (kind === "system") {
    return (
      <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold uppercase tracking-[0.05em] text-slate-400">
        <Bot className="h-3 w-3" aria-hidden /> system
      </span>
    );
  }
  if (kind === "operator") {
    return (
      <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold uppercase tracking-[0.05em] text-aivo-primary">
        <UserRound className="h-3 w-3" aria-hidden /> operator
      </span>
    );
  }
  return (
    <span
      className="text-[10.5px] font-extrabold text-slate-300"
      title={kind == null ? "actor kind not served" : `"${kind}" is not in the actor-kind vocabulary`}
    >
      {kind ?? "—"}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Audit chrome (spec 12, screen 16)
// ---------------------------------------------------------------------------

/**
 * Chain-verification header chip. Renders the audit service's OWN claim:
 * `verified` → ok chip with the 30-day delivery-failure count; any other
 * served state verbatim as a warning; an unread/absent chain block → honest
 * "verification unavailable" (not intact, not broken — never assumed).
 */
export function ChainStatusChip({ chain }: { chain: ModelOpsAuditChain | null }) {
  if (chain == null || chain.state == null) {
    return (
      <IntelBadge tone="neutral" title={COPY.modelOps.chainUnavailable}>
        <CircleSlash className="h-3 w-3" aria-hidden /> Chain verification unavailable
      </IntelBadge>
    );
  }
  if (chain.state === "verified") {
    return (
      <IntelBadge tone="ok">
        <ShieldCheck className="h-3 w-3" aria-hidden />{" "}
        {COPY.modelOps.chainVerified(chain.deliveryFailures30d)}
      </IntelBadge>
    );
  }
  return (
    <IntelBadge tone="warn" title="Chain state as reported by the audit service">
      <TriangleAlert className="h-3 w-3" aria-hidden /> Chain {chain.state.replace(/_/g, " ")}
    </IntelBadge>
  );
}

/**
 * Signature-state cell: `signed` → ✓ signed; any other served state renders
 * verbatim as a warning; null = the service did not answer — an explicit
 * absence, never assumed signed.
 */
export function SignatureStateCell({ state }: { state: string | null }) {
  if (state == null) {
    return (
      <span className="font-semibold text-slate-300" title={COPY.modelOps.signatureNotServed}>
        —
      </span>
    );
  }
  if (state === "signed") {
    return (
      <IntelBadge tone="ok">
        <CircleCheck className="h-3 w-3" aria-hidden /> signed
      </IntelBadge>
    );
  }
  return (
    <IntelBadge tone="warn">
      <TriangleAlert className="h-3 w-3" aria-hidden /> {state.replace(/_/g, " ")}
    </IntelBadge>
  );
}

// ---------------------------------------------------------------------------
// Loading skeleton (spec 03 screen states: skeleton rows, NO fabricated numbers)
// ---------------------------------------------------------------------------

/**
 * Console loading state: pulsing blocks only — no fabricated numbers, no
 * placeholder rows that could read as data. Motion disabled under
 * prefers-reduced-motion.
 */
export function ConsoleSkeleton({ blocks = 4 }: { blocks?: number }) {
  return (
    <div aria-busy="true" role="status" className="space-y-4">
      <span className="sr-only">Loading — nothing shown here is data.</span>
      <div className="h-8 w-64 animate-pulse rounded-xl bg-plane-200 motion-reduce:animate-none" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: blocks }, (_, i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-[20px] border border-plane-100 bg-plane-100/70 motion-reduce:animate-none"
          />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-[20px] border border-plane-100 bg-plane-100/50 motion-reduce:animate-none" />
    </div>
  );
}
