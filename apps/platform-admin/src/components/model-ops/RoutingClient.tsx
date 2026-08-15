"use client";

import { useMemo, useState } from "react";
import { CircleCheck, OctagonX, ShieldAlert } from "lucide-react";
import { Button } from "@/components/primitives";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { NotInstrumented } from "@/components/tutor-ops/TutorOpsBits";
import {
  ModelOpsGatedButton,
  MutationReceiptStrip,
  type ModelOpsMutationOutcome,
} from "@/components/model-ops/ModelOpsActions";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import {
  IEP_TASK_CLASS_WORDS,
  MODEL_OPS_REASON_MIN_CHARS,
  ROUTING_PREDICATE_ALLOWLIST,
  SERVING_ROUTE_KIND_LABELS,
  adaptRoutingPolicies,
  diffRoutingRules,
  extractWireIssues,
  isBlockedRoutingRule,
  mirrorValidateRoutingRules,
  type ModelOpsRoutingPolicy,
  type ModelOpsRoutingRule,
  type RoutingDiff,
} from "@/lib/platform-api/model-ops-shared";
import { requiresCaption, type ModelOpsRole } from "@/lib/rbac/model-ops";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import { COPY } from "@/copy";
import { cn } from "@/lib/cn";

/**
 * Routing Policy island (spec 10, screen 13).
 *
 * · The applied RP-n renders as the policy table; older versions stay
 *   viewable READ-ONLY with a superseded banner — never silently editable.
 * · Blocked tutor rows (disabled + deterministic-only, no primary) render
 *   red-tinted BLOCKED — a state derived from real rule fields only.
 * · Change flow mirrors the platform-config console: draft → validate →
 *   diff → justify → step-up → apply. The sensitive-attribute prohibition is
 *   SCHEMA-ENFORCED server-side; this client additionally mirrors the closed
 *   predicate allowlist so a rejection is visible before the round trip, and
 *   shows the server's validator rejection VERBATIM when it refuses.
 * · No client-supplied model override exists in any serving API — routing is
 *   an operations concern; learners never choose a model.
 */

const ROUTING_BFF_PATH = "model-serving/api/model-serving/model-program/routing-policies";

/** Fallback chips, ordered as served: self-hosted → hosted → deterministic. */
export function FallbackChips({ sequence }: { sequence: string[] }) {
  if (sequence.length === 0) return <NotInstrumented label="fallback sequence not served" />;
  return (
    <span className="flex flex-wrap gap-1">
      {sequence.map((kind, i) => (
        <IntelBadge key={`${kind}-${i}`} tone={kind === "aivo_self_hosted" ? "violet" : "neutral"}>
          {i + 1}.{SERVING_ROUTE_KIND_LABELS[kind] ?? kind.replace(/_/g, " ")}
        </IntelBadge>
      ))}
    </span>
  );
}

/**
 * One policy's rule table (spec 10 row fields). Blocked rows red-tint with
 * the BLOCKED word; the specialist column renders "not deployed (optional)"
 * as an explicit state and never names a specialist for IEP task classes.
 */
