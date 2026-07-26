import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";

/**
 * Top-level native error boundary.
 *
 * A render/runtime error anywhere in the shell lands here instead of a white
 * screen (or, worse, a partially-rendered surface silently missing data).
 * It also backs the fail-closed identity model: `useSessionUserId()` THROWS
 * if a screen ever renders without an authenticated session, and this
 * boundary is what turns that invariant violation into a visible, calm,
 * recoverable state.
 *
 * Logging is PII-safe by construction: only the error name/message and a
 * truncated component stack are logged — never props, state, or user data.
 * (A crash-reporting SDK can hook the same spot later; wiring one requires a
 * DSN/native config, which is an ops decision, not a code default.)
 */
interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // eslint-disable-next-line no-console
    console.error(
      "[ErrorBoundary]",
      error.name,
      error.message,
      (info.componentStack ?? "").split("\n").slice(0, 8).join("\n"),
    );
  }

  private reset = () => this.setState({ error: null });

  render(): React.ReactNode {
    if (!this.state.error) return this.props.children;
    return <ErrorFallback onRetry={this.reset} />;
  }
}

/**
 * The fallback UI, as a FUNCTION component.
 *
 * The boundary itself has to be a class (only classes can catch render
 * errors), and a class cannot call `useTranslations` — which is why this copy
 * was hardcoded English and stayed that way: the one screen a user sees when
 * everything else has failed was the one screen guaranteed not to be in their
 * language. Splitting the fallback out puts it back under the translator.
 *
 * If the locale provider is what failed, `useTranslations` still resolves
 * against English rather than throwing, so the boundary cannot itself crash.
 */
function ErrorFallback({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("mobile.components.errorBoundary");
  return (
    <View style={s.wrap}>
      <View style={s.card}>
        <Text style={s.emoji} accessibilityElementsHidden>☁️</Text>
        <Text style={s.title}>{t("title")}</Text>
        <Text style={s.body}>{t("body")}</Text>
        <Pressable onPress={onRetry} accessibilityRole="button" style={s.btn}>
          <Text style={s.btnText}>{t("tryAgain")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg, padding: 24 },
  card: { backgroundColor: "#fff", borderRadius: RADIUS.card, padding: 24, alignItems: "center", maxWidth: 420, width: "100%", borderWidth: 1, borderColor: C.border },
  emoji: { fontSize: 44, marginBottom: 8 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, textAlign: "center" },
  body: { marginTop: 8, fontSize: 14.5, color: C.muted, textAlign: "center", lineHeight: 20, fontFamily: FONT.body },
  btn: { marginTop: 18, borderRadius: RADIUS.md, backgroundColor: C.primary, paddingHorizontal: 22, paddingVertical: 12 },
  btnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
});
