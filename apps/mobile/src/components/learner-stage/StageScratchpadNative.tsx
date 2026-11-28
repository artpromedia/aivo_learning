import { ScanControlBar, ScanModalScope } from "@mobile/components/SwitchScan";
import * as React from "react";
import { AccessibilityInfo, findNodeHandle, Modal, ScrollView, View } from "react-native";
import { Text, TextInput } from "../ApprovedType";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { appendStroke, EMPTY_INK, eraseInk, undoInk, type InkDraft } from "@aivo/stage-runtime/learner";
import type { StagePreferences } from "../../../../../packages/stage-ui/src/learner-stage-types";
import { useTranslations } from "@mobile/i18n";
import { StageAction } from "./StageAction.native";
import { StageInkLayerNative } from "./StageInkLayerNative";

export function StageScratchpadNative({ open, onClose, preferences, returnFocus }: { open: boolean; onClose(): void; preferences: StagePreferences; returnFocus?: React.RefObject<View | null> }) {
  const t = useTranslations("learnerStageCanvas");
  const palette = T.themes[preferences.theme];
  const [ink, setInk] = React.useState<InkDraft>(EMPTY_INK), [note, setNote] = React.useState(""), [confirm, setConfirm] = React.useState(false), [limited, setLimited] = React.useState(false);
  const [drawing, setDrawing] = React.useState(false);
  const text = { color: palette.ink, fontFamily: "DMSans_400Regular", fontSize: T.type.body, lineHeight: T.type.bodyLine };
  const done = React.useRef<View | null>(null);
  const close = () => { onClose(); requestAnimationFrame(() => { const handle = returnFocus?.current ? findNodeHandle(returnFocus.current) : null; if (handle) AccessibilityInfo.setAccessibilityFocus(handle); }); };
  const clear = () => { setInk(EMPTY_INK); setNote(""); setConfirm(false); };
  return <Modal visible={open} animationType="none" onShow={() => { done.current?.focus?.(); const node = done.current && findNodeHandle(done.current); if (node) AccessibilityInfo.setAccessibilityFocus(node); }} onRequestClose={close}><ScanModalScope visible={open}><ScrollView accessibilityViewIsModal onAccessibilityEscape={close} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: T.geometry.inset, gap: T.geometry.gap, backgroundColor: palette.background }}>
    <Text accessibilityRole="header" style={text}>{t("scratchpad")}</Text><Text style={text}>{t("separate")}</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: T.geometry.gap }}><StageAction actionId="scratch-undo" preferences={preferences} label={t("undo")} disabled={!ink.strokes.length} onPress={() => setInk((d) => undoInk(d))}>{t("undo")}</StageAction><StageAction actionId="scratch-done" focusRef={done} preferences={preferences} label={t("done")} onPress={close}>{t("done")}</StageAction></View>
    <View accessibilityState={{ busy: drawing }} style={{ height: 400, borderWidth: 2, borderColor: palette.border }}><StageInkLayerNative draft={ink} enabled={open} label={t("ink")} color={palette.ink} onStart={() => setDrawing(true)} onEnd={(_id, stroke) => { setDrawing(false); if (stroke) setInk((draft) => { const result = appendStroke(draft, stroke); setLimited(result.limited); return result.draft; }); }} onErase={(path) => setInk((draft) => eraseInk(draft, path).draft)} /></View>
    <Text style={text}>{t("fingerOnly")}</Text><Text style={text}>{t("notes")}</Text><TextInput accessibilityLabel={t("notes")} style={{ ...text, minHeight: T.geometry.target, borderWidth: 2, borderColor: palette.border }} multiline maxLength={2000} value={note} onChangeText={setNote} />
    <StageAction actionId="scratch-clear" preferences={preferences} label={t("clear")} onPress={() => ink.strokes.length > 1 || note ? setConfirm(true) : clear()}>{t("clear")}</StageAction>
    {confirm && <><Text style={text}>{t("clearConfirm")}</Text><StageAction actionId="scratch-clear-confirm" preferences={preferences} label={t("clear")} onPress={clear}>{t("clear")}</StageAction><StageAction actionId="scratch-clear-cancel" preferences={preferences} label={t("keep")} onPress={() => setConfirm(false)}>{t("keep")}</StageAction></>}
    <Text style={text} accessibilityLiveRegion="polite">{t(limited ? "limited" : "localOnly")}</Text>
  <ScanControlBar inline /></ScrollView></ScanModalScope></Modal>;
}
