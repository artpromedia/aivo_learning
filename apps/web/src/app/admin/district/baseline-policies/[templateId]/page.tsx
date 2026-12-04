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
import { PolicyStatusPill } from "@/components/admin/baseline-policies/PolicyStatusPill";
import { StepUpDialog } from "@/components/admin/StepUpDialog";
import { cn } from "@/lib/cn";
import { DialogTrap } from "@aivo/overlay-kit";
import { AdminDataGrid } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminEmptyPanel, AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";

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
  const tdistrict = useTranslations("admin.district.pages");
  const tProctoring = useTranslations("admin.district.schoolProctoring");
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

  // The coverage read also powers the publish preview.
  const [policyDialog, setPolicyDialog] = React.useState<"coverage" | "publish" | null>(null);
  const confirmingPublish = policyDialog === "publish";
  const [publishBusy, setPublishBusy] = React.useState(false);
  const [publishError, setPublishError] = React.useState<string | null>(null);
  const [applyOutcome, setApplyOutcome] = React.useState<BaselinePolicyApplyOutcome | null>(null);
  const [preview, setPreview] = React.useState<
    { kind: "loading" } | { kind: "unavailable" } | { kind: "ready"; coverage: BaselinePolicyCoverage }
  >({ kind: "loading" });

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

  React.useEffect(() => {
    if (!policyDialog) return;
    let active = true;
    void getBaselinePolicyCoverage(templateId).then((res) => {
      if (active) {
        setPreview(res.status === "success" && res.data ? { kind: "ready", coverage: res.data } : { kind: "unavailable" });
      }
    });
    return () => { active = false; };
  }, [policyDialog, templateId]);

  if (state.kind === "loading") {
    return (
      <div className="mx-auto max-w-5xl space-y-5 p-4">
        <AdminPageHeader
          title={t("title")}
          breadcrumbs={[{ label: tdistrict("districtBreadcrumb"), href: "/admin/district/overview" }, { label: t("title") }]}
        />
        <AdminDataGrid<{ id: string }>
          heading={t("title")}
          columns={[]}
          state={{ status: "loading" }}
          rowName={() => t("title")}
          emptyTitle={t("title")}
        />
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <div className="mx-auto max-w-5xl space-y-5 p-4">
        <AdminPageHeader
          title={t("title")}
          breadcrumbs={[{ label: tdistrict("districtBreadcrumb"), href: "/admin/district/overview" }, { label: t("title") }]}
        />
        <AdminUnavailablePanel title={t("loadError")} onRetry={() => void load()} />
      </div>
    );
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

  const openPolicyDialog = (mode: "coverage" | "publish") => {
    if (mode === "publish") {
      setPublishError(null);
      setApplyOutcome(null);
    }
    setPreview({ kind: "loading" });
    setPolicyDialog(mode);
  };
  const closePolicyDialog = () => setPolicyDialog(null);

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
    closePolicyDialog();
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
      <AdminPageHeader
        title={tpl.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-muted">v{tpl.version}</span>
            <PolicyStatusPill status={tpl.status} />
            <span className="text-xs font-bold text-muted-strong">
              {scopeLabel}
              {tpl.scopeRef ? ` · ${tpl.scopeRef}` : ""}
            </span>
          </span>
        }
        breadcrumbs={[
          { label: tdistrict("districtBreadcrumb"), href: "/admin/district/overview" },
          { label: t("title"), href: "/admin/district/baseline-policies" },
          { label: tpl.name },
        ]}
        actions={
          <>
          <button
            type="button"
            onClick={() => openPolicyDialog("coverage")}
            className="rounded-lg border border-default bg-card px-3.5 py-2 text-xs font-extrabold text-muted-strong hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {t("coverage.cta")}
          </button>
          {editable && (
            <button
              type="button"
              onClick={() => openPolicyDialog("publish")}
              className="inline-flex items-center gap-1.5 rounded-sm bg-action px-3.5 py-2 text-xs font-extrabold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              <UploadCloud className="size-4" aria-hidden /> {t("publish.cta")}
            </button>
          )}
          {(tpl.status === "active" || tpl.status === "draft") && (
            <button
              type="button"
              disabled={archiveBusy}
              onClick={() => void archive()}
              className="inline-flex items-center gap-1.5 rounded-sm border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-extrabold text-rose-700 hover:bg-rose-100 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              <Archive className="size-4" aria-hidden /> {t("archive.cta")}
            </button>
          )}
          </>
        }
      />
      {archiveError && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
          {archiveError}
        </p>
      )}
      {!editable && (
        <p className="rounded-lg border border-default bg-surface px-4 py-3 text-xs font-bold text-muted-strong">
          {t("immutableNote", { status: tpl.status })}
        </p>
      )}

      {/* ── Editor ─────────────────────────────────────────────────── */}
      <section className="rounded-lg border border-default bg-card p-5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-extrabold text-ink-2">{t("editor.nameLabel")}</span>
            <input
              value={name}
              disabled={!editable}
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
                setSaveState({ kind: "idle" });
              }}
              className="mt-1.5 h-11 w-full rounded-sm border border-subtle bg-card px-3.5 text-sm text-ink outline-none disabled:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            />
          </label>
          <div>
            <span className="text-xs font-extrabold text-ink-2">{t("editor.scopeLabel")}</span>
            <p className="mt-2 text-sm font-bold text-ink">
              {scopeLabel}
              {tpl.scopeRef ? ` · ${tpl.scopeRef}` : ""}
            </p>
            <p className="mt-0.5 text-xs text-muted-faint">{t("scopeReadOnly")}</p>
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
                className="mt-2 h-10 w-full rounded-sm border border-subtle bg-card px-3.5 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              />
            )}
          </div>
        </div>

        <label className="mt-3.5 block">
          <span className="text-xs font-extrabold text-ink-2">{t("editor.escalationLabel")}</span>
          <input
            value={escalationOwner}
            disabled={!editable}
            onChange={(e) => {
              setEscalationOwner(e.target.value);
              setDirty(true);
              setSaveState({ kind: "idle" });
            }}
            className="mt-1.5 h-11 w-full rounded-sm border border-subtle bg-card px-3.5 text-sm text-ink outline-none disabled:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          />
          <span className="mt-1 block text-xs text-muted-faint">{t("editor.escalationHint")}</span>
        </label>

        {/* Rules table */}
        <div className="mt-5">
          <h2 className="font-heading text-base font-bold text-ink">{t("editor.rulesTitle")}</h2>
          <p className="text-xs text-muted">{t("editor.rulesSubtitle")}</p>
          <p className="mt-1 text-xs font-semibold text-ink-2">{tProctoring("templateCrossRef")}</p>
          <AdminDataGrid
            heading={t("editor.rulesTitle")}
            columns={[{
              key: "rule",
              label: t("editor.rulesTitle"),
              cardRole: "title",
              cell: ({ rule: r, index: i }) => (
                <div className="grid gap-2.5 min-[834px]:grid-cols-3">
                  <label className="text-xs font-bold text-muted">{t("editor.evidenceType")}
                    <select value={r.evidenceType} disabled={!editable} aria-label={t("editor.evidenceType")}
                      onChange={(e) => mutateRule(i, { evidenceType: e.target.value, relationshipRole: ROLE_FOR_EVIDENCE[e.target.value] ?? null, ...(e.target.value !== "therapist_assessment" ? { discipline: null, requirementScope: "role_any" } : {}) })}
                      className="mt-1 h-9 w-full rounded-sm border border-subtle bg-card px-2 text-xs text-ink disabled:opacity-70">
                      {EVIDENCE_TYPES.map((et) => <option key={et} value={et}>{t(`evidenceTypes.${et}`)}</option>)}
                    </select>
                  </label>
                  <div className="text-xs font-bold text-muted">{t("editor.role")}<p className="mt-2 text-sm text-ink-2">{ROLE_FOR_EVIDENCE[r.evidenceType] ?? tdistrict("notRecorded")}</p></div>
                  <label className="text-xs font-bold text-muted">{t("editor.discipline")}
                    {r.evidenceType === "therapist_assessment" ? (
                      <select value={r.discipline ?? ""} disabled={!editable} aria-label={t("editor.discipline")}
                        onChange={(e) => mutateRule(i, { discipline: e.target.value || null, requirementScope: e.target.value ? "discipline_any" : "role_any" })}
                        className="mt-1 h-9 w-full rounded-sm border border-subtle bg-card px-2 text-xs text-ink disabled:opacity-70">
                        <option value="">{t("editor.disciplineAny")}</option>
                        {DISCIPLINES.map((d) => <option key={d} value={d}>{d}</option>)}
                      </select>
                    ) : <p className="mt-2 text-sm text-muted">{tdistrict("notRecorded")}</p>}
                  </label>
                  <button type="button" role="switch" aria-checked={r.required !== false} disabled={!editable}
                    aria-label={t("editor.required")} onClick={() => mutateRule(i, { required: r.required === false })}
                    className="rounded-chip border px-2.5 py-1 text-xs font-extrabold disabled:opacity-70">
                    {r.required !== false ? t("editor.required") : t("editor.optional")}
                  </button>
                  <label className="text-xs font-bold text-muted">{t("editor.dueDays")}
                    <input type="number" min={1} max={365} value={r.dueDays ?? ""} disabled={!editable}
                      aria-label={t("editor.dueDays")} placeholder={t("editor.dueDaysNone")}
                      onChange={(e) => mutateRule(i, { dueDays: e.target.value === "" ? null : Number(e.target.value) })}
                      className="mt-1 h-9 w-full rounded-sm border border-subtle bg-card px-2 text-xs text-ink disabled:opacity-70" />
                  </label>
                  <button type="button" role="switch" aria-checked={r.waiverAllowed !== false} disabled={!editable}
                    aria-label={t("editor.waiverAllowed")} onClick={() => mutateRule(i, { waiverAllowed: r.waiverAllowed === false })}
                    className="rounded-chip border px-2.5 py-1 text-xs font-extrabold disabled:opacity-70">
                    {r.waiverAllowed !== false ? t("editor.waiverAllowed") : t("editor.waiverNotAllowed")}
                  </button>
                </div>
              ),
            }]}
            state={{ status: "ready", rows: rules.map((rule, index) => ({ id: String(index), rule, index })) }}
            rowName={({ index }) => `${t("editor.rulesTitle")} ${index + 1}`}
            emptyTitle={t("editor.noRules")}
            rowActions={({ index }) => editable ? (
              <button type="button" onClick={() => { setRules((cur) => cur.filter((_, idx) => idx !== index)); setDirty(true); setSaveState({ kind: "idle" }); }}
                aria-label={t("editor.removeRule")} className="rounded-sm p-1.5 text-rose-600 hover:bg-rose-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
                <Trash2 className="size-4" aria-hidden />
              </button>
            ) : null}
          />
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
                className="inline-flex items-center gap-1.5 rounded-sm border border-default bg-card px-3 py-2 text-xs font-extrabold text-muted-strong hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              >
                <Plus className="size-4" aria-hidden /> {t("editor.addRule")}
              </button>
              <button
                type="button"
                disabled={!dirty || saveState.kind === "saving" || rules.length === 0}
                onClick={() => void saveDraft()}
                className="rounded-sm bg-action px-3.5 py-2 text-xs font-extrabold text-action-fg hover:bg-action-hover disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              >
                {saveState.kind === "saving" ? t("editor.saving") : t("editor.saveDraft")}
              </button>
              {saveState.kind === "saved" && (
                <span role="status" className="text-xs font-bold text-emerald-700">
                  {t("editor.saved")}
                </span>
              )}
              {saveState.kind === "error" && (
                <span role="alert" className="text-xs font-bold text-red-700">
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
            "rounded-lg border px-4 py-3 text-sm font-bold",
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
      <section className="rounded-lg border border-default bg-card p-5">
        <AdminDataGrid
          heading={t("history.title")}
          columns={[
            { key: "version", label: t("history.title"), cardRole: "title", cell: (row) => <Link href={`/admin/district/baseline-policies/${encodeURIComponent(row.id)}`} className="font-extrabold text-primary hover:underline">v{row.version}</Link> },
            { key: "status", label: t("table.status"), cardRole: "badge", cell: (row) => <PolicyStatusPill status={row.status} /> },
            { key: "date", label: t("history.title"), cell: (row) => row.activatedAt ? t("history.activated", { date: format.dateTime(new Date(row.activatedAt), { dateStyle: "medium" }) }) : t("history.created", { date: format.dateTime(new Date(row.createdAt), { dateStyle: "medium" }) }) },
          ]}
          state={{ status: "ready", rows: detail.history }}
          rowName={(row) => `v${row.version}`}
          emptyTitle={t("history.empty")}
        />
      </section>

      {/* ── Audit trail ────────────────────────────────────────────── */}
      <section className="rounded-lg border border-default bg-card p-5">
        <AdminDataGrid
          heading={t("audit.title")}
          columns={[
            { key: "event", label: t("audit.title"), cardRole: "title", cell: (row) => row.eventType },
            { key: "created", label: t("history.title"), cell: (row) => format.dateTime(new Date(row.createdAt), { dateStyle: "medium", timeStyle: "short" }) },
          ]}
          state={detail.audit == null ? { status: "error" } : { status: "ready", rows: detail.audit }}
          rowName={(row) => row.eventType}
          emptyTitle={detail.audit == null ? t("audit.error") : t("audit.empty")}
        />
      </section>

      {policyDialog && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink/40 px-4" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && closePolicyDialog()}>
          <div role="dialog" aria-modal="true" aria-labelledby="baseline-policy-dialog-title" className="w-full max-w-[520px] rounded-lg bg-card p-6">
            <DialogTrap onClose={closePolicyDialog} />
            <h2 id="baseline-policy-dialog-title" className="font-heading text-lg font-bold text-ink">
              {t(confirmingPublish ? "publish.title" : "coverage.title")}
            </h2>
            {!confirmingPublish && <p className="mt-2 text-sm text-muted">{t("coverage.subtitle")}</p>}

            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
              {confirmingPublish && (
                <div className="text-xs font-extrabold uppercase tracking-wide text-amber-800">{t("publish.previewTitle")}</div>
              )}
              {preview.kind === "loading" && <p role="status" className="mt-1 text-sm font-bold text-amber-800">{tc("states.loading")}</p>}
              {preview.kind === "unavailable" && (
                <p className="mt-1 text-sm font-bold text-amber-800">{t(confirmingPublish ? "publish.previewUnavailable" : "coverage.error")}</p>
              )}
              {preview.kind === "ready" && confirmingPublish && (
                <>
                  <p className="mt-1 text-sm font-bold text-amber-900">
                    {t("publish.previewAffected", { count: preview.coverage.counts.total })}
                  </p>
                  <p className="text-xs font-semibold text-amber-800">
                    {t("publish.previewBlocked", { count: preview.coverage.counts.blocked })}
                  </p>
                </>
              )}
              {preview.kind === "ready" && !confirmingPublish && (
                <dl className="grid grid-cols-3 gap-2 text-sm text-amber-900">
                  <div><dt>{t("coverage.total")}</dt><dd className="font-bold">{format.number(preview.coverage.counts.total)}</dd></div>
                  <div><dt>{t("coverage.ready")}</dt><dd className="font-bold">{format.number(preview.coverage.counts.ready)}</dd></div>
                  <div><dt>{t("coverage.blocked")}</dt><dd className="font-bold">{format.number(preview.coverage.counts.blocked)}</dd></div>
                </dl>
              )}
            </div>

            {confirmingPublish && <p className="mt-3 text-xs leading-relaxed text-muted">{t("publish.note")}</p>}

            {confirmingPublish && publishError && (
              <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                {publishError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={closePolicyDialog}
                className="rounded-sm border border-default px-4 py-2.5 text-sm font-extrabold text-muted-strong hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              >
                {tc(confirmingPublish ? "actions.cancel" : "actions.close")}
              </button>
              {confirmingPublish && (
                <button
                  type="button"
                  disabled={publishBusy || rules.length === 0 || dirty}
                  onClick={() => void publish()}
                  className="rounded-sm bg-action hover:bg-action-hover px-4 py-2.5 font-heading text-sm font-semibold text-action-fg disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                >
                  {publishBusy ? t("publish.publishing") : t("publish.confirm")}
                </button>
              )}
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
