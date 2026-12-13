import * as React from "react";
import { View, Pressable, StyleSheet, LayoutChangeEvent } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import Svg, { Path, Line, Circle, Text as SvgText } from "react-native-svg";
import {
  canvasReducer,
  initialCanvasState,
  canUndo,
  canRedo,
  buildAutosavePayload,
  initialAutosaveCursor,
  describeSnapshot,
  computeStrokeStats,
  createPenPalmArbiter,
  simplifyPoints,
  MAX_POINTS_PER_STROKE,
  MAX_STROKES_PER_PAGE,
  type AutosaveCursor,
  type ScratchPadAutosavePayload,
  type ScratchPadCanvasSnapshot,
  type ScratchPadPoint,
  type ScratchPadPointerType,
  type ScratchPadStroke,
  type ScratchPadTemplate,
} from "@aivo/scratch-pad";
import { C, FONT, RADIUS } from "@mobile/theme";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";
import { TypedStagePointer } from "../../modules/stage-pointer/src/StagePointer";
import type { StagePointerEvent } from "./learner-stage/pointerInputNative";

const CANVAS_W = 800;
const CANVAS_H = 500;

/**
 * Map touch coordinates inside a native canvas container into SVG viewBox
 * coordinates, respecting `preserveAspectRatio="xMidYMid meet"` when the
 * container and viewBox aspect ratios differ.
 */
export function mapNativePointToViewBox(
  locationX: number,
  locationY: number,
  containerWidth: number,
  containerHeight: number,
  viewBoxWidth: number,
  viewBoxHeight: number,
): { x: number; y: number } {
  const cw = Math.max(1, containerWidth);
  const ch = Math.max(1, containerHeight);
  const scale = Math.min(cw / viewBoxWidth, ch / viewBoxHeight);
  const offsetX = (cw - viewBoxWidth * scale) / 2;
  const offsetY = (ch - viewBoxHeight * scale) / 2;
  const rawX = (locationX - offsetX) / scale;
  const rawY = (locationY - offsetY) / scale;
  return {
    x: Math.round(Math.max(0, Math.min(viewBoxWidth, rawX)) * 100) / 100,
    y: Math.round(Math.max(0, Math.min(viewBoxHeight, rawY)) * 100) / 100,
  };
}

/**
 * Native scratch pad canvas — touch + stylus (Apple Pencil / S Pen report as
 * touches with force where available) drawing over react-native-svg, sharing
 * the exact reducer/autosave/idempotency semantics with the web canvas via
 * @aivo/scratch-pad. Offline-tolerant: a failed autosave keeps its seq and
 * retries; the server ledger makes replays no-ops, so backgrounding the app
 * or losing connectivity never loses or duplicates strokes. Tools are
 * SwitchScan targets; a typed alternative is always available.
 */
function normalizeNativePointerType(raw: string): ScratchPadPointerType {
  if (raw === "pen" || raw === "touch" || raw === "mouse") return raw;
  return "touch";
}

export interface ScratchPadCanvasNativeProps {
  sessionId: string;
  pageId: string;
  template: ScratchPadTemplate;
  onAutosave: (payload: ScratchPadAutosavePayload) => Promise<boolean>;
  onSubmit: (
    snapshot: ScratchPadCanvasSnapshot,
    stats: { strokeCount: number; objectCount: number; durationMs: number },
  ) => void;
  disabled?: boolean;
  reducedMotion?: boolean;
  canvasTestId?: string;
}

