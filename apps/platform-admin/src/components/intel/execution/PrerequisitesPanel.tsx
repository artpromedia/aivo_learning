// Server-renderable, stateless.
import Link from "next/link";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import type { CampaignDetailRow, OperatorNextAction } from "@/lib/platform-api/operator-status";
import { CommandBlock, ExecutionPanel } from "./IdentityPanel";
import {
  OPERATOR_CLI_NOTES,
  OPERATOR_RUNBOOK,
  PREFLIGHT_INPUT_NAMES,
  PREREQ_TONE,
  REAL_ENV_BLOCKED_PREFIXES,
  cliVocabularyFor,
  fmtUtc,
  operatorCliCommand,
  splitCode,
  type OperatorCliStep,
  type PrerequisiteStatus,
} from "./tokens";

export type PrerequisiteNext =
  | { kind: "none" }
  | { kind: "console"; label: string; href: string }
  | { kind: "cli"; label: string; command: string; runbook: string | null; note?: string }
  | { kind: "human"; label: string; roles: string };

export interface Prerequisite {
  id: string;
  label: string;
  status: PrerequisiteStatus;
  detail: string;
  /** Where the fact came from (DTO field) and when. */
  provenance: string;
  asOf: string | null;
  next: PrerequisiteNext;
}

const cliNext = (step: OperatorCliStep, extra = ""): PrerequisiteNext => ({
  kind: "cli",
  label: `operator CLI · ${step}`,
  command: operatorCliCommand(step, extra),
  runbook: OPERATOR_RUNBOOK,
  note: OPERATOR_CLI_NOTES[step],
});

const dtoCli = (a: OperatorNextAction): PrerequisiteNext =>
  a.command
    ? { kind: "cli", label: a.action, command: a.command, runbook: a.runbook, note: a.reason ?? undefined }
    : { kind: "none" };

/**
 * Every prerequisite as a typed fact with its status and the EXACT next
 * action: a console decision (link), an operator CLI command (verbatim, from
 * the runbook or from the DTO's own cli action), or a named human decision.
 * A CLI-only step is never a disabled button. Every fact names the DTO field
 * it was read from.
 */
