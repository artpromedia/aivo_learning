"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  Sparkles,
  CalendarClock,
  ShieldCheck,
  Gauge,
  Check,
  MessageSquarePlus,
  Pencil,
  Undo2,
  MessageSquare,
  FileText,
  CalendarDays,
  Bell,
  Sun,
  type LucideIcon,
} from "lucide-react";
import type { Recommendation, Notification } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/time";
import { useToast } from "@/components/primitives/Toast";
import Link from "next/link";
import { useLocale } from "next-intl";
import { CompactEmptyState, PartialDataState, dateLabel, timeLabel } from "@/components/home";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { useParentLearners } from "../ParentLearnerContext";

type Mode = "open" | "context" | "amend" | "decline" | "applied" | "amended" | "declined" | "context_added";

// A card starts in the state its ROW is in (Recommendation.status ← brain_recommendations.status):
// a row the server already decided renders as decided, never as an open card whose Accept /
// Amend / Deny the respond route would answer with 409. Only a pending row opens.
const MODE_FROM_STATUS: Record<Recommendation["status"], Mode> = {
  pending: "open", applied: "applied", amended: "amended", context_added: "context_added", declined: "declined",
};

const CAT: Record<Recommendation["category"], { icon: LucideIcon; tint: string }> = {
  plan: { icon: Sparkles, tint: "bg-action/10 text-action" },
  schedule: { icon: CalendarClock, tint: "bg-orange-50 text-orange-700" },
  accommodation: { icon: ShieldCheck, tint: "bg-teal-50 text-teal-700" },
  pacing: { icon: Gauge, tint: "bg-sky-50 text-sky-700" },
};

/**
 * Inbox return context (Deploy — Staging journey evidence, notification
 * destinations: "back preserves inbox context").
 *
 * This inbox scrolls the WINDOW and its three lists load asynchronously. When
 * the parent opens a destination and comes back, the App Router remounts this
 * segment, the browser restores the history entry's scroll against the SHORT
 * loading skeleton (clamped to a few dozen pixels), and nothing re-applies it
 * once the rows arrive — the parent lands at the top of a list they were half
 * way down. There is no router-level hook for this, and changing global scroll
 * restoration would fight every other route; so the view remembers its own
 * return context at the moment a row is activated and re-applies it ONCE,
 * after its lists have settled, against the row that was activated (a stable
 * anchor) rather than a raw offset that the sections above may have shifted.
 *
 * Scope rules (deliberately narrow — no competing restoration):
 *   - keyed by this page's URL (pathname + search: the tab / learner context
 *     the history entry carries), in process memory: it survives a client-side
 *     back-navigation and nothing else (a reload starts clean, as it should);
 *   - consumed only when the history stack shows we came BACK to the entry we
 *     left from (a fresh forward visit to the same URL never restores);
 *   - applied once, after the notification list has rendered and the sections
 *     above it have settled — bounded by a short cap so a section that never
 *     settles cannot hold the restore hostage;
 *   - restored and dropped only by a mount that FOUND it pending. A row opened
 *     on a mount saves a context for the next mount, and the mount that saved
 *     it never touches it. It used to: the restore check re-read the store
 *     every time the list or the sections above changed state, so a row
 *     opened while those sections were still loading had its context found,
 *     judged "not a back-navigation" (the history push had not committed yet)
 *     and deleted by the view being left. Deploy — Staging run 43343577289:
 *     the roster took 1.1 to 1.4 s after a deploy and the journey came back
 *     to scrollY 89 and 0 from departures of 240 and 453.
 */
interface InboxReturnContext {
  scrollY: number;
  anchorId: string;
  /** The activated row's viewport top at departure — restore re-places it there. */
  anchorTop: number;
  historyLength: number;
  savedAt: number;
}
const RETURN_CONTEXT = new Map<string, InboxReturnContext>();
const RETURN_CONTEXT_TTL_MS = 10 * 60_000;
/** Upper bound on waiting for the sections above the list before restoring anyway. */
const RETURN_SETTLE_CAP_MS = 1_500;

