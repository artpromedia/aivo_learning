import * as React from "react";
import { ResultState } from "@mobile/components/mobile-staff-caregiver";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS, TARGET, useResponsive, SPACE } from "@mobile/theme";
import { api } from "@mobile/shared";
import type {
  CurriculumRequest,
  CurriculumTeacherDocument,
  CurriculumVersionSummary,
  CurriculumVersionUnit,
} from "@mobile/shared";
import { useRouteCommand, useRouteIntent } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { ConflictPanel, FieldError } from "@mobile/components/StateKit";
import { useUnsavedChanges } from "@mobile/components/NavChromeBits";
import { MobileCard, MobileButton, MobileField, MobileState } from "@mobile/components/mobile-foundation";
import { WillTeachSection } from "@mobile/components/WillTeachSection";
import { TeacherAssistantSection } from "@mobile/components/TeacherAssistantSection";
import { SUBJECT_IDS, normalizeSubjectId, subjectDisplayName } from "@/lib/subjects/canonical";

/**
 * TEACHER GEN-ED Curriculum workspace (ADR 0013) — mobile parity with web
 * /teacher/syllabus ("Curriculum replaces Syllabus"; the route id is kept).
 *
 * Three segments: the parent request inbox (accept / decline / start), the
 * working set (paste-text intake → real uploadCurriculumDocument + parse-
 * progress polling, source documents, draft versions), and published versions
 * (publish targets multi-select + the three publication invariants, archive).
 * Reviewing a draft is a FULL native editor (web ReviewEditor parity): version
 * title via updateCurriculumVersionMeta, units/objectives/standards edited on
 * a local draft and saved wholesale via saveCurriculumVersionUnits, plus
 * verify-standards, publish and archive. All copy comes from the SAME
 * teacher.curriculum.* catalog keys the web page uses.
 */

type Section = "requests" | "mine" | "published" | "willteach";
const SECTION_IDS: readonly Section[] = ["requests", "mine", "published", "willteach"];

const SUBJECT_OPTIONS = [...SUBJECT_IDS, "other"] as const;
const EDITABLE_VERSION_STATUSES: ReadonlySet<string> = new Set(["DRAFT", "PARSING", "NEEDS_REVIEW", "APPROVED"]);
const POLL_MS = 3000;
const MAX_POLLS = 20; // ~60s, same budget as the web intake modal

type Tone = "success" | "teal" | "info" | "warning" | "primary" | "error" | "neutral";
const TONE_STYLE: Record<Tone, { bg: string; ink: string; dot: string }> = {
  success: { bg: C.successWash, ink: C.successInkDeep, dot: C.successAccent },
  teal: { bg: C.tealWash, ink: C.teal, dot: C.tealDot },
  info: { bg: C.infoWash, ink: C.infoInk, dot: C.infoAccent },
  warning: { bg: C.warnWash, ink: C.warnInk, dot: C.warnAccent },
  primary: { bg: C.primaryWash, ink: C.primary, dot: C.primary },
  error: { bg: C.dangerWash, ink: C.dangerInk, dot: C.dangerAccent },
  neutral: { bg: C.slateSurface, ink: C.slateInk2, dot: C.slateMuted },
};

