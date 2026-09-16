"use client";

import * as React from "react";
import { Pencil, Trash2, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import type { GradeCategory } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import { Input, Label } from "@/components/primitives/Input";
import { FieldError } from "@/components/states/FieldError";
import { ConflictResolver, type ConflictField } from "@/components/shared/ConflictResolver";

/**
 * One grade-category row (design board 1c): display row (name · effective
 * share · Edit · Delete) ⇄ inline edit form (name, weight, Cancel/Save).
 *
 *   • Enter saves, Esc cancels; Tab order name → weight → Cancel → Save.
 *   • weight must be a finite number > 0 (FieldError inline).
 *   • Save sends If-Match (row updatedAt); 412 renders the yours/theirs
 *     ConflictResolver inline — Take theirs reseeds, Apply anyway re-sends
 *     once with the fresh version.
 *   • Delete is a two-stage inline confirm carrying the reassignment
 *     sentence (assignments keep scores, move to Uncategorized).
 *   • The row locks with a spinner while saving; failures keep the draft
 *     byte-identical and Save doubles as Retry.
 *
 * One row edits at a time — the PARENT enforces that via `editing` +
 * `onRequestEdit` and the dirty guard; this row reports draft state up
 * through `onDirtyChange` / `onDraftWeightChange` so the live total counts
 * the drafted value.
 */
export interface CategoryEditorRowProps {
  category: GradeCategory;
  /** Effective share (0–100) under the relative policy; null hides the share chip. */
  effectiveShare: number | null;
  editing: boolean;
  onRequestEdit: () => void;
  onCloseEdit: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onDraftWeightChange: (weight: number | null) => void;
  /** percent_100 policy: visible reason while Σ≠100 — Save disabled, described by the total bar. */
  saveBlocked?: boolean;
  saveBlockedDescribedBy?: string;
  onSaved: () => void;
  onDeleted: () => void;
}

const DISARM_MS = 5000;

export function CategoryEditorRow({
  category,
  effectiveShare,
  editing,
  onRequestEdit,
  onCloseEdit,
  onDirtyChange,
  onDraftWeightChange,
  saveBlocked,
  saveBlockedDescribedBy,
  onSaved,
  onDeleted,
}: CategoryEditorRowProps) {
  const t = useTranslations("teacher.assignments");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const [name, setName] = React.useState(category.name);
  const [weight, setWeight] = React.useState(String(category.weight));
  const [version, setVersion] = React.useState(category.updatedAt);
  const [weightErr, setWeightErr] = React.useState<string | null>(null);
  const [nameErr, setNameErr] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [conflict, setConflict] = React.useState<{ theirs: GradeCategory; serverUpdatedAt?: string; serverUpdatedBy?: string } | null>(null);
  const [applied, setApplied] = React.useState(false); // "Apply anyway" is a one-shot per conflict
  const [armDelete, setArmDelete] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [flash, setFlash] = React.useState(false);
  const disarmTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const nameId = React.useId();
  const weightId = React.useId();

  // (Re)seed the draft whenever editing opens or the record refreshes.
  React.useEffect(() => {
    if (editing) {
      setName(category.name);
      setWeight(String(category.weight));
      setVersion(category.updatedAt);
      setWeightErr(null);
      setNameErr(null);
      setSaveError(null);
      setConflict(null);
      setApplied(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, category.id]);

  const weightNum = weight.trim() === "" ? NaN : Number(weight);
  const weightValid = Number.isFinite(weightNum) && weightNum > 0;
  const dirty = editing && (name.trim() !== category.name || (weightValid && weightNum !== category.weight) || (!weightValid && weight.trim() !== String(category.weight)));

  React.useEffect(() => {
    onDirtyChange(dirty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty]);
  React.useEffect(() => {
    if (editing) onDraftWeightChange(weightValid ? weightNum : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, weight]);

  React.useEffect(() => () => { if (disarmTimer.current) clearTimeout(disarmTimer.current); }, []);

  const validate = (): boolean => {
    let ok = true;
    if (!name.trim()) { setNameErr(t("nameRequired")); ok = false; } else setNameErr(null);
    if (!weightValid) { setWeightErr(t("weightInvalid")); ok = false; } else setWeightErr(null);
    return ok;
  };

  const save = async (ifMatchOverride?: string) => {
    if (!validate() || saving || saveBlocked) return;
    setSaving(true);
    setSaveError(null);
    const r = await api.updateGradeCategory(
      category.id,
      { name: name.trim(), weight: weightNum },
      { ifMatch: ifMatchOverride ?? version },
    );
    setSaving(false);
    if (r.status === "success") {
      setConflict(null);
      setFlash(true);
      setTimeout(() => setFlash(false), 900);
      onDirtyChange(false);
      onSaved(); // row re-renders from the reloaded record; gradebook re-reads
      onCloseEdit();
      return;
    }
    if (r.error?.code === "VERSION_CONFLICT") {
      const details = (r.error.details ?? {}) as { serverRecord?: { category?: GradeCategory }; serverUpdatedAt?: string; serverUpdatedBy?: string };
      const theirs = details.serverRecord?.category;
      if (theirs) {
        setConflict({ theirs, serverUpdatedAt: details.serverUpdatedAt, serverUpdatedBy: details.serverUpdatedBy });
        setApplied(false);
        return;
      }
    }
    // Draft stays byte-identical; Save doubles as Retry.
    setSaveError(r.error?.message && r.error.message !== "version_conflict" ? r.error.message : tc("validation.saveFailed"));
  };

  const conflictFields: ConflictField[] = [
    { key: "name", label: t("categoryNameLabel") },
    { key: "weight", label: t("weight") },
  ];

  const armOrDelete = async () => {
    if (!armDelete) {
      setArmDelete(true);
      if (disarmTimer.current) clearTimeout(disarmTimer.current);
      disarmTimer.current = setTimeout(() => setArmDelete(false), DISARM_MS);
      return;
    }
    if (disarmTimer.current) clearTimeout(disarmTimer.current);
    setDeleting(true);
    const r = await api.deleteGradeCategory(category.id);
    setDeleting(false);
    setArmDelete(false);
    if (r.status === "success") onDeleted();
    else setSaveError(errorText(r.error, tc("validation.saveFailed")));
  };

  if (!editing) {
    return (
      <div
        className={cn(
          "flex items-center gap-2 rounded-[11px] border border-subtle px-3 py-2 transition-colors motion-reduce:transition-none",
          flash && "border-emerald-300 bg-emerald-50",
        )}
      >
        <span className="min-w-0 flex-1 truncate text-[13.5px] font-extrabold text-ink">{category.name}</span>
        {effectiveShare != null ? (
          <span className="shrink-0 text-[12px] font-bold text-muted" title={`×${category.weight}`}>
            {t("effectiveShare", { share: effectiveShare })}
          </span>
        ) : (
          <span className="shrink-0 text-[12.5px] font-bold text-muted">{`×${category.weight}`}</span>
        )}
        {!armDelete && (
          <>
            <button
              type="button"
              onClick={onRequestEdit}
              aria-label={t("editCategoryA11y", { name: category.name })}
              className="shrink-0 text-muted-faint hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Pencil className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={armOrDelete}
              aria-label={t("deleteCategoryA11y", { name: category.name })}
              className="shrink-0 text-muted-faint hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          </>
        )}
        {armDelete && (
          <span className="flex shrink-0 items-center gap-1.5">
            <span className="max-w-[190px] text-[11.5px] leading-tight text-muted">{t("categoryDeleteNote")}</span>
            <button
              type="button"
              onClick={() => { setArmDelete(false); if (disarmTimer.current) clearTimeout(disarmTimer.current); }}
              className="rounded-[8px] border border-subtle px-2 py-1 text-[11.5px] font-extrabold text-muted-strong hover:bg-surface"
            >
              {tc("actions.cancel")}
            </button>
            <button
              type="button"
              onClick={armOrDelete}
              disabled={deleting}
              className="inline-flex items-center gap-1 rounded-[8px] bg-error px-2 py-1 text-[11.5px] font-extrabold text-white hover:brightness-95 disabled:opacity-60"
            >
              {deleting && <Loader2 className="size-3 animate-spin" aria-hidden />}
              {t("confirmDelete")}
            </button>
          </span>
        )}
        {saveError && !armDelete && (
          <span role="alert" className="sr-only">{saveError}</span>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-[11px] border border-primary/40 bg-primary/5 px-3 py-2.5">
      <div
        className="flex items-end gap-2"
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); void save(); }
          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCloseEdit(); }
        }}
      >
        <div className="min-w-0 flex-1">
          <Label htmlFor={nameId}>{t("categoryNameLabel")}</Label>
          <Input id={nameId} value={name} disabled={saving} onChange={(e) => setName(e.target.value)} state={nameErr ? "error" : "default"} />
        </div>
        <div className="w-20">
          <Label htmlFor={weightId}>{t("weight")}</Label>
          <Input
            id={weightId}
            type="number"
            inputMode="decimal"
            value={weight}
            disabled={saving}
            onChange={(e) => setWeight(e.target.value)}
            onBlur={() => setWeightErr(weightValid ? null : t("weightInvalid"))}
            state={weightErr ? "error" : "default"}
          />
        </div>
        <button
          type="button"
          onClick={onCloseEdit}
          disabled={saving}
          className="mb-px rounded-[10px] border border-subtle bg-card px-3 py-2.5 text-[12.5px] font-extrabold text-muted-strong hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {tc("actions.cancel")}
        </button>
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving || saveBlocked}
          aria-describedby={saveBlocked ? saveBlockedDescribedBy : undefined}
          className="mb-px inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-primary px-3 py-2.5 text-[12.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {saving && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
          {saving ? t("rowSaving") : tc("actions.save")}
        </button>
      </div>
      {nameErr && <FieldError>{nameErr}</FieldError>}
      {weightErr && <FieldError>{weightErr}</FieldError>}
      {saveBlocked && (
        <p className="mt-1.5 text-[12px] font-bold text-amber-700">{t("saveNeeds100")}</p>
      )}
      {saveError && (
        <p role="alert" aria-live="assertive" className="mt-1.5 text-[12.5px] font-bold text-red-600">{saveError}</p>
      )}
      {conflict && (
        <ConflictResolver
          className="mt-2"
          fields={conflictFields}
          yours={{ name: name.trim(), weight: weightValid ? weightNum : weight }}
          theirs={{ name: conflict.theirs.name, weight: conflict.theirs.weight }}
          serverUpdatedAt={conflict.serverUpdatedAt}
          serverUpdatedBy={conflict.serverUpdatedBy}
          pending={saving}
          onTakeTheirs={() => {
            setName(conflict.theirs.name);
            setWeight(String(conflict.theirs.weight));
            setVersion(conflict.serverUpdatedAt ?? conflict.theirs.updatedAt);
            setConflict(null);
          }}
          onApplyAnyway={() => {
            if (applied) return; // one explicit overwrite per conflict, never a loop
            setApplied(true);
            void save(conflict.serverUpdatedAt ?? conflict.theirs.updatedAt);
          }}
        />
      )}
    </div>
  );
}
