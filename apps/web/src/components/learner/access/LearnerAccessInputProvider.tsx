"use client";

import * as React from "react";
import {
  AACScanRoot,
  AACTargetProvider,
  DwellClickController,
  GazeTargetMapper,
  HeadPointerController,
  useAACTarget,
  type AACInputMethod,
  type GazeFrame,
  type GazeTarget,
  type HeadPointerFrame,
} from "@aivo/aac-bridge";
import { useLearnerRenderSettings } from "@/lib/a11y/low-stimulation";

/** Custom DOM events dispatched by hardware eye-gaze or head-pointer bridges. */
export const GAZE_FRAME_EVENT = "aivo:gaze-frame";
export const HEAD_POINTER_FRAME_EVENT = "aivo:head-pointer-frame";

interface RegisteredPointerTarget {
  id: string;
  label: string;
  onActivate: () => void;
  element: HTMLElement | null;
}

export interface LearnerPointerAccessContextValue {
  inputMethod: AACInputMethod;
  /** True when this provider has mounted an active switch scanner (AACTargetProvider + AACScanRoot). */
  switchActive: boolean;
  dwellMs: number;
  dwellTargetId: string | null;
  dwellProgress: number;
  registerPointerTarget: (target: RegisteredPointerTarget) => () => void;
  attachPointerElement: (id: string, element: HTMLElement | null) => void;
}

const DEFAULT_POINTER_CTX: LearnerPointerAccessContextValue = {
  inputMethod: "touch",
  switchActive: false,
  dwellMs: 0,
  dwellTargetId: null,
  dwellProgress: 0,
  registerPointerTarget: () => () => {},
  attachPointerElement: () => {},
};

const LearnerPointerAccessContext =
  React.createContext<LearnerPointerAccessContextValue>(DEFAULT_POINTER_CTX);

export function useLearnerAccessSwitchActive(): boolean {
  return React.useContext(LearnerPointerAccessContext).switchActive;
}

export interface LearnerAccessInputProviderProps {
  learnerId?: string;
  /** Optional override (e.g. session renderProfile.switchScan or responseMethod). */
  inputMethodOverride?: AACInputMethod | null;
  /** Optional override for dwell time in ms (defaults to profile accessSupport.dwellMs). */
  dwellMsOverride?: number;
  /** Optional override for switch scan delay in ms (defaults to profile aacScanDelayMs). */
  scanDelayMsOverride?: number;
  /** Optional explicit enable/disable override. */
  enabledOverride?: boolean;
  children: React.ReactNode;
}

/**
 * Unified learner assistive-input provider (AG5 — AT3).
 *
 * Mounts `@aivo/aac-bridge` across Today, navigation, Calm, and lessons:
 *   - `switch_1` (1-switch auto-scan) & `switch_2` (2-switch step-scan) via
 *     `AACTargetProvider` + `AACScanRoot`
 *   - `eye_gaze` via `GazeTargetMapper` + `DwellClickController` with profile `dwellMs`
 *   - `head_pointer` via `HeadPointerController` with profile `dwellMs`
 *
 * When the learner's profile uses plain touch, all controllers stay inert with
 * zero event listeners or timers.
 */
