/**
 * teaching-segment/v1 renderer (native parity with web TeachingStudio).
 *
 * The tutor models first, one beat at a time with the caption always on
 * screen; the learner sets the pace (no autoplay, no timers, no dragging).
 * Then a guided pick, a misconception check with a reteach and a fresh pick.
 * Nothing here is scored: "I'm ready to practise" acknowledges the teach step
 * and independent evidence comes from the lesson's later server-scored steps.
 * Geometry and labels come from the shared math engine in @aivo/lesson-shell.
 */
import * as React from "react";
import { teachingVariantSourceLabelKey, type TeachingVariantId, type TeachingVariantSource } from "@aivo/lesson-shell/client";
import type { TeachingCursorProps } from "@mobile/components/teaching/TeachingTelemetry";
import { useTeachingTelemetry } from "@mobile/components/teaching/TeachingTelemetry";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "./ApprovedType";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import {
  FRACTION_VARIANT_SHAPE,
  fractionLabel,
  isEqualPartition,
  isUnitFractionPick,
  partitionGeometry,
  realizeText,
  variantCopy,
  variantForInterest,
  type FractionVariant,
  type FractionAreaModel,
  type FractionWhole,
  type TeachingSegment,
} from "@aivo/lesson-shell/client";
import { useTranslations } from "@mobile/i18n";
import { ART, C, FONT, RADIUS } from "@mobile/theme";
import { speak } from "@mobile/speak";
import { MathSceneStudioNative } from "./MathSceneStudioNative";

type Stage = "model" | "guided" | "misconception" | "reteach" | "fresh" | "done";
interface Cursor { stage: Stage; beat: number; variant: FractionVariant }

/** Exact in-app resume (backgrounding / remount). Durable cross-device resume is a server contract. */
const CURSORS = new Map<string, Cursor>();

const STAGES: readonly Stage[] = ["model", "guided", "misconception", "reteach", "fresh", "done"];
/** The server cursor as this studio's cursor, if it is one this model can show. */
function fromServer(
  server: { stage: string; beat: number; variant?: string | null } | null | undefined,
  model: FractionAreaModel,
  fallback: FractionVariant | null,
): Cursor | null {
  if (!server || !(STAGES as readonly string[]).includes(server.stage)) return null;
  const variant = model.variants.find((v) => v.variant === server.variant)?.variant ?? fallback ?? "plain";
  return { stage: server.stage as Stage, beat: Math.max(0, server.beat), variant };
}

const PAINT: Record<FractionVariant, { fill: string; empty: string; stroke: string }> = {
  plain: { fill: ART.violet600, empty: "#FFFFFF", stroke: ART.violet950 },
  train_cargo: { fill: ART.teal700, empty: ART.teal50, stroke: ART.teal900 },
  orange: { fill: ART.orange600, empty: ART.orange100, stroke: ART.orange900 },
  apple: { fill: ART.red600, empty: ART.red50, stroke: ART.red900 },
};

function wedge(cx: number, cy: number, r: number, start: number, size: number): string {
  if (size >= 1 - 1e-9) return `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0`;
  const a0 = start * 2 * Math.PI - Math.PI / 2;
  const a1 = (start + size) * 2 * Math.PI - Math.PI / 2;
  return `M ${cx} ${cy} L ${(cx + r * Math.cos(a0)).toFixed(3)} ${(cy + r * Math.sin(a0)).toFixed(3)} A ${r} ${r} 0 ${size > 0.5 ? 1 : 0} 1 ${(cx + r * Math.cos(a1)).toFixed(3)} ${(cy + r * Math.sin(a1)).toFixed(3)} Z`;
}

