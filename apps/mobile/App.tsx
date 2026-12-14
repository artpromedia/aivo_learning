import * as React from "react";
import { NativePreparation } from "@mobile/screens/NativePreparation";
import { RequestEntrySafe, usePreparationLink } from "@mobile/preparation/RequestEntry";
import { PreparationLinkDispatch, RequestInbox } from "@mobile/preparation/RequestInbox";
import { requestToken } from "@mobile/preparation/requestLink";
import { View, Pressable, Modal, Linking, useWindowDimensions, StyleSheet } from "react-native";
import { Text } from "./src/components/ApprovedType";
import { SafeAreaProvider, SafeAreaView, initialWindowMetrics } from "react-native-safe-area-context";
import { KeyboardAwareScrollView, KeyboardProvider } from "react-native-keyboard-controller";
import { loadAsync as loadFonts } from "expo-font";
import { Fredoka_600SemiBold, Fredoka_700Bold } from "@expo-google-fonts/fredoka";
import { Quicksand_500Medium, Quicksand_600SemiBold, Quicksand_700Bold } from "@expo-google-fonts/quicksand";
import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold } from "@expo-google-fonts/manrope";
import { DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold } from "@expo-google-fonts/dm-sans";
// Nunito is the ADULT body face (parent/teacher/therapist/caregiver interface
// copy, tables, forms) per the type decision record; the learner keeps
// Quicksand and both share Fredoka display.
import { Nunito_400Regular, Nunito_500Medium, Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold } from "@expo-google-fonts/nunito";

import * as SecureStore from "expo-secure-store";
// Clerk adult auth (ADR 0022): the provider mounts ONLY when the build's
// EXPO_PUBLIC_AUTH_PROVIDER is not "legacy" AND a publishable key is present -
// otherwise the tree (and every legacy flow under it) is byte-identical.
// The token cache is Clerk's official expo-secure-store-backed cache; only the
// PUBLISHABLE key ever appears in the app.
import { ClerkProvider } from "@clerk/expo";
import { tokenCache as clerkTokenCache } from "@clerk/expo/token-cache";
import { clerkEnabled, clerkPublishableKey, pushSignInLinkHint } from "@mobile/authProvider";
import { ClerkSessionBridge } from "@mobile/components/ClerkBridge";
import { ACTIVE_WORKSPACE_THEME, C, isTabletSize } from "@mobile/theme";
import { syncWorkspaceTheme } from "@mobile/workspaceThemeSync";
import { AppProvider, useApp } from "@mobile/AppContext";
import { replayPendingLink, takePendingInviteHold } from "@mobile/pendingLink";
import { emitNavEvent } from "@mobile/navTelemetry";
import { LocaleProvider, useLocale, useTranslations } from "@mobile/i18n";
import { useAccountLocale } from "@mobile/useAccountLocale";
import { LOCALE_STORAGE_KEY, type SupportedLocale } from "@aivo/i18n-contract";
import { LearnerProfileProvider, useLearnerProfile } from "@mobile/learnerProfile";
import { SwitchScanProvider } from "@mobile/components/SwitchScan";
import { LessonLockProvider } from "@mobile/lessonLock/LessonLockProvider";
import { FocusDeviceAgentProvider, useFocusAgent, useFocusSession } from "@mobile/focus/FocusDeviceAgentProvider";
import { focusReleaseEnabled } from "@mobile/lib/releaseScope";
import { activationV2Enabled } from "@mobile/features/activation-v2/flag";
import { nativePasskeys } from "@mobile/nativePasskeys";
import { accountEntryEnabled } from "@mobile/accountEntry";
import { ActivationEntry } from "@mobile/features/activation-v2/ActivationEntry";
import { LaunchCoordinator } from "@mobile/launch/LaunchCoordinator";
import { useLaunch } from "@mobile/launch/launchContext";
import { resolveLaunchFamily, type DeviceFamily } from "@mobile/familyDevice";
import { evaluateFocusNavAttempt } from "@mobile/focus/focusGuard";
import { collectBuildInfo } from "@mobile/buildInfo";
import { Platform } from "react-native";
import {
  emitReturnMarks,
  flushProductAnalytics,
  initProductAnalytics,
  trackFunnelEvent,
} from "@mobile/analytics/productAnalytics";
import { RoleBadge } from "@mobile/components/chrome";
import { BottomTabs, NavSheet, NavRail } from "@mobile/components/navchrome";
import { api } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import { useData } from "@mobile/useData";
import { learnerHomePresentation } from "@/components/home/contract";
// Learner-safe analytics plane (redesign D0/requirement 10): configured ONCE
// per learner session below; identity is attached SERVER-side from the
// session, never by the client.
import { _resetLearnerAnalytics, configureLearnerAnalytics } from "@/lib/learner-analytics";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { secureKeyValueStore } from "@mobile/lib/secureStorage";
import { useLearnerPresentationResolution } from "@mobile/presentationResolution";
import { Login } from "@mobile/screens/Login";
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- route-parity gates (check-ux-parity, check-mobile-web-parity) require the parity component imported in App.tsx; it renders via TodayGate
import { LearnerHome } from "@mobile/screens/LearnerHome";
import { TodayGate } from "@mobile/components/today/TodayGate";
import { ReviewCheck } from "@mobile/screens/ReviewCheck";
import { EntryCheck } from "@mobile/screens/EntryCheck";
import { Path } from "@mobile/screens/Path";
// "My work" merged feed (D10) + My Learning Setup (D4): the two new learner
// destinations of the Aivo redesign, wired through routeParity ("work",
// "setup") and the nav registry.
import { LearnerMyWork } from "@mobile/screens/LearnerMyWork";
import { LearnerSetup } from "@mobile/screens/LearnerSetup";
// Complete Learning Experience destinations (projects/portfolio, learner
// voice, downloads, co-learning, classroom live) — one screen per file, the
// same routeParity convention as every other destination.
import { LearnerProjects } from "@mobile/screens/LearnerProjects";
import { LearnerProjectWorkspace } from "@mobile/screens/LearnerProjectWorkspace";
import { LearnerPortfolio } from "@mobile/screens/LearnerPortfolio";
import { LearnerVoice } from "@mobile/screens/LearnerVoice";
import { LearnerDownloads } from "@mobile/screens/LearnerDownloads";
import { ParentPortfolio } from "@mobile/screens/ParentPortfolio";
import { ParentSupportRequests } from "@mobile/screens/ParentSupportRequests";
import { ParentCoLearningJoin } from "@mobile/screens/ParentCoLearningJoin";
import { ParentCoLearningSession } from "@mobile/screens/ParentCoLearningSession";
import { TeacherTeach } from "@mobile/screens/TeacherTeach";
import { TeacherTeachLive } from "@mobile/screens/TeacherTeachLive";
import { TeacherTeachReview } from "@mobile/screens/TeacherTeachReview";
import { clearSessionPrefsNative } from "@mobile/lib/learnerSetupStore";
import { Tutors } from "@mobile/screens/Tutors";
import { TutorPreview } from "@mobile/screens/TutorPreview";
import { Rewards } from "@mobile/screens/Rewards";
import { Badges } from "@mobile/screens/Badges";
import { Gradebook } from "@mobile/screens/Gradebook";
import { Calm } from "@mobile/screens/Calm";
import { Homework } from "@mobile/screens/Homework";
import { HomeworkSession } from "@mobile/screens/HomeworkSession";
// Classroom Sync (ADR 0044) surfaces.
import { Classwork } from "@mobile/screens/Classwork";
import { ClassworkItem } from "@mobile/screens/ClassworkItem";
import { TeacherWeekly } from "@mobile/screens/TeacherWeekly";
import { ParentClasswork } from "@mobile/screens/ParentClasswork";
import { ParentContinuity } from "@mobile/screens/ParentContinuity";
import { Quizzes } from "@mobile/screens/Quizzes";
import { Play } from "@mobile/screens/Play";
import { TutorStage } from "@mobile/screens/TutorStage";
import { StudioSequence } from "@mobile/screens/StudioSequence";
import { Complete } from "@mobile/screens/Complete";
import { LearnerDetail } from "@mobile/screens/LearnerDetail";
import { EditLearner } from "@mobile/screens/EditLearner";
import { CareTeam } from "@mobile/screens/CareTeam";
import { BaselineReadiness } from "@mobile/screens/BaselineReadiness";
import { LearnerBaseline } from "@mobile/screens/LearnerBaseline";
import { CaregiverHome } from "@mobile/screens/CaregiverHome";
import { CaregiverTasks } from "@mobile/screens/CaregiverTasks";
import { ParentHome } from "@mobile/screens/ParentHome";
import { ParentIepReviewCanonical } from "@mobile/screens/ParentIepReviewCanonical";
import { ParentCalendar } from "@mobile/screens/ParentCalendar";
import { ParentReports } from "@mobile/screens/ParentReports";
import { Messages } from "@mobile/screens/Messages";
import { TeacherHome } from "@mobile/screens/TeacherHome";
import { TeacherCalendar } from "@mobile/screens/TeacherCalendar";
import { TeacherGradebook } from "@mobile/screens/TeacherGradebook";
import { TeacherQuizzes } from "@mobile/screens/TeacherQuizzes";
import { TherapistHome } from "@mobile/screens/TherapistHome";
import { WorkspaceHandoff } from "@mobile/screens/WorkspaceHandoff";
import { FacilitatorHome } from "@mobile/screens/FacilitatorHome";
import { RoleReports } from "@mobile/screens/RoleReports";
import { TherapistSessions } from "@mobile/screens/TherapistSessions";
import { TherapistCalendar } from "@mobile/screens/TherapistCalendar";
import { TherapistGoals } from "@mobile/screens/TherapistGoals";
import { TherapistNotes } from "@mobile/screens/TherapistNotes";
import { CaregiverAccess, TherapistAccess } from "@mobile/screens/AccessScope";
import { CaregiverAssignments, CaregiverGoals } from "@mobile/screens/CaregiverExtras";
import { TeacherAssignments } from "@mobile/screens/TeacherAssignments";
import { TeacherSyllabus } from "@mobile/screens/TeacherSyllabus";
import { GuardianProgress } from "@mobile/screens/GuardianProgress";
import { LearnerWork } from "@mobile/screens/LearnerWork";
import { Billing } from "@mobile/screens/Billing";
import { ParentFocus } from "@mobile/screens/ParentFocus";
import { FocusDeviceSetup } from "@mobile/screens/FocusDeviceSetup";
import { ChangePassword } from "@mobile/screens/ChangePassword";
import { Settings } from "@mobile/screens/Settings";
import { SpecialNeeds } from "@mobile/screens/SpecialNeeds";
import { LearnerSurfaces } from "@mobile/screens/LearnerSurfaces";
import { ParentSessions } from "@mobile/screens/ParentSessions";
import { CorrectionNotice } from "@mobile/screens/CorrectionNotice";
import { SessionReview } from "@mobile/screens/SessionReview";
import { LearnerSessionReview } from "@mobile/screens/LearnerSessionReview";
import { ParentNotifications } from "@mobile/screens/ParentNotifications";
import { ParentSuggestions } from "@mobile/screens/ParentSuggestions";
import { ParentSuggestionDetail } from "@mobile/screens/ParentSuggestionDetail";
import { Resources } from "@mobile/screens/Resources";
import { ResourceDetail } from "@mobile/screens/ResourceDetail";
import { Privacy } from "@mobile/screens/Privacy";
import { TeacherIep } from "@mobile/screens/TeacherIep";
import { TeacherImplementation } from "@mobile/screens/TeacherImplementation";
import { IepLivingCanonical } from "@mobile/screens/IepLivingCanonical";
import { IepCreate } from "@mobile/screens/IepCreate";
import { IepImport } from "@mobile/screens/IepImport";
import { Onboarding } from "@mobile/screens/Onboarding";
import { ProvisionLearner } from "@mobile/screens/ProvisionLearner";
import { AdultJourneyEntry, AdultJourneyWorkspace } from "@mobile/screens/AdultJourneyWorkspace";
import { ThirdPartyAiConsentPrompt } from "@mobile/components/consent/ThirdPartyAiConsentPrompt";
import { GuestAdultWorkspace } from "@mobile/adultJourney/GuestAdultWorkspace";
import type { Route as AdultWorkspaceRoute } from "@aivo/adult-journeys";
import { SignedInAdultInvitation } from "@mobile/screens/SignedInAdultInvitation";
import { afterNativeAuthentication, incomingInvitation, nativeWorkspaceQuery, nativeWorkspaceRoute, type IncomingInvitation } from "@mobile/adultJourney/links";
import { parseDeepLink } from "@mobile/linking";
import { isRegisteredMobileScreen, resolveDeepRoute, type RouteIntentSource } from "@mobile/routeParity";
import { topLevelScreens } from "@mobile/navigation/destinations";
import { LinkRecovery } from "@mobile/screens/LinkRecovery";
import { WebHandoff } from "@mobile/screens/WebHandoff";
import { NavBadgeProvider } from "@mobile/navigation/navBadges";
import { BackButton, NavGuardDialog } from "@mobile/components/NavChromeBits";
import { LearnerAppLayout } from "@mobile/components/LearnerAppLayout";
import { AivoWordmark } from "@mobile/components/AivoWordmark";
import { registerForPush, attachNotificationTapHandler } from "@mobile/push";
import { ErrorBoundary } from "@mobile/components/ErrorBoundary";
import { installGlobalErrorReporter } from "@mobile/crashReport";
import { Assessment } from "@mobile/screens/Assessment";
import { LinkedAssessment } from "@mobile/screens/LinkedAssessment";
import { NativeDiscoveryReview } from "@mobile/screens/NativeDiscoveryReview";
import { BrainCloneWatch } from "@mobile/screens/BrainCloneWatch";
import { BrainInsights } from "@mobile/screens/BrainInsights";
import { ParentBrain } from "@mobile/screens/ParentBrain";
import { ParentBrainProfile } from "@mobile/screens/ParentBrainProfile";
import { LearningProfile } from "@mobile/screens/LearningProfile";
import { ParentAdaptiveDetail } from "@mobile/screens/ParentAdaptiveDetail";
import { TherapistAdaptiveCare } from "@mobile/screens/TherapistAdaptiveCare";

