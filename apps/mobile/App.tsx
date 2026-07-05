import * as React from "react";
import { View, Text, Pressable, ScrollView, Modal, Linking, useWindowDimensions, StyleSheet } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { Fredoka_600SemiBold, Fredoka_700Bold } from "@expo-google-fonts/fredoka";
import { Quicksand_500Medium, Quicksand_600SemiBold, Quicksand_700Bold } from "@expo-google-fonts/quicksand";

import * as SecureStore from "expo-secure-store";
import { C } from "@mobile/theme";
import { AppProvider, useApp } from "@mobile/AppContext";
import { LocaleProvider } from "@mobile/i18n";
import { LOCALE_STORAGE_KEY, type SupportedLocale } from "@aivo/i18n-contract";
import { LearnerProfileProvider, useLearnerProfile } from "@mobile/learnerProfile";
import { SwitchScanProvider } from "@mobile/components/SwitchScan";
import { navFor } from "@mobile/nav";
import { RoleBadge } from "@mobile/components/chrome";
import { BottomTabs, NavSheet, NavRail } from "@mobile/components/navchrome";
import { LearnerHeader } from "@mobile/components/LearnerHeader";
import { Splash } from "@mobile/screens/Splash";
import { Login } from "@mobile/screens/Login";
import { LearnerHome } from "@mobile/screens/LearnerHome";
import { Tutors } from "@mobile/screens/Tutors";
import { Rewards } from "@mobile/screens/Rewards";
import { Badges } from "@mobile/screens/Badges";
import { Gradebook } from "@mobile/screens/Gradebook";
import { Calm } from "@mobile/screens/Calm";
import { Homework } from "@mobile/screens/Homework";
import { Quizzes } from "@mobile/screens/Quizzes";
import { Play } from "@mobile/screens/Play";
import { TutorStage } from "@mobile/screens/TutorStage";
import { Complete } from "@mobile/screens/Complete";
import { StandardPage } from "@mobile/screens/StandardPage";
import { LearnerDetail } from "@mobile/screens/LearnerDetail";
import { CareTeam } from "@mobile/screens/CareTeam";
import { CaregiverHome } from "@mobile/screens/CaregiverHome";
import { ParentHome } from "@mobile/screens/ParentHome";
import { ParentCalendar } from "@mobile/screens/ParentCalendar";
import { ParentReports } from "@mobile/screens/ParentReports";
import { Messages } from "@mobile/screens/Messages";
import { TeacherHome } from "@mobile/screens/TeacherHome";
import { TeacherCalendar } from "@mobile/screens/TeacherCalendar";
import { TeacherGradebook } from "@mobile/screens/TeacherGradebook";
import { TeacherQuizzes } from "@mobile/screens/TeacherQuizzes";
import { TherapistHome } from "@mobile/screens/TherapistHome";
import { RoleReports } from "@mobile/screens/RoleReports";
import { TherapistSessions } from "@mobile/screens/TherapistSessions";
import { TherapistGoals } from "@mobile/screens/TherapistGoals";
import { TherapistNotes } from "@mobile/screens/TherapistNotes";
import { CaregiverAccess, TherapistAccess } from "@mobile/screens/AccessScope";
import { CaregiverAssignments, CaregiverGoals } from "@mobile/screens/CaregiverExtras";
import { TeacherAssignments } from "@mobile/screens/TeacherAssignments";
import { TeacherSyllabus } from "@mobile/screens/TeacherSyllabus";
import { GuardianProgress } from "@mobile/screens/GuardianProgress";
import { LearnerWork } from "@mobile/screens/LearnerWork";
import { Billing } from "@mobile/screens/Billing";
import { ChangePassword } from "@mobile/screens/ChangePassword";
import { Settings } from "@mobile/screens/Settings";
import { SpecialNeeds } from "@mobile/screens/SpecialNeeds";
import { LearnerSurfaces } from "@mobile/screens/LearnerSurfaces";
import { ParentSessions } from "@mobile/screens/ParentSessions";
import { ParentNotifications } from "@mobile/screens/ParentNotifications";
import { Resources } from "@mobile/screens/Resources";
import { Privacy } from "@mobile/screens/Privacy";
import { TeacherIep } from "@mobile/screens/TeacherIep";
import { Onboarding } from "@mobile/screens/Onboarding";
import { ProvisionLearner } from "@mobile/screens/ProvisionLearner";
import { AcceptInvite } from "@mobile/screens/AcceptInvite";
import { parseDeepLink } from "@mobile/linking";
import { registerForPush } from "@mobile/push";
import { Assessment } from "@mobile/screens/Assessment";
import { BrainCloneWatch } from "@mobile/screens/BrainCloneWatch";