export function derivePrerequisites(detail: CampaignDetailRow): Prerequisite[] {
  const out: Prerequisite[] = [];
  const [blockedPrefix] = splitCode(detail.blockedReason);
  const cliOf = (name: string) => detail.nextActions.find((a) => a.kind === "cli" && a.action === name);
  const realEnv = detail.schema === "pre-progress-columns" || (blockedPrefix != null && REAL_ENV_BLOCKED_PREFIXES.includes(blockedPrefix));

  // Registry / schema (the real environment the DTO was read from)
  out.push({
    id: "registry",
    label: "Registry read model",
    status: realEnv ? "blocked" : "ok",
    detail: realEnv
      ? detail.schema === "pre-progress-columns"
        ? "the registry predates the campaign progress columns (migration 0290 not applied): progress, heartbeat source and candidate fields are unknown, not zero"
        : `real environment unavailable: ${detail.blockedReason}`
      : `schema ${detail.schema}`,
    provenance: "campaign-detail/1 · schema, blockedReason",
    asOf: detail.observedAt,
    next: realEnv ? cliNext("status") : { kind: "none" },
  });

  // Base model approval (track-a)
  if (detail.base) {
    const known = detail.base.approvalStatusKnown;
    const approved = known && detail.base.approvalStatus === "approved";
    out.push({
      id: "base-model",
      label: "Base model approved",
      status: !known ? "unknown" : approved ? "ok" : "blocked",
      detail: !known
        ? "approval status not readable from the registry"
        : approved
          ? `${detail.base.modelRef ?? detail.base.registryId ?? "base"} · approved`
          : `${detail.base.modelRef ?? "base"} · ${detail.base.approvalStatus ?? "unknown"} (base-model-not-approved)`,
      provenance: "campaign-detail/1 · base.approvalStatus",
      asOf: detail.observedAt,
      next: approved ? { kind: "none" } : { kind: "console", label: "Evaluations · base-model decision (model_program.approve + step-up)", href: "/platform/intel/evals" },
    });
  }

  // Manifest digests
  const manifestsOk = detail.dataset.manifestDigests.length > 0 && detail.dataset.manifestDigests.every(Boolean);
  out.push({
    id: "manifests",
    label: "Dataset manifests pinned",
    status: blockedPrefix === "manifest-digest-missing" || !manifestsOk ? "blocked" : "ok",
    detail: manifestsOk
      ? `${detail.dataset.manifestDigests.length} manifest digest(s) · release ${detail.dataset.releaseId ?? "unknown"}`
      : "no manifest digest bound — the campaign request cannot be signed without one",
    provenance: "campaign-detail/1 · dataset.manifestDigests",
    asOf: detail.observedAt,
    next: manifestsOk ? { kind: "none" } : { kind: "console", label: "Datasets · bind an approved manifest", href: "/platform/intel/datasets" },
  });

  // Data class vs ceiling
  const ceiling = detail.pool.ceiling;
  const outside = ceiling ? detail.dataset.dataOrigins.filter((o) => !ceiling.allowedDataClasses.includes(o)) : [];
  out.push({
    id: "data-class",
    label: "Data classes within ceiling",
    status: !ceiling ? "unknown" : outside.length ? "blocked" : "ok",
    detail: !ceiling
      ? "no signed ceiling block; admission cannot be judged here"
      : outside.length
        ? `${outside.join(", ")} not admitted by ${ceiling.name} (${ceiling.allowedDataClasses.join(", ")})`
        : `${detail.dataset.dataOrigins.join(", ") || "no origin recorded"} admitted by ${ceiling.name}`,
    provenance: "campaign-detail/1 · pool.ceiling.allowedDataClasses vs dataset.dataOrigins",
    asOf: detail.observedAt,
    next: outside.length ? { kind: "human", label: "a NEW signed verdict set (never an override)", roles: "security + release reviewers" } : { kind: "none" },
  });

  // Campaign approval (two-person rule)
  const approved = Boolean(detail.approvals.approvedAt);
  out.push({
    id: "approval",
    label: "Campaign approved (two-person rule)",
    status: approved ? "ok" : detail.status === "draft" ? "pending" : "unknown",
    detail: approved
      ? `approved by ${detail.approvals.approvedBy ?? "unknown actor"} at ${fmtUtc(detail.approvals.approvedAt)}`
      : "awaiting-approval — the approver must differ from the author; a dated step-up decision",
    provenance: "campaign-detail/1 · approvals.approvedAt",
    asOf: detail.approvals.approvedAt ?? detail.observedAt,
    next: approved ? { kind: "none" } : { kind: "console", label: "Approve below (model_program.approve + step-up)", href: "#execution-actions" },
  });

  // Runner claim / launch
  const launchPod = cliOf("launch-training-pod");
  const launchRunner = cliOf("launch-runner");
  if (["queued", "running", "checkpointed"].includes(detail.status) || blockedPrefix === "awaiting-runner") {
    const claimed = Boolean(detail.claim.claimedBy);
    out.push({
      id: "runner",
      label: "Runner claim",
      status: claimed ? (detail.claim.leaseActive ? "ok" : "pending") : "pending",
      detail: claimed
        ? `${detail.claim.claimedBy} · lease ${detail.claim.leaseActive ? "active" : "lapsed"} (expires ${fmtUtc(detail.claim.leaseExpiresAt)})`
        : "no runner has claimed this campaign (awaiting-runner)",
      provenance: "campaign-detail/1 · claim",
      asOf: detail.observedAt,
      next: claimed && detail.claim.leaseActive ? { kind: "none" } : launchPod ? dtoCli(launchPod) : launchRunner ? dtoCli(launchRunner) : cliNext("train"),
    });
  }

  // Heartbeat
  if (detail.status === "running" || detail.status === "checkpointed") {
    const fresh = detail.heartbeat.fresh;
    const inspect = cliOf("inspect-pod");
    const resume = cliOf("resume-runner") ?? cliOf("reclaim-after-lease");
    out.push({
      id: "heartbeat",
      label: "Heartbeat fresh",
      status: fresh === true && !detail.staleHeartbeat ? "ok" : fresh === null ? "unknown" : "blocked",
      detail:
        fresh === null
          ? "heartbeat cannot be dated (lease-derived) — neither fresh nor dead"
          : detail.staleHeartbeat || fresh === false
            ? `stale for ${detail.heartbeat.ageSeconds ?? "?"}s (interrupted worker until readback says otherwise)`
            : `fresh · ${detail.heartbeat.ageSeconds ?? "?"}s ago via ${detail.heartbeat.source ?? "unknown"}`,
      provenance: "campaign-detail/1 · heartbeat, staleHeartbeat",
      asOf: detail.heartbeat.lastAt,
      next: fresh === true && !detail.staleHeartbeat ? { kind: "none" } : inspect ? dtoCli(inspect) : resume ? dtoCli(resume) : cliNext("resume"),
    });
  }

  // Training receipt
  const receiptEv = detail.evidence.find((e) => e.name === "training-receipt");
  if (!["draft", "approved", "queued"].includes(detail.status)) {
    out.push({
      id: "receipt",
      label: "Signed training receipt",
      status: detail.artifact.receiptPresent && detail.artifact.receiptDigest ? "ok" : detail.status === "failed" ? "blocked" : "pending",
      detail: detail.artifact.receiptDigest
        ? `receipt ${detail.artifact.receiptDigest} · ${receiptEv?.state ?? "state unknown"}`
        : detail.status === "failed"
          ? `training failed (${detail.failure?.code ?? "code unknown"}); no receipt`
          : "no receipt read back yet",
      provenance: "campaign-detail/1 · artifact.receiptPresent, evidence[training-receipt]",
      asOf: receiptEv?.asOf ?? null,
      next: detail.artifact.receiptPresent ? { kind: "none" } : detail.status === "failed" ? cliNext("train") : { kind: "none" },
    });
  }

  // Candidate remote verification
  if (detail.candidate || detail.candidateState !== "none") {
    const verified = Boolean(detail.candidate?.remoteVerifiedAt);
    const resume = cliOf("resume-runner");
    out.push({
      id: "candidate-verified",
      label: "Candidate bundle remote-verified",
      status: verified ? "ok" : detail.candidateState === "upload-pending" ? "pending" : "blocked",
      detail: verified
        ? `verified ${fmtUtc(detail.candidate!.remoteVerifiedAt)} · eligible=${detail.candidate!.eligible}`
        : detail.candidateState === "upload-pending"
          ? "upload pending — a partial upload is not a candidate (candidate-not-remote-verified)"
          : "not read back from the remote store",
      provenance: "campaign-detail/1 · candidate.remoteVerifiedAt, candidateState",
      asOf: detail.candidate?.remoteVerifiedAt ?? null,
      next: verified ? { kind: "none" } : resume ? dtoCli(resume) : cliNext("export"),
    });
  }

  // Evaluation
  if (detail.candidate) {
    const ev = detail.candidate.evaluation;
    out.push({
      id: "evaluation",
      label: "Automated evaluation",
      status: ev.status === "ran" ? "ok" : ev.status === "failed" ? "blocked" : "pending",
      detail:
        ev.status === "ran"
          ? `ran on ${ev.suiteVersion ?? "unpinned suite"} · scorecard ${ev.scorecardDigest ?? "digest unknown"}`
          : ev.status === "failed"
            ? `failed: ${ev.failedCategories.join(", ") || "categories unspecified"} — never qualified by retry`
            : "not run",
      provenance: "campaign-detail/1 · candidate.evaluation",
      asOf: detail.evidence.find((e) => e.name === "candidate-evaluation")?.asOf ?? null,
      next: ev.status === "failed" ? { kind: "human", label: "new campaign (model_program.author)", roles: "ML Platform Engineer / Platform Admin" } : ev.status === "ran" ? { kind: "none" } : cliNext("evaluate"),
    });
  }

  // The DTO's blocked reason in the CLI vocabulary (so the terminal and this page agree)
  if (detail.blockedReason) {
    out.push({
      id: "blocked-reason",
      label: "Blocked reason (CLI vocabulary)",
      status: realEnv ? "blocked" : "pending",
      detail: `${detail.blockedReason} → ${cliVocabularyFor(detail.blockedReason)}`,
      provenance: "campaign-detail/1 · blockedReason (readiness.C13_BLOCKED_REASON_MAP)",
      asOf: detail.observedAt,
      next: cliNext("status"),
    });
  }

  return out;
}