// First-party crash pipeline: wrap RN's global JS error handler at module
// load, BEFORE any component renders · errors outside render (event handlers,
// async continuations) never reach a boundary and would otherwise vanish in
// release builds. Boundary catches report themselves (ErrorBoundary).
installGlobalErrorReporter();

/** Tablet content caps per the spec: grids/dashboards stay wide (1040), reading/detail/list
 *  screens cap at 760 so content doesn't stretch across empty gutters. */
const WIDE_SCREENS = new Set([
  "home", "tutors", "stages", "rewards", "badges", "play", "learners", "students",
  "learner-detail", "care-team", "gradebook", "calm", "surfaces", "special-needs", // detail screens with 2-column tablet layouts
  "learning-profile", // four-area profile: wide two-column card grid on tablet
  "setup", // My Learning Setup: four landmark sections breathe at grid width
]);
const contentWidth = (screen: string) => (WIDE_SCREENS.has(screen) ? 1040 : 760);

/**
 * Screen-scoped error containment. A render throw inside ONE screen used to
 * propagate to the app-level boundary, replacing the ENTIRE shell · header,
 * tabs and rail included · with the full-screen error card; with no chrome
 * left, the only way out was blind retry (exactly the "error after login" App
 * Review photographed on iPad). Scoping the boundary to the screen body keeps
 * navigation alive, so one bad read/shape breaks one screen, not the app.
 * Keyed by screen id: navigating away remounts the boundary, so the error
 * state can never follow the user to the next screen.
 */
function ScreenBody({ screen, children }: { screen: string; children: React.ReactNode }) {
  return <ErrorBoundary key={screen} scope={screen}>{children}</ErrorBoundary>;
}

/** Learner app · header + card-driven nav on phone; left nav rail + capped 2-col on tablet.
 *  Background and chrome re-theme by age tier (Soft Meadow / Study Treehouse / Focus Studio). */
