import * as React from "react";
import { View, Text, Pressable, TextInput, StyleSheet, AccessibilityInfo, findNodeHandle } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Conversation, Message } from "@mobile/shared";
import type { ThreadRead } from "@/lib/api";
import { useThreadLearners } from "@mobile/lib/useThreadLearners";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useLocale, useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { DataState } from "@mobile/components/StateKit";
import { Avatar } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";
import { formatDateTime } from "@/lib/time";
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
import { participantsLine } from "@/lib/messaging/participantsLine";
import type { ThreadLearner } from "@/lib/messaging/threadLearners";
import {
  classifySendFailure,
  refusalAccess,
  refusalCode,
  subjectLabel,
  threadSubject,
  type ThreadSubject,
} from "@/components/parent/views/messages/threadScope";

/**
 * Shared messages for every adult role — listConversations is user-scoped, so the same screen
 * serves parent / teacher / caregiver / therapist. Thread → listThread + sendMessage (compose).
 *
 * D01 §2 / C02 — the reader's access to a thread is a server fact (`Conversation.access` on
 * the list read; `403 { error }` on a refused send) and the copy for it is the SAME reviewed
 * copy the web inbox renders (`parent.messages.states.*`, read from the shared catalogs), so a
 * revoked relationship and an expired grant are told apart identically on both platforms.
 *
 * Which CHILD a thread is about is resolved from the reader's own roster — the parent's
 * learners, the caregiver's granted learners, the class or the caseload (`useThreadLearners`)
 * — through the web inbox's `threadSubject` rule: "about {child}" from that list, or the
 * truthful "about a learner not in your list" / "not about one child" captions, on every row
 * and under the thread's subject in every access state (the current child stays explicit).
 */
