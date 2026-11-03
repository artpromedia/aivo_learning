import * as React from "react";
import { Text, View } from "react-native";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { createSortBinsState, sortBinsAnswerCorrect, sortBinsReducer, type SortAssignments } from "@aivo/lesson-shell";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { KitNativeButton, useKitTranslations } from "./kitNativeUi";

export function SortBinsNative({
  register,
  items,
  bins,
  acceptedAssignments,
  onCheck,
}: {
  register: AgeBand;
  items: readonly { id: string; label: string }[];
  bins: readonly { id: string; label: string }[];
  acceptedAssignments: readonly SortAssignments[];
  onCheck?: (correct: boolean, assignments: SortAssignments) => void;
}) {
  const t = useKitTranslations();
  const [state, dispatch] = React.useReducer(sortBinsReducer, undefined, () => createSortBinsState());
  const [status, setStatus] = React.useState("");
  const place = (binId: string) => {
    dispatch({ type: "place", binId });
    setStatus("");
  };
  const check = () => {
    const correct = sortBinsAnswerCorrect(state.assignments, acceptedAssignments);
    setStatus(correct ? "" : t("tryAgain"));
    onCheck?.(correct, state.assignments);
  };
  const size = NATIVE_TOKENS.register[register];
  return (
    <View style={{ gap: size.gap }} accessibilityLabel={t("sortBins")}>
      <Text>{t("tapPlace")}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>
        {items.map((item) => (
          <KitNativeButton key={item.id} register={register} label={item.label} testID={`workbench-sort-item-${item.id}`} selected={state.selectedItemId === item.id} onPress={() => dispatch({ type: "select", itemId: item.id })} />
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>
        {bins.map((bin) => (
          <View key={bin.id} style={{ gap: size.gap, borderColor: NATIVE_TOKENS.workspace.border, borderWidth: 1, padding: size.pad }}>
            <KitNativeButton register={register} label={bin.label} testID={`workbench-sort-bin-${bin.id}`} disabled={state.selectedItemId === null} onPress={() => place(bin.id)} />
            {items.filter((item) => state.assignments[item.id] === bin.id).map((item) => <Text key={item.id}>{item.label}</Text>)}
          </View>
        ))}
      </View>
      <KitNativeButton register={register} label={t("check")} testID="workbench-sort-check" onPress={check} />
      <Text accessibilityLiveRegion="polite">{status}</Text>
    </View>
  );
}