function LearnerApp({ tablet }: { tablet: boolean }) {
  const { screen, currentUser, setScreen, stageTutor } = useApp();
  const { theme, setPresentationMode } = useLearnerProfile();
  // Aivo redesign W1 §6: nav placement comes from the SHARED presentation
  // contract driven by the REAL learner profile (same read as the web
  // LearnerAppShell) · Pre-Symbolic and Non-Verbal profiles show no app nav
  // at all; phones get the four registry tabs + the pinned Calm control.
  const learnerId = currentUser?.userId ?? null;
  const learner = useData<Learner | undefined>(
    () => (learnerId ? api.getLearner(learnerId) : Promise.resolve({ status: "success" as const, data: undefined })),
    [learnerId],
    undefined as never,
  );
  // D0: the profile read resolves through the shared SAFE resolution. A
  // failed, slow or absent read renders the MOST supported presentation
  // (cached_safe from the device envelope, else safe_unknown) · never the
  // retired `: 1` least-supported fallback.
  const resolution = useLearnerPresentationResolution(learnerId, learner);
  const presentation = learnerHomePresentation(
    resolution.mode,
    resolution.ageBand ?? "g35",
    { narrow: !tablet, sideNavCapable: tablet },
  );
  // The learner-profile provider's a11y settings (hit targets, motion budget)
  // follow the SAME resolution: the safe floor until the profile is known.
  React.useEffect(() => {
    setPresentationMode(resolution.mode);
  }, [resolution.mode, setPresentationMode]);
  const showNav = presentation.nav !== "none";
  let body: React.ReactNode;
  switch (screen) {
    case "linked-discovery": body = <LinkedAssessment />; break;
    case "discovery-preparation": body = <NativePreparation />; break;
    case "tutors": case "stages": body = <Tutors tablet={tablet} />; break;
    case "tutor-preview": body = <TutorPreview tablet={tablet} />; break;
    case "rewards": body = <Rewards tablet={tablet} />; break;
    case "calm": body = <Calm tablet={tablet} />; break;
    case "play": body = <Play tablet={tablet} />; break;
    case "badges": body = <Badges tablet={tablet} />; break;
    case "gradebook": body = <Gradebook tablet={tablet} />; break;
    case "homework": body = <Homework tablet={tablet} />; break;
    case "homework-session": body = <HomeworkSession tablet={tablet} />; break;
    // "My work" (D10): the merged classwork + homework + quizzes feed, the
    // registry's learner tab 3. The legacy "classwork" screen id stays
    // renderable for any in-flight stack entry, but routeParity resolves
    // /learner/classwork to "work" now, mirroring the web redirect.
    case "work": body = <LearnerMyWork tablet={tablet} />; break;
    case "lx-projects": body = <LearnerProjects tablet={tablet} />; break;
    case "lx-project-workspace": body = <LearnerProjectWorkspace tablet={tablet} />; break;
    case "lx-portfolio": body = <LearnerPortfolio />; break;
    case "lx-voice": body = <LearnerVoice />; break;
    case "lx-downloads": body = <LearnerDownloads />; break;
    // Learner-context warm-up (web parity: /learner/baseline). The runner acts
    // on the signed-in learner's own id; parents run it inside Onboarding.
    case "baseline": body = <LearnerBaseline tablet={tablet} />; break;
    case "classwork": body = <Classwork tablet={tablet} />; break;
    case "classwork-item": body = <ClassworkItem tablet={tablet} />; break;
    case "quizzes": body = <Quizzes tablet={tablet} />; break;
    // My Learning Setup (D4): the learner's own preference surface. The
    // adult-shaped Settings screen keeps its case only for stale in-memory
    // trails; every learner entry point (registry, header link, deep links
    // via routeParity "settings"/"setup") lands here.
    case "setup": body = <LearnerSetup tablet={tablet} />; break;
    // FOCUS device setup (design 1d D01): an authorized adult pairs THIS
    // learner device with the code from the parent's Focus Center. Renderable
    // under the learner shell because setup happens ON the learner's device —
    // the pairing code + the parent's confirmation on their own device is the
    // authorization (never a parent password here).
    case "focus-device-setup":
      body = focusReleaseEnabled() ? <FocusDeviceSetup onDone={() => setScreen("home")} /> : <TodayGate tablet={tablet} />;
      break;
    // RT-14: a learner never sees the adult Settings screen.
    case "settings": body = <LearnerSetup tablet={tablet} />; break;
    case "special-needs": body = <SpecialNeeds tablet={tablet} />; break;
    case "surfaces": body = <LearnerSurfaces tablet={tablet} />; break;
    case "stage": case "tutor": {
      if (__DEV__ && process.env.EXPO_PUBLIC_AIVO_STUDIO_PREVIEW === "1" && learnerId) {
        // Lazy, dev-only load: a static import would pull the studio preview
        // gallery into the production bundle this branch deliberately keeps
        // it out of (same pattern as the deferred stage natives).
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Preview = require("./src/components/StudioSlicesPreviewNative").default;
        body = <Preview key={learnerId} learnerKey={learnerId} />;
      } else {
        body = <TutorStage tutorId={stageTutor} />;
      }
      break;
    }
    case "complete": case "tasks": body = <Complete tablet={tablet} />; break;
    case "link-recovery": body = <LinkRecovery />; break;
    case "web-handoff": body = <WebHandoff />; break;
    // Keep-It-Fresh delayed retrieval (LEARNER-RETENTION-03) — consumes the
    // checkId from the RouteIntent, same convention as classwork-item.
    case "review": body = <ReviewCheck />; break;
    case "learner-session-review": body = <LearnerSessionReview tablet={tablet} />; break;
    // D01 bounded entry check (design handoff §15/§16) — consumes the
    // sessionId from the RouteIntent, same convention as review.
    case "entry-check": body = <EntryCheck />; break;
    case "studio": body = <StudioSequence />; break;
    case "path": body = <Path />; break;
    // MOBILE-PARITY-01: the Day-One Today plan gate layers on top of the
    // EXISTING learner home (TodayGate falls back to it honestly when no
    // servable plan envelope exists) — the home itself is unchanged.
    default: body = <TodayGate tablet={tablet} />;
  }
  // Lesson mode (Design: AIVO Learner Shell spec §2 · condensed lesson
  // chrome): the stage owns the full flex column at every width, while the
  // stage itself chooses its responsive composition and scrolling.
  const lessonMode = screen === "stage" || screen === "tutor";
  return (
    <LearnerAppLayout
      tablet={tablet}
      showNav={showNav}
      lessonMode={lessonMode}
      theme={theme}
      screen={screen}
      body={body}
      contentMaxWidth={contentWidth(screen)}
    />
  );
}

/** Multi-role switcher (ADR 0020). When the signed-in user can act as more than
 *  one role, the active-role chip opens a picker; choosing a role sends the
 *  x-aivo-active-role header and re-renders the shell for that role · no re-auth.
 *  Single-role users just see a static RoleBadge. Fully catalog-driven: role
 *  names come from `mobile.roleName.*`, the action from `mobile.roleSwitcher.*`. */