export function Messages() {
  const t = useTranslations("mobile.pages.messages");
  const ts = useTranslations("parent.messages.states");
  const tp = useTranslations("parent.messages");
  const { role } = useApp();
  const threads = useData<Conversation[]>(() => api.listConversations(), [], []);
  const { list: learners } = useThreadLearners();
  const [open, setOpen] = React.useState<Conversation | null>(null);

  // The open thread renders from the NEWEST row the list read returned for
  // it — not from the row captured at press time. A refused send re-reads
  // the list (`threads.reload`, as the web inboxes do), so the ended state
  // the refusal proved is on the row when the thread is re-opened, and the
  // list itself carries the badge. The pressed row stands in only while no
  // later read has returned the thread (a failed re-read keeps what we had).
  const openConvo = open ? (threads.data?.find((c) => c.id === open.id) ?? open) : null;
  if (openConvo) {
    return <Thread convo={openConvo} learners={learners} onBack={() => setOpen(null)} onListRefresh={threads.reload} />;
  }

  return (
    <View testID="messages-root">
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      {role === "parent" ? <HighlightsCard /> : null}
      <DataState<Conversation[]> r={threads} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <View style={{ gap: 10 }}>
            {list.map((c) => {
              // A row the reader may read but not post to says so before it is opened.
              const rowAccess = blockReasonForAccess(c.access);
              return (
                <Pressable key={c.id} onPress={() => setOpen(c)} accessibilityRole="button">
                  <View style={s.threadRow}>
                    <Avatar text={c.initials} bg={c.avatarColor} size={44} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.threadName} numberOfLines={1}>{c.name}</Text>
                      {/* Every row says whose thread it is — from the reader's own list, never a guess. */}
                      <Text style={s.rowAbout} numberOfLines={1} testID="messages-row-about">
                        {subjectLabel(threadSubject(c, learners), tp)}
                      </Text>
                      <Text style={s.preview} numberOfLines={1}>{c.preview}</Text>
                      {rowAccess ? (
                        <View style={s.rowAccess} testID="messages-row-access">
                          <Icon name="lock" size={12} color={C.muted} />
                          <Text style={s.rowAccessText}>{ts(ROW_ACCESS_KEY[rowAccess])}</Text>
                        </View>
                      ) : null}
                    </View>
                    {c.unread > 0 ? <View style={s.badge}><Text style={s.badgeText}>{c.unread}</Text></View> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </DataState>
    </View>
  );
}

// Reviewed copy per reason comms-svc can give and the row label for it:
// `BLOCK_COPY` / `ROW_ACCESS_KEY` from the shared decoder (the same table the
// web inboxes use), so an END of access is announced assertively and a pause
// or a waiting invitation politely on both platforms.

/**
 * What a refused send left on the screen. Never a "sent" flag: a sent message
 * is a row the server returned. A `mismatch` carries the destination intent
 * the refused words were sent under (`composedForId`) and the name the
 * reader's own list gave that learner at send time (`composedFor`; null when
 * the list could not name them, in which case the unnamed copy is rendered
 * rather than a guess): while it holds, a further Send is PINNED to that
 * learner, so the retained draft is never re-bound to another child (D01
 * §2). It ends when the box is cleared, the thread is left, or the service
 * accepts the words. A `blocked` refusal carries the `access` object the 403
 * body itself named (with the cutoff), so the frozen history is stated from
 * the refusal, before — or without — the list re-read that follows it — and
 * `pinned`, the mismatch pin the refused words were under when the 403
 * answered them (null when they were not pinned): a block never releases a
 * pin, and a transient block that ends restores the `mismatch` refusal from
 * it rather than clearing to null (verifier round-3 F1).
 */
type HeldPin = { composedFor: string | null; composedForId: string | null };
type Refusal =
  | { kind: "blocked"; reason: ThreadBlockReason; access: ThreadAccessLike | null; pinned: HeldPin | null }
  | { kind: "mismatch"; composedFor: string | null; composedForId: string | null };

/**
 * Parent-only summary panel — copy mirrors parent.messages.highlights.* in
 * apps/web/messages/en.json so the parity audit recognizes the heading.
 */
function HighlightsCard() {
  const t = useTranslations("mobile.pages.messages");
  const rows: { label: string; val: string; valColor: string; iconName: string; iconColor: string }[] = [
    { label: t("hlReading"), val: "↑ 18%", valColor: C.teal, iconName: "check", iconColor: C.teal },
    { label: t("hlTimeOnTask"), val: "↑ 15 min", valColor: C.teal, iconName: "check", iconColor: C.teal },
    { label: t("hlSightWords"), val: t("hlGreatJob"), valColor: C.warnInkStrong, iconName: "rewards", iconColor: C.warnInkStrong },
  ];
  return (
    <View style={s.highlights}>
      <Text style={s.highlightsTitle}>{t("highlightsTitle")}</Text>
      <View style={{ gap: 6 }}>
        {rows.map((r) => (
          <View key={r.label} style={s.highlightsRow}>
            <Icon name={r.iconName} size={14} color={r.iconColor} strokeWidth={2.4} />
            <Text style={s.highlightsLabel}>{r.label}</Text>
            <Text style={[s.highlightsVal, { color: r.valColor }]}>{r.val}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Thread({
  convo,
  learners,
  onBack,
  onListRefresh,
}: {
  convo: Conversation;
  /** The reader's authorized learners (`useThreadLearners`), to name the child from. */
  learners: readonly ThreadLearner[];
  onBack: () => void;
  /** Re-read the conversation list, so the row carries the fact a refusal proved. */
  onListRefresh: () => void;
}) {
  const t = useTranslations("mobile.pages.messages");
  const ts = useTranslations("parent.messages.states");
  const tp = useTranslations("parent.messages");
  const { locale } = useLocale();
  const errorText = useErrorText();
  const cid = convo.id;
  // The thread read carries the reader's `access` too (`listThread` keeps what
  // C02 puts on `GET …/messages`) — see `readAccess` below.
  const r = useData<ThreadRead>(() => api.listThread(cid), [cid], { messages: [], access: null });
  // The last read the server returned for THIS thread is held, as the web
  // inboxes hold it: a re-read that FAILS (the one a refusal or a lifted
  // pause issues) degrades to "may be out of date" over the transcript the
  // reader had, keeping the `access` it stated — never a blank pane with the
  // cutoff and the access fact gone (verifier round-3 F3, mobile parity).
  const [heldRead, setHeldRead] = React.useState<ThreadRead | null>(null);
  React.useEffect(() => {
    if (r.status === "success" && r.data) setHeldRead(r.data);
  }, [r.status, r.data]);
  const historyStale = r.status === "error" && heldRead !== null;
  const shownRead: typeof r = historyStale ? { ...r, status: "success", data: heldRead ?? undefined } : r;
  const readAccess = (r.data ?? heldRead)?.access ?? null;
  const [draft, setDraft] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [sent, setSent] = React.useState<Message[]>([]); // appended ONLY from the row the server returned
  const [sendErr, setSendErr] = React.useState<string | null>(null);
  const [refusal, setRefusal] = React.useState<Refusal | null>(null);
  const bannerRef = React.useRef<View>(null);
  const mismatchRef = React.useRef<View>(null);
  const inputRef = React.useRef<TextInput>(null);

  // C02 — the read path's own statement of the reader's access, weighed by
  // the shared rule (`readPathAccess`): an END recorded on the thread ROW or
  // the thread READ is immutable and stands; otherwise the READ — the later
  // of the two (issued after the list read on open, re-read with the list
  // after every refusal, re-read once more when a new row disagrees with it)
  // — decides, so a paused row never closes the composer over a later read
  // that says current (verifier round-3 F2), and a read that says the seat
  // ended between the list read and the open closes it (round-2 F2). Closed
  // from the moment the thread opens when the deciding statement says ended,
  // paused or pending. A refused send is the most recent thing the server
  // said, so it wins over both.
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
  // `blockedReason`, the SAME reason the access banner and the closed
  // input's hint render, so a screen reader is never told an end and a pause
  // for one seat in one screen (verifier round-10 F1).
  const cutoff = historyCutoff(readPath) ?? historyCutoff(refusedAccess);
  // The mismatch pin the words in the box are under, whichever refusal holds
  // it: a further Send posts with `composedForId`. The mismatch BANNER is the
  // `mismatch` refusal's own — a newer 403's banner replaces it while that
  // refusal holds the pin, and it returns with the pin when the block lifts.
  const heldPin: HeldPin | null =
    refusal?.kind === "mismatch" ? { composedFor: refusal.composedFor, composedForId: refusal.composedForId }
    : refusal?.kind === "blocked" ? refusal.pinned
    : null;
  // Who else is in it — the same "With: …" line the web inboxes render, from
  // the members the service named (D01 §2: the recipient stays explicit).
  const withLine = participantsLine(convo.participants, tp);
  // Which child it is about — from the reader's own roster through the web
  // inbox's rule, or the truthful "not in your list" / "not about one child"
  // captions; never a name invented from an id (D01 §2).
  const subject: ThreadSubject = threadSubject(convo, learners);
  const aboutLabel = subjectLabel(subject, tp);

  // A closed composer cannot take focus, so the banner that explains it does
  // (the native counterpart of the web's focus-to-banner on a blocked send);
  // a refused-but-live draft's explanation is announced the same way — but
  // once the READ path closes the composer over a held 409 (the list re-read
  // returns the row ended, in the same render or a later one), the ACCESS
  // banner is the explanation to land on, not the mismatch one. And a
  // composer closed under the reader's focus while no refusal is held (they
  // are typing; a read returns the seat ended / paused / pending) hands the
  // accessibility focus to the access banner rather than losing it; a
  // composer that never had focus (an ended thread just opened) moves
  // nothing (verifier round-4 F2, mobile parity).
  const inputHasFocus = React.useRef(false);
  // Whether it was THIS code that parked the accessibility focus on the
  // ACCESS banner. A transient block that lifts unmounts that banner, so the
  // lift hands the focus to the reopened composer holding the draft (the
  // native counterpart of the web inboxes' rule; verifier round-5 F2).
  const bannerHadFocus = React.useRef(false);
  const focusedFor = React.useRef<Refusal | null>(null);
  React.useEffect(() => {
    // Each refusal moves the accessibility focus ONCE (composer live → the
    // mismatch banner; composer closed → the access banner).
    if (focusedFor.current !== refusal) {
      const prev = focusedFor.current;
      focusedFor.current = refusal;
      if (refusal) {
        // `blocked` after `blocked` is never a fresh refusal (`send` is inert
        // while blocked): it is the held refusal REPLACED by a newer
        // read-path statement (an end, or the other transient state) — a
        // row / read landing, not a refusal. That re-announces the access
        // banner only when it is where THIS code last put the focus
        // (`bannerHadFocus`); a reader who moved it elsewhere keeps it there
        // (verifier round-13 F1: nothing is stolen; the live region
        // announces the new statement without focus).
        const replaced = prev?.kind === "blocked" && refusal.kind === "blocked";
        if (replaced && !bannerHadFocus.current) return;
        const onAccessBanner = refusal.kind === "blocked" || blocked;
        const tag = findNodeHandle(onAccessBanner ? bannerRef.current : mismatchRef.current);
        if (tag) AccessibilityInfo.setAccessibilityFocus(tag);
        bannerHadFocus.current = onAccessBanner && tag != null;
        return;
      }
    }
    // A composer closed under the reader's focus (no new refusal): the access
    // banner takes it; a composer that never had focus moves nothing.
    if (!blocked || !inputHasFocus.current) return;
    inputHasFocus.current = false;
    const tag = findNodeHandle(bannerRef.current);
    if (tag) AccessibilityInfo.setAccessibilityFocus(tag);
    bannerHadFocus.current = tag != null;
  }, [refusal, blocked]);
  // …and the mirror image: the block LIFTING unmounts the access banner the
  // focus was parked on, so it goes to the live composer holding the draft.
  React.useEffect(() => {
    if (blocked || !bannerHadFocus.current) return;
    bannerHadFocus.current = false;
    const tag = findNodeHandle(inputRef.current);
    if (tag) AccessibilityInfo.setAccessibilityFocus(tag);
  }, [blocked]);

  // A list payload NEWER than the thread read (no read has arrived since it:
  // a list-only re-read, e.g. after a 409) that disagrees with the read on
  // whether the reader may post (one current, the other paused / pending; no
  // end) is answered by ONE re-read of the thread for that row payload, so
  // the deciding statement is never older than the row it is weighed against.
  // A read that arrived after the row is already the newer statement.
  const reloadRead = r.reload;
  const latestRead = r.data ?? heldRead;
  const seenRow = React.useRef<Conversation | null>(null);
  const readAtRow = React.useRef<ThreadRead | null | undefined>(undefined);
  const reconciledRow = React.useRef<Conversation | null>(null);
  React.useEffect(() => {
    if (seenRow.current !== convo) {
      seenRow.current = convo;
      readAtRow.current = latestRead;
    }
    if (reconciledRow.current === convo) return;
    if (latestRead !== readAtRow.current) return;
    if (!readPathDisagrees(convo.access, latestRead?.access)) return;
    reconciledRow.current = convo;
    reloadRead();
  }, [convo, latestRead, reloadRead]);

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
  // kept, so the banner (`messages-banner-<reason>`), its assertive alert
  // role, the closed input's `accessibilityHint`, the note and the cutoff
  // follow the end and the row label and the pane agree — never "paused …
  // until it's restored" beside a row that says "Access ended". "Later" is
  // measured from the moment the refusal ARRIVES: `refusedRow` /
  // `refusedRead` are set from `latestRow` / `latestReadRef` (the row and
  // the read on screen when the 403 lands), not from the `send` closure's
  // `convo` — a list read issued before the send (the re-read a 409
  // triggers) that resolves during the send's flight is an OLDER statement
  // than the refusal and must not lift the block (verifier round-4 F1), and
  // an `access_absent` read that landed before a pause refusal does not
  // supersede it either.
  const latestRow = React.useRef(convo);
  latestRow.current = convo;
  const latestReadRef = React.useRef(latestRead);
  latestReadRef.current = latestRead;
  const refusedRow = React.useRef<Conversation | null>(null);
  const refusedRead = React.useRef<ThreadRead | null | undefined>(undefined);
  React.useEffect(() => {
    if (refusal?.kind !== "blocked") return;
    const laterRow = convo !== refusedRow.current ? convo.access : null;
    const laterRead = latestRead !== refusedRead.current ? latestRead?.access : null;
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
    // statement decides the banner (`messages-banner-<reason>`), the hint
    // and the note — measured from THIS statement from here on
    // (`refusedRow` / `refusedRead` re-recorded), so the same row cannot
    // supersede twice; the same reason again keeps the refusal's own `access`.
    const next = transientSupersedingRefusal(refusal.reason, laterRow, laterRead);
    if (next) {
      refusedRow.current = latestRow.current;
      refusedRead.current = latestReadRef.current;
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
  }, [convo, latestRead, readPath, refusal, reloadRead]);

  const send = async () => {
    const body = draft.trim();
    if (!body || sending || blocked) return;
    setSending(true);
    setSendErr(null);
    // The destination intent is the THREAD's learner; comms-svc refuses with
    // 409 learner_mismatch if the thread is no longer about them (GL-F07).
    // While a refused draft is still held under a pin (`heldPin` — whichever
    // refusal carries it), the intent stays the learner those words were
    // composed for — never re-derived from the row (D01 §2).
    const pinned = heldPin;
    const forLearnerId = pinned ? pinned.composedForId : (convo.learnerId ?? null);
    // The name the reader's list gives that learner, captured BEFORE the
    // request so the re-read a 409 triggers cannot rewrite what the banner
    // says; null when the list cannot name them (the unnamed copy is used).
    const composedFor = pinned ? pinned.composedFor : subject.kind === "child" ? subject.name : null;
    const res = await api.sendMessage(cid, body, forLearnerId ?? undefined);
    setSending(false);
    if (res.status === "success" && res.data) {
      const msg = res.data;
      setSent((e) => [...e, msg]);
      setDraft("");
      setRefusal(null);
      return;
    }
    // Every refusal keeps the draft where it was typed; which explanation is
    // shown is decided by the reason comms-svc sent, never guessed.
    const failure = classifySendFailure(res.status === "error" ? res.error : undefined);
    if (failure === "mismatch") {
      // Nothing was sent: comms-svc says this thread is not about the learner
      // the words were composed for, so the list is re-read rather than
      // trusted (as the web inboxes do; the banner says it is being refreshed).
      // The refusal carries the name AND the intent, so that re-read can
      // neither rewrite what it says nor redirect the next Send.
      setRefusal({ kind: "mismatch", composedFor, composedForId: forLearnerId });
      onListRefresh();
    } else if (failure === "revoked" || failure === "blocked") {
      const err = res.status === "error" ? res.error : undefined;
      const reason = blockReasonForRefusal(refusalCode(err));
      if (reason) {
        // The 403 body's own `access` (with the cutoff) travels with the
        // refusal, and the list AND the thread are re-read together so the
        // row — and the thread when it is re-opened — carry the same fact the
        // refusal just proved and stay coeval. The row ON SCREEN as this
        // refusal ARRIVES (`latestRow`, not this closure's `convo`) is
        // remembered — and the read on screen then (`latestReadRef`) with
        // it — so only a list read that lands after the refusal can end a
        // transient (paused / pending) refusal, and only a row or a read
        // that lands after it can say the seat has ENDED since. The mismatch
        // pin the words were under, if any, travels too: a block never
        // releases it.
        refusedRow.current = latestRow.current;
        refusedRead.current = latestReadRef.current;
        setRefusal({ kind: "blocked", reason, access: refusalAccess(err), pinned });
        reloadRead();
        onListRefresh();
      } else {
        // A 403 naming none of comms-svc's access reasons says nothing about
        // the reader's access: no expiry is claimed, the composer stays live,
        // and the refusal is one repeating cannot fix.
        setSendErr(ts("rejectedBody"));
      }
    } else {
      setSendErr(res.status === "error" ? errorText(res.error, t("sendFailed")) : t("sendFailed"));
    }
  };

  // Two independent explanations, each shown whenever its fact holds (as the
  // web inboxes do): the ACCESS banner whenever the composer is closed, and
  // the MISMATCH banner while refused words are held. A held 409 draft over a
  // row that has since ended therefore shows both — the closed box is
  // explained by the access banner, never by "clear the box" (verifier F4).
  const blockedBanner = blockedReason
    ? {
        tone: BLOCK_COPY[blockedReason].tone,
        title: ts(`${BLOCK_COPY[blockedReason].key}Title`),
        // While the history is WITHHELD the body (and the closed input's
        // `accessibilityHint` built from it) promises nothing about reading
        // it; the withheld note owns that fact (verifier round-9 F1).
        body: ts(blockBodyKey(blockedReason, withheld)),
        id: blockedReason,
      }
    : null;
  const mismatchBanner =
    refusal?.kind === "mismatch"
      ? {
          title: ts("mismatchTitle"),
          // The learner the words were composed FOR, as the reader's own list
          // named them at send time — the unnamed copy when it could not.
          body: refusal.composedFor ? ts("mismatchBody", { child: refusal.composedFor }) : ts("mismatchBodyUnnamed"),
          detail: refusal.composedFor ? ts("mismatchNext", { child: refusal.composedFor }) : ts("mismatchNextUnnamed"),
        }
      : null;
  const composerOff = blocked || sending;

  return (
    <View>
      <Pressable onPress={onBack} style={s.back} accessibilityRole="button">
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.muted} /></View>
        <Text style={s.backText}>{t("title")}</Text>
      </Pressable>
      <Text style={s.title} numberOfLines={1}>{convo.name}</Text>
      {/* Which child, from the reader's own list (or the truthful caption), and
          the recipients the service named — under the subject in every state. */}
      <Text style={s.about} testID="messages-about">{aboutLabel}</Text>
      {withLine ? <Text style={s.withLine} testID="messages-participants">{withLine}</Text> : null}
      {/* A re-read that failed over a transcript the reader had renders that
          transcript (held), with the stale note below — never the error state
          over a blank pane; a FIRST load that failed still renders the error. */}
      <DataState<ThreadRead> r={shownRead} isEmpty={() => false}>
        {({ messages: msgs }) => (
          <View style={{ gap: 8, marginTop: 10 }}>
            {withheld ? (
              // C02 `historyWithheld`: no trustworthy cutoff exists, so the
              // service returned no history — an explained state, not "no messages".
              <View style={s.note} accessibilityRole="summary" accessibilityLiveRegion="polite" testID="messages-history-withheld">
                <Text style={s.noteTitle}>{ts("historyWithheldTitle")}</Text>
                <Text style={s.noteBody}>{ts(historyWithheldBodyKey(blockedReason))}</Text>
              </View>
            ) : null}
            {/* While the deciding statement WITHHOLDS the history, nothing is
                rendered as a message — not a row an earlier 201 handed back this
                session, not a held transcript (verifier round-8 F1). */}
            {withheld ? null : [...msgs, ...sent.filter((m) => !msgs.some((h) => h.id === m.id))].map((m) => (
              <View key={m.id} style={[s.bubble, m.mine ? s.mine : s.theirs]}>
                <Text style={[s.bubbleText, m.mine && { color: C.white }]}>{m.body}</Text>
              </View>
            ))}
            {cutoff && !withheld ? (
              // C02 `visibleThrough`: the history above is frozen at the reader's cutoff.
              <View style={s.cutoff} testID="messages-history-cutoff">
                <Icon name="lock" size={12} color={C.muted} />
                <Text style={s.cutoffText}>{ts("historyThrough", { when: formatDateTime(cutoff, locale) })}</Text>
              </View>
            ) : null}
          </View>
        )}
      </DataState>
      {historyStale ? (
        // What is above is real, just possibly older than the server's — and
        // the `access` it stated (cutoff, closed composer) is kept, not dropped.
        <View accessible accessibilityRole="summary" accessibilityLiveRegion="polite" style={[s.banner, s.bannerWarn]} testID="messages-history-stale">
          <Text style={[s.bannerTitle, s.bannerInkWarn]}>◷ {ts("staleTitle")}</Text>
          {/* "…before replying" only while replying is possible (verifier round-9 F2). */}
          <Text style={[s.bannerBody, s.bannerInkWarn]}>{blocked ? ts("staleBodyClosed") : ts("staleBody")}</Text>
          <Pressable onPress={r.reload} accessibilityRole="button" style={s.bannerAction}>
            <Text style={s.bannerActionText}>{ts("refresh")}</Text>
          </Pressable>
        </View>
      ) : null}
      {mismatchBanner ? (
        <View
          ref={mismatchRef}
          accessible
          accessibilityRole="alert"
          accessibilityLiveRegion="assertive"
          style={[s.banner, s.bannerDanger]}
          testID="messages-banner-mismatch"
        >
          <Text style={[s.bannerTitle, s.bannerInkDanger]}>⚠ {mismatchBanner.title}</Text>
          <Text style={[s.bannerBody, s.bannerInkDanger]}>{mismatchBanner.body}</Text>
          <Text style={[s.bannerBody, s.bannerInkDanger]}>{mismatchBanner.detail}</Text>
        </View>
      ) : null}
      {blockedBanner ? (
        <View
          ref={bannerRef}
          accessible
          accessibilityRole={blockedBanner.tone === "danger" ? "alert" : "summary"}
          accessibilityLiveRegion={blockedBanner.tone === "danger" ? "assertive" : "polite"}
          style={[s.banner, blockedBanner.tone === "danger" ? s.bannerDanger : s.bannerWarn]}
          testID={`messages-banner-${blockedBanner.id}`}
        >
          <Text style={[s.bannerTitle, blockedBanner.tone === "danger" ? s.bannerInkDanger : s.bannerInkWarn]}>
            {blockedBanner.tone === "danger" ? "⚠" : "◷"} {blockedBanner.title}
          </Text>
          <Text style={[s.bannerBody, blockedBanner.tone === "danger" ? s.bannerInkDanger : s.bannerInkWarn]}>{blockedBanner.body}</Text>
        </View>
      ) : null}
      {sendErr ? (
        <View style={s.sendErr} accessibilityLiveRegion="polite"><Text style={s.sendErrText}>{sendErr}</Text></View>
      ) : null}
      <View style={s.composer}>
        <TextInput
          ref={inputRef}
          value={draft}
          onChangeText={(v) => {
            setDraft(v);
            // An emptied box holds no refused words: the mismatch (and the
            // Send pinned to the composed-for learner) ends here.
            if (refusal?.kind === "mismatch" && v.trim() === "") setRefusal(null);
          }}
          editable={!composerOff}
          // Whether the keyboard is in the box, so a composer that closes
          // under it can hand the accessibility focus to the banner (see above).
          onFocus={() => {
            inputHasFocus.current = true;
          }}
          onBlur={() => {
            inputHasFocus.current = false;
          }}
          // The closed box says so itself, and points a screen reader at the
          // reason it is closed — the ACCESS explanation, never the mismatch one.
          placeholder={blocked ? ts("composerOff") : t("composerPlaceholder")}
          placeholderTextColor={C.muted}
          accessibilityLabel={t("composerPlaceholder")}
          accessibilityHint={blocked && blockedBanner ? `${blockedBanner.title}. ${blockedBanner.body}` : undefined}
          accessibilityState={{ disabled: composerOff }}
          style={[s.input, blocked && { opacity: 0.6 }]}
          multiline
        />
        <Pressable
          onPress={send}
          disabled={composerOff || !draft.trim()}
          style={[s.sendBtn, (composerOff || !draft.trim()) && { opacity: 0.5 }]}
          accessibilityRole="button"
          accessibilityState={{ disabled: composerOff || !draft.trim() }}
        >
          <Text style={s.sendText}>{sending ? "…" : t("send")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
  // The child caption and the recipients line wrap freely (no numberOfLines): read in full.
  about: { fontSize: 12.5, fontWeight: "700", color: C.primary, marginTop: 2 },
  withLine: { fontSize: 12.5, fontWeight: "700", color: C.muted, marginTop: 2 },
  rowAbout: { fontSize: 11.5, fontWeight: "700", color: C.primary, marginTop: 1 },
  threadRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 12 },
  threadName: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15, color: C.ink },
  preview: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  badge: { minWidth: 22, height: 22, borderRadius: 11, backgroundColor: C.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  badgeText: { color: C.white, fontWeight: "800", fontSize: 12 },
  back: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 10 },
  backText: { fontWeight: "800", fontSize: 14, color: C.muted },
  bubble: { maxWidth: "84%", borderRadius: RADIUS.lg, paddingHorizontal: 13, paddingVertical: 9 },
  mine: { alignSelf: "flex-end", backgroundColor: C.primary, borderBottomRightRadius: 4 },
  theirs: { alignSelf: "flex-start", backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 14, color: C.ink, lineHeight: 19 },
  sendErr: { backgroundColor: C.dangerWash, borderWidth: 1, borderColor: C.dangerBorder, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 9, marginTop: 12 },
  sendErrText: { color: C.dangerInkDeep, fontWeight: "700", fontSize: 12.5 },
  // Access / refusal banner — glyph + words + colour, never colour alone; text wraps freely.
  banner: { borderWidth: 1, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 10, marginTop: 12, gap: 2 },
  bannerDanger: { backgroundColor: C.dangerWash, borderColor: C.dangerBorder },
  bannerWarn: { backgroundColor: C.warnWash, borderColor: C.warnBorder },
  bannerTitle: { fontWeight: "800", fontSize: 13 },
  bannerBody: { fontSize: 12.5, lineHeight: 17 },
  bannerInkDanger: { color: C.dangerInkDeep },
  bannerInkWarn: { color: C.warnInkStrong },
  // The stale note's Refresh: a ≥44 pt hit target (D01 a11y principles).
  bannerAction: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingHorizontal: 12, marginTop: 4, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.warnBorder },
  bannerActionText: { fontWeight: "800", fontSize: 13, color: C.warnInkStrong },
  note: { borderWidth: 1, borderStyle: "dashed", borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 10 },
  noteTitle: { fontWeight: "800", fontSize: 13, color: C.ink },
  noteBody: { fontSize: 12.5, color: C.muted, marginTop: 2, lineHeight: 17 },
  cutoff: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 4 },
  cutoffText: { fontSize: 11.5, fontWeight: "700", color: C.muted, flexShrink: 1, textAlign: "center" },
  rowAccess: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4, marginTop: 2 },
  rowAccessText: { fontSize: 11.5, fontWeight: "700", color: C.muted, flexShrink: 1 },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8, marginTop: 14 },
  // minHeight 44: the composer is a ≥44 pt hit target (D01 a11y principles).
  input: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.lg, paddingHorizontal: 14, paddingTop: 11, paddingBottom: 11, fontSize: 14.5, color: C.ink, maxHeight: 120 },
  sendBtn: { backgroundColor: C.primary, borderRadius: RADIUS.lg, paddingHorizontal: 18, height: 44, alignItems: "center", justifyContent: "center" },
  sendText: { color: C.white, fontWeight: "800", fontSize: 14.5 },
  highlights: { borderWidth: 1, borderColor: C.successBorderStrong, backgroundColor: C.tealWash, borderRadius: RADIUS.lg, padding: 13, marginBottom: 12 },
  highlightsTitle: { fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 13, color: C.teal, marginBottom: 8 },
  highlightsRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  highlightsLabel: { flex: 1, fontSize: 13, color: C.ink, fontWeight: "600" },
  highlightsVal: { fontWeight: "800", fontSize: 13 },
});
