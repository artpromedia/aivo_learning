import * as React from "react";
import { View, Pressable, StyleSheet, AccessibilityInfo, findNodeHandle } from "react-native";
import { Text } from "./ApprovedType";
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
  | "verify-delay"
  // added by AIVO-DR-0021-C §06 (handoff §03) — the typed-failure taxonomy that
  // keeps a 403 distinguishable from a 404 from a 500 on every destination.
  | "forbidden"
  | "consumed"
  | "processing"
  | "conflict"
  | "rate-limited"
  | "upstream-unavailable"
  | "server-error"
  | "invalid-response"
  | "session-expired"
  | "fixture-unavailable"; // nonproduction builds only (see the guard below)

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
  forbidden: "lock",
  consumed: "sessions",
  processing: "sessions",
  conflict: "learners",
  "rate-limited": "shield",
  "upstream-unavailable": "lock",
  "server-error": "lock",
  "invalid-response": "settings",
  "session-expired": "sessions",
  "fixture-unavailable": "resources",
};

// Role / live-region per kind (handoff §03.2): progress-shaped states announce
// politely as status; authorization losses announce assertively. Everything
// else keeps the alert role with polite delivery.
const STATUS_KINDS = new Set<RecoveryKind>(["processing", "offline", "rate-limited", "fixture-unavailable"]);
const ASSERTIVE_KINDS = new Set<RecoveryKind>(["forbidden", "revoked", "session-expired"]);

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
  supportRef,
  actions,
}: {
  kind: RecoveryKind;
  title: string;
  body: string;
  /** Optional context line (e.g. the canonical link path) — never sensitive data. */
  detailLine?: string | null;
  /**
   * Correlation id from the failed server call (x-correlation-id header of the
   * typed API envelope) — shown selectable so support can find the trace.
   * Populated for every state whose failure involved a server call; never PII.
   */
  supportRef?: string | null;
  actions: RecoveryAction[];
}) {
  const headingRef = React.useRef<Text>(null);
  React.useEffect(() => {
    AccessibilityInfo.announceForAccessibility(title);
    const node = headingRef.current && findNodeHandle(headingRef.current);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }, [title]);
  // Compiled out of store builds (handoff §03.4): a missing test seed cannot be
  // a user-facing state. Emitted only on staging builds so the hierarchy digest
  // names the fixture — a diagnostic, never a pass.
  if (kind === "fixture-unavailable" && process.env.EXPO_PUBLIC_ENV === "production") {
    return null;
  }
  const danger = kind === "revoked" || kind === "wrong-account";
  const role = STATUS_KINDS.has(kind) ? "summary" : "alert"; // native: summary ≈ status
  const live = ASSERTIVE_KINDS.has(kind) ? "assertive" : ("polite" as const);
  return (
    <View style={s.card} accessibilityRole={role} accessibilityLiveRegion={live} testID={`recovery-${kind}`}>
      <View style={[s.bubble, danger && { backgroundColor: C.dangerWashWarm }]}>
        <Icon name={ICON_FOR[kind]} size={22} color={danger ? C.dangerInk : C.primary} />
      </View>
      <Text ref={headingRef} style={s.title} accessibilityRole="header">{title}</Text>
      <Text style={s.body}>{body}</Text>
      {/* Selectable (board 1j): the order ref / link path is support context
          the user may need to copy — never sensitive data. */}
      {detailLine ? <Text style={s.detail} numberOfLines={1} selectable>{detailLine}</Text> : null}
      {supportRef ? (
        <Text style={s.detail} numberOfLines={1} selectable testID="recovery-support-ref">
          {supportRef}
        </Text>
      ) : null}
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
  primaryText: { color: C.white, fontWeight: "800", fontSize: 13.5 },
  ghostBtn: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingHorizontal: 18, minHeight: TARGET.min, alignItems: "center", justifyContent: "center" },
  ghostText: { color: C.ink, fontWeight: "800", fontSize: 13.5 },
});
