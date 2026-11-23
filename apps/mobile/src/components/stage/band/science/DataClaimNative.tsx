import { useScienceTranslations } from "../mathMessagesNative";
import * as React from "react";
import { View } from "react-native";
import { Text } from "../../../ApprovedType";
import { NativeScienceCheck, NativeScienceFrame, DataTableChartNative } from "./SciencePrimitivesNative";
import { KitNativeButton } from "../../kit/kitNativeUi";
import type { NativeScienceProps } from "./types";

export function DataClaimNative({ scene, activity, register, locked, onSubmit }: NativeScienceProps<"datasets">) {
  const t = useScienceTranslations();
  const [claim, setClaim] = React.useState(0);
  const [evidence, setEvidence] = React.useState(0);
  const description = `${t("datasetDescription", { columns: activity.columns.map((column) => `${column.label} (${column.unit})`).join(", "), rows: activity.rows.length })} ${t("evidence")}: ${t("observation")} ${evidence + 1}; ${t("claim")}: ${activity.claims[claim]}.`;
  const rows = activity.rows.map((row, index) => ({ label: `${t("observation")} ${index + 1}`, value: Number(row[row.length - 1] ?? 0) }));
  return (
    <NativeScienceFrame register={register} title={t("dataTable")} prompt={scene.prompt} description={description}>
      <DataTableChartNative register={register} rows={rows} />
      <View accessibilityRole="list" accessibilityLabel={t("dataTable")}>{activity.rows.map((row, index) => <Text key={index}>{row.join(" · ")}</Text>)}</View>
      <View>{activity.rows.map((row, index) => <KitNativeButton key={index} register={register} label={`${t("observation")} ${index + 1}: ${row.join(" · ")}`} testID={`evidence-${index}`} selected={evidence === index} onPress={() => setEvidence(index)} />)}</View>
      {activity.claims.map((item, index) => <KitNativeButton key={item} register={register} label={item} testID={`claim-${index}`} selected={claim === index} onPress={() => setClaim(index)} />)}
      <NativeScienceCheck register={register} disabled={locked} onPress={() => onSubmit({ values: { claim, evidence } })} />
    </NativeScienceFrame>
  );
}
