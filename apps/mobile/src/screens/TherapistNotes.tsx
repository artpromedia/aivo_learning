import * as React from "react";
import { ResultState } from "@mobile/components/mobile-staff-caregiver";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { RosterStudent, Session } from "@mobile/shared";
import type { SessionNote } from "@/lib/api";
import { sessionNoteRequestFor, type SessionNoteRequestSlot } from "@/lib/therapy/sessionNoteRequest";
import { useData } from "@mobile/useData";
import { useRouteIntent } from "@mobile/AppContext";

import { MobileCard, MobileField, MobileButton } from "@mobile/components/mobile-foundation";

import { useTranslations } from "@mobile/i18n";
import { useErrorText, useSupportRefText } from "@mobile/lib/useErrorText";
import { useUnsavedChanges } from "@mobile/components/NavChromeBits";

/**
 * Therapist session notes (GL-F06).
 *
 * WHAT THIS SCREEN USED TO DO
 *
 * It POSTed a CAREGIVER OBSERVATION (`api.createObservation` →
 * family-svc `caregiver_observations`) with no sessionId. Three consequences:
 *
 *   * the note could never clear the session's outstanding-note obligation,
 *     so the notes-due badge stayed lit after a successful save;
 *   * it never appeared in the web client's history, which posted a
 *     collaboration insight instead — two clients, two stores, no shared
 *     record;
 *   * the `text` state was NOT keyed to the active learner. Tapping a
 *     different learner chip kept the typed text, and the next save filed it
 *     under the NEW learner — a clinical note about one child recorded
 *     against another.
 *
 * It now writes through the canonical session-note domain: a note belongs to
 * a SESSION, drafts are keyed by (learner, session), and the server
 * re-verifies the learner and refuses a mismatch rather than reassigning it.
 */
