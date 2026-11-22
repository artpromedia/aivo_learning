import * as React from "react";
import { literacyTileStyle } from "./literacyTileStyle";
import { Pressable, View } from "react-native";
import { Text } from "../../ApprovedType";
import Svg, { Polyline } from "react-native-svg";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { isRtlLang } from "@aivo/lesson-shell/client";
import { useTranslations, type TFn } from "@mobile/i18n";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import type { SupportLadder } from "@/components/learner/stage/band/useSupportLadderCore";
import { BandActionButton, BandStatusNative, useBandStatus } from "../band/bandNativeUi";

export function TraceNative({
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
  const activity = scene.bandActivity?.kind === "trace" ? scene.bandActivity : null;
  const [order, setOrder] = React.useState<string[]>([]);
  const [triedOrder, setTriedOrder] = React.useState<string[]>([]);
  const [visibleCount, setVisibleCount] = React.useState(1);
  const [scanIndex, setScanIndex] = React.useState(0);
  const state = useBandStatus(scene, ladder, bandT);
  const size = NATIVE_TOKENS.register[register];
  const theme = NATIVE_TOKENS.workspace;
  if (!activity?.strokes.length) return null;

  const rtl = isRtlLang(activity.lang ?? scene.targetVoice ?? (activity.script === "arabic" ? "ar" : undefined));
  const locked = awaitingNext || ladder.resolved || ladder.pending || state.checking;
  const select = (id: string) => {
    setTriedOrder([]);
    setOrder((current) => current.includes(id) ? current : [...current, id]);
  };
  const check = () => {
    const response: SceneResponse = activity.showOrder
      ? { sequence: [...order] }
      : scene.answer.kind === "none"
        ? { drafts: { trace: activity.glyph } }
        : { sequence: [...order] };
    void state.check(response, scene.oops ?? t("keepWorking"), () => setTriedOrder([...order]));
  };
  const scanTarget = activity.strokes[scanIndex % activity.strokes.length];

  return (
    <View testID="literacy-trace" accessibilityLabel={activity.glyph} style={{ gap: size.gap, padding: size.pad, backgroundColor: theme.card, borderColor: theme.border, borderWidth: 1, borderRadius: NATIVE_TOKENS.radius.lg }}>
      <Text style={{ color: theme.ink, fontSize: size.typePrompt, fontWeight: "700", textAlign: rtl ? "right" : "left", writingDirection: rtl ? "rtl" : "ltr" }}>{activity.glyph}</Text>
      {rtl ? <Text accessibilityRole="text" style={{ color: theme.ink }}>{t("rtlDirection")}</Text> : null}
      <Svg viewBox="0 0 100 100" width="100%" height={240} accessibilityLabel={t("glyphPreview", { glyph: activity.glyph })}>
        {activity.strokes.slice(0, activity.showOrder ? activity.strokes.length : visibleCount).map((stroke) => (
          <Polyline
            key={stroke.id}
            points={stroke.path.map(([x, y]) => `${x},${y}`).join(" ")}
            fill="none"
            stroke={theme.primary}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </Svg>
      {!activity.showOrder ? (
        <Pressable accessibilityRole="button" disabled={locked || visibleCount >= activity.strokes.length} onPress={() => setVisibleCount((count) => Math.min(activity.strokes.length, count + 1))} style={{ ...literacyTileStyle(register), justifyContent: "center", paddingHorizontal: size.pad }}>
          <Text style={{ color: theme.primary }}>{t("watchNext")}</Text>
        </Pressable>
      ) : (
        <>
          <Text style={{ color: theme.ink }}>{t("orderPrompt")}</Text>
          <View style={{ gap: size.gap }}>
            {activity.strokes.map((stroke, index) => (
              <Pressable key={stroke.id} accessibilityRole="button" accessibilityState={{ selected: order.includes(stroke.id) }} disabled={locked} onPress={() => select(stroke.id)} style={{ ...literacyTileStyle(register), justifyContent: "center", paddingHorizontal: size.pad, borderWidth: 1, borderColor: order.includes(stroke.id) ? theme.primary : theme.border, borderRadius: NATIVE_TOKENS.radius.md, opacity: triedOrder.includes(stroke.id) ? 0.55 : 1 }}>
                <Text style={{ color: theme.ink }}>{index + 1}. {stroke.label}{triedOrder.includes(stroke.id) ? ` — ${t("tried")}` : ""}</Text>
              </Pressable>
            ))}
          </View>
          <Text accessibilityLabel={t("sequenceTray")} style={{ color: theme.ink }}>{order.map((id) => activity.strokes.find((stroke) => stroke.id === id)?.label ?? id).join(", ")}</Text>
        </>
      )}
      {singleSwitch ? <View style={{ flexDirection: "row", gap: size.gap }}>
        <Pressable accessibilityRole="button" disabled={locked} onPress={() => setScanIndex((index) => (index + 1) % activity.strokes.length)} style={{ ...literacyTileStyle(register), justifyContent: "center" }}><Text style={{ color: theme.primary }}>{t("scanNext")}</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={locked} onPress={() => scanTarget && select(scanTarget.id)} style={{ ...literacyTileStyle(register), justifyContent: "center" }}><Text style={{ color: theme.primary }}>{t("scanSelect")}</Text></Pressable>
      </View> : null}
      <BandStatusNative>{state.message}</BandStatusNative>
      <BandActionButton testID="band-check" label={t("check")} tutor={tutor} disabled={locked} onPress={check} target={size.target} />
    </View>
  );
}
