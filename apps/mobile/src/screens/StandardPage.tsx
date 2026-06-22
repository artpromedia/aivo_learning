import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { KpiGrid, SectionGrid, type StandardPageData } from "@mobile/components/content";
import { ThreadList, Agenda, DocumentList, SettingsList, ProgressList } from "@mobile/components/archetypes";
import { GradientButton } from "@mobile/components/ui";

/**
 * Adult role pages (parent / teacher / caregiver / therapist) + learner rewards. Content comes from
 * the shared i18n catalog (mobile.pages.<role>.<screen>); every surface runs through useData so it
 * renders loading / empty / error per the scenario toggle. Responsive: on tablet the action button
 * moves to the header and KPIs/sections become multi-column (per MobileAppTablet.dc.html).
 */
/** Map a page's action label to a real destination screen, or null to handle it as a local confirmation. */
function actionTarget(label: string): string | null {
  const l = label.toLowerCase();
  if (/open learning/.test(l)) return "stages";
  if (/iep/.test(l)) return "iep"; // "Develop an IEP" / "New IEP"
  if (/\bgoal\b/.test(l)) return "goals"; // "Add goal"
  if (/note/.test(l)) return "notes"; // "Log session note" / "New note"
  if (/message|encourag/.test(l)) return "messages"; // "New message" / "Send encouragement"
  if (/report|export/.test(l)) return "reports"; // "Request report" / "Export"
  if (/syllabus|upload/.test(l)) return "resources"; // "Upload syllabus"
  return null; // "Add learner" / "Add student" / "Add client" → no dedicated screen; confirm in-app
}

export function StandardPage({ tablet }: { tablet?: boolean }) {
  const { role, screen, setScreen, setDetail } = useApp();
  const t = useTranslations("mobile");
  const key = `pages.${role}.${screen}`;
  const page = t.raw<StandardPageData | undefined>(key);
  const r = useData<StandardPageData | null>(() => present<StandardPageData | null>(page ?? null), [key], null);

  const [banner, setBanner] = React.useState<string | null>(null);
  const bannerTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(() => () => { if (bannerTimer.current) clearTimeout(bannerTimer.current); }, []);
  // Reset any open confirmation when navigating to a different page.
  React.useEffect(() => { setBanner(null); }, [key]);

  const onAction = (label: string) => {
    const target = actionTarget(label);
    if (target) { setScreen(target); return; }
    setBanner(label);
    if (bannerTimer.current) clearTimeout(bannerTimer.current);
    bannerTimer.current = setTimeout(() => setBanner(null), 2600);
  };

  // Roster screens open a detail when a row is tapped (parity with web learner/student/client pages).
  const rosterDetail = ["learners", "students"].includes(screen)
    ? (item: { title: string }) => {
        const id = /maya/i.test(item.title) ? "maya" : "liam";
        setDetail({ kind: "learner", id, title: item.title });
        setScreen("learner-detail");
      }
    : screen === "settings"
    ? (item: { title: string }) => {
        if (/plan|billing/i.test(item.title) && (role === "parent" || role === "caregiver")) setScreen("billing");
        else if (/profile|account|password|security/i.test(item.title)) setScreen("change-password");
      }
    : undefined;

  return (
    <DataState<StandardPageData | null> r={r} isEmpty={(d) => !d || ((d.kpis?.length ?? 0) === 0 && d.sections.length === 0)}>
      {(d) => <Body data={d as StandardPageData} screen={screen} tablet={tablet} onItemPress={rosterDetail} onAction={onAction} banner={banner} />}
    </DataState>
  );
}

/** Pick the screen archetype so every role's nav screen gets its real layout. */
function ScreenBody({ screen, data, tablet, onItemPress }: { screen: string; data: StandardPageData; tablet?: boolean; onItemPress?: (item: { title: string }) => void }) {
  switch (screen) {
    case "messages": return <ThreadList sections={data.sections} />;
    case "calendar": return <Agenda sections={data.sections} />;
    case "reports": return <DocumentList sections={data.sections} />;
    case "settings": return <SettingsList sections={data.sections} onItemPress={onItemPress} />;
    case "progress":
    case "iep":
    case "goals": return <ProgressList sections={data.sections} />;
    default: return <SectionGrid sections={data.sections} tablet={tablet} onItemPress={onItemPress} />;
  }
}

function Body({ data, screen, tablet, onItemPress, onAction, banner }: { data: StandardPageData; screen: string; tablet?: boolean; onItemPress?: (item: { title: string }) => void; onAction?: (label: string) => void; banner?: string | null }) {
  const action = data.action ? <GradientButton label={data.action} onPress={() => onAction?.(data.action as string)} /> : null;
  return (
    <View>
      <View style={[s.headRow, tablet && { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" }]}>
        <View style={{ flex: 1 }}>
          <Text style={[s.title, tablet && { fontSize: 27 }]}>{data.title}</Text>
          <Text style={s.sub}>{data.sub}</Text>
        </View>
        {tablet && action ? <View style={{ marginLeft: 14 }}>{action}</View> : null}
      </View>

      {banner ? (
        <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>✓ {banner} — done.</Text></View>
      ) : null}

      {data.kpis?.length ? <KpiGrid kpis={data.kpis} tablet={tablet} /> : null}
      <ScreenBody screen={screen} data={data} tablet={tablet} onItemPress={onItemPress} />

      {!tablet && action ? <View style={{ marginTop: 14 }}>{action}</View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  headRow: { marginBottom: 16 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted },
  banner: { backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#C7F0DF", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 16 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
});
