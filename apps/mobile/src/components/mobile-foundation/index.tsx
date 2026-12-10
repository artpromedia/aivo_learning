import { ACCESS, AccessSurface, access } from "../auth/accessStyles";
import * as React from "react";
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { Text, TextInput } from "../ApprovedType";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";

export const MOBILE_THEME = {
  canvas: C.bg, surface: C.card, ink: C.ink, muted: C.muted,
  border: C.border, controlBorder: C.strokeStrong,
  action: C.actionBg, actionPressed: C.actionHover, actionText: C.actionFg,
  learnerAction: C.primary, focus: C.actionBg,
  font: FONT, radius: RADIUS, space: SPACE, target: TARGET.min,
} as const;

type Tone = "adult" | "learner";
const ToneContext = React.createContext<Tone>("adult");
export function MobileThemeProvider({ tone = "adult", children }: { tone?: Tone; children: React.ReactNode }) {
  return <ToneContext.Provider value={tone}>{children}</ToneContext.Provider>;
}
function useAction() {
  return React.useContext(ToneContext) === "learner" ? C.primary : C.actionBg;
}

export type ConnectionNotice = { status: "offline" | "reconnecting"; onRetry?: () => void; reason?: string };

/** Connection state comes from a real request/connection signal, never a guessed online flag. */
export function MobileConnectionBanner({ status, onRetry, reason }: ConnectionNotice) {
  const t = useTranslations("mobileFoundation");
  return (
    <View style={s.notice} accessibilityLiveRegion="polite" testID={`mobile-${status}`}>
      <Icon name="refresh" color={C.ink} strokeWidth={1.75} />
      <View style={s.grow}>
        <Text style={s.strong}>{t(status)}</Text>
        <Text style={s.body}>{reason ?? (status === "offline" ? t("offlineBody") : t("reconnectingBody"))}</Text>
      </View>
      {onRetry ? <MobileButton label={t("retry")} onPress={onRetry} variant="outline" loading={status === "reconnecting"} /> : null}
    </View>
  );
}

/** App.tsx owns the top safe area; standalone hosts can opt in with safeAreaEdges. */
export function MobileScreen({
  children, header, connection, tone = "adult", testID, style,
  safeAreaEdges = ["left", "right", "bottom"], navigationInset = 0,
}: {
  children: React.ReactNode; header?: React.ReactNode; connection?: ConnectionNotice;
  tone?: Tone; testID?: string; style?: StyleProp<ViewStyle>;
  safeAreaEdges?: Edge[]; navigationInset?: number;
}) {
  return (
    <MobileThemeProvider tone={tone}>
      <SafeAreaView edges={safeAreaEdges} style={s.screen} testID={testID}>
        {header}
        {connection ? <MobileConnectionBanner {...connection} /> : null}
        <KeyboardAwareScrollView
          keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          bottomOffset={SPACE.lg} contentContainerStyle={[s.content, { paddingBottom: SPACE.xl + navigationInset }, style]}
        >
          {children}
        </KeyboardAwareScrollView>
      </SafeAreaView>
    </MobileThemeProvider>
  );
}

export function MobileHeader({ title, subtitle, onBack, trailing, brand = false }: {
  title: string; subtitle?: string; onBack?: () => void; trailing?: React.ReactNode; brand?: boolean;
}) {
  const t = useTranslations("mobileFoundation");
  const account = React.useContext(AccessSurface);
  return (
    <View style={[s.header, account && access.header]}>
      {onBack ? <MobileButton label={t("back")} icon="chevronLeft" variant="outline" onPress={onBack} /> : null}
      <View style={s.grow}>
        {brand ? <Image source={require("../../../assets/aivo-logo-purple.png")} accessibilityLabel={t("brand")} resizeMode="contain" style={[s.logo, account && access.brand]} /> : null}
        <Text accessibilityRole="header" style={[s.heading, account && access.title]}>{title}</Text>
        {subtitle ? <Text style={[s.body, account && access.body]}>{subtitle}</Text> : null}
      </View>
      {trailing}
    </View>
  );
}

