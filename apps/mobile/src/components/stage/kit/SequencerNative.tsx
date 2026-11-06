import * as React from "react";
import { Text, View } from "react-native";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { sequenceAnswerCorrect, sequencerReducer } from "@aivo/lesson-shell/client";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { KitNativeButton, useKitTranslations } from "./kitNativeUi";
import { ScanControls } from "../../lessonShellDomainKit";

export function SequencerNative({
  register,
  items,
  order,
  acceptedOrders,
  onOrderChange,
  onCheck,
  singleSwitch = false,
  showCheck = true,
  initiallySelected = false,
  visibleIds,
}: {
  register: AgeBand;
  items: readonly { id: string; label: string }[];
  order: readonly string[];
  acceptedOrders: readonly (readonly string[])[];
  onOrderChange: (next: string[]) => void;
  onCheck?: (correct: boolean) => void;
  singleSwitch?: boolean;
  showCheck?: boolean;
  initiallySelected?: boolean;
  visibleIds?: readonly string[];
}) {
  const t = useKitTranslations();
  const [selectedId, setSelectedId] = React.useState<string | null>(() => (initiallySelected ? order[0] ?? null : null));
  const [status, setStatus] = React.useState("");
  const size = NATIVE_TOKENS.register[register];
  const shownOrder = visibleIds ? order.filter((id) => visibleIds.includes(id)) : order;
  const itemById = React.useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const place = (itemId: string, targetId: string) => {
    const index = order.indexOf(targetId);
    if (index < 0) return;
    const next = sequencerReducer({ order, selectedId: itemId }, { type: "place", index });
    onOrderChange([...next.order]);
    setSelectedId(null);
    setStatus("");
  };
  const select = (id: string) => {
    if (selectedId && selectedId !== id) {
      place(selectedId, id);
    } else {
      setSelectedId(selectedId === id ? null : id);
    }
  };
  const move = (type: "move-up" | "move-down") => {
    if (!selectedId) return;
    const next = sequencerReducer({ order, selectedId }, { type });
    onOrderChange([...next.order]);
  };
  const check = () => {
    const correct = sequenceAnswerCorrect(order, acceptedOrders);
    setStatus(correct ? "" : t("tryAgain"));
    onCheck?.(correct);
  };
  return (
    <View style={{ gap: size.gap }} accessibilityLabel={t("sequence")}>
      <Text>{t("tapPlace")}</Text>
      {shownOrder.map((id) => {
        const item = itemById.get(id);
        if (!item) return null;
        return (
          <KitNativeButton key={id} register={register} label={item.label} accessibilityLabel={`${order.indexOf(id) + 1}. ${item.label}`} testID={`workbench-sequence-item-${id}`} selected={selectedId === id} onPress={() => select(id)} />
        );
      })}
      {singleSwitch ? (
        <ScanControls
          labels={shownOrder.map((id) => itemById.get(id)?.label ?? id)}
          onSelect={(index) => {
            const id = shownOrder[index];
            if (id) select(id);
          }}
          register={register}
          testID="workbench-sequence-scan"
        />
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>
        <KitNativeButton register={register} label="↑" accessibilityLabel={t("moveUp")} testID="workbench-sequence-up" disabled={!selectedId} onPress={() => move("move-up")} />
        <KitNativeButton register={register} label="↓" accessibilityLabel={t("moveDown")} testID="workbench-sequence-down" disabled={!selectedId} onPress={() => move("move-down")} />
        {showCheck ? <KitNativeButton register={register} label={t("check")} testID="workbench-sequence-check" onPress={check} /> : null}
      </View>
      <Text accessibilityLiveRegion="polite">{status}</Text>
    </View>
  );
}
