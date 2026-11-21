import * as React from "react";
import { View, Modal, ScrollView, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, TARGET } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Report, MasteryMap, IEP, LessonRun } from "@mobile/shared";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { formatDate } from "@/lib/time";
import { shareReportPdf } from "@mobile/lib/reportFile";
import { LearnerSwitcher, useGuardianLearners } from "@mobile/components/LearnerPicker";
import { Tag } from "@mobile/components/ui";
import { ParentPressable as Pressable, ParentResultBoundary, ParentResultPanel, resultState, type ParentResult, ParentCard } from "@mobile/components/mobile-parent";
import { MobileConnectionBanner } from "@mobile/components/mobile-foundation";

const typeLabel: Record<Report["type"], string> = {
  progress: "typeProgress", iep: "typeIep", subject: "typeSubject", therapy: "typeTherapy", assessment: "typeAssessment",
};
const typeTone: Record<Report["type"], "ok" | "warn" | "info"> = {
  progress: "ok", iep: "info", subject: "info", therapy: "ok", assessment: "warn",
};
const fmtDate = (iso: string) => new Date(iso).toDateString();

/** Web-parity filename: same slug rule the web ReportsView passes downloadPdf. */
const pdfFilename = (title: string) => `${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.pdf`;

/**
 * Build the report body from the learner's REAL data domains this screen
 * already loads (mastery / IEP / lessons), tailored to the report type.
 * Mirrors buildReportLines in apps/web/src/components/parent/views/
 * ReportsView.tsx — including its English section labels, which are the
 * literal PDF body web produces (the PDF itself is not localized on either
 * platform; the localized labels arrive via the ctx fields).
 */
export function buildParentReportLines(
  r: Report,
  ctx: {
    name: string;
    typeLabel: string;
    typeDesc: string;
    generatedLabel: string;
    masteryUnavailableLabel: string;
    iepUnavailableLabel: string;
    mastery?: MasteryMap;
    iep?: IEP;
    lessons?: LessonRun[];
  },
): string[] {
  const lines: string[] = [
    `${ctx.typeLabel} — ${ctx.name}`,
    ctx.typeDesc,
    `${ctx.generatedLabel}: ${formatDate(r.generatedAt)}`,
    "",
  ];

  const showsMastery = r.type === "progress" || r.type === "subject" || r.type === "assessment";
  if (showsMastery) {
    if (ctx.mastery) {
      const m = ctx.mastery;
      const delta = `${m.deltaPct >= 0 ? "+" : ""}${m.deltaPct}%`;
      lines.push(
        `Overall mastery: ${m.overallPct}% (${delta} vs prior period)`,
        `Skills tracked: ${m.skills.length}`,
        "",
        "By subject:",
        ...(m.bySubject.length
          ? m.bySubject.map((s) => `  - ${s.subject}: ${s.pct}% (${s.level})`)
          : ["  (no subject data yet)"]),
      );
    } else {
      lines.push(ctx.masteryUnavailableLabel);
    }
  }

  if (r.type === "progress" && ctx.lessons) {
    const done = ctx.lessons.filter((l) => l.status === "completed").length;
    lines.push("", `Lessons completed: ${done} of ${ctx.lessons.length}`);
    const recent = ctx.lessons.slice(0, 5).map((l) => `  - ${l.title} (${l.status.replace(/_/g, " ")})`);
    if (recent.length) lines.push("Recent lessons:", ...recent);
  }

  if (r.type === "iep" || r.type === "therapy") {
    if (ctx.iep) {
      const iep = ctx.iep;
      lines.push(
        `Active accommodations: ${iep.acceptedAccommodations.length}`,
        ...iep.acceptedAccommodations.map((a) => `  - ${a}`),
        "",
        "Goals:",
        ...(iep.goals.length
          ? iep.goals.map((g) => {
              // GL-F05: an unmeasured goal must not read as "null%" or as
              // 0% in a document a parent may hand to a school.
              const progress = g.progressPct === null ? "not measured" : `${g.progressPct}%`;
              const sessions =
                g.sessionsTotal !== null
                  ? `${g.sessionsDone}/${g.sessionsTotal} sessions`
                  : `${g.sessionsDone} sessions worked`;
              return `  - ${g.title}: ${progress} (${g.status.replace(/_/g, " ")}), ${sessions}`;
            })
          : ["  (no goals on file)"]),
      );
    } else {
      lines.push(ctx.iepUnavailableLabel);
    }
  }

  return lines;
}

