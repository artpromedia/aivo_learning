/**
 * InkCanvasNative — the free-draw `ink` primitive on Expo, replacing the
 * acknowledge-only fallback that used to stand in for it natively.
 *
 * The design ("Adaptive Lesson Shell" Pad ~l.325 / Phone ~l.330) is a plain
 * drawing field: four colour swatches, "Start over", a soft lilac canvas, and
 * "I'm done ✨". There is no scoring — ink scenes carry `answer: { kind:
 * "none" }`, so finishing submits the same UNSCORED `{ sceneResponse: {} }`
 * the shell already sends for acknowledge-style scenes and the server lands it
 * as accepted. Nothing here invents a verdict, and nothing claims the drawing
 * was "read": strokes stay on the device — only the fact that the learner drew
 * and finished travels, as the `stage_ink_strokes` / `stage_answer_submit`
 * events the design's `inkDown` / `doneInk` log.
 *
 * Drawing is react-native-svg + the core touch responder — the exact pattern
 * already proven in ScratchPadCanvasNative (no new dependency; stylus touches
 * arrive on the same path). Every control is a switch-scan target; the canvas
 * itself is a drawing surface, not a control, so it stays out of the scan
 * cycle and is described to screen readers instead.
 */
import * as React from "react";
import { Pressable, StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from "react-native";
import { Text } from "../ApprovedType";
import Svg, { Path } from "react-native-svg";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import type { AnswerResponse, ClientStep, TutorShellIdentity } from "@aivo/lesson-shell/client";
import type { AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";
import { C, FONT, RADIUS } from "@mobile/theme";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";

export interface InkCanvasNativeProps {
  /** The WIRE step (C03: `ClientStep`, no key, no scene scoring rule). */
  step: ClientStep;
  scene: ClientSceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  /** Already accommodation-resolved by the caller (simplifiedCopy aware). */
  prompt: string;
  largeText?: boolean;
  /**
   * Same seam as the other native stage renderers: the shell's `answer`
   * resolves with the verdict, `null` when none landed, or the not-sent
   * sentinel. Ink is unscored (`answer.kind === "none"`), so nothing here
   * renders from it; the shell's own error line reports a failed save.
   */
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: "tap" | "type" | "voice",
    opts?: { hintsUsed?: number },
  ) => Promise<Pick<AnswerResponse, "result" | "feedback"> | AnswerNotSent | null | void>;
  /** LearnerEvent stream — same sink the other native stage primitives use. */
  onLearnerEvent?: (type: string, payload: Record<string, string | number | boolean>) => void;
}

interface InkStroke {
  id: string;
  color: string;
  points: Array<{ x: number; y: number }>;
}

/** Design swatch row: purple · sky · emerald · amber, from the token palette. */
const INK_COLORS = [C.primary, C.infoAccentSky, C.green, C.amber];
const STROKE_WIDTH = 6;
const CANVAS_HEIGHT = 260;

function pathFor(stroke: InkStroke): string {
  if (stroke.points.length === 0) return "";
  const [head, ...rest] = stroke.points;
  // A single tap still needs to leave a mark — repeat the point so the round
  // linecap paints a dot rather than an empty path.
  if (rest.length === 0) return `M ${head.x} ${head.y} L ${head.x} ${head.y}`;
  return `M ${head.x} ${head.y}` + rest.map((p) => ` L ${p.x} ${p.y}`).join("");
}

export function InkCanvasNative({
  scene,
  tutor,
  awaitingNext,
  prompt,
  largeText,
  onAnswer,
  onLearnerEvent,
}: InkCanvasNativeProps) {
  const t = useTranslations("learner.lesson");
  const [color, setColor] = React.useState(INK_COLORS[0]);
  const [strokes, setStrokes] = React.useState<InkStroke[]>([]);
  const [live, setLive] = React.useState<InkStroke | null>(null);
  const [width, setWidth] = React.useState(0);
  const submittedRef = React.useRef(false);
  const pointsRef = React.useRef<Array<{ x: number; y: number }>>([]);
  const colorRef = React.useRef(color);
  colorRef.current = color;
  const strokeCountRef = React.useRef(0);

  const onLearnerEventRef = React.useRef(onLearnerEvent);
  onLearnerEventRef.current = onLearnerEvent;
  const emitEvent = React.useCallback(
    (type: string, payload: Record<string, string | number | boolean> = {}) => {
      onLearnerEventRef.current?.(type, { sceneId: scene.sceneId, ...payload });
    },
    [scene.sceneId],
  );

  const drawable = !awaitingNext && !submittedRef.current;

  const pointOf = (event: GestureResponderEvent) => ({
    x: Math.round(event.nativeEvent.locationX * 100) / 100,
    y: Math.round(event.nativeEvent.locationY * 100) / 100,
  });

  const startStroke = (event: GestureResponderEvent) => {
    if (!drawable) return;
    const first = pointOf(event);
    pointsRef.current = [first];
    setLive({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, color: colorRef.current, points: [first] });
    // Design `inkDown`: the stroke START is the logged evidence of ink work.
    strokeCountRef.current += 1;
    emitEvent("stage_ink_strokes", { strokeCount: strokeCountRef.current });
  };

  const moveStroke = (event: GestureResponderEvent) => {
    if (!live) return;
    pointsRef.current = [...pointsRef.current, pointOf(event)];
    setLive({ ...live, points: pointsRef.current });
  };

  const endStroke = () => {
    if (!live) return;
    const finished = { ...live, points: pointsRef.current };
    pointsRef.current = [];
    setLive(null);
    if (finished.points.length === 0) return;
    setStrokes((prev) => [...prev, finished]);
  };

  const startOver = () => {
    pointsRef.current = [];
    setLive(null);
    setStrokes([]);
  };

  const done = () => {
    if (!drawable) return;
    submittedRef.current = true;
    emitEvent("stage_answer_submit", { verdict: "accepted", strokeCount: strokeCountRef.current });
    // Unscored by contract (`answer.kind === "none"`): the server lands it as
    // accepted — the same submit the acknowledge-scene path already uses.
    void onAnswer({ sceneResponse: {} }, "tap");
  };

  return (
    <View style={s.card}>
      <Text style={[s.prompt, largeText && s.largeText]}>{prompt || scene.prompt}</Text>
      {scene.greet ? <Text style={s.greet}>{scene.greet}</Text> : null}

      <View style={s.toolRow}>
        {INK_COLORS.map((swatch, i) => (
          <ScanTarget
            key={swatch}
            onActivate={() => setColor(swatch)}
            label={t("stage.a11yInkColor", { number: i + 1 })}
            enabled={drawable}
            radius={19}
          >
            <Pressable
              onPress={() => setColor(swatch)}
              disabled={!drawable}
              accessibilityRole="button"
              accessibilityLabel={t("stage.a11yInkColor", { number: i + 1 })}
              accessibilityState={{ selected: color === swatch }}
              style={[
                s.swatch,
                { backgroundColor: swatch, borderColor: color === swatch ? C.ink : C.primaryBorderLight },
                color === swatch && s.swatchOn,
              ]}
            />
          </ScanTarget>
        ))}
        <View style={{ flex: 1 }} />
        <ScanTarget
          onActivate={startOver}
          label={t("inkStartOver")}
          enabled={drawable && (strokes.length > 0 || live !== null)}
          radius={999}
        >
          <Pressable
            onPress={startOver}
            disabled={!drawable}
            accessibilityRole="button"
            accessibilityLabel={t("inkStartOver")}
            style={[s.startOver, !drawable && s.disabled]}
          >
            <Text style={s.startOverText}>{t("inkStartOver")}</Text>
          </Pressable>
        </ScanTarget>
      </View>

      <View
        onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => drawable}
        onMoveShouldSetResponder={() => drawable}
        onResponderGrant={startStroke}
        onResponderMove={moveStroke}
        onResponderRelease={endStroke}
        onResponderTerminate={endStroke}
        accessible
        accessibilityLabel={t("a11y.inkCanvas")}
        style={s.canvas}
      >
        {width > 0 ? (
          <Svg width={width} height={CANVAS_HEIGHT}>
            {strokes.map((stroke) => (
              <Path
                key={stroke.id}
                d={pathFor(stroke)}
                fill="none"
                stroke={stroke.color}
                strokeWidth={STROKE_WIDTH}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            {live ? (
              <Path
                d={pathFor(live)}
                fill="none"
                stroke={live.color}
                strokeWidth={STROKE_WIDTH}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}
          </Svg>
        ) : null}
      </View>

      <ScanTarget onActivate={done} label={t("inkImDone")} enabled={drawable} radius={999}>
        <Pressable
          onPress={done}
          disabled={!drawable}
          accessibilityRole="button"
          accessibilityLabel={t("inkImDone")}
          style={[s.doneBtn, { backgroundColor: tutor.color }, !drawable && s.disabled]}
        >
          <Text style={s.doneBtnText}>{t("inkImDone")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 16, marginBottom: 14 },
  prompt: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: C.ink, lineHeight: 24, marginBottom: 6 },
  largeText: { fontSize: 22, lineHeight: 30 },
  greet: { fontSize: 13, fontWeight: "700", color: C.muted, marginBottom: 10 },
  toolRow: { flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 10 },
  swatch: { width: 38, height: 38, borderRadius: 19, borderWidth: 2 },
  swatchOn: { borderWidth: 3 },
  startOver: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.pill, paddingHorizontal: 15, minHeight: 42, alignItems: "center", justifyContent: "center" },
  startOverText: { fontSize: 12.5, fontWeight: "800", color: C.ink2 },
  canvas: { height: CANVAS_HEIGHT, backgroundColor: C.primaryWash9, borderWidth: 1, borderColor: C.primaryBorderLight, borderRadius: RADIUS.banner, overflow: "hidden" },
  doneBtn: { marginTop: 12, borderRadius: RADIUS.pill, minHeight: 48, alignItems: "center", justifyContent: "center" },
  doneBtnText: { color: C.white, fontWeight: "800", fontSize: 14.5 },
  disabled: { opacity: 0.5 },
});
