import * as React from "react";
import { View, Pressable, ActivityIndicator, Share, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, TARGET, SPACE } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { TeacherQuiz, QuizResultRow } from "@mobile/shared";
import type { QuizQuestion, QuizQuestionType } from "@/lib/contracts/types";
import { apiUrl } from "@/lib/api/wire/base";
import { masteryColor } from "@/lib/grade";
import { useRouteIntent } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { FieldError } from "@mobile/components/StateKit";
import { MobileCard, MobileButton, MobileField, MobileState } from "@mobile/components/mobile-foundation";
import { StatusBadge, ResultState } from "@mobile/components/mobile-staff-caregiver";
import { Icon } from "@mobile/icons";
import { RecoveryCard } from "@mobile/components/RecoveryCard";
import { useUnsavedChanges } from "@mobile/components/NavChromeBits";
import { useTranslations, type TFn } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";

/**
 * Teacher quiz WORKSPACE — full write parity with web /teacher/quizzes (list +
 * create) and /teacher/quizzes/[id] (builder + results):
 *
 *   • list (api.listQuizzes) with status pills and question/submission counts;
 *   • create (api.createQuiz) → opens the new quiz's detail view on success;
 *   • detail (api.getQuiz): edit title/subject (api.updateQuiz), add/delete
 *     questions (api.addQuizQuestion / api.deleteQuizQuestion), publish /
 *     unpublish / archive via status PATCH (the server PATCH handler accepts
 *     draft|published|archived), delete with a two-tap confirm (api.deleteQuiz),
 *     share the canonical /quiz/[id] take link (published only), and the
 *     auto-graded results table (api.getQuizResults).
 *
 * Deep links: /teacher/quizzes/[id] and the global /quiz/[id] teacher mapping
 * land here as a RouteIntent — intent.params.id opens EXACTLY that quiz, and an
 * unresolvable id renders the honest not-found recovery, never the list.
 *
 * Every "Saved/Published/…" confirmation is SERVER-CONFIRMED: banners render
 * only inside res.status === "success" branches; failures show the service's
 * error message with the state preserved.
 *
 * Deliberately absent (no server routes exist — services/family-svc/src/routes/
 * teacher-quizzes.ts has no question PATCH/reorder and no duplicate endpoint):
 * question edit/reorder and quiz duplication. Nothing here fakes them.
 */

const NS = "mobile.pages.teacherQuizzes";

const STATUS_TONE: Record<string, "ok" | "warn" | "info"> = { published: "ok", draft: "warn", archived: "info" };

function statusLabel(status: string, t: TFn): string {
  switch (status) {
    case "published": return t("statusPublished");
    case "archived": return t("statusArchived");
    default: return t("statusDraft");
  }
}

function typeLabel(type: QuizQuestionType, t: TFn): string {
  switch (type) {
    case "true_false": return t("typeTrueFalse");
    case "short_answer": return t("typeShortAnswer");
    default: return t("typeMultipleChoice");
  }
}

interface Banner { text: string; warn?: boolean }

function BannerView({ banner }: { banner: Banner }) {
  return (
    <View style={[s.banner, banner.warn && s.bannerWarn]} accessibilityLiveRegion="polite">
      <Text style={[s.bannerText, banner.warn ? s.bannerWarnText : null]}>{banner.text}</Text>
    </View>
  );
}

type QuizDetailShape = { quiz: TeacherQuiz; questions: QuizQuestion[] };

export function TeacherQuizzes({ tablet }: { tablet?: boolean }) {
  const t = useTranslations(NS);

  // Deep-link contract (ADR 0021 / destinationContracts "TeacherQuizzes"):
  // /teacher/quizzes/[id] and global /quiz/[id] deliver a RouteIntent whose
  // params.id names the EXACT quiz to open. A NEW intent (different
  // receivedAt/canonicalPath) re-applies, so a second link to another quiz
  // switches the open detail rather than being swallowed by stale state.
  const intent = useRouteIntent("quizzes");
  const intentQuizId = intent?.params.id ?? null;
  const [openId, setOpenId] = React.useState<string | null>(intentQuizId);
  const intentKey = intent ? `${intent.canonicalPath}|${intent.receivedAt}` : "";
  const lastApplied = React.useRef(intentKey);
  React.useEffect(() => {
    if (intentKey && intentKey !== lastApplied.current) {
      lastApplied.current = intentKey;
      if (intentQuizId) setOpenId(intentQuizId);
    }
  }, [intentKey, intentQuizId]);

  // Bumped after any server-confirmed write so the list re-reads real counts
  // and statuses — the list never shows locally-invented state.
  const [listGen, setListGen] = React.useState(0);
  const bumpList = React.useCallback(() => setListGen((n) => n + 1), []);
  const [listBanner, setListBanner] = React.useState<Banner | null>(null);

  const list = (
    <QuizListPane
      selectedId={tablet ? openId : null}
      listGen={listGen}
      banner={listBanner}
      onOpen={(qid) => { setListBanner(null); setOpenId(qid); }}
      onCreated={(qid) => { setListBanner(null); bumpList(); setOpenId(qid); }}
    />
  );

  const detail = openId ? (
    <QuizDetail
      key={openId}
      id={openId}
      tablet={tablet}
      onBack={() => setOpenId(null)}
      onListChanged={bumpList}
      onDeleted={() => { setOpenId(null); bumpList(); setListBanner({ text: t("deleted") }); }}
    />
  ) : null;

  if (tablet) {
    // Tablet: list rail + detail side-by-side (web two-pane parity).
    return (
      <View style={s.tabletRow}>
        <View style={s.rail}>{list}</View>
        <View style={{ flex: 1, minWidth: 0 }}>
          {detail ?? (
            <MobileCard>
              <Text style={s.selectHint}>{t("selectHint")}</Text>
            </MobileCard>
          )}
        </View>
      </View>
    );
  }
  // Phone: stacked — the detail replaces the list with an explicit way back.
  return detail ?? list;
}

