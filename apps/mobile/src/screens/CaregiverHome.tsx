import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, LearnerEngagement, MasteryMap } from "@mobile/shared";
import type { ActivityEvent, Conversation, HomeworkAssignment, Session, Report, IEP } from "@/lib/contracts/types";
import type { NotificationPreferences } from "@/lib/api";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { Card } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";

const CHEERS = [
  { label: "Great job!", bg: "#FEF3C7" },
  { label: "Keep going!", bg: "#E0E7FF" },
  { label: "So proud!", bg: "#FCE7F3" },
  { label: "Love you!", bg: "#FEE2E2" },
];

const activityIcon = (kind: ActivityEvent["kind"]) =>
  kind === "lesson" ? "Book" :
  kind === "mastery" ? "Star" :
  kind === "message" ? "Msg" :
  kind === "streak" ? "Run" :
  kind === "iep" ? "IEP" :
  "AI";

export function CaregiverHome({ tablet }: { tablet?: boolean }) {
  const { currentUser } = useApp();
  const tc = useTranslations("common");
  const caregiverId = currentUser?.userId ?? "sarah";
  const learners = useData<Learner[]>(() => api.listLearnersForParent(caregiverId), [caregiverId], []);
  // Active-learner (tenant) selection for caregivers who support more than one
  // learner. The list is already access-scoped server-side; per-learner reads are
  // re-authorized by the backend, so switching is purely which learner is in view.
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const list = learners.data ?? [];
  const learnerId = activeId ?? list[0]?.id ?? "liam";
  const learner = useData<Learner | undefined>(() => api.getLearner(learnerId), [learnerId], undefined);
  const engagement = useData<LearnerEngagement>(() => api.getLearnerEngagement(learnerId), [learnerId], undefined as never);
  const mastery = useData<MasteryMap>(() => api.getMasteryMap(learnerId), [learnerId], undefined as never);
  const activity = useData<ActivityEvent[]>(() => api.getActivityFeed(learnerId), [learnerId], []);
  const conversations = useData<Conversation[]>(() => api.listConversations(), [], []);
  // Care-team parity with web /caregiver: the same homework / sessions / reports
  // / IEP reads the web learner page shows, surfaced as compact summaries here.
  const homework = useData<HomeworkAssignment[]>(() => api.listHomework(learnerId), [learnerId], []);
  const sessions = useData<Session[]>(() => api.listSessions(learnerId), [learnerId], []);
  const reports = useData<Report[]>(() => api.listReports(learnerId), [learnerId], []);
  const iep = useData<IEP>(() => api.getIEPForLearner(learnerId), [learnerId], undefined as never);
  const notifPrefs = useData<NotificationPreferences>(() => api.getNotificationPreferences(caregiverId), [caregiverId], undefined as never);
  const [sent, setSent] = React.useState<Set<string>>(new Set());
  const [banner, setBanner] = React.useState<string | null>(null);
  const timers = React.useRef<ReturnType<typeof setTimeout>[]>([]);

  React.useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);

  const name = learner.data?.firstName ?? tc("aLearner");
  const e = engagement.data;
  const kpis = [
    { label: "Day streak", value: String(e?.currentStreakDays ?? 0), color: C.primary },
    { label: "Lessons today", value: String(e?.lessonsToday ?? 0), color: C.teal },
    { label: "Stars earned", value: String(e?.stars ?? 0), color: C.amber },
    { label: "Reading mastery", value: `${mastery.data?.overallPct ?? 0}%`, color: C.blue },
  ];

  const cheer = async (label: string) => {
    if (sent.has(label)) return;
    const firstThread = conversations.data?.[0];
    if (!firstThread) {
      setBanner("No care-team conversation is available yet.");
      return;
    }
    const res = await api.sendMessage(firstThread.id, label);
    if (res.status === "success") {
      setSent((s) => new Set(s).add(label));
      setBanner(`Sent "${label}" to ${name}.`);
      timers.current.push(setTimeout(() => setSent((s) => { const n = new Set(s); n.delete(label); return n; }), 2000));
    } else {
      setBanner(res.error?.message ?? "Could not send encouragement.");
    }
  };

  return (
    <View>
      <LinearGradient colors={["#FFF7ED", "#FAF5FF"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
        <Text style={s.hi}>Hi there</Text>
        <Text style={s.heroTitle}>Here's how {name} is doing.</Text>
        <Text style={s.heroSub}>You can follow {name}'s progress and cheer them on. Shared access is enforced by the backend.</Text>
      </LinearGradient>

      {list.length > 1 ? (
        <View style={s.switchRow} accessibilityRole="tablist">
          {list.map((l) => {
            const active = l.id === learnerId;
            return (
              <Pressable
                key={l.id}
                onPress={() => setActiveId(l.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[s.switchChip, active && s.switchChipActive]}
              >
                <Text style={[s.switchChipText, active && s.switchChipTextActive]}>{l.firstName ?? "Learner"}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>{banner}</Text></View> : null}

      <Text style={s.section}>{name.toUpperCase()} AT A GLANCE</Text>
      <View style={s.kpiRow}>
        {kpis.map((k) => (
          <View key={k.label} style={[s.kpi, tablet && { flexBasis: "22%" }]}>
            <Text style={s.kpiLabel}>{k.label}</Text>
            <Text style={[s.kpiValue, { color: k.color }]}>{k.value}</Text>
          </View>
        ))}
      </View>

      <Card style={{ marginTop: 14 }}>
        <View style={s.liveHead}>
          <Text style={s.cardHead}>Live updates</Text>
          <View style={s.liveDot}><View style={s.dot} /><Text style={s.liveText}>Live</Text></View>
        </View>
        {(activity.data ?? []).slice(0, 5).map((u, i, list) => (
          <View key={u.id} style={[s.update, i < list.length - 1 && s.divider]}>
            <View style={s.activityIcon}><Text style={s.activityIconText}>{activityIcon(u.kind)}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={s.updateText}>{u.text}</Text>
              <Text style={s.updateWhen}>{new Date(u.occurredAt).toLocaleString()}</Text>
            </View>
          </View>
        ))}
        {activity.status === "success" && !(activity.data ?? []).length ? <Text style={s.updateWhen}>No recent activity yet.</Text> : null}
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Text style={s.cardHead}>Homework</Text>
        {(homework.data ?? []).length === 0 ? (
          <Text style={s.updateWhen}>No homework right now.</Text>
        ) : (homework.data ?? []).slice(0, 3).map((h, i, l) => (
          <View key={h.id} style={[s.update, i < l.length - 1 && s.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={s.updateText}>{h.subject}</Text>
              <Text style={s.updateWhen}>{h.problemCount} problems · {h.status}</Text>
            </View>
          </View>
        ))}
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Text style={s.cardHead}>Upcoming sessions</Text>
        {(sessions.data ?? []).length === 0 ? (
          <Text style={s.updateWhen}>No sessions scheduled.</Text>
        ) : (sessions.data ?? []).slice(0, 3).map((ss, i, l) => (
          <View key={ss.id} style={[s.update, i < l.length - 1 && s.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={s.updateText}>{ss.title}</Text>
              <Text style={s.updateWhen}>{new Date(ss.startsAt).toLocaleString()}</Text>
            </View>
          </View>
        ))}
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Text style={s.cardHead}>IEP goals</Text>
        {iep.data && iep.data.goals.length ? (
          <>
            <Text style={s.updateText}>
              {iep.data.goals.filter((g) => g.status === "on_track").length} of {iep.data.goals.length} on track
            </Text>
            {iep.data.goals.slice(0, 2).map((g) => (
              <View key={g.id} style={s.update}>
                <View style={{ flex: 1 }}>
                  <Text style={s.updateText}>{g.title}</Text>
                  <Text style={s.updateWhen}>{g.progressPct}% · {g.status.replace("_", " ")}</Text>
                </View>
              </View>
            ))}
          </>
        ) : (
          <Text style={s.updateWhen}>No IEP on file.</Text>
        )}
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Text style={s.cardHead}>Reports</Text>
        {(reports.data ?? []).length === 0 ? (
          <Text style={s.updateWhen}>No reports yet.</Text>
        ) : (reports.data ?? []).slice(0, 3).map((rp, i, l) => (
          <View key={rp.id} style={[s.update, i < l.length - 1 && s.divider]}>
            <View style={{ flex: 1 }}>
              <Text style={s.updateText}>{rp.title}</Text>
              <Text style={s.updateWhen}>{rp.type} · {new Date(rp.generatedAt).toLocaleDateString()}</Text>
            </View>
          </View>
        ))}
        {notifPrefs.data ? (
          <Text style={[s.updateWhen, { marginTop: 8 }]}>
            Notifications: {notifPrefs.data.email?.enabled ? "email updates on" : "email updates off"}
          </Text>
        ) : null}
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Text style={s.cardHead}>Send encouragement</Text>
        <Text style={s.cardSub}>A little cheer goes a long way.</Text>
        <View style={s.cheers}>
          {CHEERS.map((c) => {
            const isSent = sent.has(c.label);
            return (
              <Pressable
                key={c.label}
                onPress={() => void cheer(c.label)}
                disabled={isSent}
                style={[s.cheer, { backgroundColor: c.bg }, isSent && s.cheerSent]}
                accessibilityRole="button"
                accessibilityState={{ disabled: isSent }}
                accessibilityLabel={isSent ? `${c.label} sent` : `Send ${c.label}`}
              >
                <Text style={s.cheerText}>{isSent ? "Sent" : c.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <View style={s.note}>
        <Text style={s.noteText}>Caregiver access: progress and messages are shared by the parent. Account and billing stay with the parent.</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  hero: { borderRadius: RADIUS.card, padding: 20, marginBottom: 14 },
  hi: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 15, color: C.ink2 },
  heroTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.ink, marginTop: 4 },
  heroSub: { fontSize: 13.5, color: C.muted, marginTop: 6, lineHeight: 19, fontFamily: FONT.body },
  switchRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  switchChip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  switchChipActive: { borderColor: C.primary, backgroundColor: C.primaryWash2 },
  switchChipText: { fontWeight: "800", fontSize: 13, color: C.muted },
  switchChipTextActive: { color: C.primary },
  banner: { backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#C7F0DF", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  section: { fontSize: 11, fontWeight: "800", color: C.slateMutedLight, letterSpacing: 0.8, marginBottom: 10 },
  kpiRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpi: { flexGrow: 1, flexBasis: "47%", backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 14, ...shadow(2) },
  kpiLabel: { fontSize: 11.5, fontWeight: "800", color: C.muted },
  kpiValue: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, marginTop: 3 },
  cardHead: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink },
  cardSub: { fontSize: 13, color: C.muted, marginTop: 2, marginBottom: 10, fontFamily: FONT.body },
  liveHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6 },
  liveDot: { flexDirection: "row", alignItems: "center", gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: C.teal },
  liveText: { fontSize: 12, fontWeight: "800", color: C.teal },
  update: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 11 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.divider },
  activityIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center" },
  activityIconText: { color: C.primary, fontSize: 10.5, fontWeight: "900" },
  updateText: { fontSize: 14, color: C.ink2, fontWeight: "700" },
  updateWhen: { fontSize: 11.5, color: C.muted, marginTop: 1 },
  cheers: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  cheer: { flexGrow: 1, flexBasis: "45%", alignItems: "center", justifyContent: "center", borderRadius: RADIUS.md, paddingVertical: 14 },
  cheerSent: { opacity: 0.65 },
  cheerText: { fontWeight: "800", fontSize: 14, color: C.ink2 },
  note: { backgroundColor: "#FFF7ED", borderRadius: RADIUS.md, padding: 13, marginTop: 16 },
  noteText: { fontSize: 12.5, color: "#B45309", fontWeight: "600", lineHeight: 18 },
});
