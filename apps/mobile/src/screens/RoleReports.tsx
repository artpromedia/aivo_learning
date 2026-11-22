import * as React from "react";
import { View, Pressable, Modal, ScrollView, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, TARGET, SPACE } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Kpi, Report, MasteryMap, IEP, Session, TeacherReportData } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { formatDate } from "@/lib/time";
import { shareReportPdf } from "@mobile/lib/reportFile";

import { MobileCard } from "@mobile/components/mobile-foundation";
import { UnavailableValue, StatusBadge, ResultState } from "@mobile/components/mobile-staff-caregiver";
import { KpiStrip } from "@mobile/components/RoleBits";

import { LearnerSwitcher, ScopeGate, useGuardianLearners } from "@mobile/components/LearnerPicker";

const reportTone: Record<Report["type"], "ok" | "warn" | "info"> = {
  progress: "ok", iep: "info", subject: "info", therapy: "ok", assessment: "warn",
};

/** Web-parity filename: same slug rule the web reports pages pass downloadPdf. */
const pdfFilename = (title: string) => `${title.replace(/\s+/g, "-").toLowerCase()}.pdf`;

/**
 * Teacher report body — mirrors the web teacher reports page's "view" handler
 * (apps/web/src/app/teacher/reports/page.tsx): the REAL per-learner report
 * content (mastery + per-goal IEP progress), never synthesised title/date
 * strings. The English section labels are the literal PDF body web produces.
 */
function teacherReportLines(d: TeacherReportData): string[] {
  const masteryLine = typeof d.masteryPct === "number" && Number.isFinite(d.masteryPct)
    ? `Overall mastery: ${d.masteryPct}%`
    : "";
  const goalLines = d.goals.map((g) => {
    const progress = typeof g.progress === "number" && Number.isFinite(g.progress)
      ? ` - ${g.progress}%`
      : "";
    return `- [${g.domain}] ${g.goal}${progress} (${g.status})`;
  });
  return [
    `Student: ${d.learnerName}`,
    d.gradeLevel?.trim() ? `Grade: ${d.gradeLevel.trim()}` : "",
    masteryLine,
    d.generatedAt && Number.isFinite(Date.parse(d.generatedAt)) ? `Generated: ${formatDate(d.generatedAt)}` : "",
    "",
    d.goals.length > 0 ? "IEP goals:" : "No IEP goals on file.",
    ...goalLines,
  ].filter(Boolean);
}

type ShareNote = { reportId: string; kind: "pdf" | "text" | "error" | "denied"; text?: string } | null;
type Preview = { title: string; lines: string[] } | null;

/** Per-report action row + status note + preview sheet, shared by all three
 *  role branches below (the branches differ only in how lines are produced). */
function ReportActionList({
  reports,
  viewLabel,
  typeLabel,
  onView,
  onShare,
  busyId,
  note,
  noteText,
}: {
  reports: Report[];
  viewLabel: string;
  typeLabel: (r: Report) => string;
  onView: (r: Report) => void;
  onShare: (r: Report) => void;
  busyId: string | null;
  note: ShareNote;
  noteText: (n: NonNullable<ShareNote>) => string;
}) {
  const t = useTranslations("mobile.pages.roleReports");
  const tb = useTranslations("mobile.components.roleBits");
  return (
    <View style={{ gap: SPACE.sm }}>
      {reports.map((rep) => (
        <MobileCard key={rep.id}>
          <View style={s.row}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.name} numberOfLines={2}>{rep.title}</Text>
              <Text style={s.meta}>{tb("generated", { date: new Date(rep.generatedAt).toDateString() })}</Text>
            </View>
            <StatusBadge label={typeLabel(rep)} tone={reportTone[rep.type]} />
          </View>
          <View style={s.actionRow}>
            <Pressable
              onPress={() => onView(rep)}
              disabled={busyId !== null}
              accessibilityRole="button"
              accessibilityState={{ disabled: busyId !== null, busy: busyId === rep.id }}
              accessibilityLabel={`${viewLabel} — ${rep.title}`}
              style={({ pressed }) => [s.actionBtn, (pressed || busyId === rep.id) && s.pressed]}
            >
              <Text style={s.actionText}>{viewLabel}</Text>
            </Pressable>
            <Pressable
              onPress={() => onShare(rep)}
              disabled={busyId !== null}
              accessibilityRole="button"
              accessibilityState={{ disabled: busyId !== null, busy: busyId === rep.id }}
              accessibilityLabel={`${t("share")} — ${rep.title}`}
              style={({ pressed }) => [s.actionBtn, s.actionBtnPrimary, (pressed || busyId === rep.id) && s.pressed]}
            >
              <Text style={[s.actionText, s.actionTextPrimary]}>
                {busyId === rep.id ? t("sharing") : t("share")}
              </Text>
            </Pressable>
          </View>
          {note && note.reportId === rep.id ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[s.note, note.kind === "error" || note.kind === "denied" ? s.noteError : s.noteOk]}
            >
              {noteText(note)}
            </Text>
          ) : null}
        </MobileCard>
      ))}
    </View>
  );
}

