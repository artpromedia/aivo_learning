import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";

export function useKitTranslations() {
  return useTranslations("learner.lesson.stage.kit");
}

export function KitNativeFrame({
  register,
  title,
  children,
}: {
  register: AgeBand;
  title: string;
  children: React.ReactNode;
}) {
  const tokens = NATIVE_TOKENS.register[register];
  const theme = NATIVE_TOKENS.workspace;
  return (
    <View
      testID="workbench-frame-native"
      style={{
        gap: tokens.gap,
        padding: tokens.pad,
        backgroundColor: theme.card,
        borderColor: theme.border,
        borderWidth: 1,
        borderRadius: NATIVE_TOKENS.radius.lg,
      }}
    >
      <Text style={{ color: theme.ink, fontSize: tokens.typePrompt, fontWeight: "700" }}>
        {title}
      </Text>
      {children}
    </View>
  );
}

export function KitNativeButton({
  register,
  label,
  accessibilityLabel,
  onPress,
  disabled = false,
  selected = false,
  testID,
}: {
  register: AgeBand;
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
  testID: string;
}) {
  const size = NATIVE_TOKENS.register[register];
  const theme = NATIVE_TOKENS.workspace;
  return (
    <ScanTarget asChild onActivate={onPress} label={accessibilityLabel ?? label} enabled={!disabled} radius={NATIVE_TOKENS.radius.md}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled, selected }}
        disabled={disabled}
        onPress={onPress}
        style={{
          minHeight: size.target,
          minWidth: size.target,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: size.pad,
          backgroundColor: selected ? theme.panelStrong : theme.card,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: NATIVE_TOKENS.radius.md,
        }}
      >
        <Text style={{ color: theme.ink, fontSize: size.typeBody }}>{label}</Text>
      </Pressable>
    </ScanTarget>
  );
}
