import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { ProviderServiceLog } from "../components/ProviderServiceLog";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Session } from "@mobile/shared";
import { sessionNoteRequestFor, type SessionNoteRequestSlot } from "@/lib/therapy/sessionNoteRequest";
import { useRouteIntent, useSessionTenantId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { MobileCard, MobileField } from "@mobile/components/mobile-foundation";
import { ResultState, StatusBadge } from "@mobile/components/mobile-staff-caregiver";
import { useUnsavedChanges } from "@mobile/components/NavChromeBits";


/**
 * GL-F05: `endsAt` is null when the session records no duration (the
 * therapist feed used to assume 45 minutes for every session), so this
 * returns null instead of rendering "Invalid Date".
 */
const time = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${((d.getHours() + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, "0")}${d.getHours() >= 12 ? "pm" : "am"}`;
};
const day = (iso: string) => new Date(iso).toDateString();
const kindTone: Record<string, "ok" | "warn" | "info"> = { ai_lesson: "info", therapy: "ok", meeting: "warn", assessment: "warn" };

/**
 * Therapist sessions — REAL: listTherapySessions, and (web parity with
 * /therapist/sessions) tapping a session loads its persisted notes so the
 * mobile view shows the same saved history.
 *
 * GL-F06: the composer used to write through api.createTherapySessionNote,
 * which POSTed to the web BFF's OWN separate database — a store that could
 * never clear family-svc's notes-due obligation and was invisible to the
 * therapist Notes page. It now writes the CANONICAL session note, so filing
 * here clears the obligation and the note appears everywhere.
 *
 * The note appears in the list ONLY after the server confirms the persisted
 * row — no fake success. A failed save keeps the draft in the input and
 * renders an inline error with retry, and the retry carries the same
 * idempotency key so it cannot create a second clinical record.
 */
export function TherapistSessions() {
  const t = useTranslations("mobile.pages.therapistSessions");
  const stateT = useTranslations("mobile.states");
  const unavailableRecovery = stateT("errorBody");
  const errorText = useErrorText();
  const intent = useRouteIntent("sessions");
  const requestedSessionId = intent?.params.sessionId;
  const requestedLearnerId = intent?.params.learnerId;
  const hasExactIntent = Boolean(requestedSessionId || requestedLearnerId);
  // Tenant-scoped: real tenant required, never a synthetic "family" (RS-P1-04).
  const tid = useSessionTenantId();
  const r = useData<Session[]>(() => api.listTherapySessions(tid), [tid], []);
  const [openId, setOpenId] = React.useState<string | null>(requestedSessionId ?? null);
  React.useEffect(() => {
    if (requestedSessionId) setOpenId(requestedSessionId);
  }, [requestedSessionId]);
  const open = (r.data ?? []).find((e) => e.id === openId) ?? null;
  const visibleSessions = (r.data ?? []).filter((e) =>
    (!requestedLearnerId || e.learnerId === requestedLearnerId) &&
    (!requestedSessionId || e.id === requestedSessionId),
  );
  const notes = useData<api.SessionNote[]>(
    () =>
      open
        ? api.listSessionNotes({ learnerId: open.learnerId, sessionId: open.id })
        : present<api.SessionNote[]>([]),
    [open?.id, open?.learnerId],
    [],
  );

  // Composer state. Drafts are keyed by session id so switching between
  // sessions never leaks half-written text into the wrong session (and an
  // unsent draft survives collapsing/re-opening a row). `saved` holds rows the
  // SERVER returned from createTherapySessionNote — appending only those keeps
  // the list honest: nothing renders as saved unless it is persisted.
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [saved, setSaved] = React.useState<api.SessionNote[]>([]);
  const [saving, setSaving] = React.useState(false);
  const hasDraft = Object.values(drafts).some((v) => v.trim().length > 0);
  useUnsavedChanges("therapist-sessions", hasDraft && !saving, t("unsavedDraft"));
  const [saveErr, setSaveErr] = React.useState<{ sessionId: string; message: string } | null>(null);
  /**
   * One idempotency key per session composer, minted on first submit and
   * cleared only on success — so the retry path re-submits the SAME note
   * rather than creating a second clinical record. The key names the exact
   * submission (lib/therapy/sessionNoteRequest.ts): if the draft is edited
   * before the retry, the edit goes out under a fresh key instead of being
   * answered with the note an earlier attempt may already have filed.
   */
  const requestIds = React.useRef<Record<string, SessionNoteRequestSlot>>({});

  const saveNote = async (session: Session) => {
    const body = (drafts[session.id] ?? "").trim();
    if (saving || !body) return;
    setSaving(true);
    setSaveErr(null);
    const request = sessionNoteRequestFor(requestIds.current[session.id], {
      learnerId: session.learnerId,
      sessionId: session.id,
      state: "final",
      body,
    });
    requestIds.current[session.id] = request;
    const res = await api.saveSessionNote({
      // Sent for VERIFICATION, not as authority: the service checks it
      // against the session's own learner and refuses a mismatch.
      learnerId: session.learnerId,
      sessionId: session.id,
      body,
      state: "final",
      clientRequestId: request.id,
    });
    setSaving(false);
    if (res.status === "success" && res.data) {
      // Server-confirmed: append the PERSISTED row and clear the draft.
      delete requestIds.current[session.id];
      setSaved((cur) => [...cur, res.data!.note]);
      setDrafts((cur) => ({ ...cur, [session.id]: "" }));
      notes.reload();
    } else {
      // Fail LOUD, lose nothing: the draft stays in the input and the inline
      // error offers retry (which re-submits the same preserved draft under
      // the same idempotency key). A key the server says already names
      // another write is dropped so the retry goes out as its own write.
      if (res.error?.code === "idempotency_key_conflict") delete requestIds.current[session.id];
      setSaveErr({
        sessionId: session.id,
        message:
          res.error?.code === "learner_mismatch"
            ? t("learnerMismatch")
            : (errorText(res.error, t("saveError"))),
      });
    }
  };

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      {!requestedSessionId && <ProviderServiceLog key={tid} learnerId={requestedLearnerId} />}
      <ResultState<Session[]> r={r} isEmpty={(d) => !d || d.length === 0}>
        {() => (
          <View style={{ gap: SPACE.sm }}>
            {visibleSessions.map((e) => {
              // Notes saved this visit for THIS session (already persisted).
              const savedHere = saved.filter((n) => n.sessionId === e.id);
              const draft = drafts[e.id] ?? "";
              const canSave = !saving && !!draft.trim();
              return (
                <MobileCard key={e.id}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("openNotesA11y", { title: e.title })}
                    accessibilityState={{ expanded: openId === e.id }}
                    testID={`therapist-session-${e.id}`}
                    onPress={() => setOpenId((cur) => (cur === e.id ? null : e.id))}
                  >
                    <View style={s.row}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.name} numberOfLines={1}>{e.title}</Text>
                        <Text style={s.meta} numberOfLines={1}>
                          {day(e.startsAt)} · {time(e.startsAt)}
                        {time(e.endsAt) ? `–${time(e.endsAt)}` : ""}
                        {e.focus ? ` · ${e.focus}` : ""}
                        </Text>
                      </View>
                      <StatusBadge label={e.kind.replace("_", " ")} tone={kindTone[e.kind] ?? "info"} />
                    </View>
                  </Pressable>
                  {openId === e.id && (
                    <View style={s.notes} testID={`therapist-session-notes-${e.id}`}>
                      <Text style={s.notesHead}>{t("notesHead")}</Text>
                      <ResultState<api.SessionNote[]>
                        r={notes}
                        // A session with no history but a just-saved note is
                        // NOT empty — the merged view below must render.
                        isEmpty={(d) => (!d || d.length === 0) && savedHere.length === 0}
                      >
                        {(rows) => {
                          // Merge server history with rows saved this visit,
                          // de-duped by id (a reload may return them too).
                          const history = rows ?? [];
                          const merged = [...history, ...savedHere.filter((n) => !history.some((h) => h.id === n.id))];
                          return (
                            <View style={{ gap: 8 }}>
                              {merged.map((n) => (
                                <View key={n.id}>
                                  {/* GL-F06 states: a draft is a working
                                      copy; a filed note shows its version so
                                      an amendment reads as one. */}
                                  <Text style={s.noteMeta}>
                                    {day(n.createdAt)} ·{" "}
                                    {n.state === "draft"
                                      ? t("draftLabel")
                                      : t("versionLabel", { version: n.version })}
                                  </Text>
                                  <Text style={s.noteBody}>{n.body}</Text>
                                </View>
                              ))}
                            </View>
                          );
                        }}
                      </ResultState>
                      <MobileField
                        testID={`therapist-session-note-draft-${e.id}`}
                        label={t("notePlaceholder")}
                        value={draft}
                        onChangeText={(t) => setDrafts((cur) => ({ ...cur, [e.id]: t }))}
                        editable={!saving}
                        placeholder={t("notePlaceholder")}
                        placeholderTextColor={C.muted}
                        accessibilityLabel={t("newNoteA11y", { title: e.title })}
                        multiline
                        style={s.input}
                      />
                      {saveErr?.sessionId === e.id ? (
                        <View style={s.errRow} accessibilityLiveRegion="polite">
                          <Text style={s.errText}>{saveErr.message}</Text>
                          <Pressable onPress={() => saveNote(e)} accessibilityRole="button" style={s.retryBtn}>
                            <Text style={s.retryText}>{t("retry")}</Text>
                          </Pressable>
                        </View>
                      ) : null}
                      <Pressable
                        testID={`therapist-session-note-save-${e.id}`}
                        onPress={() => saveNote(e)}
                        disabled={!canSave}
                        accessibilityRole="button"
                        accessibilityLabel={t("saveNoteA11y", { title: e.title })}
                        accessibilityState={{ disabled: !canSave, busy: saving }}
                        style={({ pressed }) => [s.saveBtn, !canSave && s.saveBtnDisabled, pressed && { opacity: 0.9 }]}
                      >
                        <Text style={s.saveText}>{saving ? t("saving") : t("saveNote")}</Text>
                      </Pressable>
                    </View>
                  )}
                </MobileCard>
              );
            })}
          </View>
        )}
      </ResultState>
      {hasExactIntent && r.status === "success" && visibleSessions.length === 0 ? (
        <View><Text style={s.title}>{stateT("errorTitle")}</Text><Text style={s.sub}>{unavailableRecovery}</Text></View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 14, color: C.muted, marginBottom: SPACE.md },
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.sm },
  name: { fontSize: 14, fontWeight: "700", color: C.ink },
  meta: { fontSize: 12, color: C.muted, marginTop: 2 },
  notes: { marginTop: SPACE.sm, paddingTop: SPACE.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.slateLine },
  notesHead: { fontSize: 12, fontWeight: "700", color: C.ink, marginBottom: SPACE.xs },
  noteMeta: { fontSize: 12, color: C.muted },
  noteBody: { fontSize: 14, color: C.ink, marginTop: 1 },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: SPACE.sm, minHeight: 64, fontSize: 14, color: C.ink, fontWeight: "600", textAlignVertical: "top", marginTop: SPACE.sm },
  errRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.sm, backgroundColor: C.dangerWash, borderWidth: 1, borderColor: C.dangerBorder, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 9, marginTop: 8 },
  errText: { flex: 1, color: C.dangerInk, fontWeight: "700", fontSize: 12 },
  retryBtn: { backgroundColor: C.dangerInk, borderRadius: RADIUS.chip, paddingHorizontal: 12, paddingVertical: SPACE.xs },
  retryText: { color: "#fff", fontWeight: "800", fontSize: 12 },
  saveBtn: { backgroundColor: C.primary, borderRadius: RADIUS.md, alignItems: "center", paddingVertical: 11, marginTop: 8 },
  saveBtnDisabled: { opacity: 0.45 },
  saveText: { color: "#fff", fontWeight: "800", fontSize: 14 },
});
