"use client";

/**
 * The three decisions the review editor never makes for the teacher
 * (CONTRACT.md §1): a draft that changed elsewhere (409), an unsaved copy
 * found on this device, and leaving with unsaved edits.
 */
import { useTranslations } from "next-intl";
import { GitCompareArrows } from "lucide-react";
import type { FieldDiff } from "@/lib/api/teacher-curriculum";
import { formatDateTime } from "@/lib/time";
import { Button, Modal } from "@/components/primitives";
import { Spinner } from "@/components/states";

/** Per-field "Here … / Rev N …" comparison. */
export function FieldDiffList({ diff, revision }: { diff: FieldDiff[]; revision: number }) {
  const t = useTranslations("teacher.curriculum");
  return (
    <ul className="flex flex-col gap-2">
      {diff.map((field, i) => (
        <li key={`${field.path}-${i}`} className="rounded-md border border-amber-200 bg-card px-3 py-2" data-diff-path={field.path}>
          <div className="text-sm font-extrabold text-ink">{field.label}</div>
          <dl className="mt-1 grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[max-content_minmax(0,1fr)]">
            <dt className="font-bold text-muted-strong">{t("conflict.mine")}</dt>
            <dd className="whitespace-pre-wrap break-words rounded-sm bg-primary/5 px-1.5 text-ink">
              {field.mine ?? <span className="text-muted">{t("conflict.absent")}</span>}
            </dd>
            <dt className="font-bold text-muted-strong">{t("conflict.theirs", { revision })}</dt>
            <dd className="whitespace-pre-wrap break-words px-1.5 text-ink">
              {field.theirs ?? <span className="text-muted">{t("conflict.absent")}</span>}
            </dd>
          </dl>
        </li>
      ))}
    </ul>
  );
}

export interface RevisionConflictPanelProps {
  /** The revision now stored on the server. */
  revision: number;
  diff: FieldDiff[];
  /** "loading" | "error" while the stored copy is being fetched to compare against. */
  stored: "ready" | "loading" | "error";
  onRetryStored: () => void;
  onKeepMine: () => void;
  onTakeTheirs: () => void;
}

/** 409 revision_conflict: shown until the teacher chooses. Nothing resolves it silently. */
export function RevisionConflictPanel({
  revision,
  diff,
  stored,
  onRetryStored,
  onKeepMine,
  onTakeTheirs,
}: RevisionConflictPanelProps) {
  const t = useTranslations("teacher.curriculum");
  const tc = useTranslations("common");
  return (
    <section
      role="alert"
      aria-labelledby="curriculum-conflict-title"
      data-state-id="conflict"
      className="rounded-card border border-amber-300 bg-amber-50 p-4"
    >
      <p className="text-sm font-bold leading-relaxed text-amber-900">{t("conflict.changedElsewhere", { revision })}</p>
      <div className="mt-3 flex items-center gap-2">
        <GitCompareArrows className="size-[18px] text-amber-700" aria-hidden />
        <h3 id="curriculum-conflict-title" className="text-base font-extrabold text-amber-900">
          {t("conflict.title")}
        </h3>
      </div>
      <div className="mt-2">
        {stored === "loading" && (
          <div role="status" className="flex items-center gap-2 text-sm text-amber-900">
            <Spinner className="size-4 border-2" />
            {t("conflict.loadingStored", { revision })}
          </div>
        )}
        {stored === "error" && (
          <div className="flex flex-wrap items-center gap-2.5 text-sm text-amber-900">
            <span>{t("conflict.storedUnavailable", { revision })}</span>
            <Button variant="secondary" size="sm" shape="rounded" className="h-8 px-3 text-xs" onClick={onRetryStored}>
              {tc("actions.tryAgain")}
            </Button>
          </div>
        )}
        {stored === "ready" && diff.length === 0 && <p className="text-sm text-amber-900">{t("conflict.noDiff")}</p>}
        {stored === "ready" && diff.length > 0 && <FieldDiffList diff={diff} revision={revision} />}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" shape="rounded" disabled={stored !== "ready"} onClick={onKeepMine}>
          {t("conflict.keepMine", { revision })}
        </Button>
        <Button variant="secondary" size="sm" shape="rounded" disabled={stored !== "ready"} onClick={onTakeTheirs}>
          {t("conflict.takeTheirs", { revision })}
        </Button>
      </div>
      <p className="mt-2 text-xs font-bold text-amber-900">{t("conflict.blocked")}</p>
    </section>
  );
}

