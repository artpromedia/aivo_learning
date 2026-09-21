"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Search, Send, Lock, Check, Star, Clock3 } from "lucide-react";
import type { Conversation, ConversationParticipant, Message, Result } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/time";
import { Spinner } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { useParentLearners } from "../ParentLearnerContext";
import { ThreadBanner } from "./messages/ThreadBanner";
import { classifySendFailure, threadSubject, type InboxScope, type ThreadSubject } from "./messages/threadScope";
import { useStaleFallback } from "./messages/useStaleFallback";

type Tab = "all" | "unread" | "archived";

/** Localized label for what a thread is about — never a name we had to invent. */
function useSubjectLabel(): (subject: ThreadSubject) => string {
  const t = useTranslations("parent.messages");
  return React.useCallback(
    (subject: ThreadSubject) =>
      subject.kind === "child"
        ? t("about", { child: subject.name })
        : subject.kind === "general"
          ? t("scope.generalThread")
          : t("scope.unresolvedChild"),
    [t],
  );
}

/**
 * "With: Ms. Rivera (teacher) · …" — the thread's OTHER members, from
 * `Conversation.participants` (comms-svc names them; `self` is the reader).
 * A member the service could not name is left out rather than shown as an
 * id, and a role it did not send gets no parenthetical. Null when there is
 * nobody to name, so no line is rendered at all.
 */
function useParticipantsLine(): (participants: readonly ConversationParticipant[]) => string | null {
  const t = useTranslations("parent.messages");
  return React.useCallback(
    (participants: readonly ConversationParticipant[]) => {
      const names = participants
        .filter((p) => !p.self && p.displayName)
        .map((p) =>
          p.role
            ? t("participants.entry", { name: p.displayName, role: t(`participants.roles.${p.role}`) })
            : (p.displayName as string),
        );
      return names.length > 0 ? t("participants.list", { list: names.join(" · ") }) : null;
    },
    [t],
  );
}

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
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      {/* The subtitle names the child ONLY while the list is that child's. */}
      <p className="mt-1 text-[15px] text-muted">
        {scope === "child" ? t("subtitle", { learner: name }) : t("scope.householdSubtitle")}
      </p>

      <div className="mt-3 inline-flex rounded-pill border border-default bg-surface p-1" role="group" aria-label={t("scope.label")}>
        {(["child", "household"] as InboxScope[]).map((sc) => (
          <button
            key={sc}
            type="button"
            onClick={() => setScope(sc)}
            aria-pressed={scope === sc}
            className={cn(
              "rounded-pill px-3.5 py-1.5 text-[12.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              scope === sc ? "bg-card text-primary shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            {sc === "child" ? t("scope.child") : t("scope.household")}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:h-[600px] lg:grid-cols-[330px_minmax(0,1fr)]">
        {/* conversation list — stacks above the thread under lg, where the
            grid has no fixed height, so it stays reachable on a phone. */}
        <div
          ref={listRef}
          tabIndex={-1}
          aria-label={t("scope.listLabel")}
          className="flex max-h-[420px] flex-col overflow-hidden rounded-[18px] border border-default bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:max-h-none"
        >
          <div className="border-b border-subtle p-3.5">
            <label className="flex items-center gap-2 rounded-[11px] border border-default bg-surface px-3 py-2.5 text-[13px] text-muted-faint focus-within:border-primary">
              <Search className="size-[15px] shrink-0" aria-hidden />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("search")}
                aria-label={t("search")}
                className="w-full border-none bg-transparent text-[13px] text-ink outline-none placeholder:text-muted-faint"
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
                  "-mb-px border-b-2 pb-2.5 text-[13px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  tab === tb ? "border-primary text-primary" : "border-transparent text-muted-faint hover:text-muted",
                )}
              >
                {tb === "unread" ? t("tabs.unread", { count: unreadCount }) : t(`tabs.${tb}`)}
              </button>
            ))}
          </div>

          {/* A refresh that failed over a list we already have: what is below
              is real, just possibly older than the server's. */}
          {listStale && (
            <ThreadBanner
              tone="warn"
              title={t("states.staleTitle")}
              body={t("states.staleBody")}
              actionLabel={t("states.refresh")}
              onAction={convos.reload}
            />
          )}

          <div className="flex-1 overflow-y-auto">
            {convos.status === "loading" && (
              <div className="grid h-full place-items-center"><Spinner /></div>
            )}
            {convos.status === "error" && !listStale && (
              <div className="p-4">
                <ErrorState onRetry={convos.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
              </div>
            )}
            {(convos.status === "success" || listStale) && visible.length === 0 && (
              <div className="p-4">
                <EmptyState title={t("emptyTitle")} body={t("emptyBody")} variant="compact" />
              </div>
            )}
            {(convos.status === "success" || listStale) &&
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
        <div className="flex min-h-[460px] flex-col overflow-hidden rounded-[18px] border border-default bg-card lg:min-h-0">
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
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 border-b border-subtle px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
        active ? "bg-primary/5" : "hover:bg-surface",
      )}
    >
      <span
        className="grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white"
        style={{ background: convo.avatarColor }}
      >
        {convo.initials}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-1.5">
          <span className="truncate text-[13.5px] font-extrabold text-ink">{convo.name}</span>
          <span className="shrink-0 text-[11px] text-muted-faint">{formatTime(convo.lastAt)}</span>
        </div>
        {subjectLabel && (
          <div className="truncate text-[11.5px] font-bold text-primary">{subjectLabel}</div>
        )}
        <div className="truncate text-[12.5px] text-muted">{convo.preview}</div>
      </div>
      {convo.unread > 0 && (
        <span className="grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full bg-pink-500 px-1.5 text-[10px] font-extrabold text-white">
          {convo.unread}
        </span>
      )}
    </button>
  );
}

