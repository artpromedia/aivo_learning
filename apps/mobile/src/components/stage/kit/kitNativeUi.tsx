import * as React from "react";
import { AccessibilityInfo, Pressable, View } from "react-native";
import { Text } from "../../ApprovedType";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";

type VariantLevel =
  | "STANDARD"
  | "SUPPORTED"
  | "LOW_VERBAL"
  | "NON_VERBAL"
  | "PRE_SYMBOLIC";
type VariantControl = { label: string; onPress: () => void; enabled: boolean };
type VariantContext = {
  level: VariantLevel;
  activeId: string | null;
  register: (id: string, control: VariantControl) => void;
  controls: React.MutableRefObject<Map<string, VariantControl>>;
  setActiveId: (id: string | null) => void;
};
const NativeVariantContext = React.createContext<VariantContext | null>(null);

export function NativeScienceVariantScope({
  level,
  children,
}: {
  level: VariantLevel;
  children: React.ReactNode;
}) {
  const t = useTranslations("learningPatterns.science");
  const [activeId, setActive] = React.useState<string | null>(null);
  const activeRef = React.useRef<string | null>(null);
  const controls = React.useRef(new Map<string, VariantControl>());
  const register = React.useCallback(
    (id: string, control: VariantControl) => {
      controls.current.set(id, control);
      if (
        level === "SUPPORTED" &&
        activeRef.current === null &&
        control.enabled
      ) {
        activeRef.current = id;
        setActive(id);
      }
    },
    [level],
  );
  const setActiveId = React.useCallback((id: string | null) => {
    activeRef.current = id;
    setActive(id);
  }, []);
  const scanNext = () => {
    const available = [...controls.current.entries()].filter(
      ([, control]) => control.enabled,
    );
    if (!available.length) return;
    const current = available.findIndex(([id]) => id === activeRef.current);
    const [id, control] = available[(current + 1) % available.length]!;
    setActiveId(id);
    AccessibilityInfo.announceForAccessibility?.(control.label);
  };
  const select = () => {
    const control = activeRef.current
      ? controls.current.get(activeRef.current)
      : undefined;
    if (control?.enabled) control.onPress();
  };
  return (
    <NativeVariantContext.Provider
      value={{ level, activeId, register, controls, setActiveId }}
    >
      <View testID={`science-variant-${level.toLowerCase()}`}>
        {children}
        {level === "SUPPORTED" && (
          <>
            <Text testID="science-worked-example">
              {t("workedExample", { input: t("quantity"), value: 1 })}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("nextInput")}
              testID="science-supported-next"
              onPress={() => {
                const ids = [...controls.current.keys()];
                const index = ids.indexOf(activeRef.current ?? "");
                setActiveId(ids[(index + 1) % ids.length] ?? null);
              }}
            >
              <Text>{t("nextInput")}</Text>
            </Pressable>
          </>
        )}
        {level === "NON_VERBAL" && (
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("scanNext")}
              testID="science-scan-next"
              onPress={scanNext}
            >
              <Text>{t("scanNext")}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("select")}
              testID="science-scan-select"
              onPress={select}
            >
              <Text>{t("select")}</Text>
            </Pressable>
            <Text>{t("partnerNote")}</Text>
          </View>
        )}
      </View>
    </NativeVariantContext.Provider>
  );
}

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
      <Text
        style={{
          color: theme.ink,
          fontSize: tokens.typePrompt,
          fontWeight: "700",
        }}
      >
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
  minimumTarget,
  accessibilityActions,
  onAccessibilityAction,
  content,
}: {
  register: AgeBand;
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
  testID: string;
  minimumTarget?: number;
  accessibilityActions?: { name: string; label?: string }[];
  onAccessibilityAction?: (event: {
    nativeEvent: { actionName: string };
  }) => void;
  content?: React.ReactNode;
}) {
  const variant = React.useContext(NativeVariantContext);
  const isScanned =
    variant?.level === "NON_VERBAL" && variant.activeId === testID;
  const variantDisabled =
    variant?.level === "SUPPORTED" &&
    variant.activeId !== null &&
    variant.activeId !== testID;
  React.useEffect(() => {
    variant?.register(testID, {
      label: accessibilityLabel ?? label,
      onPress,
      enabled: !disabled,
    });
  }, [accessibilityLabel, disabled, label, onPress, testID, variant]);
  const size = NATIVE_TOKENS.register[register];
  const theme = NATIVE_TOKENS.workspace;
  return (
    <ScanTarget
      asChild
      onActivate={onPress}
      label={accessibilityLabel ?? label}
      enabled={!disabled && !variantDisabled}
      radius={NATIVE_TOKENS.radius.md}
    >
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{
          disabled: disabled || variantDisabled,
          selected: selected || isScanned,
        }}
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={onAccessibilityAction}
        disabled={disabled || variantDisabled}
        onPress={onPress}
        style={{
          minHeight: minimumTarget ?? size.target,
          minWidth: minimumTarget ?? size.target,
          maxWidth: "100%",
          flexShrink: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: minimumTarget ? 2 : size.pad,
          backgroundColor:
            selected || isScanned ? theme.panelStrong : theme.card,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: NATIVE_TOKENS.radius.md,
        }}
      >
        <Text style={{ color: theme.ink, fontSize: size.typeBody }}>
          {label}
        </Text>
        {content}
      </Pressable>
    </ScanTarget>
  );
}