function inboxKey(): string {
  if (typeof window === "undefined") return "";
  return `${window.location.pathname}${window.location.search}`;
}

/** Remember where the parent left this inbox from, just before a row navigates away. */
export function rememberInboxReturnContext(anchorId: string, anchorEl: Element | null): void {
  if (typeof window === "undefined") return;
  RETURN_CONTEXT.set(inboxKey(), {
    scrollY: window.scrollY,
    anchorId,
    anchorTop: anchorEl ? anchorEl.getBoundingClientRect().top : 0,
    historyLength: window.history.length,
    savedAt: Date.now(),
  });
}

/** Test seam: the pending return context for the current inbox URL, if any. */
export function peekInboxReturnContext(): InboxReturnContext | null {
  return RETURN_CONTEXT.get(inboxKey()) ?? null;
}

function cssEscape(value: string): string {
  return typeof CSS !== "undefined" && typeof CSS.escape === "function" ? CSS.escape(value) : value.replace(/["\\]/g, "\\$&");
}

const NOTIF_ICON: Record<Notification["kind"], { icon: LucideIcon; tint: string }> = {
  message: { icon: MessageSquare, tint: "bg-action/10 text-action" },
  report: { icon: FileText, tint: "bg-teal-50 text-teal-700" },
  session: { icon: CalendarDays, tint: "bg-orange-50 text-orange-700" },
  system: { icon: Bell, tint: "bg-slate-100 text-muted-strong" },
  recommendation: { icon: Sparkles, tint: "bg-action/10 text-action" },
};

export function NotificationsView() {
  const t = useTranslations("parent.notifications");
  const tc = useTranslations("common");
  const { activeLearner } = useParentLearners();
  const id = activeLearner?.id ?? "";
  const name = activeLearner?.firstName ?? tc("aLearner");

  // Stay in "loading" until the parent's active learner resolves — otherwise the URL builder
  // emits /api/family/recommendations/ with an empty :learnerId, which family-svc 404s.
  const recs = useResult(
    () => api.listRecommendations(id),
    [id],
    { enabled: Boolean(id), identity: id },
  );
  const notifs = useResult(() => api.listNotifications(), []);
  // G1 aggregate — the same task list the home inbox composes, served in one
  // read; this page is the home's "All tasks" destination, so the two must
  // show the same tasks.
  const aggregate = useResult(
    () => api.listParentTasks(id),
    [id],
    { enabled: Boolean(id), identity: id },
  );

  // Locally-cleared unread ids: mark-read persists server-side (POST mark-read),
  // and this keeps the dot cleared immediately without a full refetch. On reload
  // the row comes back with read:true, so the two stay consistent.
  const [readIds, setReadIds] = React.useState<Set<string>>(new Set());
  // Rows whose mark-read write failed. Navigation is never blocked or
  // reverted by the write, so the failure surfaces here as a retryable
  // status the parent finds when they come back.
  const [failedIds, setFailedIds] = React.useState<Set<string>>(new Set());
  const markRead = React.useCallback(async (nid: string) => {
    setReadIds((prev) => {
      if (prev.has(nid)) return prev;
      const next = new Set(prev);
      next.add(nid);
      return next;
    });
    setFailedIds((prev) => {
      if (!prev.has(nid)) return prev;
      const next = new Set(prev);
      next.delete(nid);
      return next;
    });
    // Real persistence — awaited write to comms-svc. Roll back the local clear if it fails.
    const r = await api.markNotificationRead([nid]);
    if (r.status !== "success") {
      setReadIds((prev) => {
        const next = new Set(prev);
        next.delete(nid);
        return next;
      });
      setFailedIds((prev) => new Set(prev).add(nid));
    }
  }, []);

  // Restore the return context (see RETURN_CONTEXT above) once: after the
  // notification list has rendered (the anchor row exists) and the sections
  // above it have settled — or the settle cap elapses — re-place the activated
  // row where it was at departure. Bounded frames, no polling, no sleeps.
  //
  // The context this mount may restore is the one that was pending for this
  // URL when it mounted, read once. Anything saved later was saved by a row
  // opened on this mount and belongs to the mount a back-navigation produces.
  const [pendingReturn] = React.useState<{ key: string; saved: InboxReturnContext } | null>(() => {
    if (typeof window === "undefined") return null;
    const key = inboxKey();
    const saved = RETURN_CONTEXT.get(key);
    return saved ? { key, saved } : null;
  });
  const restoredRef = React.useRef(false);
  const listSettled = notifs.status === "success";
  const asideSettled = !recs.isFetching && !aggregate.isFetching;
  React.useEffect(() => {
    if (restoredRef.current || !pendingReturn || !listSettled || typeof window === "undefined") return;
    const { key, saved } = pendingReturn;
    const consume = () => {
      // Drop only the context this mount was handed. A newer one under the
      // same URL was saved by a row opened here; it is not this mount's.
      if (RETURN_CONTEXT.get(key) === saved) RETURN_CONTEXT.delete(key);
      restoredRef.current = true;
    };
    // A back-navigation lands on the entry we left with the same stack depth
    // the forward push produced (+1); a fresh visit pushed a new entry.
    const cameBack = window.history.length === saved.historyLength + 1;
    if (!cameBack || Date.now() - saved.savedAt > RETURN_CONTEXT_TTL_MS) {
      consume();
      return;
    }
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const apply = () => {
      frame = window.requestAnimationFrame(() => {
        // Consumed when the scroll is applied, not when it is scheduled: a
        // state change in the frame between cancels this callback, and the
        // re-run must still find the restore owed.
        consume();
        const row = document.querySelector(
          `[data-testid="notif-row"][data-notification-id="${cssEscape(saved.anchorId)}"]`,
        );
        const target = row ? row.getBoundingClientRect().top + window.scrollY - saved.anchorTop : saved.scrollY;
        window.scrollTo(0, Math.max(0, Math.round(target)));
        // One bounded correction: a late layout shift above the anchor (fonts,
        // images) can move it after the first paint. Re-apply once, never loop.
        frame = window.requestAnimationFrame(() => {
          if (!row) return;
          const drift = row.getBoundingClientRect().top - saved.anchorTop;
          if (Math.abs(drift) > 2) window.scrollTo(0, Math.max(0, Math.round(window.scrollY + drift)));
        });
      });
    };
    if (asideSettled) apply();
    else timer = setTimeout(apply, RETURN_SETTLE_CAP_MS);
    return () => {
      if (timer) clearTimeout(timer);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [listSettled, asideSettled, pendingReturn]);

  const [modes, setModes] = React.useState<Record<string, Mode>>({});
  const setMode = (rid: string, m: Mode) => setModes((s) => ({ ...s, [rid]: m }));
  const modeOf = (r: Recommendation): Mode => modes[r.id] ?? MODE_FROM_STATUS[r.status];

  const pending = (recs.data ?? []).filter((r) => {
    const m = modeOf(r);
    return m === "open" || m === "context" || m === "amend" || m === "decline";
  }).length;

  return (
    <div data-testid="notif-root">
      <header className="mb-6 border-b border-default pb-5">
      <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-base text-muted">{t("subtitle", { learner: name })}</p>
      </header>

      <div className="mt-5 max-w-[960px]">
        <AllTasksSection
          aggregate={aggregate.status === "success" ? aggregate.data ?? null : null}
          failed={aggregate.status === "error"}
          onRetry={aggregate.reload}
          learnerId={id}
        />
        <div className="mb-3.5 flex items-center gap-2.5">
          <span className="grid size-[30px] place-items-center rounded-md bg-action/10">
            <Sparkles className="size-[17px] text-action" aria-hidden />
          </span>
          <span className="font-heading text-lg font-bold text-ink">{t("recsHeading", { learner: name })}</span>
          {recs.status === "success" && pending > 0 && (
            <span className="rounded-sm bg-action/10 px-2.5 py-1 text-xs font-extrabold text-action">
              {t("toReview", { count: pending })}
            </span>
          )}
        </div>

        {recs.status === "loading" && <Loading label={tc("states.loading")} />}
        {recs.status === "error" && (
          <ErrorState
            title={t("errorTitle")}
            onRetry={recs.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {recs.status === "success" && (recs.data?.length ?? 0) === 0 && (
          <EmptyState title={t("empty")} body={t("emptyBody", { learner: name })} variant="compact" />
        )}
        {recs.status === "success" && (recs.data?.length ?? 0) > 0 && (
          <div className="mb-7 flex flex-col gap-3">
            {recs.data!.map((r) => (
              <RecCard key={r.id} rec={r} name={name} mode={modeOf(r)} setMode={(m) => setMode(r.id, m)} />
            ))}
          </div>
        )}

        {/* Other updates — wired to listNotifications */}
        <div className="mb-3 font-heading  font-bold text-ink">{t("otherUpdates")}</div>
        {notifs.status === "loading" && <Loading label={tc("states.loading")} />}
        {notifs.status === "error" && (
          <ErrorState onRetry={notifs.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {notifs.status === "success" && (notifs.data?.length ?? 0) === 0 && (
          <p className="rounded-lg border border-default bg-card px-4 py-5 text-sm text-muted">{t("empty")}</p>
        )}
        {notifs.status === "success" && (notifs.data?.length ?? 0) > 0 && (
          <ul className="flex flex-col gap-2.5">
            {notifs.data!.map((n) => (
              <NotificationRow
                key={n.id}
                n={n}
                unread={!n.read && !readIds.has(n.id)}
                failed={failedIds.has(n.id)}
                onMarkRead={() => void markRead(n.id)}
                onOpen={(rowEl) => rememberInboxReturnContext(n.id, rowEl)}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/**
 * One row of "Other updates".
 *
 * The open control is a real `<a>` (so middle-click, copy-link and direct
 * navigation all work) pointing at the SERVER-resolved destination; the
 * mark-read button is its grid SIBLING, never nested inside it. A row whose
 * destination is `none` (legacy row with no link, an unrecognized or foreign
 * link, or metadata that contradicts itself) is informational: it renders
 * the same content with no link affordance and stays mark-readable. The
 * destination page authorizes — arriving there is not permission to read it.
 */
function NotificationRow({
  n,
  unread,
  failed,
  onMarkRead,
  onOpen,
}: {
  n: Notification;
  unread: boolean;
  failed: boolean;
  onMarkRead: () => void;
  /** Called with the row element just before the open link navigates (return-context capture). */
  onOpen?: (rowEl: Element | null) => void;
}) {
  const t = useTranslations("parent.notifications");
  const tc = useTranslations("common");
  const { icon: Icon, tint } = NOTIF_ICON[n.kind];
  const navigable = n.destination.kind !== "none" && n.destination.path !== null;

  // New-school-year notice (docs/onboarding/dob-grade-wire-contract.md): the
  // row's destination is the learner's edit page, and the affordance is a
  // localized one-tap "Change grade" (the title/body strings are the server's
  // English fallbacks).
  const gradeRollover = n.template === "grade_rollover" || n.template === "grade_rollover_at_top";

  const body = (
    <>
      <span className={cn("grid size-9 shrink-0 place-items-center rounded-md", tint)}>
        <Icon className="size-[17px]" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block  font-bold text-ink">{n.text}</span>
        <span className="block  text-muted">
          {relativeTime(n.at)}
          {!navigable && <> · {t("notice")}</>}
        </span>
        {gradeRollover && navigable && (
          <span data-testid="notif-change-grade" className="mt-0.5 block text-sm font-extrabold text-primary">
            {t("changeGrade")}
          </span>
        )}
      </span>
    </>
  );

  return (
    <li
      data-testid="notif-row"
      data-notification-id={n.id}
      data-destination-kind={n.destination.kind}
      data-read={unread ? "false" : "true"}
      className="flex items-center gap-2 rounded-lg border border-default bg-card px-4 py-3.5"
    >
      {navigable ? (
        <Link
          href={n.destination.path!}
          data-testid="notif-row-open"
          aria-label={t("open", { text: n.text })}
          // Mark-read rides along with the navigation; it is fire-and-forget
          // with result capture, so a failed write never blocks the open. The
          // return context is captured here too — before the router pushes.
          onClick={(event) => {
            onOpen?.(event.currentTarget.closest('[data-testid="notif-row"]'));
            if (unread) onMarkRead();
          }}
          className="flex min-w-0 flex-1 items-center gap-3.5 text-left transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        >
          {body}
        </Link>
      ) : (
        <div data-testid="notif-row-notice" className="flex min-w-0 flex-1 items-center gap-3.5">
          {body}
        </div>
      )}
      {unread && <span role="img" className="size-2 shrink-0 rounded-full bg-pink-500" aria-label={t("unread")} />}
      {unread && (
        <button
          type="button"
          data-testid="notif-row-mark-read"
          onClick={onMarkRead}
          aria-label={t("markRead", { text: n.text })}
          className="grid size-9 shrink-0 place-items-center rounded-md border border-subtle text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        >
          <Check className="size-[15px]" strokeWidth={3} aria-hidden />
        </button>
      )}
      {failed && (
        <div role="status" data-testid="notif-row-retry" className="shrink-0 text-xs text-orange-700">
          {t("markReadFailed")}{" "}
          <button type="button" onClick={onMarkRead} className="font-extrabold underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action">
            {tc("actions.tryAgain")}
          </button>
        </div>
      )}
    </li>
  );
}

function RecCard({
  rec,
  name,
  mode,
  setMode,
}: {
  rec: Recommendation;
  name: string;
  mode: Mode;
  setMode: (m: Mode) => void;
}) {
  const t = useTranslations("parent.notifications");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const { icon: Icon, tint } = CAT[rec.category];
  const [ctx, setCtx] = React.useState("");
  // First-class amend: the parent edits the proposed value; the EDITED value is what gets applied.
  // Only a row that carries a proposed value (payload.proposedValue / its domain key) can be
  // amended — there is nothing to edit otherwise, so the Amend action is not offered.
  const proposedTo = rec.proposedChange?.to ?? null;
  const proposedFrom = rec.proposedChange?.from ?? null;
  const [amt, setAmt] = React.useState(proposedTo ?? "");
  // The value applied by THIS session's amend, known only when the reply says family-svc's own
  // effect handler ran (it applies the merged payload the client sent, edited value under every
  // key it reads); a row amended earlier carries it as Recommendation.amendedValue
  // (applied_payload). Null = the applied value is not known, and the label must not name one.
  const [appliedAmend, setAppliedAmend] = React.useState<string | null>(null);
  // Decline reason — passed through as notes so the decision records WHY.
  const [denyReason, setDenyReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const decided = mode === "applied" || mode === "amended" || mode === "declined" || mode === "context_added";

  const accept = async () => {
    setBusy(true);
    const r = await api.respondToRecommendation(rec.learnerId, rec.id, "applied");
    setBusy(false);
    if (r.status === "success") {
      setMode("applied");
      toast(t("appliedToast", { learner: name }), { tone: "success" });
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };
  const amend = async () => {
    const value = amt.trim();
    if (!value) return;
    setBusy(true);
    const r = await api.respondToRecommendation(rec.learnerId, rec.id, "amended", value, rec.type);
    setBusy(false);
    if (r.status === "success") {
      // effect ← the reply's `effect`: "applied" means family-svc's handler ran on the payload
      // this client sent; a v2-delegated apply is not vouched for, so the label names no value.
      setAppliedAmend(r.data?.effect === "applied" ? value : null);
      setMode("amended");
      toast(r.data?.effect === "applied" ? t("amendedToast", { learner: name }) : t("amendedToastNoValue", { learner: name }), { tone: "success" });
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };
  // "Add context" is an approval with a note: the respond route has no note-without-decision
  // action, and an ADJUSTED with notes only applies the ORIGINAL payload (see
  // respondToRecommendation), so the copy says the change was applied with the note.
  const sendContext = async () => {
    setBusy(true);
    const r = await api.respondToRecommendation(rec.learnerId, rec.id, "context_added", ctx.trim() || undefined);
    setBusy(false);
    if (r.status === "success") {
      setMode("context_added");
      toast(t("contextToast", { learner: name }), { tone: "success" });
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };
  const confirmDeny = async () => {
    setBusy(true);
    const r = await api.respondToRecommendation(rec.learnerId, rec.id, "declined", denyReason.trim() || undefined);
    setBusy(false);
    if (r.status === "success") {
      setMode("declined");
      toast(t("declinedToast"));
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };

  if (decided) {
    const accepted = mode === "applied" || mode === "amended" || mode === "context_added";
    const amendedValue = appliedAmend ?? rec.amendedValue;
    // No "Undo": a decision the server recorded cannot be reverted (the respond route answers
    // 409 for any further action on a decided row), so the card offers nothing it cannot do.
    return (
      <div className="rounded-lg border border-default bg-card p-[18px] shadow-none">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-full",
              accepted ? "bg-emerald-500 text-white" : "bg-slate-200 text-muted-strong",
            )}
          >
            {accepted ? <Check className="size-[18px]" strokeWidth={3} aria-hidden /> : <Undo2 className="size-[17px]" aria-hidden />}
          </span>
          <div className="flex-1">
            <div className="text-sm font-extrabold text-ink">{rec.title}</div>
            <div className={cn("text-xs font-bold", accepted ? "text-emerald-700" : "text-orange-700")}>
              {mode === "applied" && t("appliedLabel", { learner: name })}
              {mode === "amended" && amendedValue !== null && t("amendedLabel", { learner: name, value: amendedValue })}
              {mode === "amended" && amendedValue === null && t("amendedLabelNoValue", { learner: name })}
              {mode === "context_added" && t("contextAddedLabel", { learner: name })}
              {mode === "declined" && t("declinedLabel")}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-default bg-card p-[18px] shadow-none">
      <div className="mb-2.5 flex items-center gap-3">
        <span className={cn("grid size-[38px] shrink-0 place-items-center rounded-md", tint)}>
          <Icon className="size-5" aria-hidden />
        </span>
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wide text-muted">
            {t(`category.${rec.category}`)}
          </span>
          <div className="text-base font-extrabold text-ink">{rec.title}</div>
        </div>
      </div>
      <p className="mb-2.5 text-sm leading-relaxed text-muted">{rec.summary}</p>

      {/* The change line renders ONLY the values the row stores (payload.currentValue →
          proposedValue): both, one side alone, or an honest "none" — never an invented pair. */}
      <div className="mb-2 flex items-center gap-2.5 rounded-md border border-subtle bg-surface px-3.5 py-2.5" data-proposed-change={rec.proposedChange ? "row" : "none"}>
        <span className="text-xs font-bold text-muted">{t("proposedChange")}</span>
        <span className={cn("ml-auto text-sm", rec.proposedChange ? "font-extrabold text-ink" : "text-muted")}>
          {proposedFrom !== null && proposedTo !== null && t("change", { from: proposedFrom, to: proposedTo })}
          {proposedFrom === null && proposedTo !== null && t("changeTo", { to: proposedTo })}
          {proposedFrom !== null && proposedTo === null && t("changeFrom", { from: proposedFrom })}
          {rec.proposedChange === null && t("noProposedChange")}
        </span>
      </div>
      {/* evidence ← source_signals[].summary / evidence.rationale; null = nothing recorded. */}
      <div className="mb-3.5 flex items-center gap-1.5 text-xs text-muted">
        <Check className="size-3.5" aria-hidden /> {rec.evidence ?? t("noEvidence")}
      </div>

      {mode === "open" && (
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={accept}
            disabled={busy}
            className="inline-flex items-center gap-1.5  bg-action px-5 py-2.5  font-extrabold text-white shadow-none disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            <Check className="size-[15px]" strokeWidth={3} aria-hidden /> {t("accept")}
          </button>
          {proposedTo !== null && (
            <button
              type="button"
              onClick={() => { setAmt(proposedTo); setMode("amend"); }}
              className="inline-flex items-center gap-1.5  border border-subtle bg-card px-[18px] py-2.5  font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
            >
              <Pencil className="size-[15px]" aria-hidden /> {t("amend")}
            </button>
          )}
          <button
            type="button"
            onClick={() => setMode("context")}
            className="inline-flex items-center gap-1.5  border border-subtle bg-card px-[18px] py-2.5  font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            <MessageSquarePlus className="size-[15px]" aria-hidden /> {t("addContext")}
          </button>
          <button
            type="button"
            onClick={() => setMode("decline")}
            className="rounded-md px-3.5 py-2.5  font-extrabold text-orange-700 hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            {t("deny")}
          </button>
        </div>
      )}

      {mode === "amend" && (
        <div>
          <label className="mb-1.5 block  font-bold text-muted">
            {proposedFrom !== null ? t("amendLabel", { from: proposedFrom }) : t("amendLabelNoFrom")}
          </label>
          <input
            value={amt}
            onChange={(e) => setAmt(e.target.value)}
            placeholder={proposedTo ?? ""}
            className="h-[42px] w-full  border border-subtle bg-card px-3  font-extrabold text-ink outline-none focus-visible:ring-2 focus-visible:ring-action"
          />
          <p className="mt-1.5  text-muted">{t("amendHint")}</p>
          <div className="mt-2.5 flex gap-2">
            <button type="button" onClick={amend} disabled={!amt.trim() || busy} className="inline-flex items-center gap-1.5  bg-action px-[18px] py-2  font-extrabold text-white shadow-none disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2">
              <Check className="size-[15px]" strokeWidth={3} aria-hidden /> {t("amendSave")}
            </button>
            <button type="button" onClick={() => setMode("open")} className="rounded-md px-3 py-2  font-extrabold text-muted-strong hover:bg-surface">
              {t("cancel")}
            </button>
          </div>
        </div>
      )}

      {mode === "context" && (
        <div>
          <textarea
            rows={2}
            value={ctx}
            onChange={(e) => setCtx(e.target.value)}
            placeholder={t("contextPlaceholder")}
            className="w-full resize-y  border border-subtle bg-card p-3  text-ink outline-none focus-visible:ring-2 focus-visible:ring-action"
          />
          <p className="mt-1.5  text-muted">{t("contextHint", { learner: name })}</p>
          <div className="mt-2.5 flex gap-2">
            <button type="button" onClick={sendContext} disabled={busy} className="rounded-md bg-action px-[18px] py-2  font-extrabold text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2">
              {t("acceptWithNote")}
            </button>
            <button type="button" onClick={() => setMode("open")} className="rounded-md px-3 py-2  font-extrabold text-muted-strong hover:bg-surface">
              {t("cancel")}
            </button>
          </div>
        </div>
      )}

      {mode === "decline" && (
        <div>
          <input
            value={denyReason}
            onChange={(e) => setDenyReason(e.target.value)}
            placeholder={t("denyPlaceholder")}
            className="h-[42px] w-full  border border-subtle bg-card px-3  text-ink outline-none focus-visible:ring-2 focus-visible:ring-action"
          />
          <div className="mt-2.5 flex gap-2">
            <button type="button" onClick={confirmDeny} disabled={busy} className="rounded-md border border-orange-200 bg-card px-[18px] py-2  font-extrabold text-orange-700 hover:bg-orange-50 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action">
              {t("confirmDeny")}
            </button>
            <button type="button" onClick={() => setMode("open")} className="rounded-md px-3 py-2  font-extrabold text-muted-strong hover:bg-surface">
              {t("cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* All tasks — the G1 aggregate (the home inbox's "All tasks" target)  */
/* ------------------------------------------------------------------ */

/** Localize one typed aggregate row with the SAME parent.home vocabulary the
 *  home inbox uses — one composition, two surfaces. */
function aggregateRowCopy(
  row: api.ParentAggregateTask,
  tp: ReturnType<typeof useTranslations>,
  locale: string,
): { title: string; context?: string; chip?: string; action: string } {
  switch (row.type) {
    case "iep_signature":
      return {
        title: tp("iepSignature.title"),
        context: tp("iepSignature.waiting", { count: Number(row.params?.count ?? 1) }),
        chip: tp("iepSignature.chip"),
        action: tp("iepSignature.cta"),
      };
    case "assessment":
      return { title: tp("inbox.rebaseline"), context: row.context, action: tp("inbox.start") };
    case "recommendation":
      return {
        title: tp("inbox.recommendation", { title: row.title ?? "" }),
        context: row.context,
        action: tp("inbox.seeWhy"),
      };
    case "session":
      return {
        title: tp("inbox.sessionToday", { title: row.title ?? "" }),
        context: row.dueAt ? timeLabel(row.dueAt, locale) : undefined,
        action: tp("inbox.see"),
      };
    case "message":
      return {
        title: tp("inbox.message", { name: String(row.params?.name ?? "") }),
        context: row.context,
        action: tp("inbox.reply"),
      };
    default:
      // "brain" rows: the title IS server data (task-center record).
      return {
        title: row.title ?? "",
        context: [row.context, row.dueAt ? tp("inbox.due", { date: dateLabel(row.dueAt, locale) }) : null]
          .filter(Boolean)
          .join(" · "),
        action: tp("inbox.open"),
      };
  }
}

function AllTasksSection({
  aggregate,
  failed,
  onRetry,
  learnerId,
}: {
  aggregate: api.ParentTaskAggregate | null;
  failed: boolean;
  onRetry: () => void;
  learnerId: string;
}) {
  const tp = useTranslations("parent.home");
  const th = useTranslations("home.common");
  const locale = useLocale();
  if (!learnerId) return null;

  const rows = aggregate?.tasks ?? [];
  // No false all-clear (doc 13): a failed aggregate read or ANY not-ok
  // source means the task state is unknown, never "nothing needs you".
  const degraded = failed || (aggregate?.sources ?? []).some((s) => !s.ok);

  return (
    <section aria-label={th("needsAttention")} className="mb-7">
      <div className="mb-3.5 flex items-center gap-2.5">
        <span className="grid size-[30px] place-items-center rounded-md bg-action/10">
          <Bell className="size-[17px] text-action" aria-hidden />
        </span>
        <span className="font-heading text-lg font-bold text-ink">{th("needsAttention")}</span>
        {rows.length > 0 && (
          <span className="rounded-sm bg-action/10 px-2.5 py-1 text-xs font-extrabold text-action">
            {th("allTasks", { count: rows.length })}
          </span>
        )}
      </div>
      {rows.length === 0 ? (
        degraded ? (
          <PartialDataState message={tp("inbox.sourcesUnavailable")} onRetry={onRetry} />
        ) : aggregate ? (
          <CompactEmptyState
            icon={<Sun className="size-4" aria-hidden />}
            message={th("nothingNeedsAttention")}
          />
        ) : (
          <Loading />
        )
      ) : (
        <>
          <ul className="flex flex-col gap-2.5">
            {rows.map((row) => {
              const copy = aggregateRowCopy(row, tp, locale);
              return (
                <li
                  key={row.id}
                  className="flex items-center gap-3 rounded-lg border border-default bg-card px-4 py-3 shadow-none"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-extrabold text-ink" title={copy.title}>
                        {copy.title}
                      </span>
                      {copy.chip && (
                        <span className="rounded-sm bg-amber-50 px-2 py-0.5 text-xs font-extrabold text-amber-700">
                          {copy.chip}
                        </span>
                      )}
                    </div>
                    {copy.context && (
                      <p className="mt-0.5 truncate text-xs text-muted">{copy.context}</p>
                    )}
                  </div>
                  {row.href && (
                    <Link
                      href={row.href}
                      className="shrink-0 rounded-md border border-action/60 bg-card px-3.5 py-2 text-sm font-extrabold text-action hover:bg-action/5"
                      aria-label={`${copy.action}: ${copy.title}`}
                    >
                      {copy.action}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
          {degraded && (
            <PartialDataState
              className="mt-2.5"
              message={tp("inbox.sourcesUnavailable")}
              onRetry={onRetry}
            />
          )}
        </>
      )}
    </section>
  );
}
