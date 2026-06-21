import * as React from "react";
import { View, Text, Alert, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { KpiGrid, SectionGrid, type StandardPageData } from "@mobile/components/content";
import { GradientButton } from "@mobile/components/ui";

/**
 * Adult role pages (parent / teacher / caregiver / therapist) + learner rewards. Content comes from
 * the shared i18n catalog (mobile.pages.<role>.<screen>); every surface runs through useData so it
 * renders loading / empty / error per the scenario toggle. Responsive: on tablet the action button
 * moves to the header and KPIs/sections become multi-column (per MobileAppTablet.dc.html).
 */
export function StandardPage({ tablet }: { tablet?: boolean }) {
  const { role, screen } = useApp();
  const t = useTranslations("mobile");
  const key = `pages.${role}.${screen}`;
  const page = t.raw<StandardPageData | undefined>(key);
  const r = useData<StandardPageData | null>(() => present<StandardPageData | null>(page ?? null), [key], null);

  return (
    <DataState<StandardPageData | null> r={r} isEmpty={(d) => !d || ((d.kpis?.length ?? 0) === 0 && d.sections.length === 0)}>
      {(d) => <Body data={d as StandardPageData} tablet={tablet} />}
    </DataState>
  );
}

function Body({ data, tablet }: { data: StandardPageData; tablet?: boolean }) {
  const action = data.action ? <GradientButton label={data.action} onPress={() => Alert.alert(data.action as string)} /> : null;
  return (
    <View>
      <View style={[s.headRow, tablet && { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" }]}>
        <View style={{ flex: 1 }}>
          <Text style={[s.title, tablet && { fontSize: 27 }]}>{data.title}</Text>
          <Text style={s.sub}>{data.sub}</Text>
        </View>
        {tablet && action ? <View style={{ marginLeft: 14 }}>{action}</View> : null}
      </View>

      {data.kpis?.length ? <KpiGrid kpis={data.kpis} tablet={tablet} /> : null}
      <SectionGrid sections={data.sections} tablet={tablet} />

      {!tablet && action ? <View style={{ marginTop: 14 }}>{action}</View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  headRow: { marginBottom: 16 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted },
});
