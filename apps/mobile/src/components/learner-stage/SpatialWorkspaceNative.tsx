import * as React from "react";
import { AccessibilityInfo, Animated, AppState, findNodeHandle, PanResponder, View, useWindowDimensions, type ViewStyle } from "react-native";
import { Text, TextInput } from "../ApprovedType";
import Svg, { Path, Text as SvgText, G } from "react-native-svg";
import * as Crypto from "expo-crypto";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { contentTransform, dragActivated, normalizedPoint, replaySpatial, snapTarget, SPATIAL_MOTION, type LearnerStageRenderContext, type SpatialScene } from "@aivo/stage-runtime/learner";
import { useSpatialWorkspace } from "@/lib/lesson-shell/useSpatialWorkspace";
import type { StagePreferences } from "../../../../../packages/stage-ui/src/learner-stage-types";
import { useTranslations } from "@mobile/i18n";
import { RADIUS } from "@mobile/theme";
import { applyMathKeypadKey } from "@aivo/learner-ui/math-keypad";
import { MathKeypadNative } from "../MathKeypadNative";
import { StageAction } from "./StageAction.native";
import { StageInkLayerNative } from "./StageInkLayerNative";

function Movable({ children, enabled, reducedMotion, style, onStart, onCancel, onDrop }: { children: React.ReactNode; enabled: boolean; reducedMotion: boolean; style: ViewStyle; onStart(id: string): void; onCancel(id: string): void; onDrop(id: string, x: number, y: number, dx: number, dy: number, settle: (x: number, y: number) => void): void }) {
  const translate = React.useRef(new Animated.ValueXY()).current;
  const latest = React.useRef({ enabled, reducedMotion, onStart, onCancel, onDrop }); latest.current = { enabled, reducedMotion, onStart, onCancel, onDrop };
  const frame = React.useRef(0), gesture = React.useRef("");
  const releaseTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const reset = () => { cancelAnimationFrame(frame.current); if (releaseTimer.current) clearTimeout(releaseTimer.current); translate.stopAnimation(); translate.setValue({ x: 0, y: 0 }); };
  const settle = (x: number, y: number) => {
    reset(); if (latest.current.reducedMotion) return;
    translate.setValue({ x, y });
    Animated.spring(translate, { toValue: { x: 0, y: 0 }, stiffness: SPATIAL_MOTION.stiffness, damping: SPATIAL_MOTION.damping, mass: SPATIAL_MOTION.mass, useNativeDriver: true }).start();
    releaseTimer.current = setTimeout(reset, SPATIAL_MOTION.releaseMaxMs);
  };
  const responder = React.useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_e, g) => latest.current.enabled && dragActivated({ x: 0, y: 0 }, { x: g.dx, y: g.dy }),
    onPanResponderGrant: () => { gesture.current = Crypto.randomUUID(); latest.current.onStart(gesture.current); },
    onPanResponderMove: (_e, g) => { cancelAnimationFrame(frame.current); frame.current = requestAnimationFrame(() => translate.setValue({ x: g.dx, y: g.dy })); },
    onPanResponderRelease: (_e, g) => { const id = gesture.current; gesture.current = ""; cancelAnimationFrame(frame.current); if (id) latest.current.onDrop(id, g.moveX, g.moveY, g.dx, g.dy, settle); else reset(); },
    onPanResponderTerminate: () => { latest.current.onCancel(gesture.current); gesture.current = ""; reset(); },
    onPanResponderTerminationRequest: () => true,
  }), [translate]);
  React.useEffect(() => () => { if (gesture.current) latest.current.onCancel(gesture.current); reset(); }, []);
  React.useEffect(() => { const listener = AppState.addEventListener("change", (state) => { if (state !== "active" && gesture.current) { latest.current.onCancel(gesture.current); gesture.current = ""; reset(); } }); return () => listener.remove(); }, []);
  React.useEffect(() => { if (!enabled && gesture.current) { latest.current.onCancel(gesture.current); gesture.current = ""; reset(); } }, [enabled]);
  return <Animated.View style={[style, { transform: translate.getTranslateTransform() }]} {...responder.panHandlers}>{children}</Animated.View>;
}

