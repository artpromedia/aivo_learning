import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Conversation, Kpi, RosterStudent } from "@mobile/shared";
import { useApp, useSessionTenantId } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { DataState } from "@mobile/components/StateKit";
import { KpiStrip, RosterList } from "@mobile/components/RoleBits";
import { Card } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";
import { homeWaveEnabled } from "@mobile/homeFlags";
import {
  CompactEmptyState,
  HomeContextHeader,
  HomeMobileSection,
  HomeSectionHeader,
  HomeSkeleton,
  PartialDataState,
  PrimaryActionCard,
} from "@mobile/components/home/HomeKit";
import { resolveTherapistPrimary } from "@/components/home/contract";

/** Role Home Framework wave 4 (board 1j). Build-time constant: Expo inlines the
 *  env read, so gating fetchers on it can never change hook order at runtime. */
const HOME_W4 = homeWaveEnabled("w4");

/**
 * Therapist home / caseload — REAL: getTherapistKpis + listCaseload →
 * LearnerDetail, plus the web dashboard's today's-sessions schedule
 * (api.listTodaySessions, the same read web TherapistHome performs), linking
 * through to the full Sessions screen. Copy for the today card comes from the
 * SAME catalog keys the web dashboard uses (therapist.home.*).
 *
 * Behind HOME_W4 the home recomposes per board 1j (context header → L1 primary
 * action → notes-due row → today's schedule → caseload watchlist); the roster
 * stays in the Clients tab and the legacy composition stays intact for
 * rollback. Privacy (doc 07): the recomposed home renders NO academic mastery
 * — RosterStudent.masteryPct/masteryLevel are never read on this surface.
 */
