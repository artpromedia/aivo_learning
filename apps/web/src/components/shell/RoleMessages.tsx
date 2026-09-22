"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Search, Send, Lock } from "lucide-react";
import type { Conversation, Message } from "@/lib/contracts/types";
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
import { useToast } from "@/components/primitives/Toast";
import { Spinner } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { ThreadBanner } from "@/components/parent/views/messages/ThreadBanner";
import { useParticipantsLine } from "@/components/parent/views/messages/participantsLine";
import { useSubjectLabel } from "@/components/parent/views/messages/subjectLabel";
import {
  classifySendFailure,
  refusalAccess,
  refusalCode,
  threadSubject,
  type ThreadSubject,
} from "@/components/parent/views/messages/threadScope";
import { useStaleFallback } from "@/components/parent/views/messages/useStaleFallback";
import { useRoleThreadLearners, type RoleInboxRole } from "./useRoleThreadLearners";

/** Shared two-pane messages surface for teacher / therapist / caregiver apps.
 *  Wired to listConversations / listMessages / sendMessage; `accent` is the
 *  role colour (hex) used for the active row, sent bubble and send button.
 *
 *  D01 §2 / C02 — the reader's access to a thread is a server fact
 *  (`Conversation.access` on the list read; `403 { error }` on a refused
 *  send), rendered through the same decoder, banner and reviewed copy as the
 *  parent inbox (`parent.messages.states.*`), so a caregiver or therapist whose
 *  grant ran out sees the EXPIRED explanation with the composer closed — not
 *  a generic toast over a live one. An unsent draft is kept in its original
 *  context: the send intent is the thread's learner, pinned after a 409.
 *
 *  A refusal re-reads the list so the row carries the same fact; that re-read
 *  can FAIL. The list is therefore held through `useStaleFallback` (a failed
 *  refresh degrades to "may be out of date", never to a blank list) and the
 *  open thread is RETAINED while its composer holds refused words, so a
 *  transient read failure can never unmount the pane and take the banner, the
 *  closed composer and the teacher's draft with it (verifier F2).
 *
 *  Which CHILD a thread is about is resolved from the reader's own roster —
 *  the class, the caseload or the caregiver's granted learners
 *  (`useRoleThreadLearners(role)`) — through the parent inbox's
 *  `threadSubject` rule: "about {child}" from that list, or the truthful
 *  "about a learner not in your list" / "not about one child" captions, on
 *  every row, in the header and on the composer's context row, in every
 *  access state (D01 §2 — the current child and the recipient stay explicit). */