export function PrerequisitesPanel({ detail }: { detail: CampaignDetailRow }) {
  const items = derivePrerequisites(detail);
  const blocked = items.filter((p) => p.status === "blocked").length;
  const pending = items.filter((p) => p.status === "pending").length;
  return (
    <ExecutionPanel
      id="prerequisites"
      title="Prerequisites · next action"
      subtitle="Each prerequisite with its status, provenance and the exact next step: console decision, verbatim CLI command, or named human decision."
      badges={
        <>
          <IntelBadge tone={blocked ? "danger" : "ok"}>{blocked} blocked</IntelBadge>
          <IntelBadge tone={pending ? "warn" : "neutral"}>{pending} pending</IntelBadge>
        </>
      }
    >
      <ol className="space-y-3" aria-label="Prerequisites">
        {items.map((p) => (
          <li key={p.id} data-prereq={p.id} data-prereq-status={p.status} className="rounded-xl border border-plane-100 bg-plane-50/60 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <IntelBadge tone={PREREQ_TONE[p.status]}>{p.status.replace(/_/g, " ")}</IntelBadge>
              <span className="text-[13px] font-bold text-ink">{p.label}</span>
            </div>
            <p className="mt-1 text-[12.5px] font-semibold text-slate-600">{p.detail}</p>
            <p className="mt-0.5 text-[10.5px] font-semibold text-slate-400">
              from <MonoCode>{p.provenance}</MonoCode> · {p.asOf ? `as of ${fmtUtc(p.asOf)}` : "undated"}
            </p>
            {p.next.kind === "console" ? (
              <p className="mt-1.5 text-[12px] font-semibold text-slate-600">
                Next:{" "}
                <Link href={p.next.href} className="font-bold text-aivo-primary hover:underline">
                  {p.next.label} →
                </Link>
              </p>
            ) : p.next.kind === "cli" ? (
              <div className="mt-1.5 text-[12px] font-semibold text-slate-600" data-prereq-next="cli">
                Next (CLI only): <span className="font-bold text-ink">{p.next.label}</span>
                {p.next.note ? <span className="ml-1 text-slate-400">— {p.next.note}</span> : null}
                <CommandBlock command={p.next.command} runbook={p.next.runbook} label={`${p.next.label} command`} />
              </div>
            ) : p.next.kind === "human" ? (
              <p className="mt-1.5 text-[12px] font-semibold text-slate-600" data-prereq-next="human">
                Next (human decision): <span className="font-bold text-ink">{p.next.label}</span> · {p.next.roles}. Never signed by this console.
              </p>
            ) : null}
          </li>
        ))}
      </ol>

      <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Named real inputs (names only — presence is reported by the CLI preflight, values never)</h3>
      <ul className="mt-1.5 grid grid-cols-1 gap-1 sm:grid-cols-2" aria-label="Named external inputs">
        {PREFLIGHT_INPUT_NAMES.map((n) => (
          <li key={n.name} className="text-[12px] font-semibold text-slate-600" data-secret-name={n.name}>
            <MonoCode className="text-ink">{n.name}</MonoCode> <span className="text-slate-400">· {n.producer} · presence unknown here</span>
          </li>
        ))}
      </ul>
      <CommandBlock command={operatorCliCommand("preflight")} runbook={OPERATOR_RUNBOOK} label="operator CLI preflight" />
      <p className="mt-1 text-[11px] font-semibold text-slate-400">{OPERATOR_CLI_NOTES.preflight}</p>
    </ExecutionPanel>
  );
}