function WholeNative({ whole, variant, picked, index, large }: { whole: FractionWhole; variant: FractionVariant; picked?: readonly number[]; index: number; large: boolean }) {
  const t = useTranslations("learner.lesson.teaching");
  const shape = FRACTION_VARIANT_SHAPE[variant];
  const paint = PAINT[variant];
  const geo = partitionGeometry(whole);
  const shaded = new Set(picked ?? whole.shaded);
  const label = whole.label && !picked ? fractionLabel(whole) : null;
  const equal = isEqualPartition(whole);
  const aria = whole.parts === 1
    ? t("modelWhole")
    : t(equal ? "modelAria" : "modelAriaUnequal", { parts: whole.parts, shaded: shaded.size });
  return (
    <View style={s.whole} testID={`fraction-whole-${index}`} accessible accessibilityRole="image" accessibilityLabel={aria}>
      {shape === "disc" ? (
        <Svg width={140} height={140} viewBox="0 0 140 140">
          {geo.map((g) => (
            <Path key={g.index} d={wedge(70, 70, 60, g.start, g.size)} fill={shaded.has(g.index) ? paint.fill : paint.empty} stroke={paint.stroke} strokeWidth={2.5} />
          ))}
        </Svg>
      ) : (
        <Svg width="100%" height={96} viewBox="0 0 320 96">
          {shape === "panel" ? (
            <>
              <Rect x={4} y={66} width={312} height={8} rx={3} fill={ART.slate600} />
              {[40, 120, 200, 280].map((cx) => <Circle key={cx} cx={cx} cy={82} r={10} fill={ART.slate800} />)}
            </>
          ) : null}
          {geo.map((g) => (
            <Rect
              key={g.index}
              x={10 + g.start * 300}
              y={shape === "panel" ? 6 : 14}
              width={g.size * 300}
              height={shape === "panel" ? 58 : 64}
              rx={whole.parts === 1 ? 10 : 2}
              fill={shaded.has(g.index) ? paint.fill : paint.empty}
              stroke={paint.stroke}
              strokeWidth={2.5}
            />
          ))}
        </Svg>
      )}
      <Text style={[s.label, large && s.labelLarge]} testID={`fraction-label-${index}`}>{label ?? (equal ? "" : t("notEqual"))}</Text>
    </View>
  );
}

function ModelNative({ wholes, variant, picked, large }: { wholes: readonly FractionWhole[]; variant: FractionVariant; picked?: readonly number[]; large: boolean }) {
  const disc = FRACTION_VARIANT_SHAPE[variant] === "disc";
  return (
    <View style={[s.model, disc && s.modelRow]} testID={`fraction-model-${variant}`}>
      {wholes.map((w, i) => <WholeNative key={i} whole={w} variant={variant} picked={picked} index={i} large={large} />)}
    </View>
  );
}

export interface TeachingStudioNativeProps extends TeachingCursorProps {
  segment: TeachingSegment;
  tutorName: string;
  tutorColor: string;
  interestSlug: string | null;
  teachingVariantSource?: TeachingVariantSource;
  serverVariant?: TeachingVariantId | null;
  allowPictureChange?: boolean;
  large: boolean;
  /** The learner's reduced-motion preference; studios also honour the OS setting. */
  reducedMotion?: boolean;
  awaitingNext: boolean;
  cursorKey?: string | null;
  /**
   * teaching-runtime/v1: where the server says the learner was (another
   * device / a restart), used when this app has no in-memory cursor yet.
   */
  onDone: () => void;
}

type FractionNativeSegment = Omit<TeachingSegment, "model"> & { model: FractionAreaModel };

export function TeachingStudioNative(props: TeachingStudioNativeProps) {
  if (props.segment.model.kind !== "fraction_area") {
    return <MathSceneStudioNative segment={props.segment} tutorName={props.tutorName} tutorColor={props.tutorColor} large={props.large} awaitingNext={props.awaitingNext} cursorKey={props.cursorKey} initialCursor={props.initialCursor} onCursorChange={props.onCursorChange} onDone={props.onDone} />;
  }
  return <FractionTeachingStudioNative {...props} segment={props.segment as FractionNativeSegment} />;
}