/**
 * What the composer is currently able to say about the last send. Only
 * `pending` and the four failure arms exist — there is no "sent" phase,
 * because a sent message is a bubble the server returned, not a flag.
 */
type SendPhase =
  | { kind: "idle" }
  | { kind: "pending"; body: string }
  | { kind: "failed"; body: string; retryable: boolean; detail: string }
  /**
   * `composedFor` is snapshotted at send time — see `send()` below. The words
   * themselves are already back in the composer by then (every failure arm
   * shares one `setDraft(body)`), so the refusal carries only what the list
   * re-read it triggers could otherwise rewrite.
   */
  | { kind: "mismatch"; composedFor: string }
  /**
   * `reason` is the 403 body's `error` as `classifySendFailure` decoded it:
   * `revoked` only when comms-svc said `access_revoked`; everything else it
   * refuses a member for reads as `expired`.
   */
  | { kind: "blocked"; reason: "revoked" | "expired" };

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
  const errorText = useErrorText();
  const subjectLabel = useSubjectLabel();
  const participantsLine = useParticipantsLine();
  const messages = useResult(() => api.listMessages(convo.id), [convo.id], { identity: convo.id });
  const { data: history, stale: historyStale } = useStaleFallback(messages, convo.id);
  const reloadMessages = messages.reload;

  const [sent, setSent] = React.useState<Message[]>([]);
  const [draft, setDraft] = React.useState("");
  const [phase, setPhase] = React.useState<SendPhase>({ kind: "idle" });
  const endRef = React.useRef<HTMLDivElement>(null);
  const composerRef = React.useRef<HTMLInputElement>(null);
  const bannerRef = React.useRef<HTMLDivElement>(null);
  const blockedBannerId = React.useId();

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
  // explaining why takes it instead.
  React.useEffect(() => {
    if (phase.kind === "failed" || phase.kind === "mismatch") composerRef.current?.focus();
    else if (phase.kind === "blocked") bannerRef.current?.focus();
  }, [phase]);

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
      if (!body || phase.kind === "pending" || phase.kind === "blocked") return;
      /**
       * The child this message is being composed FOR, captured BEFORE the
       * request. The 409 arm re-reads the conversation list, and re-deriving
       * the name after that read would let the banner name whichever child the
       * thread turns out to be about — i.e. assert the opposite of what it
       * exists to say. `convo.learnerId` (resolved into `subject`) is both the
       * destination intent sent below and the name the refusal is about.
       */
      const composedFor = subject.kind === "child" ? subject.name : tc("aLearner");
      // The pending bubble owns the words from here; every failure arm below
      // puts them straight back in the composer, so nothing typed is lost.
      setDraft("");
      setPhase({ kind: "pending", body });

      let r: Result<Message>;
      try {
        // The destination intent is the THREAD's learner, which in the
        // child-scoped list is the active child by construction. comms-svc
        // refuses with 409 learner_mismatch if the thread is not about them.
        r = await api.sendMessage(convo.id, body, convo.learnerId ?? undefined);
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

      setDraft(body);
      const failure = classifySendFailure(r.error);
      if (failure === "mismatch") {
        // Nothing was appended and nothing was sent: comms-svc says this
        // thread is not about the learner the message was composed for, so
        // the list is re-read rather than trusted. The refusal carries the
        // child's name with it, so that re-read cannot rewrite what it says.
        setPhase({ kind: "mismatch", composedFor });
        onListRefresh();
      } else if (failure === "revoked" || failure === "blocked") {
        // Which banner explains the disabled composer is the service's call:
        // `access_revoked` is the relationship ended by a person; an expiry, a
        // non-membership or a 403 with no reason all read as ended access.
        setPhase({ kind: "blocked", reason: failure === "revoked" ? "revoked" : "expired" });
      } else {
        setPhase({ kind: "failed", body, retryable: failure === "retryable", detail: errorText(r.error, "") });
      }
    },
    [convo.id, convo.learnerId, errorText, onListRefresh, phase.kind, reloadMessages, subject, tc],
  );

  const blocked = phase.kind === "blocked";
  const blockedReason = phase.kind === "blocked" ? phase.reason : null;
  // What the pane can truthfully say this thread is about. Once the newest
  // list read stops returning the thread, the child it used to name is no
  // longer confirmed by anything, so it is not re-asserted.
  const aboutLabel = unlisted ? t("scope.unlistedThread") : subjectLabel(subject);
  // Who else is in it — `Conversation.participants`, which the service names
  // from `users` inside the thread's tenant (D03 §1). Rendered beside the
  // composer below, so it is in view the whole time the parent types.
  const withLine = participantsLine(convo.participants);
  const transcriptFailed = messages.status === "error" && !historyStale;

  return (
    <>
      {/* header — the thread's SUBJECT LINE and which child it is about.
          `convo.name` is `ThreadsWire.threads[].subject`, not a participant;
          the members themselves are named on the composer's context row. */}
      <div className="flex items-center gap-3 border-b border-subtle px-[18px] py-3.5">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white"
          style={{ background: convo.avatarColor }}
        >
          {convo.initials}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14.5px] font-extrabold text-ink">{convo.name}</div>
          <div className="truncate text-[11.5px] font-bold text-primary">{aboutLabel}</div>
        </div>
      </div>

      {/* messages */}
      <div className="flex-1 overflow-y-auto px-[18px] py-4">
        {messages.status === "loading" && <div className="grid h-full place-items-center"><Spinner /></div>}
        {transcriptFailed && (
          <ErrorState title={t("errorTitle")} onRetry={messages.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {/* The history READ and what this session sent are separate truths. A
            transcript that failed to load neither erases a message comms-svc
            persisted and returned, nor swallows the words still in flight —
            the composer stays live either way, so the pending bubble has to
            render outside the read's success branch or the parent's text
            vanishes between the click and the response. */}
        {(messages.status === "success" ||
          historyStale ||
          thread.length > 0 ||
          phase.kind === "pending") && (
          <div className={cn("flex flex-col gap-3", transcriptFailed && "mt-4")}>
            {/* No day divider over a transcript that did not load — there is
                no day of history there to divide. */}
            {!transcriptFailed && (
              <div className="text-center text-[11px] font-extrabold text-muted-faint">{t("today")}</div>
            )}
            {thread.map((m) => (
              <div key={m.id} data-message-state="persisted" className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[82%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed",
                    m.mine ? "bg-gradient-primary text-white" : "border border-subtle bg-surface text-ink",
                  )}
                >
                  {m.body}
                  <div className={cn("mt-1 text-[10.5px]", m.mine ? "text-white/70" : "text-muted-faint")}>
                    {formatTime(m.sentAt)}
                  </div>
                </div>
              </div>
            ))}
            {/* In flight: shown as the parent's words waiting on the server,
                never as a delivered bubble. */}
            {phase.kind === "pending" && (
              <div data-message-state="pending" role="status" aria-live="polite" className="flex justify-end">
                <div className="max-w-[82%] rounded-2xl border border-dashed border-default bg-surface px-3.5 py-2.5 text-[14px] leading-relaxed text-ink">
                  {phase.body}
                  <div className="mt-1 flex items-center gap-1.5 text-[10.5px] font-extrabold text-muted">
                    <Clock3 className="size-3" aria-hidden />
                    {t("states.pending")}
                  </div>
                </div>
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
          body={t("states.staleBody")}
          actionLabel={t("states.refresh")}
          onAction={messages.reload}
        />
      )}
      {phase.kind === "failed" && (
        <ThreadBanner
          tone="danger"
          title={t("states.failedTitle")}
          // A 400/404 refusal is not offered as something to retry, so it is
          // not described as one either: the copy follows the action.
          body={phase.retryable ? t("states.failedBody") : t("states.rejectedBody")}
          detail={phase.detail || null}
          actionLabel={phase.retryable ? t("states.retry") : t("states.refresh")}
          onAction={
            phase.retryable
              ? () => void send(phase.body)
              : () => {
                  messages.reload();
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
          bannerRef={bannerRef}
        />
      )}
      {blockedReason && (
        <ThreadBanner
          id={blockedBannerId}
          tone="danger"
          // Revoked and expired are different facts with different copy: the
          // first was a person's decision, the second a date. Which one is
          // shown is decided by the reason comms-svc sent, never guessed.
          title={blockedReason === "revoked" ? t("states.revokedTitle") : t("states.expiredTitle")}
          body={blockedReason === "revoked" ? t("states.revokedBody") : t("states.expiredBody")}
          bannerRef={bannerRef}
        />
      )}

      {/* composer — the thread's subject line, the child it is about and who
          else is in it stay visible the whole time the parent types */}
      <div className="border-t border-subtle p-3.5">
        <div className="mb-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11.5px] font-bold text-muted-strong">
          <span className="truncate text-ink">{convo.name}</span>
          <span aria-hidden>·</span>
          <span className="truncate text-primary">{aboutLabel}</span>
          {withLine && (
            <>
              <span aria-hidden>·</span>
              <span role="group" aria-label={t("participants.participantsLabel")} className="truncate">
                {withLine}
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2.5 rounded-[13px] border border-default bg-surface py-1.5 pe-1.5 ps-3.5">
          <input
            ref={composerRef}
            value={draft}
            disabled={blocked}
            // A disabled composer never sits there unexplained: it points at
            // the banner that says the access ended.
            aria-describedby={blocked ? blockedBannerId : undefined}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void send(draft)}
            placeholder={t("composer")}
            aria-label={t("composer")}
            className="h-9 flex-1 border-none bg-transparent text-sm text-ink outline-none placeholder:text-muted-faint disabled:cursor-not-allowed disabled:opacity-60"
          />
          <button
            type="button"
            onClick={() => void send(draft)}
            disabled={phase.kind === "pending" || blocked}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-primary px-4 py-2.5 text-[13px] font-extrabold text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("send")} <Send className="size-[15px]" aria-hidden />
          </button>
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-[11.5px] text-muted-faint">
          <Lock className="size-3" aria-hidden /> {t("secure")}
        </div>
      </div>
    </>
  );
}

function HighlightsCard() {
  const t = useTranslations("parent.messages.highlights");
  const rows = [
    { icon: <Check className="size-[15px] text-emerald-500" strokeWidth={2.5} aria-hidden />, label: t("fluency"), val: t("fluencyVal"), valClass: "text-emerald-500" },
    { icon: <Check className="size-[15px] text-emerald-500" strokeWidth={2.5} aria-hidden />, label: t("timeOnTask"), val: t("timeVal"), valClass: "text-emerald-500" },
    { icon: <Star className="size-[15px] text-amber-500" aria-hidden />, label: t("sightWords"), val: t("sightVal"), valClass: "text-amber-500" },
  ];
  return (
    <div className="max-w-[82%] rounded-2xl border border-teal-200 bg-teal-50/60 p-3.5">
      <div className="mb-2 text-[13px] font-extrabold text-teal-700">{t("title")}</div>
      <div className="flex flex-col gap-1.5 text-[13px] text-ink">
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
