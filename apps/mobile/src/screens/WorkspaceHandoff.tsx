import * as React from "react";
import { View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { apiUrl } from "@/lib/api/wire/base";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { MobileButton, MobileCard, MobileHeader } from "@mobile/components/mobile-foundation";
import { Text } from "@mobile/components/ApprovedType";

const KNOWN_ROLE_NAMES = new Set([
  "learner",
  "parent",
  "teacher",
  "caregiver",
  "therapist",
  "platform_admin",
  "district_admin",
  "school_admin",
  "sped_lead",
  "community_facilitator",
]);

export function WorkspaceHandoff() {
  const { role, logout, switchRole, availableRoles } = useApp();
  const t = useTranslations("mobile.pages.linkRecovery");
  const tf = useTranslations("mobileFoundation");
  const name = useTranslations("mobile.roleName");
  const common = useTranslations("common.actions");
  const [failed, setFailed] = React.useState(false);
  const administrative = ["platform_admin", "district_admin", "school_admin", "sped_lead"].includes(role);
  const roleLabel = KNOWN_ROLE_NAMES.has(role) ? name(role) : role.replace(/_/g, " ");
  const title = administrative ? t("unsupportedTitle") : tf("roleNotSetUpTitle");
  const subtitle = administrative ? t("unsupportedBody") : tf("roleNotSetUpBody", { role: roleLabel });
  return (
    <View testID="workspace-handoff-root">
      <MobileCard>
        <MobileHeader title={title} subtitle={subtitle} brand />
        {administrative && (
          <MobileButton
            label={t("openOnWeb")}
            onPress={() => void WebBrowser.openBrowserAsync(apiUrl("/admin")).catch(() => setFailed(true))}
          />
        )}
        {availableRoles
          .filter((r) => ["parent", "teacher", "therapist", "caregiver", "community_facilitator"].includes(r))
          .map((r) => (
            <MobileButton
              key={r}
              label={t("switchRole", { role: name(r) })}
              onPress={() => void switchRole(r)}
              variant="outline"
            />
          ))}
        <MobileButton
          testID="workspace-handoff-help"
          label={tf("contactHelp")}
          variant="outline"
          onPress={() => void WebBrowser.openBrowserAsync(apiUrl("/contact")).catch(() => setFailed(true))}
        />
        {failed && <Text accessibilityRole="alert">{common("tryAgain")}</Text>}
        <MobileButton label={common("signOut")} variant="outline" onPress={logout} />
      </MobileCard>
    </View>
  );
}
