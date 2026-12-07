/**
 * ActivationScaffold — the one layout shell every activation step renders in.
 * Owns: safe areas, keyboard-aware scrolling, the 3-segment trust progress header,
 * the tablet column (560dp centered ≥600dp), and the sticky primary CTA that
 * never collides with the home indicator. Screens own only their content.
 */
import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../../../components/ApprovedType";
import { KeyboardAwareScrollView, KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, FONT, RADIUS } from "@mobile/theme";
import { GradientButton } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";
import { MIN_TARGET, useFlowColumnWidth } from "../accessibility/a11y";
import { DirArrow } from "@mobile/components/DirArrow";

export interface ScaffoldProps {
  children: React.ReactNode;
  testID: string;
  /** e.g. {current: 1, total: 3} renders the segment header; omit to hide. */
  progress?: { current: number; total: number; label: string };
  onBack?: () => void;
  backLabel?: string;
  cta?: {
    label: string;
    onPress: () => void;
    disabled?: boolean;
    loading?: boolean;
    testID: string;
    accessibilityHint?: string;
  };
  /** Secondary line below the CTA (e.g. "I'm not ready to agree"). */
  secondary?: { label: string; onPress: () => void; testID: string };
}

export function ActivationScaffold(p: ScaffoldProps) {
  const t = useTranslations("activation.common");
  const insets = useSafeAreaInsets();
  const columnWidth = useFlowColumnWidth();
  const [ctaHeight, setCtaHeight] = React.useState(0);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }} testID={p.testID}>
      <KeyboardAwareScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingBottom: 24,
          paddingHorizontal: 24,
          alignItems: "center",
        }}
        keyboardShouldPersistTaps="handled"
        bottomOffset={ctaHeight + 16}
      >
        <View style={{ width: columnWidth, maxWidth: "100%" }}>
          {p.onBack ? (
            <Pressable
              onPress={p.onBack}
              accessibilityRole="button"
              accessibilityLabel={p.backLabel ?? t("back")}
              testID={`${p.testID}-back`}
              hitSlop={8}
              style={({ pressed }) => [
                {
                  width: MIN_TARGET,
                  height: MIN_TARGET,
                  borderRadius: MIN_TARGET / 2,
                  backgroundColor: C.slateSurface,
                  alignItems: "center",
                  justifyContent: "center",
                },
                pressed && { opacity: 0.8 },
              ]}
            >
              <Text style={{ fontSize: 18, color: C.ink }}><DirArrow dir="back" variant="chevron" /></Text>
            </Pressable>
          ) : null}
          {p.progress ? (
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={p.progress.label}
              style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}
            >
              {Array.from({ length: p.progress.total }).map((_, i) => (
                <View
                  key={i}
                  style={{
                    flex: 1,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: i < p.progress!.current ? C.primary : C.border,
                  }}
                />
              ))}
              <Text style={{ fontSize: 11, fontWeight: "800", color: C.muted }}>
                {t("progressCount", { current: p.progress.current, total: p.progress.total })}
              </Text>
            </View>
          ) : null}
          {p.children}
        </View>
      </KeyboardAwareScrollView>
      {p.cta ? (
        <KeyboardStickyView>
          <View
            onLayout={(event) => setCtaHeight(event.nativeEvent.layout.height)}
            style={{
              paddingHorizontal: 24,
              paddingBottom: Math.max(insets.bottom, 12),
              paddingTop: 8,
              alignItems: "center",
              backgroundColor: C.bg,
            }}
          >
            <View style={{ width: columnWidth, maxWidth: "100%" }}>
              <GradientButton
                label={p.cta.loading ? t("working") : p.cta.label}
                onPress={p.cta.disabled || p.cta.loading ? undefined : p.cta.onPress}
                testID={p.cta.testID}
                style={p.cta.disabled ? { opacity: 0.45 } : undefined}
              />
              {p.secondary ? (
                <Pressable
                  onPress={p.secondary.onPress}
                  accessibilityRole="button"
                  testID={p.secondary.testID}
                  style={({ pressed }) => [
                    { minHeight: MIN_TARGET, alignItems: "center", justifyContent: "center" },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Text style={{ fontSize: 13, fontWeight: "800", color: C.muted, textDecorationLine: "underline" }}>
                    {p.secondary.label}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </KeyboardStickyView>
      ) : null}
    </View>
  );
}

/** Step heading pair used by every activation screen (h1 + support line). */
export function StepHeading({ title, sub, testID }: { title: string; sub?: string; testID?: string }) {
  return (
    <View style={{ marginTop: 16 }} testID={testID}>
      <Text
        accessibilityRole="header"
        style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 23, lineHeight: 28, color: C.ink }}
      >
        {title}
      </Text>
      {sub ? (
        <Text style={{ fontSize: 13.5, lineHeight: 20, color: C.muted, fontWeight: "600", marginTop: 6 }}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

export const cardBase = {
  borderWidth: 1.5,
  borderColor: C.border,
  borderRadius: RADIUS.xl,
  backgroundColor: C.card,
} as const;
