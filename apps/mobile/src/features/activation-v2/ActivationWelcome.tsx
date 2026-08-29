/**
 * Signed-out entry for activation v2: the A1 welcome screen wrapping the
 * EXISTING Login surface (which owns adult auth — Clerk + legacy — and the
 * learner PIN door). Welcome only routes; auth is never reimplemented.
 * Rendered by App.tsx instead of Login when EXPO_PUBLIC_ACTIVATION_V2 is on;
 * the legacy path is byte-identical when it is off.
 */
import * as React from "react";
import { Linking, View } from "react-native";
import { Login } from "@mobile/screens/Login";
import { WelcomeScreen } from "./screens/WelcomeScreen";
import { trackFunnelEvent } from "@mobile/analytics/productAnalytics";
import { PreAuthLanguageOverlay } from "@mobile/components/LanguageSheet";

/** The published privacy policy — the same document the stores list. */
const PRIVACY_URL = "https://app.aivolearning.com/privacy";

export function ActivationWelcome() {
  const [phase, setPhase] = React.useState<"welcome" | "auth">("welcome");
  const toAuth = React.useCallback(() => {
    trackFunnelEvent("adult_auth_started");
    setPhase("auth");
  }, []);
  if (phase === "auth") return <Login />;
  return (
    // First-run language confirmation (unified-i18n Wave 7): the floating
    // globe pill shows the DEVICE-DETECTED language on the very first surface,
    // so a family can confirm or change it before anything else — offline,
    // anonymous, persisted through the existing SecureStore contract.
    <View style={{ flex: 1 }}>
      <WelcomeScreen
        onGetStarted={toAuth}
        onSignIn={toAuth}
        onLearnerPin={toAuth}
        onPrivacy={() => {
          void Linking.openURL(PRIVACY_URL);
        }}
      />
      <PreAuthLanguageOverlay />
    </View>
  );
}
