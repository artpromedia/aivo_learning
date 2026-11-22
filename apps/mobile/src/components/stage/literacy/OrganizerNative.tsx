import * as React from "react";
import { literacyTileStyle } from "./literacyTileStyle";
import { Pressable, View } from "react-native";
import { Text, TextInput } from "../../ApprovedType";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { createSlotPlacementState, describeSlotPlacementState, isRtlLang, slotPlacementReducer } from "@aivo/lesson-shell/client";
import { useTranslations, type TFn } from "@mobile/i18n";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import type { SupportLadder } from "@/components/learner/stage/band/useSupportLadderCore";
import { BandActionButton, BandStatusNative, useBandStatus } from "../band/bandNativeUi";

export function OrganizerNative({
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
  const bandT = useTranslations("learner.lesson.stage.band") as TFn;
  const activity = scene.bandActivity?.kind === "organizer" ? scene.bandActivity : null;
  const [placement, dispatch] = React.useReducer(
    (state, action) => slotPlacementReducer(state, action),
    undefined,
    () => createSlotPlacementState(),
  );
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [triedAssignments, setTriedAssignments] = React.useState<Record<string, string>>({});
  const [scanIndex, setScanIndex] = React.useState(0);
  const state = useBandStatus(scene, ladder, bandT);
  const size = NATIVE_TOKENS.register[register];
  const theme = NATIVE_TOKENS.workspace;
  if (!activity?.slots.length) return null;

  const slots = activity.slots;
  const cards = activity.cards ?? [];
  const rtl = isRtlLang(activity.lang ?? scene.targetVoice);
  const targets = [
    ...cards.map((card) => ({ type: "card" as const, id: card.id, label: card.text })),
    ...slots.map((slot) => ({ type: "slot" as const, id: slot.id, label: slot.label })),
  ];
  const locked = awaitingNext || ladder.resolved || ladder.pending || state.checking;
  const description = describeSlotPlacementState(
    placement,
    (key, values) => t(key, values),
    { items: Object.fromEntries(cards.map((card) => [card.id, card.text])) },
  );
  const activate = (target: (typeof targets)[number]) => {
    setTriedAssignments({});
    if (target.type === "card") dispatch({ type: "select", itemId: target.id });
    else dispatch({ type: "place", slotId: target.id, capacity: slots.find((slot) => slot.id === target.id)?.capacity ?? 1 });
  };
  const submit = () => {
    const response: SceneResponse = scene.answer.kind === "assignments"
      ? {
          assignments: { ...placement.assignments },
          ...(Object.keys(drafts).length ? { drafts: { ...drafts } } : {}),
        }
      : { drafts: { ...drafts } };
    void state.check(response, scene.oops ?? t("keepWorking"), () => {
      if (scene.answer.kind === "assignments") setTriedAssignments({ ...placement.assignments });
    });
  };

  return (
    <View testID="literacy-organizer" style={{ gap: size.gap, padding: size.pad, backgroundColor: theme.card, borderColor: theme.border, borderWidth: 1, borderRadius: NATIVE_TOKENS.radius.lg }}>
      <Text style={{ color: theme.ink, fontSize: size.typePrompt, fontWeight: "700" }}>{activity.template}</Text>
      {activity.passages?.map((passage) => (
        <View key={passage.id} style={{ gap: size.gap, padding: size.pad, borderWidth: 1, borderColor: theme.border, borderRadius: NATIVE_TOKENS.radius.md }}>
          {passage.title ? <Text style={{ color: theme.ink, fontWeight: "700" }}>{passage.title}</Text> : null}
          {passage.source ? <Text style={{ color: theme.ink }}>{passage.source}</Text> : null}
          <Text style={{ color: theme.ink, fontSize: size.typeBody, writingDirection: rtl ? "rtl" : "ltr", textAlign: rtl ? "right" : "left" }}>{passage.text}</Text>
        </View>
      ))}
      {cards.length ? (
        <View accessibilityLabel={t("availableCards")} style={{ gap: size.gap }}>
          {cards.map((card) => (
            <Pressable key={card.id} accessibilityRole="button" accessibilityState={{ selected: placement.selectedItemId === card.id }} disabled={locked} onPress={() => activate({ type: "card", id: card.id, label: card.text })} style={{ ...literacyTileStyle(register), justifyContent: "center", paddingHorizontal: size.pad, borderWidth: 1, borderColor: placement.selectedItemId === card.id ? theme.primary : theme.border, borderRadius: NATIVE_TOKENS.radius.md }}>
              <Text style={{ color: theme.ink, writingDirection: rtl ? "rtl" : "ltr", opacity: triedAssignments[card.id] ? 0.55 : 1 }}>{card.glyph ? `${card.glyph} ` : ""}{card.text}{triedAssignments[card.id] ? ` — ${t("tried")}` : ""}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={{ gap: size.gap }}>
        {slots.map((slot) => {
          const assigned = Object.entries(placement.assignments).filter(([, slotId]) => slotId === slot.id).map(([id]) => id);
          return (
            <View key={slot.id} style={{ gap: size.gap, borderWidth: 1, borderColor: theme.border, borderRadius: NATIVE_TOKENS.radius.md, padding: size.pad }}>
              <Text style={{ color: theme.ink, fontWeight: "700" }}>{slot.label}</Text>
              {slot.kind === "text" ? (
                <TextInput accessibilityLabel={slot.label} value={drafts[`text:${slot.id}`] ?? ""} editable={!locked} multiline onChangeText={(value) => { setTriedAssignments({}); setDrafts((current) => ({ ...current, [`text:${slot.id}`]: value })); }} style={{ minHeight: size.target * 2, borderWidth: 1, borderColor: theme.border, color: theme.ink, padding: size.pad, writingDirection: rtl ? "rtl" : "ltr" }} />
              ) : (
                <>
                  <Pressable accessibilityRole="button" accessibilityLabel={t("placeInSlot", { slot: slot.label })} disabled={locked || !placement.selectedItemId} onPress={() => activate({ type: "slot", id: slot.id, label: slot.label })} style={{ ...literacyTileStyle(register), justifyContent: "center", paddingHorizontal: size.pad }}>
                    <Text style={{ color: theme.primary }}>{t("placeCard")}</Text>
                  </Pressable>
                  {assigned.map((id) => (
                    <Pressable key={id} accessibilityRole="button" accessibilityLabel={t("moveCardBack", { card: cards.find((card) => card.id === id)?.text ?? id })} disabled={locked} onPress={() => { setTriedAssignments({}); dispatch({ type: "return", itemId: id }); }} style={{ ...literacyTileStyle(register), justifyContent: "center" }}>
                      <Text style={{ color: theme.ink }}>{cards.find((card) => card.id === id)?.text ?? id}{triedAssignments[id] === slot.id ? ` — ${t("tried")}` : ""} −</Text>
                    </Pressable>
                  ))}
                </>
              )}
            </View>
          );
        })}
      </View>
      {singleSwitch ? <View style={{ flexDirection: "row", gap: size.gap }}>
        <Pressable accessibilityRole="button" disabled={!targets.length || locked} onPress={() => setScanIndex((index) => (index + 1) % Math.max(targets.length, 1))} style={{ ...literacyTileStyle(register), justifyContent: "center" }}><Text style={{ color: theme.primary }}>{t("scanNext")}</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={!targets.length || locked} onPress={() => targets[scanIndex] && activate(targets[scanIndex]!)} style={{ ...literacyTileStyle(register), justifyContent: "center" }}><Text style={{ color: theme.primary }}>{t("scanSelect")}</Text></Pressable>
      </View> : null}
      <Text accessibilityLiveRegion="polite" style={{ color: theme.ink }}>{description}</Text>
      <BandStatusNative>{state.message}</BandStatusNative>
      <BandActionButton testID="band-check" label={t("check")} tutor={tutor} disabled={locked} onPress={submit} target={size.target} />
    </View>
  );
}
