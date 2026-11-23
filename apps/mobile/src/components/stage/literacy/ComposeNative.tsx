import * as React from "react";
import { literacyTileStyle } from "./literacyTileStyle";
import { Pressable, View } from "react-native";
import { Text, TextInput } from "../../ApprovedType";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { createSequenceTrayState, describeSequenceTrayState, sequenceTrayReducer, isRtlLang } from "@aivo/lesson-shell/client";
import { useTranslations, type TFn } from "@mobile/i18n";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import type { SupportLadder } from "@/components/learner/stage/band/useSupportLadderCore";
import { BandActionButton, BandStatusNative, useBandStatus } from "../band/bandNativeUi";

export function ComposeNative({
  scene, tutor, awaitingNext, ladder, register = "g35", singleSwitch,
}: {
  scene: ClientSceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  ladder: SupportLadder;
  register?: AgeBand;
  singleSwitch?: boolean;
}) {
  const t = useTranslations("learner.lesson.stage.literacy") as TFn;
  const activity = scene.bandActivity?.kind === "compose" ? scene.bandActivity : null;
  const tokens = activity?.tokens ?? [];
  const [tray, dispatch] = React.useReducer(sequenceTrayReducer, tokens.map((token) => token.id), createSequenceTrayState);
  const [assignments, setAssignments] = React.useState<Record<string, string>>({});
  const [draft, setDraft] = React.useState("");
  const [triedOrder, setTriedOrder] = React.useState<string[]>([]);
  const [triedAssignments, setTriedAssignments] = React.useState<Record<string, string>>({});
  const [scanIndex, setScanIndex] = React.useState(0);
  const bandT = useTranslations("learner.lesson.stage.band") as TFn;
  const state = useBandStatus(scene, ladder, bandT);
  const size = NATIVE_TOKENS.register[register];
  const theme = NATIVE_TOKENS.workspace;
  if (!activity) return null;

  const isRevision = activity.mode === "revise";
  const isSequence = activity.mode === "sentence" || activity.mode === "expand";
  const rtl = isRtlLang(activity.lang);
  const availableTokens = tokens.filter((token) => !tray.order.includes(token.id));
  const controls = isSequence ? availableTokens : isRevision ? [] : activity.board ?? [];
  const locked = awaitingNext || ladder.resolved || ladder.pending || state.checking;
  const append = (id: string) => {
    const token = tokens.find((item) => item.id === id);
    const symbol = activity.board?.find((item) => item.id === id);
    if (activity.mode === "dictate") {
      const text = token?.text ?? symbol?.label;
      if (text) setDraft((current) => `${current}${current ? " " : ""}${text}`);
    } else {
      setTriedOrder([]);
      dispatch({ type: "append", itemId: id });
    }
  };
  const moveToken = (id: string, direction: -1 | 1) => {
    setTriedOrder([]);
    dispatch({ type: direction < 0 ? "move-up" : "move-down", itemId: id });
  };
  const submit = () => {
    const response: SceneResponse = activity.mode === "dictate"
      ? { drafts: { dictation: draft } }
      : isRevision
        ? { assignments: { ...assignments }, ...(draft ? { drafts: { revision: draft } } : {}) }
        : { sequence: [...tray.order] };
    void state.check(response, scene.oops ?? t("keepWorking"), () => {
      if (isSequence) setTriedOrder([...tray.order]);
      if (isRevision) setTriedAssignments({ ...assignments });
    });
  };

  return (
    <View testID="literacy-compose" style={{ gap: size.gap, padding: size.pad, backgroundColor: theme.card, borderColor: theme.border, borderWidth: 1, borderRadius: NATIVE_TOKENS.radius.lg }}>
      <Text style={{ color: theme.ink, fontSize: size.typePrompt, fontWeight: "700" }}>{scene.title}</Text>
      {activity.base ? <Text style={{ color: theme.ink }}>{activity.base}</Text> : null}
      {isRevision ? (
        <>
          {(activity.dimensions ?? []).map((dimension) => (
            <View key={dimension.id} style={{ gap: size.gap }}>
              <Text style={{ color: theme.ink, fontSize: size.typeLabel }}>{dimension.label}</Text>
              {dimension.options.map((option) => (
                <Pressable key={option.id} accessibilityRole="radio" accessibilityState={{ checked: assignments[dimension.id] === option.id }} disabled={locked} onPress={() => { setTriedAssignments({}); setAssignments((current) => ({ ...current, [dimension.id]: option.id })); }} style={{ ...literacyTileStyle(register), justifyContent: "center", paddingHorizontal: size.pad, borderWidth: 1, borderColor: assignments[dimension.id] === option.id ? theme.primary : theme.border, borderRadius: NATIVE_TOKENS.radius.md, opacity: triedAssignments[dimension.id] === option.id ? 0.55 : 1 }}>
                  <Text style={{ color: theme.ink }}>{option.text}</Text>
                  {triedAssignments[dimension.id] === option.id ? <Text style={{ color: theme.ink }}>{t("tried")}</Text> : null}
                </Pressable>
              ))}
            </View>
          ))}
          <TextInput accessibilityLabel={t("draft")} value={draft} onChangeText={setDraft} editable={!locked} multiline style={{ minHeight: size.target * 2, borderWidth: 1, borderColor: theme.border, color: theme.ink, padding: size.pad }} />
        </>
      ) : (
        <>
          {activity.mode === "dictate" ? <TextInput accessibilityLabel={t("draft")} value={draft} onChangeText={setDraft} editable={!locked} multiline style={{ minHeight: size.target * 2, borderWidth: 1, borderColor: theme.border, color: theme.ink, padding: size.pad, writingDirection: rtl ? "rtl" : "ltr" }} /> : null}
          <View style={{ gap: size.gap }}>
            {controls.map((item) => (
              <Pressable key={item.id} accessibilityRole="button" disabled={locked} onPress={() => append(item.id)} style={{ ...literacyTileStyle(register), justifyContent: "center", paddingHorizontal: size.pad, borderWidth: 1, borderColor: theme.border, borderRadius: NATIVE_TOKENS.radius.md }}>
                <Text style={{ color: theme.ink, writingDirection: rtl ? "rtl" : "ltr" }}>{("text" in item ? item.text : item.label)}</Text>
              </Pressable>
            ))}
          </View>
          {isSequence ? (
            <View accessibilityLabel={t("sequenceTray")} style={{ gap: size.gap }}>
              {tray.order.map((id, index) => {
                const token = tokens.find((item) => item.id === id);
                return (
                  <View key={`${id}-${index}`} style={{ flexDirection: "row", gap: size.gap }}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`${token?.text ?? id}${triedOrder.includes(id) ? `, ${t("tried")}` : ""}`} onPress={() => { setTriedOrder([]); dispatch({ type: "remove", itemId: id }); }} onAccessibilityAction={(event) => {
                      const action = event.nativeEvent.actionName;
                      const horizontalDelta = action === "moveRight" ? (rtl ? -1 : 1) : action === "moveLeft" ? (rtl ? 1 : -1) : 0;
                      if (action === "moveUp" || action === "moveDown" || horizontalDelta) {
                        if (horizontalDelta) moveToken(id, horizontalDelta);
                        else moveToken(id, action === "moveUp" ? -1 : 1);
                      }
                    }} accessibilityActions={[{ name: "moveUp", label: t("moveUp") }, { name: "moveDown", label: t("moveDown") }, { name: "moveLeft", label: t("moveLeft") }, { name: "moveRight", label: t("moveRight") }]} style={{ ...literacyTileStyle(register), justifyContent: "center", paddingHorizontal: size.pad, borderWidth: 1, borderColor: theme.border, opacity: triedOrder.includes(id) ? 0.55 : 1 }}>
                      <Text style={{ color: theme.ink, writingDirection: rtl ? "rtl" : "ltr" }}>{token?.text ?? id}{triedOrder.includes(id) ? ` — ${t("tried")}` : ""}</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={t("moveUp")} disabled={locked || index === 0} onPress={() => moveToken(id, -1)} style={{ ...literacyTileStyle(register), justifyContent: "center" }}><Text>↑</Text></Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={t("moveDown")} disabled={locked || index === tray.order.length - 1} onPress={() => moveToken(id, 1)} style={{ ...literacyTileStyle(register), justifyContent: "center" }}><Text>↓</Text></Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={t("remove")} disabled={locked} onPress={() => { setTriedOrder([]); dispatch({ type: "remove", itemId: id }); }} style={{ ...literacyTileStyle(register), justifyContent: "center" }}><Text>−</Text></Pressable>
                  </View>
                );
              })}
            </View>
          ) : null}
          <Text accessibilityLiveRegion="polite" style={{ color: theme.ink }}>{describeSequenceTrayState(tray, (key, values) => t(key, values), Object.fromEntries(tokens.map((item) => [item.id, item.text])))}</Text>
        </>
      )}
      {singleSwitch ? <View style={{ flexDirection: "row", gap: size.gap }}>
        <Pressable accessibilityRole="button" disabled={!controls.length || locked} onPress={() => setScanIndex((index) => (index + 1) % Math.max(controls.length, 1))} style={{ ...literacyTileStyle(register), justifyContent: "center" }}><Text style={{ color: theme.primary }}>{t("scanNext")}</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={!controls.length || locked} onPress={() => controls[scanIndex] && append(controls[scanIndex]!.id)} style={{ ...literacyTileStyle(register), justifyContent: "center" }}><Text style={{ color: theme.primary }}>{t("scanSelect")}</Text></Pressable>
      </View> : null}
      <BandStatusNative>{state.message}</BandStatusNative>
      <BandActionButton testID="band-check" label={t("check")} tutor={tutor} disabled={locked} onPress={submit} target={size.target} />
    </View>
  );
}
