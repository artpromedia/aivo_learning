import * as React from "react";
import { View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import type { TierTheme } from "@mobile/tierTheme";
import { useApp } from "@mobile/AppContext";
import { FocusBlockedCard } from "@mobile/components/FocusSessionChrome";
import { LearnerHeader } from "@mobile/components/LearnerHeader";
import { BackButton, NavGuardDialog } from "@mobile/components/NavChromeBits";
import { NavRail, LearnerTabBar } from "@mobile/components/navchrome";
import { ErrorBoundary } from "@mobile/components/ErrorBoundary";
import { StageLayoutContext } from "@mobile/components/learner-stage/StageLayoutContext";
import { VoiceUnavailableNotice } from "@mobile/components/VoiceUnavailableNotice";
import { subscribeMissingVoice } from "@mobile/speak";
import { useLocale } from "@mobile/i18n";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { C } from "@mobile/theme";

export function LearnerAppLayout({
  tablet,
  showNav: requestedShowNav,
  lessonMode,
  theme,
  screen,
  body,
  contentMaxWidth,
}: {
  tablet: boolean;
  showNav: boolean;
  lessonMode: boolean;
  theme: TierTheme;
  screen: string;
  body: React.ReactNode;
  contentMaxWidth: number;
}) {
  const { setScreen } = useApp();
  const { nativeName } = useLocale();
  const { lowStimulation } = useLearnerProfile();
  const [stageOnly, setStageOnly] = React.useState(false);
  const [missingVoiceLang, setMissingVoiceLang] = React.useState<string | null>(null);
  React.useEffect(() => subscribeMissingVoice(setMissingVoiceLang), []);
  const showNav = requestedShowNav && !stageOnly;
  const screenBody = (
    <ErrorBoundary key={screen} scope={screen} variant="learner" onGoHome={() => setScreen("home")}>
      {body}
    </ErrorBoundary>
  );
  const shellBody = lessonMode ? (
    <View style={{ flex: 1 }}>
      {screenBody}
    </View>
  ) : (
    <KeyboardAwareScrollView
      testID="shell-body-learner"
      contentContainerStyle={
        tablet
          ? { padding: 28, paddingBottom: 48, maxWidth: contentMaxWidth, width: "100%", alignSelf: "center" }
          : { padding: 18, paddingBottom: showNav ? 120 : 40, width: "100%" }
      }
      showsVerticalScrollIndicator={false}
      bottomOffset={24}
    >
      {screenBody}
    </KeyboardAwareScrollView>
  );

  return (
    <StageLayoutContext.Provider value={setStageOnly}>
    <View
      style={{
        flex: 1,
        flexDirection: tablet && showNav ? "row" : "column",
        backgroundColor: lowStimulation ? C.lowstimPage : theme.bg,
      }}
      testID="auth-signed-in-shell"
    >
      {tablet && showNav ? <NavRail role="learner" tier={theme} /> : null}
      <View style={{ flex: 1 }}>
        <NavGuardDialog />
        <FocusBlockedCard />
        {missingVoiceLang ? (
          <View style={{ paddingHorizontal: 14, paddingTop: 6 }}>
            <VoiceUnavailableNotice
              lang={missingVoiceLang}
              enabled
              languageName={(loc) => {
                const base = loc.toLowerCase().split(/[-_]/)[0];
                return nativeName(base as never) || loc;
              }}
            />
          </View>
        ) : null}
        {!stageOnly && <LearnerBackRow tint={theme.text} />}
        {lessonMode ? null : <LearnerHeader tablet={tablet} />}
        {shellBody}
        {!tablet && showNav && !lessonMode ? <LearnerTabBar /> : null}
      </View>
    </View>
    </StageLayoutContext.Provider>
  );
}

function LearnerBackRow({ tint }: { tint?: string }) {
  const { canGoBack } = useApp();
  if (!canGoBack) return null;
  return (
    <View style={{ paddingHorizontal: 12, paddingTop: 6 }}>
      <BackButton tint={tint} />
    </View>
  );
}