export function LearnerAccessInputProvider({
  learnerId,
  inputMethodOverride,
  dwellMsOverride,
  scanDelayMsOverride,
  enabledOverride,
  children,
}: LearnerAccessInputProviderProps) {
  const { profile, accessSupport } = useLearnerRenderSettings(learnerId);

  const inputMethod: AACInputMethod =
    inputMethodOverride ?? profile?.aacInputMethod ?? "touch";
  const scanDelayMs = scanDelayMsOverride ?? profile?.aacScanDelayMs ?? 1200;
  const dwellMs = dwellMsOverride ?? accessSupport.dwellMs;

  const isSwitch = inputMethod === "switch_1" || inputMethod === "switch_2";
  const isEyeGaze = inputMethod === "eye_gaze";
  const isHeadPointer = inputMethod === "head_pointer";

  const active =
    enabledOverride !== undefined
      ? enabledOverride
      : Boolean(profile?.aacEnabled) && (isSwitch || isEyeGaze || isHeadPointer);

  const switchEnabled = active && isSwitch;
  const pointerDwellEnabled = active && (isEyeGaze || isHeadPointer) && dwellMs > 0;

  const targetsRef = React.useRef<Map<string, RegisteredPointerTarget>>(new Map());
  const [dwellState, setDwellState] = React.useState<{
    targetId: string | null;
    progress: number;
  }>({ targetId: null, progress: 0 });

  const registerPointerTarget = React.useCallback((target: RegisteredPointerTarget) => {
    targetsRef.current.set(target.id, target);
    return () => {
      targetsRef.current.delete(target.id);
    };
  }, []);

  const attachPointerElement = React.useCallback((id: string, element: HTMLElement | null) => {
    const existing = targetsRef.current.get(id);
    if (existing) existing.element = element;
  }, []);

  // Drive @aivo/aac-bridge eye-gaze (GazeTargetMapper + DwellClickController)
  // or head-pointer (HeadPointerController) using the profile's dwellMs.
  React.useEffect(() => {
    if (!pointerDwellEnabled || typeof window === "undefined") {
      setDwellState({ targetId: null, progress: 0 });
      return;
    }

    const snapshotGazeTargets = (): GazeTarget[] => {
      const list: GazeTarget[] = [];
      for (const target of targetsRef.current.values()) {
        const el = target.element;
        if (!el || !el.isConnected) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;
        list.push({
          id: target.id,
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
        });
      }
      return list;
    };

    const activateTarget = (targetId: string) => {
      const target = targetsRef.current.get(targetId);
      setDwellState({ targetId: null, progress: 0 });
      target?.onActivate();
    };

    let lastPoint: { x: number; y: number } | null = null;
    let heartbeat: ReturnType<typeof setInterval> | null = null;

    if (isEyeGaze) {
      const mapper = new GazeTargetMapper();
      const dwellCtrl = new DwellClickController({ dwellMs });
      const unsubClick = dwellCtrl.onClick((ev) => activateTarget(ev.targetId));

      const feedGaze = (frame: GazeFrame) => {
        mapper.setTargets(snapshotGazeTargets());
        const targetId = mapper.resolve(frame);
        dwellCtrl.feed(targetId, frame);
        setDwellState((prev) =>
          prev.targetId === targetId
            ? prev
            : { targetId, progress: targetId ? 0.1 : 0 },
        );
      };

      const onPointerMove = (e: PointerEvent) => {
        lastPoint = { x: e.clientX, y: e.clientY };
        feedGaze({ x: e.clientX, y: e.clientY, t: Date.now(), confidence: 1, present: true });
      };
      const onGazeEvent = (e: Event) => {
        const frame = (e as CustomEvent<GazeFrame>).detail;
        if (!frame) return;
        lastPoint = frame.present === false ? null : { x: frame.x, y: frame.y };
        feedGaze(frame);
      };
      const onPointerLeave = () => {
        lastPoint = null;
        dwellCtrl.reset();
        setDwellState({ targetId: null, progress: 0 });
      };

      // Feed steady frames while pointer rests on a target so dwell completes
      // even when the mouse/tracker stops emitting move deltas.
      heartbeat = setInterval(() => {
        if (!lastPoint) return;
        feedGaze({ x: lastPoint.x, y: lastPoint.y, t: Date.now(), confidence: 1, present: true });
      }, 100);

      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener(GAZE_FRAME_EVENT, onGazeEvent);
      document.addEventListener("pointerleave", onPointerLeave);

      return () => {
        if (heartbeat) clearInterval(heartbeat);
        unsubClick();
        dwellCtrl.reset();
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener(GAZE_FRAME_EVENT, onGazeEvent);
        document.removeEventListener("pointerleave", onPointerLeave);
        setDwellState({ targetId: null, progress: 0 });
      };
    }

    // Head-pointer controller path
    const headCtrl = new HeadPointerController({ dwellMs });
    const unsubActivate = headCtrl.onActivate((ev) => activateTarget(ev.targetId));
    const unsubProgress = headCtrl.onProgress((p) => {
      setDwellState({ targetId: p.targetId, progress: p.progress });
    });

    const feedHead = (frame: HeadPointerFrame) => {
      headCtrl.setTargets(snapshotGazeTargets());
      headCtrl.feed(frame);
    };

    const onPointerMove = (e: PointerEvent) => {
      lastPoint = { x: e.clientX, y: e.clientY };
      feedHead({ x: e.clientX, y: e.clientY, t: Date.now(), confidence: 1, present: true });
    };
    const onHeadEvent = (e: Event) => {
      const frame = (e as CustomEvent<HeadPointerFrame>).detail;
      if (!frame) return;
      lastPoint = frame.present === false ? null : { x: frame.x, y: frame.y };
      feedHead(frame);
    };
    const onPointerLeave = () => {
      lastPoint = null;
      headCtrl.reset();
      setDwellState({ targetId: null, progress: 0 });
    };

    heartbeat = setInterval(() => {
      if (!lastPoint) return;
      feedHead({ x: lastPoint.x, y: lastPoint.y, t: Date.now(), confidence: 1, present: true });
    }, 100);

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener(HEAD_POINTER_FRAME_EVENT, onHeadEvent);
    document.addEventListener("pointerleave", onPointerLeave);

    return () => {
      if (heartbeat) clearInterval(heartbeat);
      unsubActivate();
      unsubProgress();
      headCtrl.reset();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener(HEAD_POINTER_FRAME_EVENT, onHeadEvent);
      document.removeEventListener("pointerleave", onPointerLeave);
      setDwellState({ targetId: null, progress: 0 });
    };
  }, [pointerDwellEnabled, isEyeGaze, dwellMs]);

  const pointerCtxValue = React.useMemo<LearnerPointerAccessContextValue>(
    () => ({
      inputMethod,
      switchActive: switchEnabled,
      dwellMs: pointerDwellEnabled ? dwellMs : 0,
      dwellTargetId: dwellState.targetId,
      dwellProgress: dwellState.progress,
      registerPointerTarget,
      attachPointerElement,
    }),
    [
      inputMethod,
      switchEnabled,
      pointerDwellEnabled,
      dwellMs,
      dwellState.targetId,
      dwellState.progress,
      registerPointerTarget,
      attachPointerElement,
    ],
  );

  const inner = (
    <LearnerPointerAccessContext.Provider value={pointerCtxValue}>
      {children}
    </LearnerPointerAccessContext.Provider>
  );

  if (!switchEnabled) {
    return inner;
  }

  return (
    <AACTargetProvider
      enabled={switchEnabled}
      inputMethod={inputMethod}
      scanDelayMs={scanDelayMs}
      dwellTimeMs={dwellMs}
      autoScan={inputMethod !== "switch_2"}
    >
      <AACScanRoot>{inner}</AACScanRoot>
    </AACTargetProvider>
  );
}

