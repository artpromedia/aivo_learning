"use client";

import * as React from "react";
import {
  TEACHING_VARIANT_IDS,
  type TeachingCursor,
  type TeachingShellEventType,
  type TeachingVariantSelection,
} from "@aivo/lesson-shell/client";

/**
 * teaching-runtime/v1 bridge between the teaching-segment studios and the
 * server (requests 1–3), without changing any studio.
 *
 * The studios keep their cursor `{ stage, beat, variant, assistance }` in
 * sessionStorage under `cursorKey`. This bridge:
 *   - SEEDS that entry from the server before the studio mounts, when this
 *     tab has none: the server cursor for this step (another device, a
 *     reload) or the learner's saved picture choice;
 *   - SYNCS changes back as unscored teaching events: `teaching_cursor`,
 *     `teaching_variant_chosen` (a picture change the learner made),
 *     `teaching_reteach_viewed` and `teaching_skipped`.
 *
 * Sync reads the entry on a short interval and once more on unmount, so it
 * works for every studio that stores its cursor this way. A studio that
 * stores nothing (or another shape) is simply not synced. Nothing here is
 * scored; independent evidence stays with the lesson's server-scored steps.
 */
const SYNC_MS = 1500;
const VARIANTS: ReadonlySet<string> = new Set(TEACHING_VARIANT_IDS);

interface Snapshot {
  stage?: string;
  beat?: number;
  variant?: string;
  reteach?: boolean;
  skipped?: boolean;
}

function readSnapshot(key: string): Snapshot | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const c = JSON.parse(raw) as Record<string, unknown>;
    const a = (c.assistance ?? {}) as Record<string, unknown>;
    return {
      stage: typeof c.stage === "string" ? c.stage : undefined,
      beat: typeof c.beat === "number" && Number.isInteger(c.beat) ? c.beat : undefined,
      variant: typeof c.variant === "string" ? c.variant : undefined,
      reteach: a.reteach === true,
      skipped: a.skipped === true,
    };
  } catch {
    return null;
  }
}

/** Write the server's cursor / picture into this tab's studio cursor, if the tab has none. */
export function seedStudioCursor(
  cursorKey: string | null | undefined,
  stepId: string,
  serverCursor: TeachingCursor | null | undefined,
  serverVariant: TeachingVariantSelection | null | undefined,
): void {
  if (!cursorKey || typeof window === "undefined") return;
  try {
    if (window.sessionStorage.getItem(cursorKey)) return;
    if (serverCursor && serverCursor.stepId === stepId) {
      const variant = serverCursor.variant ?? (serverVariant?.source === "learner_choice" ? serverVariant.variantId : undefined);
      window.sessionStorage.setItem(cursorKey, JSON.stringify({ stage: serverCursor.stage, beat: serverCursor.beat, ...(variant ? { variant } : {}) }));
    } else if (serverVariant?.source === "learner_choice") {
      window.sessionStorage.setItem(cursorKey, JSON.stringify({ stage: "model", beat: 0, variant: serverVariant.variantId }));
    }
  } catch {
    /* storage unavailable: the studio starts from its own defaults */
  }
}

export function ServerCursorBridge({
  cursorKey,
  stepId,
  segmentId,
  serverCursor,
  serverVariant,
  onTeachingEvent,
  children,
}: {
  cursorKey: string | null | undefined;
  stepId: string;
  segmentId: string | null;
  serverCursor: TeachingCursor | null | undefined;
  serverVariant: TeachingVariantSelection | null | undefined;
  onTeachingEvent?: (eventType: TeachingShellEventType, stepId: string | null, payload?: Record<string, unknown>) => void;
  children: React.ReactNode;
}) {
  // Runs during THIS render, before the studio's own state initializer reads storage.
  React.useState(() => {
    seedStudioCursor(cursorKey, stepId, serverCursor, serverVariant);
    return null;
  });

  const send = React.useRef(onTeachingEvent);
  send.current = onTeachingEvent;
  React.useEffect(() => {
    if (!cursorKey || typeof window === "undefined") return;
    let last = readSnapshot(cursorKey);
    const seg = segmentId ? { segmentId } : {};
    const tick = () => {
      const now = readSnapshot(cursorKey);
      const emit = send.current;
      if (!now || !emit) return;
      if (now.stage && now.beat !== undefined && (now.stage !== last?.stage || now.beat !== last?.beat || now.variant !== last?.variant)) {
        emit("teaching_cursor", stepId, { ...seg, stage: now.stage, beat: now.beat, ...(now.variant && VARIANTS.has(now.variant) ? { variant: now.variant } : {}) });
      }
      if (last && now.variant && last.variant && now.variant !== last.variant && VARIANTS.has(now.variant)) {
        emit("teaching_variant_chosen", stepId, { ...seg, variantId: now.variant });
      }
      if (now.reteach && !last?.reteach) emit("teaching_reteach_viewed", stepId, { ...seg });
      if (now.skipped && !last?.skipped) emit("teaching_skipped", stepId, { ...seg, ...(now.stage ? { stage: now.stage } : {}) });
      last = now;
    };
    const id = window.setInterval(tick, SYNC_MS);
    return () => {
      window.clearInterval(id);
      tick();
    };
  }, [cursorKey, stepId, segmentId]);

  return <>{children}</>;
}
