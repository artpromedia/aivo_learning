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
import { ClipboardList, Plus } from "lucide-react";
import {
  BASELINE_POLICY_STEP_UP_SCOPE,
  createBaselinePolicy,
  isStepUpRequired,
  listBaselinePolicies,
  type BaselinePolicyTemplate,
} from "@/lib/api/baseline-policies-admin";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { PolicyStatusPill } from "@/components/admin/baseline-policies/PolicyStatusPill";
import { StepUpDialog } from "@/components/admin/StepUpDialog";
import { PolicyExceptionsQueue } from "@/components/admin/PolicyExceptionsQueue";
import { cn } from "@/lib/cn";
import { DialogTrap } from "@aivo/overlay-kit";

export default function BaselinePoliciesListPage() {
  const t = useTranslations("admin.baselinePolicies");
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
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ClipboardList className="size-5 text-primary" aria-hidden />
          <div>
            <h1 className="text-lg font-extrabold text-ink">{t("title")}</h1>
            <p className="text-[12px] text-muted">{t("subtitle")}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreateError(null);
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-[12px] bg-primary px-3.5 py-2.5 text-[13px] font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <Plus className="size-4" aria-hidden /> {t("new")}
        </button>
      </header>

      {state.kind === "loading" && <Loading label={tc("states.loading")} />}
      {state.kind === "error" && (
        <ErrorState title={t("loadError")} onRetry={() => void load()} retryLabel={tc("actions.tryAgain")} />
      )}
      {state.kind === "ready" && state.templates.length === 0 && (
        <div className="rounded-[16px] border border-dashed border-subtle bg-card px-5 py-10 text-center text-[13.5px] text-muted">
          {t("empty")}
        </div>
      )}
      {state.kind === "ready" && state.templates.length > 0 && (
        <div className="overflow-x-auto rounded-[16px] border border-default bg-card">
          <table className="w-full min-w-[640px] text-start text-[13px]">
            <thead>
              <tr className="border-b border-default text-[11.5px] font-extrabold uppercase tracking-wide text-muted">
                <th scope="col" className="px-4 py-3 text-start">{t("table.name")}</th>
                <th scope="col" className="px-4 py-3 text-start">{t("table.scope")}</th>
                <th scope="col" className="px-4 py-3 text-start">{t("table.version")}</th>
                <th scope="col" className="px-4 py-3 text-start">{t("table.status")}</th>
                <th scope="col" className="px-4 py-3 text-start">{t("table.rules")}</th>
                <th scope="col" className="px-4 py-3 text-start">{t("table.updated")}</th>
              </tr>
            </thead>
            <tbody>
              {state.templates.map((tpl) => (
                <tr key={tpl.id} className="border-b border-default/60 last:border-0 hover:bg-surface/60">
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/district/baseline-policies/${encodeURIComponent(tpl.id)}`}
                      className="font-extrabold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {tpl.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-muted-strong">
                    {tpl.scope === "district" || tpl.scope === "school" || tpl.scope === "programme"
                      ? t(`scope.${tpl.scope}`)
                      : tpl.scope}
                    {tpl.scopeRef ? ` · ${tpl.scopeRef}` : ""}
                  </td>
                  <td className="px-4 py-3 text-muted-strong">v{tpl.version}</td>
                  <td className="px-4 py-3">
                    <PolicyStatusPill status={tpl.status} />
                  </td>
                  <td className="px-4 py-3 text-muted-strong">{Array.isArray(tpl.rules) ? tpl.rules.length : 0}</td>
                  <td className="px-4 py-3 text-muted-strong">
                    {tpl.updatedAt ? format.dateTime(new Date(tpl.updatedAt), { dateStyle: "medium" }) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Policy-exception queue (Round 2): pending requests decided here —
          approve is step-up gated and applies the waiver server-side. */}
      <PolicyExceptionsQueue />

      {createOpen && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink/40 px-4" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && setCreateOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="new-policy-title" className="w-full max-w-[460px] rounded-[20px] bg-card p-6 shadow-card">
            <DialogTrap onClose={() => setCreateOpen(false)} />
            <h2 id="new-policy-title" className="font-heading text-[18px] font-bold text-ink">
              {t("create.title")}
            </h2>
            <label className="mt-4 block">
              <span className="text-[12.5px] font-extrabold text-ink-2">{t("create.nameLabel")}</span>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-subtle bg-card px-3.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
            </label>
            <div className="mt-3.5">
              <span className="text-[12.5px] font-extrabold text-ink-2">{t("editor.scopeLabel")}</span>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {(["district", "school", "programme"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={newScope === s}
                    onClick={() => setNewScope(s)}
                    className={cn(
                      "rounded-pill border px-3 py-1.5 text-[12.5px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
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
                  className="mt-2 h-10 w-full rounded-xl border border-subtle bg-card px-3.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />
              )}
            </div>
            <p className="mt-3 text-[12px] text-muted">{t("create.defaultRuleNote")}</p>
            {createError && (
              <p role="alert" className="mt-3 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] font-bold text-red-700">
                {createError}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-[12px] border border-default px-4 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {t("create.cancel")}
              </button>
              <button
                type="button"
                disabled={creating}
                onClick={() => void submitCreate()}
                className="rounded-[12px] bg-gradient-primary px-4 py-2.5 font-heading text-[13.5px] font-semibold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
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