export function TherapistNotes() {
  const t = useTranslations("mobile.pages.therapistNotes");
  const stateT = useTranslations("mobile.states");
  const unavailableRecovery = stateT("errorBody");
  const errorText = useErrorText();
  const intent = useRouteIntent("notes");
  const caseload = useData<RosterStudent[]>(() => api.listCaseload(""), [], []);
  const list = caseload.data ?? [];
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const requestedLearnerId = intent?.params.learnerId;
  const requestedSessionId = intent?.params.sessionId;
  const hasExactIntent = Boolean(requestedLearnerId || requestedSessionId);
  const learnerId = requestedLearnerId ?? activeId ?? (requestedSessionId ? "" : list[0]?.id ?? "");
  const learnerName = list.find((l) => l.id === learnerId)?.name ?? t("thisLearner");

  const sessions = useData<Session[]>(() => api.listTherapySessions(), [], []);
  const learnerSessions = React.useMemo(
    () => (sessions.data ?? []).filter((s) => s.learnerId === learnerId),
    [sessions.data, learnerId],
  );
  const requestedLearnerMissing = hasExactIntent && caseload.status === "success" && requestedLearnerId
    ? !list.some((learner) => learner.id === requestedLearnerId)
    : false;
  const [sessionId, setSessionId] = React.useState<string | null>(requestedSessionId ?? null);

  // When the learner changes, a session selected for the previous learner is
  // no longer theirs to write against.
  React.useEffect(() => {
    setSessionId((current) =>
      current && learnerSessions.some((s) => s.id === current)
        ? current
        : (requestedSessionId
            ? learnerSessions.some((s) => s.id === requestedSessionId) ? requestedSessionId : null
            : learnerSessions[0]?.id ?? null),
    );
    setBanner(null);
    setBannerTestId(null);
  }, [learnerId, learnerSessions, requestedSessionId]);

  // The history is the SELECTED context's: this session's notes, or — when
  // the selected learner has no session — that learner's notes. An
  // unfiltered read is the whole caseload, which rendered another child's
  // clinical notes under this learner's composer (h4, P05 unresolved).
  const notes = useData<SessionNote[]>(
    () =>
      sessionId
        ? api.listSessionNotes({ sessionId })
        : learnerId
          ? api.listSessionNotes({ learnerId })
          : Promise.resolve({ status: "success" as const, data: [] as SessionNote[] }),
    [sessionId, learnerId],
    [],
  );

  /**
   * One draft per (learner, session). The pre-fix screen held ONE `text`
   * string, which is how a draft followed the user to a different learner.
   */
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const key = learnerId && sessionId ? `${learnerId}::${sessionId}` : null;
  const text = key ? (drafts[key] ?? "") : "";
  const [busy, setBusy] = React.useState(false);
  const [armFile, setArmFile] = React.useState(false);
  React.useEffect(() => { setArmFile(false); }, [key]);
  const hasDraft = Object.values(drafts).some((v) => v.trim().length > 0);
  useUnsavedChanges("therapist-notes", hasDraft && !busy, t("unsavedDraft"));
  const [banner, setBanner] = React.useState<string | null>(null);
  const [bannerTestId, setBannerTestId] = React.useState<string | null>(null);
  // The sanitized support reference of a FAILED save (outside production
  // builds): the transport status plus the service's request id, so a CI
  // hierarchy dump or a support ticket correlates to the family-svc log line
  // instead of stopping at the generic copy (P05). Never note text or ids.
  const [bannerRef, setBannerRef] = React.useState<string | null>(null);
  const supportRefText = useSupportRefText();
  /**
   * The idempotency key of the submission in flight (P05). A retry of the
   * SAME submission — same learner, session, state and text — reuses it, so
   * a double-tap or a lost response files one note, never two. Edited text,
   * or a draft now being filed, gets a fresh key. The key is short: the old
   * `${learnerId}::${sessionId}:${Date.now()}` was 88 characters against
   * family-svc's 64-character column, and every first save was a 500 (run
   * 35815707186, job 107041748555: "Something went wrong on our side").
   */
  const requestRef = React.useRef<SessionNoteRequestSlot | null>(null);

  const filed = (notes.data ?? []).find((n) => n.state !== "draft") ?? null;

  const submit = async (state: "draft" | "final") => {
    const body = text.trim();
    setBannerRef(null);
    if (busy || !body || !learnerId) {
      if (!body) {
        setBannerTestId("therapist-note-error");
        setBanner(t("writeNoteFirst"));
      }
      return;
    }
    if (!sessionId) {
      setBannerTestId("therapist-note-error");
      setBanner(t("selectSessionFirst"));
      return;
    }
    // Captured BEFORE the await: if the learner changes mid-flight the
    // response must not be applied to the new context.
    const submittedKey = `${learnerId}::${sessionId}`;
    const request = sessionNoteRequestFor(requestRef.current, { learnerId, sessionId, state, body });
    requestRef.current = request;
    setBusy(true);
    const r = await api.saveSessionNote({
      sessionId,
      // Sent for VERIFICATION, not as authority.
      learnerId,
      body,
      state,
      clientRequestId: request.id,
      ...(state === "final" && filed ? { baseVersion: filed.version } : {}),
    });
    setBusy(false);

    if (r.status === "success" && r.data) {
      requestRef.current = null;
      if (state === "final") {
        setDrafts((d) => {
          const next = { ...d };
          delete next[submittedKey];
          return next;
        });
        setBannerTestId("therapist-note-saved");
        setBanner(r.data.clearedNotesDue ? t("filedAndCleared") : t("noteSaved"));
      } else {
        setBannerTestId("therapist-note-draft-saved");
        setBanner(t("draftSaved"));
      }
      notes.reload();
      return;
    }
    // Every failure below leaves the typed text, the learner and the session
    // exactly as they were: the draft is only cleared on a filed success.
    const code = r.error?.code ?? "";
    if (code === "version_conflict") {
      // Someone filed first: re-read the history so the amendment the author
      // files next carries the CURRENT version as its base.
      notes.reload();
    } else if (code === "idempotency_key_conflict") {
      // The key already names another write and nothing was saved; the next
      // attempt goes out under a fresh key.
      requestRef.current = null;
    }
    setBannerTestId("therapist-note-error");
    setBanner(
      code === "learner_mismatch"
        ? t("learnerMismatch")
        : code === "version_conflict"
          ? t("versionConflict")
          : (errorText(r.error, t("saveFailed"))),
    );
    if (r.error && process.env.EXPO_PUBLIC_ENV !== "production") {
      // The SERVICE's request id (family-svc log correlation) — named apart
      // from `requestRef`, the idempotency slot above, so an edit here can
      // never clear or send the wrong one.
      const serviceRequestId = typeof r.error.details?.ref === "string" ? r.error.details.ref : null;
      setBannerRef(
        supportRefText(
          serviceRequestId && r.error.ref ? { ...r.error, ref: `${r.error.ref} · ${serviceRequestId}` } : r.error,
        ),
      );
    }
  };

  if (requestedLearnerMissing || (hasExactIntent && sessions.status === "success" && requestedSessionId && !learnerSessions.some((session) => session.id === requestedSessionId))) {
    return <View><Text style={s.title}>{stateT("errorTitle")}</Text><Text style={s.sub}>{unavailableRecovery}</Text></View>;
  }

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>

      {list.length > 1 ? (
        <View style={s.switchRow}>
          {list.map((l) => {
            const active = l.id === learnerId;
            return (
              <Pressable
                key={l.id}
                onPress={() => setActiveId(l.id)}
                style={[s.chip, active && s.chipActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                // Contract id keyed by learner id: the staging caseload
                // accretes duplicate-named clients ("E2E Alpha" ×N), so E2E
                // selects the canonical learner by id, never by rendered name.
                testID={`therapist-client-${l.id}`}
              >
                <Text style={[s.chipText, active && s.chipTextActive]}>{l.name}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* A note belongs to a SESSION. Without one there is nothing to clear. */}
      {learnerSessions.length === 0 ? (
        <MobileCard>
          <Text style={s.cardHead}>{t("noSessions")}</Text>
          <Text style={s.noteBody}>{t("noSessionsBody")}</Text>
        </MobileCard>
      ) : (
        <MobileCard>
          <Text style={s.cardHead}>{t("newNoteFor", { name: learnerName })}</Text>

          <Text style={s.fieldLabel}>{t("sessionLabel")}</Text>
          <View style={s.sessionRow}>
            {learnerSessions.slice(0, 8).map((sess) => {
              const active = sess.id === sessionId;
              return (
                <Pressable
                  key={sess.id}
                  onPress={() => {
                    setSessionId(sess.id);
                    setBanner(null);
                    setBannerTestId(null);
                    requestRef.current = null;
                  }}
                  style={[s.chip, active && s.chipActive]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[s.chipText, active && s.chipTextActive]}>
                    {new Date(sess.startsAt).toLocaleDateString()}
                    {sess.discipline ? ` · ${sess.discipline}` : ""}
                    {sess.hasNote ? ` · ${t("hasNote")}` : ` · ${t("noteDue")}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <MobileField
            label={t("newSessionNoteFor", { name: learnerName })}
            value={text}
            onChangeText={(next) => {
              if (next === text) return;
              if (!key) return;
              setDrafts((d) => ({ ...d, [key]: next }));
              setArmFile(false);
              setBanner(null);
              setBannerTestId(null);
            }}
            editable={!busy && !!learnerId && !!sessionId}
            placeholder={t("placeholder")}
            placeholderTextColor={C.muted}
            accessibilityLabel={t("newSessionNoteFor", { name: learnerName })}
            // Contract id: iOS folds the label and placeholder into ONE
            // accessibility string, so the placeholder copy is not tappable there.
            testID="therapist-note-input"
            multiline
            style={s.input}
          />

          {filed ? (
            <Text style={s.amendWarning}>{t("amendWarning", { version: filed.version })}</Text>
          ) : null}

          {banner ? (
            <View style={s.banner} testID={bannerTestId ?? undefined} accessibilityLiveRegion="polite">
              <Text style={s.bannerText}>{banner}</Text>
              {bannerRef ? (
                <Text style={s.bannerRef} testID="therapist-note-error-ref">
                  {bannerRef}
                </Text>
              ) : null}
            </View>
          ) : null}

          <View style={{ marginTop: 12, gap: 8 }}>
            {armFile ? (
              <Text style={s.amendWarning} testID="therapist-file-note-warning">
                {t("confirmFileNoteWarning")}
              </Text>
            ) : null}
            <MobileButton
              label={
                busy
                  ? t("saving")
                  : armFile
                    ? filed
                      ? t("confirmFileAmendment")
                      : t("confirmFileNote")
                    : filed
                      ? t("fileAmendment")
                      : t("fileNote")
              }
              icon="notes"
              onPress={() => {
                if (!text.trim() || !sessionId || armFile) {
                  setArmFile(false);
                  void submit("final");
                  return;
                }
                setArmFile(true);
              }}
              // Contract id: the label is localized AND flips to the amendment
              // wording once a note is filed, so E2E files the note by id.
              testID="therapist-file-note"
            />
            {armFile ? (
              <Pressable
                onPress={() => setArmFile(false)}
                disabled={busy}
                style={s.draftButton}
                accessibilityRole="button"
              >
                <Text style={s.draftButtonText}>{t("cancel")}</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => {
                setArmFile(false);
                void submit("draft");
              }}
              disabled={busy}
              style={s.draftButton}
              accessibilityRole="button"
            >
              <Text style={s.draftButtonText}>{busy ? t("saving") : t("saveDraft")}</Text>
            </Pressable>
          </View>
        </MobileCard>
      )}

      {/* The SHARED history — the same rows the web client reads. */}
      <Text style={s.section}>{t("recentNotes")}</Text>
      <ResultState<SessionNote[]> r={notes} isEmpty={(d) => !d || d.length === 0}>
        {(items) => (
          <View style={{ gap: SPACE.sm }}>
            {items.map((n) => (
              <MobileCard key={n.id}>
                <View style={s.noteHead}>
                  <Text style={s.noteCat}>{t("versionLabel", { version: n.version })}</Text>
                  <Text style={s.noteDate}>{new Date(n.createdAt).toLocaleDateString()}</Text>
                </View>
                <Text style={s.noteBody}>{n.body}</Text>
              </MobileCard>
            ))}
          </View>
        )}
      </ResultState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontSize: 22, color: C.ink },
  sub: { fontFamily: FONT.body, fontSize: 14, color: C.muted, marginTop: 4, marginBottom: 12 },
  switchRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  sessionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  chip: {
    paddingHorizontal: 12,
    // 44 minimum touch height: a chip row is the primary way a clinician
    // switches context, and a mis-tap files a note against the wrong learner.
    minHeight: 44,
    justifyContent: "center",
    borderRadius: RADIUS.chip,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
  },
  chipActive: { backgroundColor: C.primaryWash, borderColor: C.primary },
  chipText: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.muted },
  chipTextActive: { color: C.primaryDeep },
  banner: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
    padding: 12,
    marginBottom: 12,
  },
  bannerText: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.ink },
  bannerRef: { fontFamily: FONT.body, fontSize: 12, color: C.muted, marginTop: 4 },
  cardHead: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.ink, marginBottom: 8 },
  fieldLabel: {
    fontFamily: FONT.bodyBold,
    fontSize: 12,
    letterSpacing: 0.6,
    color: C.muted,
    marginBottom: SPACE.xs,
  },
  input: {
    minHeight: 120,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.bg,
    padding: 12,
    fontFamily: FONT.body,
    fontSize: 14,
    color: C.ink,
    textAlignVertical: "top",
  },
  amendWarning: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.amber, marginTop: 8 },
  draftButton: {
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.card,
  },
  draftButtonText: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.ink },
  section: {
    fontFamily: FONT.bodyBold,
    fontSize: 12,
    letterSpacing: 0.8,
    color: C.muted,
    marginTop: SPACE.lg,
    marginBottom: 8,
  },
  noteHead: { flexDirection: "row", justifyContent: "space-between", gap: 8, marginBottom: 4 },
  noteCat: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.primaryDeep },
  noteDate: { fontFamily: FONT.body, fontSize: 12, color: C.muted },
  noteBody: { fontFamily: FONT.body, fontSize: 14, color: C.ink, lineHeight: 20 },
});