/** Tablet content caps per the spec: grids/dashboards stay wide (1040), reading/detail/list
 *  screens cap at 760 so content doesn't stretch across empty gutters. */
const WIDE_SCREENS = new Set([
  "home", "tutors", "stages", "rewards", "badges", "play", "learners", "students",
  "learner-detail", "care-team", "gradebook", "calm", "surfaces", "special-needs", // detail screens with 2-column tablet layouts
]);
const contentWidth = (screen: string) => (WIDE_SCREENS.has(screen) ? 1040 : 760);

/** Learner app — header + card-driven nav on phone; left nav rail + capped 2-col on tablet.
 *  Background and chrome re-theme by age tier (Soft Meadow / Study Treehouse / Focus Studio). */
function LearnerApp({ tablet }: { tablet: boolean }) {
  const { screen } = useApp();
  const { theme } = useLearnerProfile();
  let body: React.ReactNode;
  switch (screen) {
    case "tutors": case "stages": body = <Tutors tablet={tablet} />; break;
    case "rewards": body = <Rewards tablet={tablet} />; break;
    case "calm": body = <Calm tablet={tablet} />; break;
    case "play": body = <Play tablet={tablet} />; break;
    case "badges": body = <Badges tablet={tablet} />; break;
    case "gradebook": body = <Gradebook tablet={tablet} />; break;
    case "homework": body = <Homework tablet={tablet} />; break;
    case "quizzes": body = <Quizzes tablet={tablet} />; break;
    case "settings": body = <Settings tablet={tablet} />; break;
    case "special-needs": body = <SpecialNeeds tablet={tablet} />; break;
    case "surfaces": body = <LearnerSurfaces tablet={tablet} />; break;
    case "stage": case "tutor": body = <TutorStage tablet={tablet} />; break;
    case "complete": case "tasks": body = <Complete tablet={tablet} />; break;
    default: body = <LearnerHome tablet={tablet} />;
  }
  if (tablet) {
    return (
      <View style={{ flex: 1, flexDirection: "row", backgroundColor: theme.bg }}>
        <NavRail role="learner" tier={theme} />
        <View style={{ flex: 1 }}>
          <LearnerHeader tablet />
          <ScrollView contentContainerStyle={{ padding: 28, paddingBottom: 48, maxWidth: contentWidth(screen), width: "100%", alignSelf: "center" }} showsVerticalScrollIndicator={false}>
            {body}
          </ScrollView>
        </View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <LearnerHeader />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 40, width: "100%" }} showsVerticalScrollIndicator={false}>
        {body}
      </ScrollView>
    </View>
  );
}

const ROLE_LABEL: Record<string, string> = {
  parent: "Parent", caregiver: "Caregiver", teacher: "Teacher", therapist: "Therapist", learner: "Learner",
};

/** Multi-role switcher (ADR 0020). When the signed-in user can act as more than
 *  one role, the active-role chip opens a picker; choosing a role sends the
 *  x-aivo-active-role header and re-renders the shell for that role — no re-auth.
 *  Single-role users just see a static RoleBadge. */