/** Status chip — dot + translated text, never color-only (web parity). */
function Chip({ tone, label }: { tone: Tone; label: string }) {
  const st = TONE_STYLE[tone];
  return (
    <View style={[s.chip, { backgroundColor: st.bg }]} accessibilityRole="text">
      <View style={[s.chipDot, { backgroundColor: st.dot }]} />
      <Text style={[s.chipText, { color: st.ink }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

type TFn = (key: string, vals?: Record<string, string | number>) => string;

function subjectLabel(subject: string | null | undefined, t: TFn, tsn: TFn): string {
  if (!subject || subject === "other") return t("subjects.other");
  return subjectDisplayName(subject, tsn);
}

/** Request lifecycle chip (teacher.curriculum.inbox.status.*). */
function requestStatusChip(status: string, t: TFn): { tone: Tone; label: string } {
  switch (status) {
    case "ACCEPTED": return { tone: "info", label: t("inbox.status.accepted") };
    case "IN_PROGRESS": return { tone: "primary", label: t("inbox.status.inProgress") };
    case "NEEDS_REVIEW": return { tone: "warning", label: t("inbox.status.needsReview") };
    case "PUBLISHED": return { tone: "success", label: t("inbox.status.published") };
    case "DECLINED": return { tone: "error", label: t("inbox.status.declined") };
    case "EXPIRED": return { tone: "neutral", label: t("inbox.status.expired") };
    default: return { tone: "primary", label: t("inbox.status.new") };
  }
}

/** Version lifecycle chip (mirrors web versionStatusChip). */
function versionStatusChip(status: string, t: TFn): { tone: Tone; label: string } {
  switch (status) {
    case "PUBLISHED": return { tone: "success", label: t("versions.active") };
    case "ARCHIVED": return { tone: "neutral", label: t("versions.archived") };
    case "SUPERSEDED": return { tone: "warning", label: t("versions.superseded") };
    case "NEEDS_REVIEW": return { tone: "warning", label: t("tabs.needsReview") };
    case "PARSING": return { tone: "info", label: t("documents.parsing") };
    case "APPROVED": return { tone: "info", label: t("versions.approved") };
    case "DRAFT": return { tone: "neutral", label: t("versions.draft") };
    default: return { tone: "neutral", label: status };
  }
}

/** Document parse chip (mirrors web documentStatusChip). */
function documentStatusChip(doc: CurriculumTeacherDocument, t: TFn): { tone: Tone; label: string } {
  if (doc.malwareScanStatus === "infected") return { tone: "error", label: t("documents.infected") };
  switch (doc.parseStatus) {
    case "parsed": return { tone: "success", label: t("documents.parsed") };
    case "parsing": return { tone: "info", label: t("documents.parsing") };
    case "failed": return { tone: "error", label: t("documents.parseFailed") };
    default: return { tone: "neutral", label: t("documents.queued") };
  }
}

function fmtDate(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString();
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function slugify(v: string): string {
  return (
    v.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "curriculum"
  );
}

export function TeacherSyllabus() {
  const t = useTranslations("teacher.curriculum");
  const tsn = useTranslations("subjectNames");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const tm = useTranslations("mobile.pages.teacherSyllabus");
  const tw = useTranslations("teacher.willTeach");

  // Deterministic subview entry (ADR 0021): web /teacher/will-teach maps to
  // subview "willteach" — the ADDRESS seeds the initial segment, the
  // consumed-once COMMAND re-applies it on a fresh delivery; after that the
  // teacher tabs freely.
  const intent = useRouteIntent("syllabus");
  const requestedSectionOf = (i: typeof intent): Section | null =>
    i?.subview && (SECTION_IDS as readonly string[]).includes(i.subview)
      ? (i.subview as Section)
      : // Web /teacher/syllabus/assistant lands on the default section — the
        // inline assistant entry renders above the tabs on every section.
        i?.subview === "assistant"
        ? "requests"
        : null;
  const [section, setSection] = React.useState<Section>(requestedSectionOf(intent) ?? "requests");
  const command = useRouteCommand("syllabus");
  React.useEffect(() => {
    const requested = requestedSectionOf(command);
    if (requested) setSection(requested);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- requestedSectionOf is render-stable
  }, [command]);
  const [reviewId, setReviewId] = React.useState<string | null>(null);
  const [banner, setBanner] = React.useState<{ text: string; warn?: boolean } | null>(null);

  const requests = useData<CurriculumRequest[]>(() => api.listTeacherCurriculumRequests(), [], []);
  const docs = useData<CurriculumTeacherDocument[]>(() => api.listCurriculumDocuments(), [], []);
  const versions = useData<CurriculumVersionSummary[]>(() => api.listCurriculumVersions(), [], []);

  // ---- request inbox actions -------------------------------------------------
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [decliningId, setDecliningId] = React.useState<string | null>(null);
  const [declineReason, setDeclineReason] = React.useState("");
  // "Start the plan" pre-links the intake to that request (subject/grade/year).
  const [linkedRequest, setLinkedRequest] = React.useState<CurriculumRequest | null>(null);

  const act = async (request: CurriculumRequest, action: "accept" | "decline" | "start", reason?: string) => {
    if (busyId) return;
    setBusyId(request.id);
    const r = await api.actOnCurriculumRequest(request.id, action, reason);
    setBusyId(null);
    if (r.status === "success" && r.data) {
      if (action === "accept") setBanner({ text: t("inbox.acceptedToast") });
      if (action === "decline") {
        setBanner({ text: t("inbox.declinedToast") });
        setDecliningId(null);
        setDeclineReason("");
      }
      if (action === "start") {
        setLinkedRequest({ ...request, status: r.data.status });
        setSection("mine");
      }
      requests.reload();
      return;
    }
    // Honest failure: surface the service's own 403/409 message when present.
    setBanner({ text: errorText(r.error, tc("states.errorToast")), warn: true });
    requests.reload();
  };

  // ---- intake (paste text — no document-picker dependency on the phone) ------
  const [subject, setSubject] = React.useState<string>("other");
  const [title, setTitle] = React.useState("");
  const [termCount, setTermCount] = React.useState(1);
  const [text, setText] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);
  const [uploadBusy, setUploadBusy] = React.useState(false);
  // Parse-progress phase (polls the REAL documents list, like the web modal).
  const [pollDocId, setPollDocId] = React.useState<string | null>(null);
  const [pollDoc, setPollDoc] = React.useState<CurriculumTeacherDocument | null>(null);
  const [pollCount, setPollCount] = React.useState(0);
  const [polling, setPolling] = React.useState(false);
  const [retrying, setRetrying] = React.useState(false);

  React.useEffect(() => {
    if (!polling || !pollDocId) return;
    if (pollCount >= MAX_POLLS) {
      setPolling(false);
      return;
    }
    const timer = setTimeout(async () => {
      const r = await api.listCurriculumDocuments();
      if (r.status === "success") {
        const row = (r.data ?? []).find((d) => d.id === pollDocId) ?? null;
        if (row) {
          setPollDoc(row);
          if (row.parseStatus === "parsed") {
            setPolling(false);
            docs.reload();
            versions.reload();
            const versionId = row.parseJob?.resultVersionId ?? null;
            if (versionId) setReviewId(versionId);
            return;
          }
          if (row.parseStatus === "failed") {
            setPolling(false);
            docs.reload();
            return;
          }
        }
      }
      setPollCount((n) => n + 1);
    }, POLL_MS);
    return () => clearTimeout(timer);
    // docs/versions are stable useData handles; the poll only depends on ids.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [polling, pollDocId, pollCount]);

  const prefillFromLinked = linkedRequest?.id ?? null;
  React.useEffect(() => {
    if (!linkedRequest) return;
    setSubject(normalizeSubjectId(linkedRequest.subject) ?? "other");
    setTitle(linkedRequest.courseName ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillFromLinked]);

  const upload = async () => {
    const body = text.trim();
    if (uploadBusy) return;
    if (!body) {
      setFormError(tc("validation.required"));
      return;
    }
    setFormError(null);
    setUploadBusy(true);
    const r = await api.uploadCurriculumDocument({
      filename: `${slugify(title)}.txt`,
      contentBase64: toBase64Utf8(body),
      contentType: "text/plain",
      subject,
      title: title.trim() || undefined,
      gradeLevel: linkedRequest?.gradeLevel ?? linkedRequest?.learnerGrade ?? undefined,
      academicYear: linkedRequest?.academicYear ?? undefined,
      termCount: Math.min(4, Math.max(1, termCount)),
      curriculumRequestId: linkedRequest?.id,
    });
    setUploadBusy(false);
    if (r.status === "success" && r.data) {
      setBanner({ text: t("intake.uploadedToast") });
      setPollDocId(r.data.document.id);
      setPollDoc(r.data.document);
      setPollCount(0);
      setPolling(true);
      setText("");
      setTitle("");
      setLinkedRequest(null);
      docs.reload();
      return;
    }
    const code = r.error?.details?.code;
    const known = typeof code === "string" &&
      ["too_large", "unsupported_type", "mime_mismatch", "magic_mismatch", "empty_file", "av_infected", "parse_failed"].includes(code);
    setFormError(known ? t(`intake.errors.${code}`) : errorText(r.error, tc("states.errorToast")));
  };

  const retryParse = async (documentId: string) => {
    if (retrying) return;
    setRetrying(true);
    const r = await api.retryCurriculumParse(documentId);
    setRetrying(false);
    if (r.status === "success" && r.data?.queued) {
      // Persisted fact: the parse job is queued again.
      setBanner({ text: t("documents.queued") });
      if (documentId === pollDocId) {
        setPollDoc((d) => (d ? { ...d, parseStatus: "queued" } : d));
        setPollCount(0);
        setPolling(true);
      }
      docs.reload();
    } else {
      setBanner({ text: errorText(r.error, tc("states.errorToast")), warn: true });
    }
  };

  // Honest parse-progress line for the live region (web parity).
  const parseFailed = pollDoc?.parseStatus === "failed";
  const progressText = pollDocId
    ? !pollDoc
      ? t("intake.uploading")
      : parseFailed
        ? t("intake.errors.parse_failed")
        : pollDoc.parseStatus === "parsed"
          ? t("documents.parsed")
          : pollDoc.parseStatus === "parsing"
            ? pollDoc.extractionStatus === "extracted"
              ? t("intake.stageParse")
              : t("intake.stageExtract")
            : t("documents.queued")
    : null;

  // ---- archive (published) ---------------------------------------------------
  const [archivingId, setArchivingId] = React.useState<string | null>(null);
  const [archiveBusy, setArchiveBusy] = React.useState(false);
  const confirmArchive = async (versionId: string) => {
    if (archiveBusy) return;
    setArchiveBusy(true);
    const r = await api.archiveCurriculumVersion(versionId);
    setArchiveBusy(false);
    setArchivingId(null);
    if (r.status === "success" && r.data) {
      setBanner({ text: t("versions.archivedToast") });
      versions.reload();
    } else {
      setBanner({ text: errorText(r.error, tc("states.errorToast")), warn: true });
    }
  };

  // ---- review overlay --------------------------------------------------------
  if (reviewId) {
    return (
      <ReviewView
        versionId={reviewId}
        onBack={() => {
          setReviewId(null);
          versions.reload();
        }}
        onPublished={(outcome) => {
          setReviewId(null);
          setBanner({
            text:
              outcome.status === "SCHEDULED_ASSIGNMENTS"
                ? t("publish.scheduledToast", { date: fmtDate(outcome.effectiveFrom) })
                : t("publish.publishedToast", { count: outcome.count }),
          });
          versions.reload();
          setSection("published");
        }}
      />
    );
  }

  const versionRows = versions.data ?? [];
  const publishedRows = versionRows.filter((v) => v.status === "PUBLISHED");
  const workingRows = versionRows.filter((v) => v.status !== "PUBLISHED");

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("subtitle")}</Text>

      {/* Planning assistant (WS14): collapsed opt-in entry; a 409
          feature_disabled answer renders its labeled disabled state. */}
      <View style={{ marginTop: 10 }}>
        <TeacherAssistantSection />
      </View>

      {banner ? (
        <View style={[s.banner, banner.warn && s.bannerWarn]} accessibilityLiveRegion="polite">
          <Text style={[s.bannerText, banner.warn && s.bannerWarnText]}>{banner.text}</Text>
        </View>
      ) : null}

      {/* segmented sections */}
      <View style={s.segRow}>
        {([
          ["requests", t("tabs.requests")],
          ["mine", t("tabs.mine")],
          ["published", t("tabs.published")],
          ["willteach", tw("navLink")],
        ] as [Section, string][]).map(([id, label]) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityState={{ selected: section === id }}
            onPress={() => setSection(id)}
            style={[s.seg, section === id && s.segActive]}
          >
            <Text style={[s.segText, section === id && s.segTextActive]} numberOfLines={1}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {/* ---------------- requests inbox ---------------- */}
      {section === "requests" ? (
        <ResultState<CurriculumRequest[]> r={requests}>
          {(rows) => (
            <View style={{ gap: SPACE.md }}>
              {rows.length === 0 ? <MobileState kind="empty" title={t("inbox.empty")} /> : null}
              {rows.map((req) => {
                const chip = requestStatusChip(req.status, t);
                const actionable = ["SENT", "DELIVERED", "ACCEPTED"].includes(req.status);
                return (
                  <MobileCard key={req.id}>
                    <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: SPACE.sm }}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.reqLearner} numberOfLines={1}>
                          {req.learnerName || ""}
                          {req.learnerGrade ? `  ·  ${t("inbox.grade", { grade: req.learnerGrade })}` : ""}
                        </Text>
                        <View style={s.chipRow}>
                          <Chip tone="teal" label={subjectLabel(req.subject, t, tsn)} />
                          {req.courseName ? <Chip tone="neutral" label={req.courseName} /> : null}
                          {req.academicYear ? <Chip tone="neutral" label={req.academicYear} /> : null}
                        </View>
                      </View>
                      <Chip tone={chip.tone} label={chip.label} />
                    </View>

                    {req.message ? (
                      <View style={s.quote}><Text style={s.quoteText}>{req.message}</Text></View>
                    ) : null}
                    {req.status === "DECLINED" && req.declineReason ? (
                      <Text style={s.metaLine}>{t("inbox.decline")}: {req.declineReason}</Text>
                    ) : null}
                    {req.expiresAt ? (
                      <Text style={s.metaLine}>{t("inbox.expires", { date: fmtDate(req.expiresAt) })}</Text>
                    ) : null}

                    {actionable ? (
                      decliningId === req.id ? (
                        <View style={{ marginTop: 10 }}>
                          <MobileField label={t("inbox.declineReason")}
                            value={declineReason}
                            onChangeText={setDeclineReason}
                            editable={busyId !== req.id}
                            multiline
                            placeholderTextColor={C.muted}
                            style={[s.input, s.declineInput]}
                          />
                          <View style={s.actionRow}>
                            <Pressable
                              accessibilityRole="button"
                              disabled={busyId === req.id}
                              onPress={() => act(req, "decline", declineReason.trim() || undefined)}
                              style={[s.smallBtn, s.smallBtnDanger, busyId === req.id && s.btnDisabled]}
                            >
                              <Text style={s.smallBtnDangerText}>{t("inbox.decline")}</Text>
                            </Pressable>
                            <Pressable accessibilityRole="button" onPress={() => setDecliningId(null)} style={s.smallBtnGhost}>
                              <Text style={s.smallBtnGhostText}>{tc("actions.cancel")}</Text>
                            </Pressable>
                          </View>
                        </View>
                      ) : (
                        <View style={s.actionRow}>
                          {["SENT", "DELIVERED"].includes(req.status) ? (
                            <Pressable
                              accessibilityRole="button"
                              disabled={busyId === req.id}
                              onPress={() => act(req, "accept")}
                              style={[s.smallBtn, busyId === req.id && s.btnDisabled]}
                            >
                              <Text style={s.smallBtnText}>{t("inbox.accept")}</Text>
                            </Pressable>
                          ) : null}
                          {req.status === "ACCEPTED" ? (
                            <Pressable
                              accessibilityRole="button"
                              disabled={busyId === req.id}
                              onPress={() => act(req, "start")}
                              style={[s.smallBtn, busyId === req.id && s.btnDisabled]}
                            >
                              <Text style={s.smallBtnText}>{t("inbox.start")}</Text>
                            </Pressable>
                          ) : null}
                          <Pressable
                            accessibilityRole="button"
                            disabled={busyId === req.id}
                            onPress={() => { setDeclineReason(""); setDecliningId(req.id); }}
                            style={s.smallBtnGhost}
                          >
                            <Text style={s.smallBtnGhostText}>{t("inbox.decline")}</Text>
                          </Pressable>
                        </View>
                      )
                    ) : null}
                  </MobileCard>
                );
              })}
            </View>
          )}
        </ResultState>
      ) : null}

      {/* ---------------- working set: intake + documents + drafts ---------------- */}
      {section === "mine" ? (
        <View style={{ gap: 14 }}>
          <MobileCard>
            <Text style={s.cardHead}>{t("intake.title")}</Text>
            <Text style={s.cardSub}>{t("intake.paste")}</Text>
            {linkedRequest ? (
              <View style={[s.banner, { marginBottom: 0, marginTop: SPACE.xs }]}>
                <Text style={s.bannerText}>{tm("linkedRequest", { learner: linkedRequest.learnerName ?? "" })}</Text>
              </View>
            ) : null}

            <Text style={s.fieldLabel}>{t("intake.subjectLabel")}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm }}>
              {SUBJECT_OPTIONS.map((sub) => (
                <Pressable
                  key={sub}
                  accessibilityRole="button"
                  accessibilityState={{ selected: subject === sub }}
                  onPress={() => setSubject(sub)}
                  style={[s.selChip, subject === sub && s.selChipActive]}
                >
                  <Text style={[s.selChipText, subject === sub && s.selChipTextActive]}>{subjectLabel(sub, t, tsn)}</Text>
                </Pressable>
              ))}
            </View>

            <MobileField label={t("intake.titleLabel")} value={title} onChangeText={setTitle} editable={!uploadBusy} style={s.input} />

            <Text style={s.fieldLabel}>{t("intake.termsLabel")}</Text>
            <View style={{ flexDirection: "row", gap: SPACE.sm }}>
              {[1, 2, 3, 4].map((n) => (
                <Pressable
                  key={n}
                  accessibilityRole="button"
                  accessibilityState={{ selected: termCount === n }}
                  onPress={() => setTermCount(n)}
                  style={[s.selChip, termCount === n && s.selChipActive]}
                >
                  <Text style={[s.selChipText, termCount === n && s.selChipTextActive]}>{n}</Text>
                </Pressable>
              ))}
            </View>

            <MobileField label={t("intake.paste")}
              value={text}
              onChangeText={setText}
              editable={!uploadBusy}
              multiline
              placeholder={tm("contentPlaceholder")}
              placeholderTextColor={C.muted}
              style={[s.input, s.multiline]}
            />

            {formError ? <FieldError>{formError}</FieldError> : null}

            <View style={{ marginTop: SPACE.md, opacity: text.trim() && !uploadBusy ? 1 : 0.5 }}>
              <MobileButton label={uploadBusy ? t("intake.uploading") : t("intake.title")} icon="reports" onPress={upload} />
            </View>

            {progressText ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: SPACE.md, flexWrap: "wrap" }} accessibilityLiveRegion="polite">
                <Chip tone={parseFailed ? "error" : pollDoc?.parseStatus === "parsed" ? "success" : "info"} label={progressText} />
                {parseFailed && pollDocId ? (
                  <Pressable accessibilityRole="button" disabled={retrying} onPress={() => retryParse(pollDocId)} style={[s.smallBtnGhost, retrying && s.btnDisabled]}>
                    <Text style={s.smallBtnGhostText}>{t("documents.retryParse")}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </MobileCard>

          {/* drafts / all versions */}
          <ResultState<CurriculumVersionSummary[]> r={versions}>
            {() => (
              <View style={{ gap: 10 }}>
                {workingRows.length === 0 ? <MobileState kind="empty" title={t("tabs.mine")} reason={t("mine.empty")} /> : null}
                {workingRows.map((v) => {
                  const chip = versionStatusChip(v.status, t);
                  const openable = EDITABLE_VERSION_STATUSES.has(v.status);
                  return (
                    <Pressable
                      key={v.id}
                      accessibilityRole={openable ? "button" : undefined}
                      disabled={!openable}
                      onPress={() => setReviewId(v.id)}
                    >
                      <MobileCard>
                        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: SPACE.sm }}>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={s.reqLearner} numberOfLines={1}>{v.title}</Text>
                            <View style={s.chipRow}>
                              <Chip tone="teal" label={subjectLabel(v.subject, t, tsn)} />
                              {v.gradeLevel ? <Chip tone="neutral" label={v.gradeLevel} /> : null}
                              {v.academicYear ? <Chip tone="neutral" label={v.academicYear} /> : null}
                              <Chip tone="neutral" label={`v${v.versionNumber}`} />
                            </View>
                            <Text style={s.metaLine}>{fmtDate(v.createdAt)}</Text>
                          </View>
                          <Chip tone={chip.tone} label={chip.label} />
                        </View>
                      </MobileCard>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </ResultState>

          {/* source documents */}
          <ResultState<CurriculumTeacherDocument[]> r={docs} isEmpty={() => false}>
            {(rows) => (
              <MobileCard>
                <Text style={s.cardHead}>{t("documents.title")}</Text>
                {rows.length === 0 ? <Text style={s.metaLine}>{t("documents.empty")}</Text> : null}
                {rows.map((doc, i) => {
                  const chip = documentStatusChip(doc, t);
                  return (
                    <View key={doc.id} style={[s.docRow, i > 0 && s.divider]}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.docName} numberOfLines={1}>{doc.fileName}</Text>
                        <Text style={s.metaLine}>{fmtDate(doc.uploadedAt)}</Text>
                      </View>
                      <Chip tone={chip.tone} label={chip.label} />
                      {doc.parseStatus === "failed" && doc.malwareScanStatus !== "infected" ? (
                        <Pressable accessibilityRole="button" disabled={retrying} onPress={() => retryParse(doc.id)} style={[s.smallBtnGhost, retrying && s.btnDisabled]}>
                          <Text style={s.smallBtnGhostText}>{t("documents.retryParse")}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })}
              </MobileCard>
            )}
          </ResultState>
        </View>
      ) : null}

      {/* ---------------- will-teach preview (syllabus-sync S3) -------- */}
      {section === "willteach" ? <WillTeachSection /> : null}

      {/* ---------------- published ---------------- */}
      {section === "published" ? (
        <ResultState<CurriculumVersionSummary[]> r={versions} isEmpty={() => false}>
          {() => (
            <View style={{ gap: SPACE.md }}>
              {publishedRows.length === 0 ? (
                <MobileState kind="empty" title={t("tabs.published")} reason={t("versions.emptyBody")} />
              ) : null}
              {publishedRows.map((v) => {
                const chip = versionStatusChip(v.status, t);
                return (
                  <MobileCard key={v.id}>
                    <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: SPACE.sm }}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={s.reqLearner} numberOfLines={1}>{v.title}</Text>
                        <View style={s.chipRow}>
                          <Chip tone="teal" label={subjectLabel(v.subject, t, tsn)} />
                          {v.gradeLevel ? <Chip tone="neutral" label={v.gradeLevel} /> : null}
                          {v.academicYear ? <Chip tone="neutral" label={v.academicYear} /> : null}
                          <Chip tone="neutral" label={`v${v.versionNumber}`} />
                        </View>
                        {v.publishedAt ? <Text style={s.metaLine}>{t("publish.effectiveFrom")} · {fmtDate(v.publishedAt)}</Text> : null}
                        {v.changeSummary ? <Text style={s.metaLine}>{v.changeSummary}</Text> : null}
                      </View>
                      <Chip tone={chip.tone} label={chip.label} />
                    </View>
                    {archivingId === v.id ? (
                      <View style={{ marginTop: 10 }}>
                        <Text style={s.metaLine}>{t("versions.archiveConfirm")}</Text>
                        <View style={s.actionRow}>
                          <Pressable
                            accessibilityRole="button"
                            disabled={archiveBusy}
                            onPress={() => confirmArchive(v.id)}
                            style={[s.smallBtn, s.smallBtnDanger, archiveBusy && s.btnDisabled]}
                          >
                            <Text style={s.smallBtnDangerText}>{t("versions.archive")}</Text>
                          </Pressable>
                          <Pressable accessibilityRole="button" onPress={() => setArchivingId(null)} style={s.smallBtnGhost}>
                            <Text style={s.smallBtnGhostText}>{tc("actions.cancel")}</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <View style={s.actionRow}>
                        <Pressable accessibilityRole="button" onPress={() => setArchivingId(v.id)} style={s.smallBtnGhost}>
                          <Text style={s.smallBtnGhostText}>{t("versions.archive")}</Text>
                        </Pressable>
                      </View>
                    )}
                  </MobileCard>
                );
              })}
              {publishedRows.length > 0 ? <Text style={s.metaLine}>{t("versions.historicalNote")}</Text> : null}
            </View>
          )}
        </ResultState>
      ) : null}
    </View>
  );
}

interface PublishOutcome { status: string; count: number; effectiveFrom: string }

type VersionDetail = {
  version: CurriculumVersionSummary & Record<string, unknown>;
  units: CurriculumVersionUnit[];
  assignments: Array<Record<string, unknown>>;
};

// ---------- local editable model (mirrors web ReviewEditor) ----------

interface EditableStandard {
  key: string;
  code: string;
  framework: string | null;
  validationStatus: "valid" | "invalid" | "pending";
}

interface EditableObjective {
  key: string;
  text: string;
  requirement: string;
  cognitiveLevel: string | null;
  standards: EditableStandard[];
}

interface EditableUnit {
  key: string;
  termNumber: number;
  title: string;
  durationWeeks: number;
  topics: string[];
  vocabulary: string[];
  pacingStart: string | null;
  pacingEnd: string | null;
  confidence: number | null;
  objectives: EditableObjective[];
}

let keySeq = 0;
const nextKey = () => `k${++keySeq}`;

function toEditable(units: CurriculumVersionUnit[]): EditableUnit[] {
  return [...units]
    .sort((a, b) => a.termNumber - b.termNumber || a.orderIndex - b.orderIndex)
    .map((u) => ({
      key: u.id || nextKey(),
      termNumber: u.termNumber,
      title: u.title,
      durationWeeks: u.durationWeeks,
      topics: u.topics ?? [],
      vocabulary: u.vocabulary ?? [],
      pacingStart: u.pacingStart,
      pacingEnd: u.pacingEnd,
      confidence: u.confidence,
      objectives: [...(u.objectives ?? [])]
        .sort((a, b) => a.orderIndex - b.orderIndex)
        .map((o) => ({
          key: o.id || nextKey(),
          text: o.text,
          requirement: o.requirement === "optional" ? "optional" : "required",
          cognitiveLevel: o.cognitiveLevel,
          standards: (o.standards ?? []).map((st) => ({
            key: st.id || nextKey(),
            code: st.code,
            framework: st.framework ?? null,
            validationStatus:
              st.validationStatus === "valid" || st.validationStatus === "invalid"
                ? st.validationStatus
                : ("pending" as const),
          })),
        })),
    }));
}

function standardTone(status: EditableStandard["validationStatus"]): Tone {
  return status === "valid" ? "success" : status === "invalid" ? "error" : "neutral";
}

/**
 * Draft review + FULL unit editing (web ReviewEditor parity). Loads the real
 * version detail, edits a local draft, and saves via ONE wholesale
 * saveCurriculumVersionUnits call (array order = orderIndex); the version
 * title travels separately through updateCurriculumVersionMeta and only when
 * changed. A save/publish 409 (immutable status / concurrent publish) renders
 * an honest conflict state — the teacher chooses between keeping the local
 * draft and reloading the server's newest version; nothing auto-resolves.
 * PE-03: tablets render the unit editor and the source-document panel side by
 * side; phones stack them.
 */
function ReviewView({
  versionId,
  onBack,
  onPublished,
}: {
  versionId: string;
  onBack: () => void;
  onPublished: (outcome: PublishOutcome) => void;
}) {
  const t = useTranslations("teacher.curriculum");
  const tsn = useTranslations("subjectNames");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const tm = useTranslations("mobile.pages.teacherSyllabus");
  const ta = useTranslations("mobile.actions");
  const { tablet } = useResponsive();

  const detail = useData<VersionDetail | null>(
    () => api.getCurriculumVersion(versionId),
    [versionId],
    null,
  );

  const [banner, setBanner] = React.useState<{ text: string; warn?: boolean } | null>(null);
  const [validating, setValidating] = React.useState(false);
  const [publishOpen, setPublishOpen] = React.useState(false);

  // ---- local editable draft --------------------------------------------------
  const [units, setUnits] = React.useState<EditableUnit[]>([]);
  const [versionTitle, setVersionTitle] = React.useState("");
  /** JSON snapshot of the last-loaded draft — the dirty comparator. */
  const [loadedSnapshot, setLoadedSnapshot] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  /** Server's own 409 message; non-null renders the ConflictPanel. */
  const [conflict, setConflict] = React.useState<string | null>(null);
  /** Two-tap unit delete: first tap arms this key, the confirm removes. */
  const [removeArmedKey, setRemoveArmedKey] = React.useState<string | null>(null);
  const [leaveConfirm, setLeaveConfirm] = React.useState(false);

  React.useEffect(() => {
    if (detail.status === "success" && detail.data) {
      const draft = toEditable(detail.data.units);
      const title = String(detail.data.version.title ?? "");
      setUnits(draft);
      setVersionTitle(title);
      setLoadedSnapshot(JSON.stringify({ title, units: draft }));
      setRemoveArmedKey(null);
    }
  }, [detail.status, detail.data]);

  const dirty =
    loadedSnapshot !== null && JSON.stringify({ title: versionTitle, units }) !== loadedSnapshot;
  useUnsavedChanges("teacher-syllabus-review", dirty, tm("unsavedDraft"));

  const requestBack = () => {
    if (dirty) setLeaveConfirm(true);
    else onBack();
  };

  const patchUnit = (key: string, patch: Partial<EditableUnit>) =>
    setUnits((prev) => prev.map((u) => (u.key === key ? { ...u, ...patch } : u)));

  const moveUnit = (index: number, dir: -1 | 1) =>
    setUnits((prev) => {
      const next = [...prev];
      const j = index + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });

  const addUnit = () =>
    setUnits((prev) => [
      ...prev,
      {
        key: nextKey(),
        termNumber: prev.length > 0 ? prev[prev.length - 1].termNumber : 1,
        title: "",
        durationWeeks: 1,
        topics: [],
        vocabulary: [],
        pacingStart: null,
        pacingEnd: null,
        confidence: null,
        objectives: [],
      },
    ]);

  const removeUnit = (key: string) => {
    setUnits((prev) => prev.filter((u) => u.key !== key));
    setRemoveArmedKey(null);
  };

  const patchObjective = (unitKey: string, objKey: string, patch: Partial<EditableObjective>) =>
    setUnits((prev) =>
      prev.map((u) =>
        u.key === unitKey
          ? { ...u, objectives: u.objectives.map((o) => (o.key === objKey ? { ...o, ...patch } : o)) }
          : u,
      ),
    );

  const save = async () => {
    const data = detail.data;
    if (saving || !data) return;
    setSaving(true);
    setBanner(null);
    // Version title travels via the meta PATCH, and only when actually changed.
    const trimmedTitle = versionTitle.trim();
    if (trimmedTitle && trimmedTitle !== String(data.version.title ?? "")) {
      const metaR = await api.updateCurriculumVersionMeta(versionId, { title: trimmedTitle });
      if (metaR.status !== "success" || !metaR.data) {
        setSaving(false);
        if (metaR.error?.code === "SVC_409") {
          // Immutable status / concurrent publish — surface the server's own
          // words and let the teacher decide. Never auto-refetch here.
          setConflict(metaR.error?.message || "");
          return;
        }
        setBanner({ text: errorText(metaR.error, tc("validation.saveFailed")), warn: true });
        return;
      }
    }
    const payload = units.map((u, i) => ({
      termNumber: u.termNumber,
      orderIndex: i, // array order is the order
      title: u.title,
      durationWeeks: u.durationWeeks,
      topics: u.topics,
      vocabulary: u.vocabulary,
      pacingStart: u.pacingStart,
      pacingEnd: u.pacingEnd,
      confidence: u.confidence,
      objectives: u.objectives
        .filter((o) => o.text.trim())
        .map((o) => ({
          text: o.text,
          requirement: o.requirement,
          cognitiveLevel: o.cognitiveLevel,
          // {code, framework} objects — the route accepts both shapes and this
          // one preserves each standard's framework across saves.
          standards: o.standards.map((st) => ({ code: st.code, framework: st.framework })),
        })),
    }));
    const r = await api.saveCurriculumVersionUnits(versionId, payload);
    setSaving(false);
    if (r.status === "success" && r.data) {
      setBanner({ text: t("review.savedToast") });
      // Saves reset validation to pending server-side — the reload makes that
      // visible (same as web's detail.reload()).
      detail.reload();
      return;
    }
    if (r.error?.code === "SVC_409") {
      // Honest conflict state: the draft stays local until the teacher picks.
      setConflict(r.error?.message || "");
      return;
    }
    setBanner({ text: errorText(r.error, tc("validation.saveFailed")), warn: true });
  };

  const validate = async () => {
    if (validating) return;
    setValidating(true);
    const r = await api.validateCurriculumStandards(versionId);
    setValidating(false);
    if (r.status === "success" && r.data) {
      setBanner(
        r.data.catalogueAvailable
          ? { text: t("review.validatedToast", { valid: r.data.valid, invalid: r.data.invalid }) }
          : { text: t("review.catalogueDown"), warn: true },
      );
      detail.reload();
    } else {
      setBanner({ text: errorText(r.error, tc("states.errorToast")), warn: true });
    }
  };

  return (
    <View>
      <Pressable onPress={requestBack} accessibilityRole="button" style={{ marginBottom: SPACE.md }}>
        <Text style={s.backText}>← {tm("back")}</Text>
      </Pressable>

      {leaveConfirm ? (
        <View style={{ marginBottom: 14 }}>
          <MobileCard>
            <Text style={s.cardHead}>{ta("discardTitle")}</Text>
            <Text style={s.metaLine}>{tm("unsavedDraft")}</Text>
            <View style={s.actionRow}>
              <Pressable accessibilityRole="button" onPress={() => setLeaveConfirm(false)} style={s.smallBtnGhost}>
                <Text style={s.smallBtnGhostText}>{ta("discardCancel")}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => { setLeaveConfirm(false); onBack(); }}
                style={[s.smallBtn, s.smallBtnDanger]}
              >
                <Text style={s.smallBtnDangerText}>{ta("discardConfirm")}</Text>
              </Pressable>
            </View>
          </MobileCard>
        </View>
      ) : null}

      <ResultState<VersionDetail | null> r={detail} isEmpty={(d) => !d}>
        {(data) => {
          const version = data!.version;
          const editable = EDITABLE_VERSION_STATUSES.has(String(version.status));
          // Server-truth standard states drive the publish acknowledgement gate.
          const serverStandards = data!.units.flatMap((u) => u.objectives.flatMap((o) => o.standards));
          const hasPendingStandards = serverStandards.some(
            (st) => st.validationStatus !== "valid" && st.validationStatus !== "invalid",
          );
          const hasInvalidStandards = serverStandards.some((st) => st.validationStatus === "invalid");
          const chip = versionStatusChip(String(version.status), t);
          const sourceDocumentId = typeof version.documentId === "string" ? version.documentId : null;

          const editor = (
            <View style={{ gap: 14 }}>
              <MobileCard>
                <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: SPACE.sm }}>
                  <Text style={[s.cardHead, { flex: 1, minWidth: 0 }]}>{t("review.title")}</Text>
                  <Chip tone={chip.tone} label={chip.label} />
                </View>
                <MobileField label={t("intake.titleLabel")}
                  value={versionTitle}
                  onChangeText={setVersionTitle}
                  editable={editable && !saving}
                  maxLength={255}
                  accessibilityLabel={t("intake.titleLabel")}
                  placeholderTextColor={C.muted}
                  style={s.input}
                />
                <View style={s.chipRow}>
                  <Chip tone="teal" label={subjectLabel(version.subject, t, tsn)} />
                  {version.gradeLevel ? <Chip tone="neutral" label={version.gradeLevel} /> : null}
                  {version.academicYear ? <Chip tone="neutral" label={version.academicYear} /> : null}
                  <Chip tone="neutral" label={`v${version.versionNumber}`} />
                </View>
                {editable ? <Text style={s.metaLine}>{t("review.banner")}</Text> : null}
              </MobileCard>

              {banner ? (
                <View style={[s.banner, banner.warn && s.bannerWarn, { marginBottom: 0 }]} accessibilityLiveRegion="polite">
                  <Text style={[s.bannerText, banner.warn && s.bannerWarnText]}>{banner.text}</Text>
                </View>
              ) : null}

              {conflict !== null ? (
                <View style={{ gap: SPACE.sm }}>
                  {conflict ? (
                    <View style={[s.banner, s.bannerWarn, { marginBottom: 0 }]} accessibilityLiveRegion="polite">
                      <Text style={[s.bannerText, s.bannerWarnText]}>{conflict}</Text>
                    </View>
                  ) : null}
                  <ConflictPanel
                    onKeepMine={() => setConflict(null)}
                    onTakeNewest={() => {
                      // The teacher confirmed: refetch and REPLACE the draft.
                      setConflict(null);
                      setPublishOpen(false);
                      detail.reload();
                    }}
                  />
                </View>
              ) : null}

              {units.map((unit, index) => {
                const lowConfidence = unit.confidence != null && unit.confidence < 0.7;
                const unitName = unit.title || t("review.unitTitle");
                return (
                  <MobileCard key={unit.key}>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.sm }}>
                      <Text style={s.metaLabel}>{t("review.term", { n: unit.termNumber })}</Text>
                      <View style={{ flexDirection: "row", gap: 6 }}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${t("review.moveUp")}: ${unitName}`}
                          accessibilityState={{ disabled: !editable || index === 0 }}
                          disabled={!editable || index === 0}
                          onPress={() => moveUnit(index, -1)}
                          style={[s.iconBtn, (!editable || index === 0) && s.btnDisabled]}
                        >
                          <Text style={s.iconBtnText}>↑</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${t("review.moveDown")}: ${unitName}`}
                          accessibilityState={{ disabled: !editable || index === units.length - 1 }}
                          disabled={!editable || index === units.length - 1}
                          onPress={() => moveUnit(index, 1)}
                          style={[s.iconBtn, (!editable || index === units.length - 1) && s.btnDisabled]}
                        >
                          <Text style={s.iconBtnText}>↓</Text>
                        </Pressable>
                      </View>
                    </View>

                    <MobileField label={t("review.unitTitle")}
                      value={unit.title}
                      onChangeText={(v) => patchUnit(unit.key, { title: v })}
                      editable={editable}
                      accessibilityLabel={t("review.unitTitle")}
                      placeholderTextColor={C.muted}
                      style={s.input}
                    />

                    <MobileField label={t("review.duration")}
                      value={String(unit.durationWeeks)}
                      onChangeText={(v) =>
                        patchUnit(unit.key, { durationWeeks: Math.max(1, Number(v.replace(/[^0-9]/g, "")) || 1) })
                      }
                      editable={editable}
                      keyboardType="number-pad"
                      accessibilityLabel={t("review.duration")}
                      placeholderTextColor={C.muted}
                      style={s.input}
                    />

                    <Text style={s.fieldLabel}>{t("intake.termsLabel")}</Text>
                    <View style={{ flexDirection: "row", gap: SPACE.sm }}>
                      {[1, 2, 3, 4].map((n) => (
                        <Pressable
                          key={n}
                          accessibilityRole="button"
                          accessibilityState={{ selected: unit.termNumber === n, disabled: !editable }}
                          disabled={!editable}
                          onPress={() => patchUnit(unit.key, { termNumber: n })}
                          style={[s.selChip, unit.termNumber === n && s.selChipActive]}
                        >
                          <Text style={[s.selChipText, unit.termNumber === n && s.selChipTextActive]}>{n}</Text>
                        </Pressable>
                      ))}
                    </View>

                    {lowConfidence ? (
                      <Text style={s.lowConfidence}>
                        {t("review.lowConfidence")} {t("review.confidence")}: {Math.round((unit.confidence ?? 0) * 100)}%
                      </Text>
                    ) : null}

                    <Text style={s.fieldLabel}>{t("review.topics")}</Text>
                    <ChipListEditor
                      values={unit.topics}
                      disabled={!editable}
                      inputLabel={t("review.topics")}
                      addLabel={tc("actions.add")}
                      removeLabel={tc("actions.remove")}
                      onChange={(topics) => patchUnit(unit.key, { topics })}
                    />

                    <Text style={s.fieldLabel}>{t("review.vocabulary")}</Text>
                    <ChipListEditor
                      values={unit.vocabulary}
                      disabled={!editable}
                      inputLabel={t("review.vocabulary")}
                      addLabel={tc("actions.add")}
                      removeLabel={tc("actions.remove")}
                      onChange={(vocabulary) => patchUnit(unit.key, { vocabulary })}
                    />

                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: SPACE.md }}>
                      <Text style={[s.fieldLabel, { marginTop: 0, marginBottom: 0 }]}>{t("review.objectives")}</Text>
                      <Pressable
                        accessibilityRole="button"
                        disabled={!editable}
                        onPress={() =>
                          patchUnit(unit.key, {
                            objectives: [
                              ...unit.objectives,
                              { key: nextKey(), text: "", requirement: "required", cognitiveLevel: null, standards: [] },
                            ],
                          })
                        }
                        style={[s.smallBtnGhost, !editable && s.btnDisabled]}
                      >
                        <Text style={s.smallBtnGhostText}>{t("review.addObjective")}</Text>
                      </Pressable>
                    </View>

                    {unit.objectives.map((obj) => (
                      <View key={obj.key} style={s.objBox}>
                        <MobileField label={t("review.objectives")}
                          value={obj.text}
                          onChangeText={(v) => patchObjective(unit.key, obj.key, { text: v })}
                          editable={editable}
                          multiline
                          accessibilityLabel={t("review.objectives")}
                          placeholderTextColor={C.muted}
                          style={[s.input, s.objInput]}
                        />
                        <View style={{ flexDirection: "row", gap: SPACE.sm, marginTop: SPACE.sm, alignItems: "center", flexWrap: "wrap" }}>
                          {(["required", "optional"] as const).map((req) => (
                            <Pressable
                              key={req}
                              accessibilityRole="button"
                              accessibilityState={{ selected: obj.requirement === req, disabled: !editable }}
                              disabled={!editable}
                              onPress={() => patchObjective(unit.key, obj.key, { requirement: req })}
                              style={[s.selChip, obj.requirement === req && s.selChipActive]}
                            >
                              <Text style={[s.selChipText, obj.requirement === req && s.selChipTextActive]}>
                                {req === "required" ? tm("objectiveRequired") : tm("objectiveOptional")}
                              </Text>
                            </Pressable>
                          ))}
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${tc("actions.remove")}: ${obj.text || t("review.objectives")}`}
                            disabled={!editable}
                            onPress={() =>
                              patchUnit(unit.key, { objectives: unit.objectives.filter((o) => o.key !== obj.key) })
                            }
                            style={[s.smallBtnGhost, !editable && s.btnDisabled]}
                          >
                            <Text style={[s.smallBtnGhostText, { color: C.dangerInk }]}>{tc("actions.remove")}</Text>
                          </Pressable>
                        </View>

                        <Text style={s.fieldLabel}>{t("review.standards")}</Text>
                        {obj.standards.length > 0 ? (
                          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                            {obj.standards.map((st) => (
                              <View key={st.key} style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                                <Chip
                                  tone={standardTone(st.validationStatus)}
                                  label={`${st.code} · ${
                                    st.validationStatus === "valid"
                                      ? t("review.validName")
                                      : st.validationStatus === "invalid"
                                        ? t("review.invalidName")
                                        : t("review.pendingName")
                                  }`}
                                />
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={`${tc("actions.remove")}: ${st.code}`}
                                  disabled={!editable}
                                  hitSlop={10}
                                  onPress={() =>
                                    patchObjective(unit.key, obj.key, {
                                      standards: obj.standards.filter((x) => x.key !== st.key),
                                    })
                                  }
                                >
                                  <Text style={s.chipRemove}>×</Text>
                                </Pressable>
                              </View>
                            ))}
                          </View>
                        ) : null}
                        <StandardAdder
                          disabled={!editable}
                          codeLabel={tm("standardCode")}
                          frameworkLabel={tm("standardFramework")}
                          addLabel={tc("actions.add")}
                          onAdd={(code, framework) => {
                            if (obj.standards.some((x) => x.code === code)) return;
                            patchObjective(unit.key, obj.key, {
                              standards: [
                                ...obj.standards,
                                { key: nextKey(), code, framework: framework || null, validationStatus: "pending" },
                              ],
                            });
                          }}
                        />
                      </View>
                    ))}

                    {removeArmedKey === unit.key ? (
                      <View style={{ marginTop: 10 }}>
                        <Text style={s.metaLine}>{tm("removeUnitConfirm")}</Text>
                        <View style={s.actionRow}>
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => removeUnit(unit.key)}
                            style={[s.smallBtn, s.smallBtnDanger]}
                          >
                            <Text style={s.smallBtnDangerText}>{t("review.removeUnit")}</Text>
                          </Pressable>
                          <Pressable accessibilityRole="button" onPress={() => setRemoveArmedKey(null)} style={s.smallBtnGhost}>
                            <Text style={s.smallBtnGhostText}>{tc("actions.cancel")}</Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <View style={s.actionRow}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${t("review.removeUnit")}: ${unitName}`}
                          disabled={!editable}
                          onPress={() => setRemoveArmedKey(unit.key)}
                          style={[s.smallBtnGhost, !editable && s.btnDisabled]}
                        >
                          <Text style={[s.smallBtnGhostText, { color: C.dangerInk }]}>{t("review.removeUnit")}</Text>
                        </Pressable>
                      </View>
                    )}
                  </MobileCard>
                );
              })}

              <View style={s.actionRow}>
                <Pressable
                  accessibilityRole="button"
                  disabled={!editable}
                  onPress={addUnit}
                  style={[s.smallBtnGhost, !editable && s.btnDisabled]}
                >
                  <Text style={s.smallBtnGhostText}>{t("review.addUnit")}</Text>
                </Pressable>
              </View>

              <View style={s.actionRow}>
                <Pressable
                  accessibilityRole="button"
                  disabled={validating || !editable}
                  onPress={validate}
                  style={[s.smallBtnGhost, (validating || !editable) && s.btnDisabled]}
                >
                  <Text style={s.smallBtnGhostText}>{validating ? t("review.validating") : t("review.validate")}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={saving || !editable}
                  onPress={save}
                  style={[s.smallBtn, (saving || !editable) && s.btnDisabled]}
                >
                  <Text style={s.smallBtnText}>{tc("actions.save")}</Text>
                </Pressable>
                {!publishOpen ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={!editable}
                    onPress={() => setPublishOpen(true)}
                    style={[s.smallBtn, !editable && s.btnDisabled]}
                  >
                    <Text style={s.smallBtnText}>{t("publish.cta")}</Text>
                  </Pressable>
                ) : null}
              </View>

              {publishOpen ? (
                <PublishPanel
                  versionId={versionId}
                  hasPendingStandards={hasPendingStandards}
                  hasInvalidStandards={hasInvalidStandards}
                  onClose={() => setPublishOpen(false)}
                  onPublished={onPublished}
                  onConflict={(message) => {
                    setPublishOpen(false);
                    setConflict(message);
                  }}
                />
              ) : null}
            </View>
          );

          const sourcePanel = <SourceDocsPanel documentId={sourceDocumentId} />;

          // PE-03: side-by-side source view is tablet-preferred; phones stack.
          return tablet ? (
            <View style={{ flexDirection: "row", gap: 14, alignItems: "flex-start" }}>
              <View style={{ flex: 3, minWidth: 0 }}>{editor}</View>
              <View style={{ flex: 2, minWidth: 0 }}>{sourcePanel}</View>
            </View>
          ) : (
            <View style={{ gap: 14 }}>
              {editor}
              {sourcePanel}
            </View>
          );
        }}
      </ResultState>
    </View>
  );
}

