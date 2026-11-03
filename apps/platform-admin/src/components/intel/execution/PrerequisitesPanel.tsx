// Server-renderable, stateless.
import Link from "next/link";
import { useTranslations } from "next-intl";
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

/** Translator over `platformB.intelExecution.prerequisites`; the pure model
 *  echoes keys when none is supplied. */
export type PrerequisiteTranslator = (key: string, values?: Record<string, string | number>) => string;
const echoKey: PrerequisiteTranslator = (key) => key;

const cliNext = (t: PrerequisiteTranslator, step: OperatorCliStep, extra = ""): PrerequisiteNext => ({
  kind: "cli",
  label: t("cliLabel", { step }),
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
export function derivePrerequisites(detail: CampaignDetailRow, t: PrerequisiteTranslator = echoKey): Prerequisite[] {
  const out: Prerequisite[] = [];
  const [blockedPrefix] = splitCode(detail.blockedReason);
  const cliOf = (name: string) => detail.nextActions.find((a) => a.kind === "cli" && a.action === name);
  const realEnv = detail.schema === "pre-progress-columns" || (blockedPrefix != null && REAL_ENV_BLOCKED_PREFIXES.includes(blockedPrefix));

  // Registry / schema (the real environment the DTO was read from)
  out.push({
    id: "registry",
    label: t("registry.label"),
    status: realEnv ? "blocked" : "ok",
    detail: realEnv
      ? detail.schema === "pre-progress-columns"
        ? t("registry.preProgress")
        : t("registry.realEnvUnavailable", { reason: detail.blockedReason ?? "" })
      : t("registry.schema", { schema: detail.schema }),
    provenance: "campaign-detail/1 · schema, blockedReason",
    asOf: detail.observedAt,
    next: realEnv ? cliNext(t, "status") : { kind: "none" },
  });

  // Base model approval (track-a)
  if (detail.base) {
    const known = detail.base.approvalStatusKnown;
    const approved = known && detail.base.approvalStatus === "approved";
    out.push({
      id: "base-model",
      label: t("baseModel.label"),
      status: !known ? "unknown" : approved ? "ok" : "blocked",
      detail: !known
        ? t("baseModel.unreadable")
        : approved
          ? t("baseModel.approved", { model: detail.base.modelRef ?? detail.base.registryId ?? t("baseModel.base") })
          : t("baseModel.notApproved", { model: detail.base.modelRef ?? t("baseModel.base"), status: detail.base.approvalStatus ?? t("unknown") }),
      provenance: "campaign-detail/1 · base.approvalStatus",
      asOf: detail.observedAt,
      next: approved ? { kind: "none" } : { kind: "console", label: t("baseModel.next"), href: "/platform/intel/evals" },
    });
  }

  // Manifest digests
  const manifestsOk = detail.dataset.manifestDigests.length > 0 && detail.dataset.manifestDigests.every(Boolean);
  out.push({
    id: "manifests",
    label: t("manifests.label"),
    status: blockedPrefix === "manifest-digest-missing" || !manifestsOk ? "blocked" : "ok",
    detail: manifestsOk
      ? t("manifests.pinned", { count: detail.dataset.manifestDigests.length, release: detail.dataset.releaseId ?? t("unknown") })
      : t("manifests.missing"),
    provenance: "campaign-detail/1 · dataset.manifestDigests",
    asOf: detail.observedAt,
    next: manifestsOk ? { kind: "none" } : { kind: "console", label: t("manifests.next"), href: "/platform/intel/datasets" },
  });

  // Data class vs ceiling
  const ceiling = detail.pool.ceiling;
  const outside = ceiling ? detail.dataset.dataOrigins.filter((o) => !ceiling.allowedDataClasses.includes(o)) : [];
  out.push({
    id: "data-class",
    label: t("dataClass.label"),
    status: !ceiling ? "unknown" : outside.length ? "blocked" : "ok",
    detail: !ceiling
      ? t("dataClass.noCeiling")
      : outside.length
        ? t("dataClass.outside", { classes: outside.join(", "), ceiling: ceiling.name, allowed: ceiling.allowedDataClasses.join(", ") })
        : t("dataClass.admitted", { classes: detail.dataset.dataOrigins.join(", ") || t("dataClass.noOrigin"), ceiling: ceiling.name }),
    provenance: "campaign-detail/1 · pool.ceiling.allowedDataClasses vs dataset.dataOrigins",
    asOf: detail.observedAt,
    next: outside.length ? { kind: "human", label: t("dataClass.next"), roles: t("dataClass.roles") } : { kind: "none" },
  });

  // Campaign approval (two-person rule)
  const approved = Boolean(detail.approvals.approvedAt);
  out.push({
    id: "approval",
    label: t("approval.label"),
    status: approved ? "ok" : detail.status === "draft" ? "pending" : "unknown",
    detail: approved
      ? t("approval.approved", { actor: detail.approvals.approvedBy ?? t("approval.unknownActor"), at: fmtUtc(detail.approvals.approvedAt) })
      : t("approval.awaiting"),
    provenance: "campaign-detail/1 · approvals.approvedAt",
    asOf: detail.approvals.approvedAt ?? detail.observedAt,
    next: approved ? { kind: "none" } : { kind: "console", label: t("approval.next"), href: "#execution-actions" },
  });

  // Runner claim / launch
  const launchPod = cliOf("launch-training-pod");
  const launchRunner = cliOf("launch-runner");
  if (["queued", "running", "checkpointed"].includes(detail.status) || blockedPrefix === "awaiting-runner") {
    const claimed = Boolean(detail.claim.claimedBy);
    out.push({
      id: "runner",
      label: t("runner.label"),
      status: claimed ? (detail.claim.leaseActive ? "ok" : "pending") : "pending",
      detail: claimed
        ? t(detail.claim.leaseActive ? "runner.claimedActive" : "runner.claimedLapsed", { runner: detail.claim.claimedBy ?? "", expires: fmtUtc(detail.claim.leaseExpiresAt) })
        : t("runner.unclaimed"),
      provenance: "campaign-detail/1 · claim",
      asOf: detail.observedAt,
      next: claimed && detail.claim.leaseActive ? { kind: "none" } : launchPod ? dtoCli(launchPod) : launchRunner ? dtoCli(launchRunner) : cliNext(t, "train"),
    });
  }

  // Heartbeat
  if (detail.status === "running" || detail.status === "checkpointed") {
    const fresh = detail.heartbeat.fresh;
    const inspect = cliOf("inspect-pod");
    const resume = cliOf("resume-runner") ?? cliOf("reclaim-after-lease");
    out.push({
      id: "heartbeat",
      label: t("heartbeat.label"),
      status: fresh === true && !detail.staleHeartbeat ? "ok" : fresh === null ? "unknown" : "blocked",
      detail:
        fresh === null
          ? t("heartbeat.undatable")
          : detail.staleHeartbeat || fresh === false
            ? t("heartbeat.stale", { age: detail.heartbeat.ageSeconds ?? "?" })
            : t("heartbeat.fresh", { age: detail.heartbeat.ageSeconds ?? "?", source: detail.heartbeat.source ?? t("unknown") }),
      provenance: "campaign-detail/1 · heartbeat, staleHeartbeat",
      asOf: detail.heartbeat.lastAt,
      next: fresh === true && !detail.staleHeartbeat ? { kind: "none" } : inspect ? dtoCli(inspect) : resume ? dtoCli(resume) : cliNext(t, "resume"),
    });
  }

  // Training receipt
  const receiptEv = detail.evidence.find((e) => e.name === "training-receipt");
  if (!["draft", "approved", "queued"].includes(detail.status)) {
    out.push({
      id: "receipt",
      label: t("receipt.label"),
      status: detail.artifact.receiptPresent && detail.artifact.receiptDigest ? "ok" : detail.status === "failed" ? "blocked" : "pending",
      detail: detail.artifact.receiptDigest
        ? t("receipt.present", { digest: detail.artifact.receiptDigest, state: receiptEv?.state ?? t("receipt.stateUnknown") })
        : detail.status === "failed"
          ? t("receipt.failed", { code: detail.failure?.code ?? t("receipt.codeUnknown") })
          : t("receipt.none"),
      provenance: "campaign-detail/1 · artifact.receiptPresent, evidence[training-receipt]",
      asOf: receiptEv?.asOf ?? null,
      next: detail.artifact.receiptPresent ? { kind: "none" } : detail.status === "failed" ? cliNext(t, "train") : { kind: "none" },
    });
  }

  // Candidate remote verification
  if (detail.candidate || detail.candidateState !== "none") {
    const verified = Boolean(detail.candidate?.remoteVerifiedAt);
    const resume = cliOf("resume-runner");
    out.push({
      id: "candidate-verified",
      label: t("candidate.label"),
      status: verified ? "ok" : detail.candidateState === "upload-pending" ? "pending" : "blocked",
      detail: verified
        ? t("candidate.verified", { at: fmtUtc(detail.candidate!.remoteVerifiedAt), eligible: String(detail.candidate!.eligible) })
        : detail.candidateState === "upload-pending"
          ? t("candidate.uploadPending")
          : t("candidate.notReadBack"),
      provenance: "campaign-detail/1 · candidate.remoteVerifiedAt, candidateState",
      asOf: detail.candidate?.remoteVerifiedAt ?? null,
      next: verified ? { kind: "none" } : resume ? dtoCli(resume) : cliNext(t, "export"),
    });
  }

  // Evaluation
  if (detail.candidate) {
    const ev = detail.candidate.evaluation;
    out.push({
      id: "evaluation",
      label: t("evaluation.label"),
      status: ev.status === "ran" ? "ok" : ev.status === "failed" ? "blocked" : "pending",
      detail:
        ev.status === "ran"
          ? t("evaluation.ran", { suite: ev.suiteVersion ?? t("evaluation.unpinned"), digest: ev.scorecardDigest ?? t("evaluation.digestUnknown") })
          : ev.status === "failed"
            ? t("evaluation.failed", { categories: ev.failedCategories.join(", ") || t("evaluation.unspecified") })
            : t("evaluation.notRun"),
      provenance: "campaign-detail/1 · candidate.evaluation",
      asOf: detail.evidence.find((e) => e.name === "candidate-evaluation")?.asOf ?? null,
      next: ev.status === "failed" ? { kind: "human", label: t("evaluation.next"), roles: t("evaluation.roles") } : ev.status === "ran" ? { kind: "none" } : cliNext(t, "evaluate"),
    });
  }

  // The DTO's blocked reason in the CLI vocabulary (so the terminal and this page agree)
  if (detail.blockedReason) {
    out.push({
      id: "blocked-reason",
      label: t("blocked.label"),
      status: realEnv ? "blocked" : "pending",
      detail: `${detail.blockedReason} → ${cliVocabularyFor(detail.blockedReason)}`,
      provenance: "campaign-detail/1 · blockedReason (readiness.C13_BLOCKED_REASON_MAP)",
      asOf: detail.observedAt,
      next: cliNext(t, "status"),
    });
  }

  return out;
}

export function PrerequisitesPanel({ detail }: { detail: CampaignDetailRow }) {
  const t = useTranslations("platformB.intelExecution.prerequisites");
  const items = derivePrerequisites(detail, t as unknown as PrerequisiteTranslator);
  const blocked = items.filter((p) => p.status === "blocked").length;
  const pending = items.filter((p) => p.status === "pending").length;
  return (
    <ExecutionPanel
      id="prerequisites"
      title={t("title")}
      subtitle={t("subtitle")}
      badges={
        <>
          <IntelBadge tone={blocked ? "danger" : "ok"}>{t("blockedCount", { count: blocked })}</IntelBadge>
          <IntelBadge tone={pending ? "warn" : "neutral"}>{t("pendingCount", { count: pending })}</IntelBadge>
        </>
      }
    >
      <ol className="space-y-3" aria-label={t("listLabel")}>
        {items.map((p) => (
          <li key={p.id} data-prereq={p.id} data-prereq-status={p.status} className="rounded-xl border border-plane-100 bg-plane-50/60 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <IntelBadge tone={PREREQ_TONE[p.status]}>{t(`statuses.${p.status}`)}</IntelBadge>
              <span className="text-sm font-bold text-ink">{p.label}</span>
            </div>
            <p className="mt-1 text-xs font-semibold text-slate-600">{p.detail}</p>
            <p className="mt-0.5 text-xs font-semibold text-slate-500">
              {t("from")} <MonoCode>{p.provenance}</MonoCode> · {p.asOf ? t("asOf", { at: fmtUtc(p.asOf) }) : t("undated")}
            </p>
            {p.next.kind === "console" ? (
              <p className="mt-1.5 text-xs font-semibold text-slate-600">
                {t("next")}{" "}
                <Link href={p.next.href} className="font-bold text-aivo-primary hover:underline">
                  {p.next.label} →
                </Link>
              </p>
            ) : p.next.kind === "cli" ? (
              <div className="mt-1.5 text-xs font-semibold text-slate-600" data-prereq-next="cli">
                {t("nextCli")} <span className="font-bold text-ink">{p.next.label}</span>
                {p.next.note ? <span className="ml-1 text-slate-500">— {p.next.note}</span> : null}
                <CommandBlock command={p.next.command} runbook={p.next.runbook} label={t("commandLabel", { label: p.next.label })} />
              </div>
            ) : p.next.kind === "human" ? (
              <p className="mt-1.5 text-xs font-semibold text-slate-600" data-prereq-next="human">
                {t("nextHuman")} <span className="font-bold text-ink">{p.next.label}</span> · {p.next.roles}. {t("neverSigned")}
              </p>
            ) : null}
          </li>
        ))}
      </ol>

      <h3 className="mt-4 text-xs font-extrabold text-slate-500">{t("namedInputsHeading")}</h3>
      <ul className="mt-1.5 grid grid-cols-1 gap-1 sm:grid-cols-2" aria-label={t("namedInputsLabel")}>
        {PREFLIGHT_INPUT_NAMES.map((n) => (
          <li key={n.name} className="text-xs font-semibold text-slate-600" data-secret-name={n.name}>
            <MonoCode className="text-ink">{n.name}</MonoCode> <span className="text-slate-500">· {n.producer} · {t("presenceUnknown")}</span>
          </li>
        ))}
      </ul>
      <CommandBlock command={operatorCliCommand("preflight")} runbook={OPERATOR_RUNBOOK} label={t("cliPreflight")} />
      <p className="mt-1 text-xs font-semibold text-slate-500">{OPERATOR_CLI_NOTES.preflight}</p>
    </ExecutionPanel>
  );
}
