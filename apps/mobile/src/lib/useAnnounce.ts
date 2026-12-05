import * as React from "react";
import { AccessibilityInfo, Platform } from "react-native";

/**
 * Cross-platform polite screen-reader announcement hook (B11 / RT-28).
 *
 * Android reads `accessibilityLiveRegion="polite"` directly on mounted views,
 * whereas iOS VoiceOver ignores `accessibilityLiveRegion`. This hook calls
 * `AccessibilityInfo.announceForAccessibility` on iOS once per `(key, text)`
 * change while keeping Android live regions silent from duplicate calls.
 */
export function useAnnounce(text: string | null | undefined, key?: string | number | null): void {
  const lastAnnouncedRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    const trimmed = typeof text === "string" ? text.trim() : "";
    if (!trimmed) {
      lastAnnouncedRef.current = null;
      return;
    }
    const token = `${key ?? ""}:${trimmed}`;
    if (lastAnnouncedRef.current === token) return;
    lastAnnouncedRef.current = token;
    if (Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibility?.(trimmed);
    }
  }, [text, key]);
}
