import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { C } from "@mobile/theme";
import { Text } from "./ApprovedType";

export function ParentDecisionFields({
  consentGiven,
  raiAcknowledged,
  setConsentGiven,
  setRaiAcknowledged,
  disabled = false,
}: {
  consentGiven: boolean;
  raiAcknowledged: boolean;
  setConsentGiven: (checked: boolean) => void;
  setRaiAcknowledged: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("brainNarration.parentDecision");
  const choices = [
    { id: "consent", label: t("consent"), checked: consentGiven, setChecked: setConsentGiven },
    { id: "responsibleAi", label: t("responsibleAi"), checked: raiAcknowledged, setChecked: setRaiAcknowledged },
  ];

  return (
    <View style={styles.fields}>
      {choices.map(({ id, label, checked, setChecked }) => (
        <Pressable
          key={id}
          accessibilityRole="checkbox"
          accessibilityLabel={label}
          accessibilityState={{ checked, disabled }}
          disabled={disabled}
          onPress={() => setChecked(!checked)}
          style={[styles.choice, disabled && styles.disabled]}
        >
          <View style={[styles.box, checked && styles.checked]}>
            {checked ? <Icon name="check" size={14} color={C.actionFg} strokeWidth={2.5} /> : null}
          </View>
          <Text style={styles.label}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 8 },
  choice: { flexDirection: "row", alignItems: "flex-start", gap: 12, minHeight: 44, padding: 12 },
  disabled: { opacity: 0.6 },
  box: { alignItems: "center", justifyContent: "center", width: 20, height: 20, borderRadius: 4, borderWidth: 1, borderColor: C.slateInk },
  checked: { borderColor: C.actionBg, backgroundColor: C.actionBg },
  label: { flex: 1, color: C.slateInk, fontSize: 14, lineHeight: 20 },
});
