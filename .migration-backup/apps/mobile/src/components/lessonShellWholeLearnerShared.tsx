import * as React from "react";
import { AccessibilityInfo, View, type PressableProps } from "react-native";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { WHOLE_LEARNER_PAYLOAD_SCHEMAS, WHOLE_LEARNER_VALUE_SCHEMAS, type WholeLearnerSchema } from "@aivo/lesson-shell/client";
import type { z } from "zod";
import { useLocale, useTranslations } from "@mobile/i18n";
import { ScanTarget } from "./SwitchScan";
import type { DomainTaskCtx } from "./lessonShellDomain";
import { DomainFrame, DomainPressable, DomainText, DomainTextField, DomainTextArea, ScanControls, useDomainVariant } from "./lessonShellDomainKit";

export { DomainText as Text } from "./lessonShellDomainKit";
export type Payload<S extends WholeLearnerSchema> = z.infer<(typeof WHOLE_LEARNER_PAYLOAD_SCHEMAS)[S]>;
export type Value<S extends WholeLearnerSchema> = z.infer<(typeof WHOLE_LEARNER_VALUE_SCHEMAS)[S]>;
export type WholeCtx = DomainTaskCtx & { reducedMotion?: boolean; lowStimulation?: boolean };
const Context = React.createContext<WholeCtx | null>(null);
type Action = { id: string; label: string; activate: () => void };
const RegisterAction = React.createContext<((action: Action) => () => void) | null>(null);
export const theme = NATIVE_TOKENS.workspace;
export function useWhole() {
  const ctx = React.useContext(Context);
  if (!ctx) throw new Error("Whole learner context required");
  const derived = useDomainVariant(ctx);
  const variant = ctx.variant ?? derived;
  return { ctx, variant, t: useTranslations("domain.wholeLearner"), locale: useLocale().locale, size: NATIVE_TOKENS.register[variant.register] };
}
export function WholeFrame({ ctx, children }: { ctx: WholeCtx; children: React.ReactNode }) {
  const [actions, setActions] = React.useState<Action[]>([]);
  const register = React.useCallback((action: Action) => {
    setActions(a => [...a, action]);
    return () => setActions(a => a.filter(item => item.id !== action.id));
  }, []);
  return <Context.Provider value={ctx}><RegisterAction.Provider value={register}><Frame actions={actions}>{children}</Frame></RegisterAction.Provider></Context.Provider>;
}
function Frame({ children, actions }: { children: React.ReactNode; actions: Action[] }) {
  const { ctx, variant, t, size } = useWhole();
  const schema = ctx.step.domainTask!.schema;
  const domainText = useTranslations("domain");
  const scanText = useTranslations("learningPatterns.domain");
  const [scanIndex, setScanIndex] = React.useState(0);
  const activeAction = actions[scanIndex % Math.max(1, actions.length)];
  const p = ctx.step.domainTask!.payload as { sensitivity?: string; districtApproved?: boolean; beats?: number };
  const blocked = schema === "VIG-LIT@v1" && p.sensitivity === "sensitive" && p.districtApproved !== true;
  const [hint, setHint] = React.useState(0);
  return <DomainFrame variant={variant} title={schema === "CAD-BEAT@v1" ? domainText("cadence.beatPrompt", { count: p.beats ?? 0 }) : t(`titles.${schema.split("@")[0]}`)} prompt={blocked ? undefined : ctx.step.prompt} testID="whole-learner-frame">
    <View testID={`whole-${schema}`} style={{ gap: size.gap }}>
      <DomainText>{t(`register.${variant.register}`)}</DomainText>
      {variant.level !== "STANDARD" ? <DomainText>{t(variant.level === "PRE_SYMBOLIC" ? "participation" : "accessSupport")}</DomainText> : null}
      {schema.startsWith("HAR-") || schema.startsWith("MUSE-") ? <DomainText>{t("private")}</DomainText> : !ctx.step.domainTask!.scored ? <DomainText>{t("unscored")}</DomainText> : null}
      {variant.audioFirst && ctx.readAloud && !blocked ? <Button onPress={() => ctx.readAloud?.(ctx.step.prompt ?? "")}>{t("hearTranscript")}</Button> : null}
      {children}
      <DomainText>{t("support")}</DomainText><DomainText>{t("keepWork")}</DomainText>
      <Button testID="whole-hint" onPress={() => setHint(n => Math.min(3, n + 1))}>{t(hint < 3 ? "nextHint" : "hintReady")}</Button>
      {hint ? <Describe>{t(`hint${hint}`)}</Describe> : null}
      <View style={{ gap: size.gap, flexDirection: "row", flexWrap: "wrap" }}>
        <ScanTarget label={scanText("nextChoice")} enabled={!!actions.length} onActivate={() => setScanIndex(n => n + 1)}><DomainPressable testID="whole-action-next" register={variant.register} accessible={false} disabled={!actions.length} onPress={() => setScanIndex(n => n + 1)} style={{ minWidth: size.target, paddingHorizontal: size.pad }}><DomainText>{scanText("nextChoice")}</DomainText></DomainPressable></ScanTarget>
        <ScanTarget label={scanText("selectChoice")} enabled={!!activeAction} onActivate={() => activeAction?.activate()}><DomainPressable testID="whole-action-select" register={variant.register} accessible={false} disabled={!activeAction} onPress={() => activeAction?.activate()} style={{ minWidth: size.target, paddingHorizontal: size.pad }}><DomainText>{scanText("selectChoice")}</DomainText></DomainPressable></ScanTarget>
      </View>
      <DomainText testID="whole-action-state" accessibilityLiveRegion="polite">{activeAction ? scanText("choicePosition", { n: scanIndex % actions.length + 1, total: actions.length, label: activeAction.label }) : ""}</DomainText>
    </View>
  </DomainFrame>;
}
export function Button({ children, selected = false, accessibilityLabel, accessibilityRole = "button", disabled: disabledProp, onPress, ...props }: Omit<PressableProps, "children" | "style" | "onPress"> & { children: React.ReactNode; selected?: boolean; onPress?: () => void }) {
  const { variant, size } = useWhole();
  const label = accessibilityLabel ?? (typeof children === "string" ? children : "");
  const disabled = Boolean(disabledProp);
  const register = React.useContext(RegisterAction);
  const id = React.useId();
  const press = React.useRef(onPress);
  press.current = onPress;
  React.useEffect(() => { if (!disabled) return register?.({ id, label, activate: () => press.current?.() }); }, [register, disabled, id, label]);
  return <DomainPressable {...props} accessible register={variant.register} accessibilityRole={accessibilityRole} accessibilityLabel={label} accessibilityState={{ disabled, selected, ...props.accessibilityState }} disabled={disabled} onPress={onPress} onAccessibilityTap={() => { if (!disabled) press.current?.(); }} accessibilityActions={[{ name: "activate" }]} onAccessibilityAction={e => { if (!disabled && e.nativeEvent.actionName === "activate") press.current?.(); }} style={{ minWidth: size.target, maxWidth: "100%", flexShrink: 1, paddingHorizontal: size.pad, paddingVertical: size.gap, borderWidth: 1, borderRadius: NATIVE_TOKENS.radius.md, borderColor: selected ? theme.primary : theme.border, backgroundColor: selected ? theme.panelStrong : theme.card }}><DomainText>{children}</DomainText></DomainPressable>;
}
export function Save({ value, disabled = false, label }: { value: unknown; disabled?: boolean; label?: string }) {
  const { ctx, t } = useWhole();
  return <Button testID="whole-save" disabled={disabled || ctx.submissionPending} onPress={() => { void ctx.onRespond(value); }}>{label ?? t("save")}</Button>;
}
export function Describe({ children }: { children: React.ReactNode }) {
  return <DomainText testID="whole-state" accessibilityRole="text" accessibilityLiveRegion="polite">{children}</DomainText>;
}
export function TextField({ label, value, onChange, multiline = false }: { label: string; value: string; onChange: (value: string) => void; multiline?: boolean }) {
  const { variant, t } = useWhole();
  const [open, setOpen] = React.useState(false);
  if (variant.typingDefault === "behindToggle" && !open) return <Button accessibilityLabel={label} onPress={() => setOpen(true)}>{label} · {t("describe")}</Button>;
  const Field = multiline ? DomainTextArea : DomainTextField;
  return <Field label={label} value={value} onChangeText={onChange} />;
}
export function Share({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const { t } = useWhole();
  return <Button testID="whole-share" accessibilityRole="checkbox" accessibilityState={{ checked }} selected={checked} onPress={() => onChange(!checked)}>{t("share")}</Button>;
}
function pageSize(variant: ReturnType<typeof useDomainVariant>) {
  return variant.level === "PRE_SYMBOLIC" ? 1 : variant.level !== "STANDARD" ? 2 : variant.register === "prek2" ? 4 : variant.register === "g35" ? 6 : 8;
}
export function Paged<T>({ items, label, children }: { items: T[]; label: string; children: (items: T[]) => React.ReactNode }) {
  const { variant, t, size } = useWhole();
  const [page, setPage] = React.useState(0);
  const count = pageSize(variant), pages = Math.max(1, Math.ceil(items.length / count)), current = Math.min(page, pages - 1);
  return <View style={{ gap: size.gap }} accessibilityLabel={label}>{children(items.slice(current * count, (current + 1) * count))}{pages > 1 ? <View><Button disabled={!current} onPress={() => setPage(current - 1)}>{t("back")}</Button><DomainText accessibilityLiveRegion="polite">{t("page", { current: current + 1, total: pages })}</DomainText><Button disabled={current === pages - 1} onPress={() => setPage(current + 1)}>{t("next")}</Button></View> : null}</View>;
}
export function Choices({ options, selected, onSelect, label, multiple = false, disabled = false }: { options: { id: string; label: string; glyph?: string }[]; selected: string[]; onSelect: (id: string) => void; label: string; multiple?: boolean; disabled?: boolean }) {
  const { ctx, variant, t, size } = useWhole();
  const select = (id: string) => { if (!disabled) { if (variant.audioFirst) ctx.readAloud?.(options.find(o => o.id === id)?.label ?? ""); onSelect(id); } };
  return <Paged items={options} label={label}>{shown => <View accessibilityLabel={label} style={{ gap: size.gap, flexDirection: variant.register === "g912" || variant.register === "g68" ? "row" : "column", flexWrap: "wrap" }}><DomainText>{label}</DomainText>{shown.map((o, i) => <Button key={o.id} testID={`whole-choice-${o.id}`} selected={selected.includes(o.id)} accessibilityRole={multiple ? "checkbox" : "radio"} accessibilityLabel={o.label} accessibilityState={{ checked: selected.includes(o.id), disabled }} disabled={disabled} onPress={() => select(o.id)}>{`${variant.register === "prek2" && !ctx.lowStimulation ? `${o.glyph ?? i + 1} · ` : ""}${o.label}${selected.includes(o.id) ? ` — ${t(multiple ? "included" : "selected")}` : ""}`}</Button>)}{variant.singleSwitch && !disabled ? <ScanControls register={variant.register} labels={shown.map(o => o.label)} onSelect={i => { if (shown[i]) select(shown[i].id); }} /> : null}</View>}</Paged>;
}
export function useReducedMotion() {
  const [reduced, setReduced] = React.useState<boolean | null>(null);
  React.useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled?.().then(v => { if (mounted) setReduced(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", setReduced);
    return () => { mounted = false; sub?.remove(); };
  }, []);
  return reduced;
}
