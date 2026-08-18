import * as React from "react";
import { View, Text, Pressable, StyleSheet, AccessibilityInfo, findNodeHandle } from "react-native";
import { C, RADIUS, TARGET, shadow } from "@mobile/theme";
import { Icon } from "@mobile/icons";

/**
 * Named recovery surface for a deep link (or in-screen fetch) that cannot end
 * on the requested record (ADR 0021, board 1b). Every state is explicit — the
 * card never fakes success and never silently substitutes another record —
 * and each carries at least one honest way out.
 *
 * Accessibility contract: focus moves to the heading when the card appears,
 * and the heading is announced (board 1b a11y notes).
 */
export type RecoveryKind =
  | "wrong-role"
  | "wrong-account"
  | "not-found"
  | "revoked"
  | "expired"
  | "unsupported"
  | "offline"
  // billing/recovery kinds (design board 1j) — kept IDENTICAL to the web
  // sibling's union in apps/web/src/components/states/RecoveryState.tsx and
  // enforced by src/__tests__/recovery-kind-parity.test.ts. One taxonomy,
  // both platforms.
  | "store-unavailable"
  | "purchase-pending"
  | "reconciliation-delayed"
  | "restore-empty"
  | "app-too-old"
  | "offline-write"
  | "cross-device-conflict"
  | "verify-delay";

const ICON_FOR: Record<RecoveryKind, string> = {
  "wrong-role": "care-team",
  "wrong-account": "lock",
  "not-found": "resources",
  revoked: "lock",
  expired: "sessions",
  unsupported: "settings",
  offline: "refresh",
  "store-unavailable": "lock",
  "purchase-pending": "sessions",
  "reconciliation-delayed": "refresh",
  "restore-empty": "resources",
  "app-too-old": "settings",
  "offline-write": "refresh",
  "cross-device-conflict": "learners",
  "verify-delay": "shield",
};

export interface RecoveryAction {
  label: string;
  onPress: () => void;
  /** Stable E2E selector for this action (spec §6, e.g. auth-link-recovery-home). */
  testID?: string;
  kind?: "primary" | "secondary";
}

export function RecoveryCard({
  kind,
  title,
  body,
  detailLine,
  actions,
}: {
  kind: RecoveryKind;
  title: string;
  body: string;
  /** Optional context line (e.g. the canonical link path) — never sensitive data. */
  detailLine?: string | null;
  actions: RecoveryAction[];
}) {
  const headingRef = React.useRef<Text>(null);
  React.useEffect(() => {
    AccessibilityInfo.announceForAccessibility(title);
    const node = headingRef.current && findNodeHandle(headingRef.current);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }, [title]);
  const danger = kind === "revoked" || kind === "wrong-account";
  return (
    <View style={s.card} accessibilityRole="alert" testID={`recovery-${kind}`}>
      <View style={[s.bubble, danger && { backgroundColor: C.dangerWashWarm }]}>
        <Icon name={ICON_FOR[kind]} size={22} color={danger ? C.dangerInk : C.primary} />
      </View>
      <Text ref={headingRef} style={s.title} accessibilityRole="header">{title}</Text>
      <Text style={s.body}>{body}</Text>
      {/* Selectable (board 1j): the order ref / link path is support context
          the user may need to copy — never sensitive data. */}
      {detailLine ? <Text style={s.detail} numberOfLines={1} selectable>{detailLine}</Text> : null}
      <View style={s.actions}>
        {actions.map((a) => (
          <Pressable
            key={a.label}
            testID={a.testID}
            onPress={a.onPress}
            accessibilityRole="button"
            style={a.kind === "secondary" ? s.ghostBtn : s.primaryBtn}
          >
            <Text style={a.kind === "secondary" ? s.ghostText : s.primaryText}>{a.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { alignItems: "center", backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.card, paddingVertical: 28, paddingHorizontal: 20, ...shadow(2) },
  bubble: { width: 56, height: 56, borderRadius: 28, backgroundColor: C.primaryWash3, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  title: { fontWeight: "800", fontSize: 17, color: C.ink, marginBottom: 5, textAlign: "center" },
  body: { fontSize: 13.5, color: C.muted, textAlign: "center", lineHeight: 19, maxWidth: 300 },
  detail: { fontSize: 12, color: C.muted, marginTop: 8, maxWidth: 300 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 10, marginTop: 16 },
  primaryBtn: { backgroundColor: C.primary, borderRadius: RADIUS.md, paddingHorizontal: 18, minHeight: TARGET.min, alignItems: "center", justifyContent: "center" },
  primaryText: { color: "#fff", fontWeight: "800", fontSize: 13.5 },
  ghostBtn: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 18, minHeight: TARGET.min, alignItems: "center", justifyContent: "center" },
  ghostText: { color: C.ink, fontWeight: "800", fontSize: 13.5 },
});