function FractionTeachingStudioNative({ segment, tutorName, tutorColor, interestSlug, teachingVariantSource, serverVariant, allowPictureChange = true, large, awaitingNext, cursorKey, initialCursor, onCursorChange, onDone }: Omit<TeachingStudioNativeProps, "segment"> & { segment: FractionNativeSegment }) {
  const telemetry = useTeachingTelemetry();
  const t = useTranslations("learner.lesson.teaching");
  const model = segment.model;
  const interestVariant = React.useMemo(() => {
    const v = variantForInterest(interestSlug, model.construct);
    return v && model.variants.some((x) => x.variant === v) ? v : null;
  }, [interestSlug, model]);
  const [cursor, setCursorState] = React.useState<Cursor>(
    () => (cursorKey && CURSORS.get(cursorKey)) || fromServer(initialCursor, model, interestVariant) || { stage: "model", beat: 0, variant: interestVariant ?? "plain" },
  );
  const [learnerChangedThisSession, setLearnerChangedThisSession] = React.useState(false);
  const sourceLabel = teachingVariantSourceLabelKey({
    source: teachingVariantSource,
    serverVariant,
    interestVariant,
    currentVariant: cursor.variant,
    learnerChangedThisSession,
  });
  const touched = React.useRef(!!(cursorKey && CURSORS.get(cursorKey)) || !!initialCursor);
  const report = React.useRef(onCursorChange);
  report.current = onCursorChange;
  const first = React.useRef(true);
  React.useEffect(() => {
    // The mount state is where the learner already is; only moves are reported.
    if (first.current) { first.current = false; return; }
    report.current?.({ stage: cursor.stage, beat: cursor.beat, variant: cursor.variant });
  }, [cursor.stage, cursor.beat, cursor.variant]);
  React.useEffect(() => {
    if (!touched.current && interestVariant) setCursorState((c) => ({ ...c, variant: interestVariant }));
  }, [interestVariant]);
  const setCursor = (patch: Partial<Cursor>) => {
    touched.current = true;
    setCursorState((c) => {
      const next = { ...c, ...patch };
      if (cursorKey) CURSORS.set(cursorKey, next);
      return next;
    });
  };
  const [themeOpen, setThemeOpen] = React.useState(false);
  const [picked, setPicked] = React.useState<number[]>([]);
  const [result, setResult] = React.useState<"idle" | "right" | "hint">("idle");
  const [fails, setFails] = React.useState(0);
  const [claim, setClaim] = React.useState<"yes" | "no" | null>(null);
  const activeBeats = cursor.stage === "reteach" ? model.misconception?.reteach ?? [] : model.beats;
  const activeBeat = activeBeats[cursor.beat];
  React.useEffect(() => {
    if (activeBeat) telemetry.beatViewed({ segmentId: segment.segmentId, beat: cursor.beat, beatId: activeBeat.id, stage: cursor.stage });
  }, [activeBeat, cursor.beat, cursor.stage, segment.segmentId, telemetry]);
  React.useEffect(() => {
    if (cursor.stage === "reteach") telemetry.reteachViewed({ segmentId: segment.segmentId });
  }, [cursor.stage, segment.segmentId, telemetry]);

  const copy = variantCopy(model, cursor.variant);
  const say = (text: string) => realizeText(text, copy);
  const go = (patch: Partial<Cursor>) => {
    setPicked([]); setResult("idle"); setFails(0); setClaim(null);
    setCursor(patch);
  };

  const Btn = ({ label, onPress, primary, testID, disabled, selected }: { label: string; onPress: () => void; primary?: boolean; testID?: string; disabled?: boolean; selected?: boolean }) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      style={[primary ? s.primary : s.ghost, !primary && { borderColor: tutorColor }, selected && { backgroundColor: tutorColor }, disabled && s.disabled]}
    >
      <Text style={[primary ? s.primaryText : s.ghostText, !primary && { color: selected ? "#fff" : tutorColor }]}>{label}</Text>
    </Pressable>
  );

  const themeBar = (
    <View style={s.row} testID="teaching-theme">
      <Text style={s.meta}>
        {t("picture", { label: t(`variant.${cursor.variant}`) })}
        {sourceLabel ? ` · ${t(sourceLabel)}` : ""}
      </Text>
      {allowPictureChange && model.variants.length > 1 ? <Btn label={t("changePicture")} onPress={() => setThemeOpen((o) => !o)} /> : null}
      {allowPictureChange && cursor.variant !== "plain" ? <Btn label={t("usePlain")} onPress={() => setCursor({ variant: "plain" })} testID="teaching-use-plain" /> : null}
      {allowPictureChange && themeOpen ? (
        <View style={s.row} accessibilityRole="radiogroup">
          {model.variants.map((v) => (
            <Btn key={v.variant} label={t(`variant.${v.variant}`)} selected={cursor.variant === v.variant} onPress={() => { setLearnerChangedThisSession(true); setCursor({ variant: v.variant }); setThemeOpen(false); }} />
          ))}
        </View>
      ) : null}
    </View>
  );
  const badge = (text: string) => (
    <View style={[s.badge, { backgroundColor: tutorColor }]}><Text style={s.badgeText} testID="teaching-mode">{text}</Text></View>
  );

  if (cursor.stage === "model" || cursor.stage === "reteach") {
    const beats = cursor.stage === "reteach" ? (model.misconception?.reteach ?? []) : model.beats;
    const beat = beats[Math.min(cursor.beat, beats.length - 1)];
    if (beat) {
      const last = cursor.beat >= beats.length - 1;
      const caption = say(beat.caption);
      const leave = () => go({ stage: cursor.stage === "model" ? "guided" : "fresh", beat: 0 });
      return (
        <View style={s.wrap} testID={`teaching-studio-${cursor.stage}-${beat.id}`}>
          {badge(cursor.stage === "model" ? t("tutorShowing", { tutor: tutorName }) : t("lookAgain"))}
          {segment.path ? <Text style={s.meta}>{segment.path}</Text> : null}
          {themeBar}
          {cursor.stage === "model" && cursor.beat === 0 && copy.intro ? <Text style={[s.body, large && s.bodyLarge]}>{copy.intro}</Text> : null}
          <ModelNative wholes={beat.wholes} variant={cursor.variant} large={large} />
          <View style={[s.caption, { borderLeftColor: tutorColor }]}>
            <Text style={[s.body, large && s.bodyLarge]} accessibilityLiveRegion="polite" testID="teaching-caption">{caption}</Text>
            {beat.why ? <Text style={s.meta}>{t("why", { text: say(beat.why) })}</Text> : null}
          </View>
          <Text style={s.meta}>{t("stepOf", { current: cursor.beat + 1, total: beats.length })}</Text>
          <View style={s.row}>
            <Btn label={t("back")} disabled={cursor.beat === 0} onPress={() => setCursor({ beat: cursor.beat - 1 })} />
            <Btn label={t("replay")} disabled={cursor.beat === 0} onPress={() => setCursor({ beat: 0 })} />
            <Btn label={t("hearStep")} onPress={() => speak(caption)} />
          </View>
          <View style={s.row}>
            {last
              ? <Btn primary label={cursor.stage === "model" ? t("yourTurn") : t("tryNewOne")} onPress={leave} testID="teaching-your-turn" />
              : <Btn primary label={t("next")} onPress={() => setCursor({ beat: cursor.beat + 1 })} testID="teaching-next" />}
            {cursor.stage === "model" && !last ? <Btn label={t("skipToTurn")} onPress={() => { telemetry.skipped({ segmentId: segment.segmentId, stage: "model" }); leave(); }} testID="teaching-skip" /> : null}
          </View>
        </View>
      );
    }
  }

  if (cursor.stage === "guided" || cursor.stage === "fresh") {
    const task = cursor.stage === "guided" ? model.guided : (model.misconception?.fresh ?? model.guided);
    const hint = fails > 0 ? task.hints[Math.min(fails - 1, task.hints.length - 1)] : undefined;
    const toggle = (i: number) => {
      if (result === "right") return;
      setResult("idle");
      setPicked((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));
    };
    return (
      <View style={s.wrap} testID={`teaching-studio-guided-${task.id}`}>
        {badge(t("together"))}
        {themeBar}
        <Text style={[s.body, large && s.bodyLarge]}>{say(task.prompt)}</Text>
        <ModelNative wholes={[{ parts: task.parts, shaded: [] }]} variant={cursor.variant} picked={picked} large={large} />
        <View style={s.row} accessibilityLabel={t("partButtons")}>
          {Array.from({ length: task.parts }, (_, i) => (
            <Btn key={i} label={t("pickPart", { n: i + 1, total: task.parts })} selected={picked.includes(i)} disabled={result === "right"} onPress={() => toggle(i)} testID={`teaching-part-${i}`} />
          ))}
        </View>
        {result === "right" ? <Text style={s.right} accessibilityLiveRegion="polite" testID="teaching-guided-right">{say(task.right)} {t("practiceNote")}</Text> : null}
        {result === "hint" && hint ? <Text style={s.hint} accessibilityLiveRegion="polite" testID="teaching-hint">{say(hint)}</Text> : null}
        <View style={s.row}>
          {result === "right" ? (
            <Btn primary label={t("next")} onPress={() => go({ stage: cursor.stage === "guided" && model.misconception ? "misconception" : "done", beat: 0 })} testID="teaching-guided-next" />
          ) : (
            <Btn
              primary
              label={t("check")}
              disabled={picked.length === 0}
              testID="teaching-check"
              onPress={() => {
                const correct = isUnitFractionPick(task.parts, picked);
                telemetry.guidedAttempt({ segmentId: segment.segmentId, taskId: task.id, pickedCount: picked.length, correct, hintIndex: correct ? fails : fails + 1 });
                if (correct) setResult("right");
                else { setResult("hint"); setFails((f) => f + 1); }
              }}
            />
          )}
          {result !== "right" ? <Btn label={t("skipTogether")} onPress={() => go({ stage: "done" })} /> : null}
        </View>
      </View>
    );
  }

  if (cursor.stage === "misconception" && model.misconception) {
    const m = model.misconception;
    const correct = claim !== null && (claim === "yes") === m.claimHolds;
    return (
      <View style={s.wrap} testID="teaching-studio-misconception">
        {badge(t("together"))}
        {themeBar}
        <Text style={[s.body, large && s.bodyLarge]}>{say(m.prompt)}</Text>
        <ModelNative wholes={[m.whole]} variant={cursor.variant} large={large} />
        <View style={s.row}>
          <Btn label={t("yesItIs")} selected={claim === "yes"} onPress={() => { telemetry.misconceptionAnswered({ segmentId: segment.segmentId, claimId: m.id, correct: m.claimHolds }); setClaim("yes"); }} testID="teaching-claim-yes" />
          <Btn label={t("noItIsNot")} selected={claim === "no"} onPress={() => { telemetry.misconceptionAnswered({ segmentId: segment.segmentId, claimId: m.id, correct: !m.claimHolds }); setClaim("no"); }} testID="teaching-claim-no" />
        </View>
        {claim ? <Text style={correct ? s.right : s.hint} accessibilityLiveRegion="polite" testID="teaching-misconception-feedback">{say(claim === "yes" ? m.feedbackYes : m.feedbackNo)}</Text> : null}
        {claim ? (
          <View style={s.row}>
            <Btn primary label={t("showWhy")} onPress={() => go({ stage: "reteach", beat: 0 })} testID="teaching-reteach" />
            {correct ? <Btn label={t("tryNewOne")} onPress={() => go({ stage: "fresh", beat: 0 })} /> : null}
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={s.wrap} testID="teaching-studio-done">
      {badge(t("together"))}
      <Text style={[s.body, large && s.bodyLarge]}>{t("doneNote")}</Text>
      <View style={s.row}>
        <Btn primary label={t("readyToPractice")} disabled={awaitingNext} onPress={onDone} testID="teaching-done" />
        <Btn label={t("watchAgain")} onPress={() => go({ stage: "model", beat: 0 })} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  model: { gap: 12, padding: 12, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, backgroundColor: C.bg },
  modelRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  whole: { alignItems: "center", gap: 4, width: "100%" },
  label: { minHeight: 28, fontFamily: FONT.heading, fontSize: 20, color: C.ink },
  labelLarge: { fontSize: 26 },
  caption: { borderLeftWidth: 4, paddingLeft: 12, paddingVertical: 8, backgroundColor: "#fff", gap: 6 },
  body: { fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink },
  bodyLarge: { fontSize: 20, lineHeight: 30 },
  meta: { fontFamily: FONT.body, fontSize: 13, color: C.muted, fontWeight: "700" },
  badge: { alignSelf: "flex-start", borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 4 },
  badgeText: { color: "#fff", fontWeight: "800", fontSize: 12 },
  primary: { minHeight: 52, borderRadius: RADIUS.md, paddingHorizontal: 24, justifyContent: "center", backgroundColor: C.actionBg },
  primaryText: { color: "#fff", fontFamily: FONT.heading, fontSize: 16, fontWeight: "700" },
  ghost: { minHeight: 44, borderRadius: RADIUS.md, paddingHorizontal: 14, justifyContent: "center", borderWidth: 2, backgroundColor: "#fff" },
  ghostText: { fontFamily: FONT.heading, fontSize: 14, fontWeight: "700" },
  disabled: { opacity: 0.5 },
  right: { padding: 12, borderRadius: RADIUS.md, backgroundColor: C.successWash, color: C.successInkDeepest, fontWeight: "700" },
  hint: { padding: 12, borderRadius: RADIUS.md, backgroundColor: C.warnWashCream, color: C.warnInkDeepest, fontWeight: "700" },
});
