import * as React from "react";
import { View } from "react-native";
import { Text } from "../../ApprovedType";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { createSortBinsState, sortBinsReducer, type SortAssignments } from "@aivo/lesson-shell/client";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { KitNativeButton, useKitTranslations } from "./kitNativeUi";
import { ScanControls } from "../../lessonShellDomainKit";

/** Reports assignments only; the owning surface submits them and the server scores them. */
export function SortBinsNative({
  register,
  items,
  bins,
  singleSwitch = false,
  onAssignmentsChange,
}: {
  register: AgeBand;
  items: readonly { id: string; label: string; description?: string }[];
  bins: readonly { id: string; label: string }[];
  singleSwitch?: boolean;
  onAssignmentsChange?: (assignments: SortAssignments) => void;
}) {
  const t = useKitTranslations();
  const [state, dispatch] = React.useReducer(sortBinsReducer, undefined, () => createSortBinsState());
  React.useEffect(() => {
    onAssignmentsChange?.(state.assignments);
  }, [onAssignmentsChange, state.assignments]);
  const place = (binId: string) => dispatch({ type: "place", binId });
  const size = NATIVE_TOKENS.register[register];
  return (
    <View style={{ gap: size.gap }} accessibilityLabel={t("sortBins")}>
      <Text>{t("tapPlace")}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>
        {items.map((item) => (
          <KitNativeButton key={item.id} register={register} label={item.label} testID={`workbench-sort-item-${item.id}`} selected={state.selectedItemId === item.id} onPress={() => dispatch({ type: "select", itemId: item.id })} />
        ))}
      </View>
      {singleSwitch ? (
        <ScanControls
          labels={[...items.map((item) => item.label), ...bins.map((bin) => bin.label)]}
          register={register}
          onSelect={(index) => {
            const item = items[index];
            if (item) dispatch({ type: "select", itemId: item.id });
            else {
              const bin = bins[index - items.length];
              if (bin) place(bin.id);
            }
          }}
          testID="workbench-sort-scan"
        />
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>
        {bins.map((bin) => (
          <View key={bin.id} style={{ gap: size.gap, borderColor: NATIVE_TOKENS.workspace.border, borderWidth: 1, padding: size.pad }}>
            <KitNativeButton register={register} label={bin.label} testID={`workbench-sort-bin-${bin.id}`} disabled={state.selectedItemId === null} onPress={() => place(bin.id)} />
            {items.filter((item) => state.assignments[item.id] === bin.id).map((item) => <Text key={item.id}>{item.label}</Text>)}
          </View>
        ))}
      </View>
    </View>
  );
}