/** Bottom-sheet preview of the exact lines the shared PDF carries. */
function PreviewSheet({ preview, onClose }: { preview: Preview; onClose: () => void }) {
  const ta = useTranslations("mobile.actions");
  return (
    <Modal visible={preview !== null} transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.sheet}>
          <Text style={s.sheetTitle} numberOfLines={2}>{preview?.title}</Text>
          <ScrollView style={{ maxHeight: 380 }}>
            {(preview?.lines ?? []).map((line, i) => (
              <Text key={i} style={s.line}>{line || " "}</Text>
            ))}
          </ScrollView>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={ta("close")}
            style={({ pressed }) => [s.closeBtn, pressed && s.pressed]}
          >
            <Text style={s.closeText}>{ta("close")}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

/**
 * Teacher / therapist / caregiver reports — REAL, role-conditional reads that
 * mirror each web reports route:
 *   • teacher   → getTeacherReportKpis + listTeacherReports, and getTeacherReportData
 *                 for the first report (web pulls it on "view" to build the PDF);
 *                 the per-row View/Share actions fetch getTeacherReportData for
 *                 the EXACT tapped row's learner (web parity — error → honest
 *                 message, never a fake PDF).
 *   • therapist → listTherapistReports; preview/share built from the listed
 *                 row's real fields (web therapist reports page parity).
 *   • caregiver → CaregiverReportsView below: the CANONICAL shared resolver
 *                 (useGuardianLearners — accepted grants only, explicit
 *                 multi-grant selection via LearnerSwitcher, live effective-
 *                 permission rechecks per active learner). No silent
 *                 first-grant pin (PR3-P1-07).
 */
export function RoleReports() {
  const t = useTranslations("mobile.pages.roleReports");
  const errorText = useErrorText();
  // Shared web catalogs — the same per-role type/desc labels the web pages render.
  const tt = useTranslations("teacher.reports");
  const tp = useTranslations("therapist.reports");
  const { role, currentUser } = useApp();
  const isTeacher = role === "teacher";
  const isCaregiver = role === "caregiver";
  // Real authenticated identity — never an empty-string user id or a synthetic
  // `"family"` tenant (RS-P1-04). Tenant is optional here (only the therapist
  // branch needs it), so read it or null and gate that read on its presence.
  const tid = currentUser?.tenantId ?? null;

  const kpis = useData<Kpi[]>(() => (isTeacher ? api.getTeacherReportKpis() : present<Kpi[]>([])), [isTeacher], []);
  const reports = useData<Report[]>(
    () => (isTeacher ? api.listTeacherReports() : !isCaregiver && tid ? api.listTherapistReports(tid) : present<Report[]>([])),
    [tid, isTeacher, isCaregiver],
    [],
  );

  // Teacher: mirror the web "view" action's data read for the first report so the
  // full report payload (mastery + per-goal IEP progress) is loaded, not just the
  // list row. Keyed on the first report's learnerId once the list resolves.
  const firstReportLearner = reports.data?.[0]?.learnerId ?? "";
  const reportData = useData<Awaited<ReturnType<typeof api.getTeacherReportData>>["data"]>(
    () => (isTeacher && firstReportLearner ? api.getTeacherReportData(firstReportLearner) : present<Awaited<ReturnType<typeof api.getTeacherReportData>>["data"]>(undefined)),
    [isTeacher, firstReportLearner],
    undefined as never,
  );

  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<ShareNote>(null);
  const [preview, setPreview] = React.useState<Preview>(null);

  // Therapist lines come from the listed row's real fields — the same three
  // lines the web therapist reports page bakes into its PDF (the "Generated"
  // prefix is the literal English PDF body web produces).
  const therapistLines = (rep: Report) => [
    tp(`reportType.${rep.type}`),
    tp(`reportDesc.${rep.type}`),
    `Generated ${formatDate(rep.generatedAt)}`,
  ];

  // Teacher: fetch the tapped ROW's real report data (never the first row's).
  const fetchTeacherLines = async (rep: Report): Promise<string[] | null> => {
    const res = await api.getTeacherReportData(rep.learnerId);
    if (res.status !== "success" || !res.data) {
      // Honest failure — web parity: no fake PDF from synthesised strings.
      setNote({ reportId: rep.id, kind: "error", text: errorText(res.error, t("reportDataError")) });
      return null;
    }
    return teacherReportLines(res.data);
  };

  const onView = async (rep: Report) => {
    if (busyId) return;
    setBusyId(rep.id);
    setNote(null);
    const lines = isTeacher ? await fetchTeacherLines(rep) : therapistLines(rep);
    setBusyId(null);
    if (lines) setPreview({ title: rep.title, lines });
  };

  const onShare = async (rep: Report) => {
    if (busyId) return;
    setBusyId(rep.id);
    setNote(null);
    const lines = isTeacher ? await fetchTeacherLines(rep) : therapistLines(rep);
    if (!lines) { setBusyId(null); return; }
    const outcome = await shareReportPdf(pdfFilename(rep.title), rep.title, lines);
    // Honest status: only claimed AFTER the file write + share sheet resolved.
    setNote(outcome.ok ? { reportId: rep.id, kind: outcome.kind } : { reportId: rep.id, kind: "error" });
    setBusyId(null);
  };

  const noteText = (n: NonNullable<ShareNote>) =>
    n.kind === "pdf" ? t("sharedPdf")
      : n.kind === "text" ? t("sharedText")
      : n.text ?? t("shareFailed");

  if (isCaregiver) return <CaregiverReportsView />;

  const scope = isTeacher ? t("scopeClass") : t("scopeCaseload");
  const teacherMasteryPct = reportData.data?.masteryPct;
  const teacherDetail = isTeacher && typeof teacherMasteryPct === "number" && Number.isFinite(teacherMasteryPct)
    ? t("topReport", { name: reportData.data?.learnerName ?? "", pct: teacherMasteryPct })
    : null;

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub", { scope })}</Text>
      {teacherDetail ? <Text style={s.strip}>{teacherDetail}</Text> : null}
      {isTeacher ? <ResultState<Kpi[]> r={kpis} isEmpty={(d) => !d || d.length === 0}>{(k) => <KpiStrip kpis={k} />}</ResultState> : null}
      <ResultState<Report[]> r={reports} isEmpty={(d) => !d || d.length === 0}>
        {(list) => (
          <ReportActionList
            reports={list}
            viewLabel={isTeacher ? tt("view") : tp("view")}
            typeLabel={(rep) => (isTeacher ? tt(`reportType.${rep.type}`) : tp(`reportType.${rep.type}`))}
            onView={(rep) => void onView(rep)}
            onShare={(rep) => void onShare(rep)}
            busyId={busyId}
            note={note}
            noteText={noteText}
          />
        )}
      </ResultState>
      <PreviewSheet preview={preview} onClose={() => setPreview(null)} />
    </View>
  );
}

