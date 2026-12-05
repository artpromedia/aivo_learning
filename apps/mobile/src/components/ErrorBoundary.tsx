import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { reportBoundaryError } from "@mobile/crashReport";
import { PreAuthLanguageControl } from "@mobile/components/LanguageSheet";
import { useLaunch } from "@mobile/launch/launchContext";
import { Icon } from "@mobile/icons";
import { speak } from "@mobile/speak";
import { ScanTarget } from "@mobile/components/SwitchScan";

/**
 * Native error boundary — mounted app-level (last resort) AND per screen
 * (App.tsx ScreenBody / LearnerAppLayout, which passes the screen id as `scope`).
 *
 * A render/runtime error lands here instead of a white screen (or, worse, a
 * partially-rendered surface silently missing data). It also backs the
 * fail-closed identity model: `useSessionUserId()` THROWS if a screen ever
 * renders without an authenticated session, and this boundary is what turns
 * that invariant violation into a visible, calm, recoverable state.
 *
 * When the ROOT boundary catches while LaunchCoordinator has not yet opened
 * the destination (`!opened`), it signals `setProblem("failed")` immediately
 * so the launch surface offers Retry without waiting for the launch timeout,
 * and resets its error state whenever LaunchCoordinator bumps `attempt`.
 */
export interface ErrorBoundaryProps {
  children: React.ReactNode;
  scope?: string;
  /** Learner screens render the child-safe variant with Read aloud + Back to Today. */
  variant?: "adult" | "learner";
  /** Called by the learner variant's "Back to Today" action before resetting. */
  onGoHome?: () => void;
}

interface InnerProps extends ErrorBoundaryProps {
  resetKey: number;
  onLaunchCrash?: () => void;
}

interface ErrorBoundaryState {
  error: Error | null;
  resetKey: number;
}

class ErrorBoundaryInner extends React.Component<InnerProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error };
  }

  static getDerivedStateFromProps(
    props: InnerProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    if (props.resetKey !== state.resetKey) {
      return { error: null, resetKey: props.resetKey };
    }
    return null;
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    reportBoundaryError(error, info, this.props.scope ?? "root");
    this.props.onLaunchCrash?.();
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
    if (this.props.variant === "learner") {
      return (
        <LearnerErrorFallback
          onGoHome={() => {
            this.props.onGoHome?.();
            this.reset();
          }}
        />
      );
    }
    // Only the ROOT (app-level) fallback offers the language control and OTA
    // update check: it is a blocking full-screen surface that can appear before
    // sign-in or after a bundle error.
    return (
      <ErrorFallback
        onRetry={this.reset}
        showLanguage={!this.props.scope}
        showUpdateCheck={!this.props.scope}
      />
    );
  }
}

export function ErrorBoundary(props: ErrorBoundaryProps) {
  const { attempt, opened, setProblem } = useLaunch();
  const onLaunchCrash = React.useCallback(() => {
    if (!props.scope && !opened) {
      setProblem("failed");
    }
  }, [props.scope, opened, setProblem]);

  return (
    <ErrorBoundaryInner
      {...props}
      resetKey={attempt}
      onLaunchCrash={onLaunchCrash}
    />
  );
}

type UpdateCheckStatus = "idle" | "checking" | "upToDate" | "unavailable" | "error";

/**
 * Guarded OTA update check for the root error fallback: runs
 * `Updates.checkForUpdateAsync()` -> `fetchUpdateAsync()` -> `reloadAsync()`
 * when `Updates.isEnabled`, and returns `"unavailable"` otherwise.
 */
async function checkAndApplyOtaUpdate(): Promise<UpdateCheckStatus> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Updates = require("expo-updates") as {
      isEnabled?: boolean;
      checkForUpdateAsync?: () => Promise<{ isAvailable?: boolean }>;
      fetchUpdateAsync?: () => Promise<unknown>;
      reloadAsync?: () => Promise<void>;
    };
    if (
      Updates?.isEnabled !== true ||
      typeof Updates.checkForUpdateAsync !== "function" ||
      typeof Updates.fetchUpdateAsync !== "function" ||
      typeof Updates.reloadAsync !== "function"
    ) {
      return "unavailable";
    }
    const result = await Updates.checkForUpdateAsync();
    if (!result?.isAvailable) return "upToDate";
    await Updates.fetchUpdateAsync();
    await Updates.reloadAsync();
    return "idle";
  } catch {
    return "error";
  }
}

/**
 * The adult / root fallback UI, as a FUNCTION component so it can read
 * `useTranslations` (which falls back to English if the locale provider itself
 * failed).
 */