function RoleSwitcher() {
  const { role, availableRoles, switchRole } = useApp();
  const tm = useTranslations("mobile");
  const roleLabel = (r: string) => {
    const label = tm(`roleName.${r}`);
    // On a catalog miss the t() shim returns the NAMESPACED key · compare against that.
    return label === `mobile.roleName.${r}` ? r : label;
  };
  const [open, setOpen] = React.useState(false);
  // RoleBadge doesn't forward testID, so the single-role branch carries the
  // shared auth-role-chip ID on a bare wrapper (one chip element either way).
  if (availableRoles.length <= 1) return <View testID="auth-role-chip"><RoleBadge role={role} /></View>;
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={tm("roleSwitcher.title")} testID="auth-role-chip" style={s.roleChip}>
        <Text style={s.roleChipText}>{roleLabel(role)}</Text>
        <Text style={s.roleChipCaret}>⌄</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.roleBackdrop} onPress={() => setOpen(false)}>
          <View style={s.roleSheet}>
            <Text style={s.roleSheetTitle}>{tm("roleSwitcher.title")}</Text>
            {availableRoles.map((r) => (
              <Pressable
                key={r}
                onPress={() => { setOpen(false); void switchRole(r); }}
                accessibilityRole="button"
                style={[s.roleOption, r === role && s.roleOptionActive]}
              >
                <Text style={[s.roleOptionText, r === role && s.roleOptionTextActive]}>{roleLabel(r)}</Text>
                {r === role ? <Text style={s.roleOptionCheck}>✓</Text> : null}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

/** Adult roles · professional dashboard baseline (header + content), gated to the signed-in role. */
function AdultApp({ tablet, invitation }: { tablet: boolean; invitation:IncomingInvitation|null }) {
  const { role, screen, logout, setScreen, detail, intent, currentUser, pendingInviteToken, setPendingInviteToken } = useApp();
  const { snapshot: focus } = useFocusSession();
  const tCommon = useTranslations("common.actions");
  const [menu, setMenu] = React.useState(false);

  // The identity-activation and recipient grant services own different kinds of invitation.
  // Resolve the exact held credential before rendering a recipient or child context.
  if (pendingInviteToken && !focus.guardActive) {
    const held=invitation?.kind==="token" && invitation.value===pendingInviteToken ? invitation : null;
    return <ScreenBody screen="accept-invite">
      <SignedInAdultInvitation key={(currentUser?.userId??"")+"|"+role+"|"+pendingInviteToken}
        token={pendingInviteToken} revision={held?.revision} delivery={held}
        webHref={held?.webHref??("https://app.aivolearning.com/accept-invite?token="+encodeURIComponent(pendingInviteToken))}
        onClose={()=>setPendingInviteToken(null)}/>
    </ScreenBody>;
  }

  // Focused full-screen flows (own chrome, no dashboard header/tabs/scroll
  // wrapper). Each is wrapped in the screen-scoped boundary so a throw inside
  // the flow recovers by remounting the flow, not by replacing the whole app.
  if ((role === "parent" || role === "teacher") && screen === "linked-discovery") return <ScreenBody screen={screen}><LinkedAssessment /></ScreenBody>;
  if (screen === "discovery-preparation") return <ScreenBody screen={screen}><NativePreparation /></ScreenBody>;
  if (screen === "assessment") {
    return (
      <ScreenBody screen={screen}>
        <Assessment />
      </ScreenBody>
    );
  }
  // Activation v2 (behind EXPO_PUBLIC_ACTIVATION_V2): the redesigned parent
  // activation journey · consent → learner quick start → starter profile →
  // first activity → plans AFTER the preview. The legacy Onboarding screen
  // below stays registered and reachable; the rollback is the flag alone
  // (MIGRATION.md). Own chrome, screen-scoped boundary, same as onboarding.
  if (role === "parent" && screen === "activation" && (activationV2Enabled() || accountEntryEnabled())) {
    return (
      <ScreenBody screen={screen}>
        <ActivationEntry />
      </ScreenBody>
    );
  }
  if (role === "parent" && screen === "onboarding") {
    return (
      <ScreenBody screen={screen}>
        <Onboarding
          onDone={() => setScreen("home")}
          onCancel={() => setScreen("home")}
          initialLearnerId={detail?.kind === "learner" ? detail.id : undefined}
          initialName={detail?.kind === "learner" ? detail.title : undefined}
          startAt={detail?.kind === "learner" ? detail.startAt : undefined}
        />
      </ScreenBody>
    );
  }
  if(screen==="adult-workspace" || screen==="home" && !["parent","teacher","caregiver","therapist"].includes(role)){
    return <ScreenBody screen={screen}><AdultJourneyWorkspace key={(currentUser?.userId??"")+"|"+role} initial={nativeWorkspaceRoute(intent?.query??{})}/></ScreenBody>;
  }
  const body =
    screen === "link-recovery" ? <LinkRecovery /> :
    screen === "web-handoff" ? <WebHandoff /> :
    role === "parent" && screen === "parent-adaptive" ? <ParentAdaptiveDetail /> :
    role === "therapist" && screen === "care-adaptive" ? <TherapistAdaptiveCare /> :
    screen === "learner-detail" ? <LearnerDetail tablet={tablet} /> :
    role === "parent" && screen === "learner-edit" ? <EditLearner tablet={tablet} /> :
    (role === "parent" || role === "teacher") && screen === "discovery-review" ? <NativeDiscoveryReview legacy={role === "parent" && !intent?.query.sessionId ? <BrainCloneWatch tablet={tablet} /> : undefined} /> :
    screen === "brain-clone-watch" ? <BrainCloneWatch tablet={tablet} /> :
    (role === "parent" || role === "teacher") && screen === "correction-notice" ? <CorrectionNotice /> :
    // Main Brain role surfaces (design handoff MB-11): parent gets the task
    // center + insights; teacher/therapist get the professional insights view.
    (role === "parent" || role === "caregiver") && screen === "brain" ? <ParentBrain tablet={tablet} /> :
    // Virtual Brain Control Center (design AIVO-TR-004): PARENT-ONLY · the web
    // route exists only under /parent, and corrections are the parent lens'
    // governed review-request write.
    role === "parent" && screen === "brain-profile" ? <ParentBrainProfile tablet={tablet} /> :
    // Station J family learning-profile (assessment-svc family-view; D01):
    // PARENT-ONLY, the web route lives only under /parent and the acknowledge
    // is the guardian's governed write.
    role === "parent" && screen === "learning-profile" ? <LearningProfile tablet={tablet} /> :
    (role === "teacher" || role === "therapist") && screen === "adaptive" ? <BrainInsights tablet={tablet} /> :
    screen === "care-team" ? <CareTeam tablet={tablet} /> :
    // Baseline Readiness Center (ADR 0014, board 1d): PARENT-ONLY · the
    // canonical readiness projection names care-team members, which no other
    // role (and never a learner) is entitled to browse from this surface.
    role === "parent" && screen === "readiness" ? <BaselineReadiness tablet={tablet} /> :
    // Family learning-experience surfaces (routeParity parent table).
    role === "parent" && screen === "parent-lx-portfolio" ? <ParentPortfolio /> :
    role === "parent" && screen === "parent-support-requests" ? <ParentSupportRequests /> :
    role === "parent" && screen === "parent-co-learning" ? <ParentCoLearningJoin /> :
    role === "parent" && screen === "parent-co-learning-session" ? <ParentCoLearningSession /> :
    screen === "billing" ? <Billing tablet={tablet} /> :
    // Parent Focus Center (board 1c) · guardian roles only; the learner shell
    // never routes here (the Focus Guard would rightly block it mid-session).
    // ALSO release-scoped: the first store release excludes AIVO Focus, so the
    // screen is unreachable there. destinations.ts already drops it from both
    // navigable sets, which is what a deep link resolves against; this second
    // gate is the render-time backstop, so no restored history, role switch or
    // future call site can mount a paywall for a product the release does not
    // sell. (Falling through here lands on the shell's unknown-screen branch -
    // the same honest surface any out-of-scope screen id gets.)
    focusReleaseEnabled() && (role === "parent" || role === "caregiver") && screen === "parent-focus" ? <ParentFocus tablet={tablet} /> :
    focusReleaseEnabled() && screen === "focus-device-setup" ? <FocusDeviceSetup onDone={() => setScreen("settings")} /> :
    screen === "change-password" ? <ChangePassword tablet={tablet} /> :
    screen === "settings" ? <Settings tablet={tablet} /> :
    screen === "messages" ? <Messages /> :
    screen === "resources" ? <Resources tablet={tablet} /> :
    (role === "parent" || role === "caregiver") && screen === "resource-detail" ? <ResourceDetail tablet={tablet} /> :
    // ParentSessions is guardian-generic (it resolves learners from the signed-in
    // user's id), and routeParity declares caregiver/sessions → ParentSessions,
    // so both guardian roles share the gate.
    (role === "parent" || role === "caregiver") && screen === "sessions" ? <ParentSessions /> :
    // Per-session lesson review (Design: AIVO Parent Educator Review spec §1).
    // PARENT-ONLY: the route exists only in the parent parity table, and the
    // screen re-checks the summary's learnerId against the link's before it
    // renders · a caregiver link to it resolves wrong-role, not this screen.
    role === "parent" && screen === "session-review" ? <SessionReview tablet={tablet} /> :
    (role === "parent" || role === "caregiver") && screen === "notifications" ? <ParentNotifications /> :
    role === "parent" && screen === "parent-suggestions" ? <ParentSuggestions /> :
    role === "parent" && screen === "parent-suggestion-detail" ? <ParentSuggestionDetail /> :
    role === "parent" && screen === "privacy" ? <Privacy tablet={tablet} /> :
    (role === "parent" || role === "caregiver") && screen === "progress" ? <GuardianProgress /> :
    screen === "learner-work" ? <LearnerWork /> :
    (role === "parent" || role === "caregiver") && screen === "calendar" ? <ParentCalendar /> :
    role === "caregiver" && screen === "access" ? <CaregiverAccess /> :
    // Caregiver task respond flow (GL-F08/R19): reached from the home
    // primary card; renders BEFORE any generic branch so the learner
    // shell's "tasks" id never collides with it (that shell is separate).
    role === "caregiver" && screen === "tasks" ? <CaregiverTasks tablet={tablet} /> :
    role === "caregiver" && screen === "assignments" ? <CaregiverAssignments /> :
    role === "caregiver" && screen === "goals" ? <CaregiverGoals /> :
    // RoleReports carries a caregiver branch (caregiver-surface reads) alongside
    // teacher/therapist · routeParity declares caregiver/reports → RoleReports.
    role === "caregiver" && screen === "reports" ? <RoleReports /> :
    role === "caregiver" && screen === "home" ? <CaregiverHome tablet={tablet} /> :
    role === "parent" && (screen === "home" || screen === "learners") ? <ParentHome tablet={tablet} /> :
    // Parent Living-IEP review (ADR 0010): plain-language review + consent +
    // own-row signature; server enforces consent authority + own-signature.
    role === "parent" && screen === "iep-review" ? <ParentIepReviewCanonical /> :
    role === "parent" && screen === "reports" ? <ParentReports /> :
    role === "teacher" && screen === "provision" ? <ProvisionLearner /> :
    role === "teacher" && screen === "classroom-sync" ? <TeacherWeekly tablet={tablet} /> :
    (role === "parent" || role === "caregiver") && screen === "parent-classwork" ? <ParentClasswork tablet={tablet} /> :
    role === "parent" && ["parent-continuity", "parent-continuity-draft", "parent-continuity-detail"].includes(screen) ? <ParentContinuity screen={screen} /> :
    role === "teacher" && screen === "assignments" ? <TeacherAssignments tablet={tablet} /> :
    role === "teacher" && (screen === "home" || screen === "students") ? <TeacherHome /> :
    role === "teacher" && screen === "gradebook" ? <TeacherGradebook /> :
    role === "teacher" && screen === "quizzes" ? <TeacherQuizzes tablet={tablet} /> :
    role === "teacher" && screen === "iep" ? <TeacherIep /> :
    // Classroom implementation inbox + per-learner view (design handoff
    // 2026-09, Surface F): canonical teacher projection only; no authoring,
    // signing or activation control exists on this screen.
    role === "teacher" && screen === "implementation" ? <TeacherImplementation tablet={tablet} /> :
    // Native Living-IEP vertical (teacher + therapist hold iep:read/iep:write;
    // per-learner access is re-verified server-side on every /api/iep/* call).
    (role === "teacher" || role === "therapist") && screen === "iep-living" ? <IepLivingCanonical /> :
    (role === "teacher" || role === "therapist") && screen === "iep-create" ? <IepCreate /> :
    (role === "teacher" || role === "therapist") && screen === "iep-import" ? <IepImport /> :
    role === "teacher" && screen === "syllabus" ? <TeacherSyllabus /> :
    role === "teacher" && screen === "calendar" ? <TeacherCalendar /> :
    role === "teacher" && screen === "reports" ? <RoleReports /> :
    role === "teacher" && screen === "teacher-teach" ? <TeacherTeach /> :
    role === "teacher" && screen === "teacher-teach-live" ? <TeacherTeachLive /> :
    role === "teacher" && screen === "teacher-teach-review" ? <TeacherTeachReview /> :
    role === "therapist" && (screen === "home" || screen === "students" || screen === "clients") ? <TherapistHome /> :
    role === "therapist" && screen === "sessions" ? <TherapistSessions /> :
    role === "therapist" && (screen === "iep" || screen === "goals") ? <TherapistGoals /> :
    role === "therapist" && screen === "notes" ? <TherapistNotes /> :
    role === "therapist" && screen === "access" ? <TherapistAccess /> :
    role === "therapist" && screen === "reports" ? <RoleReports /> :
    // Web has no /therapist/calendar route; the mobile calendar tab renders the
    // therapist's REAL session schedule (listTherapySessions) as an agenda.
    role === "therapist" && screen === "calendar" ? <TherapistCalendar /> :
    // A registered destination this role's shell does not own (another role's
    // screen, a stale trail after a role switch) gets the honest recovery
    // surface instead of being silently swallowed by the home dashboard.
    isRegisteredMobileScreen(screen) && screen !== "home" ? <LinkRecovery /> :
    // Otherwise an unmatched screen id lands on the signed-in role's real home
    // dashboard, so a stale deep link or unrouted setScreen can never surface a
    // static catalog page dressed up as data.
    role === "caregiver" ? <CaregiverHome tablet={tablet} /> :
    role === "teacher" ? <TeacherHome /> :
    role === "therapist" ? <TherapistHome /> :
    <ParentHome tablet={tablet} />;
  const header = (
    <View style={s.adultBar} testID="auth-signed-in-shell">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 }}>
        <BackButton />
        <AivoWordmark />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <RoleSwitcher />
        <Pressable onPress={logout} accessibilityRole="button" testID="auth-sign-out" style={s.signout}><Text style={s.signoutText}>{tCommon("signOut")}</Text></Pressable>
      </View>
    </View>
  );
  // Parent home also carries the one-time third-party-AI question for
  // families whose consent predates the AI disclosure. It renders nothing for
  // everyone else. It sits after the home content, so it never moves the
  // learner cards and calls to action a parent (or a Maestro flow) looks for.
  if (tablet) {
    return (
      <View style={{ flex: 1, flexDirection: "row", backgroundColor: C.slateSurface }}>
        <NavRail role={role} />
        <View style={{ flex: 1 }}>
          <NavGuardDialog />
          {header}
          {/* shell-body-<role>: E2E anchor proving the server-resolved role's
              shell composition rendered · role-home copy is tab/data-dependent
              and must not gate sign-in flows (run #78: login-parent signed in
              fine, then timed out on Learners-tab-only copy). */}
          <KeyboardAwareScrollView testID={`shell-body-${role}`} contentContainerStyle={{ padding: 28, paddingBottom: 48, maxWidth: contentWidth(screen), width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bottomOffset={24}>
            <ScreenBody screen={screen}>{screen==="home" && <AdultJourneyEntry/>}{body}{role==="parent" && screen==="home" && <ThirdPartyAiConsentPrompt/>}</ScreenBody>
          </KeyboardAwareScrollView>
        </View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: C.slateSurface }}>
      <NavGuardDialog />
      {header}
      <KeyboardAwareScrollView testID={`shell-body-${role}`} contentContainerStyle={{ padding: 18, paddingBottom: 120, width: "100%" }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bottomOffset={24}>
        {screen==="home" && !["parent","caregiver","learner","teacher","therapist"].includes(role) ? <RequestInbox /> : null}
        <ScreenBody screen={screen}>{screen==="home" && <AdultJourneyEntry/>}{body}{role==="parent" && screen==="home" && <ThirdPartyAiConsentPrompt/>}</ScreenBody>
      </KeyboardAwareScrollView>
      <BottomTabs role={role} onMore={() => setMenu(true)} />
      <NavSheet role={role} open={menu} onClose={() => setMenu(false)} />
    </View>
  );
}

function Shell() {
  const { opened, attempt, setProblem, setSignIn, destinationLayout } = useLaunch();
  const { launchGuard, emergencyRelease } = useFocusAgent();
  const { snapshot } = useFocusSession();
  const { localeReady } = useLocale();
  const { token: preparationLink, remember: setPreparationLink, readState: preparationRead } = usePreparationLink(attempt);
  const closePreparationLink = React.useCallback(()=>setPreparationLink(null),[setPreparationLink]);
  const { authRole, screen, launchSession, launchNavigationReady, restartSignIn, setPendingInviteToken, setPendingResetToken, navigate, pendingDeepLink, setPendingDeepLink, pendingInviteToken, interceptNav, signingOut } = useApp();
  const tLogin = useTranslations("mobile.pages.login");
  const { width, height } = useWindowDimensions();
  const tablet = isTabletSize(width, height);
  type ReadState = "pending" | "ready" | "failed";
  const [family, setFamily] = React.useState<DeviceFamily | null>(null);
  const [familyRead, setFamilyRead] = React.useState<ReadState>("pending");
  const [initialRead, setInitialRead] = React.useState<ReadState>("pending");
  const [inviteRead, setInviteRead] = React.useState<ReadState>("pending");
  const [replayedRole, setReplayedRole] = React.useState<string | null>(null);
  const [replayFailed, setReplayFailed] = React.useState(false);
  const [forceAdult, setForceAdult] = React.useState(false);
  const hasSignedIn = React.useRef(false);
  React.useEffect(() => {
    if (authRole) { hasSignedIn.current = true; setForceAdult(false); }
  }, [authRole]);
  const [networkOffline, setNetworkOffline] = React.useState(false);
  const familyDone = React.useRef(false);
  const initialDone = React.useRef(false);
  const inviteDone = React.useRef(false);
  const inbound = React.useRef<{ url: string; source?: RouteIntentSource } | null>(null);
  const [arrival, setArrival] = React.useState(0);
  const [handledArrival, setHandledArrival] = React.useState(0);
  React.useEffect(() => {
    if (familyDone.current || opened || authRole) return;
    let live = true;
    setFamilyRead("pending");
    void resolveLaunchFamily().then(result => {
      if (live) { familyDone.current = true; setFamily(result); setFamilyRead("ready"); }
    }).catch(() => { if (live) setFamilyRead("failed"); });
    return () => { live = false; };
  }, [attempt, opened, authRole]);
  React.useEffect(() => {
    if (launchSession !== "renewing" && launchSession !== "unavailable") { setNetworkOffline(false); return; }
    let live = true;
    void import("expo-network").then(network => network.getNetworkStateAsync()).then(state => {
      if (live) setNetworkOffline(state.isConnected === false || state.isInternetReachable === false);
    }).catch(() => {});
    return () => { live = false; };
  }, [launchSession, attempt]);
  const [invitation,setInvitation]=React.useState<IncomingInvitation|null>(null);
  const latestInvite=React.useRef(0);
  const receivedIntent = React.useRef(false);
  const [guestAuth,setGuestAuth]=React.useState<"signin"|"signup"|null>(null);
  const authenticateGuest=React.useCallback((route:AdultWorkspaceRoute,mode:"signin"|"signup")=>{
    const held=pendingDeepLink?.segments[0]==="adult-workspace"?nativeWorkspaceRoute(pendingDeepLink.query):undefined;
    const next=afterNativeAuthentication(route,held);
    setPendingDeepLink({segments:["adult-workspace"],query:nativeWorkspaceQuery(next),fragment:null,source:"nav",receivedAt:new Date().toISOString(),heldWhileRole:null});
    setGuestAuth(mode);
  },[setPendingDeepLink,pendingDeepLink]);
  React.useEffect(()=>{if(authRole)setGuestAuth(null);},[authRole]);

  // One typed router for EVERY link source · cold-start URL, foregrounded URL
  // events, and push-notification taps. Invite/reset links carry their tokens
  // to the dedicated surfaces; every other path resolves against the same
  // route tables the audits check (resolveDeepRoute), producing a RouteIntent
  // that travels WITH the history entry (ADR 0021). Fail-closed: a wrong-role
  // or unsupported first-party link lands on the named recovery surface -
  // never another role's screen, never a silent drop. Malformed links no-op.
  const routePath = React.useCallback(
    (link: { segments: string[]; query: Record<string, string>; fragment: string | null }, role: string | null, source: RouteIntentSource, receivedAt?: string): boolean => {
      if (!role) return false;
      const resolved = resolveDeepRoute(role, link.segments, {
        query: link.query,
        fragment: link.fragment,
        source,
        ...(receivedAt ? { receivedAt } : {}),
      });
      if (!resolved) return false;
      const { intent } = resolved;
      if (resolved.status !== "match") {
        navigate("link-recovery", { intent });
        return true;
      }
      // Seed the parent destination first when a deep link opens a contextual
      // screen on a cold stack, so hardware Back lands on the natural parent
      // (roster, library, …) instead of closing the app.
      //
      // NON-DESTRUCTIVE seeding (ADR 0021 R4, handoff §01.4): the seed only
      // ESTABLISHES the parent · it must never re-select the active top-level
      // destination, because that gesture pops the destination to its root and
      // destroys the prior link's history entry (run #111's
      // deeplink-back-restores-context: learner B's link erased learner A).
      // `preserveStack` makes the seed a no-op when the parent is already
      // active and keeps an existing stack when switching to it.
      const topLevel = topLevelScreens(role as Parameters<typeof topLevelScreens>[0]);
      if (
        intent.parentDestination !== intent.screen &&
        topLevel.has(intent.parentDestination) &&
        !topLevel.has(intent.screen)
      ) {
        navigate(intent.parentDestination, { preserveStack: true });
      }
      // One navigation carrying its own context: the pushed history entry owns
      // the intent (and the learner/tutor derived from it), so backing out of a
      // deep link restores the previous entry's full context. A ?name carried
      // by assessment/profile-review invitation links seeds the display title.
      navigate(intent.screen, {
        intent,
        detail: intent.learnerContext
          ? { kind: "learner", id: intent.learnerContext, title: intent.query.name ?? "" }
          : undefined,
        stageTutor: intent.params.tutorId ?? undefined,
      });
      return true;
    },
    [navigate],
  );
  const authRoleRef = React.useRef(authRole);
  authRoleRef.current = authRole;
  const handleLink = React.useCallback(
    (url: string | null, sourceHint?: RouteIntentSource) => {
      const assessmentToken = requestToken(url);
      if (assessmentToken) {
        if (interceptNav({ kind: "deep_link", targetScreen: "discovery-preparation" })) {
          receivedIntent.current = true;
          latestInvite.current++;
          setInvitation(null);
          setGuestAuth(null);
          setPendingInviteToken(null);
          setPendingDeepLink(null);
          setPreparationLink(assessmentToken);
        }
        return;
      }
      const invitation=incomingInvitation(url);
      if(invitation) {
        if (!interceptNav({ kind: "deep_link", targetScreen: "adult-workspace" })) return;
        receivedIntent.current = true;
        latestInvite.current++;setGuestAuth(null);setPreparationLink(null);
        setInvitation(invitation.kind==="token"?invitation:null);
        if(invitation.kind==="token") {setPendingDeepLink(null);setPendingInviteToken(invitation.value,new Date().toISOString(),invitation.revision);return;}
        // A recipient-scoped row ID or email-only nudge is never a bearer token.
        setPendingInviteToken(null);
        if(authRoleRef.current)setPendingDeepLink(null);
        const query=nativeWorkspaceQuery({screen:"INV3",...(invitation.kind==="record"?{recordId:invitation.value}:{}),revision:invitation.revision});
        const arrival=sourceHint??(url?.startsWith("aivo:")?"custom_scheme":"universal_link");
        const path={segments:["adult-workspace"],query,fragment:null};
        if(!routePath(path,authRoleRef.current,arrival)&&!authRoleRef.current) {
          setPendingDeepLink({...path,source:arrival,receivedAt:new Date().toISOString(),heldWhileRole:null});
        }
        return;
      }
      const link = parseDeepLink(url);
      // Malformed request URLs must not enter the generic link history.
      if (link?.kind === "path" && link.segments[0] === "assessment-request") return;
      if (!link) return;
      if(link.kind==="path" && link.segments.length===1 && link.segments[0]==="adult-workspace"){
        // Discard unrecognized query fields and fragment before writing an entry to the native stack.
        link.query=nativeWorkspaceQuery(nativeWorkspaceRoute(link.query));link.fragment=null;
      }
      if (link.kind === "foreign") {
        // Not our host: never enters the in-app router. The Focus guard is
        // consulted first · while a protected session runs, external links
        // never leave the app (Phase 13). Otherwise hand to the OS browser.
        if (!interceptNav({ kind: "external_link", targetScreen: null, url: link.url })) return;
        void Linking.openURL(link.url).catch(() => {});
        return;
      }
      if (link.kind === "accept-invite") {
        // The exact registered invitation routes were handled above. A token
        // found in some other path or scheme is not an invitation entry.
        return;
      }
      if (link.segments[0] === "reset-password" && link.query.token) {
        if (interceptNav({ kind: "deep_link", targetScreen: "reset-password" })) {
          receivedIntent.current = true;
          setPendingResetToken(link.query.token);
        }
        return;
      }
      if (link.segments[0] === "signin") {
        // aivo://signin (ADR 0022): the Login surface IS the sign-in screen,
        // so the link never routes · only its context travels: ?plan is
        // preserved into the exchange body, ?method=legacy opens the dual-mode
        // fallback door. Signed-in users: a no-op, never a nav.
        pushSignInLinkHint({
          ...(link.query.plan ? { plan: link.query.plan } : {}),
          ...(link.query.method === "legacy" ? { method: "legacy" as const } : {}),
        });
        return;
      }
      receivedIntent.current = true;
      const source: RouteIntentSource =
        sourceHint ?? (url && /^aivo:/i.test(url) ? "custom_scheme" : /^https?:/i.test(url ?? "") ? "universal_link" : "internal_link");
      if (routePath(link, authRoleRef.current, source)) {
        // Rung P1 · the newest external intent wins over restores (§01.3).
        emitNavEvent("nav_source", { rung: "P1" });
      } else {
        // Signed out (or not yet booted): hold the ENTIRE link context · not
        // segments only · for after sign-in, so query/fragment/source survive
        // the authentication round-trip (ADR 0021).
        if (!authRoleRef.current) {
          setPendingDeepLink({
            segments: link.segments,
            query: link.query,
            fragment: link.fragment,
            source,
            receivedAt: new Date().toISOString(),
            heldWhileRole: null,
          });
        }
      }
    },
    [routePath, setPendingInviteToken, setPendingResetToken, setPendingDeepLink, interceptNav, setPreparationLink],
  );

  const routeIncoming=React.useRef(handleLink);
  routeIncoming.current=handleLink;
  React.useEffect(() => {
    let mounted = true;
    const deliver = (url: string, source?: RouteIntentSource) => {
      inbound.current = { url, source };
      setArrival(n => n + 1);
    };
    const sub = Linking.addEventListener("url", event => deliver(event.url));
    let completeInitial!: (link: string | null) => void;
    const notification = new Promise<string | null>(resolve => { completeInitial = resolve; });
    const detach = attachNotificationTapHandler(url => deliver(url, "push"), completeInitial, !initialDone.current);
    if (!initialDone.current) {
      setInitialRead("pending");
      // Current universal/app link wins over a retained notification response.
      // Both lose to a URL or notification that arrived after subscribing.
      void Promise.all([Linking.getInitialURL(), notification]).then(([url, push]) => {
        if (!mounted) return;
        if (!inbound.current) {
          if (url) deliver(url);
          else if (push) deliver(push, "push");
        }
        initialDone.current = true;
        setInitialRead("ready");
      }).catch(() => { if (mounted) setInitialRead("failed"); });
    }
    return () => { mounted = false; sub.remove(); detach(); };
  }, [attempt]);

  // Install listeners immediately. Dispatch the newest URL only after local
  // recovery has installed its guard and older stored holds have settled.
  React.useEffect(() => {
    if (!inbound.current || arrival === handledArrival || launchGuard !== "ready" ||
      inviteRead !== "ready" || preparationRead !== "ready") return;
    const { url, source } = inbound.current;
    routeIncoming.current(url, source);
    setHandledArrival(arrival);
  }, [arrival, handledArrival, launchGuard, inviteRead, preparationRead]);

  React.useEffect(()=>{if(!pendingInviteToken)setInvitation(null);},[pendingInviteToken]);

  // Rehydrate a persisted INVITE hold as soon as the shell mounts (rule R6):
  // a relaunch mid-invite (process evicted between link tap and sign-in) must
  // reopen the gate. It stays durable until acceptance, dismissal or expiry,
  // including if a retry supersedes a slow Keychain read.
  const pendingInviteTokenRef = React.useRef(pendingInviteToken);
  pendingInviteTokenRef.current = pendingInviteToken;
  React.useEffect(() => {
    if (inviteDone.current) return;
    let alive = true;
    setInviteRead("pending");
    const arrival=latestInvite.current;
    void takePendingInviteHold(false).then((held) => {
      if(alive && held && arrival===latestInvite.current && !pendingInviteTokenRef.current){
        const href="https://app.aivolearning.com/accept-invite?"+new URLSearchParams({token:held.token,...(held.revision?{revision:held.revision}:{})});
        setInvitation(incomingInvitation(href));
        setPendingInviteToken(held.token,held.receivedAt,held.revision);
      }
      if (alive) { inviteDone.current = true; setInviteRead("ready"); }
    }).catch(() => { if (alive) setInviteRead("failed"); });
    return () => { alive = false; };
  }, [setPendingInviteToken, attempt]);

  // Apply a link that arrived pre-auth (or is being retried across a role
  // switch) once the session role DIFFERS from the one it was held under -
  // that guard is what keeps a wrong-role retry from re-resolving under the
  // old role before the switch lands.
  //
  // Precedence (handoff §01.1/§01.3): a held INVITE token wins over a held
  // route intent · single-use and security-bearing · so the route intent is
  // dropped, never queued behind it. The in-memory hold is rung P2; when the
  // process died mid-hold, the persisted single-use copy (pendingLink.ts) is
  // read back exactly once per authenticated session.
  const replayedPersistedFor = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!authRole) {
      replayedPersistedFor.current = null;
      setReplayedRole(null);
      return;
    }
    if (launchGuard !== "ready" || initialRead !== "ready" || inviteRead !== "ready" ||
      preparationRead !== "ready" || handledArrival !== arrival) return;
    if (pendingDeepLink && pendingDeepLink.heldWhileRole !== authRole) {
      const held = pendingDeepLink;
      setPendingDeepLink(null);
      if (pendingInviteTokenRef.current) {
        emitNavEvent("route_intent_dropped", { reason: "invite_precedence" });
        return;
      }
      // Deferred one microtask: this child effect runs BEFORE AppContext's
      // nav-restore effect captures its generation baseline, so a synchronous
      // navigate here would predate the baseline and the P3 restore would
      // stomp the link with role home (run 193: cold /quiz/<id> → learner
      // home). Yielding lets the restore effect arm its stale-guard first;
      // the replay then bumps the generation and the restore drops itself.
      queueMicrotask(() => {
        emitNavEvent("nav_source", { rung: "P2" });
        routePath(held, authRole, held.source, held.receivedAt);
      });
      return;
    }
    if (pendingDeepLink) { setReplayedRole(authRole); return; }
    if (replayedPersistedFor.current === authRole) return;
    replayedPersistedFor.current = authRole;
    let alive = true;
    setReplayFailed(false);
    void replayPendingLink((held) => {
      if (!alive) return false;
      if (pendingInviteTokenRef.current) {
        emitNavEvent("route_intent_dropped", { reason: "invite_precedence" });
        return true;
      }
      if (held.heldWhileRole === authRole) return true;
      if (receivedIntent.current) return true;
      emitNavEvent("nav_source", { rung: "P2" });
      routePath(held, authRole, held.source, held.receivedAt);
      return true;
    }).then(() => { if (alive) setReplayedRole(authRole); })
      .catch(() => { if (alive) setReplayFailed(true); });
    return () => {
      alive = false;
      if (replayedPersistedFor.current === authRole) replayedPersistedFor.current = null;
    };
  }, [authRole, pendingDeepLink, setPendingDeepLink, routePath, initialRead, inviteRead, preparationRead, handledArrival, arrival, launchGuard, attempt]);

  // Register for push once signed in (best-effort, degrades if the native module
  // or permission is unavailable). Notification taps deep-link via the handler above.
  React.useEffect(() => {
    // RT-20: a learner session never registers this device for push.
    if (opened && authRole && authRole !== "learner") void registerForPush();
  }, [opened, authRole]);

  // First-party funnel (privacy pack: docs/privacy/product-analytics.md):
  // bounded, anonymous-session, closed-vocabulary telemetry. app_opened once
  // per cold start; day-1/7/30 return marks from the local activation stamp.
  // Every call is fire-and-forget · analytics never block the product.
  React.useEffect(() => {
    if (!opened) return;
    void (async () => {
      const info = collectBuildInfo();
      // The stored preference is the same source LocaleProvider hydrates from;
      // absent/unreadable → the contract default, never a guess.
      const locale = await getStoredLocale().catch(() => null);
      initProductAnalytics({
        platform: Platform.OS === "ios" ? "ios" : "android",
        appVersion: info.appVersion,
        buildNumber: info.nativeBuildNumber,
        locale: locale ?? "en",
      });
      trackFunnelEvent("app_opened");
      void emitReturnMarks();
      void flushProductAnalytics();
    })();
  }, [opened]);

  // Learner-safe analytics boundary (redesign D0): the SEPARATE learner
  // plane (closed vocabulary, no identity in payloads, SecureStore-backed
  // offline queue) is configured once when a learner session starts and torn
  // down on sign-out/exit or a role switch. It is deliberately NOT the adult
  // product-analytics funnel above: learner PIN sessions still emit nothing
  // there. Identity is attached server-side from the Bearer session.
  React.useEffect(() => {
    if (authRole !== "learner") return undefined;
    configureLearnerAnalytics({
      surface: "mobile",
      store: secureKeyValueStore,
      apiBase: apiUrl(""),
      headers: authHeaders,
    });
    return () => {
      _resetLearnerAnalytics();
      // End of the learner session (sign-out or role switch): drop the
      // "just for today" session-only preference chips (D4). The next person
      // on this device starts from their own stored profile, nothing else.
      void clearSessionPrefsNative();
    };
  }, [authRole]);

  // adult_auth_completed: the null→adult transition IS the funnel milestone,
  // whatever provider produced it (Clerk or legacy). Learner PIN sessions are
  // never analytics subjects.
  const prevAuthRole = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!prevAuthRole.current && authRole && authRole !== "learner") {
      trackFunnelEvent("adult_auth_completed");
    }
    prevAuthRole.current = authRole;
  }, [authRole]);

  const readsReady = initialRead === "ready" && inviteRead === "ready" && preparationRead === "ready" &&
    handledArrival === arrival && (!!authRole || familyRead === "ready");
  const settledFailure = launchSession === "storage" || launchSession === "unavailable";
  const failed = initialRead === "failed" || inviteRead === "failed" || preparationRead === "failed" ||
    (!authRole && familyRead === "failed") || replayFailed || launchGuard === "failed";
  const ready = launchGuard === "ready" && localeReady && launchSession === "ready" && readsReady &&
    launchNavigationReady && (!authRole || replayedRole === authRole);
  React.useLayoutEffect(() => {
    if (opened) return;
    const offline = networkOffline && (launchSession === "renewing" || launchSession === "unavailable");
    setProblem(failed ? "failed" : offline ? "offline" : settledFailure ? "failed" : "pending");
    if (settledFailure && readsReady && launchGuard === "ready" && !snapshot.guardActive) {
      setSignIn(() => { setForceAdult(true); restartSignIn(); });
    } else setSignIn(null);
    return () => setSignIn(null);
  }, [opened, failed, settledFailure, networkOffline, launchSession, readsReady, launchGuard, snapshot.guardActive, restartSignIn, setProblem, setSignIn]);
  const tFocus = useTranslations("learner.focus");
  const [releasing, setReleasing] = React.useState(false);
  const cover = (node: React.ReactNode) => <View collapsable={false} style={{ flex: 1 }} onLayout={destinationLayout}>{node}</View>;
  if (!opened && !ready) return null;
  const guarded = !evaluateFocusNavAttempt({ kind: "relaunch_route", targetScreen: authRole ? screen : null }, {
    recoveryPending: false, sessionState: snapshot.state, sessionType: snapshot.session?.sessionType ?? null,
  }).allow;
  if (guarded) return cover(<SafeAreaView style={{ flex: 1, justifyContent: "center", padding: 24 }}>
    <Text accessibilityRole="header">{tFocus("guard.title")}</Text><Text>{tFocus("guard.body")}</Text>
    <Pressable accessibilityRole="button" disabled={releasing} style={{ minHeight: 48, justifyContent: "center" }}
      onPress={() => { setReleasing(true); void emergencyRelease().catch(() => {}).finally(() => setReleasing(false)); }}>
      <Text>{tFocus("emergency")}</Text>
    </Pressable>
  </SafeAreaView>);
  if (preparationLink && !snapshot.guardActive) return cover(<RequestEntrySafe token={preparationLink} close={closePreparationLink}/>);
  if (!authRole) {
    return cover(
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1 }}>
          {pendingDeepLink?.segments[0]==="adult-workspace" && !pendingInviteToken && !guestAuth
            ? <GuestAdultWorkspace initial={nativeWorkspaceRoute(pendingDeepLink.query)} onAuthenticate={authenticateGuest}/>
            : <Login initialView={guestAuth??"signin"} initialFamily={forceAdult || guestAuth ? null : hasSignedIn.current ? undefined : family ?? undefined} forceAdultEntry={forceAdult || !!guestAuth}/>}
        </SafeAreaView>
        {/* Sign-out lifecycle (doc 04): the scrim covers the transition while
            the local teardown runs, so nothing is tappable mid-sign-out. */}
        {signingOut ? (
          <View
            testID="auth-signout-progress"
            accessibilityRole="progressbar"
            accessibilityLiveRegion="polite"
            style={{ position: "absolute", inset: 0, backgroundColor: "rgba(15,23,42,0.45)", alignItems: "center", justifyContent: "center" }}
          >
            <View style={{ backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 22, paddingVertical: 16 }}>
              <Text style={{ fontWeight: "800", fontSize: 14.5, color: C.slateInk }}>{tLogin("signingOut")}</Text>
            </View>
          </View>
        ) : null}
      </View>
    );
  }
  return cover(
    // auth-signed-in-root: the mirror of Login.tsx's auth-signed-out-root and
    // the ONE anchor that means "this device is authenticated", whatever the
    // exchange routed to. auth-signed-in-shell names the shell CHROME, which a
    // brand-new parent never sees: identity-svc answers
    // onboarding.state="parent_onboarding" and completeClerkSignIn navigates
    // straight to the add-learner wizard. Mobile E2E run #91 caught exactly
    // that · the Clerk exchange had SUCCEEDED and the hierarchy showed "Step 1
    // of 8: Add learner", while the flow was still waiting on chrome that was
    // never going to render. A success assertion must not encode which
    // destination a fixture's onboarding state happens to select.
    <PreparationLinkDispatch.Provider value={path=>handleLink(path,"internal_link")}><SafeAreaView edges={["top", "left", "right"]} testID="auth-signed-in-root" style={{ flex: 1, backgroundColor: authRole === "learner" ? C.bg : C.slateSurface }}>
      {/* Account-locale reconciliation runs the moment ANY authenticated shell mounts -
          not on the first Settings visit. Sign-in immediately applies a stored account
          preference (server wins) or promotes a pre-sign-in anonymous choice once as
          device_hint; Settings' own instance then reads a store that is already settled. */}
      <AccountLocaleSync />
      {authRole === "learner"
        ? (
          <NavBadgeProvider>
          <LearnerProfileProvider>
            <SwitchScanProvider>
              {/* Lesson Lock (AIVO Pad): engages the native app lock while a
                  lesson session is active on an enrolled device; renders the
                  global lock pill + teacher-override prompt. No-op elsewhere. */}
              <LessonLockProvider>
                <LearnerApp tablet={tablet} />
              </LessonLockProvider>
            </SwitchScanProvider>
          </LearnerProfileProvider>
          </NavBadgeProvider>
        )
        : authRole === "community_facilitator" ? <FacilitatorHome />
        : accountEntryEnabled() && !["parent", "caregiver", "teacher", "therapist"].includes(authRole) ? <WorkspaceHandoff /> : <NavBadgeProvider><AdultApp tablet={tablet} invitation={invitation} /></NavBadgeProvider>}
    </SafeAreaView></PreparationLinkDispatch.Provider>
  );
}

