import * as React from "react";
import { ScrollView, View, Text, Pressable, TextInput, Image, StyleSheet, Platform } from "react-native";
import { C, FONT } from "../theme";
import { RecoveryCard as NativeRecoveryCard, type RecoveryKind } from "../components/RecoveryCard";
import { formatMessage } from "../i18n-format";
import { parseDeepLink } from "../linking";
import { catalogs, localeNames, type GalleryLocale } from "../../../web/src/app/design-system/adaptive-approvals/catalogs";
import { mayDecide, roles, screens, states, suggestionTypes, type Role, type State, type Screen, type SuggestionType } from "../../../web/src/app/design-system/adaptive-approvals/specimens";

// Prototype fixture identifiers shown as evidence codes; identifiers, not user copy.
const FIXTURE_NOTE_ID = "fixture-note-01";
const FIXTURE_AUDIT_ID = "fixture-audit-01";

export interface MobileGalleryInitial {
  screen?: Screen; state?: State; type?: SuggestionType; role?: Role;
  delegation?: boolean; locale?: GalleryLocale; low?: boolean;
  confirm?: "approve" | "decline" | "notNow" | "undo";
}
const recovery: Partial<Record<State, RecoveryKind>> = {
  loading: "processing", unavailable: "upstream-unavailable", denied: "forbidden",
  offline: "offline", stale: "conflict", submitting: "processing", failed: "server-error",
  uncertain: "reconciliation-delayed", expired: "expired", elsewhere: "cross-device-conflict",
  iep: "processing", consent: "forbidden", reminderFailed: "server-error",
};
export const prototypeLink = "aivo://parent/learners/learner-synthetic-01#recommendations";

