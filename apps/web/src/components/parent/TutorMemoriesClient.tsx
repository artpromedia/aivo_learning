"use client";

/**
 * Tutor memories — the parent-only review-and-delete surface for the small
 * notes tutors keep (Wave E S12). Design: AIVO Parent Educator Review spec §1.
 *
 * Honesty contract:
 *   • Cards render ONLY fields the tutor-svc payload actually carries
 *     (tutorKey, kind, content, createdAt, expiresAt) — Inspect expands those
 *     same fields; nothing about provenance is ever invented.
 *   • Delete asks first ("Delete this memory everywhere? This can't be
 *     undone."), and Escape means "Keep it". After a real server success the
 *     card leaves the list and a receipt line renders `memory_deleted` + a
 *     timestamp — the DELETE response carries only `{ deleted, id }`, so the
 *     receipt claims exactly that and no more.
 *   • Service unconfigured/unreachable → the honest "not active here" empty
 *     state, never an error wall (quiet-surface contract).
 *   • All controls are ≥ 44px; decisions are announced via an aria-live
 *     polite region; the dialog is keyboard-complete (Escape = keep it).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { NotebookPen, Trash2, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/cn";
import { useResult } from "@/lib/api/useResult";
import {
  deleteTutorMemory,
  isMemorySurfaceUnavailable,
  listTutorMemories,
  type TutorMemory,
} from "@/lib/api/tutor-memories";
import { Modal } from "@/components/primitives/Modal";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

/** Closed memory-kind vocabulary (packages/tutor-sdk agent-policy MEMORY_KINDS). */
const KIND_KEY: Record<string, string> = {
  strategy_preference: "kindStrategyPreference",
  interest: "kindInterest",
  trigger: "kindTrigger",
  win: "kindWin",
};

/** Tutor display name from the wire tutorKey (nova → Nova) — no invented names. */
function tutorName(tutorKey: string): string {
  return tutorKey ? tutorKey.charAt(0).toUpperCase() + tutorKey.slice(1) : tutorKey;
}

function formatDate(iso: string): string {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toLocaleDateString() : iso;
}