export function RoutingPolicyTable({ policy }: { policy: ModelOpsRoutingPolicy }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[980px] border-collapse text-left">
        <caption className="sr-only">Routing rules of policy {policy.policyVersion}</caption>
        <thead>
          <tr className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
            <th scope="col" className="px-3 py-2">Task class</th>
            <th scope="col" className="px-3 py-2">Tutor scope</th>
            <th scope="col" className="px-3 py-2">Primary model</th>
            <th scope="col" className="px-3 py-2">Specialist</th>
            <th scope="col" className="px-3 py-2">Fallback sequence</th>
            <th scope="col" className="px-3 py-2">Rollout ref</th>
            <th scope="col" className="px-3 py-2">Tenant overlay</th>
            <th scope="col" className="px-3 py-2">Latency · tokens</th>
            <th scope="col" className="px-3 py-2">Enabled</th>
          </tr>
        </thead>
        <tbody>
          {policy.rules.map((r, i) => {
            const blocked = isBlockedRoutingRule(r);
            const iep = (IEP_TASK_CLASS_WORDS as readonly string[]).includes(r.taskClass);
            return (
              <tr
                key={`${r.taskClass}:${i}`}
                data-blocked-route={blocked ? "true" : undefined}
                className={cn(
                  "border-t border-plane-100 text-[12px] font-semibold text-slate-600",
                  blocked && "bg-red-50/70",
                )}
              >
                <td className="px-3 py-2">
                  <MonoCode>{r.taskClass}</MonoCode>
                </td>
                <td className="px-3 py-2">
                  {r.tutorScope.length === 0 ? "all tutors" : r.tutorScope.join(", ")}
                </td>
                <td className="px-3 py-2">
                  {blocked ? (
                    <span
                      className="font-extrabold text-red-700"
                      title={COPY.modelOps.routingBlockedHint}
                    >
                      <OctagonX className="mr-1 inline h-3 w-3" aria-hidden />
                      {COPY.modelOps.routingBlockedWord}
                    </span>
                  ) : r.primaryDeploymentRef ? (
                    <MonoCode>{r.primaryDeploymentRef}</MonoCode>
                  ) : (
                    <NotInstrumented label="no primary route — deterministic serves" />
                  )}
                </td>
                <td className="px-3 py-2">
                  {iep ? (
                    <span title="IEP task classes never route to specialist models — validator-enforced">
                      —
                    </span>
                  ) : r.specialistDeploymentRef ? (
                    <MonoCode>{r.specialistDeploymentRef}</MonoCode>
                  ) : (
                    <span className="text-slate-400">{COPY.modelOps.routingSpecialistNone}</span>
                  )}
                </td>
                <td className="px-3 py-2">
                  {blocked ? (
                    <IntelBadge tone="danger">{COPY.modelOps.routingDeterministicOnly}</IntelBadge>
                  ) : (
                    <FallbackChips sequence={r.fallbackSequence} />
                  )}
                </td>
                <td className="px-3 py-2">
                  {r.rolloutRef ? (
                    <MonoCode>{r.rolloutRef}</MonoCode>
                  ) : (
                    <NotInstrumented label={`rollout ref ${COPY.modelOps.routingNotServedField}`} />
                  )}
                </td>
                <td className="px-3 py-2">
                  {r.tenantOverlay ?? (
                    <NotInstrumented label={`tenant overlay ${COPY.modelOps.routingNotServedField}`} />
                  )}
                </td>
                <td className="px-3 py-2 tabular-nums">
                  {r.latencyBudgetMs == null ? "—" : `${r.latencyBudgetMs} ms`} ·{" "}
                  {r.tokenBudget == null ? "—" : r.tokenBudget.toLocaleString()}
                </td>
                <td className="px-3 py-2">
                  {r.enabled ? (
                    <IntelBadge tone="ok">
                      <CircleCheck className="h-3 w-3" aria-hidden /> enabled
                    </IntelBadge>
                  ) : (
                    <IntelBadge tone={blocked ? "danger" : "neutral"}>
                      <OctagonX className="h-3 w-3" aria-hidden /> disabled
                    </IntelBadge>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** The server's validator rejection, VERBATIM — plus where it is recorded. */
export function RoutingRejectionPanel({ issues }: { issues: string[] }) {
  if (issues.length === 0) return null;
  return (
    <div
      role="alert"
      data-routing-rejection="true"
      className="mt-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3"
    >
      <div className="flex items-start gap-2 text-[11px] font-extrabold uppercase tracking-[0.05em] text-red-800">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {COPY.modelOps.routingRejectionHeading}
      </div>
      <ul className="mt-1.5 space-y-1">
        {issues.map((issue) => (
          <li key={issue} className="font-mono text-[11.5px] font-bold text-red-700">
            {issue}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Rule-level diff, rendered as text — order stated, monospace (spec 06). */
function DiffBlock({ diff }: { diff: RoutingDiff }) {
  const total = diff.added.length + diff.removed.length + diff.changed.length;
  if (total === 0) {
    return <p className="mt-2 text-[12px] font-semibold text-slate-400">{COPY.modelOps.routingDiffEmpty}</p>;
  }
  return (
    <div className="mt-2 space-y-1.5">
      {diff.removed.map((d) => (
        <p key={`rm-${d.key}`} className="font-mono text-[11px] font-bold text-red-700">
          − {d.key} · {d.line}
        </p>
      ))}
      {diff.added.map((d) => (
        <p key={`add-${d.key}`} className="font-mono text-[11px] font-bold text-emerald-700">
          + {d.key} · {d.line}
        </p>
      ))}
      {diff.changed.map((d) => (
        <div key={`chg-${d.key}`} className="font-mono text-[11px] font-bold">
          <p className="text-slate-500">~ {d.key}</p>
          <p className="text-red-700">&nbsp;&nbsp;before: {d.before}</p>
          <p className="text-emerald-700">&nbsp;&nbsp;after: {d.after}</p>
        </div>
      ))}
    </div>
  );
}

export function RoutingClient({
  initial,
  canManage,
  role,
  operator,
}: {
  initial: OverviewSourceResult<ModelOpsRoutingPolicy[]>;
  canManage: boolean;
  role: ModelOpsRole;
  operator: Operator;
}) {
  const policies = useMemo(() => initial.data ?? [], [initial.data]);
  const applied = policies.find((p) => p.state === "applied") ?? null;
  const [selectedVersion, setSelectedVersion] = useState<string | null>(null);
  const selected =
    policies.find((p) => p.policyVersion === selectedVersion) ?? applied ?? policies[0] ?? null;

  // ── Draft flow state (draft → validate → diff → justify → step-up → apply)
  const [draftOpen, setDraftOpen] = useState(false);
  const [versionText, setVersionText] = useState("");
  const [rulesText, setRulesText] = useState("");
  const [parsedRules, setParsedRules] = useState<ModelOpsRoutingRule[] | null>(null);
  const [mirrorIssues, setMirrorIssues] = useState<string[] | null>(null);
  const [serverIssues, setServerIssues] = useState<string[]>([]);
  const [justification, setJustification] = useState("");
  const [drafted, setDrafted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<ModelOpsMutationOutcome | null>(null);
  const stepUp = useStepUp(operator);

  function openDraft() {
    const base = applied ?? selected;
    setVersionText("");
    setRulesText(JSON.stringify(base?.rules ?? [], null, 2));
    setParsedRules(null);
    setMirrorIssues(null);
    setServerIssues([]);
    setJustification("");
    setDrafted(false);
    setDraftOpen(true);
  }

  /** Step 2 — VALIDATE: parse + client mirror of the closed allowlist. */
  function validateDraft() {
    setServerIssues([]);
    setDrafted(false);
    try {
      const parsed: unknown = JSON.parse(rulesText);
      const adapted = adaptRoutingPolicies({
        policy: { policyVersion: versionText || "RP-0", state: "draft", rules: parsed },
      })[0].rules;
      setParsedRules(adapted);
      setMirrorIssues(mirrorValidateRoutingRules(adapted));
    } catch (err) {
      setParsedRules(null);
      setMirrorIssues([
        `draft_unparseable: ${err instanceof Error ? err.message : "rules must be a JSON array of routing rules"}`,
      ]);
    }
  }

  const diff = useMemo(
    () => (parsedRules == null ? null : diffRoutingRules(applied?.rules ?? [], parsedRules)),
    [applied, parsedRules],
  );

  async function postJson(path: string, body: unknown): Promise<{ ok: boolean; wire: unknown; status: number }> {
    const res = await fetch(`/api/bff/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const wire: unknown = await res.json().catch(() => ({}));
    return { ok: res.ok, wire, status: res.status };
  }

  /** Step 4½ — save the draft server-side; rejections render VERBATIM. */
  async function saveDraft() {
    if (busy || parsedRules == null) return;
    setBusy(true);
    setServerIssues([]);
    try {
      const { ok, wire, status } = await postJson(ROUTING_BFF_PATH, {
        policyVersion: versionText.trim(),
        rules: JSON.parse(rulesText),
        actor: operator.email,
      });
      if (ok) {
        setDrafted(true);
        setOutcome({ action: "Draft routing policy", target: versionText.trim(), receipt: null });
      } else {
        const issues = extractWireIssues(wire);
        setServerIssues(issues.length > 0 ? issues : [`draft_refused: HTTP_${status}`]);
      }
    } catch {
      setServerIssues(["draft_refused: NETWORK — the draft is not known to be saved"]);
    } finally {
      setBusy(false);
    }
  }

  /** Step 6 — APPLY, step-up gated; the server re-validates the stored rules. */
  function applyDraft() {
    if (busy || justification.trim().length < MODEL_OPS_REASON_MIN_CHARS) return;
    void stepUp.run("model_routing.apply", async () => {
      setBusy(true);
      try {
        const { ok, wire, status } = await postJson(
          `${ROUTING_BFF_PATH}/${encodeURIComponent(versionText.trim())}/apply`,
          { actor: operator.email, reason: justification.trim() },
        );
        if (ok) {
          const w = wire as { policyVersion?: string; supersededVersions?: string[] };
          setOutcome({
            action: "Apply routing policy",
            target: w.policyVersion ?? versionText.trim(),
            receipt: null,
          });
          setDraftOpen(false);
          return { status: "success" as const, data: wire };
        }
        const marker = String(
          (wire as { code?: string; error?: string }).code ??
            (wire as { error?: string }).error ??
            "",
        ).toLowerCase();
        if (marker === "step_up_required") {
          return { status: "error" as const, error: "step_up_required" };
        }
        const issues = extractWireIssues(wire);
        setServerIssues(issues.length > 0 ? issues : [`apply_refused: HTTP_${status}`]);
        return { status: "error" as const, error: `HTTP_${status}` };
      } catch {
        setServerIssues(["apply_refused: NETWORK — the apply is not known to have landed"]);
        return { status: "error" as const, error: "NETWORK" };
      } finally {
        setBusy(false);
      }
    });
  }

  const justificationShort = justification.trim().length < MODEL_OPS_REASON_MIN_CHARS;

  return (
    <>
      <MutationReceiptStrip outcome={outcome} />

      {canManage ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ModelOpsGatedButton role={role} capability="routing.apply" variant="primary" onClick={openDraft}>
            Draft policy change
          </ModelOpsGatedButton>
          <span className="text-[11.5px] font-semibold text-slate-400">
            draft → validate → diff → justify → step-up → apply · versioned RP-n
          </span>
        </div>
      ) : null}

      {initial.data == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          {COPY.modelOps.unavailableTitle}
          {initial.reasonCode ? (
            <MonoCode className="ml-1.5 text-red-600">{initial.reasonCode.toUpperCase()}</MonoCode>
          ) : null}
          . {COPY.modelOps.unavailableBody}
        </div>
      ) : policies.length === 0 ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
          No routing policies. A policy is versioned, diffed and step-up gated before it applies.
        </div>
      ) : (
        <section className="overflow-hidden rounded-[20px] border border-plane-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center gap-2 px-5 pb-2 pt-3">
            <h2 className="font-heading text-base font-semibold text-ink">Policy versions</h2>
            <div className="flex flex-wrap gap-1.5">
              {policies.map((p) => {
                const active = selected?.policyVersion === p.policyVersion;
                return (
                  <button
                    key={p.policyVersion}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedVersion(p.policyVersion)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 font-mono text-[11px] font-bold",
                      active
                        ? "border-aivo-primary bg-aivo-primary/10 text-aivo-primary-dark"
                        : "border-plane-200 text-slate-500 hover:bg-plane-50",
                    )}
                  >
                    {p.policyVersion} · {p.state}
                  </button>
                );
              })}
            </div>
          </div>

          {selected ? (
            <>
              {selected.state === "superseded" ? (
                <div className="mx-5 mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-[12px] font-bold text-amber-800">
                  {COPY.modelOps.routingSupersededBanner(selected.policyVersion)}
                </div>
              ) : null}
              {selected.state === "draft" ? (
                <div className="mx-5 mb-2 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-[12px] font-bold text-sky-800">
                  {COPY.modelOps.routingDraftBanner(selected.policyVersion)}
                </div>
              ) : null}
              <RoutingPolicyTable policy={selected} />
            </>
          ) : null}
        </section>
      )}

      {/* ── Draft → validate → diff → justify → apply panel ─────────────── */}
      {draftOpen ? (
        <section className="mt-4 rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-heading text-base font-semibold text-ink">Draft policy change</h2>
            <Button variant="ghost" onClick={() => setDraftOpen(false)}>
              {COPY.destructive.cancel}
            </Button>
          </div>
          <p className="mt-1 text-[11.5px] font-semibold text-slate-400">
            {COPY.modelOps.routingMirrorNote} Allowed predicate attributes:{" "}
            {ROUTING_PREDICATE_ALLOWLIST.join(" · ")}.
          </p>

          <div className="mt-3 grid gap-3 lg:grid-cols-[240px_1fr]">
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600">
                Policy version (RP-n)
              </span>
              <input
                value={versionText}
                onChange={(e) => setVersionText(e.target.value)}
                placeholder={applied ? `after ${applied.policyVersion}` : "RP-1"}
                autoComplete="off"
                className="w-full rounded-xl border border-plane-200 px-3.5 py-2.5 font-mono text-[13px] font-bold text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600">
                Rules (JSON array — the exact shape the policy store validates)
              </span>
              <textarea
                value={rulesText}
                onChange={(e) => setRulesText(e.target.value)}
                rows={10}
                spellCheck={false}
                className="w-full resize-y rounded-xl border border-plane-200 px-3.5 py-2.5 font-mono text-[12px] font-semibold text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
              />
            </label>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={validateDraft}>
              Validate
            </Button>
            <Button
              variant="secondary"
              disabled={parsedRules == null || (mirrorIssues?.length ?? 1) > 0 || busy || versionText.trim() === ""}
              onClick={() => void saveDraft()}
            >
              {busy ? "Working…" : "Save draft to server"}
            </Button>
          </div>

          {mirrorIssues != null ? (
            mirrorIssues.length > 0 ? (
              <RoutingRejectionPanel issues={mirrorIssues} />
            ) : (
              <p className="mt-2 text-[12px] font-bold text-emerald-700">
                <CircleCheck className="mr-1 inline h-3.5 w-3.5" aria-hidden />
                {COPY.modelOps.routingMirrorClean}
              </p>
            )
          ) : null}
          <RoutingRejectionPanel issues={serverIssues} />

          {parsedRules != null && (mirrorIssues?.length ?? 0) === 0 && diff != null ? (
            <div className="mt-4 border-t border-plane-100 pt-3">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                Diff vs {applied ? applied.policyVersion : "no applied policy"}
              </h3>
              <DiffBlock diff={diff} />

              <label className="mt-3 block">
                <span className="mb-1.5 block text-xs font-bold text-slate-600">
                  {COPY.modelOps.routingJustifyLabel}
                </span>
                <textarea
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  rows={2}
                  className="w-full resize-y rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
                />
              </label>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11.5px] font-semibold text-slate-400">
                  {COPY.modelOps.rolesFooter(requiresCaption("routing.apply").replace("Requires: ", ""))} ·
                  step-up gated · the server validates again on apply
                </span>
                <ModelOpsGatedButton
                  role={role}
                  capability="routing.apply"
                  variant="danger"
                  disabled={!drafted || justificationShort || busy}
                  onClick={applyDraft}
                >
                  {busy ? "Working…" : `Apply ${versionText.trim() || "draft"}`}
                </ModelOpsGatedButton>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {stepUp.node}
    </>
  );
}
