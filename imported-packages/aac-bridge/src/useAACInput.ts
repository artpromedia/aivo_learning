/**
 * useAACInput — React hook that unifies AAC input methods behind a single API.
 * React is an optional peer dependency; this file must only be imported in
 * React environments.
 *
 * Supported methods: touch, switch_1/switch_2 (auto-scan), partner_assisted
 * (partner-driven stepping + select), head_pointer (dwell-to-select), and
 * eye_gaze (host feeds resolved targets via the Tobii adapter / gaze pipeline).
 */
import { useState, useEffect, useCallback, useRef } from "react";
import type { AACEvent, AACSessionConfig, SymbolItem } from "./types.js";
import { SwitchScanController } from "./SwitchScanController.js";
import { PartnerAssistedScanController } from "./PartnerAssistedScanController.js";
import { HeadPointerController, type HeadPointerFrame } from "./HeadPointerController.js";
import type { GazeTarget } from "./eye-gaze/pipeline.js";

export interface UseAACInputResult {
  highlightedId: string | null;
  onActivate: () => void;
  currentEvent: AACEvent | null;
  /** head_pointer only: dwell completion 0–1 for the focused target. */
  dwellProgress: number;
  /** partner_assisted only: partner steps the highlight forward. */
  partnerNext?: () => void;
  /** partner_assisted only: partner steps the highlight back. */
  partnerPrevious?: () => void;
  /** partner_assisted only: partner confirms the highlighted item. */
  partnerSelect?: () => void;
  /** head_pointer / eye_gaze only: register the on-screen target rects. */
  setTargets?: (targets: readonly GazeTarget[]) => void;
  /** head_pointer only: feed the latest head-tracked pointer frame. */
  feedPointerFrame?: (frame: HeadPointerFrame) => void;
}

export function useAACInput(config: AACSessionConfig, items: SymbolItem[]): UseAACInputResult {
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [currentEvent, setCurrentEvent] = useState<AACEvent | null>(null);
  const [dwellProgress, setDwellProgress] = useState(0);
  const switchRef = useRef<SwitchScanController | null>(null);
  const partnerRef = useRef<PartnerAssistedScanController | null>(null);
  const headRef = useRef<HeadPointerController | null>(null);

  useEffect(() => {
    setCurrentEvent(null);
    setDwellProgress(0);

    if (config.method === "switch_1" || config.method === "switch_2") {
      const ctrl = new SwitchScanController(config, items);
      switchRef.current = ctrl;
      const unsub = ctrl.subscribe((item) => setHighlightedId(item?.id ?? null));
      ctrl.start();
      return () => {
        ctrl.stop();
        unsub();
        switchRef.current = null;
      };
    }

    if (config.method === "partner_assisted") {
      const ctrl = new PartnerAssistedScanController(items, {
        auditoryFeedback: config.auditoryFeedback,
      });
      partnerRef.current = ctrl;
      const offHl = ctrl.onHighlight((item) => setHighlightedId(item?.id ?? null));
      const offAct = ctrl.onActivate((ev) => setCurrentEvent(ev));
      // Prime the highlight to the first item.
      setHighlightedId(ctrl.getHighlightedItem()?.id ?? null);
      return () => {
        offHl();
        offAct();
        partnerRef.current = null;
      };
    }

    if (config.method === "head_pointer") {
      const ctrl = new HeadPointerController({ dwellMs: config.dwellTimeMs || 900 });
      headRef.current = ctrl;
      const offAct = ctrl.onActivate((ev) => {
        setCurrentEvent(ev);
        setHighlightedId(ev.targetId);
      });
      const offProg = ctrl.onProgress((p) => {
        setHighlightedId(p.targetId);
        setDwellProgress(p.progress);
      });
      return () => {
        offAct();
        offProg();
        headRef.current = null;
      };
    }

    // eye_gaze is host-driven via the Tobii adapter + gaze pipeline; touch is
    // parent-driven. Nothing to construct here.
    return undefined;
  }, [config, items]);

  const onActivate = useCallback(() => {
    if (switchRef.current) {
      setCurrentEvent(switchRef.current.activate());
      return;
    }
    if (partnerRef.current) {
      const ev = partnerRef.current.select();
      if (ev) setCurrentEvent(ev);
      return;
    }
    if (config.method === "touch") {
      const item = items.find((i) => i.id === highlightedId);
      if (item) {
        setCurrentEvent({ method: "touch", targetId: item.id, timestamp: Date.now() });
      }
    }
  }, [config.method, highlightedId, items]);

  const result: UseAACInputResult = { highlightedId, onActivate, currentEvent, dwellProgress };

  if (config.method === "partner_assisted") {
    result.partnerNext = () => partnerRef.current?.next();
    result.partnerPrevious = () => partnerRef.current?.previous();
    result.partnerSelect = () => {
      const ev = partnerRef.current?.select();
      if (ev) setCurrentEvent(ev);
    };
  }
  if (config.method === "head_pointer") {
    result.setTargets = (targets) => headRef.current?.setTargets(targets);
    result.feedPointerFrame = (frame) => headRef.current?.feed(frame);
  }

  return result;
}
