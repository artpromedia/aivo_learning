"use client";

/**
 * District admin → Baseline policy detail (board 1h): draft editor
 * (name/scopeRef/rules rows/escalation), preview-before-publish (affected
 * learner counts from the coverage read), publish, archive, version history
 * and the audit trail. ACTIVE versions are immutable upstream — the editor
 * is enabled only for drafts (scope itself is fixed at creation). All
 * mutations are step-up gated (config:update) when the enterprise flag is
 * on; the dialog runs on the service's 401 challenge and the action retries
 * with the minted grant.
 */
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations, useFormatter } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Archive, ChevronLeft, Plus, Trash2, UploadCloud } from "lucide-react";
import {
  BASELINE_POLICY_STEP_UP_SCOPE,
  activateBaselinePolicy,
  archiveBaselinePolicy,
  getBaselinePolicy,
  getBaselinePolicyCoverage,
  isStepUpRequired,
  updateBaselinePolicy,
  type BaselinePolicyApplyOutcome,
  type BaselinePolicyCoverage,
  type BaselinePolicyDetail,
  type BaselinePolicyRule,
} from "@/lib/api/baseline-policies-admin";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { PolicyStatusPill } from "@/components/admin/baseline-policies/PolicyStatusPill";
import { StepUpDialog } from "@/components/admin/StepUpDialog";
import { cn } from "@/lib/cn";
import { DialogTrap } from "@aivo/overlay-kit";

const EVIDENCE_TYPES = [
  "parent_assessment",
  "caregiver_assessment",
  "teacher_assessment",
  "therapist_assessment",
  "iep_document",
  "support_plan",
  "other_authorized_evidence",
] as const;

const ROLE_FOR_EVIDENCE: Record<string, string | null> = {
  parent_assessment: "parent",
  caregiver_assessment: "caregiver",
  teacher_assessment: "teacher",
  therapist_assessment: "therapist",
  iep_document: null,
  support_plan: null,
  other_authorized_evidence: null,
};

const DISCIPLINES = ["speech", "occupational", "physical", "behavioral"] as const;

type GatedAction = "save" | "publish" | "archive";

