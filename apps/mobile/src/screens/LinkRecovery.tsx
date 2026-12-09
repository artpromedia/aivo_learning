import { access } from "@mobile/components/auth/accessStyles";
import * as React from "react";
import { Image, ScrollView, StyleSheet } from "react-native";
import { SPACE } from "@mobile/theme";
import { apiUrl } from "@/lib/api/wire/base";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { RecoveryCard } from "@mobile/components/RecoveryCard";
import { openExternal } from "@mobile/lib/openExternal";
import { useParentalGate } from "@mobile/components/ParentalGate";
import type { Role } from "@mobile/shared";

const LOGO = require("@assets/aivo-logo-purple.png");

/**
 * Deep-link recovery surface (ADR 0021, board 1b).
 *
 * Rendered when resolveDeepRoute ends wrong_role or unsupported: the link was
 * REAL, it just cannot open in this session. Nothing is silently dropped and
 * nothing mis-scopes:
 *
 *   • wrong role, and the account HOLDS that role → offer the switch; the held
 *     link is re-resolved after the role flips (the pendingDeepLink round-trip
 *     the shell already runs post-auth).
 *   • wrong role the account does NOT hold → honest wrong-account state.
 *   • unsupported first-party path (admin workspaces, web-only surfaces) →
 *     secure web handoff on the SAME canonical path.
 */
export function LinkRecovery() {
  const { intent, role, availableRoles, switchRole, setPendingDeepLink, goBack, canGoBack, navigate } = useApp();
  const t = useTranslations("mobile.pages.linkRecovery");
  const tr = useTranslations("mobile.roleName");
  const tBrand = useTranslations("mobileFoundation");
  const { runGated, gateElement } = useParentalGate(role === "learner");

  const goHome = () => {
    if (canGoBack) goBack();
    else navigate("home", { mode: "reset" });
  };

  if (!intent) {
    // Reached without an intent (stale restore): nothing to recover — the only
    // honest render is the way home.
    return (
      <ScrollView style={access.page} contentContainerStyle={s.screen} testID="auth-link-recovery">
        <Image source={LOGO} style={s.logo} resizeMode="contain" accessibilityRole="image" accessibilityLabel={tBrand("brand")} />
        <RecoveryCard
          kind="not-found"
          title={t("staleTitle")}
          body={t("staleBody")}
          actions={[{ label: t("goHome"), onPress: goHome, testID: "auth-link-recovery-home" }]}
        />
      </ScrollView>
    );
  }

  const addressedRole = intent.role;
  const holdsRole = addressedRole !== null && (availableRoles as string[]).includes(addressedRole);
  const webUrl = apiUrl(intent.canonicalPath);

  const openOnWeb = () => {
    runGated(() => {
      void openExternal(webUrl).catch(() => {});
    });
  };

  const retryAsRole = () => {
    if (!addressedRole) return;
    // Hold the FULL link context, then switch: the shell's pending-link effect
    // re-resolves it under the new role — same pipeline as post-auth recovery.
    setPendingDeepLink({
      segments: intent.canonicalPath.split("/").filter(Boolean),
      query: intent.query,
      fragment: intent.fragment,
      source: intent.source,
      receivedAt: intent.receivedAt,
      heldWhileRole: role,
    });
    void switchRole(addressedRole as Role);
  };

  if (addressedRole && holdsRole) {
    return (
      <ScrollView style={access.page} contentContainerStyle={s.screen} testID="auth-link-recovery" accessibilityValue={{ text: intent.canonicalPath }}>
        <Image source={LOGO} style={s.logo} resizeMode="contain" accessibilityRole="image" accessibilityLabel={tBrand("brand")} />
        <RecoveryCard
          kind="wrong-role"
          title={t("wrongRoleTitle")}
          body={t("wrongRoleBody", { role: tr(addressedRole) })}
          detailLine={intent.canonicalPath}
          actions={[
            { label: t("switchRole", { role: tr(addressedRole) }), onPress: retryAsRole },
            { label: t("goHome"), onPress: goHome, kind: "secondary", testID: "auth-link-recovery-home" },
          ]}
        />
      </ScrollView>
    );
  }

  if (addressedRole && !holdsRole) {
    return (
      <ScrollView style={access.page} contentContainerStyle={s.screen} testID="auth-link-recovery" accessibilityValue={{ text: intent.canonicalPath }}>
        <Image source={LOGO} style={s.logo} resizeMode="contain" accessibilityRole="image" accessibilityLabel={tBrand("brand")} />
        <RecoveryCard
          kind="wrong-account"
          title={t("wrongAccountTitle")}
          body={t("wrongAccountBody", { role: tr(addressedRole) })}
          detailLine={intent.canonicalPath}
          actions={[{ label: t("goHome"), onPress: goHome, testID: "auth-link-recovery-home" }]}
        />
      </ScrollView>
    );
  }

  // Unsupported first-party path — including global routes this role has no
  // native mapping for. The web handoff keeps the exact canonical path.
  return (
    // The root carries the canonical path as its record attribute so a
    // wrong-role assertion can prove WHICH link was recovered (§04.6).
    <ScrollView style={access.page} contentContainerStyle={s.screen} testID="auth-link-recovery" accessibilityValue={{ text: intent.canonicalPath }}>
      {gateElement}
      <Image source={LOGO} style={s.logo} resizeMode="contain" accessibilityRole="image" accessibilityLabel={tBrand("brand")} />
      <RecoveryCard
        kind="unsupported"
        title={t("unsupportedTitle")}
        body={t("unsupportedBody")}
        detailLine={intent.canonicalPath}
        actions={[
          { label: t("openOnWeb"), onPress: openOnWeb },
          { label: t("goHome"), onPress: goHome, kind: "secondary", testID: "auth-link-recovery-home" },
        ]}
      />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { ...access.scroll, paddingTop: SPACE.xl, maxWidth: 540, alignSelf: "center", gap: SPACE.lg, width: "100%" },
  logo: access.brand,
});
