"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Bookmark, Trash2, Users } from "lucide-react";
import * as api from "@/lib/api";
import type { SchoolSavedViewSurface, SchoolSavedViewWire } from "@/lib/api";
import { Modal } from "@/components/primitives/Modal";
import { cn } from "@/lib/cn";

/**
 * Durable saved views for one campus directory surface (Prompt 5, item 8).
 *
 * One toolbar button opens a Modal (the shared overlay primitive: focus
 * trap + restore, Escape, inert background) that lists the administrator's
 * personal views plus the campus's shared views, applies or deletes them,
 * and saves the CURRENT directory state under a name. Views persist
 * server-side per administrator + campus + surface, so they survive
 * logout/login and follow the admin across devices.
 *
 * `currentQuery` / `onApply` speak the surface's URL-PARAM representation
 * (string → string): applying a view replays those params through the
 * directory's own validator, so a stale stored view degrades to defaults —
 * it can never crash the surface.
 *
 * Sharing is server-gated (UserManage): the checkbox is always offered and
 * a refusal surfaces as the server's error message — honest, not guessed
 * client-side.
 */
export function SavedViewsMenu({
  schoolId,
  surface,
  currentQuery,
  onApply,
}: {
  schoolId: string | null;
  surface: SchoolSavedViewSurface;
  /** URL-param representation of the directory state to save. */
  currentQuery: Record<string, string>;
  /** Replay a stored view's params into the directory. */
  onApply: (query: Record<string, string>) => void;
}) {
  const t = useTranslations("admin.savedViews");
  const errorText = useErrorText();
  const [open, setOpen] = React.useState(false);
  const [views, setViews] = React.useState<SchoolSavedViewWire[] | null>(null);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = React.useState(false);
  const [label, setLabel] = React.useState("");
  const [shared, setShared] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const labelInputRef = React.useRef<HTMLInputElement>(null);

  const refresh = React.useCallback(() => {
    setStatus("loading");
    api.fetchSchoolSavedViews(schoolId, surface).then((read) => {
      if (read.status === "success") {
        setViews(read.data ?? []);
        setStatus("ready");
      } else {
        setViews(null);
        setStatus("error");
      }
    });
  }, [schoolId, surface]);

  React.useEffect(() => {
    if (open) {
      setFeedback(null);
      refresh();
    }
  }, [open, refresh]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = label.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setFeedback(null);
    // try/finally: a thrown rejection (network drop) must not strand the
    // form with busy=true and no message — the live region always reports.
    try {
      const res = await api.saveSchoolSavedView(schoolId, {
        surface,
        label: trimmed,
        query: currentQuery,
        shared,
      });
      if (res.status === "success") {
        setLabel("");
        setShared(false);
        setFeedback(t("savedAnnounce", { label: trimmed }));
        refresh();
      } else {
        setFeedback(errorText(res.error, t("errorGeneric")));
      }
    } catch {
      setFeedback(t("errorGeneric"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (view: SchoolSavedViewWire) => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.deleteSchoolSavedView(view.id, schoolId);
      if (res.status === "success") {
        setFeedback(t("deletedAnnounce", { label: view.label }));
        refresh();
      } else {
        setFeedback(errorText(res.error, t("errorGeneric")));
      }
    } catch {
      setFeedback(t("errorGeneric"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-input border border-default bg-card px-3.5 text-[12.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <Bookmark className="size-4" aria-hidden />
        {t("button")}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("dialogTitle")}
        description={t("dialogDescription")}
        size="md"
        initialFocus={labelInputRef}
      >
        {/* Save/delete/error feedback — announced to screen readers too. */}
        <div role="status" aria-live="polite" className={cn("text-[12.5px] font-bold", feedback ? "mb-3 text-ink-2" : "sr-only")}>
          {feedback}
        </div>

        {status === "loading" ? (
          <p className="text-[13px] font-bold text-muted">{t("loading")}</p>
        ) : status === "error" ? (
          <p className="text-[13px] font-bold text-muted">{t("errorGeneric")}</p>
        ) : (views ?? []).length === 0 ? (
          <p className="text-[13px] font-bold text-muted">{t("empty")}</p>
        ) : (
          <ul className="space-y-1.5" aria-label={t("dialogTitle")}>
            {(views ?? []).map((view) => (
              <li key={view.id} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onApply(view.query);
                    setOpen(false);
                  }}
                  aria-label={t("applyAria", { label: view.label })}
                  className="flex min-h-[40px] min-w-0 flex-1 items-center gap-2 rounded-input border border-default bg-surface px-3 text-start text-[13px] font-extrabold text-ink hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="min-w-0 flex-1 truncate">{view.label}</span>
                  {view.shared ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-pill bg-primary/10 px-2 py-0.5 text-[11px] font-extrabold text-primary">
                      <Users className="size-3" aria-hidden />
                      {view.ownerName ? t("sharedBy", { name: view.ownerName }) : t("sharedBadge")}
                    </span>
                  ) : null}
                </button>
                {view.own || view.shared ? (
                  <button
                    type="button"
                    onClick={() => remove(view)}
                    disabled={busy}
                    aria-label={t("deleteAria", { label: view.label })}
                    className="grid size-10 shrink-0 place-items-center rounded-input border border-default text-muted hover:bg-surface hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={save} className="mt-5 space-y-2.5 border-t border-default pt-4">
          <h3 className="text-[13px] font-extrabold text-ink">{t("saveHeading")}</h3>
          <div>
            <label htmlFor={`saved-view-label-${surface}`} className="mb-1 block text-[12px] font-extrabold text-muted-strong">
              {t("labelLabel")}
            </label>
            <input
              id={`saved-view-label-${surface}`}
              ref={labelInputRef}
              type="text"
              value={label}
              maxLength={80}
              onChange={(event) => setLabel(event.target.value)}
              placeholder={t("labelPlaceholder")}
              className="min-h-[40px] w-full rounded-input border border-default bg-surface px-3 text-[13px] font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
          </div>
          <label className="flex items-center gap-2 text-[12.5px] font-bold text-ink-2">
            <input
              type="checkbox"
              checked={shared}
              onChange={(event) => setShared(event.target.checked)}
              className="size-4 rounded border-default accent-[var(--color-primary,var(--brand-600))]"
            />
            {t("shareLabel")}
          </label>
          <button
            type="submit"
            disabled={busy || label.trim().length === 0}
            className="min-h-[40px] rounded-input bg-primary px-4 text-[12.5px] font-extrabold text-white hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-50"
          >
            {t("save")}
          </button>
        </form>
      </Modal>
    </>
  );
}
