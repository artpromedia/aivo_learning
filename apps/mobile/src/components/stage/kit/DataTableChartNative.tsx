import { View } from "react-native";
import { Text } from "../../ApprovedType";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { dataTableToSeries, describeChart, type DataRow } from "@aivo/lesson-shell/client";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { useKitTranslations } from "./kitNativeUi";

export function DataTableChartNative({ register, rows }: { register: AgeBand; rows: readonly DataRow[] }) {
  const t = useKitTranslations();
  const size = NATIVE_TOKENS.register[register];
  const theme = NATIVE_TOKENS.workspace;
  const series = dataTableToSeries(rows);
  const maximum = Math.max(1, ...series.values);
  const description = describeChart(rows, t("chartDescription"));
  return (
    <View accessibilityLabel={t("table")} style={{ gap: size.gap, padding: size.pad, backgroundColor: theme.card, borderColor: theme.border, borderWidth: 1 }}>
      <Text style={{ color: theme.ink, fontSize: size.typeBody }}>{t("table")}</Text>
      {rows.map((row) => (
        <View key={row.label} style={{ flexDirection: "row", alignItems: "center", gap: size.gap }}>
          <Text style={{ color: theme.ink, minWidth: size.target }}>{row.label}</Text>
          <Text style={{ color: theme.ink }}>{row.value}</Text>
        </View>
      ))}
      <Text style={{ color: theme.ink, fontSize: size.typeBody }}>{t("chart")}</Text>
      {rows.map((row) => (
        <View key={`bar-${row.label}`} style={{ flexDirection: "row", alignItems: "center", gap: size.gap }}>
          <View style={{ width: `${(row.value / maximum) * 65}%`, minWidth: size.target, minHeight: size.target, backgroundColor: theme.primary }} />
          <Text style={{ color: theme.ink }}>{row.label}: {row.value}</Text>
        </View>
      ))}
      <Text accessibilityLiveRegion="polite" testID="workbench-chart-description">{description}</Text>
    </View>
  );
}