export function TherapistHome() {
  const { screen, setScreen, setDetail, navigate } = useApp();
  const t = useTranslations("mobile.pages.therapistHome");
  const th = useTranslations("therapist.home");
  // Tenant-scoped: real tenant required, never a synthetic "family" (RS-P1-04).
  const tid = useSessionTenantId();
  // W4 retires the KPI strip from the recomposed home (doc 07): the read is
  // not performed at all behind the flag.
  const kpis = useData<Kpi[]>(() => (HOME_W4 ? present<Kpi[]>([]) : api.getTherapistKpis(tid)), [tid], []);
  const caseload = useData<RosterStudent[]>(() => api.listCaseload(tid), [tid], []);
  const today = useData<RosterStudent[]>(() => api.listTodaySessions(tid), [tid], []);
  // W4-only reads: the notes-due count and unread family messages feed the
  // primary-action ladder (web TherapistHomeV2 performs the same reads).
  const notesDue = useData<{ count: number }>(
    () => (HOME_W4 ? api.getTherapistNotesDueCount() : present({ count: 0 })),
    [],
    { count: 0 },
  );
  const convos = useData<Conversation[]>(() => (HOME_W4 ? api.listConversations() : present<Conversation[]>([])), [], []);
  // Behind W4 the Clients tab shows the caseload roster too — the roster
  // itself lives there, not on the recomposed home.
  const rosterView = screen === "students" || (HOME_W4 && screen === "clients");
  const open = (st: RosterStudent) => { setDetail({ kind: "learner", id: st.id, title: st.name }); setScreen("learner-detail"); };

  if (HOME_W4 && !rosterView) {
    const header = (
      <HomeContextHeader
        greeting={t("welcomeTitle")}
        // Freshness reflects the today-schedule read: fresh on success,
        // unavailable on failure — never a badge beside data that isn't there.
        freshness={
          today.status === "success"
            ? { justNow: true }
            : today.status === "error"
              ? { unavailable: true }
              : undefined
        }
      />
    );

    if (today.status === "loading" || caseload.status === "loading") {
      return (
        <View>
          {header}
          <HomeSkeleton />
        </View>
      );
    }

    const todayList = today.data ?? [];
    const unread = (convos.data ?? []).filter((c) => c.unread > 0 && !c.archived);
    // A failed count read never fabricates a number: the ladder input degrades
    // to 0 (the rung stays dormant) and no count renders anywhere below.
    const notesCountKnown = notesDue.status === "success" && !!notesDue.data;
    const notesDueCount = notesCountKnown ? notesDue.data!.count : 0;

    const primaryKind = resolveTherapistPrimary({
      accessException: false, // G3g: no access-exception feed read exists.
      // G5d: mobile today rows carry only human time labels, no ISO
      // timestamps — "within 60 minutes" cannot be computed, so this rung is
      // honestly false (never todayList.length > 0).
      sessionWithinHour: false,
      notesDueCount,
      goalAtReviewThreshold: false, // G3e: no goal review-window read exists.
      iepInputRequested: false, // G2c: no IEP-contribution task read exists.
      unreadFamilyMessages: unread.length > 0,
    });

    let primary: React.ReactNode;
    if (primaryKind === "notesDue" && notesCountKnown && notesDueCount > 0) {
      primary = (
        <PrimaryActionCard
          icon="📝"
          title={t("notesDueTitle", { count: notesDueCount })}
          ctaLabel={t("notesDueCta")}
          onAct={() => navigate("notes")}
        />
      );
    } else if (primaryKind === "familyMessage" && unread[0]) {
      primary = (
        <PrimaryActionCard
          icon="💬"
          title={t("messageTitle", { name: unread[0].name })}
          why={unread[0].preview}
          ctaLabel={t("messageCta")}
          onAct={() => navigate("messages")}
        />
      );
    } else if (todayList.length > 0) {
      // Ladder resolved scheduleFocus and sessions exist today: the first
      // today-session is the L1 (time label only when server-provided).
      const first = todayList[0];
      primary = (
        <PrimaryActionCard
          icon="🗣️"
          title={`${first.name} · ${first.focus}`}
          why={first.time || undefined}
          ctaLabel={t("startSessionCta")}
          onAct={() => navigate("sessions")}
        />
      );
    } else {
      // Honest empty default — the web dashboard's real empty copy as the
      // title, never a fabricated agenda.
      primary = (
        <PrimaryActionCard
          icon="🗓"
          title={th("emptyToday")}
          why={t("emptyPrimaryWhy")}
          ctaLabel={t("reviewScheduleCta")}
          onAct={() => navigate("sessions")}
        />
      );
    }

    const flaggedClients = (caseload.data ?? []).filter((c) => c.flag);

    return (
      <View>
        {header}
        {primary}

        {/* Notes-due row — only for a REAL server count not already promoted
            to L1; a failed count read renders nothing, never 0. */}
        {notesCountKnown && notesDueCount > 0 && primaryKind !== "notesDue" ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("notesOpenRow", { count: notesDueCount })}
            onPress={() => navigate("notes")}
            style={({ pressed }) => [s.notesRow, pressed && { opacity: 0.9 }]}
          >
            <Text style={s.notesRowText}>📝 {t("notesOpenRow", { count: notesDueCount })}</Text>
            <Text style={s.todayLink}>→</Text>
          </Pressable>
        ) : null}

        {/* Today's sessions: first 3 rows (time · name · focus). */}
        <HomeMobileSection>
          <HomeSectionHeader title={th("todayTitle")} actionLabel={th("allSessions")} onAction={() => navigate("sessions")} />
          {today.status === "error" ? (
            <PartialDataState message={t("todayUnavailable")} onRetry={today.reload} />
          ) : todayList.length === 0 ? (
            <CompactEmptyState icon="🗓" message={th("emptyToday")} />
          ) : (
            <View style={{ gap: 8 }}>
              {todayList.slice(0, 3).map((st) => (
                <Pressable key={st.id} onPress={() => open(st)} accessibilityRole="button" accessibilityLabel={st.name} style={s.todayRow}>
                  {st.time ? <Text style={s.todayTime}>{st.time}</Text> : null}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.todayName} numberOfLines={1}>{st.name}</Text>
                    <Text style={s.todayFocus} numberOfLines={1}>{st.focus}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </HomeMobileSection>

        {/* Caseload watchlist: ONLY flagged clients (max 2), reasons are the
            service-scoped flag tag + note — no mastery anywhere (doc 07). The
            full roster lives in the Clients tab. */}
        <HomeMobileSection>
          <HomeSectionHeader title={t("watchlistTitle")} />
          {caseload.status === "error" ? (
            <PartialDataState message={t("caseloadUnavailable")} onRetry={caseload.reload} />
          ) : flaggedClients.length === 0 ? (
            <CompactEmptyState icon="✅" message={t("watchlistClear")} />
          ) : (
            <View style={{ gap: 8 }}>
              {flaggedClients.slice(0, 2).map((st) => (
                <Pressable key={st.id} onPress={() => open(st)} accessibilityRole="button" accessibilityLabel={st.name} style={s.todayRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.todayName} numberOfLines={1}>{st.name}</Text>
                    <Text style={s.todayFocus} numberOfLines={1}>
                      {st.flag!.tag} · {st.flag!.note}{st.lastActive ? ` · ${st.lastActive}` : ""}
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}
          {caseload.status === "success" ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t("caseloadCaption")} onPress={() => navigate("clients")} hitSlop={8}>
              <Text style={s.caption}>{t("caseloadCaption")} →</Text>
            </Pressable>
          ) : null}
        </HomeMobileSection>
      </View>
    );
  }

  return (
    <View>
      <Text style={s.title}>{rosterView ? t("caseloadTitle") : t("welcomeTitle")}</Text>
      <Text style={s.sub}>{t("sub")}</Text>
      {!rosterView ? <DataState<Kpi[]> r={kpis} isEmpty={(d) => !d || d.length === 0}>{(k) => <KpiStrip kpis={k} />}</DataState> : null}
      {!rosterView ? (
        <View style={{ marginBottom: 14 }}>
          <Card>
            <View style={s.todayHead}>
              <Text style={s.todayTitle}>{th("todayTitle")}</Text>
              <Pressable onPress={() => setScreen("sessions")} accessibilityRole="button" accessibilityLabel={th("allSessions")}>
                <Text style={s.todayLink}>{th("allSessions")} →</Text>
              </Pressable>
            </View>
            {/* Empty is a REAL state here ("No sessions scheduled today."), so
                it renders the web dashboard's honest empty copy, not a generic
                empty-screen shell. */}
            <DataState<RosterStudent[]> r={today} isEmpty={() => false}>
              {(list) =>
                !list || list.length === 0 ? (
                  <Text style={s.todayEmpty}>{th("emptyToday")}</Text>
                ) : (
                  <View style={{ gap: 8 }}>
                    {list.map((st) => (
                      <Pressable key={st.id} onPress={() => open(st)} accessibilityRole="button" accessibilityLabel={st.name} style={s.todayRow}>
                        {st.time ? <Text style={s.todayTime}>{st.time}</Text> : null}
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={s.todayName} numberOfLines={1}>{st.name}</Text>
                          <Text style={s.todayFocus} numberOfLines={1}>{st.focus}</Text>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                )
              }
            </DataState>
          </Card>
        </View>
      ) : null}
      <DataState<RosterStudent[]> r={caseload} isEmpty={(d) => !d || d.length === 0}>
        {(list) => <RosterList students={list} onOpen={open} />}
      </DataState>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14 },
  // Today's sessions (web therapist.home dashboard parity)
  todayHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  todayTitle: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 15.5, color: C.ink },
  todayLink: { fontSize: 12.5, fontWeight: "800", color: C.primary },
  todayEmpty: { fontSize: 13, color: C.muted, fontWeight: "600", paddingVertical: 10, textAlign: "center" },
  todayRow: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 9 },
  todayTime: { width: 52, fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 13, color: C.ink },
  todayName: { fontSize: 13.5, fontWeight: "800", color: C.ink },
  todayFocus: { fontSize: 12, color: C.muted, fontWeight: "600", marginTop: 1 },
  // W4 recomposition (board 1j)
  notesRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 13, paddingVertical: 11, minHeight: 48 },
  notesRowText: { fontFamily: FONT.adultBold, fontSize: 13, color: C.ink },
  caption: { fontFamily: FONT.adultBold, fontSize: 12, color: C.muted, marginTop: 8 },
});