export function TutorMemoriesClient({ learnerId }: { learnerId: string }) {
  const t = useTranslations("parent.tutorMemories");
  const tc = useTranslations("common");

  const memories = useResult<{ memories: TutorMemory[] }>(
    () => listTutorMemories(learnerId),
    [learnerId],
    { enabled: Boolean(learnerId), identity: learnerId },
  );

  const [removed, setRemoved] = React.useState<Set<string>>(new Set());
  const [inspecting, setInspecting] = React.useState<Set<string>>(new Set());
  const [confirming, setConfirming] = React.useState<TutorMemory | null>(null);
  const [pending, setPending] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  /** Receipt lines for deletions that actually happened (server-confirmed). */
  const [receipts, setReceipts] = React.useState<Array<{ id: string; line: string }>>([]);
  /** aria-live announcement for the last decision. */
  const [announcement, setAnnouncement] = React.useState("");

  const toggleInspect = (id: string) =>
    setInspecting((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const confirmDelete = async () => {
    if (!confirming || pending) return;
    setPending(true);
    setDeleteError(null);
    const target = confirming;
    const r = await deleteTutorMemory(learnerId, target.id);
    setPending(false);
    if (r.status !== "success" || r.data?.deleted !== true) {
      // Honest failure: the dialog stays open, nothing leaves the list.
      setDeleteError(tc("states.errorToast"));
      return;
    }
    // The DELETE response is `{ deleted, id }` only — the receipt therefore
    // names the event and stamps the client-observed time, nothing more.
    const line = t("receiptLine", { event: "memory_deleted", time: new Date().toLocaleString() });
    setRemoved((prev) => new Set(prev).add(target.id));
    setReceipts((prev) => [...prev, { id: target.id, line }]);
    setAnnouncement(`${t("announceDeleted")} ${line}`);
    setConfirming(null);
  };

  const keepIt = () => {
    if (pending) return;
    setDeleteError(null);
    setConfirming(null);
    setAnnouncement(t("announceKept"));
  };

  let content: React.ReactNode;
  if (memories.status === "loading") {
    content = <Loading label={tc("states.loading")} />;
  } else if (memories.status === "error" && isMemorySurfaceUnavailable(memories.error)) {
    // Quiet-surface contract: service not wired here (or consent means no
    // agent surface exists) → honest empty state, never an error wall.
    content = (
      <EmptyState
        variant="compact"
        icon={<NotebookPen className="size-7" aria-hidden />}
        title={t("unavailableTitle")}
        body={t("unavailableBody")}
      />
    );
  } else if (memories.status === "error") {
    content = (
      <ErrorState
        title={t("errorTitle")}
        onRetry={memories.reload}
        retryLabel={tc("actions.tryAgain")}
        helpLabel={tc("actions.getHelp")}
      />
    );
  } else {
    const rows = (memories.data?.memories ?? []).filter((m) => !removed.has(m.id));
    content =
      rows.length === 0 && receipts.length === 0 ? (
        <EmptyState
          variant="compact"
          icon={<NotebookPen className="size-7" aria-hidden />}
          title={t("emptyTitle")}
          body={t("emptyBody")}
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((m) => {
            const kindKey = KIND_KEY[m.kind];
            const open = inspecting.has(m.id);
            return (
              <li key={m.id} className="rounded-card border border-subtle bg-card p-4 shadow-card">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-pill bg-primary/10 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide text-primary-dark">
                    {kindKey ? t(kindKey) : m.kind}
                  </span>
                  <span className="text-[12px] font-bold text-muted-faint">
                    {t("keptBy", { tutor: tutorName(m.tutorKey) })} · {formatDate(m.createdAt)}
                  </span>
                </div>
                <p className="mt-2 text-[14px] leading-relaxed text-ink">{m.content}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => toggleInspect(m.id)}
                    aria-expanded={open}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-[11px] border border-subtle bg-card px-4 py-2 text-[13px] font-extrabold text-ink-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {open ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
                    {open ? t("hideDetails") : t("inspect")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteError(null);
                      setConfirming(m);
                    }}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-[11px] px-4 py-2 text-[13px] font-extrabold text-error hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Trash2 className="size-4" aria-hidden /> {t("delete")}
                  </button>
                </div>
                {open && (
                  // Inspect = the fields this row REALLY carries, no more:
                  // tutor, kind, saved, forgets-on. The payload has no
                  // "used for"/provenance fields, so none are rendered.
                  <dl className="mt-3 grid gap-2 rounded-[12px] border border-subtle bg-surface px-4 py-3 sm:grid-cols-2">
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("fieldTutor")}</dt>
                      <dd className="text-[13px] font-bold text-ink">{tutorName(m.tutorKey)}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("fieldKind")}</dt>
                      <dd className="text-[13px] font-bold text-ink">{kindKey ? t(kindKey) : m.kind}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("fieldSaved")}</dt>
                      <dd className="text-[13px] font-bold text-ink">{formatDate(m.createdAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("fieldForgets")}</dt>
                      <dd className="text-[13px] font-bold text-ink">{formatDate(m.expiresAt)}</dd>
                    </div>
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
      );
  }

  return (
    <section>
      <h2 className="font-heading text-[22px] font-bold text-ink">{t("title")}</h2>
      <p className="mt-1 max-w-prose text-[13.5px] leading-relaxed text-muted">{t("note")}</p>

      <div className="mt-4">{content}</div>

      {/* Deletion receipts — one line per confirmed server delete. */}
      {receipts.length > 0 && (
        <ul className="mt-4 flex flex-col gap-1.5">
          {receipts.map((r) => (
            <li key={r.id} className="font-mono text-[12px] text-muted-faint">
              {r.line}
            </li>
          ))}
        </ul>
      )}

      {/* Decisions are announced politely for screen readers. */}
      <p aria-live="polite" role="status" className="sr-only">
        {announcement}
      </p>

      <Modal
        open={confirming !== null}
        onClose={keepIt}
        hideClose
        size="sm"
        title={t("deleteTitle")}
        description={t("deleteBody")}
        footer={
          <>
            <button
              type="button"
              onClick={() => void confirmDelete()}
              disabled={pending}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-[11px] bg-error px-5 py-2.5 text-[13.5px] font-extrabold text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error focus-visible:ring-offset-2"
            >
              <Trash2 className="size-4" aria-hidden /> {t("deleteConfirm")}
            </button>
            <button
              type="button"
              onClick={keepIt}
              disabled={pending}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[11px] border border-subtle bg-card px-5 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t("deleteKeep")}
            </button>
          </>
        }
      >
        {confirming && (
          <p className={cn("rounded-[11px] border border-subtle bg-surface px-3.5 py-2.5 text-[13px] text-muted-strong")}>
            {confirming.content}
          </p>
        )}
        {deleteError && (
          <p role="alert" className="mt-3 text-[13px] font-bold text-error">
            {deleteError}
          </p>
        )}
      </Modal>
    </section>
  );
}