type ShareNote = { reportId: string; kind: "pdf" | "text" | "error" } | null;
type RequestNote = { kind: "ok" } | { kind: "error"; text: string } | null;

/** Parent reports — REAL: the active learner's generated reports (listReports)
 *  with web-parity per-report actions: preview, download/share (real PDF via
 *  the OS share sheet) and the custom-report request. */
export function ParentReports() {
  const t = useTranslations("mobile.pages.parentReports");
  const errorText = useErrorText();
  const ta = useTranslations("mobile.actions");
  // Shared web catalog (parent.reports.*) — the exact labels/desc/feedback the
  // web ReportsView renders and bakes into the PDF context.
  const tw = useTranslations("parent.reports");
  const tc = useTranslations("common");
  // Multi-learner selection: shared guardian picker (AppContext-backed), no
  // first-child pinning — see components/LearnerPicker.tsx.
  const { list: learnerList, active: learner, setActiveLearnerId } = useGuardianLearners();
  const r = useData<Report[]>(
    () => (learner ? api.listReports(learner.id) : present<Report[]>([])),
    [learner?.id],
    [],
  );
  // Web parity (reports view): the page also reads mastery, IEP goals and recent
  // lesson runs — they summarise the evidence AND fill the report body/preview.
  const mastery = useData<MasteryMap | undefined>(
    () => (learner ? api.getMasteryMap(learner.id) : present<MasteryMap | undefined>(undefined)),
    [learner?.id],
    undefined as never,
  );
  const iep = useData<IEP | undefined>(
    () => (learner ? api.getIEPForLearner(learner.id) : present<IEP | undefined>(undefined)),
    [learner?.id],
    undefined as never,
  );
  const runs = useData<LessonRun[]>(
    () => (learner ? api.listLessonRuns(learner.id) : present<LessonRun[]>([])),
    [learner?.id],
    [],
  );
  const summaryBits = [
    mastery.status === "success" && mastery.data?.overallPct != null ? t("masterySummary", { pct: mastery.data.overallPct }) : null,
    iep.status === "success" && iep.data?.goals?.length ? t("iepGoalsSummary", { count: iep.data.goals.length }) : null,
    runs.status === "success" && runs.data?.length ? t("recentLessonsSummary", { count: runs.data.length }) : null,
  ].filter(Boolean);

  const [preview, setPreview] = React.useState<{ title: string; lines: string[] } | null>(null);
  const [sharingId, setSharingId] = React.useState<string | null>(null);
  const [shareNote, setShareNote] = React.useState<ShareNote>(null);
  const [requesting, setRequesting] = React.useState(false);
  const [requestNote, setRequestNote] = React.useState<RequestNote>(null);

  // Clear preview and transient status whenever the parent switches learners
  // so one child's cached report never remains visible under another child.
  React.useEffect(() => {
    setPreview(null);
    setShareNote(null);
    setRequestNote(null);
  }, [learner?.id]);

  const linesFor = (rep: Report) =>
    buildParentReportLines(rep, {
      name: learner?.firstName ?? tc("aLearner"),
      typeLabel: t(typeLabel[rep.type]),
      typeDesc: tw(`reportDesc.${rep.type}`),
      generatedLabel: tw("generated"),
      masteryUnavailableLabel: tw("pdf.masteryUnavailable"),
      iepUnavailableLabel: tw("pdf.iepUnavailable"),
      mastery: mastery.status === "success" ? mastery.data : undefined,
      iep: iep.status === "success" ? iep.data : undefined,
      lessons: runs.status === "success" ? runs.data : undefined,
    });

  const onPreview = (rep: Report) => {
    setShareNote(null);
    setPreview({ title: rep.title, lines: linesFor(rep) });
  };

  const onShare = async (rep: Report) => {
    if (sharingId) return;
    setSharingId(rep.id);
    setShareNote(null);
    const outcome = await shareReportPdf(pdfFilename(rep.title), rep.title, linesFor(rep));
    // Honest status: only claimed AFTER the file write + share sheet resolved.
    setShareNote(outcome.ok ? { reportId: rep.id, kind: outcome.kind } : { reportId: rep.id, kind: "error" });
    setSharingId(null);
  };

  // Web parity: "Request custom report" opens a REAL support ticket via
  // family-svc; "Requested" renders only on the server's success envelope.
  const onRequestCustom = async () => {
    if (!learner || requesting) return;
    setRequesting(true);
    setRequestNote(null);
    const res = await api.requestReport(learner.id, "custom");
    if (res.status === "success") {
      setRequestNote({ kind: "ok" });
    } else {
      setRequestNote({ kind: "error", text: errorText(res.error, t("requestFailed")) });
    }
    setRequesting(false);
  };

  const shareNoteText = (n: NonNullable<ShareNote>) =>
    n.kind === "pdf" ? t("sharedPdf") : n.kind === "text" ? t("sharedText") : t("shareFailed");

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{learner ? t("reportsFor", { name: learner.firstName }) : t("generatedReports")}</Text>
      <LearnerSwitcher list={learnerList} activeId={learner?.id} onPick={setActiveLearnerId} />
      {summaryBits.length ? <Text style={s.strip}>{summaryBits.join(" · ")}</Text> : null}
      <View
        testID="mobile-iep-cadence-note"
        style={{
          marginTop: 8,
          marginBottom: 10,
          padding: 12,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: C.border,
          backgroundColor: C.card,
        }}
      >
        <Text style={{ fontFamily: FONT.body, fontSize: 12.5, fontWeight: "700", color: C.ink }}>
          IEP progress reports: monthly on Aivo Pro · weekly on Aivo Premium
        </Text>
        <Text style={{ fontFamily: FONT.body, fontSize: 11.5, color: C.muted, marginTop: 3, lineHeight: 16 }}>
          Supplements your child&apos;s official school IEP; does not replace school IEP team decisions.
        </Text>
      </View>
      <OptionalReadState result={mastery} />
      <OptionalReadState result={iep} />
      <OptionalReadState result={runs} />
      <ParentResultBoundary<Report[]> result={r} isEmpty={(d) => !d || d.length === 0}>
        {(reports) => (
          <View style={{ gap: 10 }}>
            {reports.map((rep) => (
              <ParentCard key={rep.id}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.repTitle} numberOfLines={2}>{rep.title}</Text>
                    <Text style={s.repMeta}>{t("generated", { date: fmtDate(rep.generatedAt) })}</Text>
                  </View>
                  <Tag label={t(typeLabel[rep.type])} tone={typeTone[rep.type]} />
                </View>
                <View style={s.actionRow}>
                  <Pressable
                    onPress={() => onPreview(rep)}
                    accessibilityRole="button"
                    accessibilityLabel={`${tw("view")} — ${rep.title}`}
                    style={({ pressed }) => [s.actionBtn, pressed && s.pressed]}
                  >
                    <Text style={s.actionText}>{tw("view")}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void onShare(rep)}
                    disabled={sharingId !== null}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: sharingId !== null, busy: sharingId === rep.id }}
                    accessibilityLabel={`${t("share")} — ${rep.title}`}
                    style={({ pressed }) => [s.actionBtn, s.actionBtnPrimary, (pressed || sharingId === rep.id) && s.pressed]}
                  >
                    <Text style={[s.actionText, s.actionTextPrimary]}>
                      {sharingId === rep.id ? t("sharing") : t("share")}
                    </Text>
                  </Pressable>
                </View>
                {shareNote && shareNote.reportId === rep.id ? (
                  <Text
                    accessibilityLiveRegion="polite"
                    style={[s.note, shareNote.kind === "error" ? s.noteError : s.noteOk]}
                  >
                    {shareNoteText(shareNote)}
                  </Text>
                ) : null}
              </ParentCard>
            ))}
          </View>
        )}
      </ParentResultBoundary>

      {/* Custom-report CTA — web parity (ReportsView requestCustom). */}
      <ParentCard style={{ marginTop: 14 }}>
        <Text style={s.customTitle}>{tw("customTitle")}</Text>
        <Text style={s.customBody}>{tw("customBody")}</Text>
        <Pressable
          onPress={() => void onRequestCustom()}
          disabled={requesting || !learner}
          accessibilityRole="button"
          accessibilityState={{ disabled: requesting || !learner, busy: requesting }}
          style={({ pressed }) => [s.actionBtn, s.actionBtnPrimary, { alignSelf: "flex-start", marginTop: 10 }, (pressed || requesting) && s.pressed]}
        >
          <Text style={[s.actionText, s.actionTextPrimary]}>
            {requesting ? t("requestingCustom") : tw("requestCustom")}
          </Text>
        </Pressable>
        {requestNote ? (
          <Text
            accessibilityLiveRegion="polite"
            style={[s.note, requestNote.kind === "error" ? s.noteError : s.noteOk]}
          >
            {requestNote.kind === "ok" ? tw("requested") : requestNote.text}
          </Text>
        ) : null}
      </ParentCard>

      {/* In-screen preview sheet — the same lines the shared/downloaded PDF carries. */}
      <Modal visible={preview !== null} transparent animationType="slide" onRequestClose={() => setPreview(null)}>
        <View style={s.backdrop}>
          <View style={s.sheet}>
            <Text style={s.sheetTitle} numberOfLines={2}>{preview?.title}</Text>
            <ScrollView style={{ maxHeight: 380 }}>
              {(preview?.lines ?? []).map((line, i) => (
                <Text key={i} style={s.line}>{line || " "}</Text>
              ))}
            </ScrollView>
            <Pressable
              onPress={() => setPreview(null)}
              accessibilityRole="button"
              accessibilityLabel={ta("close")}
              style={({ pressed }) => [s.closeBtn, pressed && s.pressed]}
            >
              <Text style={s.closeText}>{ta("close")}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function OptionalReadState<T>({ result }: { result: ParentResult<T> }) {
  if (result.status !== "error") return null;
  const state = resultState(result);
  const code = String(result.error?.code ?? "").toUpperCase();
  const expiredSession = ["401", "SVC_401"].includes(code);
  const kind = state.kind === "error" && !expiredSession ? "unavailable" : state.kind ?? "unavailable";
  return (
    <View>
      {state.connection
        ? <MobileConnectionBanner {...state.connection} />
        : <ParentResultPanel kind={kind} onRetry={state.onRetry} />}
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading,  fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 14, color: C.muted, marginBottom: 14 },
  strip: { fontSize: 12, color: C.actionBg, fontFamily: FONT.adultBold, marginTop: -8, marginBottom: 12 },
  repTitle: { fontFamily: FONT.headingMd,  fontSize: 14, color: C.ink },
  repMeta: { fontSize: 12, color: C.muted, marginTop: 3 },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  actionBtn: {
    borderWidth: 1, borderColor: C.border, borderRadius: 8, paddingHorizontal: 16,
    minHeight: TARGET.min, alignItems: "center", justifyContent: "center", backgroundColor: C.card,
  },
  actionBtnPrimary: { backgroundColor: C.actionBg, borderColor: C.actionBg },
  actionText: { fontFamily: FONT.adultExtraBold, fontSize: 12, color: C.actionBg },
  actionTextPrimary: { color: C.actionFg },
  pressed: { opacity: 0.85 },
  note: { fontSize: 12, fontFamily: FONT.adultBold, marginTop: 9 },
  noteOk: { color: C.successInkGreen },
  noteError: { color: C.dangerInk },
  customTitle: { fontFamily: FONT.headingMd,  fontSize: 14, color: C.ink },
  customBody: { fontSize: 12, color: C.muted, marginTop: 3, lineHeight: 18 },
  // Same compositing scrim the other bottom sheets use (TeacherGradebook /
  // TeacherQuizzes) — an overlay value, not a brand colour token.
  backdrop: { flex: 1, backgroundColor: "rgba(20,16,40,0.4)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: C.card, borderTopLeftRadius: 8, borderTopRightRadius: 8,
    padding: 20, paddingBottom: 28,
  },
  sheetTitle: { fontFamily: FONT.heading,  fontSize: 18, color: C.ink, marginBottom: 10 },
  line: { fontSize: 12, color: C.ink2, lineHeight: 20, fontVariant: ["tabular-nums"] },
  closeBtn: { marginTop: 14, alignItems: "center", justifyContent: "center", minHeight: TARGET.min, borderRadius: 8, borderWidth: 1, borderColor: C.border },
  closeText: { fontFamily: FONT.adultExtraBold, fontSize: 14, color: C.ink },
});