export function SpatialWorkspaceNative({ context, scene, preferences }: { context: LearnerStageRenderContext; scene: SpatialScene; preferences: StagePreferences }) {
  const t = useTranslations("learnerStageCanvas");
  const work = useSpatialWorkspace(context, scene, Crypto.randomUUID);
  const palette = T.themes[preferences.theme];
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 760;
  const [view, setView] = React.useState<"work" | "answer">("work");
  const [size, setSize] = React.useState({ left: 0, top: 0, width: 640, height: 400 });
  const [more, setMore] = React.useState(false), [confirmClear, setConfirmClear] = React.useState(false), [targetIndex, setTargetIndex] = React.useState(0);
  const area = React.useRef<View>(null), answerInput = React.useRef<TextInput>(null);
  const sourceRefs = React.useRef(new Map<string, View>());
  const bounds = contentTransform(size);
  const positions = replaySpatial(scene, work.operations);
  const text = { color: palette.ink, fontFamily: "DMSans_400Regular", fontSize: T.type.body, lineHeight: T.type.bodyLine };
  const card = { backgroundColor: palette.card, borderColor: palette.border, borderWidth: 2, borderRadius: RADIUS.lg, padding: T.geometry.gap };
  const action = (id: string, label: string, onPress: () => void, disabled = false) => <StageAction key={id} actionId={`canvas-${id}`} preferences={preferences} label={label} onPress={onPress} disabled={disabled}>{label}</StageAction>;
  const place = (target: string, method: "select-place" | "switch" | "accessibility" = "select-place") => { if (!work.selected) return; const source = sourceRefs.current.get(work.selected); work.place(work.selected, target, method); requestAnimationFrame(() => { const node = source ? findNodeHandle(source) : null; if (node) AccessibilityInfo.setAccessibilityFocus(node); }); };
  const visibleTargets: SpatialScene = { ...scene, targets: scene.targets.map((target) => ({ ...target, width: Math.max(target.width, T.geometry.target / bounds.width), height: Math.max(target.height, T.geometry.target / bounds.height) })) };
  return <View testID="spatial-workspace" accessibilityLabel={scene.name} style={{ gap: T.geometry.gap }}>
    {compact && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: T.geometry.gap }}>{action("work", t("work"), () => setView("work"))}{action("answer", t("answer"), () => { setView("answer"); requestAnimationFrame(() => answerInput.current?.focus()); })}</View>}
    <View accessibilityRole="toolbar" style={{ flexDirection: "row", flexWrap: "wrap", gap: T.geometry.gap }}>
      {action("undo", t("undo"), work.undo, !work.enabled || !work.canUndo)}
      {action("mode", t(work.writing ? "moveMode" : "writeMode"), () => work.setWriting(!work.writing), !work.enabled)}
      {action("done", t("done"), work.done, !work.enabled)}
    </View>
    <View style={{ flexDirection: compact ? "column" : "row", gap: T.geometry.gap, alignItems: "stretch" }}>
      <View style={{ flex: 1, display: compact && view !== "work" ? "none" : "flex", gap: T.geometry.gap }}>
        <Text style={text}>{scene.description}</Text>
        <View ref={area} style={{ ...card, padding: 0, height: Math.max(300, Math.min(520, width * .48)), overflow: "hidden" }} onLayout={(e) => setSize({ left: 0, top: 0, width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
          <Svg width="100%" height="100%" viewBox="0 0 1280 800" pointerEvents="none" accessible accessibilityLabel={scene.description}>
            <SvgText x="640" y="110" textAnchor="middle" fill={palette.ink} fontSize="42">{scene.modelText}</SvgText>
            {scene.representation === "prism_faces" && <G rotation={work.rotation} origin="640,300"><Path d="M550 220 L690 220 L760 170 L620 170 Z M550 220 V370 L690 370 V220 M690 370 L760 320 V170" fill="none" stroke={palette.ink} strokeWidth="4" /></G>}
            {scene.representation === "regrouping" && <Path d="M426 160V720 M854 160V720" stroke={palette.ink} strokeWidth="2" strokeDasharray="8 8" />}
          </Svg>
          <View pointerEvents="box-none" style={{ position: "absolute", left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height }}>
            {scene.targets.map((target) => <View key={target.id} style={{ position: "absolute", zIndex: work.selected ? 3 : 0, left: target.x * bounds.width, top: target.y * bounds.height, width: Math.max(T.geometry.target, target.width * bounds.width), height: Math.max(T.geometry.target, target.height * bounds.height), borderWidth: 2, borderStyle: "dashed", borderColor: palette.border, borderRadius: RADIUS.lg }}>
              <StageAction actionId={`canvas-target-${target.id}`} preferences={preferences} label={`${target.label}. ${target.description}`} disabled={!work.selected || !work.enabled || work.writing} onPress={({ source }) => place(target.id, source === "assistive" ? "accessibility" : "select-place")}>{target.label}</StageAction>
            </View>)}
            {scene.objects.map((object) => {
              const p = positions.get(object.id)!;
              return <Movable key={object.id} enabled={work.enabled && !work.writing} reducedMotion={preferences.reducedMotion} style={{ position: "absolute", left: p.x * bounds.width - T.geometry.target / 2, top: p.y * bounds.height - T.geometry.target / 2, maxWidth: bounds.width * .38 }} onStart={work.start} onCancel={work.cancel} onDrop={(id, x, y, dx, dy, settle) => {
                area.current?.measureInWindow((left, top) => {
                  const absoluteBounds = contentTransform({ ...size, left, top });
                  const target = snapTarget(visibleTargets, object.id, normalizedPoint(x, y, absoluteBounds), absoluteBounds);
                  if (target && work.place(object.id, target.id, "drag", id)) settle(dx + (p.x - target.x - target.width / 2) * bounds.width, dy + (p.y - target.y - target.height / 2) * bounds.height);
                  else { work.cancel(id); work.setStatus("invalid"); settle(dx, dy); }
                });
              }}><View ref={(node) => { if (node) sourceRefs.current.set(object.id, node); }} style={{ borderWidth: work.selected === object.id ? 3 : 0, borderColor: palette.border, borderRadius: RADIUS.lg }}>
                <StageAction focusRef={(node) => { if (node) sourceRefs.current.set(object.id, node); }} actionId={`canvas-object-${object.id}`} preferences={preferences} label={`${object.label}. ${object.description}. ${p.targetId ? scene.targets.find((t) => t.id === p.targetId)!.label : t("home")}`} disabled={!work.enabled || work.writing} selected={work.selected === object.id} onPress={() => { work.select(object.id); work.setStatus("chooseTarget"); }}>{object.label}</StageAction>
                {object.fraction && <View accessible={false} style={{ height: T.geometry.gap, flexDirection: "row", borderWidth: 1, borderColor: palette.border }}>{Array.from({ length: object.fraction.denominator }, (_, i) => <View key={i} style={{ flex: 1, minWidth: T.geometry.gap, backgroundColor: i < object.fraction!.numerator ? palette.ink : palette.card, borderRightWidth: 1, borderColor: palette.border }} />)}</View>}
              </View></Movable>;
            })}
          </View>
          <StageInkLayerNative draft={work.ink} enabled={work.enabled && work.writing} label={t("ink")} color={palette.ink} onStart={work.start} onEnd={work.finishInk} onErase={work.eraseStrokes} />
        </View>
        <Text style={text}>{t("fingerOnly")}</Text>
        {action("more", t("more"), () => setMore(!more))}
        {more && <View style={{ gap: T.geometry.gap }}>
          {scene.representation === "prism_faces" && action("rotate", t("rotate"), work.rotate)}
          {action("step-target", t("stepTarget"), () => setTargetIndex((i) => (i + 1) % scene.targets.length))}
          {action("switch-place", t("placeAt", { target: scene.targets[targetIndex].label }), () => place(scene.targets[targetIndex].id, "switch"), !work.selected)}
          <Text accessibilityLiveRegion="polite" style={text}>{scene.targets[targetIndex].label}</Text>
          {action("clear", t("clear"), () => work.ink.strokes.length > 1 || work.note ? setConfirmClear(true) : work.clear())}
          {confirmClear && <><Text style={text}>{t("clearConfirm")}</Text>{action("clear-confirm", t("clear"), () => { work.clear(); setConfirmClear(false); })}{action("clear-cancel", t("keep"), () => setConfirmClear(false))}</>}
          <Text style={text}>{t("notes")}</Text><TextInput accessibilityLabel={t("notes")} style={{ ...text, ...card, minHeight: T.geometry.target }} multiline maxLength={2000} value={work.note} onChangeText={work.setNote} />
        </View>}
      </View>
      <View accessibilityLabel={t("answer")} style={{ ...card, width: compact ? "100%" : 320, display: compact && view !== "answer" ? "none" : "flex", gap: T.geometry.gap }}>
        <Text accessibilityRole="header" style={text}>{t("answer")}</Text><Text style={text}>{t("separate")}</Text>
        {scene.answer && <><Text style={text}>{scene.answer.label}</Text><TextInput ref={answerInput} accessibilityLabel={scene.answer.label} inputMode={scene.answer.format === "number" ? "decimal" : "text"} maxLength={scene.answer.maxLength} value={work.entry} onChangeText={work.setEntry} editable={work.enabled} style={{ ...text, ...card, minHeight: T.geometry.target }} />
          {scene.answer.format === "number" && (
            <MathKeypadNative
              audience="learner"
              disabled={!work.enabled}
              capabilities={{ fractions: false, parentheses: false }}
              testIdPrefix="canvas-key"
              testID="spatial-math-keypad-native"
              labels={{ keypadLabel: t("numberPad"), backspace: t("delete") }}
              onKey={(key) =>
                work.setEntry((v) =>
                  applyMathKeypadKey(v, key, { maxLength: scene.answer!.maxLength }),
                )
              }
            />
          )}
          <Text style={text}>{t("doneThenCheck")}</Text></>}
        <Text style={text}>{t("recognitionUnavailable")}</Text>{action("keep-writing", t("keepWriting"), () => { work.setWriting(true); setView("work"); })}
      </View>
    </View>
    <Text style={text} accessibilityLiveRegion="polite" testID="canvas-status">{work.status === "placed" && work.placement ? t("placed", { object: work.placement.object, target: work.placement.target }) : t(work.status)}</Text>
  </View>;
}
