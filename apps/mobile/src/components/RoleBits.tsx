import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import type { Kpi, RosterStudent, Report, Session, IEPGoal, MasteryMap } from "@mobile/shared";
import { Avatar, Tag, Card } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";

const barColor = (v: number) => (v >= 75 ? C.teal : v >= 60 ? C.blue : v >= 40 ? C.amber : C.pink);
/**
 * GL-F05: `endsAt` is null when no duration was recorded (the therapist feed
 * used to assume 45 minutes for every session), so this returns null rather
 * than "Invalid Date" or a fabricated time.
 */
const time = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const h = d.getHours();
  const ap = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, "0")} ${ap}`;
};
const day = (iso: string) => new Date(iso).toDateString();

/** KPI cards (teacher/therapist dashboards). */
export function KpiStrip({ kpis }: { kpis: Kpi[] }) {
  if (!kpis.length) return null;
  return (
    <View style={s.kpiRow}>
      {kpis.map((k) => (
        <View key={k.label} style={s.kpi}>
          <Text style={s.kpiLabel}>{k.label}</Text>
          <Text style={s.kpiValue}>{k.value}</Text>
          {k.delta ? <Text style={s.kpiDelta}>{k.delta}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const masteryTone = (pct: number): "ok" | "warn" | "info" => (pct >= 75 ? "ok" : pct >= 50 ? "info" : "warn");

/**
 * The mastery tag for a roster row.
 *
 * GL-F09: this rendered `${st.masteryPct}%` from a number the service filled
 * with 0 for an unassessed learner, so a child with no evidence showed a
 * red "0%" tag beside learners genuinely measured at zero. A null value is
 * now an explicit "no evidence" tag in a neutral tone — D03: "Missing
 * evidence is never a deficit."
 */
function MasteryTag({ st }: { st: RosterStudent }) {
  const t = useTranslations("mobile.components.roleBits");
  const value = st.mastery ? st.mastery.value : st.masteryPct;
  if (value === null || value === undefined) {
    return <Tag label={t("insufficientEvidence")} tone="info" />;
  }
  const stale = st.mastery?.status === "stale";
  return (
    <Tag
      label={stale ? t("masteryStale", { pct: value }) : `${value}%`}
      tone={stale ? "info" : masteryTone(value)}
    />
  );
}

/** Roster of students/clients → tap opens the shared LearnerDetail. */
export function RosterList({ students, onOpen }: { students: RosterStudent[]; onOpen: (s: RosterStudent) => void }) {
  const t = useTranslations("mobile.components.roleBits");
  return (
    <View style={{ gap: 12 }}>
      {students.map((st) => (
        <Pressable key={st.id} onPress={() => onOpen(st)} accessibilityRole="button" accessibilityLabel={t("openLearner", { name: st.name })}>
          <Card>
            <View style={s.row}>
              <Avatar text={st.initials} bg={st.avatarColor} size={44} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={s.name} numberOfLines={1}>{st.name}</Text>
                  {st.hasIep ? <Tag label="IEP" tone="info" /> : null}
                </View>
                <Text style={s.meta} numberOfLines={1}>{st.focus} · {st.nextSession ? st.nextSession : st.lastActive}</Text>
              </View>
              <MasteryTag st={st} />
              <Icon name="chevron" size={16} color={C.muted} />
            </View>
          </Card>
        </Pressable>
      ))}
    </View>
  );
}

const reportTone: Record<Report["type"], "ok" | "warn" | "info"> = { progress: "ok", iep: "info", subject: "info", therapy: "ok", assessment: "warn" };
const reportLabel: Record<Report["type"], string> = { progress: "Progress", iep: "IEP", subject: "Subject", therapy: "Therapy", assessment: "Assessment" };

/** Generated-report cards (shared by teacher/therapist reports). */
export function ReportList({ reports }: { reports: Report[] }) {
  const t = useTranslations("mobile.components.roleBits");
  return (
    <View style={{ gap: 10 }}>
      {reports.map((r) => (
        <Card key={r.id}>
          <View style={s.row}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.name} numberOfLines={2}>{r.title}</Text>
              <Text style={s.meta}>{t("generated", { date: day(r.generatedAt) })}</Text>
            </View>
            <Tag label={reportLabel[r.type]} tone={reportTone[r.type]} />
          </View>
        </Card>
      ))}
    </View>
  );
}

const kindTone: Record<string, "ok" | "warn" | "info"> = { ai_lesson: "info", therapy: "ok", meeting: "warn", assessment: "warn" };

/** Session/agenda cards (therapist sessions). */
export function SessionList({ sessions, onOpen, focusRow }: {
  sessions: Session[];
  onOpen?: (session: Session) => void;
  /** The row a screen may move screen-reader focus to (a deep-linked session). */
  focusRow?: { id: string; ref: React.Ref<View> };
}) {
  return (
    <View style={{ gap: 10 }}>
      {sessions.map((e) => {
        const card = (
          <Card testID={`sessions-row-${e.id}`}>
            <View style={s.row}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.name} numberOfLines={1}>{e.title}</Text>
                <Text style={s.meta} numberOfLines={1}>
                  {day(e.startsAt)} · {time(e.startsAt)}
                  {time(e.endsAt) ? `–${time(e.endsAt)}` : ""}
                  {e.focus ? ` · ${e.focus}` : ""}
                </Text>
              </View>
              <Tag label={e.kind.replace("_", " ")} tone={kindTone[e.kind] ?? "info"} />
            </View>
          </Card>
        );
        return (
          <View key={e.id} testID="sessions-row">
            {onOpen && e.kind === "ai_lesson" ? (
              <Pressable ref={focusRow?.id === e.id ? focusRow.ref : undefined} onPress={() => onOpen(e)} accessibilityRole="button">
                {card}
              </Pressable>
            ) : focusRow?.id === e.id ? (
              <View ref={focusRow.ref} accessible>{card}</View>
            ) : card}
          </View>
        );
      })}
    </View>
  );
}

const goalTone: Record<IEPGoal["status"], "ok" | "warn" | "info"> = {
  on_track: "ok",
  review_due: "warn",
  completed: "info",
  // GL-F05: an unmeasured goal is not "on track" — it is unknown, and it
  // must not borrow the reassuring tone.
  unknown: "info",
};

/** IEP/therapy goal cards with a progress bar. */
export function GoalList({
  goals,
  progressLabel,
}: {
  goals: IEPGoal[];
  /**
   * Accessible name for a goal's progress bar, supplied by the screen so it
   * reads in that screen's own words. The web therapist goals page labels its
   * bar `therapist.goals.progressLabel` ("Progress on {title}"); mobile's bar
   * was a bare View with no role, label or value, so a therapist using
   * TalkBack or VoiceOver heard nothing at all where the sighted view shows a
   * measured percentage.
   */
  progressLabel?: (title: string) => string;
}) {
  const t = useTranslations("mobile.components.roleBits");
  return (
    <View style={{ gap: 12 }}>
      {goals.map((g) => (
        <Card key={g.id}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <Text style={s.goalTitle} numberOfLines={2}>{g.title}</Text>
            <Tag label={g.status.replace("_", " ")} tone={goalTone[g.status]} />
          </View>
          <Text style={s.meta}>{g.description}</Text>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 10, marginBottom: 6, gap: 8 }}>
            {/* GL-F05: progressPct === null means NOT MEASURED. Rendering 0%
                with a bar claimed a clinical measurement nobody made. */}
            <Text style={[s.pct, { color: g.progressPct === null ? C.muted : barColor(g.progressPct) }]}>
              {g.progressPct === null ? t("progressNotMeasured") : `${g.progressPct}%`}
            </Text>
            <Text style={s.meta} numberOfLines={2}>
              {g.sessionsTotal !== null
                ? t("sessionsReview", { done: g.sessionsDone, total: g.sessionsTotal, date: g.nextReview ?? "—" })
                : g.nextReview
                  ? t("sessionsWorkedReview", { done: g.sessionsDone, date: g.nextReview })
                  : t("sessionsWorked", { done: g.sessionsDone })}
            </Text>
          </View>
          {g.progressPct !== null && (
            <View
              style={s.track}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={progressLabel?.(g.title)}
              accessibilityValue={{ min: 0, max: 100, now: g.progressPct }}
            >
              <View style={[s.fill, { width: `${g.progressPct}%`, backgroundColor: barColor(g.progressPct) }]} />
            </View>
          )}
        </Card>
      ))}
    </View>
  );
}

/** Server mastery level → message key. An unrecognised level renders the raw
 *  value rather than a guessed translation. */
const masteryKey: Record<string, string> = { new: "masteryNew", building: "masteryBuilding", on_grade: "masteryOnGrade", advanced: "masteryAdvanced" };

/** Overall + per-subject mastery (guardian progress). */
export function MasteryView({ mastery }: { mastery: MasteryMap }) {
  const t = useTranslations("mobile.components.roleBits");
  return (
    <View style={{ gap: 14 }}>
      <Card>
        <Text style={s.cardHead}>{t("overallMastery")}</Text>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10, marginVertical: 6 }}>
          <Text style={s.bigPct}>{mastery.overallPct}%</Text>
          <Text style={s.delta}>{t("vsLastPeriod", { pct: mastery.deltaPct })}</Text>
        </View>
        <View style={s.track}><View style={[s.fill, { width: `${mastery.overallPct}%`, backgroundColor: C.teal }]} /></View>
      </Card>
      <Card>
        <Text style={s.cardHead}>{t("bySubject")}</Text>
        {mastery.bySubject.map((b, i) => (
          <View key={b.subject} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: C.divider }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 7 }}>
              <Text style={s.subjName}>{b.subject.toUpperCase()} · {masteryKey[b.level] ? t(masteryKey[b.level]) : b.level}</Text>
              <Text style={[s.pct, { color: barColor(b.pct) }]}>{b.pct}%</Text>
            </View>
            <View style={s.track}><View style={[s.fill, { width: `${b.pct}%`, backgroundColor: barColor(b.pct) }]} /></View>
          </View>
        ))}
      </Card>
    </View>
  );
}

const s = StyleSheet.create({
  kpiRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 16 },
  kpi: { flexGrow: 1, flexBasis: "47%", backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 13, ...shadow(2) },
  kpiLabel: { fontSize: 11.5, fontWeight: "800", color: C.muted },
  kpiValue: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, marginTop: 2 },
  kpiDelta: { fontSize: 11, color: C.teal, fontWeight: "800", marginTop: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 11 },
  name: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15, color: C.ink },
  meta: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  goalTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15, color: C.ink, flex: 1 },
  pct: { fontWeight: "800", fontSize: 14 },
  track: { height: 8, borderRadius: 999, backgroundColor: C.slateBorderSoft, overflow: "hidden" },
  fill: { height: 8, borderRadius: 999 },
  cardHead: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink, marginBottom: 6 },
  bigPct: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 34, color: C.ink },
  delta: { fontSize: 12.5, color: C.teal, fontWeight: "800", marginBottom: 6 },
  subjName: { fontWeight: "800", fontSize: 13, color: C.ink2 },
});