/**
 * Caregiver reports — the shared caregiver surface. Learners come from the
 * caregiver's ACCEPTED access grants via the canonical resolver
 * (useGuardianLearners): a single grant auto-selects, MULTIPLE grants require
 * an explicit LearnerSwitcher pick — never an implicit first grant — and effective
 * permissions are re-read for the active learner so each domain read below is
 * gated on the caregiver's REAL permission for THAT learner. Stale in-flight
 * responses are dropped by useData when the selection changes, and a
 * revoked/suspended grant stops resolving server-side.
 */
function CaregiverReportsView() {
  const t = useTranslations("mobile.pages.roleReports");
  const tb = useTranslations("mobile.components.roleBits");
  const tc = useTranslations("common");
  const stateT = useTranslations("mobile.states");
  const userId = useSessionUserId();
  const { scope, list, active, activeId, setActiveLearnerId, can, mustChoose, noAccess, loading, permitted } =
    useGuardianLearners({ permission: "caregiver.reports.view" });
  const learnerId = active?.id ?? "";
  const canReports = can("caregiver.reports.view");
  const canProgress = can("caregiver.progress.view");
  const canAssignments = can("caregiver.assignments.view");
  const canGoals = can("caregiver.goals.view");
  const canSchedule = can("caregiver.schedule.view");
  const canNotifications = can("caregiver.notifications.receive");
  // Render-time gate for the download/share action (web CaregiverViews parity:
  // the button exists only with caregiver.reports.download) — re-checked again
  // INSIDE the handler because a grant can be revoked mid-session.
  const canDownload = can("caregiver.reports.download");

  // CGV-03: every domain read is keyed on the ACTIVE learner and gated on the
  // caregiver's real permission for that domain, so a narrowed or suspended
  // grant stops the call before it is made.
  const reports = useData<Report[]>(
    () => (learnerId && canReports ? api.listReports(learnerId) : present<Report[]>([])),
    [learnerId, canReports],
    [],
  );
  const mastery = useData<MasteryMap | undefined>(
    () => (learnerId && canProgress ? api.getMasteryMap(learnerId) : present<MasteryMap | undefined>(undefined)),
    [learnerId, canProgress],
    undefined as never,
  );
  const homework = useData<NonNullable<Awaited<ReturnType<typeof api.listHomework>>["data"]>>(
    () => (learnerId && canAssignments ? api.listHomework(learnerId) : present<NonNullable<Awaited<ReturnType<typeof api.listHomework>>["data"]>>([])),
    [learnerId, canAssignments],
    [],
  );
  const iep = useData<IEP | undefined>(
    () => (learnerId && canGoals ? api.getIEPForLearner(learnerId) : present<IEP | undefined>(undefined)),
    [learnerId, canGoals],
    undefined as never,
  );
  const sessions = useData<Session[]>(
    () => (learnerId && canSchedule ? api.listSessions(learnerId) : present<Session[]>([])),
    [learnerId, canSchedule],
    [],
  );
  const prefs = useData<Awaited<ReturnType<typeof api.getNotificationPreferences>>["data"]>(
    () => (userId && canNotifications ? api.getNotificationPreferences(userId) : present<Awaited<ReturnType<typeof api.getNotificationPreferences>>["data"]>(undefined)),
    [userId, canNotifications],
    undefined as never,
  );

  const bits = [
    typeof mastery.data?.overallPct === "number" && Number.isFinite(mastery.data.overallPct)
      ? t("bitMastery", { pct: mastery.data.overallPct })
      : null,
    homework.data?.length ? t("bitHomework", { count: homework.data.length }) : null,
    iep.data?.goals?.length ? t("bitGoals", { count: iep.data.goals.length }) : null,
    sessions.data?.length ? t("bitSessions", { count: sessions.data.length }) : null,
    ((prefs.data as { channels?: { email?: unknown } } | undefined)?.channels?.email ?? prefs.data?.email) ? t("bitEmailDigest") : null,
  ].filter(Boolean);
  const contextualReadUnavailable =
    [mastery, homework, iep, sessions, prefs].some((read) => read.status === "error") ||
    (canProgress && mastery.status === "success" && mastery.data == null);

  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [note, setNote] = React.useState<ShareNote>(null);

  // Caregiver report body — mirrors the web CaregiverViews ReportsContent
  // download: generated date plus the learner's REAL mastery snapshot (the
  // scope-checked getMasteryMap read this screen already performs above; the
  // English labels are the literal PDF body web produces).
  const caregiverLines = (rep: Report): string[] => {
    const lines: string[] = [rep.generatedAt ? `Generated: ${formatDate(rep.generatedAt)}` : ""].filter(Boolean);
    const m = mastery.data;
    if (typeof m?.overallPct === "number" && Number.isFinite(m.overallPct)) {
      lines.push("", `Overall mastery: ${m.overallPct}%`);
      for (const subj of m.bySubject ?? []) {
        if (typeof subj.pct === "number" && Number.isFinite(subj.pct)) {
          lines.push(`- ${subj.subject}: ${subj.pct}%`);
        }
      }
    }
    return lines;
  };

  const onDownload = async (rep: Report) => {
    if (busyId) return;
    // RE-CHECK at action time: the render-time `canDownload` only proves the
    // permission existed when the row appeared — the family can revoke the
    // grant mid-session, and the action must honour the CURRENT permission.
    if (!can("caregiver.reports.download")) {
      setNote({ reportId: rep.id, kind: "denied" });
      return;
    }
    setBusyId(rep.id);
    setNote(null);
    const outcome = await shareReportPdf(pdfFilename(String(rep.title ?? "report")), rep.title, caregiverLines(rep));
    // Honest status: only claimed AFTER the file write + share sheet resolved.
    setNote(outcome.ok ? { reportId: rep.id, kind: outcome.kind } : { reportId: rep.id, kind: "error" });
    setBusyId(null);
  };

  const noteText = (n: NonNullable<ShareNote>) =>
    n.kind === "pdf" ? t("sharedPdf")
      : n.kind === "text" ? t("sharedText")
      : n.kind === "denied" ? t("downloadDenied")
      : t("shareFailed");

  return (
    <View>
      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("caregiverSub", { name: active ? active.firstName : t("yourLearner") })}</Text>
      <LearnerSwitcher list={list} activeId={activeId} onPick={setActiveLearnerId} />
      <ScopeGate
        scope={scope}
        noAccess={noAccess}
        mustChoose={mustChoose}
        hasActive={!!active}
        permitted={permitted}
        loading={loading}
        sectionKey="reports"
      >
        {bits.length ? <Text style={s.strip}>{bits.join(" · ")}</Text> : null}
        {contextualReadUnavailable ? <UnavailableValue reason={stateT("errorBody")} /> : null}
        <ResultState<Report[]> r={reports} isEmpty={(d) => !d || d.length === 0}>
          {(items) => (
            <View style={{ gap: SPACE.sm }}>
              {items.map((rep) => (
                <MobileCard key={rep.id}>
                  <View style={s.row}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.name} numberOfLines={2}>{rep.title}</Text>
                      <Text style={s.meta}>{tb("generated", { date: formatDate(rep.generatedAt) })}</Text>
                    </View>
                  </View>
                  {canDownload ? (
                    <View style={s.actionRow}>
                      <Pressable
                        onPress={() => void onDownload(rep)}
                        disabled={busyId !== null}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: busyId !== null, busy: busyId === rep.id }}
                        accessibilityLabel={`${tc("actions.download")} — ${rep.title}`}
                        style={({ pressed }) => [s.actionBtn, s.actionBtnPrimary, (pressed || busyId === rep.id) && s.pressed]}
                      >
                        <Text style={[s.actionText, s.actionTextPrimary]}>
                          {busyId === rep.id ? t("sharing") : tc("actions.download")}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                  {note && note.reportId === rep.id ? (
                    <Text
                      accessibilityLiveRegion="polite"
                      style={[s.note, note.kind === "error" || note.kind === "denied" ? s.noteError : s.noteOk]}
                    >
                      {noteText(note)}
                    </Text>
                  ) : null}
                </MobileCard>
              ))}
            </View>
          )}
        </ResultState>
      </ScopeGate>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 14, color: C.muted, marginBottom: SPACE.md },
  strip: { fontSize: 12, color: C.primary, fontWeight: "700", marginTop: -8, marginBottom: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 11 },
  name: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 14, color: C.ink },
  meta: { fontSize: 12, color: C.muted, marginTop: 2 },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  actionBtn: {
    borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 16,
    minHeight: TARGET.min, alignItems: "center", justifyContent: "center", backgroundColor: C.card,
  },
  actionBtnPrimary: { backgroundColor: C.primary, borderColor: C.primary },
  actionText: { fontWeight: "800", fontSize: 12, color: C.primary },
  actionTextPrimary: { color: "#fff" },
  pressed: { opacity: 0.85 },
  note: { fontSize: 12, fontWeight: "700", marginTop: 9 },
  noteOk: { color: C.successInkGreen },
  noteError: { color: C.dangerInk },
  // Same compositing scrim the other bottom sheets use (TeacherGradebook /
  // TeacherQuizzes) — an overlay value, not a brand colour token.
  backdrop: { flex: 1, backgroundColor: "rgba(20,16,40,0.4)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: C.card, borderTopLeftRadius: RADIUS.card, borderTopRightRadius: RADIUS.card,
    padding: 20, paddingBottom: 28,
  },
  sheetTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 18, color: C.ink, marginBottom: SPACE.sm },
  line: { fontSize: 12, color: C.ink2, lineHeight: 20, fontVariant: ["tabular-nums"] },
  closeBtn: { marginTop: SPACE.md, alignItems: "center", justifyContent: "center", minHeight: TARGET.min, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border },
  closeText: { fontWeight: "800", fontSize: 14, color: C.ink },
});
