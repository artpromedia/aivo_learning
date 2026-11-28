"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Search, Send, Lock, Check, Star, Clock3 } from "lucide-react";
import type { Conversation, Message, Result } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatDateTime, formatTime } from "@/lib/time";
import {
  BLOCK_COPY,
  ROW_ACCESS_KEY,
  blockBodyKey,
  blockReasonForAccess,
  blockReasonForRefusal,
  endSupersedingRefusal,
  historyCutoff,
  historyWithheld,
  historyWithheldBodyKey,
  readPathAccess,
  readPathDisagrees,
  transientSupersedingRefusal,
  type ThreadAccessLike,
  type ThreadBlockReason,
} from "@/lib/messaging/threadAccess";
import { Spinner } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { useParentLearners } from "../ParentLearnerContext";
import { NewParentMessage } from "./messages/NewParentMessage";
import { ThreadBanner } from "./messages/ThreadBanner";
import { useParticipantsLine } from "./messages/participantsLine";
import { useSubjectLabel } from "./messages/subjectLabel";
import {
  classifySendFailure,
  refusalAccess,
  refusalCode,
  threadSubject,
  type InboxScope,
  type ThreadSubject,
} from "./messages/threadScope";
import { useStaleFallback } from "./messages/useStaleFallback";

type Tab = "all" | "unread" | "archived";

// Which reviewed copy closes the composer for each reason comms-svc can give
// (D01 §2 / C02), and the row badge for it: `BLOCK_COPY` / `ROW_ACCESS_KEY`
// from the shared decoder, so every inbox (this one, the role inboxes, the
// Expo screen) tells revoked from expired with the same words.

// "about {child}" / "not about one child" / "about a learner not in your
// list" — the shared `useSubjectLabel` (messages/subjectLabel.ts), the same
// caption the role inboxes and the Expo screen render, never a name invented.

// "With: Ms. Rivera (teacher) · …" — the thread's OTHER members — comes from
// the shared `useParticipantsLine` (messages/participantsLine.ts), the same
// line the role inboxes and the Expo screen render, so the recipient is named
// with the same words in every state on every surface (D01 §2).