/**
 * Headless account-locale reconciler for the signed-in tree. Renders nothing; mounting it is
 * the action. One instance per authenticated session: `useAccountLocale` hydrates once per
 * user id (server value wins whenever `stored:true`), promotes an existing anonymous
 * SecureStore choice exactly once as `device_hint` when the account has no stored row, and
 * never touches the notification or content scopes. The Settings screen's own instance
 * hydrates independently later and finds the store already settled.
 */
function AccountLocaleSync() {
  const { currentUser } = useApp();
  const { locale, setLocale } = useLocale();
  useAccountLocale({
    userId: currentUser?.userId ?? "",
    setLocale,
    activeLocale: locale,
    cacheLocale: setStoredLocale,
  });
  return null;
}

// Best-effort locale persistence via expo-secure-store (locale is not sensitive; SecureStore is
// simply the storage primitive already bundled). The provider swallows failures (e.g. web preview).
const getStoredLocale = () => SecureStore.getItemAsync(LOCALE_STORAGE_KEY);
const setStoredLocale = (locale: SupportedLocale) =>
  SecureStore.setItemAsync(LOCALE_STORAGE_KEY, locale);

/**
 * Mounts ClerkProvider ONLY when this build actually runs the Clerk adult path
 * (mode ≠ legacy AND a publishable pk_ key is configured). A legacy build gets
 * the children verbatim · no Clerk code executes, no network is touched, and
 * the learner PIN world is untouched in EVERY mode.
 */
