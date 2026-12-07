import * as React from "react";
import { switchScanKeyboardAction } from "./switchScanKeyboard";
import { View, Pressable, Platform, StyleSheet, type PressableProps } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS, TARGET, shadow } from "@mobile/theme";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { speak } from "@mobile/speak";
import { useTranslations } from "@mobile/i18n";

const FallbackInsetsContext = React.createContext<{ bottom?: number } | null>(null);
function resolveSafeAreaInsetsContext(): React.Context<{ bottom?: number } | null> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("react-native-safe-area-context") as {
      SafeAreaInsetsContext?: React.Context<{ bottom?: number } | null>;
    };
    return mod?.SafeAreaInsetsContext ?? FallbackInsetsContext;
  } catch {
    return FallbackInsetsContext;
  }
}
const SafeAreaInsetsContext = resolveSafeAreaInsetsContext();

interface Target { id: string; fn: () => void; label?: string; scope?: string }
interface ScanCtx {
  enabled: boolean;
  register: (id: string, fn: () => void, label?: string, scope?: string) => () => void;
  activeId: string | null;
  /** AT3 / AG5: > 0 when eye_gaze / head_pointer dwell is active on OS pointer devices. */
  dwellMs: number;
}
const Ctx = React.createContext<ScanCtx | null>(null);

/**
 * Control-bar state (Design: AIVO Learner Shell spec §10 — every actionable
 * control reachable). Split from ScanCtx so `ScanControlBar` can be mounted
 * MORE THAN ONCE: native `Modal`s present in their own window ABOVE the app
 * root, so the root bar is occluded while a sheet (chat, "⋯" supports) is
 * open. Hosting a second bar INSIDE each Modal keeps the Move/Select controls
 * operable there — all instances drive the one shared scan cycle.
 */
interface ScanBarCtx {
  scanning: boolean;
  /** 1-based highlighted position; 0 when nothing is registered. */
  index: number;
  total: number;
  label?: string;
  select: () => void;
  next: () => void;
}
const BarCtx = React.createContext<ScanBarCtx | null>(null);

const ModalScope = React.createContext<string | undefined>(undefined);
const OpenModal = React.createContext<((id: string) => () => void) | null>(null);

/** A native modal is a separate accessibility window. Constrain AIVO's own
 * scanner to that same window and resume underlying controls on dismissal. */
export function ScanModalScope({ children, visible = true }: { children: React.ReactNode; visible?: boolean }) {
  const id = React.useId();
  const enter = React.useContext(OpenModal);
  React.useLayoutEffect(() => { if (visible) return enter?.(id); }, [visible, enter, id]);
  return <ModalScope.Provider value={id}>{children}</ModalScope.Provider>;
}

/** Session-scoped enable line into the provider (see useRenderProfileSwitchScan). */
const SessionScanCtx = React.createContext<(() => () => void) | null>(null);

/**
 * Brain render-profile enable source (design §5): a lesson session whose
 * `renderProfile.switchScan` flag is on turns scanning on for the duration of
 * that surface, even when the learner's device preference is off — EITHER
 * source alone suffices, exactly as the web shell resolves it
 * (LessonShellClient: aacScanEnabled = prefs-scanning OR renderProfile flag).
 * The flag clears when the calling surface unmounts, so the device preference
 * alone decides everywhere else.
 */
export function useRenderProfileSwitchScan(on: boolean): void {
  const set = React.useContext(SessionScanCtx);
  React.useEffect(() => {
    if (on) return set?.();
  }, [on, set]);
}

/** Single-switch scanning: a highlight auto-advances through registered targets; one action
 *  ("Select" bar, or Space/Enter on web) activates the highlighted target. Mounts a control bar
 *  when the learner's scanning mode is on. The scan interval comes from the
 *  CANONICAL accessibility contract (learner-tunable, clamped, synced across
 *  devices via learnerProfile) — not a hardcoded constant. */
