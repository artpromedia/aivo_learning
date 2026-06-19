import * as React from "react";
import { View, Text, Alert, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useData, present } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { KpiGrid, SectionCard, type StandardPageData } from "@mobile/components/content";
import { GradientButton } from "@mobile/components/ui";

/**
 * Adult role pages + learner rewards. Content comes from the shared i18n catalog
 * (mobile.pages.<role>.<screen>); every surface runs through useData so it shows
 * loading / empty / error per the in-app scenario toggle.
 */
export function StandardPage() {
  const { role, screen } = useApp();
  const t = useTranslations("mobile");
  const key = `pages.${role}.${screen}`;
  const page = t.raw<StandardPageData | undefined>(key);

  const r = useData<StandardPageData | null>(() => present<StandardPageData | null>(page ?? null), [key], null);

  return (
    <DataState<StandardPageData | null>
      r={r}
      isEmpty={(d) => !d || ((d.kpis?.length ?? 0) === 0 && d.sections.length === 0)}
    >
      {(d) => <Body data={d as StandardPageData} />}
    </DataState>
  );
}

function Body({ data }: { data: StandardPageData }) {
  let tint = 0;
  return (
    <View>
      <View style={{ marginBottom: 16 }}>
        <Text style={s.title}>{data.title}</Text>
        <Text style={s.sub}>{data.sub}</Text>
      </View>
      {data.kpis?.length ? <KpiGrid kpis={data.kpis} /> : null}
      {data.sections.map((sec, i) => {
        const node = <SectionCard key={sec.title + i} section={sec} tintOffset={tint} />;
        tint += sec.items.length;
        return node;
      })}
      {data.action ? (
        <GradientButton label={data.action} onPress={() => Alert.alert(data.action as string)} style={{ marginTop: 2 }} />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted },
});
