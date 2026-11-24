import * as React from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Text, TextInput } from "@mobile/components/ApprovedType";
import { C, FONT } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import type { ScreenId } from "@aivo/prelearner";

export const color = {
  ink: C.ink,
  muted: C.muted,
  purple: C.primaryDeep,
  wash: C.bg,
  edge: C.borderSoft,
  // The theme's AA teal for text (5.47:1 on white); C.teal is 3.74:1, too light for the 13px kicker.
  teal: C.focusScopeFg,
  danger: C.dangerInkRoseDeep,
};

export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.wash },
  content: {
    padding: 18,
    gap: 14,
    maxWidth: 860,
    alignSelf: "center",
    width: "100%",
    paddingBottom: 42,
  },
  top: {
    backgroundColor: "white",
    borderBottomColor: color.edge,
    borderBottomWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 8,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  logo: { width: 68, height: 29 },
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  card: {
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: color.edge,
    borderRadius: 18,
    padding: 17,
    gap: 10,
  },
  hero: { backgroundColor: C.primaryWash, borderColor: C.primaryBorderSoft },
  label: { fontFamily: FONT.adultBold, color: color.teal, fontSize: 13 },
  h1: { fontFamily: FONT.heading, color: color.ink, fontSize: 30 },
  h2: { fontFamily: FONT.adultBold, color: color.ink, fontSize: 20 },
  body: { color: color.ink, fontSize: 16, fontFamily: FONT.adultRegular },
  fine: { color: color.muted, fontSize: 14 },
  btn: {
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
    borderColor: color.edge,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "white",
  },
  primary: { backgroundColor: color.purple, borderColor: color.purple },
  danger: { borderColor: C.dangerBorderSoft },
  muted: { opacity: 0.5 },
  btnText: { fontFamily: FONT.adultBold, fontSize: 15, color: color.ink },
  checked: { borderColor: color.purple, backgroundColor: C.primaryWash },
  input: {
    minHeight: 50,
    fontSize: 16,
    color: color.ink,
    padding: 12,
    borderWidth: 1,
    borderRadius: 10,
    borderColor: color.edge,
    backgroundColor: "white",
  },
  divider: {
    borderBottomColor: color.edge,
    borderBottomWidth: 1,
    paddingBottom: 12,
    paddingTop: 4,
    gap: 4,
  },
});
export function CountRing({ done, total }: { done: number; total: number }) {
  const scale = useWindowDimensions().fontScale || 1;
  const size = Math.max(62, 62 * scale);
  const radius = 26,
    circumference = 2 * Math.PI * radius;
  const fraction = total > 0 ? Math.min(1, done / total) : 0;
  const t = useTranslations("mobilePreparation.countRing");
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("label")}
      accessibilityValue={{
        min: 0,
        max: Math.max(1, total),
        now: done,
        text: t("value", { done, total }),
      }}
      style={{
        width: size,
        height: size,
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={StyleSheet.absoluteFill}
      >
        <Svg width={size} height={size} viewBox="0 0 62 62">
          <Circle
            cx="31"
            cy="31"
            r={radius}
            fill="white"
            stroke={C.primaryBorderMuted}
            strokeWidth="6"
          />
          {fraction > 0 ? (
            <Circle
              cx="31"
              cy="31"
              r={radius}
              fill="none"
              stroke={color.purple}
              strokeWidth="6"
              strokeDasharray={[circumference, circumference]}
              strokeDashoffset={circumference * (1 - fraction)}
              transform="rotate(-90 31 31)"
            />
          ) : null}
        </Svg>
      </View>
      <Text style={s.btnText}>
        {done}/{total}
      </Text>
    </View>
  );
}
export const Body = ({
  children,
  small = false,
}: {
  children: React.ReactNode;
  small?: boolean;
}) => <Text style={small ? s.fine : s.body}>{children}</Text>;
export const H2 = ({ children }: { children: React.ReactNode }) => (
  <Text accessibilityRole="header" style={s.h2}>
    {children}
  </Text>
);
export const Card = ({
  children,
  hero = false,
}: {
  children: React.ReactNode;
  hero?: boolean;
}) => <View style={[s.card, hero && s.hero]}>{children}</View>;
export function Heading({
  kicker,
  title,
  description,
}: {
  kicker: string;
  title: string;
  description?: string;
}) {
  return (
    <View style={{ gap: 5 }}>
      <Text style={s.label}>{kicker}</Text>
      <Text accessibilityRole="header" style={s.h1}>
        {title}
      </Text>
      {description ? <Body>{description}</Body> : null}
    </View>
  );
}
export function Button({
  label,
  act,
  primary,
  danger,
  disabled,
  expanded,
  selected,
}: {
  label: string;
  act: () => void;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  expanded?: boolean;
  selected?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{
        disabled: !!disabled,
        ...(expanded == null ? {} : { expanded }),
        ...(selected == null ? {} : { selected }),
      }}
      disabled={disabled}
      onPress={act}
      style={({ pressed }) => [
        s.btn,
        selected && s.checked,
        primary && s.primary,
        danger && s.danger,
        (pressed || disabled) && s.muted,
      ]}
    >
      <Text
        style={[
          s.btnText,
          primary && { color: "white" },
          danger && { color: color.danger },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export function Option({
  label,
  checked,
  radio,
  act,
  disabled,
}: {
  label: string;
  checked: boolean;
  radio?: boolean;
  act: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={radio ? "radio" : "checkbox"}
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled: !!disabled }}
      onPress={act}
      disabled={disabled}
      style={[
        s.btn,
        { alignItems: "flex-start" },
        checked && s.checked,
        disabled && s.muted,
      ]}
    >
      <Text style={s.body}>
        {checked ? "✓  " : ""}
        {label}
      </Text>
    </Pressable>
  );
}
export function Fold({
  label,
  children,
  initial = false,
}: {
  label: string;
  children: React.ReactNode;
  initial?: boolean;
}) {
  const [open, setOpen] = React.useState(initial);
  return (
    <View style={{ gap: 6 }}>
      <Button label={label} expanded={open} act={() => setOpen(!open)} />
      {open ? children : null}
    </View>
  );
}
export function Field({
  label,
  value,
  onChange,
  multiline,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  maxLength?: number;
}) {
  return (
    <View style={{ gap: 4 }}>
      <Body>{label}</Body>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        multiline={multiline}
        maxLength={maxLength}
        style={[
          s.input,
          multiline && { minHeight: 84, textAlignVertical: "top" },
        ]}
      />
    </View>
  );
}
export function Frame({
  id,
  title,
  children,
  home,
  alert,
  notice,
  busy,
  nav,
}: {
  id: ScreenId;
  nav?: React.ReactNode;
  title: string;
  children: React.ReactNode;
  home: () => void;
  alert?: string | null;
  notice?: string | null;
  busy?: boolean;
}) {
  const t = useTranslations("mobilePreparation");
  const tc = useTranslations("common");
  const headingRef = React.useRef<Text>(null);
  const scroll = React.useRef<ScrollView>(null);
  React.useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    const timer = setTimeout(() => {
      const tag = findNodeHandle(headingRef.current);
      if (tag != null) AccessibilityInfo.setAccessibilityFocus(tag);
    }, 50);
    return () => clearTimeout(timer);
  }, [id]);
  return (
    <View testID={"preparation-" + id} style={s.page}>
      <View style={s.top}>
        <Image
          accessibilityLabel={tc("appName")}
          source={require("../../assets/preparation/aivo-logo.png")}
          resizeMode="contain"
          style={s.logo}
        />
        <Button label={t("frame.myWorkspace")} act={home} />
      </View>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={s.content}
      >
        <Text
          ref={headingRef}
          accessible
          accessibilityRole="header"
          style={s.label}
        >
          {id} · {id === "CO4" ? t("frame.new") : t("frame.edited")} · {title}
        </Text>
        {nav ? <View style={s.row}>{nav}</View> : null}
        {alert ? (
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
            style={[s.body, { color: color.danger }]}
          >
            {alert}
          </Text>
        ) : null}
        {notice ? (
          <Text accessibilityLiveRegion="polite" style={s.body}>
            {notice}
          </Text>
        ) : null}
        {busy ? (
          <Text accessibilityLiveRegion="polite" style={s.fine}>
            {tc("states.loading")}
          </Text>
        ) : null}
        {children}
        <Text style={s.fine}>
          {tc("appName")} · {t("discoveryPreparation")}
        </Text>
      </ScrollView>
    </View>
  );
}