export default function AdaptiveApprovalsGallery(initial: MobileGalleryInitial) {
  const [locale, setLocale] = React.useState<GalleryLocale>(initial.locale ?? "en");
  const [screen, setGalleryScreen] = React.useState<Screen>(initial.screen ?? "list");
  const [state, setState] = React.useState<State>(initial.state ?? "pending");
  const [type, setType] = React.useState<SuggestionType>(initial.type ?? "accommodation_add");
  const [role, setRole] = React.useState<Role>(initial.role ?? "parent");
  const [delegation, setDelegation] = React.useState(initial.delegation ?? false);
  const [low, setLow] = React.useState(initial.low ?? false);
  const [decision, setDecision] = React.useState<string | null>(initial.confirm ?? (initial.state === "amendment" ? "amend" : null));
  const decisionRefs = React.useRef<Record<string, View | null>>({});
  const returnFocusRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (decision) decisionRefs.current.confirm?.focus?.();
    else if (returnFocusRef.current) {
      decisionRefs.current[returnFocusRef.current]?.focus?.();
      returnFocusRef.current = null;
    }
  }, [decision]);
  const [amendment, setAmendment] = React.useState("");
  const [teacherRecorded, setTeacherRecorded] = React.useState(false);
  const [controls, setControls] = React.useState(true);
  const [policyConfirm, setPolicyConfirm] = React.useState(false);
  const [reminder, setReminder] = React.useState(false);
  const [comment, setComment] = React.useState("");
  const [contribution, setContribution] = React.useState(false);
  const [handoff, setHandoff] = React.useState(false);
  function t(key: string): string {
    let value: unknown = catalogs[locale].demo.adaptiveApprovals;
    for (const part of key.split(".")) value = (value as Record<string, unknown>)[part];
    if (typeof value !== "string") throw new Error("Missing gallery message: " + key);
    return formatMessage(value, locale);
  }
  function reset(next: State) { setState(next); setDecision(null); setTeacherRecorded(false); }
  function next<T>(list: readonly T[], current: T): T { return list[(list.indexOf(current) + 1) % list.length]; }
  function submit() {
    const result: State = decision === "approve" ? (delegation && (role === "parent" || state !== "multiparty") ? "multiparty" : "approved")
      : decision === "amend" ? "amended" : decision === "decline" ? "declined" : decision === "undo" ? "undone" : "deferred";
    setTeacherRecorded(decision === "approve" && role === "teacher"); setDecision(null); setState(result);
  }
  const rtl = locale === "ar";
  const allowed = mayDecide(role, delegation, state, type);
  const copy = (key: string, heading = false) => <Text style={[heading ? s.heading : s.text, rtl && s.rtl]} accessibilityRole={heading ? "header" : undefined}>{t(key)}</Text>;
  const button = (key: string, onPress: () => void, primary = false, disabled = false) =>
    <GalleryPressable ref={node => { decisionRefs.current[key] = node; }} accessibilityRole="button" accessibilityLabel={t(key)} disabled={disabled} accessibilityState={{ disabled }}
      onPress={onPress} style={({ pressed }) => [s.button, primary && s.primary, disabled && s.disabled, pressed && s.focus]}>
      <Text style={[s.buttonText, primary && s.onAction, rtl && s.rtl]}>{t(key)}</Text>
    </GalleryPressable>;
  const confirmed = ["approved", "applied", "declined", "deferred", "amended", "undone", "reminderSaved"].includes(state);
  return <ScrollView style={s.root} contentContainerStyle={[s.shell, { direction: rtl ? "rtl" : "ltr" }]} keyboardShouldPersistTaps="handled">
    <Image source={require("../../../web/public/assets/aivo-logo-purple.png")} style={s.logo} accessibilityLabel="AIVO" />
    {copy("prototype")}{copy("title", true)}{copy("purpose")}
    <View style={[s.controls, low && s.quiet]}>
      {button("prototype", () => setControls(!controls))}
      {controls && <>
        <Text style={[s.label, rtl && s.rtl]}>{t("locale")}</Text>
        <GalleryPressable accessibilityRole="button" accessibilityLabel={t("locale")} onPress={() => setLocale(next(Object.keys(catalogs) as GalleryLocale[], locale))} style={s.button}><Text style={s.buttonText}>{localeNames[locale]}</Text></GalleryPressable>
        {copy("state")}{button("states." + state, () => reset(next(states, state)))}
        {copy("type")}{button("types." + type + ".title", () => setType(next(suggestionTypes, type)))}
        {copy("role")}{button(role, () => setRole(next(roles, role)))}
        <GalleryPressable accessibilityRole="checkbox" accessibilityLabel={t("delegation")} accessibilityState={{ checked: delegation }} style={s.button} onPress={() => setDelegation(!delegation)}><Text style={s.buttonText}>{t(delegation ? "delegationOn" : "delegationOff")}</Text></GalleryPressable>
        <GalleryPressable accessibilityRole="checkbox" accessibilityLabel={t("low")} accessibilityState={{ checked: low }} style={s.button} onPress={() => setLow(!low)}><Text style={s.buttonText}>{t(low ? "low" : "default")}</Text></GalleryPressable>
      </>}
    </View>
    <View style={s.nav}>{screens.map(v => <GalleryPressable key={v} accessibilityRole="tab" accessibilityState={{ selected: screen === v }} onPress={() => { setGalleryScreen(v); setDecision(null); }} style={[s.button, screen === v && s.primary]}>
      <Text style={[s.buttonText, screen === v && s.onAction]}>{t(v)}</Text></GalleryPressable>)}</View>
    <View style={s.panel} testID="approval-screen">
      {copy("syntheticLearner")}{copy(role)}{copy(screen, true)}
      {screen === "careTeam" ? <>
        {copy("approvalRule")}
        {state === "contributionSaved" ? <View style={s.notice} accessibilityLiveRegion="polite">{copy("receipt", true)}{copy("contributionSaved")}<Text style={s.code}>{FIXTURE_NOTE_ID}</Text></View> :
          ["denied", "offline", "submitting"].includes(state) ? <RecoveryCard kind={recovery[state]!} title={t("careTeam")} body={t("states." + state)} actions={[{ label: t("back"), kind: "secondary", onPress: () => { setGalleryScreen("list"); reset("pending"); } }]} /> :
          <View style={s.evidence}>{state === "contributionFailed" && copy("contributionFailed")}
            {button(contribution ? "observation" : "recommend", () => setContribution(!contribution))}
            {copy("comment")}<TextInput accessibilityLabel={t("comment")} multiline value={comment} onChangeText={setComment} style={[s.input, rtl && s.rtl]} />
            {button("send", () => reset("contributionSaved"), true, !comment.trim())}
          </View>}
      </> : screen === "policy" ? <>
        {copy("policyOnly")}{copy("policyNeed")}
        {role === "district" ? button("review", () => setPolicyConfirm(true), true) : copy("states.denied")}
        {policyConfirm && <RecoveryCard kind="verify-delay" title={t("policy")} body={t("policyNeed")} actions={[{ label: t("cancel"), kind: "secondary", onPress: () => setPolicyConfirm(false) }]} />}
      </> : <>
        {recovery[state] ? <RecoveryCard kind={recovery[state]!} title={t(screen)} body={t("states." + state)}
          actions={[{ label: t("back"), kind: "secondary", onPress: () => { setGalleryScreen("list"); reset("pending"); } }]} />
          : <View style={[s.notice, low && s.quiet]} accessibilityLiveRegion="polite">
            {confirmed && copy("receipt", true)}
            {state === "multiparty" && teacherRecorded ? <>{copy("parentPending")}{copy("teacherApproved")}</> : copy("states." + state)}
            {confirmed && <Text style={s.code}>{FIXTURE_AUDIT_ID}</Text>}
            {state === "applied" && copy("nextLesson")}
          </View>}
        {screen === "list" && !["empty", "loading", "unavailable", "denied", "offline"].includes(state) &&
          <View style={s.evidence}>{copy("types." + type + ".title", true)}{copy("types." + type + ".change")}{button("review", () => setGalleryScreen("detail"), true)}</View>}
        {screen === "detail" && !["empty", "loading", "unavailable", "denied", "offline"].includes(state) && <>
          {copy("types." + type + ".title", true)}
          {state === "iep" && <>{button("handoff", () => setHandoff(!handoff))}{handoff && copy("handoffNeed")}</>}
          <View style={s.evidence}>{copy("change", true)}{copy("types." + type + ".change")}{copy("why", true)}{copy("types." + type + ".why")}</View>
          {copy("noChange")}{copy("approvalRule")}
          <View style={s.evidence}>{copy("parties", true)}{copy((state === "multiparty" && !teacherRecorded) || ["approved", "applied"].includes(state) ? "parentApproved" : "parentPending")}
            {delegation && copy(teacherRecorded || ["approved", "applied"].includes(state) ? "teacherApproved" : "teacherPending")}</View>
          {!allowed && ["pending", "multiparty"].includes(state) && <>{copy("recommendOnly")}{button("recommend", () => { setGalleryScreen("careTeam"); reset("pending"); })}</>}
          {allowed && !decision && <View style={s.actions}>{["approve", "amend", "decline", "notNow"].map(v => <View key={v}>{button(v, () => setDecision(v), v === "approve")}</View>)}</View>}
          {state === "approved" && role === "parent" && !decision && <>{copy("undoWindow")}{button("undo", () => setDecision("undo"))}</>}
          {["reminderDue", "reminderFailed"].includes(state) && <>{copy("chooseReminder")}{button(reminder ? "nextWeek" : "tomorrow", () => setReminder(!reminder))}{button("setReminder", () => reset("reminderSaved"), true)}</>}
          {decision && <View style={s.evidence}>{copy(decision, true)}{copy("prototype")}
            {decision === "amend" && <>{copy("amendLabel")}<TextInput accessibilityLabel={t("amendLabel")} value={amendment} onChangeText={setAmendment} multiline style={[s.input, rtl && s.rtl]} />{copy("amendHelp")}</>}
            {button("confirm", submit, true, decision === "amend" && !amendment.trim())}{button("cancel", () => { returnFocusRef.current = decision; setDecision(null); })}
          </View>}
          {button("back", () => { setGalleryScreen("list"); reset("pending"); })}
        </>}
        {screen === "history" && state === "pending" && <View style={s.evidence}>{copy("historyEntry", true)}<Text style={s.code}>{FIXTURE_AUDIT_ID}</Text>{copy("states.applied")}{copy("nextLesson")}</View>}
        {screen === "notifications" && !["empty", "unavailable", "loading", "denied", "offline"].includes(state) &&
          ["newSuggestion", "reminder", "someoneElse"].map((v, i) => <View style={s.evidence} key={v}>{copy(v, true)}{copy("syntheticLearner")}{button("review", () => { setGalleryScreen("detail"); reset(i === 2 ? "elsewhere" : i === 1 ? "reminderDue" : "pending"); })}</View>)}
      </>}
    </View>
    {copy("automatic")}
    <View style={s.evidence}>{copy("entry")}<Text style={s.code}>{prototypeLink}</Text>{button("linkEntry", () => {
      const parsed = parseDeepLink(prototypeLink);
      if (parsed?.kind === "path" && parsed.fragment === "recommendations") { setGalleryScreen("detail"); reset("pending"); }
    })}</View>
  </ScrollView>;
}