function ErrorFallback({
  onRetry,
  showLanguage = false,
  showUpdateCheck = false,
}: {
  onRetry: () => void;
  showLanguage?: boolean;
  showUpdateCheck?: boolean;
}) {
  const t = useTranslations("mobile.components.errorBoundary");
  const [updateStatus, setUpdateStatus] = React.useState<UpdateCheckStatus>("idle");

  const handleCheckUpdate = async () => {
    if (updateStatus === "checking") return;
    setUpdateStatus("checking");
    const next = await checkAndApplyOtaUpdate();
    setUpdateStatus(next);
  };

  return (
    <View style={s.wrap}>
      <View style={s.card}>
        <Text style={s.emoji} accessibilityElementsHidden>☁️</Text>
        <Text style={s.title}>{t("title")}</Text>
        <Text style={s.body}>{t("body")}</Text>
        <Pressable onPress={onRetry} accessibilityRole="button" style={s.btn} testID="error-retry">
          <Text style={s.btnText}>{t("tryAgain")}</Text>
        </Pressable>
        {showUpdateCheck ? (
          <View style={s.updateWrap}>
            <Pressable
              onPress={() => void handleCheckUpdate()}
              disabled={updateStatus === "checking"}
              accessibilityRole="button"
              style={s.secondaryBtn}
              testID="error-check-update"
            >
              <Text style={s.secondaryBtnText}>
                {updateStatus === "checking" ? t("checkingUpdate") : t("checkUpdate")}
              </Text>
            </Pressable>
            {updateStatus === "upToDate" ? (
              <Text style={s.updateNote} accessibilityLiveRegion="polite">{t("updateUpToDate")}</Text>
            ) : updateStatus === "unavailable" ? (
              <Text style={s.updateNote} accessibilityLiveRegion="polite">{t("updateUnavailable")}</Text>
            ) : updateStatus === "error" ? (
              <Text style={s.updateNote} accessibilityLiveRegion="polite">{t("updateError")}</Text>
            ) : null}
          </View>
        ) : null}
        {showLanguage ? (
          <View style={s.language}>
            <PreAuthLanguageControl testIdPrefix="error-language" testID="error-language-trigger" />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Child-safe error fallback for learner screens: picture badge, read-aloud,
 * large "Back to Today" home action (never looping on a broken screen), and
 * "Ask a grown-up" guidance.
 */
function LearnerErrorFallback({ onGoHome }: { onGoHome: () => void }) {
  const t = useTranslations("mobile.components.errorBoundary");
  const [showGrownUpHint, setShowGrownUpHint] = React.useState(false);

  const readAloud = () => {
    speak(`${t("learnerTitle")} ${t("learnerBody")}`);
  };

  return (
    <View style={s.wrap} testID="learner-error-fallback">
      <View style={s.card}>
        <View style={s.pictureBadge} accessibilityElementsHidden>
          <Icon name="calm" size={44} color={C.primary} strokeWidth={1.8} />
        </View>
        <Text style={s.title}>{t("learnerTitle")}</Text>
        <Text style={s.body}>{t("learnerBody")}</Text>

        <ScanTarget id="learner-error-read-aloud" label={t("learnerReadAloud")} onSelect={readAloud}>
          <Pressable
            onPress={readAloud}
            accessibilityRole="button"
            style={s.readAloudBtn}
            testID="learner-error-read-aloud"
          >
            <Icon name="mic" size={18} color={C.primary} strokeWidth={2} />
            <Text style={s.secondaryBtnText}>{t("learnerReadAloud")}</Text>
          </Pressable>
        </ScanTarget>

        <ScanTarget id="learner-error-home" label={t("learnerBackToToday")} onSelect={onGoHome}>
          <Pressable
            onPress={onGoHome}
            accessibilityRole="button"
            style={s.learnerHomeBtn}
            testID="learner-error-home"
          >
            <Text style={s.learnerHomeBtnText}>{t("learnerBackToToday")}</Text>
          </Pressable>
        </ScanTarget>

        <ScanTarget
          id="learner-error-grownup"
          label={t("learnerAskGrownUp")}
          onSelect={() => setShowGrownUpHint((v) => !v)}
        >
          <Pressable
            onPress={() => setShowGrownUpHint((v) => !v)}
            accessibilityRole="button"
            style={s.secondaryBtn}
            testID="learner-error-grownup"
          >
            <Text style={s.secondaryBtnText}>{t("learnerAskGrownUp")}</Text>
          </Pressable>
        </ScanTarget>

        {showGrownUpHint ? (
          <Text style={s.updateNote} accessibilityLiveRegion="polite" testID="learner-error-grownup-hint">
            {t("learnerAskGrownUpHint")}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg, padding: 24 },
  card: { backgroundColor: C.card, borderRadius: RADIUS.card, padding: 24, alignItems: "center", maxWidth: 420, width: "100%", borderWidth: 1, borderColor: C.border },
  emoji: { fontSize: 44, marginBottom: 8 },
  pictureBadge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: C.primaryWash2,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, textAlign: "center" },
  body: { marginTop: 8, fontSize: 15, color: C.muted, textAlign: "center", lineHeight: 22, fontFamily: FONT.body },
  btn: {
    marginTop: 18,
    minHeight: TARGET.min,
    justifyContent: "center",
    borderRadius: RADIUS.md,
    backgroundColor: C.primary,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  btnText: { color: C.white, fontWeight: "800", fontSize: 15 },
  learnerHomeBtn: {
    marginTop: 16,
    minHeight: 56,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: RADIUS.md,
    backgroundColor: C.primary,
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  learnerHomeBtnText: { color: C.white, fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 17 },
  readAloudBtn: {
    marginTop: 14,
    minHeight: TARGET.min,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  secondaryBtn: {
    marginTop: 12,
    minHeight: TARGET.min,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  secondaryBtnText: { color: C.ink, fontWeight: "700", fontSize: 14.5 },
  updateWrap: { marginTop: 4, alignItems: "center", width: "100%" },
  updateNote: { marginTop: 8, fontSize: 13.5, color: C.muted, textAlign: "center", lineHeight: 19, fontFamily: FONT.body },
  language: { marginTop: 14, alignItems: "center" },
});