export function MobileCard({ children, title, style, testID }: {
  children: React.ReactNode; title?: string; style?: StyleProp<ViewStyle>; testID?: string;
}) {
  return <View style={[s.card, style]} testID={testID}>{title ? <Text accessibilityRole="header" style={s.cardTitle}>{title}</Text> : null}{children}</View>;
}

export function MobileButton({ label, onPress, variant = "primary", disabled = false, loading = false, busy = false, icon, testID }: {
  label: string; onPress: () => void; variant?: "primary" | "outline";
  disabled?: boolean; loading?: boolean;
  /** Busy without the spinner (reduced motion): blocked and announced busy, nothing animates. */
  busy?: boolean;
  icon?: string; testID?: string;
}) {
  const account = React.useContext(AccessSurface);
  const defaultAction = useAction();
  const action = account ? ACCESS.accent : defaultAction;
  const [focused, setFocused] = React.useState(false);
  const blocked = disabled || loading || busy;
  const fg = variant === "primary" ? C.actionFg : action;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: blocked, busy: loading || busy }}
      disabled={blocked} onPress={onPress} testID={testID} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={({ pressed }) => [s.button, account && access.button, { borderColor: action, backgroundColor: variant === "primary" ? action : account ? ACCESS.surface : C.card },
        pressed && s.pressed, blocked && s.disabled, focused && [s.focus, { borderColor: action, outlineColor: account ? ACCESS.focus : action }]]}>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} color={fg} strokeWidth={1.75} /> : null}
      <Text style={[s.buttonText, account && access.buttonText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function MobileListRow({ title, description, icon, onPress, disabled = false, testID, trailing }: {
  title: string; description?: string; icon?: string; onPress?: () => void;
  disabled?: boolean; testID?: string; trailing?: React.ReactNode;
}) {
  const action = useAction();
  const [focused, setFocused] = React.useState(false);
  const content = <>{icon ? <Icon name={icon} color={action} strokeWidth={1.75} /> : null}<View style={s.grow}><Text style={s.strong}>{title}</Text>{description ? <Text style={s.body}>{description}</Text> : null}</View>{trailing}{onPress ? <Icon name="chevron" color={action} strokeWidth={1.75} /> : null}</>;
  return onPress ? (
    <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ disabled }} onPress={onPress} disabled={disabled}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={({ pressed }) => [s.row, pressed && s.pressed, focused && [s.focus, { borderColor: action, outlineColor: action }], disabled && s.disabled]}>{content}</Pressable>
  ) : <View style={s.row} testID={testID}>{content}</View>;
}

export type MobileStateKind = "loading" | "unavailable" | "empty" | "permission" | "error";
/** Only use empty after a successful, complete response confirmed absence. */
export function MobileState({ kind, title, reason, onRetry, testID, titleRef }: {
  kind: MobileStateKind; title?: string; reason?: string; onRetry?: () => void; testID?: string;
  /** Lets a screen move screen-reader focus to the state's heading. */
  titleRef?: React.Ref<Text>;
}) {
  const t = useTranslations("mobileFoundation");
  const action = useAction();
  return (
    <View style={s.state} testID={testID} accessibilityLiveRegion="polite" accessibilityRole={kind === "loading" ? "progressbar" : undefined}>
      {kind === "loading" ? <ActivityIndicator color={action} /> : <Icon name={kind === "permission" ? "lock" : kind === "empty" ? "resources" : "refresh"} color={action} size={24} strokeWidth={1.75} />}
      <Text ref={titleRef} accessibilityRole="header" style={s.cardTitle}>{title ?? t(`${kind}Title`)}</Text>
      {/* Announce the reason without merging the title and Retry into one iOS element. */}
      <Text accessibilityRole={kind === "error" || kind === "permission" ? "alert" : undefined} style={s.body}>{reason ?? t(`${kind}Body`)}</Text>
      {onRetry && kind !== "loading" ? <MobileButton label={t("retry")} variant="outline" onPress={onRetry} /> : null}
    </View>
  );
}