/**
 * Registers a web control for BOTH switch scanning (`useAACTarget`) AND
 * eye-gaze / head-pointer dwell selection. Inert when no provider is active.
 */
export function useLearnerAccessTarget(
  id: string,
  label: string,
  onActivate: () => void,
  enabled = true,
): {
  ref: (el: HTMLElement | null) => void;
  /** Attach to the focusable element when switch focus and pointer dwell bounds sit on different elements (e.g. checkbox inside label). */
  focusRef: (el: HTMLElement | null) => void;
  /** Attach to the full visual hit area for eye-gaze / head-pointer dwell hit-testing. */
  pointerRef: (el: HTMLElement | null) => void;
  isHighlighted: boolean;
  isDwelling: boolean;
  dwellProgress: number;
} {
  const aac = useAACTarget(id, label, onActivate, enabled);
  const pointer = React.useContext(LearnerPointerAccessContext);
  const onActivateRef = React.useRef(onActivate);
  onActivateRef.current = onActivate;
  const elRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (!enabled) return undefined;
    return pointer.registerPointerTarget({
      id,
      label,
      onActivate: () => onActivateRef.current(),
      element: elRef.current,
    });
  }, [enabled, id, label, pointer]);

  const focusRef = React.useCallback(
    (el: HTMLElement | null) => {
      aac.ref(el);
    },
    [aac],
  );

  const pointerRef = React.useCallback(
    (el: HTMLElement | null) => {
      elRef.current = el;
      pointer.attachPointerElement(id, el);
    },
    [id, pointer],
  );

  const combinedRef = React.useCallback(
    (el: HTMLElement | null) => {
      focusRef(el);
      pointerRef(el);
    },
    [focusRef, pointerRef],
  );

  const isDwelling = enabled && pointer.dwellTargetId === id;
  return {
    ref: combinedRef,
    focusRef,
    pointerRef,
    isHighlighted: aac.isHighlighted || isDwelling,
    isDwelling,
    dwellProgress: isDwelling ? pointer.dwellProgress : 0,
  };
}
