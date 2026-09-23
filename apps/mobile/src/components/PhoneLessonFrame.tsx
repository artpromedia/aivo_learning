/**
 * The phone lesson column (spec §2): the stage's own ScrollView plus the
 * floating Support control pinned over it.
 *
 * Two reachability guarantees (mobile E2E P06, small-phone lanes):
 *
 *   1. FAB-AWARE END SPACE. The Support FAB floats over the bottom of the
 *      column, so the column must end with at least the FAB's footprint
 *      (safe-area inset + edge gap + its MEASURED height) plus a clearance
 *      gap: scrolled to the end, the last control — the scored step's Next —
 *      sits fully above the FAB, never under it. A fixed 96pt used to cover
 *      a 56pt FAB at a zero inset only; a home-indicator inset (34pt) or a
 *      large Dynamic Type / font-scale FAB grew past it. Nightly 35815707186
 *      (small-phone-api30, accessibility font): Next [47,1499][1033,1637]
 *      partly under the FAB [713,1605][1038,1752]. (That lane's E2E failure
 *      itself was the flow's centring reveal of this end-of-column control —
 *      fixed in the flow; this frame fixes the visual overlap.)
 *   2. REVEAL THE ADVANCE CONTROL. When a step is scored the feedback banner
 *      and Next mount at the END of the column — on a small phone below the
 *      fold, where a learner sees nothing change after answering. When
 *      `revealEnd` turns true the column scrolls to its end once the new
 *      content has laid out (animated, or instantly under the OS
 *      reduce-motion setting).
 *
 * Presentation only: no lesson state lives here.
 */
import * as React from "react";
import { AccessibilityInfo, ScrollView, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

/** Column padding and the end space it had before the FAB was measured. */
export const PHONE_COLUMN_PADDING = 18;
export const PHONE_COLUMN_MIN_END_SPACE = 96;
/** The FAB's distance from the bottom edge above the safe-area inset. */
export const FAB_EDGE_GAP = 16;
/** Space kept between the column's last control and the FAB's top edge. */
export const FAB_CLEARANCE = 16;
/** Until the FAB reports its layout: the default-font pill height. */
export const FAB_HEIGHT_ESTIMATE = 56;

/**
 * End space a column needs so its last control clears a floating FAB of
 * `fabHeight` at `bottomInset`. Pure — unit-tested.
 */
export function phoneColumnEndSpace(bottomInset: number, fabHeight: number | null): number {
  if (fabHeight == null) return PHONE_COLUMN_MIN_END_SPACE;
  const footprint = Math.max(bottomInset, 0) + FAB_EDGE_GAP + Math.max(fabHeight, 0);
  return Math.max(PHONE_COLUMN_MIN_END_SPACE, Math.ceil(footprint + FAB_CLEARANCE));
}

function useOsReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => {
        if (mounted) setReduced(Boolean(v));
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v) => setReduced(Boolean(v)));
    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);
  return reduced;
}

export function PhoneLessonFrame({
  children,
  fab,
  revealEnd,
}: {
  children: React.ReactNode;
  /** The floating Support control, or null when it is not offered. */
  fab: React.ReactNode | null;
  /** True while the step's advance control is armed (session.awaitingNext). */
  revealEnd: boolean;
}) {
  const insets = React.useContext(SafeAreaInsetsContext);
  const bottomInset = Math.max(insets?.bottom ?? 0, 0);
  const [fabHeight, setFabHeight] = React.useState<number>(FAB_HEIGHT_ESTIMATE);
  const reduceMotion = useOsReducedMotion();
  const scrollRef = React.useRef<ScrollView>(null);
  // Armed on the false→true edge; consumed by the next content-size change
  // (the Next button's own layout) so the scroll lands on laid-out content.
  const revealPending = React.useRef(false);
  const wasRevealed = React.useRef(revealEnd);

  const scrollToEnd = React.useCallback(() => {
    scrollRef.current?.scrollToEnd({ animated: !reduceMotion });
  }, [reduceMotion]);

  React.useEffect(() => {
    if (revealEnd && !wasRevealed.current) {
      revealPending.current = true;
      scrollToEnd();
    }
    if (!revealEnd) revealPending.current = false;
    wasRevealed.current = revealEnd;
  }, [revealEnd, scrollToEnd]);

  const onContentSizeChange = React.useCallback(() => {
    if (!revealPending.current) return;
    revealPending.current = false;
    scrollToEnd();
  }, [scrollToEnd]);

  const onFabLayout = React.useCallback((e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (Number.isFinite(h) && h > 0) setFabHeight(h);
  }, []);

  const endSpace = phoneColumnEndSpace(bottomInset, fab ? fabHeight : null);
  return (
    <View style={s.root}>
      <ScrollView
        ref={scrollRef}
        testID="lesson-phone-column"
        contentContainerStyle={[s.column, { paddingBottom: endSpace }]}
        onContentSizeChange={onContentSizeChange}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
      {fab ? (
        <View
          style={[s.fabSlot, { bottom: bottomInset + FAB_EDGE_GAP }]}
          testID="lesson-support-fab-slot"
          onLayout={onFabLayout}
        >
          {fab}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  column: { padding: PHONE_COLUMN_PADDING },
  fabSlot: { position: "absolute", right: 16 },
});
