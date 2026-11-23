import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../ApprovedType";
import { appendStroke, EMPTY_INK, eraseInk, type InkDraft } from "@aivo/stage-runtime/learner";
import { useTranslations } from "@mobile/i18n";
import { C } from "@mobile/theme";
import { TIERS } from "@mobile/tierTheme";
import { StageInkLayerNative } from "../learner-stage/StageInkLayerNative";
import { kStyles as s } from "./kStyles";

/**
 * The K draw item's ink renderer (learnerStageV1 only). Finger ink is the shipped path; pen pressure and palm
 * rejection are not claimed until physical device traces pass. Only the stroke count leaves this surface.
 */
export function KInkSurfaceNative({ label, onStrokesChange }: { label: string; onStrokesChange(strokes: number): void }) {
  const t = useTranslations("learnerStageCanvas");
  const [ink, setInk] = React.useState<InkDraft>(EMPTY_INK);
  const [drawing, setDrawing] = React.useState(false);
  const report = React.useRef(onStrokesChange); report.current = onStrokesChange;
  React.useEffect(() => { report.current(ink.strokes.length); }, [ink.strokes.length]);
  return <View style={{ gap: 12 }} testID="k-ink">
    <View accessibilityState={{ busy: drawing }} style={{ height: 288, borderRadius: TIERS.early.radius, overflow: "hidden", backgroundColor: C.white, borderWidth: 3, borderColor: TIERS.early.surface }}>
      <StageInkLayerNative draft={ink} enabled label={label} color={TIERS.early.text} onStart={() => setDrawing(true)} onEnd={(_id, stroke) => { setDrawing(false); if (stroke) setInk((draft) => appendStroke(draft, stroke).draft); }} onErase={(path) => setInk((draft) => eraseInk(draft, path).draft)} />
    </View>
    <Text style={s.noteText}>{t("fingerOnly")}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={t("clear")} style={s.pill} testID="k-ink-clear" disabled={!ink.strokes.length} onPress={() => setInk(EMPTY_INK)}>
      <Text style={s.noteText}>{t("clear")}</Text>
    </Pressable>
  </View>;
}