/** Add/remove string chips (topics, vocabulary) — web ChipListEditor parity. */
function ChipListEditor({
  values,
  disabled,
  inputLabel,
  addLabel,
  removeLabel,
  onChange,
}: {
  values: string[];
  disabled?: boolean;
  inputLabel: string;
  addLabel: string;
  removeLabel: string;
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = React.useState("");
  const add = () => {
    const v = draft.trim();
    if (!v) return;
    if (!values.includes(v)) onChange([...values, v]);
    setDraft("");
  };
  return (
    <View>
      {values.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: SPACE.sm }}>
          {values.map((v, i) => (
            <View key={`${v}-${i}`} style={s.editChip}>
              <Text style={s.editChipText} numberOfLines={1}>{v}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${removeLabel}: ${v}`}
                disabled={disabled}
                hitSlop={10}
                onPress={() => onChange(values.filter((_, j) => j !== i))}
              >
                <Text style={s.chipRemove}>×</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: SPACE.sm, alignItems: "center" }}>
        <MobileField label={inputLabel}
          value={draft}
          onChangeText={setDraft}
          editable={!disabled}
          onSubmitEditing={add}
          accessibilityLabel={inputLabel}
          placeholderTextColor={C.muted}
          style={[s.input, { flex: 1 }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${addLabel}: ${inputLabel}`}
          disabled={disabled || !draft.trim()}
          onPress={add}
          style={[s.smallBtnGhost, (disabled || !draft.trim()) && s.btnDisabled]}
        >
          <Text style={s.smallBtnGhostText}>{addLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Inline "add a standard" editor: code + framework inputs (both persisted). */
function StandardAdder({
  disabled,
  codeLabel,
  frameworkLabel,
  addLabel,
  onAdd,
}: {
  disabled?: boolean;
  codeLabel: string;
  frameworkLabel: string;
  addLabel: string;
  onAdd: (code: string, framework: string) => void;
}) {
  const [code, setCode] = React.useState("");
  const [framework, setFramework] = React.useState("");
  const add = () => {
    const c = code.trim();
    if (!c) return;
    onAdd(c, framework.trim());
    setCode("");
    setFramework("");
  };
  return (
    <View style={{ marginTop: SPACE.sm, flexDirection: "row", gap: SPACE.sm, alignItems: "center", flexWrap: "wrap" }}>
      <MobileField label={codeLabel}
        value={code}
        onChangeText={setCode}
        editable={!disabled}
        autoCapitalize="characters"
        onSubmitEditing={add}
        accessibilityLabel={codeLabel}
        placeholder={codeLabel}
        placeholderTextColor={C.muted}
        style={[s.input, { flex: 1, minWidth: 120 }]}
      />
      <MobileField label={frameworkLabel}
        value={framework}
        onChangeText={setFramework}
        editable={!disabled}
        autoCapitalize="none"
        onSubmitEditing={add}
        accessibilityLabel={frameworkLabel}
        placeholder={frameworkLabel}
        placeholderTextColor={C.muted}
        style={[s.input, { flex: 1, minWidth: 120 }]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${addLabel}: ${codeLabel}`}
        disabled={disabled || !code.trim()}
        onPress={add}
        style={[s.smallBtnGhost, (disabled || !code.trim()) && s.btnDisabled]}
      >
        <Text style={s.smallBtnGhostText}>{addLabel}</Text>
      </Pressable>
    </View>
  );
}

/**
 * Source-document panel for the review editor (web DocumentsPanel context).
 * Shows the version's originating document when it is linked, else the full
 * document list; read-only metadata — the intake section owns retry/upload.
 */
function SourceDocsPanel({ documentId }: { documentId: string | null }) {
  const t = useTranslations("teacher.curriculum");
  const docs = useData<CurriculumTeacherDocument[]>(() => api.listCurriculumDocuments(), [], []);
  return (
    <ResultState<CurriculumTeacherDocument[]> r={docs} isEmpty={() => false}>
      {(rows) => {
        const linked = documentId ? rows.filter((d) => d.id === documentId) : [];
        const shown = linked.length > 0 ? linked : rows;
        return (
          <MobileCard>
            <Text style={s.cardHead}>{t("documents.title")}</Text>
            {shown.length === 0 ? <Text style={s.metaLine}>{t("documents.empty")}</Text> : null}
            {shown.map((doc, i) => {
              const chip = documentStatusChip(doc, t);
              return (
                <View key={doc.id} style={[s.docRow, i > 0 && s.divider]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.docName} numberOfLines={1}>{doc.fileName}</Text>
                    <Text style={s.metaLine}>{fmtDate(doc.uploadedAt)}</Text>
                  </View>
                  <Chip tone={chip.tone} label={chip.label} />
                </View>
              );
            })}
          </MobileCard>
        );
      }}
    </ResultState>
  );
}

/** Publish targets + the three publication invariants (web PublishSheet parity). */
function PublishPanel({
  versionId,
  hasPendingStandards,
  hasInvalidStandards,
  onClose,
  onPublished,
  onConflict,
}: {
  versionId: string;
  hasPendingStandards: boolean;
  hasInvalidStandards: boolean;
  onClose: () => void;
  onPublished: (outcome: PublishOutcome) => void;
  /** A 409 (already published / stale status) — the caller renders the conflict state. */
  onConflict: (message: string) => void;
}) {
  const t = useTranslations("teacher.curriculum");
  const toErrorText = useErrorText();
  const tc = useTranslations("common");

  const targets = useData<{ learners: Array<{ id: string; name: string; gradeLevel: string | null }>; classrooms: Array<{ id: string; name: string; gradeLevel: string | null; subject: string | null }> }>(
    () => api.listAssignableCurriculumTargets(),
    [],
    { learners: [], classrooms: [] },
  );

  const [learnerIds, setLearnerIds] = React.useState<string[]>([]);
  const [classroomId, setClassroomId] = React.useState("");
  const [effectiveFrom, setEffectiveFrom] = React.useState(todayIso());
  const [effectiveTo, setEffectiveTo] = React.useState("");
  const [changeSummary, setChangeSummary] = React.useState("");
  const [ackUnverified, setAckUnverified] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [errorText, setErrorText] = React.useState<string | null>(null);

  const toggleLearner = (id: string) =>
    setLearnerIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const hasScope = learnerIds.length > 0 || classroomId !== "";
  const ackSatisfied = !hasPendingStandards || ackUnverified;
  const canPublish = hasScope && ackSatisfied && !busy;

  const submit = async () => {
    if (!canPublish) return;
    setErrorText(null);
    setBusy(true);
    const r = await api.publishCurriculumVersion(versionId, {
      learnerIds: learnerIds.length > 0 ? learnerIds : undefined,
      classroomId: classroomId || undefined,
      effectiveFrom,
      effectiveTo: effectiveTo || undefined,
      changeSummary: changeSummary.trim() || undefined,
      acceptUnverifiedStandards: hasPendingStandards && ackUnverified ? true : undefined,
    });
    setBusy(false);
    if (r.status === "success" && r.data) {
      onPublished({
        status: r.data.status,
        count: r.data.assignmentIds.length,
        effectiveFrom: r.data.effectiveFrom || effectiveFrom,
      });
      return;
    }
    const code = r.error?.details?.code;
    if (code === "invalid_standards") setErrorText(t("publish.blockedInvalid"));
    else if (code === "unverified_standards") setErrorText(t("publish.blockedUnverified"));
    else if (r.error?.code === "SVC_409") {
      // Concurrent publish / stale status — hand the server's own message to
      // the conflict state; the caller never auto-resolves it.
      onConflict(r.error?.message || "");
      return;
    }
    // Honest 403/anything-else: the service's own message.
    else setErrorText(toErrorText(r.error, tc("states.errorToast")));
  };

  return (
    <MobileCard>
      <Text style={s.cardHead}>{t("publish.title")}</Text>

      <ResultState<{ learners: Array<{ id: string; name: string; gradeLevel: string | null }>; classrooms: Array<{ id: string; name: string; gradeLevel: string | null; subject: string | null }> }>
        r={targets}
        isEmpty={() => false}
      >
        {(data) => (
          <>
            <Text style={s.fieldLabel}>{t("publish.scopeLearners")}</Text>
            {data.learners.map((l) => {
              const selected = learnerIds.includes(l.id);
              return (
                <Pressable
                  key={l.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  onPress={() => toggleLearner(l.id)}
                  style={[s.targetRow, selected && s.targetRowActive]}
                >
                  <View style={[s.checkbox, selected && s.checkboxActive]} />
                  <Text style={s.targetName} numberOfLines={1}>
                    {l.name}
                    {l.gradeLevel ? `  ·  ${l.gradeLevel}` : ""}
                  </Text>
                </Pressable>
              );
            })}

            {data.classrooms.length > 0 ? (
              <>
                <Text style={s.fieldLabel}>{t("publish.scopeClassroom")}</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: SPACE.sm }}>
                  {data.classrooms.map((cl) => {
                    const selected = classroomId === cl.id;
                    return (
                      <Pressable
                        key={cl.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => setClassroomId(selected ? "" : cl.id)}
                        style={[s.selChip, selected && s.selChipActive]}
                      >
                        <Text style={[s.selChipText, selected && s.selChipTextActive]}>
                          {cl.name}{cl.gradeLevel ? ` · ${cl.gradeLevel}` : ""}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}
          </>
        )}
      </ResultState>

      {/* ISO date fields (no native date-picker dependency): today's ISO date
          doubles as the locale-neutral format example. */}
      <MobileField label={t("publish.effectiveFrom")} value={effectiveFrom} onChangeText={setEffectiveFrom} editable={!busy} autoCapitalize="none" placeholder={todayIso()} style={s.input} />
      <MobileField label={t("publish.effectiveTo")} value={effectiveTo} onChangeText={setEffectiveTo} editable={!busy} autoCapitalize="none" placeholder={todayIso()} style={s.input} />
      <MobileField label={t("publish.changeSummary")} value={changeSummary} onChangeText={setChangeSummary} editable={!busy} style={s.input} />

      {/* The three publication invariants — verbatim. */}
      <View style={s.invariants}>
        <Text style={s.invariantText}>• {t("publish.invariantImmutable")}</Text>
        <Text style={s.invariantText}>• {t("publish.invariantHistory")}</Text>
        <Text style={s.invariantText}>• {t("publish.invariantStandards")}</Text>
      </View>

      {hasPendingStandards ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: ackUnverified }}
          onPress={() => setAckUnverified((v) => !v)}
          style={[s.targetRow, { marginTop: 10 }, ackUnverified && s.targetRowActive]}
        >
          <View style={[s.checkbox, ackUnverified && s.checkboxActive]} />
          <Text style={[s.targetName, { flex: 1 }]}>{t("publish.ackUnverified")}</Text>
        </Pressable>
      ) : null}

      {hasInvalidStandards && !errorText ? (
        <View style={[s.banner, s.bannerWarn, { marginTop: SPACE.md, marginBottom: 0 }]} accessibilityRole="alert">
          <Text style={[s.bannerText, s.bannerWarnText]}>{t("publish.blockedInvalid")}</Text>
        </View>
      ) : null}
      {errorText ? (
        <View style={[s.banner, s.bannerWarn, { marginTop: SPACE.md, marginBottom: 0 }]} accessibilityRole="alert">
          <Text style={[s.bannerText, s.bannerWarnText]}>{errorText}</Text>
        </View>
      ) : null}

      <View style={{ marginTop: 14, opacity: canPublish ? 1 : 0.5 }}>
        <MobileButton label={t("publish.cta")} onPress={submit} />
      </View>
      <Pressable accessibilityRole="button" onPress={onClose} disabled={busy}>
        <Text style={s.cancelLink}>{tc("actions.cancel")}</Text>
      </Pressable>
    </MobileCard>
  );
}

function toBase64Utf8(input: string): string {
  const bytes: number[] = [];
  for (const ch of input) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp <= 0x7f) bytes.push(cp);
    else if (cp <= 0x7ff) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp <= 0xffff) bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    out += alphabet[a >> 2];
    out += alphabet[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? "=" : alphabet[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? "=" : alphabet[c & 63];
  }
  return out;
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 14, color: C.muted, marginBottom: 14, lineHeight: 19, fontFamily: FONT.adultRegular },
  banner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerText: { color: C.successInkDeep, fontFamily: FONT.adultBold, fontSize: 14, lineHeight: 18 },
  bannerWarn: { backgroundColor: C.warnWash, borderColor: C.warnBorderSand },
  bannerWarnText: { color: C.warnInk },
  segRow: { flexDirection: "row", gap: SPACE.sm, marginBottom: 14 },
  seg: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: RADIUS.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  segActive: { backgroundColor: C.primary, borderColor: C.primary },
  segText: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.muted },
  segTextActive: { color: C.white },
  cardHead: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink, marginBottom: SPACE.xs },
  cardSub: { fontSize: 14, color: C.muted, marginBottom: SPACE.xs, lineHeight: 19, fontFamily: FONT.adultRegular },
  reqLearner: { fontFamily: FONT.adultExtraBold, fontSize: 16, color: C.ink },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 7 },
  chip: { flexDirection: "row", alignItems: "center", gap: SPACE.xs, borderRadius: RADIUS.chip, paddingHorizontal: SPACE.sm, paddingVertical: 5, alignSelf: "flex-start" },
  chipDot: { width: 6, height: 6, borderRadius: RADIUS.chip },
  chipText: { fontFamily: FONT.adultExtraBold, fontSize: 12, flexShrink: 1 },
  quote: { borderLeftWidth: 3, borderLeftColor: C.primaryBorderLight, backgroundColor: C.slateSurface, borderRadius: RADIUS.sm, paddingHorizontal: SPACE.md, paddingVertical: 9, marginTop: 10 },
  quoteText: { fontSize: 14, color: C.ink2, fontFamily: FONT.adult, lineHeight: 18 },
  metaLine: { fontSize: 12, color: C.muted, marginTop: 6, fontFamily: FONT.adult, lineHeight: 17 },
  metaLabel: { fontSize: 12, color: C.muted, fontFamily: FONT.adultExtraBold,  letterSpacing: 0.4, marginBottom: 3 },
  bodyText: { fontSize: 14, color: C.ink2, fontFamily: FONT.adult, lineHeight: 18 },
  lowConfidence: { fontSize: 12, color: C.warnInk, fontFamily: FONT.adultBold, marginTop: 6 },
  actionRow: { flexDirection: "row", gap: 10, marginTop: SPACE.md, flexWrap: "wrap", alignItems: "center" },
  smallBtn: { borderRadius: RADIUS.md, backgroundColor: C.primary, paddingHorizontal: 14, paddingVertical: 9 },
  smallBtnText: { color: C.white, fontFamily: FONT.adultExtraBold, fontSize: 12 },
  smallBtnGhost: { borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, paddingHorizontal: 14, paddingVertical: 9 },
  smallBtnGhostText: { color: C.ink2, fontFamily: FONT.adultExtraBold, fontSize: 12 },
  smallBtnDanger: { backgroundColor: C.dangerInk },
  smallBtnDangerText: { color: C.white, fontFamily: FONT.adultExtraBold, fontSize: 12 },
  btnDisabled: { opacity: 0.55 },
  fieldLabel: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink2, marginTop: SPACE.md, marginBottom: SPACE.sm },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, height: 46, fontSize: 14, color: C.ink, fontFamily: FONT.adultBold },
  multiline: { height: 132, paddingTop: SPACE.md, textAlignVertical: "top" },
  declineInput: { height: 84, paddingTop: 10, textAlignVertical: "top" },
  selChip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm },
  selChipActive: { backgroundColor: C.primary, borderColor: C.primary },
  selChipText: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.ink2 },
  selChipTextActive: { color: C.white },
  docRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  docName: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink },
  divider: { borderTopWidth: 1, borderTopColor: C.divider },
  backText: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.muted },
  targetRow: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: SPACE.md, paddingVertical: 10, marginTop: 6 },
  targetRowActive: { borderColor: C.primary, backgroundColor: C.primaryWash },
  targetName: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink, flexShrink: 1 },
  checkbox: { width: 18, height: 18, borderRadius: RADIUS.chip, borderWidth: 2, borderColor: C.border, backgroundColor: C.card },
  checkboxActive: { borderColor: C.primary, backgroundColor: C.primary },
  invariants: { marginTop: 14, borderWidth: 1, borderColor: C.border, backgroundColor: C.slateSurface, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, gap: 5 },
  invariantText: { fontSize: 12, color: C.ink2, fontFamily: FONT.adult, lineHeight: 18 },
  cancelLink: { textAlign: "center", fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.muted, paddingVertical: SPACE.md },
  // ---- review editor (web ReviewEditor parity) ----
  iconBtn: { minWidth: TARGET.min, minHeight: TARGET.min, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.card },
  iconBtnText: { fontFamily: FONT.adultExtraBold, fontSize: 16, color: C.ink2 },
  editChip: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: C.border, backgroundColor: C.slateSurface, borderRadius: RADIUS.md, paddingHorizontal: 10, paddingVertical: 6 },
  editChipText: { fontFamily: FONT.adultBold, fontSize: 12, color: C.ink2, maxWidth: 180 },
  chipRemove: { fontFamily: FONT.adultExtraBold, fontSize: 16, color: C.dangerInk, paddingHorizontal: SPACE.xs },
  objBox: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: SPACE.md, marginTop: 10, backgroundColor: C.slateSurface },
  objInput: { height: 84, paddingTop: 10, textAlignVertical: "top" },
});
