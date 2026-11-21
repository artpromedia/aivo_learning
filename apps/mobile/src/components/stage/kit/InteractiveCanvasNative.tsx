import * as React from "react";
import { View } from "react-native";
import { Text } from "../../ApprovedType";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { createCanvasCursor, describeCanvasState, moveCanvasCursor } from "@aivo/lesson-shell/client";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { KitNativeButton, useKitTranslations } from "./kitNativeUi";

export function InteractiveCanvasNative({
  register,
  rows,
  columns,
  onCellSelect,
  describeState,
  renderCell,
}: {
  register: AgeBand;
  rows: number;
  columns: number;
  onCellSelect?: (row: number, column: number) => void;
  describeState?: (row: number, column: number) => string;
  renderCell?: (row: number, column: number) => React.ReactNode;
}) {
  const t = useKitTranslations();
  const [cursor, setCursor] = React.useState(() => createCanvasCursor(rows, columns));
  const move = (key: "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight" | "Home" | "End") =>
    setCursor((current) => moveCanvasCursor(current, key));
  const theme = NATIVE_TOKENS.workspace;
  return (
    <View
      accessible
      accessibilityLabel={t("canvasPosition")}
      accessibilityActions={[
        { name: "increment", label: t("next") },
        { name: "decrement", label: t("previous") },
      ]}
      onAccessibilityAction={(event) => move(event.nativeEvent.actionName === "increment" ? "ArrowRight" : "ArrowLeft")}
      style={{ gap: NATIVE_TOKENS.register[register].gap }}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: NATIVE_TOKENS.register[register].gap }}>
        {Array.from({ length: Math.max(1, rows * columns) }, (_, index) => {
          const row = Math.floor(index / Math.max(1, columns));
          const column = index % Math.max(1, columns);
          const selected = cursor.row === row && cursor.column === column;
          return (
            <KitNativeButton
              key={`${row}-${column}`}
              register={register}
              label={describeState?.(row, column) ?? `${row + 1},${column + 1}`}
              testID={`workbench-canvas-cell-${row}-${column}`}
              selected={selected}
              content={renderCell?.(row, column)}
              onPress={() => {
                setCursor((current) => ({ ...current, row, column }));
                onCellSelect?.(row, column);
              }}
            />
          );
        })}
      </View>
      <Text accessibilityLiveRegion="polite" style={{ color: theme.ink }}>
        {describeState?.(cursor.row, cursor.column) ??
          describeCanvasState(cursor, t("canvasPosition"))}
      </Text>
    </View>
  );
}