export function RoleMessages({ title, subtitle, accent, role }: { title: string; subtitle: string; accent: string; role: RoleInboxRole }) {
  const t = useTranslations("parent.messages");
  const tc = useTranslations("common");
  const convos = useResult(() => api.listConversations(), []);
  const learners = useRoleThreadLearners(role);
  const subjectLabel = useSubjectLabel();
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState("");

  // The one list this surface reads (user-scoped, unfiltered), so the held
  // payload's identity never changes.
  const { data: held, stale: listStale } = useStaleFallback(convos, "all");
  const list = React.useMemo(() => (held ?? []).filter((c) => !c.archived), [held]);
  React.useEffect(() => {
    if (activeId === null && list.length > 0) setActiveId(list[0].id);
  }, [list, activeId]);
  const q = query.trim().toLowerCase();
  const filtered = q
    ? list.filter((c) => c.name.toLowerCase().includes(q) || c.preview.toLowerCase().includes(q))
    : list;

  /**
   * True while the open thread's composer holds words comms-svc has not
   * accepted (in flight, refused or blocked). The pane is then kept on the
   * last row the list did return for it even if a re-read no longer does —
   * unmounting it there would throw away the draft and its explanation.
   */
  const [unsent, setUnsent] = React.useState(false);
  const handleUnsentChange = React.useCallback((holding: boolean) => setUnsent(holding), []);
  const found = React.useMemo(() => list.find((c) => c.id === activeId) ?? null, [list, activeId]);
  const [retained, setRetained] = React.useState<Conversation | null>(null);
  React.useEffect(() => {
    if (found) setRetained(found);
  }, [found]);
  const active = found ?? (unsent && retained?.id === activeId ? retained : null);
  // Open, but the newest list read no longer returns it: what this client last
  // read about it (which child it is about) is no longer server-confirmed.
  const activeUnlisted = active !== null && found === null;
  const activeSubject = React.useMemo(() => (active ? threadSubject(active, learners) : null), [active, learners]);
  // The list pane renders from what is HELD, not from the hook's status
  // (verifier round-14 F2): `useResult.reload` keeps its state only over a
  // SUCCESS, so the Refresh the stale banner offers over a FAILED re-read
  // drops the hook to `loading` for the reload's round-trip, and a pane keyed
  // on the status unmounted every held row into a spinner — dropping a row
  // the reader had Tabbed to (or the Refresh button) onto `<body>`. Held rows
  // stay mounted through a reload; the stale banner stays while the reload
  // it launched is in flight (`listReloading`) and never shows during an
  // ordinary refresh over a successful list (the hook keeps `success` there).
  const listHeld = held !== undefined;
  const listReloading = convos.status === "loading" && listHeld;
  const listReady = convos.status === "success" || listHeld;

  // The list container can take the keyboard (`tabIndex={-1}`, named for a
  // screen reader) — the thread pane's effects run before this component's,
  // so its handoffs come first in the commit below.
  const listRef = React.useRef<HTMLDivElement>(null);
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
  // nobody else took it. Nothing is stolen: a keyboard anywhere but `<body>`
  // is left where it is, both times.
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

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{title}</h1>
      <p className="mt-1 text-[15px] text-muted">{subtitle}</p>

      {/* The fixed height applies from `lg` only: under it the list stacks
          above the thread with its own bounds, so on a phone the two panes do
          not share 580 px (verifier F6). */}
      <div className="mt-4 grid gap-4 lg:h-[580px] lg:grid-cols-[330px_minmax(0,1fr)]">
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
            {convos.status === "loading" && !listHeld && <div className="grid h-full place-items-center"><Spinner /></div>}
            {convos.status === "error" && !listHeld && (
              <div className="p-4"><ErrorState onRetry={convos.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} /></div>
            )}
            {listReady && filtered.length === 0 && (
              <div className="p-4"><EmptyState title={t("emptyTitle")} body={t("emptyBody")} variant="compact" /></div>
            )}
            {listReady && filtered.map((c) => (
              <ConvoRow
                key={c.id}
                convo={c}
                // Every row says whose thread it is: this list spans every
                // learner the reader messages about.
                subjectLabel={subjectLabel(threadSubject(c, learners))}
                active={c.id === activeId}
                accent={accent}
                onClick={() => setActiveId(c.id)}
              />
            ))}
          </div>
        </div>

        <div className="flex min-h-[460px] flex-col overflow-hidden rounded-[18px] border border-default bg-card lg:min-h-0">
          {active && activeSubject ? (
            // Keyed on the conversation: a draft never survives a change of thread.
            <Thread
              key={active.id}
              convo={active}
              subject={activeSubject}
              unlisted={activeUnlisted}
              accent={accent}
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
  accent,
  onClick,
}: {
  convo: Conversation;
  subjectLabel: string;
  active: boolean;
  accent: string;
  onClick: () => void;
}) {
  const t = useTranslations("parent.messages");
  // C02: a row the reader can read but not post to says so in the list.
  const rowAccess = blockReasonForAccess(convo.access);
  return (
    <button
      type="button"
      onClick={onClick}
      style={active ? { background: `color-mix(in srgb, ${accent} 8%, white)` } : undefined}
      className={cn(
        "flex w-full items-center gap-3 border-b border-subtle px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
        !active && "hover:bg-surface",
      )}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white" style={{ background: convo.avatarColor }}>
        {convo.initials}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-1.5">
          <span className="truncate text-[13.5px] font-extrabold text-ink">{convo.name}</span>
          <span className="shrink-0 text-[11px] text-muted-faint">{formatTime(convo.lastAt)}</span>
        </div>
        <div data-row-subject className="truncate text-[11.5px] font-bold text-primary">{subjectLabel}</div>
        <div className="truncate text-[12.5px] text-muted">{convo.preview}</div>
        {rowAccess && (
          <div data-row-access={rowAccess} className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] font-bold text-muted-strong">
            <Lock className="size-3 shrink-0" aria-hidden />
            <span className="break-words">{t(`states.${ROW_ACCESS_KEY[rowAccess]}`)}</span>
          </div>
        )}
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
 * What a refused send left on the screen. Never a "sent" flag: a sent message
 * is a row the server returned. A `mismatch` carries the destination intent
 * the refused words were sent under (`composedForId`) and the name the reader's
 * own list gave that learner at send time (`composedFor`, null when the list
 * could not name them — the banner then uses the unnamed copy rather than a
 * guess); while it holds, a further Send is PINNED to that learner (D01 §2 —
 * a draft is never re-bound to another child). It ends when the box is
 * cleared, the thread is left, or the words are accepted. A `blocked` refusal
 * carries the `access` object the 403 body itself named (with the cutoff), so
 * the frozen history is stated from the refusal even while the list re-read
 * is failing (verifier F3) — and `pinned`, the mismatch pin the refused words
 * were under when the 403 answered them (null when they were not pinned): a
 * block never releases a pin, and a transient block that ends restores the
 * `mismatch` refusal from it rather than clearing to null (verifier round-3
 * F1).
 */
type HeldPin = { composedFor: string | null; composedForId: string | null };
type Refusal =
  | { kind: "blocked"; reason: ThreadBlockReason; access: ThreadAccessLike | null; pinned: HeldPin | null }
  | { kind: "mismatch"; composedFor: string | null; composedForId: string | null };

function Thread({
  convo,
  subject,
  unlisted,
  accent,
  onListRefresh,
  onUnsentChange,
}: {
  convo: Conversation;
  subject: ThreadSubject;
  /** The newest list read no longer returns this thread (see `activeUnlisted`). */
  unlisted: boolean;
  accent: string;
  onListRefresh: () => void;
  onUnsentChange: (holding: boolean) => void;
}) {
  const t = useTranslations("parent.messages");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const locale = useLocale();
  const { toast } = useToast();
  const participantsLine = useParticipantsLine();
  const subjectLabel = useSubjectLabel();
  // The thread read carries the reader's `access` too (`listThread` keeps
  // what C02 puts on `GET …/messages`) — see `readAccess` below. It is held
  // through `useStaleFallback`, as the parent inbox holds it: a re-read that
  // FAILS (the one a refusal or a lifted pause issues) degrades to "may be
  // out of date" over the transcript the reader had, and keeps the `access`
  // it stated — never a blank pane with the cutoff and the access fact gone
  // (verifier round-3 F3).
  const read = useResult(() => api.listThread(convo.id), [convo.id], { identity: convo.id });
  const { data: heldRead, stale: historyStale } = useStaleFallback(read, convo.id);
  const readAccess = heldRead?.access ?? null;
  const transcriptFailed = read.status === "error" && !historyStale;
  const [sent, setSent] = React.useState<Message[]>([]);
  const [draft, setDraft] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [refusal, setRefusal] = React.useState<Refusal | null>(null);
  const endRef = React.useRef<HTMLDivElement>(null);
  const composerRef = React.useRef<HTMLInputElement>(null);
  const bannerRef = React.useRef<HTMLDivElement>(null);
  const blockedBannerId = React.useId();

  // C02 — the read path's own statement of the reader's access, weighed by
  // the shared rule (`readPathAccess`): an END recorded on the thread ROW or
  // the thread READ is immutable and stands; otherwise the READ — the later
  // of the two (issued after the list read on open, re-read with the list
  // after every refusal, re-read once more when a new row disagrees with it)
  // — decides, so a paused row never closes the composer over a later read
  // that says current (verifier round-3 F2), and a read that says the seat
  // ended between the list read and the open closes it (round-2 F2). The
  // composer is closed from the moment the thread opens when the deciding
  // statement says ended, paused or pending. A refused send is the most
  // recent thing the server said, so it wins over both. Payloads without the
  // field claim nothing.
  const readPath = readPathAccess(convo.access, readAccess);
  const accessBlock = blockReasonForAccess(readPath);
  const blockedReason: ThreadBlockReason | null = refusal?.kind === "blocked" ? refusal.reason : accessBlock;
  const blocked = blockedReason !== null;
  // The history facts come from the same deciding statement, else the
  // `access` the refused send's own 403 body carried (the cutoff is immutable
  // server-side, so the sources can only agree once both say not-current).
  const refusedAccess = refusal?.kind === "blocked" ? refusal.access : null;
  const withheld = historyWithheld(readPath) || historyWithheld(refusedAccess);
  // The withheld note's words (an end, a pause, a waiting invitation — a
  // pause is never called an end; verifier round-9 F1) are picked from
  // `blockedReason`, the SAME reason the access banner renders, so the two
  // cannot name different facts while a read and a refusal disagree
  // (verifier round-10 F1).
  const cutoff = historyCutoff(readPath) ?? historyCutoff(refusedAccess);
  // The mismatch pin the words in the box are under, whichever refusal holds
  // it: a further Send posts with `composedForId`. The mismatch BANNER is the
  // `mismatch` refusal's own — a newer 403's banner replaces it while that
  // refusal holds the pin, and it returns with the pin when the block lifts.
  const heldPin: HeldPin | null =
    refusal?.kind === "mismatch" ? { composedFor: refusal.composedFor, composedForId: refusal.composedForId }
    : refusal?.kind === "blocked" ? refusal.pinned
    : null;
  // Who else is in it — named by the service; the same line the parent inbox
  // renders, in view the whole time the reader types (D01 §2).
  const withLine = participantsLine(convo.participants);
  // Which child it is about — from the reader's own roster, or the truthful
  // captions when the list cannot name the learner or no longer confirms the
  // thread (D01 §2: the current child stays explicit in every state).
  const aboutLabel = unlisted ? t("scope.unlistedThread") : subjectLabel(subject);

  // A list payload NEWER than the thread read (no read has arrived since it:
  // a list-only re-read, e.g. after a 409) that disagrees with the read on
  // whether the reader may post (one current, the other paused / pending; no
  // end) is answered by ONE re-read of the thread for that row payload, so
  // the deciding statement is never older than the row it is weighed against.
  // A read that arrived after the row is already the newer statement.
  const reloadRead = read.reload;
  const seenRow = React.useRef<Conversation | null>(null);
  const readAtRow = React.useRef<typeof heldRead>(undefined);
  const reconciledRow = React.useRef<Conversation | null>(null);
  React.useEffect(() => {
    if (seenRow.current !== convo) {
      seenRow.current = convo;
      readAtRow.current = heldRead;
    }
    if (reconciledRow.current === convo) return;
    if (heldRead !== readAtRow.current) return;
    if (!readPathDisagrees(convo.access, heldRead?.access)) return;
    reconciledRow.current = convo;
    reloadRead();
  }, [convo, heldRead, reloadRead]);

  // A PAUSE or a waiting invitation set by a 403 is not an end: a LATER list
  // read that returns this thread `current` is the newer statement, so the
  // refusal ends (draft intact, composer live; the mismatch pin it carried
  // restored, banner and all) and the transcript is re-read so its own
  // `access` is as fresh (verifier F3). The LIST read is what this keys on
  // (the statement the row badge and the pane share); the thread read issued
  // beside it is weighed by `readPathAccess` once the refusal has ended. An
  // end refusal (revoked / expired) is immutable server-side and is never
  // reopened by a row. The mirror image (verifier round-12 F1): a refusal
  // that is NOT an end — a pause, a waiting invitation, a seat without the
  // messaging action — is SUPERSEDED by a later statement that the seat
  // ENDED (a row or a read newer than the refusal saying `ended`, or a
  // recorded end on the read path whatever the order —
  // `endSupersedingRefusal`): the refusal is REPLACED with that end, pin
  // kept, so the banner, its alert role, the note and the cutoff follow the
  // end and the row badge and the pane agree — never "paused … until it's
  // restored" beside a row that says "Access ended". "Later" is measured
  // from the moment the refusal ARRIVES: `refusedRow` / `refusedRead` are
  // set from `latestRow` / `latestRead` (the row and the read on screen when
  // the 403 lands), not from the `send` closure's `convo` — a list read
  // issued before the send (the re-read a 409 triggers) that resolves during
  // the send's flight is an OLDER statement than the refusal and must not
  // lift the block (verifier round-4 F1), and an `access_absent` read that
  // landed before a pause refusal does not supersede it either.
  const latestRow = React.useRef(convo);
  latestRow.current = convo;
  const latestRead = React.useRef(heldRead);
  latestRead.current = heldRead;
  const refusedRow = React.useRef<Conversation | null>(null);
  const refusedRead = React.useRef<typeof heldRead>(undefined);
  React.useEffect(() => {
    if (refusal?.kind !== "blocked") return;
    const laterRow = convo !== refusedRow.current ? convo.access : null;
    const laterRead = heldRead !== refusedRead.current ? heldRead?.access : null;
    const end = endSupersedingRefusal(refusal.reason, readPath, laterRow, laterRead);
    if (end) {
      refusedRow.current = null;
      refusedRead.current = undefined;
      setRefusal({ kind: "blocked", reason: blockReasonForAccess(end) ?? "expired", access: end, pinned: refusal.pinned });
      return;
    }
    // …and the OTHER transient state (verifier round-13 F2): a `pending`
    // refusal followed by a newer row / read that says `suspended`, or a
    // `paused` one by `pending`, is REPLACED the same way — the newest
    // statement decides — measured from THIS statement from here on
    // (`refusedRow` / `refusedRead` re-recorded), so the same row cannot
    // supersede twice; the same reason again keeps the refusal's own `access`.
    const next = transientSupersedingRefusal(refusal.reason, laterRow, laterRead);
    if (next) {
      refusedRow.current = latestRow.current;
      refusedRead.current = latestRead.current;
      setRefusal({ kind: "blocked", reason: blockReasonForAccess(next) ?? refusal.reason, access: next, pinned: refusal.pinned });
      return;
    }
    if (refusal.reason !== "paused" && refusal.reason !== "pending") return;
    if (convo === refusedRow.current) return; // no later read has returned the thread yet
    if (convo.access?.state !== "current") return;
    refusedRow.current = null;
    refusedRead.current = undefined;
    setRefusal(refusal.pinned ? { kind: "mismatch", ...refusal.pinned } : null);
    // Re-read the transcript so its own `access` is as fresh as the row —
    // unless the reconcile effect above already re-read it for THIS row
    // payload (the row landed `current` in the same render as a newer read
    // that disagrees with it — verifier round-15 F1): one re-read per row
    // payload; a second request would only abort the first.
    if (reconciledRow.current !== convo) reloadRead();
  }, [convo, heldRead, readPath, refusal, reloadRead]);

  // Anything held — in flight or refused — means words the server has not
  // accepted are on this screen, so the view must leave the selection alone.
  const holdingUnsent = sending || refusal !== null;
  React.useEffect(() => {
    onUnsentChange(holdingUnsent);
  }, [holdingUnsent, onUnsentChange]);
  React.useEffect(() => () => onUnsentChange(false), [onUnsentChange]);

  // Both halves are rows the SERVER persisted; dedupe by id so a refresh that
  // has already picked a message up does not show it twice.
  const thread = React.useMemo(() => {
    const server = heldRead?.messages ?? [];
    return [...server, ...sent.filter((m) => !server.some((h) => h.id === m.id))];
  }, [heldRead, sent]);

  React.useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [thread.length]);

  // A closed composer cannot take focus, so the banner that explains it does;
  // a refused-but-live draft gets the keyboard back — unless the READ path
  // closed its composer (the 409's own list re-read returns the row ended,
  // in the same render as the refusal or a later one): a disabled input
  // silently refuses `focus()`, so the banner it points at takes it
  // (verifier round-4 F2). Each refusal moves the keyboard ONCE: a composer
  // that closes later, while the refusal is still held, is the effect below
  // (which moves nothing unless the keyboard is in the box).
  // Whether it was THIS code that parked the keyboard on the access banner
  // (`parkOnBanner`, the only programmatic way there). A transient block
  // that lifts unmounts that banner, and a focused element leaving the
  // document drops the keyboard on <body> in every browser — so the lift
  // hands it to the reopened composer holding the draft, unless the reader
  // already moved it elsewhere (verifier round-5 F2; nothing is stolen).
  const bannerHadFocus = React.useRef(false);
  const parkOnBanner = React.useCallback(() => {
    const el = bannerRef.current;
    if (!el) return;
    el.focus();
    bannerHadFocus.current = document.activeElement === el;
  }, []);

  const focusedFor = React.useRef<Refusal | null>(null);
  React.useEffect(() => {
    const prev = focusedFor.current;
    if (prev === refusal) return;
    focusedFor.current = refusal;
    if (refusal?.kind === "blocked") {
      // `blocked` after `blocked` is never a fresh refusal (`send` is inert
      // while blocked): it is the held refusal REPLACED by a newer read-path
      // statement (an end, or the other transient state) — a row / read
      // landing, not a refusal. That moves the keyboard only when it is
      // still where this code parked it (the banner) or nowhere; a reader
      // who moved it elsewhere keeps it there (verifier round-13 F1:
      // nothing is stolen; the live region announces itself).
      if (prev?.kind !== "blocked") parkOnBanner();
      else {
        const active = document.activeElement;
        if (!active || active === document.body || active === bannerRef.current) parkOnBanner();
      }
    } else if (refusal?.kind === "mismatch") {
      if (blocked) parkOnBanner();
      else composerRef.current?.focus();
    }
  }, [refusal, blocked, parkOnBanner]);

  // The composer closing under the reader's focus while no refusal is held
  // (they are typing; a list or thread read returns the seat ended / paused /
  // pending) hands the keyboard to the banner rather than dropping it; a
  // composer that never had focus (an ended thread just opened, focus in the
  // list) moves nothing.
  const composerHasFocus = React.useRef(false);
  React.useEffect(() => {
    if (!blocked) return;
    if (!composerHasFocus.current && document.activeElement !== composerRef.current) return;
    composerHasFocus.current = false;
    parkOnBanner();
  }, [blocked, parkOnBanner]);

  // …and the mirror image: the block LIFTING unmounts the banner the
  // keyboard was parked on; it goes to the live composer holding the draft
  // unless the reader already moved it somewhere else.
  React.useEffect(() => {
    if (blocked || !bannerHadFocus.current) return;
    bannerHadFocus.current = false;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    composerRef.current?.focus();
  }, [blocked]);

  const send = async () => {
    const body = draft.trim();
    if (!body || sending || blocked) return;
    // The destination intent is the THREAD's learner (comms-svc refuses with
    // 409 learner_mismatch if the thread is not about them). While a refused
    // draft is still held under a pin (`heldPin` — whichever refusal carries
    // it), the intent stays the learner those words were composed for —
    // never re-derived from the row.
    const pinned = heldPin;
    const forLearnerId = pinned ? pinned.composedForId : (convo.learnerId ?? null);
    // The name the reader's list gives that learner, captured BEFORE the
    // request so the re-read a 409 triggers cannot rewrite what the banner
    // says; null when the list cannot name them (the unnamed copy is used).
    const composedFor = pinned ? pinned.composedFor : subject.kind === "child" ? subject.name : null;
    // The box stays LIVE while the send is in flight (no pending bubble on
    // this surface; only Send is held), so a reader who starts the next
    // thought meanwhile is typing after the sent words in the same box — the
    // 201 below removes exactly the words it accepted (`body`, the trimmed
    // text on the wire — never the raw box, whose surrounding whitespace is
    // not part of what was sent) and keeps whatever came after them
    // (verifier round-6 F1; round-7 F1).
    setSending(true);
    const r = await api.sendMessage(convo.id, body, forLearnerId ?? undefined);
    setSending(false);
    if (r.status === "success" && r.data) {
      // A bubble appears only from the row comms-svc persisted and returned.
      setSent((s) => [...s, r.data!]);
      // The accepted words leave the box; what was typed after them during
      // the flight stays. The boundary is the end of the SENT words: an
      // empty remainder (an untouched box, with or without the whitespace
      // it had at Send time) or one that starts with whitespace (the space
      // the reader typed — or had already typed — before the next thought).
      // A box the reader rewrote meanwhile — the sent words edited in place
      // (no boundary), or replaced — is left as they left it: the sent words
      // are in the transcript, the box holds their newer thought. Nothing
      // accepted is ever left in front of the next Send.
      setDraft((current) => {
        const live = current.trimStart();
        if (!live.startsWith(body)) return current;
        const rest = live.slice(body.length);
        return rest === "" || /^\s/.test(rest) ? rest.trimStart() : current;
      });
      setRefusal(null);
      return;
    }
    // Every refusal keeps the draft where it was typed; which explanation is
    // shown is decided by the reason comms-svc sent, never guessed.
    const failure = classifySendFailure(r.error);
    if (failure === "mismatch") {
      setRefusal({ kind: "mismatch", composedFor, composedForId: forLearnerId });
      onListRefresh();
      return;
    }
    if (failure === "revoked" || failure === "blocked") {
      const reason = blockReasonForRefusal(refusalCode(r.error));
      if (reason) {
        // The 403 body's own `access` (with the cutoff) travels with the
        // refusal, so the frozen history is stated even if the re-reads fail.
        // The row ON SCREEN as this refusal ARRIVES (`latestRow`, not this
        // closure's `convo`) is remembered — and the read on screen then
        // (`latestRead`) with it — so only a list read that lands after the
        // refusal can end a transient (paused / pending) refusal, and only a
        // row or a read that lands after it can say the seat has ENDED since.
        // The mismatch pin the words were under, if any, travels too: a
        // block never releases it.
        refusedRow.current = latestRow.current;
        refusedRead.current = latestRead.current;
        setRefusal({ kind: "blocked", reason, access: refusalAccess(r.error), pinned });
        // The list AND the thread are re-read together, so the row and the
        // read carry the same fact the refusal proved and stay coeval.
        reloadRead();
        onListRefresh();
        return;
      }
      // A 403 naming none of comms-svc's access reasons says nothing about the
      // reader's access: no access state (no expiry) is claimed; the composer
      // stays live and the refusal is one repeating cannot fix.
      toast(t("states.rejectedBody"), { tone: "error" });
      return;
    }
    toast(errorText(r.error, tc("states.errorBody")), { tone: "error" });
  };

  return (
    <>
      <div className="flex items-center gap-3 border-b border-subtle px-[18px] py-3.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white" style={{ background: convo.avatarColor }}>
          {convo.initials}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14.5px] font-extrabold text-ink">{convo.name}</div>
          <div data-thread-subject className="truncate text-[11.5px] font-bold text-primary">{aboutLabel}</div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-[18px] py-4">
        {read.status === "loading" && <div className="grid h-full place-items-center"><Spinner /></div>}
        {/* A FIRST load that failed: nothing held to fall back on. A re-read
            that failed over a transcript the reader had is the stale banner
            below instead (never a blank pane). */}
        {transcriptFailed && (
          <ErrorState title={t("errorTitle")} onRetry={read.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {(read.status === "success" || historyStale) && (
          <div className="flex flex-col gap-3">
            {/* C02 `historyWithheld`: no trustworthy cutoff exists, so the
                service returned no history — an explained state, not "no
                messages yet", and not a day of history to put a divider over. */}
            {withheld && (
              <div
                role="status"
                data-history="withheld"
                className="rounded-2xl border border-dashed border-default bg-surface px-3.5 py-3 text-[13px] leading-relaxed text-muted"
              >
                <div className="flex flex-wrap items-center gap-1.5 font-extrabold text-ink">
                  <Lock className="size-3.5 shrink-0" aria-hidden />
                  <span className="break-words">{t("states.historyWithheldTitle")}</span>
                </div>
                <p className="mt-0.5 break-words">{t(`states.${historyWithheldBodyKey(blockedReason)}`)}</p>
              </div>
            )}
            {!withheld && <div className="text-center text-[11px] font-extrabold text-muted-faint">{t("today")}</div>}
            {/* While the deciding statement WITHHOLDS the history, nothing is
                rendered as a message — not a row an earlier 201 handed back
                this session, not a transcript held through a failed re-read
                (verifier round-8 F1). */}
            {!withheld && thread.map((m) => (
              <div key={m.id} data-message-state="persisted" className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
                <div
                  style={m.mine ? { background: accent } : undefined}
                  className={cn(
                    "max-w-[82%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed",
                    m.mine ? "text-white" : "border border-subtle bg-surface text-ink",
                  )}
                >
                  {m.body}
                  <div className={cn("mt-1 text-[10.5px]", m.mine ? "text-white/70" : "text-muted-faint")}>{formatTime(m.sentAt)}</div>
                </div>
              </div>
            ))}
            {/* C02 `visibleThrough`: the history above is frozen at the reader's
                cutoff, said in words from the server's own instant. */}
            {cutoff && !withheld && (
              <div data-history="cutoff" className="flex flex-wrap items-center justify-center gap-1.5 text-center text-[11px] font-bold text-muted">
                <Lock className="size-3 shrink-0" aria-hidden />
                <span className="break-words">{t("states.historyThrough", { when: formatDateTime(cutoff, locale) })}</span>
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* A re-read that failed over a transcript the reader had: what is
          above is real, just possibly older than the server's — and the
          `access` it stated (cutoff, closed composer) is kept, not dropped. */}
      {historyStale && (
        <ThreadBanner
          tone="warn"
          title={t("states.staleTitle")}
          // "…before replying" only while replying is possible: beside a
          // closed composer the banner asks for the refresh alone (verifier
          // round-9 F2). Refresh re-reads either way, so it stays.
          body={blocked ? t("states.staleBodyClosed") : t("states.staleBody")}
          actionLabel={t("states.refresh")}
          onAction={read.reload}
        />
      )}
      {refusal?.kind === "mismatch" && (
        <ThreadBanner
          tone="danger"
          title={t("states.mismatchTitle")}
          // The learner the refused words were composed FOR, named as the
          // reader's own list named them at send time — never re-read from
          // the thread after the refresh; the unnamed copy when the list
          // could not name them, rather than an invented name.
          body={refusal.composedFor ? t("states.mismatchBody", { child: refusal.composedFor }) : t("states.mismatchBodyUnnamed")}
          detail={refusal.composedFor ? t("states.mismatchNext", { child: refusal.composedFor }) : t("states.mismatchNextUnnamed")}
          // No ref: the keyboard is never parked here. A mismatch leaves the
          // composer live; when the READ path has closed it, the ACCESS
          // banner below (the one the input is `aria-describedby`) takes the
          // focus, and `bannerRef` is its alone.
        />
      )}
      {blockedReason && (
        <ThreadBanner
          id={blockedBannerId}
          tone={BLOCK_COPY[blockedReason].tone}
          // Revoked and expired are different facts with different copy;
          // which is shown is decided by the reason comms-svc sent.
          title={t(`states.${BLOCK_COPY[blockedReason].key}Title`)}
          // While the history is WITHHELD the body promises nothing about
          // reading it; the withheld note owns that fact (verifier round-9 F1).
          body={t(`states.${blockBodyKey(blockedReason, withheld)}`)}
          bannerRef={bannerRef}
        />
      )}

      {/* composer — the thread's subject line, the child it is about and who
          else is in it stay visible the whole time the reader types, in every
          access state (the child from the reader's own roster; only the
          subject line may truncate, the caption and recipients wrap). */}
      <div className="border-t border-subtle p-3.5">
        <div className="mb-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11.5px] font-bold text-muted-strong">
          <span className="max-w-full truncate text-ink">{convo.name}</span>
          <span aria-hidden>·</span>
          <span data-composer-subject className="min-w-0 break-words text-primary">{aboutLabel}</span>
          {withLine && (
            <>
              <span aria-hidden>·</span>
              <span role="group" aria-label={t("participants.participantsLabel")} className="min-w-0 break-words">
                {withLine}
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2.5 rounded-[13px] border border-default bg-surface py-1 pl-3.5 pr-1">
          <input
            ref={composerRef}
            value={draft}
            disabled={blocked}
            // A disabled composer points at the banner that says why.
            aria-describedby={blocked ? blockedBannerId : undefined}
            onChange={(e) => {
              setDraft(e.target.value);
              // An emptied box holds no refused words: the mismatch (and the
              // Send pinned to the composed-for learner) ends here — the only
              // release besides a real thread switch and an accepted send.
              if (refusal?.kind === "mismatch" && e.target.value.trim() === "") setRefusal(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && send()}
            // Whether the keyboard is in the box, so a composer that closes
            // under it can hand the focus to the banner (see above).
            onFocus={() => {
              composerHasFocus.current = true;
            }}
            onBlur={() => {
              composerHasFocus.current = false;
            }}
            placeholder={blocked ? t("states.composerOff") : t("composer")}
            aria-label={t("composer")}
            // ≥44 px hit target (D01 a11y principles).
            className="h-11 flex-1 border-none bg-transparent text-sm text-ink outline-none placeholder:text-muted-faint disabled:cursor-not-allowed disabled:opacity-60"
          />
          <button
            type="button"
            onClick={send}
            disabled={sending || blocked}
            style={{ background: accent }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-[10px] px-4 py-2.5 text-[13px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {t("send")} <Send className="size-[15px]" aria-hidden />
          </button>
        </div>
      </div>
    </>
  );
}