export default function BaselinePolicyDetailPage() {
  const { templateId } = useParams<{ templateId: string }>();
  const t = useTranslations("admin.baselinePolicies");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const format = useFormatter();

  const [state, setState] = React.useState<
    { kind: "loading" } | { kind: "error" } | { kind: "ready"; detail: BaselinePolicyDetail }
  >({ kind: "loading" });

  // Draft form (mirrors the loaded template while editable).
  const [name, setName] = React.useState("");
  const [scopeRef, setScopeRef] = React.useState("");
  const [rules, setRules] = React.useState<BaselinePolicyRule[]>([]);
  const [escalationOwner, setEscalationOwner] = React.useState("");
  const [dirty, setDirty] = React.useState(false);
  const [saveState, setSaveState] = React.useState<
    { kind: "idle" | "saving" } | { kind: "saved" } | { kind: "error"; text: string }
  >({ kind: "idle" });

  // Publish flow.
  const [publishOpen, setPublishOpen] = React.useState(false);
  const [publishBusy, setPublishBusy] = React.useState(false);
  const [publishError, setPublishError] = React.useState<string | null>(null);
  const [applyOutcome, setApplyOutcome] = React.useState<BaselinePolicyApplyOutcome | null>(null);
  const [preview, setPreview] = React.useState<
    { kind: "loading" } | { kind: "unavailable" } | { kind: "ready"; coverage: BaselinePolicyCoverage } | null
  >(null);

  const [archiveBusy, setArchiveBusy] = React.useState(false);
  const [archiveError, setArchiveError] = React.useState<string | null>(null);

  // Step-up (config:update) — one grant covers subsequent gated calls.
  const [stepUpToken, setStepUpToken] = React.useState<string | null>(null);
  const [stepUpFor, setStepUpFor] = React.useState<GatedAction | null>(null);

  const load = React.useCallback(async () => {
    setState({ kind: "loading" });
    const res = await getBaselinePolicy(templateId);
    if (res.status !== "success" || !res.data) {
      setState({ kind: "error" });
      return;
    }
    const tpl = res.data.template;
    setState({ kind: "ready", detail: res.data });
    setName(tpl.name ?? "");
    setScopeRef(tpl.scopeRef ?? "");
    setRules(Array.isArray(tpl.rules) ? tpl.rules : []);
    const owner = (tpl.escalation as { owner?: unknown } | null)?.owner;
    setEscalationOwner(typeof owner === "string" ? owner : "");
    setDirty(false);
  }, [templateId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  if (state.kind === "loading") return <Loading label={tc("states.loading")} />;
  if (state.kind === "error") {
    return <ErrorState title={t("loadError")} onRetry={() => void load()} retryLabel={tc("actions.tryAgain")} />;
  }
  const { detail } = state;
  const tpl = detail.template;
  const editable = tpl.status === "draft";
  const scopeLabel =
    tpl.scope === "district" || tpl.scope === "school" || tpl.scope === "programme" ? t(`scope.${tpl.scope}`) : tpl.scope;

  const mutateRule = (i: number, patch: Partial<BaselinePolicyRule>) => {
    setRules((cur) => cur.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
    setDirty(true);
    setSaveState({ kind: "idle" });
  };

  const saveDraft = async (token?: string) => {
    if (!editable || saveState.kind === "saving") return;
    setSaveState({ kind: "saving" });
    const res = await updateBaselinePolicy(
      templateId,
      {
        name: name.trim(),
        ...(scopeRef.trim() ? { scopeRef: scopeRef.trim() } : {}),
        rules,
        escalation: escalationOwner.trim() ? { owner: escalationOwner.trim() } : {},
      },
      token ?? stepUpToken ?? undefined,
    );
    if (isStepUpRequired(res)) {
      setSaveState({ kind: "idle" });
      setStepUpFor("save");
      return;
    }
    if (res.status !== "success") {
      setSaveState({ kind: "error", text: errorText(res.error, t("editor.saveFailed")) });
      return;
    }
    setSaveState({ kind: "saved" });
    setDirty(false);
  };

  const openPublish = async () => {
    setPublishOpen(true);
    setPublishError(null);
    setApplyOutcome(null);
    setPreview({ kind: "loading" });
    const res = await getBaselinePolicyCoverage(templateId);
    setPreview(res.status === "success" && res.data ? { kind: "ready", coverage: res.data } : { kind: "unavailable" });
  };

  const publish = async (token?: string) => {
    if (publishBusy) return;
    setPublishBusy(true);
    setPublishError(null);
    const res = await activateBaselinePolicy(templateId, token ?? stepUpToken ?? undefined);
    setPublishBusy(false);
    if (isStepUpRequired(res)) {
      setStepUpFor("publish");
      return;
    }
    if (res.status !== "success" || !res.data) {
      setPublishError(errorText(res.error, t("publish.failed")));
      return;
    }
    setApplyOutcome(res.data.apply ?? null);
    setPublishOpen(false);
    await load();
  };

  const archive = async (token?: string) => {
    if (archiveBusy) return;
    setArchiveBusy(true);
    setArchiveError(null);
    const res = await archiveBaselinePolicy(templateId, token ?? stepUpToken ?? undefined);
    setArchiveBusy(false);
    if (isStepUpRequired(res)) {
      setStepUpFor("archive");
      return;
    }
    if (res.status !== "success") {
      setArchiveError(errorText(res.error, t("archive.failed")));
      return;
    }
    await load();
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4">
      <Link
        href="/admin/district/baseline-policies"
        className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-muted hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden /> {t("title")}
      </Link>

      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-extrabold text-ink">{tpl.name}</h1>
        <span className="text-[12.5px] font-bold text-muted">v{tpl.version}</span>
        <PolicyStatusPill status={tpl.status} />
        <span className="text-[12.5px] font-bold text-muted-strong">
          {scopeLabel}
          {tpl.scopeRef ? ` · ${tpl.scopeRef}` : ""}
        </span>
        <div className="ms-auto flex flex-wrap gap-2">
          <Link
            href={`/admin/district/baseline-policies/${encodeURIComponent(templateId)}/coverage`}
            className="rounded-[12px] border border-default bg-card px-3.5 py-2 text-[12.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("coverage.cta")}
          </Link>
          {editable && (
            <button
              type="button"
              onClick={() => void openPublish()}
              className="inline-flex items-center gap-1.5 rounded-[12px] bg-primary px-3.5 py-2 text-[12.5px] font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <UploadCloud className="size-4" aria-hidden /> {t("publish.cta")}
            </button>
          )}
          {(tpl.status === "active" || tpl.status === "draft") && (
            <button
              type="button"
              disabled={archiveBusy}
              onClick={() => void archive()}
              className="inline-flex items-center gap-1.5 rounded-[12px] border border-rose-200 bg-rose-50 px-3.5 py-2 text-[12.5px] font-extrabold text-rose-700 hover:bg-rose-100 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Archive className="size-4" aria-hidden /> {t("archive.cta")}
            </button>
          )}
        </div>
      </header>
      {archiveError && (
        <p role="alert" className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-bold text-red-700">
          {archiveError}
        </p>
      )}
      {!editable && (
        <p className="rounded-[12px] border border-default bg-surface px-4 py-3 text-[12.5px] font-bold text-muted-strong">
          {t("immutableNote", { status: tpl.status })}
        </p>
      )}

      {/* ── Editor ─────────────────────────────────────────────────── */}
      <section className="rounded-[16px] border border-default bg-card p-5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <label className="block">
            <span className="text-[12.5px] font-extrabold text-ink-2">{t("editor.nameLabel")}</span>
            <input
              value={name}
              disabled={!editable}
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
                setSaveState({ kind: "idle" });
              }}
              className="mt-1.5 h-11 w-full rounded-xl border border-subtle bg-card px-3.5 text-sm text-ink outline-none disabled:opacity-70 focus-visible:ring-2 focus-visible:ring-primary"
            />
          </label>
          <div>
            <span className="text-[12.5px] font-extrabold text-ink-2">{t("editor.scopeLabel")}</span>
            <p className="mt-2 text-[13px] font-bold text-ink">
              {scopeLabel}
              {tpl.scopeRef ? ` · ${tpl.scopeRef}` : ""}
            </p>
            <p className="mt-0.5 text-[11.5px] text-muted-faint">{t("scopeReadOnly")}</p>
            {editable && tpl.scope !== "district" && (
              <input
                value={scopeRef}
                placeholder={t("scopeRefLabel")}
                aria-label={t("scopeRefLabel")}
                onChange={(e) => {
                  setScopeRef(e.target.value);
                  setDirty(true);
                  setSaveState({ kind: "idle" });
                }}
                className="mt-2 h-10 w-full rounded-xl border border-subtle bg-card px-3.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
            )}
          </div>
        </div>

        <label className="mt-3.5 block">
          <span className="text-[12.5px] font-extrabold text-ink-2">{t("editor.escalationLabel")}</span>
          <input
            value={escalationOwner}
            disabled={!editable}
            onChange={(e) => {
              setEscalationOwner(e.target.value);
              setDirty(true);
              setSaveState({ kind: "idle" });
            }}
            className="mt-1.5 h-11 w-full rounded-xl border border-subtle bg-card px-3.5 text-sm text-ink outline-none disabled:opacity-70 focus-visible:ring-2 focus-visible:ring-primary"
          />
          <span className="mt-1 block text-[11.5px] text-muted-faint">{t("editor.escalationHint")}</span>
        </label>

        {/* Rules table */}
        <div className="mt-5">
          <h2 className="font-heading text-[15.5px] font-bold text-ink">{t("editor.rulesTitle")}</h2>
          <p className="text-[12px] text-muted">{t("editor.rulesSubtitle")}</p>
          {rules.length === 0 && (
            <p className="mt-2.5 rounded-[12px] border border-dashed border-subtle px-4 py-4 text-[13px] text-muted">
              {t("editor.noRules")}
            </p>
          )}
          {rules.length > 0 && (
            <div className="mt-2.5 overflow-x-auto rounded-[12px] border border-default">
              <table className="w-full min-w-[720px] text-[12.5px]">
                <thead>
                  <tr className="border-b border-default text-[11px] font-extrabold uppercase tracking-wide text-muted">
                    <th scope="col" className="px-3 py-2.5 text-start">{t("editor.evidenceType")}</th>
                    <th scope="col" className="px-3 py-2.5 text-start">{t("editor.role")}</th>
                    <th scope="col" className="px-3 py-2.5 text-start">{t("editor.discipline")}</th>
                    <th scope="col" className="px-3 py-2.5 text-start">{t("editor.required")}</th>
                    <th scope="col" className="px-3 py-2.5 text-start">{t("editor.dueDays")}</th>
                    <th scope="col" className="px-3 py-2.5 text-start">{t("editor.waiverAllowed")}</th>
                    <th scope="col" className="px-3 py-2.5 text-start">
                      <span className="sr-only">{t("editor.removeRule")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rules.map((r, i) => (
                    <tr key={i} className="border-b border-default/60 last:border-0">
                      <td className="px-3 py-2">
                        <select
                          value={r.evidenceType}
                          disabled={!editable}
                          aria-label={t("editor.evidenceType")}
                          onChange={(e) =>
                            mutateRule(i, {
                              evidenceType: e.target.value,
                              relationshipRole: ROLE_FOR_EVIDENCE[e.target.value] ?? null,
                              ...(e.target.value !== "therapist_assessment"
                                ? { discipline: null, requirementScope: "role_any" }
                                : {}),
                            })
                          }
                          className="h-9 rounded-[8px] border border-subtle bg-card px-2 text-[12.5px] text-ink disabled:opacity-70"
                        >
                          {EVIDENCE_TYPES.map((et) => (
                            <option key={et} value={et}>
                              {t(`evidenceTypes.${et}`)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2 text-muted-strong">{ROLE_FOR_EVIDENCE[r.evidenceType] ?? "—"}</td>
                      <td className="px-3 py-2">
                        {r.evidenceType === "therapist_assessment" ? (
                          <select
                            value={r.discipline ?? ""}
                            disabled={!editable}
                            aria-label={t("editor.discipline")}
                            onChange={(e) =>
                              mutateRule(i, {
                                discipline: e.target.value || null,
                                // discipline_any requires a discipline; no
                                // discipline = any qualifying therapist.
                                requirementScope: e.target.value ? "discipline_any" : "role_any",
                              })
                            }
                            className="h-9 rounded-[8px] border border-subtle bg-card px-2 text-[12.5px] text-ink disabled:opacity-70"
                          >
                            <option value="">{t("editor.disciplineAny")}</option>
                            {DISCIPLINES.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-muted-strong">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={r.required !== false}
                          disabled={!editable}
                          aria-label={t("editor.required")}
                          onClick={() => mutateRule(i, { required: r.required === false })}
                          className={cn(
                            "rounded-pill border px-2.5 py-1 text-[11.5px] font-extrabold disabled:opacity-70",
                            r.required !== false
                              ? "border-rose-200 bg-rose-50 text-rose-700"
                              : "border-subtle bg-surface text-muted-strong",
                          )}
                        >
                          {r.required !== false ? t("editor.required") : t("editor.optional")}
                        </button>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={r.dueDays ?? ""}
                          disabled={!editable}
                          aria-label={t("editor.dueDays")}
                          placeholder={t("editor.dueDaysNone")}
                          onChange={(e) => mutateRule(i, { dueDays: e.target.value === "" ? null : Number(e.target.value) })}
                          className="h-9 w-24 rounded-[8px] border border-subtle bg-card px-2 text-[12.5px] text-ink disabled:opacity-70"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={r.waiverAllowed !== false}
                          disabled={!editable}
                          aria-label={t("editor.waiverAllowed")}
                          onClick={() => mutateRule(i, { waiverAllowed: r.waiverAllowed === false })}
                          className={cn(
                            "rounded-pill border px-2.5 py-1 text-[11.5px] font-extrabold disabled:opacity-70",
                            r.waiverAllowed !== false
                              ? "border-teal-200 bg-teal-50 text-teal-700"
                              : "border-subtle bg-surface text-muted-strong",
                          )}
                        >
                          {r.waiverAllowed !== false ? t("editor.waiverAllowed") : t("editor.waiverNotAllowed")}
                        </button>
                      </td>
                      <td className="px-3 py-2">
                        {editable && (
                          <button
                            type="button"
                            onClick={() => {
                              setRules((cur) => cur.filter((_, idx) => idx !== i));
                              setDirty(true);
                              setSaveState({ kind: "idle" });
                            }}
                            aria-label={t("editor.removeRule")}
                            className="rounded-[8px] p-1.5 text-rose-600 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {editable && (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setRules((cur) => [
                    ...cur,
                    {
                      evidenceType: "teacher_assessment",
                      relationshipRole: "teacher",
                      requirementScope: "role_any",
                      required: true,
                      waiverAllowed: true,
                    },
                  ]);
                  setDirty(true);
                  setSaveState({ kind: "idle" });
                }}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-default bg-card px-3 py-2 text-[12.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <Plus className="size-4" aria-hidden /> {t("editor.addRule")}
              </button>
              <button
                type="button"
                disabled={!dirty || saveState.kind === "saving" || rules.length === 0}
                onClick={() => void saveDraft()}
                className="rounded-[10px] bg-primary px-3.5 py-2 text-[12.5px] font-extrabold text-white hover:bg-primary-dark disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {saveState.kind === "saving" ? t("editor.saving") : t("editor.saveDraft")}
              </button>
              {saveState.kind === "saved" && (
                <span role="status" className="text-[12.5px] font-bold text-emerald-700">
                  {t("editor.saved")}
                </span>
              )}
              {saveState.kind === "error" && (
                <span role="alert" className="text-[12.5px] font-bold text-red-700">
                  {saveState.text}
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ── Post-publish apply outcome ─────────────────────────────── */}
      {applyOutcome && (
        <p
          role="status"
          className={cn(
            "rounded-[12px] border px-4 py-3 text-[13px] font-bold",
            applyOutcome.failures.length > 0
              ? "border-amber-200 bg-amber-50 text-amber-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800",
          )}
        >
          {applyOutcome.failures.length > 0
            ? t("publish.partial", {
                applied: applyOutcome.applied,
                total: applyOutcome.learnersInScope,
                failed: applyOutcome.failures.length,
              })
            : t("publish.applied", { applied: applyOutcome.applied, total: applyOutcome.learnersInScope })}
        </p>
      )}

      {/* ── Version history (derived from the lineage list) ────────── */}
      <section className="rounded-[16px] border border-default bg-card p-5">
        <h2 className="font-heading text-[15.5px] font-bold text-ink">{t("history.title")}</h2>
        {detail.history.length === 0 ? (
          <p className="mt-2 text-[13px] text-muted">{t("history.empty")}</p>
        ) : (
          <ol className="mt-2.5 space-y-2">
            {detail.history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center gap-2.5 rounded-[12px] border border-default/70 px-3.5 py-2.5">
                <Link
                  href={`/admin/district/baseline-policies/${encodeURIComponent(h.id)}`}
                  className="text-[13px] font-extrabold text-primary underline-offset-2 hover:underline"
                >
                  v{h.version}
                </Link>
                <PolicyStatusPill status={h.status} />
                <span className="text-[12px] text-muted">
                  {h.activatedAt
                    ? t("history.activated", { date: format.dateTime(new Date(h.activatedAt), { dateStyle: "medium" }) })
                    : t("history.created", { date: format.dateTime(new Date(h.createdAt), { dateStyle: "medium" }) })}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* ── Audit trail ────────────────────────────────────────────── */}
      <section className="rounded-[16px] border border-default bg-card p-5">
        <h2 className="font-heading text-[15.5px] font-bold text-ink">{t("audit.title")}</h2>
        {detail.audit == null ? (
          <p className="mt-2 text-[13px] font-bold text-amber-800">{t("audit.error")}</p>
        ) : detail.audit.length === 0 ? (
          <p className="mt-2 text-[13px] text-muted">{t("audit.empty")}</p>
        ) : (
          <ol className="mt-2.5 space-y-1.5">
            {detail.audit.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2.5 text-[12.5px] text-muted-strong">
                <span className="font-extrabold text-ink">{a.eventType}</span>
                <span>{format.dateTime(new Date(a.createdAt), { dateStyle: "medium", timeStyle: "short" })}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* ── Publish sheet: preview before publish ──────────────────── */}
      {publishOpen && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink/40 px-4" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && setPublishOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="publish-title" className="w-full max-w-[520px] rounded-[20px] bg-card p-6 shadow-card">
            <DialogTrap onClose={() => setPublishOpen(false)} />
            <h2 id="publish-title" className="font-heading text-[18px] font-bold text-ink">
              {t("publish.title")}
            </h2>

            <div className="mt-3 rounded-[12px] border border-amber-200 bg-amber-50 px-4 py-3">
              <div className="text-[12px] font-extrabold uppercase tracking-wide text-amber-800">{t("publish.previewTitle")}</div>
              {preview?.kind === "loading" && <p className="mt-1 text-[13px] font-bold text-amber-800">…</p>}
              {preview?.kind === "unavailable" && (
                <p className="mt-1 text-[13px] font-bold text-amber-800">{t("publish.previewUnavailable")}</p>
              )}
              {preview?.kind === "ready" && (
                <>
                  <p className="mt-1 text-[13px] font-bold text-amber-900">
                    {t("publish.previewAffected", { count: preview.coverage.counts.total })}
                  </p>
                  <p className="text-[12.5px] font-semibold text-amber-800">
                    {t("publish.previewBlocked", { count: preview.coverage.counts.blocked })}
                  </p>
                </>
              )}
            </div>

            <p className="mt-3 text-[12px] leading-relaxed text-muted">{t("publish.note")}</p>

            {publishError && (
              <p role="alert" className="mt-3 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] font-bold text-red-700">
                {publishError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPublishOpen(false)}
                className="rounded-[12px] border border-default px-4 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {tc("actions.cancel")}
              </button>
              <button
                type="button"
                disabled={publishBusy || rules.length === 0 || dirty}
                onClick={() => void publish()}
                className="rounded-[12px] bg-gradient-primary px-4 py-2.5 font-heading text-[13.5px] font-semibold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {publishBusy ? t("publish.publishing") : t("publish.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Step-up gate ───────────────────────────────────────────── */}
      {stepUpFor && (
        <StepUpDialog
          action={
            stepUpFor === "publish"
              ? t("publish.stepUpAction")
              : stepUpFor === "archive"
                ? t("stepUp.archiveAction")
                : t("stepUp.updateAction")
          }
          scope={BASELINE_POLICY_STEP_UP_SCOPE}
          onClose={() => setStepUpFor(null)}
          onVerified={(token) => {
            const action = stepUpFor;
            setStepUpToken(token);
            setStepUpFor(null);
            if (action === "save") void saveDraft(token);
            if (action === "publish") void publish(token);
            if (action === "archive") void archive(token);
          }}
        />
      )}
    </div>
  );
}
