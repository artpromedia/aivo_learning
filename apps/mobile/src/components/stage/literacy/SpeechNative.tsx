import * as React from "react";
import { Icon } from "@mobile/icons";
import { literacyTileStyle } from "./literacyTileStyle";
import { Pressable, View } from "react-native";
import { Text, TextInput } from "../../ApprovedType";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { isRtlLang } from "@aivo/lesson-shell/client";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { useTranslations, type TFn } from "@mobile/i18n";
import { speakStageText } from "../stageSpeech";
import type { SupportLadder } from "@/components/learner/stage/band/useSupportLadderCore";
import { BandActionButton, BandStatusNative, useBandStatus } from "../band/bandNativeUi";

interface SpeechNativeProps {
  scene: ClientSceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  ladder: SupportLadder;
  register: AgeBand;
  singleSwitch?: boolean;
}

export function RehearseNative({ scene, tutor, awaitingNext, ladder, register, singleSwitch }: SpeechNativeProps) {
  const t = useTranslations("learner.lesson.stage.literacy") as TFn;
  const bandT = useTranslations("learner.lesson.stage.band") as TFn;
  const activity = scene.bandActivity?.kind === "rehearse" ? scene.bandActivity : null;
  const [sequence, setSequence] = React.useState<string[]>([]);
  const [notes, setNotes] = React.useState("");
  const [values, setValues] = React.useState<Record<string, number>>({});
  const [adultChecked, setAdultChecked] = React.useState(false);
  const [tried, setTried] = React.useState<string[]>([]);
  const [scan, setScan] = React.useState(0);
  const state = useBandStatus(scene, ladder, bandT);
  const size = NATIVE_TOKENS.register[register];
  if (!activity) return null;
  const locked = ladder.resolved || ladder.pending || awaitingNext || state.checking;
  const pictures: Array<{ id: string; label: string; glyph?: string }> = activity.pictures
    ?? activity.cards?.map((card) => ({ id: card.id, label: card.text }))
    ?? [];
  const checklistValues = Object.fromEntries(activity.checklist.map((item) => [item.id, values[item.id] ?? 0]));
  const response: SceneResponse = activity.mode === "retell"
    ? { sequence: [...sequence] }
    : { drafts: { plan: notes }, values: { ...checklistValues, adultChecked: adultChecked ? 1 : 0 } };
  const submit = () => void state.check(response, scene.oops ?? t("keepWorking"), () => setTried(activity.mode === "retell" ? [...sequence] : Object.keys(checklistValues)));
  const scanTargets = activity.mode === "retell" ? pictures.map(({ id }) => `picture:${id}`) : activity.checklist.map(({ id }) => `check:${id}`);
  const selectScanTarget = () => {
    const target = scanTargets[scan];
    if (target?.startsWith("picture:")) {
      const id = target.slice(8);
      setSequence((current) => current.includes(id) ? current : [...current, id]);
    } else if (target?.startsWith("check:")) {
      const id = target.slice(6);
      setValues((current) => ({ ...current, [id]: current[id] ? 0 : 1 }));
    }
  };
  const target = literacyTileStyle(register);
  const rtl = isRtlLang(activity.lang ?? scene.targetVoice);
  return <View testID="literacy-rehearse" style={{ gap: size.gap, padding: size.pad }}>
    <Text>{t("speechPracticeNote")}</Text>
    {activity.model ? <View><Text>{activity.model.cue ?? t("modelLine")}</Text><Text style={{ writingDirection: rtl ? "rtl" : "ltr" }}>{activity.model.text}</Text><Pressable accessibilityRole="button" style={target} disabled={locked} onPress={() => speakStageText(activity.model!.text, { language: activity.lang ?? scene.targetVoice })}><Text>{t("hearModel")}</Text></Pressable></View> : null}
    {activity.mode === "retell" ? <>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }} accessibilityLabel={t("rehearsePictures")}>{pictures.map((picture) => <Pressable key={picture.id} accessibilityRole="button" accessibilityState={{ selected: sequence.includes(picture.id) }} style={target} disabled={locked} onPress={() => { setTried([]); setSequence((current) => current.includes(picture.id) ? current.filter((id) => id !== picture.id) : [...current, picture.id]); }}><Text>{picture.glyph ? `${picture.glyph} ` : ""}{picture.label}</Text></Pressable>)}</View>
      <View accessibilityLabel={t("retellOrder")} style={{ gap: size.gap }}>{sequence.map((id, index) => <Pressable key={id} accessibilityRole="button" style={target} disabled={locked} onPress={() => { setTried([]); setSequence((current) => current.filter((item) => item !== id)); }}><Text>{pictures.find((picture) => picture.id === id)?.label}{tried.includes(id) ? ` — ${t("tried")}` : ""} ({index + 1})</Text></Pressable>)}</View>
    </> : null}
    <View accessibilityLabel={t("selfCheck")} style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>{activity.checklist.map((item) => <Pressable key={item.id} accessibilityRole="button" style={target} disabled={locked} accessibilityState={{ checked: Boolean(values[item.id]) }} onPress={() => { setTried([]); setValues((current) => ({ ...current, [item.id]: current[item.id] ? 0 : 1 })); }}><Text>{item.label}{tried.includes(item.id) ? ` — ${t("tried")}` : ""}</Text></Pressable>)}</View>
    <TextInput accessibilityLabel={t("planNotes")} editable={!locked} multiline value={notes} onChangeText={(value) => { setTried([]); setNotes(value); }} style={{ ...literacyTileStyle(register), textAlignVertical: "top", borderWidth: 1, padding: size.pad }} />
    <Pressable accessibilityRole="button" accessibilityState={{ checked: adultChecked }} style={target} disabled={locked} onPress={() => { setTried([]); setAdultChecked((value) => !value); }}><Text>{t("adultChecked")}</Text></Pressable>
    {singleSwitch ? <View style={{ flexDirection: "row", gap: size.gap }}><Pressable accessibilityRole="button" style={target} disabled={locked || !scanTargets.length} onPress={() => setScan((index) => (index + 1) % Math.max(scanTargets.length, 1))}><Text>{t("scanNext")}</Text></Pressable><Pressable accessibilityRole="button" style={target} disabled={locked || !scanTargets.length} onPress={selectScanTarget}><Text>{t("scanSelect")}</Text></Pressable></View> : null}
    <BandStatusNative>{state.message}</BandStatusNative>
    <BandActionButton testID="band-check" label={t("check")} tutor={tutor} disabled={locked} onPress={submit} target={size.target} />
  </View>;
}