export function SwitchScanProvider({ children }: { children: React.ReactNode }) {
  const {
    scanning: profileScanning,
    audioFirst,
    scanDelayMs,
    aacInputMethod,
    dwellMs: profileDwellMs,
  } = useLearnerProfile();
  // Render-profile flag from the ACTIVE lesson session (design §5): either the
  // learner's synced preference or the session's Brain-driven flag enables.
  const [scanRequests, setScanRequests] = React.useState(0);
  const requestSessionScan = React.useCallback(() => {
    setScanRequests(count => count + 1);
    return () => setScanRequests(count => count - 1);
  }, []);
  const pointerDwellMs =
    aacInputMethod === "eye_gaze" || aacInputMethod === "head_pointer"
      ? profileDwellMs
      : 0;
  const scanning =
    (profileScanning && aacInputMethod !== "eye_gaze" && aacInputMethod !== "head_pointer") ||
    scanRequests > 0;
  const isTwoSwitchStep = aacInputMethod === "switch_2";
  const targets = React.useRef<Target[]>([]);
  const [allTargets, setAllTargets] = React.useState<Pick<Target, "id" | "scope">[]>([]);
  const [modals, setModals] = React.useState<string[]>([]);
  const scope = modals[modals.length - 1];
  const order = React.useMemo(() => allTargets.filter(t => t.scope === scope).map(t => t.id), [allTargets, scope]);
  const enterModal = React.useCallback((id: string) => {
    setModals(open => [...open, id]);
    return () => setModals(open => open.filter(value => value !== id));
  }, []);
  const [idx, setIdx] = React.useState(0);

  const register = React.useCallback((id: string, fn: () => void, label?: string, scope?: string) => {
    targets.current = [...targets.current, { id, fn, label, scope }];
    setAllTargets(o => [...o, { id, scope }]);
    return () => {
      targets.current = targets.current.filter((t) => t.id !== id);
      setAllTargets(o => o.filter(x => x.id !== id));
    };
  }, []);

  React.useEffect(() => { setIdx(0); }, [scanning, scope]);

  React.useEffect(() => {
    // 2-switch step-scan must NEVER drift on a timer; learner steps with Next/Switch-1.
    if (!scanning || isTwoSwitchStep || order.length === 0) return;
    const iv = setInterval(() => setIdx((i) => (i + 1) % order.length), scanDelayMs);
    return () => clearInterval(iv);
  }, [scanning, isTwoSwitchStep, order.length, scanDelayMs]);

  const activeId = scanning && order.length ? order[idx % order.length] : null;

  // Audio-first: announce the highlighted target as scanning lands on it.
  React.useEffect(() => {
    if (!scanning || !audioFirst || !activeId) return;
    const t = targets.current.find((x) => x.id === activeId);
    if (t?.label) speak(t.label);
  }, [activeId, scanning, audioFirst]);

  const select = React.useCallback(() => {
    if (!order.length) return;
    const id = order[idx % order.length];
    targets.current.find((t) => t.id === id)?.fn();
  }, [order, idx]);
  const next = React.useCallback(() => setIdx((i) => (order.length ? (i + 1) % order.length : 0)), [order.length]);

  // Web/tablet-browser keyboards. On NATIVE, hardware key events are not
  // delivered to React Native views without a native module, so this listener
  // is genuinely web-only — and it is not the native switch story. Native
  // switch users are served by the platform pathway instead: every ScanTarget
  // is an accessibility element with an activate action, so iOS Switch Control
  // and Android Switch Access drive the app directly, with the learner's own
  // switch mapping and timings. See docs/mobile-app/06-accessibility.md for
  // what each pathway covers.
  React.useEffect(() => {
    if (!scanning || Platform.OS !== "web" || typeof window === "undefined") return;
    const h = (e: KeyboardEvent) => {
      const action = switchScanKeyboardAction(e);
      if (action === "select") { e.preventDefault(); select(); }
      else if (action === "next") { e.preventDefault(); next(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [scanning, select, next]);

  const barValue = React.useMemo<ScanBarCtx>(
    () => ({
      scanning,
      index: order.length ? (idx % order.length) + 1 : 0,
      total: order.length,
      label: targets.current.find(target => target.id === activeId)?.label,
      select,
      next,
    }),
    [scanning, order, idx, select, next, activeId],
  );

  return (
    <Ctx.Provider value={{ enabled: scanning, register, activeId, dwellMs: pointerDwellMs }}>
      <BarCtx.Provider value={barValue}>
        <OpenModal.Provider value={enterModal}><SessionScanCtx.Provider value={requestSessionScan}>{children}</SessionScanCtx.Provider></OpenModal.Provider>
        {/* The root bar — unchanged behavior outside modals (absolute, above
            the app content). Renders nothing while scanning is off. */}
        <ScanControlBar />
      </BarCtx.Provider>
    </Ctx.Provider>
  );
}

/**
 * The scanner's Move/Select control bar, driven by the shared scan cycle.
 * Mounted once at the app root by `SwitchScanProvider`, and AGAIN inside any
 * native `Modal` that hosts scan targets (in-lesson chat sheet, the "⋯"
 * supports sheet) — the Modal's window occludes the root bar, so without an
 * in-modal instance a switch user could highlight sheet controls but never
 * activate them. Renders nothing while scanning is off or no target exists.
 *
 *   • default  — the root placement: absolute, floating above the content;
 *   • `inline` — in-flow (for sheet interiors, where an absolute bar would
 *     sit over the sheet's own bottom rows).
 */
export function ScanControlBar({ inline }: { inline?: boolean }) {
  const t = useTranslations("mobile.components.switchScan");
  const bar = React.useContext(BarCtx);
  const insets = React.useContext(SafeAreaInsetsContext);
  if (!bar || !bar.scanning || bar.total === 0) return null;
  const floatOffset = inline ? undefined : { bottom: 18 + (insets?.bottom ?? 0) };
  return (
    <View
      testID={inline ? "switch-scan-bar-inline" : "switch-scan-bar"}
      style={[s.bar, inline ? s.barInline : s.barFloat, floatOffset]}
      accessibilityRole="toolbar"
    >
      <View style={{ flex: 1 }}>
        <Text style={s.barTitle}>{t("scanning", { index: bar.index, total: bar.total })}</Text>
        <Text testID="switch-scan-current" accessibilityLabel={bar.label} style={s.barHint}>{bar.label || t("hint")}</Text>
      </View>
      <Pressable testID="switch-scan-next" onPress={bar.next} accessibilityRole="button" accessibilityLabel={t("scanNextA11y")} style={s.nextBtn}><Text style={s.nextText}>{t("next")}</Text></Pressable>
      <Pressable testID="switch-scan-select" onPress={bar.select} accessibilityRole="button" accessibilityLabel={t("selectA11y")} style={s.selectBtn}><Text style={s.selectText}>{`● ${t("select")}`}</Text></Pressable>
    </View>
  );
}

/**
 * Wrap an interactive element to make it a scan target.
 *
 * TWO independent pathways reach the same action, which is the point:
 *
 *   • AIVO's own single-switch scanner — the highlight auto-advances and the
 *     on-screen bar activates whatever it has landed on.
 *   • The PLATFORM's switch technology — iOS Switch Control and Android Switch
 *     Access. These drive the accessibility tree, not key events, so a target
 *     has to BE an accessibility element with a name, a role and an activation
 *     action for them to reach it. This wrapper used to render a bare `View`,
 *     which meant the AIVO scanner was the only way in and a learner who
 *     already had Switch Control configured — the setup they know, with their
 *     own timings and switch mapping — could only navigate whatever the child
 *     happened to expose.
 *
 * `enabled` (default true) removes the target from BOTH pathways while the
 * underlying control cannot be operated (e.g. lesson choices while the shell
 * awaits "Next"): a switch user must never burn a scan pass — or a platform
 * focus step — on a control that would no-op.
 */
export function ScanTarget({ onActivate, label, radius = 16, enabled = true, children, style, asChild = false }: {
  onActivate: () => void; label?: string; radius?: number; enabled?: boolean; children: React.ReactNode; style?: object; asChild?: boolean;
}) {
  const child = asChild ? React.Children.only(children) as React.ReactElement<PressableProps> : null;
  const targetEnabled = enabled && !child?.props.disabled && !child?.props.accessibilityState?.disabled;
  const ctx = React.useContext(Ctx);
  const scope = React.useContext(ModalScope);
  const scanEnabled = ctx?.enabled;
  const register = ctx?.register;
  const id = React.useRef("scan-" + Math.random().toString(36).slice(2)).current;
  const fnRef = React.useRef(onActivate); fnRef.current = onActivate;

  React.useEffect(() => {
    if (!scanEnabled || !targetEnabled) return;
    return register?.(id, () => fnRef.current(), label, scope);
  }, [scanEnabled, register, id, targetEnabled, label, scope]);

  const active = ctx?.enabled && targetEnabled && ctx.activeId === id;
  const activate = React.useCallback(() => fnRef.current(), []);
  const dwellMs = ctx?.dwellMs ?? 0;
  const [dwelling, setDwelling] = React.useState(false);
  const dwellTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelDwell = React.useCallback(() => {
    if (dwellTimer.current) {
      clearTimeout(dwellTimer.current);
      dwellTimer.current = null;
    }
    setDwelling(false);
  }, []);
  const beginDwell = React.useCallback(() => {
    if (!targetEnabled || !(dwellMs > 0)) return;
    cancelDwell();
    setDwelling(true);
    dwellTimer.current = setTimeout(() => {
      dwellTimer.current = null;
      setDwelling(false);
      fnRef.current();
    }, dwellMs);
  }, [targetEnabled, dwellMs, cancelDwell]);
  React.useEffect(() => () => cancelDwell(), [cancelDwell]);
  const highlighted = Boolean(active || dwelling);

  if (child) {
    const childStyle = child.props.style;
    const ring = highlighted && { borderRadius: radius + 4, ...s.activeRing };
    return React.cloneElement(child, {
      accessible: (scanEnabled ? targetEnabled : true) && child.props.accessible !== false,
      accessibilityRole: child.props.accessibilityRole ?? "button",
      accessibilityLabel: child.props.accessibilityLabel ?? label,
      accessibilityState: { selected: highlighted, ...child.props.accessibilityState, disabled: !targetEnabled },
      disabled: !targetEnabled,
      onPress: targetEnabled ? child.props.onPress ?? activate : undefined,
      onPointerEnter: targetEnabled && dwellMs > 0 ? beginDwell : child.props.onPointerEnter,
      onPointerLeave: targetEnabled && dwellMs > 0 ? cancelDwell : child.props.onPointerLeave,
      onAccessibilityTap: targetEnabled ? child.props.onAccessibilityTap ?? activate : undefined,
      accessibilityActions: targetEnabled ? [...(child.props.accessibilityActions ?? []).filter((action) => action.name !== "activate"), ...ACTIVATE_ACTION] : undefined,
      onAccessibilityAction: targetEnabled ? (event) => {
        if (event.nativeEvent.actionName === "activate") {
          if (child.props.onAccessibilityAction) child.props.onAccessibilityAction(event);
          else activate();
        } else child.props.onAccessibilityAction?.(event);
      } : undefined,
      style: !style && !highlighted ? childStyle : typeof childStyle === "function" ? (state) => [style, childStyle(state), ring] : [style, childStyle, ring],
    });
  }

  return (
    <View
      style={[style, highlighted && { borderRadius: radius + 4, ...s.activeRing }]}
      onPointerEnter={targetEnabled && dwellMs > 0 ? beginDwell : undefined}
      onPointerLeave={targetEnabled && dwellMs > 0 ? cancelDwell : undefined}
      // Only claim to be a control when it can actually be operated; a
      // disabled target stays out of the platform's focus order entirely
      // rather than being focusable-but-dead.
      accessible={enabled}
      accessibilityRole={enabled ? "button" : undefined}
      accessibilityLabel={enabled ? label : undefined}
      accessibilityState={enabled ? { selected: highlighted } : undefined}
      // Switch Control / Switch Access / VoiceOver double-tap all end here.
      onAccessibilityTap={enabled ? activate : undefined}
      accessibilityActions={enabled ? ACTIVATE_ACTION : undefined}
      onAccessibilityAction={enabled ? (e) => { if (e.nativeEvent.actionName === "activate") activate(); } : undefined}
    >
      {children}
    </View>
  );
}

const ACTIVATE_ACTION = [{ name: "activate" as const }];

const s = StyleSheet.create({
  activeRing: { borderWidth: 3, borderColor: C.scanHighlight, padding: 2, backgroundColor: "rgba(255,183,0,0.10)" },
  bar: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.ink, borderRadius: RADIUS.lg, paddingVertical: 12, paddingHorizontal: 14, ...shadow(14) },
  // Root placement: floating above the app content (unchanged behavior).
  barFloat: { position: "absolute", left: 14, right: 14, bottom: 18 },
  // In-flow variant for sheet interiors (see ScanControlBar).
  barInline: { marginTop: 10 },
  barTitle: { color: C.white, fontWeight: "800", fontSize: 14, fontFamily: FONT.headingMd },
  barHint: { color: C.primaryOnDark, fontSize: 11.5, marginTop: 1 },
  nextBtn: { minHeight: TARGET.min, justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.3)", borderRadius: RADIUS.pill, paddingHorizontal: 14, paddingVertical: 10 },
  nextText: { color: C.white, fontWeight: "800", fontSize: 13 },
  selectBtn: { minHeight: TARGET.min, justifyContent: "center", backgroundColor: C.scanHighlight, borderRadius: RADIUS.pill, paddingHorizontal: 18, paddingVertical: 10 },
  selectText: { color: C.ink, fontWeight: "800", fontSize: 14 },
});
