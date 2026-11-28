import * as React from "react";
import * as WebBrowser from "expo-web-browser";
import { apiUrl } from "@/lib/api/wire/base";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { MobileButton, MobileCard, MobileHeader } from "@mobile/components/mobile-foundation";
import { Text } from "@mobile/components/ApprovedType";

export function WorkspaceHandoff() {
  const { role, logout, switchRole, availableRoles } = useApp();
  const t = useTranslations("mobile.pages.linkRecovery");
  const name = useTranslations("mobile.roleName");
  const common = useTranslations("common.actions");
  const [failed,setFailed] = React.useState(false);
  const administrative = ["district_admin", "school_admin", "sped_lead"].includes(role);
  return <MobileCard><MobileHeader title={t("unsupportedTitle")} subtitle={t("unsupportedBody")} brand />
    {administrative && <MobileButton label={t("openOnWeb")} onPress={() => void WebBrowser.openBrowserAsync(apiUrl("/admin")).catch(() => setFailed(true))} />}
    {availableRoles.filter(r => ["parent", "teacher", "therapist", "caregiver", "community_facilitator"].includes(r)).map(r =>
      <MobileButton key={r} label={t("switchRole", { role: name(r) })} onPress={() => void switchRole(r)} variant="outline" />)}
    {failed && <Text accessibilityRole="alert">{common("tryAgain")}</Text>}
    <MobileButton label={common("signOut")} variant="outline" onPress={logout} />
  </MobileCard>;
}