export function ConverseNative({ scene, tutor, awaitingNext, ladder, register, singleSwitch }: SpeechNativeProps) {
  const t = useTranslations("learner.lesson.stage.literacy") as TFn;
  const bandT = useTranslations("learner.lesson.stage.band") as TFn;
  const activity = scene.bandActivity?.kind === "converse" ? scene.bandActivity : null;
  const [assignments, setAssignments] = React.useState<Record<string, string>>({});
  const [tried, setTried] = React.useState<Record<string, string>>({});
  const [scan, setScan] = React.useState(0);
  const state = useBandStatus(scene, ladder, bandT);
  const size = NATIVE_TOKENS.register[register];
  if (!activity) return null;
  const locked = ladder.resolved || ladder.pending || awaitingNext || state.checking;
  const turnsTaken = Object.keys(assignments).length;
  const target = literacyTileStyle(register);
  const submit = () => void state.check({ assignments: { ...assignments } }, scene.oops ?? t("keepWorking"), () => setTried({ ...assignments }));
  const options = activity.turns.flatMap((turn) => turn.options.map((option) => ({ turnId: turn.id, optionId: option.id })));
  return <View testID="literacy-converse" style={{ gap: size.gap, padding: size.pad }}>
    <Text>{t("speechPracticeNote")}</Text>
    {activity.goal ? <Text>{t("conversationGoal")}: {activity.goal}</Text> : null}
    <View accessibilityRole="progressbar" accessibilityLabel={t("turnProgress")} accessibilityValue={{ min: 0, max: activity.turns.length, now: turnsTaken }} style={{ height: 12, backgroundColor: NATIVE_TOKENS.workspace.border, borderRadius: 999, overflow: "hidden" }}>
      <View style={{ width: `${(turnsTaken / activity.turns.length) * 100}%`, height: "100%", backgroundColor: NATIVE_TOKENS.workspace.primary }} />
    </View>
    {activity.turns.map((turn) => <View key={turn.id} style={{ gap: size.gap }}>
      <Text style={{ writingDirection: isRtlLang(activity.lang ?? scene.targetVoice) ? "rtl" : "ltr" }}>{activity.partner.name}: {turn.line}</Text>
      {assignments[turn.id] ? <Text style={{ writingDirection: isRtlLang(activity.lang ?? scene.targetVoice) ? "rtl" : "ltr" }}>{t("yourReply")}: {turn.options.find((option) => option.id === assignments[turn.id])?.text}</Text> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: size.gap }}><Icon name="messages" size={16} /><Text>{t("turnCue")}</Text></View>
      <View style={{ gap: size.gap }}>{turn.options.map((option) => <Pressable key={option.id} accessibilityRole="button" style={target} disabled={locked} accessibilityState={{ selected: assignments[turn.id] === option.id }} onPress={() => { setTried({}); setAssignments((current) => ({ ...current, [turn.id]: option.id })); }}><Text style={{ writingDirection: isRtlLang(activity.lang ?? scene.targetVoice) ? "rtl" : "ltr" }}>{assignments[turn.id] === option.id ? "✓ " : ""}{option.text}{tried[turn.id] === option.id ? ` — ${t("tried")}` : ""}</Text></Pressable>)}</View>
    </View>)}
    {singleSwitch ? <View style={{ flexDirection: "row", gap: size.gap }}><Pressable accessibilityRole="button" style={target} disabled={locked} onPress={() => setScan((index) => (index + 1) % Math.max(options.length, 1))}><Text>{t("scanNext")}</Text></Pressable><Pressable accessibilityRole="button" style={target} disabled={locked || !options.length} onPress={() => { const selected = options[scan]; if (selected) setAssignments((current) => ({ ...current, [selected.turnId]: selected.optionId })); }}><Text>{t("scanSelect")}</Text></Pressable></View> : null}
    <BandStatusNative>{state.message}</BandStatusNative>
    <BandActionButton testID="band-check" label={t("check")} tutor={tutor} disabled={locked} onPress={submit} target={size.target} />
  </View>;
}
