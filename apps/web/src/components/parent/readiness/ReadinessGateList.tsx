"use client";

/**
 * ReadinessGateList (design doc 05, board 1d): one row per REQUIRED
 * requirement entry — icon (✓/◐/✕/waiting), member name + role/discipline,
 * requirement source chip, due date, canonical sync state, and per-state
 * actions (remind / replace / waive / reinstate). Semantically an ordered
 * list of steps. Every mutation is server-confirmed: the row only changes
 * after the refreshed canonical readiness arrives (no optimistic success).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Check, CloudUpload, X as XIcon, Clock, FileText, MinusCircle } from "lucide-react";
import * as api from "@/lib/api";
import type { BaselineReadiness, BaselineReadinessEntry } from "@/lib/api";
import { gateRowActionsFor, gateVisualFor, type GateVisual } from "@/lib/readiness/model";
import { RequirementChip } from "./RequirementChip";
import { EvidenceStateBadge } from "./EvidenceStateBadge";
import { WaiveSheet } from "./WaiveSheet";
import { cn } from "@/lib/cn";

const VISUAL_META: Record<GateVisual, { icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>; tint: string }> = {
  done: { icon: Check, tint: "bg-emerald-50 text-emerald-700" },
  syncing: { icon: CloudUpload, tint: "bg-amber-50 text-amber-700" },
  attention: { icon: XIcon, tint: "bg-rose-50 text-rose-700" },
  waiting: { icon: Clock, tint: "bg-surface text-muted" },
  waived: { icon: MinusCircle, tint: "bg-surface text-muted" },
};

type Busy = { requirementId: string; action: "remind" | "replace" | "waive" | "reinstate" } | null;

export function ReadinessGateList({
  learnerId,
  learnerName,
  readiness,
  onReadinessChanged,
}: {
  learnerId: string;
  learnerName: string;
  readiness: BaselineReadiness;
  /** Called with fresh canonical readiness after any confirmed mutation. */
  onReadinessChanged: (next?: BaselineReadiness) => void | Promise<void>;
}) {
  const t = useTranslations("parent.readiness");
  const errorText = useErrorText();
  const tr = useTranslations("team.roles");
  const [busy, setBusy] = React.useState<Busy>(null);
  const [reminded, setReminded] = React.useState<Record<string, boolean>>({});
  const [rowError, setRowError] = React.useState<Record<string, string>>({});
  const [waiving, setWaiving] = React.useState<BaselineReadinessEntry | null>(null);
  const [waiveError, setWaiveError] = React.useState<string | null>(null);
  const [replacing, setReplacing] = React.useState<BaselineReadinessEntry | null>(null);
  const [replaceEmail, setReplaceEmail] = React.useState("");

  const clearRowError = (id: string) => setRowError((e) => ({ ...e, [id]: "" }));

  const run = async (
    entry: BaselineReadinessEntry,
    action: NonNullable<Busy>["action"],
    fn: () => Promise<{ status: string; data?: unknown; error?: { message?: string } }>,
  ) => {
    const id = entry.requirementId!;
    setBusy({ requirementId: id, action });
    clearRowError(id);
    const res = await fn();
    setBusy(null);
    if (res.status !== "success") {
      setRowError((e) => ({ ...e, [id]: t("actionFailed") }));
      return false;
    }
    await onReadinessChanged();
    return true;
  };

  const remind = (entry: BaselineReadinessEntry) =>
    run(entry, "remind", () => api.remindBaselineContributor(learnerId, entry.requirementId!)).then((ok) => {
      if (ok) setReminded((r) => ({ ...r, [entry.requirementId!]: true }));
    });

  const confirmWaive = async (reason: string) => {
    if (!waiving?.requirementId) return;
    setWaiveError(null);
    setBusy({ requirementId: waiving.requirementId, action: "waive" });
    const res = await api.waiveBaselineRequirement(learnerId, waiving.requirementId, reason);
    setBusy(null);
    if (res.status !== "success") {
      setWaiveError(errorText(res.error, t("actionFailed")));
      return;
    }
    setWaiving(null);
    await onReadinessChanged(res.data?.readiness);
  };

  const reinstate = (entry: BaselineReadinessEntry) =>
    run(entry, "reinstate", () => api.reinstateBaselineRequirement(learnerId, entry.requirementId!));

  const confirmReplace = async () => {
    if (!replacing?.requirementId) return;
    const entry = replacing;
    const email = replaceEmail.trim();
    if (!email) return;
    const ok = await run(entry, "replace", () =>
      api.replaceBaselineContributor(learnerId, entry.requirementId!, email),
    );
    if (ok) {
      setReplacing(null);
      setReplaceEmail("");
    }
  };

  const renderRow = (entry: BaselineReadinessEntry, required: boolean, index: number) => {
    const visual = gateVisualFor(entry);
    const { icon: Icon, tint } = VISUAL_META[visual];
    const actions = gateRowActionsFor(entry);
    const id = entry.requirementId ?? `derived-${index}`;
    const isBusy = (a: NonNullable<Busy>["action"]) => busy?.requirementId === entry.requirementId && busy.action === a;
    const memberLine = entry.member
      ? entry.member.displayName
      : entry.evidenceType === "iep_document" || entry.evidenceType === "support_plan" || entry.evidenceType === "other_authorized_evidence"
        ? t("gates.documentRow")
        : t("gates.unnamedMember");
    const roleLine = entry.member
      ? `${safeRole(tr, entry.member.role)}${entry.member.discipline ? ` · ${entry.member.discipline}` : ""}`
      : null;

    return (
      <li
        key={id}
        className={cn(
          "flex flex-wrap items-center gap-3.5 rounded-[16px] border border-default bg-card p-4",
          visual === "attention" && "border-rose-200 bg-rose-50/40",
        )}
      >
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", tint)}>
          {entry.member || entry.evidenceType.includes("assessment") ? (
            <Icon className="size-[18px]" aria-hidden />
          ) : (
            <FileText className="size-[18px]" aria-hidden />
          )}
        </span>
        <div className="min-w-[140px] flex-1">
          <div className="text-[14px] font-extrabold text-ink">{memberLine}</div>
          {roleLine && <div className="text-[12px] text-muted-faint">{roleLine}</div>}
          <div className="mt-1">
            <EvidenceStateBadge entry={entry} />
          </div>
          {entry.requirementId && rowError[entry.requirementId] && (
            <p role="alert" className="mt-1 text-[12px] font-bold text-red-700">
              {rowError[entry.requirementId]}
            </p>
          )}
        </div>
        <RequirementChip entry={entry} required={required} />
        <div className="flex flex-wrap gap-2">
          {actions.remind && (
            <RowButton
              label={entry.requirementId && reminded[entry.requirementId] ? t("actions.reminded") : t("actions.remind")}
              disabled={Boolean(busy) || Boolean(entry.requirementId && reminded[entry.requirementId])}
              pending={isBusy("remind")}
              pendingLabel={t("actions.working")}
              onClick={() => void remind(entry)}
            />
          )}
          {actions.replace && (
            <RowButton
              label={t("actions.replace")}
              disabled={Boolean(busy)}
              pending={isBusy("replace")}
              pendingLabel={t("actions.working")}
              onClick={() => {
                setReplacing(entry);
                setReplaceEmail("");
              }}
            />
          )}
          {actions.waive && (
            <RowButton
              label={t("actions.waive")}
              disabled={Boolean(busy)}
              pending={isBusy("waive")}
              pendingLabel={t("actions.working")}
              onClick={() => {
                setWaiveError(null);
                setWaiving(entry);
              }}
            />
          )}
          {actions.reinstate && (
            <RowButton
              label={t("actions.reinstate")}
              disabled={Boolean(busy)}
              pending={isBusy("reinstate")}
              pendingLabel={t("actions.working")}
              onClick={() => void reinstate(entry)}
            />
          )}
        </div>
      </li>
    );
  };

  return (
    <div>
      <h2 className="font-heading text-[17px] font-bold text-ink">{t("gates.requiredTitle")}</h2>
      {readiness.required.length === 0 ? (
        <p className="mt-2 rounded-[14px] border border-dashed border-subtle bg-card px-4 py-5 text-[13.5px] text-muted">
          {t("gates.emptyRequired")}
        </p>
      ) : (
        <ol className="mt-3 space-y-2.5">{readiness.required.map((e, i) => renderRow(e, true, i))}</ol>
      )}

      {readiness.optional.length > 0 && (
        <>
          <h2 className="mt-7 font-heading text-[17px] font-bold text-ink">{t("gates.optionalTitle")}</h2>
          <p className="mt-0.5 text-[12.5px] font-bold text-muted">
            {t("gates.optionalNeverBlocks", { learner: learnerName })}
          </p>
          <ol className="mt-3 space-y-2.5">{readiness.optional.map((e, i) => renderRow(e, false, i))}</ol>
        </>
      )}

      <WaiveSheet
        open={waiving !== null}
        learnerName={learnerName}
        memberName={waiving?.member?.displayName ?? null}
        busy={busy?.action === "waive"}
        error={waiveError}
        onConfirm={(reason) => void confirmWaive(reason)}
        onClose={() => setWaiving(null)}
      />

      {replacing && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink/40 px-4" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && setReplacing(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="replace-title" className="w-full max-w-[440px] rounded-[20px] bg-card p-6 shadow-card">
            <h2 id="replace-title" className="font-heading text-[18px] font-bold text-ink">
              {t("replaceDialog.title")}
            </h2>
            <p className="mt-1.5 text-[13px] text-muted">{t("replaceDialog.body")}</p>
            <label className="mt-4 block">
              <span className="text-[13px] font-extrabold text-ink-2">{t("replaceDialog.emailLabel")}</span>
              <input
                type="email"
                value={replaceEmail}
                onChange={(e) => setReplaceEmail(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-subtle bg-card px-3.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
              />
            </label>
            {replacing.requirementId && rowError[replacing.requirementId] && (
              <p role="alert" className="mt-2 text-[12.5px] font-bold text-red-700">
                {rowError[replacing.requirementId]}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setReplacing(null)}
                className="rounded-[12px] border border-default px-4 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {t("replaceDialog.cancel")}
              </button>
              <button
                type="button"
                disabled={!replaceEmail.trim() || Boolean(busy)}
                onClick={() => void confirmReplace()}
                className="rounded-[12px] bg-gradient-primary px-4 py-2.5 font-heading text-[13.5px] font-semibold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                {busy?.action === "replace" ? t("actions.working") : t("replaceDialog.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RowButton({
  label,
  pendingLabel,
  pending,
  disabled,
  onClick,
}: {
  label: string;
  pendingLabel: string;
  pending: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="rounded-[10px] border border-subtle bg-card px-3 py-2 text-[12.5px] font-extrabold text-muted-strong hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {pending ? pendingLabel : label}
    </button>
  );
}

/** team.roles only covers teacher/caregiver/therapist — anything else renders raw. */
function safeRole(tr: (k: string) => string, role: string): string {
  if (role === "teacher" || role === "caregiver" || role === "therapist") return tr(role);
  return role;
}
