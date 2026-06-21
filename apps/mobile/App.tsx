import * as React from "react";
import { View, ScrollView, useWindowDimensions, StyleSheet } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { Fredoka_600SemiBold, Fredoka_700Bold } from "@expo-google-fonts/fredoka";
import { Nunito_700Bold } from "@expo-google-fonts/nunito";

import { C } from "@mobile/theme";
import { AppProvider, useApp } from "@mobile/AppContext";
import { navFor } from "@mobile/nav";
import { PhoneHeader, RoleBadge, RoleSwitcher } from "@mobile/components/chrome";
import { BottomTabs, NavSheet, NavRail } from "@mobile/components/navchrome";
import { InviteBanner, inviteShown } from "@mobile/invite/InviteBanner";
import { InviteSheet } from "@mobile/invite/InviteSheet";
import { LearnerHome } from "@mobile/screens/LearnerHome";
import { Stages } from "@mobile/screens/Stages";
import { Tutor } from "@mobile/screens/Tutor";
import { Complete } from "@mobile/screens/Complete";
import { Calm } from "@mobile/screens/Calm";
import { StandardPage } from "@mobile/screens/StandardPage";

function CurrentScreen({ tablet }: { tablet: boolean }) {
  const { role, screen } = useApp();
  if (role === "learner") {
    switch (screen) {
      case "home": return <LearnerHome tablet={tablet} />;
      case "stages": return <Stages tablet={tablet} />;
      case "tutor": return <Tutor tablet={tablet} />;
      case "complete": return <Complete tablet={tablet} />;
      case "calm": return <Calm tablet={tablet} />;
      case "rewards": return <StandardPage tablet={tablet} />;
      default: return <LearnerHome tablet={tablet} />;
    }
  }
  return <StandardPage tablet={tablet} />;
}

function Shell() {
  const { role, screen } = useApp();
  const { width } = useWindowDimensions();
  const tablet = width >= 820;
  const [menu, setMenu] = React.useState(false);
  const [invite, setInvite] = React.useState(false);
  const nav = navFor(role);

  const content = (
    <>
      {inviteShown(role, screen) ? <InviteBanner role={role} onOpen={() => setInvite(true)} /> : null}
      <CurrentScreen tablet={tablet} />
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: "#EFEAFB" }}>
      <SafeAreaView edges={["top"]} style={{ backgroundColor: "#EFEAFB" }}>
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <RoleSwitcher />
        </View>
      </SafeAreaView>

      {tablet ? (
        <View style={{ flex: 1, flexDirection: "row", backgroundColor: C.bg }}>
          <NavRail role={role} />
          <View style={{ flex: 1 }}>
            <View style={s.tabletBar}><RoleBadge role={role} /></View>
            <ScrollView contentContainerStyle={{ padding: 28, paddingBottom: 44 }}>{content}</ScrollView>
          </View>
        </View>
      ) : (
        <View style={{ flex: 1, backgroundColor: C.bg }}>
          <PhoneHeader role={role} onMenu={() => setMenu(true)} />
          <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 6, paddingBottom: 112 }}>{content}</ScrollView>
          <BottomTabs nav={nav} onMore={() => setMenu(true)} />
          <NavSheet role={role} open={menu} onClose={() => setMenu(false)} />
        </View>
      )}

      <InviteSheet role={role} open={invite} onClose={() => setInvite(false)} tablet={tablet} />
    </View>
  );
}

export default function App() {
  const [loaded] = useFonts({ Fredoka_600SemiBold, Fredoka_700Bold, Nunito_700Bold });
  if (!loaded) return null;
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar style="dark" />
        <Shell />
      </AppProvider>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  tabletBar: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", paddingHorizontal: 28, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "#F0EEF6", backgroundColor: "#fff" },
});
