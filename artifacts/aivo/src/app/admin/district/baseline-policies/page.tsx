"use client";

/**
 * District admin → Baseline policies (board 1h): versioned requirement
 * templates. List → detail (version history, publish/archive) → coverage.
 * Everything renders from the assessment-svc policy-template API via the
 * thin admin BFF — no fixtures; an unavailable upstream is an error state,
 * never an empty-but-plausible list.
 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations, useFormatter } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Plus } from "lucide-react";
import {
  BASELINE_POLICY_STEP_UP_SCOPE,
  createBaselinePolicy,
  isStepUpRequired,
  listBaselinePolicies,
  type BaselinePolicyTemplate,
} from "@/lib/api/baseline-policies-admin";
import { PolicyStatusPill } from "@/components/admin/baseline-policies/PolicyStatusPill";
import { StepUpDialog } from "@/components/admin/StepUpDialog";
import { PolicyExceptionsQueue } from "@/components/admin/PolicyExceptionsQueue";
import { cn } from "@/lib/cn";
import { DialogTrap } from "@aivo/overlay-kit";
import { AdminDataGrid, type AdminGridColumn, type AdminGridState } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";

export default function BaselinePoliciesListPage() {
  const t = useTranslations("admin.baselinePolicies");
  const td = useTranslations("admin.district.pages");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const format = useFormatter();
  const router = useRouter();

  const [state, setState] = React.useState<
    { kind: "loading" } | { kind: "error"; message?: string } | { kind: "ready"; templates: BaselinePolicyTemplate[] }
  >({ kind: "loading" });
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [newScope, setNewScope] = React.useState<"district" | "school" | "programme">("district");
  const [newScopeRef, setNewScopeRef] = React.useState("");
  const [creating, setCreating] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);
  // Step-up (config:update): the dialog runs on the service's 401 challenge
  // and the create retries with the minted five-minute grant.
  const [stepUpToken, setStepUpToken] = React.useState<string | null>(null);
  const [stepUpOpen, setStepUpOpen] = React.useState(false);

  const load = React.useCallback(async () => {
    setState({ kind: "loading" });
    const res = await listBaselinePolicies();
    if (res.status === "success" && res.data) setState({ kind: "ready", templates: res.data });
    else setState({ kind: "error", message: res.error?.message });
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const gridState: AdminGridState<BaselinePolicyTemplate> =
    state.kind === "loading"
      ? { status: "loading" }
      : state.kind === "error"
        ? { status: "error" }
        : { status: "ready", rows: state.templates };
  const columns: AdminGridColumn<BaselinePolicyTemplate>[] = [
    { key: "name", label: t("table.name"), cell: (tpl) => tpl.name, cardRole: "title" },
    {
      key: "scope",
      label: t("table.scope"),
      cell: (tpl) =>
        `${tpl.scope === "district" || tpl.scope === "school" || tpl.scope === "programme" ? t(`scope.${tpl.scope}`) : tpl.scope}${tpl.scopeRef ? ` · ${tpl.scopeRef}` : ""}`,
    },
    { key: "version", label: t("table.version"), cell: (tpl) => `v${tpl.version}` },
    { key: "status", label: t("table.status"), cell: (tpl) => <PolicyStatusPill status={tpl.status} />, cardRole: "badge" },
    { key: "rules", label: t("table.rules"), cell: (tpl) => (Array.isArray(tpl.rules) ? tpl.rules.length : 0) },
    { key: "updatedAt", label: t("table.updated"), cell: (tpl) => (tpl.updatedAt ? format.dateTime(new Date(tpl.updatedAt), { dateStyle: "medium" }) : td("notRecorded")) },
  ];

  const submitCreate = async (token?: string) => {
    const name = newName.trim();
    if (!name) {
      setCreateError(t("create.nameRequired"));
      return;
    }
    setCreating(true);
    setCreateError(null);
    // A template needs at least one rule — the draft starts with a sensible
    // teacher-assessment rule the editor replaces before publishing.
    const res = await createBaselinePolicy(
      {
        name,
        scope: newScope,
        ...(newScope !== "district" && newScopeRef.trim() ? { scopeRef: newScopeRef.trim() } : {}),
        rules: [{ evidenceType: "teacher_assessment", relationshipRole: "teacher", requirementScope: "role_any", required: true, waiverAllowed: true }],
      },
      token ?? stepUpToken ?? undefined,
    );
    setCreating(false);
    if (isStepUpRequired(res)) {
      setStepUpOpen(true);
      return;
    }
    if (res.status !== "success" || !res.data?.template?.id) {
      setCreateError(errorText(res.error, t("loadError")));
      return;
    }
    router.push(`/admin/district/baseline-policies/${encodeURIComponent(res.data.template.id)}`);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <AdminPageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-sm bg-action px-3.5 py-2.5 text-sm font-extrabold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <Plus className="size-4" aria-hidden /> {t("new")}
          </button>
        }
      />
      <AdminDataGrid
        heading={t("title")}
        columns={columns}
        state={gridState}
        rowName={(tpl) => tpl.name}
        rowHref={(tpl) => `/admin/district/baseline-policies/${encodeURIComponent(tpl.id)}`}
        onRetry={() => void load()}
        emptyTitle={t("empty")}
      />

      {/* Policy-exception queue (Round 2): pending requests decided here —
          approve is step-up gated and applies the waiver server-side. */}
      <PolicyExceptionsQueue />

      {createOpen && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink/40 px-4" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && setCreateOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="new-policy-title" className="w-full max-w-[460px] rounded-lg bg-card p-6 ">
            <DialogTrap onClose={() => setCreateOpen(false)} />
            <h2 id="new-policy-title" className="font-heading text-lg font-bold text-ink">
              {t("create.title")}
            </h2>
            <label className="mt-4 block">
              <span className="text-xs font-extrabold text-ink-2">{t("create.nameLabel")}</span>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-sm border border-subtle bg-card px-3.5 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              />
            </label>
            <div className="mt-3.5">
              <span className="text-xs font-extrabold text-ink-2">{t("editor.scopeLabel")}</span>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {(["district", "school", "programme"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={newScope === s}
                    onClick={() => setNewScope(s)}
                    className={cn(
                      "rounded-sm border px-3 py-1.5 text-xs font-extrabold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action",
                      newScope === s ? "border-primary bg-primary/10 text-primary-dark" : "border-subtle bg-card text-muted-strong",
                    )}
                  >
                    {t(`scope.${s}`)}
                  </button>
                ))}
              </div>
              {newScope !== "district" && (
                <input
                  value={newScopeRef}
                  onChange={(e) => setNewScopeRef(e.target.value)}
                  placeholder={t("scopeRefLabel")}
                  aria-label={t("scopeRefLabel")}
                  className="mt-2 h-10 w-full rounded-sm border border-subtle bg-card px-3.5 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                />
              )}
            </div>
            <p className="mt-3 text-xs text-muted">{t("create.defaultRuleNote")}</p>
            {createError && (
              <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                {createError}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-sm border border-default px-4 py-2.5 text-sm font-extrabold text-muted-strong hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              >
                {t("create.cancel")}
              </button>
              <button
                type="button"
                disabled={creating}
                onClick={() => void submitCreate()}
                className="rounded-sm bg-action hover:bg-action-hover px-4 py-2.5 font-heading text-sm font-semibold text-action-fg  disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              >
                {creating ? t("create.creating") : t("create.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}

      {stepUpOpen && (
        <StepUpDialog
          action={t("create.stepUpAction")}
          scope={BASELINE_POLICY_STEP_UP_SCOPE}
          onClose={() => setStepUpOpen(false)}
          onVerified={(token) => {
            setStepUpToken(token);
            setStepUpOpen(false);
            void submitCreate(token);
          }}
        />
      )}
    </div>
  );
}