export function MessagesView() {
  const t = useTranslations("parent.messages");
  const tc = useTranslations("common");
  const { activeLearner, learners, status: learnersStatus } = useParentLearners();
  const name = activeLearner?.firstName ?? tc("aLearner");
  const activeLearnerId = activeLearner?.id ?? null;
  const subjectLabel = useSubjectLabel();

  const [scope, setScope] = React.useState<InboxScope>("child");
  const [tab, setTab] = React.useState<Tab>("all");
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState("");

  /**
   * The scope switch changes WHAT IS FETCHED, not what is filtered after the
   * fact: the child scope asks comms-svc for one learner's threads
   * (GET /api/comms/threads?learnerId=, server-side), the household scope asks
   * for all of them. With no learner resolved yet the child scope resolves
   * EMPTY rather than falling back to the unfiltered read — an un-narrowed list
   * under a named-child heading is exactly the lie D03 §1 is about.
   */
  const convos = useResult<Conversation[]>(
    () =>
      scope === "household"
        ? api.listConversations()
        : activeLearnerId
          ? api.listConversations(activeLearnerId)
          : Promise.resolve({ status: "success" as const, data: [] }),
    [scope, activeLearnerId],
    {
      identity: [scope, activeLearnerId ?? ""],
      enabled: scope === "household" || Boolean(activeLearnerId) || learnersStatus !== "loading",
    },
  );

  const inboxIdentity = `${scope}:${activeLearnerId ?? ""}`;
  const { data: held, stale: listStale } = useStaleFallback(convos, inboxIdentity);
  const list = React.useMemo(() => held ?? [], [held]);
  /**
   * The list pane renders from what is HELD for this identity, not from the
   * hook's status (verifier round-14 F2): `useResult.reload` keeps its state
   * only over a SUCCESS, so the Refresh the stale banner offers over a FAILED
   * re-read drops the hook to `loading` for the reload's round-trip — and a
   * pane keyed on the status unmounted every row into a spinner although the
   * list was still held, dropping a row the parent had Tabbed to (or the
   * Refresh button itself) onto `<body>`. The spinner and the error state
   * are for a list that has nothing to show; held rows stay mounted through
   * a reload. The stale banner stays while that reload is in flight
   * (`listReloading`) — what is on screen is still the held list, possibly
   * out of date, and the button that launched the reload keeps the keyboard
   * until the server answers — and never shows during an ordinary refresh
   * over a successful list (the hook keeps `success` there).
   */
  const listHeld = held !== undefined;
  const listReloading = convos.status === "loading" && listHeld;

  /**
   * True while the open thread's composer is holding words comms-svc has not
   * accepted — in flight, refused or blocked. A re-read of the list must not
   * move the selection out from under them: the 409 handler below re-reads
   * immediately, and a 409 PROVES this client's copy of the thread's learner
   * is stale, so the child-scoped read that follows legitimately stops
   * returning the thread. Unmounting the pane there would take the refusal
   * banner and the preserved draft with it, a few hundred ms after they
   * appeared.
   */
  const [unsent, setUnsent] = React.useState(false);
  const handleUnsentChange = React.useCallback((holding: boolean) => setUnsent(holding), []);

  const unreadCount = list.filter((c) => c.unread > 0).length;
  const q = query.trim().toLowerCase();
  const visible = list.filter((c) =>
    (tab === "all" ? !c.archived : tab === "unread" ? c.unread > 0 && !c.archived : c.archived) &&
    (!q || c.name.toLowerCase().includes(q) || c.preview.toLowerCase().includes(q)),
  );

  // Default to the first non-archived conversation once loaded. A selection
  // that is not IN the list — the thread the previous child owned, one the
  // household list had and this child's does not — is re-made rather than
  // left pointing at nothing. It is NOT re-made while a refused send is still
  // holding the parent's words: stealing the selection there would throw away
  // both the draft and the explanation for why it is still in the composer.
  React.useEffect(() => {
    if (unsent) return;
    if (list.length === 0) return;
    if (activeId !== null && list.some((c) => c.id === activeId)) return;
    setActiveId((list.find((c) => !c.archived) ?? list[0]).id);
  }, [list, activeId, unsent]);

  // A04 — switching the active child must NOT leave the previous child's
  // thread selected with a half-composed draft still in the composer. The
  // scope switch replaces the list the same way, so it resets the selection
  // too: the thread that was open may not even be in the new list.
  React.useEffect(() => {
    setActiveId(null);
  }, [activeLearnerId, scope]);

  // After either switch the list is the thing to read next, so that is where
  // the keyboard goes — not back to the top of the page. Skipping the first
  // RENDER is not enough: ParentLearnerProvider resolves the learner list
  // client-side (`status` "loading" until it does), so on an ordinary page
  // load the active learner is undefined on the first render and an id on the
  // next, which is not a switch anybody made. The first SETTLED subject is
  // recorded and only the changes after it move focus.
  const listRef = React.useRef<HTMLDivElement>(null);
  const settledSubject = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (learnersStatus === "loading") return;
    const subject = `${activeLearnerId ?? ""}:${scope}`;
    const previous = settledSubject.current;
    settledSubject.current = subject;
    if (previous !== null && previous !== subject) listRef.current?.focus();
  }, [activeLearnerId, scope, learnersStatus]);

  // …and the list pane's own case (verifier round-15 F2): the stale banner's
  // Refresh lands a SUCCESSFUL list, so the banner and the button that
  // launched the reload unmount — with the keyboard on that button it drops
  // onto `<body>`, and the next Tab would start from the top of the
  // document. The thread pane's handoffs get first pick, in the commit that
  // FOLLOWS (a lift hands the keyboard to the reopened composer, a
  // replacement parks it on the access banner — both act on the phase the
  // lift effect sets in the commit the list lands in), so the list pane only
  // notes the drop here and, one commit later, gives the keyboard to the list
  // container — the target the child / scope switch already uses — when
  // nobody else took it (the `Thread` child's effects run before this
  // component's in every commit). Nothing is stolen: a keyboard anywhere but
  // `<body>` is left where it is, both times.
  const staleShown = listStale || listReloading;
  const staleWasShown = React.useRef(staleShown);
  const [reloadDrop, setReloadDrop] = React.useState(0);
  React.useEffect(() => {
    const was = staleWasShown.current;
    staleWasShown.current = staleShown;
    if (!was || staleShown) return;
    if (document.activeElement !== document.body) return;
    setReloadDrop((n) => n + 1);
  }, [staleShown]);
  React.useEffect(() => {
    if (reloadDrop === 0) return;
    if (document.activeElement !== document.body) return;
    listRef.current?.focus();
  }, [reloadDrop]);

  /**
   * The conversation the thread pane shows. Normally whichever row the latest
   * list read returned for the selection; RETAINED from the last read that did
   * return it while `unsent` holds — see the note on `unsent` above. Only a
   * non-null resolution is ever stored, so the fallback cannot outlive the
   * selection it belongs to.
   */
  const found = React.useMemo(() => list.find((c) => c.id === activeId) ?? null, [list, activeId]);
  const [retained, setRetained] = React.useState<Conversation | null>(null);
  React.useEffect(() => {
    if (found) setRetained(found);
  }, [found]);
  const active = found ?? (unsent && retained?.id === activeId ? retained : null);
  /**
   * The thread is open but the newest `listConversations` payload no longer
   * contains its id — so what this client last read about it (including which
   * child it is about) is no longer confirmed by the server.
   */
  const activeUnlisted = active !== null && found === null;
  const activeSubject = React.useMemo(
    () => (active ? threadSubject(active, learners) : null),
    [active, learners],
  );

  return (
    <div>
      <header className="mb-6 border-b border-default pb-5">
      <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
      {/* The subtitle names the child ONLY while the list is that child's. */}
      <p className="mt-1 text-base text-muted">
        {scope === "child" ? t("subtitle", { learner: name }) : t("scope.householdSubtitle")}
      </p>
      {scope === "child" && activeLearnerId && <NewParentMessage key={activeLearnerId} learnerId={activeLearnerId} name={name} onSent={convos.reload} />}
      </header>

      <div className="mt-3 inline-flex rounded-sm border border-default bg-surface p-1" role="group" aria-label={t("scope.label")}>
        {(["child", "household"] as InboxScope[]).map((sc) => (
          <button
            key={sc}
            type="button"
            onClick={() => setScope(sc)}
            aria-pressed={scope === sc}
            className={cn(
              "rounded-sm px-3.5 py-1.5 text-xs font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action",
              scope === sc ? "bg-card text-action shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            {sc === "child" ? t("scope.child") : t("scope.household")}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:h-[680px] lg:grid-cols-[minmax(260px,320px)_minmax(0,1fr)]">
        {/* conversation list — stacks above the thread under lg, where the
            grid has no fixed height, so it stays reachable on a phone. */}
        <div
          ref={listRef}
          tabIndex={-1}
          aria-label={t("scope.listLabel")}
          className="flex max-h-[420px] flex-col overflow-hidden rounded-lg border border-default bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action lg:max-h-none"
        >
          <div className="border-b border-subtle p-3.5">
            <label className="flex flex-wrap items-center gap-2 rounded-md border border-default bg-surface px-3 py-2.5 text-sm text-muted focus-within:border-action">
              <span className="w-full text-xs font-bold text-muted">{t("search")}</span>
              <Search className="size-[15px] shrink-0" aria-hidden />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("search")}
                aria-label={t("search")}
                className="min-w-0 flex-1 border-none bg-transparent text-sm text-ink outline-none placeholder:text-muted"
              />
            </label>
          </div>
          <div className="flex gap-[18px] border-b border-subtle px-4 pt-2.5">
            {(["all", "unread", "archived"] as Tab[]).map((tb) => (
              <button
                key={tb}
                type="button"
                onClick={() => setTab(tb)}
                aria-current={tab === tb ? "true" : undefined}
                className={cn(
                  "-mb-px border-b-2 pb-2.5 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action",
                  tab === tb ? "border-action text-action" : "border-transparent text-muted hover:text-muted",
                )}
              >
                {tb === "unread" ? t("tabs.unread", { count: unreadCount }) : t(`tabs.${tb}`)}
              </button>
            ))}
          </div>

          {/* A refresh that failed over a list we already have: what is below
              is real, just possibly older than the server's — also while the
              reload that banner launched is still in flight. */}
          {(listStale || listReloading) && (
            <ThreadBanner
              tone="warn"
              title={t("states.staleTitle")}
              body={t("states.staleBody")}
              actionLabel={t("states.refresh")}
              onAction={convos.reload}
            />
          )}

          <div className="flex-1 overflow-y-auto">
            {convos.status === "loading" && !listHeld && (
              <div className="grid h-full place-items-center"><Spinner /></div>
            )}
            {convos.status === "error" && !listHeld && (
              <div className="p-4">
                <ErrorState onRetry={convos.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
              </div>
            )}
            {(convos.status === "success" || listHeld) && visible.length === 0 && (
              <div className="p-4">
                <EmptyState title={t("emptyTitle")} body={t("emptyBody")} variant="compact" />
              </div>
            )}
            {(convos.status === "success" || listHeld) &&
              visible.map((c) => (
                <ConvoRow
                  key={c.id}
                  convo={c}
                  // Every household row says whose thread it is; the child
                  // scope already says so once, above the list.
                  subjectLabel={scope === "household" ? subjectLabel(threadSubject(c, learners)) : null}
                  active={c.id === activeId}
                  onClick={() => setActiveId(c.id)}
                />
              ))}
          </div>
        </div>

        {/* thread */}
        <div className="flex min-h-[460px] flex-col overflow-hidden rounded-lg border border-default bg-card lg:min-h-0">
          {active && activeSubject ? (
            // Key on child + scope + conversation so the composer (and its
            // draft) remounts whenever any of them changes — a draft never
            // survives a child switch or a change of the list it belongs to.
            <Thread
              key={`${activeLearnerId ?? ""}:${scope}:${active.id}`}
              convo={active}
              subject={activeSubject}
              unlisted={activeUnlisted}
              onListRefresh={convos.reload}
              onUnsentChange={handleUnsentChange}
            />
          ) : (
            <div className="grid h-full place-items-center p-6 text-center">
              <div>
                <div className="font-heading text-lg font-bold text-ink">{t("selectTitle")}</div>
                <p className="mt-1 text-sm text-muted">{t("selectBody")}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ConvoRow({
  convo,
  subjectLabel,
  active,
  onClick,
}: {
  convo: Conversation;
  subjectLabel: string | null;
  active: boolean;
  onClick: () => void;
}) {
  const t = useTranslations("parent.messages");
  // C02: the reader's access to this thread as the list read reported it.
  // A row the reader can read but not post to says so in the list, so an
  // ended conversation is never mistaken for a live one before it is opened.
  const rowAccess = blockReasonForAccess(convo.access);
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 border-b border-subtle px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-action",
        active ? "bg-action/5" : "hover:bg-surface",
      )}
    >
      <span
        className="grid size-10 shrink-0 place-items-center rounded-full text-sm font-extrabold text-white"
        style={{ background: "var(--action-bg)" }}
      >
        {convo.initials}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-1.5">
          <span className="truncate text-sm font-extrabold text-ink">{convo.name}</span>
          <span className="shrink-0 text-xs text-muted">{formatTime(convo.lastAt)}</span>
        </div>
        {subjectLabel && (
          <div className="truncate text-xs font-bold text-action">{subjectLabel}</div>
        )}
        <div className="truncate text-xs text-muted">{convo.preview}</div>
        {rowAccess && (
          <div
            data-row-access={rowAccess}
            className="mt-0.5 flex flex-wrap items-center gap-1 text-xs font-bold text-muted-strong"
          >
            <Lock className="size-3 shrink-0" aria-hidden />
            <span className="break-words">{t(`states.${ROW_ACCESS_KEY[rowAccess]}`)}</span>
          </div>
        )}
      </div>
      {convo.unread > 0 && (
        <span className="grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-sm bg-pink-500 px-1.5 text-xs font-extrabold text-white">
          {convo.unread}
        </span>
      )}
    </button>
  );
}

/**
 * The child a held draft was composed FOR — `composedFor` (the name, for the
 * banner) and `composedForId` (the destination intent the words were sent
 * under), both snapshotted at send time. Set by a 409 and carried, unchanged,
 * through every later refusal of the same words (a 403, a transport failure)
 * so that no path back to a live composer can re-bind them to whichever child
 * the row now names (verifier round-3 F1). It ends only when the parent
 * clears the box, switches child/scope/thread, or the service accepts the
 * words.
 */
type HeldPin = { composedFor: string; composedForId: string | null };

/**
 * What the composer is currently able to say about the last send. Only
 * `pending` and the four failure arms exist — there is no "sent" phase,
 * because a sent message is a bubble the server returned, not a flag.
 *
 * Every arm that can be REACHED while a 409 pin is held (`failed`, `blocked`)
 * carries that pin (`pinned`), so replacing the `mismatch` phase never drops
 * it: Retry, and the transient reopen below, restore it.
 */
type SendPhase =
  | { kind: "idle" }
  | { kind: "pending"; body: string }
  | { kind: "failed"; body: string; retryable: boolean; detail: string; pinned: HeldPin | null }
  /**
   * `composedFor` (the child's name, for the banner) and `composedForId` (the
   * destination intent the words were sent under) are both snapshotted at
   * send time — see `send()` below. The words themselves are already back in
   * the composer by then (every failure arm shares one restoring `setDraft`),
   * so the refusal carries only what the list re-read it triggers could
   * otherwise rewrite. While this phase holds, a further Send is PINNED to
   * `composedForId`: the retained draft is never re-bound to whichever child
   * the re-read now says the thread is about (D01 §2 — a draft stays in its
   * original authorized context). The phase ends when the parent clears the
   * box, switches child/scope, or the service accepts the words.
   */
  | { kind: "mismatch"; composedFor: string; composedForId: string | null }
  /**
   * `reason` is the 403 body's `error` as `blockReasonForRefusal` decoded it
   * (D01 §2 / C02): `revoked` only when comms-svc said `access_revoked`;
   * `paused` / `pending` / `notPermitted` for the reasons it names; an
   * expiry, an absence or a non-membership read as `expired` — never as a
   * revocation (a 403 with no reason is not this arm at all).
   *
   * `access` is the `access` object comms-svc put ON THE 403 BODY
   * (`403 { error, access }`), when it sent one: the same `visibleThrough` /
   * `historyWithheld` the list row carries. Held here so the frozen-history
   * cutoff is stated from the refusal itself, and not only once the list
   * re-read the refusal triggers has succeeded — the row cannot say it while
   * that re-read is failing (verifier F3).
   *
   * `pinned` is the 409 pin the refused words were under when this 403
   * answered them (null when they were not pinned): the block does not
   * release it, and a transient block that ends restores the `mismatch`
   * phase from it rather than `idle`.
   */
  | { kind: "blocked"; reason: ThreadBlockReason; access: ThreadAccessLike | null; pinned: HeldPin | null };

function Thread({
  convo,
  subject,
  unlisted,
  onListRefresh,
  onUnsentChange,
}: {
  convo: Conversation;
  subject: ThreadSubject;
  /** The newest list read no longer returns this thread (see `activeUnlisted`). */
  unlisted: boolean;
  onListRefresh: () => void;
  onUnsentChange: (holding: boolean) => void;
}) {
  const t = useTranslations("parent.messages");
  const tc = useTranslations("common");
  const locale = useLocale();
  const errorText = useErrorText();
  const subjectLabel = useSubjectLabel();
  const participantsLine = useParticipantsLine();
  // The thread read carries the reader's `access` too (C02 puts it on
  // `GET …/messages`; `listThread` keeps it) — see `readAccess` below.
  const read = useResult(() => api.listThread(convo.id), [convo.id], { identity: convo.id });
  const { data: heldRead, stale: historyStale } = useStaleFallback(read, convo.id);
  const history = heldRead?.messages;
  const readAccess = heldRead?.access ?? null;
  const reloadMessages = read.reload;

  const [sent, setSent] = React.useState<Message[]>([]);
  const [draft, setDraft] = React.useState("");
  const [phase, setPhase] = React.useState<SendPhase>({ kind: "idle" });
  const endRef = React.useRef<HTMLDivElement>(null);
  const composerRef = React.useRef<HTMLInputElement>(null);
  const bannerRef = React.useRef<HTMLDivElement>(null);
  const blockedBannerId = React.useId();

  /**
   * C02 — the READ path's own statement of the reader's access, weighed by
   * the shared rule (`readPathAccess`): an END recorded on the thread ROW or
   * on the thread READ is immutable and stands whatever the other says;
   * otherwise the READ — the later of the two (issued after the list read on
   * open, re-read with the list after every refusal, and re-read once more
   * whenever a new row disagrees with it, below) — decides, so a paused row
   * never closes the composer over a later read that says current, and a
   * current row never keeps it open over a later read that says paused
   * (verifier round-2 F2, round-3 F2). When the deciding statement says the
   * seat is ended, paused or pending, the composer is closed from the moment
   * the thread opens: the parent is told before they type, not after a
   * refused send. Payloads without the field (an older service) claim
   * nothing, and a send is left to answer as it always did.
   */
  const readPath = readPathAccess(convo.access, readAccess);
  const accessBlock = blockReasonForAccess(readPath);
  /**
   * The two history facts come from the same deciding statement, else from
   * the `access` object the refused send's own 403 body carried
   * (`phase.access`). The cutoff is immutable server-side (C02), so the
   * sources can only agree once both say the seat is not current; the
   * fallback exists for the window in which neither the row nor the read
   * says it yet because the re-reads after the refusal have not succeeded
   * (or failed) — "history frozen at the cutoff" is then still said, from
   * the server's own instant. A transient row's cutoff is not stated under
   * a later read that says current: nothing after that instant is withheld.
   */
  const refusedAccess = phase.kind === "blocked" ? phase.access : null;
  const withheld = historyWithheld(readPath) || historyWithheld(refusedAccess);
  const cutoff = historyCutoff(readPath) ?? historyCutoff(refusedAccess);
  // A refused send is the most recent thing the server said, so it wins
  // (until a LATER statement says the seat ended, which replaces a
  // transient / not-permitted phase with that end — the lift effect below);
  // otherwise the thread row's own `access` closes the composer. The withheld
  // note's words (an end the service could not date, a pause without a
  // stamp, a waiting invitation — a pause is never called an end; verifier
  // round-9 F1) are picked from this SAME reason, never from the other
  // statement, so the banner and the note cannot name different facts for
  // one seat while a read and a refusal disagree (verifier round-10 F1).
  const blockedReason: ThreadBlockReason | null = phase.kind === "blocked" ? phase.reason : accessBlock;
  const blocked = blockedReason !== null;
  /**
   * A list payload NEWER than the thread read (no read has arrived since it
   * — a list-only re-read: after a 409, the list's own Refresh) that
   * disagrees with the read on whether the reader may post (one says
   * current, the other paused / pending; no end recorded) is answered by ONE
   * re-read of the thread for that row payload, so the statement that
   * decides is never older than the row it is weighed against. Once per row
   * object: a service that keeps disagreeing with itself is not polled. A
   * read that arrived after the row is already the newer statement and
   * decides as it is.
   */
  const seenRow = React.useRef<Conversation | null>(null);
  const readAtRow = React.useRef<typeof heldRead>(undefined);
  const reconciledRow = React.useRef<Conversation | null>(null);
  React.useEffect(() => {
    if (seenRow.current !== convo) {
      seenRow.current = convo;
      readAtRow.current = heldRead; // the read this row payload arrived over
    }
    if (reconciledRow.current === convo) return;
    if (heldRead !== readAtRow.current) return; // a read came after this row: it is the newer statement
    if (!readPathDisagrees(convo.access, heldRead?.access)) return;
    reconciledRow.current = convo;
    reloadMessages();
  }, [convo, heldRead, reloadMessages]);
  /**
   * The list row the last access refusal was answered against. A refusal is
   * the server's most recent statement and wins over the row and the read;
   * but a PAUSE or a waiting invitation is not an end, and a LATER list read
   * that returns this thread `current` is then the newer statement — the
   * refusal phase ends (draft intact, composer live; the 409 pin it carried,
   * if any, restored as the `mismatch` phase, banner and all) and the
   * transcript is re-read so its own `access` is as fresh (verifier F3). The
   * LIST read is the statement this keys on — the one the row badge and the
   * pane share; the thread read issued beside it is weighed by
   * `readPathAccess` once the phase has ended, and while the two are coeval
   * and disagree the closed reading stands (a Send would only be refused).
   * An end refusal (revoked, expired) is immutable server-side and is never
   * reopened by a row.
   *
   * The mirror image (verifier round-12 F1): a refusal that is NOT an end —
   * a pause, a waiting invitation, or a seat without the messaging action
   * (`notPermitted`: an action verdict on a CURRENT seat, which a later
   * grant can change and an end can close) — is SUPERSEDED by a later
   * statement that the seat ENDED: a row or a thread read newer than the
   * refusal that says `ended` (a paused grant then revoked; a waiting
   * invitation withdrawn → `access_absent`), or a RECORDED end on the read
   * path whatever the order (`endSupersedingRefusal`). The phase is then
   * REPLACED with that end, not cleared: the same `blocked` kind with the
   * end's reason and `access` and the 409 pin kept, so the banner, its
   * alert role, the withheld note's words and the cutoff follow the end,
   * the keyboard stays parked on the same banner element, the draft stays
   * in the disabled box, and the row badge and the pane agree. Without it
   * the pane would keep promising restoration ("until it's restored") in a
   * status region beside a row that says "Access ended" — and never heal,
   * since no `current` ever comes for a recorded end.
   *
   * "Later" is measured from the moment the refusal ARRIVED, not from the
   * moment Send was clicked: `refusedRow` / `refusedRead` are set from
   * `latestRow` / `latestRead` — the row and the read on screen when the
   * 403 lands — rather than from the `send` closure's `convo`. A list read
   * issued before the send (the re-read an accepted send or a 409 triggers)
   * that resolves during the send's flight replaces the row with a fresh
   * object, yet it is an OLDER statement than the refusal; keyed on the
   * closure's row it would lift the block the instant the 403 landed, while
   * the refusal's own re-reads were still in flight (verifier round-4 F1).
   * Likewise an `access_absent` read that landed BEFORE a pause refusal is
   * the older statement and does not supersede it (the reverse race).
   */
  const latestRow = React.useRef(convo);
  latestRow.current = convo;
  const latestRead = React.useRef(heldRead);
  latestRead.current = heldRead;
  const refusedRow = React.useRef<Conversation | null>(null);
  const refusedRead = React.useRef<typeof heldRead>(undefined);
  React.useEffect(() => {
    if (phase.kind !== "blocked") return;
    const laterRow = convo !== refusedRow.current ? convo.access : null;
    const laterRead = heldRead !== refusedRead.current ? heldRead?.access : null;
    const end = endSupersedingRefusal(phase.reason, readPath, laterRow, laterRead);
    if (end) {
      // The server has said the seat ENDED since (or regardless of) this
      // refusal: the end is what the pane says from here on, immutably.
      refusedRow.current = null;
      refusedRead.current = undefined;
      setPhase({ kind: "blocked", reason: blockReasonForAccess(end) ?? "expired", access: end, pinned: phase.pinned });
      return;
    }
    // …and the OTHER transient state (verifier round-13 F2): a `pending`
    // refusal followed by a newer row / read that says `suspended` (the
    // invitation accepted, the grant then paused), or a `paused` one by
    // `pending`, is REPLACED the same way — the newest statement decides —
    // so the pane never keeps "hasn't been accepted yet" beside a row that
    // says "Paused". The replaced refusal is measured from THIS statement
    // (`refusedRow` / `refusedRead` re-recorded), so the same row cannot
    // supersede twice; the same reason again keeps the refusal's own
    // `access` (`transientSupersedingRefusal` returns null).
    const next = transientSupersedingRefusal(phase.reason, laterRow, laterRead);
    if (next) {
      refusedRow.current = latestRow.current;
      refusedRead.current = latestRead.current;
      setPhase({ kind: "blocked", reason: blockReasonForAccess(next) ?? phase.reason, access: next, pinned: phase.pinned });
      return;
    }
    if (phase.reason !== "paused" && phase.reason !== "pending") return;
    if (convo === refusedRow.current) return; // no later read has returned the thread yet
    if (convo.access?.state !== "current") return;
    refusedRow.current = null;
    refusedRead.current = undefined;
    setPhase(phase.pinned ? { kind: "mismatch", ...phase.pinned } : { kind: "idle" });
    // The transcript is re-read so its own `access` is as fresh as the row —
    // unless the reconcile effect above already re-read it for THIS row
    // payload (the row landed `current` in the same render as a newer read
    // that disagrees with it — verifier round-15 F1): that read is in flight
    // or has landed, and a second request would only abort it. One re-read
    // per row payload; the read path decides the composer meanwhile.
    if (reconciledRow.current !== convo) reloadMessages();
  }, [convo, heldRead, readPath, phase, reloadMessages]);
  /**
   * The 409 pin the words in the composer are under, whichever phase is
   * holding it: a further Send (or Retry) posts with `composedForId`. The
   * mismatch BANNER is the `mismatch` phase's own; a newer refusal's banner
   * replaces it while that phase holds the pin (the closed box is explained
   * by the access banner the input points at; a failed send by its own),
   * and it returns with the phase when the block lifts or Retry is refused
   * with a 409 again.
   */
  const heldPin: HeldPin | null =
    phase.kind === "mismatch" ? { composedFor: phase.composedFor, composedForId: phase.composedForId }
    : phase.kind === "blocked" || phase.kind === "failed" ? phase.pinned
    : null;

  // Both halves are messages the SERVER persisted — the reloaded transcript and
  // the ones it handed back on send. Dedupe by id so a refresh that has already
  // picked a message up does not show it twice.
  const thread = React.useMemo(() => {
    const server = history ?? [];
    return [...server, ...sent.filter((m) => !server.some((h) => h.id === m.id))];
  }, [history, sent]);

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [thread.length]);

  // The composer is where the words are, so that is where the keyboard returns
  // when a send fails. A blocked composer cannot take focus, so the banner
  // explaining why takes it instead — also when a refused-but-live draft's
  // composer is closed by the READ path (the 409's own list re-read returns
  // the row ended, in the same render as the refusal or a later one): a
  // disabled input silently refuses `focus()`, so the banner the input points
  // at takes it (verifier round-4 F2). Each refusal moves the keyboard ONCE:
  // a composer that closes later, while the refusal is still held, is the
  // effect below (which moves nothing unless the keyboard is in the box).
  /**
   * Whether it was THIS code that parked the keyboard on the access banner
   * (`parkOnBanner`, the only way it gets there programmatically). A
   * transient block that lifts unmounts that banner, and a focused element
   * leaving the document drops the keyboard on `<body>` in every browser —
   * so the lift hands it to the reopened composer, where the parent's words
   * are (verifier round-5 F2). Only when the keyboard is still nowhere: a
   * parent who moved it elsewhere meanwhile (Tab to the list, the search
   * box) keeps it there — nothing is stolen.
   */
  const bannerHadFocus = React.useRef(false);
  const parkOnBanner = React.useCallback(() => {
    const el = bannerRef.current;
    if (!el) return;
    el.focus();
    bannerHadFocus.current = document.activeElement === el;
  }, []);

  const focusedFor = React.useRef<SendPhase | null>(null);
  React.useEffect(() => {
    const prev = focusedFor.current;
    if (prev === phase) return;
    focusedFor.current = phase;
    if (phase.kind === "blocked") {
      // A `blocked` phase following a `blocked` phase is never a fresh
      // refusal (`send` is inert while blocked): it is the held refusal
      // REPLACED by a newer read-path statement (an end, or the other
      // transient state — the lift effect above), i.e. a row / read landing,
      // not a refusal. That moves the keyboard only when it is still where
      // this code parked it (the banner) or nowhere (the banner element
      // remounted under it); a reader who moved it elsewhere meanwhile — Tab
      // to the search box, a list row — keeps it there. The banner is a live
      // region and announces the new statement without focus (verifier
      // round-13 F1: nothing is stolen).
      if (prev?.kind !== "blocked") parkOnBanner();
      else {
        const active = document.activeElement;
        if (!active || active === document.body || active === bannerRef.current) parkOnBanner();
      }
    } else if (phase.kind === "failed" || phase.kind === "mismatch") {
      if (blocked) parkOnBanner();
      else composerRef.current?.focus();
    }
  }, [phase, blocked, parkOnBanner]);

  // The composer closing under the parent's focus from the read path while
  // no refusal is held (they are typing; a list or thread read returns the
  // seat ended / paused / pending) must not drop the keyboard on the floor:
  // the input becomes `disabled` with focus in it (browsers either keep a
  // dead active element or fall back to the body, firing no blur), so the
  // banner takes it. A composer that never had focus — an ended thread just
  // opened, focus in the list or the search box — moves nothing (A04).
  const composerHasFocus = React.useRef(false);
  React.useEffect(() => {
    if (!blocked) return;
    if (!composerHasFocus.current && document.activeElement !== composerRef.current) return;
    composerHasFocus.current = false;
    parkOnBanner();
  }, [blocked, parkOnBanner]);

  // …and the mirror image: the block LIFTING (a paused / pending refusal
  // ended by a later list read, or the read path saying current again)
  // unmounts the banner the keyboard was parked on. The keyboard then sits
  // on nothing, so it goes to the live composer holding the draft — unless
  // the parent already moved it somewhere else (verifier round-5 F2).
  React.useEffect(() => {
    if (blocked || !bannerHadFocus.current) return;
    bannerHadFocus.current = false;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    composerRef.current?.focus();
  }, [blocked]);

  // Anything but `idle` means words comms-svc has not accepted are still on
  // this screen, so the view must leave the selection alone (see `unsent`).
  const holdingUnsent = phase.kind !== "idle";
  React.useEffect(() => {
    onUnsentChange(holdingUnsent);
  }, [holdingUnsent, onUnsentChange]);
  // …and the pane releases the hold on its way out, so a thread the parent
  // navigated away from cannot freeze the selection behind it.
  React.useEffect(() => () => onUnsentChange(false), [onUnsentChange]);

  const send = React.useCallback(
    async (text: string) => {
      const body = text.trim();
      if (!body || phase.kind === "pending" || phase.kind === "blocked" || accessBlock !== null) return;
      /**
       * The child this message is being composed FOR — id AND name — captured
       * BEFORE the request. The 409 arm re-reads the conversation list, and
       * re-deriving either after that read would let the banner name — or the
       * next Send address — whichever child the thread turns out to be about,
       * i.e. assert the opposite of what the refusal exists to say.
       *
       * Ordinarily the intent is the THREAD's learner (`convo.learnerId`,
       * resolved into `subject`), which in the child-scoped list is the active
       * child by construction. But while a refused draft is still held under
       * a 409 pin (`heldPin` — the `mismatch` phase, or the pin a later
       * `failed` / `blocked` phase carried through) the intent stays PINNED
       * to the child the words were composed for, even though the row may
       * now name another child: comms-svc refuses again (409) and the draft
       * stays where it is until the parent moves it or clears the box. The
       * client never re-binds retained words to a child they were not
       * written for.
       */
      const pinned = heldPin;
      const forLearnerId = pinned ? pinned.composedForId : (convo.learnerId ?? null);
      const composedFor = pinned
        ? pinned.composedFor
        : subject.kind === "child"
          ? subject.name
          : tc("aLearner");
      // The pending bubble owns the words from here: the box is emptied for
      // them AND closed to typing (`readOnly` while `pending`, below) until
      // comms-svc answers, so there is nothing in it for the answer's arm to
      // overwrite — a live box during a long flight is exactly where the next
      // thought gets typed and then lost (verifier round-6 F1). Every failure
      // arm below puts the words straight back into the box.
      setDraft("");
      setPhase({ kind: "pending", body });

      let r: Result<Message>;
      try {
        // comms-svc refuses with 409 learner_mismatch if the thread is not
        // about the learner named as the intent.
        r = await api.sendMessage(convo.id, body, forLearnerId ?? undefined);
      } catch {
        r = { status: "error", error: { code: "SERVICE_UNREACHABLE", message: "" } };
      }

      const persisted = r.status === "success" ? r.data : undefined;
      if (persisted) {
        // A bubble appears only from the message comms-svc persisted and
        // returned — never from the draft we happened to post.
        setSent((s) => [...s, persisted]);
        setPhase({ kind: "idle" });
        reloadMessages();
        onListRefresh();
        return;
      }

      // The words go back into the box. It was read-only for the whole
      // flight, so it is normally still empty here; should an input event
      // have landed in it regardless (a script that sets the value — an
      // extension, autofill — fires `input` on a read-only field too), what
      // it put there is kept and the failed words go back IN FRONT of it:
      // nothing typed is lost on any outcome, and Retry, which sends the
      // box, still carries the failed words (verifier round-6 F1).
      setDraft((current) => (current.trim() === "" ? body : `${body} ${current.trim()}`));
      const failure = classifySendFailure(r.error);
      if (failure === "mismatch") {
        // Nothing was appended and nothing was sent: comms-svc says this
        // thread is not about the learner the message was composed for, so
        // the list is re-read rather than trusted. The refusal carries the
        // child's name AND id with it, so that re-read can neither rewrite
        // what it says nor redirect the next Send.
        setPhase({ kind: "mismatch", composedFor, composedForId: forLearnerId });
        onListRefresh();
      } else if (failure === "revoked" || failure === "blocked") {
        // Which banner explains the disabled composer is the service's call:
        // `access_revoked` is the relationship ended by a person; a pause, a
        // waiting invitation and a seat without the messaging action each
        // have their own word; an expiry, an absence or a non-membership read
        // as ended access, never as a revocation.
        const reason = blockReasonForRefusal(refusalCode(r.error));
        if (reason) {
          // The 403 body's own `access` (with the cutoff) travels with the
          // phase, so the frozen history is stated even if the re-reads below
          // fail and the row keeps saying `current`. The row ON SCREEN as
          // this refusal ARRIVES (`latestRow`, not the `convo` this closure
          // captured at click time) is remembered — and the thread read on
          // screen then (`latestRead`) with it — so only a list read that
          // lands after the refusal can end a transient (paused / pending)
          // phase, and only a row or a read that lands after it can say
          // the seat has ENDED since. The 409 pin the words were under, if
          // any, travels too: a block never releases it.
          refusedRow.current = latestRow.current;
          refusedRead.current = latestRead.current;
          setPhase({ kind: "blocked", reason, access: refusalAccess(r.error), pinned });
          // The list AND the thread are re-read together, so the row and the
          // read carry the same fact (`access`) the refusal just proved and
          // stay coeval (neither can then out-rank the other by age).
          // `unsent` keeps the selection where it is.
          reloadMessages();
          onListRefresh();
        } else {
          // A 403 that names NO access reason (a role header, a gateway) is
          // not a statement about the reader's access to this thread, so no
          // access state — and no expiry — is claimed from it. It is a
          // refusal repeating cannot fix: "not sent", draft kept, Refresh.
          setPhase({ kind: "failed", body, retryable: false, detail: errorText(r.error, ""), pinned });
        }
      } else {
        // A transport failure or a refusal the service understood: the words
        // stay (with their pin, so Retry re-sends them under the same child).
        setPhase({ kind: "failed", body, retryable: failure === "retryable", detail: errorText(r.error, ""), pinned });
      }
    },
    [accessBlock, convo, errorText, heldPin, onListRefresh, phase.kind, reloadMessages, subject, tc],
  );

  // What the pane can truthfully say this thread is about. Once the newest
  // list read stops returning the thread, the child it used to name is no
  // longer confirmed by anything, so it is not re-asserted.
  const aboutLabel = unlisted ? t("scope.unlistedThread") : subjectLabel(subject);
  // Who else is in it — `Conversation.participants`, which the service names
  // from `users` inside the thread's tenant (D03 §1). Rendered beside the
  // composer below, so it is in view the whole time the parent types.
  const withLine = participantsLine(convo.participants);
  const transcriptFailed = read.status === "error" && !historyStale;

  return (
    <>
      {/* header — the thread's SUBJECT LINE and which child it is about.
          `convo.name` is `ThreadsWire.threads[].subject`, not a participant;
          the members themselves are named on the composer's context row. */}
      <div className="flex items-center gap-3 border-b border-subtle px-[18px] py-3.5">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-full text-sm font-extrabold text-white"
          style={{ background: "var(--action-bg)" }}
        >
          {convo.initials}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-extrabold text-ink">{convo.name}</div>
          <div className="truncate text-xs font-bold text-action">{aboutLabel}</div>
        </div>
      </div>

      {/* messages */}
      <div className="flex-1 overflow-y-auto px-[18px] py-4">
        {read.status === "loading" && <div className="grid h-full place-items-center"><Spinner /></div>}
        {transcriptFailed && (
          <ErrorState title={t("errorTitle")} onRetry={read.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {/* The history READ and what this session sent are separate truths. A
            transcript that failed to load neither erases a message comms-svc
            persisted and returned, nor swallows the words still in flight —
            the composer stays live either way, so the pending bubble has to
            render outside the read's success branch or the parent's text
            vanishes between the click and the response. */}
        {(read.status === "success" ||
          historyStale ||
          thread.length > 0 ||
          phase.kind === "pending") && (
          <div className={cn("flex flex-col gap-3", transcriptFailed && "mt-4")}>
            {/* C02 `historyWithheld`: the service returned NO history because
                no trustworthy cutoff exists for this reader. That is an
                explained state, not "no messages yet" — and not a day of
                history to put a divider over. */}
            {withheld && (
              <div
                role="status"
                data-history="withheld"
                className="rounded-card border border-dashed border-default bg-surface px-3.5 py-3 text-sm leading-relaxed text-muted"
              >
                <div className="flex flex-wrap items-center gap-1.5 font-extrabold text-ink">
                  <Lock className="size-3.5 shrink-0" aria-hidden />
                  <span className="break-words">{t("states.historyWithheldTitle")}</span>
                </div>
                <p className="mt-0.5 break-words">{t(`states.${historyWithheldBodyKey(blockedReason)}`)}</p>
              </div>
            )}
            {/* No day divider over a transcript that did not load — there is
                no day of history there to divide. */}
            {!transcriptFailed && !withheld && (
              <div className="text-center text-xs font-extrabold text-muted">{t("today")}</div>
            )}
            {/* While the deciding statement WITHHOLDS the history, nothing is
                rendered as a message — not a row an earlier 201 handed back
                this session, not a transcript held through a failed re-read:
                the note says the history is not shown, so the screen shows
                none (verifier round-8 F1). The pending bubble below is not
                history and keeps rendering. */}
            {!withheld && thread.map((m) => (
              <div key={m.id} data-message-state="persisted" className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[82%] rounded-card px-3.5 py-2.5 text-sm leading-relaxed",
                    m.mine ? "bg-action text-white" : "border border-subtle bg-surface text-ink",
                  )}
                >
                  {m.body}
                  <div className={cn("mt-1 text-xs", m.mine ? "text-white/70" : "text-muted")}>
                    {formatTime(m.sentAt)}
                  </div>
                </div>
              </div>
            ))}
            {/* In flight: shown as the parent's words waiting on the server,
                never as a delivered bubble. */}
            {phase.kind === "pending" && (
              <div data-message-state="pending" role="status" aria-live="polite" className="flex justify-end">
                <div className="max-w-[82%] rounded-card border border-dashed border-default bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-ink">
                  {phase.body}
                  <div className="mt-1 flex items-center gap-1.5 text-xs font-extrabold text-muted">
                    <Clock3 className="size-3" aria-hidden />
                    {t("states.pending")}
                  </div>
                </div>
              </div>
            )}
            {/* C02 `visibleThrough`: the history above is frozen at the
                reader's cutoff. Said in words, from the server's own instant,
                so an ended conversation never looks merely quiet. */}
            {cutoff && !withheld && (
              <div
                data-history="cutoff"
                className="flex flex-wrap items-center justify-center gap-1.5 text-center text-xs font-bold text-muted"
              >
                <Lock className="size-3 shrink-0" aria-hidden />
                <span className="break-words">{t("states.historyThrough", { when: formatDateTime(cutoff, locale) })}</span>
              </div>
            )}
            {convo.id === "tutor" && <HighlightsCard />}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {historyStale && (
        <ThreadBanner
          tone="warn"
          title={t("states.staleTitle")}
          // "…before replying" only while replying is possible: beside a
          // composer the read path (or a refusal) has closed, the banner asks
          // for the refresh alone (verifier round-9 F2). Refresh re-reads
          // either way, so it stays.
          body={blocked ? t("states.staleBodyClosed") : t("states.staleBody")}
          actionLabel={t("states.refresh")}
          onAction={read.reload}
        />
      )}
      {phase.kind === "failed" && (
        <ThreadBanner
          tone="danger"
          title={t("states.failedTitle")}
          // A 400/404 refusal is not offered as something to retry, so it is
          // not described as one either: the copy follows the action. And a
          // retryable failure whose composer the READ path has since closed
          // (the transcript's Try again or a list read returning the seat
          // ended / paused / pending while "Not sent" is held) offers no
          // Retry — `send()` is inert while the seat is closed, and a control
          // that can never act is not offered beside the access banner that
          // says why (verifier round-6 F2); its copy says the same instead of
          // "retry when ready". The phase itself is kept (the words, the 409
          // pin they may be under): a transient block that lifts brings Retry
          // back. Refresh, which re-reads, still acts while closed and stays.
          body={
            phase.retryable
              ? blocked
                ? t("states.failedBodyClosed")
                : t("states.failedBody")
              : t("states.rejectedBody")
          }
          detail={phase.detail || null}
          actionLabel={phase.retryable ? (blocked ? undefined : t("states.retry")) : t("states.refresh")}
          // Retry sends what is IN THE BOX, not the words as they were when
          // the send failed: the failure arm put them back in the composer,
          // and whatever the parent did to them since (an edit, a deletion)
          // is their last word on the matter. An untouched box holds exactly
          // the failed words, so "the same text" is still what is re-sent;
          // an emptied box withdraws Retry altogether (see `onChange`).
          onAction={
            phase.retryable
              ? blocked
                ? undefined
                : () => void send(draft)
              : () => {
                  read.reload();
                  onListRefresh();
                }
          }
        />
      )}
      {phase.kind === "mismatch" && (
        <ThreadBanner
          tone="danger"
          title={t("states.mismatchTitle")}
          // The child the refused message was composed FOR, as captured at
          // send time — never re-read from the thread after the refresh.
          body={t("states.mismatchBody", { child: phase.composedFor })}
          // The way out, in words: move the draft to that child's
          // conversation, or clear the box to write to this one afresh.
          // Send here stays pinned to the composed-for child meanwhile.
          detail={t("states.mismatchNext", { child: phase.composedFor })}
          // No ref: the keyboard is never parked here. A mismatch leaves the
          // composer live (focus returns to the draft); when the READ path
          // has closed it, the ACCESS banner below — the one the input is
          // `aria-describedby` — is the element that takes the focus, and
          // `bannerRef` is its alone (sharing it would leave `bannerRef`
          // pointing at whichever banner mounted last).
        />
      )}
      {blockedReason && (
        <ThreadBanner
          id={blockedBannerId}
          tone={BLOCK_COPY[blockedReason].tone}
          // Revoked and expired are different facts with different copy: the
          // first was a person's decision, the second a date. Which one is
          // shown is decided by the reason comms-svc sent, never guessed.
          title={t(`states.${BLOCK_COPY[blockedReason].key}Title`)}
          // While the history is WITHHELD nothing is on screen to read, so
          // the body makes no promise about it — the withheld note beneath
          // says what happened to the history (verifier round-9 F1).
          body={t(`states.${blockBodyKey(blockedReason, withheld)}`)}
          bannerRef={bannerRef}
        />
      )}

      {/* composer — the thread's subject line, the child it is about and who
          else is in it stay visible the whole time the parent types */}
      <div className="border-t border-subtle p-3.5">
        {/* Only the subject line may be clipped; the child caption and the
            recipients wrap, so at phone width a long "With: …" list is read
            in full rather than cut by the pane's overflow (verifier F6). */}
        <div className="mb-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-bold text-muted-strong">
          <span className="max-w-full truncate text-ink">{convo.name}</span>
          <span aria-hidden>·</span>
          <span className="min-w-0 break-words text-action">{aboutLabel}</span>
          {withLine && (
            <>
              <span aria-hidden>·</span>
              <span role="group" aria-label={t("participants.participantsLabel")} className="min-w-0 break-words">
                {withLine}
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2.5 rounded-lg border border-default bg-surface py-1 pe-1 ps-3.5">
          <input
            ref={composerRef}
            value={draft}
            disabled={blocked}
            // Closed to typing while a send is in flight — `readOnly`, not
            // `disabled`, so it keeps the keyboard and its name: the pending
            // bubble owns the words until comms-svc answers, and nothing can
            // be typed into the box that the answer would then overwrite or
            // clear (verifier round-6 F1; the Expo screen's `editable` rule).
            readOnly={phase.kind === "pending"}
            aria-busy={phase.kind === "pending" || undefined}
            // A disabled composer never sits there unexplained: it points at
            // the banner that says the access ended.
            aria-describedby={blocked ? blockedBannerId : undefined}
            onChange={(e) => {
              setDraft(e.target.value);
              // An emptied box holds no refused words any more: the pin (and
              // the phase holding it — `mismatch`, or a `failed` that carried
              // it) ends here, so whatever is typed next is a new message
              // for the conversation as it is now labelled. This, a real
              // child/scope/thread switch and an accepted send are the only
              // ways a pin is released. A `failed` phase ends the same way
              // whether or not it carries a pin: the words the "Not sent"
              // banner offers to retry are gone, so Retry goes with them —
              // nothing the parent deleted is ever sent (verifier round-5 F1).
              if ((heldPin || phase.kind === "failed") && e.target.value.trim() === "") setPhase({ kind: "idle" });
            }}
            onKeyDown={(e) => e.key === "Enter" && void send(draft)}
            // Whether the keyboard is in the box, so a composer that closes
            // under it can hand the focus to the banner (see above).
            onFocus={() => {
              composerHasFocus.current = true;
            }}
            onBlur={() => {
              composerHasFocus.current = false;
            }}
            // The field keeps its name; only the hint changes, so a closed
            // composer says so in the box as well as in the banner.
            placeholder={blocked ? t("states.composerOff") : t("composer")}
            aria-label={t("composer")}
            // ≥44 px hit target (D01 a11y principles).
            className="h-11 flex-1 border-none bg-transparent text-sm text-ink outline-none placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => void send(draft)}
            disabled={phase.kind === "pending" || blocked}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-action px-4 py-2.5 text-sm font-extrabold text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
          >
            {t("send")} <Send className="size-[15px]" aria-hidden />
          </button>
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-xs text-muted">
          <Lock className="size-3" aria-hidden /> {t("secure")}
        </div>
      </div>
    </>
  );
}

function HighlightsCard() {
  const t = useTranslations("parent.messages.highlights");
  const rows = [
    { icon: <Check className="size-[15px] text-emerald-700" strokeWidth={2.5} aria-hidden />, label: t("fluency"), val: t("fluencyVal"), valClass: "text-emerald-700" },
    { icon: <Check className="size-[15px] text-emerald-700" strokeWidth={2.5} aria-hidden />, label: t("timeOnTask"), val: t("timeVal"), valClass: "text-emerald-700" },
    { icon: <Star className="size-[15px] text-amber-800" aria-hidden />, label: t("sightWords"), val: t("sightVal"), valClass: "text-amber-800" },
  ];
  return (
    <div className="max-w-[82%] rounded-card border border-teal-200 bg-teal-50/60 p-3.5">
      <div className="mb-2 text-sm font-extrabold text-teal-700">{t("title")}</div>
      <div className="flex flex-col gap-1.5 text-sm text-ink">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-2">
            {r.icon}
            {r.label}
            <span className={cn("ms-auto font-extrabold", r.valClass)}>{r.val}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