export interface LocalDraftOfferProps {
  storedAt: string;
  /** The revision the unsaved copy was made on. */
  baseRevision: number;
  /** The revision now saved on the server. */
  currentRevision: number;
  diff: FieldDiff[];
  onRestore: () => void;
  onDiscard: () => void;
}

/** An unsaved copy kept on this device, offered back before the editor is usable. */
export function LocalDraftOffer({ storedAt, baseRevision, currentRevision, diff, onRestore, onDiscard }: LocalDraftOfferProps) {
  const t = useTranslations("teacher.curriculum");
  const moved = baseRevision !== currentRevision;
  return (
    <section
      role="alert"
      aria-labelledby="curriculum-local-draft-title"
      className="rounded-card border border-amber-300 bg-amber-50 p-4"
    >
      <h3 id="curriculum-local-draft-title" className="text-base font-extrabold text-amber-900">
        {t("localDraft.title", { date: formatDateTime(storedAt) })}
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-amber-900">
        {moved
          ? t("localDraft.bodyMoved", { base: baseRevision, current: currentRevision })
          : t("localDraft.bodySame", { revision: currentRevision })}
      </p>
      {diff.length > 0 && (
        <div className="mt-2">
          <FieldDiffList diff={diff} revision={currentRevision} />
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" shape="rounded" onClick={onRestore}>
          {moved ? t("conflict.keepMine", { revision: currentRevision }) : t("localDraft.restore")}
        </Button>
        <Button variant="secondary" size="sm" shape="rounded" onClick={onDiscard}>
          {t("localDraft.discard")}
        </Button>
      </div>
      <p className="mt-2 text-xs font-bold text-amber-900">{t("localDraft.blocked")}</p>
    </section>
  );
}

export interface LeaveDialogProps {
  open: boolean;
  editCount: number;
  /** The saved revision the edits sit on; null when the server reports none. */
  revision: number | null;
  /** The edits are also kept in this browser's storage. */
  keptLocally: boolean;
  /** Saving is not possible right now (unresolved conflict). */
  canSave: boolean;
  saving: boolean;
  onSaveAndLeave: () => void;
  onStay: () => void;
  onDiscard: () => void;
}

/** Save and leave / Stay / Discard edits. Escape and the backdrop mean Stay. */
export function LeaveDialog({
  open,
  editCount,
  revision,
  keptLocally,
  canSave,
  saving,
  onSaveAndLeave,
  onStay,
  onDiscard,
}: LeaveDialogProps) {
  const t = useTranslations("teacher.curriculum");
  return (
    <Modal
      open={open}
      onClose={onStay}
      role="alertdialog"
      hideClose
      title={t("leave.title", { count: editCount })}
      description={
        keptLocally && revision !== null ? t("leave.bodyKept", { revision }) : t("leave.bodyNotKept")
      }
      footer={
        <>
          <Button shape="rounded" fullWidth loading={saving} disabled={!canSave} onClick={onSaveAndLeave}>
            {t("leave.saveAndLeave")}
          </Button>
          <Button variant="secondary" shape="rounded" fullWidth disabled={saving} onClick={onStay}>
            {t("leave.stay")}
          </Button>
          <Button variant="danger" shape="rounded" fullWidth disabled={saving} onClick={onDiscard}>
            {t("leave.discard")}
          </Button>
        </>
      }
    />
  );
}