/* ------------------------------- list pane ------------------------------- */

function QuizListPane({
  selectedId,
  listGen,
  banner,
  onOpen,
  onCreated,
}: {
  selectedId: string | null;
  listGen: number;
  banner: Banner | null;
  onOpen: (id: string) => void;
  onCreated: (id: string) => void;
}) {
  const t = useTranslations(NS);
  const quizzes = useData<TeacherQuiz[]>(() => api.listQuizzes(), [listGen], []);
  const [composerOpen, setComposerOpen] = React.useState(false);

  return (
    <View>
      <Text style={s.title} accessibilityRole="header">{t("title")}</Text>
      <Text style={s.sub}>{t("intro")}</Text>

      {banner ? <BannerView banner={banner} /> : null}

      {composerOpen ? (
        <CreateQuizCard
          onCreated={(id) => { setComposerOpen(false); onCreated(id); }}
          onCancel={() => setComposerOpen(false)}
        />
      ) : (
        <View style={{ marginBottom: 14 }}>
          <MobileButton label={t("newQuiz")} onPress={() => setComposerOpen(true)} />
        </View>
      )}

      <ResultState<TeacherQuiz[]> r={quizzes} isEmpty={() => false}>
        {(rows) =>
          rows.length === 0 ? (
            <MobileState kind="empty" title={t("emptyTitle")} reason={t("emptyBody")} />
          ) : (
            <View style={{ gap: 10 }}>
              {rows.map((q) => {
                const selected = selectedId === q.id;
                const hasCounts = typeof q.questionCount === "number" && Number.isFinite(q.questionCount)
                  && typeof q.submissionCount === "number" && Number.isFinite(q.submissionCount);
                const metaParts = [
                  q.subject || null,
                  hasCounts ? t("questionsSubmissions", { questions: q.questionCount!, submissions: q.submissionCount! }) : null,
                ].filter(Boolean);
                return (
                  <Pressable
                    key={q.id}
                    onPress={() => onOpen(q.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${q.title} — ${statusLabel(q.status, t)}`}
                  >
                    <MobileCard style={selected ? [s.rowCard, s.rowCardSelected] : s.rowCard}>
                      <View style={s.row}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={s.name} numberOfLines={1}>{q.title}</Text>
                          {metaParts.length > 0 ? (
                            <Text style={s.meta} numberOfLines={1}>{metaParts.join(" · ")}</Text>
                          ) : null}
                        </View>
                        <StatusBadge label={statusLabel(q.status, t)} tone={STATUS_TONE[q.status] ?? "info"} />
                        <Icon name="chevron" size={16} color={C.slateMutedLight} />
                      </View>
                    </MobileCard>
                  </Pressable>
                );
              })}
            </View>
          )
        }
      </ResultState>
    </View>
  );
}

/** New-quiz composer (web "New quiz" modal parity): title + optional subject →
 *  api.createQuiz; only a server 201 opens the new quiz's detail view. */
function CreateQuizCard({ onCreated, onCancel }: { onCreated: (id: string) => void; onCancel: () => void }) {
  const t = useTranslations(NS);
  const errorText = useErrorText();
  const [title, setTitle] = React.useState("");
  const [subject, setSubject] = React.useState("");
  const [touched, setTouched] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const dirty = !busy && (title.trim().length > 0 || subject.trim().length > 0);
  useUnsavedChanges("teacher-quiz-create", dirty, t("unsavedCreate"));

  const create = async () => {
    setTouched(true);
    if (!title.trim() || busy) return;
    setBusy(true);
    setErr(null);
    const res = await api.createQuiz({ title: title.trim(), subject: subject.trim() || undefined });
    setBusy(false);
    if (res.status === "success" && res.data) {
      onCreated(res.data.id);
    } else {
      setErr(errorText(res.error, t("createError")));
    }
  };

  return (
    <MobileCard style={{ marginBottom: 14 }}>
      <Text style={s.cardHeading}>{t("newQuiz")}</Text>
      <MobileField label={t("titleLabel")}
        value={title}
        onChangeText={setTitle}
        onBlur={() => setTouched(true)}
        editable={!busy}
        placeholder={t("titlePlaceholder")}
        placeholderTextColor={C.slateMutedLight}
        accessibilityLabel={t("titleLabel")}
        style={[s.input, touched && !title.trim() ? s.inputError : null]}
      />
      {touched && !title.trim() ? <FieldError>{t("titleRequired")}</FieldError> : null}
      <MobileField label={t("subjectLabel")}
        value={subject}
        onChangeText={setSubject}
        editable={!busy}
        placeholder={t("subjectPlaceholder")}
        placeholderTextColor={C.slateMutedLight}
        accessibilityLabel={t("subjectLabel")}
        style={s.input}
      />
      {err ? (
        <View style={[s.banner, s.bannerWarn, { marginTop: SPACE.md, marginBottom: 0 }]} accessibilityLiveRegion="polite">
          <Text style={[s.bannerText, s.bannerWarnText]}>{err}</Text>
        </View>
      ) : null}
      <View style={s.btnRow}>
        <Pressable
          onPress={create}
          disabled={busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          style={[s.primaryBtn, busy && { opacity: 0.7 }]}
        >
          {busy ? <ActivityIndicator size="small" color={C.card} /> : null}
          <Text style={s.primaryBtnText}>{busy ? t("creating") : t("create")}</Text>
        </Pressable>
        <Pressable onPress={onCancel} disabled={busy} accessibilityRole="button" accessibilityState={{ disabled: busy }} style={s.ghostBtn}>
          <Text style={s.ghostBtnText}>{t("cancel")}</Text>
        </Pressable>
      </View>
    </MobileCard>
  );
}

/* ------------------------------ detail pane ------------------------------ */

function QuizDetail({
  id,
  tablet,
  onBack,
  onListChanged,
  onDeleted,
}: {
  id: string;
  tablet?: boolean;
  onBack: () => void;
  onListChanged: () => void;
  onDeleted: () => void;
}) {
  const t = useTranslations(NS);
  const errorText = useErrorText();
  const [gen, setGen] = React.useState(0);
  const refresh = React.useCallback(() => setGen((n) => n + 1), []);
  const quiz = useData<QuizDetailShape | undefined>(() => api.getQuiz(id), [id, gen], undefined);
  const results = useData<QuizResultRow[]>(() => api.getQuizResults(id), [id, gen], []);

  const [banner, setBanner] = React.useState<Banner | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [statusBusy, setStatusBusy] = React.useState(false);
  const [armUnpublish, setArmUnpublish] = React.useState(false);
  const [armDelete, setArmDelete] = React.useState(false);
  const [armDeleteQuestionId, setArmDeleteQuestionId] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [removingId, setRemovingId] = React.useState<string | null>(null);
  // Pre-delete impact gate (design F1): the version token from the impact
  // read rides the DELETE as If-Match, so a quiz that changed since the gate
  // was checked 409/412s instead of being deleted blind.
  const [checkingImpact, setCheckingImpact] = React.useState(false);
  const [deleteVersion, setDeleteVersion] = React.useState<string | null>(null);

  const questions = quiz.data?.questions ?? [];
  const status = quiz.data?.quiz.status ?? "draft";

  const changeStatus = async (next: "draft" | "published" | "archived") => {
    if (statusBusy || deleting) return;
    // Web parity: publishing with zero questions is blocked before any call —
    // the take surface would be an empty quiz.
    if (next === "published" && questions.length === 0) {
      setBanner({ text: t("publishNeedsQuestion"), warn: true });
      return;
    }
    setArmDelete(false);
    setArmUnpublish(false);
    setStatusBusy(true);
    const res = await api.updateQuiz(id, { status: next });
    setStatusBusy(false);
    if (res.status === "success") {
      setBanner({ text: next === "published" ? t("publishSuccess") : next === "archived" ? t("archiveSuccess") : t("draftSuccess") });
      refresh();
      onListChanged();
    } else {
      setBanner({ text: errorText(res.error, t("updateError")), warn: true });
    }
  };

  // Share is only meaningful once the quiz is published — the canonical
  // /quiz/[id] take route 404s for drafts and archived quizzes server-side.
  // The link is composed AFTER that check, never before.
  const shareQuiz = async () => {
    if (quiz.data?.quiz.status !== "published") return;
    const link = apiUrl(`/quiz/${id}`);
    try {
      await Share.share({ message: link });
    } catch {
      setBanner({ text: t("shareError"), warn: true });
    }
  };

  const removeQuiz = async () => {
    if (deleting || statusBusy || checkingImpact) return;
    if (!armDelete) {
      // First tap: the server-side impact read gates the confirm (F1).
      // Published quizzes are blocked with the actionable reason — never a
      // raw delete error after the fact; the server enforces the same rule
      // (409 state_changed) for every caller.
      setCheckingImpact(true);
      const impact = await api.getQuizImpact(id);
      setCheckingImpact(false);
      if (impact.status !== "success" || !impact.data) {
        setBanner({ text: errorText(impact.error, t("deleteError")), warn: true });
        return;
      }
      if (!impact.data.canDelete) {
        setBanner({ text: t("deleteBlockedPublished"), warn: true });
        refresh();
        return;
      }
      // Two-tap confirm kept: this tap arms, only the second one deletes.
      setDeleteVersion(impact.data.version);
      setArmDelete(true);
      return;
    }
    setDeleting(true);
    const res = await api.deleteQuiz(id, deleteVersion ? { ifMatch: deleteVersion } : undefined);
    setDeleting(false);
    if (res.status === "success") {
      onDeleted();
      return;
    }
    setArmDelete(false);
    setDeleteVersion(null);
    if (res.error?.code === "VERSION_CONFLICT" || res.error?.code === "STATE_CHANGED") {
      // The quiz changed while the confirm was armed — re-read and re-run
      // the gate with fresh state instead of retrying the stale delete.
      refresh();
      setBanner({ text: t("deleteConflict"), warn: true });
      return;
    }
    setBanner({ text: errorText(res.error, t("deleteError")), warn: true });
  };

  const removeQuestion = async (questionId: string) => {
    if (removingId) return;
    setRemovingId(questionId);
    const res = await api.deleteQuizQuestion(id, questionId);
    setRemovingId(null);
    if (res.status === "success") {
      setBanner({ text: t("questionDeleted") });
      refresh();
      onListChanged();
    } else {
      setBanner({ text: errorText(res.error, t("questionDeleteError")), warn: true });
    }
  };

  // Honest not-found (never the list silently, never a substituted record):
  // the server 404s ids that don't exist or belong to another teacher.
  const notFound =
    (quiz.status === "error" && quiz.error?.code === "SVC_404") ||
    (quiz.status === "success" && !quiz.data?.quiz?.id);
  if (notFound) {
    return (
      <View>
        {!tablet ? <BackPill onPress={onBack} label={t("backToList")} /> : null}
        <RecoveryCard
          kind="not-found"
          title={t("notFoundTitle")}
          body={t("notFoundBody")}
          detailLine={`/teacher/quizzes/${id}`}
          actions={[{ label: t("backToList"), onPress: onBack }]}
        />
      </View>
    );
  }

  const sharePath = `/quiz/${id}`;

  return (
    <View>
      {!tablet ? <BackPill onPress={onBack} label={t("backToList")} /> : null}

      <ResultState<QuizDetailShape | undefined> r={quiz} isEmpty={(d) => !d}>
        {(d) => (
          <View>
            <View style={s.headRow}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.detailTitle} accessibilityRole="header">{d!.quiz.title}</Text>
                <Text style={s.meta}>
                  {d!.quiz.subject ? `${d!.quiz.subject} · ` : ""}
                  {t("questionCount", { count: d!.questions.length })}
                </Text>
              </View>
              <StatusBadge label={statusLabel(status, t)} tone={STATUS_TONE[status] ?? "info"} />
            </View>

            {banner ? <BannerView banner={banner} /> : null}

            <View style={s.actionRow}>
              {status !== "archived" ? (
                <Pressable
                  onPress={() => {
                    if (status === "published") {
                      if (!armUnpublish) {
                        setArmDelete(false);
                        setArmUnpublish(true);
                        return;
                      }
                      void changeStatus("draft");
                    } else {
                      void changeStatus("published");
                    }
                  }}
                  disabled={statusBusy || deleting}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: statusBusy || deleting }}
                  style={[s.primaryBtn, (statusBusy || deleting) && { opacity: 0.7 }]}
                >
                  {statusBusy ? <ActivityIndicator size="small" color={C.card} /> : null}
                  <Text style={s.primaryBtnText}>
                    {statusBusy
                      ? t("working")
                      : status === "published"
                        ? armUnpublish
                          ? t("unpublishConfirm")
                          : t("unpublish")
                        : t("publish")}
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => changeStatus("draft")}
                  disabled={statusBusy || deleting}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: statusBusy || deleting }}
                  style={[s.primaryBtn, (statusBusy || deleting) && { opacity: 0.7 }]}
                >
                  {statusBusy ? <ActivityIndicator size="small" color={C.card} /> : null}
                  <Text style={s.primaryBtnText}>{statusBusy ? t("working") : t("unarchive")}</Text>
                </Pressable>
              )}
              {armUnpublish && status === "published" ? (
                <Pressable
                  onPress={() => setArmUnpublish(false)}
                  accessibilityRole="button"
                  style={s.ghostBtn}
                >
                  <Text style={s.ghostBtnText}>{t("cancel")}</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => { setArmDelete(false); setArmUnpublish(false); setEditing((v) => !v); }}
                accessibilityRole="button"
                accessibilityState={{ expanded: editing }}
                style={s.ghostBtn}
              >
                <Text style={s.ghostBtnText}>{editing ? t("cancel") : t("editDetails")}</Text>
              </Pressable>
              {status !== "archived" ? (
                <Pressable
                  onPress={() => changeStatus("archived")}
                  disabled={statusBusy || deleting}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: statusBusy || deleting }}
                  style={s.ghostBtn}
                >
                  <Text style={s.ghostBtnText}>{t("archive")}</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={removeQuiz}
                disabled={deleting || checkingImpact}
                accessibilityRole="button"
                accessibilityState={{ disabled: deleting || checkingImpact }}
                style={[s.dangerBtn, armDelete && s.dangerBtnArmed]}
              >
                {deleting || checkingImpact ? <ActivityIndicator size="small" color={C.dangerInkDeep} /> : null}
                <Text style={s.dangerBtnText}>
                  {deleting
                    ? t("deleting")
                    : checkingImpact
                      ? t("checkingImpact")
                      : armDelete
                        ? t("deleteConfirm")
                        : t("delete")}
                </Text>
              </Pressable>
            </View>
            {armUnpublish && status === "published" ? (
              <Text style={[s.meta, { marginBottom: SPACE.sm }]}>{t("unpublishWarning")}</Text>
            ) : null}

            {editing ? (
              <DetailsEditor
                id={id}
                quiz={d!.quiz}
                setBanner={setBanner}
                onSaved={() => { setEditing(false); refresh(); onListChanged(); }}
              />
            ) : null}

            {status === "published" ? (
              <View style={s.shareCard}>
                <Text style={s.shareTitle}>{t("shareTitle")}</Text>
                <Text style={s.shareBody}>{t("shareBody")}</Text>
                <View style={s.shareRow}>
                  <Text style={s.shareLink} numberOfLines={1}>{sharePath}</Text>
                  <Pressable onPress={shareQuiz} accessibilityRole="button" accessibilityLabel={t("shareLink")} style={s.shareBtn}>
                    <Icon name="send" size={14} color={C.primary} />
                    <Text style={s.shareBtnText}>{t("shareLink")}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            <Text style={s.sectionTitle}>{t("questionsTitle")}</Text>
            {d!.questions.length === 0 ? (
              <View style={s.noQuestions}>
                <Text style={s.noQuestionsText}>{t("noQuestions")}</Text>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {d!.questions.map((q, i) => (
                  <MobileCard key={q.id} style={s.qCard}>
                    <View style={s.qRow}>
                      <View style={s.qNum}>
                        <Text style={s.qNumText}>{i + 1}</Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.qPrompt}>{q.prompt}</Text>
                        <Text style={s.meta}>
                          {typeLabel(q.type, t)} · {t("pointsCount", { count: q.points })}
                        </Text>
                        {q.type === "multiple_choice" && (q.options?.length ?? 0) > 0 ? (
                          <View style={{ marginTop: SPACE.sm, gap: SPACE.xs }}>
                            {q.options!.map((opt) => {
                              const correct = opt === q.correctAnswer;
                              return (
                                <View key={opt} style={s.optLine}>
                                  {correct ? (
                                    <Icon name="check" size={14} color={C.successAccent} />
                                  ) : (
                                    <View style={{ width: 14 }} />
                                  )}
                                  <Text style={[s.optText, correct ? s.optTextCorrect : null]} numberOfLines={2}>{opt}</Text>
                                </View>
                              );
                            })}
                          </View>
                        ) : null}
                        {q.type !== "multiple_choice" ? (
                          <Text style={s.answerLine}>{t("answerLine", { answer: q.correctAnswer ?? "" })}</Text>
                        ) : null}
                      </View>
                      {armDeleteQuestionId === q.id ? (
                        <View style={{ flexDirection: "row", gap: SPACE.xs, alignItems: "center" }}>
                          <Pressable
                            onPress={() => {
                              setArmDeleteQuestionId(null);
                              void removeQuestion(q.id);
                            }}
                            disabled={removingId === q.id}
                            accessibilityRole="button"
                            accessibilityLabel={t("deleteQuestionConfirm")}
                            accessibilityState={{ disabled: removingId === q.id }}
                            style={[s.dangerBtn, s.dangerBtnArmed]}
                          >
                            <Text style={s.dangerBtnText}>{t("deleteQuestionConfirm")}</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => setArmDeleteQuestionId(null)}
                            accessibilityRole="button"
                            style={s.ghostBtn}
                          >
                            <Text style={s.ghostBtnText}>{t("cancel")}</Text>
                          </Pressable>
                        </View>
                      ) : (
                        <Pressable
                          onPress={() => setArmDeleteQuestionId(q.id)}
                          disabled={removingId === q.id}
                          accessibilityRole="button"
                          accessibilityLabel={t("deleteQuestion")}
                          accessibilityState={{ disabled: removingId === q.id }}
                          style={s.qDelete}
                        >
                          {removingId === q.id ? (
                            <ActivityIndicator size="small" color={C.dangerInk} />
                          ) : (
                            <Text style={s.qDeleteText}>✕</Text>
                          )}
                        </Pressable>
                      )}
                    </View>
                  </MobileCard>
                ))}
              </View>
            )}

            <AddQuestion
              quizId={id}
              setBanner={setBanner}
              onAdded={() => { refresh(); onListChanged(); }}
            />

            <MobileCard style={{ marginTop: 14 }}>
              <Text style={s.cardHeading}>{t("resultsTitle")}</Text>
              <ResultState<QuizResultRow[]> r={results} isEmpty={() => false}>
                {(rows) =>
                  rows.length === 0 ? (
                    <Text style={s.noResults}>{t("noResults")}</Text>
                  ) : (
                    <View>
                      {rows.map((r) => (
                        <View key={r.id} style={s.resRow}>
                          <Text style={s.resName} numberOfLines={1}>{r.name}</Text>
                          <Text style={s.meta}>{r.score}/{r.maxScore}</Text>
                          <Text style={[s.resPct, { color: masteryColor(r.pctCorrect) }]}>{r.pctCorrect}%</Text>
                        </View>
                      ))}
                    </View>
                  )
                }
              </ResultState>
            </MobileCard>
          </View>
        )}
      </ResultState>
    </View>
  );
}

function BackPill({ onPress, label }: { onPress: () => void; label: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={s.backPill}>
      <Icon name="chevronLeft" size={16} color={C.primary} />
      <Text style={s.backText}>{label}</Text>
    </Pressable>
  );
}

/** Inline title/subject editor — api.updateQuiz(id, { title, subject }); the
 *  form stays open with the draft intact on failure. */
function DetailsEditor({
  id,
  quiz,
  setBanner,
  onSaved,
}: {
  id: string;
  quiz: TeacherQuiz;
  setBanner: (b: Banner) => void;
  onSaved: () => void;
}) {
  const t = useTranslations(NS);
  const errorText = useErrorText();
  const [title, setTitle] = React.useState(quiz.title);
  const [subject, setSubject] = React.useState(quiz.subject ?? "");
  const [touched, setTouched] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const dirty = !busy && (title.trim() !== quiz.title || subject.trim() !== (quiz.subject ?? ""));
  useUnsavedChanges("teacher-quiz-details", dirty, t("unsavedDetails"));

  const save = async () => {
    setTouched(true);
    if (!title.trim() || busy) return;
    setBusy(true);
    const res = await api.updateQuiz(id, { title: title.trim(), subject: subject.trim() });
    setBusy(false);
    if (res.status === "success") {
      setBanner({ text: t("saved") });
      onSaved();
    } else {
      setBanner({ text: errorText(res.error, t("updateError")), warn: true });
    }
  };

  return (
    <MobileCard style={{ marginBottom: 14 }}>
      <Text style={s.cardHeading}>{t("editDetails")}</Text>
      <MobileField label={t("titleLabel")}
        value={title}
        onChangeText={setTitle}
        onBlur={() => setTouched(true)}
        editable={!busy}
        placeholder={t("titlePlaceholder")}
        placeholderTextColor={C.slateMutedLight}
        accessibilityLabel={t("titleLabel")}
        style={[s.input, touched && !title.trim() ? s.inputError : null]}
      />
      {touched && !title.trim() ? <FieldError>{t("titleRequired")}</FieldError> : null}
      <MobileField label={t("subjectLabel")}
        value={subject}
        onChangeText={setSubject}
        editable={!busy}
        placeholder={t("subjectPlaceholder")}
        placeholderTextColor={C.slateMutedLight}
        accessibilityLabel={t("subjectLabel")}
        style={s.input}
      />
      <View style={s.btnRow}>
        <Pressable
          onPress={save}
          disabled={busy}
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          style={[s.primaryBtn, busy && { opacity: 0.7 }]}
        >
          {busy ? <ActivityIndicator size="small" color={C.card} /> : null}
          <Text style={s.primaryBtnText}>{busy ? t("saving") : t("save")}</Text>
        </Pressable>
      </View>
    </MobileCard>
  );
}

/** Add-question composer — mirrors the web AddQuestion validation exactly:
 *  required prompt; multiple choice needs ≥2 non-empty options AND a chosen
 *  correct option; short answer needs an expected answer. The question only
 *  appears in the list after api.addQuizQuestion returns success. */
function AddQuestion({
  quizId,
  setBanner,
  onAdded,
}: {
  quizId: string;
  setBanner: (b: Banner) => void;
  onAdded: () => void;
}) {
  const t = useTranslations(NS);
  const errorText = useErrorText();
  const [type, setType] = React.useState<QuizQuestionType>("multiple_choice");
  const [prompt, setPrompt] = React.useState("");
  const [options, setOptions] = React.useState<string[]>(["", ""]);
  const [correctIdx, setCorrectIdx] = React.useState(0);
  const [tfAnswer, setTfAnswer] = React.useState("true");
  const [saAnswer, setSaAnswer] = React.useState("");
  const [points, setPoints] = React.useState("1");
  const [saving, setSaving] = React.useState(false);
  const [fieldErr, setFieldErr] = React.useState<string | null>(null);

  const dirty =
    !saving &&
    (prompt.trim().length > 0 || saAnswer.trim().length > 0 || options.some((o) => o.trim().length > 0));
  useUnsavedChanges("teacher-quiz-question", dirty, t("unsavedQuestion"));

  const reset = () => {
    setPrompt(""); setOptions(["", ""]); setCorrectIdx(0); setTfAnswer("true"); setSaAnswer(""); setPoints("1"); setFieldErr(null);
  };

  const add = async () => {
    if (saving) return;
    if (!prompt.trim()) { setFieldErr(t("promptRequired")); return; }
    let correctAnswer = "";
    let opts: string[] | undefined;
    if (type === "multiple_choice") {
      opts = options.map((o) => o.trim()).filter(Boolean);
      if (opts.length < 2) { setFieldErr(t("optionsMin")); return; }
      correctAnswer = options[correctIdx]?.trim() ?? "";
      if (!correctAnswer) { setFieldErr(t("correctRequired")); return; }
    } else if (type === "true_false") {
      correctAnswer = tfAnswer;
    } else {
      correctAnswer = saAnswer.trim();
      if (!correctAnswer) { setFieldErr(t("saRequired")); return; }
    }
    setFieldErr(null);
    setSaving(true);
    const res = await api.addQuizQuestion(quizId, {
      type,
      prompt: prompt.trim(),
      options: opts,
      correctAnswer,
      points: Number(points) || 1,
    });
    setSaving(false);
    if (res.status === "success") {
      reset();
      setBanner({ text: t("questionAdded") });
      onAdded();
    } else {
      setBanner({ text: errorText(res.error, t("addQuestionError")), warn: true });
    }
  };

  const TYPES: { id: QuizQuestionType; label: string }[] = [
    { id: "multiple_choice", label: t("typeMultipleChoice") },
    { id: "true_false", label: t("typeTrueFalse") },
    { id: "short_answer", label: t("typeShortAnswer") },
  ];

  return (
    <MobileCard style={{ marginTop: 14 }}>
      <Text style={s.cardHeading}>{t("addQuestionTitle")}</Text>

      <Text style={s.label}>{t("typeLabel")}</Text>
      <View style={s.typeRow}>
        {TYPES.map((ty) => {
          const on = type === ty.id;
          return (
            <Pressable
              key={ty.id}
              onPress={() => { setType(ty.id); setFieldErr(null); }}
              disabled={saving}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: saving }}
              accessibilityLabel={ty.label}
              style={[s.typeChip, on ? s.typeChipOn : null]}
            >
              <Text style={[s.typeChipText, on ? s.typeChipTextOn : null]}>{ty.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <MobileField label={t("promptLabel")}
        value={prompt}
        onChangeText={setPrompt}
        editable={!saving}
        placeholder={t("promptPlaceholder")}
        placeholderTextColor={C.slateMutedLight}
        accessibilityLabel={t("promptLabel")}
        style={s.input}
      />

      {type === "multiple_choice" ? (
        <View style={{ marginTop: SPACE.md }}>
          <Text style={s.label}>{t("optionsLabel")}</Text>
          <View style={{ gap: SPACE.sm }}>
            {options.map((opt, i) => (
              <View key={i} style={s.optionRow}>
                <Pressable
                  onPress={() => setCorrectIdx(i)}
                  disabled={saving}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: correctIdx === i, disabled: saving }}
                  accessibilityLabel={t("markCorrect")}
                  style={s.correctTap}
                >
                  <View style={[s.correctDot, correctIdx === i ? s.correctDotOn : null]}>
                    {correctIdx === i ? <Icon name="check" size={13} color={C.card} /> : null}
                  </View>
                </Pressable>
                <MobileField label={t("optionPlaceholder", { number: i + 1 })}
                  value={opt}
                  onChangeText={(v) => setOptions((o) => o.map((x, j) => (j === i ? v : x)))}
                  editable={!saving}
                  placeholder={t("optionPlaceholder", { number: i + 1 })}
                  placeholderTextColor={C.slateMutedLight}
                  accessibilityLabel={t("optionPlaceholder", { number: i + 1 })}
                  style={[s.input, { flex: 1, marginTop: 0 }]}
                />
                {options.length > 2 ? (
                  <Pressable
                    onPress={() => {
                      setOptions((o) => o.filter((_, j) => j !== i));
                      if (correctIdx >= i) setCorrectIdx(Math.max(0, correctIdx - 1));
                    }}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel={t("removeOption")}
                    accessibilityState={{ disabled: saving }}
                    style={s.qDelete}
                  >
                    <Text style={s.qDeleteText}>✕</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
          <Pressable
            onPress={() => setOptions((o) => [...o, ""])}
            disabled={saving}
            accessibilityRole="button"
            accessibilityState={{ disabled: saving }}
            style={s.addOptionBtn}
          >
            <Text style={s.addOptionText}>+ {t("addOption")}</Text>
          </Pressable>
        </View>
      ) : null}

      {type === "true_false" ? (
        <View style={{ marginTop: SPACE.md }}>
          <Text style={s.label}>{t("tfLabel")}</Text>
          <View style={s.typeRow}>
            {(["true", "false"] as const).map((v) => {
              const on = tfAnswer === v;
              const label = v === "true" ? t("tfTrue") : t("tfFalse");
              return (
                <Pressable
                  key={v}
                  onPress={() => setTfAnswer(v)}
                  disabled={saving}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on, disabled: saving }}
                  accessibilityLabel={label}
                  style={[s.typeChip, { flex: 1 }, on ? s.typeChipOn : null]}
                >
                  <Text style={[s.typeChipText, on ? s.typeChipTextOn : null]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {type === "short_answer" ? (
        <View style={{ marginTop: SPACE.md }}>
          <MobileField label={t("saLabel")}
            value={saAnswer}
            onChangeText={setSaAnswer}
            editable={!saving}
            placeholder={t("saPlaceholder")}
            placeholderTextColor={C.slateMutedLight}
            accessibilityLabel={t("saLabel")}
            style={s.input}
          />
          <Text style={s.hint}>{t("saHint")}</Text>
        </View>
      ) : null}

      <View style={s.pointsRow}>
        <View style={{ width: 96 }}>
          <MobileField label={t("pointsLabel")}
            value={points}
            onChangeText={setPoints}
            editable={!saving}
            keyboardType="number-pad"
            accessibilityLabel={t("pointsLabel")}
            style={s.input}
          />
        </View>
        <Pressable
          onPress={add}
          disabled={saving}
          accessibilityRole="button"
          accessibilityState={{ disabled: saving }}
          style={[s.primaryBtn, { flex: 1 }, saving && { opacity: 0.7 }]}
        >
          {saving ? <ActivityIndicator size="small" color={C.card} /> : null}
          <Text style={s.primaryBtnText}>{saving ? t("adding") : t("addQuestion")}</Text>
        </Pressable>
      </View>
      {fieldErr ? <FieldError>{fieldErr}</FieldError> : null}
    </MobileCard>
  );
}

/* --------------------------------- styles -------------------------------- */

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 14, color: C.muted, marginBottom: 14, lineHeight: 19, fontFamily: FONT.adultRegular },
  tabletRow: { flexDirection: "row", gap: 18, alignItems: "flex-start" },
  rail: { width: 320, flexShrink: 0 },
  selectHint: { fontSize: 14, color: C.muted, fontFamily: FONT.adult, textAlign: "center", paddingVertical: SPACE.xl },

  row: { flexDirection: "row", alignItems: "center", gap: 11 },
  rowCard: { padding: 14 },
  rowCardSelected: { borderColor: C.primary, backgroundColor: C.primaryWash },
  name: { fontFamily: FONT.adultExtraBold, fontWeight: "800", fontSize: 16, color: C.ink },
  meta: { fontSize: 12, color: C.muted, marginTop: 2, fontFamily: FONT.adultRegular },

  banner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorderSoft, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: 10, marginBottom: SPACE.md },
  bannerText: { color: C.successInkDeep, fontFamily: FONT.adultBold, fontWeight: "700", fontSize: 14 },
  bannerWarn: { backgroundColor: C.dangerWashWarm, borderColor: C.dangerBorderWarm },
  bannerWarnText: { color: C.dangerInkDeep },

  cardHeading: { fontFamily: FONT.adultExtraBold, fontWeight: "800", fontSize: 16, color: C.ink, marginBottom: 10 },
  label: { fontFamily: FONT.adultBold, fontWeight: "700", fontSize: 14, color: C.ink, marginBottom: 6 },
  input: { borderWidth: 1.5, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 13, minHeight: 48, fontSize: 16, color: C.ink, fontFamily: FONT.adultRegular },
  inputError: { borderColor: C.dangerAccent },
  hint: { fontSize: 12, color: C.slateMutedLight, marginTop: 5, fontFamily: FONT.adultRegular },
  btnRow: { flexDirection: "row", gap: 10, marginTop: 14 },

  primaryBtn: { flexDirection: "row", gap: SPACE.sm, backgroundColor: C.primary, borderRadius: RADIUS.md, minHeight: TARGET.min, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  primaryBtnText: { color: C.card, fontFamily: FONT.adultExtraBold, fontWeight: "800", fontSize: 14 },
  ghostBtn: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.md, minHeight: TARGET.min, alignItems: "center", justifyContent: "center", paddingHorizontal: SPACE.lg },
  ghostBtnText: { color: C.slateInk2, fontFamily: FONT.adultExtraBold, fontWeight: "800", fontSize: 14 },
  dangerBtn: { flexDirection: "row", gap: 7, borderWidth: 1, borderColor: C.dangerBorderWarm, backgroundColor: C.card, borderRadius: RADIUS.md, minHeight: TARGET.min, alignItems: "center", justifyContent: "center", paddingHorizontal: SPACE.lg },
  dangerBtnArmed: { backgroundColor: C.dangerWashWarm },
  dangerBtnText: { color: C.dangerInkDeep, fontFamily: FONT.adultExtraBold, fontWeight: "800", fontSize: 14 },

  backPill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 13, minHeight: TARGET.min, justifyContent: "center", marginBottom: SPACE.md },
  backText: { color: C.primary, fontFamily: FONT.adultExtraBold, fontWeight: "800", fontSize: 14 },

  headRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: SPACE.md },
  detailTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm, marginBottom: 14 },

  shareCard: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorderSoft, borderRadius: RADIUS.md, padding: 14, marginBottom: 14 },
  shareTitle: { color: C.successInkDeep, fontFamily: FONT.adultExtraBold, fontWeight: "800", fontSize: 14 },
  shareBody: { color: C.muted, fontSize: 12, marginTop: SPACE.xs, lineHeight: 18, fontFamily: FONT.adultRegular },
  shareRow: { flexDirection: "row", alignItems: "center", gap: SPACE.sm, marginTop: 10 },
  shareLink: { flex: 1, minWidth: 0, borderWidth: 1, borderColor: C.borderSoft, backgroundColor: C.card, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 9, fontSize: 12, color: C.ink, fontFamily: FONT.adultBold, fontWeight: "700" },
  shareBtn: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: C.borderSoft, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 13, minHeight: TARGET.min, justifyContent: "center" },
  shareBtnText: { color: C.primary, fontFamily: FONT.adultExtraBold, fontWeight: "800", fontSize: 12 },

  sectionTitle: { fontFamily: FONT.adultExtraBold, fontWeight: "800", fontSize: 16, color: C.ink, marginBottom: 10 },
  noQuestions: { borderWidth: 1, borderStyle: "dashed", borderColor: C.border, borderRadius: RADIUS.md, paddingVertical: 22, paddingHorizontal: SPACE.lg, alignItems: "center" },
  noQuestionsText: { fontSize: 14, color: C.muted, textAlign: "center", fontFamily: FONT.adultRegular },

  qCard: { padding: 14 },
  qRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  qNum: { width: 26, height: 26, borderRadius: RADIUS.md, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center", marginTop: 1 },
  qNumText: { color: C.primary, fontFamily: FONT.adultExtraBold, fontWeight: "800", fontSize: 12 },
  qPrompt: { fontFamily: FONT.adultExtraBold, fontWeight: "800", fontSize: 14, color: C.ink, lineHeight: 20 },
  optLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  optText: { flex: 1, fontSize: 14, color: C.slateInk2, fontFamily: FONT.adult },
  optTextCorrect: { color: C.successInkGreen, fontFamily: FONT.adultExtraBold, fontWeight: "800" },
  answerLine: { marginTop: 6, fontSize: 12, color: C.successInkGreen, fontFamily: FONT.adultBold, fontWeight: "700" },
  qDelete: { minWidth: TARGET.min, minHeight: TARGET.min, alignItems: "center", justifyContent: "center", marginTop: -8, marginRight: -8 },
  qDeleteText: { color: C.dangerInk, fontSize: 16, fontWeight: "800" },

  typeRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm },
  typeChip: { borderWidth: 1.5, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 13, minHeight: TARGET.min, alignItems: "center", justifyContent: "center" },
  typeChipOn: { borderColor: C.primary, backgroundColor: C.primaryWash },
  typeChipText: { color: C.slateInk2, fontFamily: FONT.adultBold, fontWeight: "700", fontSize: 14 },
  typeChipTextOn: { color: C.primary, fontFamily: FONT.adultExtraBold, fontWeight: "800" },

  optionRow: { flexDirection: "row", alignItems: "center", gap: SPACE.sm },
  correctTap: { minWidth: TARGET.min, minHeight: TARGET.min, alignItems: "center", justifyContent: "center", marginLeft: -8 },
  correctDot: { width: 26, height: 26, borderRadius: RADIUS.md, borderWidth: 2, borderColor: C.border, alignItems: "center", justifyContent: "center", backgroundColor: C.card },
  correctDotOn: { borderColor: C.successAccent, backgroundColor: C.successAccent },
  addOptionBtn: { alignSelf: "flex-start", minHeight: TARGET.min, justifyContent: "center", paddingHorizontal: SPACE.xs, marginTop: SPACE.xs },
  addOptionText: { color: C.primary, fontFamily: FONT.adultExtraBold, fontWeight: "800", fontSize: 14 },
  pointsRow: { flexDirection: "row", alignItems: "flex-end", gap: 10, marginTop: 14 },

  noResults: { fontSize: 14, color: C.muted, fontFamily: FONT.adultRegular },
  resRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.border },
  resName: { flex: 1, fontFamily: FONT.adultExtraBold, fontWeight: "800", fontSize: 14, color: C.ink },
  resPct: { fontWeight: "800", fontSize: 14, width: 52, textAlign: "right", fontFamily: FONT.adultExtraBold },
});
