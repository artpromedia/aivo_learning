import * as React from "react";
import { View } from "react-native";
import { MobileButton, MobileField } from "@mobile/components/mobile-foundation";
import { useTranslations } from "@mobile/i18n";
import { access } from "./accessStyles";

/** The original input stays mounted for autofill, selection and accessibility. */
export function AccessPasswordField({
  purpose = "new", ...props
}: Omit<React.ComponentProps<typeof MobileField>, "secureTextEntry"> & { purpose?: "current" | "new" }) {
  const t = useTranslations("mobile.accountEntry");
  const [shown, setShown] = React.useState(false);
  return (
    <View style={access.secret}>
      <MobileField
        autoComplete={purpose === "current" ? "current-password" : "new-password"}
        textContentType={purpose === "current" ? "password" : "newPassword"}
        autoCorrect={false}
        autoCapitalize="none"
        {...props}
        secureTextEntry={!shown}
        style={[access.field, props.style]}
      />
      <View style={access.reveal}>
        <MobileButton label={shown ? t("hide") : t("show")} variant="outline" onPress={() => setShown(!shown)} />
      </View>
    </View>
  );
}
