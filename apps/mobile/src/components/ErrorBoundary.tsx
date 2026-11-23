import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { reportBoundaryError } from "@mobile/crashReport";
import { PreAuthLanguageControl } from "@mobile/components/LanguageSheet";

/**
 * Native error boundary — mounted app-level (last resort) AND per screen
 * (App.tsx ScreenBody, which passes the screen id as `scope`).
 *
 * A render/runtime error lands here instead of a white screen (or, worse, a
 * partially-rendered surface silently missing data). It also backs the
 * fail-closed identity model: `useSessionUserId()` THROWS if a screen ever
 * renders without an authenticated session, and this boundary is what turns
 * that invariant violation into a visible, calm, recoverable state.
 *
 * Every catch is reported through the first-party crash pipeline
 * (`@mobile/crashReport` → POST /api/client-errors): anonymous, PII-scrubbed,
 * best-effort — a field crash reaches ops as a stack trace in the server log
 * instead of an App Review screenshot. Console logging stays PII-safe too:
 * only the error name/message and a truncated component stack — never props,
 * state, or user data.
 */
interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; scope?: string },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    reportBoundaryError(error, info, this.props.scope ?? "root");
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
    // Only the ROOT (app-level) fallback offers the language control: it is a
    // blocking full-screen surface that can appear before sign-in, and the one
    // place a stuck user may need to change language to read the recovery
    // copy. Screen-scoped fallbacks keep the shell chrome (and its controls).
    return <ErrorFallback onRetry={this.reset} showLanguage={!this.props.scope} />;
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
function ErrorFallback({ onRetry, showLanguage = false }: { onRetry: () => void; showLanguage?: boolean }) {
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
        {showLanguage ? (
          <View style={s.language}>
            <PreAuthLanguageControl testIdPrefix="error-language" testID="error-language-trigger" />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg, padding: 24 },
  card: { backgroundColor: C.card, borderRadius: RADIUS.card, padding: 24, alignItems: "center", maxWidth: 420, width: "100%", borderWidth: 1, borderColor: C.border },
  emoji: { fontSize: 44, marginBottom: 8 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, textAlign: "center" },
  body: { marginTop: 8, fontSize: 14.5, color: C.muted, textAlign: "center", lineHeight: 20, fontFamily: FONT.body },
  btn: { marginTop: 18, borderRadius: RADIUS.md, backgroundColor: C.primary, paddingHorizontal: 22, paddingVertical: 12 },
  btnText: { color: C.white, fontWeight: "800", fontSize: 15 },
  language: { marginTop: 14, alignItems: "center" },
});