export const MobileField = React.forwardRef<TextInput, TextInputProps & { label: string; hint?: string; error?: string }>(
  function MobileField({ label, hint, error, style, onFocus, onBlur, ...props }, ref) {
    const action = useAction();
    const account = React.useContext(AccessSurface);
    const [focused, setFocused] = React.useState(false);
    return (
      <View style={s.field}>
        <Text style={[s.strong, account && access.label]}>{label}</Text>
        {hint ? <Text style={[s.body, account && access.body]}>{hint}</Text> : null}
        <TextInput {...props} ref={ref} accessibilityLabel={props.accessibilityLabel ?? label}
          accessibilityHint={error ?? hint ?? props.accessibilityHint} placeholderTextColor={C.muted}
          onFocus={(event) => { setFocused(true); onFocus?.(event); }} onBlur={(event) => { setFocused(false); onBlur?.(event); }}
          style={[s.input, account && access.field, props.multiline && s.multiline, error && { borderColor: C.dangerInk }, focused && [s.focus, { borderColor: action, outlineColor: account ? ACCESS.focus : action }], style]} />
        {error ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[s.body, { color: C.dangerInk }]}>{error}</Text> : null}
      </View>
    );
  },
);

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  content: { flexGrow: 1, padding: SPACE.lg, gap: SPACE.md },
  grow: { flex: 1, minWidth: 0, gap: SPACE.xs },
  header: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: SPACE.sm, padding: SPACE.lg, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.border },
  logo: { width: 112, height: 28, alignSelf: "flex-start" },
  heading: { fontFamily: FONT.heading, fontSize: 24, color: C.ink },
  cardTitle: { fontFamily: FONT.headingMd, fontSize: 18, color: C.ink },
  strong: { fontFamily: FONT.bodyBold, fontSize: 16, color: C.ink },
  body: { fontFamily: FONT.bodyMd, fontSize: 14, color: C.muted },
  card: { padding: SPACE.lg, gap: SPACE.sm, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.card, backgroundColor: C.card },
  button: { minHeight: TARGET.min, minWidth: TARGET.min, borderRadius: RADIUS.action, borderWidth: 2, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm, gap: SPACE.xs, flexDirection: "row", justifyContent: "center", alignItems: "center", flexShrink: 1 },
  buttonText: { fontFamily: FONT.bodyBold, fontSize: 16, flexShrink: 1, textAlign: "center" },
  pressed: { opacity: 0.8 }, disabled: { opacity: 0.55 },
  focus: { borderWidth: 2, outlineWidth: 2, outlineOffset: 2 },
  row: { minHeight: TARGET.min, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.row, padding: SPACE.md, flexDirection: "row", alignItems: "center", gap: SPACE.sm, backgroundColor: C.card },
  notice: { padding: SPACE.md, gap: SPACE.sm, flexDirection: "row", alignItems: "center", flexWrap: "wrap", backgroundColor: C.warmSoftBg, borderBottomWidth: 1, borderBottomColor: C.border },
  state: { padding: SPACE.xl, gap: SPACE.md, alignItems: "center", backgroundColor: C.card, borderRadius: RADIUS.card, borderWidth: 1, borderColor: C.border },
  field: { gap: SPACE.xs },
  input: { minHeight: TARGET.min, borderWidth: 2, borderColor: C.strokeStrong, borderRadius: RADIUS.action, backgroundColor: C.card, padding: SPACE.sm, fontFamily: FONT.bodyMd, fontSize: 16, color: C.ink },
  multiline: { minHeight: TARGET.min * 2, textAlignVertical: "top" },
});