function MaybeClerkProvider({ children }: { children: React.ReactNode }) {
  const publishableKey = clerkPublishableKey();
  if (!clerkEnabled() || !publishableKey) return <>{children}</>;
  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={clerkTokenCache} __experimental_passkeys={nativePasskeys()}>
      {children}
    </ClerkProvider>
  );
}

export default function App() {
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    // Register the primary Inter faces immediately (ahead of LaunchCoordinator
    // releasing the native splash) so first paint uses Inter instead of the OS
    // fallback face (CX2-1 / AU-11 / MT-11).
    void loadFonts({
      Inter_400Regular: require("./assets/fonts/Inter_400Regular.ttf"),
      Inter_700Bold: require("./assets/fonts/Inter_700Bold.ttf"),
    }).catch(() => {});
    return () => { mounted.current = false; };
  }, []);
  const onOpened = React.useCallback(() => {
    void syncWorkspaceTheme({
      activeTheme: ACTIVE_WORKSPACE_THEME, apiUrl, fetcher: (url) => fetch(url),
      storeTheme: (theme) => SecureStore.setItemAsync("aivo.workspaceTheme", theme),
      isMounted: () => mounted.current,
    }).catch(() => {});
    // The rebuilt native apps embed the five warm faces. Register JS aliases
    // and task-specific faces after first layout for classic themes/older builds.
    void loadFonts({
    AivoBody: require("./assets/family-editorial/AivoBody.ttf"),
    AivoHeading: require("./assets/family-editorial/AivoHeading.ttf"),
    AivoLabel: require("./assets/family-editorial/AivoLabel.ttf"),
    AivoButton: require("./assets/family-editorial/AivoButton.ttf"),
    AivoEyebrow: require("./assets/family-editorial/AivoEyebrow.ttf"),
    AtkinsonHyperlegible_400Regular: require("./assets/fonts/AtkinsonHyperlegible_400Regular.ttf"),
    AtkinsonHyperlegible_700Bold: require("./assets/fonts/AtkinsonHyperlegible_700Bold.ttf"),
    Fredoka_600SemiBold, Fredoka_700Bold,
    Quicksand_500Medium, Quicksand_600SemiBold, Quicksand_700Bold,
    Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold,
    DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold,
    Nunito_400Regular, Nunito_500Medium, Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold,
    }).catch(() => {});
  }, []);
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <KeyboardProvider>
        <LocaleProvider getStoredLocale={getStoredLocale} setStoredLocale={setStoredLocale}>
          <LaunchCoordinator onOpened={onOpened}>
          <MaybeClerkProvider>
            <AppProvider>
              {/* Registers the Clerk token source + sign-out into the auth layer.
                  A child of AppProvider on purpose: React flushes child effects
                  first, so the bridge is wired BEFORE restoreSession runs. */}
              {clerkEnabled() ? <ClerkSessionBridge /> : null}
              <ErrorBoundary>
                {/* AIVO Focus ROOT DEVICE AGENT (Phase 7): mounted ABOVE the role
                    shells and BEFORE login so it survives sign-in, learner PIN,
                    role switches, logout, token refresh/expiry, backgrounding,
                    deep links, push taps and relaunches. Owns device identity,
                    entitlement+policy sync, the ONE Focus session machine, and
                    the Lesson Focus Guard. Renders no UI of its own. */}
                <FocusDeviceAgentProvider>
                  <Shell />
                </FocusDeviceAgentProvider>
              </ErrorBoundary>
            </AppProvider>
          </MaybeClerkProvider>
          </LaunchCoordinator>
        </LocaleProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  adultBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingVertical: 12, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.slateBorder },
  signout: { borderWidth: 1, borderColor: C.slateBorder, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  signoutText: { fontWeight: "800", fontSize: 12.5, color: C.slateMuted },
  roleChip: { flexDirection: "row", alignItems: "center", gap: 5, borderWidth: 1, borderColor: C.primary, backgroundColor: C.primaryWash2, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  roleChipText: { fontWeight: "800", fontSize: 12.5, color: C.primary },
  roleChipCaret: { fontWeight: "800", fontSize: 12, color: C.primary, marginTop: -2 },
  roleBackdrop: { flex: 1, backgroundColor: "rgba(20,16,40,0.35)", justifyContent: "flex-start", alignItems: "flex-end", paddingTop: 64, paddingHorizontal: 14 },
  roleSheet: { backgroundColor: "#fff", borderRadius: 16, paddingVertical: 8, minWidth: 200, shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 8 },
  roleSheetTitle: { fontWeight: "800", fontSize: 11.5, color: C.slateMuted, textTransform: "uppercase", letterSpacing: 0.5, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  roleOption: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 12 },
  roleOptionActive: { backgroundColor: C.primaryWash2 },
  roleOptionText: { fontWeight: "700", fontSize: 14.5, color: C.ink },
  roleOptionTextActive: { color: C.primary, fontWeight: "800" },
  roleOptionCheck: { fontWeight: "800", fontSize: 14, color: C.primary },
});
