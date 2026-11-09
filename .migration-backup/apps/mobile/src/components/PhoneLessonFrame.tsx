/**
 * Phone lesson layout (spec §2): a stage-owned ScrollView followed by a
 * docked Support footer. The footer keeps lesson answers clear of the Support
 * control (P06, small-iPhone choice-0 overlap).
 *
 * When a step is scored, feedback and Next mount at the end of the column.
 * `revealEnd` scrolls to that content after layout, animated or instantly
 * under the OS reduce-motion setting.
 *
 * Presentation only: no lesson state lives here.
 */
import * as React from "react";
import { AccessibilityInfo, ScrollView, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

/** Standard lesson-column padding, also used as end space with a docked FAB. */
export const PHONE_COLUMN_PADDING = 18;
export const PHONE_COLUMN_MIN_END_SPACE = 96;
/** The gap below the docked Support control, above the safe-area inset. */
export const FAB_EDGE_GAP = 16;

/**
 * End space for a lesson column with or without a docked Support control.
 * Pure — unit-tested.
 */
export function phoneColumnEndSpace(hasFab: boolean): number {
  return hasFab ? PHONE_COLUMN_PADDING : PHONE_COLUMN_MIN_END_SPACE;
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
  back,
  fab,
  revealEnd,
}: {
  children: React.ReactNode;
  /** Fixed navigation slot; compact layouts leave it empty. */
  back?: React.ReactNode | null;
  /** The docked Support control, or null when it is not offered. */
  fab: React.ReactNode | null;
  /** True while the step's advance control is armed (session.awaitingNext). */
  revealEnd: boolean;
}) {
  const insets = React.useContext(SafeAreaInsetsContext);
  const bottomInset = Math.max(insets?.bottom ?? 0, 0);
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

  const endSpace = phoneColumnEndSpace(Boolean(fab));
  return (
    <View style={s.root}>
      <View style={s.backSlot}>{back}</View>
      <KeyboardAwareScrollView
        ref={scrollRef}
        style={s.scroll}
        testID="lesson-phone-column"
        contentContainerStyle={[s.column, { paddingBottom: endSpace }]}
        onContentSizeChange={onContentSizeChange}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        bottomOffset={24}
      >
        {children}
      </KeyboardAwareScrollView>
      {fab ? (
        <View
          style={[s.fabSlot, { paddingBottom: bottomInset + FAB_EDGE_GAP }]}
          testID="lesson-support-fab-slot"
        >
          {fab}
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  backSlot: { flexShrink: 0 },
  scroll: { flex: 1 },
  column: { padding: PHONE_COLUMN_PADDING },
  fabSlot: { alignItems: "flex-end", paddingHorizontal: 16, paddingTop: 8 },
});