function RoleSwitcher() {
  const { role, availableRoles, switchRole } = useApp();
  const [open, setOpen] = React.useState(false);
  if (availableRoles.length <= 1) return <RoleBadge role={role} />;
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Switch role" style={s.roleChip}>
        <Text style={s.roleChipText}>{ROLE_LABEL[role] ?? role}</Text>
        <Text style={s.roleChipCaret}>⌄</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={s.roleBackdrop} onPress={() => setOpen(false)}>
          <View style={s.roleSheet}>
            <Text style={s.roleSheetTitle}>Switch role</Text>
            {availableRoles.map((r) => (
              <Pressable
                key={r}
                onPress={() => { setOpen(false); void switchRole(r); }}
                accessibilityRole="button"
                style={[s.roleOption, r === role && s.roleOptionActive]}
              >
                <Text style={[s.roleOptionText, r === role && s.roleOptionTextActive]}>{ROLE_LABEL[r] ?? r}</Text>
                {r === role ? <Text style={s.roleOptionCheck}>✓</Text> : null}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

/** Adult roles — professional dashboard baseline (header + content), gated to the signed-in role. */
function AdultApp({ tablet }: { tablet: boolean }) {
  const { role, screen, logout, setScreen, detail, setDetail, pendingInviteToken, setPendingInviteToken } = useApp();
  const [menu, setMenu] = React.useState(false);
  const nav = navFor(role);

  // A deep-linked invitation (already signed in) → the acceptance surface. The
  // collaboration accept matches the caller's verified email; the token is
  // re-validated server-side.
  if (pendingInviteToken) {
    return (
      <AcceptInvite
        onAccept={(_r, learner) => {
          setPendingInviteToken(null);
          setDetail({ kind: "learner", id: learner.id, title: learner.name });
          setScreen("assessment");
        }}
        onCancel={() => setPendingInviteToken(null)}
      />
    );
  }

  // Focused full-screen flows (own chrome, no dashboard header/tabs/scroll wrapper).
  if (screen === "assessment") return <Assessment />;
  if (role === "parent" && screen === "onboarding") {
    return (
      <Onboarding
        onDone={() => setScreen("home")}
        onCancel={() => setScreen("home")}
        initialLearnerId={detail?.kind === "learner" ? detail.id : undefined}
        initialName={detail?.kind === "learner" ? detail.title : undefined}
      />
    );
  }
  const body =
    screen === "learner-detail" ? <LearnerDetail tablet={tablet} /> :
    screen === "brain-clone-watch" ? <BrainCloneWatch tablet={tablet} /> :
    screen === "care-team" ? <CareTeam tablet={tablet} /> :
    screen === "billing" ? <Billing tablet={tablet} /> :
    screen === "change-password" ? <ChangePassword tablet={tablet} /> :
    screen === "settings" ? <Settings tablet={tablet} /> :
    screen === "messages" ? <Messages /> :
    screen === "resources" ? <Resources tablet={tablet} /> :
    role === "parent" && screen === "sessions" ? <ParentSessions /> :
    (role === "parent" || role === "caregiver") && screen === "notifications" ? <ParentNotifications /> :
    role === "parent" && screen === "privacy" ? <Privacy tablet={tablet} /> :
    (role === "parent" || role === "caregiver") && screen === "progress" ? <GuardianProgress /> :
    screen === "learner-work" ? <LearnerWork /> :
    (role === "parent" || role === "caregiver") && screen === "calendar" ? <ParentCalendar /> :
    role === "caregiver" && screen === "access" ? <CaregiverAccess /> :
    role === "caregiver" && screen === "assignments" ? <CaregiverAssignments /> :
    role === "caregiver" && screen === "goals" ? <CaregiverGoals /> :
    role === "caregiver" && screen === "home" ? <CaregiverHome tablet={tablet} /> :
    role === "parent" && (screen === "home" || screen === "learners") ? <ParentHome tablet={tablet} /> :
    role === "parent" && screen === "reports" ? <ParentReports /> :
    role === "teacher" && screen === "provision" ? <ProvisionLearner /> :
    role === "teacher" && screen === "assignments" ? <TeacherAssignments /> :
    role === "teacher" && (screen === "home" || screen === "students") ? <TeacherHome /> :
    role === "teacher" && screen === "gradebook" ? <TeacherGradebook /> :
    role === "teacher" && screen === "quizzes" ? <TeacherQuizzes /> :
    role === "teacher" && screen === "iep" ? <TeacherIep /> :
    role === "teacher" && screen === "syllabus" ? <TeacherSyllabus /> :
    role === "teacher" && screen === "calendar" ? <TeacherCalendar /> :
    role === "teacher" && screen === "reports" ? <RoleReports /> :
    role === "therapist" && (screen === "home" || screen === "students" || screen === "clients") ? <TherapistHome /> :
    role === "therapist" && screen === "sessions" ? <TherapistSessions /> :
    role === "therapist" && (screen === "iep" || screen === "goals") ? <TherapistGoals /> :
    role === "therapist" && screen === "notes" ? <TherapistNotes /> :
    role === "therapist" && screen === "access" ? <TherapistAccess /> :
    role === "therapist" && screen === "reports" ? <RoleReports /> :
    <StandardPage tablet={tablet} />;
  const header = (
    <View style={s.adultBar}>
      <Text style={s.brand}>AIVO Learning</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <RoleSwitcher />
        <Pressable onPress={logout} accessibilityRole="button" style={s.signout}><Text style={s.signoutText}>Sign out</Text></Pressable>
      </View>
    </View>
  );
  if (tablet) {
    return (
      <View style={{ flex: 1, flexDirection: "row", backgroundColor: C.slateSurface }}>
        <NavRail role={role} />
        <View style={{ flex: 1 }}>
          {header}
          <ScrollView contentContainerStyle={{ padding: 28, paddingBottom: 48, maxWidth: contentWidth(screen), width: "100%", alignSelf: "center" }} showsVerticalScrollIndicator={false}>
            {body}
          </ScrollView>
        </View>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: C.slateSurface }}>
      {header}
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 120, width: "100%" }} showsVerticalScrollIndicator={false}>
        {body}
      </ScrollView>
      <BottomTabs nav={nav} onMore={() => setMenu(true)} />
      <NavSheet role={role} open={menu} onClose={() => setMenu(false)} />
    </View>
  );
}

function Shell() {
  const { authRole, setPendingInviteToken, setPendingResetToken } = useApp();
  const { width } = useWindowDimensions();
  const tablet = width >= 820;
  const [booted, setBooted] = React.useState(false);

  // Deep links: an `accept-invite` link (email or push) surfaces the invitation
  // for acceptance; a `reset-password` link (from the forgot-password email)
  // carries its single-use token to the reset surface. Handles both the
  // cold-start URL and links received while the app is foregrounded. A
  // malformed link degrades to no-op.
  React.useEffect(() => {
    const handle = (url: string | null) => {
      const link = parseDeepLink(url);
      if (link?.kind === "accept-invite") setPendingInviteToken(link.token);
      else if (link?.kind === "path" && link.segments[0] === "reset-password" && link.query.token) {
        setPendingResetToken(link.query.token);
      }
    };
    Linking.getInitialURL().then(handle).catch(() => {});
    const sub = Linking.addEventListener("url", (e) => handle(e.url));
    return () => sub.remove();
  }, [setPendingInviteToken, setPendingResetToken]);

  // Register for push once signed in (best-effort, degrades if the native module
  // or permission is unavailable). Notification taps deep-link via the handler above.
  React.useEffect(() => {
    if (authRole) void registerForPush();
  }, [authRole]);

  if (!booted) {
    return (
      <View style={{ flex: 1 }}>
        <StatusBar style="light" />
        <Splash onDone={() => setBooted(true)} />
      </View>
    );
  }

  if (!authRole) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1 }}>
          <Login />
        </SafeAreaView>
      </View>
    );
  }
  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: authRole === "learner" ? C.bg : C.slateSurface }}>
      {authRole === "learner"
        ? <LearnerProfileProvider><SwitchScanProvider><LearnerApp tablet={tablet} /></SwitchScanProvider></LearnerProfileProvider>
        : <AdultApp tablet={tablet} />}
    </SafeAreaView>
  );
}

// Best-effort locale persistence via expo-secure-store (locale is not sensitive; SecureStore is
// simply the storage primitive already bundled). The provider swallows failures (e.g. web preview).
const getStoredLocale = () => SecureStore.getItemAsync(LOCALE_STORAGE_KEY);
const setStoredLocale = (locale: SupportedLocale) =>
  SecureStore.setItemAsync(LOCALE_STORAGE_KEY, locale);

export default function App() {
  const [loaded] = useFonts({ Fredoka_600SemiBold, Fredoka_700Bold, Quicksand_500Medium, Quicksand_600SemiBold, Quicksand_700Bold });
  if (!loaded) return null;
  return (
    <SafeAreaProvider>
      <LocaleProvider getStoredLocale={getStoredLocale} setStoredLocale={setStoredLocale}>
        <AppProvider>
          <StatusBar style="dark" />
          <Shell />
        </AppProvider>
      </LocaleProvider>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  adultBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 18, paddingVertical: 12, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: C.slateBorder },
  brand: { fontFamily: "Fredoka_700Bold", fontWeight: "700", fontSize: 18, color: C.primary },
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