const GalleryPressable = React.forwardRef<View, React.ComponentProps<typeof Pressable>>(function GalleryPressable({ style, onFocus, onBlur, ...props }, ref) {
  const [focused, setFocused] = React.useState(false);
  return <Pressable {...props} ref={ref} onFocus={event => { setFocused(true); onFocus?.(event); }}
    onBlur={event => { setFocused(false); onBlur?.(event); }}
    style={state => [typeof style === "function" ? style(state) : style, focused && s.keyboardFocus]} />;
});

function RecoveryCard(props: React.ComponentProps<typeof NativeRecoveryCard>) {
  if (Platform.OS !== "web") return <NativeRecoveryCard {...props} />;
  return <WebRecoveryPreview {...props} />;
}

function WebRecoveryPreview({ kind, title, body, detailLine, supportRef, actions }: React.ComponentProps<typeof NativeRecoveryCard>) {
  const headingRef = React.useRef<View>(null);
  const [focused, setFocused] = React.useState(false);
  React.useEffect(() => { headingRef.current?.focus?.(); }, [title]);
  const processing = ["processing", "offline", "rate-limited", "fixture-unavailable"].includes(kind);
  return <View style={s.evidence} accessibilityRole={processing ? "summary" : "alert"}
    accessibilityLiveRegion={["forbidden", "revoked", "session-expired"].includes(kind) ? "assertive" : "polite"} testID={`recovery-${kind}`}>
    <View ref={headingRef} accessibilityRole="header" tabIndex={-1} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={focused && s.keyboardFocus}><Text style={s.heading}>{title}</Text></View>
    <Text style={s.text}>{body}</Text>
    {detailLine && <Text style={s.code} selectable>{detailLine}</Text>}
    {supportRef && <Text style={s.code} selectable>{supportRef}</Text>}
    {actions.map(action => <GalleryPressable key={action.label} accessibilityRole="button" testID={action.testID}
      onPress={action.onPress} style={s.button}><Text style={s.buttonText}>{action.label}</Text></GalleryPressable>)}
  </View>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  shell: { padding: 16, gap: 16, maxWidth: 900, width: "100%", alignSelf: "center" },
  logo: { width: 100, height: 40, resizeMode: "contain" },
  heading: { fontFamily: FONT.heading, color: C.ink, fontSize: 22, lineHeight: 30, marginVertical: 6 },
  text: { fontFamily: FONT.adultRegular, color: C.ink2, fontSize: 16, lineHeight: 24 },
  label: { fontFamily: FONT.adultBold, fontSize: 14, color: C.ink },
  rtl: { textAlign: "right", writingDirection: "rtl" },
  controls: { padding: 16, gap: 12, borderWidth: 1, borderColor: C.border, borderRadius: 8, backgroundColor: C.card },
  quiet: { backgroundColor: C.bg },
  panel: { borderWidth: 1, borderColor: C.border, padding: 16, borderRadius: 12, gap: 16, backgroundColor: C.white },
  nav: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: { borderWidth: 1, borderColor: C.actionBg, borderRadius: 6, padding: 12, minHeight: 44, justifyContent: "center", alignItems: "center" },
  buttonText: { fontFamily: FONT.adultBold, fontSize: 14, lineHeight: 22, color: C.actionBg, flexShrink: 1 },
  primary: { backgroundColor: C.actionBg },
  onAction: { color: C.actionFg },
  disabled: { opacity: 0.5 },
  focus: { borderWidth: 3, borderColor: C.actionBg },
  notice: { borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 16, gap: 8, backgroundColor: C.card },
  evidence: { borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 16, gap: 12 },
  actions: { gap: 10 },
  keyboardFocus: { outlineWidth: 2, outlineOffset: 2, outlineColor: C.actionBg, outlineStyle: "solid" },
  code: { fontFamily: "JetBrainsMono", fontSize: 12, lineHeight: 20, color: C.muted, flexShrink: 1 },
  input: { borderWidth: 1, borderColor: C.actionBg, borderRadius: 6, padding: 12, minHeight: 88, color: C.ink, fontSize: 16, fontFamily: FONT.adultRegular },
});