export function ScratchPadCanvasNative(props: ScratchPadCanvasNativeProps) {
  const t = useTranslations("learner.scratchPad");
  const [state, dispatch] = React.useReducer(canvasReducer, undefined, () =>
    initialCanvasState({ width: 5 }),
  );
  const [liveStroke, setLiveStroke] = React.useState<ScratchPadStroke | null>(null);
  const [layout, setLayout] = React.useState({ width: 1, height: 1 });
  const [saveText, setSaveText] = React.useState("");
  const [typedText, setTypedText] = React.useState("");
  const [typeOpen, setTypeOpen] = React.useState(false);

  const viewBoxW = layout.width > 1 ? Math.round(layout.width) : CANVAS_W;
  const viewBoxH = layout.height > 1 ? Math.round(layout.height) : CANVAS_H;

  const layoutRef = React.useRef({ width: 1, height: 1, viewBoxW: CANVAS_W, viewBoxH: CANVAS_H });
  layoutRef.current = { width: layout.width, height: layout.height, viewBoxW, viewBoxH };

  const stateRef = React.useRef(state);
  stateRef.current = state;
  const liveStrokeRef = React.useRef<ScratchPadStroke | null>(null);
  const arbiterRef = React.useRef<ReturnType<typeof createPenPalmArbiter> | null>(null);
  if (!arbiterRef.current) arbiterRef.current = createPenPalmArbiter();
  const strokeStart = React.useRef(0);
  const pointsRef = React.useRef<ScratchPadPoint[]>([]);
  const cursorRef = React.useRef<AutosaveCursor>(initialAutosaveCursor());
  const pendingRef = React.useRef<ScratchPadAutosavePayload | null>(null);

  const sampleToCanvas = (
    sample: StagePointerEvent["samples"][number],
    pointerType: ScratchPadPointerType,
  ): ScratchPadPoint => {
    const cur = layoutRef.current;
    const mapped = mapNativePointToViewBox(
      sample.x,
      sample.y,
      Math.max(1, cur.width),
      Math.max(1, cur.height),
      cur.viewBoxW,
      cur.viewBoxH,
    );
    const point: ScratchPadPoint = {
      x: mapped.x,
      y: mapped.y,
      t: Math.max(0, Math.round(sample.tMs - strokeStart.current)),
      pointerType,
    };
    if (typeof sample.pressure === "number" && Number.isFinite(sample.pressure) && sample.pressure > 0) {
      point.pressure = Math.min(1, Math.round(sample.pressure * 1000) / 1000);
    }
    if (typeof sample.tiltX === "number" && Number.isFinite(sample.tiltX) && sample.tiltX !== 0) {
      point.tiltX = Math.round(sample.tiltX);
    }
    if (typeof sample.tiltY === "number" && Number.isFinite(sample.tiltY) && sample.tiltY !== 0) {
      point.tiltY = Math.round(sample.tiltY);
    }
    return point;
  };

  const flush = React.useCallback(async () => {
    if (pendingRef.current) {
      const ok = await props.onAutosave(pendingRef.current);
      if (!ok) {
        setSaveText(t("autosave.retrying"));
        return;
      }
      pendingRef.current = null;
      setSaveText(t("autosave.saved"));
    }
    const { payload, nextCursor, clean } = buildAutosavePayload({
      sessionId: props.sessionId,
      pageId: props.pageId,
      state: stateRef.current,
      cursor: cursorRef.current,
      clientClock: new Date().toISOString(),
    });
    if (clean || !payload) return;
    cursorRef.current = nextCursor;
    pendingRef.current = payload;
    dispatch({ type: "autosave_flushed" });
    const ok = await props.onAutosave(payload);
    if (!ok) {
      setSaveText(t("autosave.retrying"));
      return;
    }
    pendingRef.current = null;
    setSaveText(t("autosave.saved"));
  }, [props, t]);

  React.useEffect(() => {
    const interval = setInterval(() => {
      void flush();
    }, 4000);
    return () => clearInterval(interval);
  }, [flush]);

  const commitActiveStroke = () => {
    const active = liveStrokeRef.current;
    liveStrokeRef.current = null;
    setLiveStroke(null);
    const rawPoints = pointsRef.current;
    pointsRef.current = [];
    if (!active || rawPoints.length === 0) return;
    const finished: ScratchPadStroke = {
      ...active,
      points: simplifyPoints(rawPoints.slice(0, MAX_POINTS_PER_STROKE), 1.5),
    };
    if (finished.tool === "eraser") {
      const erased = new Set<string>();
      const r2 = Math.max(12, finished.width) ** 2;
      for (const stroke of stateRef.current.strokes) {
        outer: for (const ep of finished.points) {
          for (const sp of stroke.points) {
            const dx = ep.x - sp.x;
            const dy = ep.y - sp.y;
            if (dx * dx + dy * dy <= r2) {
              erased.add(stroke.id);
              break outer;
            }
          }
        }
      }
      for (const id of erased) dispatch({ type: "stroke_erased", strokeId: id });
      return;
    }
    if (stateRef.current.strokes.length >= MAX_STROKES_PER_PAGE) return;
    dispatch({ type: "stroke_completed", stroke: finished });
  };

  const handlePointerSample = (event: StagePointerEvent) => {
    if (props.disabled) return;
    if (event.phase === "cancel") {
      arbiterRef.current!.cancel();
      liveStrokeRef.current = null;
      pointsRef.current = [];
      setLiveStroke(null);
      return;
    }
    const validSamples = event.samples.filter(
      (sample) => Number.isFinite(sample.x) && Number.isFinite(sample.y) && Number.isFinite(sample.tMs),
    );
    if (validSamples.length === 0) {
      if (event.phase === "up" && arbiterRef.current!.end(event.pointerId)) {
        commitActiveStroke();
      }
      return;
    }

    const pointerType = normalizeNativePointerType(event.pointerType);

    if (event.phase === "down") {
      const decision = arbiterRef.current!.begin(event.pointerId, pointerType);
      if (!decision.accept) return;
      if (decision.preemptedTouch) {
        liveStrokeRef.current = null;
        pointsRef.current = [];
        setLiveStroke(null);
      }
      strokeStart.current = validSamples[0].tMs;
      const mapped = validSamples
        .slice(0, MAX_POINTS_PER_STROKE)
        .map((sample) => sampleToCanvas(sample, pointerType));
      const strokeTool = event.eraser ? "eraser" : stateRef.current.tool.strokeTool;
      const stroke: ScratchPadStroke = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        tool: strokeTool,
        color: strokeTool === "eraser" ? "#ffffff" : stateRef.current.tool.color,
        width: stateRef.current.tool.width,
        points: mapped,
        createdAt: new Date().toISOString(),
      };
      pointsRef.current = mapped;
      liveStrokeRef.current = stroke;
      setLiveStroke(stroke);
      return;
    }

    if (!liveStrokeRef.current || !arbiterRef.current!.owns(event.pointerId)) return;

    for (const sample of validSamples) {
      if (pointsRef.current.length >= MAX_POINTS_PER_STROKE) break;
      pointsRef.current.push(sampleToCanvas(sample, pointerType));
    }
    const updated: ScratchPadStroke = {
      ...liveStrokeRef.current,
      points: [...pointsRef.current],
    };
    liveStrokeRef.current = updated;
    setLiveStroke(updated);

    if (event.phase === "up") {
      arbiterRef.current!.end(event.pointerId);
      commitActiveStroke();
    }
  };

  const saveTyped = () => {
    const value = typedText.trim();
    if (!value) return;
    const existing = state.objects.find((o) => o.kind === "typed_text_block");
    if (existing) dispatch({ type: "object_removed", objectId: existing.id });
    dispatch({
      type: "object_added",
      object: {
        id: `${Date.now()}-typed`,
        kind: "typed_text_block",
        x: 40,
        y: 60,
        value,
        createdAt: new Date().toISOString(),
      },
    });
  };

  const submit = async () => {
    await flush();
    const snapshot: ScratchPadCanvasSnapshot = {
      strokes: stateRef.current.strokes,
      objects: stateRef.current.objects,
    };
    const stats = computeStrokeStats(snapshot.strokes);
    props.onSubmit(snapshot, {
      strokeCount: stats.strokeCount,
      objectCount: snapshot.objects.length,
      durationMs: stats.durationMs,
    });
  };

  const guides: React.ReactNode[] = [];
  if (props.template === "math_grid" || props.template === "geometry_grid") {
    for (let y = 32; y < viewBoxH; y += 32) {
      guides.push(<Line key={`h${y}`} x1={0} y1={y} x2={viewBoxW} y2={y} stroke={C.strokeSoft} strokeWidth={1} />);
    }
    for (let x = 32; x < viewBoxW; x += 32) {
      guides.push(<Line key={`v${x}`} x1={x} y1={0} x2={x} y2={viewBoxH} stroke={C.strokeSoft} strokeWidth={1} />);
    }
  } else if (
    props.template === "primary_lines" ||
    props.template === "wide_lines" ||
    props.template === "handwriting_lines"
  ) {
    for (let y = 72; y < viewBoxH; y += 72) {
      guides.push(<Line key={`b${y}`} x1={0} y1={y} x2={viewBoxW} y2={y} stroke={C.strokeMuted} strokeWidth={2} />);
      guides.push(
        <Line key={`m${y}`} x1={0} y1={y - 36} x2={viewBoxW} y2={y - 36} stroke={C.strokeSoft} strokeWidth={1} strokeDasharray="6 6" />,
      );
    }
  }

  const pathFor = (stroke: ScratchPadStroke) =>
    stroke.points.length === 0
      ? ""
      : `M ${stroke.points[0].x} ${stroke.points[0].y}` +
        stroke.points.slice(1).map((p) => ` L ${p.x} ${p.y}`).join("");

  const tools: Array<{ id: "pencil" | "pen" | "marker" | "eraser"; icon: string }> = [
    { id: "pencil", icon: "✏️" },
    { id: "pen", icon: "🖊️" },
    { id: "marker", icon: "🖍️" },
    { id: "eraser", icon: "🩹" },
  ];

  return (
    <View>
      <View style={s.toolbar} accessibilityRole="toolbar">
        {tools.map(({ id, icon }) => (
          <ScanTarget key={id} onActivate={() => dispatch({ type: "tool_selected", tool: id })}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t(`tools.${id}`)}
              accessibilityState={{ selected: state.tool.activeTool === id }}
              onPress={() => dispatch({ type: "tool_selected", tool: id })}
              style={[s.tool, state.tool.activeTool === id && s.toolOn]}
            >
              <Text style={s.toolText}>{icon}</Text>
            </Pressable>
          </ScanTarget>
        ))}
        <ScanTarget onActivate={() => dispatch({ type: "undo" })}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("tools.undo")}
            disabled={!canUndo(state)}
            onPress={() => dispatch({ type: "undo" })}
            style={[s.tool, !canUndo(state) && s.toolDisabled]}
          >
            <Text style={s.toolText}>↶</Text>
          </Pressable>
        </ScanTarget>
        <ScanTarget onActivate={() => dispatch({ type: "redo" })}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("tools.redo")}
            disabled={!canRedo(state)}
            onPress={() => dispatch({ type: "redo" })}
            style={[s.tool, !canRedo(state) && s.toolDisabled]}
          >
            <Text style={s.toolText}>↷</Text>
          </Pressable>
        </ScanTarget>
        <ScanTarget onActivate={() => dispatch({ type: "clear_requested" })}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("tools.clear")}
            onPress={() => dispatch({ type: "clear_requested" })}
            style={s.tool}
          >
            <Text style={s.toolText}>🗑️</Text>
          </Pressable>
        </ScanTarget>
        <ScanTarget onActivate={() => setTypeOpen((v) => !v)}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("typeInstead")}
            accessibilityState={{ selected: typeOpen }}
            onPress={() => setTypeOpen((v) => !v)}
            style={[s.tool, typeOpen && s.toolOn]}
          >
            <Text style={s.toolText}>⌨️</Text>
          </Pressable>
        </ScanTarget>
      </View>

      {state.clearPending ? (
        <View style={s.confirmRow} accessibilityLiveRegion="polite">
          <Text style={s.confirmText}>{t("clearConfirm.title")}</Text>
          <Pressable accessibilityRole="button" onPress={() => dispatch({ type: "clear_cancelled" })} style={s.confirmKeep}>
            <Text style={s.confirmKeepText}>{t("clearConfirm.keep")}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => dispatch({ type: "clear_confirmed" })} style={s.confirmDiscard}>
            <Text style={s.confirmDiscardText}>{t("clearConfirm.discard")}</Text>
          </Pressable>
        </View>
      ) : null}

      {typeOpen ? (
        <View style={s.typedRow}>
          <TextInput
            value={typedText}
            onChangeText={setTypedText}
            multiline
            accessibilityLabel={t("typeInsteadHint")}
            style={s.typedInput}
          />
          <Pressable accessibilityRole="button" onPress={saveTyped} style={s.typedSave}>
            <Text style={s.typedSaveText}>{t("saveTyped")}</Text>
          </Pressable>
        </View>
      ) : null}

      <TypedStagePointer
        testID={props.canvasTestId ?? "turnin-canvas"}
        enabled={!props.disabled}
        onSample={handlePointerSample}
        onLayout={(event: LayoutChangeEvent) => setLayout(event.nativeEvent.layout)}
        accessible
        accessibilityLabel={describeSnapshot({ strokes: state.strokes, objects: state.objects })}
        style={s.canvasWrap}
      >
        <Svg width="100%" height={280} viewBox={`0 0 ${viewBoxW} ${viewBoxH}`}>
          {guides}
          {state.strokes.map((stroke) => (
            <Path
              key={stroke.id}
              d={pathFor(stroke)}
              fill="none"
              stroke={stroke.color}
              strokeWidth={stroke.width}
              strokeOpacity={stroke.tool === "highlighter" ? 0.4 : 1}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {liveStroke && liveStroke.tool !== "eraser" ? (
            <Path
              d={pathFor(liveStroke)}
              fill="none"
              stroke={liveStroke.color}
              strokeWidth={liveStroke.width}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
          {state.objects.map((object) =>
            object.kind === "typed_text_block" ? (
              <SvgText key={object.id} x={object.x} y={object.y} fontSize={18} fill={C.ink}>
                {object.value}
              </SvgText>
            ) : (
              <React.Fragment key={object.id}>
                <Circle cx={object.x} cy={object.y} r={4} fill={C.primary} />
                <SvgText x={object.x + 8} y={object.y + 4} fontSize={14} fontWeight="700" fill={C.primary}>
                  {object.value}
                </SvgText>
              </React.Fragment>
            ),
          )}
        </Svg>
      </TypedStagePointer>

      <View style={s.statusRow}>
        <Text style={s.saveText} accessibilityLiveRegion="polite">
          {saveText}
        </Text>
        <ScanTarget onActivate={() => void submit()}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("submit")}
            disabled={props.disabled}
            onPress={() => void submit()}
            style={[s.submit, props.disabled && s.toolDisabled]}
          >
            <Text style={s.submitText}>{t("submit")}</Text>
          </Pressable>
        </ScanTarget>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  toolbar: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 8 },
  tool: { backgroundColor: C.bg, borderRadius: RADIUS.md, paddingHorizontal: 12, paddingVertical: 10, minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" },
  toolOn: { backgroundColor: C.primary },
  toolDisabled: { opacity: 0.4 },
  toolText: { fontSize: 14, fontWeight: "700", color: C.ink },
  confirmRow: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: C.warnWash, borderRadius: RADIUS.md, padding: 10, marginBottom: 8 },
  confirmText: { flex: 1, fontSize: 12.5, fontWeight: "700", color: C.warnInkBrown },
  confirmKeep: { backgroundColor: C.card, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 8 },
  confirmKeepText: { fontSize: 12.5, fontWeight: "800", color: C.ink },
  confirmDiscard: { backgroundColor: C.warnInkStrong, borderRadius: RADIUS.sm, paddingHorizontal: 10, paddingVertical: 8 },
  confirmDiscardText: { fontSize: 12.5, fontWeight: "800", color: C.white },
  typedRow: { marginBottom: 8 },
  typedInput: { backgroundColor: C.card, borderRadius: RADIUS.md, padding: 10, minHeight: 64, fontSize: 15, color: C.ink, textAlignVertical: "top" },
  typedSave: { alignSelf: "flex-start", marginTop: 6, backgroundColor: C.primary, borderRadius: RADIUS.sm, paddingHorizontal: 12, paddingVertical: 8 },
  typedSaveText: { color: C.white, fontSize: 13, fontWeight: "800" },
  canvasWrap: { backgroundColor: C.card, borderRadius: RADIUS.lg, overflow: "hidden" },
  statusRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8 },
  saveText: { fontSize: 12, color: C.muted },
  submit: { backgroundColor: C.primary, borderRadius: RADIUS.pill, paddingHorizontal: 18, paddingVertical: 12, minHeight: 44 },
  submitText: { color: C.white, fontFamily: FONT.heading, fontWeight: "800", fontSize: 14 },
});
